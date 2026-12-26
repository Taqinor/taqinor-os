import { useCallback, useEffect, useRef, useState } from 'react'
import { lectures } from '../../commun/api'

export const PAR_PAGE = 50

/* La liste servie, page par page. `total` est le compte du serveur, jamais celui de la page. */
export default function useListe(params) {
  const cle = JSON.stringify(params)
  const [etat, setEtat] = useState({ cle: null, lignes: [], total: null, page: 0, encore: false, erreur: null, lueA: null })
  const tour = useRef(0)
  const occupe = useRef(false)
  const lire = useCallback(async (page) => {
    const mien = ++tour.current
    occupe.current = true
    try {
      // parametres-requete: page, page_size, etat, categorie, ordering, emplacement
      const d = await lectures.produits({ ...JSON.parse(cle), page, page_size: PAR_PAGE })
      if (mien !== tour.current) return
      const recues = d.results ?? d
      setEtat((e) => ({
        cle, page, erreur: null, lueA: Date.now(), total: d.count ?? recues.length, encore: Boolean(d.next),
        lignes: page === 1 ? recues : [...e.lignes, ...recues],
      }))
    } catch (erreur) {
      if (mien !== tour.current) return
      setEtat((e) => (page === 1 || e.cle !== cle
        ? { cle, lignes: [], total: null, page: 0, encore: false, erreur, lueA: null }
        : { ...e, erreur }))
    } finally {
      if (mien === tour.current) occupe.current = false
    }
  }, [cle])
  useEffect(() => { lire(1) }, [lire])
  const aJour = etat.cle === cle
  return {
    lignes: aJour ? etat.lignes : [], total: aJour ? etat.total : null, erreur: aJour ? etat.erreur : null,
    lueA: aJour ? etat.lueA : null, chargement: !aJour,
    relire: () => lire(1),
    suite: () => { if (aJour && etat.encore && !occupe.current) lire(etat.page + 1) },
    /** Tous les identifiants de la vue courante (pour l'export), page après page. */
    tousLesIds: async () => {
      const ids = []
      for (let page = 1, encore = true; encore; page += 1) {
        // parametres-requete: page, page_size, etat, categorie, ordering, emplacement
        const d = await lectures.produits({ ...JSON.parse(cle), page, page_size: 200 })
        ids.push(...(d.results ?? d).map((p) => p.id))
        encore = Boolean(d.next)
      }
      return ids
    },
  }
}
