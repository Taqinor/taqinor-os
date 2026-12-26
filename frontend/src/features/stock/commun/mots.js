import { formatNumber, toNumber } from '../../../lib/format'
import { heureMaroc, todayLocalIso } from '../../../lib/dateLocale'

/* Stock L5 — les mots et les nombres du module, écrits pareil sur tous les écrans (A2-DECISIONS, règle 1).
   Une valeur absente rend `null` : l'écran omet sa zone ou dit « à renseigner », jamais un zéro inventé. */
export const MOTS = { enStock: 'En stock', promis: 'Promis', disponible: 'Disponible', enRoute: 'En route' }

/** 640, 'm' → « 640 m » ; 5, 'u' → « 5 ». */
export function quantite(valeur, unite = '') {
  const n = toNumber(valeur)
  if (n === null) return null
  const texte = formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 2 })
  return unite && !['u', 'unite', 'unité', 'pce'].includes(String(unite).toLowerCase()) ? `${texte} ${unite}` : texte
}
/** « Disponible » servi négatif (plus promis qu'en stock) : l'écran écrit 0 et « il en manque N » (règle 3). */
export const libre = (disponible) => {
  const n = toNumber(disponible)
  return n === null ? { disponible: null, manque: 0 } : { disponible: Math.max(0, n), manque: Math.max(0, -n) }
}
export const pluriel = (n, mot, mots = `${mot}s`) => (Math.abs(n) >= 2 ? mots : mot)
/** 3, 'article' → « 3 articles ». */
export const compte = (n, mot, mots) => `${quantite(n)} ${pluriel(n, mot, mots)}`

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const jourUtc = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null
}
export const majuscule = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t)

/** Date (« AAAA-MM-JJ… ») → « aujourd'hui », « mardi 29 », ou « lundi 4 janvier » si le mois n'est pas celui d'aujourd'hui.
    `relatif: false` : jamais « aujourd'hui » / « demain » / « hier ». */
export function jour(iso, { relatif = true, auj = todayLocalIso() } = {}) {
  const d = jourUtc(iso)
  if (!d) return null
  const base = jourUtc(auj)
  const ecart = Math.round((d - base) / 86400000)
  if (relatif && ecart === 0) return "aujourd'hui"
  if (relatif && ecart === 1) return 'demain'
  if (relatif && ecart === -1) return 'hier'
  const memeMois = d.getUTCMonth() === base.getUTCMonth() && d.getUTCFullYear() === base.getUTCFullYear()
  const an = d.getUTCFullYear() === base.getUTCFullYear() || Math.abs(ecart) < 120 ? '' : ` ${d.getUTCFullYear()}`
  const n = d.getUTCDate() === 1 ? '1er' : d.getUTCDate()
  return `${JOURS[d.getUTCDay()]} ${n}${memeMois ? '' : ` ${MOIS[d.getUTCMonth()]}`}${an}`
}
/** « 08:40 », heure du Maroc. */
export const heure = (instant) => (instant ? heureMaroc(instant) : null)
/** « chiffres de 08:40 » */
export const chiffresDe = (instant) => (instant ? `chiffres de ${heure(instant)}` : null)
/** « Dépôt principal » se dit « Dépôt » à l'écran. */
export const lieu = (nom) => String(nom ?? '').replace(/^dépôt principal$/i, 'Dépôt')
