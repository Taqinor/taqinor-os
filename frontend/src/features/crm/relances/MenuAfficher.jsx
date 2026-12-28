import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '../../../ui'

/* SE13 — les cases « Afficher » rangées sous un bouton qui dit combien de statuts sont cochés. Le panneau
   reste dans la page (masqué) : les cases, leurs comptes et leurs repères sont les mêmes. */
export default function MenuAfficher({ nombre, children, ...reste }) {
  const [ouvert, setOuvert] = useState(false)
  const racine = useRef(null)
  const bouton = useRef(null)
  const id = useId()

  useEffect(() => {
    if (!ouvert) return undefined
    const dehors = (e) => { if (!racine.current?.contains(e.target)) setOuvert(false) }
    document.addEventListener('pointerdown', dehors)
    return () => document.removeEventListener('pointerdown', dehors)
  }, [ouvert])

  const echapper = (e) => {
    if (e.key !== 'Escape' || !ouvert) return
    setOuvert(false)
    bouton.current?.focus()
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Échap referme le panneau.
    <div className="cs-afficher" ref={racine} onKeyDown={echapper}>
      <Button
        ref={bouton} type="button" size="sm" variant="outline"
        aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert((o) => !o)}
      >
        Afficher : {nombre === 0 ? 'tout' : `${nombre} ${nombre > 1 ? 'statuts' : 'statut'}`}
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </Button>
      <div id={id} className="cs-afficher__panneau" hidden={!ouvert} {...reste}>{children}</div>
    </div>
  )
}
