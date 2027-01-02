import { useEffect, useRef } from 'react'

/* A11Y-2 — le bouton qu'on vient d'activer disparaît avec le formulaire qu'il ouvre ou ferme :
   sans cela le clavier repart du haut de la page et le lecteur d'écran se tait. Quand `etape`
   change, le focus va à l'élément `data-suite` de la zone, sinon à son premier champ ou bouton.
   Jamais au chargement. Rend la ref de la zone. */
export function useSuivreFocus(etape) {
  const zone = useRef(null)
  const avant = useRef(etape)
  useEffect(() => {
    if (avant.current === etape) return
    avant.current = etape
    const z = zone.current
    const cible = z?.querySelector('[data-suite]') ?? z?.querySelector('input, textarea, button')
    cible?.focus()
  }, [etape])
  return zone
}
