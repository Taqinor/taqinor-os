/* Lot 90 (B28) — une phrase SERVIE où une valeur manque (« Panneaux posés au calepinage — → 30 ») se lit avec ce qui manque,
   jamais avec un tiret en tête ni une flèche sans départ ou sans arrivée. Rien n'est calculé ; une phrase entière est rendue
   telle quelle. */
export function phraseSansTrou(texte) {
  if (typeof texte !== 'string') return texte ?? ''
  return texte
    .replace(/\s*—\s*→\s*—(?=\s*(;|$))/g, ' : non renseigné')
    .replace(/\s*—\s*→\s*([^;]+?)(?=\s*(;|$))/g, ' : $1 (rien d’enregistré avant)')
    .replace(/\s*→\s*—(?=\s*(;|$))/g, ', retiré depuis')
}
