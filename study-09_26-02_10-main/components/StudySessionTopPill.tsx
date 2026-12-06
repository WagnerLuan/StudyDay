import * as React from 'react';
import { ClockIcon } from '../constants';

interface StudySessionTopPillProps {
    displayTime: number;
    isActive: boolean;
    isPaused: boolean;
    onClick: () => void;
}

const formatTimeHHMMSS = (totalSeconds: number): string => {
    const safeSeconds = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const seconds = safeSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const StudySessionTopPill: React.FC<StudySessionTopPillProps> = ({
    displayTime,
    isActive,
    isPaused,
    onClick,
}) => {
    const isRunning = isActive && !isPaused;
    const hasActiveSession = isActive;

    if (isRunning) {
        return (
            <button
                type="button"
                onClick={onClick}
                title="Abrir Sessão de Estudo"
                className="rounded-full px-3.5 py-1.5 text-sm font-medium transition-all inline-flex items-center gap-2 cursor-pointer bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-400 border border-emerald-500/40 whitespace-nowrap"
            >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" aria-hidden="true" />
                <ClockIcon className="w-4 h-4 flex-shrink-0" />
                <span className="font-mono tabular-nums">{formatTimeHHMMSS(displayTime)}</span>
            </button>
        );
    }

    if (hasActiveSession) {
        return (
            <button
                type="button"
                onClick={onClick}
                title="Sessão pausada — clique para abrir"
                className="rounded-full px-3.5 py-1.5 text-sm font-medium transition-all inline-flex items-center gap-2 cursor-pointer bg-amber-950/50 hover:bg-amber-900/50 text-amber-400 border border-amber-500/40 whitespace-nowrap"
            >
                <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" aria-hidden="true" />
                <ClockIcon className="w-4 h-4 flex-shrink-0" />
                <span className="font-mono tabular-nums">{formatTimeHHMMSS(displayTime)}</span>
            </button>
        );
    }

    return (
        <button
            type="button"
            onClick={onClick}
            title="Iniciar Sessão de Estudo"
            className="rounded-full px-3.5 py-1.5 text-sm font-medium transition-all inline-flex items-center gap-2 cursor-pointer bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700 whitespace-nowrap"
        >
            <ClockIcon className="w-4 h-4 flex-shrink-0" />
            <span>Sessão de Estudo</span>
        </button>
    );
};

export default StudySessionTopPill;
