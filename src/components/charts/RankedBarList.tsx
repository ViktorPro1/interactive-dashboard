import React, { useMemo } from 'react';
import { AggregationType, ColumnSchema, DataRow } from '../../types/data';
import { aggregateData, formatMetricValue } from '../../utils/dataParser';

interface RankedBarListProps {
  rows: DataRow[];
  columns: ColumnSchema[];
  categoryKey: string;
  metricKey: string;
  aggregation: AggregationType;
  limit?: number;
  selectedValue?: string;
  onSelectValue?: (val: string) => void;
}

export const RankedBarList: React.FC<RankedBarListProps> = ({
  rows,
  columns,
  categoryKey,
  metricKey,
  aggregation,
  limit = 12,
  selectedValue,
  onSelectValue,
}) => {
  const metricCol = columns.find((c) => c.key === metricKey);
  const format = aggregation === 'count' ? 'integer' : metricCol?.format;
  const currencySymbol = metricCol?.currencySymbol;

  const { items, maxVal, totalVal } = useMemo(() => {
    const { points } = aggregateData(rows, categoryKey, metricKey, aggregation, 'desc');
    const sliced = points.slice(0, limit);
    const max = Math.max(1, ...sliced.map((p) => p.value));
    const sum = points.reduce((acc, p) => acc + p.value, 0);
    return { items: sliced, maxVal: max, totalVal: sum || 1 };
  }, [rows, categoryKey, metricKey, aggregation, limit]);

  if (items.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        Немає категорій для рейтингу.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {items.map((item, idx) => {
        const widthPct = Math.max(2, (item.value / maxVal) * 100);
        const sharePct = (item.value / totalVal) * 100;
        const isSelected = selectedValue === item.label;
        const isDimmed = selectedValue && !isSelected;

        return (
          <button
            key={item.label}
            type="button"
            onClick={() => onSelectValue?.(item.label)}
            className={`group block w-full rounded-md px-2 py-1.5 text-left transition-colors ${
              isSelected
                ? 'bg-blue-50/80 dark:bg-blue-950/40'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
            } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
          >
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="flex items-baseline gap-2 min-w-0">
                <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500 w-4 shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="truncate font-medium text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                  {item.label}
                </span>
              </span>
              <span className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  {item.count} шт. · {sharePct.toFixed(1)}%
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatMetricValue(item.value, format, false, currencySymbol)}
                </span>
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
};
