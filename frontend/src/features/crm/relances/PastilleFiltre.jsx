/* L5S-207 — pastille de filtre : le mot et son compte (servi ; absent, rien).
   Choisie : bleu nuit, `aria-pressed`. */
export default function PastilleFiltre({ actif = false, compte = null, onClick, children }) {
  return (
    <button type="button" className="cs-filtre" aria-pressed={actif} onClick={onClick}>
      {children}
      {Number.isInteger(compte) && <span className="cs-filtre__compte">{compte}</span>}
    </button>
  )
}
