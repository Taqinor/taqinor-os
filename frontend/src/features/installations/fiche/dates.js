/* Dates servies « AAAA-MM-JJ » en toutes lettres (« mercredi 23 décembre »),
   lues en UTC : aucun décalage de fuseau ne change le jour affiché. */
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre']

export function dateLongue(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(typeof iso === 'string' ? iso : '')
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  const jour = d.getUTCDate()
  return `${JOURS[d.getUTCDay()]} ${jour === 1 ? '1er' : jour} ${MOIS[d.getUTCMonth()]}`
}

// « 2026-12-23 » → « 23 déc. ».
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export function dateCourte(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return null
  const jour = Number(m[3])
  return `${jour === 1 ? '1er' : jour} ${MOIS_COURTS[Number(m[2]) - 1]}`
}

// « 08:00:00 » → « 8 h » ; « 08:30:00 » → « 8 h 30 ».
export function heureParlee(hms) {
  const m = /^(\d{2}):(\d{2})/.exec(typeof hms === 'string' ? hms : '')
  if (!m) return null
  return `${Number(m[1])}\u00a0h${m[2] === '00' ? '' : `\u00a0${m[2]}`}`
}
