import { config } from "../config";
import { checkOutput } from "../security/output-guard";
import { localProvider } from "./local-provider";
import { OpenModelProvider } from "./open-model-provider";
import type { LlmProvider } from "./types";

let override: LlmProvider | null = null;
let remote: LlmProvider | null = null;
/** Réservé aux tests. */
export const setProviderForTests = (p: LlmProvider | null) => void (override = p);

function primary(): LlmProvider {
  if (override) return override;
  if (!config.modelUrl) return localProvider;
  return (remote ??= new OpenModelProvider(config.modelUrl, config.modelName));
}
export const providerName = () => primary().name;

/**
 * Appelle le fournisseur configuré, contrôle sa sortie, et se replie sur le moteur local en cas d'erreur,
 * de refus ou de réponse interdite. `provider` indique toujours qui a réellement répondu.
 */
export async function runAi<T>(fn: (p: LlmProvider) => Promise<T>, textOf?: (v: T) => string | null): Promise<{ value: T; provider: string }> {
  const p = primary();
  if (p !== localProvider) {
    try {
      const value = await fn(p);
      const violations = checkOutput(textOf?.(value) ?? "");
      if (!violations.length) return { value, provider: p.name };
      console.warn(`[ia] réponse de ${p.name} rejetée : ${violations.join(", ")}`);
    } catch (e) {
      // Type d'erreur seulement : le message pourrait contenir des propos du client.
      console.warn(`[ia] ${p.name} indisponible (${e instanceof Error ? e.constructor.name : "erreur"}), repli local`);
    }
  }
  return { value: await fn(localProvider), provider: localProvider.name };
}
