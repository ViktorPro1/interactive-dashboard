import React, { useMemo } from 'react';
import { ColumnSchema, DataRow } from '../types/data';
import { aggregateData, formatMetricValue, parseNumericValue } from '../utils/dataParser';

interface KpiStripProps {
  rows: DataRow[];
  allRows: DataRow[];
  columns: ColumnSchema[];
  primaryMetricKey: string;
  primaryCategoryKey: string;
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  rows,
  allRows,
  columns,
  primaryMetricKey,
  primaryCategoryKey,
}) => {
  const metricCol = columns.find((c) => c.key === primaryMetricKey);
  const categoryCol = columns.find((c) => c.key === primaryCategoryKey);
  const idCol = columns.find(
    (c) =>
      c.type === 'string' &&
      (c.key.toLowerCase().includes('order') ||
        c.key.toLowerCase().includes('id') ||
        c.key.toLowerCase().includes('номер'))
  );

  const stats = useMemo(() => {
    const values: number[] = [];
    for (const r of rows) {
      const v = parseNumericValue(r[primaryMetricKey]);
      if (v !== null) values.push(v);
    }

    const totalAll = allRows.reduce((acc, r) => {
      const v = parseNumericValue(r[primaryMetricKey]);
      return acc + (v ?? 0);
    }, 0);

    const sum = values.reduce((acc, v) => acc + v, 0);
    const avg = values.length > 0 ? sum / values.length : 0;
    const min = values.length > 0 ? Math.min(...values) : 0;
    const max = values.length > 0 ? Math.max(...values) : 0;
    const shareOfTotal = totalAll > 0 ? (sum / totalAll) * 100 : 100;

    let uniqueOrdersCount = 0;
    let avgPerOrder = 0;
    if (idCol) {
      const orderTotals = new Map<string, number>();
      for (const r of rows) {
        const key = String(r[idCol.key] ?? '').trim();
        if (!key) continue;
        const val = parseNumericValue(r[primaryMetricKey]) ?? 0;
        orderTotals.set(key, (orderTotals.get(key) ?? 0) + val);
      }
      uniqueOrdersCount = orderTotals.size;
      avgPerOrder = uniqueOrdersCount > 0 ? sum / uniqueOrdersCount : 0;
    }

    let topCategory = { label: '—', value: 0, count: 0 };
    if (primaryCategoryKey) {
      const { points } = aggregateData(rows, primaryCategoryKey, primaryMetricKey, 'sum', 'desc');
      if (points[0]) {
        topCategory = {
          label: points[0].label,
          value: points[0].value,
          count: points[0].count,
        };
      }
    }

    return {
      sum,
      avg,
      min,
      max,
      count: rows.length,
      totalRows: allRows.length,
      shareOfTotal,
      uniqueOrdersCount,
      avgPerOrder,
      topCategory,
    };
  }, [rows, allRows, primaryMetricKey, primaryCategoryKey, idCol]);

  const fmt = (val: number, compact = false) =>
    formatMetricValue(val, metricCol?.format, compact, metricCol?.currencySymbol);

  return (
    <section
      aria-label="Ключові показники"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
    >
      <div className="p-5">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Загалом ({metricCol?.label ?? primaryMetricKey})
        </div>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
          {fmt(stats.sum)}
        </div>
        <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {stats.count === stats.totalRows
            ? `100% вибірки · ${stats.count} позицій`
            : `${stats.shareOfTotal.toFixed(1)}% від загального (${stats.count} з ${stats.totalRows})`}
        </div>
      </div>

      <div className="p-5">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Середнє значення
        </div>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
          {fmt(stats.avg)}
        </div>
        <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          Мін {fmt(stats.min)} · Макс {fmt(stats.max)}
        </div>
      </div>

      <div className="p-5">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {idCol ? 'Унікальні замовлення' : 'Кількість записів'}
        </div>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
          {idCol ? stats.uniqueOrdersCount.toLocaleString('uk-UA') : stats.count.toLocaleString('uk-UA')}
        </div>
        <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {idCol
            ? `Середній чек ${fmt(stats.avgPerOrder)} · ${stats.count} позицій`
            : `Активних колонок: ${columns.length}`}
        </div>
      </div>

      <div className="p-5">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Лідер ({categoryCol?.label ?? 'Категорія'})
        </div>
        <div
          className="mt-2 font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50 truncate"
          title={stats.topCategory.label}
        >
          {stats.topCategory.label}
        </div>
        <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {fmt(stats.topCategory.value)} · {stats.topCategory.count} од.
        </div>
      </div>
    </section>
  );
};
