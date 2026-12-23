import { normalize } from "@/lib/text";
import { withActor } from "../db";
import { embeddings, toVector } from "./embed";

export interface Passage {
  documentId: string; slug: string; title: string; domain: string; source: string;
  content: string; simpleSummary: string | null; validatedAt: string; score: number;
}

/** Mots-outils que le dictionnaire français ne filtre plus une fois les accents retirés. */
const STOP = new Set("ete etre avoir faire fait dois doit faut peux peut puis veux voudrais quoi comment pourquoi quel quelle quels quelles est-ce svp bonjour merci".split(" "));

/** En dessous de ce score, l'assistant doit dire qu'il n'a pas d'information validée. */
export const MIN_SCORE = 0.3;

/**
 * Recherche hybride : plein texte PostgreSQL + similarité vectorielle.
 * S'exécute avec l'acteur « public » : la RLS garantit que seuls les documents validés sont lus.
 * Ce module cherche et classe ; il ne décide d'aucune étape du parcours (voir workflow/).
 */
export async function searchKnowledge(query: string, opts: { locale: string; domain?: string | null; limit?: number }): Promise<Passage[]> {
  const terms = [...new Set(normalize(query).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)))].slice(0, 24);
  if (!terms.length) return [];
  const [vec] = await embeddings().embed([terms.join(" ")]);
  return withActor({ kind: "public" }, async (tx) => {
    const rows = await tx.query<Omit<Passage, "score"> & { lexical: number; coverage: number; vector: number; same_domain: boolean }>(
      `with q as (select to_tsquery('french', $1) as tsq, $2::vector as v),
       docs as (select * from knowledge_documents where locale = $3 and status = 'validated'),
       chunks as (select c.* from knowledge_chunks c join docs d on d.id = c.document_id),
       -- poids d'un mot : plus il est rare dans la base, plus il est discriminant
       lex as (select l, ln(1 + (select count(*) from chunks)::float8 / (0.5 + (select count(*) from chunks c where l = any (tsvector_to_array(c.tsv))))) as w
               from unnest(tsvector_to_array(to_tsvector('french', $1))) l)
       select d.id as "documentId", d.slug, d.title, d.domain, d.source_label as source, d.content,
              d.simple_summary as "simpleSummary", to_char(d.validated_at, 'YYYY-MM-DD') as "validatedAt",
              max(ts_rank_cd(c.tsv, q.tsq, 32))::float8 as lexical,
              max(coalesce((select sum(w) from lex where l = any (tsvector_to_array(c.tsv))) / (select sum(w) from lex), 0))::float8 as coverage,
              max(1 - (c.embedding <=> q.v))::float8 as vector,
              (d.domain = $4) as same_domain
       from chunks c join docs d on d.id = c.document_id cross join q
       group by d.id, d.slug, d.title, d.domain, d.source_label, d.content, d.simple_summary, d.validated_at`,
      [terms.join(" | "), toVector(vec!), opts.locale, opts.domain ?? ""],
    );
    return rows
      .map(({ lexical, coverage, vector, same_domain, ...p }) => ({
        ...p, score: 0.2 * Math.min(1, lexical * 1.6) + 0.4 * coverage + 0.4 * Math.max(0, vector) + (same_domain ? 0.2 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, opts.limit ?? 3);
  });
}

/** Document précis désigné par un workflow (procédure guidée, message de référence). */
export async function getValidatedDocument(slug: string, locale: string): Promise<Passage | null> {
  return withActor({ kind: "public" }, async (tx) => {
    const [row] = await tx.query<Passage>(
      `select id as "documentId", slug, title, domain, source_label as source, content, simple_summary as "simpleSummary",
              to_char(validated_at, 'YYYY-MM-DD') as "validatedAt", 1::float8 as score
       from knowledge_documents where slug = $1 and status = 'validated' and locale in ($2, 'fr')
       order by (locale = $2) desc limit 1`, [slug, locale]);
    return row ?? null;
  });
}
