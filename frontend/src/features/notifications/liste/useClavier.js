// NT-36 — la liste au clavier : J et K changent de ligne, E termine, H reporte,
// U lu ou non lu, Z annule. Muet dans un champ et dans un dialogue ; la touche
// qui suit G ou C appartient aux raccourcis de l'ERP.
import { useLayoutEffect, useRef } from 'react'

const MUET = 'input:not([type="checkbox"]), textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]'
const SEQUENCE_MS = 1000

const lignes = (racine) => [...racine.querySelectorAll('[data-ligne]')]
const focaliser = (ligne) => ligne?.querySelector('.nb-ligne-ouvrir')?.focus()

/** `gestes` : { e, h, u, z } — e, h et u reçoivent l'id de la ligne courante.
 *  Rend `garderLaPlace(id)` : après le prochain rendu, le focus est sur cette
 *  ligne, ou sur celle qui a pris sa place. */
export default function useClavier(racine, gestes) {
  const place = useRef(null)
  const ligneCourante = () => document.activeElement?.closest?.('[data-ligne]')

  // Au moment même du rendu : plus tard, l'effet d'un rendu précédent la prendrait.
  useLayoutEffect(() => {
    if (!place.current || !racine.current) return
    const { id, rang } = place.current
    place.current = null
    const toutes = lignes(racine.current)
    focaliser(toutes.find((l) => l.dataset.ligne === id) ?? toutes[Math.min(rang, toutes.length - 1)])
  })
  const garderLaPlace = (id) => {
    // À la souris, le focus reste où la personne l'a mis.
    const ligne = ligneCourante()
    if (ligne?.dataset.ligne !== String(id)) return
    place.current = { id: String(id), rang: lignes(racine.current).indexOf(ligne) }
  }

  const derniere = useRef({ touche: '', quand: 0 })
  // Posé avec la ligne elle-même : plus tard, une touche rapide viserait l’ancienne liste (SEM-14).
  useLayoutEffect(() => {
    const surTouche = (e) => {
      if (!racine.current || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      if (e.target.closest?.(MUET)) return
      const touche = String(e.key).toLowerCase()
      const avant = derniere.current
      derniere.current = { touche, quand: Date.now() }
      if (['g', 'c'].includes(avant.touche) && Date.now() - avant.quand < SEQUENCE_MS) return
      const ligne = ligneCourante()
      if (touche === 'j' || touche === 'k') {
        const toutes = lignes(racine.current)
        const i = toutes.indexOf(ligne)
        focaliser(toutes[i < 0 ? 0 : Math.max(0, Math.min(toutes.length - 1, i + (touche === 'j' ? 1 : -1)))])
      } else if (touche === 'z') gestes.z()
      else if (['e', 'h', 'u'].includes(touche) && ligne) gestes[touche](Number(ligne.dataset.ligne), ligne)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', surTouche)
    return () => window.removeEventListener('keydown', surTouche)
  })
  return garderLaPlace
}
