// L5 lot 7 — mots, dates et écarts des écrans « Regard du matin » et « Mes
// chiffres ». Les dates écrites viennent TOUJOURS des bornes renvoyées par le
// serveur (chaînes « AAAA-MM-JJ », jamais relues dans le fuseau du poste).
import { formatEcartPct, formatMAD, formatNumber, toNumber } from '../../../lib/format'

export const mad = (v) => formatMAD(v, { decimals: 0 })
// R4 — une liste et son total s'écrivent aux centimes : arrondies au dirham,
// les lignes affichées ne retombent pas sur le total affiché.
export const madExact = (v) => formatMAD(v)

export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

const morceaux = (iso) => iso.slice(0, 10).split('-').map(Number)
const quantieme = (j) => (j === 1 ? '1er' : String(j))
const utc = (iso) => { const [a, m, j] = morceaux(iso); return Date.UTC(a, m - 1, j) }

export function jourMois(iso) {
  const [, m, j] = morceaux(iso)
  return `${quantieme(j)} ${MOIS[m - 1]}`
}

// « du 1er au 10 janvier » ; `annee` ajoute l'année.
export function intervalle({ du, au }, { annee = false } = {}) {
  const [a1, m1, j1] = morceaux(du)
  const [a2, m2] = morceaux(au)
  const fin = annee ? `${jourMois(au)} ${a2}` : jourMois(au)
  if (du === au) return `le ${fin}`
  if (a1 !== a2) return `du ${jourMois(du)} ${a1} au ${jourMois(au)} ${a2}`
  if (m1 !== m2) return `du ${jourMois(du)} au ${fin}`
  return `du ${quantieme(j1)} au ${fin}`
}

export const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1)
export const moisDe = (iso) => MOIS[morceaux(iso)[1] - 1]
export const moisPrecedent = (iso) => MOIS[(morceaux(iso)[1] + 10) % 12]
export const deMois = (mois) => (/^[aoû]/.test(mois) ? `d'${mois}` : `de ${mois}`)

// « mois » (même entamé), « trimestre » et « année » civils entiers, sinon « autre ».
export function nomPeriode({ du, au }) {
  const [a1, m1, j1] = morceaux(du)
  const [a2, m2] = morceaux(au)
  if (j1 !== 1 || a1 !== a2) return 'autre'
  if (m1 === m2) return 'mois'
  if (!ajouterJours(au, 1).endsWith('-01')) return 'autre'
  if (m2 - m1 === 2 && m1 % 3 === 1) return 'trimestre'
  return m1 === 1 && m2 === 12 ? 'annee' : 'autre'
}

export function aJour(calculeLe) {
  if (!calculeLe) return ''
  const [, m, j] = calculeLe.slice(0, 10).split('-')
  return `À jour au ${j}/${m} à ${calculeLe.slice(11, 16)}`
}

// Le 1er du mois, période d'un seul jour.
export const premierDuMois = (periode) => Boolean(periode)
  && periode.du === periode.au && periode.du.endsWith('-01')

export function ajouterJours(iso, n) {
  const d = new Date(utc(iso) + n * 86400000)
  const deux = (x) => String(x).padStart(2, '0')
  return `${d.getUTCFullYear()}-${deux(d.getUTCMonth() + 1)}-${deux(d.getUTCDate())}`
}
export const ecartJours = (de, a) => Math.round((utc(a) - utc(de)) / 86400000)

const signe = (n) => (n < 0 ? '−' : '+')

/* Écart d'un chiffre : `dossiers` = nombre de dossiers de la base. Moins de 5 :
   « contre 3 », sans % ; base nulle : pas de %. `sens` : 1 la hausse est
   favorable, -1 défavorable, 0 aucun jugement. */
export function variation({ actuel, avant, dossiers, sens = 1, montant = false }) {
  const a = toNumber(actuel)
  const b = toNumber(avant)
  if (a === null || b === null) return null
  const ecart = Math.round((a - b) * 100) / 100
  if (ecart === 0) return { direction: 'egal' }
  const ecrire = montant ? mad : (v) => formatNumber(v)
  const petit = dossiers < 5
  const pourcent = !petit && b !== 0 ? ` (${formatEcartPct((ecart / b) * 100)})` : ''
  return {
    direction: ecart > 0 ? 'hausse' : 'baisse',
    ecart: `${signe(ecart)}${ecrire(Math.abs(ecart))}${pourcent}`,
    contre: petit ? `contre ${ecrire(b)}` : null,
    mot: sens === 0 ? null : (ecart > 0) === (sens > 0) ? 'favorable' : 'défavorable',
  }
}

// Taux : l'écart se dit en points, la base en « 2 sur 4 ».
export function variationTaux({ pct, avant }) {
  if (toNumber(pct) === null || toNumber(avant?.pct) === null) return null
  const points = Math.round(pct - avant.pct)
  if (points === 0) return { direction: 'egal' }
  return {
    direction: points > 0 ? 'hausse' : 'baisse',
    ecart: `${signe(points)}${Math.abs(points)} point${Math.abs(points) > 1 ? 's' : ''}`,
    contre: `contre ${avant.signes} sur ${avant.envoyes}`,
    mot: points > 0 ? 'favorable' : 'défavorable',
  }
}

// « Voir le devis » / « Voir les 2 devis » ; rien à voir → pas de lien.
export function libelleVoir(nombre, [un, plusieurs]) {
  if (!nombre) return null
  return nombre === 1 ? `Voir ${un}` : `Voir les ${nombre} ${plusieurs}`
}
