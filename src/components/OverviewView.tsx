import React, { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import {
  AggregationType,
  ChartType,
  ColumnSchema,
  DataRow,
  Dataset,
  FilterState,
} from '../types/data';
import { DataTableView } from './DataTableView';
import { KpiStrip } from './KpiStrip';
import { DonutChart } from './charts/DonutChart';
import { HeatmapChart } from './charts/HeatmapChart';
import { InteractiveChart } from './charts/InteractiveChart';
import { RankedBarList } from './charts/RankedBarList';

interface OverviewViewProps {
  dataset: Dataset;
  filteredRows: DataRow[];
  filters: FilterState;
  onUpdateFilters: (patch: Partial<FilterState>) => void;
  onResetFilters: () => void;
  onOpenFullTable: () => void;
}

function pickBestCategoryColumns(columns: ColumnSchema[], rows: DataRow[]) {
  const stringCols = columns.filter((c) => c.type === 'string');
  // Exclude pure unique-per-row ID columns like Order Number if there are better grouping columns
  const scored = stringCols.map((col) => {
    const distinct = new Set(rows.map((r) => String(r[col.key] ?? ''))).size;
    const isIdLike =
      col.key.toLowerCase().includes('order') ||
      col.key.toLowerCase().includes('id') ||
      col.key.toLowerCase().includes('номер');
    return { col, distinct, isIdLike };
  });

  const nonId = scored.filter((s) => !s.isIdLike && s.distinct > 1);
  const pool = nonId.length > 0 ? nonId : scored;

  // Low cardinality (2..7) is ideal for Donut & GroupBy; medium cardinality (3..20) for Ranked & X-axis
  const sortedByCardinality = [...pool].sort((a, b) => a.distinct - b.distinct);
  const segmentCol = sortedByCardinality[0]?.col ?? stringCols[0];
  const mainCatCol =
    sortedByCardinality[sortedByCardinality.length - 1]?.col ?? stringCols[0];

  return { segmentCol, mainCatCol, allStringCols: stringCols };
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  dataset,
  filteredRows,
  filters,
  onUpdateFilters,
  onResetFilters,
  onOpenFullTable,
}) => {
  const { columns, rows } = dataset;
  const numericCols = useMemo(() => columns.filter((c) => c.type === 'number'), [columns]);
  const dateCol = useMemo(() => columns.find((c) => c.type === 'date'), [columns]);

  const { segmentCol, mainCatCol, allStringCols } = useMemo(
    () => pickBestCategoryColumns(columns, rows),
    [columns, rows]
  );

  const [selectedMetric, setSelectedMetric] = useState<string>(
    numericCols[0]?.key ?? columns[0]?.key ?? ''
  );
  const [aggregation, setAggregation] = useState<AggregationType>('sum');
  const [primaryAxisMode, setPrimaryAxisMode] = useState<'date' | 'category'>(
    dateCol ? 'date' : 'category'
  );
  const [primaryChartType, setPrimaryChartType] = useState<ChartType>(
    dateCol ? 'area' : 'bar'
  );
  const [barMode, setBarMode] = useState<'stacked' | 'grouped'>('stacked');
  const [groupPrimaryBySegment, setGroupPrimaryBySegment] = useState<boolean>(false);
  const [donutDim, setDonutDim] = useState<string>(segmentCol?.key ?? '');

  // Keep selected keys valid when switching datasets
  const activeMetricKey = numericCols.some((c) => c.key === selectedMetric)
    ? selectedMetric
    : numericCols[0]?.key ?? columns[0]?.key ?? '';

  const activeDonutKey = allStringCols.some((c) => c.key === donutDim)
    ? donutDim
    : segmentCol?.key ?? allStringCols[0]?.key ?? '';

  const activeMainCatKey = mainCatCol?.key ?? allStringCols[0]?.key ?? '';

  const effectivePrimaryMode =
    primaryAxisMode === 'date' && dateCol ? 'date' : 'category';
  const primaryXAxis =
    effectivePrimaryMode === 'date' && dateCol ? dateCol.key : activeMainCatKey;

  const filterCategoryOptions = useMemo(() => {
    const colKey = filters.categoryColumn || activeDonutKey;
    if (!colKey) return [];
    return Array.from(
      new Set(
        rows
          .map((r) => String(r[colKey] ?? '').trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b, 'uk'));
  }, [rows, filters.categoryColumn, activeDonutKey]);

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    Boolean(filters.categoryValue) ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo);

  const handleToggleCategoryCrossFilter = (colKey: string, val: string) => {
    if (filters.categoryColumn === colKey && filters.categoryValue === val) {
      onUpdateFilters({ categoryValue: '' });
    } else {
      onUpdateFilters({ categoryColumn: colKey, categoryValue: val });
    }
  };

  return (
    <div className="space-y-6">
      {/* Unified Filter & Analytical Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => onUpdateFilters({ search: e.target.value })}
              placeholder="Фільтр за текстом..."
              className="h-9 w-48 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {allStringCols.length > 0 && (
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Колонка для фільтрації"
                value={filters.categoryColumn || activeDonutKey}
                onChange={(e) =>
                  onUpdateFilters({ categoryColumn: e.target.value, categoryValue: '' })
                }
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
              >
                {allStringCols.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Значення фільтра"
                value={filters.categoryValue}
                onChange={(e) =>
                  onUpdateFilters({
                    categoryColumn: filters.categoryColumn || activeDonutKey,
                    categoryValue: e.target.value,
                  })
                }
                className="h-9 max-w-[190px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
              >
                <option value="">Усі значення</option>
                {filterCategoryOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          )}

          {dateCol && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <input
                type="date"
                aria-label="Дата від"
                value={filters.dateFrom}
                onChange={(e) => onUpdateFilters({ dateFrom: e.target.value })}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 font-mono text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
              />
              <span>—</span>
              <input
                type="date"
                aria-label="Дата до"
                value={filters.dateTo}
                onChange={(e) => onUpdateFilters({ dateTo: e.target.value })}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 font-mono text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {numericCols.length > 1 && (
            <select
              aria-label="Основний показник"
              value={activeMetricKey}
              onChange={(e) => setSelectedMetric(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              {numericCols.map((c) => (
                <option key={c.key} value={c.key}>
                  Показник: {c.label}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Агрегація"
            value={aggregation}
            onChange={(e) => setAggregation(e.target.value as AggregationType)}
            className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="sum">Сума</option>
            <option value="avg">Середнє</option>
            <option value="count">Кількість записів</option>
            <option value="max">Максимум</option>
            <option value="min">Мінімум</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Скинути
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <KpiStrip
        rows={filteredRows}
        allRows={rows}
        columns={columns}
        primaryMetricKey={activeMetricKey}
        primaryCategoryKey={activeMainCatKey}
      />

      {/* Primary Row: Main Time/Category Trend (8 cols) + Donut Share (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {effectivePrimaryMode === 'date'
                  ? `Динаміка за датою (${columns.find((c) => c.key === activeMetricKey)?.label ?? activeMetricKey})`
                  : `Порівняння за категорією «${columns.find((c) => c.key === activeMainCatKey)?.label ?? activeMainCatKey}»`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Наведіть курсор на графік для точних значень · Клік фільтрує вибірку
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dateCol && (
                <div className="flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPrimaryAxisMode('date');
                      if (primaryChartType === 'bar') setPrimaryChartType('area');
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                      effectivePrimaryMode === 'date'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    За датою
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPrimaryAxisMode('category');
                      setPrimaryChartType('bar');
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                      effectivePrimaryMode === 'category'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    За товарами
                  </button>
                </div>
              )}

              <div className="flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                {(
                  [
                    { id: 'area', label: 'Область' },
                    { id: 'line', label: 'Лінія' },
                    { id: 'bar', label: 'Стовпці' },
                    { id: 'scatter', label: 'Точкова' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPrimaryChartType(item.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                      primaryChartType === item.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={groupPrimaryBySegment}
                onChange={(e) => setGroupPrimaryBySegment(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>
                Розбити за «{columns.find((c) => c.key === activeDonutKey)?.label ?? activeDonutKey}»
              </span>
            </label>

            {groupPrimaryBySegment && primaryChartType === 'bar' && (
              <div className="flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 p-0.5">
                <button
                  type="button"
                  onClick={() => setBarMode('stacked')}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    barMode === 'stacked'
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Складені
                </button>
                <button
                  type="button"
                  onClick={() => setBarMode('grouped')}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    barMode === 'grouped'
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Поруч
                </button>
              </div>
            )}
          </div>

          <div className="mt-3">
            <InteractiveChart
              rows={filteredRows}
              columns={columns}
              chartType={primaryChartType}
              xAxis={primaryXAxis}
              yAxis={activeMetricKey}
              groupBy={groupPrimaryBySegment ? activeDonutKey : undefined}
              aggregation={aggregation}
              sortBy={effectivePrimaryMode === 'date' ? 'none' : 'desc'}
              height={320}
              barMode={barMode}
              activeCategoryFilter={
                filters.categoryColumn === primaryXAxis ? filters.categoryValue : undefined
              }
              onSelectCategory={(val) => {
                if (effectivePrimaryMode === 'category') {
                  handleToggleCategoryCrossFilter(primaryXAxis, val);
                }
              }}
            />
          </div>
        </div>

        {/* Proportional Breakdown Donut */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Структура частки
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Клікніть сектор для фільтрації
              </p>
            </div>
            {allStringCols.length > 1 && (
              <select
                aria-label="Вимір для секторної діаграми"
                value={activeDonutKey}
                onChange={(e) => setDonutDim(e.target.value)}
                className="h-8 max-w-[140px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-xs text-slate-700 dark:text-slate-200"
              >
                {allStringCols.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="mt-5 flex-1 flex flex-col justify-center">
            <DonutChart
              rows={rows}
              columns={columns}
              categoryKey={activeDonutKey}
              metricKey={activeMetricKey}
              aggregation={aggregation}
              selectedValue={
                filters.categoryColumn === activeDonutKey ? filters.categoryValue : undefined
              }
              onSelectValue={(val) => handleToggleCategoryCrossFilter(activeDonutKey, val)}
            />
          </div>
        </div>
      </div>

      {/* Secondary Row: Ranked Horizontal Bars (6 cols) + Matrix Heatmap (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Рейтинг: {columns.find((c) => c.key === activeMainCatKey)?.label ?? activeMainCatKey}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Ранжування за вибраним показником · Клік фіксує фільтр
              </p>
            </div>
          </div>
          <div className="mt-4">
            <RankedBarList
              rows={filteredRows}
              columns={columns}
              categoryKey={activeMainCatKey}
              metricKey={activeMetricKey}
              aggregation={aggregation}
              limit={12}
              selectedValue={
                filters.categoryColumn === activeMainCatKey ? filters.categoryValue : undefined
              }
              onSelectValue={(val) => handleToggleCategoryCrossFilter(activeMainCatKey, val)}
            />
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Матриця перетину: {columns.find((c) => c.key === activeMainCatKey)?.label} ×{' '}
              {columns.find((c) => c.key === activeDonutKey)?.label}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Інтенсивність розподілу показника на перетині двох вимірів
            </p>
          </div>
          <div className="mt-4">
            <HeatmapChart
              rows={filteredRows}
              columns={columns}
              rowKey={activeMainCatKey}
              colKey={activeDonutKey}
              metricKey={activeMetricKey}
              aggregation={aggregation}
            />
          </div>
        </div>
      </div>

      {/* Bottom Data Grid Preview */}
      <DataTableView
        datasetName={dataset.name}
        columns={columns}
        rows={filteredRows}
        compact
        onOpenFullTable={onOpenFullTable}
      />
    </div>
  );
};
