import * as React from 'react';
import {
    requestNotificationPermissionIfDefault,
    sendGoalReachedNotification,
    startAudioKeepAlive,
    startIntermittentAlarm,
    stopAudioKeepAlive,
    stopIntermittentAlarm,
    unlockAudioContext,
} from '../utils/alarmAudio';

const ALARM_TAB_TITLE = '🔔 META ATINGIDA! | Sessão de Estudo';
const TIMER_TICK_MS = 250;

export interface TimerState {
    mode: 'cronometro' | 'timer';
    isActive: boolean;
    isPaused: boolean;
    startTime: number | null; // Timestamp de quando iniciou/retomou
    accumulatedTime: number; // Segundos acumulados antes da última pausa
    timerDuration: number; // Duração total para o modo timer
    stopwatchGoalSeconds: number; // Meta opcional em segundos para o modo cronômetro (0 = desativada)
    alarmEnabled: boolean; // Bip intermitente ao atingir meta
    isMuted: boolean; // Controle de som geral (Som: Ativo / Mutado)
    isAlarmRinging: boolean; // Se o alarme está tocando/exibindo banner no momento
    hasTriggeredAlarm: boolean; // Evita redisparar o alarme após ser silenciado no mesmo ciclo
    context: {
        planId: string | null;
        disciplineId: string | null;
        topicId: string | null;
        revisionId?: string;
    };
    isMinimized: boolean;
}

const STORAGE_KEY = 'studyday_timer_state';
const HANDOFF_STORAGE_KEY = 'studyday_timer_handoff';

const initialState: TimerState = {
    mode: 'cronometro',
    isActive: false,
    isPaused: true,
    startTime: null,
    accumulatedTime: 0,
    timerDuration: 30 * 60,
    stopwatchGoalSeconds: 0,
    alarmEnabled: true,
    isMuted: false,
    isAlarmRinging: false,
    hasTriggeredAlarm: false,
    context: { planId: null, disciplineId: null, topicId: null },
    isMinimized: false
};

const isTimerViewUrl = (): boolean => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('view') === 'timer';
};

export const useTimer = () => {
    const [state, setState] = React.useState<TimerState>(() => {
        if (typeof window === 'undefined') return initialState;

        if (isTimerViewUrl()) {
            const handoffRaw = localStorage.getItem(HANDOFF_STORAGE_KEY);
            if (handoffRaw) {
                try {
                    const handoff = JSON.parse(handoffRaw);
                    if (handoff && typeof handoff === 'object') {
                        const mode: 'cronometro' | 'timer' = handoff.mode === 'timer' ? 'timer' : 'cronometro';
                        const wasRunning = Boolean(handoff.wasRunning);
                        const savedSeconds = Math.max(0, Math.floor(Number(handoff.seconds) || 0));
                        const alarmGoalSeconds = Math.max(0, Math.floor(Number(handoff.alarmGoalSeconds) || 0));
                        const savedAt = typeof handoff.savedAt === 'number' ? handoff.savedAt : Date.now();

                        if (mode === 'timer') {
                            const timerDuration = Math.max(
                                1,
                                Math.floor(Number(handoff.timerDuration) || alarmGoalSeconds || savedSeconds || initialState.timerDuration)
                            );
                            const remaining = Math.min(timerDuration, savedSeconds);
                            const accumulatedTime = Math.max(0, timerDuration - remaining);
                            return {
                                ...initialState,
                                mode: 'timer',
                                isActive: Boolean(handoff.isActive || wasRunning || accumulatedTime > 0),
                                isPaused: !wasRunning,
                                startTime: wasRunning ? savedAt : null,
                                accumulatedTime,
                                timerDuration,
                                alarmEnabled: handoff.beepEnabled !== undefined ? Boolean(handoff.beepEnabled) : true,
                                isMuted: Boolean(handoff.isMuted),
                                isAlarmRinging: false,
                                hasTriggeredAlarm: false,
                                context: {
                                    planId: handoff.planId || null,
                                    disciplineId: handoff.subjectId || null,
                                    topicId: handoff.topicId || null,
                                    revisionId: handoff.revisionId || undefined,
                                },
                                isMinimized: false,
                            };
                        }

                        return {
                            ...initialState,
                            mode: 'cronometro',
                            isActive: Boolean(handoff.isActive || wasRunning || savedSeconds > 0),
                            isPaused: !wasRunning,
                            startTime: wasRunning ? savedAt : null,
                            accumulatedTime: savedSeconds,
                            stopwatchGoalSeconds: alarmGoalSeconds,
                            alarmEnabled: handoff.beepEnabled !== undefined ? Boolean(handoff.beepEnabled) : true,
                            isMuted: Boolean(handoff.isMuted),
                            isAlarmRinging: false,
                            hasTriggeredAlarm: false,
                            context: {
                                planId: handoff.planId || null,
                                disciplineId: handoff.subjectId || null,
                                topicId: handoff.topicId || null,
                                revisionId: handoff.revisionId || undefined,
                            },
                            isMinimized: false,
                        };
                    }
                } catch {
                    // Ignorar snapshot inválido e seguir para STORAGE_KEY
                }
            }
        }

        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                return {
                    ...initialState,
                    ...parsed,
                    isAlarmRinging: false,
                };
            } catch (e) {
                return initialState;
            }
        }
        return initialState;
    });

    React.useEffect(() => {
        if (isTimerViewUrl()) {
            try {
                localStorage.removeItem(HANDOFF_STORAGE_KEY);
            } catch {
                // Ignorar
            }
        }
    }, []);

    const [displayTime, setDisplayTime] = React.useState(0);
    const stateRef = React.useRef<TimerState>(state);
    stateRef.current = state;

    const originalTitleRef = React.useRef<string | null>(null);
    const activeNotificationRef = React.useRef<Notification | null>(null);

    const isRunning = state.isActive && !state.isPaused && state.startTime !== null;

    // Persistir estado sempre que mudar
    React.useEffect(() => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }, [state]);

    // Manter o AudioContext ativo via nó silencioso enquanto a sessão estiver rodando e não mutada
    React.useEffect(() => {
        if (isRunning && !state.isMuted) {
            startAudioKeepAlive();
        } else {
            stopAudioKeepAlive();
        }
    }, [isRunning, state.isMuted]);

    // Controlar reprodução do bip intermitente via Web Audio API
    React.useEffect(() => {
        if (state.isAlarmRinging && !state.isMuted) {
            startIntermittentAlarm();
        } else {
            stopIntermittentAlarm();
        }
    }, [state.isAlarmRinging, state.isMuted]);

    // Disparar Notification API e alternar document.title enquanto o alarme estiver ativo
    React.useEffect(() => {
        if (!state.isAlarmRinging) {
            if (activeNotificationRef.current) {
                try {
                    activeNotificationRef.current.close();
                } catch {
                    // Ignorar
                }
                activeNotificationRef.current = null;
            }
            if (typeof document !== 'undefined' && originalTitleRef.current !== null) {
                document.title = originalTitleRef.current;
                originalTitleRef.current = null;
            }
            return;
        }

        if (typeof document !== 'undefined' && originalTitleRef.current === null) {
            originalTitleRef.current = document.title;
        }

        if (!activeNotificationRef.current) {
            activeNotificationRef.current = sendGoalReachedNotification();
        }

        let showAlertTitle = true;
        if (typeof document !== 'undefined') {
            document.title = ALARM_TAB_TITLE;
        }

        const titleInterval = setInterval(() => {
            if (typeof document === 'undefined') return;
            showAlertTitle = !showAlertTitle;
            document.title = showAlertTitle
                ? ALARM_TAB_TITLE
                : (originalTitleRef.current || 'StudyDay');
        }, 1000);

        return () => {
            clearInterval(titleInterval);
            if (typeof document !== 'undefined' && originalTitleRef.current !== null) {
                document.title = originalTitleRef.current;
                originalTitleRef.current = null;
            }
        };
    }, [state.isAlarmRinging]);

    // Garantir limpeza completa de áudio e título ao desmontar
    React.useEffect(() => {
        return () => {
            stopAudioKeepAlive();
            stopIntermittentAlarm();
            if (activeNotificationRef.current) {
                try {
                    activeNotificationRef.current.close();
                } catch {
                    // Ignorar
                }
                activeNotificationRef.current = null;
            }
            if (typeof document !== 'undefined' && originalTitleRef.current !== null) {
                document.title = originalTitleRef.current;
                originalTitleRef.current = null;
            }
        };
    }, []);

    // Atualizar o tempo de exibição baseado em timestamps reais (Date.now()) via Web Worker
    const syncDisplayFromTimestamps = React.useCallback(() => {
        const s = stateRef.current;
        if (s.isActive && !s.isPaused && s.startTime) {
            const now = Date.now();
            const elapsedSinceStart = Math.floor((now - s.startTime) / 1000);
            const totalElapsed = s.accumulatedTime + elapsedSinceStart;

            if (s.mode === 'cronometro') {
                setDisplayTime(totalElapsed);
                if (
                    s.alarmEnabled &&
                    s.stopwatchGoalSeconds > 0 &&
                    !s.hasTriggeredAlarm &&
                    totalElapsed >= s.stopwatchGoalSeconds
                ) {
                    setState(prev =>
                        prev.hasTriggeredAlarm
                            ? prev
                            : { ...prev, isAlarmRinging: true, hasTriggeredAlarm: true }
                    );
                }
            } else {
                const remaining = Math.max(0, s.timerDuration - totalElapsed);
                setDisplayTime(remaining);
                if (remaining === 0) {
                    setState(prev =>
                        prev.hasTriggeredAlarm && prev.isPaused
                            ? prev
                            : {
                                  ...prev,
                                  isPaused: true,
                                  startTime: null,
                                  accumulatedTime: prev.timerDuration,
                                  isAlarmRinging: prev.alarmEnabled ? true : prev.isAlarmRinging,
                                  hasTriggeredAlarm: true,
                              }
                    );
                }
            }
        } else {
            if (s.mode === 'cronometro') {
                setDisplayTime(s.accumulatedTime);
            } else {
                setDisplayTime(Math.max(0, s.timerDuration - s.accumulatedTime));
            }
        }
    }, []);

    React.useEffect(() => {
        syncDisplayFromTimestamps();
    }, [
        state.isActive,
        state.isPaused,
        state.startTime,
        state.accumulatedTime,
        state.mode,
        state.timerDuration,
        state.stopwatchGoalSeconds,
        state.alarmEnabled,
        syncDisplayFromTimestamps,
    ]);

    React.useEffect(() => {
        if (!isRunning) return;

        let worker: Worker | null = null;
        let workerUrl: string | null = null;
        let fallbackInterval: ReturnType<typeof setInterval> | null = null;

        const handleVisibilityChange = () => {
            syncDisplayFromTimestamps();
        };

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', handleVisibilityChange);
        }

        if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
            try {
                const workerScript = `
                    let intervalId = null;
                    self.onmessage = function(e) {
                        if (e.data && e.data.type === 'start') {
                            if (intervalId !== null) clearInterval(intervalId);
                            intervalId = setInterval(function() {
                                self.postMessage('tick');
                            }, e.data.intervalMs);
                        } else if (e.data === 'stop') {
                            if (intervalId !== null) {
                                clearInterval(intervalId);
                                intervalId = null;
                            }
                        }
                    };
                `;
                const blob = new Blob([workerScript], { type: 'application/javascript' });
                workerUrl = URL.createObjectURL(blob);
                worker = new Worker(workerUrl);
                worker.onmessage = () => {
                    syncDisplayFromTimestamps();
                };
                worker.postMessage({ type: 'start', intervalMs: TIMER_TICK_MS });
            } catch {
                fallbackInterval = setInterval(syncDisplayFromTimestamps, TIMER_TICK_MS);
            }
        } else {
            fallbackInterval = setInterval(syncDisplayFromTimestamps, TIMER_TICK_MS);
        }

        return () => {
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', handleVisibilityChange);
            }
            if (fallbackInterval !== null) {
                clearInterval(fallbackInterval);
            }
            if (worker) {
                try {
                    worker.postMessage('stop');
                    worker.terminate();
                } catch {
                    // Ignorar
                }
            }
            if (workerUrl) {
                try {
                    URL.revokeObjectURL(workerUrl);
                } catch {
                    // Ignorar
                }
            }
        };
    }, [isRunning, syncDisplayFromTimestamps]);

    const startTimer = (context?: TimerState['context'], mode?: 'cronometro' | 'timer', duration?: number) => {
        unlockAudioContext();
        requestNotificationPermissionIfDefault();
        if (!stateRef.current.isMuted) {
            startAudioKeepAlive();
        }
        setState(prev => {
            const targetMode = mode || prev.mode;
            return {
                ...prev,
                isActive: true,
                isPaused: false,
                startTime: Date.now(),
                mode: targetMode,
                timerDuration: targetMode === 'timer' ? (duration || prev.timerDuration) : prev.timerDuration,
                context: context || prev.context,
                isMinimized: false,
                isAlarmRinging: false,
                hasTriggeredAlarm: false,
            };
        });
    };

    const pauseTimer = () => {
        setState(prev => {
            const elapsedSinceStart = prev.startTime ? Math.floor((Date.now() - prev.startTime) / 1000) : 0;
            return {
                ...prev,
                isPaused: true,
                startTime: null,
                accumulatedTime: prev.accumulatedTime + elapsedSinceStart,
                isAlarmRinging: prev.mode === 'timer' ? false : prev.isAlarmRinging,
            };
        });
    };

    const resumeTimer = () => {
        unlockAudioContext();
        requestNotificationPermissionIfDefault();
        if (!stateRef.current.isMuted) {
            startAudioKeepAlive();
        }
        setState(prev => {
            if (prev.mode === 'timer' && prev.accumulatedTime >= prev.timerDuration) {
                return {
                    ...prev,
                    isPaused: false,
                    startTime: Date.now(),
                    accumulatedTime: 0,
                    isAlarmRinging: false,
                    hasTriggeredAlarm: false,
                };
            }
            return {
                ...prev,
                isPaused: false,
                startTime: Date.now(),
            };
        });
    };

    const resetTimer = (newDuration?: number) => {
        stopIntermittentAlarm();
        setState(prev => ({
            ...prev,
            isActive: false,
            isPaused: true,
            startTime: null,
            accumulatedTime: 0,
            timerDuration: newDuration !== undefined ? newDuration : prev.timerDuration,
            isAlarmRinging: false,
            hasTriggeredAlarm: false,
        }));
    };

    const stopTimer = () => {
        const finalTime = state.isActive && !state.isPaused && state.startTime
            ? state.accumulatedTime + Math.floor((Date.now() - state.startTime) / 1000)
            : state.accumulatedTime;

        const context = { ...state.context };
        resetTimer();
        return { finalTime, context };
    };

    const setContext = (context: TimerState['context']) => {
        setState(prev => ({ ...prev, context }));
    };

    const setMinimized = (minimized: boolean) => {
        setState(prev => ({ ...prev, isMinimized: minimized }));
    };

    const setMode = (mode: 'cronometro' | 'timer') => {
        stopIntermittentAlarm();
        setState(prev => ({
            ...prev,
            mode,
            isActive: false,
            isPaused: true,
            startTime: null,
            accumulatedTime: 0,
            isAlarmRinging: false,
            hasTriggeredAlarm: false,
        }));
    };

    const dismissAlarm = () => {
        stopIntermittentAlarm();
        setState(prev => ({ ...prev, isAlarmRinging: false }));
    };

    const toggleMute = () => {
        setState(prev => {
            const nextMuted = !prev.isMuted;
            if (!nextMuted) {
                unlockAudioContext();
            } else {
                stopIntermittentAlarm();
            }
            return { ...prev, isMuted: nextMuted };
        });
    };

    const setAlarmEnabled = (enabled: boolean) => {
        if (enabled) {
            unlockAudioContext();
        } else {
            stopIntermittentAlarm();
        }
        setState(prev => ({
            ...prev,
            alarmEnabled: enabled,
            isAlarmRinging: enabled ? prev.isAlarmRinging : false,
        }));
    };

    const setStopwatchGoalSeconds = (seconds: number) => {
        const cleanSeconds = Math.max(0, Math.floor(seconds));
        setState(prev => {
            const currentElapsed = prev.isActive && !prev.isPaused && prev.startTime
                ? prev.accumulatedTime + Math.floor((Date.now() - prev.startTime) / 1000)
                : prev.accumulatedTime;
            const shouldResetTrigger = cleanSeconds === 0 || cleanSeconds > currentElapsed;
            return {
                ...prev,
                stopwatchGoalSeconds: cleanSeconds,
                isAlarmRinging: shouldResetTrigger ? false : prev.isAlarmRinging,
                hasTriggeredAlarm: shouldResetTrigger ? false : prev.hasTriggeredAlarm,
            };
        });
    };

    const setTimerDuration = (seconds: number) => {
        const cleanSeconds = Math.max(1, Math.floor(seconds));
        setState(prev => ({
            ...prev,
            timerDuration: cleanSeconds,
        }));
    };

    const addOneMinute = () => {
        unlockAudioContext();
        stopIntermittentAlarm();
        setState(prev => {
            const now = Date.now();
            const currentElapsed = prev.isActive && !prev.isPaused && prev.startTime
                ? prev.accumulatedTime + Math.floor((now - prev.startTime) / 1000)
                : prev.accumulatedTime;

            if (prev.mode === 'cronometro') {
                const baseGoal = prev.stopwatchGoalSeconds > currentElapsed
                    ? prev.stopwatchGoalSeconds
                    : currentElapsed;
                return {
                    ...prev,
                    stopwatchGoalSeconds: baseGoal + 60,
                    alarmEnabled: true,
                    isAlarmRinging: false,
                    hasTriggeredAlarm: false,
                };
            }

            const nextDuration = prev.timerDuration + 60;
            const wasFinished = prev.isActive && currentElapsed >= prev.timerDuration;
            return {
                ...prev,
                timerDuration: nextDuration,
                isPaused: wasFinished ? false : prev.isPaused,
                startTime: wasFinished ? now : prev.startTime,
                accumulatedTime: wasFinished ? currentElapsed : prev.accumulatedTime,
                isAlarmRinging: false,
                hasTriggeredAlarm: false,
            };
        });
    };

    return {
        state,
        displayTime,
        startTimer,
        pauseTimer,
        resumeTimer,
        resetTimer,
        stopTimer,
        setContext,
        setMinimized,
        setMode,
        dismissAlarm,
        toggleMute,
        setAlarmEnabled,
        setStopwatchGoalSeconds,
        setTimerDuration,
        addOneMinute,
    };
};