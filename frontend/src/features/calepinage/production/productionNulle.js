/* Lot 59 (rejeu 25, T4-X7-005) — LA réserve quand la simulation de la pose ne produit rien : une seule source de texte
   pour l'étape Résultats, l'étape Panneaux et la carte du lead. Les causes sont les `raison` SERVIES des contrôles
   électriques non conformes (`resultat/` → `electrique.verdicts`, ou `production_nulle.raisons` de la conception du
   lead, lues sur le même résultat) ; rien n'est calculé ici. */

export const TITRE_PRODUCTION_NULLE = 'La simulation ne trouve aucune production pour cette pose.'
const SANS_CAUSE = 'Le calcul ne nomme pas de cause : vérifiez le raccordement des panneaux à l’onduleur.'
export const GESTE_PRODUCTION_NULLE = 'Corrigez la longueur des chaînes ou l’onduleur à l’étape Électrique, puis relancez la simulation.'

/** Les raisons servies quand le P50 du résultat servi est ≤ 0 (sans doublon), sinon `null` (la pose produit). */
export function raisonsProductionNulle(resultat) {
  const p50 = resultat?.production?.total?.p50_kwh
  if (!(typeof p50 === 'number' && p50 <= 0)) return null
  return [...new Set((resultat?.electrique?.verdicts ?? [])
    .filter((v) => v?.conforme === false && typeof v.raison === 'string' && v.raison)
    .map((v) => v.raison))]
}

/** Les phrases des causes : « Cause : … . » par raison, ou la phrase sans cause nommée. */
export function causesProductionNulle(raisons) {
  return raisons.length > 0 ? raisons.map((r) => `Cause : ${r.charAt(0).toUpperCase()}${r.slice(1)}.`) : [SANS_CAUSE]
}
