/* L'initiale d'une personne (maquette du suivi), règle commune du rond aux initiales : un nom
   en arabe rend sa première lettre telle quelle ; les particules en minuscules (« de la Tour »)
   ne comptent pas ; point, tiret, souligné et espace séparent les mots. Avec `lettres` à 2 :
   les deux premiers mots à majuscule. Sans nom : chaîne vide, à l'appelant d'écrire « ? ». */
const ARABE = /\p{Script=Arabic}/u

export function initiale(nom, lettres = 1) {
  const propre = String(nom ?? '').trim()
  if (!propre) return ''
  if (ARABE.test(propre)) return Array.from(propre)[0]
  const mots = propre.split(/[\s._-]+/).filter(Boolean)
  const majuscules = mots.filter((m) => /^\p{Lu}/u.test(m))
  const retenus = majuscules.length ? majuscules.slice(0, lettres) : [mots[0] ?? propre]
  return retenus.map((m) => Array.from(m)[0].toUpperCase()).join('')
}
