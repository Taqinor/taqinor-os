import { useEffect, useRef, useState } from 'react'

/* Une rangée qui défile de côté DIT de quel côté il reste du contenu : `avant` (à gauche) et `suite` (à
   droite), mesurés sur l'élément, jamais supposés. `relire` : ce qui, en changeant, change la largeur du
   contenu. Rend la référence à poser sur l'élément qui défile, et les deux bords. */
export default function useBordsDefilement(relire) {
  const rangee = useRef(null)
  const [bords, setBords] = useState({ avant: false, suite: false })
  useEffect(() => {
    const el = rangee.current
    if (!el) return undefined
    const mesurer = () => {
      const parcouru = Math.abs(el.scrollLeft)
      const neuf = { avant: parcouru > 1, suite: el.scrollWidth - el.clientWidth - parcouru > 1 }
      setBords((b) => (b.avant === neuf.avant && b.suite === neuf.suite ? b : neuf))
    }
    el.addEventListener('scroll', mesurer, { passive: true })
    const veille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mesurer)
    veille?.observe(el)
    const image = requestAnimationFrame(mesurer)
    return () => { el.removeEventListener('scroll', mesurer); veille?.disconnect(); cancelAnimationFrame(image) }
  }, [relire])
  return [rangee, bords]
}
