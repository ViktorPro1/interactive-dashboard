import React, { useMemo, useState } from 'react';
import { AggregationType, ColumnSchema, DataRow } from '../../types/data';
import { aggregateData, CHART_PALETTE, formatMetricValue } from '../../utils/dataParser';

interface DonutChartProps {
  rows: DataRow[];
  columns: ColumnSchema[];
  categoryKey: string;
  metricKey: string;
  aggregation: AggregationType;
  selectedValue?: string;
  onSelectValue?: (val: string) => void;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  rows,
  columns,
  categoryKey,
  metricKey,
  aggregation,
  selectedValue,
  onSelectValue,
}) => {
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  const metricCol = columns.find((c) => c.key === metricKey);
  const format = aggregation === 'count' ? 'integer' : metricCol?.format;
  const currencySymbol = metricCol?.currencySymbol;

  const { slices, total } = useMemo(() => {
    const { points } = aggregateData(rows, categoryKey, metricKey, aggregation, 'desc');
    const topPoints = points.slice(0, 7);
    if (points.length > 7) {
      const restVal = points.slice(7).reduce((acc, p) => acc + p.value, 0);
      const restCount = points.slice(7).reduce((acc, p) => acc + p.count, 0);
      topPoints.push({ label: 'Інше', value: restVal, count: restCount });
    }
    const sum = topPoints.reduce((acc, p) => acc + Math.max(0, p.value), 0);
    return { slices: topPoints, total: sum };
  }, [rows, categoryKey, metricKey, aggregation]);

  if (slices.length === 0 || total <= 0) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        Недостатньо числових даних для побудови секторної діаграми.
      </div>
    );
  }

  const size = 200;
  const center = size / 2;
  const radius = 74;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  const activeSlice =
    slices.find((s) => s.label === (hoveredLabel ?? selectedValue)) ?? null;

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="relative mx-auto flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          {slices.map((slice, idx) => {
            const share = slice.value / total;
            const dashLength = Math.max(0, share * circumference - 2);
            const dashOffset = -cumulativeOffset * circumference;
            cumulativeOffset += share;

            const isSelected = selectedValue === slice.label;
            const isHovered = hoveredLabel === slice.label;
            const isDimmed =
              (selectedValue && !isSelected) || (hoveredLabel && !isHovered);

            return (
              <circle
                key={slice.label}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={CHART_PALETTE[idx % CHART_PALETTE.length]}
                strokeWidth={isHovered || isSelected ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${dashLength} ${circumference}`}
                strokeDashoffset={dashOffset}
                strokeOpacity={isDimmed ? 0.35 : 1}
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setHoveredLabel(slice.label)}
                onMouseLeave={() => setHoveredLabel(null)}
                onClick={() => onSelectValue?.(slice.label)}
              />
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[116px]">
            {activeSlice ? activeSlice.label : 'Загалом'}
          </span>
          <span className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatMetricValue(
              activeSlice ? activeSlice.value : total,
              format,
              true,
              currencySymbol
            )}
          </span>
          {activeSlice && (
            <span className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {((activeSlice.value / total) * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      {/* Interactive Breakdown Legend */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800">
        {slices.map((slice, idx) => {
          const pct = (slice.value / total) * 100;
          const isSelected = selectedValue === slice.label;
          return (
            <button
              key={slice.label}
              type="button"
              onClick={() => onSelectValue?.(slice.label)}
              onMouseEnter={() => setHoveredLabel(slice.label)}
              onMouseLeave={() => setHoveredLabel(null)}
              className={`flex w-full items-center justify-between py-2.5 px-2 text-left text-xs transition-colors rounded-md ${
                isSelected
                  ? 'bg-blue-50/80 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0 pr-2">
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                />
                <span className="truncate font-medium">{slice.label}</span>
              </span>
              <span className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                <span className="text-slate-400 dark:text-slate-500">
                  {pct.toFixed(1)}%
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatMetricValue(slice.value, format, false, currencySymbol)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
