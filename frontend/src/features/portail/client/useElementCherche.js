import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/** La classe de la carte trouvée : elle reçoit le focus, donc elle se voit. */
export const CARTE_TROUVEE = 'scroll-mt-4 focus:outline-none focus:ring-2 focus:ring-ring'

/**
 * PT-37 — un résultat de la recherche mène à `…/devis#devis-413` : une fois la liste lue, sa carte
 * (`id="devis-413"`, `tabIndex={-1}`) vient à l'écran et prend le focus. Rejoué à chaque appui, même
 * quand la liste est déjà ouverte. Un élément absent de la liste : la page reste en haut, sans erreur.
 *
 * @param {boolean} pret  La liste est affichée.
 */
export default function useElementCherche(pret) {
  const { hash, key } = useLocation()
  useEffect(() => {
    const carte = pret && hash ? document.getElementById(hash.slice(1)) : null
    if (!carte) return
    carte.scrollIntoView?.({ block: 'center' })
    carte.focus({ preventScroll: true })
  }, [pret, hash, key])
}
