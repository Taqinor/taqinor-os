// NT-37 — au clavier, un geste qui fait disparaître son propre bouton ne perd
// jamais la personne : le focus reste sur la même ligne, sinon va à celle qui a
// pris sa place. Sans cela il retombe en haut de la page.
import { useEffect } from 'react'

const PEUT = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)'
const avant = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

/** `lignes` : ce qui compte pour une ligne ; `repli` : où aller sans ligne. */
export default function useFocusGarde(racine, lignes = '[data-ligne]', repli = null) {
  useEffect(() => {
    const zone = racine.current
    if (!zone) return undefined
    let dernier = null
    let souris = false
    const noter = (e) => {
      if (!zone.contains(e.target)) { dernier = null; return }
      const ligne = e.target.closest(lignes)
      const toutes = [...zone.querySelectorAll(lignes)]
      dernier = {
        element: e.target,
        ligne,
        id: ligne?.dataset.ligne,
        rang: ligne ? toutes.indexOf(ligne) : toutes.filter((l) => avant(l, e.target)).length,
      }
    }
    const auClavier = () => { souris = false }
    const aLaSouris = () => { souris = true }
    const rendre = () => {
      const perdu = !document.activeElement || document.activeElement === document.body
      if (!dernier || souris || !perdu) return
      const { element, ligne, id, rang } = dernier
      // Le bouton s'était seulement mis en attente : il reprend la main.
      if (element.isConnected) { if (!element.disabled) element.focus(); return }
      const toutes = [...zone.querySelectorAll(lignes)]
      const place = (ligne?.isConnected && ligne) || (id && toutes.find((l) => l.dataset.ligne === id))
      // Une ligne sans plus aucun bouton passe la main à la suivante, puis à la précédente.
      const cible = [place, ...toutes.slice(rang), ...toutes.slice(0, rang).reverse()]
        .map((l) => l?.querySelector(PEUT)).find(Boolean) ?? (repli && zone.querySelector(repli))
      cible?.focus()
    }
    const observateur = new MutationObserver(rendre)
    observateur.observe(zone, { childList: true, subtree: true, attributeFilter: ['disabled'] })
    document.addEventListener('focusin', noter)
    document.addEventListener('keydown', auClavier, true)
    document.addEventListener('pointerdown', aLaSouris, true)
    return () => {
      observateur.disconnect()
      document.removeEventListener('focusin', noter)
      document.removeEventListener('keydown', auClavier, true)
      document.removeEventListener('pointerdown', aLaSouris, true)
    }
  }, [racine, lignes, repli])
}
