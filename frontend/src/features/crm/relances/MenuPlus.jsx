import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { Sheet, SheetContent, SheetTitle } from '../../../ui/Sheet'
import useEstTelephone from '../../../hooks/useEstTelephone'

/* L5S-139 — le menu « ⋯ » : les gestes rares. `entrees` : {code, libelle, onClick} ou null
   (séparateur) ; `children` : les commandes qui ont leur propre composant. Échap et un clic
   dehors le ferment, sauf si un texte y est tapé (un motif d'arrêt ne se perd pas). L5S-177 — au
   téléphone, les mêmes commandes dans une feuille qui monte du bas. */
export default function MenuPlus({ nom, entrees = [], children }) {
  const [ouvert, setOuvert] = useState(false)
  const racine = useRef(null)
  const bouton = useRef(null)
  const feuille = useRef(null)
  const telephone = useEstTelephone()
  const saisieEnCours = () => [racine, feuille]
    .flatMap((zone) => [...(zone.current?.querySelectorAll('input, textarea') ?? [])])
    .some((champ) => champ.type !== 'checkbox' && champ.value.trim() !== '')

  useEffect(() => {
    if (!ouvert || telephone) return undefined // la feuille se ferme elle-même
    const dehors = (e) => {
      if (!racine.current?.contains(e.target) && !saisieEnCours()) setOuvert(false)
    }
    document.addEventListener('pointerdown', dehors)
    return () => document.removeEventListener('pointerdown', dehors)
  }, [ouvert, telephone])

  const commandes = (
    <>
      {entrees.map((e, i) => (e ? (
        <button type="button" key={e.code} onClick={(evt) => { setOuvert(false); e.onClick(evt) }}>
          {e.libelle}
        </button>
      ) : <hr key={`trait-${i}`} />))}
      {/* Le pied de ligne rend ses propres <li> : il lui faut sa liste (le menu vit déjà dans un <li>). */}
      {children && <ul>{children}</ul>}
    </>
  )
  const garder = (e) => { if (saisieEnCours()) e.preventDefault() }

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
      {ouvert && !telephone && <div className="cs-plus__menu" role="group" aria-label="Plus de gestes">{commandes}</div>}
      {telephone && (
        <Sheet open={ouvert} onOpenChange={setOuvert}>
          <SheetContent
            ref={feuille} side="bottom" aria-describedby={undefined} className="crm-jetons cs-plus__feuille"
            onEscapeKeyDown={garder} onInteractOutside={garder}
            // Fermée sans choisir, le focus revient au « ⋯ » ; un geste choisi l'a déjà emmené dans son panneau.
            onCloseAutoFocus={(e) => {
              e.preventDefault()
              if (!document.activeElement || document.activeElement === document.body) bouton.current?.focus({ preventScroll: true })
            }}
          >
            <SheetTitle className="cs-plus__titre">Plus de gestes pour <bdi>{nom}</bdi></SheetTitle>
            {commandes}
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}
