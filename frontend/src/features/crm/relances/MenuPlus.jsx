import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

/* L5S-139 — le menu « ⋯ » : les gestes rares. `entrees` : {code, libelle, onClick} ou null
   (séparateur) ; `children` : les commandes qui ont leur propre composant. Échap et un clic
   dehors le ferment, sauf si un texte y est tapé (un motif d'arrêt ne se perd pas). */
export default function MenuPlus({ nom, entrees = [], children }) {
  const [ouvert, setOuvert] = useState(false)
  const racine = useRef(null)
  const bouton = useRef(null)
  const saisieEnCours = () => [...(racine.current?.querySelectorAll('input, textarea') ?? [])]
    .some((champ) => champ.type !== 'checkbox' && champ.value.trim() !== '')

  useEffect(() => {
    if (!ouvert) return undefined
    const dehors = (e) => {
      if (!racine.current?.contains(e.target) && !saisieEnCours()) setOuvert(false)
    }
    document.addEventListener('pointerdown', dehors)
    return () => document.removeEventListener('pointerdown', dehors)
  }, [ouvert])

  return (
    <div
      className="cs-plus" ref={racine}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !ouvert || saisieEnCours()) return
        setOuvert(false)
        bouton.current?.focus()
      }}
    >
      <button
        type="button" ref={bouton} className="cs-geste cs-plus__bouton" aria-expanded={ouvert}
        aria-label={`Plus de gestes pour ${nom}`} onClick={() => setOuvert((v) => !v)}
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {ouvert && (
        <div className="cs-plus__menu" role="group" aria-label="Plus de gestes">
          {entrees.map((e, i) => (e ? (
            <button type="button" key={e.code} onClick={(evt) => { setOuvert(false); e.onClick(evt) }}>
              {e.libelle}
            </button>
          ) : <hr key={`trait-${i}`} />))}
          {/* Le pied de ligne rend ses propres <li> : il lui faut sa liste (le menu vit déjà dans un <li>). */}
          {children && <ul>{children}</ul>}
        </div>
      )}
    </div>
  )
}
