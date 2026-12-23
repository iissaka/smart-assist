"use client";
import { Check, MessageCircleQuestion, X } from "lucide-react";
import { useState } from "react";
import { Empty } from "./shell";
import { Note, useAct } from "./use-act";

/** Questions restées sans réponse : l'équipe répond une fois, le chat retient la réponse. */
export function QuestionsView({ questions }: { questions: { text: string; times: number }[] }) {
  const { busy, note, act } = useAct();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  if (!questions.length) return <><Note note={note} /><Empty icon={MessageCircleQuestion} title="Aucune question en attente" text="Quand le chat ne trouve pas une réponse, la question apparaît ici." /></>;
  return (
    <>
      <Note note={note} />
      <div className="d-flex flex-column gap-3">
        {questions.map((q, i) => (
          <form key={q.text} data-testid="question" className="card" onSubmit={(e) => { e.preventDefault(); void act(q.text, { type: "answer", question: q.text, answer: answers[q.text] ?? "" }, () => "Réponse enregistrée : le chat la donnera désormais."); }}>
            <div className="card-body">
              <div className="d-flex gap-2 align-items-start mb-2">
                <p className="fw-semibold mb-0 me-auto">« {q.text} »</p>
                <span className="badge bg-secondary-subtle text-secondary-emphasis text-nowrap">{q.times} fois</span>
              </div>
              <label htmlFor={`r${i}`} className="form-label small text-body-secondary">Votre réponse</label>
              <textarea id={`r${i}`} className="form-control" rows={2} maxLength={2000} required minLength={2} value={answers[q.text] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.text]: e.target.value })} />
              <div className="d-flex flex-wrap gap-2 mt-3">
                <button className="btn btn-primary btn-sm" disabled={!!busy}><Check aria-hidden size={16} />Répondre</button>
                <button type="button" className="btn btn-white btn-sm" disabled={!!busy} onClick={() => void act(q.text, { type: "dismiss", question: q.text }, () => "Question écartée.")}><X aria-hidden size={16} />Écarter</button>
              </div>
            </div>
          </form>
        ))}
      </div>
    </>
  );
}
