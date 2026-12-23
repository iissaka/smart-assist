"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, messageOf } from "@/lib/api";

/** Une action de l'espace : appel à /api/espace, message de résultat, page relue. */
export function useAct(path = "/api/espace") {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const act = async <T,>(what: string, command: object, done: (r: T) => string | null): Promise<T | null> => {
    setBusy(what);
    setNote(null);
    try {
      const r = await api<T>(path, command);
      const text = done(r);
      if (text) setNote({ ok: true, text });
      router.refresh();
      return r;
    } catch (e) {
      setNote({ ok: false, text: messageOf(e) });
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { busy, note, setNote, act };
}

export function Note({ note }: { note: { ok: boolean; text: string } | null }) {
  if (!note) return null;
  return <div role={note.ok ? "status" : "alert"} className={`alert ${note.ok ? "alert-success" : "alert-danger"} py-2`}>{note.text}</div>;
}
