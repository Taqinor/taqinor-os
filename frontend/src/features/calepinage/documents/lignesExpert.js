/* ACAL1834 — en Expert, les cartes portent déjà « Télécharger », « Aperçu », l'attente, le motif et l'erreur de leur pièce : la ligne du
   panneau sous elles ne garde que ce que la carte n'a pas (langue, « Remettre », versions, liste de ce qui manque). */

/** ACAL228 — les cinq PDF du registre de remise (`REGISTRE_REMISE`, `views/remise_document.py`) proposent « Remettre ». */
const SORTIES_REMETTABLES = new Set([
  'planche_pdf', 'plan_pose_pdf', 'plan_toiture_pdf', 'plan_masse_pdf', 'note_calcul_pdf',
])

export const estRemettable = (sortie) => Boolean(sortie.disponible) && SORTIES_REMETTABLES.has(sortie.code)

/** Les pièces dont la carte livre EXACTEMENT le même fichier. La carte « Schéma électrique » n'en est pas : elle livre le schéma
    unifilaire, la ligne `plan_cablage` livre le plan de câblage. */
export const codesSurCarte = (cartes) => new Set(cartes.filter((c) => c.entree && !c.livre).map((c) => c.code))

/** L'erreur d'une remise a sa clé : elle s'écrit sous « Remettre », celle d'un téléchargement sur la carte. */
export const cleRemise = (code) => `remise:${code}`

export function erreursDeLaLigne(erreurs, code, surCartes) {
  const lues = [...((!surCartes.has(code) && erreurs[code]) || []), ...(erreurs[cleRemise(code)] || [])]
  return lues.length ? lues : null
}
