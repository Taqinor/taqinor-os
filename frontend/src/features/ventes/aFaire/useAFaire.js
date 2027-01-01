import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import ventesApi from '../../../api/ventesApi'

/* Ventes L5 (V-E-16) — UNE lecture de `GET ventes/a-faire/`, partagée par la page et
   la pastille du menu : 60 s de cache, une seule requête en vol. Après une panne, rien
   n'est gardé : ni la page ni le menu ne montrent un nombre qu'on ne sait plus. */

const TTL_MS = 60_000
const VIDE = { donnees: null, erreur: false, expire: 0, compte: null }

let cache = VIDE
let enVol = null
// Le groupe ouvert en entier par « Voir la liste » : une relecture du menu le garde entier.
let groupeOuvert = null
const ecouteurs = new Set()

const poser = (suivant) => {
  cache = suivant
  ecouteurs.forEach((fn) => fn(suivant))
}

/** Vide le cache partagé (tests). */
export function reinitialiserAFaire() {
  cache = VIDE
  enVol = null
  groupeOuvert = null
}

/** Lit la page. `force` : un geste vient de la changer, la lecture en vol est dépassée. */
export function chargerAFaire({ force = false, compte = null } = {}) {
  const memeCompte = cache.compte === compte
  if (!memeCompte) poser({ ...VIDE, compte })
  if (!force && memeCompte && enVol) return enVol
  if (!force && memeCompte && cache.expire > Date.now()) return Promise.resolve(cache)
  const lecture = Promise.resolve()
    .then(() => ventesApi.getAFaire(groupeOuvert))
    .then(({ data }) => {
      if (enVol === lecture) poser({ donnees: data, erreur: false, expire: Date.now() + TTL_MS, compte })
    })
    .catch((err) => {
      if (enVol !== lecture) return
      console.warn('À faire : lecture impossible', err?.message)
      poser({ ...VIDE, erreur: true, compte })
    })
    .finally(() => { if (enVol === lecture) enVol = null })
  enVol = lecture
  return lecture
}

/** `{ donnees, erreur, recharger }`. `actif: false` (autre app, rôle sans les ventes) : aucune requête.
    `groupe` : la page seule le donne (`null` = les trois groupes, bornés). */
export default function useAFaire({ actif = true, frais = false, groupe } = {}) {
  const compte = useSelector((s) => s.auth?.user?.id ?? null)
  const [etat, setEtat] = useState(() => cache)
  const recharger = useCallback(() => chargerAFaire({ force: true, compte }), [compte])

  useEffect(() => {
    if (!actif) return undefined
    if (groupe !== undefined) groupeOuvert = groupe
    ecouteurs.add(setEtat)
    chargerAFaire({ force: frais, compte })
    const auRetour = () => { if (document.visibilityState === 'visible') chargerAFaire({ compte }) }
    document.addEventListener('visibilitychange', auRetour)
    return () => {
      if (groupe !== undefined) groupeOuvert = null
      ecouteurs.delete(setEtat)
      document.removeEventListener('visibilitychange', auRetour)
    }
  }, [actif, frais, compte, groupe])

  const a_moi = actif && etat.compte === compte
  return { donnees: a_moi ? etat.donnees : null, erreur: a_moi && etat.erreur, recharger }
}
