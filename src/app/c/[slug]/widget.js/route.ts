import { companyBySlug } from "@/server/companies/service";
import { baseUrl } from "@/server/http";

/**
 * Bouton de chat à coller sur le site d'une entreprise :
 *   <script src="https://…/c/<slug>/widget.js" async></script>
 * Il ouvre le chat dans un cadre, sans rien installer. Chat absent ou suspendu : rien ne s'affiche.
 */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const c = await companyBySlug((await params).slug);
  const js = { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=300" };
  if (!c) return new Response("/* Smart Assist : ce chat n'est pas disponible. */", { status: 404, headers: js });
  const base = await baseUrl();
  const cfg = {
    url: `${base}/c/${c.slug}?integre=1`,
    name: c.name,
    color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : "#0f766e",
    logo: c.hasLogo ? `${base}/c/${c.slug}/logo?v=${c.revision}` : null,
  };
  return new Response(`(function () {
  if (window.__smartAssist) return;
  window.__smartAssist = true;
  var cfg = ${JSON.stringify(cfg).replace(/</g, "\\u003c")};
  var d = document, open = false, frame = null;
  var css = ".sa-btn{position:fixed;right:20px;bottom:20px;z-index:2147483000;width:60px;height:60px;border:0;border-radius:50%;cursor:pointer;display:grid;place-items:center;background:" + cfg.color + ";box-shadow:0 6px 24px rgba(0,0,0,.25);padding:0;transition:transform .15s}"
    + ".sa-btn:hover{transform:scale(1.05)}.sa-btn:focus-visible{outline:3px solid #1a1a1a;outline-offset:3px}"
    + ".sa-btn img{width:44px;height:44px;border-radius:50%;background:#fff;object-fit:contain}"
    + ".sa-panel{position:fixed;right:20px;bottom:92px;z-index:2147483000;width:400px;height:640px;max-height:calc(100vh - 112px);display:none;flex-direction:column;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 12px 48px rgba(0,0,0,.28)}"
    + ".sa-panel.sa-open{display:flex}.sa-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 6px 0 16px;height:44px;flex:none;color:#fff;background:" + cfg.color + ";font:600 15px/1.2 system-ui,sans-serif}"
    + ".sa-head span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.sa-x{width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:#fff;cursor:pointer;font-size:22px;line-height:1}"
    + ".sa-x:hover{background:rgba(255,255,255,.18)}.sa-panel iframe{flex:1;width:100%;border:0}"
    + "@media (max-width:480px){.sa-panel{inset:0;width:auto;height:auto;max-height:none;border-radius:0}.sa-panel.sa-open~.sa-btn{display:none}}";
  var style = d.createElement("style"); style.textContent = css; d.head.appendChild(style);

  var panel = d.createElement("div"); panel.className = "sa-panel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Chat de " + cfg.name);
  var head = d.createElement("div"); head.className = "sa-head";
  var title = d.createElement("span"); title.textContent = cfg.name;
  var close = d.createElement("button"); close.type = "button"; close.className = "sa-x"; close.setAttribute("aria-label", "Fermer le chat"); close.textContent = "\\u00d7";
  head.appendChild(title); head.appendChild(close); panel.appendChild(head);

  var btn = d.createElement("button"); btn.type = "button"; btn.className = "sa-btn"; btn.setAttribute("aria-label", "Ouvrir le chat de " + cfg.name); btn.setAttribute("aria-expanded", "false");
  if (cfg.logo) { var img = d.createElement("img"); img.src = cfg.logo; img.alt = ""; btn.appendChild(img); }
  else btn.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

  function toggle(v) {
    open = v;
    if (open && !frame) {
      frame = d.createElement("iframe"); frame.src = cfg.url; frame.title = "Chat de " + cfg.name;
      frame.setAttribute("allow", "geolocation; clipboard-write"); panel.appendChild(frame);
    }
    panel.classList.toggle("sa-open", open); btn.setAttribute("aria-expanded", String(open));
    if (open) close.focus(); else btn.focus();
  }
  btn.addEventListener("click", function () { toggle(!open); });
  close.addEventListener("click", function () { toggle(false); });
  d.addEventListener("keydown", function (e) { if (open && e.key === "Escape") toggle(false); });
  function mount() { d.body.appendChild(panel); d.body.appendChild(btn); }
  if (d.body) mount(); else d.addEventListener("DOMContentLoaded", mount);
})();
`, { headers: js });
}
