import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import useDroitMetier from '../sav/useDroitMetier'
import { LECTURE_CHANTIERS } from './gardesLecture'

const sansAbonnement = () => () => {}

/** Le compte lit-il les chantiers en entier (planning, matériel d'un chantier) ? La règle de
    `LECTURE_CHANTIERS` DANS un écran : le code de lecture du module, ou un rôle système que le
    serveur sert sans ce code (Admin Ventes). Store lu par son contexte, comme `useDroitMetier`. */
export default function useLitChantiers() {
  const lit = useDroitMetier('installation_voir')
  const store = useContext(ReactReduxContext)?.store
  const roleNom = useSyncExternalStore(store?.subscribe ?? sansAbonnement,
    () => store?.getState().auth?.role_nom ?? null)
  return lit || LECTURE_CHANTIERS.permRepliPalier.nomsDeRole.includes(roleNom)
}
