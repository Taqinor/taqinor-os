/* L5S-206 — pièce blanche du suivi : rayon 22, ombre douce, aucun cadre. L'écart
   entre deux pièces est posé par la coque. `as` choisit la balise. */
export default function Piece({ as = 'section', className, children, ...reste }) {
  const Balise = as
  return (
    <Balise className={className ? `cs-piece ${className}` : 'cs-piece'} {...reste}>
      {children}
    </Balise>
  )
}
