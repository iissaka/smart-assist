"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, Notice } from "@/components/ui";
import { api, messageOf } from "@/lib/api";

interface Demo { password: string; users: { email: string; name: string; note: string }[] }

export function LoginForm({ next, demo }: { next: string | null; demo: Demo | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = async (mail: string, pass: string) => {
    setBusy(true);
    setError(null);
    try {
      const { home } = await api<{ home: string }>("/api/auth/login", { email: mail, password: pass });
      router.replace(next ?? home);
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <div className={`mt-6 grid items-start gap-5 ${demo ? "md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" : ""}`}>
      <form className="card space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); void login(email, password); }}>
        <Field label="Adresse e-mail" htmlFor="email"><input id="email" type="email" required autoComplete="username" className="field" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Mot de passe" htmlFor="motdepasse"><input id="motdepasse" type="password" required autoComplete="current-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <Notice tone="error" role="alert">{error}</Notice>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
      </form>
      {demo && (
        <section aria-labelledby="comptes" className="card p-5">
          <h2 id="comptes" className="text-lg font-bold">Comptes de démonstration</h2>
          <p className="text-[15px] text-muted">Utilisateurs fictifs. Mot de passe commun : <code className="whitespace-nowrap font-semibold text-ink">{demo.password}</code></p>
          <ul className="mt-3 divide-y divide-line">
            {demo.users.map((u) => (
              <li key={u.email} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0"><span className="block font-semibold">{u.name.replace(" (fictif)", "")}</span><span className="block text-sm text-muted">{u.note}</span></span>
                <button type="button" disabled={busy} className="btn btn-soft shrink-0" aria-label={`Entrer en tant que ${u.name}`} onClick={() => void login(u.email, demo.password)}>Entrer</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
