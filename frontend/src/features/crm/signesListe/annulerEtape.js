// « Passée de Nouveau à Contacté » et « Annuler », en message flottant bleu nuit
// au bas de l'écran. La même fonction pour la liste, la vue par étape et la fiche.
import { toast } from '../../../ui/Toaster'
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
 * @param {string} [message]     remplace « Passée de X à Y » (déplacement en masse)
 * @param {string} [description] précision sous le message
 */
// Un seul « Annuler » d'étape à la fois : le serveur ne défait que le DERNIER déplacement, le message du précédent se retire.
let dernier = null

/** Retire le message « Annuler » encore affiché. À appeler dès qu'un nouveau déplacement PART : pendant son envoi,
 *  « Annuler » du précédent serait refusé par le serveur. */
export function retirerAnnulerEtape() {
  if (dernier != null) toast.dismiss(dernier)
  dernier = null
}

export default function annulerEtape({ de, vers, onUndo, message, description }) {
  retirerAnnulerEtape()
  dernier = toastWithUndo({
    message: message ?? `Passée de ${STAGE_LABELS[de] ?? de} à ${STAGE_LABELS[vers] ?? vers}`,
    description,
    duration: DUREE_ANNULER_MS,
    presentation: PRESENTATION,
    onUndo,
  })
  return dernier
}
