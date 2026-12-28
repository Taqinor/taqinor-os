/* L5S-207 — rond à l'initiale d'une personne (une seule lettre, comme la maquette) ;
   le nom entier est lu et affiché en info-bulle. `taille` : 32 (défaut) ou 28
   (liste d'équipe). Sans nom : rond pointillé « ? ». `arrete` : personne inactive.
   `decoratif` : le nom est déjà écrit à côté. */
const ARABE = /\p{Script=Arabic}/u

function initiale(nom) {
  if (ARABE.test(nom)) return Array.from(nom)[0]
  const mots = nom.split(/[\s._-]+/).filter(Boolean)
  // « de la Tour Fatima » : les particules en minuscules ne comptent pas.
  const premier = mots.find((m) => /^\p{Lu}/u.test(m)) ?? mots[0] ?? nom
  return Array.from(premier)[0].toUpperCase()
}

export default function RondPersonne({ nom, taille = 32, arrete = false, decoratif = false }) {
  const propre = (nom ?? '').trim()
  const classe = `cs-rond${taille === 28 ? ' cs-rond--28' : ''}${propre ? '' : ' cs-rond--vide'}${arrete ? ' cs-rond--arrete' : ''}`
  const lu = decoratif
    ? { 'aria-hidden': true }
    : { role: 'img', 'aria-label': propre || 'Personne non désignée' }
  return (
    <span className={classe} title={propre || undefined} {...lu}>
      {propre ? initiale(propre) : '?'}
    </span>
  )
}
