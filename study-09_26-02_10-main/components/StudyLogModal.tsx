import * as React from 'react';
import { Bell } from 'lucide-react';
import { Discipline, StudyPlan, Topic, HistoryLog, Revision, STUDY_CATEGORY_OPTIONS } from '../types';
import { stripTopicPrefix } from '../src/utils/topicUtils';
import { parseCleanCategories } from '../src/utils/categoryUtils';
import { normalizeStudyTimeHHMMSS } from '../src/utils/timeUtils';
import MultiSelectCategory from './MultiSelectCategory';

export interface StudyLogFormData {
    date: Date;
    category: string;
    studyTime: string; // HH:MM:SS
    material?: string;
    isTheoryFinished: boolean;
    isReviewScheduled?: boolean;
    reviewDays?: number;
    questionsCorrect: number;
    questionsIncorrect: number;
    pagesStart?: number;
    pagesEnd?: number;
    videoTitle?: string;
    videoStart?: string; // HH:MM:SS
    videoEnd?: string; // HH:MM:SS
    comments?: string;
    countInPlan: boolean;
    addToBlockPlanning?: boolean;
}

interface StudyLogModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: { logData: StudyLogFormData, disciplineId: string, topicId: string }) => void;
    plan: StudyPlan | null;
    discipline: Discipline | null;
    topic?: Topic | null;
    logToEdit?: HistoryLog | null;
    initialStudyTime?: string;
    initialCategory?: string;
    revisionId?: string;
    completionDate?: string;
}

const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { label: string }> = ({ label, ...props }) => (
    <div>
        <label className="block text-xs font-bold text-emerald-400 uppercase tracking-wide mb-2">{label}</label>
        <input {...props} className="w-full bg-gray-700 border border-gray-600 text-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-500 disabled:bg-gray-800 disabled:text-gray-500" />
    </div>
);

const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }> = ({ label, children, ...props }) => (
    <div>
        <label className="block text-xs font-bold text-emerald-400 uppercase tracking-wide mb-2">{label}</label>
        <select {...props} className="w-full bg-gray-700 border border-gray-600 text-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 appearance-none">
            {children}
        </select>
    </div>
);

const Checkbox: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { label: string }> = ({ label, ...props }) => (
     <label className="flex items-center space-x-3 cursor-pointer">
        <input type="checkbox" {...props} className="form-checkbox h-5 w-5 bg-gray-700 border-gray-600 rounded text-emerald-500 focus:ring-emerald-500" />
        <span className="text-gray-300">{label}</span>
    </label>
);

const formatDateForInput = (date: Date): string => {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const parseDateYYYYMMDDLocal = (dateStr?: string | null): Date | null => {
    if (!dateStr) return null;
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);
    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime())) return null;
    date.setHours(0, 0, 0, 0);
    return date;
};

const parseDateDDMMYYYYLocal = (dateStr?: string | null): Date | null => {
    if (!dateStr) return null;
    const parts = dateStr.split('/');
    if (parts.length !== 3) return null;
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);
    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime())) return null;
    date.setHours(0, 0, 0, 0);
    return date;
};

const formatDateDDMMYYYY = (date: Date): string => {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
};

const getDayDiffUTC = (targetDate: Date, baseDate: Date): number => {
    const msPerDay = 1000 * 60 * 60 * 24;
    const utcTarget = Date.UTC(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
    const utcBase = Date.UTC(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    return Math.round((utcTarget - utcBase) / msPerDay);
};

interface TopicRevisionSummary {
    statusVariant: 'on-time' | 'late' | 'history';
    isPending: boolean;
    rawStatus: Revision['status'];
    overdueDays: number;
    lastStudyDate: string | null;
    scheduledDate: string;
    intervalDays: number | null;
}

const parseDisplayTimeToInput = (timeStr: string): string => {
    if (!timeStr || timeStr === '-') return '00:00:00';
    let hours = 0;
    let minutes = 0;
    const hourMatch = timeStr.match(/(\d+)h/);
    if (hourMatch) hours = parseInt(hourMatch[1], 10);
    const minMatch = timeStr.match(/(\d+)m/);
    if (minMatch) minutes = parseInt(minMatch[1], 10);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`;
};

const CATEGORY_OPTIONS: string[] = [...STUDY_CATEGORY_OPTIONS];
const REVIEW_PRESET_DAYS = [1, 7, 15, 30] as const;
const WEEKDAY_NAMES_PT = [
    'Domingo',
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
    'Sábado',
] as const;

const formatReviewPreviewDate = (baseDate: Date, daysToAdd: number): string => {
    const safeBase = baseDate instanceof Date && !isNaN(baseDate.getTime()) ? baseDate : new Date();
    const target = new Date(safeBase.getFullYear(), safeBase.getMonth(), safeBase.getDate() + daysToAdd);
    const dd = String(target.getDate()).padStart(2, '0');
    const mm = String(target.getMonth() + 1).padStart(2, '0');
    const yyyy = target.getFullYear();
    const weekday = WEEKDAY_NAMES_PT[target.getDay()];
    return `${dd}/${mm}/${yyyy} (${weekday})`;
};

const initialFormData: Omit<StudyLogFormData, 'date'> & { date: Date | string } = {
  date: new Date(),
  category: 'Teoria',
  studyTime: '00:00:00',
  material: '',
  isTheoryFinished: false,
  isReviewScheduled: false,
  reviewDays: 7,
  questionsCorrect: 0,
  questionsIncorrect: 0,
  pagesStart: 0,
  pagesEnd: 0,
  comments: '',
  countInPlan: true,
  addToBlockPlanning: false,
};


const StudyLogModal: React.FC<StudyLogModalProps> = ({ isOpen, onClose, onSave, plan, discipline: initialDiscipline, topic: initialTopic, logToEdit, initialStudyTime, initialCategory, completionDate }) => {
    const [formData, setFormData] = React.useState<StudyLogFormData>(initialFormData as StudyLogFormData);
    const [selectedDisciplineId, setSelectedDisciplineId] = React.useState<string | null>(initialDiscipline?.id || null);
    const [selectedTopicId, setSelectedTopicId] = React.useState<string | null>(initialTopic?.id || null);
    const [isRevisionPopoverOpen, setIsRevisionPopoverOpen] = React.useState(false);
    const revisionPopoverRef = React.useRef<HTMLDivElement | null>(null);

    const availableDisciplines = plan?.disciplines || [];
    const selectedDiscipline = availableDisciplines.find(d => d.id === selectedDisciplineId) || (initialDiscipline?.id === selectedDisciplineId ? initialDiscipline : undefined);
    const availableTopics = selectedDiscipline?.topicsList || [];

    React.useEffect(() => {
        if (isOpen) {
            if (logToEdit) {
                const [dayStr, monthStr, yearStr] = logToEdit.date.split('/');
                const logDate = new Date(parseInt(yearStr), parseInt(monthStr) - 1, parseInt(dayStr));
                logDate.setHours(0, 0, 0, 0);
                
                const pagesMatch = logToEdit.pages?.match(/(\d+)-(\d+)/);

                const cleanEditCategories = parseCleanCategories(logToEdit.category);
                setFormData({
                    date: logDate,
                    category: cleanEditCategories.length > 0 ? cleanEditCategories.join(', ') : 'Teoria',
                    studyTime: normalizeStudyTimeHHMMSS(parseDisplayTimeToInput(logToEdit.time)),
                    material: logToEdit.material || '',
                    questionsCorrect: logToEdit.correct || 0,
                    questionsIncorrect: logToEdit.incorrect || 0,
                    pagesStart: pagesMatch ? parseInt(pagesMatch[1], 10) : 0,
                    pagesEnd: pagesMatch ? parseInt(pagesMatch[2], 10) : 0,
                    comments: logToEdit.comments || '',
                    isTheoryFinished: false,
                    isReviewScheduled: false,
                    reviewDays: 7,
                    countInPlan: true,
                });
                const disciplineForLog = plan?.disciplines.find(p => p.historyLogs?.some(l => l.id === logToEdit.id));
                setSelectedDisciplineId(disciplineForLog?.id || null);
                const topicForLog = disciplineForLog?.topicsList?.find(t => t.name === logToEdit.topic);
                setSelectedTopicId(topicForLog?.id || null);

            } else {
                let logDate = new Date();
                if (completionDate) {
                    logDate = new Date(completionDate + 'T12:00:00');
                }
                logDate.setHours(0, 0, 0, 0);
                
                const cleanInitialCategories = parseCleanCategories(initialCategory);
                setFormData({
                    ...initialFormData,
                    date: logDate,
                    studyTime: normalizeStudyTimeHHMMSS(initialStudyTime),
                    category: cleanInitialCategories.length > 0 ? cleanInitialCategories.join(', ') : 'Teoria',
                } as StudyLogFormData);
                setSelectedDisciplineId(initialDiscipline?.id || (availableDisciplines.length > 0 ? availableDisciplines[0].id : null));
                setSelectedTopicId(initialTopic?.id || initialTopic?.name || null);
            }
        }
    }, [isOpen, logToEdit, initialStudyTime, initialCategory, initialDiscipline, initialTopic, plan, availableDisciplines, completionDate]);

    React.useEffect(() => {
        if(selectedDiscipline && !initialTopic && !logToEdit) {
            const pendingTopics = availableTopics.filter(t => t.status === 'Pendente');
            const targetTopic = pendingTopics.length > 0 ? pendingTopics[0] : availableTopics[0];
            setSelectedTopicId(targetTopic?.id || null);
        }
    }, [selectedDisciplineId, isOpen, initialTopic, logToEdit]);

    React.useEffect(() => {
        setIsRevisionPopoverOpen(false);
    }, [isOpen, selectedDisciplineId, selectedTopicId]);

    React.useEffect(() => {
        if (!isRevisionPopoverOpen) return;

        const handleMouseDown = (event: MouseEvent) => {
            if (revisionPopoverRef.current && !revisionPopoverRef.current.contains(event.target as Node)) {
                setIsRevisionPopoverOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setIsRevisionPopoverOpen(false);
            }
        };

        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleKeyDown, true);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [isRevisionPopoverOpen]);

    const selectedTopicObj = React.useMemo(() => {
        if (!selectedTopicId) return undefined;
        return (
            availableTopics.find(t => t.id === selectedTopicId) ||
            (initialTopic && (initialTopic.id === selectedTopicId || initialTopic.name === selectedTopicId)
                ? initialTopic
                : undefined)
        );
    }, [availableTopics, selectedTopicId, initialTopic]);

    const topicRevisionSummary = React.useMemo<TopicRevisionSummary | null>(() => {
        if (!selectedDiscipline || !selectedTopicObj) return null;

        const topicName = selectedTopicObj.name;
        const cleanTopicLower = (selectedTopicObj.cleanName || stripTopicPrefix(topicName)).toLowerCase();
        const matchesTopic = (candidate?: string | null) => {
            if (!candidate) return false;
            if (candidate === topicName) return true;
            return Boolean(cleanTopicLower && stripTopicPrefix(candidate).toLowerCase() === cleanTopicLower);
        };

        const matchingRevisions = (selectedDiscipline.revisions || []).filter(r => matchesTopic(r.topicName));
        if (matchingRevisions.length === 0) return null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const scheduledRevisions = matchingRevisions
            .filter(r => r.status === 'Programada')
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

        const isPending = scheduledRevisions.length > 0;
        const targetRevision = isPending
            ? scheduledRevisions[0]
            : [...matchingRevisions].sort((a, b) => {
                  const aKey = a.updatedAt || a.dueDate || '';
                  const bKey = b.updatedAt || b.dueDate || '';
                  return bKey.localeCompare(aKey);
              })[0];

        if (!targetRevision) return null;

        const dueDateObj = parseDateYYYYMMDDLocal(targetRevision.dueDate);
        let statusVariant: TopicRevisionSummary['statusVariant'] = 'history';
        let overdueDays = 0;

        if (isPending && dueDateObj) {
            const diffFromToday = getDayDiffUTC(dueDateObj, today);
            if (diffFromToday < 0) {
                statusVariant = 'late';
                overdueDays = Math.abs(diffFromToday);
            } else {
                statusVariant = 'on-time';
            }
        }

        const linkedOriginalLog = (selectedDiscipline.historyLogs || []).find(
            l => l.id === targetRevision.originalLogId
        );
        const originalStudyDateObj =
            parseDateDDMMYYYYLocal(targetRevision.originalLogInfo?.date) ||
            parseDateYYYYMMDDLocal(linkedOriginalLog?.rawDate) ||
            parseDateDDMMYYYYLocal(linkedOriginalLog?.date);

        let intervalDays: number | null = null;
        if (dueDateObj && originalStudyDateObj) {
            const diff = getDayDiffUTC(dueDateObj, originalStudyDateObj);
            if (!isNaN(diff) && diff >= 0) {
                intervalDays = diff;
            }
        }

        const matchingLogs = (selectedDiscipline.historyLogs || []).filter(l => matchesTopic(l.topic));
        const candidateDates: Date[] = [];

        matchingLogs.forEach(log => {
            const parsed = parseDateYYYYMMDDLocal(log.rawDate) || parseDateDDMMYYYYLocal(log.date);
            if (parsed) candidateDates.push(parsed);
        });
        if (originalStudyDateObj) {
            candidateDates.push(originalStudyDateObj);
        }
        if (selectedTopicObj.status === 'Concluído' && selectedTopicObj.completionDate) {
            const completionParsed = parseDateYYYYMMDDLocal(selectedTopicObj.completionDate);
            if (completionParsed) candidateDates.push(completionParsed);
        }

        const latestStudyDate =
            candidateDates.length > 0
                ? candidateDates.sort((a, b) => b.getTime() - a.getTime())[0]
                : null;

        return {
            statusVariant,
            isPending,
            rawStatus: targetRevision.status,
            overdueDays,
            lastStudyDate: latestStudyDate ? formatDateDDMMYYYY(latestStudyDate) : null,
            scheduledDate: dueDateObj ? formatDateDDMMYYYY(dueDateObj) : targetRevision.dueDate,
            intervalDays,
        };
    }, [selectedDiscipline, selectedTopicObj]);


    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;
        if (type === 'checkbox') {
             setFormData(prev => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
        } else if (['questionsCorrect', 'questionsIncorrect', 'pagesStart', 'pagesEnd', 'reviewDays'].includes(name)) {
            const numValue = parseInt(value, 10);
            setFormData(prev => ({ ...prev, [name]: isNaN(numValue) ? 0 : Math.max(0, numValue) }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleCategoryChange = (selectedCategories: string[]) => {
        setFormData(prev => ({ ...prev, category: selectedCategories.join(', ') }));
    };

    const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.value) return;
        const [yearStr, monthStr, dayStr] = e.target.value.split('-');
        const newDate = new Date(parseInt(yearStr), parseInt(monthStr) - 1, parseInt(dayStr));
        if (isNaN(newDate.getTime())) return;
        newDate.setHours(0, 0, 0, 0);
        setFormData(prev => ({...prev, date: newDate}));
    };

    const handleSelectReviewPreset = (days: number) => {
        setFormData(prev => ({
            ...prev,
            isReviewScheduled: true,
            reviewDays: days,
        }));
    };

    const handleSave = () => {
        if (!selectedDisciplineId || !selectedTopicId) {
            alert('Por favor, selecione uma disciplina e um tópico.');
            return;
        }
        if (!formData.category) {
            alert('Por favor, selecione pelo menos uma categoria.');
            return;
        }
        const sanitizedFormData: StudyLogFormData = {
            ...formData,
            questionsCorrect: Math.max(0, Number(formData.questionsCorrect) || 0),
            questionsIncorrect: Math.max(0, Number(formData.questionsIncorrect) || 0),
            pagesStart: Math.max(0, Number(formData.pagesStart) || 0),
            pagesEnd: Math.max(0, Number(formData.pagesEnd) || 0),
            reviewDays: Math.max(1, Number(formData.reviewDays) || 7),
        };
        onSave({ logData: sanitizedFormData, disciplineId: selectedDisciplineId, topicId: selectedTopicId });
    };

    if (!isOpen) return null;

    const selectedCategories = parseCleanCategories(formData.category);

    const totalSessionQuestions = (Number(formData.questionsCorrect) || 0) + (Number(formData.questionsIncorrect) || 0);
    const suggestedReviewDays: number | null = totalSessionQuestions > 0
        ? (() => {
            const pct = ((Number(formData.questionsCorrect) || 0) / totalSessionQuestions) * 100;
            if (pct < 70) return 1;
            if (pct < 85) return 7;
            return 15;
        })()
        : null;
    const validReviewDays = Number(formData.reviewDays) || 0;

    const renderCategoryFields = () => {
        const hasTheoryOrLaw = selectedCategories.some(c => c === 'Teoria' || c === 'Leitura de Lei');
        const hasVideo = selectedCategories.includes('Vídeoaulas');

        return (
            <>
                {hasTheoryOrLaw && (
                    <div className="grid grid-cols-2 gap-4">
                        <Input label="Página Inicial" type="number" name="pagesStart" value={formData.pagesStart} onChange={handleChange} />
                        <Input label="Página Final" type="number" name="pagesEnd" value={formData.pagesEnd} onChange={handleChange} />
                    </div>
                )}
                {hasVideo && (
                    <div className="grid grid-cols-2 gap-4">
                        <Input label="Título da Videoaula (Opcional)" type="text" name="videoTitle" value={formData.videoTitle} onChange={handleChange} placeholder="Ex: Aula 1 - Introdução" />
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="Início (HH:MM:SS)" type="text" name="videoStart" value={formData.videoStart} onChange={handleChange} placeholder="00:00:00" />
                            <Input label="Fim (HH:MM:SS)" type="text" name="videoEnd" value={formData.videoEnd} onChange={handleChange} placeholder="00:30:00" />
                        </div>
                    </div>
                )}
            </>
        );
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex justify-center items-center z-50 p-4" onClick={onClose}>
            <div className="bg-gray-800 rounded-xl shadow-2xl p-8 w-full max-w-2xl text-white transform transition-all max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <div className="relative flex items-center justify-center mb-6 z-30">
                    <h2 className="text-2xl font-bold text-center">{logToEdit ? 'Editar Registro' : 'Registrar Estudo'}</h2>

                    {topicRevisionSummary && (
                        <div ref={revisionPopoverRef} className="absolute right-0 top-1/2 -translate-y-1/2">
                            <button
                                type="button"
                                onClick={() => setIsRevisionPopoverOpen(prev => !prev)}
                                aria-expanded={isRevisionPopoverOpen}
                                aria-label={
                                    topicRevisionSummary.statusVariant === 'late'
                                        ? 'Ver detalhes da revisão atrasada'
                                        : 'Ver detalhes da revisão do tópico'
                                }
                                title={
                                    topicRevisionSummary.statusVariant === 'late'
                                        ? 'Revisão atrasada — clique para detalhes'
                                        : topicRevisionSummary.statusVariant === 'on-time'
                                            ? 'Revisão programada — clique para detalhes'
                                            : 'Histórico de revisão — clique para detalhes'
                                }
                                className={`relative inline-flex items-center justify-center p-2 rounded-lg border transition-colors cursor-pointer ${
                                    topicRevisionSummary.statusVariant === 'late'
                                        ? 'text-rose-400 bg-rose-500/10 border-rose-500/30 hover:bg-rose-500/20'
                                        : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20'
                                }`}
                            >
                                <Bell className="w-4 h-4" />
                                <span
                                    className={`absolute top-1 right-1 w-2 h-2 rounded-full ${
                                        topicRevisionSummary.statusVariant === 'late'
                                            ? 'bg-rose-400 animate-pulse'
                                            : 'bg-emerald-400'
                                    }`}
                                />
                            </button>

                            {isRevisionPopoverOpen && (
                                <div
                                    role="dialog"
                                    aria-label="Detalhes da revisão do tópico"
                                    className="absolute right-0 top-full mt-2 z-50 min-w-[280px] max-w-[340px] w-max bg-slate-900 border border-slate-700 rounded-lg shadow-2xl p-3.5 text-xs text-slate-200 space-y-2.5"
                                >
                                    <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-800">
                                        <span className="font-semibold text-slate-100">Revisão do Tópico</span>
                                        {topicRevisionSummary.statusVariant === 'late' ? (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/15 text-rose-400 border border-rose-500/30 whitespace-nowrap">
                                                Atrasada há {topicRevisionSummary.overdueDays} {topicRevisionSummary.overdueDays === 1 ? 'dia' : 'dias'}
                                            </span>
                                        ) : topicRevisionSummary.statusVariant === 'on-time' ? (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                                                No prazo
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                                                {topicRevisionSummary.rawStatus}
                                            </span>
                                        )}
                                    </div>
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="text-slate-400">Último estudo registrado:</span>
                                            <span className="font-medium text-slate-100 tabular-nums whitespace-nowrap">
                                                {topicRevisionSummary.lastStudyDate || '-'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="text-slate-400">
                                                {topicRevisionSummary.isPending ? 'Revisão programada:' : 'Última revisão:'}
                                            </span>
                                            <span className="font-medium text-slate-100 tabular-nums text-right whitespace-nowrap">
                                                {topicRevisionSummary.intervalDays !== null
                                                    ? `${topicRevisionSummary.intervalDays} ${topicRevisionSummary.intervalDays === 1 ? 'dia' : 'dias'} (${topicRevisionSummary.scheduledDate})`
                                                    : topicRevisionSummary.scheduledDate}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                
                <div className="overflow-y-auto pr-4 space-y-4 custom-scrollbar">
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Select label="Disciplina" value={selectedDisciplineId || ''} onChange={e => setSelectedDisciplineId(e.target.value)} disabled={!!initialDiscipline}>
                             {!initialDiscipline && <option value="">Selecione...</option>}
                            {availableDisciplines.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </Select>
                         <Select label="Tópico" value={selectedTopicId || ''} onChange={e => setSelectedTopicId(e.target.value)} disabled={!selectedDisciplineId}>
                             <option value="">Selecione o Tópico...</option>
                             {availableTopics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                             {initialTopic && !availableTopics.some(t => t.id === initialTopic.id || t.name === initialTopic.name) && (
                                 <option value={initialTopic.id || initialTopic.name}>{initialTopic.name}</option>
                             )}
                         </Select>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Input label="Data" type="date" name="date" value={formatDateForInput(formData.date)} onChange={handleDateChange} />
                        <div className="md:col-span-1">
                            <MultiSelectCategory 
                                label="Categoria"
                                options={CATEGORY_OPTIONS}
                                selected={selectedCategories}
                                onChange={handleCategoryChange}
                            />
                        </div>
                        <Input label="Tempo de Estudo" type="time" name="studyTime" value={formData.studyTime} onChange={handleChange} step="1" />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <Input label="Acertos" type="number" name="questionsCorrect" value={formData.questionsCorrect} onChange={handleChange} />
                        <Input label="Erros" type="number" name="questionsIncorrect" value={formData.questionsIncorrect} onChange={handleChange} />
                    </div>

                    {renderCategoryFields()}

                    <Input label="Material Utilizado (Opcional)" type="text" name="material" value={formData.material} onChange={handleChange} placeholder="Ex: PDF do GranCursos, Videoaula..." />
                    <textarea name="comments" value={formData.comments} onChange={handleChange} placeholder="Adicionar comentários (opcional)..." className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-500 h-24 resize-none"></textarea>

                    <div className="space-y-3 pl-2 py-1">
                         <Checkbox label="Marcar tópico como concluído" name="isTheoryFinished" checked={formData.isTheoryFinished} onChange={handleChange} />
                         <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <Checkbox label="Agendar revisão para este estudo" name="isReviewScheduled" checked={formData.isReviewScheduled} onChange={handleChange} />
                                <div className={`flex flex-wrap items-center gap-2 transition-opacity ${formData.isReviewScheduled ? 'opacity-100' : 'opacity-50'}`}>
                                    <div className="flex items-center gap-1.5">
                                        {REVIEW_PRESET_DAYS.map((presetDays) => {
                                            const isSelected = Boolean(formData.isReviewScheduled) && formData.reviewDays === presetDays;
                                            const isSuggested = suggestedReviewDays === presetDays;
                                            return (
                                                <button
                                                    key={presetDays}
                                                    type="button"
                                                    onClick={() => handleSelectReviewPreset(presetDays)}
                                                    title={isSuggested ? 'Sugerido pelo seu desempenho nesta sessão' : undefined}
                                                    className={`px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer ${
                                                        isSelected
                                                            ? 'bg-emerald-500 text-slate-950 font-semibold'
                                                            : 'bg-gray-700 hover:bg-gray-600 text-gray-200 font-medium border border-gray-600'
                                                    } ${isSuggested ? 'ring-1 ring-emerald-400/60' : ''}`}
                                                >
                                                    {presetDays}d
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <input
                                            type="number"
                                            min={1}
                                            name="reviewDays"
                                            value={formData.reviewDays}
                                            onChange={handleChange}
                                            className="w-16 bg-gray-700 border border-gray-600 rounded px-2 py-1 text-center text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        <span className="text-gray-400 text-sm">dias</span>
                                    </div>
                                </div>
                            </div>
                            {((formData.isReviewScheduled && validReviewDays >= 1) || (topicRevisionSummary?.intervalDays !== null && topicRevisionSummary?.intervalDays !== undefined)) && (
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-8">
                                    {topicRevisionSummary?.intervalDays !== null && topicRevisionSummary?.intervalDays !== undefined && (
                                        <p className="text-xs text-slate-400">
                                            Intervalo anterior: <span className="text-slate-300 font-medium">{topicRevisionSummary.intervalDays}d</span>
                                        </p>
                                    )}
                                    {formData.isReviewScheduled && validReviewDays >= 1 && (
                                        <p className="text-xs text-emerald-400">
                                            Data prevista: {formatReviewPreviewDate(formData.date, validReviewDays)}
                                        </p>
                                    )}
                                </div>
                            )}
                         </div>
                        {formData.isReviewScheduled && (
                            <div className="flex items-center space-x-3 pl-7">
                                <input type="checkbox" name="addToBlockPlanning" checked={formData.addToBlockPlanning} onChange={handleChange} className="form-checkbox h-5 w-5 bg-gray-700 border-gray-600 rounded text-emerald-500 focus:ring-emerald-500" />
                                <span className="text-gray-300">Adicionar esta revisão ao Planejamento por Blocos</span>
                            </div>
                        )}
                         <Checkbox label="Contabilizar para o ciclo" name="countInPlan" checked={formData.countInPlan} onChange={handleChange} />
                    </div>
                </div>

                <div className="flex justify-end items-center gap-4 mt-6 pt-4 border-t border-gray-700">
                    <button onClick={onClose} className="bg-gray-600 hover:bg-gray-700 font-bold py-2 px-6 rounded-lg">Cancelar</button>
                    <button onClick={handleSave} className="bg-emerald-500 hover:bg-emerald-600 font-bold py-2 px-6 rounded-lg">Salvar</button>
                </div>
            </div>
        </div>
    );
};

export default StudyLogModal;