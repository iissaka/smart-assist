"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Notice } from "@/components/ui";
import { api, messageOf } from "@/lib/api";

export function MaintenancePanel({ demo, expiry, retention, conversations }: { demo: boolean; expiry: number; retention: number; conversations: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (task: "retention" | "reset-demo") => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const r = await api<{ expired: number; scrubbedCases: number; erasedConversations: number }>("/api/admin/maintenance", { task });
      if (task === "reset-demo") {
        router.replace("/connexion");
        router.refresh();
        return;
      }
      setDone(`Purge terminée. Dossiers expirés : ${r.expired}, contenus effacés : ${r.scrubbedCases}, conversations effacées : ${r.erasedConversations}.`);
    } catch (e) { setError(messageOf(e)); }
    setBusy(false);
    setConfirm(false);
  };
  return (
    <div className="mt-2 space-y-4">
      <p>Un dossier non traité expire après {expiry} jours. Son contenu est effacé {retention} jours après la clôture, et les conversations après {conversations} jours d&apos;inactivité.</p>
      <button type="button" className="btn btn-line" disabled={busy} onClick={() => void run("retention")}>Lancer la purge maintenant</button>
      {demo && (
        <div className="border-t border-line pt-4">
          <p>Réinitialiser efface tous vos essais, y compris les points et documents ajoutés, et recrée le jeu fictif. Vous devrez vous reconnecter.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {confirm ? <><button type="button" autoFocus className="btn btn-primary" disabled={busy} onClick={() => void run("reset-demo")}>{busy ? "Réinitialisation…" : "Confirmer la réinitialisation"}</button><button type="button" className="btn btn-line" disabled={busy} onClick={() => setConfirm(false)}>Annuler</button></>
              : <button type="button" className="btn btn-line" disabled={busy} onClick={() => setConfirm(true)}>Réinitialiser la démonstration</button>}
          </div>
        </div>
      )}
      {done && <Notice tone="ok" role="status">{done}</Notice>}
      {error && <Notice tone="error" role="alert">{error}</Notice>}
    </div>
  );
}
