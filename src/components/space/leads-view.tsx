"use client";
import { Check, Phone, PhoneCall, RotateCcw } from "lucide-react";
import { dateTime } from "@/lib/format";
import type { Lead } from "@/server/space/leads";
import { Empty } from "./shell";
import { Note, useAct } from "./use-act";

/** Clients qui ont demandé à être rappelés depuis le chat. */
export function LeadsView({ leads }: { leads: Lead[] }) {
  const { busy, note, act } = useAct();
  if (!leads.length) return <><Note note={note} /><Empty icon={PhoneCall} title="Aucune demande de rappel" text="Quand le chat n'a pas la réponse, le client peut laisser son numéro. Sa demande arrive ici." /></>;
  return (
    <>
      <Note note={note} />
      <div className="card">
        <ul className="list-group list-group-flush">
          {leads.map((l) => (
            <li key={l.id} data-testid="lead" className="list-group-item py-3">
              <div className="d-flex flex-wrap gap-3 align-items-start">
                <div className="min-w-0 me-auto">
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <span className="fw-semibold">{l.name}</span>
                    <span className={`badge rounded-pill ${l.status === "new" ? "text-bg-warning" : "bg-success-subtle text-success-emphasis"}`}>{l.status === "new" ? "À rappeler" : "Traitée"}</span>
                  </div>
                  <a href={`tel:${l.phone.replace(/[^\d+]/g, "")}`} className="d-inline-flex align-items-center gap-1 fw-semibold mt-1"><Phone aria-hidden size={15} />{l.phone}</a>
                  {l.question && <p className="mb-0 mt-1 text-body-secondary">Question : « {l.question} »</p>}
                  <div className="small text-body-secondary mt-1">Demandé le {dateTime(l.createdAt)}. Effacé 30 jours après.</div>
                </div>
                {l.status === "new"
                  ? <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => void act(l.id, { type: "lead", id: l.id, done: true }, () => `Demande de ${l.name} marquée traitée.`)}><Check aria-hidden size={16} />Marquer traitée</button>
                  : <button type="button" className="btn btn-white btn-sm" disabled={!!busy} onClick={() => void act(l.id, { type: "lead", id: l.id, done: false }, () => `Demande de ${l.name} remise à rappeler.`)}><RotateCcw aria-hidden size={16} />Rouvrir</button>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
