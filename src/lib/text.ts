const HAUSA: Record<string, string> = { ɓ: "b", ɗ: "d", ƙ: "k", ƴ: "y", "’": "'", "ʼ": "'" };

/** Minuscules, sans accents ni lettres crochues haoussa, espaces réduits. */
export const normalize = (s: string) =>
  s.toLowerCase().replace(/[ɓɗƙƴ’ʼ]/g, (c) => HAUSA[c]!).normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/œ/g, "oe").replace(/\s+/g, " ").trim();
