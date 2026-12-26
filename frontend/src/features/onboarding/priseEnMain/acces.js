import { useContext, useMemo } from 'react'
import { ReactReduxContext } from 'react-redux'
import { estAutoriseEntree } from '../../../router/moduleGating'
import crm from '../../crm/module.config'
import ventes from '../../ventes/module.config'
import visites from '../../visites/module.config'
import { chemin } from './commun'

/* La garde de la route (module.config), celle que le routeur applique à CE compte. Seuls les modules
   d'un geste de bureau sont lus (tout le registre tirerait chaque module dans la coquille). */
const ROUTES = [crm, ventes, visites].flatMap((c) => c.routes ?? [])
function ouvrable(vers, auth) {
  const route = ROUTES.find((r) => r.path === vers)
  return !route?.roles || estAutoriseEntree(route, auth.role || 'normal', auth.permissions, auth.role_nom)
}

/* Z18 — une destination n'est proposée que si le compte peut l'ouvrir (« Commercial terrain » reçoit
   « Planifier une visite » sans `crm_voir`). Sinon : les visites pour un geste de visite, à défaut
   l'accueil. `detourne` : ni la fiche d'exemple ni le repère de l'écran d'origine. */
function pourLeCompte(donnees, auth) {
  if (!auth?.role || !auth.permissions || !donnees?.paliers) return donnees // droits pas encore servis
  let change = false
  const paliers = donnees.paliers.map((p) => ({
    ...p,
    gestes: p.gestes.map((g) => {
      if (ouvrable(chemin(g), auth)) return g
      change = true
      const visite = g.cle.endsWith('_visite') && ouvrable('/visites', auth)
      return { ...g, chemin: visite ? '/visites' : '/apps', detourne: true }
    }),
  }))
  return change ? { ...donnees, paliers } : donnees
}

// Sans magasin (composant posé seul), rien n'est changé.
export function usePourLeCompte(donnees) {
  const auth = useContext(ReactReduxContext)?.store.getState().auth
  return useMemo(() => pourLeCompte(donnees, auth), [donnees, auth])
}
