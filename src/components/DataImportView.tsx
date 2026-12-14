import React, { useState } from 'react';
import { Check, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import { ColumnSchema, ColumnType, Dataset } from '../types/data';
import { createCustomDataset, parseRawInput } from '../utils/dataParser';

interface DataImportViewProps {
  datasets: Dataset[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  onAddDataset: (dataset: Dataset) => void;
  onDeleteDataset: (id: string) => void;
}

const EXAMPLE_CSV = `Дата,Категорія,Товар,Сума,Кількість
2025-10-01,Електроніка,Ноутбук Pro 14,$1290.00,4
2025-10-02,Аксесуари,Механічна клавіатура,$145.00,12
2025-10-03,Електроніка,Монітор 27 4K,$480.00,7
2025-10-04,Меблі,Ергономічне крісло,$390.00,5`;

export const DataImportView: React.FC<DataImportViewProps> = ({
  datasets,
  activeDatasetId,
  onSelectDataset,
  onAddDataset,
  onDeleteDataset,
}) => {
  const [rawText, setRawText] = useState('');
  const [datasetName, setDatasetName] = useState('');
  const [datasetDesc, setDatasetDesc] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [previewColumns, setPreviewColumns] = useState<ColumnSchema[] | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, string | number | null>[]>([]);
  const [detectedFormat, setDetectedFormat] = useState<string | null>(null);

  const handleAnalyze = (textToParse = rawText) => {
    setError(null);
    try {
      const result = parseRawInput(textToParse);
      setPreviewColumns(result.columns);
      setPreviewRows(result.rows);
      setDetectedFormat(result.formatDetected.toUpperCase());
      if (!datasetName.trim()) {
        setDatasetName(`Набір даних (${result.rows.length} зап.)`);
      }
    } catch (err) {
      setPreviewColumns(null);
      setPreviewRows([]);
      setDetectedFormat(null);
      setError(err instanceof Error ? err.message : 'Помилка розбору даних.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result ?? '');
      setRawText(content);
      const baseName = file.name.replace(/\.(csv|tsv|json|txt)$/i, '');
      setDatasetName(baseName);
      handleAnalyze(content);
    };
    reader.readAsText(file);
  };

  const handleColumnTypeChange = (idx: number, nextType: ColumnType) => {
    if (!previewColumns) return;
    setPreviewColumns((prev) =>
      prev
        ? prev.map((col, i) =>
            i === idx
              ? {
                  ...col,
                  type: nextType,
                  format: nextType === 'number' ? col.format ?? 'decimal' : undefined,
                }
              : col
          )
        : null
    );
  };

  const handleColumnLabelChange = (idx: number, nextLabel: string) => {
    if (!previewColumns) return;
    setPreviewColumns((prev) =>
      prev ? prev.map((col, i) => (i === idx ? { ...col, label: nextLabel } : col)) : null
    );
  };

  const handleApplyDataset = () => {
    if (!previewColumns || previewRows.length === 0) return;
    const ds = createCustomDataset(
      datasetName,
      datasetDesc,
      previewColumns,
      previewRows,
      `Імпорт · ${detectedFormat ?? 'Таблиця'}`
    );
    onAddDataset(ds);
    setRawText('');
    setDatasetName('');
    setDatasetDesc('');
    setPreviewColumns(null);
    setPreviewRows([]);
    setDetectedFormat(null);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Column */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Завантажити або вставити дані
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Підтримуються формати CSV, TSV (копіювання з Excel чи Google Таблиць) та JSON.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRawText(EXAMPLE_CSV);
                  setDatasetName('Тестовий продаж техніки');
                  handleAnalyze(EXAMPLE_CSV);
                }}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Вставити приклад
              </button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 whitespace-nowrap shrink-0">
                <Upload className="h-3.5 w-3.5" />
                Обрати файл
                <input
                  type="file"
                  accept=".csv,.tsv,.txt,.json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Назва набору даних
              </label>
              <input
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                placeholder="Наприклад: Продажі за вересень"
                className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Короткий опис (необов’язково)
              </label>
              <input
                type="text"
                value={datasetDesc}
                onChange={(e) => setDatasetDesc(e.target.value)}
                placeholder="Період, джерело або примітка"
                className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Сирі дані (CSV / TSV / JSON)
            </label>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={10}
              placeholder="Вставте таблицю з Excel або текст CSV/JSON сюди..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Автоматичне розпізнавання роздільників, дат і валют ($, ₴, €)
            </span>
            <button
              type="button"
              onClick={() => handleAnalyze(rawText)}
              disabled={!rawText.trim()}
              className="h-9 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              Розпізнати структуру
            </button>
          </div>
        </div>

        {/* Right Column: Schema Preview & Saved Datasets */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Попередній перегляд схеми
            </h3>

            {!previewColumns ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 py-12 px-4 text-center">
                <FileSpreadsheet className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                <p className="mt-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Дані ще не проаналізовано
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 max-w-xs">
                  Вставте таблицю ліворуч і натисніть «Розпізнати структуру», щоб перевірити типи колонок перед візуалізацією.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Формат: {detectedFormat} · {previewRows.length} рядків · {previewColumns.length} колонок
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800">
                  {previewColumns.map((col, idx) => (
                    <div key={col.key} className="flex items-center justify-between gap-2 py-2.5">
                      <input
                        type="text"
                        value={col.label}
                        onChange={(e) => handleColumnLabelChange(idx, e.target.value)}
                        className="min-w-0 flex-1 rounded-md border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 bg-transparent px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none"
                      />
                      <select
                        value={col.type}
                        onChange={(e) => handleColumnTypeChange(idx, e.target.value as ColumnType)}
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs text-slate-700 dark:text-slate-300"
                      >
                        <option value="string">Категорія / Текст</option>
                        <option value="number">Число</option>
                        <option value="date">Дата</option>
                      </select>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleApplyDataset}
                  className="inline-flex w-full h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                >
                  <Check className="h-4 w-4" />
                  Застосувати до панелі
                </button>
              </div>
            )}
          </div>

          {/* Available Datasets List */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Доступні набори даних
            </h3>
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {datasets.map((ds) => {
                const isActive = ds.id === activeDatasetId;
                return (
                  <div
                    key={ds.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectDataset(ds.id)}
                      className="min-w-0 flex-1 text-left group"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`truncate text-xs font-semibold ${
                            isActive
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-800 dark:text-slate-200 group-hover:text-blue-600'
                          }`}
                        >
                          {ds.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {ds.rows.length} зап. · {ds.columns.length} кол. · {ds.sourceLabel}
                      </div>
                    </button>

                    {ds.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteDataset(ds.id)}
                        title="Видалити набір"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
