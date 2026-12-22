"use client";

import * as React from 'react';
import { ChevronDown, Search, Check, X, RefreshCw, Layers, ClipboardCheck, BookOpen, Clock } from 'lucide-react';
import { XIcon, CheckIcon } from '../constants';
import { StudyPlan, Discipline, StudyBlock } from '../types';
import { sortTopics, computeHierarchicalNumbers, detectSubtopicFromLine, stripTopicPrefix } from '../src/utils/topicUtils';

interface AddBlockModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (block: Partial<StudyBlock>, repeatDays?: number[]) => void;
    plans: StudyPlan[];
    dayOfWeek: number;
    selectedDateStr: string; // Nova prop: data do dia clicado
    blockToEdit?: StudyBlock | null;
    defaultPlanId?: string;
}

const CATEGORIES = ['Teoria', 'Revisão', 'Questões', 'Leitura de Lei', 'Jurisprudência', 'Vídeoaulas'];
const WEEK_DAYS = [
    { id: 1, name: 'Seg' },
    { id: 2, name: 'Ter' },
    { id: 3, name: 'Qua' },
    { id: 4, name: 'Qui' },
    { id: 5, name: 'Sex' },
    { id: 6, name: 'Sáb' },
    { id: 0, name: 'Dom' },
];

const SPECIAL_OPTIONS = [
    { id: 'special_revisao', name: 'Revisão Geral', Icon: RefreshCw },
    { id: 'special_todas', name: 'Todas as Disciplinas', Icon: Layers },
    { id: 'special_simulado', name: 'Revisão de Simulado', Icon: ClipboardCheck },
] as const;

const DURATION_PRESETS = [
    { label: '30m', value: '00:30', minutes: 30 },
    { label: '45m', value: '00:45', minutes: 45 },
    { label: '1h', value: '01:00', minutes: 60 },
    { label: '1h30', value: '01:30', minutes: 90 },
    { label: '2h', value: '02:00', minutes: 120 },
] as const;

const formatMinutesToHHMM = (totalMinutes: number): string => {
    const safe = Math.max(0, Math.floor(Number(totalMinutes) || 0));
    const hours = Math.floor(safe / 60);
    const minutes = safe % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

const parseDurationInputToMinutes = (raw: string): number => {
    const trimmed = raw.trim();
    if (!trimmed) return 0;

    if (trimmed.includes(':')) {
        const [rawH = '0', rawM = '0'] = trimmed.split(':');
        const h = Number(rawH.replace(/\D/g, '') || '0');
        const m = Number(rawM.replace(/\D/g, '') || '0');
        if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || m < 0 || m > 59) {
            return 0;
        }
        return h * 60 + m;
    }

    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return 0;
    if (digits.length <= 2) {
        const m = Number(digits);
        return m >= 0 && m <= 59 ? m : 0;
    }
    const h = Number(digits.slice(0, digits.length - 2));
    const m = Number(digits.slice(-2));
    if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || m < 0 || m > 59) {
        return 0;
    }
    return h * 60 + m;
};

const applyDurationMask = (raw: string): string => {
    if (raw.includes(':')) {
        const parts = raw.split(':');
        const h = (parts[0] || '').replace(/\D/g, '').slice(0, 2);
        let m = (parts[1] || '').replace(/\D/g, '').slice(0, 2);
        if (m.length === 2 && Number(m) > 59) {
            m = '59';
        }
        return `${h}:${m}`;
    }

    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    const h = digits.slice(0, digits.length - 2);
    let m = digits.slice(-2);
    if (Number(m) > 59) {
        m = '59';
    }
    return `${h}:${m}`;
};

const normalizeDurationOnBlur = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '00:00';

    if (trimmed.includes(':')) {
        const [rawH = '', rawM = ''] = trimmed.split(':');
        const hNum = Number(rawH.replace(/\D/g, '') || '0');
        let mNum = Number(rawM.replace(/\D/g, '') || '0');
        if (mNum > 59) mNum = 59;
        return `${String(Math.min(99, Math.max(0, hNum))).padStart(2, '0')}:${String(Math.max(0, mNum)).padStart(2, '0')}`;
    }

    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return '00:00';
    if (digits.length <= 2) {
        const mNum = Math.min(59, Number(digits));
        return `00:${String(mNum).padStart(2, '0')}`;
    }
    const hNum = Math.min(99, Number(digits.slice(0, digits.length - 2)));
    const mNum = Math.min(59, Number(digits.slice(-2)));
    return `${String(hNum).padStart(2, '0')}:${String(mNum).padStart(2, '0')}`;
};

const AddBlockModal: React.FC<AddBlockModalProps> = ({ isOpen, onClose, onSave, plans, dayOfWeek, selectedDateStr, blockToEdit, defaultPlanId }) => {
    const [selectedPlanId, setSelectedPlanId] = React.useState('');
    const [selectedDisciplineId, setSelectedDisciplineId] = React.useState('');
    const [selectedTopicId, setSelectedTopicId] = React.useState('');
    const [duration, setDuration] = React.useState('00:50');
    const [startTime, setStartTime] = React.useState('');
    const [selectedCategories, setSelectedCategories] = React.useState<string[]>(['Teoria']);
    const [observations, setObservations] = React.useState('');
    const [repeatDays, setRepeatDays] = React.useState<number[]>([]);
    const [isDisciplineDropdownOpen, setIsDisciplineDropdownOpen] = React.useState(false);
    const [disciplineSearchQuery, setDisciplineSearchQuery] = React.useState('');
    const disciplineComboboxRef = React.useRef<HTMLDivElement>(null);
    const disciplineSearchInputRef = React.useRef<HTMLInputElement>(null);
    const disciplineDropdownRef = React.useRef<HTMLDivElement>(null);
    const [isTopicDropdownOpen, setIsTopicDropdownOpen] = React.useState(false);
    const [topicSearchQuery, setTopicSearchQuery] = React.useState('');
    const topicComboboxRef = React.useRef<HTMLDivElement>(null);
    const topicSearchInputRef = React.useRef<HTMLInputElement>(null);
    const topicDropdownRef = React.useRef<HTMLDivElement>(null);

    const allDisciplines = React.useMemo(() => {
        return plans.flatMap(p => p.disciplines.map(d => ({ ...d, planId: p.id, planName: p.name })));
    }, [plans]);

    const filteredDisciplines = React.useMemo(() => {
        if (!selectedPlanId) return allDisciplines;
        return allDisciplines.filter(d => d.planId === selectedPlanId);
    }, [selectedPlanId, allDisciplines]);

    const selectedDiscipline = React.useMemo(() => {
        return allDisciplines.find(d => d.id === selectedDisciplineId);
    }, [allDisciplines, selectedDisciplineId]);

    const availableTopics = React.useMemo(() => {
        return selectedDiscipline?.topicsList || [];
    }, [selectedDiscipline]);

    const normalizeForSearch = React.useCallback((text: string) => {
        return text
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
    }, []);

    const filteredSpecialOptions = React.useMemo(() => {
        const normalizedQuery = normalizeForSearch(disciplineSearchQuery);
        if (!normalizedQuery) return SPECIAL_OPTIONS;
        return SPECIAL_OPTIONS.filter(opt =>
            normalizeForSearch(opt.name).includes(normalizedQuery)
        );
    }, [disciplineSearchQuery, normalizeForSearch]);

    const filteredPlanDisciplinesForSearch = React.useMemo(() => {
        const normalizedQuery = normalizeForSearch(disciplineSearchQuery);
        if (!normalizedQuery) return filteredDisciplines;
        return filteredDisciplines.filter(d => {
            const haystack = selectedPlanId
                ? normalizeForSearch(d.name)
                : normalizeForSearch(`${d.name} ${d.planName}`);
            return haystack.includes(normalizedQuery);
        });
    }, [filteredDisciplines, disciplineSearchQuery, normalizeForSearch, selectedPlanId]);

    const selectedSpecialOption = React.useMemo(
        () => SPECIAL_OPTIONS.find(opt => opt.id === selectedDisciplineId),
        [selectedDisciplineId]
    );

    React.useEffect(() => {
        if (!isDisciplineDropdownOpen) {
            setDisciplineSearchQuery('');
            return;
        }

        const focusTimer = setTimeout(() => {
            disciplineSearchInputRef.current?.focus();
            disciplineDropdownRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }, 20);

        const handleClickOutside = (event: MouseEvent) => {
            if (
                disciplineComboboxRef.current &&
                !disciplineComboboxRef.current.contains(event.target as Node)
            ) {
                setIsDisciplineDropdownOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setIsDisciplineDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown, true);
        return () => {
            clearTimeout(focusTimer);
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [isDisciplineDropdownOpen]);

    const hierarchicalTopics = React.useMemo(() => {
        const ordered = sortTopics(availableTopics).map(t => ({
            ...t,
            isSubtopic: t.isSubtopic ?? detectSubtopicFromLine(t.name),
            cleanName: t.cleanName ?? (stripTopicPrefix(t.name) || t.name.trim()),
        }));
        const numbered = computeHierarchicalNumbers(ordered);

        let lastParentId: string | null = null;
        return numbered.map(t => {
            if (!t.isSubtopic) {
                lastParentId = t.id;
            }
            const fullLabel = `${t.displayNumber} ${t.cleanName}`.trim();
            return {
                ...t,
                parentId: t.isSubtopic ? lastParentId : null,
                fullLabel,
            };
        });
    }, [availableTopics]);

    const filteredHierarchicalTopics = React.useMemo(() => {
        const normalizedQuery = normalizeForSearch(topicSearchQuery);
        if (!normalizedQuery) return hierarchicalTopics;

        const matchingIds = new Set<string>();
        const parentContextIds = new Set<string>();

        hierarchicalTopics.forEach(item => {
            const haystack = normalizeForSearch(`${item.displayNumber} ${item.cleanName} ${item.name}`);
            if (haystack.includes(normalizedQuery)) {
                matchingIds.add(item.id);
                if (item.isSubtopic && item.parentId) {
                    parentContextIds.add(item.parentId);
                }
            }
        });

        return hierarchicalTopics.filter(
            item => matchingIds.has(item.id) || parentContextIds.has(item.id)
        );
    }, [hierarchicalTopics, topicSearchQuery, normalizeForSearch]);

    const selectedTopicDisplay = React.useMemo(() => {
        if (!selectedTopicId) return 'Sem tópico específico';
        const match = hierarchicalTopics.find(t => t.id === selectedTopicId);
        return match ? match.fullLabel : 'Sem tópico específico';
    }, [selectedTopicId, hierarchicalTopics]);

    React.useEffect(() => {
        if (!isTopicDropdownOpen) {
            setTopicSearchQuery('');
            return;
        }

        const focusTimer = setTimeout(() => {
            topicSearchInputRef.current?.focus();
            topicDropdownRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }, 20);

        const handleClickOutside = (event: MouseEvent) => {
            if (
                topicComboboxRef.current &&
                !topicComboboxRef.current.contains(event.target as Node)
            ) {
                setIsTopicDropdownOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setIsTopicDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown, true);
        return () => {
            clearTimeout(focusTimer);
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [isTopicDropdownOpen]);

    React.useEffect(() => {
        if (isOpen) {
            if (blockToEdit) {
                const disc = allDisciplines.find(d => d.id === blockToEdit.discipline_id);
                setSelectedPlanId(disc?.planId || blockToEdit.plan_id || '');
                
                if (blockToEdit.name?.startsWith('⭐ ')) {
                    const specialName = blockToEdit.name.replace('⭐ ', '');
                    const foundSpecial = SPECIAL_OPTIONS.find(opt => opt.name === specialName);
                    setSelectedDisciplineId(foundSpecial?.id || blockToEdit.discipline_id);
                    setObservations('');
                } else {
                    setSelectedDisciplineId(blockToEdit.discipline_id);
                    setObservations(blockToEdit.name || '');
                }

                setSelectedTopicId(blockToEdit.topic_id || '');
                setDuration(formatMinutesToHHMM(blockToEdit.duration_minutes));
                setStartTime(blockToEdit.start_time || '');
                
                if (Array.isArray(blockToEdit.type)) {
                    setSelectedCategories(blockToEdit.type);
                } else if (typeof blockToEdit.type === 'string') {
                    try {
                        const parsed = JSON.parse(blockToEdit.type);
                        setSelectedCategories(Array.isArray(parsed) ? parsed : [blockToEdit.type]);
                    } catch (e) {
                        setSelectedCategories(blockToEdit.type.split(',').map(c => c.trim()));
                    }
                } else {
                    setSelectedCategories(['Teoria']);
                }
                
                setRepeatDays([]); 
            } else {
                const hasValidDefault = Boolean(defaultPlanId && plans.some(p => p.id === defaultPlanId));
                setSelectedPlanId(hasValidDefault ? defaultPlanId! : (plans.length > 0 ? plans[0].id : ''));
                setSelectedDisciplineId('');
                setSelectedTopicId('');
                setDuration('00:50');
                setStartTime('');
                setSelectedCategories(['Teoria']);
                setObservations('');
                setRepeatDays([]);
            }
            setIsDisciplineDropdownOpen(false);
            setDisciplineSearchQuery('');
            setIsTopicDropdownOpen(false);
            setTopicSearchQuery('');
        }
    }, [isOpen, blockToEdit, plans, allDisciplines, defaultPlanId]);

    if (!isOpen) return null;

    const toggleCategory = (cat: string) => {
        setSelectedCategories(prev => 
            prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
        );
    };

    const toggleRepeatDay = (dayId: number) => {
        setRepeatDays(prev => 
            prev.includes(dayId) ? prev.filter(d => d !== dayId) : [...prev, dayId]
        );
    };

    const handlePlanChange = (planId: string) => {
        setSelectedPlanId(planId);
        if (selectedDisciplineId && !selectedDisciplineId.startsWith('special')) {
            const currentDisc = allDisciplines.find(d => d.id === selectedDisciplineId);
            if (planId && currentDisc?.planId !== planId) {
                setSelectedDisciplineId('');
                setSelectedTopicId('');
                setIsTopicDropdownOpen(false);
                setTopicSearchQuery('');
            }
        }
    };

    const handleDisciplineChange = (disciplineId: string) => {
        setSelectedDisciplineId(disciplineId);
        setSelectedTopicId('');
        setIsDisciplineDropdownOpen(false);
        setDisciplineSearchQuery('');
        setIsTopicDropdownOpen(false);
        setTopicSearchQuery('');
    };

    const handleSave = () => {
        if (!selectedDisciplineId) {
            alert('Selecione uma disciplina ou opção especial.');
            return;
        }
        if (selectedCategories.length === 0) {
            alert('Selecione pelo menos uma categoria.');
            return;
        }
        const durationMinutes = parseDurationInputToMinutes(duration);
        if (durationMinutes <= 0) {
            alert('Por favor, informe uma duração válida maior que 00:00.');
            return;
        }

        const isSpecial = SPECIAL_OPTIONS.some(opt => opt.id === selectedDisciplineId);
        let finalDisciplineId = selectedDisciplineId;
        let finalName = observations;
        let finalTopicId = selectedTopicId;
        let finalTopicName = undefined;

        if (isSpecial) {
            const specialOpt = SPECIAL_OPTIONS.find(opt => opt.id === selectedDisciplineId);
            finalName = `⭐ ${specialOpt?.name}`;
            const firstDiscInPlan = filteredDisciplines[0];
            if (firstDiscInPlan) {
                finalDisciplineId = firstDiscInPlan.id;
            }
            finalTopicId = undefined;
        } else if (selectedTopicId) {
            const topic = availableTopics.find(t => t.id === selectedTopicId);
            finalTopicName = topic?.name;
        }

        const isRecurring = repeatDays.length > 0;

        onSave({
            id: blockToEdit?.id,
            discipline_id: finalDisciplineId,
            topic_id: finalTopicId || undefined,
            topic_name: finalTopicName,
            plan_id: selectedPlanId || undefined,
            duration_minutes: durationMinutes,
            start_time: startTime || undefined,
            type: selectedCategories,
            name: finalName,
            day_of_week: dayOfWeek,
            specific_date: blockToEdit ? (blockToEdit.specific_date || undefined) : (isRecurring ? undefined : (selectedDateStr || undefined))
        }, repeatDays);
    };

    const dayNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

    return (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex justify-center items-center z-50 p-4 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-gray-800 rounded-xl shadow-2xl p-8 w-full max-w-lg text-white transform transition-all" onClick={e => e.stopPropagation()}>
                <header className="flex justify-between items-center mb-6">
                    <h2 className="text-2xl font-bold text-emerald-400">{blockToEdit ? 'Editar Bloco' : 'Novo Bloco'} - {dayNames[dayOfWeek]}</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white"><XIcon /></button>
                </header>

                <div className="space-y-5 overflow-y-auto max-h-[70vh] pr-2 custom-scrollbar">
                    <div>
                        <label className="block text-xs font-bold text-emerald-400 uppercase mb-2">Plano de Estudo</label>
                        <select 
                            value={selectedPlanId} 
                            onChange={e => handlePlanChange(e.target.value)}
                            className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-emerald-500 outline-none"
                        >
                            <option value="">Todos os Planos</option>
                            {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>

                    <div className="relative" ref={disciplineComboboxRef}>
                        <label className="block text-xs font-bold text-emerald-400 uppercase mb-2">Disciplina / Atividade</label>
                        <button
                            type="button"
                            onClick={() => {
                                setIsTopicDropdownOpen(false);
                                setIsDisciplineDropdownOpen(prev => !prev);
                            }}
                            aria-haspopup="listbox"
                            aria-expanded={isDisciplineDropdownOpen}
                            className={`w-full bg-slate-800/80 border rounded-lg px-3.5 py-2.5 text-sm text-left flex items-center justify-between gap-2 transition-colors outline-none cursor-pointer ${
                                isDisciplineDropdownOpen
                                    ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                                    : 'border-slate-700 hover:border-slate-600'
                            }`}
                        >
                            <span className="flex items-center gap-2.5 min-w-0 flex-1">
                                {selectedSpecialOption ? (
                                    <>
                                        <selectedSpecialOption.Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                                        <span className="truncate text-slate-100">{selectedSpecialOption.name}</span>
                                    </>
                                ) : selectedDiscipline ? (
                                    <>
                                        <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />
                                        <span className="truncate text-slate-100">
                                            {selectedDiscipline.name}
                                            {!selectedPlanId && (
                                                <span className="text-slate-400 font-normal"> ({selectedDiscipline.planName})</span>
                                            )}
                                        </span>
                                    </>
                                ) : (
                                    <span className="truncate text-slate-400">Selecione uma opção</span>
                                )}
                            </span>
                            <ChevronDown
                                className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200 ${
                                    isDisciplineDropdownOpen ? 'rotate-180 text-emerald-400' : ''
                                }`}
                            />
                        </button>

                        {isDisciplineDropdownOpen && (
                            <div
                                ref={disciplineDropdownRef}
                                className="absolute left-0 right-0 top-full mt-1.5 w-full max-w-full bg-slate-800 border border-emerald-500/50 rounded-lg shadow-2xl overflow-hidden z-50"
                            >
                                <div className="p-2 border-b border-slate-700/80 bg-slate-900/60">
                                    <div className="relative flex items-center">
                                        <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5" />
                                        <input
                                            ref={disciplineSearchInputRef}
                                            type="text"
                                            value={disciplineSearchQuery}
                                            onChange={(e) => setDisciplineSearchQuery(e.target.value)}
                                            placeholder="Buscar disciplina ou atividade..."
                                            aria-label="Buscar disciplina ou atividade"
                                            className="w-full bg-slate-800 border border-slate-700 rounded-md pl-8 pr-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
                                        />
                                        {disciplineSearchQuery && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDisciplineSearchQuery('');
                                                    disciplineSearchInputRef.current?.focus();
                                                }}
                                                aria-label="Limpar busca de disciplina"
                                                className="absolute right-2 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div
                                    role="listbox"
                                    aria-label="Lista de disciplinas e atividades"
                                    className="max-h-64 overflow-y-auto overflow-x-hidden py-1 custom-scrollbar"
                                >
                                    {filteredSpecialOptions.length === 0 && filteredPlanDisciplinesForSearch.length === 0 ? (
                                        <div className="px-3 py-6 text-center text-xs text-slate-400">
                                            Nenhuma disciplina ou atividade encontrada.
                                        </div>
                                    ) : (
                                        <>
                                            {filteredSpecialOptions.length > 0 && (
                                                <div className={filteredPlanDisciplinesForSearch.length > 0 ? 'border-b border-slate-700/60 pb-1 mb-1' : ''}>
                                                    <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                                        Opções Especiais
                                                    </div>
                                                    {filteredSpecialOptions.map(opt => {
                                                        const isSelected = selectedDisciplineId === opt.id;
                                                        const Icon = opt.Icon;
                                                        return (
                                                            <button
                                                                key={opt.id}
                                                                type="button"
                                                                role="option"
                                                                aria-selected={isSelected}
                                                                onClick={() => handleDisciplineChange(opt.id)}
                                                                className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                                                                    isSelected
                                                                        ? 'bg-emerald-500/15 text-emerald-200'
                                                                        : 'text-slate-200 hover:bg-slate-700/60'
                                                                }`}
                                                            >
                                                                <span className="flex items-start gap-2.5 min-w-0 flex-1">
                                                                    <Icon
                                                                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                                                                            isSelected ? 'text-emerald-400' : 'text-emerald-400/80'
                                                                        }`}
                                                                    />
                                                                    <span className="text-xs sm:text-sm font-medium whitespace-normal break-words leading-snug">
                                                                        {opt.name}
                                                                    </span>
                                                                </span>
                                                                {isSelected && (
                                                                    <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                                                                )}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            {filteredPlanDisciplinesForSearch.length > 0 && (
                                                <div>
                                                    <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                                        Matérias do Plano
                                                    </div>
                                                    {filteredPlanDisciplinesForSearch.map(d => {
                                                        const isSelected = selectedDisciplineId === d.id;
                                                        return (
                                                            <button
                                                                key={d.id}
                                                                type="button"
                                                                role="option"
                                                                aria-selected={isSelected}
                                                                onClick={() => handleDisciplineChange(d.id)}
                                                                className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                                                                    isSelected
                                                                        ? 'bg-emerald-500/15 text-emerald-200'
                                                                        : 'text-slate-200 hover:bg-slate-700/60'
                                                                }`}
                                                            >
                                                                <span className="flex items-start gap-2.5 min-w-0 flex-1">
                                                                    <BookOpen className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                                                                    <span className="text-xs sm:text-sm whitespace-normal break-words leading-snug min-w-0">
                                                                        <span className={isSelected ? 'font-medium text-emerald-200' : 'text-slate-200'}>
                                                                            {d.name}
                                                                        </span>
                                                                        {!selectedPlanId && (
                                                                            <span className="text-slate-400 text-xs font-normal ml-1">
                                                                                ({d.planName})
                                                                            </span>
                                                                        )}
                                                                    </span>
                                                                </span>
                                                                {isSelected && (
                                                                    <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                                                                )}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {!selectedDisciplineId.startsWith('special') && (
                        <div className="relative" ref={topicComboboxRef}>
                            <label className="block text-xs font-bold text-emerald-400 uppercase mb-2">Tópico (Opcional)</label>
                            <button
                                type="button"
                                disabled={!selectedDisciplineId || availableTopics.length === 0}
                                onClick={() => {
                                    setIsDisciplineDropdownOpen(false);
                                    setIsTopicDropdownOpen(prev => !prev);
                                }}
                                aria-haspopup="listbox"
                                aria-expanded={isTopicDropdownOpen}
                                className={`w-full bg-slate-800/80 border rounded-lg px-3.5 py-2.5 text-sm text-left flex items-center justify-between gap-2 transition-colors outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                                    isTopicDropdownOpen
                                        ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                                        : 'border-slate-700 hover:border-slate-600'
                                }`}
                            >
                                <span
                                    className={`truncate min-w-0 flex-1 ${
                                        selectedTopicId ? 'text-slate-100' : 'text-slate-400'
                                    }`}
                                    title={selectedTopicDisplay}
                                >
                                    {!selectedDisciplineId
                                        ? 'Selecione uma disciplina primeiro'
                                        : availableTopics.length === 0
                                        ? 'Nenhum tópico cadastrado'
                                        : selectedTopicDisplay}
                                </span>
                                <ChevronDown
                                    className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200 ${
                                        isTopicDropdownOpen ? 'rotate-180 text-emerald-400' : ''
                                    }`}
                                />
                            </button>

                            {isTopicDropdownOpen && (
                                <div
                                    ref={topicDropdownRef}
                                    className="absolute left-0 right-0 top-full mt-1.5 w-full max-w-full bg-slate-800 border border-emerald-500/50 rounded-lg shadow-2xl overflow-hidden z-50"
                                >
                                    {/* Busca instantânea fixa no topo */}
                                    <div className="p-2 border-b border-slate-700/80 bg-slate-900/60">
                                        <div className="relative flex items-center">
                                            <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5" />
                                            <input
                                                ref={topicSearchInputRef}
                                                type="text"
                                                value={topicSearchQuery}
                                                onChange={(e) => setTopicSearchQuery(e.target.value)}
                                                placeholder="Buscar tópico ou número..."
                                                aria-label="Buscar tópico ou número"
                                                className="w-full bg-slate-800 border border-slate-700 rounded-md pl-8 pr-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
                                            />
                                            {topicSearchQuery && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setTopicSearchQuery('');
                                                        topicSearchInputRef.current?.focus();
                                                    }}
                                                    aria-label="Limpar busca de tópico"
                                                    className="absolute right-2 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Lista hierárquica, numerada e selecionável */}
                                    <div
                                        role="listbox"
                                        aria-label="Lista de tópicos"
                                        className="max-h-64 overflow-y-auto overflow-x-hidden py-1 custom-scrollbar"
                                    >
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={!selectedTopicId}
                                            onClick={() => {
                                                setSelectedTopicId('');
                                                setIsTopicDropdownOpen(false);
                                            }}
                                            className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs sm:text-sm transition-colors cursor-pointer border-b border-slate-700/50 ${
                                                !selectedTopicId
                                                    ? 'bg-emerald-500/15 text-emerald-300 font-medium'
                                                    : 'text-slate-400 hover:bg-slate-700/60 hover:text-slate-200'
                                            }`}
                                        >
                                            <span className="italic">Sem tópico específico</span>
                                            {!selectedTopicId && (
                                                <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                                            )}
                                        </button>

                                        {filteredHierarchicalTopics.length === 0 ? (
                                            <div className="px-3 py-6 text-center text-xs text-slate-400">
                                                Nenhum tópico encontrado.
                                            </div>
                                        ) : (
                                            filteredHierarchicalTopics.map(item => {
                                                const isSelected = selectedTopicId === item.id;
                                                return (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        role="option"
                                                        aria-selected={isSelected}
                                                        onClick={() => {
                                                            setSelectedTopicId(item.id);
                                                            setIsTopicDropdownOpen(false);
                                                        }}
                                                        className={`w-full text-left flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                                                            item.isSubtopic
                                                                ? 'pl-7 pr-3 py-1.5 border-l-2 border-slate-700/70 ml-3 w-[calc(100%-0.75rem)]'
                                                                : 'px-3 py-2'
                                                        } ${
                                                            isSelected
                                                                ? 'bg-emerald-500/15 text-emerald-200'
                                                                : 'hover:bg-slate-700/60'
                                                        }`}
                                                    >
                                                        <span
                                                            className={`break-words whitespace-normal leading-snug min-w-0 flex-1 ${
                                                                item.isSubtopic
                                                                    ? 'text-xs text-slate-300'
                                                                    : 'text-xs sm:text-sm font-medium text-slate-100'
                                                            } ${isSelected ? 'text-emerald-200' : ''}`}
                                                        >
                                                            <span
                                                                className={`mr-1.5 font-semibold ${
                                                                    item.isSubtopic
                                                                        ? 'text-emerald-400/80'
                                                                        : 'text-emerald-400'
                                                                }`}
                                                            >
                                                                {item.displayNumber}
                                                            </span>
                                                            {item.cleanName}
                                                        </span>
                                                        {isSelected && (
                                                            <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                                                        )}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-4 items-start">
                        <div>
                            <label htmlFor="block-duration-input" className="block text-xs font-bold text-emerald-400 uppercase mb-2">Duração</label>
                            <div className="relative">
                                <input
                                    id="block-duration-input"
                                    type="text"
                                    inputMode="numeric"
                                    value={duration}
                                    onChange={e => setDuration(applyDurationMask(e.target.value))}
                                    onBlur={() => setDuration(prev => normalizeDurationOnBlur(prev))}
                                    placeholder="00:50"
                                    maxLength={5}
                                    className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-3.5 py-2.5 pr-10 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-colors"
                                />
                                <Clock className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-2">
                                {DURATION_PRESETS.map(preset => {
                                    const isActive = parseDurationInputToMinutes(duration) === preset.minutes && normalizeDurationOnBlur(duration) === preset.value;
                                    return (
                                        <button
                                            key={preset.label}
                                            type="button"
                                            onClick={() => setDuration(preset.value)}
                                            className={`px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                                                isActive
                                                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 font-semibold'
                                                    : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                                            }`}
                                        >
                                            {preset.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div>
                            <label htmlFor="block-start-time-input" className="block text-xs font-bold text-emerald-400 uppercase mb-2">Horário (Opcional)</label>
                            <input
                                id="block-start-time-input"
                                type="time"
                                value={startTime}
                                onChange={e => setStartTime(e.target.value)}
                                className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-colors"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-emerald-400 uppercase mb-2">Categorias</label>
                        <div className="grid grid-cols-2 gap-2">
                            {CATEGORIES.map(cat => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => toggleCategory(cat)}
                                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-bold transition-all ${
                                        selectedCategories.includes(cat)
                                            ? 'bg-emerald-500/20 border-emerald-500 text-white'
                                            : 'bg-gray-700 border-gray-600 text-gray-400 hover:border-gray-500'
                                    }`}
                                >
                                    <span>{cat}</span>
                                    {selectedCategories.includes(cat) && <CheckIcon className="w-3 h-3" />}
                                </button>
                            ))}
                        </div>
                    </div>

                    {!blockToEdit && (
                        <div className="bg-gray-900/30 p-4 rounded-xl border border-gray-700">
                            <label className="block text-xs font-bold text-emerald-400 uppercase mb-1">Repetir em outros dias?</label>
                            <p className="text-[10px] text-gray-400 mb-3 italic">Selecione dias abaixo para tornar este bloco **recorrente** (semanal). Se não selecionar nada, ele será criado apenas para o dia {new Date(selectedDateStr + 'T12:00:00').toLocaleDateString('pt-BR')}.</p>
                            <div className="flex justify-between gap-1">
                                {WEEK_DAYS.map(day => (
                                    <button
                                        key={day.id}
                                        type="button"
                                        onClick={() => toggleRepeatDay(day.id)}
                                        className={`w-10 h-10 rounded-full text-[10px] font-black transition-all border-2 ${
                                            repeatDays.includes(day.id)
                                                ? 'bg-emerald-500 border-emerald-400 text-white shadow-lg shadow-emerald-500/20'
                                                : 'bg-gray-800 border-gray-600 text-gray-500 hover:border-gray-400'
                                        }`}
                                    >
                                        {day.name}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-bold text-emerald-400 uppercase mb-2">Observações</label>
                        <textarea 
                            value={observations} 
                            onChange={e => setObservations(e.target.value)}
                            placeholder={selectedDisciplineId.startsWith('special') ? "Observações sobre a atividade..." : "Ex: Focar em princípios fundamentais..."}
                            className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-emerald-500 outline-none h-24 resize-none text-sm"
                        />
                    </div>
                </div>

                <div className="flex justify-end gap-4 mt-8 pt-4 border-t border-gray-700">
                    <button onClick={onClose} className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2.5 px-6 rounded-lg transition-colors text-sm">Cancelar</button>
                    <button onClick={handleSave} className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-2.5 px-8 rounded-lg transition-colors text-sm shadow-lg shadow-emerald-500/20">Salvar</button>
                </div>
            </div>
        </div>
    );
};

export default AddBlockModal;