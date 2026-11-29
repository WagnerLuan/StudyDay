import * as React from 'react';
import { PERFORMANCE_LEGEND_ITEMS } from '../src/utils/performanceUtils';

interface PerformanceLegendProps {
    className?: string;
}

const PerformanceLegend: React.FC<PerformanceLegendProps> = ({ className = '' }) => {
    return (
        <div
            className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400 ${className}`}
            aria-label="Legenda das faixas de desempenho"
        >
            {PERFORMANCE_LEGEND_ITEMS.map((item, idx) => (
                <React.Fragment key={item.tier}>
                    {idx > 0 && (
                        <span className="text-slate-600 select-none hidden sm:inline" aria-hidden="true">
                            •
                        </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${item.dotClass}`} />
                        <span>
                            <span className={`font-semibold ${item.textClass}`}>{item.range}</span>{' '}
                            <span className="text-slate-300">{item.label}</span>
                        </span>
                    </span>
                </React.Fragment>
            ))}
        </div>
    );
};

export default PerformanceLegend;
