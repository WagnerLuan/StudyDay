import * as React from 'react';
import { Simulado, SimuladoDiscipline, StudyPlan } from '../types';
import { XIcon, TrashIcon } from '../constants';
import { ArrowUpDown, ArrowDownAZ, ArrowUpZA } from 'lucide-react';

interface RegistrarSimuladoModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (simulado: Omit<Simulado, 'id'> & { id?: string }) => void;
    plans: StudyPlan[];
    simuladoToEdit?: Simulado | null;
    defaultPlanId?: string;
}

const buildDisciplinesForPlan = (plan?: StudyPlan): SimuladoDiscipline[] => {
    if (!plan) return [];
    const timestamp = Date.now();
    return plan.disciplines.map((d, index) => ({
        id: `disc-${index}-${timestamp}`,
        name: d.name,
        weight: 1,
        totalQuestions: 0,
        correctAnswers: 0,
        incorrectAnswers: 0,
        blankAnswers: 0
    }));
};

const RegistrarSimuladoModal: React.FC<RegistrarSimuladoModalProps> = ({ isOpen, onClose, onSave, plans, simuladoToEdit, defaultPlanId }) => {
    const [planId, setPlanId] = React.useState('');
    const [date, setDate] = React.useState(new Date().toISOString().split('T')[0]);
    const [name, setName] = React.useState('');
    const [examStyle, setExamStyle] = React.useState<'Múltipla Escolha' | 'Certo/Errado'>('Múltipla Escolha');
    const [examBoard, setExamBoard] = React.useState('');
    const [timeSpent, setTimeSpent] = React.useState('00:00:00');
    const [disciplines, setDisciplines] = React.useState<SimuladoDiscipline[]>([]);
    const [sortOrder, setSortOrder] = React.useState<'default' | 'asc' | 'desc'>('default');

    React.useEffect(() => {
        if (isOpen) {
            setSortOrder('default');
            if (simuladoToEdit) {
                setPlanId(simuladoToEdit.plan_id);
                setDate(simuladoToEdit.date);
                setName(simuladoToEdit.name);
                setExamStyle(simuladoToEdit.examStyle);
                setExamBoard(simuladoToEdit.examBoard);
                setTimeSpent(simuladoToEdit.timeSpent);
                setDisciplines(simuladoToEdit.disciplines);
            } else {
                const resolvedPlanId =
                    defaultPlanId && plans.some(p => p.id === defaultPlanId)
                        ? defaultPlanId
                        : plans.length > 0
                          ? plans[0].id
                          : '';
                const selectedPlan = plans.find(p => p.id === resolvedPlanId);
                setPlanId(resolvedPlanId);
                setDate(new Date().toISOString().split('T')[0]);
                setName('');
                setExamStyle('Múltipla Escolha');
                setExamBoard('');
                setTimeSpent('00:00:00');
                setDisciplines(buildDisciplinesForPlan(selectedPlan));
            }
        }
    }, [isOpen, simuladoToEdit, plans, defaultPlanId]);

    const handlePlanChange = (nextPlanId: string) => {
        setPlanId(nextPlanId);
        if (!simuladoToEdit) {
            const selectedPlan = plans.find(p => p.id === nextPlanId);
            setDisciplines(buildDisciplinesForPlan(selectedPlan));
        }
    };

    const handleDisciplineChange = (id: string, field: keyof SimuladoDiscipline, value: string | number) => {
        const parsed = value === '' ? 0 : Number(value);
        const safeVal = isNaN(parsed) ? 0 : Math.max(0, parsed);
        setDisciplines(prev =>
            prev.map(d => {
                if (d.id !== id) return d;
                const updated = { ...d, [field]: safeVal };
                const c = Math.max(0, Number(updated.correctAnswers) || 0);
                const i = Math.max(0, Number(updated.incorrectAnswers) || 0);
                const b = Math.max(0, Number(updated.blankAnswers) || 0);
                return {
                    ...updated,
                    totalQuestions: c + i + b,
                };
            })
        );
    };

    const handleRemoveDiscipline = (id: string) => {
        setDisciplines(prev => prev.filter(d => d.id !== id));
    };

    const handleToggleSortOrder = () => {
        setSortOrder(prev => {
            if (prev === 'default') return 'asc';
            if (prev === 'asc') return 'desc';
            return 'default';
        });
    };

    const displayedDisciplines = React.useMemo(() => {
        if (sortOrder === 'asc') {
            return [...disciplines].sort((a, b) =>
                a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
            );
        }
        if (sortOrder === 'desc') {
            return [...disciplines].sort((a, b) =>
                b.name.localeCompare(a.name, 'pt-BR', { sensitivity: 'base' })
            );
        }
        return disciplines;
    }, [disciplines, sortOrder]);

    // Cálculo em tempo real dos totais acumulados de todas as disciplinas
    const totals = React.useMemo(() => {
        let totalQuestions = 0;
        let totalCorrect = 0;
        let totalIncorrect = 0;
        let totalBlank = 0;
        let totalPoints = 0;
        let maxPossiblePoints = 0;
        let hasCustomWeights = false;

        disciplines.forEach(d => {
            const weight = Number(d.weight) || 0;
            if (weight !== 1) hasCustomWeights = true;
            const c = Math.max(0, Number(d.correctAnswers) || 0);
            const i = Math.max(0, Number(d.incorrectAnswers) || 0);
            const b = Math.max(0, Number(d.blankAnswers) || 0);
            const q = c + i + b;

            totalQuestions += q;
            totalCorrect += c;
            totalIncorrect += i;
            totalBlank += b;
            totalPoints += weight * c;
            maxPossiblePoints += weight * q;
        });

        // Aproveitamento geral com tratamento estrito de divisão por zero
        let performance = 0;
        if (hasCustomWeights && maxPossiblePoints > 0) {
            performance = (totalPoints / maxPossiblePoints) * 100;
        } else if (totalQuestions > 0) {
            performance = (totalCorrect / totalQuestions) * 100;
        }

        return {
            totalQuestions,
            totalCorrect,
            totalIncorrect,
            totalBlank,
            totalPoints,
            performance: isNaN(performance) ? 0 : performance
        };
    }, [disciplines]);

    const handleSave = () => {
        if (!planId) {
            alert('Selecione um plano de estudo.');
            return;
        }
        if (!name.trim()) {
            alert('Informe o nome do simulado.');
            return;
        }
        const normalizedDisciplines: SimuladoDiscipline[] = disciplines.map(d => {
            const c = Math.max(0, Number(d.correctAnswers) || 0);
            const i = Math.max(0, Number(d.incorrectAnswers) || 0);
            const b = Math.max(0, Number(d.blankAnswers) || 0);
            return {
                ...d,
                correctAnswers: c,
                incorrectAnswers: i,
                blankAnswers: b,
                totalQuestions: c + i + b,
            };
        });
        onSave({ 
            id: simuladoToEdit?.id,
            plan_id: planId, 
            date, 
            name, 
            examStyle, 
            examBoard, 
            timeSpent, 
            disciplines: normalizedDisciplines 
        });
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex justify-center items-center z-50 p-4" onClick={onClose}>
            <div 
                className="bg-gray-800 rounded-xl shadow-2xl w-full max-w-7xl text-white transform transition-all flex flex-col max-h-[95vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <header className="p-4 flex justify-between items-center border-b border-gray-700 bg-gray-900/50 rounded-t-xl">
                    <h2 className="text-2xl font-bold text-emerald-400">{simuladoToEdit ? 'Editar Simulado' : 'Registrar Novo Simulado'}</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white cursor-pointer"><XIcon /></button>
                </header>

                <main className="p-6 space-y-6 overflow-y-auto">
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                        <div className="md:col-span-2">
                            <label className="text-xs font-bold text-gray-400 uppercase">Plano de Estudo</label>
                            <select 
                                value={planId} 
                                onChange={e => handlePlanChange(e.target.value)} 
                                className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-emerald-500 focus:border-emerald-500"
                                disabled={!!simuladoToEdit}
                            >
                                <option value="" disabled>Selecione um plano</option>
                                {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-400 uppercase">Data</label>
                            <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-emerald-500 focus:border-emerald-500"/>
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-xs font-bold text-gray-400 uppercase">Nome do Simulado</label>
                            <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Simulado 01 - PC-SP" className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-emerald-500 focus:border-emerald-500"/>
                        </div>
                        <div>
                             <label className="text-xs font-bold text-gray-400 uppercase">Estilo de Prova</label>
                             <select value={examStyle} onChange={e => setExamStyle(e.target.value as any)} className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-emerald-500 focus:border-emerald-500">
                                <option>Múltipla Escolha</option>
                                <option>Certo/Errado</option>
                             </select>
                        </div>
                         <div>
                            <label className="text-xs font-bold text-gray-400 uppercase">Banca</label>
                            <input type="text" value={examBoard} onChange={e => setExamBoard(e.target.value)} placeholder="Ex: FGV" className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-emerald-500 focus:border-emerald-500"/>
                        </div>
                         <div>
                            <label className="text-xs font-bold text-gray-400 uppercase">Tempo Gasto</label>
                            <input type="text" value={timeSpent} onChange={e => setTimeSpent(e.target.value)} placeholder="HH:MM:SS" className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-emerald-500 focus:border-emerald-500"/>
                        </div>
                    </div>

                    <div className="overflow-x-auto max-h-[55vh] overflow-y-auto rounded-xl border border-gray-700 bg-gray-900/40 relative">
                        <table className="w-full text-left text-sm border-collapse">
                            <thead className="bg-gray-900 sticky top-0 z-10 border-b border-gray-700 shadow-xs">
                                <tr>
                                    <th className="p-3 w-2/5 font-semibold text-gray-300">
                                        <button
                                            type="button"
                                            onClick={handleToggleSortOrder}
                                            className="inline-flex items-center gap-2 group cursor-pointer select-none focus:outline-none"
                                            title={
                                                sortOrder === 'default'
                                                    ? 'Ordenar disciplinas de A a Z'
                                                    : sortOrder === 'asc'
                                                      ? 'Ordenar disciplinas de Z a A'
                                                      : 'Voltar para a ordem original do plano'
                                            }
                                            aria-label={
                                                sortOrder === 'default'
                                                    ? 'Disciplina: ordem original. Clique para ordenar de A a Z.'
                                                    : sortOrder === 'asc'
                                                      ? 'Disciplina: ordenada de A a Z. Clique para ordenar de Z a A.'
                                                      : 'Disciplina: ordenada de Z a A. Clique para voltar à ordem original.'
                                            }
                                        >
                                            <span className="group-hover:text-white transition-colors">Disciplina</span>
                                            {sortOrder === 'default' && (
                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-800/80 text-slate-400 border border-slate-700/80 group-hover:text-slate-200 transition-colors">
                                                    <ArrowUpDown className="w-3 h-3" />
                                                    A-Z
                                                </span>
                                            )}
                                            {sortOrder === 'asc' && (
                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 transition-colors">
                                                    <ArrowDownAZ className="w-3.5 h-3.5" />
                                                    A-Z
                                                </span>
                                            )}
                                            {sortOrder === 'desc' && (
                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 transition-colors">
                                                    <ArrowUpZA className="w-3.5 h-3.5" />
                                                    Z-A
                                                </span>
                                            )}
                                        </button>
                                    </th>
                                    <th className="p-3 text-center font-semibold text-gray-300">Peso</th>
                                    <th className="p-3 text-center font-semibold text-gray-300">Certas</th>
                                    <th className="p-3 text-center font-semibold text-gray-300">Erradas</th>
                                    <th className="p-3 text-center font-semibold text-gray-300">Brancas</th>
                                    <th className="p-3 text-center font-semibold text-gray-300">Qtd.</th>
                                    <th className="p-3 text-center font-semibold text-gray-300">Pontos</th>
                                    <th className="p-3 text-center font-semibold text-gray-300">Aprov.</th>
                                    <th className="p-3 text-center font-semibold text-gray-300">Ação</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700/60">
                                {displayedDisciplines.map(d => {
                                    const weight = Number(d.weight) || 0;
                                    const correctQ = Math.max(0, Number(d.correctAnswers) || 0);
                                    const incorrectQ = Math.max(0, Number(d.incorrectAnswers) || 0);
                                    const blankQ = Math.max(0, Number(d.blankAnswers) || 0);
                                    const totalQ = correctQ + incorrectQ + blankQ;
                                    const pontos = weight * correctQ;
                                    const aproveitamento = totalQ > 0 ? (correctQ / totalQ) * 100 : 0;
                                    return (
                                        <tr key={d.id} className="hover:bg-gray-750/50 transition-colors">
                                            <td className="p-2.5 font-semibold text-white">{d.name}</td>
                                            <td className="p-2 text-center">
                                                <input 
                                                    type="number" 
                                                    min={0}
                                                    value={d.weight} 
                                                    onFocus={e => e.target.select()}
                                                    onChange={e => handleDisciplineChange(d.id, 'weight', e.target.value)} 
                                                    className="w-16 bg-gray-700 text-center p-2 rounded-md border border-gray-600 focus:ring-1 focus:ring-emerald-500"
                                                />
                                            </td>
                                            <td className="p-2 text-center">
                                                <input 
                                                    type="number" 
                                                    min={0}
                                                    value={d.correctAnswers} 
                                                    onFocus={e => e.target.select()}
                                                    onChange={e => handleDisciplineChange(d.id, 'correctAnswers', e.target.value)} 
                                                    className="w-16 bg-green-950/60 text-green-300 text-center p-2 rounded-md border border-green-700 focus:ring-1 focus:ring-green-500"
                                                />
                                            </td>
                                            <td className="p-2 text-center">
                                                <input 
                                                    type="number" 
                                                    min={0}
                                                    value={d.incorrectAnswers} 
                                                    onFocus={e => e.target.select()}
                                                    onChange={e => handleDisciplineChange(d.id, 'incorrectAnswers', e.target.value)} 
                                                    className="w-16 bg-red-950/60 text-red-300 text-center p-2 rounded-md border border-red-700 focus:ring-1 focus:ring-red-500"
                                                />
                                            </td>
                                            <td className="p-2 text-center">
                                                <input 
                                                    type="number" 
                                                    min={0}
                                                    value={d.blankAnswers} 
                                                    onFocus={e => e.target.select()}
                                                    onChange={e => handleDisciplineChange(d.id, 'blankAnswers', e.target.value)} 
                                                    className="w-16 bg-gray-700 text-center p-2 rounded-md border border-gray-600 focus:ring-1 focus:ring-emerald-500"
                                                />
                                            </td>
                                            <td className="p-2 text-center">
                                                <span className="inline-block min-w-12 px-2.5 py-1.5 rounded-md bg-slate-800/80 border border-slate-700 font-bold text-slate-100">
                                                    {totalQ}
                                                </span>
                                            </td>
                                            <td className="p-2 text-center font-bold text-yellow-400">{pontos}</td>
                                            <td className="p-2 text-center font-bold text-white">{aproveitamento.toFixed(0)}%</td>
                                            <td className="p-2 text-center">
                                                <button
                                                    type="button"
                                                    tabIndex={-1}
                                                    onClick={() => handleRemoveDiscipline(d.id)}
                                                    className="text-red-500 hover:text-red-400 p-1.5 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                                    title="Remover disciplina"
                                                    aria-label={`Remover disciplina ${d.name}`}
                                                >
                                                    <TrashIcon className="w-5 h-5"/>
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            {disciplines.length > 0 && (
                                <tfoot className="sticky bottom-0 z-20 bg-gray-900 border-t-2 border-emerald-500 shadow-[0_-4px_16px_rgba(0,0,0,0.6)]">
                                    <tr className="bg-gray-900">
                                        <td className="p-3 font-extrabold text-white text-sm uppercase tracking-wider bg-gray-900">
                                            TOTAL GERAL
                                        </td>
                                        <td className="p-3 text-center text-gray-400 font-semibold bg-gray-900">
                                            -
                                        </td>
                                        <td className="p-3 text-center bg-gray-900">
                                            <span className="inline-block min-w-16 px-2.5 py-1.5 bg-green-950/70 text-green-300 font-bold text-sm rounded-md border border-green-700/70 shadow-inner">
                                                {totals.totalCorrect}
                                            </span>
                                        </td>
                                        <td className="p-3 text-center bg-gray-900">
                                            <span className="inline-block min-w-16 px-2.5 py-1.5 bg-red-950/70 text-red-300 font-bold text-sm rounded-md border border-red-700/70 shadow-inner">
                                                {totals.totalIncorrect}
                                            </span>
                                        </td>
                                        <td className="p-3 text-center bg-gray-900">
                                            <span className="inline-block min-w-16 px-2.5 py-1.5 bg-gray-800 text-gray-300 font-bold text-sm rounded-md border border-gray-600 shadow-inner">
                                                {totals.totalBlank}
                                            </span>
                                        </td>
                                        <td className="p-3 text-center bg-gray-900">
                                            <span className="inline-block min-w-16 px-2.5 py-1.5 bg-slate-800 text-slate-100 font-bold text-sm rounded-md border border-slate-600 shadow-inner">
                                                {totals.totalQuestions}
                                            </span>
                                        </td>
                                        <td className="p-3 text-center font-extrabold text-yellow-400 text-base bg-gray-900">
                                            {totals.totalPoints}
                                        </td>
                                        <td className="p-3 text-center bg-gray-900">
                                            <span className="inline-block px-3 py-1.5 bg-emerald-500/20 text-emerald-400 font-black text-sm rounded-md border border-emerald-500/50 shadow-sm">
                                                {totals.totalQuestions > 0 ? (totals.performance % 1 === 0 ? totals.performance.toFixed(0) : totals.performance.toFixed(1)) : 0}%
                                            </span>
                                        </td>
                                        <td className="p-3 text-center bg-gray-900"></td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                        {disciplines.length === 0 && (
                            <p className="text-center text-gray-500 py-8">Selecione um plano para carregar as disciplinas.</p>
                        )}
                    </div>
                </main>

                <footer className="p-4 flex justify-end gap-4 border-t border-gray-700 bg-gray-900/50 rounded-b-xl">
                    <button onClick={onClose} className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-6 rounded-lg transition-colors">Cancelar</button>
                    <button onClick={handleSave} className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-2 px-6 rounded-lg transition-colors">Salvar Simulado</button>
                </footer>
            </div>
        </div>
    );
};

export default RegistrarSimuladoModal;