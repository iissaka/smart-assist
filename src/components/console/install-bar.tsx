"use client";
import { ArrowLeft, ArrowRight, Check, Flag } from "lucide-react";
import { INSTALL } from "./install-steps";
import type { View } from "./views";

/** Barre de l'installation guidée : où on en est, et on avance, recule ou passe. */
export function InstallBar({ view, done, go, finish }: { view: View; done: boolean[]; go: (v: View) => void; finish: () => void }) {
  const i = INSTALL.findIndex((s) => s.view === view);
  if (i < 0) return null;
  const last = i === INSTALL.length - 1;
  return (
    <div className="card mb-4 install-bar">
      <div className="card-body py-3">
        <nav aria-label="Installation">
          <ol className="list-unstyled d-flex flex-wrap gap-2 mb-3">
            {INSTALL.map((s, k) => (
              <li key={s.view}>
                <button type="button" onClick={() => go(s.view)} aria-current={k === i ? "step" : undefined}
                  className={`btn btn-sm d-inline-flex align-items-center gap-2 ${k === i ? "btn-primary" : done[k] ? "btn-white text-success-emphasis" : "btn-white"}`}>
                  <span aria-hidden className={`step-dot is-sm ${done[k] ? "is-done" : ""}`}>{done[k] ? <Check size={12} strokeWidth={3} /> : k + 1}</span>
                  {s.label}<span className="visually-hidden">{done[k] ? " (fait)" : ""}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span className="small text-body-secondary me-auto">Étape {i + 1} sur {INSTALL.length} : {INSTALL[i]!.title.toLowerCase()}{done[i] ? " — fait" : ""}</span>
          {i > 0 && <button type="button" className="btn btn-white btn-sm" onClick={() => go(INSTALL[i - 1]!.view)}><ArrowLeft aria-hidden size={16} />Étape précédente</button>}
          {!last && !done[i] && <button type="button" className="btn btn-white btn-sm" onClick={() => go(INSTALL[i + 1]!.view)}>Passer</button>}
          {last
            ? <button type="button" className="btn btn-primary btn-sm" onClick={finish}><Flag aria-hidden size={16} />Terminer</button>
            : <button type="button" className={`btn btn-sm ${done[i] ? "btn-primary" : "btn-white"}`} onClick={() => go(INSTALL[i + 1]!.view)}>Étape suivante<ArrowRight aria-hidden size={16} /></button>}
        </div>
      </div>
    </div>
  );
}
