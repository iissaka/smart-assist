/**
 * Next.js sait se rabattre sur son compilateur WebAssembly quand le module natif est indisponible
 * (par exemple bloqué par une règle de contrôle d'applications Windows), mais il ne le cherche pas
 * dans node_modules sous Windows et tente un téléchargement. On place donc le paquet déjà installé,
 * et vérifié par package-lock.json, dans le dossier de repli prévu par Next.js.
 */
import { cpSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
try {
  const from = dirname(require.resolve("@next/swc-wasm-nodejs/package.json"));
  const to = join(dirname(require.resolve("next/package.json")), "wasm", "@next", "swc-wasm-nodejs");
  if (!existsSync(join(to, "wasm.js"))) cpSync(from, to, { recursive: true });
} catch (e) {
  console.warn("Compilateur WebAssembly de repli non préparé :", e.message);
}
