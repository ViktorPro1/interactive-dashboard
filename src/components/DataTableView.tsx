import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search } from 'lucide-react';
import { ColumnSchema, DataRow } from '../types/data';
import { exportRowsToCsv, formatMetricValue, parseNumericValue } from '../utils/dataParser';

interface DataTableViewProps {
  datasetName: string;
  columns: ColumnSchema[];
  rows: DataRow[];
  compact?: boolean;
  onOpenFullTable?: () => void;
}

export const DataTableView: React.FC<DataTableViewProps> = ({
  datasetName,
  columns,
  rows,
  compact = false,
  onOpenFullTable,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(compact ? 8 : 25);

  const numericMaxByCol = useMemo(() => {
    const map = new Map<string, number>();
    for (const col of columns) {
      if (col.type !== 'number') continue;
      let max = 0;
      for (const r of rows) {
        const v = parseNumericValue(r[col.key]);
        if (v !== null && v > max) max = v;
      }
      map.set(col.key, max || 1);
    }
    return map;
  }, [columns, rows]);

  const filteredRows = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((col) => {
        const val = row[col.key];
        return val !== null && val !== undefined && String(val).toLowerCase().includes(q);
      })
    );
  }, [rows, columns, localSearch]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return filteredRows;
    const col = columns.find((c) => c.key === sortKey);
    return [...filteredRows].sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;

      if (col?.type === 'number') {
        const na = parseNumericValue(va) ?? 0;
        const nb = parseNumericValue(vb) ?? 0;
        return sortDir === 'asc' ? na - nb : nb - na;
      }
      const sa = String(va);
      const sb = String(vb);
      return sortDir === 'asc' ? sa.localeCompare(sb, 'uk') : sb.localeCompare(sa, 'uk');
    });
  }, [filteredRows, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
    setPage(1);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {compact ? 'Деталізація записів' : 'Таблиця даних'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Показано {visibleRows.length} з {sortedRows.length} записів
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Пошук у таблиці..."
              className="h-9 w-52 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => exportRowsToCsv(columns, sortedRows, datasetName)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/70 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Експорт CSV
          </button>

          {compact && onOpenFullTable && (
            <button
              type="button"
              onClick={onOpenFullTable}
              className="inline-flex h-9 items-center rounded-lg bg-slate-900 dark:bg-blue-600 px-3 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              Усі записи
            </button>
          )}
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            За вашим запитом записів не знайдено
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Спробуйте очистити пошуковий запит або скинути активні фільтри.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                {columns.map((col) => {
                  const isSorted = sortKey === col.key;
                  const alignRight = col.type === 'number';
                  return (
                    <th
                      key={col.key}
                      className={`h-10 px-4 font-semibold text-slate-600 dark:text-slate-300 select-none whitespace-nowrap ${
                        alignRight ? 'text-right' : 'text-left'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className={`inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white ${
                          alignRight ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-35" />
                        )}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {visibleRows.map((row, idx) => (
                <tr
                  key={idx}
                  className="h-10 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  {columns.map((col) => {
                    const val = row[col.key];
                    if (col.type === 'number') {
                      const num = parseNumericValue(val);
                      const max = numericMaxByCol.get(col.key) ?? 1;
                      const pct = num !== null ? Math.min(100, Math.max(0, (num / max) * 100)) : 0;
                      return (
                        <td
                          key={col.key}
                          className="relative px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap"
                        >
                          <div className="relative z-10 font-medium">
                            {num !== null
                              ? formatMetricValue(num, col.format, false, col.currencySymbol)
                              : '—'}
                          </div>
                          {num !== null && (
                            <div
                              className="absolute bottom-1 right-4 h-0.5 rounded-full bg-blue-500/35 dark:bg-blue-400/35"
                              style={{ width: `${Math.round(pct * 0.6)}px` }}
                            />
                          )}
                        </td>
                      );
                    }

                    return (
                      <td
                        key={col.key}
                        className={`px-4 whitespace-nowrap ${
                          col.type === 'date'
                            ? 'font-mono tabular-nums text-slate-600 dark:text-slate-400'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {val !== null && val !== undefined && String(val) !== '' ? String(val) : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!compact && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Рядків на сторінці:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
            >
              {[15, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 font-mono tabular-nums">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Назад
            </button>
            <span>
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Далі
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
