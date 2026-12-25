import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'

const sansAbonnement = () => () => {}

/* D-CHL5-67 / D-CHL5-69 — que montre l'écran à la place d'un réglage d'argent ?
   Miroir de `apps/parametres/montants_reglages.py::cles_reservees` : `ventes_voir` ET
   `prix_vente_voir`, un compte hérité sans rôle fin gardant l'accès ; `administrateur` (prix
   cible, commission, récompense) exige en plus le palier administrateur.
     'visible' : la valeur ; 'reserve' : le mot « réservé » ; 'absent' (Technicien) : rien.
   La réponse vient du droit, jamais de la présence de la clé dans ce que le serveur sert.
   Le store est lu par son contexte (même règle que `useDroitMetier`) : hors store, visible. */
export default function useAccesMontant({ administrateur = false } = {}) {
  const store = useContext(ReactReduxContext)?.store
  const auth = useSyncExternalStore(store?.subscribe ?? sansAbonnement,
    () => (store ? store.getState().auth ?? null : null))
  if (!auth) return 'visible'
  const codes = auth.permissions || []
  const voit = codes.length === 0 || (codes.includes('ventes_voir') && codes.includes('prix_vente_voir'))
  if (voit && (!administrateur || auth.role === 'admin')) return 'visible'
  return auth.role_nom === 'Technicien' ? 'absent' : 'reserve'
}
