import React, { useMemo, useState } from 'react';
import { AggregationType, ColumnSchema, DataRow } from '../../types/data';
import { computeAggregation, formatMetricValue, parseNumericValue } from '../../utils/dataParser';

interface HeatmapChartProps {
  rows: DataRow[];
  columns: ColumnSchema[];
  rowKey: string;
  colKey: string;
  metricKey: string;
  aggregation: AggregationType;
}

export const HeatmapChart: React.FC<HeatmapChartProps> = ({
  rows,
  columns,
  rowKey,
  colKey,
  metricKey,
  aggregation,
}) => {
  const [hoveredCell, setHoveredCell] = useState<{
    r: string;
    c: string;
    val: number;
    count: number;
  } | null>(null);

  const metricCol = columns.find((c) => c.key === metricKey);
  const format = aggregation === 'count' ? 'integer' : metricCol?.format;
  const currencySymbol = metricCol?.currencySymbol;

  const { rowLabels, colLabels, matrix, maxVal } = useMemo(() => {
    const rSet = new Map<string, number>();
    const cSet = new Map<string, number>();
    const cellBuckets = new Map<string, number[]>();

    for (const row of rows) {
      const rVal = String(row[rowKey] ?? '').trim();
      const cVal = String(row[colKey] ?? '').trim();
      if (!rVal || !cVal) continue;

      const num = parseNumericValue(row[metricKey]);
      const addVal = num !== null ? num : aggregation === 'count' ? 1 : 0;

      rSet.set(rVal, (rSet.get(rVal) ?? 0) + addVal);
      cSet.set(cVal, (cSet.get(cVal) ?? 0) + addVal);

      const cellKey = `${rVal}|||${cVal}`;
      if (!cellBuckets.has(cellKey)) cellBuckets.set(cellKey, []);
      if (num !== null || aggregation === 'count') {
        cellBuckets.get(cellKey)!.push(addVal);
      }
    }

    const rLabels = Array.from(rSet.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map((e) => e[0]);

    const cLabels = Array.from(cSet.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map((e) => e[0]);

    const mat = new Map<string, { val: number; count: number }>();
    let peak = 0;

    for (const r of rLabels) {
      for (const c of cLabels) {
        const vals = cellBuckets.get(`${r}|||${c}`) ?? [];
        const val =
          vals.length === 0
            ? 0
            : aggregation === 'count'
              ? vals.length
              : computeAggregation(vals, aggregation);
        mat.set(`${r}|||${c}`, { val, count: vals.length });
        if (val > peak) peak = val;
      }
    }

    return { rowLabels: rLabels, colLabels: cLabels, matrix: mat, maxVal: peak || 1 };
  }, [rows, rowKey, colKey, metricKey, aggregation]);

  if (rowLabels.length === 0 || colLabels.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        Виберіть дві категоріальні колонки для побудови матриці інтенсивності.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              <th className="py-2 pr-3 text-left font-medium text-slate-500 dark:text-slate-400 min-w-[160px]">
                {columns.find((c) => c.key === rowKey)?.label ?? rowKey}
              </th>
              {colLabels.map((c) => (
                <th
                  key={c}
                  className="px-2 py-2 text-center font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {rowLabels.map((r) => (
              <tr key={r}>
                <td className="py-1.5 pr-3 font-medium text-slate-800 dark:text-slate-200 truncate max-w-[200px]" title={r}>
                  {r}
                </td>
                {colLabels.map((c) => {
                  const cell = matrix.get(`${r}|||${c}`) ?? { val: 0, count: 0 };
                  const intensity = cell.val > 0 ? Math.max(0.12, cell.val / maxVal) : 0;
                  const highContrast = intensity > 0.55;
                  return (
                    <td key={c} className="p-1">
                      <div
                        onMouseEnter={() =>
                          setHoveredCell({ r, c, val: cell.val, count: cell.count })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                        className="flex h-8 min-w-[68px] items-center justify-center rounded-md px-2 font-mono text-[11px] tabular-nums transition-transform duration-100 hover:scale-[1.03]"
                        style={{
                          backgroundColor:
                            cell.val > 0
                              ? `rgba(37, 99, 235, ${intensity.toFixed(2)})`
                              : 'rgba(148, 163, 184, 0.08)',
                          color: highContrast ? '#ffffff' : undefined,
                        }}
                      >
                        <span
                          className={
                            highContrast
                              ? 'text-white font-medium'
                              : cell.val > 0
                                ? 'text-slate-900 dark:text-slate-100 font-medium'
                                : 'text-slate-400 dark:text-slate-600'
                          }
                        >
                          {cell.val > 0
                            ? formatMetricValue(cell.val, format, true, currencySymbol)
                            : '—'}
                        </span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span>Мін</span>
          <div className="flex items-center gap-0.5">
            {[0.12, 0.32, 0.55, 0.78, 1].map((op) => (
              <span
                key={op}
                className="h-2.5 w-5 rounded-xs"
                style={{ backgroundColor: `rgba(37, 99, 235, ${op})` }}
              />
            ))}
          </div>
          <span>Макс</span>
        </div>
        {hoveredCell ? (
          <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {hoveredCell.r} · {hoveredCell.c}:{' '}
            <span className="font-semibold">
              {formatMetricValue(hoveredCell.val, format, false, currencySymbol)}
            </span>{' '}
            ({hoveredCell.count} зап.)
          </div>
        ) : (
          <span>Наведіть на клітинку для деталізації</span>
        )}
      </div>
    </div>
  );
};
