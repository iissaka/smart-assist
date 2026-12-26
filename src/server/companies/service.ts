import type { Staff } from "../auth/staff";
import { asSystem, withActor, type Tx } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { scanForInjection } from "../security/injection";
import { normalize } from "@/lib/text";
import { readFile, type Extract } from "./extract";
import { ENOUGH, Index, type Passage } from "./search";

export const AIRTEL = "00000000-0000-4000-8000-000000000001";
export interface Company { id: string; slug: string; name: string; engine: "standard" | "visits"; color: string; contact: string; hasLogo: boolean; revision: number }
export interface CompanyFile { id: string; name: string; size: number; passages: number; updatedAt: Date }

const FIELDS = `id, slug, name, engine, color, contact, logo is not null as "hasLogo", revision`;
/** Réponses écrites par l'entreprise depuis l'écran « Questions sans réponse ». */
const ANSWERS = "Mes réponses";
const MAX_TOTAL = 8000;

export async function companyBySlug(slug: string): Promise<Company | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null;
  const [c] = await asSystem((tx) => tx.query<Company>(`select ${FIELDS} from companies where slug=$1 and is_active`, [slug]));
  return c ?? null;
}
export async function companyById(id: string): Promise<Company> {
  const [c] = await asSystem((tx) => tx.query<Company>(`select ${FIELDS} from companies where id=$1`, [id]));
  if (!c) throw new AppError("not_found", "Ce chat n'existe pas.");
  return c;
}
export async function companyLogo(slug: string): Promise<{ type: string; data: Buffer } | null> {
  const [c] = await asSystem((tx) => tx.query<{ logo: string | null; type: string }>("select logo, logo_type as type from companies where slug=$1 and is_active", [slug]));
  return c?.logo ? { type: c.type, data: Buffer.from(c.logo, "base64") } : null;
}

/** Adresse du chat tirée du nom : « Boulangerie Étoile » devient « boulangerie-etoile ». */
export const slugOf = (name: string) => normalize(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32).replace(/-+$/, "") || "chat";

// ───────────── Administration générale ─────────────
export const platformOnly = (s: Staff) => { if (!s.platform) throw new AppError("forbidden", "Réservé à l'administration générale."); };

/** Installe le chat d'une entreprise. L'entreprise n'a pas de compte : la plateforme le règle pour elle. */
export async function createCompany(s: Staff, input: { name: string; contact?: string; request?: string }): Promise<Company> {
  platformOnly(s);
  const base = slugOf(input.name);
  const id = await asSystem(async (tx) => {
    const taken = new Set((await tx.query<{ slug: string }>("select slug from companies where slug = $1 or slug like $1 || '-%'", [base])).map((r) => r.slug));
    let slug = base;
    for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
    const [c] = await tx.query<{ id: string }>("insert into companies (slug, name, contact) values ($1,$2,$3) returning id", [slug, input.name, input.contact ?? ""]);
    if (input.request) await tx.query("update company_requests set status='done', company_id=$2 where id=$1", [input.request, c!.id]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: "company.create", entity: "company", entityId: c!.id });
    return c!.id;
  });
  return companyById(id);
}

/** L'administration générale agit sur l'entreprise choisie, avec les mêmes contrôles que pour une seule. */
export async function managerFor(s: Staff, slug: string): Promise<Staff> {
  platformOnly(s);
  const [c] = /^[a-z0-9-]{1,40}$/.test(slug) ? await asSystem((tx) => tx.query<{ id: string }>("select id from companies where slug=$1", [slug])) : [];
  if (!c) throw new AppError("not_found", "Entreprise introuvable.");
  return { ...s, companyId: c.id };
}

export interface CompanyRow extends Company { active: boolean; files: number; passages: number; chats: number; questions: number; missed: number; createdAt: Date }
export async function listCompanies(s: Staff): Promise<CompanyRow[]> {
  platformOnly(s);
  return asSystem((tx) => tx.query<CompanyRow>(`select c.id, c.slug, c.name, c.engine, c.color, c.contact, c.logo is not null as "hasLogo", c.revision, c.is_active as active, c.created_at as "createdAt",
      (select count(*)::int from company_files f where f.company_id=c.id) as files,
      (select coalesce(sum(passages),0)::int from company_files f where f.company_id=c.id) as passages,
      coalesce(m.chats,0) as chats, coalesce(m.questions,0) as questions, coalesce(m.missed,0) as missed
    from companies c left join (
      select v.company_id, count(distinct v.id)::int as chats, count(*)::int as questions, count(*) filter (where x.unanswered)::int as missed
      from messages x join conversations v on v.id=x.conversation_id where not v.is_test and x.role='client' and x.created_at > now() - interval '30 days' group by v.company_id
    ) m on m.company_id=c.id order by c.created_at desc`));
}

/** Suspendre coupe le chat : son lien ne répond plus. Rien n'est effacé. */
export async function setActive(s: Staff, slug: string, active: boolean) {
  const m = await managerFor(s, slug);
  if (m.companyId === AIRTEL && !active) throw new AppError("bad_request", "Le chat Airtel porte aussi les visites en agence : il ne se suspend pas d'ici.");
  await asSystem(async (tx) => {
    await tx.query("update companies set is_active=$2, suspended_by=case when $2 then null else 'manual' end, revision=revision+1 where id=$1", [m.companyId, active]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: active ? "company.resume" : "company.suspend", entity: "company", entityId: m.companyId });
  });
}

export interface CompanyRequest { id: string; company: string; fullName: string; contact: string; message: string; status: "new" | "done"; slug: string | null; createdAt: Date }
/** Demande déposée sur la page publique. Aucune autre donnée n'est gardée. */
export async function addRequest(input: { company: string; fullName: string; contact: string; message: string }) {
  await asSystem(async (tx) => {
    if (Number((await tx.query<{ n: string }>("select count(*) as n from company_requests where status='new'"))[0]!.n) >= 500) throw new AppError("rate_limited", "Trop de demandes en attente. Réessayez plus tard.");
    await tx.query("insert into company_requests (company, full_name, contact, message) values ($1,$2,$3,$4)", [input.company, input.fullName, input.contact, input.message]);
  });
}
export async function listRequests(s: Staff): Promise<CompanyRequest[]> {
  platformOnly(s);
  return asSystem((tx) => tx.query<CompanyRequest>(`select r.id, r.company, r.full_name as "fullName", r.contact, r.message, r.status, c.slug, r.created_at as "createdAt"
    from company_requests r left join companies c on c.id=r.company_id order by r.status='done', r.created_at desc limit 200`));
}
export async function closeRequest(s: Staff, id: string) {
  platformOnly(s);
  await asSystem(async (tx) => {
    await tx.query("update company_requests set status='done' where id=$1", [id]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: "request.close", entity: "request", entityId: id });
  });
}

// ───────────── Réglage du chat d'une entreprise ─────────────
const manage = <T>(s: Staff, fn: (tx: Tx) => Promise<T>) => {
  platformOnly(s);
  return withActor({ kind: "company", companyId: s.companyId, manager: true }, fn);
};
/** Journal de l'administration générale. Les réglages tournent sous un rôle qui ne peut pas écrire dans le journal : on passe par le système. */
const trace = (s: Staff, action: string, metadata?: Record<string, string>) =>
  asSystem((tx) => audit(tx, { actorType: "staff", actorId: s.id, action, entity: "company", entityId: s.companyId, metadata }));
const changed = (tx: Tx, s: Pick<Staff, "companyId">) => tx.query("update companies set revision = revision + 1 where id=$1", [s.companyId]);

async function insertPassages(tx: Tx, companyId: string, fileId: string, list: Extract[]) {
  for (let i = 0; i < list.length; i += 200) {
    const part = list.slice(i, i + 200);
    await tx.query(`insert into company_passages (company_id, file_id, kind, context, heading, content)
      select $1, $2, x.kind, x.context, x.heading, x.content from jsonb_to_recordset($3::jsonb) as x(kind text, context text, heading text, content text)`, [companyId, fileId, JSON.stringify(part)]);
  }
}

/** Dépose un fichier. Redéposer un fichier du même nom remplace l'ancien. */
export async function addFile(s: Staff, name: string, bytes: Uint8Array) {
  const clean = name.replace(/^.*[\\/]/, "").replace(/[\u0000-\u001f]/g, "").trim().slice(-160);
  const all = await readFile(clean, bytes);
  // Une consigne cachée dans un document pourrait détourner un modèle de rédaction.
  const safe = all.filter((p) => !scanForInjection(`${p.heading}\n${p.content}`).length);
  if (!safe.length) throw new AppError("bad_request", "Ce fichier contient des instructions suspectes et n'a pas été ajouté.");
  await manage(s, async (tx) => {
    const [row] = await tx.query<{ n: number }>("select coalesce(sum(passages),0)::int as n from company_files where name <> $1", [clean]);
    if (row!.n + safe.length > MAX_TOTAL) throw new AppError("bad_request", "Votre base est pleine. Supprimez un ancien fichier avant d'en ajouter un.");
    const [f] = await tx.query<{ id: string }>(`insert into company_files (company_id, name, size, passages) values ($1,$2,$3,$4)
      on conflict (company_id, name) do update set size=excluded.size, passages=excluded.passages, updated_at=now() returning id`, [s.companyId, clean, bytes.length, safe.length]);
    await tx.query("delete from company_passages where file_id=$1", [f!.id]);
    await insertPassages(tx, s.companyId, f!.id, safe);
    await changed(tx, s);
  });
  await trace(s, "file.add", { file: clean });
  return { name: clean, passages: safe.length, skipped: all.length - safe.length };
}
export async function removeFile(s: Staff, id: string) {
  const name = await manage(s, async (tx) => {
    const [gone] = await tx.query<{ name: string }>("delete from company_files where id=$1 returning name", [id]);
    if (!gone) throw new AppError("not_found", "Fichier introuvable.");
    await changed(tx, s);
    return gone.name;
  });
  await trace(s, "file.remove", { file: name });
}

export async function updateLook(s: Staff, v: { name: string; color: string; contact: string }) {
  await manage(s, (tx) => tx.query("update companies set name=$2, color=$3, contact=$4, revision=revision+1 where id=$1", [s.companyId, v.name, v.color.toLowerCase(), v.contact]));
  await trace(s, "company.look");
}
const IMAGES: [string, (b: Uint8Array) => boolean][] = [
  ["image/png", (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["image/webp", (b) => Buffer.from(b.subarray(0, 4)).toString("latin1") === "RIFF" && Buffer.from(b.subarray(8, 12)).toString("latin1") === "WEBP"],
];
export async function setLogo(s: Staff, bytes: Uint8Array | null) {
  const type = bytes && IMAGES.find(([, test]) => test(bytes))?.[0];
  if (bytes && (!type || bytes.length > 400_000)) throw new AppError("bad_request", "Logo refusé. Choisissez une image PNG, JPEG ou WebP.");
  await manage(s, (tx) => tx.query("update companies set logo=$2, logo_type=$3, revision=revision+1 where id=$1", [s.companyId, bytes ? Buffer.from(bytes).toString("base64") : null, type ?? null]));
  await trace(s, "company.logo");
}

async function teachTx(tx: Tx, companyId: string, question: string, answer: string) {
  const [f] = await tx.query<{ id: string }>(`insert into company_files (company_id, name) values ($1,$2) on conflict (company_id, name) do update set updated_at=now() returning id`, [companyId, ANSWERS]);
  await tx.query("delete from company_passages where file_id=$1 and heading=$2", [f!.id, question]);
  await insertPassages(tx, companyId, f!.id, [{ kind: "qa", context: "", heading: question, content: answer }]);
  await tx.query("update company_files set passages=(select count(*) from company_passages where file_id=$1), size=0 where id=$1", [f!.id]);
  await changed(tx, { companyId });
}
/** Répond une fois pour toutes à une question restée sans réponse. */
export async function teachAnswer(s: Staff, question: string, answer: string) {
  await manage(s, (tx) => teachTx(tx, s.companyId, question, answer));
  await trace(s, "question.answer");
}
export async function dismissQuestion(s: Staff, question: string) {
  await manage(s, async () => {}); // contrôle du rôle
  await dismissFor(s.companyId, question);
  await trace(s, "question.dismiss");
}
/** Espace de l'entreprise : l'appelant a déjà vérifié que la session appartient à cette entreprise. */
export const teachFor = (companyId: string, question: string, answer: string) =>
  withActor({ kind: "company", companyId, manager: true }, (tx) => teachTx(tx, companyId, question, answer));
export const dismissFor = (companyId: string, question: string) =>
  asSystem((tx) => tx.query("update messages m set unanswered=false from conversations c where c.id=m.conversation_id and c.company_id=$1 and m.unanswered and m.content=$2", [companyId, question]));

/** Questions restées sans réponse et toujours sans réponse dans les fichiers. Phrases déjà masquées, sans lien vers la personne. */
export async function missingFor(companyId: string, limit = 12): Promise<{ text: string; times: number }[]> {
  const rows = await asSystem((tx) => tx.query<{ text: string; times: number }>(`select m.content as text, count(*)::int as times from messages m join conversations c on c.id=m.conversation_id
    where c.company_id=$1 and m.unanswered and not m.was_redacted group by m.content order by max(m.id) desc limit 40`, [companyId]));
  const index = await indexOf(companyId);
  return rows.filter((m) => (index.search(m.text, 1)[0]?.score ?? 0) < ENOUGH).slice(0, limit);
}

export interface Dashboard { company: Company; files: CompanyFile[]; stats: { chats: number; questions: number; missed: number }; missing: { text: string; times: number }[]; suggestions: string[] }
export async function dashboard(s: Staff): Promise<Dashboard> {
  const files = await manage(s, (tx) => tx.query<CompanyFile>(`select id, name, size, passages, updated_at as "updatedAt" from company_files order by updated_at desc`));
  const company = await companyById(s.companyId);
  const stats = (await asSystem((tx) => tx.query<Dashboard["stats"]>(`select count(distinct c.id)::int as chats, count(*)::int as questions, count(*) filter (where m.unanswered)::int as missed
      from messages m join conversations c on c.id=m.conversation_id where c.company_id=$1 and not c.is_test and m.role='client' and m.created_at > now() - interval '30 days'`, [s.companyId])))[0]!;
  return { company, files, stats, missing: await missingFor(s.companyId), suggestions: await suggestions(s.companyId) };
}

// ───────────── Recherche ─────────────
const g = globalThis as typeof globalThis & { __asaIndexes?: Map<string, { revision: number; index: Index; passages: Passage[] }> };
const indexes = (g.__asaIndexes ??= new Map<string, { revision: number; index: Index; passages: Passage[] }>());

async function load(companyId: string) {
  return withActor({ kind: "company", companyId, manager: false }, async (tx) => {
    const [c] = await tx.query<{ revision: number }>("select revision from companies where id=$1", [companyId]);
    const kept = indexes.get(companyId);
    if (kept && kept.revision === c?.revision) { indexes.delete(companyId); indexes.set(companyId, kept); return kept; }
    const passages = await tx.query<Passage>(`select p.id::int as id, f.name as file, to_char(f.updated_at,'YYYY-MM-DD') as "updatedAt", p.kind, p.context, p.heading, p.content
      from company_passages p join company_files f on f.id=p.file_id order by p.id`);
    const fresh = { revision: c?.revision ?? 0, index: new Index(passages), passages };
    indexes.set(companyId, fresh);
    if (indexes.size > 50) indexes.delete(indexes.keys().next().value!); // les entreprises les moins actives se relisent à la demande
    return fresh;
  });
}
export const indexOf = async (companyId: string) => (await load(companyId)).index;

/** « tarifs-2026.xlsx » → « Tarifs 2026 » */
const fileTitle = (name: string) => { const t = name.replace(/\.[a-z]+$/i, "").replace(/[-_.]+/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

/** Questions proposées à l'ouverture, tirées des fichiers : rien à configurer. */
export async function suggestions(companyId: string): Promise<string[]> {
  const { passages } = await load(companyId);
  const pick = (list: string[]) => list.map((h) => h.trim()).filter((h) => h.length >= 4 && h.length <= 70);
  const titles = [...pick(passages.filter((p) => p.kind === "qa").map((p) => p.heading)), ...pick(passages.filter((p) => p.kind === "text").map((p) => p.heading)), ...pick(passages.filter((p) => p.kind === "row").map((p) => fileTitle(p.file)))];
  return [...new Map(titles.map((h) => [normalize(h), h])).values()].slice(0, 6);
}
