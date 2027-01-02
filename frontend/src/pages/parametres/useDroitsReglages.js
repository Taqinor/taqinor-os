import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import { estResponsable } from '../../hooks/useHasPermission'
import { porteUnCodeDuModule } from '../../router/moduleGating'
import { CODES_CHANTIERS } from './droitsOnglets'

const sansAbonnement = () => () => {}

// `installations` : un rôle fin non administrateur doit porter un de ces codes.
const CODES_TERRAIN = [
  'installation_gerer', 'installation_export', 'intervention_gerer',
  'technicien_assign', 'approuver_demande_achat',
]

/** Une liste que le serveur refuse à ce rôle n'est pas demandée : l'écran le dit
 *  à sa place (`EchecLecture`), sans message d'erreur par-dessus. */
export const lectureSi = (permise, lire) => (
  permise ? lire() : Promise.reject({ response: { status: 403 } }))

/* TP-42 — ce que le SERVEUR accepte d'écrire dans les Paramètres, pour que
   chaque section masque les gestes refusés (même règle, jamais une garde) :
     admin          administrateur (`IsAdminRole`) ;
     decideur       palier administrateur ou responsable ;
     reglages       responsable ET `parametres_modifier` (ou compte sans rôle fin) ;
     equipesTerrain écriture des équipes terrain ;
     litCrm, litChantiers  lecture de ces modules (`LectureDuModule`).
   Le store est lu par son contexte (comme `useAccesMontant`) : hors store,
   tout est permis et le serveur tranche. */
export default function useDroitsReglages() {
  const store = useContext(ReactReduxContext)?.store
  const auth = useSyncExternalStore(store?.subscribe ?? sansAbonnement,
    () => (store ? store.getState().auth ?? null : null))
  if (!auth) {
    return {
      auth, admin: true, decideur: true, reglages: true, equipesTerrain: true,
      litCrm: true, litChantiers: true,
    }
  }
  const { role, role_nom: roleNom } = auth
  const codes = auth.permissions || []
  const admin = role === 'admin'
  const litTout = admin || (!roleNom && codes.length === 0)
  const decideur = admin || role === 'responsable'
  return {
    auth,
    admin,
    decideur,
    litCrm: litTout || porteUnCodeDuModule(codes, 'crm'),
    litChantiers: litTout || codes.some((c) => CODES_CHANTIERS.includes(c)),
    reglages: decideur && (codes.includes('parametres_modifier') || !roleNom),
    equipesTerrain: estResponsable(role, roleNom, codes) && roleNom !== 'Technicien'
      && (admin || !roleNom || CODES_TERRAIN.some((c) => codes.includes(c))),
  }
}
