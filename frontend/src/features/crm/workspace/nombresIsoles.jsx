// L5F-224 — dans un texte écrit de droite à gauche, les groupes d'un numéro (« 06 00 11 22 33 ») seraient remis dans
// l'autre ordre : chaque nombre est isolé de gauche à droite. Une heure (« 18:30 », « 18 h 30 ») ou un nombre à virgule
// forme UN SEUL nombre : coupé en deux isolats, il s'afficherait « 30:18 ». Un texte sans lettre arabe ni hébraïque
// reste tel quel.
export const DROITE_A_GAUCHE = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/
const NOMBRE = /(\+?\d(?:[ .\u00a0\u202f/-]*\d|[:,]\d|[ \u00a0\u202f]?h[ \u00a0\u202f]?\d)*)/

export function nombresIsoles(texte) {
  if (!DROITE_A_GAUCHE.test(texte ?? '')) return texte
  return texte.split(NOMBRE).map((morceau, i) => (
    i % 2 ? <span key={i} dir="ltr">{morceau}</span> : morceau
  ))
}
