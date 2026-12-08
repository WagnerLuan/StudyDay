const BEEP_FREQUENCY_HZ = 880; // Nota Lá (A5)
const BEEP_DURATION_S = 0.15;
const FADE_DURATION_S = 0.02;
const BEEP_GAP_S = 0.1;
const CYCLE_PAUSE_S = 2.0;
const PEAK_GAIN = 0.25;
const KEEP_ALIVE_GAIN = 0.0001;
const KEEP_ALIVE_FREQUENCY_HZ = 20;

// 3 bips de 0.15s com 2 intervalos de 0.1s = 0.65s, seguidos de 2.0s de pausa
const CYCLE_PERIOD_MS = Math.round((BEEP_DURATION_S * 3 + BEEP_GAP_S * 2 + CYCLE_PAUSE_S) * 1000);

let sharedAudioContext: AudioContext | null = null;
let alarmIntervalId: ReturnType<typeof setInterval> | null = null;
let alarmWorker: Worker | null = null;
let alarmWorkerUrl: string | null = null;
let keepAliveNodes: { osc: OscillatorNode; gain: GainNode } | null = null;
const activeNodes = new Set<{ osc: OscillatorNode; gain: GainNode }>();

const getAudioContextConstructor = (): typeof AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
    };
    return win.AudioContext || win.webkitAudioContext || null;
};

const getOrCreateAudioContext = (): AudioContext | null => {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return null;

    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
        sharedAudioContext = new AudioCtx();
    }
    return sharedAudioContext;
};

export const unlockAudioContext = (): void => {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {
            // Ignorar erro caso o navegador exija outra interação
        });
    }
};

export const startAudioKeepAlive = (): void => {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {
            // Ignorar erro caso o navegador exija outra interação
        });
    }

    if (keepAliveNodes) return;

    try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(KEEP_ALIVE_FREQUENCY_HZ, ctx.currentTime);
        gain.gain.setValueAtTime(KEEP_ALIVE_GAIN, ctx.currentTime);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();

        keepAliveNodes = { osc, gain };
    } catch {
        keepAliveNodes = null;
    }
};

export const stopAudioKeepAlive = (): void => {
    if (!keepAliveNodes) return;

    const { osc, gain } = keepAliveNodes;
    keepAliveNodes = null;

    try {
        osc.stop();
    } catch {
        // Oscillator já parado
    }
    try {
        osc.disconnect();
        gain.disconnect();
    } catch {
        // Nós já desconectados
    }
};

const scheduleSingleBeep = (ctx: AudioContext, startTime: number): void => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(BEEP_FREQUENCY_HZ, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(PEAK_GAIN, startTime + FADE_DURATION_S);
    gain.gain.setValueAtTime(PEAK_GAIN, startTime + BEEP_DURATION_S - FADE_DURATION_S);
    gain.gain.linearRampToValueAtTime(0.0001, startTime + BEEP_DURATION_S);

    osc.connect(gain);
    gain.connect(ctx.destination);

    const nodeEntry = { osc, gain };
    activeNodes.add(nodeEntry);

    osc.onended = () => {
        activeNodes.delete(nodeEntry);
        try {
            osc.disconnect();
            gain.disconnect();
        } catch {
            // Já desconectado
        }
    };

    osc.start(startTime);
    osc.stop(startTime + BEEP_DURATION_S + 0.01);
};

const playThreeBeepBurst = (): void => {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const triggerBurst = () => {
        const now = ctx.currentTime + 0.01;
        const step = BEEP_DURATION_S + BEEP_GAP_S; // 0.25s
        scheduleSingleBeep(ctx, now);
        scheduleSingleBeep(ctx, now + step);
        scheduleSingleBeep(ctx, now + step * 2);
    };

    if (ctx.state === 'suspended') {
        ctx.resume().then(triggerBurst).catch(() => {});
    } else {
        triggerBurst();
    }
};

const stopAlarmScheduler = (): void => {
    if (alarmIntervalId !== null) {
        clearInterval(alarmIntervalId);
        alarmIntervalId = null;
    }
    if (alarmWorker) {
        try {
            alarmWorker.postMessage('stop');
            alarmWorker.terminate();
        } catch {
            // Ignorar erro ao encerrar worker
        }
        alarmWorker = null;
    }
    if (alarmWorkerUrl) {
        try {
            URL.revokeObjectURL(alarmWorkerUrl);
        } catch {
            // Ignorar
        }
        alarmWorkerUrl = null;
    }
};

export const stopIntermittentAlarm = (): void => {
    stopAlarmScheduler();

    const ctx = sharedAudioContext;
    const now = ctx ? ctx.currentTime : 0;

    activeNodes.forEach(({ osc, gain }) => {
        try {
            if (ctx) {
                gain.gain.cancelScheduledValues(now);
                gain.gain.setValueAtTime(0.0001, now);
                osc.stop(now + 0.01);
            } else {
                osc.stop();
            }
        } catch {
            // Oscillator já finalizado
        }
    });
    activeNodes.clear();
};

export const startIntermittentAlarm = (): void => {
    stopIntermittentAlarm();
    playThreeBeepBurst();

    if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
        try {
            const workerScript = `
                let id = null;
                self.onmessage = function(e) {
                    if (e.data && e.data.type === 'start') {
                        if (id !== null) clearInterval(id);
                        id = setInterval(function() {
                            self.postMessage('cycle');
                        }, e.data.periodMs);
                    } else if (e.data === 'stop') {
                        if (id !== null) {
                            clearInterval(id);
                            id = null;
                        }
                    }
                };
            `;
            const blob = new Blob([workerScript], { type: 'application/javascript' });
            alarmWorkerUrl = URL.createObjectURL(blob);
            alarmWorker = new Worker(alarmWorkerUrl);
            alarmWorker.onmessage = () => {
                playThreeBeepBurst();
            };
            alarmWorker.postMessage({ type: 'start', periodMs: CYCLE_PERIOD_MS });
            return;
        } catch {
            stopAlarmScheduler();
        }
    }

    alarmIntervalId = setInterval(() => {
        playThreeBeepBurst();
    }, CYCLE_PERIOD_MS);
};

export const requestNotificationPermissionIfDefault = (): void => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
        if (Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {
                // Ignorar caso usuário recuse ou navegador bloqueie
            });
        }
    } catch {
        // Ignorar em navegadores legados
    }
};

export const sendGoalReachedNotification = (): Notification | null => {
    if (typeof window === 'undefined' || !('Notification' in window)) return null;
    if (Notification.permission !== 'granted') return null;

    try {
        const notification = new Notification('⏰ Meta de Estudo Atingida!', {
            body: 'Você atingiu o tempo programado. Clique para voltar à sessão.',
            tag: 'studyday-goal-reached',
        });
        notification.onclick = () => {
            try {
                window.focus();
            } catch {
                // Ignorar
            }
            notification.close();
        };
        return notification;
    } catch {
        return null;
    }
};
