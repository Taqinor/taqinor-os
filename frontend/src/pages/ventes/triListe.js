// Recherche, tri et sommes des listes d'argent, sans React ni réseau. Les montants
// viennent du serveur : ici on les additionne en centimes entiers et on les range,
// jamais on ne les recalcule.
import { toNumber } from '../../lib/format.js'

const ACCENTS = new RegExp('[\\u0300-\\u036f]', 'g')

export const sansAccent = (texte) => String(texte ?? '')
  .normalize('NFD').replace(ACCENTS, '').toLowerCase().trim()

export const enCentimes = (valeur) => Math.round((toNumber(valeur) || 0) * 100)

/** Somme exacte (centimes entiers) d'un montant servi, sur TOUTE la liste donnée. */
export const somme = (liste, lire) =>
  liste.reduce((total, ligne) => total + enCentimes(lire(ligne)), 0) / 100

/** Une seule écriture des montants par écran : les centimes partout s'il y en a un. */
export const decimalesDe = (valeurs) => (valeurs.some((v) => enCentimes(v) % 100 !== 0) ? 2 : 0)

/** `-reste` dans l'adresse donne `{ cle: 'reste', sens: 'desc' }`. */
export function lireTri(brut, cles) {
  const cle = String(brut ?? '').replace(/^-/, '')
  return cles.includes(cle) ? { cle, sens: brut.startsWith('-') ? 'desc' : 'asc' } : null
}

/** Tri suivant après un clic ; `premier` donne le sens du premier clic par colonne. */
export function triSuivant(tri, cle, premier = {}) {
  const sens = tri?.cle === cle
    ? (tri.sens === 'desc' ? 'asc' : 'desc')
    : (premier[cle] ?? 'asc')
  return sens === 'desc' ? `-${cle}` : cle
}

/** Range une copie de la liste selon `lecteurs[cle]` (texte ou nombre). */
export function trierPar(liste, tri, lecteurs) {
  const lire = lecteurs[tri.cle]
  const signe = tri.sens === 'desc' ? -1 : 1
  return [...liste].sort((a, b) => {
    const x = lire(a)
    const y = lire(b)
    const ecart = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { sensitivity: 'base' })
    return ecart * signe || (b.id ?? 0) - (a.id ?? 0)
  })
}

/** Une saisie « 67 000 » ou « 67000,50 » lue comme un début de montant, sinon null. */
export function lireMontantCherche(texte) {
  const net = String(texte ?? '').replace(/mad|dh/i, '').replace(/\s/g, '').replace(',', '.')
  return /^\d+(\.\d{0,2})?$/.test(net) ? net : null
}

export function montantCorrespond(valeur, cherche) {
  const ecrit = (Math.abs(enCentimes(valeur)) / 100).toFixed(2)
  return ecrit.startsWith(cherche)
}

/** « 2027-01-12 » lu « 12/01/2027 » ; rien sans date. */
export const dateFr = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

/** « 12/01 » à moins de six mois d'aujourd'hui, où l'année va de soi ; « 12/01/2026 » sinon. */
export const dateCourte = (iso, aujourdhui) => {
  const entiere = dateFr(iso)
  const jours = Math.abs(Date.parse(String(iso ?? '').slice(0, 10)) - Date.parse(String(aujourdhui ?? '').slice(0, 10))) / 864e5
  return entiere && jours < 180 ? entiere.slice(0, 5) : entiere
}
