/* Stock L5 — le journal : filtres, jours, mots d'une ligne. Tout vient de `GET /stock/journal/`. */
import { lieu } from '../../commun/mots'

export const CHIPS = [
  { cle: '', mot: 'Tout' },
  { cle: 'chargement', mot: 'Chargements' },
  { cle: 'retour', mot: 'Retours' },
  { cle: 'pose,sortie', mot: 'Poses et sorties' },
  { cle: 'entree', mot: 'Entrées' },
  { cle: 'casse,ajustement,annulation', mot: 'Casse et corrections' },
]

export const PERIODES = [
  { cle: '1', mot: "aujourd'hui", jours: 1 },
  { cle: '7', mot: '7 derniers jours', jours: 7 },
  { cle: '30', mot: '30 derniers jours', jours: 30 },
  { cle: 'tout', mot: 'tout', jours: 0 },
]

export const GENRES = {
  chargement: { mot: 'Chargement', icone: 'camion', annuler: 'le chargement' },
  retour: { mot: 'Retour', icone: 'depot', annuler: 'le retour' },
  pose: { mot: 'Pose', icone: 'maison', annuler: 'la pose' },
  sortie: { mot: 'Sortie', icone: 'haut', annuler: 'la sortie' },
  entree: { mot: 'Entrée', icone: 'telecharger', annuler: "l'entrée" },
  casse: { mot: 'Casse', icone: 'alerte', annuler: 'la casse' },
  ajustement: { mot: 'Correction', icone: 'crayon', annuler: 'la correction' },
  annulation: { mot: 'Annulation', icone: 'retour', annuler: "l'annulation" },
}

/** « 2026-12-28 » à l'heure du Maroc. */
export function cleJour(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(date)
}

export function reculer(cle, jours) {
  const d = new Date(`${cle}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - jours)
  return d.toISOString().slice(0, 10)
}

const nomJour = (cle, options) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options })
  .format(new Date(`${cle}T12:00:00Z`)).replace(',', '')
const Haut = (t) => t.charAt(0).toUpperCase() + t.slice(1)

/** « mardi 29 » */
export const jourCourt = (cle) => nomJour(cle, { weekday: 'long', day: 'numeric' })

/** « Lundi 28 décembre » */
export const jourLong = (cle) => Haut(nomJour(cle, { weekday: 'long', day: 'numeric', month: 'long' }))

/** « Aujourd'hui, lundi 28 », « Samedi 26, avant-hier », « Jeudi 24 » */
export function titreJour(cle, auj) {
  const court = nomJour(cle, { weekday: 'long', day: 'numeric' })
  if (cle === auj) return `Aujourd'hui, ${court}`
  if (cle === reculer(auj, 1)) return `Hier, ${court}`
  if (cle === reculer(auj, 2)) return `${Haut(court)}, avant-hier`
  return Haut(court)
}

export function parametres({ genre, periode, chantier, personne, article }, auj = cleJour()) {
  const p = {}
  if (genre) p.genre = genre
  const jours = PERIODES.find((x) => x.cle === periode)?.jours
  if (jours) { p.date_min = reculer(auj, jours - 1); p.date_max = auj }
  if (chantier) p.installation = chantier
  if (personne) p.par = personne
  if (article) p.produit = article
  return p
}

/** Jours puis blocs : une ligne seule, ou une paire « annulée + son annulation ». */
export function enJours(lignes) {
  const parCle = new Map(lignes.map((l) => [l.cle, l]))
  const jours = []
  const pris = new Set()
  for (const l of lignes) {
    if (pris.has(l.cle)) continue
    const cle = l.date.slice(0, 10)
    if (jours.at(-1)?.cle !== cle) jours.push({ cle, blocs: [] })
    const origine = l.annule_ligne ? parCle.get(l.annule_ligne) : null
    if (origine && origine.date.slice(0, 10) === cle) {
      pris.add(origine.cle)
      jours.at(-1).blocs.push({ cle: l.cle, paire: [l, origine] })
    } else {
      jours.at(-1).blocs.push({ cle: l.cle, ligne: l })
    }
  }
  return jours
}

const bas = (nom) => (nom ? lieu(nom).toLowerCase().replace(/(camionnette )(\p{L})/u, (_, a, b) => a + b.toUpperCase()) : '')

export const titreArticles = (l) => (l.articles.length === 1
  ? l.articles[0].nom
  : `${l.installation?.nom || GENRES[l.genre]?.mot} · ${l.articles.length} articles`)

/** La ligne du dessous : d'où vers où, pour qui, ou la note. */
export function trajet(l, heureOrigine) {
  if (l.genre === 'annulation') return heureOrigine ? `Annule la ligne de ${heureOrigine}` : l.note || ''
  if (l.de && l.vers) {
    const t = `${Haut(bas(l.de.nom))} → ${bas(l.vers.nom)}`
    return l.note ? `${t}, ${l.note}` : t
  }
  const depart = l.genre === 'casse' && l.de ? Haut(bas(l.de.nom)) : ''
  const suite = l.installation && l.articles.length === 1 ? l.installation.nom : ''
  return [depart, suite, l.note].filter(Boolean).join(', ')
}

export const nombre = (q) => new Intl.NumberFormat('fr-FR').format(Math.abs(Number(q)))
export const signe = (q) => `${Number(q) > 0 ? '+' : '−'}${nombre(q)}`
export const prenom = (p) => (p?.nom || '').split(' ')[0]

const MOTS_PLURIEL = [[/panneau/i, 'panneaux'], [/connecteur|mc4/i, 'connecteurs'], [/onduleur/i, 'onduleurs'],
  [/batterie/i, 'batteries'], [/rail/i, 'rails'], [/coffret/i, 'coffrets'], [/crochet/i, 'crochets'],
  [/c[âa]ble/i, 'câble'], [/pompe/i, 'pompes'], [/variateur/i, 'variateurs']]
/** « 24 panneaux » : le mot court vient du nom du produit. */
export const motArticle = (nom) => MOTS_PLURIEL.find(([re]) => re.test(nom))?.[1] || ''
