import * as React from 'react';
import { Bell, BellOff, Volume2, VolumeX } from 'lucide-react';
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
}) => {
    const [timerInput, setTimerInput] = React.useState(() => formatTimerField(timerState.timerDuration));
    const [alarmGoalInput, setAlarmGoalInput] = React.useState(() =>
        formatTime(timerState.mode === 'timer' ? timerState.timerDuration : timerState.stopwatchGoalSeconds)
    );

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

    const allDisciplines = React.useMemo(() => {
        return plans.flatMap(plan =>
            plan.disciplines.map(disc => ({ ...disc, planId: plan.id, planName: plan.name }))
        );
    }, [plans]);

    const filteredDisciplines = React.useMemo(() => {
        if (!timerState.context.planId) return allDisciplines;
        return allDisciplines.filter(d => d.planId === timerState.context.planId);
    }, [allDisciplines, timerState.context.planId]);

    const selectedDiscipline = React.useMemo(
        () => allDisciplines.find(d => d.id === timerState.context.disciplineId),
        [allDisciplines, timerState.context.disciplineId]
    );

    const availableTopics = React.useMemo(() => selectedDiscipline?.topicsList || [], [selectedDiscipline]);

    if (!isOpen) return null;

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

        onLog(formatTime(actualElapsed), disciplineId, topicId, planId, revisionId);
    };

    const updateContext = (updates: Partial<TimerState['context']>) => {
        onUpdateContext({ ...timerState.context, ...updates });
    };

    const isTimerGoalLocked = timerState.mode === 'timer' && timerState.isActive;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-80 flex justify-center items-center z-50 p-4 backdrop-blur-sm" onClick={onClose}>
            <div
                className="bg-gray-800/90 border border-gray-700 rounded-xl shadow-2xl p-6 sm:p-8 w-full max-w-4xl text-white transform transition-all relative max-h-[95vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between gap-4 mb-4">
                    <h2 className="text-xl font-bold truncate">{selectedDiscipline?.name || 'Sessão de Estudo'}</h2>

                    <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                            type="button"
                            onClick={onToggleMute}
                            title={timerState.isMuted ? 'Mutado — clique para ativar o som' : 'Som: Ativo — clique para mutar'}
                            aria-label={timerState.isMuted ? 'Ativar som' : 'Mutar som'}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                timerState.isMuted
                                    ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                            }`}
                        >
                            {timerState.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                            <span className="hidden sm:inline">{timerState.isMuted ? 'Mutado' : 'Som: Ativo'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1 text-gray-500 hover:text-white transition-colors cursor-pointer"
                            aria-label="Fechar Sessão de Estudo"
                        >
                            <XIcon className="w-6 h-6" />
                        </button>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mb-6">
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
                        className="bg-gray-700 border border-gray-600 rounded px-3 py-1.5 text-sm max-w-[180px]"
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
                        className="bg-gray-700 border border-gray-600 rounded px-3 py-1.5 text-sm max-w-[210px]"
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
                        className="bg-gray-700 border border-gray-600 rounded px-3 py-1.5 text-sm max-w-[220px]"
                    >
                        <option value="" disabled>Tópico</option>
                        {availableTopics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                </div>

                <div className="text-center my-6 relative">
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

                    {/* Seção Meta do Alarme */}
                    <div className="bg-gray-900/60 border border-gray-700/80 rounded-xl px-4 py-3 mb-6 max-w-2xl mx-auto">
                        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5">
                            <div className="flex items-center gap-2">
                                <label htmlFor="alarm-goal-input" className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-300 whitespace-nowrap">
                                    <Bell className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Meta do Alarme:</span>
                                </label>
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
                                    className="w-24 bg-gray-800 border border-gray-600 rounded-lg px-2 py-1 text-center text-sm font-mono text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
                                />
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

                    {timerState.mode === 'timer' && !timerState.isActive && (
                        <div className="flex flex-col justify-center items-center mb-6 animate-fade-in">
                            <label className="text-xs font-bold text-emerald-400 uppercase mb-2">Definir Tempo (MM:SS ou HH:MM:SS)</label>
                            <input
                                type="text"
                                value={timerInput}
                                onChange={(e) => handleTimerInputChange(e.target.value)}
                                className="bg-gray-700 border border-gray-600 text-center text-3xl font-mono w-48 p-3 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                                placeholder="30:00"
                            />
                        </div>
                    )}

                    <div className="relative inline-block">
                        <p className="text-6xl sm:text-8xl font-mono font-bold tracking-widest text-emerald-400 drop-shadow-[0_0_15px_rgba(52,211,153,0.3)] tabular-nums">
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

                    {timerState.isAlarmRinging && (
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
                    )}
                </div>

                <div className="flex justify-center items-center gap-6 mt-10">
                    <button
                        type="button"
                        onClick={() => onReset()}
                        className="w-16 h-16 bg-gray-700 rounded-full flex items-center justify-center text-white shadow-lg hover:bg-gray-600 transition-colors cursor-pointer"
                        title="Reiniciar"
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
                    >
                        <PlusIcon className="w-8 h-8" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default StudyTimerModal;