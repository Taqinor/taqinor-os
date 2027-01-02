import { useEffect, useRef } from 'react'

const DUREE_APPUI_LONG_MS = 500
const DEPLACEMENT_MAX = 8

/** R2-060 — l'appui long (500 ms, doigt immobile) fait `ouvrir()` ; le clic qui suit est avalé.
 *  Une ligne de projet y ouvre son menu ⋯, un bloc de l'Agenda y commence son « Déplacer ». `clicDroit` : au bureau aussi. */
export default function useAppuiLong(ouvrir, { clicDroit = true } = {}) {
  const minuteur = useRef(null)
  const depart = useRef(null)
  const avale = useRef(false)
  const rendre = useRef(null)
  const arreter = () => { if (minuteur.current) { clearTimeout(minuteur.current); minuteur.current = null } }
  useEffect(() => () => { arreter(); rendre.current?.() }, [])
  /** Le clic qui suit l'appui ne fait RIEN, où qu'il tombe : l'écran a pu bouger sous le doigt (le bandeau « Touche un
   *  créneau… » pousse la grille : au lever, le doigt tombait sur un créneau, et la tâche s'y posait). */
  const avalerLeClic = () => {
    avale.current = true
    const clic = (e) => { e.preventDefault(); e.stopPropagation(); rendre.current?.() }
    const leve = () => { setTimeout(() => rendre.current?.(), 350) }
    rendre.current = () => {
      window.removeEventListener('click', clic, true)
      window.removeEventListener('pointerup', leve, true)
      avale.current = false
      rendre.current = null
    }
    window.addEventListener('click', clic, true)
    window.addEventListener('pointerup', leve, true)
  }
  return {
    gestes: {
      onPointerDown: (e) => {
        if (e.pointerType !== 'touch') return
        rendre.current?.()
        depart.current = { x: e.clientX, y: e.clientY }
        arreter()
        minuteur.current = setTimeout(() => { minuteur.current = null; avalerLeClic(); ouvrir() }, DUREE_APPUI_LONG_MS)
      },
      onPointerMove: (e) => {
        const d = depart.current
        if (d && (Math.abs(e.clientX - d.x) > DEPLACEMENT_MAX || Math.abs(e.clientY - d.y) > DEPLACEMENT_MAX)) arreter()
      },
      onPointerUp: arreter,
      onPointerCancel: arreter,
      onContextMenu: (e) => {
        if (clicDroit) { e.preventDefault(); ouvrir() } else if (minuteur.current || avale.current) e.preventDefault() // Android : l'appui long suffit
      },
    },
  }
}
