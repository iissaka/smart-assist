"use client";
import { ArrowUp, Check, Copy, CreditCard, IdCard, Lock, MapPin, Menu, MessageCircleQuestion, PanelLeft, Signal, Smartphone, SquarePen, Tag, Wallet, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/locales";
import { useUi } from "@/i18n/provider";
import { api, ApiError } from "@/lib/api";
import { date } from "@/lib/format";
import type { ConversationView, MessageView, TurnInput } from "@/server/conversation/service";
import { CallbackForm } from "./callback-form";
import { ChatSidebar } from "./chat-sidebar";
import { CompanyFace, titleOf } from "./company-mark";
import { LocateMe } from "./locate-me";
import { PointsCard } from "./points-card";
import { Receipt } from "./ticket";
import { Notice } from "./ui";
import { useLocation } from "./use-location";
import { Precision, useWhere, WhereCard, WhereDialog } from "./where-am-i";

export interface ChatCompany { slug: string; name: string; engine: "standard" | "visits"; logo: string | null }
type Reply = NonNullable<MessageView["payload"]["replies"]>[number];
const TOPIC_ICON: Record<string, LucideIcon> = {
  sim_identification: IdCard, sim_lost: Lock, airtel_money: Wallet, bundles_recharge: Smartphone, esim: CreditCard, connectivity: Signal, products_info: Tag,
};
const NEVER = Number.MAX_SAFE_INTEGER;

/** Rythme d'écriture : chaque mot nouveau apparaît après le précédent, deux secondes au plus par message. */
function pacing(messages: MessageView[], liveFrom: number) {
  const out = new Map<number, { words: { text: string; at: number }[]; end: number }>();
  let clock = 0;
  for (const m of messages) {
    if (m.role !== "assistant" || m.id <= liveFrom) continue;
    const parts = m.content.split(/(\s+)/), step = Math.min(24, 2000 / parts.length), from = clock;
    clock += parts.length * step + 120;
    out.set(m.id, { words: parts.map((text, i) => ({ text, at: Math.round(from + i * step) })), end: Math.round(clock) });
  }
  return out;
}

/** Écran de conversation : historique à gauche, échange au centre, saisie toujours sous la main. */
export function Chat({ company, demo, preview = false, embedded = false }: { company: ChatCompany; demo: boolean; /** Aperçu dans l'administration : repart toujours de l'accueil. */ preview?: boolean; /** Affiché dans le site d'une entreprise : les autres pages s'ouvrent à part. */ embedded?: boolean }) {
  const { t, locale, setLocale, errorText } = useUi();
  const visits = company.engine === "visits", store = `asa_conversation_${company.slug}`;
  const [conv, setConv] = useState<ConversationView | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; retry: () => void } | null>(null);
  const [text, setText] = useState("");
  const [side, setSide] = useState(true);
  const [menu, setMenu] = useState(false);
  const [map, setMap] = useState<"see" | "pick" | null>(null);
  /** Conversation reprise : on attend de la lire au lieu de montrer l'accueil un instant. */
  const [resuming, setResuming] = useState(true);
  /** Les messages arrivés après celui-ci s'écrivent mot à mot. */
  const [liveFrom, setLiveFrom] = useState(NEVER);
  const location = useLocation(visits);
  const where = useWhere(location, visits && !!conv);
  const here = location.fix;
  const started = useRef(false);
  const lastClient = useRef<HTMLLIElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const accept = useCallback((c: ConversationView) => {
    if (!preview) localStorage.setItem(store, c.id);
    setConv(c);
    setResuming(false);
  }, [store, preview]);

  const start = async (id: string | null, lang: Locale = locale): Promise<void> => {
    setError(null);
    setLiveFrom(NEVER);
    setResuming(!!id);
    try {
      if (id) {
        try {
          return accept(await api<ConversationView>(`/api/conversations/${id}`));
        } catch (e) {
          if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) throw e;
        }
      }
      accept(await api<ConversationView>("/api/conversations", { locale: lang, company: company.slug }));
    } catch (e) {
      setResuming(false);
      setError({ text: errorText(e), retry: () => void start(id, lang) });
    }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start(preview ? null : localStorage.getItem(store));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule ouverture par affichage
  }, []);

  const messages = conv?.messages ?? [];
  const lastId = messages.at(-1)?.id;
  const lastClientId = messages.findLast((m) => m.role === "client")?.id;
  const fresh = !lastClientId && !pending;
  const pace = pacing(messages, liveFrom);

  useEffect(() => {
    if (!lastClientId && !pending) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    lastClient.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  }, [conv?.id, lastId, lastClientId, pending]);

  const run = async (shown: string | null, call: () => Promise<ConversationView>): Promise<boolean> => {
    setBusy(true);
    setPending(shown);
    setError(null);
    try {
      const next = await call();
      setLiveFrom(lastId ?? 0);
      accept(next);
      if (visits && next.locale !== locale) setLocale(next.locale);
      return true;
    } catch (e) {
      setError({ text: errorText(e), retry: () => void run(shown, call) });
      return false;
    } finally {
      setBusy(false);
      setPending(null);
    }
  };
  const send = async (turn: TurnInput, shown: string | null) =>
    conv ? run(shown, () => api<ConversationView>(`/api/conversations/${conv.id}/messages`, here ? { ...turn, here: { lat: here.lat, lng: here.lng, accuracy: here.accuracy } } : turn)) : false;
  const submitText = async () => {
    const value = text.trim();
    if (!value || busy || !conv) return;
    setText("");
    if (!(await send({ type: "text", text: value }, value))) setText(value);
  };

  const restart = () => {
    if (!fresh) void start(null);
    // Sur ordinateur, on peut écrire tout de suite. Sur téléphone, on n'ouvre pas le clavier à la place du client.
    if (matchMedia("(pointer: fine)").matches) input.current?.focus();
  };
  const sidebar = (hide: () => void) => (
    <ChatSidebar company={company} demo={demo} embedded={embedded} current={fresh ? null : (conv?.id ?? null)} refresh={`${conv?.id}-${lastClientId ?? ""}`} onHide={hide}
      onNew={() => { setMenu(false); restart(); }}
      onOpen={(id) => { setMenu(false); if (id !== conv?.id) void start(id); }}
      onErased={(id) => { if (id === conv?.id) void start(null); }}
      onLocale={(l) => { setLocale(l); if (fresh) { setConv(null); void start(null, l); } }} />
  );

  const panelFor = (m: MessageView) => {
    const p = m.payload.panel;
    if (!p) return null;
    if (p.type === "done") return <Receipt caseId={p.caseId} onDone={() => void start(null)} />;
    if (p.type === "points") return <PointsCard panel={p} here={here} active={m.id === lastId} busy={busy} onChoose={(id, name) => void send({ type: "point", pointId: id }, name)} />;
    if (m.id !== lastId) return null;
    return <LocateMe busy={busy} location={location} onFix={(fix) => void send({ type: "position", lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy }, t("shared_position"))} />;
  };
  const icon = "grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-canvas hover:text-ink";

  return (
    <div className="relative flex h-dvh overflow-clip bg-surface [--notch:var(--color-surface)]">
      <a href="#message" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">{t("input_label")}</a>
      {side && <aside className="hidden w-[17rem] shrink-0 border-r border-line lg:block">{sidebar(() => setSide(false))}</aside>}
      {menu && <Drawer label={t("history")} onClose={() => setMenu(false)}>{sidebar(() => setMenu(false))}</Drawer>}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-1 px-2 sm:px-3">
          <button type="button" onClick={() => setMenu(true)} aria-label={t("menu")} className={`${icon} lg:hidden`}><Menu aria-hidden className="size-5.5" /></button>
          {!side && <button type="button" onClick={() => setSide(true)} aria-label={t("menu")} title={t("menu")} className={`${icon} max-lg:hidden`}><PanelLeft aria-hidden className="size-5" /></button>}
          <div className="min-w-0 flex-1 px-1 leading-tight">
            <p className={`truncate font-bold ${side ? "lg:hidden" : ""}`}>{titleOf(company)}</p>
            {visits && !fresh && (
              <button type="button" onClick={() => setMap("see")} className="flex min-h-6 max-w-full items-center gap-1 text-[15px] font-semibold text-brand-dark lg:min-h-9 lg:rounded-full lg:bg-brand-tint lg:px-3.5">
                <MapPin aria-hidden className="size-4 shrink-0" /><span className="truncate">{(here && where?.place) ?? t("my_position")}</span>
              </button>
            )}
          </div>
          {!fresh && <button type="button" disabled={busy} onClick={restart} aria-label={t("new_chat")} title={t("new_chat")} className={`${icon} ${side ? "lg:hidden" : ""}`}><SquarePen aria-hidden className="size-5" /></button>}
        </header>

        <main id="contenu" className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
          {resuming ? <p role="status" className="m-auto text-muted">{t("loading")}</p> : fresh ? (
            <div className={`mx-auto w-full max-w-3xl px-4 pt-2 sm:mt-auto sm:flex-none sm:px-6 ${visits ? "flex-1" : "max-sm:my-auto sm:pb-5"}`}>
              <CompanyFace company={company} className={`mb-3 size-14 sm:mx-auto ${visits ? "max-sm:hidden" : "mx-auto"}`} />
              <h1 className={`${visits ? "" : "text-center"} text-[26px] font-bold leading-[1.15] sm:text-center sm:text-[34px]`}>
                {visits && (
                  <span className="block" data-testid="place">
                    {here ? <>{t("you_are_at")} <span className="text-brand">{where?.place ?? (where ? t("position_found") : "…")}</span></> : location.status === "waiting" || location.status === "idle" ? t("locating") : t("where_title")}
                  </span>
                )}
                <span className={visits ? "mt-1 block text-[20px] font-semibold text-muted sm:text-[24px]" : "block text-[min(26px,6.4vw)] [text-wrap:pretty] sm:text-[34px]"}>{t("help_title")}</span>
              </h1>
              {visits && <div className="sm:text-center"><Precision location={location} onPick={() => setMap("pick")} /></div>}
              {visits && <div className="mt-4"><WhereCard location={location} where={where} onOpen={() => setMap("see")} /></div>}
            </div>
          ) : (
            <ol role="log" aria-live="polite" aria-busy={busy} aria-label={titleOf(company)} className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-4 pb-6 pt-3 sm:px-6">
              {messages.map((m, i) => {
                if (i === 0) return null; // l'écran d'accueil a déjà dit bonjour
                if (m.role === "client") return <li key={m.id} ref={m.id === lastClientId && !pending ? lastClient : undefined} className="scroll-mt-3 pt-2"><Mine text={m.content} label={t("you")} /></li>;
                const live = pace.get(m.id), after = live ? { animationDelay: `${live.end}ms` } : undefined, rise = live ? "rise" : "";
                return (
                  <li key={m.id}>
                    <span className="sr-only">{t("advisor")} : </span>
                    <div className="flex items-start gap-3">
                      {messages[i - 1]?.role === "assistant" && i > 1 ? <span aria-hidden className="w-8 shrink-0" /> : <CompanyFace company={company} className="size-8" />}
                      <div className="min-w-0 max-w-[65ch] pt-0.5">
                        {m.payload.step && <p className="mb-1 text-sm font-semibold text-brand-dark">{t("step")} {m.payload.step.index} {t("of")} {m.payload.step.total}</p>}
                        <p className="whitespace-pre-line break-words text-[17px] leading-relaxed">
                          {live ? live.words.map((w, k) => (w.text.trim() ? <span key={k} className="word" style={{ animationDelay: `${w.at}ms` }}>{w.text}</span> : w.text)) : m.content}
                        </p>
                        {!!m.payload.sources?.length && (
                          <details className={`mt-1.5 text-sm text-muted ${rise}`} style={after}>
                            <summary className="w-fit underline decoration-line-strong underline-offset-4">{t("source")}{locale === "fr" ? " :" : ":"} {m.payload.sources[0]!.title}</summary>
                            <ul className="mt-1 space-y-0.5">{m.payload.sources.map((s) => <li key={s.title}>{s.title}. {s.source && `${s.source}, `}{t("validated_on")} {date(s.validatedAt)}.</li>)}</ul>
                          </details>
                        )}
                      </div>
                    </div>
                    <div className={rise} style={after}>
                      {m.id === lastId && m.payload.panel?.type !== "done" && <CopyAnswer text={messages.slice(messages.findLastIndex((x) => x.role === "client") + 1).map((x) => x.content).join("\n\n")} />}
                      {m.id === lastId && m.payload.callback && !preview && <CallbackForm key={m.id} slug={company.slug} company={company.name} question={messages[i - 1]?.role === "client" ? messages[i - 1]!.content : ""} />}
                      {m.id === lastId && !!m.payload.replies?.length && <Replies replies={m.payload.replies} busy={busy} onPick={(r) => void send(r.input, r.label)} />}
                      {panelFor(m)}
                    </div>
                  </li>
                );
              })}
              {pending && <li ref={lastClient} className="scroll-mt-3 pt-2"><Mine text={pending} label={t("you")} /></li>}
              {busy && (
                <li className="flex items-center gap-3">
                  <CompanyFace company={company} className="size-8" />
                  <span className="blink flex gap-1.5"><span className="size-2 rounded-full bg-brand" /><span className="size-2 rounded-full bg-brand" /><span className="size-2 rounded-full bg-brand" /></span>
                  <b className="sr-only">{t("thinking")}</b>
                </li>
              )}
            </ol>
          )}

          {fresh && !resuming && <Starters replies={messages[0]?.payload.replies ?? []} busy={busy || !conv} onPick={(r) => void send(r.input, r.label)} />}

          <div className={`z-10 bg-surface ${fresh ? "max-sm:sticky max-sm:bottom-0" : "sticky bottom-0"}`}>
            <div className="mx-auto w-full max-w-3xl px-3 pb-3 pt-2 sm:px-6">
              {error && <div className="mb-2"><Notice tone="error" role="alert">{error.text}{" "}<button type="button" className="font-semibold underline underline-offset-4" onClick={error.retry}>{t("retry")}</button></Notice></div>}
              <form onSubmit={(e) => { e.preventDefault(); void submitText(); }} className="flex items-end gap-2 rounded-[28px] border border-line-strong/50 bg-surface p-2 pl-5 shadow-[0_6px_24px_-12px_rgb(0_0_0/0.25)] focus-within:border-line-strong">
                <label htmlFor="message" className="sr-only">{t("input_label")}</label>
                <textarea ref={input} id="message" rows={1} maxLength={1000} value={text} placeholder={t("input_placeholder")} aria-describedby="message-note" disabled={!conv} onChange={(e) => setText(e.target.value)}
                  className="max-h-44 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-[17px] leading-normal outline-none placeholder:text-muted [field-sizing:content]"
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submitText(); } }} />
                <button type="submit" disabled={busy || !conv || !text.trim()} className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-white transition-colors hover:bg-brand-dark disabled:bg-line disabled:text-muted">
                  <ArrowUp aria-hidden className="size-5.5" /><span className="sr-only">{t("send")}</span>
                </button>
              </form>
              <p id="message-note" className="mt-2 text-balance text-center text-[13px] text-muted">{t("no_secret")}</p>
            </div>
          </div>
        </main>
      </div>
      {map && <WhereDialog location={location} where={where} picking={map === "pick"} onClose={() => setMap(null)} />}
    </div>
  );
}

/** Menu sur téléphone : le focus y reste, Échap ou un toucher à côté le ferme. */
function Drawer({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  return <dialog ref={box} aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }} className="m-0 h-dvh max-h-none w-[min(19rem,86vw)] max-w-none p-0 text-ink backdrop:bg-black/45">{children}</dialog>;
}

const topicOf = (r: Reply) => (r.input.type === "action" && r.input.action === "choose_domain" ? (r.input.value ?? "other") : null);

/** Sujets proposés à l'ouverture. Sur téléphone au-dessus de la saisie, sur ordinateur en dessous. */
function Starters({ replies, busy, onPick }: { replies: Reply[]; busy: boolean; onPick: (r: Reply) => void }) {
  return (
    <div className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-2 px-4 pb-1 pt-4 sm:order-last sm:mb-auto sm:flex sm:flex-wrap sm:justify-center sm:px-6 sm:pb-6 sm:pt-2">
      {replies.map((r) => {
        const topic = topicOf(r), Icon = (topic && TOPIC_ICON[topic]) || MessageCircleQuestion;
        return (
          <button key={r.label} type="button" disabled={busy} onClick={() => onPick(r)} className="flex min-h-12 items-center gap-2 rounded-2xl border border-line px-3 py-2 text-left text-[15px] leading-tight transition-colors hover:bg-canvas disabled:opacity-55 sm:min-h-11 sm:rounded-full sm:px-4">
            <Icon aria-hidden className="size-4.5 shrink-0 text-brand" />{r.label}
          </button>
        );
      })}
    </div>
  );
}

function Replies({ replies, busy, onPick }: { replies: Reply[]; busy: boolean; onPick: (r: Reply) => void }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2 sm:pl-11">
      {replies.map((r) => <button key={r.label} type="button" disabled={busy} onClick={() => onPick(r)} className={`btn rounded-full px-4 text-[15px] ${r.primary ? "btn-primary" : "border border-line-strong/40 bg-surface hover:bg-canvas"}`}>{r.label}</button>)}
    </div>
  );
}

function CopyAnswer({ text }: { text: string }) {
  const { t } = useUi();
  const [done, setDone] = useState(false);
  const label = done ? t("copied_answer") : t("copy_answer");
  return (
    <button type="button" aria-label={label} title={label} className="ml-9.5 mt-0.5 grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
      onClick={() => void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }, () => {})}>
      {done ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
    </button>
  );
}

const Mine = ({ text, label }: { text: string; label: string }) => (
  <div className="ml-auto w-fit max-w-[min(85%,54ch)] whitespace-pre-line break-words rounded-3xl bg-brand-tint px-4 py-2.5 text-[17px] leading-relaxed"><span className="sr-only">{label} : </span>{text}</div>
);
