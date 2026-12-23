import type { Tx } from "../db";
import { AppError } from "../errors";
import { scanForInjection } from "../security/injection";
import { embeddings, toVector } from "./embed";

export interface DocumentInput {
  slug: string; locale: string; domain: string; title: string; content: string;
  simpleSummary: string | null; isGuide: boolean; sourceLabel: string;
}
export interface DocumentRow {
  id: string; slug: string; locale: string; domain: string; title: string; content: string;
  simple_summary: string | null; is_guide: boolean; status: "draft" | "validated" | "archived";
  source_label: string; injection_flags: string[]; version: number; validated_at: Date | null; updated_at: Date;
}

export const splitParagraphs = (content: string) => content.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

async function index(tx: Tx, docId: string, doc: Pick<DocumentInput, "title" | "content">) {
  await tx.query("delete from knowledge_chunks where document_id = $1", [docId]);
  const parts = splitParagraphs(doc.content);
  const vectors = await embeddings().embed(parts.map((p) => `${doc.title}. ${p}`));
  for (const [i, part] of parts.entries()) {
    await tx.query(
      `insert into knowledge_chunks (document_id, position, content, tsv, embedding)
       values ($1, $2, $3, setweight(to_tsvector('french', unaccent($4)), 'A') || to_tsvector('french', unaccent($3)), $5::vector)`,
      [docId, i, part, doc.title, toVector(vectors[i]!)],
    );
  }
}

/** Enregistre un brouillon. Toute modification repasse par la validation humaine. */
export async function saveDocument(tx: Tx, input: DocumentInput, id?: string, origin = "demo_live") {
  const flags = scanForInjection([input.title, input.content, input.simpleSummary ?? ""].join("\n"));
  const values = [input.slug, input.locale, input.domain, input.title, input.content, input.simpleSummary, input.isGuide, input.sourceLabel, flags];
  const [row] = id
    ? await tx.query<{ id: string }>(
        `update knowledge_documents set slug=$1, locale=$2, domain=$3, title=$4, content=$5, simple_summary=$6, is_guide=$7,
           source_label=$8, injection_flags=$9::text[], status='draft', validated_at=null, validated_by=null,
           version=version+1, updated_at=now() where id=$10 returning id`, [...values, id])
    : await tx.query<{ id: string }>(
        `insert into knowledge_documents (slug, locale, domain, title, content, simple_summary, is_guide, source_label, injection_flags, data_origin)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9::text[],$10) returning id`, [...values, origin]);
  if (!row) throw new AppError("not_found", "Document introuvable.");
  await index(tx, row.id, input);
  return { id: row.id, flags };
}

export async function setDocumentStatus(tx: Tx, id: string, status: "draft" | "validated" | "archived", userId: string | null) {
  const [doc] = await tx.query<{ injection_flags: string[] }>("select injection_flags from knowledge_documents where id=$1", [id]);
  if (!doc) throw new AppError("not_found", "Document introuvable.");
  if (status === "validated" && doc.injection_flags.length) {
    throw new AppError("conflict", "Ce document contient des instructions suspectes. Corrigez le texte avant de le valider.");
  }
  await tx.query(
    `update knowledge_documents set status=$2::doc_status, validated_at=case when $2='validated' then now() end,
       validated_by=$3, updated_at=now() where id=$1`,
    [id, status, status === "validated" ? userId : null],
  );
}

export const listDocuments = (tx: Tx) =>
  tx.query<DocumentRow>(
    `select id, slug, locale, domain, title, content, simple_summary, is_guide, status, source_label, injection_flags,
       version, validated_at, updated_at from knowledge_documents order by domain, slug, locale`);
