import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AggregationType,
  ChartType,
  ColumnSchema,
  DataRow,
} from '../../types/data';
import {
  aggregateData,
  CHART_PALETTE,
  formatMetricValue,
  parseNumericValue,
} from '../../utils/dataParser';

interface InteractiveChartProps {
  rows: DataRow[];
  columns: ColumnSchema[];
  chartType: ChartType;
  xAxis: string;
  yAxis: string;
  groupBy?: string;
  aggregation: AggregationType;
  sortBy: 'none' | 'asc' | 'desc';
  height?: number;
  barMode?: 'grouped' | 'stacked';
  onSelectCategory?: (value: string) => void;
  activeCategoryFilter?: string;
}

interface TooltipData {
  x: number;
  y: number;
  title: string;
  items: { label: string; value: string; color: string }[];
  subtitle?: string;
}

function niceTicks(min: number, max: number, count = 5): number[] {
  if (max <= min) return [0, max || 100];
  const range = max - min;
  const roughStep = range / Math.max(1, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  let step = mag;
  if (norm > 5) step = 10 * mag;
  else if (norm > 2) step = 5 * mag;
  else if (norm > 1) step = 2 * mag;

  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

function truncateLabel(text: string, maxLen = 16): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1) + '…';
}

export const InteractiveChart: React.FC<InteractiveChartProps> = ({
  rows,
  columns,
  chartType,
  xAxis,
  yAxis,
  groupBy,
  aggregation,
  sortBy,
  height = 340,
  barMode = 'stacked',
  onSelectCategory,
  activeCategoryFilter,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = el.getBoundingClientRect().width;
      if (next > 100) setWidth(Math.floor(next));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const xCol = columns.find((c) => c.key === xAxis);
  const yCol = columns.find((c) => c.key === yAxis);
  const yFormat = aggregation === 'count' ? 'integer' : yCol?.format;
  const yCurrency = yCol?.currencySymbol;

  const { points, seriesKeys } = useMemo(() => {
    return aggregateData(rows, xAxis, yAxis, aggregation, sortBy, groupBy);
  }, [rows, xAxis, yAxis, aggregation, sortBy, groupBy]);

  // Scatter data preparation
  const scatterPoints = useMemo(() => {
    if (chartType !== 'scatter') return [];
    const groupCol = groupBy && groupBy !== xAxis ? groupBy : undefined;
    const isXNumeric = xCol?.type === 'number';
    const xCategories = new Map<string, number>();
    let catIdx = 0;

    return rows
      .map((row, idx) => {
        const yVal = parseNumericValue(row[yAxis]);
        if (yVal === null) return null;
        let xVal: number;
        let xDisplay: string;
        if (isXNumeric) {
          const parsedX = parseNumericValue(row[xAxis]);
          if (parsedX === null) return null;
          xVal = parsedX;
          xDisplay = formatMetricValue(parsedX, xCol?.format, false, xCol?.currencySymbol);
        } else {
          const rawX = String(row[xAxis] ?? '');
          if (!rawX) return null;
          if (!xCategories.has(rawX)) {
            xCategories.set(rawX, catIdx++);
          }
          // Deterministic slight horizontal jitter for categorical scatter readability
          const jitter = (((idx * 37) % 11) - 5) * 0.045;
          xVal = xCategories.get(rawX)! + jitter;
          xDisplay = rawX;
        }
        const groupLabel = groupCol ? String(row[groupCol] ?? 'Інше') : 'Усі записи';
        return { xVal, yVal, xDisplay, groupLabel, row };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);
  }, [chartType, rows, xAxis, yAxis, groupBy, xCol]);

  if (rows.length === 0 || (chartType !== 'scatter' && points.length === 0) || (chartType === 'scatter' && scatterPoints.length === 0)) {
    return (
      <div
        ref={containerRef}
        className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-center px-6"
        style={{ height }}
      >
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Немає даних для побудови діаграми
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Змініть фільтри або виберіть іншу комбінацію осей X та Y.
        </p>
      </div>
    );
  }

  // Scatter render
  if (chartType === 'scatter') {
    const pad = { top: 20, right: 24, bottom: 48, left: 72 };
    const plotW = Math.max(120, width - pad.left - pad.right);
    const plotH = Math.max(120, height - pad.top - pad.bottom);

    const xs = scatterPoints.map((p) => p.xVal);
    const ys = scatterPoints.map((p) => p.yVal);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(0, ...ys);
    const maxY = Math.max(...ys);

    const yTicks = niceTicks(minY, maxY, 5);
    const yScaleMin = yTicks[0];
    const yScaleMax = yTicks[yTicks.length - 1];

    const xTicks = niceTicks(minX, maxX, 5);
    const xScaleMin = xCol?.type === 'number' ? xTicks[0] : minX - 0.6;
    const xScaleMax = xCol?.type === 'number' ? xTicks[xTicks.length - 1] : maxX + 0.6;

    const groups = Array.from(new Set(scatterPoints.map((p) => p.groupLabel)));

    const toPxX = (v: number) =>
      pad.left + ((v - xScaleMin) / Math.max(1e-6, xScaleMax - xScaleMin)) * plotW;
    const toPxY = (v: number) =>
      pad.top + plotH - ((v - yScaleMin) / Math.max(1e-6, yScaleMax - yScaleMin)) * plotH;

    return (
      <div ref={containerRef} className="relative w-full select-none">
        <svg width={width} height={height} className="overflow-visible">
          {yTicks.map((t) => {
            const py = toPxY(t);
            return (
              <g key={t}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={py}
                  y2={py}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeDasharray="3 3"
                />
                <text
                  x={pad.left - 10}
                  y={py + 4}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
                >
                  {formatMetricValue(t, yFormat, true, yCurrency)}
                </text>
              </g>
            );
          })}

          {xCol?.type === 'number' &&
            xTicks.map((t) => {
              const px = toPxX(t);
              return (
                <text
                  key={t}
                  x={px}
                  y={height - 16}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
                >
                  {formatMetricValue(t, xCol.format, true, xCol.currencySymbol)}
                </text>
              );
            })}

          {scatterPoints.map((pt, idx) => {
            const gIdx = groups.indexOf(pt.groupLabel);
            const color = CHART_PALETTE[gIdx % CHART_PALETTE.length];
            const cx = toPxX(pt.xVal);
            const cy = toPxY(pt.yVal);
            const isHovered = hoveredIdx === idx;
            return (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={isHovered ? 7 : 5}
                fill={color}
                fillOpacity={isHovered ? 1 : 0.78}
                stroke={isHovered ? '#ffffff' : color}
                strokeWidth={isHovered ? 2 : 1}
                className="transition-all duration-150 cursor-pointer"
                onMouseEnter={() => {
                  setHoveredIdx(idx);
                  setTooltip({
                    x: cx,
                    y: cy,
                    title: pt.xDisplay,
                    subtitle: pt.groupLabel,
                    items: [
                      {
                        label: yCol?.label ?? yAxis,
                        value: formatMetricValue(pt.yVal, yFormat, false, yCurrency),
                        color,
                      },
                    ],
                  });
                }}
                onMouseLeave={() => {
                  setHoveredIdx(null);
                  setTooltip(null);
                }}
              />
            );
          })}
        </svg>

        {groups.length > 1 && (
          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            {groups.slice(0, 8).map((g, idx) => (
              <div key={g} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                />
                <span>{g}</span>
              </div>
            ))}
          </div>
        )}

        {tooltip && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 shadow-lg text-xs"
            style={{
              left: Math.min(Math.max(tooltip.x, 90), width - 90),
              top: Math.max(tooltip.y - 10, 40),
            }}
          >
            <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {tooltip.title}
            </div>
            {tooltip.subtitle && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{tooltip.subtitle}</div>
            )}
            <div className="mt-1 space-y-0.5">
              {tooltip.items.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: item.color }} />
                    {item.label}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Bar, Line, and Area Charts
  const hasManyLabels = points.length > 8;
  const needRotatedLabels = points.length > 6 && (chartType === 'bar' || xCol?.type === 'string');
  const pad = {
    top: 20,
    right: 20,
    bottom: needRotatedLabels ? 84 : 44,
    left: 72,
  };
  const plotW = Math.max(120, width - pad.left - pad.right);
  const plotH = Math.max(120, height - pad.top - pad.bottom);

  const hasGroups = seriesKeys.length > 0;
  const maxVal = useMemo(() => {
    if (chartType === 'bar' && hasGroups && barMode === 'stacked') {
      return Math.max(
        1,
        ...points.map((p) =>
          seriesKeys.reduce((acc, sk) => acc + (p.series?.[sk] ?? 0), 0)
        )
      );
    }
    if (hasGroups) {
      return Math.max(
        1,
        ...points.flatMap((p) => seriesKeys.map((sk) => p.series?.[sk] ?? 0))
      );
    }
    return Math.max(1, ...points.map((p) => p.value));
  }, [points, seriesKeys, hasGroups, chartType, barMode]);

  const yTicks = niceTicks(0, maxVal, 5);
  const yMax = yTicks[yTicks.length - 1] || 1;
  const yMin = yTicks[0] || 0;

  const toY = (val: number) =>
    pad.top + plotH - ((val - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

  const xStep = plotW / Math.max(1, points.length);
  const xCenter = (idx: number) =>
    chartType === 'bar'
      ? pad.left + idx * xStep + xStep / 2
      : points.length === 1
        ? pad.left + plotW / 2
        : pad.left + (idx / (points.length - 1)) * plotW;

  const labelInterval = hasManyLabels && chartType !== 'bar'
    ? Math.max(1, Math.ceil(points.length / Math.max(4, Math.floor(plotW / 86))))
    : 1;

  return (
    <div ref={containerRef} className="relative w-full select-none">
      <svg width={width} height={height} className="overflow-visible">
        <defs>
          <linearGradient id="areaFillPrimary" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_PALETTE[0]} stopOpacity="0.28" />
            <stop offset="100%" stopColor={CHART_PALETTE[0]} stopOpacity="0.02" />
          </linearGradient>
          {seriesKeys.map((sk, idx) => (
            <linearGradient key={sk} id={`areaFill-${idx}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART_PALETTE[idx % CHART_PALETTE.length]} stopOpacity="0.22" />
              <stop offset="100%" stopColor={CHART_PALETTE[idx % CHART_PALETTE.length]} stopOpacity="0.01" />
            </linearGradient>
          ))}
        </defs>

        {/* Horizontal gridlines & Y ticks */}
        {yTicks.map((tick) => {
          const py = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={py}
                y2={py}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
              <text
                x={pad.left - 10}
                y={py + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
              >
                {formatMetricValue(tick, yFormat, true, yCurrency)}
              </text>
            </g>
          );
        })}

        {/* Hover crosshair */}
        {hoveredIdx !== null && points[hoveredIdx] && (
          <line
            x1={xCenter(hoveredIdx)}
            x2={xCenter(hoveredIdx)}
            y1={pad.top}
            y2={pad.top + plotH}
            className="stroke-slate-300 dark:stroke-slate-600"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
        )}

        {/* BAR CHART */}
        {chartType === 'bar' &&
          points.map((pt, idx) => {
            const slotW = Math.max(8, Math.min(54, xStep * 0.68));
            const slotX = pad.left + idx * xStep + (xStep - slotW) / 2;
            const isDimmed =
              activeCategoryFilter && activeCategoryFilter !== pt.label;

            if (hasGroups && barMode === 'stacked') {
              let runningY = pad.top + plotH;
              return (
                <g
                  key={pt.label}
                  opacity={isDimmed ? 0.35 : 1}
                  className="cursor-pointer transition-opacity duration-150"
                  onClick={() => onSelectCategory?.(pt.label)}
                  onMouseEnter={() => {
                    setHoveredIdx(idx);
                    setTooltip({
                      x: xCenter(idx),
                      y: Math.max(pad.top + 10, runningY - 12),
                      title: pt.label,
                      subtitle: `${pt.count} записів`,
                      items: seriesKeys
                        .map((sk, sIdx) => ({
                          label: sk,
                          value: formatMetricValue(pt.series?.[sk] ?? 0, yFormat, false, yCurrency),
                          raw: pt.series?.[sk] ?? 0,
                          color: CHART_PALETTE[sIdx % CHART_PALETTE.length],
                        }))
                        .filter((item) => item.raw > 0),
                    });
                  }}
                  onMouseLeave={() => {
                    setHoveredIdx(null);
                    setTooltip(null);
                  }}
                >
                  {seriesKeys.map((sk, sIdx) => {
                    const val = pt.series?.[sk] ?? 0;
                    if (val <= 0) return null;
                    const barH = Math.max(1, ((val - yMin) / Math.max(1e-6, yMax - yMin)) * plotH);
                    const yTop = runningY - barH;
                    runningY = yTop;
                    return (
                      <rect
                        key={sk}
                        x={slotX}
                        y={yTop}
                        width={slotW}
                        height={barH}
                        rx={sIdx === seriesKeys.length - 1 ? 3 : 0}
                        fill={CHART_PALETTE[sIdx % CHART_PALETTE.length]}
                        fillOpacity={hoveredIdx === idx ? 1 : 0.9}
                      />
                    );
                  })}
                </g>
              );
            }

            if (hasGroups && barMode === 'grouped') {
              const subW = Math.max(3, (slotW - (seriesKeys.length - 1) * 2) / seriesKeys.length);
              return (
                <g
                  key={pt.label}
                  opacity={isDimmed ? 0.35 : 1}
                  className="cursor-pointer"
                  onClick={() => onSelectCategory?.(pt.label)}
                  onMouseEnter={() => {
                    setHoveredIdx(idx);
                    setTooltip({
                      x: xCenter(idx),
                      y: toY(pt.value),
                      title: pt.label,
                      subtitle: `${pt.count} записів`,
                      items: seriesKeys.map((sk, sIdx) => ({
                        label: sk,
                        value: formatMetricValue(pt.series?.[sk] ?? 0, yFormat, false, yCurrency),
                        color: CHART_PALETTE[sIdx % CHART_PALETTE.length],
                      })),
                    });
                  }}
                  onMouseLeave={() => {
                    setHoveredIdx(null);
                    setTooltip(null);
                  }}
                >
                  {seriesKeys.map((sk, sIdx) => {
                    const val = pt.series?.[sk] ?? 0;
                    const yPos = toY(val);
                    const barH = Math.max(0, pad.top + plotH - yPos);
                    return (
                      <rect
                        key={sk}
                        x={slotX + sIdx * (subW + 2)}
                        y={yPos}
                        width={subW}
                        height={barH}
                        rx={2}
                        fill={CHART_PALETTE[sIdx % CHART_PALETTE.length]}
                        fillOpacity={hoveredIdx === idx ? 1 : 0.88}
                      />
                    );
                  })}
                </g>
              );
            }

            const yPos = toY(pt.value);
            const barH = Math.max(0, pad.top + plotH - yPos);
            return (
              <rect
                key={pt.label}
                x={slotX}
                y={yPos}
                width={slotW}
                height={barH}
                rx={3}
                fill={CHART_PALETTE[0]}
                fillOpacity={hoveredIdx === idx ? 1 : isDimmed ? 0.35 : 0.88}
                className="cursor-pointer transition-opacity duration-150"
                onClick={() => onSelectCategory?.(pt.label)}
                onMouseEnter={() => {
                  setHoveredIdx(idx);
                  setTooltip({
                    x: xCenter(idx),
                    y: yPos,
                    title: pt.label,
                    subtitle: `${pt.count} записів`,
                    items: [
                      {
                        label: yCol?.label ?? yAxis,
                        value: formatMetricValue(pt.value, yFormat, false, yCurrency),
                        color: CHART_PALETTE[0],
                      },
                    ],
                  });
                }}
                onMouseLeave={() => {
                  setHoveredIdx(null);
                  setTooltip(null);
                }}
              />
            );
          })}

        {/* LINE / AREA CHART */}
        {(chartType === 'line' || chartType === 'area') && (
          <>
            {hasGroups ? (
              seriesKeys.map((sk, sIdx) => {
                const color = CHART_PALETTE[sIdx % CHART_PALETTE.length];
                const coords = points.map((pt, idx) => ({
                  x: xCenter(idx),
                  y: toY(pt.series?.[sk] ?? 0),
                }));
                const linePath = coords
                  .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                  .join(' ');
                const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${pad.top + plotH} L ${coords[0].x} ${pad.top + plotH} Z`;

                return (
                  <g key={sk}>
                    {chartType === 'area' && (
                      <path d={areaPath} fill={`url(#areaFill-${sIdx})`} />
                    )}
                    <path
                      d={linePath}
                      fill="none"
                      stroke={color}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    {hoveredIdx !== null && coords[hoveredIdx] && (
                      <circle
                        cx={coords[hoveredIdx].x}
                        cy={coords[hoveredIdx].y}
                        r={4.5}
                        fill={color}
                        stroke="#ffffff"
                        strokeWidth={2}
                      />
                    )}
                  </g>
                );
              })
            ) : (
              <>
                {(() => {
                  const coords = points.map((pt, idx) => ({
                    x: xCenter(idx),
                    y: toY(pt.value),
                  }));
                  const linePath = coords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                    .join(' ');
                  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${pad.top + plotH} L ${coords[0].x} ${pad.top + plotH} Z`;

                  return (
                    <>
                      {chartType === 'area' && (
                        <path d={areaPath} fill="url(#areaFillPrimary)" />
                      )}
                      <path
                        d={linePath}
                        fill="none"
                        stroke={CHART_PALETTE[0]}
                        strokeWidth={2.25}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {coords.map((c, idx) => (
                        <circle
                          key={idx}
                          cx={c.x}
                          cy={c.y}
                          r={hoveredIdx === idx ? 5 : points.length > 24 ? 0 : 3}
                          fill={CHART_PALETTE[0]}
                          stroke="#ffffff"
                          strokeWidth={hoveredIdx === idx ? 2 : 1}
                        />
                      ))}
                    </>
                  );
                })()}
              </>
            )}

            {/* Invisible hover columns for crisp crosshair */}
            {points.map((pt, idx) => {
              const cx = xCenter(idx);
              const colW = points.length === 1 ? plotW : plotW / points.length;
              return (
                <rect
                  key={pt.label}
                  x={cx - colW / 2}
                  y={pad.top}
                  width={colW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onClick={() => onSelectCategory?.(pt.label)}
                  onMouseEnter={() => {
                    setHoveredIdx(idx);
                    setTooltip({
                      x: cx,
                      y: toY(pt.value),
                      title: pt.label,
                      subtitle: `${pt.count} записів`,
                      items: hasGroups
                        ? seriesKeys.map((sk, sIdx) => ({
                            label: sk,
                            value: formatMetricValue(pt.series?.[sk] ?? 0, yFormat, false, yCurrency),
                            color: CHART_PALETTE[sIdx % CHART_PALETTE.length],
                          }))
                        : [
                            {
                              label: yCol?.label ?? yAxis,
                              value: formatMetricValue(pt.value, yFormat, false, yCurrency),
                              color: CHART_PALETTE[0],
                            },
                          ],
                    });
                  }}
                  onMouseLeave={() => {
                    setHoveredIdx(null);
                    setTooltip(null);
                  }}
                />
              );
            })}
          </>
        )}

        {/* X Axis Labels */}
        {points.map((pt, idx) => {
          if (idx % labelInterval !== 0 && idx !== points.length - 1) return null;
          const cx = xCenter(idx);
          const yLabel = pad.top + plotH + 18;
          if (needRotatedLabels) {
            return (
              <text
                key={pt.label}
                x={cx}
                y={yLabel - 4}
                textAnchor="end"
                transform={`rotate(-32, ${cx}, ${yLabel - 4})`}
                className="fill-slate-500 dark:fill-slate-400 text-[11px]"
              >
                {truncateLabel(pt.label, 18)}
              </text>
            );
          }
          return (
            <text
              key={pt.label}
              x={cx}
              y={yLabel}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
            >
              {truncateLabel(pt.label, 14)}
            </text>
          );
        })}
      </svg>

      {/* Series Legend */}
      {hasGroups && (
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
          {seriesKeys.map((sk, idx) => (
            <div key={sk} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
              />
              <span className="whitespace-nowrap">{sk}</span>
            </div>
          ))}
        </div>
      )}

      {/* Floating Tooltip */}
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 shadow-lg text-xs"
          style={{
            left: Math.min(Math.max(tooltip.x, 96), width - 96),
            top: Math.max(tooltip.y - 8, 44),
          }}
        >
          <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {tooltip.title}
          </div>
          {tooltip.subtitle && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tooltip.subtitle}</div>
          )}
          <div className="mt-1.5 space-y-1">
            {tooltip.items.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
                  {item.label}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
