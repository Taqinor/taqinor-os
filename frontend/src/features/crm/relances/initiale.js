/* L'initiale d'une personne, en UNE lettre (maquette du suivi). Règle commune du rond aux
   initiales : un nom en arabe rend sa première lettre telle quelle ; les particules en
   minuscules (« de la Tour ») ne comptent pas ; point, tiret, souligné et espace séparent
   les mots. Sans nom : chaîne vide, à l'appelant d'écrire « ? ». */
const ARABE = /\p{Script=Arabic}/u

export function initiale(nom) {
  const propre = String(nom ?? '').trim()
  if (!propre) return ''
  if (ARABE.test(propre)) return Array.from(propre)[0]
  const mots = propre.split(/[\s._-]+/).filter(Boolean)
  const premier = mots.find((m) => /^\p{Lu}/u.test(m)) ?? mots[0] ?? propre
  return Array.from(premier)[0].toUpperCase()
}
