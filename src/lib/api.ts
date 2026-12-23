export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly status: number) { super(message); }
}

/** Appel JSON unique côté navigateur : toute erreur porte un message affichable. */
export async function api<T = unknown>(path: string, data?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, data === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  } catch {
    throw new ApiError("offline", "Connexion impossible. Vérifiez votre réseau, puis réessayez.", 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(json?.error?.code ?? "internal", json?.error?.message ?? "Une erreur est survenue. Réessayez.", res.status);
  return json as T;
}
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Une erreur est survenue. Réessayez.");
