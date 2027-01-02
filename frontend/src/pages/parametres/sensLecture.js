// Même règle que `apps/parametres/sens_lecture.py` : l'aperçu montre ce qui
// part. En arabe, une marque invisible garde les numéros de gauche à droite.
const ARABE = /[\u0600-\u06ff]/
const NUMERO = /(?<![A-Za-z0-9_/=+%.\-\u200e])(\+\d[\d -]*\d|\d+(?: \d+)+|\d+(?:-\d+){2,})/g

export function garderLeSens(texte) {
  if (!texte || !ARABE.test(texte)) return texte
  return texte.replace(NUMERO, '\u200e$1')
}
