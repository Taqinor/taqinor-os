import { useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

/* L5S-139 — le menu « ⋯ » : les gestes rares. `entrees` : {code, libelle, onClick} ou null
   (séparateur) ; `children` : les commandes qui ont leur propre composant. */
export default function MenuPlus({ nom, entrees = [], children }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <div
      className="cs-plus"
      onKeyDown={(e) => { if (e.key === 'Escape') setOuvert(false) }}
    >
      <button
        type="button" className="cs-geste cs-plus__bouton" aria-expanded={ouvert}
        aria-label={`Plus de gestes pour ${nom}`} onClick={() => setOuvert((v) => !v)}
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {ouvert && (
        <div className="cs-plus__menu" role="group" aria-label="Plus de gestes">
          {entrees.map((e, i) => (e ? (
            <button type="button" key={e.code} onClick={() => { setOuvert(false); e.onClick() }}>
              {e.libelle}
            </button>
          ) : <hr key={`trait-${i}`} />))}
          {children}
        </div>
      )}
    </div>
  )
}
