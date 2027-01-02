// Défilement du tableau des leads : ombre de la colonne nom au défilement
// horizontal et hauteur mesurée du thead pour les rangées de groupe collantes.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { ecrireStockage } from '../../../../lib/stockageBestEffort.js'

const HAUTEUR_THEAD_KEY = 'taqinor.leads.hauteurThead'
const hauteurRetenue = () => {
  try { return localStorage.getItem(HAUTEUR_THEAD_KEY) } catch { return null }
}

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
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  // LB20 — hauteur RÉELLE du thead (mesurée, jamais devinée) : les rangées
  // de groupe (« Par étape ») restent collées SOUS le thead sticky, pas
  // dessus — `--lv-thead-h` posée sur .lv-wrap, consommée par .lv-group
  // (index.css). ResizeObserver (pas juste un effet au montage) : le thead
  // change de hauteur si le contenu de l'aide Score se déplie, etc.
  const theadRef = useRef(null)
  // L5F-247 — la variable est héritée : la poser après l'affichage recalcule le style de toutes les
  // lignes. La dernière hauteur connue est posée avant, et seule une hauteur différente la remplace.
  useLayoutEffect(() => {
    const connue = hauteurRetenue()
    if (/^\d+px$/.test(connue ?? '')) wrapRef.current?.style.setProperty('--lv-thead-h', connue)
  }, [])
  useEffect(() => {
    const theadEl = theadRef.current
    const wrapEl = wrapRef.current
    if (!theadEl || !wrapEl || typeof ResizeObserver === 'undefined') return
    // L'observateur mesure une première fois de lui-même, une fois la page mise en place.
    const setH = () => {
      const hauteur = `${theadEl.offsetHeight}px`
      if (wrapEl.style.getPropertyValue('--lv-thead-h') === hauteur) return
      wrapEl.style.setProperty('--lv-thead-h', hauteur)
      ecrireStockage('local', HAUTEUR_THEAD_KEY, hauteur)
    }
    const ro = new ResizeObserver(setH)
    ro.observe(theadEl)
    return () => ro.disconnect()
  }, [])
  return { wrapRef, theadRef }
}
