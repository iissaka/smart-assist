import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-20">
      <h1 className="text-[28px] font-bold leading-tight">Cette page n&apos;est pas accessible</h1>
      <p className="mt-2 text-muted">Elle n&apos;existe pas ou vous n&apos;y avez pas accès.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/" className="btn btn-primary">Retour à l&apos;accueil</Link>
      </div>
    </main>
  );
}
