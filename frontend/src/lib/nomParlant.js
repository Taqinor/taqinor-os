/* DT-56 — « IMG_1234.jpg » ne dit rien : un nom court est proposé, du genre
   « Photo - Fassi - 2027-01-02 (IMG_1234).jpg ». L'ancien nom y reste lisible,
   et rien n'est renommé sans le geste de la personne. */

// Ce que les appareils, scanners et messageries écrivent d'eux-mêmes.
const SANS_SENS = new Set((
  'img image images photo photos pic dsc dscn dcim pxl mvimg cam camera scan scanned numerisation numerise document '
  + 'documents doc fichier file capture ecran decran screenshot screen shot whatsapp wa signal telegram facetune snapchat '
  + 'at am pm a de du le d received download telechargement copie copy sans titre untitled new nouveau burst cover portrait night mp jpg jpeg pdf'
).split(' '))
const UUID = /[0-9a-f]{8}-?([0-9a-f]{4}-?){3}[0-9a-f]{12}/gi

const couper = (nom) => {
  const point = nom.lastIndexOf('.')
  return point > 0 ? [nom.slice(0, point), nom.slice(point)] : [nom, '']
}

/** Le nom ne porte que des chiffres et des mots d'appareil. */
export function nomSansSens(nom) {
  const mots = couper(nom)[0].replace(UUID, ' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}+/gu) ?? []
  return mots.every((mot) => SANS_SENS.has(mot))
}

const jourLocal = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')

/** Le nom proposé, ou `null` si le fichier a déjà un nom qui dit quelque chose.
    `sujet` : le nom de la fiche ou du dossier. */
export function nomPropose(nom, sujet, jour = new Date()) {
  if (!nomSansSens(nom)) return null
  const [ancien, extension] = couper(nom)
  const genre = /\.(jpe?g|png|webp|heic)$/i.test(extension) ? 'Photo' : 'Document'
  return `${[genre, sujet, jourLocal(jour)].filter(Boolean).join(' - ')} (${ancien})${extension}`
}
