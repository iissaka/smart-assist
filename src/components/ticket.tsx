"use client";
import { Check, Copy, Navigation, Star } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useUi } from "@/i18n/provider";
import { api } from "@/lib/api";
import { date } from "@/lib/format";
import { addressOf, directionsUrl } from "@/lib/maps";
import type { ClientReceipt } from "@/server/cases/client";
import { Success } from "./art";
import { HoursLine } from "./hours";
import { Notice } from "./ui";

/** Reçu de visite : la référence et le QR code à présenter. Le dossier reste à l'agence. */
export function Receipt({ caseId, onDone }: { caseId: string; onDone: () => void }) {
  const { t, locale, errorText } = useUi();
  const [c, setC] = useState<ClientReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<"withdraw" | "erase" | null>(null);
  const load = useCallback(() => api<ClientReceipt>(`/api/cases/${caseId}`).then(setC, (e) => setError(errorText(e))), [caseId, errorText]);
  useEffect(() => { void load(); }, [load]);

  const act = async (data: { action: string; rating?: number; comment?: null }) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/cases/${caseId}`, data);
      if (data.action === "erase") return onDone();
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };
  if (!c) return <div className="mt-3">{error ? <Notice tone="error" role="alert">{error}</Notice> : <p className="text-muted">{t("loading")}</p>}</div>;
  const active = c.consentActive && !["closed", "cancelled", "expired"].includes(c.status);
  const copy = () => void navigator.clipboard?.writeText(c.reference).then(() => setCopied(true), () => {});

  return (
    <div className="mx-auto mt-4 max-w-[27rem] space-y-3">
      {active ? (
        <div className="ticket rise text-center">
          <div className="p-5">
            <Success className="mx-auto h-24" />
            <h2 className="mx-auto mt-2 max-w-[17ch] text-[26px] font-bold leading-tight">{t("sent_title")}</h2>
            <p className="mt-3">{t("sent_ref")}</p>
            <div className="mt-2 flex items-center justify-center gap-1 rounded-ctl bg-brand-tint py-1 pl-4 pr-1">
              <p className="whitespace-nowrap text-[23px] font-bold tracking-wide text-brand-dark" data-testid="reference">{c.reference}</p>
              <button type="button" onClick={copy} aria-label={copied ? t("copied") : t("copy")} title={copied ? t("copied") : t("copy")} className="grid size-11 shrink-0 place-items-center rounded-ctl text-brand-dark hover:bg-white/70">
                {copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
              </button>
            </div>
            <span role="status" className="sr-only">{copied && t("copied")}</span>
            <p className="mt-4 text-[15px] text-muted">{t("show_agent")}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG privé généré à la demande */}
            <img src={`/api/cases/${c.id}/qr`} alt={t("qr_alt")} width={192} height={192} className="mx-auto mt-1 size-48" />
          </div>
          <div className="ticket-tear" />
          <div className="space-y-3 p-5 text-left">
            {c.point && (
              <div>
                <p className="font-bold">{c.point.name}</p>
                <p className="text-[15px] text-muted">{addressOf(c.point)}</p>
                <div className="mt-1"><HoursLine hours={c.point.hours} locale={locale} /></div>
                <a href={directionsUrl(c.point)} target="_blank" rel="noreferrer" className="btn btn-line mt-3"><Navigation aria-hidden className="size-4" />{t("directions")}</a>
              </div>
            )}
            <p className="text-[15px] text-muted">{t("expires_on")} {date(c.expiresAt)}.</p>
          </div>
        </div>
      ) : <Notice tone="info">{c.status === "closed" ? t("visit_done") : c.status === "expired" ? t("visit_expired") : t("visit_withdrawn")}</Notice>}

      {c.status === "closed" && c.consentActive && (
        <section className="card p-5 text-center">
          <h2 className="font-bold">{c.rated ? t("feedback_thanks") : t("feedback_q")}</h2>
          {!c.rated && (
            <div className="mt-2 flex justify-center">
              {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" disabled={busy} aria-label={`${n} ${t("stars")}`} onClick={() => void act({ action: "feedback", rating: n, comment: null })} className="group grid size-12 place-items-center rounded-full text-brand hover:bg-brand-tint"><Star aria-hidden className="size-7 group-hover:fill-brand" /></button>)}
            </div>
          )}
        </section>
      )}
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={onDone}>{t("home")}</button>
      <details className="px-1 text-[15px]">
        <summary className="w-fit text-muted underline decoration-line-strong underline-offset-4">{t("data_title")}</summary>
        {(["withdraw", "erase"] as const).filter((k) => k === "erase" || active).map((k) => (
          <div key={k} className="mt-3">
            <p className="text-muted">{t(`${k}_note`)}</p>
            {confirm === k ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" autoFocus disabled={busy} className="btn btn-primary" onClick={() => void act({ action: k })}>{t("confirm")} : {t(k).toLowerCase()}</button>
                <button type="button" className="btn btn-line" onClick={() => setConfirm(null)}>{t("cancel")}</button>
              </div>
            ) : <button type="button" className="btn btn-line mt-2" onClick={() => setConfirm(k)}>{t(k)}</button>}
          </div>
        ))}
      </details>
    </div>
  );
}
