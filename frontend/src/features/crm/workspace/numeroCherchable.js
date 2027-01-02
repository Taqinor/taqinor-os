/* L5F-185 — sous 8 chiffres, un numéro ne désigne personne : on ne cherche pas de doublon sur lui. */
export function numeroCherchable(telephone) {
  return String(telephone ?? '').replace(/\D/g, '').length >= 8 ? telephone : ''
}
