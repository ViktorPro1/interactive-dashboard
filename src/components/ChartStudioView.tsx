import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CircleDot,
  Grid3X3,
  LineChart,
  ListOrdered,
  PieChart,
  TrendingUp,
} from 'lucide-react';
import {
  AggregationType,
  ChartType,
  DataRow,
  Dataset,
} from '../types/data';
import { aggregateData, formatMetricValue } from '../utils/dataParser';
import { DonutChart } from './charts/DonutChart';
import { HeatmapChart } from './charts/HeatmapChart';
import { InteractiveChart } from './charts/InteractiveChart';
import { RankedBarList } from './charts/RankedBarList';

interface ChartStudioViewProps {
  dataset: Dataset;
  filteredRows: DataRow[];
}

const CHART_MODES: { id: ChartType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'bar', label: 'Стовпчики', icon: BarChart3 },
  { id: 'line', label: 'Лінійна', icon: LineChart },
  { id: 'area', label: 'Площинна', icon: TrendingUp },
  { id: 'donut', label: 'Кільцева', icon: PieChart },
  { id: 'ranked', label: 'Рейтинг', icon: ListOrdered },
  { id: 'heatmap', label: 'Теплова карта', icon: Grid3X3 },
  { id: 'scatter', label: 'Точкова', icon: CircleDot },
];

export const ChartStudioView: React.FC<ChartStudioViewProps> = ({
  dataset,
  filteredRows,
}) => {
  const { columns, defaultConfig } = dataset;
  const numericCols = useMemo(() => columns.filter((c) => c.type === 'number'), [columns]);
  const categoricalCols = useMemo(() => columns.filter((c) => c.type !== 'number'), [columns]);

  const [chartType, setChartType] = useState<ChartType>(defaultConfig.chartType);
  const [xAxis, setXAxis] = useState<string>(defaultConfig.xAxis);
  const [yAxis, setYAxis] = useState<string>(defaultConfig.yAxis);
  const [groupBy, setGroupBy] = useState<string>(defaultConfig.groupBy ?? '');
  const [aggregation, setAggregation] = useState<AggregationType>(defaultConfig.aggregation);
  const [sortBy, setSortBy] = useState<'none' | 'asc' | 'desc'>(defaultConfig.sortBy);
  const [barMode, setBarMode] = useState<'stacked' | 'grouped'>('stacked');

  const safeX = columns.some((c) => c.key === xAxis) ? xAxis : columns[0]?.key ?? '';
  const safeY = numericCols.some((c) => c.key === yAxis)
    ? yAxis
    : numericCols[0]?.key ?? columns[0]?.key ?? '';
  const safeGroup =
    groupBy && columns.some((c) => c.key === groupBy) && groupBy !== safeX
      ? groupBy
      : categoricalCols.find((c) => c.key !== safeX)?.key ?? '';

  const yCol = columns.find((c) => c.key === safeY);
  const summaryRows = useMemo(() => {
    const { points } = aggregateData(filteredRows, safeX, safeY, aggregation, sortBy);
    return points;
  }, [filteredRows, safeX, safeY, aggregation, sortBy]);

  return (
    <div className="space-y-6">
      {/* Studio Mode Switcher & Axis Mapper */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Конструктор візуалізацій
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Оберіть тип діаграми та зіставте осі X, Y і групування для детального аналізу
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            {CHART_MODES.map((mode) => {
              const Icon = mode.icon;
              const active = chartType === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setChartType(mode.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {chartType === 'heatmap' ? 'Рядки матриці' : chartType === 'donut' ? 'Сегмент' : 'Вісь X (Категорія / Дата)'}
            </label>
            <select
              value={safeX}
              onChange={(e) => setXAxis(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs text-slate-800 dark:text-slate-200"
            >
              {columns.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Вісь Y (Числовий показник)
            </label>
            <select
              value={safeY}
              onChange={(e) => setYAxis(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs text-slate-800 dark:text-slate-200"
            >
              {(numericCols.length > 0 ? numericCols : columns).map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {chartType === 'heatmap' ? 'Стовпці матриці' : 'Групування (Колір / Серія)'}
            </label>
            <select
              value={chartType === 'heatmap' ? safeGroup : groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
              disabled={chartType === 'donut' || chartType === 'ranked'}
              className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs text-slate-800 dark:text-slate-200 disabled:opacity-45"
            >
              {chartType !== 'heatmap' && <option value="">Без групування</option>}
              {categoricalCols
                .filter((c) => c.key !== safeX)
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Функція агрегації
            </label>
            <select
              value={aggregation}
              onChange={(e) => setAggregation(e.target.value as AggregationType)}
              disabled={chartType === 'scatter'}
              className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs text-slate-800 dark:text-slate-200 disabled:opacity-45"
            >
              <option value="sum">Сума (SUM)</option>
              <option value="avg">Середнє (AVG)</option>
              <option value="count">Кількість (COUNT)</option>
              <option value="max">Максимум (MAX)</option>
              <option value="min">Мінімум (MIN)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {chartType === 'bar' && groupBy ? 'Сортування та режим' : 'Сортування'}
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'none' | 'asc' | 'desc')}
                className="h-9 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="none">За порядком</option>
                <option value="desc">За спаданням</option>
                <option value="asc">За зростанням</option>
              </select>

              {chartType === 'bar' && groupBy && (
                <button
                  type="button"
                  onClick={() => setBarMode((m) => (m === 'stacked' ? 'grouped' : 'stacked'))}
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {barMode === 'stacked' ? 'Складені' : 'Поруч'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Chart Viewport + Aggregated Breakdown Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          {chartType === 'donut' ? (
            <div className="max-w-md mx-auto py-2">
              <DonutChart
                rows={filteredRows}
                columns={columns}
                categoryKey={safeX}
                metricKey={safeY}
                aggregation={aggregation}
              />
            </div>
          ) : chartType === 'heatmap' ? (
            <HeatmapChart
              rows={filteredRows}
              columns={columns}
              rowKey={safeX}
              colKey={safeGroup || safeX}
              metricKey={safeY}
              aggregation={aggregation}
            />
          ) : chartType === 'ranked' ? (
            <RankedBarList
              rows={filteredRows}
              columns={columns}
              categoryKey={safeX}
              metricKey={safeY}
              aggregation={aggregation}
              limit={25}
            />
          ) : (
            <InteractiveChart
              rows={filteredRows}
              columns={columns}
              chartType={chartType}
              xAxis={safeX}
              yAxis={safeY}
              groupBy={groupBy || undefined}
              aggregation={aggregation}
              sortBy={sortBy}
              height={440}
              barMode={barMode}
            />
          )}
        </div>

        {/* Aggregated Summary Side Table */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Зведені значення ({summaryRows.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {columns.find((c) => c.key === safeX)?.label} · {yCol?.label}
            </p>
          </div>
          <div className="max-h-[430px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {summaryRows.slice(0, 60).map((pt) => (
              <div
                key={pt.label}
                className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <span className="truncate font-medium text-slate-700 dark:text-slate-300" title={pt.label}>
                  {pt.label}
                </span>
                <span className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    {pt.count} зап.
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatMetricValue(
                      pt.value,
                      aggregation === 'count' ? 'integer' : yCol?.format,
                      false,
                      yCol?.currencySymbol
                    )}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
