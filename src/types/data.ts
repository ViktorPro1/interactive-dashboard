export type ColumnType = 'string' | 'number' | 'date';

export type NumberFormat = 'currency' | 'percent' | 'integer' | 'decimal';

export interface ColumnSchema {
  key: string;
  label: string;
  type: ColumnType;
  format?: NumberFormat;
  unit?: string;
  currencySymbol?: string;
}

export type DataValue = string | number | null;
export type DataRow = Record<string, DataValue>;

export type ChartType =
  | 'bar'
  | 'line'
  | 'area'
  | 'donut'
  | 'scatter'
  | 'heatmap'
  | 'ranked';

export type AggregationType = 'sum' | 'avg' | 'count' | 'min' | 'max';

export interface ChartConfig {
  chartType: ChartType;
  xAxis: string;
  yAxis: string;
  yAxisSecondary?: string;
  groupBy?: string;
  aggregation: AggregationType;
  sortBy: 'none' | 'asc' | 'desc';
}

export interface Dataset {
  id: string;
  name: string;
  description: string;
  sourceLabel: string;
  updatedAt: string;
  columns: ColumnSchema[];
  rows: DataRow[];
  defaultConfig: ChartConfig;
  isCustom?: boolean;
}

export type DashboardView = 'overview' | 'studio' | 'table' | 'import';

export interface FilterState {
  search: string;
  categoryColumn: string;
  categoryValue: string;
  dateFrom: string;
  dateTo: string;
}
