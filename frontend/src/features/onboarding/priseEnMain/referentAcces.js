/* PEM42 — QUI j'accompagne : UNE lecture de `suivi/` par compte et par session, et
   seulement quand /auth/me/ dit `accompagne` (rien si la fonction est éteinte).
   403 et 404 (le Directeur a retiré l'accord entre-temps) valent « personne ». */
import api from '../../../api/axios'

let memoire = null

const abonnes = new Set()
export const oublierSuivis = () => { memoire = null }
// B5-05 — après une validation, la coque déjà affichée relit (sa pastille tombe).
export const relireSuivis = () => { oublierSuivis(); abonnes.forEach((relire) => relire()) }
export const suivreSuivis = (relire) => { abonnes.add(relire); return () => abonnes.delete(relire) }

export function mesSuivis(compte) {
  if (memoire?.compte !== compte) {
    memoire = {
      compte,
      promesse: Promise.resolve()
        .then(() => api.get('/onboarding/prise-en-main/suivi/', { suppressErrorToast: true }))
        .then((r) => (r.data?.employes ?? []).filter((e) => e.referent?.id === compte))
        .catch(() => []),
    }
  }
  return memoire.promesse
}
