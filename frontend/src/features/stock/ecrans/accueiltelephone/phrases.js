import { jour, majuscule, nomCourt, nombreDe, quantite, uniteDe } from '../../commun/mots'

/* Les phrases de l'accueil, faites des seuls champs servis par `aujourdhui/`. */
export const nombre = (v) => Number(v) || 0

/* Regroupés sous un mot SEULEMENT si le nom (court, sinon entier) commence par ce mot de métier (« 72 panneaux ») :
   jamais le genre du dessin. Une longueur ne se regroupe que pour le câble ; le reste se dit article par article. */
const metier = (nom) => { const tete = (nom ?? '').split(' ')[0].toLowerCase(); return tete && nombreDe(2, { nom: tete }) !== `2 × ${tete}` ? tete : null }
function motDeTete(a, total) {
  const tete = nomCourt(a).split(' ')[0].toLowerCase()
  const unite = uniteDe(a)
  const mesure = /[^\d\s.,]/.test(quantite(total, unite) ?? '')
  if (mesure) return tete === 'câble' ? tete : null
  return metier(a.nom_court) ?? metier(a.nom) // le nom court peut commencer par la marque : « Jinko 710 Wc »
}

/** « 72 panneaux, 2 onduleurs » ; « 6 rails, 40 m de câble » ; « 200 × Vis inox ». */
export function resume(articles, champ) {
  const groupes = new Map()
  for (const a of articles ?? []) {
    const mot = motDeTete(a, nombre(a[champ]))
    const cle = mot ? `${mot}|${uniteDe(a)}` : `article-${a.produit_id}`
    const g = groupes.get(cle) ?? { total: 0, article: mot ? { nom: mot, unite: uniteDe(a) } : a }
    g.total += nombre(a[champ])
    groupes.set(cle, g)
  }
  return [...groupes.values()].map(({ total, article }) => nombreDe(total, article)).join(', ')
}

/** « aujourd'hui », « demain » ou « mercredi 30 », vus depuis l'heure des chiffres servis. */
export const quand = (iso, genere, options) => jour(iso, { auj: genere?.slice(0, 10), ...options })
export const majQuand = (iso, genere, options) => majuscule(quand(iso, genere, options))

/* `jour` servi par `a_charger` (en_retard, aujourdhui, demain) ; sans lui, la date de pose le dit. */
export const jourDe = (c, genere) => {
  const date = c.installation?.date_pose
  // « demain » servi sur une pose plus lointaine : la date fait foi.
  if (c.jour && !(c.jour === 'demain' && date && quand(date, genere) !== 'demain')) return c.jour
  if (!date) return null
  if (date < genere?.slice(0, 10)) return 'en_retard'
  return { "aujourd'hui": 'aujourdhui', demain: 'demain' }[quand(date, genere)] ?? null
}
/** La pose du jour d'abord, puis le retard, puis demain. */
const RANG = { aujourdhui: 0, en_retard: 1, demain: 2 }
export const parUrgence = (genere) => (a, b) => (RANG[jourDe(a, genere)] ?? 3) - (RANG[jourDe(b, genere)] ?? 3)
  || String(a.installation.date_pose).localeCompare(String(b.installation.date_pose))

export const manques = (c) => (Array.isArray(c.manque) ? c.manque : [])
const COMMANDE = { non: 'pas commandé', brouillon: 'commande en brouillon', envoyee: 'commandé' }

/** « 1 coffret AC, pas commandé » ; l'état de commande seulement s'il est servi. */
const ditManque = (m) => {
  if (!nombre(m.quantite) || !nomCourt(m)) return 'du matériel'
  const etat = COMMANDE[m.commande]
  return etat ? `${nombreDe(m.quantite, m)}, ${etat}` : nombreDe(m.quantite, m)
}
export const phraseManque = (m) => `Il manque ${ditManque(m)}`

/** TOUTES les lignes qui manquent : « Il manque 1 » en gras, puis le reste de la phrase. */
export function partiesManque(liste) {
  const phrase = `${liste.map(ditManque).join(' ; ')}.`
  const [premier] = liste
  const combien = quantite(premier.quantite, uniteDe(premier))
  if (!nombre(premier.quantite) || !phrase.startsWith(combien)) return { fort: 'Il manque', suite: phrase }
  return { fort: `Il manque ${combien}`, suite: phrase.slice(combien.length).trim() }
}

/** L'arrivée prévue de la commande envoyée, sinon l'arrivée au plus tôt, puis le jour de la pose. Plusieurs
    lignes aux arrivées différentes : seul le jour de la pose est dit. */
export function quandArrive(liste, datePose, genere) {
  const arrivee = (m) => {
    if (m.commande === 'envoyee' && m.arrivee_prevue) return `Arrivée prévue ${quand(m.arrivee_prevue, genere)}`
    return m.au_plus_tot ? `Au plus tôt ${quand(m.au_plus_tot, genere)}` : null
  }
  const dites = liste.map(arrivee)
  const commune = dites.every((d) => d === dites[0]) ? dites[0] : null
  const pose = datePose ? `Pose ${quand(datePose, genere)}` : null
  if (!commune) return pose
  if (liste.every((m) => m.au_plus_tot === datePose)) return `${commune}, le jour de la pose.`
  return [`${commune}.`, pose ? `${pose}.` : null].filter(Boolean).join(' ')
}
export const resteACharger = (c) => Math.max(0, nombre(c.articles_total) - nombre(c.articles_prets))
export const libelleCharger = (c) => (
  c.commence_par ? `Reprendre le chargement · ${quantite(resteACharger(c))} à charger` : `Charger ${c.installation.nom}`
)
export const versCharger = (c) => `/stock/charger?chantier=${c.installation.id}`
export const versRendre = (r) => (r ? `/stock/rendre?chantier=${r.installation_id}` : '/stock/rendre')
