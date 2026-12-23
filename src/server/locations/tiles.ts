import { promises as fs } from "node:fs";
import path from "node:path";
import { config } from "../config";

const FRESH_MS = 30 * 86_400_000;
/** Borne les téléchargements quotidiens : personne ne peut remplir le disque, ni surcharger le fournisseur de cartes. */
const DAILY_MAX = 1500;

const running = new Map<string, Promise<Buffer | null>>();
let day = "", downloaded = 0;

const isPng = (b: Buffer) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47;

async function download(z: number, x: number, y: number, file: string): Promise<Buffer | null> {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; downloaded = 0; }
  if (downloaded >= DAILY_MAX) return null;
  downloaded++;
  try {
    const url = config.mapTiles.replace("{z}", `${z}`).replace("{x}", `${x}`).replace("{y}", `${y}`);
    const res = await fetch(url, { headers: { "user-agent": "service-point-map/1.0" }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!res.ok) return null;
    const image = Buffer.from(await res.arrayBuffer());
    if (!isPng(image)) return null;
    // Écriture puis renommage : une coupure ne laisse jamais d'image incomplète.
    const draft = `${file}.${process.pid}.tmp`;
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(draft, image);
    await fs.rename(draft, file);
    return image;
  } catch { return null; }
}

/** Image de carte, gardée sur le serveur après sa première consultation. Sans Internet, l'image gardée sert encore, même ancienne. */
export async function mapTile(z: number, x: number, y: number): Promise<Buffer | null> {
  if (![z, x, y].every(Number.isInteger) || z < 0 || z > 19 || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) return null;
  const file = path.join(config.mapDir, `${z}`, `${x}`, `${y}.png`);
  const kept = await fs.readFile(file).catch(() => null);
  if (kept && Date.now() - (await fs.stat(file)).mtimeMs < FRESH_MS) return kept;
  let job = running.get(file);
  if (!job) { job = download(z, x, y, file).finally(() => running.delete(file)); running.set(file, job); }
  return (await job) ?? kept;
}
