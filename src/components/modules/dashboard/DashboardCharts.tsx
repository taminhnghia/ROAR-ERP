import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Maximize2, X } from 'lucide-react';

export interface KpiCardProps {
  title: string;
  value: string;
  delta?: string;
  deltaPositive?: boolean;
  subtitle?: string;
  compact?: boolean;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  delta,
  deltaPositive = true,
  subtitle,
  compact = false,
}) => (
  <div
    className={`bg-white border border-slate-200/90 rounded-lg flex flex-col justify-between text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 transition-colors ${
      compact ? 'px-3 py-3' : 'px-4 py-3.5'
    }`}
  >
    <p className="text-[11px] font-medium text-slate-500 truncate" title={title}>
      {title}
    </p>
    <p
      className={`font-semibold tracking-tight text-slate-800 tabular-nums mt-1 ${
        compact ? 'text-xl' : 'text-2xl'
      }`}
    >
      {value}
    </p>
    {delta ? (
      <p
        className={`mt-1 inline-flex items-center justify-center gap-0.5 text-[11px] font-medium tabular-nums ${
          deltaPositive ? 'text-emerald-600' : 'text-rose-500'
        }`}
      >
        {deltaPositive ? (
          <ArrowUp className="w-3 h-3" />
        ) : (
          <ArrowDown className="w-3 h-3" />
        )}
        <span>{delta}</span>
      </p>
    ) : subtitle ? (
      <p className="mt-1 text-[11px] text-slate-400 truncate">{subtitle}</p>
    ) : (
      <div className="h-3" />
    )}
  </div>
);

export const ChartCard: React.FC<{
  title?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, rightSlot, children, className = '' }) => {
  const [expanded, setExpanded] = useState(false);

  const cardBody = (
    <div
      className={`bg-white border border-slate-200/90 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col ${
        expanded ? 'w-full max-w-5xl max-h-[90vh] overflow-auto p-6' : `p-4 ${className}`
      }`}
    >
      {(title || rightSlot) && (
        <div className="flex items-center justify-between gap-2 mb-3">
          {title ? (
            <h3 className="text-[13px] font-semibold text-teal-700 truncate">
              {title}
            </h3>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2 shrink-0">
            {rightSlot}
            <button
              type="button"
              onClick={() => setExpanded((p) => !p)}
              title={expanded ? 'Thu nhỏ' : 'Mở rộng'}
              className="p-1 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-100 cursor-pointer"
            >
              {expanded ? (
                <X className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>
      )}
      <div className="flex-1 min-h-0">{children}</div>
    </div>
  );

  if (expanded) {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        onClick={() => setExpanded(false)}
      >
        <div className="w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
          {cardBody}
        </div>
      </div>
    );
  }

  return cardBody;
};

export interface AreaPoint {
  label: string;
  value: number;
  value2?: number;
}

export const AreaLineChart: React.FC<{
  data: AreaPoint[];
  color?: string;
  color2?: string;
  legend1?: string;
  legend2?: string;
  yLabel?: string;
  height?: number;
  formatVal?: (v: number) => string;
  showArea?: boolean;
}> = ({
  data,
  color = '#74C0FC',
  color2 = '#FFA8A8',
  legend1,
  legend2,
  yLabel,
  height = 210,
  formatVal = (v) => v.toLocaleString('vi-VN'),
  showArea = true,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const safeData = data.length > 0 ? data : [{ label: '—', value: 0 }];
  const maxVal = Math.max(
    1,
    ...safeData.map((d) => Math.max(d.value, d.value2 ?? 0))
  );
  const w = 680;
  const h = height;
  const padL = 52;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const getX = (idx: number) =>
    safeData.length === 1
      ? padL + plotW / 2
      : padL + (idx / (safeData.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / maxVal) * plotH;

  const pts1 = safeData.map((d, i) => `${getX(i)},${getY(d.value)}`).join(' ');
  const area1 = `${padL},${padT + plotH} ${pts1} ${getX(safeData.length - 1)},${
    padT + plotH
  }`;
  const hasSeries2 = safeData.some((d) => typeof d.value2 === 'number');
  const pts2 = hasSeries2
    ? safeData.map((d, i) => `${getX(i)},${getY(d.value2 ?? 0)}`).join(' ')
    : '';
  const area2 = hasSeries2
    ? `${padL},${padT + plotH} ${pts2} ${getX(safeData.length - 1)},${
        padT + plotH
      }`
    : '';

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="relative w-full">
      {(legend1 || legend2) && (
        <div className="flex items-center justify-center gap-4 mb-1.5 text-[11px] text-slate-500">
          {legend1 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: color }}
              />
              <span>{legend1}</span>
            </span>
          )}
          {legend2 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: color2 }}
              />
              <span>{legend2}</span>
            </span>
          )}
        </div>
      )}
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto overflow-visible">
        {ticks.map((t) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
              >
                {formatVal(Math.round(maxVal * t))}
              </text>
            </g>
          );
        })}
        {yLabel && (
          <text
            x={12}
            y={padT + plotH / 2}
            transform={`rotate(-90 12 ${padT + plotH / 2})`}
            textAnchor="middle"
            className="fill-slate-400 text-[10px]"
          >
            {yLabel}
          </text>
        )}

        {showArea && (
          <polygon points={area1} fill={color} fillOpacity={0.28} />
        )}
        <polyline
          fill="none"
          stroke={color}
          strokeWidth={2.2}
          points={pts1}
        />

        {hasSeries2 && showArea && (
          <polygon points={area2} fill={color2} fillOpacity={0.22} />
        )}
        {hasSeries2 && (
          <polyline
            fill="none"
            stroke={color2}
            strokeWidth={2}
            points={pts2}
          />
        )}

        {safeData.map((d, i) => {
          const x = getX(i);
          const y = getY(d.value);
          const showLabel =
            safeData.length <= 10 ||
            i === 0 ||
            i === safeData.length - 1 ||
            i % Math.ceil(safeData.length / 6) === 0;
          return (
            <g key={`${d.label}-${i}`}>
              {showLabel && (
                <text
                  x={x}
                  y={h - 6}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px]"
                >
                  {d.label}
                </text>
              )}
              <circle
                cx={x}
                cy={y}
                r={hoverIdx === i ? 4.5 : 2.5}
                fill={color}
                stroke="#fff"
                strokeWidth={1.2}
              />
              <rect
                x={x - plotW / Math.max(1, safeData.length * 2)}
                y={padT}
                width={plotW / Math.max(1, safeData.length)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>
      {hoverIdx !== null && safeData[hoverIdx] && (
        <div className="absolute top-2 right-3 bg-slate-900/90 text-white text-[11px] px-2.5 py-1.5 rounded shadow pointer-events-none">
          <div className="font-semibold">{safeData[hoverIdx].label}</div>
          <div>
            {legend1 || 'Giá trị'}: {formatVal(safeData[hoverIdx].value)}
          </div>
          {typeof safeData[hoverIdx].value2 === 'number' && (
            <div>
              {legend2 || 'So sánh'}:{' '}
              {formatVal(safeData[hoverIdx].value2 || 0)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface BarDatum {
  label: string;
  value: number;
  value2?: number;
  value3?: number;
  lineValue?: number;
}

export const BarChart: React.FC<{
  data: BarDatum[];
  color?: string;
  color2?: string;
  color3?: string;
  lineColor?: string;
  legend1?: string;
  legend2?: string;
  legend3?: string;
  lineLegend?: string;
  stacked?: boolean;
  height?: number;
  rotateLabels?: boolean;
  formatVal?: (v: number) => string;
}> = ({
  data,
  color = '#A5D8FF',
  color2 = '#FFA8A8',
  color3 = '#8CE99A',
  lineColor = '#FF8787',
  legend1,
  legend2,
  legend3,
  lineLegend,
  stacked = false,
  height = 220,
  rotateLabels = false,
  formatVal = (v) => v.toLocaleString('vi-VN'),
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const safeData = data.length > 0 ? data : [{ label: '—', value: 0 }];
  const hasLine = safeData.some((d) => typeof d.lineValue === 'number');
  const maxVal = Math.max(
    1,
    ...safeData.map((d) =>
      stacked
        ? (d.value || 0) + (d.value2 || 0) + (d.value3 || 0)
        : Math.max(d.value || 0, d.value2 || 0, d.value3 || 0)
    )
  );
  const maxLine = Math.max(1, ...safeData.map((d) => d.lineValue ?? 0));

  const w = 680;
  const h = rotateLabels ? height + 36 : height;
  const padL = 48;
  const padR = hasLine ? 40 : 14;
  const padT = 16;
  const padB = rotateLabels ? 62 : 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const slotW = plotW / safeData.length;
  const hasMulti =
    !stacked &&
    safeData.some((d) => typeof d.value2 === 'number' || typeof d.value3 === 'number');

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const linePoints = hasLine
    ? safeData
        .map((d, i) => {
          const x = padL + i * slotW + slotW / 2;
          const y = padT + plotH - ((d.lineValue ?? 0) / maxLine) * plotH;
          return `${x},${y}`;
        })
        .join(' ')
    : '';

  return (
    <div className="relative w-full">
      {(legend1 || legend2 || legend3 || lineLegend) && (
        <div className="flex flex-wrap items-center justify-center gap-4 mb-1.5 text-[11px] text-slate-500">
          {legend1 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: color }}
              />
              <span>{legend1}</span>
            </span>
          )}
          {legend2 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: color2 }}
              />
              <span>{legend2}</span>
            </span>
          )}
          {legend3 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: color3 }}
              />
              <span>{legend3}</span>
            </span>
          )}
          {lineLegend && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-0.5 inline-block"
                style={{ backgroundColor: lineColor }}
              />
              <span>{lineLegend}</span>
            </span>
          )}
        </div>
      )}

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto overflow-visible">
        {ticks.map((t) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
              >
                {formatVal(Math.round(maxVal * t))}
              </text>
              {hasLine && (
                <text
                  x={w - padR + 6}
                  y={y + 3}
                  textAnchor="start"
                  className="fill-slate-400 text-[10px]"
                >
                  {Math.round(maxLine * t)}
                </text>
              )}
            </g>
          );
        })}

        {safeData.map((d, i) => {
          const xCenter = padL + i * slotW + slotW / 2;
          const barW = Math.min(34, Math.max(6, slotW * 0.62));
          if (stacked) {
            const h1 = ((d.value || 0) / maxVal) * plotH;
            const h2 = ((d.value2 || 0) / maxVal) * plotH;
            const h3 = ((d.value3 || 0) / maxVal) * plotH;
            const y1 = padT + plotH - h1;
            const y2 = y1 - h2;
            const y3 = y2 - h3;
            return (
              <g
                key={`${d.label}-${i}`}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <rect
                  x={xCenter - barW / 2}
                  y={y1}
                  width={barW}
                  height={Math.max(0, h1)}
                  fill={color}
                  rx={1.5}
                />
                {h2 > 0 && (
                  <rect
                    x={xCenter - barW / 2}
                    y={y2}
                    width={barW}
                    height={h2}
                    fill={color2}
                  />
                )}
                {h3 > 0 && (
                  <rect
                    x={xCenter - barW / 2}
                    y={y3}
                    width={barW}
                    height={h3}
                    fill={color3}
                  />
                )}
              </g>
            );
          }

          if (hasMulti) {
            const subW = Math.max(4, barW / 2.2);
            const h1 = ((d.value || 0) / maxVal) * plotH;
            const h2 = ((d.value2 || 0) / maxVal) * plotH;
            return (
              <g
                key={`${d.label}-${i}`}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <rect
                  x={xCenter - subW - 1}
                  y={padT + plotH - h1}
                  width={subW}
                  height={Math.max(0, h1)}
                  fill={color}
                  rx={1.5}
                />
                <rect
                  x={xCenter + 1}
                  y={padT + plotH - h2}
                  width={subW}
                  height={Math.max(0, h2)}
                  fill={color2}
                  rx={1.5}
                />
              </g>
            );
          }

          const h1 = ((d.value || 0) / maxVal) * plotH;
          return (
            <g
              key={`${d.label}-${i}`}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect
                x={xCenter - barW / 2}
                y={padT + plotH - h1}
                width={barW}
                height={Math.max(0, h1)}
                fill={color}
                rx={1.5}
              />
            </g>
          );
        })}

        {hasLine && (
          <>
            <polyline
              fill="none"
              stroke={lineColor}
              strokeWidth={1.8}
              points={linePoints}
            />
            {safeData.map((d, i) => {
              const x = padL + i * slotW + slotW / 2;
              const y = padT + plotH - ((d.lineValue ?? 0) / maxLine) * plotH;
              return (
                <circle
                  key={`ln-${i}`}
                  cx={x}
                  cy={y}
                  r={2.5}
                  fill={lineColor}
                />
              );
            })}
          </>
        )}

        {safeData.map((d, i) => {
          const x = padL + i * slotW + slotW / 2;
          const show =
            safeData.length <= 16 ||
            i % Math.ceil(safeData.length / 12) === 0;
          if (!show) return null;
          if (rotateLabels) {
            return (
              <text
                key={`lbl-${i}`}
                x={x}
                y={padT + plotH + 10}
                transform={`rotate(-35 ${x} ${padT + plotH + 10})`}
                textAnchor="end"
                className="fill-slate-400 text-[9px]"
              >
                {d.label.length > 16 ? `${d.label.slice(0, 15)}…` : d.label}
              </text>
            );
          }
          return (
            <text
              key={`lbl-${i}`}
              x={x}
              y={h - 6}
              textAnchor="middle"
              className="fill-slate-400 text-[10px]"
            >
              {d.label.length > 12 ? `${d.label.slice(0, 11)}…` : d.label}
            </text>
          );
        })}
      </svg>

      {hoverIdx !== null && safeData[hoverIdx] && (
        <div className="absolute top-2 right-3 bg-slate-900/90 text-white text-[11px] px-2.5 py-1.5 rounded shadow pointer-events-none">
          <div className="font-semibold">{safeData[hoverIdx].label}</div>
          <div>
            {legend1 || 'Giá trị'}: {formatVal(safeData[hoverIdx].value)}
          </div>
          {typeof safeData[hoverIdx].value2 === 'number' && (
            <div>
              {legend2 || 'Nhóm 2'}:{' '}
              {formatVal(safeData[hoverIdx].value2 || 0)}
            </div>
          )}
          {typeof safeData[hoverIdx].lineValue === 'number' && (
            <div>
              {lineLegend || 'Chỉ số'}: {safeData[hoverIdx].lineValue}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface PieSlice {
  label: string;
  value: number;
  color: string;
}

export const PieDonutChart: React.FC<{
  slices: PieSlice[];
  donut?: boolean;
  size?: number;
}> = ({ slices, donut = true, size = 180 }) => {
  const safe = slices.filter((s) => s.value > 0);
  const total = safe.reduce((s, a) => s + a.value, 0) || 1;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;
  const innerR = donut ? r * 0.38 : 0;

  let currentAngle = -Math.PI / 2;

  const arcPath = (start: number, end: number) => {
    const x1 = cx + r * Math.cos(start);
    const y1 = cy + r * Math.sin(start);
    const x2 = cx + r * Math.cos(end);
    const y2 = cy + r * Math.sin(end);
    const largeArc = end - start > Math.PI ? 1 : 0;

    if (!donut) {
      return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    }

    const ix1 = cx + innerR * Math.cos(end);
    const iy1 = cy + innerR * Math.sin(end);
    const ix2 = cx + innerR * Math.cos(start);
    const iy2 = cy + innerR * Math.sin(start);

    return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`;
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-3 text-[11px] text-slate-600">
        {(safe.length > 0 ? safe : slices).map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: s.color }}
            />
            <span>{s.label}</span>
          </span>
        ))}
      </div>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {safe.length === 0 ? (
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="#E2E8F0"
            stroke="#fff"
            strokeWidth={2}
          />
        ) : safe.length === 1 ? (
          <>
            <circle cx={cx} cy={cy} r={r} fill={safe[0].color} />
            {donut && <circle cx={cx} cy={cy} r={innerR} fill="#fff" />}
          </>
        ) : (
          safe.map((s) => {
            const angle = (s.value / total) * Math.PI * 2;
            const d = arcPath(currentAngle, currentAngle + angle);
            currentAngle += angle;
            return (
              <path
                key={s.label}
                d={d}
                fill={s.color}
                stroke="#fff"
                strokeWidth={1.5}
              />
            );
          })
        )}
      </svg>
    </div>
  );
};

export interface TreemapBlock {
  label: string;
  valueLabel: string;
  weight: number;
  color: string;
}

export const TreemapGrid: React.FC<{ blocks: TreemapBlock[] }> = ({
  blocks,
}) => {
  const safe = blocks.length > 0 ? blocks : [];
  const main = safe[0];
  const rest = safe.slice(1, 5);

  return (
    <div className="grid grid-cols-12 gap-1 h-56 rounded overflow-hidden">
      {main && (
        <div
          className={`${
            rest.length > 0 ? 'col-span-8' : 'col-span-12'
          } p-3 flex flex-col justify-end text-white relative`}
          style={{ backgroundColor: main.color }}
        >
          <span className="text-xs font-semibold drop-shadow-xs truncate">
            {main.label}
          </span>
          <span className="text-[11px] opacity-90 font-mono tabular-nums">
            {main.valueLabel}
          </span>
        </div>
      )}
      {rest.length > 0 && (
        <div className="col-span-4 flex flex-col gap-1">
          {rest.map((b) => (
            <div
              key={b.label}
              className="flex-1 p-2 flex flex-col justify-end text-white min-h-0"
              style={{ backgroundColor: b.color }}
            >
              <span className="text-[11px] font-semibold truncate">
                {b.label}
              </span>
              <span className="text-[10px] opacity-90 font-mono truncate">
                {b.valueLabel}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const FunnelChart: React.FC<{
  stages: { label: string; count: number; valueLabel: string; color: string }[];
}> = ({ stages }) => {
  const max = Math.max(1, ...stages.map((s) => s.count));
  return (
    <div className="space-y-2 py-2">
      {stages.map((st, idx) => {
        const pct = Math.max(24, Math.round((st.count / max) * 100));
        return (
          <div key={st.label} className="flex items-center gap-3">
            <span className="w-24 text-right text-[11px] font-medium text-slate-600 truncate">
              {st.label}
            </span>
            <div className="flex-1 flex justify-center">
              <div
                className="h-8 rounded flex items-center justify-center text-[11px] font-semibold text-white transition-all shadow-xs"
                style={{
                  width: `${Math.max(22, pct - idx * 8)}%`,
                  backgroundColor: st.color,
                }}
              >
                {st.valueLabel}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const GaugeDialChart: React.FC<{
  title: string;
  valueLabel: string;
  ratio: number; // 0..1
  subtitle: string;
  benchmark: string;
  goodHigh?: boolean;
}> = ({ title, valueLabel, ratio, subtitle, benchmark, goodHigh = true }) => {
  const clamped = Math.max(0.05, Math.min(0.95, ratio));
  const angle = -Math.PI + clamped * Math.PI;
  const cx = 80;
  const cy = 74;
  const r = 52;
  const nx = cx + (r - 8) * Math.cos(angle);
  const ny = cy + (r - 8) * Math.sin(angle);

  return (
    <div className="bg-white border border-slate-200/90 rounded-lg p-3.5 flex flex-col items-center text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <h4 className="text-xs font-semibold text-teal-700 mb-1 truncate max-w-full">
        {title}
      </h4>
      <svg width={160} height={86} viewBox="0 0 160 86">
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx - r * 0.5} ${
            cy - r * 0.866
          }`}
          fill="none"
          stroke={goodHigh ? '#FFA8A8' : '#8CE99A'}
          strokeWidth={12}
        />
        <path
          d={`M ${cx - r * 0.5} ${cy - r * 0.866} A ${r} ${r} 0 0 1 ${
            cx + r * 0.5
          } ${cy - r * 0.866}`}
          fill="none"
          stroke="#FFE066"
          strokeWidth={12}
        />
        <path
          d={`M ${cx + r * 0.5} ${cy - r * 0.866} A ${r} ${r} 0 0 1 ${
            cx + r
          } ${cy}`}
          fill="none"
          stroke={goodHigh ? '#8CE99A' : '#FFA8A8'}
          strokeWidth={12}
        />
        <line
          x1={cx}
          y1={cy}
          x2={nx}
          y2={ny}
          stroke="#334155"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r={4} fill="#334155" />
      </svg>
      <p className="text-sm font-bold text-slate-800 -mt-1 tabular-nums">
        {valueLabel}
      </p>
      <p className="text-[10px] text-slate-500 mt-1 line-clamp-2 min-h-[28px]">
        {subtitle}
      </p>
      <p className="text-[10px] font-semibold text-teal-700 mt-1 pt-1 border-t border-slate-100 w-full">
        {benchmark}
      </p>
    </div>
  );
};

export interface TableCol {
  key: string;
  label: string;
  align?: 'left' | 'right';
}

export const LeaderboardTable: React.FC<{
  title: string;
  columns: TableCol[];
  rows: Record<string, string | number>[];
  barKey?: string;
  onRowClick?: (row: Record<string, string | number>) => void;
}> = ({ title, columns, rows, barKey, onRowClick }) => {
  const maxBar = barKey
    ? Math.max(
        1,
        ...rows.map((r) => {
          const raw = r[barKey];
          if (typeof raw === 'number') return raw;
          const num = parseFloat(String(raw).replace(/[^0-9.-]/g, ''));
          return Number.isFinite(num) ? num : 0;
        })
      )
    : 1;

  return (
    <ChartCard title={title}>
      <div className="overflow-x-auto max-h-64 overflow-y-auto">
        <table className="w-full text-left text-[11px]">
          <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-600">
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={`py-1.5 px-2 font-semibold ${
                    c.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="py-6 text-center text-slate-400"
                >
                  Chưa có chứng từ phát sinh trong kỳ lọc
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => {
                const rawBar = barKey ? r[barKey] : 0;
                const barNum =
                  typeof rawBar === 'number'
                    ? rawBar
                    : parseFloat(String(rawBar).replace(/[^0-9.-]/g, '')) || 0;
                const pct = barKey ? Math.min(100, (barNum / maxBar) * 100) : 0;

                return (
                  <tr
                    key={idx}
                    onClick={onRowClick ? () => onRowClick(r) : undefined}
                    title={onRowClick ? 'Nhấp để mở chứng từ liên kết' : undefined}
                    className={`hover:bg-slate-50/80 ${
                      onRowClick ? 'cursor-pointer hover:bg-teal-50/50' : ''
                    }`}
                  >
                    {columns.map((c, cIdx) => (
                      <td
                        key={c.key}
                        className={`py-1.5 px-2 relative ${
                          c.align === 'right'
                            ? 'text-right font-mono tabular-nums text-slate-700'
                            : onRowClick && cIdx === 0
                            ? 'text-teal-800 font-medium'
                            : 'text-slate-700'
                        }`}
                      >
                        {cIdx === 0 && barKey && pct > 0 && (
                          <span
                            className="absolute inset-y-0.5 left-1 bg-sky-100/80 rounded-xs z-0"
                            style={{ width: `${pct}%` }}
                          />
                        )}
                        <span className="relative z-10">{r[c.key]}</span>
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
};
