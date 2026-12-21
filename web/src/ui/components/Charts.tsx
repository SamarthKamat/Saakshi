// Small, accessible charts for the measured results. Emphasis form: Saakshi in the jade accent, the
// comparison in a neutral grey, value labels on every bar (the grey/jade pair is legible to colour-
// blind readers but low contrast, so the numbers are always visible), a per-bar tooltip on hover and
// keyboard focus, and a table view of the same numbers. One axis per chart, always 0 to max.
import { useId, useState, type ReactNode } from 'react';
import { useRise } from '../motion';

export const SERIES = {
  saakshi: { label: 'Saakshi', color: '#17795e' },
  form: { label: 'Digital form', color: '#8f9c95' },
} as const;
export type SeriesKey = keyof typeof SERIES;

export interface BarGroup {
  label: string;
  /** one value per series, in the chart's unit */
  values: Partial<Record<SeriesKey, number>>;
  /** extra words for the tooltip, per series, such as "111 of 119 values" */
  detail?: Partial<Record<SeriesKey, string>>;
}

function Legend({ series }: { series: SeriesKey[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="sk-legend" aria-label="Legend">
      {series.map((k) => (
        <li key={k}><span className="sk-legend-key" style={{ background: SERIES[k].color }} aria-hidden="true" />{SERIES[k].label}</li>
      ))}
    </ul>
  );
}

export function ChartFrame({ title, note, series, table, children, onToggle, showTable }: {
  title: string; note?: ReactNode; series: SeriesKey[]; table: ReactNode; children: ReactNode; onToggle(): void; showTable: boolean;
}) {
  return (
    <figure className="sk-chart">
      <div className="sk-chart-head">
        <figcaption className="sk-chart-title">{title}</figcaption>
        <Legend series={series} />
        <button type="button" className="sk-tool" data-size="sm" data-variant="quiet" aria-pressed={showTable} onClick={onToggle}>
          {showTable ? 'Show as chart' : 'Show as table'}
        </button>
      </div>
      {showTable ? table : children}
      {note ? <p className="sk-chart-note">{note}</p> : null}
    </figure>
  );
}

const share = (v: number, max: number) => Math.max(0, Math.min(1, v / max)) * 100;
const fmt = (v: number, unit: string) => (unit === '%' ? `${Number.isInteger(v) ? v : v.toFixed(1)}%` : `${v}${unit ? ' ' + unit : ''}`);

/** Horizontal grouped bars: one group per measure, one bar per series. */
export function CompareBars({ title, groups, series = ['saakshi', 'form'], unit = '%', max = 100, ticks = [0, 25, 50, 75, 100], note }: {
  title: string; groups: BarGroup[]; series?: SeriesKey[]; unit?: string; max?: number; ticks?: number[]; note?: ReactNode;
}) {
  const [table, setTable] = useState(false);
  const [tip, setTip] = useState<string | null>(null);
  const id = useId();
  const barsRef = useRise<HTMLDivElement>(0.25);
  const tableView = (
    <div className="sk-chart-tablewrap">
      <table className="sk-table">
        <caption className="sk-visually-hidden">{title}</caption>
        <thead><tr><th scope="col">Measure</th>{series.map((k) => <th scope="col" key={k} className="sk-num">{SERIES[k].label}</th>)}</tr></thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.label}><th scope="row" style={{ fontWeight: 500, color: 'var(--sk-ink)' }}>{g.label}</th>{series.map((k) => <td key={k} className="sk-num">{g.values[k] === undefined ? 'n/a' : fmt(g.values[k]!, unit)}{g.detail?.[k] ? <span className="sk-muted" style={{ display: 'block', fontSize: 12 }}>{g.detail[k]}</span> : null}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <ChartFrame title={title} note={note} series={series} table={tableView} showTable={table} onToggle={() => setTable((t) => !t)}>
      <div className="sk-bars" role="group" aria-label={title} ref={barsRef}>
        {groups.map((g, gi) => (
          <div className="sk-bargroup" key={g.label}>
            <div className="sk-bargroup-label" id={`${id}-g${gi}`}>{g.label}</div>
            <div className="sk-bargroup-bars">
              <div className="sk-grid" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ left: `${(t / max) * 100}%` }} />)}</div>
              {series.map((k) => {
                const v = g.values[k];
                if (v === undefined) return null;
                const key = `${gi}-${k}`;
                const label = `${SERIES[k].label}, ${g.label}: ${fmt(v, unit)}${g.detail?.[k] ? `, ${g.detail[k]}` : ''}`;
                return (
                  <div className="sk-barrow" key={k} tabIndex={0} aria-label={label}
                    onMouseEnter={() => setTip(key)} onMouseLeave={() => setTip((t) => (t === key ? null : t))}
                    onFocus={() => setTip(key)} onBlur={() => setTip((t) => (t === key ? null : t))}>
                    <span className="sk-bar" style={{ width: `${share(v, max)}%`, background: SERIES[k].color }} data-zero={v === 0 || undefined} />
                    <span className="sk-barval" style={{ left: `calc(${share(v, max)}% + ${v === 0 ? 10 : 8}px)` }}>{fmt(v, unit)}</span>
                    {tip === key ? (
                      <span className="sk-tip" role="presentation" style={share(v, max) < 55 ? { left: `calc(${share(v, max)}% + 62px)` } : { right: `calc(${100 - share(v, max)}% + 8px)` }}>
                        <span className="sk-tip-key" style={{ background: SERIES[k].color }} />
                        <b>{SERIES[k].label}</b> {g.label.toLowerCase()} {fmt(v, unit)}{g.detail?.[k] ? <span className="sk-tip-sub">{g.detail[k]}</span> : null}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <div className="sk-axis" aria-hidden="true">
          <span />
          <div className="sk-axis-ticks">{ticks.map((t) => <span key={t} style={{ left: `${(t / max) * 100}%` }}>{fmt(t, unit)}</span>)}</div>
        </div>
      </div>
    </ChartFrame>
  );
}

/** One row per condition: a single-series meter (share correct) and the counts beside it. */
export function MeterRows({ title, rows, total, columns, note }: {
  title: string;
  rows: { label: string; value: number; cells: (string | number)[]; strong?: number }[];
  total: number;
  columns: string[];
  note?: ReactNode;
}) {
  const [table, setTable] = useState(false);
  const metersRef = useRise<HTMLDivElement>(0.25);
  const tableView = (
    <div className="sk-chart-tablewrap">
      <table className="sk-table">
        <caption className="sk-visually-hidden">{title}</caption>
        <thead><tr><th scope="col">Condition</th>{columns.map((c) => <th scope="col" key={c} className="sk-num">{c}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label}><th scope="row" style={{ fontWeight: 500, color: 'var(--sk-ink)' }}>{r.label}</th>{r.cells.map((c, i) => <td key={i} className="sk-num">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
  return (
    <ChartFrame title={title} note={note} series={['saakshi']} table={tableView} showTable={table} onToggle={() => setTable((t) => !t)}>
      <div className="sk-meters" role="table" aria-label={title} ref={metersRef}>
        <div className="sk-meters-row sk-meters-head" role="row">
          <span role="columnheader">Condition</span>
          <span role="columnheader">{columns[0]} of {total}</span>
          {columns.slice(1).map((c) => <span role="columnheader" key={c} className="sk-num">{c}</span>)}
        </div>
        {rows.map((r) => (
          <div className="sk-meters-row" role="row" key={r.label}>
            <span role="rowheader" className="sk-meters-label">{r.label}</span>
            <span role="cell" className="sk-meters-bar" aria-label={`${columns[0]}: ${r.value} of ${total}`}>
              <span className="sk-meters-track"><span style={{ width: `${(r.value / total) * 100}%` }} /></span>
              <span className="sk-barval">{r.value}</span>
            </span>
            {r.cells.slice(1).map((c, i) => <span role="cell" key={i} className="sk-num" data-strong={r.strong === i + 1 || undefined}>{c}</span>)}
          </div>
        ))}
      </div>
    </ChartFrame>
  );
}

/** A big figure with its comparison underneath. Proportional numerals for display sizes. */
export function HeroFigure({ value, of, label, compare }: { value: ReactNode; of?: number | string; label: string; compare?: ReactNode }) {
  return (
    <div className="sk-hero-fig">
      <div className="sk-hero-num"><span>{value}</span>{of !== undefined ? <span className="sk-hero-of">/{of}</span> : null}</div>
      <div className="sk-hero-label">{label}</div>
      {compare ? <div className="sk-hero-compare">{compare}</div> : null}
    </div>
  );
}
