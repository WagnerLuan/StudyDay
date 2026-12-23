"use client";

import * as React from 'react';
import { StudyBlock, Discipline } from '../types';
import { ClockIcon, CheckIcon, XMarkIcon } from '../constants';
import { formatarDuracaoHHMM } from '../src/utils/timeUtils';

interface StudyBlockCardProps {
    block: StudyBlock;
    discipline: Discipline;
    onClick: () => void;
    onComplete: () => void;
    isCompletedOnDate: boolean;
    isMissed: boolean;
    isDragging?: boolean;
    onDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragEnd?: (e: React.DragEvent<HTMLDivElement>) => void;
}

const StudyBlockCard: React.FC<StudyBlockCardProps> = ({
    block,
    discipline,
    onClick,
    onComplete,
    isCompletedOnDate,
    isMissed,
    isDragging = false,
    onDragStart,
    onDragEnd,
}) => {
    const wasDraggedRef = React.useRef(false);

    // Função para limpar e formatar as categorias
    const categories = React.useMemo(() => {
        let rawType = block.type;
        let parsed: string[] = [];

        if (Array.isArray(rawType)) {
            parsed = rawType;
        } else if (typeof rawType === 'string') {
            if (rawType.startsWith('[') && rawType.endsWith(']')) {
                try {
                    parsed = JSON.parse(rawType);
                } catch (e) {
                    parsed = rawType.replace(/[\[\]"]/g, '').split(',').map(c => c.trim());
                }
            } else {
                parsed = rawType.split(',').map(c => c.trim());
            }
        }

        return parsed.map(c => c.replace(/"/g, '')).filter(c => c !== '');
    }, [block.type]);

    const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
        if (!onDragStart) return;
        wasDraggedRef.current = true;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', block.id);
        onDragStart(e);
    };

    const handleDragEnd = (e: React.DragEvent<HTMLDivElement>) => {
        onDragEnd?.(e);
        setTimeout(() => {
            wasDraggedRef.current = false;
        }, 0);
    };

    const handleClick = () => {
        if (wasDraggedRef.current) {
            return;
        }
        onClick();
    };

    return (
        <div
            draggable={Boolean(onDragStart)}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            className={`group relative p-3.5 rounded-xl border-l-[6px] shadow-md transition-all cursor-grab active:cursor-grabbing select-none flex flex-col gap-2.5 ${
                isDragging
                    ? 'opacity-40 scale-[0.98]'
                    : 'hover:scale-[1.02] hover:shadow-lg'
            } ${
                isCompletedOnDate 
                    ? 'bg-emerald-500/10 border-emerald-500/40 ring-1 ring-emerald-500/20' 
                    : isMissed
                        ? 'bg-red-500/10 border-red-500/40 ring-1 ring-red-500/20'
                        : 'bg-gray-800 border-gray-700 hover:border-gray-500'
            }`}
            style={{ borderLeftColor: discipline.color }}
            onClick={handleClick}
        >
            {/* Header: Discipline Name */}
            <div className="flex justify-between items-start gap-2">
                <h4 className={`font-bold text-[13px] leading-tight line-clamp-2 flex-grow ${
                    isCompletedOnDate ? 'text-emerald-400' : isMissed ? 'text-red-400' : 'text-white'
                }`}>
                    {discipline.name}
                </h4>
                {isCompletedOnDate && (
                    <div className="bg-emerald-500 rounded-full p-0.5 shadow-lg shadow-emerald-500/40">
                        <CheckIcon className="w-3 h-3 text-white" />
                    </div>
                )}
                {isMissed && !isCompletedOnDate && (
                    <div className="bg-red-500 rounded-full p-0.5 shadow-lg shadow-red-500/40">
                        <XMarkIcon className="w-3 h-3 text-white" />
                    </div>
                )}
            </div>
            
            {/* Categories as Badges + Status Tag (ao lado das categorias para não espremer os horários) */}
            <div className="flex flex-wrap items-center gap-1.5">
                {categories.map(cat => (
                    <span key={cat} className={`px-2 py-0.5 text-[9px] font-black rounded uppercase tracking-wider border ${
                        isCompletedOnDate 
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' 
                            : isMissed
                                ? 'bg-red-500/20 text-red-300 border-red-500/30'
                                : 'bg-gray-700/50 text-emerald-400 border-emerald-500/20'
                    }`}>
                        {cat}
                    </span>
                ))}
                {isCompletedOnDate && (
                    <span className="px-1.5 py-0.5 text-[8px] font-black rounded uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                        Concluído
                    </span>
                )}
                {isMissed && !isCompletedOnDate && (
                    <span className="px-1.5 py-0.5 text-[8px] font-black rounded uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/30 flex items-center gap-1">
                        Não Realizado
                    </span>
                )}
            </div>

            {/* Info: Time & Duration - Lado a lado com flex-wrap seguro e espaçamento constante */}
            <div className="flex items-center flex-wrap gap-2 pt-0.5 pr-1">
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 flex-shrink-0">
                    <ClockIcon className={`w-3.5 h-3.5 flex-shrink-0 ${
                        isCompletedOnDate ? 'text-emerald-400' : isMissed ? 'text-red-400' : 'text-emerald-500'
                    }`} />
                    <span className="whitespace-nowrap font-mono">{formatarDuracaoHHMM(block.duration_minutes)}</span>
                </div>
                {block.start_time && (
                    <div className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-medium whitespace-nowrap ${
                        isCompletedOnDate 
                            ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300' 
                            : isMissed
                                ? 'bg-red-950/40 border-red-500/30 text-red-300'
                                : 'bg-gray-900/70 border-gray-700 text-gray-300'
                    }`}>
                        {block.start_time}
                    </div>
                )}
            </div>

            {/* Observation Summary */}
            {block.name && (
                <p className="text-[10px] text-gray-500 italic line-clamp-1 border-t border-gray-700/50 pt-2">
                    {block.name}
                </p>
            )}

            {/* Quick Action: Complete (Visible on Hover) */}
            {!isCompletedOnDate && (
                <button
                    type="button"
                    draggable={false}
                    onMouseDown={(e) => e.stopPropagation()}
                    onDragStart={(e) => e.stopPropagation()}
                    onClick={(e) => { e.stopPropagation(); onComplete(); }}
                    className="absolute -top-2 -right-2 hidden group-hover:flex items-center justify-center w-7 h-7 bg-emerald-500 text-white rounded-full shadow-xl hover:bg-emerald-600 transition-all transform hover:scale-110 z-10 cursor-pointer"
                    title="Concluir Estudo"
                >
                    <CheckIcon className="w-4 h-4" />
                </button>
            )}
        </div>
    );
};

export default StudyBlockCard;