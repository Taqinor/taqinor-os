import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import { peutLireInterventions } from '../../../hooks/useHasPermission'

const sansAbonnement = () => () => {}

export const PHOTOS_RESERVEES = 'Photos réservées à l’équipe du chantier'

/* Vrai quand le serveur refuse les photos du chantier à ce compte : aucun code du module Chantiers (`LectureDuModule`,
   `records.serializers.module_refuse` ; Admin Ventes, Commercial). L'écran le dit alors sans demander l'image.
   Profil pas encore connu, ou rendu sans store : faux, le serveur reste le seul juge. */
export default function usePhotosReservees() {
  const store = useContext(ReactReduxContext)?.store
  const auth = useSyncExternalStore(store?.subscribe ?? sansAbonnement, () => (store ? store.getState().auth : undefined))
  return !!auth && !peutLireInterventions({ ...auth, user: { portee: 'interne' } })
}
