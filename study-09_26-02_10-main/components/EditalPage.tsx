import * as React from 'react';
import { createPortal } from 'react-dom';
import { Search, X, ChevronRight, ChevronDown, Calendar, CalendarCheck, CalendarClock, CalendarX, History } from 'lucide-react';
import { StudyPlan, Discipline, Topic, HistoryLog, Revision, TopicIncidence } from '../types';
import { PlusCircleIcon, CheckIcon, XMarkIcon, PencilIcon, PercentIcon, LinkIcon, EditIcon, ChevronDownIcon, FilterIcon } from '../constants';
import ProgressBar from './ProgressBar';
import { formatDateToDisplay, parseDate } from '../src/utils/dateUtils';
import { sortTopics, computeHierarchicalNumbers, stripTopicPrefix, detectSubtopicFromLine } from '../src/utils/topicUtils';
import { matchEditalText, TextRange } from '../src/utils/editalSearchUtils';
import PlanFilter from './PlanFilter';
import RevisionSummaryPanel from './RevisionSummaryPanel';
import IncidenceSelector, { INCIDENCE_CONFIG, INCIDENCE_LEVELS } from './IncidenceSelector';
import { getPerformanceStyle } from '../src/utils/performanceUtils';
import PerformanceLegend from './PerformanceLegend';

type RevisionStatus = 'late' | 'today' | 'future' | null;

type AggregatedTopic = Topic & {
    originalPlanId: string;
    originalDisciplineId: string;
    correct: number;
    incorrect: number;
    total: number;
    accuracy: number;
    lastStudied: string | null;
    revisionStatus: RevisionStatus;
    nextRevisionDate: string | null;
    weight?: number;
    searchRanges?: TextRange[];
}

type AggregatedDiscipline = {
    name: string;
    color: string;
    weight: number;
    topics: AggregatedTopic[];
    totalTopics: number;
    completedTopics: number;
    progress: number;
    totalCorrect: number;
    totalIncorrect: number;
    totalQuestions: number;
    accuracy: number;
    originalDisciplines: { planId: string, disciplineId: string }[];
    revisionStatus: RevisionStatus;
    nextRevisionDate: string | null;
    lastStudied: string | null;
    disciplineMatchRanges?: TextRange[];
};

const HighlightedText: React.FC<{ text: string; ranges?: TextRange[] }> = ({ text, ranges }) => {
    if (!ranges || ranges.length === 0) {
        return <>{text}</>;
    }

    const parts: React.ReactNode[] = [];
    let cursor = 0;

    ranges.forEach((range, idx) => {
        if (range.start > cursor) {
            parts.push(
                <React.Fragment key={`plain-${idx}`}>{text.slice(cursor, range.start)}</React.Fragment>
            );
        }
        parts.push(
            <mark
                key={`mark-${idx}`}
                className="bg-amber-400/30 text-amber-200 rounded px-0.5 font-semibold"
            >
                {text.slice(range.start, range.end)}
            </mark>
        );
        cursor = range.end;
    });

    if (cursor < text.length) {
        parts.push(<React.Fragment key="plain-end">{text.slice(cursor)}</React.Fragment>);
    }

    return <>{parts}</>;
};


interface RevisionIndicatorProps {
    status: RevisionStatus;
    nextRevisionDate?: string | null;
    lastStudied?: string | null;
    className?: string;
}

const RevisionIndicator: React.FC<RevisionIndicatorProps> = ({
    status,
    nextRevisionDate = null,
    lastStudied = null,
    className = 'ml-2 inline-flex items-center align-middle',
}) => {
    const [isOpen, setIsOpen] = React.useState(false);
    const [coords, setCoords] = React.useState<{ top: number; left: number; placement: 'top' | 'bottom' } | null>(null);
    const triggerRef = React.useRef<HTMLButtonElement>(null);
    const tooltipRef = React.useRef<HTMLDivElement>(null);
    const closeTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    const updatePosition = React.useCallback(() => {
        const el = triggerRef.current;
        if (!el || typeof window === 'undefined') return;
        const rect = el.getBoundingClientRect();
        const tooltipHeight = tooltipRef.current?.offsetHeight ?? 58;
        const tooltipWidth = tooltipRef.current?.offsetWidth ?? 240;
        const margin = 8;

        const placement: 'top' | 'bottom' =
            rect.top >= tooltipHeight + margin + 8 ? 'top' : 'bottom';
        const top = placement === 'top' ? rect.top - margin : rect.bottom + margin;

        let left = rect.left + rect.width / 2;
        const halfWidth = tooltipWidth / 2;
        const minLeft = margin + halfWidth;
        const maxLeft = window.innerWidth - margin - halfWidth;
        if (maxLeft >= minLeft) {
            left = Math.min(Math.max(left, minLeft), maxLeft);
        } else {
            left = window.innerWidth / 2;
        }

        setCoords({ top, left, placement });
    }, []);

    const clearCloseTimeout = () => {
        if (closeTimeoutRef.current) {
            clearTimeout(closeTimeoutRef.current);
            closeTimeoutRef.current = null;
        }
    };

    const openTooltip = () => {
        clearCloseTimeout();
        setIsOpen(true);
    };

    const scheduleClose = () => {
        clearCloseTimeout();
        closeTimeoutRef.current = setTimeout(() => {
            setIsOpen(false);
        }, 80);
    };

    React.useLayoutEffect(() => {
        if (!isOpen) return;
        updatePosition();
        const rafId = window.requestAnimationFrame(updatePosition);
        return () => window.cancelAnimationFrame(rafId);
    }, [isOpen, updatePosition]);

    React.useEffect(() => {
        if (!isOpen) return;

        const handleOutside = (event: MouseEvent | TouchEvent) => {
            const target = event.target as Node;
            if (
                triggerRef.current &&
                !triggerRef.current.contains(target) &&
                (!tooltipRef.current || !tooltipRef.current.contains(target))
            ) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        const handleScrollOrResize = () => {
            updatePosition();
        };

        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('touchstart', handleOutside);
        document.addEventListener('keydown', handleKeyDown);
        window.addEventListener('scroll', handleScrollOrResize, true);
        window.addEventListener('resize', handleScrollOrResize);

        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('touchstart', handleOutside);
            document.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('scroll', handleScrollOrResize, true);
            window.removeEventListener('resize', handleScrollOrResize);
        };
    }, [isOpen, updatePosition]);

    React.useEffect(() => {
        return () => clearCloseTimeout();
    }, []);

    if (!status) return null;

    const statusConfig =
        status === 'late'
            ? {
                  Icon: CalendarX,
                  colorClass: 'text-rose-400 hover:text-rose-300',
                  badgeText: '(Atrasada)',
                  badgeClass: 'text-rose-300 font-medium',
                  iconLineClass: 'text-rose-400',
                  ariaStatus: 'Atrasada',
              }
            : status === 'today'
            ? {
                  Icon: CalendarClock,
                  colorClass: 'text-amber-400 hover:text-amber-300',
                  badgeText: '(Hoje)',
                  badgeClass: 'text-amber-300 font-medium',
                  iconLineClass: 'text-amber-400',
                  ariaStatus: 'Hoje',
              }
            : {
                  Icon: CalendarCheck,
                  colorClass: 'text-emerald-400/80 hover:text-emerald-300',
                  badgeText: '',
                  badgeClass: '',
                  iconLineClass: 'text-emerald-400/80',
                  ariaStatus: 'Em dia',
              };

    const { Icon } = statusConfig;
    const ariaLabel = nextRevisionDate
        ? `Revisão programada: ${nextRevisionDate}${statusConfig.badgeText ? ` ${statusConfig.badgeText}` : ''}`
        : `Revisão ${statusConfig.ariaStatus}`;

    return (
        <span className={className}>
            <button
                ref={triggerRef}
                type="button"
                aria-label={ariaLabel}
                onMouseEnter={openTooltip}
                onMouseLeave={scheduleClose}
                onFocus={openTooltip}
                onBlur={scheduleClose}
                onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(prev => !prev);
                }}
                className={`inline-flex items-center justify-center rounded focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-500 transition-colors cursor-pointer ${statusConfig.colorClass}`}
            >
                <Icon className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />
            </button>

            {isOpen &&
                coords &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        ref={tooltipRef}
                        role="tooltip"
                        onMouseEnter={clearCloseTimeout}
                        onMouseLeave={scheduleClose}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            position: 'fixed',
                            top: coords.top,
                            left: coords.left,
                            transform:
                                coords.placement === 'top'
                                    ? 'translate(-50%, -100%)'
                                    : 'translate(-50%, 0)',
                        }}
                        className="z-50 bg-slate-800 border border-slate-700 rounded-lg shadow-xl px-3 py-2 text-xs text-slate-200 whitespace-nowrap space-y-1.5 pointer-events-auto"
                    >
                        <div className="flex items-center gap-2">
                            <Calendar className={`w-3.5 h-3.5 flex-shrink-0 ${statusConfig.iconLineClass}`} />
                            <span>
                                <span className="text-slate-400">Revisão programada:</span>{' '}
                                <span className="font-medium text-slate-100">
                                    {nextRevisionDate || '-'}
                                </span>
                                {statusConfig.badgeText && (
                                    <span className={`ml-1 ${statusConfig.badgeClass}`}>
                                        {statusConfig.badgeText}
                                    </span>
                                )}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <History className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
                            <span>
                                <span className="text-slate-400">Último estudo:</span>{' '}
                                <span className={lastStudied ? 'font-medium text-slate-200' : 'text-slate-400'}>
                                    {lastStudied || 'Não registrado'}
                                </span>
                            </span>
                        </div>
                    </div>,
                    document.body
                )}
        </span>
    );
};

const TOPICS_GRID_COLS =
    'grid grid-cols-[minmax(280px,1fr)_120px_58px_58px_58px_64px_110px_84px_56px] items-center gap-2';

interface TopicHierarchyGroup {
    parent: AggregatedTopic;
    subtopics: AggregatedTopic[];
    isStandaloneSubtopic?: boolean;
}

const TopicsTable: React.FC<{
    topics: AggregatedTopic[];
    onUpdateTopic: (planId: string, disciplineId: string, topicId: string, updates: Partial<Topic>, silent?: boolean) => void;
    onAddLog: (plan: StudyPlan, discipline: Discipline, topic: Topic) => void;
    plans: StudyPlan[];
    sortOrder: 'asc' | 'desc' | 'original';
    onToggleSort: () => void;
    searchActive?: boolean;
    targetTopicId?: string | null;
    highlightedTopicId?: string | null;
    onTopicFocused?: (topicId: string) => void;
}> = ({ topics, onUpdateTopic, onAddLog, plans, sortOrder, onToggleSort, searchActive = false, targetTopicId, highlightedTopicId, onTopicFocused }) => {
    
    const [editingTopicIdForLink, setEditingTopicIdForLink] = React.useState<string | null>(null);
    const [linkInput, setLinkInput] = React.useState('');
    const [expandedParentIds, setExpandedParentIds] = React.useState<Set<string>>(new Set());
    const prevSearchActiveRef = React.useRef(Boolean(searchActive));

    const handleAddOrEditLinkClick = (topic: AggregatedTopic) => {
        setEditingTopicIdForLink(topic.id);
        setLinkInput(topic.questionLink || '');
    };

    const handleCancelLinkEdit = () => {
        setEditingTopicIdForLink(null);
        setLinkInput('');
    };

    const handleSaveLink = () => {
        if (editingTopicIdForLink) {
            const topic = topics.find(t => t.id === editingTopicIdForLink);
            if (topic) {
                onUpdateTopic(topic.originalPlanId, topic.originalDisciplineId, topic.id, { questionLink: linkInput });
            }
            handleCancelLinkEdit();
        }
    };
    
    const handleCheckboxChange = (topic: AggregatedTopic) => {
        const newStatus = topic.status === 'Concluído' ? 'Pendente' : 'Concluído';
        onUpdateTopic(topic.originalPlanId, topic.originalDisciplineId, topic.id, { status: newStatus });
    };

    const handleAddLogClick = (topic: AggregatedTopic) => {
        const plan = plans.find(p => p.id === topic.originalPlanId);
        const discipline = plan?.disciplines.find(d => d.id === topic.originalDisciplineId);
        if (plan && discipline) {
            onAddLog(plan, discipline, topic);
        }
    };

    const handleUpdateIncidence = (topic: AggregatedTopic, newIncidence: TopicIncidence) => {
        onUpdateTopic(topic.originalPlanId, topic.originalDisciplineId, topic.id, { incidence: newIncidence }, true);
    };

    const toggleParentExpand = (parentId: string) => {
        setExpandedParentIds(prev => {
            const next = new Set(prev);
            if (next.has(parentId)) {
                next.delete(parentId);
            } else {
                next.add(parentId);
            }
            return next;
        });
    };

    const getIncidenceWeight = (incidence?: TopicIncidence): number => {
        if (!incidence) return 0;
        return INCIDENCE_CONFIG[incidence]?.weight ?? 0;
    };

    const baseGroupedTopics = React.useMemo<TopicHierarchyGroup[]>(() => {
        const groups: TopicHierarchyGroup[] = [];
        topics.forEach(topic => {
            const isSub = Boolean(topic.isSubtopic || topic.name.startsWith('  '));
            if (!isSub) {
                groups.push({ parent: topic, subtopics: [] });
            } else if (groups.length > 0 && !groups[groups.length - 1].isStandaloneSubtopic) {
                groups[groups.length - 1].subtopics.push(topic);
            } else {
                groups.push({ parent: topic, subtopics: [], isStandaloneSubtopic: true });
            }
        });
        return groups;
    }, [topics]);

    const groupedTopics = React.useMemo<TopicHierarchyGroup[]>(() => {
        if (sortOrder === 'original') return baseGroupedTopics;

        const compareByIncidence = (
            a: AggregatedTopic,
            b: AggregatedTopic,
            indexA: number,
            indexB: number
        ): number => {
            const weightA = getIncidenceWeight(a.incidence);
            const weightB = getIncidenceWeight(b.incidence);
            if (weightA !== weightB) {
                return sortOrder === 'desc' ? weightB - weightA : weightA - weightB;
            }
            return indexA - indexB;
        };

        return baseGroupedTopics
            .map((group, groupIndex) => {
                const sortedSubtopics = group.subtopics
                    .map((sub, subIndex) => ({ sub, subIndex }))
                    .sort((a, b) => compareByIncidence(a.sub, b.sub, a.subIndex, b.subIndex))
                    .map(entry => entry.sub);

                return {
                    group: {
                        ...group,
                        subtopics: sortedSubtopics,
                    },
                    groupIndex,
                };
            })
            .sort((a, b) =>
                compareByIncidence(a.group.parent, b.group.parent, a.groupIndex, b.groupIndex)
            )
            .map(entry => entry.group);
    }, [baseGroupedTopics, sortOrder]);

    React.useEffect(() => {
        if (searchActive) {
            const parentsWithSubs = baseGroupedTopics
                .filter(g => g.subtopics.length > 0)
                .map(g => g.parent.id);
            setExpandedParentIds(new Set(parentsWithSubs));
        } else if (prevSearchActiveRef.current && !searchActive) {
            setExpandedParentIds(new Set());
        }
        prevSearchActiveRef.current = Boolean(searchActive);
    }, [searchActive, baseGroupedTopics]);

    React.useEffect(() => {
        if (!targetTopicId) return;

        const parentWithTargetSub = groupedTopics.find(g =>
            g.subtopics.some(sub => sub.id === targetTopicId)
        );
        if (parentWithTargetSub && !expandedParentIds.has(parentWithTargetSub.parent.id)) {
            setExpandedParentIds(prev => {
                const next = new Set(prev);
                next.add(parentWithTargetSub.parent.id);
                return next;
            });
            return;
        }

        const hasTargetInTable = groupedTopics.some(
            g => g.parent.id === targetTopicId || g.subtopics.some(s => s.id === targetTopicId)
        );
        if (!hasTargetInTable) return;

        const scrollTimer = setTimeout(() => {
            if (typeof document === 'undefined') return;
            const el = document.getElementById(`edital-topic-${targetTopicId}`);
            if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                onTopicFocused?.(targetTopicId);
            }
        }, 120);

        return () => clearTimeout(scrollTimer);
    }, [targetTopicId, groupedTopics, expandedParentIds, onTopicFocused]);

    const renderColumnsForItem = (
        item: AggregatedTopic,
        options: {
            isSubCard?: boolean;
            hasChildren?: boolean;
            isParentExpanded?: boolean;
            completedSubs?: number;
            totalSubs?: number;
        }
    ) => {
        const {
            isSubCard = false,
            hasChildren = false,
            isParentExpanded = false,
            completedSubs = 0,
            totalSubs = 0,
        } = options;

        const displayNum = item.displayNumber || '';
        const cleanTitle = item.cleanName ?? (stripTopicPrefix(item.name) || item.name.trim());
        const subProgressPct = totalSubs > 0 ? Math.round((completedSubs / totalSubs) * 100) : 0;
        const topicPerf = getPerformanceStyle(item.accuracy, item.total, 'soft');

        return (
            <>
                {/* Coluna 1: Tópico / Subtópico */}
                <div className="flex items-start gap-2.5 min-w-0 pr-2">
                    {!isSubCard && (
                        hasChildren ? (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    toggleParentExpand(item.id);
                                }}
                                aria-expanded={isParentExpanded}
                                aria-label={
                                    isParentExpanded
                                        ? `Recolher subtópicos de ${cleanTitle}`
                                        : `Expandir subtópicos de ${cleanTitle}`
                                }
                                className="mt-0.5 w-6 h-6 rounded-full bg-slate-700/80 hover:bg-emerald-500/20 border border-slate-600 hover:border-emerald-500/50 flex items-center justify-center text-gray-300 hover:text-emerald-400 transition-colors flex-shrink-0 cursor-pointer"
                            >
                                {isParentExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                )}
                            </button>
                        ) : (
                            <span className="w-6 h-6 flex-shrink-0" aria-hidden="true" />
                        )
                    )}

                    <input
                        type="checkbox"
                        checked={item.status === 'Concluído'}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => handleCheckboxChange(item)}
                        className="mt-1 form-checkbox h-4 w-4 bg-gray-700 border-gray-600 rounded text-emerald-500 focus:ring-emerald-500 cursor-pointer flex-shrink-0"
                    />

                    <div className="min-w-0 flex-1">
                        <div className="min-w-0">
                            <span
                                className={`break-words leading-snug ${
                                    item.status === 'Concluído'
                                        ? 'text-gray-400 line-through'
                                        : isSubCard
                                        ? 'text-slate-200'
                                        : 'text-gray-100 font-medium'
                                }`}
                            >
                                {displayNum && (
                                    <span
                                        className={`font-bold mr-1.5 ${
                                            item.status === 'Concluído' ? 'text-gray-500' : 'text-emerald-400'
                                        }`}
                                    >
                                        {displayNum}
                                    </span>
                                )}
                                <HighlightedText text={cleanTitle} ranges={item.searchRanges} />
                            </span>
                            <RevisionIndicator
                                status={item.revisionStatus}
                                nextRevisionDate={item.nextRevisionDate}
                                lastStudied={item.lastStudied}
                                className="ml-2 inline-flex items-center align-middle"
                            />
                        </div>

                        {hasChildren && totalSubs > 0 && (
                            <span className="block text-[11px] font-medium text-slate-400 mt-1">
                                {completedSubs}/{totalSubs} subtópicos concluídos • {subProgressPct}%
                            </span>
                        )}
                    </div>
                </div>

                {/* Coluna 2: Incidência */}
                <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                    <IncidenceSelector
                        value={item.incidence}
                        onSelect={(val) => handleUpdateIncidence(item, val)}
                    />
                </div>

                {/* Coluna 3: Acertos */}
                <div className="text-center text-green-400 font-semibold">{item.correct}</div>

                {/* Coluna 4: Erros */}
                <div className="text-center text-red-400 font-semibold">{item.incorrect}</div>

                {/* Coluna 5: Total de Questões */}
                <div className="text-center text-blue-400 font-semibold">{item.total}</div>

                {/* Coluna 6: Percentual % */}
                <div className="flex justify-center">
                    <span
                        title={topicPerf.tooltip}
                        className={`inline-flex items-center justify-center min-w-[44px] px-1.5 py-0.5 rounded text-xs font-bold font-mono ${topicPerf.badgeClass}`}
                    >
                        {item.accuracy}%
                    </span>
                </div>

                {/* Coluna 7: Último Estudo */}
                <div className="text-center text-gray-400 text-xs sm:text-sm">
                    {item.lastStudied || '-'}
                </div>

                {/* Coluna 8: Questões (Link) */}
                <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                    {editingTopicIdForLink === item.id ? (
                        <div className="flex items-center gap-1 w-full">
                            <input
                                type="url"
                                value={linkInput}
                                onChange={(e) => setLinkInput(e.target.value)}
                                className="bg-gray-700 border border-gray-600 text-gray-300 rounded-md px-1.5 py-1 text-xs w-full min-w-0"
                                autoFocus
                            />
                            <button onClick={handleSaveLink} className="text-green-400 text-xs font-bold flex-shrink-0">
                                OK
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center justify-center gap-2">
                            {item.questionLink ? (
                                <>
                                    <a
                                        href={item.questionLink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-emerald-400 hover:text-emerald-300 transition-colors"
                                        title="Abrir caderno de questões"
                                    >
                                        <LinkIcon className="w-5 h-5" />
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => handleAddOrEditLinkClick(item)}
                                        className="text-gray-400 hover:text-white transition-colors"
                                        title="Editar link de questões"
                                    >
                                        <EditIcon className="w-4 h-4" />
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => handleAddOrEditLinkClick(item)}
                                    className="bg-emerald-600 hover:bg-emerald-500 text-white p-1.5 rounded-full transition-colors"
                                    title="Adicionar link de questões"
                                >
                                    <PlusCircleIcon className="w-5 h-5" />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Coluna 9: Ações */}
                <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                    <button
                        type="button"
                        className="bg-emerald-600 hover:bg-emerald-500 text-white p-1.5 rounded-full transition-colors"
                        onClick={() => handleAddLogClick(item)}
                        title="Registrar estudo"
                    >
                        <PlusCircleIcon className="w-5 h-5" />
                    </button>
                </div>
            </>
        );
    };

    return (
        <div className="bg-gray-900/50 p-4 overflow-x-auto">
            <div className="min-w-[920px]">
                {/* Cabeçalho alinhado com os cards */}
                <div className={`border border-transparent border-b-gray-700 px-4 py-2 mb-3 text-gray-400 uppercase text-xs font-bold ${TOPICS_GRID_COLS}`}>
                    <div className="pr-2">Tópico</div>
                    <div
                        className="text-center cursor-pointer hover:text-white transition-colors select-none"
                        onClick={onToggleSort}
                    >
                        Incidência {sortOrder === 'desc' ? '↓' : sortOrder === 'asc' ? '↑' : ''}
                    </div>
                    <div className="text-center"><CheckIcon className="w-5 h-5 text-green-400 mx-auto" /></div>
                    <div className="text-center"><XMarkIcon className="w-5 h-5 text-red-400 mx-auto" /></div>
                    <div className="text-center"><PencilIcon className="w-5 h-5 text-blue-400 mx-auto" /></div>
                    <div className="text-center"><PercentIcon className="w-5 h-5 text-white mx-auto" /></div>
                    <div className="text-center">Último Estudo</div>
                    <div className="text-center">Questões</div>
                    <div className="text-right">Ações</div>
                </div>

                {/* Lista de cards de tópicos principais (e sub-cards internos) */}
                <div>
                    {groupedTopics.map((group) => {
                        const { parent, subtopics, isStandaloneSubtopic } = group;
                        const hasChildren = subtopics.length > 0;
                        const isParentExpanded = hasChildren && expandedParentIds.has(parent.id);
                        const completedSubs = subtopics.filter(s => s.status === 'Concluído').length;

                        if (isStandaloneSubtopic) {
                            const isHighlighted = highlightedTopicId === parent.id;
                            return (
                                <div
                                    key={parent.id}
                                    id={`edital-topic-${parent.id}`}
                                    className={`w-full rounded-xl border mb-2.5 overflow-visible transition-all duration-500 ${
                                        isHighlighted
                                            ? 'ring-2 ring-emerald-400/90 border-emerald-400 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                                            : parent.status === 'Concluído'
                                            ? 'border-emerald-500/40 bg-emerald-900/25'
                                            : 'border-slate-700/70 bg-slate-800/40'
                                    }`}
                                >
                                    <div className={`px-4 py-3 text-sm ${TOPICS_GRID_COLS}`}>
                                        {renderColumnsForItem(parent, { isSubCard: true })}
                                    </div>
                                </div>
                            );
                        }

                        const isParentHighlighted = highlightedTopicId === parent.id;
                        return (
                            <div
                                key={parent.id}
                                className={`w-full rounded-xl border mb-2.5 overflow-visible transition-all duration-500 ${
                                    isParentHighlighted && !hasChildren
                                        ? 'ring-2 ring-emerald-400/90 border-emerald-400 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                                        : parent.status === 'Concluído'
                                        ? 'border-emerald-500/40 bg-emerald-900/25'
                                        : 'border-slate-700/70 bg-slate-800/40'
                                }`}
                            >
                                <div
                                    id={`edital-topic-${parent.id}`}
                                    onClick={hasChildren ? () => toggleParentExpand(parent.id) : undefined}
                                    className={`px-4 py-3 text-sm transition-all duration-500 ${TOPICS_GRID_COLS} ${
                                        hasChildren ? 'cursor-pointer hover:bg-slate-800/60 rounded-xl' : ''
                                    } ${
                                        isParentHighlighted && hasChildren
                                            ? 'ring-2 ring-emerald-400/90 bg-emerald-500/15 rounded-xl'
                                            : ''
                                    }`}
                                >
                                    {renderColumnsForItem(parent, {
                                        isSubCard: false,
                                        hasChildren,
                                        isParentExpanded,
                                        completedSubs,
                                        totalSubs: subtopics.length,
                                    })}
                                </div>

                                {hasChildren && isParentExpanded && (
                                    <div className="pt-1 pb-2 border-t border-slate-700/50">
                                        {subtopics.map((sub) => {
                                            const isSubHighlighted = highlightedTopicId === sub.id;
                                            return (
                                                <div
                                                    key={sub.id}
                                                    id={`edital-topic-${sub.id}`}
                                                    className={`rounded-lg border mb-2 mx-3 overflow-visible transition-all duration-500 ${
                                                        isSubHighlighted
                                                            ? 'ring-2 ring-emerald-400/90 border-emerald-400 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                                                            : sub.status === 'Concluído'
                                                            ? 'border-emerald-500/40 bg-emerald-900/25'
                                                            : 'border-slate-700/60 bg-slate-900/50 hover:bg-slate-900/70'
                                                    }`}
                                                >
                                                    <div className={`pl-3 pr-[3px] py-2.5 text-sm ${TOPICS_GRID_COLS}`}>
                                                        {renderColumnsForItem(sub, { isSubCard: true })}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};


const DisciplineRow: React.FC<{ 
    discipline: AggregatedDiscipline,
    onUpdateTopic: (planId: string, disciplineId: string, topicId: string, updates: Partial<Topic>, silent?: boolean) => void;
    onAddLog: (plan: StudyPlan, discipline: Discipline, topic: Topic) => void;
    plans: StudyPlan[];
    sortOrder: 'asc' | 'desc' | 'original';
    onToggleSort: () => void;
    targetDisciplineId?: string | null;
    targetTopicId?: string | null;
    highlightedTopicId?: string | null;
    onTopicFocused?: (topicId: string) => void;
    searchActive?: boolean;
}> = ({ discipline, onUpdateTopic, onAddLog, plans, sortOrder, onToggleSort, targetDisciplineId, targetTopicId, highlightedTopicId, onTopicFocused, searchActive = false }) => {
    const rowRef = React.useRef<HTMLDivElement>(null);
    const hasTargetTopic = React.useMemo(() => {
        if (!targetTopicId) return false;
        return discipline.topics.some(t => t.id === targetTopicId);
    }, [targetTopicId, discipline.topics]);
    const isTarget = React.useMemo(() => {
        if (hasTargetTopic) return true;
        if (!targetDisciplineId || typeof targetDisciplineId !== 'string') return false;
        const normTarget = targetDisciplineId.toLowerCase().trim();
        if (!normTarget) return false;
        const matchesOriginalId = (discipline.originalDisciplines || []).some(
            od => od?.disciplineId && od.disciplineId.toLowerCase() === normTarget
        );
        const matchesName = discipline.name && discipline.name.toLowerCase().trim() === normTarget;
        return matchesOriginalId || matchesName;
    }, [targetDisciplineId, discipline, hasTargetTopic]);
    const [isExpanded, setIsExpanded] = React.useState(() => Boolean(searchActive || isTarget));
    const prevSearchActiveRef = React.useRef(Boolean(searchActive));

    React.useEffect(() => {
        if (searchActive) {
            setIsExpanded(true);
        } else if (prevSearchActiveRef.current && !searchActive) {
            setIsExpanded(Boolean(isTarget));
        }
        prevSearchActiveRef.current = Boolean(searchActive);
    }, [searchActive, isTarget]);

    React.useEffect(() => {
        if (isTarget) {
            setIsExpanded(true);
            if (!targetTopicId) {
                const timer = setTimeout(() => {
                    if (rowRef.current && typeof rowRef.current.scrollIntoView === 'function') {
                        rowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }, 300);
                return () => clearTimeout(timer);
            }
        }
    }, [isTarget, targetTopicId]);

    const primaryDiscId = discipline.originalDisciplines[0]?.disciplineId || discipline.name.replace(/\s+/g, '-').toLowerCase();
    const discPerf = getPerformanceStyle(discipline.accuracy, discipline.totalQuestions, 'soft');
    return (
        <div 
            ref={rowRef} 
            id={`disciplina-${primaryDiscId}`}
            className={`bg-gray-800 rounded-lg overflow-visible border-2 transition-all ${
                isTarget && !targetTopicId ? 'ring-2 ring-emerald-400 border-emerald-500/50 ' : ''
            }${
                discipline.revisionStatus === 'late' ? 'border-red-500/20 shadow-[0_0_15px_rgba(239,68,68,0.05)]' : 'border-transparent'
            }`}>
            <div
                className="flex items-center p-4 cursor-pointer hover:bg-gray-700/50 transition-colors"
                onClick={() => setIsExpanded(!isExpanded)}
            >
                <div className="w-1.5 h-6 rounded-full mr-4" style={{ backgroundColor: discipline.color }}></div>
                <div className="font-bold text-white flex-grow flex items-center gap-3">
                    <div className="flex flex-col">
                        <div className="flex items-center">
                            <HighlightedText text={discipline.name} ranges={discipline.disciplineMatchRanges} />
                            <RevisionIndicator
                                status={discipline.revisionStatus}
                                nextRevisionDate={discipline.nextRevisionDate}
                                lastStudied={discipline.lastStudied}
                                className="ml-2 inline-flex items-center"
                            />
                        </div>
                        <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">Peso: {Number.isInteger(discipline.weight) ? discipline.weight.toFixed(1) : discipline.weight}</span>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <div className="text-xs font-bold px-3 py-1.5 rounded-md bg-gray-900/50 flex items-center">
                        <span className="text-green-400">{discipline.totalCorrect}</span>
                        <span className="text-gray-400 mx-1">/</span>
                        <span className="text-red-400">{discipline.totalIncorrect}</span>
                        <span className="text-gray-400 mx-1.5">|</span>
                        <span
                            title={discPerf.tooltip}
                            className={`inline-flex items-center justify-center px-2 py-0.5 rounded text-xs font-bold font-mono ${discPerf.badgeClass}`}
                        >
                            {discipline.accuracy}%
                        </span>
                    </div>
                    <div className="w-24 flex items-center gap-2">
                        <div className="flex-grow bg-gray-700 rounded-full h-2">
                            <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${discipline.progress}%` }}></div>
                        </div>
                        <span className="text-xs font-semibold text-gray-300">{discipline.progress}%</span>
                    </div>
                    <ChevronDownIcon className={`w-6 h-6 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                </div>
            </div>
            {isExpanded && (
                <TopicsTable 
                    topics={discipline.topics} 
                    onUpdateTopic={onUpdateTopic} 
                    onAddLog={onAddLog} 
                    plans={plans} 
                    sortOrder={sortOrder}
                    onToggleSort={onToggleSort}
                    searchActive={searchActive}
                    targetTopicId={targetTopicId}
                    highlightedTopicId={highlightedTopicId}
                    onTopicFocused={onTopicFocused}
                />
            )}
        </div>
    );
}

interface EditalPageProps {
    plans: StudyPlan[];
    onUpdateTopic: (planId: string, disciplineId: string, topicId: string, updates: Partial<Topic>, silent?: boolean) => void;
    onAddLog: (plan: StudyPlan, discipline: Discipline, topic: Topic) => void;
    onGenericAddLog: () => void;
    selectedFilterPlanIds: string[];
    onSelectPlans: (planIds: string[]) => void;
    targetDisciplineId?: string | null;
    targetTopicId?: string | null;
    onClearTargetParams?: () => void;
}

const EditalPage: React.FC<EditalPageProps> = ({ plans, onUpdateTopic, onAddLog, onGenericAddLog, selectedFilterPlanIds, onSelectPlans, targetDisciplineId, targetTopicId, onClearTargetParams }) => {
    const [activeTargetDiscipline, setActiveTargetDiscipline] = React.useState<string | null>(targetDisciplineId || null);
    const [activeTargetTopic, setActiveTargetTopic] = React.useState<string | null>(targetTopicId || null);
    const [highlightedTopicId, setHighlightedTopicId] = React.useState<string | null>(null);
    const highlightTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    const [incidenceFilter, setIncidenceFilter] = React.useState<TopicIncidence | 'Todas'>('Todas');
    const [weightFilter, setWeightFilter] = React.useState<number | 'Todas'>('Todas');
    const [disciplineSortOrder, setDisciplineSortOrder] = React.useState<'name' | 'weightDesc'>('name');
    const [sortOrder, setSortOrder] = React.useState<'asc' | 'desc' | 'original'>('original');
    const [searchQuery, setSearchQuery] = React.useState('');

    React.useEffect(() => {
        let nextDisc: string | null = targetDisciplineId || null;
        let nextTopic: string | null = targetTopicId || null;
        let nextPlan: string | null = null;

        if (typeof window !== 'undefined' && window.location) {
            try {
                const search = window.location.search;
                if (search) {
                    const urlParams = new URLSearchParams(search);
                    const queryPlan = urlParams.get('planoId');
                    const queryDisc = urlParams.get('disciplinaId') || urlParams.get('disciplina');
                    const queryTopic = urlParams.get('topicoId') || urlParams.get('topico');
                    if (queryPlan && queryPlan.trim()) {
                        nextPlan = queryPlan.trim();
                    }
                    if (!nextDisc && queryDisc && queryDisc.trim()) {
                        nextDisc = queryDisc.trim();
                    }
                    if (!nextTopic && queryTopic && queryTopic.trim()) {
                        nextTopic = queryTopic.trim();
                    }
                }
                const hash = window.location.hash;
                if (!nextDisc && hash && hash.startsWith('#disciplina-')) {
                    const hashDisc = hash.replace('#disciplina-', '').trim();
                    if (hashDisc) {
                        nextDisc = hashDisc;
                    }
                }
            } catch (err) {
                console.warn('Erro ao processar parâmetros de busca do edital:', err);
            }
        }

        if (nextPlan && !selectedFilterPlanIds.includes('all') && !selectedFilterPlanIds.includes(nextPlan)) {
            onSelectPlans([nextPlan]);
        }

        if (nextTopic) {
            setIncidenceFilter('Todas');
            setWeightFilter('Todas');
            setSearchQuery('');
        }

        setActiveTargetDiscipline(nextDisc);
        setActiveTargetTopic(nextTopic);
    }, [targetDisciplineId, targetTopicId, selectedFilterPlanIds, onSelectPlans]);

    const handleTopicFocused = React.useCallback((topicId: string) => {
        setHighlightedTopicId(topicId);
        setActiveTargetTopic(null);
        setActiveTargetDiscipline(null);
        onClearTargetParams?.();

        if (typeof window !== 'undefined' && window.history?.replaceState) {
            try {
                window.history.replaceState(null, '', window.location.pathname);
            } catch {
                // Ignorar erro de history API
            }
        }

        if (highlightTimeoutRef.current) {
            clearTimeout(highlightTimeoutRef.current);
        }
        highlightTimeoutRef.current = setTimeout(() => {
            setHighlightedTopicId(null);
            highlightTimeoutRef.current = null;
        }, 2500);
    }, [onClearTargetParams]);

    React.useEffect(() => {
        return () => {
            if (highlightTimeoutRef.current) {
                clearTimeout(highlightTimeoutRef.current);
            }
        };
    }, []);

    const handleToggleSort = () => {
        setSortOrder(prev => {
            if (prev === 'original') return 'desc';
            if (prev === 'desc') return 'asc';
            return 'original';
        });
    };
    
    const plansToAggregate = React.useMemo(() => {
        return selectedFilterPlanIds.includes('all')
            ? plans
            : plans.filter(p => selectedFilterPlanIds.includes(p.id));
    }, [plans, selectedFilterPlanIds]);

    // 1. Obtenção Dinâmica dos Pesos:
    // Extraia os valores únicos da propriedade peso/weight de disciplinas e tópicos cadastrados e ordene de forma decrescente
    const availableWeights = React.useMemo(() => {
        const weightsSet = new Set<number>();
        const targetPlans = plansToAggregate.length > 0 ? plansToAggregate : plans;

        targetPlans.forEach(plan => {
            (plan.disciplines || []).forEach(disc => {
                const rawDiscWeight = (disc as any).peso !== undefined && (disc as any).peso !== null
                    ? (disc as any).peso
                    : (disc.weight !== undefined && disc.weight !== null ? disc.weight : undefined);

                if (rawDiscWeight !== undefined && rawDiscWeight !== null) {
                    const num = Number(rawDiscWeight);
                    if (!isNaN(num)) {
                        weightsSet.add(num);
                    }
                }

                // Check topics in case topics have individual weights/pesos
                (disc.topicsList || []).forEach((topic: any) => {
                    const rawTopicWeight = topic.peso !== undefined && topic.peso !== null
                        ? topic.peso
                        : (topic.weight !== undefined && topic.weight !== null ? topic.weight : undefined);

                    if (rawTopicWeight !== undefined && rawTopicWeight !== null) {
                        const tNum = Number(rawTopicWeight);
                        if (!isNaN(tNum)) {
                            weightsSet.add(tNum);
                        }
                    }
                });
            });
        });

        // Fallback to all plans if current filter returned no weights
        if (weightsSet.size === 0 && plans.length > 0) {
            plans.forEach(plan => {
                (plan.disciplines || []).forEach(disc => {
                    const rawDiscWeight = (disc as any).peso !== undefined && (disc as any).peso !== null
                        ? (disc as any).peso
                        : (disc.weight !== undefined && disc.weight !== null ? disc.weight : undefined);
                    if (rawDiscWeight !== undefined && rawDiscWeight !== null) {
                        const num = Number(rawDiscWeight);
                        if (!isNaN(num)) {
                            weightsSet.add(num);
                        }
                    }
                });
            });
        }

        // Ordene esses valores de forma decrescente (ex: 3.0, 2.5, 1.2)
        return Array.from(weightsSet).sort((a, b) => b - a);
    }, [plansToAggregate, plans]);

    // Reset weight filter if the selected weight is no longer present
    React.useEffect(() => {
        if (weightFilter !== 'Todas') {
            const exists = availableWeights.some(w => Math.abs(w - weightFilter) < 0.0001);
            if (!exists && availableWeights.length > 0) {
                setWeightFilter('Todas');
            }
        }
    }, [availableWeights, weightFilter]);

    const aggregatedData = React.useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayStr = today.toISOString().split('T')[0];

        const threeDaysFromNow = new Date(today);
        threeDaysFromNow.setDate(today.getDate() + 3);

        const parseDateYYYYMMDD = (dateStr: string): Date => {
            const [year, month, day] = dateStr.split('-').map(Number);
            const date = new Date(year, month - 1, day);
            date.setHours(0, 0, 0, 0);
            return date;
        };

        const disciplineMap = new Map<string, Omit<AggregatedDiscipline, 'topics' | 'revisionStatus' | 'nextRevisionDate' | 'lastStudied'> & { topics: AggregatedTopic[], revisionStatus: RevisionStatus, nextRevisionDate: string | null, lastStudied: string | null }>();
        const allLogs: (HistoryLog & {planId: string, disciplineId: string})[] = [];
        const allRevisions: Revision[] = [];

        plansToAggregate.forEach(plan => {
            plan.disciplines.forEach(disc => {
                if (disc.historyLogs) {
                    allLogs.push(...disc.historyLogs.map(log => ({ ...log, planId: plan.id, disciplineId: disc.id })));
                }
                if (disc.revisions) {
                    allRevisions.push(...disc.revisions);
                }

                const discWeight = (disc as any).peso !== undefined && (disc as any).peso !== null
                    ? Number((disc as any).peso)
                    : (disc.weight !== undefined && disc.weight !== null ? Number(disc.weight) : 1.0);

                if (!disciplineMap.has(disc.name)) {
                    disciplineMap.set(disc.name, {
                        name: disc.name,
                        color: disc.color,
                        weight: discWeight,
                        topics: [],
                        totalTopics: 0,
                        completedTopics: 0,
                        progress: 0,
                        totalCorrect: 0,
                        totalIncorrect: 0,
                        totalQuestions: 0,
                        accuracy: 0,
                        originalDisciplines: [],
                        revisionStatus: null,
                        nextRevisionDate: null,
                        lastStudied: null
                    });
                }

                const aggDisc = disciplineMap.get(disc.name)!;
                aggDisc.originalDisciplines.push({ planId: plan.id, disciplineId: disc.id });
                
                (disc.topicsList || []).forEach(topic => {
                    const topicWeight = (topic as any).peso !== undefined && (topic as any).peso !== null
                        ? Number((topic as any).peso)
                        : ((topic as any).weight !== undefined && (topic as any).weight !== null 
                            ? Number((topic as any).weight) 
                            : discWeight);

                    aggDisc.topics.push({
                        ...topic,
                        originalPlanId: plan.id,
                        originalDisciplineId: disc.id,
                        correct: 0,
                        incorrect: 0,
                        total: 0,
                        accuracy: 0,
                        lastStudied: null,
                        revisionStatus: null,
                        nextRevisionDate: null,
                        incidence: topic.incidence || 'Média',
                        weight: topicWeight
                    });
                });
            });
        });

        let lateCount = 0;
        let todayCount = 0;
        let upcomingCount = 0;
        let masteredCount = 0;

        const incidenceCounts = {
            'Muito Alta': 0,
            'Alta': 0,
            'Média': 0,
            'Baixa': 0,
            'Muito Baixa': 0
        };

        const finalDisciplines = Array.from(disciplineMap.values()).map(aggDisc => {
            const orderedRawTopics = sortTopics(aggDisc.topics).map(t => ({
                ...t,
                isSubtopic: t.isSubtopic ?? detectSubtopicFromLine(t.name),
                cleanName: t.cleanName ?? (stripTopicPrefix(t.name) || t.name.trim()),
            }));
            let topicArray = computeHierarchicalNumbers(orderedRawTopics);

            // Apply weight filter to topics (before counting incidence totals so cards always reflect all topics & subtopics)
            if (weightFilter !== 'Todas') {
                topicArray = topicArray.filter(t => {
                    const tWeight = t.weight !== undefined ? t.weight : aggDisc.weight;
                    return Math.abs(tWeight - weightFilter) < 0.0001;
                });
            }

            // Count all topics + subtopics per incidence level before applying incidence filter
            topicArray.forEach(topic => {
                incidenceCounts[topic.incidence || 'Média']++;
            });

            // Apply incidence filter
            if (incidenceFilter !== 'Todas') {
                topicArray = topicArray.filter(t => t.incidence === incidenceFilter);
            }

            let discRevisionStatus: RevisionStatus = null;
            let discEarliestRevisionTime: number | null = null;
            let discNextRevisionDate: string | null = null;
            let discMostRecentStudyDate: Date | null = null;
            
            topicArray.forEach(topic => {
                const cleanTopicLower = (topic.cleanName || stripTopicPrefix(topic.name)).toLowerCase();
                const topicLogs = allLogs.filter(log => 
                    log.disciplineId === topic.originalDisciplineId &&
                    (log.topic === topic.name || (cleanTopicLower && stripTopicPrefix(log.topic || '').toLowerCase() === cleanTopicLower))
                );
                topic.correct = topicLogs.reduce((sum, log) => (Number(sum) || 0) + (Number(log.correct) || 0), 0);
                topic.incorrect = topicLogs.reduce((sum, log) => (Number(sum) || 0) + (Number(log.incorrect) || 0), 0);
                topic.total = (Number(topic.correct) || 0) + (Number(topic.incorrect) || 0);
                topic.accuracy = topic.total > 0 ? Math.round(((Number(topic.correct) || 0) / Number(topic.total)) * 100) : 0;

                // Mastered Topics: 80%+ accuracy and 25+ questions
                if (topic.accuracy >= 80 && topic.total >= 25) {
                    masteredCount++;
                }

                // Calculate Topic Revision Status
                const topicRevisions = allRevisions.filter(r => 
                    r.disciplineId === topic.originalDisciplineId && 
                    r.status === 'Programada' &&
                    (r.topicName === topic.name || (cleanTopicLower && stripTopicPrefix(r.topicName || '').toLowerCase() === cleanTopicLower))
                );
                if (topicRevisions.length > 0) {
                    const sortedRevisions = [...topicRevisions].sort(
                        (a, b) => parseDateYYYYMMDD(a.dueDate).getTime() - parseDateYYYYMMDD(b.dueDate).getTime()
                    );
                    const earliestRev = sortedRevisions[0];
                    const earliestRevTime = parseDateYYYYMMDD(earliestRev.dueDate).getTime();

                    const hasLate = sortedRevisions.some(r => parseDateYYYYMMDD(r.dueDate) < today);
                    const hasToday = sortedRevisions.some(r => parseDateYYYYMMDD(r.dueDate).getTime() === today.getTime());
                    topic.revisionStatus = hasLate ? 'late' : hasToday ? 'today' : 'future';
                    topic.nextRevisionDate = formatDateToDisplay(earliestRev.dueDate);
                    
                    // Update Discipline Revision Status (priority: late > today > future)
                    if (topic.revisionStatus === 'late') {
                        discRevisionStatus = 'late';
                    } else if (topic.revisionStatus === 'today' && discRevisionStatus !== 'late') {
                        discRevisionStatus = 'today';
                    } else if (topic.revisionStatus === 'future' && !discRevisionStatus) {
                        discRevisionStatus = 'future';
                    }

                    if (discEarliestRevisionTime === null || earliestRevTime < discEarliestRevisionTime) {
                        discEarliestRevisionTime = earliestRevTime;
                        discNextRevisionDate = topic.nextRevisionDate;
                    }
                }

                let mostRecentDate: Date | null = null;
                if (topicLogs.length > 0) {
                    const mostRecentLog = topicLogs.sort((a, b) => parseDate(b.date).getTime() - parseDate(a.date).getTime())[0];
                    mostRecentDate = parseDate(mostRecentLog.date);
                }
                if (topic.status === 'Concluído' && topic.completionDate) {
                    const completionDate = new Date(topic.completionDate + 'T00:00:00'); 
                    if (!mostRecentDate || completionDate.getTime() > mostRecentDate.getTime()) {
                        mostRecentDate = completionDate;
                    }
                }
                if (mostRecentDate) {
                    topic.lastStudied = formatDateToDisplay(mostRecentDate.toISOString().split('T')[0]);
                    if (!discMostRecentStudyDate || mostRecentDate.getTime() > discMostRecentStudyDate.getTime()) {
                        discMostRecentStudyDate = mostRecentDate;
                    }
                }
            });

            const totalCorrect = topicArray.reduce((sum, t) => sum + t.correct, 0);
            const totalIncorrect = topicArray.reduce((sum, t) => sum + t.incorrect, 0);
            const totalQuestions = totalCorrect + totalIncorrect;
            const completedTopics = topicArray.filter(t => t.status === 'Concluído').length;
            
            return {
                ...aggDisc,
                topics: topicArray,
                totalTopics: topicArray.length,
                completedTopics,
                progress: topicArray.length > 0 ? Math.round((completedTopics / topicArray.length) * 100) : 0,
                totalCorrect,
                totalIncorrect,
                totalQuestions,
                accuracy: totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0,
                originalDisciplines: aggDisc.originalDisciplines || [],
                revisionStatus: discRevisionStatus,
                nextRevisionDate: discNextRevisionDate,
                lastStudied: discMostRecentStudyDate ? formatDateToDisplay(discMostRecentStudyDate.toISOString().split('T')[0]) : null
            };
        }).filter(d => {
            // Hide disciplines with no topics after filtering
            if (d.topics.length === 0) return false;
            // Apply weight filter
            if (weightFilter !== 'Todas') {
                const matchesDisc = Math.abs(d.weight - weightFilter) < 0.0001;
                const hasMatchingTopics = d.topics.some(t => {
                    const tWeight = t.weight !== undefined ? t.weight : d.weight;
                    return Math.abs(tWeight - weightFilter) < 0.0001;
                });
                if (!matchesDisc && !hasMatchingTopics) return false;
            }
            return true;
        });

        // Calculate summary counts from all revisions
        allRevisions.forEach(r => {
            if (r.status !== 'Programada') return;
            const dueDate = parseDateYYYYMMDD(r.dueDate);
            if (dueDate < today) {
                lateCount++;
            } else if (r.dueDate === todayStr) {
                todayCount++;
            } else if (dueDate <= threeDaysFromNow) {
                upcomingCount++;
            }
        });

        const overallTotalTopics = finalDisciplines.reduce((sum, d) => sum + d.totalTopics, 0);
        const overallCompletedTopics = finalDisciplines.reduce((sum, d) => sum + d.completedTopics, 0);
        
        // Apply discipline sorting
        const sortedDisciplines = [...finalDisciplines].sort((a, b) => {
            if (disciplineSortOrder === 'weightDesc') {
                if (b.weight !== a.weight) return b.weight - a.weight;
            }
            return a.name.localeCompare(b.name);
        });

        return {
            disciplines: sortedDisciplines,
            overallTotalTopics,
            overallCompletedTopics,
            overallProgress: overallTotalTopics > 0 ? Math.round((overallCompletedTopics / overallTotalTopics) * 100) : 0,
            lateCount,
            todayCount,
            upcomingCount,
            masteredCount,
            incidenceCounts
        };
    }, [plansToAggregate, incidenceFilter, weightFilter, disciplineSortOrder]);

    const isSearchActive = searchQuery.trim().length > 0;

    const displayedDisciplines = React.useMemo(() => {
        const trimmed = searchQuery.trim();
        if (!trimmed) return aggregatedData.disciplines;

        return aggregatedData.disciplines
            .map((disc): AggregatedDiscipline | null => {
                const discMatch = matchEditalText(disc.name, trimmed);
                const matchedTopics: AggregatedTopic[] = [];

                disc.topics.forEach((topic) => {
                    const cleanTitle = topic.cleanName ?? (stripTopicPrefix(topic.name) || topic.name.trim());
                    const titleMatch = matchEditalText(cleanTitle, trimmed);
                    if (titleMatch.matched) {
                        matchedTopics.push({
                            ...topic,
                            searchRanges: titleMatch.ranges,
                        });
                    } else if (topic.displayNumber) {
                        const numMatch = matchEditalText(topic.displayNumber, trimmed);
                        if (numMatch.matched) {
                            matchedTopics.push(topic);
                        }
                    }
                });

                if (matchedTopics.length > 0) {
                    return {
                        ...disc,
                        topics: matchedTopics,
                        disciplineMatchRanges: discMatch.matched ? discMatch.ranges : undefined,
                    };
                }

                if (discMatch.matched) {
                    return {
                        ...disc,
                        disciplineMatchRanges: discMatch.ranges,
                    };
                }

                return null;
            })
            .filter((d): d is AggregatedDiscipline => d !== null);
    }, [aggregatedData.disciplines, searchQuery]);


    return (
        <>
            <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h1 className="text-3xl font-bold text-white">Edital Verticalizado</h1>
                <button
                    onClick={onGenericAddLog}
                    className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3 px-6 rounded-lg flex items-center gap-3 transition-colors w-full sm:w-auto justify-center shadow-lg hover:shadow-emerald-500/50"
                >
                    <PlusCircleIcon className="w-7 h-7" />
                    <span>Adicionar Estudo</span>
                </button>
            </header>

            <PlanFilter plans={plans} selectedPlanIds={selectedFilterPlanIds} onSelectPlans={onSelectPlans} />

            <div className="space-y-8">
                <div className="bg-gray-800 p-6 rounded-xl shadow-lg">
                    <div className="flex justify-between items-center mb-2">
                        <h2 className="text-sm font-bold text-gray-300 uppercase">Progresso no Edital</h2>
                        <span className="text-2xl font-bold text-white">{aggregatedData.overallProgress}%</span>
                    </div>
                    <ProgressBar percentage={aggregatedData.overallProgress} />
                    <p className="text-sm text-gray-400 mt-2">{aggregatedData.overallCompletedTopics} de {aggregatedData.overallTotalTopics} Tópicos concluídos</p>
                </div>

                <RevisionSummaryPanel 
                    lateCount={aggregatedData.lateCount}
                    todayCount={aggregatedData.todayCount}
                    upcomingCount={aggregatedData.upcomingCount}
                    masteredCount={aggregatedData.masteredCount}
                />

                {/* Weight Filter, Discipline Sort & Smart Search */}
                <div className="flex flex-col md:flex-row gap-4 items-end">
                    <div className="w-full md:w-64">
                        <label className="block text-xs font-bold text-emerald-400 uppercase tracking-wide mb-2">Filtrar por Peso</label>
                        <div className="relative">
                            <select 
                                value={weightFilter} 
                                onChange={(e) => setWeightFilter(e.target.value === 'Todas' ? 'Todas' : Number(e.target.value))}
                                className="w-full bg-gray-800 border border-gray-700 text-gray-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-emerald-500 outline-none appearance-none cursor-pointer"
                            >
                                <option value="Todas">Todos os Pesos</option>
                                {availableWeights.map((w) => (
                                    <option key={w} value={w}>
                                        Peso {Number.isInteger(w) ? w.toFixed(1) : w}
                                    </option>
                                ))}
                            </select>
                            <ChevronDownIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
                        </div>
                    </div>
                    <div className="w-full md:w-64">
                        <label className="block text-xs font-bold text-emerald-400 uppercase tracking-wide mb-2">Ordenar Disciplinas</label>
                        <div className="relative">
                            <select 
                                value={disciplineSortOrder} 
                                onChange={(e) => setDisciplineSortOrder(e.target.value as any)}
                                className="w-full bg-gray-800 border border-gray-700 text-gray-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-emerald-500 outline-none appearance-none"
                            >
                                <option value="name">Nome (A-Z)</option>
                                <option value="weightDesc">Maior peso primeiro</option>
                            </select>
                            <ChevronDownIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
                        </div>
                    </div>
                    <div className="w-full md:flex-1">
                        <label className="block text-xs font-bold text-emerald-400 uppercase tracking-wide mb-2">Pesquisar no Edital</label>
                        <div className="relative">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Buscar assunto, lei ou sigla (ex: lgpd, drogas, 8.112)..."
                                aria-label="Buscar assunto, lei ou sigla"
                                className="w-full bg-gray-800 border border-gray-700 text-gray-200 placeholder-gray-500 rounded-lg pl-10 pr-9 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-colors"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    title="Limpar busca"
                                    aria-label="Limpar busca"
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-white rounded-full hover:bg-gray-700/70 transition-colors cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Incidence Summary & Filter */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <button 
                        onClick={() => setIncidenceFilter('Todas')}
                        className={`p-4 rounded-xl border transition-all flex flex-col items-center justify-center text-center ${incidenceFilter === 'Todas' ? 'bg-emerald-500/20 border-emerald-500 shadow-lg' : 'bg-gray-800/50 border-gray-700 hover:bg-gray-800'}`}
                    >
                        <span className="text-2xl font-black text-white mb-1">Σ</span>
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Todas</span>
                    </button>
                    {(['Muito Alta', 'Alta', 'Média', 'Baixa'] as const).map(level => (
                        <button 
                            key={level}
                            onClick={() => setIncidenceFilter(level)}
                            className={`p-4 rounded-xl border transition-all flex flex-col items-center justify-center text-center ${incidenceFilter === level ? 'bg-emerald-500/20 border-emerald-500 shadow-lg' : 'bg-gray-800/50 border-gray-700 hover:bg-gray-800'}`}
                        >
                            <span className="text-2xl font-black mb-1">{INCIDENCE_CONFIG[level].icon}</span>
                            <span className={`text-[10px] font-black uppercase tracking-widest ${INCIDENCE_CONFIG[level].text}`}>{level}</span>
                            <span className="text-xs font-bold text-gray-500 mt-1">{aggregatedData.incidenceCounts[level]} tópicos</span>
                        </button>
                    ))}
                </div>

                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Disciplinas</span>
                        <PerformanceLegend />
                    </div>
                    {displayedDisciplines.map(discipline => (
                        <DisciplineRow 
                            key={discipline.name} 
                            discipline={discipline} 
                            onUpdateTopic={onUpdateTopic} 
                            onAddLog={onAddLog} 
                            plans={plans} 
                            sortOrder={sortOrder}
                            onToggleSort={handleToggleSort}
                            targetDisciplineId={activeTargetDiscipline}
                            targetTopicId={activeTargetTopic}
                            highlightedTopicId={highlightedTopicId}
                            onTopicFocused={handleTopicFocused}
                            searchActive={isSearchActive}
                        />
                    ))}
                    {displayedDisciplines.length === 0 && (
                        <div className="bg-gray-800 rounded-lg p-12 text-center">
                            <p className="text-gray-400">
                                {isSearchActive
                                    ? `Nenhuma disciplina, tópico ou subtópico encontrado para "${searchQuery.trim()}".`
                                    : 'Nenhuma disciplina ou tópico encontrado com os filtros selecionados.'}
                            </p>
                        </div>
                    )}
                </div>

            </div>
        </>
    );
};

export default EditalPage;