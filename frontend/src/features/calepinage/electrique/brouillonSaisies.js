/* R105-1 — la saisie électrique PAS ENCORE enregistrée, gardée dans l'onglet (`sessionStorage`) : l'étape se démonte quand on
   en change, la saisie refusée ou incomplète est rendue au retour. L'entrée d'où elle est partie voyage avec elle, pour
   voir au retour ce qui a changé ailleurs. Stockage indisponible : rien n'est gardé, rien n'est promis. */
import { ecrireStockage, retirerStockage } from '../../../lib/stockageBestEffort'
import { depuisEntree } from './SaisiesElectriques.helpers'

const cleBrouillon = (id) => `calepinage_saisies_electriques:${id}`

/** `{entree, saisie}` gardés pour ce calepinage, ou `null`. */
export function lireBrouillonSaisies(id) {
  try {
    const garde = JSON.parse(window.sessionStorage.getItem(cleBrouillon(id)))
    if (!garde?.entree || !garde.saisie) return null
    return { entree: garde.entree, saisie: { ...depuisEntree(garde.entree), ...garde.saisie } }
  } catch {
    return null // illisible ou stockage bloqué : l'écran repart des valeurs enregistrées
  }
}

/** Garde la saisie, ou l'efface (`null`) quand tout est enregistré. */
export function garderBrouillonSaisies(id, garde) {
  return garde
    ? ecrireStockage('session', cleBrouillon(id), JSON.stringify(garde))
    : retirerStockage('session', cleBrouillon(id))
}
