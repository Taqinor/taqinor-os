/* PEM42 — « est-ce que j'accompagne quelqu'un ? » : aucun champ déjà servi ne le dit,
   donc UNE lecture de `suivi/` par compte et par session (rien si la fonction est
   éteinte). 403 et 404 sont des réponses ordinaires : « personne ». */
import api from '../../../api/axios'

let memoire = null

export const oublierSuivis = () => { memoire = null }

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
