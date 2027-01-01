import { useCallback, useEffect, useRef, useState } from 'react'
import { lectures } from '../../commun/api'

/* Le journal servi, page après page ; seule la dernière lecture demandée s'affiche. */
export default function useJournal(params, version) {
  const [etat, setEtat] = useState({ lignes: [], page: 1, suite: false, chargement: true, erreur: null })
  const cle = JSON.stringify(params)
  const jeton = useRef(0)
  const lire = useCallback(async (page) => {
    const n = ++jeton.current
    try {
      // parametres-requete: page, genre, date_min, date_max, installation, par, produit
      const d = await lectures.journal({ ...JSON.parse(cle), page })
      if (n !== jeton.current) return
      setEtat((e) => ({ lignes: page === 1 ? d.results : [...e.lignes, ...d.results], page, suite: Boolean(d.next), chargement: false, erreur: null }))
    } catch (erreur) {
      if (n === jeton.current) setEtat((e) => ({ ...e, chargement: false, erreur }))
    }
  }, [cle])
  useEffect(() => { lire(1) }, [lire, version])
  return { ...etat, relire: () => lire(1), continuer: () => (etat.suite ? lire(etat.page + 1) : null) }
}
