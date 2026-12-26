/** Une date d'axe toutes les n colonnes : le pas voulu, élargi par multiples tant que deux dates seraient à moins de `min` pixels. */
export function labelEvery(every: number, step: number, min = 56): number {
  return every * Math.max(1, Math.ceil(min / (every * step)));
}
