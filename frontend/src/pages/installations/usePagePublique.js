import { useEffect, useState } from 'react'

/* Chargement PARTAGÉ des pages publiques à jeton (rapport d'intervention, suivi
   d'intervention) : `chargeur(token)` rend `{ data }` ; l'état passe de
   `loading` à `ok` (données reçues) ou `invalide` (jeton refusé / erreur). Rien
   n'est écrit une fois la page quittée.
   `panne` (additif) distingue une PANNE (serveur injoignable ou 5xx) d'un jeton
   refusé : l'état reste `invalide` pour les pages existantes, la page qui le
   veut dit « un souci de notre côté » au lieu de « lien plus valide ».
   `erreur` garde le corps de la réponse refusée (ex. la marque, si servie). */
export function usePagePublique(chargeur, token) {
  const [etat, setEtat] = useState('loading') // loading|ok|invalide
  const [data, setData] = useState(null)
  const [panne, setPanne] = useState(false)
  const [erreur, setErreur] = useState(null)

  useEffect(() => {
    let vivant = true
    chargeur(token)
      .then((res) => {
        if (!vivant) return
        setData(res.data || {})
        setEtat('ok')
      })
      .catch((err) => {
        if (!vivant) return
        const statut = err?.response?.status
        // VC-13 — 429 (trop de pages ouvertes à la suite) : le lien n'est pas mort.
        setPanne(!statut || statut >= 500 || statut === 429)
        setErreur(err?.response?.data ?? null)
        setEtat('invalide')
      })
    return () => { vivant = false }
  }, [chargeur, token])

  return { etat, data, panne, erreur }
}
