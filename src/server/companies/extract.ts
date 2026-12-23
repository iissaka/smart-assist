import { strFromU8, unzipSync } from "fflate";
import { AppError } from "../errors";

/** Extrait de fichier prêt pour la recherche. `row` : ligne de tableau, `qa` : question et sa réponse. */
export interface Extract { kind: "text" | "row" | "qa"; context: string; heading: string; content: string }
type Block = { kind: "title"; text: string; level: number } | { kind: "text"; text: string } | { kind: "table"; rows: string[][] };

export const ACCEPTED = [".pdf", ".docx", ".xlsx", ".csv", ".txt", ".md"];
export const MAX_FILE = 10 * 1024 * 1024;
const MAX_XML = 60 * 1024 * 1024, MAX_PASSAGES = 4000, MAX_CHARS = 900;

/** Lit un fichier déposé par une entreprise et le découpe en réponses possibles. */
export async function readFile(name: string, bytes: Uint8Array): Promise<Extract[]> {
  const ext = name.toLowerCase().match(/\.[a-z]+$/)?.[0] ?? "";
  if (!ACCEPTED.includes(ext)) throw new AppError("bad_request", "Format non pris en charge. Déposez un fichier PDF, Word (.docx), Excel (.xlsx), CSV ou texte.");
  if (bytes.length > MAX_FILE) throw new AppError("bad_request", "Fichier trop lourd : 10 Mo au maximum.");
  let blocks: Block[];
  try {
    blocks = ext === ".pdf" ? await pdf(bytes) : ext === ".docx" ? docx(bytes) : ext === ".xlsx" ? xlsx(bytes)
      : ext === ".csv" ? [{ kind: "table", rows: csv(decode(bytes)) }] : fromLines(decode(bytes).split(/\r?\n/));
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError("bad_request", "Ce fichier est illisible ou protégé. Ouvrez-le, enregistrez-le à nouveau, puis réessayez.");
  }
  const out = segment(blocks).slice(0, MAX_PASSAGES);
  if (!out.length) {
    throw new AppError("bad_request", ext === ".pdf"
      ? "Aucun texte trouvé dans ce PDF. C'est sans doute un document scanné : déposez la version Word ou un PDF avec du texte."
      : "Aucun texte trouvé dans ce fichier.");
  }
  return out;
}

const tidy = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, "").replace(/[ \t\u00a0]+/g, " ").trim();
function decode(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}

// ───────────── Texte ─────────────
const BULLET = /^([-*•▪◦–]|\d{1,2}[.)])\s+/;
const words = (s: string) => s.split(/\s+/).length;
const isQuestion = (l: string) => /\?\s*$/.test(l) && l.length <= 200;
/** Ligne courte, sans ponctuation finale : probablement un titre. */
const looksTitle = (l: string) => l.length <= 80 && words(l) <= 10 && !/[.,;!…]$/.test(l) && !BULLET.test(l) && !/:\s*\S/.test(l) && !/^\W*\d[\d\s.,:/hH-]*\W*$/.test(l) && /\p{L}{2}/u.test(l);

function fromLines(raw: string[]): Block[] {
  const out: Block[] = [];
  const groups: string[][] = [[]];
  for (const line of raw.map(tidy)) { if (line) groups.at(-1)!.push(line); else if (groups.at(-1)!.length) groups.push([]); }
  for (const [g, lines] of groups.entries()) {
    let text: string[] = [];
    const flush = () => { if (text.length) out.push({ kind: "text", text: text.join("\n") }); text = []; };
    for (const [i, line] of lines.entries()) {
      const md = line.match(/^(#{1,6})\s+(.*)$/);
      const q = line.replace(/^(q|question)\s*\d*\s*[:.)-]\s*/i, "");
      if (md) { flush(); out.push({ kind: "title", text: md[2]!.replace(/[#*_]+$/, ""), level: md[1]!.length }); }
      else if (isQuestion(q) && (q !== line || i === 0 || !text.length || isQuestion(text.at(-1)!) || lines.length > i + 1)) { flush(); out.push({ kind: "title", text: q.replace(BULLET, ""), level: 9 }); }
      else if (i === 0 && looksTitle(line) && (lines.length > 1 || groups[g + 1]?.length)) out.push({ kind: "title", text: line.replace(/\s*:$/, ""), level: lines.length > 1 ? 3 : 2 });
      else text.push(line.replace(/^(r|rep|réponse|reponse)\s*[:.)-]\s*/i, "").replace(/\*\*/g, ""));
    }
    flush();
  }
  return out;
}

function csv(text: string): string[][] {
  const head = text.slice(0, text.indexOf("\n") + 1 || undefined);
  const sep = [";", "\t", ","].map((s) => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell); cell = ""; rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

// ───────────── Word et Excel : des archives de fichiers XML ─────────────
function unzip(bytes: Uint8Array, keep: RegExp): Record<string, string> {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (!keep.test(f.name)) return false;
      total += f.originalSize;
      if (total > MAX_XML) throw new AppError("bad_request", "Fichier trop volumineux une fois ouvert.");
      return true;
    },
  });
  return Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strFromU8(v)]));
}
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescape = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, hex: string, dec: string, name: string) =>
  name ? (ENTITIES[name] ?? m) : String.fromCodePoint(Math.min(0x10ffff, parseInt(hex ?? dec, hex ? 16 : 10))));

function docx(bytes: Uint8Array): Block[] {
  const xml = unzip(bytes, /^word\/document\.xml$/)["word/document.xml"];
  if (!xml) throw new Error("docx");
  const textOf = (x: string) => tidyLines(unescape([...x.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g)].map((m) => m[2] ? (m[2] === "tab" ? " " : "\n") : m[1]!).join("")));
  const out: Block[] = [];
  let loose: string[] = [];
  const flush = () => { if (loose.length) out.push(...fromLines(loose)); loose = []; };
  for (const [part] of xml.replace(/<w:p(?:\s[^>]*)?\/>/g, "").matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[\s>][\s\S]*?<\/w:p>/g)) {
    if (part.startsWith("<w:tbl>")) {
      flush();
      out.push({ kind: "table", rows: [...part.matchAll(/<w:tr[\s>][\s\S]*?<\/w:tr>/g)].map(([r]) => [...r.matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map(([c]) => [...c.matchAll(/<w:p[\s>][\s\S]*?<\/w:p>/g)].map(([p]) => textOf(p)).filter(Boolean).join(" "))) });
      continue;
    }
    const text = textOf(part);
    if (!text) continue;
    const style = part.match(/<w:pStyle w:val="(?:heading|titre|title|berschrift)\s*(\d?)/i);
    if (style && text.length <= 160) { flush(); out.push({ kind: "title", text, level: isQuestion(text) ? 9 : Number(style[1] || 1) }); }
    else if (/<w:numPr>/.test(part)) loose.push(`• ${text}`);
    else loose.push("", ...text.split("\n"));
  }
  flush();
  return out;
}
const tidyLines = (s: string) => s.split("\n").map(tidy).filter(Boolean).join("\n");

const COLUMN = (ref: string) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
function xlsx(bytes: Uint8Array): Block[] {
  const f = unzip(bytes, /^xl\/(workbook\.xml|sharedStrings\.xml|styles\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet\d+\.xml)$/);
  const strings = [...(f["xl/sharedStrings.xml"] ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(([, x]) => unescape([...x!.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => m[1]!).join("")));
  // Une date ou une heure est un nombre : seul son format dit comment l'écrire.
  const styles = f["xl/styles.xml"] ?? "";
  const custom = new Map([...styles.matchAll(/<numFmt [^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map((m) => [m[1]!, m[2]!.replace(/&quot;[^&]*&quot;|\[[^\]]*\]|\\./g, "")]));
  const isDate = [...(styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? "").matchAll(/<xf [^>]*numFmtId="(\d+)"/g)].map(([, id]) => /^(1[4-9]|2[0-2]|4[5-7])$/.test(id!) || /[ymdhs]/i.test(custom.get(id!) ?? ""));
  const asDate = (n: number) => {
    const d = new Date(Math.round((n - 25569) * 86_400_000)), two = (x: number) => String(x).padStart(2, "0");
    const day = `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`, hour = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
    return n < 1 ? hour : Number.isInteger(n) ? day : `${day} ${hour}`;
  };
  const rels = new Map([...(f["xl/_rels/workbook.xml.rels"] ?? "").matchAll(/<Relationship [^>]*>/g)].map(([r]) => [r.match(/ Id="([^"]+)"/)?.[1], r.match(/ Target="([^"]+)"/)?.[1]?.replace(/^\/?(xl\/)?/, "xl/")]));
  const sheets = [...(f["xl/workbook.xml"] ?? "").matchAll(/<sheet [^>]*>/g)].filter(([s]) => !/state="(very)?hidden"/i.test(s));
  const out: Block[] = [];
  for (const [s] of sheets) {
    const xml = f[rels.get(s.match(/ r:id="([^"]+)"/)?.[1]) ?? ""];
    if (!xml) continue;
    const rows = [...xml.matchAll(/<row[\s>][\s\S]*?<\/row>/g)].map(([r]) => {
      const cells: string[] = [];
      for (const [, attrs, inner] of r.replace(/<c [^>]*\/>/g, "").matchAll(/<c ([^>]*)>([\s\S]*?)<\/c>/g)) {
        const type = attrs!.match(/\bt="(\w+)"/)?.[1], v = inner!.match(/<v>([^<]*)<\/v>/)?.[1] ?? "";
        const col = COLUMN(attrs!.match(/\br="([A-Z]+\d+)"/)?.[1] ?? "A1");
        if (col > 200) continue;
        cells[col] = type === "s" ? (strings[Number(v)] ?? "") : type === "inlineStr" ? unescape([...inner!.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => m[1]!).join(""))
          : type === "b" ? (v === "1" ? "Oui" : "Non") : v && type !== "str" && isDate[Number(attrs!.match(/\bs="(\d+)"/)?.[1] ?? -1)] ? asDate(Number(v)) : type ? unescape(v) : v && String(Number(Number(v).toPrecision(12)));
      }
      return Array.from(cells, (c) => c ?? "");
    });
    const name = unescape(s.match(/ name="([^"]+)"/)?.[1] ?? "");
    out.push({ kind: "title", text: /^(feuil|sheet|feuille)\s*\d*$/i.test(name) ? "" : name, level: 1 }, { kind: "table", rows });
  }
  return out;
}

// ───────────── PDF ─────────────
async function pdf(bytes: Uint8Array): Promise<Block[]> {
  const { getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(bytes));
  if (doc.numPages > 400) throw new AppError("bad_request", "Ce PDF dépasse 400 pages. Découpez-le en plusieurs fichiers.");
  interface Line { text: string; size: number; y: number; end: number }
  const pages: Line[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items as { str?: string; transform: number[]; width: number; hasEOL: boolean }[];
    const lines: Line[] = [];
    for (const it of items) {
      if (it.str === undefined) continue;
      const x = it.transform[4]!, y = it.transform[5]!, size = Math.hypot(it.transform[2]!, it.transform[3]!);
      const last = lines.at(-1);
      if (last && Math.abs(last.y - y) < size * 0.4) {
        // Un grand espace sépare deux colonnes d'un tableau.
        last.text += (x - last.end > size * 1.5 && it.str.trim() ? " : " : x - last.end > size * 0.15 ? " " : "") + it.str;
        last.end = Math.max(last.end, x + it.width);
      } else if (it.str.trim()) lines.push({ text: it.str, size, y, end: x + it.width });
    }
    pages.push(lines.filter((l) => tidy(l.text)));
  }
  await doc.cleanup();
  const sizes = pages.flat().flatMap((l) => Array(Math.ceil(l.text.length / 20)).fill(l.size) as number[]).sort((a, b) => a - b);
  const body = sizes[sizes.length >> 1] ?? 10;
  // En-têtes et pieds répétés sur la plupart des pages : sans intérêt pour une réponse.
  const seen = new Map<string, number>();
  for (const p of pages) for (const t of new Set(p.map((l) => l.text.replace(/\d+/g, "#").trim()))) seen.set(t, (seen.get(t) ?? 0) + 1);
  const repeated = (t: string) => pages.length >= 3 && (seen.get(t.replace(/\d+/g, "#").trim()) ?? 0) > pages.length * 0.6;

  const out: Block[] = [];
  let loose: string[] = [];
  const flush = () => { if (loose.length) out.push(...fromLines(loose)); loose = []; };
  for (const page of pages) {
    let prev: Line | null = null;
    for (const l of page) {
      const text = tidy(l.text);
      if (repeated(l.text) || /^(page )?\d+( ?(\/|sur) ?\d+)?$/i.test(text)) continue;
      if (l.size > body * 1.12 && text.length <= 120) {
        flush();
        const title = out.at(-1);
        if (title?.kind === "title" && prev && prev.size === l.size && prev.y - l.y < l.size * 1.8) title.text += ` ${text}`; // titre sur deux lignes
        else out.push({ kind: "title", text, level: isQuestion(text) ? 9 : l.size > body * 1.5 ? 1 : 2 });
      } else {
        const gap = prev ? prev.y - l.y : 0;
        const last = loose.at(-1);
        if (gap > l.size * 1.75 || gap < 0) loose.push("", text);
        // Ligne coupée par la marge : la phrase continue.
        else if (last && last.length > 55 && !/[.!?:;]$/.test(last) && !BULLET.test(text)) loose[loose.length - 1] = last.endsWith("-") ? last.slice(0, -1) + text : `${last} ${text}`;
        else loose.push(text);
      }
      prev = l;
    }
  }
  flush();
  return out;
}

// ───────────── Découpage en réponses ─────────────
export function segment(blocks: Block[]): Extract[] {
  const out: Extract[] = [];
  const path: { text: string; level: number }[] = [];
  let buf: string[] = [];
  const flush = () => {
    if (!buf.length) return;
    const title = path.at(-1);
    const context = path.slice(0, -1).map((p) => p.text).join(" › ");
    for (const content of split(buf.join("\n\n"))) out.push({ kind: title?.level === 9 ? "qa" : "text", context, heading: title?.text ?? "", content });
    buf = [];
  };
  for (const b of blocks) {
    if (b.kind === "text") { const t = tidyLines(b.text); if (t) buf.push(t); continue; }
    flush();
    if (b.kind === "title") {
      const text = tidy(b.text).slice(0, 200);
      while (path.length && path.at(-1)!.level >= b.level) path.pop();
      if (text) path.push({ text, level: b.level });
      continue;
    }
    out.push(...table(b.rows, path.map((p) => p.text).join(" › ")));
  }
  flush();
  return out;
}

function table(raw: string[][], context: string): Extract[] {
  const rows = raw.map((r) => r.map(tidy)).filter((r) => r.some(Boolean));
  const start = rows.findIndex((r) => r.filter(Boolean).length >= 2);
  if (start < 0) return rows.map((r) => ({ kind: "text" as const, context, heading: "", content: r.join(" ").trim() }));
  const head = rows[start]!;
  const data = rows.slice(start + 1);
  // Tableau de questions et réponses : la forme la plus simple à préparer pour une entreprise.
  const q = head.findIndex((h) => /^questions?$/i.test(h)), a = head.findIndex((h) => /^(r[ée]ponses?|answers?)$/i.test(h));
  if (q >= 0 && a >= 0) return data.filter((r) => r[q] && r[a]).map((r) => ({ kind: "qa", context, heading: r[q]!, content: r[a]! }));
  // Sans ligne de titres (« Lundi | 8h - 18h »), chaque ligne se lit telle quelle.
  const titled = data.length > 0 && head.every((h) => !/\d/.test(h)) && head.length > 1;
  return (titled ? data : rows.slice(start)).map((r) => {
    const first = r.findIndex(Boolean);
    const rest = r.map((v, i) => (i === first || !v ? "" : titled && head[i] ? `${head[i]} : ${v}` : v)).filter(Boolean);
    return { kind: "row", context: [context, titled ? head[first] : ""].filter(Boolean).join(" › "), heading: r[first]!.slice(0, 200), content: rest.join("\n") || r[first]! };
  });
}

/** Coupe un long passage entre deux paragraphes, ou à défaut entre deux phrases. */
function split(text: string): string[] {
  const parts: string[] = [];
  let cur = "";
  for (const piece of text.split(/\n\n/).flatMap((p) => (p.length > MAX_CHARS ? p.match(/[^.!?\n]+(?:[.!?]+|\n|$)\s*/g) ?? [p] : [`${p}\n\n`]))) {
    if (cur && cur.length + piece.length > MAX_CHARS) { parts.push(cur.trim()); cur = ""; }
    cur += piece;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.flatMap((p) => (p.length > MAX_CHARS * 2 ? p.match(/[\s\S]{1,900}/g)! : [p]));
}
