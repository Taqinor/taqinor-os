import { quantite } from '../../commun/mots'

/* Les formes de la maquette : triangle vers le haut (en plus) ou vers le bas (en moins), coche, feuille notée. */
export function Triangle({ ecart, taille = 12 }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 12 12" aria-hidden="true" className="st-signe" data-sens={ecart < 0 ? 'manque' : 'surplus'}>
      <path d={ecart < 0 ? 'M1 2h10L6 11z' : 'M1 10h10L6 1z'} fill="currentColor" />
    </svg>
  )
}
export function Coche({ taille = 10, trait = 4 }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  )
}
export function Note() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="st-signe">
      <rect width="16" height="16" rx="4" fill="currentColor" />
      <path d="M4 5.5h8M4 8.5h8M4 11.5h5" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
/* Un stock négatif se dit comme sur Mouvements : « 0, » puis « il en manque N ». Sans valeur servie, rien. */
export function Stock({ disponible, manque, unite = '' }) {
  if (disponible === null || disponible === undefined) return null
  return manque ? <>{quantite(disponible, unite)}, <small>il en manque {quantite(manque, unite)}</small></> : quantite(disponible, unite)
}
