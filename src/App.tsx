import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Database,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Sun,
  Table2,
  X,
} from 'lucide-react';
import { ChartStudioView } from './components/ChartStudioView';
import { DataImportView } from './components/DataImportView';
import { DataTableView } from './components/DataTableView';
import { OverviewView } from './components/OverviewView';
import { SAMPLE_DATASETS } from './data/sampleDatasets';
import { DashboardView, Dataset, FilterState } from './types/data';
import { normalizeDateComparable } from './utils/dataParser';

const STORAGE_KEY_CUSTOM_DATASETS = 'vymir_custom_datasets_v1';
const STORAGE_KEY_THEME = 'vymir_theme_v1';

const NAV_ITEMS: {
  id: DashboardView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Огляд панелі', icon: LayoutDashboard },
  { id: 'studio', label: 'Конструктор графіків', icon: BarChart3 },
  { id: 'table', label: 'Таблиця даних', icon: Table2 },
  { id: 'import', label: 'Імпорт даних', icon: Database },
];

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_THEME) === 'dark';
    } catch {
      return false;
    }
  });

  const [customDatasets, setCustomDatasets] = useState<Dataset[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CUSTOM_DATASETS);
      return saved ? (JSON.parse(saved) as Dataset[]) : [];
    } catch {
      return [];
    }
  });

  const allDatasets = useMemo(
    () => [...customDatasets, ...SAMPLE_DATASETS],
    [customDatasets]
  );

  const [activeDatasetId, setActiveDatasetId] = useState<string>(
    SAMPLE_DATASETS[0].id
  );
  const [activeView, setActiveView] = useState<DashboardView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    categoryColumn: '',
    categoryValue: '',
    dateFrom: '',
    dateTo: '',
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEY_THEME, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_DATASETS, JSON.stringify(customDatasets));
    } catch {
      // ignore storage errors
    }
  }, [customDatasets]);

  const activeDataset = useMemo(
    () => allDatasets.find((d) => d.id === activeDatasetId) ?? allDatasets[0],
    [allDatasets, activeDatasetId]
  );

  const dateColumn = useMemo(
    () => activeDataset.columns.find((c) => c.type === 'date'),
    [activeDataset]
  );

  const filteredRows = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return activeDataset.rows.filter((row) => {
      if (q) {
        const matchesSearch = activeDataset.columns.some((col) => {
          const val = row[col.key];
          return val !== null && val !== undefined && String(val).toLowerCase().includes(q);
        });
        if (!matchesSearch) return false;
      }

      if (filters.categoryColumn && filters.categoryValue) {
        const cell = String(row[filters.categoryColumn] ?? '').trim();
        if (cell !== filters.categoryValue) return false;
      }

      if (dateColumn && (filters.dateFrom || filters.dateTo)) {
        const comparable = normalizeDateComparable(row[dateColumn.key]);
        if (filters.dateFrom && comparable < filters.dateFrom) return false;
        if (filters.dateTo && comparable > filters.dateTo) return false;
      }

      return true;
    });
  }, [activeDataset, filters, dateColumn]);

  const handleSelectDataset = (id: string) => {
    setActiveDatasetId(id);
    setFilters({
      search: '',
      categoryColumn: '',
      categoryValue: '',
      dateFrom: '',
      dateTo: '',
    });
    setMobileMenuOpen(false);
  };

  const handleAddDataset = (ds: Dataset) => {
    setCustomDatasets((prev) => [ds, ...prev]);
    setActiveDatasetId(ds.id);
    setFilters({
      search: '',
      categoryColumn: '',
      categoryValue: '',
      dateFrom: '',
      dateTo: '',
    });
    setActiveView('overview');
  };

  const handleDeleteDataset = (id: string) => {
    setCustomDatasets((prev) => prev.filter((d) => d.id !== id));
    if (activeDatasetId === id) {
      setActiveDatasetId(SAMPLE_DATASETS[0].id);
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeView)?.label ?? 'Огляд';

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex h-16 items-center px-6 border-b border-slate-200 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Вимір
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Навігація
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-6 px-3 pb-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Набори даних
          </div>
          <div className="space-y-1">
            {allDatasets.map((ds) => {
              const isSelected = ds.id === activeDataset.id;
              return (
                <button
                  key={ds.id}
                  type="button"
                  onClick={() => handleSelectDataset(ds.id)}
                  className={`flex w-full flex-col items-start rounded-lg px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span className="w-full truncate text-xs font-medium">{ds.name}</span>
                  <span className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {ds.rows.length} зап. · {ds.columns.length} кол.
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800 p-4">
          <button
            type="button"
            onClick={() => setActiveView('import')}
            className="flex w-full h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Додати свій набір
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Вимір
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                aria-label="Закрити меню"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-5 px-3 pb-2 text-[11px] font-semibold text-slate-400">
                Набори даних
              </div>
              {allDatasets.map((ds) => (
                <button
                  key={ds.id}
                  type="button"
                  onClick={() => handleSelectDataset(ds.id)}
                  className={`flex w-full flex-col items-start rounded-lg px-3 py-2 text-left ${
                    ds.id === activeDataset.id
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="w-full truncate text-xs font-medium">{ds.name}</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {ds.rows.length} зап.
                  </span>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1-2 primary actions on right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Відкрити меню"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                Аналітика
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {activeNavLabel}
              </span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {activeDataset.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Перемкнути тему"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveView('import')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Імпортувати дані
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {/* Dataset Context Heading */}
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                {activeDataset.name}
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {activeDataset.description}
              </p>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {activeDataset.sourceLabel} · {activeDataset.rows.length} записів · Оновлено{' '}
              {activeDataset.updatedAt}
            </div>
          </div>

          {activeView === 'overview' && (
            <OverviewView
              key={activeDataset.id}
              dataset={activeDataset}
              filteredRows={filteredRows}
              filters={filters}
              onUpdateFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
              onResetFilters={() =>
                setFilters({
                  search: '',
                  categoryColumn: '',
                  categoryValue: '',
                  dateFrom: '',
                  dateTo: '',
                })
              }
              onOpenFullTable={() => setActiveView('table')}
            />
          )}

          {activeView === 'studio' && (
            <ChartStudioView
              key={activeDataset.id}
              dataset={activeDataset}
              filteredRows={filteredRows}
            />
          )}

          {activeView === 'table' && (
            <DataTableView
              datasetName={activeDataset.name}
              columns={activeDataset.columns}
              rows={filteredRows}
            />
          )}

          {activeView === 'import' && (
            <DataImportView
              datasets={allDatasets}
              activeDatasetId={activeDataset.id}
              onSelectDataset={(id) => {
                handleSelectDataset(id);
                setActiveView('overview');
              }}
              onAddDataset={handleAddDataset}
              onDeleteDataset={handleDeleteDataset}
            />
          )}
        </main>
      </div>
    </div>
  );
}
