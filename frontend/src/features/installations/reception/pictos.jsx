// Pictos de la maquette (traits, couleur du texte courant).
export const Svg = ({ children, taille = 16, trait = 2 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
)
export const Coche = () => <Svg trait={2.6}><path d="M20 6L9 17l-5-5" /></Svg>
