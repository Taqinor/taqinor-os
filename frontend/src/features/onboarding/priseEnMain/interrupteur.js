/* PEM45 — l'interrupteur `prise_en_main` éteint retire l'entrée de menu et la tuile de
   l'application : `/auth/me/` le sert dans `modules_desactives`. */
import { store } from '../../../store'

export const priseEnMainEteinte = () => (store.getState().auth.modulesDesactives || []).includes('prise_en_main')
