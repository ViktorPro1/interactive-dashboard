import {
  AggregationType,
  ChartConfig,
  ColumnSchema,
  ColumnType,
  DataRow,
  DataValue,
  Dataset,
  NumberFormat,
} from '../types/data';

export const CHART_PALETTE = [
  '#2563EB', // Cobalt Blue
  '#0D9488', // Deep Teal
  '#D97706', // Amber
  '#4F46E5', // Indigo
  '#E11D48', // Crimson Rose
  '#0284C7', // Sky Blue
  '#059669', // Emerald
  '#7C3AED', // Violet
];

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function parseNumericValue(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str || str === '-' || str === '—' || str.toLowerCase() === 'null' || str.toLowerCase() === 'n/a') {
    return null;
  }

  // Reject pure date-like strings from numeric parsing
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(str) || /^\d{2}\.\d{2}\.\d{4}$/.test(str)) {
    return null;
  }

  // Remove currency symbols, percent signs, spaces, non-breaking spaces
  let cleaned = str.replace(/[\s\u00A0₴$€£%]/g, '');

  // Handle European/Ukrainian decimals vs US decimals
  const commaCount = (cleaned.match(/,/g) || []).length;
  const dotCount = (cleaned.match(/\./g) || []).length;

  if (commaCount === 1 && dotCount === 0) {
    cleaned = cleaned.replace(',', '.');
  } else if (commaCount > 1 && dotCount === 0) {
    cleaned = cleaned.replace(/,/g, '');
  } else if (commaCount >= 1 && dotCount === 1) {
    // e.g. 1,234.56 -> 1234.56 OR 1.234,56 -> 1234.56
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    if (lastComma > lastDot) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (dotCount > 1 && commaCount === 0) {
    cleaned = cleaned.replace(/\./g, '');
  }

  if (!/^[+-]?\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function isDateLikeString(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s) return false;
  return (
    /^\d{4}-\d{2}-\d{2}/.test(s) ||
    /^\d{4}-\d{2}$/.test(s) ||
    /^\d{2}\.\d{2}\.\d{4}$/.test(s) ||
    /^\d{2}\/\d{2}\/\d{4}$/.test(s)
  );
}

export function normalizeDateComparable(raw: DataValue): string {
  if (raw === null || raw === undefined) return '';
  const s = String(raw).trim();
  // DD.MM.YYYY -> YYYY-MM-DD
  const dotMatch = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
  if (dotMatch) {
    return `${dotMatch[3]}-${dotMatch[2]}-${dotMatch[1]}`;
  }
  const slashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (slashMatch) {
    return `${slashMatch[3]}-${slashMatch[2]}-${slashMatch[1]}`;
  }
  return s.slice(0, 10);
}

function detectDelimiter(firstLine: string): string {
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let maxCount = 0;
  for (const delim of candidates) {
    const count = firstLine.split(delim).length - 1;
    if (count > maxCount) {
      maxCount = count;
      best = delim;
    }
  }
  return best;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function flattenObject(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(result, flattenObject(val as Record<string, unknown>, nextKey));
    } else if (Array.isArray(val)) {
      result[nextKey] = val.join(', ');
    } else {
      result[nextKey] = val;
    }
  }
  return result;
}

export interface ParsedDataResult {
  columns: ColumnSchema[];
  rows: DataRow[];
  formatDetected: 'json' | 'csv' | 'tsv';
}

export function inferColumnSchemas(rawRows: Record<string, unknown>[]): {
  columns: ColumnSchema[];
  rows: DataRow[];
} {
  if (rawRows.length === 0) {
    return { columns: [], rows: [] };
  }

  const keySet = new Set<string>();
  for (const row of rawRows) {
    Object.keys(row).forEach((k) => {
      if (k.trim()) keySet.add(k);
    });
  }

  const keys = Array.from(keySet);
  const columns: ColumnSchema[] = keys.map((key) => {
    let nonEmpty = 0;
    let numericHits = 0;
    let dateHits = 0;
    let hasDecimals = false;
    let hasPercent = false;
    let detectedCurrency: string | undefined;

    for (const row of rawRows) {
      const val = row[key];
      if (val === null || val === undefined || String(val).trim() === '') continue;
      nonEmpty++;
      const str = String(val).trim();
      if (str.includes('%')) hasPercent = true;
      if (str.includes('$')) detectedCurrency = '$';
      else if (str.includes('€')) detectedCurrency = '€';
      else if (str.includes('₴')) detectedCurrency = '₴';

      if (isDateLikeString(str)) {
        dateHits++;
      } else {
        const parsed = parseNumericValue(val);
        if (parsed !== null) {
          numericHits++;
          if (!Number.isInteger(parsed)) hasDecimals = true;
        }
      }
    }

    let type: ColumnType = 'string';
    if (nonEmpty > 0 && numericHits / nonEmpty >= 0.75) {
      type = 'number';
    } else if (nonEmpty > 0 && dateHits / nonEmpty >= 0.75) {
      type = 'date';
    }

    const lowerKey = key.toLowerCase();
    let format: NumberFormat = hasDecimals ? 'decimal' : 'integer';
    if (hasPercent || lowerKey.includes('%') || lowerKey.includes('конверс') || lowerKey.includes('roi') || lowerKey.includes('частк')) {
      format = 'percent';
    } else if (
      detectedCurrency ||
      lowerKey.includes('дохід') ||
      lowerKey.includes('витрат') ||
      lowerKey.includes('прибуток') ||
      lowerKey.includes('ціна') ||
      lowerKey.includes('вартість') ||
      lowerKey.includes('бюджет') ||
      lowerKey.includes('revenue') ||
      lowerKey.includes('cost') ||
      lowerKey.includes('price') ||
      lowerKey.includes('грн')
    ) {
      format = 'currency';
    }

    const currencySymbol =
      format === 'currency' ? (detectedCurrency ?? (lowerKey.includes('price') || lowerKey.includes('revenue') || lowerKey.includes('cost') ? '$' : '₴')) : undefined;

    const cleanLabel = key
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

    return {
      key,
      label: cleanLabel,
      type,
      format: type === 'number' ? format : undefined,
      unit: format === 'percent' ? '%' : currencySymbol,
      currencySymbol,
    };
  });

  const normalizedRows: DataRow[] = rawRows.map((raw) => {
    const next: DataRow = {};
    for (const col of columns) {
      const val = raw[col.key];
      if (val === null || val === undefined || String(val).trim() === '') {
        next[col.key] = null;
      } else if (col.type === 'number') {
        const parsed = parseNumericValue(val);
        next[col.key] = parsed !== null ? parsed : null;
      } else {
        next[col.key] = String(val).trim();
      }
    }
    return next;
  });

  return { columns, rows: normalizedRows };
}

export function parseRawInput(inputText: string): ParsedDataResult {
  const cleaned = stripBom(inputText).trim();
  if (!cleaned) {
    throw new Error('Поле даних порожнє. Вставте CSV або JSON.');
  }

  // Try JSON first if starts with [ or {
  if (cleaned.startsWith('[') || cleaned.startsWith('{')) {
    try {
      const parsed = JSON.parse(cleaned);
      let arrayData: unknown[] = [];
      if (Array.isArray(parsed)) {
        arrayData = parsed;
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        const arrayKey = Object.keys(obj).find((k) => Array.isArray(obj[k]));
        if (arrayKey) {
          arrayData = obj[arrayKey] as unknown[];
        }
      }

      if (!Array.isArray(arrayData) || arrayData.length === 0) {
        throw new Error('JSON не містить масиву об’єктів із даними.');
      }

      const flattened = arrayData
        .filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object')
        .map((item) => flattenObject(item));

      if (flattened.length === 0) {
        throw new Error('Не знайдено коректних записів у JSON.');
      }

      const { columns, rows } = inferColumnSchemas(flattened);
      return { columns, rows, formatDetected: 'json' };
    } catch (err) {
      if (err instanceof SyntaxError) {
        throw new Error('Некоректний синтаксис JSON. Перевірте лапки та дужки.');
      }
      throw err;
    }
  }

  // Parse CSV / TSV
  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (rawLines.length < 2) {
    throw new Error('Для таблиці потрібно щонайменше 2 рядки: заголовок і дані.');
  }

  const delimiter = detectDelimiter(rawLines[0]);

  // If the first header line ends with a delimiter (e.g. copy-paste line wrap before last column), merge with next line
  const lines = [...rawLines];
  if (lines.length >= 3 && lines[0].endsWith(delimiter)) {
    const firstParts = splitCsvLine(lines[0], delimiter);
    const secondParts = splitCsvLine(lines[1], delimiter);
    const dataParts = splitCsvLine(lines[2], delimiter);
    if (firstParts.length - 1 + secondParts.length === dataParts.length) {
      lines[0] = `${lines[0]}${lines[1]}`;
      lines.splice(1, 1);
    }
  }

  if (lines.length < 2) {
    throw new Error('Для таблиці потрібно щонайменше 2 рядки: заголовок і дані.');
  }

  const headers = splitCsvLine(lines[0], delimiter).map((h, idx) => h || `Колонка_${idx + 1}`);

  const rawRows: Record<string, unknown>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    if (cells.every((c) => c === '')) continue;
    const rowObj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = cells[idx] ?? '';
    });
    rawRows.push(rowObj);
  }

  if (rawRows.length === 0) {
    throw new Error('Не знайдено жодного рядка з даними після заголовка.');
  }

  const { columns, rows } = inferColumnSchemas(rawRows);
  return {
    columns,
    rows,
    formatDetected: delimiter === '\t' ? 'tsv' : 'csv',
  };
}

export function buildDefaultChartConfig(columns: ColumnSchema[]): ChartConfig {
  const dateCol = columns.find((c) => c.type === 'date');
  const stringCols = columns.filter((c) => c.type === 'string');
  const numCols = columns.filter((c) => c.type === 'number');

  const xAxis = dateCol?.key ?? stringCols[0]?.key ?? columns[0]?.key ?? '';
  const yAxis = numCols[0]?.key ?? columns[0]?.key ?? '';
  const yAxisSecondary = numCols[1]?.key;
  const groupBy =
    dateCol && stringCols[0]
      ? stringCols[0].key
      : stringCols.length > 1
        ? stringCols[1].key
        : undefined;

  return {
    chartType: dateCol ? 'line' : 'bar',
    xAxis,
    yAxis,
    yAxisSecondary,
    groupBy,
    aggregation: 'sum',
    sortBy: dateCol ? 'none' : 'desc',
  };
}

export function createCustomDataset(
  name: string,
  description: string,
  columns: ColumnSchema[],
  rows: DataRow[],
  sourceLabel = 'Користувацькі дані'
): Dataset {
  return {
    id: `custom-${Date.now()}`,
    name: name.trim() || 'Користувацький набір даних',
    description: description.trim() || `Завантажено ${rows.length} записів · ${columns.length} колонок`,
    sourceLabel,
    updatedAt: new Date().toLocaleDateString('uk-UA'),
    columns,
    rows,
    defaultConfig: buildDefaultChartConfig(columns),
    isCustom: true,
  };
}

export function computeAggregation(values: number[], agg: AggregationType): number {
  if (values.length === 0) return 0;
  switch (agg) {
    case 'count':
      return values.length;
    case 'sum':
      return values.reduce((acc, v) => acc + v, 0);
    case 'avg':
      return values.reduce((acc, v) => acc + v, 0) / values.length;
    case 'min':
      return Math.min(...values);
    case 'max':
      return Math.max(...values);
  }
}

export interface AggregatedCategoryPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  count: number;
  series?: Record<string, number>;
}

export function aggregateData(
  rows: DataRow[],
  xAxis: string,
  yAxis: string,
  aggregation: AggregationType,
  sortBy: 'none' | 'asc' | 'desc',
  groupBy?: string,
  yAxisSecondary?: string
): { points: AggregatedCategoryPoint[]; seriesKeys: string[] } {
  const bucketMap = new Map<
    string,
    {
      yValues: number[];
      ySecValues: number[];
      count: number;
      groups: Map<string, number[]>;
    }
  >();

  const allSeriesKeys = new Set<string>();

  for (const row of rows) {
    const rawX = row[xAxis];
    if (rawX === null || rawX === undefined || String(rawX).trim() === '') continue;
    const xLabel = String(rawX);

    if (!bucketMap.has(xLabel)) {
      bucketMap.set(xLabel, {
        yValues: [],
        ySecValues: [],
        count: 0,
        groups: new Map(),
      });
    }
    const bucket = bucketMap.get(xLabel)!;
    bucket.count += 1;

    const rawY = row[yAxis];
    const yNum = typeof rawY === 'number' ? rawY : parseNumericValue(rawY);
    if (yNum !== null) {
      bucket.yValues.push(yNum);
    } else if (aggregation === 'count') {
      bucket.yValues.push(1);
    }

    if (yAxisSecondary) {
      const rawSec = row[yAxisSecondary];
      const secNum = typeof rawSec === 'number' ? rawSec : parseNumericValue(rawSec);
      if (secNum !== null) {
        bucket.ySecValues.push(secNum);
      }
    }

    if (groupBy && groupBy !== xAxis) {
      const gVal = String(row[groupBy] ?? 'Інше');
      allSeriesKeys.add(gVal);
      if (!bucket.groups.has(gVal)) {
        bucket.groups.set(gVal, []);
      }
      if (yNum !== null) {
        bucket.groups.get(gVal)!.push(yNum);
      } else if (aggregation === 'count') {
        bucket.groups.get(gVal)!.push(1);
      }
    }
  }

  const seriesKeys = Array.from(allSeriesKeys).slice(0, 8);

  const points: AggregatedCategoryPoint[] = [];
  for (const [label, bucket] of bucketMap.entries()) {
    const value =
      aggregation === 'count' ? bucket.count : computeAggregation(bucket.yValues, aggregation);
    const secondaryValue =
      yAxisSecondary && bucket.ySecValues.length > 0
        ? computeAggregation(bucket.ySecValues, aggregation)
        : undefined;

    const series: Record<string, number> = {};
    if (seriesKeys.length > 0) {
      for (const sk of seriesKeys) {
        const vals = bucket.groups.get(sk) ?? [];
        series[sk] = aggregation === 'count' ? vals.length : computeAggregation(vals, aggregation);
      }
    }

    points.push({
      label,
      value,
      secondaryValue,
      count: bucket.count,
      series: seriesKeys.length > 0 ? series : undefined,
    });
  }

  if (sortBy === 'asc') {
    points.sort((a, b) => a.value - b.value);
  } else if (sortBy === 'desc') {
    points.sort((a, b) => b.value - a.value);
  }

  return { points, seriesKeys };
}

export function formatMetricValue(
  value: number,
  format?: NumberFormat,
  compact = false,
  currencySymbol = '₴'
): string {
  if (!Number.isFinite(value)) return '0';

  if (format === 'percent') {
    return `${value.toLocaleString('uk-UA', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}%`;
  }

  const formatWithSymbol = (numStr: string): string => {
    if (format !== 'currency') return numStr;
    if (currencySymbol === '$' || currencySymbol === '€' || currencySymbol === '£') {
      return `${currencySymbol}${numStr}`;
    }
    return `${numStr} ${currencySymbol}`;
  };

  if (compact && Math.abs(value) >= 1_000_000) {
    const m = (value / 1_000_000).toLocaleString('uk-UA', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    });
    return format === 'currency' ? formatWithSymbol(`${m} млн`) : `${m} млн`;
  }

  if (compact && Math.abs(value) >= 10_000) {
    const k = (value / 1_000).toLocaleString('uk-UA', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
    return format === 'currency' ? formatWithSymbol(`${k} тис.`) : `${k} тис.`;
  }

  const formatted = value.toLocaleString('uk-UA', {
    minimumFractionDigits: format === 'decimal' ? 2 : 0,
    maximumFractionDigits: format === 'integer' ? 0 : 2,
  });

  return formatWithSymbol(formatted);
}

export function exportRowsToCsv(columns: ColumnSchema[], rows: DataRow[], filename: string): void {
  const escapeCell = (val: DataValue): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = columns.map((c) => escapeCell(c.label)).join(',');
  const dataLines = rows.map((row) => columns.map((c) => escapeCell(row[c.key])).join(','));
  const csvContent = '\uFEFF' + [headerLine, ...dataLines].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
