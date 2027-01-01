/* L5F-232 — réglage « Raccourcis clavier » : éteint les touches SEULES de la
   fiche du lead (j, k, d, n). Propre à cet appareil, comme les autres réglages
   d'affichage (localStorage, cf. pages/preferences/prefs.js) ; allumé par
   défaut. Lu à CHAQUE frappe : le changement vaut tout de suite, sans
   rechargement. */
import { ecrireStockage } from '../../../lib/stockageBestEffort'

export const CLE_RACCOURCIS = 'taqinor.raccourcisFiche'

export function lireRaccourcis() {
  try {
    return window.localStorage.getItem(CLE_RACCOURCIS) !== '0'
  } catch {
    return true
  }
}

export function ecrireRaccourcis(actifs) {
  return ecrireStockage('local', CLE_RACCOURCIS, actifs ? '1' : '0')
}
