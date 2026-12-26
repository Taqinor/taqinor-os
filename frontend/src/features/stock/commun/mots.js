import { formatNumber, toNumber } from '../../../lib/format'
import { heureMaroc, todayLocalIso } from '../../../lib/dateLocale'

/** « 2026-12-28 », 3 → « 2026-12-31 » ; un nombre négatif recule. */
export const decaler = (iso, jours) => todayLocalIso(new Date(Date.parse(`${iso}T12:00:00Z`) + jours * 86400000), 'UTC')

/* Stock L5 — les mots et les nombres du module, écrits pareil sur tous les écrans (A2-DECISIONS, règle 1).
   Une valeur absente rend `null` : l'écran omet sa zone ou dit « à renseigner », jamais un zéro inventé. */
export const MOTS = { enStock: 'En stock', promis: 'Promis', disponible: 'Disponible', enRoute: 'En route' }

/** 640, 'm' → « 640 m » ; 5, 'u' → « 5 ». */
export function quantite(valeur, unite = '') {
  const n = toNumber(valeur)
  if (n === null) return null
  const texte = formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 2 })
  return unite && !['u', 'unite', 'unité', 'pce', 'pièce', 'piece'].includes(String(unite).toLowerCase()) ? `${texte} ${unite}` : texte
}
/** Unité d'un article. Sur `produits/`, `unite` est un IDENTIFIANT et le code est `unite_stock` ; dans les réponses des
    gestes, du journal et d'aujourdhui/, `unite` est déjà le code. */
export const uniteDe = (a) => a?.unite_stock ?? (typeof a?.unite === 'string' ? a.unite : '')
/** Nom à dire au téléphone et dans une phrase. */
export const nomCourt = (a) => a?.nom_court || a?.nom || ''
// Mots de métier qui prennent la marque du pluriel ; une marque ou un modèle en tête du nom ne se met jamais au pluriel.
const METIER = { panneau: 'panneaux', onduleur: 'onduleurs', batterie: 'batteries', variateur: 'variateurs', coffret: 'coffrets', connecteur: 'connecteurs', rail: 'rails',
  crochet: 'crochets', pompe: 'pompes', disjoncteur: 'disjoncteurs', parafoudre: 'parafoudres', sectionneur: 'sectionneurs', compteur: 'compteurs', structure: 'structures' }
/** 72, article → « 72 panneaux Jinko 710 Wc » ; 40 m → « 40 m de câble 6 mm² noir » ; mot de tête inconnu → « 3 × Jinko Tiger Neo ». */
export function nombreDe(n, article) {
  const nom = nomCourt(article)
  const combien = quantite(n, uniteDe(article))
  if (combien === null) return nom
  const [tete, ...reste] = nom.split(' ')
  const mot = tete.toLowerCase()
  if (/[^\d\s.,]/.test(combien)) return /^câble$/i.test(tete) ? `${combien} de ${[mot, ...reste].join(' ')}` : `${combien} · ${nom}`
  if (!METIER[mot]) return `${combien} × ${nom}`
  return `${combien} ${[pluriel(toNumber(n), mot, METIER[mot]), ...reste].join(' ')}`
}
/** Le même, réduit au mot de métier pour une colonne étroite : « 24 panneaux », « 40 m de câble » ; mot inconnu : nom entier. */
export function nombreCourtDe(n, article) {
  const bref = nombreDe(n, { nom: nomCourt(article).split(' ')[0], unite: uniteDe(article) })
  return bref.includes(' × ') || bref.includes(' · ') ? nombreDe(n, article) : bref
}
/** L'unité à écrire à côté d'un nombre : rien pour des pièces (même règle que `quantite`). */
export const uniteAffichee = (unite) => (quantite(0, unite) === '0' ? '' : unite)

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
/** Le motif du serveur écrit « (BCF BCF-202612-0004) » : le sigle se dit « commande », le numéro reste. */
export const enClair = (note) => (note || '').replace(/\bBCF (?=\S)/g, 'commande ')
/** « Équipe Youssef », que le serveur nomme l'équipe « Youssef » ou « Équipe Youssef ». */
export const equipeDite = (nom) => (nom ? (/^équipe(\s|$)/i.test(nom) ? nom : `Équipe ${nom}`) : null)

export const lieu = (nom) => String(nom ?? '').replace(/^dépôt principal$/i, 'Dépôt')
