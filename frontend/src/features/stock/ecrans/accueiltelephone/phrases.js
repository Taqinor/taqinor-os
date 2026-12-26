import { genreArticle } from '../../dessin/genreArticle'
import { compte, jour, majuscule, quantite } from '../../commun/mots'

/* Les phrases de l'accueil, faites des seuls champs servis par `aujourdhui/`. */
const GENRES = {
  panneau: ['panneau', 'panneaux'], onduleur: ['onduleur'], batterie: ['batterie'], pompe: ['pompe'],
  variateur: ['variateur'], coffret: ['coffret'], connecteur: ['connecteur'], rail: ['rail'], crochet: ['crochet'],
}

export const nombre = (v) => Number(v) || 0

/** « 72 panneaux, 2 onduleurs » ; « 6 rails, 40 m de câble » ; un genre inconnu garde le nom de l'article. */
export function resume(articles, champ) {
  const groupes = new Map()
  for (const a of articles ?? []) {
    // `genreArticle` lit « bride » dans « hybride » (crochet) : un onduleur reste un onduleur.
    const genre = /^onduleur/i.test(a.nom ?? '') ? 'onduleur' : genreArticle(a)
    const metre = genre === 'cable' && a.unite === 'm'
    const cle = metre ? 'cable' : GENRES[genre] ? genre : `article-${a.produit_id}`
    const g = groupes.get(cle) ?? { total: 0, article: a, cle }
    g.total += nombre(a[champ])
    groupes.set(cle, g)
  }
  return [...groupes.values()].map(({ total, article, cle }) => {
    if (cle === 'cable') return `${quantite(total, 'm')} de câble`
    if (GENRES[cle]) return compte(total, ...GENRES[cle])
    return `${quantite(total, article.unite)} ${article.nom}`
  }).join(', ')
}

/** « aujourd'hui », « demain » ou « mercredi 30 », vus depuis l'heure des chiffres servis. */
export const quand = (iso, genere, options) => jour(iso, { auj: genere?.slice(0, 10), ...options })
export const majQuand = (iso, genere, options) => majuscule(quand(iso, genere, options))

export const manques = (c) => (Array.isArray(c.manque) ? c.manque : [])
export const phraseManque = (m) => {
  const q = quantite(m.reste ?? m.quantite, m.unite)
  return q && m.nom ? `Il manque ${q} ${m.nom}` : 'Il manque du matériel'
}
export const resteACharger = (c) => Math.max(0, nombre(c.articles_total) - nombre(c.articles_prets))
export const libelleCharger = (c) => (
  c.commence_par ? `Reprendre le chargement · ${quantite(resteACharger(c))} à charger` : `Charger ${c.installation.nom}`
)
export const versCharger = (c) => `/stock/charger?chantier=${c.installation.id}`
export const versRendre = (r) => (r ? `/stock/rendre?chantier=${r.installation_id}` : '/stock/rendre')
