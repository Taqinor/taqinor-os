import { genreArticle } from '../../dessin/genreArticle'
import { compte, jour, majuscule, quantite } from '../../commun/mots'

/* Les phrases de l'accueil, faites des seuls champs servis par `aujourdhui/`. */
const GENRES = {
  panneau: ['panneau', 'panneaux'], onduleur: ['onduleur'], batterie: ['batterie'], pompe: ['pompe'],
  variateur: ['variateur'], coffret: ['coffret'], connecteur: ['connecteur'], rail: ['rail'], crochet: ['crochet'],
}

export const nombre = (v) => Number(v) || 0
/** Au téléphone et dans les phrases : le nom court quand le serveur le donne. */
export const nomDe = (a) => a?.nom_court ?? a?.nom

/** « 72 panneaux, 2 onduleurs » ; « 6 rails, 40 m de câble » ; un genre inconnu garde le nom de l'article. */
export function resume(articles, champ) {
  const groupes = new Map()
  for (const a of articles ?? []) {
    const genre = genreArticle(a)
    const metre = genre === 'cable' && a.unite === 'm'
    const cle = metre ? 'cable' : GENRES[genre] ? genre : `article-${a.produit_id}`
    const g = groupes.get(cle) ?? { total: 0, article: a, cle }
    g.total += nombre(a[champ])
    groupes.set(cle, g)
  }
  return [...groupes.values()].map(({ total, article, cle }) => {
    if (cle === 'cable') return `${quantite(total, 'm')} de câble`
    if (GENRES[cle]) return compte(total, ...GENRES[cle])
    return `${quantite(total, article.unite)} ${nomDe(article)}`
  }).join(', ')
}

/** « aujourd'hui », « demain » ou « mercredi 30 », vus depuis l'heure des chiffres servis. */
export const quand = (iso, genere, options) => jour(iso, { auj: genere?.slice(0, 10), ...options })
export const majQuand = (iso, genere, options) => majuscule(quand(iso, genere, options))

export const manques = (c) => (Array.isArray(c.manque) ? c.manque : [])
const COMMANDE = { non: 'pas commandé', brouillon: 'commande en brouillon', envoyee: 'commandé' }

/** « Il manque 1 » en gras, puis « coffret AC, pas commandé. » ; l'état de commande seulement s'il est servi. */
export function partiesManque(m) {
  const q = quantite(m.reste ?? m.quantite, m.unite)
  if (!q || !nomDe(m)) return { fort: 'Il manque du matériel', suite: null }
  const etat = COMMANDE[m.commande]
  return { fort: `Il manque ${q}`, suite: etat ? `${nomDe(m)}, ${etat}.` : nomDe(m) }
}
export const phraseManque = (m) => {
  const { fort, suite } = partiesManque(m)
  return [fort, suite].filter(Boolean).join(' ')
}

/** L'arrivée prévue de la commande envoyée, sinon l'arrivée au plus tôt, puis le jour de la pose. */
export function quandArrive(m, datePose, genere) {
  const arrivee = m.commande === 'envoyee' && m.arrivee_prevue
    ? `Arrivée prévue ${quand(m.arrivee_prevue, genere)}`
    : m.au_plus_tot ? `Au plus tôt ${quand(m.au_plus_tot, genere)}` : null
  const pose = datePose ? `Pose ${quand(datePose, genere)}` : null
  if (!arrivee) return pose
  if (m.au_plus_tot && m.au_plus_tot === datePose) return `${arrivee}, le jour de la pose.`
  return [`${arrivee}.`, pose ? `${pose}.` : null].filter(Boolean).join(' ')
}
export const resteACharger = (c) => Math.max(0, nombre(c.articles_total) - nombre(c.articles_prets))
export const libelleCharger = (c) => (
  c.commence_par ? `Reprendre le chargement · ${quantite(resteACharger(c))} à charger` : `Charger ${c.installation.nom}`
)
export const versCharger = (c) => `/stock/charger?chantier=${c.installation.id}`
export const versRendre = (r) => (r ? `/stock/rendre?chantier=${r.installation_id}` : '/stock/rendre')
