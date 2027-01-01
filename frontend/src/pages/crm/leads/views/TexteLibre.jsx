// Texte tapé par quelqu'un (résumé d'activité, note) : chaque numéro y est isolé
// de gauche à droite, sinon un texte en arabe inverse ses groupes de chiffres.
const NUMERO = /(\+?\d(?:[ .-]?\d){7,})/

export default function TexteLibre({ texte }) {
  return String(texte ?? '').split(NUMERO).map((bout, i) => (
    // Rangs impairs : les numéros capturés par la coupe.
    i % 2 ? <bdi key={i} dir="ltr">{bout}</bdi> : bout
  ))
}
