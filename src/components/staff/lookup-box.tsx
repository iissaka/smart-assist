"use client";
import jsQR from "jsqr";
import { Camera, ImageUp, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Field, Notice } from "@/components/ui";
import { api, messageOf } from "@/lib/api";

function decode(source: CanvasImageSource, width: number, height: number): string | null {
  const scale = Math.min(1, 1000 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !canvas.width) return null;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data ?? null;
}

/** Retrouve un dossier par référence, caméra ou image du QR code. Les images restent dans le navigateur. */
export function LookupBox({ compact = false, missing = false }: { compact?: boolean; missing?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(missing ? "Aucun dossier accessible avec ce QR code dans votre point de service." : null);
  const video = useRef<HTMLVideoElement>(null);

  const find = useCallback(async (raw: string) => {
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>("/api/staff/lookup", { value: raw });
      router.push(`/agent/dossiers/${id}`);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }, [router]);

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const stop = () => { stopped = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped || !video.current) return stop();
        video.current.srcObject = stream;
        await video.current.play();
        timer = setInterval(() => {
          const v = video.current;
          const found = v && v.videoWidth ? decode(v, v.videoWidth, v.videoHeight) : null;
          if (found) { stop(); setScanning(false); void find(found); }
        }, 250);
      } catch {
        if (!stopped) { setScanning(false); setError("Caméra indisponible. Saisissez la référence ou choisissez une image."); }
      }
    })();
    return stop;
  }, [scanning, find]);

  const fromFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const found = decode(bitmap, bitmap.width, bitmap.height);
      if (found) return void find(found);
      setError("Aucun QR code lisible sur cette image.");
    } catch {
      setError("Cette image ne peut pas être lue.");
    }
  };

  return (
    <div className="mt-2 space-y-3">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void find(value); }}>
        <Field label="Référence du dossier" htmlFor="ref" {...(compact ? {} : { hint: "Exemple : ASA-7K3M-9QXD" })}>
          <div className="flex gap-2">
            <input id="ref" required minLength={4} maxLength={30} autoComplete="off" spellCheck={false} className="field num uppercase" value={value} onChange={(e) => setValue(e.target.value)} />
            <button className="btn btn-primary shrink-0" disabled={busy}><Search aria-hidden className="size-4" />Ouvrir</button>
          </div>
        </Field>
      </form>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => { setError(null); setScanning((s) => !s); }}>
          {scanning ? <><X aria-hidden className="size-4" />Arrêter</> : <><Camera aria-hidden className="size-4" />Scanner le QR code</>}
        </button>
        <label className="btn btn-line cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-work">
          <ImageUp aria-hidden className="size-4" />Image du QR code
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void fromFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      {scanning && <video ref={video} muted playsInline aria-label="Aperçu de la caméra" className="aspect-square w-full max-w-sm rounded-card bg-ink object-cover" />}
      {error && <Notice tone="error" role="alert">{error}</Notice>}
    </div>
  );
}
