import * as React from 'react';
import { ArrowLeft, Bell, BellOff, ChevronDown, ChevronUp, Clock, ExternalLink, Maximize2, Minimize2, Plus, Volume2, VolumeX } from 'lucide-react';
import { StudyPlan } from '../types';
import { TimerState } from '../src/hooks/useTimer';
import { unlockAudioContext } from '../src/utils/alarmAudio';
import { PlayIcon, PauseIcon, PlusIcon, RestartIcon, XIcon } from '../constants';

interface StudyTimerModalProps {
    isOpen: boolean;
    onClose: () => void;
    displayTime: number;
    timerState: TimerState;
    plans: StudyPlan[];
    onStart: (context: TimerState['context'], mode: 'cronometro' | 'timer', duration: number) => void;
    onPause: () => void;
    onResume: () => void;
    onReset: (duration?: number) => void;
    onLog: (elapsedTime: string, disciplineId: string, topicId: string, planId: string, revisionId?: string) => void;
    onUpdateContext: (context: TimerState['context']) => void;
    onSetMode: (mode: 'cronometro' | 'timer') => void;
    onDismissAlarm: () => void;
    onToggleMute: () => void;
    onSetAlarmEnabled: (enabled: boolean) => void;
    onSetStopwatchGoalSeconds: (seconds: number) => void;
    onSetTimerDuration: (seconds: number) => void;
    onAddOneMinute: () => void;
    isStandalone?: boolean;
    onBackToSystem?: () => void;
    onRequestLogModal?: (elapsedTime: string, disciplineId: string, topicId: string, planId: string, revisionId?: string) => void;
}

const ALARM_PRESETS = [
    { label: '25m', seconds: 25 * 60, timerInput: '25:00' },
    { label: '50m', seconds: 50 * 60, timerInput: '50:00' },
    { label: '1h', seconds: 60 * 60, timerInput: '01:00:00' },
    { label: '1h30', seconds: 90 * 60, timerInput: '01:30:00' },
] as const;

const formatTime = (totalSeconds: number): string => {
    const safeSeconds = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const seconds = safeSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const formatTimerField = (totalSeconds: number): string => {
    const safeSeconds = Math.max(0, Math.floor(totalSeconds));
    if (safeSeconds >= 3600) {
        return formatTime(safeSeconds);
    }
    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const parseDurationToSeconds = (value: string): number | null => {
    const trimmed = value.trim();
    if (!trimmed) return 0;

    const rawParts = trimmed.split(':');
    if (rawParts.length > 3) return null;

    const parts = rawParts.map(p => Number(p));
    if (parts.some(p => isNaN(p) || p < 0 || !Number.isFinite(p))) return null;

    if (parts.length === 3) {
        return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
    if (parts.length === 2) {
        return Math.floor(parts[0] * 60 + parts[1]);
    }
    return Math.floor(parts[0] * 60);
};

const StudyDayFallbackIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
    <svg viewBox="0 0 50 50" className={className} aria-hidden="true">
        <circle cx="25" cy="25" r="20" stroke="#34D399" strokeWidth="5" fill="none" />
        <circle cx="25" cy="10" r="6" fill="#34D399" />
    </svg>
);

interface TimePickerPopoverProps {
    isOpen: boolean;
    title: string;
    initialSeconds: number;
    containerRef: React.RefObject<HTMLDivElement | null>;
    onClose: () => void;
    onApply: (totalSeconds: number) => void;
}

const pad2 = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, '0');

const TimePickerPopover: React.FC<TimePickerPopoverProps> = ({
    isOpen,
    title,
    initialSeconds,
    containerRef,
    onClose,
    onApply,
}) => {
    const [hours, setHours] = React.useState(0);
    const [minutes, setMinutes] = React.useState(0);
    const [seconds, setSeconds] = React.useState(0);

    React.useEffect(() => {
        if (!isOpen) return;
        const safe = Math.max(0, Math.floor(Number(initialSeconds) || 0));
        setHours(Math.min(23, Math.floor(safe / 3600)));
        setMinutes(Math.floor((safe % 3600) / 60));
        setSeconds(safe % 60);
    }, [isOpen, initialSeconds]);

    React.useEffect(() => {
        if (!isOpen) return;

        const handleMouseDown = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                onClose();
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                onClose();
            }
        };

        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleKeyDown, true);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [isOpen, containerRef, onClose]);

    if (!isOpen) return null;

    const handleApply = () => {
        const total = hours * 3600 + minutes * 60 + seconds;
        onApply(total);
        onClose();
    };

    const handleClear = () => {
        setHours(0);
        setMinutes(0);
        setSeconds(0);
    };

    const handleNumberInput = (
        rawValue: string,
        max: number,
        setter: React.Dispatch<React.SetStateAction<number>>
    ) => {
        const digits = rawValue.replace(/\D/g, '');
        if (!digits) {
            setter(0);
            return;
        }
        const parsed = parseInt(digits, 10);
        if (Number.isNaN(parsed)) return;
        setter(Math.max(0, Math.min(max, parsed)));
    };

    const columns = [
        {
            key: 'hours',
            label: 'Horas',
            value: hours,
            max: 23,
            setter: setHours,
            onInc: () => setHours(prev => (prev + 1) % 24),
            onDec: () => setHours(prev => (prev + 23) % 24),
        },
        {
            key: 'minutes',
            label: 'Minutos',
            value: minutes,
            max: 59,
            setter: setMinutes,
            onInc: () => setMinutes(prev => (prev + 1) % 60),
            onDec: () => setMinutes(prev => (prev + 59) % 60),
        },
        {
            key: 'seconds',
            label: 'Segundos',
            value: seconds,
            max: 59,
            setter: setSeconds,
            onInc: () => setSeconds(prev => (prev + 1) % 60),
            onDec: () => setSeconds(prev => (prev + 59) % 60),
        },
    ];

    return (
        <div
            role="dialog"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            className="absolute left-1/2 -translate-x-1/2 top-full mt-2 bg-[#1e293b] border border-slate-700/80 rounded-xl shadow-2xl p-4 z-50 w-[236px]"
        >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center mb-3">
                {title}
            </p>

            <div className="flex items-start justify-center gap-2">
                {columns.map((col, idx) => (
                    <React.Fragment key={col.key}>
                        <div className="flex flex-col items-center gap-1">
                            <span className="text-[10px] font-medium text-slate-400">
                                {col.label}
                            </span>
                            <button
                                type="button"
                                onClick={col.onInc}
                                aria-label={`Aumentar ${col.label.toLowerCase()}`}
                                className="w-12 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-emerald-400 hover:bg-slate-800/80 transition-colors cursor-pointer"
                            >
                                <ChevronUp className="w-4 h-4" />
                            </button>
                            <input
                                type="number"
                                min={0}
                                max={col.max}
                                value={pad2(col.value)}
                                aria-label={col.label}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => handleNumberInput(e.target.value, col.max, col.setter)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleApply();
                                    }
                                }}
                                className="w-12 text-center bg-slate-900/90 border border-slate-700 rounded-lg py-1.5 text-emerald-400 font-mono font-semibold text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                            <button
                                type="button"
                                onClick={col.onDec}
                                aria-label={`Diminuir ${col.label.toLowerCase()}`}
                                className="w-12 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-emerald-400 hover:bg-slate-800/80 transition-colors cursor-pointer"
                            >
                                <ChevronDown className="w-4 h-4" />
                            </button>
                        </div>
                        {idx < columns.length - 1 && (
                            <span className="mt-12 text-slate-500 font-mono font-bold text-sm select-none">:</span>
                        )}
                    </React.Fragment>
                ))}
            </div>

            <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-700/70">
                <button
                    type="button"
                    onClick={handleClear}
                    className="text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer px-1 py-1"
                >
                    Limpar
                </button>
                <button
                    type="button"
                    onClick={handleApply}
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                >
                    Aplicar
                </button>
            </div>
        </div>
    );
};

const StudyTimerModal: React.FC<StudyTimerModalProps> = ({
    isOpen,
    onClose,
    displayTime,
    timerState,
    plans,
    onStart,
    onPause,
    onResume,
    onReset,
    onLog,
    onUpdateContext,
    onSetMode,
    onDismissAlarm,
    onToggleMute,
    onSetAlarmEnabled,
    onSetStopwatchGoalSeconds,
    onSetTimerDuration,
    onAddOneMinute,
    isStandalone = false,
    onBackToSystem,
    onRequestLogModal,
}) => {
    const [timerInput, setTimerInput] = React.useState(() => formatTimerField(timerState.timerDuration));
    const [alarmGoalInput, setAlarmGoalInput] = React.useState(() =>
        formatTime(timerState.mode === 'timer' ? timerState.timerDuration : timerState.stopwatchGoalSeconds)
    );
    const [isExpanded, setIsExpanded] = React.useState(false);
    const [iconError, setIconError] = React.useState(false);
    const [activePicker, setActivePicker] = React.useState<'goal' | 'timer' | null>(null);
    const goalPickerContainerRef = React.useRef<HTMLDivElement | null>(null);
    const timerPickerContainerRef = React.useRef<HTMLDivElement | null>(null);
    const standaloneOriginalTitleRef = React.useRef<string | null>(null);
    const enteredBrowserFullscreenRef = React.useRef(false);
    const wakeLockRef = React.useRef<WakeLockSentinel | null>(null);
    const isRunning = isOpen && timerState.isActive && !timerState.isPaused;
    const isRunningRef = React.useRef(isRunning);
    isRunningRef.current = isRunning;

    const activeGoalSeconds = timerState.mode === 'timer' ? timerState.timerDuration : timerState.stopwatchGoalSeconds;

    React.useEffect(() => {
        if (!isOpen) return;
        const isEditingGoal = typeof document !== 'undefined' && document.activeElement?.id === 'alarm-goal-input';
        if (timerState.mode === 'timer') {
            setTimerInput(formatTimerField(timerState.timerDuration));
            if (!isEditingGoal) {
                setAlarmGoalInput(formatTime(timerState.timerDuration));
            }
        } else if (!isEditingGoal) {
            setAlarmGoalInput(formatTime(timerState.stopwatchGoalSeconds));
        }
    }, [isOpen, timerState.mode, timerState.timerDuration, timerState.stopwatchGoalSeconds]);

    React.useEffect(() => {
        if (!isOpen || (timerState.mode === 'timer' && timerState.isActive)) {
            setActivePicker(null);
        }
    }, [isOpen, timerState.mode, timerState.isActive]);

    React.useEffect(() => {
        setActivePicker(null);
    }, [timerState.mode]);

    const exitBrowserFullscreenIfNeeded = React.useCallback(() => {
        if (typeof document !== 'undefined' && document.fullscreenElement && enteredBrowserFullscreenRef.current) {
            enteredBrowserFullscreenRef.current = false;
            document.exitFullscreen?.().catch(() => {
                // Ignorar erro caso o navegador não permita
            });
        } else {
            enteredBrowserFullscreenRef.current = false;
        }
    }, []);

    const enterFocusMode = React.useCallback(() => {
        setIsExpanded(true);
        if (typeof document !== 'undefined' && !document.fullscreenElement && document.documentElement.requestFullscreen) {
            try {
                const promise = document.documentElement.requestFullscreen();
                if (promise && typeof promise.then === 'function') {
                    promise
                        .then(() => {
                            enteredBrowserFullscreenRef.current = true;
                        })
                        .catch(() => {
                            enteredBrowserFullscreenRef.current = false;
                        });
                }
            } catch {
                enteredBrowserFullscreenRef.current = false;
            }
        }
    }, []);

    const exitFocusMode = React.useCallback(() => {
        setIsExpanded(false);
        exitBrowserFullscreenIfNeeded();
    }, [exitBrowserFullscreenIfNeeded]);

    const toggleFocusMode = React.useCallback(() => {
        if (isExpanded) {
            exitFocusMode();
        } else {
            enterFocusMode();
        }
    }, [isExpanded, enterFocusMode, exitFocusMode]);

    // Sincronizar caso o usuário saia do fullscreen nativo do navegador pelo ESC
    React.useEffect(() => {
        if (typeof document === 'undefined') return;
        const handleFullscreenChange = () => {
            if (!document.fullscreenElement && enteredBrowserFullscreenRef.current) {
                enteredBrowserFullscreenRef.current = false;
                setIsExpanded(false);
            }
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    // Garantir que ao fechar o modal saia do Modo Foco e do fullscreen
    React.useEffect(() => {
        if (!isOpen && isExpanded) {
            setIsExpanded(false);
            exitBrowserFullscreenIfNeeded();
        }
    }, [isOpen, isExpanded, exitBrowserFullscreenIfNeeded]);

    const releaseWakeLock = React.useCallback(async () => {
        const current = wakeLockRef.current;
        wakeLockRef.current = null;
        if (current) {
            try {
                await current.release();
            } catch {
                // Ignorar erro caso o sentinel já tenha sido liberado
            }
        }
    }, []);

    const requestWakeLock = React.useCallback(async () => {
        if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
            return;
        }
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
            return;
        }
        if (wakeLockRef.current && !wakeLockRef.current.released) {
            return;
        }

        try {
            const sentinel = await navigator.wakeLock.request('screen');
            if (!isRunningRef.current) {
                try {
                    await sentinel.release();
                } catch {
                    // Ignorar
                }
                wakeLockRef.current = null;
                return;
            }

            sentinel.addEventListener('release', () => {
                if (wakeLockRef.current === sentinel) {
                    wakeLockRef.current = null;
                }
            });

            wakeLockRef.current = sentinel;
        } catch {
            // Dispositivo sem suporte, permissão negada ou modo economia extrema
            wakeLockRef.current = null;
        }
    }, []);

    React.useEffect(() => {
        if (!isRunning) {
            releaseWakeLock();
            return;
        }

        requestWakeLock();

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible' && isRunningRef.current) {
                requestWakeLock();
            }
        };

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', handleVisibilityChange);
        }

        return () => {
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', handleVisibilityChange);
            }
            releaseWakeLock();
        };
    }, [isRunning, requestWakeLock, releaseWakeLock]);

    const handleCloseModal = React.useCallback(() => {
        setIsExpanded(false);
        exitBrowserFullscreenIfNeeded();
        releaseWakeLock();
        onClose();
    }, [exitBrowserFullscreenIfNeeded, releaseWakeLock, onClose]);

    const allDisciplines = React.useMemo(() => {
        return plans.flatMap(plan =>
            plan.disciplines.map(disc => ({ ...disc, planId: plan.id, planName: plan.name }))
        );
    }, [plans]);

    const filteredDisciplines = React.useMemo(() => {
        if (!timerState.context.planId) return allDisciplines;
        return allDisciplines.filter(d => d.planId === timerState.context.planId);
    }, [allDisciplines, timerState.context.planId]);

    const selectedPlan = React.useMemo(
        () => plans.find(p => p.id === timerState.context.planId),
        [plans, timerState.context.planId]
    );

    const selectedDiscipline = React.useMemo(
        () => allDisciplines.find(d => d.id === timerState.context.disciplineId),
        [allDisciplines, timerState.context.disciplineId]
    );

    const availableTopics = React.useMemo(() => selectedDiscipline?.topicsList || [], [selectedDiscipline]);

    const selectedTopic = React.useMemo(
        () => availableTopics.find(t => t.id === timerState.context.topicId),
        [availableTopics, timerState.context.topicId]
    );

    const contextBreadcrumb = React.useMemo(() => {
        const parts = [selectedPlan?.name, selectedDiscipline?.name, selectedTopic?.name].filter(Boolean);
        return parts.length > 0 ? `• Sessão de Estudo • ${parts.join(' > ')}` : '• Sessão de Estudo';
    }, [selectedPlan?.name, selectedDiscipline?.name, selectedTopic?.name]);

    const goalProgressPercent = React.useMemo(() => {
        if (activeGoalSeconds <= 0) return 0;
        if (timerState.mode === 'timer') {
            const elapsed = Math.max(0, timerState.timerDuration - displayTime);
            return Math.min(100, Math.max(0, (elapsed / timerState.timerDuration) * 100));
        }
        return Math.min(100, Math.max(0, (displayTime / activeGoalSeconds) * 100));
    }, [activeGoalSeconds, timerState.mode, timerState.timerDuration, displayTime]);

    const handleTimerInputChange = (value: string) => {
        setTimerInput(value);
        const parsed = parseDurationToSeconds(value);
        if (parsed !== null && parsed > 0) {
            onSetTimerDuration(parsed);
            setAlarmGoalInput(formatTime(parsed));
        }
    };

    const handleAlarmGoalChange = (value: string) => {
        setAlarmGoalInput(value);
        const parsed = parseDurationToSeconds(value);
        if (parsed === null) return;

        if (timerState.mode === 'timer') {
            if (parsed > 0 && !timerState.isActive) {
                onSetTimerDuration(parsed);
                setTimerInput(formatTimerField(parsed));
            }
        } else {
            onSetStopwatchGoalSeconds(parsed);
            if (parsed > 0 && !timerState.alarmEnabled) {
                onSetAlarmEnabled(true);
            }
        }
    };

    const handleAlarmGoalCommit = () => {
        const parsed = parseDurationToSeconds(alarmGoalInput);
        if (parsed === null) {
            setAlarmGoalInput(formatTime(activeGoalSeconds));
            return;
        }

        if (timerState.mode === 'timer') {
            if (parsed <= 0) {
                setAlarmGoalInput(formatTime(timerState.timerDuration));
                return;
            }
            onSetTimerDuration(parsed);
            onReset(parsed);
            setTimerInput(formatTimerField(parsed));
            setAlarmGoalInput(formatTime(parsed));
        } else {
            onSetStopwatchGoalSeconds(parsed);
            setAlarmGoalInput(formatTime(parsed));
            if (parsed > 0 && !timerState.alarmEnabled) {
                onSetAlarmEnabled(true);
            }
        }
    };

    const handleSelectAlarmPreset = (preset: (typeof ALARM_PRESETS)[number]) => {
        unlockAudioContext();
        if (timerState.mode === 'timer') {
            if (timerState.isActive) return;
            setTimerInput(preset.timerInput);
            setAlarmGoalInput(formatTime(preset.seconds));
            onSetTimerDuration(preset.seconds);
            onReset(preset.seconds);
        } else {
            onSetStopwatchGoalSeconds(preset.seconds);
            setAlarmGoalInput(formatTime(preset.seconds));
            if (!timerState.alarmEnabled) {
                onSetAlarmEnabled(true);
            }
        }
    };

    const handleApplyGoalSeconds = (totalSeconds: number) => {
        const safeSeconds = Math.max(0, Math.floor(totalSeconds));
        unlockAudioContext();
        if (timerState.mode === 'timer') {
            if (timerState.isActive) return;
            const formatted = formatTime(safeSeconds);
            onSetTimerDuration(safeSeconds);
            onReset(safeSeconds);
            setTimerInput(formatted);
            setAlarmGoalInput(formatted);
        } else {
            onSetStopwatchGoalSeconds(safeSeconds);
            setAlarmGoalInput(formatTime(safeSeconds));
            if (safeSeconds > 0 && !timerState.alarmEnabled) {
                onSetAlarmEnabled(true);
            } else if (safeSeconds === 0 && timerState.alarmEnabled) {
                onSetAlarmEnabled(false);
            }
        }
    };

    const handleApplyTimerSeconds = (totalSeconds: number) => {
        const safeSeconds = Math.max(0, Math.floor(totalSeconds));
        unlockAudioContext();
        const formatted = formatTime(safeSeconds);
        setTimerInput(formatted);
        setAlarmGoalInput(formatted);
        onSetTimerDuration(safeSeconds);
        onReset(safeSeconds);
    };

    const handleStartClick = () => {
        unlockAudioContext();
        if (timerState.mode === 'timer') {
            const parsed = parseDurationToSeconds(timerInput);
            if (parsed === null || parsed <= 0) {
                alert('Por favor, insira um tempo válido.');
                return;
            }
            onStart(timerState.context, 'timer', parsed);
        } else {
            onStart(timerState.context, 'cronometro', 0);
        }
    };

    const handlePlayPauseClick = () => {
        unlockAudioContext();
        if (!timerState.isActive) {
            handleStartClick();
        } else if (timerState.isPaused) {
            onResume();
        } else {
            onPause();
        }
    };

    const handleLogClick = () => {
        const { planId, disciplineId, topicId, revisionId } = timerState.context;
        if (!planId || !disciplineId || !topicId) {
            alert('Por favor, selecione um plano, disciplina e tópico.');
            return;
        }

        // Calcular o tempo real decorrido para o log
        let actualElapsed = displayTime;
        if (timerState.mode === 'timer') {
            actualElapsed = timerState.timerDuration - displayTime;
        }

        if (onRequestLogModal) {
            onRequestLogModal(formatTime(actualElapsed), disciplineId, topicId, planId, revisionId);
            return;
        }
        onLog(formatTime(actualElapsed), disciplineId, topicId, planId, revisionId);
    };

    const updateContext = (updates: Partial<TimerState['context']>) => {
        onUpdateContext({ ...timerState.context, ...updates });
    };

    const keydownHandlerRef = React.useRef<(e: KeyboardEvent) => void>(() => {});
    keydownHandlerRef.current = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        const isInputFocused =
            !!target &&
            (target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' ||
                target.tagName === 'SELECT' ||
                target.isContentEditable);

        if (e.key === 'Escape') {
            if (activePicker) {
                e.preventDefault();
                setActivePicker(null);
                return;
            }
            if (isExpanded) {
                e.preventDefault();
                exitFocusMode();
            }
            return;
        }

        if (isInputFocused || e.ctrlKey || e.metaKey || e.altKey) {
            return;
        }

        if (e.key === 'f' || e.key === 'F') {
            if (!isStandalone) {
                e.preventDefault();
                toggleFocusMode();
            }
            return;
        }

        if (e.code === 'Space' || e.key === ' ') {
            e.preventDefault();
            handlePlayPauseClick();
        }
    };

    React.useEffect(() => {
        if (!isOpen || typeof window === 'undefined') return;
        const onKeyDown = (e: KeyboardEvent) => keydownHandlerRef.current(e);
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen]);

    // Atualizar dinamicamente document.title na nova guia (?view=timer)
    React.useEffect(() => {
        if (!isStandalone || typeof document === 'undefined') return;
        if (standaloneOriginalTitleRef.current === null) {
            standaloneOriginalTitleRef.current = document.title || 'StudyDay';
        }
        if (timerState.isAlarmRinging) {
            document.title = '🔔 META ATINGIDA! | StudyDay';
            return;
        }
        if (isRunning) {
            document.title = `StudyDay • ${formatTime(displayTime)}`;
        } else {
            document.title = standaloneOriginalTitleRef.current || 'StudyDay';
        }
    }, [isStandalone, isRunning, displayTime, timerState.isAlarmRinging]);

    React.useEffect(() => {
        if (!isStandalone || typeof document === 'undefined') return;
        return () => {
            if (standaloneOriginalTitleRef.current !== null && !timerState.isAlarmRinging) {
                document.title = standaloneOriginalTitleRef.current;
            }
        };
    }, [isStandalone, timerState.isAlarmRinging]);

    if (!isOpen) return null;

    const isTimerGoalLocked = timerState.mode === 'timer' && timerState.isActive;

    const renderSoundButton = (compact?: boolean) => (
        <button
            type="button"
            onClick={onToggleMute}
            title={timerState.isMuted ? 'Mutado — clique para ativar o som' : 'Som: Ativo — clique para mutar'}
            aria-label={timerState.isMuted ? 'Ativar som' : 'Mutar som'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                timerState.isMuted
                    ? 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                    : compact
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400/90 hover:bg-emerald-500/20'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
            }`}
        >
            {timerState.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{timerState.isMuted ? 'Mutado' : 'Som: Ativo'}</span>
        </button>
    );

    const renderExpandButton = () => (
        <button
            type="button"
            onClick={(e) => {
                e.currentTarget.blur();
                toggleFocusMode();
            }}
            title={isExpanded ? 'Sair do Modo Foco' : 'Modo Foco (F)'}
            aria-label={isExpanded ? 'Sair do Modo Foco' : 'Modo Foco (F)'}
            className="p-1.5 rounded-lg border border-transparent text-slate-400 hover:text-emerald-400 hover:bg-slate-700/60 hover:border-slate-600/70 transition-colors cursor-pointer"
        >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
    );

    const renderAddOneMinuteButton = () => (
        <button
            type="button"
            onClick={(e) => {
                e.currentTarget.blur();
                onAddOneMinute();
            }}
            title={
                timerState.mode === 'cronometro'
                    ? 'Adicionar 1 minuto à meta do alarme'
                    : 'Adicionar 1 minuto ao timer'
            }
            aria-label={
                timerState.mode === 'cronometro'
                    ? 'Adicionar 1 minuto à meta do alarme'
                    : 'Adicionar 1 minuto ao timer'
            }
            className="bg-slate-800/80 hover:bg-emerald-500/15 border border-slate-700 hover:border-emerald-500/50 text-slate-300 hover:text-emerald-300 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>1 min</span>
        </button>
    );

    const renderOpenInNewTabButton = () => {
        if (isStandalone || typeof window === 'undefined') return null;
        return (
            <a
                href={`${window.location.origin}${window.location.pathname}?view=timer`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                    const elapsedOrRemainingSeconds =
                        timerState.mode === 'timer'
                            ? displayTime
                            : timerState.isActive && !timerState.isPaused && timerState.startTime
                                ? timerState.accumulatedTime + Math.floor((Date.now() - timerState.startTime) / 1000)
                                : timerState.accumulatedTime;

                    try {
                        localStorage.setItem(
                            'studyday_timer_handoff',
                            JSON.stringify({
                                planId: timerState.context.planId,
                                subjectId: timerState.context.disciplineId,
                                topicId: timerState.context.topicId,
                                revisionId: timerState.context.revisionId,
                                mode: timerState.mode,
                                seconds: elapsedOrRemainingSeconds,
                                timerDuration: timerState.timerDuration,
                                alarmGoalSeconds: activeGoalSeconds,
                                beepEnabled: timerState.alarmEnabled,
                                isMuted: timerState.isMuted,
                                isActive: timerState.isActive,
                                wasRunning: timerState.isActive && !timerState.isPaused,
                                savedAt: Date.now(),
                            })
                        );
                    } catch {
                        // Ignorar erro de storage
                    }

                    if (timerState.isActive && !timerState.isPaused) {
                        onPause();
                    }
                    handleCloseModal();
                }}
                title="Abrir em nova guia"
                aria-label="Abrir em nova guia"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors inline-flex items-center justify-center"
            >
                <ExternalLink className="w-4 h-4" />
            </a>
        );
    };

    const renderContextSelects = (compact?: boolean) => (
        <div className={`flex flex-wrap items-center gap-2 ${compact ? '' : 'mb-6'}`}>
            <select
                value={timerState.context.planId || ''}
                onChange={(e) => {
                    const planId = e.target.value;
                    updateContext({
                        planId: planId || null,
                        disciplineId: null,
                        topicId: null,
                    });
                }}
                className={`${compact ? 'bg-slate-800/90 border-slate-700 text-slate-200 py-1.5 text-xs sm:text-sm max-w-[165px]' : 'bg-gray-700 border-gray-600 py-1.5 text-sm max-w-[180px]'} border rounded-lg px-3 focus:outline-none focus:border-emerald-500`}
            >
                <option value="">Todos os Planos</option>
                {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select
                value={timerState.context.disciplineId || ''}
                onChange={(e) => {
                    const disc = allDisciplines.find(d => d.id === e.target.value);
                    if (disc) {
                        updateContext({
                            planId: disc.planId,
                            disciplineId: disc.id,
                            topicId: disc.topicsList?.[0]?.id || null,
                        });
                    }
                }}
                className={`${compact ? 'bg-slate-800/90 border-slate-700 text-slate-200 py-1.5 text-xs sm:text-sm max-w-[195px]' : 'bg-gray-700 border-gray-600 py-1.5 text-sm max-w-[210px]'} border rounded-lg px-3 focus:outline-none focus:border-emerald-500`}
            >
                <option value="" disabled>Disciplina</option>
                {filteredDisciplines.map(d => (
                    <option key={d.id} value={d.id}>
                        {d.name} {!timerState.context.planId && `(${d.planName})`}
                    </option>
                ))}
            </select>
            <select
                value={timerState.context.topicId || ''}
                onChange={(e) => updateContext({ topicId: e.target.value })}
                disabled={!timerState.context.disciplineId || availableTopics.length === 0}
                className={`${compact ? 'bg-slate-800/90 border-slate-700 text-slate-200 py-1.5 text-xs sm:text-sm max-w-[215px]' : 'bg-gray-700 border-gray-600 py-1.5 text-sm max-w-[220px]'} border rounded-lg px-3 focus:outline-none focus:border-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed`}
            >
                <option value="" disabled>Tópico</option>
                {availableTopics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
        </div>
    );

    const renderModeTabs = () => (
        <div className="flex justify-center items-center gap-4 mb-4">
            <button
                type="button"
                onClick={() => onSetMode('cronometro')}
                className={`px-4 py-2 rounded-lg text-sm font-bold uppercase transition-all cursor-pointer ${timerState.mode === 'cronometro' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50' : 'text-gray-500 hover:text-gray-300'}`}
            >
                CRONÔMETRO
            </button>
            <button
                type="button"
                onClick={() => onSetMode('timer')}
                className={`px-4 py-2 rounded-lg text-sm font-bold uppercase transition-all cursor-pointer ${timerState.mode === 'timer' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50' : 'text-gray-500 hover:text-gray-300'}`}
            >
                TIMER
            </button>
        </div>
    );

    const renderAlarmGoalCard = () => (
        <div className="bg-gray-900/60 border border-gray-700/80 rounded-xl px-4 py-3 mb-6 max-w-2xl mx-auto">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5">
                <div className="flex items-center gap-2">
                    <label htmlFor="alarm-goal-input" className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-300 whitespace-nowrap">
                        <Bell className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Meta do Alarme:</span>
                    </label>
                    <div ref={goalPickerContainerRef} className="relative inline-flex items-center">
                        <input
                            id="alarm-goal-input"
                            type="text"
                            value={alarmGoalInput}
                            onChange={(e) => handleAlarmGoalChange(e.target.value)}
                            onBlur={handleAlarmGoalCommit}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.currentTarget.blur();
                                }
                            }}
                            disabled={isTimerGoalLocked}
                            placeholder="00:00:00"
                            className="w-[116px] bg-gray-800 border border-gray-600 rounded-lg pl-2.5 pr-8 py-1 text-center text-sm font-mono text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                        <button
                            type="button"
                            disabled={isTimerGoalLocked}
                            onClick={() => setActivePicker(prev => (prev === 'goal' ? null : 'goal'))}
                            title={timerState.mode === 'timer' ? 'Definir Tempo' : 'Definir Meta'}
                            aria-label={timerState.mode === 'timer' ? 'Abrir seletor de tempo' : 'Abrir seletor de meta'}
                            aria-expanded={activePicker === 'goal'}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <Clock className="w-3.5 h-3.5" />
                        </button>
                        <TimePickerPopover
                            isOpen={activePicker === 'goal'}
                            title={timerState.mode === 'timer' ? 'Definir Tempo' : 'Definir Meta'}
                            initialSeconds={activeGoalSeconds}
                            containerRef={goalPickerContainerRef}
                            onClose={() => setActivePicker(null)}
                            onApply={handleApplyGoalSeconds}
                        />
                    </div>
                </div>

                <div className="flex items-center gap-1.5">
                    {ALARM_PRESETS.map((preset) => {
                        const isSelected = activeGoalSeconds === preset.seconds && (timerState.mode === 'timer' || timerState.alarmEnabled);
                        return (
                            <button
                                key={preset.label}
                                type="button"
                                disabled={isTimerGoalLocked}
                                onClick={() => handleSelectAlarmPreset(preset)}
                                className={`px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                    isSelected
                                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                                        : 'bg-gray-800 hover:bg-gray-700 text-gray-300 font-medium border border-gray-600'
                                }`}
                            >
                                {preset.label}
                            </button>
                        );
                    })}
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <button
                        type="button"
                        role="switch"
                        aria-checked={timerState.alarmEnabled}
                        onClick={() => onSetAlarmEnabled(!timerState.alarmEnabled)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                            timerState.alarmEnabled ? 'bg-emerald-500' : 'bg-gray-600'
                        }`}
                    >
                        <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                timerState.alarmEnabled ? 'translate-x-4' : 'translate-x-1'
                            }`}
                        />
                    </button>
                    <span className="text-xs text-gray-300">Bip intermitente ao atingir meta</span>
                </label>
            </div>
        </div>
    );

    const renderTimerSetupInput = () => {
        if (timerState.mode !== 'timer' || timerState.isActive) return null;
        return (
            <div className="flex flex-col justify-center items-center mb-6 animate-fade-in">
                <label className="text-xs font-bold text-emerald-400 uppercase mb-2">Definir Tempo (MM:SS ou HH:MM:SS)</label>
                <div ref={timerPickerContainerRef} className="relative inline-flex items-center">
                    <input
                        type="text"
                        value={timerInput}
                        onChange={(e) => handleTimerInputChange(e.target.value)}
                        className="bg-gray-700 border border-gray-600 text-center text-3xl font-mono w-56 pl-4 pr-11 py-3 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        placeholder="00:30:00"
                    />
                    <button
                        type="button"
                        onClick={() => setActivePicker(prev => (prev === 'timer' ? null : 'timer'))}
                        title="Definir Tempo"
                        aria-label="Abrir seletor de tempo do timer"
                        aria-expanded={activePicker === 'timer'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                    >
                        <Clock className="w-4 h-4" />
                    </button>
                    <TimePickerPopover
                        isOpen={activePicker === 'timer'}
                        title="Definir Tempo"
                        initialSeconds={parseDurationToSeconds(timerInput) ?? timerState.timerDuration}
                        containerRef={timerPickerContainerRef}
                        onClose={() => setActivePicker(null)}
                        onApply={handleApplyTimerSeconds}
                    />
                </div>
            </div>
        );
    };

    const renderClockDisplay = () => (
        <div className="flex flex-col sm:grid sm:grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-4 w-full">
            <div className="hidden sm:block" aria-hidden="true" />
            <div className="relative inline-block">
                <p className={`${isStandalone ? 'text-5xl sm:text-6xl md:text-7xl lg:text-8xl xl:text-9xl drop-shadow-[0_0_24px_rgba(52,211,153,0.35)]' : 'text-5xl sm:text-6xl md:text-7xl lg:text-8xl drop-shadow-[0_0_15px_rgba(52,211,153,0.3)]'} font-mono font-bold tracking-widest text-emerald-400 tabular-nums leading-none select-none`}>
                    {formatTime(displayTime)}
                </p>
                {timerState.mode === 'timer' && timerState.isActive && (
                    <div className="absolute -bottom-4 left-0 w-full h-1 bg-gray-700 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-emerald-500 transition-all duration-1000"
                            style={{ width: `${timerState.timerDuration > 0 ? (displayTime / timerState.timerDuration) * 100 : 0}%` }}
                        />
                    </div>
                )}
            </div>
            <div className="sm:justify-self-start sm:pl-4 flex items-center">
                {renderAddOneMinuteButton()}
            </div>
        </div>
    );

    const renderAlarmBanner = () => {
        if (!timerState.isAlarmRinging) return null;
        return (
            <div className="mt-7 flex justify-center">
                <div
                    role="alert"
                    className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-200 text-sm font-medium shadow-lg"
                >
                    <span className="inline-flex items-center gap-1.5">
                        <Bell className="w-4 h-4 text-amber-400 animate-bounce" />
                        <span>Meta atingida!</span>
                    </span>
                    <button
                        type="button"
                        onClick={onDismissAlarm}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                    >
                        <BellOff className="w-3.5 h-3.5" />
                        Silenciar
                    </button>
                </div>
            </div>
        );
    };

    const renderActionButtons = () => (
        <div className="flex justify-center items-center gap-6 mt-10">
            <button
                type="button"
                onClick={() => onReset()}
                className="w-16 h-16 bg-gray-700 rounded-full flex items-center justify-center text-white shadow-lg hover:bg-gray-600 transition-colors cursor-pointer"
                title="Reiniciar"
                aria-label="Reiniciar"
            >
                <RestartIcon className="w-8 h-8" />
            </button>
            <button
                type="button"
                onClick={handlePlayPauseClick}
                className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center text-white shadow-lg hover:bg-emerald-600 transition-colors transform hover:scale-105 active:scale-95 cursor-pointer"
                aria-label={!timerState.isActive || timerState.isPaused ? 'Iniciar' : 'Pausar'}
            >
                {!timerState.isActive || timerState.isPaused ? <PlayIcon className="w-8 h-8" /> : <PauseIcon className="w-8 h-8" />}
            </button>
            <button
                type="button"
                onClick={handleLogClick}
                className="w-16 h-16 bg-gray-700 rounded-full flex items-center justify-center text-white shadow-lg hover:bg-gray-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                disabled={!timerState.isActive || !timerState.context.topicId}
                title="Registrar Estudo"
                aria-label="Registrar Estudo"
            >
                <PlusIcon className="w-8 h-8" />
            </button>
        </div>
    );

    if (isStandalone) {
        return (
            <div className="min-h-screen w-full bg-[#0f172a] text-white flex flex-col">
                <header className="w-full border-b border-slate-800/80 bg-[#0f172a]/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 py-3">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 max-w-7xl mx-auto">
                        <div className="flex flex-wrap items-center gap-3 sm:gap-4 min-w-0">
                            <div className="flex items-center gap-2.5 flex-shrink-0">
                                <div className="w-8 h-8 rounded-lg bg-slate-800/80 border border-slate-700/70 flex items-center justify-center overflow-hidden">
                                    {!iconError ? (
                                        <img
                                            src="/icon.png"
                                            alt="StudyDay"
                                            className="w-6 h-6 object-contain"
                                            onError={() => setIconError(true)}
                                        />
                                    ) : (
                                        <StudyDayFallbackIcon className="w-5 h-5" />
                                    )}
                                </div>
                                <span className="text-sm font-bold tracking-tight text-slate-200 select-none">
                                    StudyDay
                                </span>
                            </div>

                            <span className="hidden sm:block h-5 w-px bg-slate-800" />

                            {renderContextSelects(true)}
                        </div>

                        <div className="flex items-center gap-2 self-end lg:self-auto flex-shrink-0">
                            {renderSoundButton(true)}
                            <button
                                type="button"
                                onClick={onBackToSystem}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700/80 bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                                title="Voltar ao sistema"
                            >
                                <ArrowLeft className="w-3.5 h-3.5" />
                                <span>Voltar ao sistema</span>
                            </button>
                        </div>
                    </div>
                </header>

                <main className="flex-1 flex flex-col items-center justify-center w-full max-w-6xl mx-auto px-4 sm:px-8 py-8 text-center">
                    <div className="w-full">
                        {renderModeTabs()}
                        {renderAlarmGoalCard()}
                        {renderTimerSetupInput()}
                        {renderClockDisplay()}
                        {renderAlarmBanner()}
                        {renderActionButtons()}
                    </div>
                </main>
            </div>
        );
    }

    if (isExpanded) {
        return (
            <div
                className="fixed inset-0 z-50 w-screen h-screen bg-[#0f172a] text-white flex flex-col justify-between p-5 sm:p-8 transition-all duration-300 overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Cabeçalho superior discreto */}
                <header className="flex items-start sm:items-center justify-between gap-4 w-full max-w-6xl mx-auto">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-800/80 border border-slate-700/70 flex items-center justify-center flex-shrink-0 overflow-hidden">
                            {!iconError ? (
                                <img
                                    src="/icon.png"
                                    alt="StudyDay"
                                    className="w-6 h-6 object-contain"
                                    onError={() => setIconError(true)}
                                />
                            ) : (
                                <StudyDayFallbackIcon className="w-5 h-5" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="text-sm font-bold tracking-tight text-slate-200 leading-tight">
                                StudyDay
                            </div>
                            <p className="text-xs text-slate-400 truncate mt-0.5" title={contextBreadcrumb}>
                                {contextBreadcrumb}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                        {renderSoundButton(true)}
                        {renderOpenInNewTabButton()}
                        {renderExpandButton()}
                        <button
                            type="button"
                            onClick={handleCloseModal}
                            className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
                            aria-label="Fechar Sessão de Estudo"
                            title="Fechar"
                        >
                            <XIcon className="w-5 h-5" />
                        </button>
                    </div>
                </header>

                {/* Área Central Imersiva */}
                <main className="flex-1 flex flex-col items-center justify-center w-full max-w-6xl mx-auto py-8 text-center">
                    {/* Seletor discreto de modo (Cronômetro / Timer) */}
                    <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-900/80 border border-slate-800 mb-6">
                        <button
                            type="button"
                            onClick={() => onSetMode('cronometro')}
                            className={`px-3.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                                timerState.mode === 'cronometro'
                                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                    : 'text-slate-500 hover:text-slate-300 border border-transparent'
                            }`}
                        >
                            Cronômetro
                        </button>
                        <button
                            type="button"
                            onClick={() => onSetMode('timer')}
                            className={`px-3.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                                timerState.mode === 'timer'
                                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                    : 'text-slate-500 hover:text-slate-300 border border-transparent'
                            }`}
                        >
                            Timer
                        </button>
                    </div>

                    {/* Números Gigantes + Botão +1 min */}
                    <div className="w-full mx-auto">
                        <div className="flex flex-col sm:grid sm:grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-4 w-full">
                            <div className="hidden sm:block" aria-hidden="true" />
                            <p className="text-5xl sm:text-6xl md:text-7xl lg:text-8xl xl:text-9xl font-mono font-bold tracking-widest text-[#34d399] drop-shadow-[0_0_24px_rgba(52,211,153,0.35)] tabular-nums select-none leading-none">
                                {formatTime(displayTime)}
                            </p>
                            <div className="sm:justify-self-start sm:pl-4 flex items-center">
                                {renderAddOneMinuteButton()}
                            </div>
                        </div>

                        {/* Barra de progresso horizontal fina e arredondada */}
                        {activeGoalSeconds > 0 && (
                            <div
                                className="w-full max-w-lg mx-auto h-1.5 bg-slate-800/90 rounded-full overflow-hidden mt-6 border border-slate-700/40"
                                role="progressbar"
                                aria-valuenow={Math.round(goalProgressPercent)}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <div
                                    className="h-full bg-[#34d399] rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(52,211,153,0.5)]"
                                    style={{ width: `${goalProgressPercent}%` }}
                                />
                            </div>
                        )}
                    </div>

                    {/* Pílula discreta de configuração da meta + toggle do bip */}
                    <div className="mt-7 inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-2 px-4 py-2 rounded-full bg-slate-900/75 border border-slate-800 text-xs text-slate-400">
                        <div className="flex items-center gap-1.5">
                            <Bell className="w-3.5 h-3.5 text-emerald-400/80" />
                            <label htmlFor="alarm-goal-input" className="text-slate-400 font-medium">
                                Meta:
                            </label>
                            <div ref={goalPickerContainerRef} className="relative inline-flex items-center">
                                <input
                                    id="alarm-goal-input"
                                    type="text"
                                    value={alarmGoalInput}
                                    onChange={(e) => handleAlarmGoalChange(e.target.value)}
                                    onBlur={handleAlarmGoalCommit}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.currentTarget.blur();
                                        }
                                    }}
                                    disabled={isTimerGoalLocked}
                                    placeholder="00:00:00"
                                    className="w-[96px] bg-transparent border-b border-slate-700 focus:border-emerald-400 pl-1.5 pr-6 py-0.5 text-center text-xs font-mono text-emerald-300 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                                <button
                                    type="button"
                                    disabled={isTimerGoalLocked}
                                    onClick={() => setActivePicker(prev => (prev === 'goal' ? null : 'goal'))}
                                    title={timerState.mode === 'timer' ? 'Definir Tempo' : 'Definir Meta'}
                                    aria-label={timerState.mode === 'timer' ? 'Abrir seletor de tempo' : 'Abrir seletor de meta'}
                                    aria-expanded={activePicker === 'goal'}
                                    className="absolute right-0.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <Clock className="w-3.5 h-3.5" />
                                </button>
                                <TimePickerPopover
                                    isOpen={activePicker === 'goal'}
                                    title={timerState.mode === 'timer' ? 'Definir Tempo' : 'Definir Meta'}
                                    initialSeconds={activeGoalSeconds}
                                    containerRef={goalPickerContainerRef}
                                    onClose={() => setActivePicker(null)}
                                    onApply={handleApplyGoalSeconds}
                                />
                            </div>
                        </div>

                        <span className="hidden sm:inline h-3.5 w-px bg-slate-800" />

                        <div className="flex items-center gap-1">
                            {ALARM_PRESETS.map((preset) => {
                                const isSelected =
                                    activeGoalSeconds === preset.seconds &&
                                    (timerState.mode === 'timer' || timerState.alarmEnabled);
                                return (
                                    <button
                                        key={preset.label}
                                        type="button"
                                        disabled={isTimerGoalLocked}
                                        onClick={() => handleSelectAlarmPreset(preset)}
                                        className={`px-2 py-0.5 rounded-full text-[11px] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                            isSelected
                                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold'
                                                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
                                        }`}
                                    >
                                        {preset.label}
                                    </button>
                                );
                            })}
                        </div>

                        <span className="hidden sm:inline h-3.5 w-px bg-slate-800" />

                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <button
                                type="button"
                                role="switch"
                                aria-checked={timerState.alarmEnabled}
                                onClick={() => onSetAlarmEnabled(!timerState.alarmEnabled)}
                                className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors cursor-pointer ${
                                    timerState.alarmEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                                }`}
                            >
                                <span
                                    className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                        timerState.alarmEnabled ? 'translate-x-4' : 'translate-x-0.5'
                                    }`}
                                />
                            </button>
                            <span className="text-[11px] text-slate-400">Bip intermitente ao atingir meta</span>
                        </label>
                    </div>

                    {timerState.isAlarmRinging && (
                        <div className="mt-5 flex justify-center">
                            <div
                                role="alert"
                                className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-200 text-sm font-medium shadow-lg"
                            >
                                <span className="inline-flex items-center gap-1.5">
                                    <Bell className="w-4 h-4 text-amber-400 animate-bounce" />
                                    <span>Meta atingida!</span>
                                </span>
                                <button
                                    type="button"
                                    onClick={onDismissAlarm}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                                >
                                    <BellOff className="w-3.5 h-3.5" />
                                    Silenciar
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Botões de controle principais centralizados */}
                    <div className="flex justify-center items-center gap-6 mt-10">
                        <button
                            type="button"
                            onClick={() => onReset()}
                            className="w-14 h-14 bg-slate-800 border border-slate-700 rounded-full flex items-center justify-center text-slate-200 shadow-lg hover:bg-slate-700 transition-colors cursor-pointer"
                            title="Reiniciar"
                            aria-label="Reiniciar"
                        >
                            <RestartIcon className="w-7 h-7" />
                        </button>
                        <button
                            type="button"
                            onClick={handlePlayPauseClick}
                            className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center text-white shadow-[0_0_25px_rgba(16,185,129,0.35)] hover:bg-emerald-400 transition-all transform hover:scale-105 active:scale-95 cursor-pointer"
                            aria-label={!timerState.isActive || timerState.isPaused ? 'Iniciar' : 'Pausar'}
                        >
                            {!timerState.isActive || timerState.isPaused ? <PlayIcon className="w-8 h-8" /> : <PauseIcon className="w-8 h-8" />}
                        </button>
                        <button
                            type="button"
                            onClick={handleLogClick}
                            className="w-14 h-14 bg-slate-800 border border-slate-700 rounded-full flex items-center justify-center text-slate-200 shadow-lg hover:bg-slate-700 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                            disabled={!timerState.isActive || !timerState.context.topicId}
                            title="Registrar Estudo"
                            aria-label="Registrar Estudo"
                        >
                            <PlusIcon className="w-7 h-7" />
                        </button>
                    </div>
                </main>

                {/* Rodapé discreto */}
                <footer className="text-center pb-1">
                    <p className="text-xs text-slate-500 tracking-wide select-none">
                        Aperte ESC ou F para sair do modo tela cheia • Barra de espaço para pausar
                    </p>
                </footer>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 bg-black bg-opacity-80 flex justify-center items-center z-50 p-4 backdrop-blur-sm transition-all duration-300" onClick={handleCloseModal}>
            <div
                className="bg-gray-800/90 border border-gray-700 rounded-xl shadow-2xl p-6 sm:p-8 w-full max-w-4xl text-white transform transition-all duration-300 relative max-h-[95vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between gap-4 mb-4">
                    <h2 className="text-xl font-bold truncate">{selectedDiscipline?.name || 'Sessão de Estudo'}</h2>

                    <div className="flex items-center gap-2 flex-shrink-0">
                        {renderSoundButton()}
                        {renderOpenInNewTabButton()}
                        {renderExpandButton()}
                        <button
                            type="button"
                            onClick={handleCloseModal}
                            className="p-1 text-gray-500 hover:text-white transition-colors cursor-pointer"
                            aria-label="Fechar Sessão de Estudo"
                        >
                            <XIcon className="w-6 h-6" />
                        </button>
                    </div>
                </div>

                {renderContextSelects(false)}

                <div className="text-center my-6 relative">
                    {renderModeTabs()}
                    {renderAlarmGoalCard()}
                    {renderTimerSetupInput()}
                    {renderClockDisplay()}
                    {renderAlarmBanner()}
                </div>

                {renderActionButtons()}
            </div>
        </div>
    );
};

export default StudyTimerModal;