"use client";
import { useEffect, useRef, useState } from "react";
import { labelEvery } from "./chart-ticks";

export interface Column { key: string; label: string; short: string; value: number; detail?: string }
const H = 200, BASE = 170, TOP = 14, LEFT = 30, RIGHT = 8;

/**
 * Colonnes d'une seule série, à la couleur de l'entreprise : on lit un volume dans le temps.
 * Survol ou focus : la valeur exacte. Le tableau « Voir les valeurs » donne les mêmes chiffres sans le dessin.
 */
export function ColumnChart({ items, label, unit, every = 1 }: { items: Column[]; label: string; unit: [string, string]; /** une étiquette d'axe toutes les n colonnes */ every?: number }) {
  const [at, setAt] = useState<number | null>(null);
  // Une unité du dessin = un pixel : le texte garde sa taille, sur téléphone comme sur ordinateur.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setW(Math.max(260, Math.round(el.clientWidth)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const peak = Math.max(2, ...items.map((i) => i.value));
  const top = peak <= 4 ? 4 : Math.ceil(peak / 4) * 4;
  const step = (W - LEFT - RIGHT) / Math.max(1, items.length), bar = Math.max(4, Math.min(28, step - 2));
  const gap = labelEvery(every, step);
  const y = (n: number) => BASE - (n / top) * (BASE - TOP);
  const word = (n: number) => `${n.toLocaleString("fr-FR")} ${n > 1 ? unit[1] : unit[0]}`;
  const shown = at === null ? null : items[at]!;
  return (
    <div>
      <div ref={box} className="position-relative" onMouseLeave={() => setAt(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-100 d-block" role="img" aria-label={label}>
          {[0, top / 2, top].map((n) => (
            <g key={n}><path d={`M${LEFT} ${y(n)}H${W - RIGHT}`} stroke="#e7ebf0" /><text x={LEFT - 8} y={y(n) + 4} textAnchor="end" fontSize="12" fill="#5b6b7d">{n}</text></g>
          ))}
          {items.map((d, i) => {
            const x = LEFT + i * step + (step - bar) / 2, h = BASE - y(d.value);
            return (
              <g key={d.key} opacity={at === null || at === i ? 1 : 0.4}>
                {d.value > 0 && <g fill="var(--color-brand)"><rect x={x} y={BASE - h} width={bar} height={h} rx={Math.min(4, h / 2)} /><rect x={x} y={BASE - Math.min(4, h / 2)} width={bar} height={Math.min(4, h / 2)} /></g>}
                {(items.length - 1 - i) % gap === 0 && <text x={i === items.length - 1 ? x + bar : x + bar / 2} y={H - 8} textAnchor={i === items.length - 1 ? "end" : "middle"} fontSize="12" fill="#5b6b7d">{d.short}</text>}
                <rect x={LEFT + i * step} y="0" width={step} height={BASE} fill="transparent" tabIndex={0} aria-label={`${d.label} : ${word(d.value)}`}
                  onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} style={{ outline: "none" }} />
              </g>
            );
          })}
          <path d={`M${LEFT} ${BASE}H${W - RIGHT}`} stroke="#c3cbd5" />
        </svg>
        {shown && (
          <div className="position-absolute top-0 z-3 rounded-3 bg-dark text-white px-3 py-2 small pe-none" style={{ left: `${((LEFT + (at! + 0.5) * step) / W) * 100}%`, transform: `translateX(${at! > items.length / 2 ? "-108%" : "8%"})`, whiteSpace: "nowrap" }}>
            <div className="fw-semibold">{shown.label}</div><div>{word(shown.value)}</div>{shown.detail && <div className="opacity-75">{shown.detail}</div>}
          </div>
        )}
      </div>
      <details className="mt-2">
        <summary className="small fw-semibold" style={{ cursor: "pointer" }}>Voir les valeurs</summary>
        <div className="table-responsive mt-2"><table className="table table-sm mb-0">
          <thead><tr><th scope="col">Période</th><th scope="col" className="text-end">{unit[1].charAt(0).toUpperCase() + unit[1].slice(1)}</th>{items.some((i) => i.detail) && <th scope="col">Détail</th>}</tr></thead>
          <tbody>{items.map((d) => <tr key={d.key}><th scope="row" className="fw-normal">{d.label}</th><td className="text-end">{d.value.toLocaleString("fr-FR")}</td>{items.some((i) => i.detail) && <td>{d.detail ?? ""}</td>}</tr>)}</tbody>
        </table></div>
      </details>
    </div>
  );
}
