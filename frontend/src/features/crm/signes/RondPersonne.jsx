/* L5S-207 — rond à initiales d'une personne. Sans nom : rond pointillé « ? ».
   `arrete` : personne inactive. `decoratif` : le nom est déjà écrit à côté. */
const ARABE = /\p{Script=Arabic}/u

function initiales(nom) {
  if (ARABE.test(nom)) return Array.from(nom)[0]
  const mots = nom.split(/[\s._-]+/).filter(Boolean)
  // « Fatima de la Tour » : les particules en minuscules ne comptent pas.
  const majuscules = mots.filter((m) => /^\p{Lu}/u.test(m))
  return (majuscules.length ? majuscules : mots).slice(0, 2)
    .map((m) => Array.from(m)[0].toUpperCase()).join('')
}

export default function RondPersonne({ nom, arrete = false, decoratif = false }) {
  const propre = (nom ?? '').trim()
  const classe = `cs-rond${propre ? '' : ' cs-rond--vide'}${arrete ? ' cs-rond--arrete' : ''}`
  const lu = decoratif
    ? { 'aria-hidden': true }
    : { role: 'img', 'aria-label': propre || 'Personne non désignée' }
  return (
    <span className={classe} title={propre || undefined} {...lu}>
      {propre ? initiales(propre) : '?'}
    </span>
  )
}
