"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-20">
      <h1 className="text-[28px] font-bold leading-tight">La page n&apos;a pas pu s&apos;afficher</h1>
      <p className="mt-2 text-muted">Le problème vient de notre côté. Vos données enregistrées ne sont pas perdues.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-5">Réessayer</button>
    </main>
  );
}
