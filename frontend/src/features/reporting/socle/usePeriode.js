// Socle Reporting (S2) — LA période d'une page, gardée dans l'adresse
// (`?from=&to=`). Défaut « Tout » : ce que ces écrans affichaient déjà.
import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const lue = (v) => (DATE.test(v || '') ? v : '')

export function usePeriode() {
  const [recherche, setRecherche] = useSearchParams()
  const from = lue(recherche.get('from'))
  const to = lue(recherche.get('to'))

  const changer = (suivante) => setRecherche((avant) => {
    const apres = new URLSearchParams(avant)
    for (const cle of ['from', 'to']) {
      if (suivante[cle]) apres.set(cle, suivante[cle])
      else apres.delete(cle)
    }
    return apres
  }, { replace: true })

  // Paramètres d'appel : seules les bornes posées partent au serveur.
  const params = useMemo(
    () => ({ ...(from && { from }), ...(to && { to }) }), [from, to])
  return { periode: { from, to }, params, changer }
}
