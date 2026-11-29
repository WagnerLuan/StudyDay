export type PerformanceTier = 'none' | 'dominado' | 'competitivo' | 'atencao' | 'critico';

export type PerformanceBadgeVariant = 'soft' | 'solid';

export interface PerformanceStyle {
    tier: PerformanceTier;
    label: string;
    isNotStarted: boolean;
    isLowSample: boolean;
    badgeClass: string;
    softBadgeClass: string;
    solidBadgeClass: string;
    textClass: string;
    dotClass: string;
    borderClass: string;
    tooltip?: string;
}

export const PERFORMANCE_LEGEND_ITEMS = [
    {
        tier: 'dominado' as const,
        range: '≥85%',
        label: 'Dominado',
        dotClass: 'bg-emerald-400',
        textClass: 'text-emerald-400',
    },
    {
        tier: 'competitivo' as const,
        range: '70–84,9%',
        label: 'Competitivo',
        dotClass: 'bg-sky-400',
        textClass: 'text-sky-400',
    },
    {
        tier: 'atencao' as const,
        range: '55–69,9%',
        label: 'Atenção',
        dotClass: 'bg-amber-400',
        textClass: 'text-amber-400',
    },
    {
        tier: 'critico' as const,
        range: '<55%',
        label: 'Crítico',
        dotClass: 'bg-rose-400',
        textClass: 'text-rose-400',
    },
];

export const MINIMUM_SAMPLE_QUESTIONS = 5;

export function getPerformanceStyle(
    percentage: number,
    totalQuestions: number,
    variant: PerformanceBadgeVariant = 'soft'
): PerformanceStyle {
    const safeQuestions = Math.max(0, Number(totalQuestions) || 0);
    const safePercentage = Number.isFinite(percentage) ? percentage : 0;

    if (safeQuestions === 0) {
        const neutralBadge = 'bg-slate-800 text-slate-400 border border-slate-700';
        return {
            tier: 'none',
            label: 'Não iniciada',
            isNotStarted: true,
            isLowSample: false,
            badgeClass: neutralBadge,
            softBadgeClass: neutralBadge,
            solidBadgeClass: neutralBadge,
            textClass: 'text-slate-400',
            dotClass: 'bg-slate-400',
            borderClass: 'border-slate-700',
            tooltip: undefined,
        };
    }

    const isLowSample = safeQuestions > 0 && safeQuestions < MINIMUM_SAMPLE_QUESTIONS;
    const tooltip = isLowSample
        ? `Amostra baixa (${safeQuestions} questões) — resolva ao menos ${MINIMUM_SAMPLE_QUESTIONS} questões para consolidar o diagnóstico`
        : undefined;

    let tier: PerformanceTier;
    let label: string;
    let baseSoft: string;
    let baseSolid: string;
    let textClass: string;
    let dotClass: string;
    let borderClass: string;

    if (safePercentage >= 85) {
        tier = 'dominado';
        label = 'Dominado';
        baseSoft = 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40';
        baseSolid = 'bg-emerald-500 text-white border border-emerald-500';
        textClass = 'text-emerald-400';
        dotClass = 'bg-emerald-400';
        borderClass = 'border-emerald-500/40';
    } else if (safePercentage >= 70) {
        tier = 'competitivo';
        label = 'Competitivo';
        baseSoft = 'bg-sky-500/20 text-sky-400 border border-sky-500/40';
        baseSolid = 'bg-sky-500 text-white border border-sky-500';
        textClass = 'text-sky-400';
        dotClass = 'bg-sky-400';
        borderClass = 'border-sky-500/40';
    } else if (safePercentage >= 55) {
        tier = 'atencao';
        label = 'Atenção';
        baseSoft = 'bg-amber-500/20 text-amber-400 border border-amber-500/40';
        baseSolid = 'bg-amber-500 text-slate-950 border border-amber-500';
        textClass = 'text-amber-400';
        dotClass = 'bg-amber-400';
        borderClass = 'border-amber-500/40';
    } else {
        tier = 'critico';
        label = 'Crítico';
        baseSoft = 'bg-rose-500/20 text-rose-400 border border-rose-500/40';
        baseSolid = 'bg-rose-500 text-white border border-rose-500';
        textClass = 'text-rose-400';
        dotClass = 'bg-rose-400';
        borderClass = 'border-rose-500/40';
    }

    const lowSampleSuffix = ' border-dashed opacity-75';
    const softBadgeClass = isLowSample ? `${baseSoft}${lowSampleSuffix}` : baseSoft;
    const solidBadgeClass = isLowSample ? `${baseSoft}${lowSampleSuffix}` : baseSolid;
    const badgeClass = variant === 'solid' ? solidBadgeClass : softBadgeClass;

    return {
        tier,
        label,
        isNotStarted: false,
        isLowSample,
        badgeClass,
        softBadgeClass,
        solidBadgeClass,
        textClass,
        dotClass,
        borderClass,
        tooltip,
    };
}
