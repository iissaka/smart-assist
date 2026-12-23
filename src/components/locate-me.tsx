"use client";
import { LocateFixed } from "lucide-react";
import { useEffect, useRef } from "react";
import { useUi } from "@/i18n/provider";
import { Notice } from "./ui";
import type { Fix, Location } from "./use-location";

/** Le conseiller a besoin de la position et ne l'a pas encore : dès qu'elle arrive, elle part dans la conversation. */
export function LocateMe({ busy, location, onFix }: { busy: boolean; location: Location; onFix: (fix: Fix) => void }) {
  const { t } = useUi();
  const { fix, status, start } = location;
  const sent = useRef(false);
  const send = useRef(onFix);
  useEffect(() => { send.current = onFix; });
  useEffect(() => {
    if (!fix || busy || sent.current) return;
    sent.current = true;
    send.current(fix);
  }, [fix, busy]);

  const problem = status !== "idle" && status !== "waiting" && status !== "on" ? status : null;
  return (
    <div className="mt-3 sm:pl-12">
      <button type="button" disabled={busy || status === "waiting"} onClick={start} className="btn btn-primary rounded-full px-5">
        <LocateFixed aria-hidden className={`size-5 ${status === "waiting" ? "animate-pulse" : ""}`} />{status === "waiting" ? t("locating") : t("locate_me")}
      </button>
      <p className="mt-2 max-w-[52ch] text-[13px] text-muted">{t("position_note")}</p>
      {problem && <div className="mt-2 max-w-[52ch]"><Notice tone="info" role="status">{t(`geo_${problem}`)}</Notice></div>}
    </div>
  );
}
