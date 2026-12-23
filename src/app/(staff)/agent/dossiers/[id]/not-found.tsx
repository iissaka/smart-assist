import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-xl py-10">
      <h1 className="text-[28px] font-bold leading-tight">Dossier non accessible</h1>
      <p className="mt-2 text-muted">Il n&apos;existe pas, il a expiré, le client a retiré son accord, ou il est destiné à un autre point de service.</p>
      <Link href="/agent/dossiers" className="btn btn-primary mt-5">Retour aux dossiers</Link>
    </div>
  );
}
