"use client";
import { Check, Copy, Globe, MessageCircle, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import type { ChannelView } from "@/server/channels/service";

type Act = (what: string, fn: () => Promise<string | null>) => Promise<void>;

function CopyField({ id, label, value, testid, area = false }: { id: string; label: string; value: string; testid?: string; area?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = () => void navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }, () => {});
  return (
    <div>
      <label htmlFor={id} className="form-label fw-semibold">{label}</label>
      <div className="input-group">
        {area
          ? <textarea id={id} data-testid={testid} readOnly rows={2} className="form-control font-monospace small" value={value} onFocus={(e) => e.target.select()} />
          : <input id={id} data-testid={testid} readOnly className="form-control font-monospace small" value={value} onFocus={(e) => e.target.select()} />}
        <button type="button" className="btn btn-white" onClick={copy} aria-label={`Copier : ${label}`}>{done ? <Check aria-hidden size={17} /> : <Copy aria-hidden size={17} />}</button>
      </div>
    </div>
  );
}

const Status = ({ c }: { c?: ChannelView }) => !c ? <span className="badge rounded-pill bg-secondary-subtle text-secondary-emphasis">Non branché</span>
  : c.status === "connected" ? <span className="badge rounded-pill text-bg-success bg-opacity-75">Connecté</span>
  : <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis">En attente de Meta</span>;

/** Le chat ailleurs que par son lien : sur le site de l'entreprise, sur Telegram et sur WhatsApp. */
export function IntegrateView({ slug, name, base, standard, channels, busy, act }: { slug: string; name: string; base: string; standard: boolean; channels: ChannelView[]; busy: boolean; act: Act }) {
  const telegram = channels.find((c) => c.kind === "telegram"), whatsapp = channels.find((c) => c.kind === "whatsapp");
  const [token, setToken] = useState("");
  const [wa, setWa] = useState({ phoneNumberId: "", accessToken: "", appSecret: "", display: "" });
  const https = base.startsWith("https://");
  const code = `<script src="${base}/c/${slug}/widget.js" async></script>`;
  const remove = (kind: "telegram" | "whatsapp") => act(`remove-${kind}`, async () => { await api("/api/plateforme", { type: "channel-remove", slug, kind }); return kind === "telegram" ? "Bot Telegram débranché." : "Numéro WhatsApp débranché."; });

  return (
    <div className="d-flex flex-column gap-4">
      <div className="card"><div className="card-body">
        <div className="d-flex align-items-center gap-2 mb-2"><span aria-hidden className="icon-tile is-sm"><Globe size={18} /></span><h2 className="h6 mb-0">Sur le site web de l&apos;entreprise</h2></div>
        <p className="text-body-secondary">Une ligne à coller juste avant <code>&lt;/body&gt;</code>. Un bouton rond à la couleur de {name} apparaît en bas à droite et ouvre le chat. Sur WordPress, Wix ou Shopify : bloc « HTML personnalisé ».</p>
        <CopyField id="code-site" label="Code à coller" value={code} testid="widget-code" area />
        {!https && <div className="alert alert-warning small py-2 mt-3 mb-0">Cette adresse n&apos;est pas en https : copiez le code depuis l&apos;adresse en ligne de la console, sinon les sites en https refuseront le chat.</div>}
      </div></div>

      {!standard && <div className="alert alert-info mb-0">Le chat Airtel guide le client avec sa position et des boutons : il reste sur le web et sur les sites. Telegram et WhatsApp servent les autres chats.</div>}

      {standard && (
        <div className="row g-4">
          <div className="col-xl-6">
            <div className="card h-100"><div className="card-body d-flex flex-column gap-3">
              <div className="d-flex align-items-center gap-2"><span aria-hidden className="icon-tile is-sm"><Send size={18} /></span><h2 className="h6 mb-0 me-auto">Telegram</h2><Status c={telegram} /></div>
              {telegram ? (
                <>
                  <p className="mb-0">Les clients écrivent à <a href={`https://t.me/${telegram.label.slice(1)}`} target="_blank" rel="noreferrer" className="fw-semibold">{telegram.label}</a> et le chat répond.</p>
                  <CopyField id="lien-tg" label="Lien à partager" value={`https://t.me/${telegram.label.slice(1)}`} />
                  <div><button type="button" className="btn btn-white" disabled={busy} onClick={() => void remove("telegram")}><Trash2 aria-hidden size={17} />Débrancher</button></div>
                </>
              ) : (
                <form className="d-flex flex-column gap-3" onSubmit={(e) => { e.preventDefault(); void act("telegram", async () => { const v = await api<ChannelView>("/api/plateforme", { type: "telegram", slug, token }); setToken(""); return `Bot ${v.label} connecté.`; }); }}>
                  <ol className="small text-body-secondary ps-3 mb-0">
                    <li>Dans Telegram, ouvrez <span className="fw-semibold">@BotFather</span> et envoyez <code>/newbot</code>.</li>
                    <li>Choisissez un nom (ex. « {name} ») et un identifiant finissant par « bot ».</li>
                    <li>Copiez le jeton reçu et collez-le ici. Gratuit, prêt en deux minutes.</li>
                  </ol>
                  <div><label htmlFor="jeton-tg" className="form-label fw-semibold">Jeton du bot</label>
                    <input id="jeton-tg" type="password" autoComplete="off" required className="form-control font-monospace" value={token} onChange={(e) => setToken(e.target.value)} placeholder="123456789:AA…" /></div>
                  {!https && <div className="alert alert-warning small py-2 mb-0">Telegram n&apos;écrit qu&apos;à une adresse https publique : ouvrez la console depuis l&apos;adresse en ligne.</div>}
                  <div><button className="btn btn-primary" disabled={busy || !token}><Check aria-hidden size={18} />Connecter le bot</button></div>
                </form>
              )}
            </div></div>
          </div>

          <div className="col-xl-6">
            <div className="card h-100"><div className="card-body d-flex flex-column gap-3">
              <div className="d-flex align-items-center gap-2"><span aria-hidden className="icon-tile is-sm"><MessageCircle size={18} /></span><h2 className="h6 mb-0 me-auto">WhatsApp</h2><Status c={whatsapp} /></div>
              {whatsapp ? (
                <>
                  <p className="mb-0">Numéro {whatsapp.label}. {whatsapp.status === "connected" ? "Meta a vérifié l'adresse : le chat répond sur WhatsApp." : "Dans Meta (WhatsApp → Configuration → Webhook), collez ces deux valeurs, validez, puis abonnez-vous à « messages »."}</p>
                  <CopyField id="wa-hook" label="URL de rappel" value={whatsapp.webhook} />
                  {whatsapp.verifyToken && <CopyField id="wa-verify" label="Jeton de vérification" value={whatsapp.verifyToken} />}
                  <div><button type="button" className="btn btn-white" disabled={busy} onClick={() => void remove("whatsapp")}><Trash2 aria-hidden size={17} />Débrancher</button></div>
                </>
              ) : (
                <form className="d-flex flex-column gap-3" onSubmit={(e) => { e.preventDefault(); void act("whatsapp", async () => { await api("/api/plateforme", { type: "whatsapp", slug, ...wa }); setWa({ phoneNumberId: "", accessToken: "", appSecret: "", display: "" }); return "Numéro enregistré : terminez le réglage chez Meta."; }); }}>
                  <p className="small text-body-secondary mb-0">Il faut un compte Meta Business et un numéro WhatsApp Business (developers.facebook.com → votre application → WhatsApp → API Cloud). Les valeurs ci-dessous y sont affichées.</p>
                  <div className="row g-2">
                    <div className="col-sm-6"><label htmlFor="wa-id" className="form-label fw-semibold small">Identifiant du numéro</label><input id="wa-id" required inputMode="numeric" className="form-control" value={wa.phoneNumberId} onChange={(e) => setWa({ ...wa, phoneNumberId: e.target.value })} /></div>
                    <div className="col-sm-6"><label htmlFor="wa-num" className="form-label fw-semibold small">Numéro affiché</label><input id="wa-num" className="form-control" value={wa.display} onChange={(e) => setWa({ ...wa, display: e.target.value })} placeholder="+227 …" /></div>
                    <div className="col-12"><label htmlFor="wa-token" className="form-label fw-semibold small">Jeton d&apos;accès permanent</label><input id="wa-token" type="password" autoComplete="off" required className="form-control" value={wa.accessToken} onChange={(e) => setWa({ ...wa, accessToken: e.target.value })} /></div>
                    <div className="col-12"><label htmlFor="wa-secret" className="form-label fw-semibold small">Clé secrète de l&apos;application</label><input id="wa-secret" type="password" autoComplete="off" required className="form-control" value={wa.appSecret} onChange={(e) => setWa({ ...wa, appSecret: e.target.value })} /></div>
                  </div>
                  <div><button className="btn btn-primary" disabled={busy}><Check aria-hidden size={18} />Enregistrer</button></div>
                </form>
              )}
            </div></div>
          </div>
        </div>
      )}
    </div>
  );
}
