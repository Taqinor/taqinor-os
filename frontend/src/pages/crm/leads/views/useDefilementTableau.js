// Défilement du tableau des leads : ombre de la colonne nom au défilement
// horizontal et hauteur mesurée du thead pour les rangées de groupe collantes.
import { useEffect, useRef } from 'react'

export default function useDefilementTableau() {
  // LB18 — `.lv-wrap` est LE scrolleur deux axes (D1) : un listener de
  // scroll PASSIF (jamais de re-rendu React — classList directe sur le DOM)
  // bascule `.lv-scrolled-x` dès que le scroll horizontal démarre, pour
  // l'ombre de bord de la colonne nom épinglée (.lv-sticky-name, index.css).
  const wrapRef = useRef(null)
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const onScroll = () => {
      el.classList.toggle('lv-scrolled-x', el.scrollLeft > 0)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  // LB20 — hauteur RÉELLE du thead (mesurée, jamais devinée) : les rangées
  // de groupe (« Par étape ») restent collées SOUS le thead sticky, pas
  // dessus — `--lv-thead-h` posée sur .lv-wrap, consommée par .lv-group
  // (index.css). ResizeObserver (pas juste un effet au montage) : le thead
  // change de hauteur si le contenu de l'aide Score se déplie, etc.
  const theadRef = useRef(null)
  useEffect(() => {
    const theadEl = theadRef.current
    const wrapEl = wrapRef.current
    if (!theadEl || !wrapEl || typeof ResizeObserver === 'undefined') return
    const setH = () => wrapEl.style.setProperty('--lv-thead-h', `${theadEl.offsetHeight}px`)
    setH()
    const ro = new ResizeObserver(setH)
    ro.observe(theadEl)
    return () => ro.disconnect()
  }, [])
  return { wrapRef, theadRef }
}
