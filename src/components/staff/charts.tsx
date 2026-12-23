"use client";
import { useState } from "react";
import { shortDay } from "@/lib/format";

/** Barres horizontales, une seule teinte : on compare des volumes, pas des identités. */
export function BarList({ items, caption }: { items: { label: string; n: number }[]; caption: string }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  const total = items.reduce((s, i) => s + i.n, 0);
  if (!items.length) return <p className="text-muted">Aucun dossier sur la période.</p>;
  return (
    <table className="w-full text-[15px]">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {items.map((i) => (
          <tr key={i.label} title={`${i.label} : ${i.n} sur ${total} (${Math.round((i.n / total) * 100)} %)`}>
            <th scope="row" className="w-[42%] py-1.5 pr-3 text-left font-normal">{i.label}</th>
            <td className="py-1.5">
              <span className="flex items-center gap-2">
                <span aria-hidden className="h-4 rounded-r-md bg-brand" style={{ width: `calc((100% - 2.5rem) * ${i.n / max})` }} />
                <span className="num font-semibold">{i.n}</span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const RING = ["#a3030d", "#e10512", "#f2626a", "#f9a5a9", "#8d8083", "#cfc4c6"];

/** Répartition en anneau : du rouge le plus foncé au plus clair, dans l'ordre de la légende qui porte les valeurs. */
export function Donut({ items, caption }: { items: { label: string; n: number }[]; caption: string }) {
  const [at, setAt] = useState<number | null>(null);
  const total = items.reduce((s, i) => s + i.n, 0);
  if (!total) return <p className="text-muted">Aucun dossier sur la période.</p>;
  const R = 40, C = 2 * Math.PI * R, gap = items.length > 1 ? 1.6 : 0;
  const before = (k: number) => items.slice(0, k).reduce((s, i) => s + i.n, 0);
  const shown = at === null ? null : items[at]!;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4" onMouseLeave={() => setAt(null)}>
      <div className="relative mx-auto size-40 shrink-0">
        <svg viewBox="0 0 100 100" aria-hidden className="-rotate-90">
          {items.map((i, k) => <circle key={i.label} cx="50" cy="50" r={R} fill="none" stroke={RING[k % RING.length]} strokeWidth="19" opacity={at === null || at === k ? 1 : 0.35}
            strokeDasharray={`${Math.max(0.5, (i.n / total) * C - gap)} ${C}`} strokeDashoffset={-(before(k) / total) * C} onMouseEnter={() => setAt(k)} />)}
        </svg>
        <div className="num pointer-events-none absolute inset-0 grid place-content-center text-center leading-tight"><b className="text-2xl">{shown ? shown.n : total}</b><span className="text-[13px] text-muted">dossier{(shown ? shown.n : total) > 1 && "s"}</span></div>
      </div>
      <table className="num min-w-48 flex-1 text-[15px]">
        <caption className="sr-only">{caption}</caption>
        <tbody>{items.map((i, k) => (
          <tr key={i.label} onMouseEnter={() => setAt(k)} className={at === k ? "bg-canvas" : ""}>
            <th scope="row" className="py-1 pr-2 text-left font-normal"><span className="flex items-center gap-2"><span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: RING[k % RING.length] }} />{i.label}</span></th>
            <td className="py-1 text-right font-bold">{Math.round((i.n / total) * 100)} %</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}

const SERIES = [["prepared", "Dossier préparé", "#e10512"], ["walkIn", "Sans dossier", "#257de0"]] as const;
const W = 520, H = 190, BASE = 160, TOP = 12, LEFT = 26;

/** Volume quotidien empilé. Le tableau associé donne les mêmes valeurs sans la couleur. */
export function DailyChart({ days }: { days: { day: string; prepared: number; walkIn: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const peak = Math.max(4, ...days.map((d) => d.prepared + d.walkIn));
  const top = Math.ceil(peak / 2) * 2;
  const step = (W - LEFT) / Math.max(1, days.length);
  const bar = Math.min(24, step * 0.6);
  const y = (n: number) => BASE - (n / top) * (BASE - TOP);
  const hover = at === null ? null : days[at];
  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-x-5 text-sm">
        {SERIES.map(([k, label, color]) => <li key={k} className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm" style={{ background: color }} />{label}</li>)}
      </ul>
      <div className="relative" onMouseLeave={() => setAt(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Nombre de dossiers reçus par jour">
          {[0, top / 2, top].map((n) => (
            <g key={n}><path d={`M${LEFT} ${y(n)}H${W}`} stroke="var(--color-line)" /><text x={LEFT - 6} y={y(n) + 4} textAnchor="end" fontSize="12" fill="var(--color-muted)">{n}</text></g>
          ))}
          {days.map((d, i) => {
            const x = LEFT + i * step + (step - bar) / 2;
            const total = d.prepared + d.walkIn;
            return (
              <g key={d.day} opacity={at === null || at === i ? 1 : 0.45}>
                {d.prepared > 0 && <rect x={x} y={y(d.prepared)} width={bar} height={BASE - y(d.prepared)} rx={d.walkIn ? 0 : 3} fill={SERIES[0][2]} />}
                {d.walkIn > 0 && <rect x={x} y={y(total)} width={bar} height={Math.max(1, y(d.prepared) - y(total) - (d.prepared ? 2 : 0))} rx="3" fill={SERIES[1][2]} />}
                {i % 2 === (days.length - 1) % 2 && <text x={x + bar / 2} y={H - 10} textAnchor="middle" fontSize="12" fill="var(--color-muted)">{shortDay(d.day)}</text>}
                <rect x={LEFT + i * step} y="0" width={step} height={H} fill="transparent" onMouseEnter={() => setAt(i)} />
              </g>
            );
          })}
        </svg>
        {hover && (
          <div className="num pointer-events-none absolute top-0 z-10 rounded-ctl bg-ink px-3 py-2 text-sm text-white" style={{ left: `${((LEFT + (at! + 0.5) * step) / W) * 100}%`, transform: `translateX(${at! > days.length / 2 ? "-110%" : "10%"})` }}>
            <p className="font-semibold">{shortDay(hover.day)}</p><p>Préparés : {hover.prepared}</p><p>Sans dossier : {hover.walkIn}</p>
          </div>
        )}
      </div>
      <details className="mt-1 text-[15px]">
        <summary className="w-fit font-semibold underline decoration-line-strong underline-offset-4">Voir les valeurs</summary>
        <table className="num mt-2 text-left"><thead className="text-sm text-muted"><tr><th className="pr-6">Jour</th><th className="pr-6">Préparés</th><th>Sans dossier</th></tr></thead>
          <tbody>{days.map((d) => <tr key={d.day}><th scope="row" className="pr-6 font-normal">{shortDay(d.day)}</th><td>{d.prepared}</td><td>{d.walkIn}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}
