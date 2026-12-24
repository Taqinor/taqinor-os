// Lot 69 — la garde de sortie INTERNE de l'atelier (pages/ventes/ToitureDesign.jsx) ; `useDirtyGuard` ne couvre que l'onglet.
import { useRef } from 'react'
import { useNavigationGuard } from '../../../hooks/useNavigationGuard'
import { confirmLeaveIfDirty } from '../../../ui/useDirtyGuard'

const PERTE = 'La conception porte des modifications non enregistrées'
const DELAI_SORTIE_MS = 1000

/**
 * Retour du navigateur, barre latérale, palette : une question si `aPerdre()` (mesuré à l'instant de la sortie, pas au dernier
 * sondage). Les étapes de l'atelier vivent dans `?onglet=`, sous le même chemin : elles restent libres.
 *
 * Rend `quitter(destination)`, le geste des boutons (« ‹ Calepinages », « Quitter ») : il pose SA question, et la navigation
 * qu'il lance ensuite n'en pose pas une seconde. Cette dispense expire (un Retour sans historique ne mène nulle part).
 */
export function useGardeSortie(aPerdre, navigate) {
  const confirmeeRef = useRef(false)
  useNavigationGuard(() => !confirmeeRef.current && aPerdre(), `${PERTE} : elles seront perdues si vous quittez.`)
  return (destination) => {
    confirmLeaveIfDirty(aPerdre(), `${PERTE} — fermer quand même ?`).then((ok) => {
      if (!ok) return
      confirmeeRef.current = true
      globalThis.setTimeout(() => { confirmeeRef.current = false }, DELAI_SORTIE_MS)
      navigate(destination)
    })
  }
}
