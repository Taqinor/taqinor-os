/* « Ma prise en main » est-elle allumée pour la société ? Même source que `useModuleActif`
   (`modules_desactives` de `/auth/me/`), lue par le CONTEXTE du store comme `useDroitMetier` :
   les écrans du terrain se rendent aussi sans <Provider>. Sans store : allumée. */
import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import { isModuleDisabled, selectModulesDesactives } from '../../../router/moduleGating'

const sansAbonnement = () => () => {}

export default function useFonctionAllumee() {
  const store = useContext(ReactReduxContext)?.store
  return useSyncExternalStore(store?.subscribe ?? sansAbonnement, () => {
    const etat = store?.getState()
    return !etat?.auth || !isModuleDisabled(selectModulesDesactives(etat), 'prise_en_main')
  })
}
