import { useEffect, useRef } from 'react'

/* Les portes de la sélection multiple sur une ligne : appui long au doigt, Ctrl/⌘+clic. */

export const DUREE_APPUI_LONG_MS = 500

/** R2-032 — le toucher qui referme une ligne ouverte n'ouvre rien d'autre : son `click` est avalé, une fois. S'il n'y a
 *  pas de clic (c'était un défilement), le toucher suivant retire l'avaleur. Hors de React : la ligne, une fois fermée,
 *  démonte son effet, et l'avaleur doit lui survivre jusqu'au clic. */
export function avalerProchainClic() {
  const retirer = () => {
    document.removeEventListener('click', avaler, true)
    document.removeEventListener('pointerdown', retirer, true)
  }
  const avaler = (c) => { c.stopPropagation(); c.preventDefault(); retirer() }
  document.addEventListener('click', avaler, true)
  document.addEventListener('pointerdown', retirer, true)
}

/** `onClickCapture` d'une ligne : Ctrl/⌘+clic la choisit, sans rien ouvrir ni cocher. */
export const surCtrlClic = (choisir) => (choisir ? (e) => {
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault()
  e.stopPropagation()
  choisir()
} : undefined)

/** Appui long au doigt, pour une ligne sans feuille d'actions (le doigt qui défile l'annule). */
export function useAppuiLong(onAppui) {
  const minuteur = useRef(null)
  const depart = useRef(null)
  const annuler = () => { clearTimeout(minuteur.current); depart.current = null }
  useEffect(() => () => clearTimeout(minuteur.current), [])
  return {
    onPointerDown: (e) => {
      if (e.pointerType !== 'touch') return
      annuler()
      depart.current = { x: e.clientX, y: e.clientY }
      minuteur.current = setTimeout(() => { avalerProchainClic(); onAppui() }, DUREE_APPUI_LONG_MS)
    },
    onPointerMove: (e) => {
      const d = depart.current
      if (d && (Math.abs(e.clientX - d.x) >= 8 || Math.abs(e.clientY - d.y) >= 8)) annuler()
    },
    onPointerUp: annuler,
    onPointerCancel: annuler,
  }
}
