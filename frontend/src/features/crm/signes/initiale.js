/* L'initiale d'une personne (maquette du suivi), règle commune du rond aux initiales : un nom
   en arabe rend sa première lettre telle quelle ; les particules en minuscules (« de la Tour »)
   ne comptent pas ; point, tiret, souligné et espace séparent les mots. Avec `lettres` à 2 :
   les deux premiers mots à majuscule, ou les deux premiers mots si aucun n'en a. Sans nom : chaîne vide, à l'appelant d'écrire « ? ». */
const ARABE = /\p{Script=Arabic}/u

export function initiale(nom, lettres = 1) {
  const propre = String(nom ?? '').trim()
  if (!propre) return ''
  if (ARABE.test(propre)) return Array.from(propre)[0]
  // Un mot compte s'il commence par une lettre ou un chiffre : « (démonstration) » n'est pas un nom.
  const mots = propre.split(/[\s._-]+/).filter((m) => /^[\p{L}\p{N}]/u.test(m))
  // En deux lettres, un mot qui commence par un chiffre compte aussi (« Commercial 1 » : « C1 »).
  const compte = lettres > 1 ? /^[\p{Lu}\p{N}]/u : /^\p{Lu}/u
  const majuscules = mots.some((m) => /^\p{Lu}/u.test(m)) ? mots.filter((m) => compte.test(m)) : []
  // Aucun mot à majuscule (« client test ») : les premiers mots, autant que de lettres demandées.
  const retenus = (majuscules.length ? majuscules : mots.length ? mots : [propre]).slice(0, lettres)
  return retenus.map((m) => Array.from(m)[0].toUpperCase()).join('')
}
