// « Passée de Nouveau à Contacté » et « Annuler », en message flottant bleu nuit
// au bas de l'écran. La même fonction pour la liste, la vue par étape et la fiche.
import { toastWithUndo } from '../../../lib/toast'
import { STAGE_LABELS } from '../stages'

export const DUREE_ANNULER_MS = 10000

const PRESENTATION = {
  className: 'crm-jetons sg-annule',
  unstyled: true,
  position: 'bottom-center',
  closeButton: false,
}

/**
 * @param {string} de      étape quittée (clé de `stages.js`)
 * @param {string} vers    étape d'arrivée
 * @param {Function} onUndo l'écriture inverse : le changement, lui, est déjà fait
 */
export default function annulerEtape({ de, vers, onUndo }) {
  return toastWithUndo({
    message: `Passée de ${STAGE_LABELS[de] ?? de} à ${STAGE_LABELS[vers] ?? vers}`,
    duration: DUREE_ANNULER_MS,
    presentation: PRESENTATION,
    onUndo,
  })
}
