import * as React from 'react';
import { Discipline, StudySession } from '../types';
import { PlusIcon, TrashIcon } from '../constants';

interface ManualCycleCreatorProps {
    allDisciplines: (Discipline & { planId: string; planName: string; })[];
    onBack: () => void;
    onSave: (sessions: StudySession[], weeklyHours: number) => void;
}

const ManualCycleCreator: React.FC<ManualCycleCreatorProps> = ({ allDisciplines, onBack, onSave }) => {
    const [weeklyHours, setWeeklyHours] = React.useState(20);
    const [sessions, setSessions] = React.useState<StudySession[]>([]);
    
    // Form state for adding a new session
    const [selectedDisciplineId, setSelectedDisciplineId] = React.useState<string>('');
    const [durationHours, setDurationHours] = React.useState<number>(1);
    const [durationMinutes, setDurationMinutes] = React.useState<number>(30);

    const totalSessionMinutes = durationHours * 60 + durationMinutes;

    const uniqueDisciplines = React.useMemo(() => {
        const seen = new Set<string>();
        return allDisciplines.filter(d => {
            if (seen.has(d.id)) return false;
            seen.add(d.id);
            return true;
        }).sort((a, b) => a.name.localeCompare(b.name));
    }, [allDisciplines]);

    const handleHoursChange = (rawValue: string) => {
        if (rawValue === '') {
            setDurationHours(0);
            return;
        }
        const parsed = parseInt(rawValue, 10);
        if (Number.isNaN(parsed)) return;
        setDurationHours(Math.max(0, Math.min(12, parsed)));
    };

    const handleMinutesChange = (rawValue: string) => {
        if (rawValue === '') {
            setDurationMinutes(0);
            return;
        }
        const parsed = parseInt(rawValue, 10);
        if (Number.isNaN(parsed)) return;
        const nonNegative = Math.max(0, parsed);
        if (nonNegative >= 60) {
            const normalizedTotal = Math.min(12 * 60 + 59, durationHours * 60 + nonNegative);
            setDurationHours(Math.floor(normalizedTotal / 60));
            setDurationMinutes(normalizedTotal % 60);
        } else {
            setDurationMinutes(nonNegative);
        }
    };

    const applyQuickDuration = (totalMins: number) => {
        setDurationHours(Math.floor(totalMins / 60));
        setDurationMinutes(totalMins % 60);
    };
    
    const handleAddSession = () => {
        if (!selectedDisciplineId || totalSessionMinutes <= 0) {
            return;
        }
        
        const discipline = uniqueDisciplines.find(d => d.id === selectedDisciplineId);
        if (!discipline) return;
        
        const newSession: StudySession = {
            id: `manual-session-${new Date().getTime()}`,
            disciplineName: discipline.name,
            disciplineColor: discipline.color,
            totalTime: totalSessionMinutes,
            studiedTime: 0,
            status: 'Pendente',
            planId: discipline.planId,
            disciplineId: discipline.id,
        };
        
        setSessions(prev => [...prev, newSession]);
        // Reset form
        setSelectedDisciplineId('');
        setDurationHours(1);
        setDurationMinutes(30);
    };
    
    const handleRemoveSession = (sessionId: string) => {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
    };

    const totalPlannedMinutes = React.useMemo(() => sessions.reduce((sum, s) => sum + s.totalTime, 0), [sessions]);
    const weeklyMinutes = weeklyHours * 60;
    const remainingMinutes = weeklyMinutes - totalPlannedMinutes;

    const formatMinutes = (mins: number) => {
        const hours = Math.floor(Math.abs(mins) / 60);
        const minutes = Math.abs(mins) % 60;
        const sign = mins < 0 ? "-" : "";
        return `${sign}${hours}h ${minutes}min`;
    };

    const formatSessionDuration = (totalMinutes: number) => {
        const safe = Math.max(0, Math.round(totalMinutes));
        const hours = Math.floor(safe / 60);
        const minutes = safe % 60;
        if (hours === 0) return `${minutes}min`;
        if (minutes === 0) return `${hours}h`;
        return `${hours}h ${minutes}min`;
    };

    const quickDurations = [
        { label: '45m', minutes: 45 },
        { label: '1h', minutes: 60 },
        { label: '1h 30m', minutes: 90 },
        { label: '2h', minutes: 120 },
    ];

    return (
        <div className="bg-gray-800 rounded-xl shadow-2xl p-8 w-full max-w-5xl mx-auto my-8">
            <div className="text-center">
                <h2 className="text-3xl font-bold mb-2">Criação de Ciclo Manual</h2>
                <p className="text-gray-400 mb-8">Adicione sessões de estudo para montar seu ciclo semanal.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Left Panel: Add Session & Summary */}
                <div className="flex flex-col gap-6">
                    <div className="bg-gray-900/50 p-6 rounded-lg">
                        <h3 className="text-xl font-bold mb-4 text-white">Adicionar Sessão</h3>
                        <div className="space-y-4">
                             <div>
                                <label className="block text-sm font-semibold text-gray-300 mb-2">Disciplina</label>
                                <select
                                    value={selectedDisciplineId}
                                    onChange={e => setSelectedDisciplineId(e.target.value)}
                                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                >
                                    <option value="" disabled>Selecione uma matéria</option>
                                    {uniqueDisciplines.map(d => (
                                        <option key={d.id} value={d.id}>{d.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-300 mb-2">Duração</label>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="relative">
                                        <input
                                            type="number"
                                            min={0}
                                            max={12}
                                            value={durationHours}
                                            onChange={e => handleHoursChange(e.target.value)}
                                            aria-label="Horas"
                                            className="w-full bg-gray-700 border border-gray-600 rounded-lg pl-4 pr-10 py-2 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                                            h
                                        </span>
                                    </div>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            min={0}
                                            max={59}
                                            step={5}
                                            value={durationMinutes}
                                            onChange={e => handleMinutesChange(e.target.value)}
                                            aria-label="Minutos"
                                            className="w-full bg-gray-700 border border-gray-600 rounded-lg pl-4 pr-12 py-2 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                                            min
                                        </span>
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-2 mt-2.5">
                                    {quickDurations.map(preset => {
                                        const isActive = totalSessionMinutes === preset.minutes;
                                        return (
                                            <button
                                                key={preset.label}
                                                type="button"
                                                onClick={() => applyQuickDuration(preset.minutes)}
                                                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                                    isActive
                                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60'
                                                        : 'bg-gray-800 hover:bg-gray-700 text-gray-300 border-gray-600'
                                                }`}
                                            >
                                                {preset.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            <button
                                onClick={handleAddSession}
                                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-2 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:bg-gray-500/50 disabled:cursor-not-allowed"
                                disabled={!selectedDisciplineId || totalSessionMinutes <= 0}
                            >
                                <PlusIcon className="w-5 h-5" />
                                Adicionar
                            </button>
                        </div>
                    </div>
                    
                    <div className="bg-gray-900/50 p-6 rounded-lg">
                        <h3 className="text-xl font-bold mb-4 text-white">Resumo Semanal</h3>
                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <label className="text-sm font-semibold text-gray-300">Meta de Horas</label>
                                <input
                                    type="number"
                                    value={weeklyHours}
                                    onChange={e => setWeeklyHours(Number(e.target.value))}
                                    className="w-24 bg-gray-700 border border-gray-600 text-right rounded-lg px-3 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                />
                            </div>
                            <div className="flex justify-between items-center text-gray-300">
                                <span>Tempo Planejado:</span>
                                <span className="font-bold text-white">{formatMinutes(totalPlannedMinutes)}</span>
                            </div>
                            <div className={`flex justify-between items-center ${remainingMinutes < 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                                <span>Tempo Restante:</span>
                                <span className="font-bold">{formatMinutes(remainingMinutes)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Panel: Session List */}
                <div>
                    <h3 className="text-xl font-bold mb-4 text-white">Sequência de Estudos ({sessions.length})</h3>
                    <div className="bg-gray-900/50 p-4 rounded-lg h-[60vh] overflow-y-auto space-y-3">
                         {sessions.length === 0 ? (
                            <div className="flex items-center justify-center h-full">
                                <p className="text-gray-500 text-center">Adicione sua primeira sessão de estudo.</p>
                            </div>
                        ) : (
                            sessions.map((session) => (
                                <div key={session.id} className="bg-gray-700 rounded-lg p-3 flex justify-between items-center animate-fade-in border-l-4" style={{borderColor: session.disciplineColor}}>
                                    <div>
                                        <p className="font-bold text-white">{session.disciplineName}</p>
                                        <p className="text-sm text-gray-400">{formatSessionDuration(session.totalTime)}</p>
                                    </div>
                                    <button onClick={() => handleRemoveSession(session.id)} className="text-red-500 hover:text-red-400 p-1 rounded-full">
                                        <TrashIcon className="w-5 h-5"/>
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

             <div className="flex justify-between items-center mt-10">
                <button
                    onClick={onBack}
                    className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-6 rounded-lg transition-colors"
                >
                    Voltar
                </button>
                <button
                    onClick={() => onSave(sessions, weeklyHours)}
                    className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-2 px-6 rounded-lg transition-colors disabled:bg-gray-500/50 disabled:cursor-not-allowed"
                    disabled={sessions.length === 0}
                >
                    Salvar Ciclo
                </button>
            </div>
        </div>
    );
};

export default ManualCycleCreator;