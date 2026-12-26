import { toNumber, formatNumber } from '../../../../lib/format'
import { compte, jour, quantite } from '../../commun/mots'
import { genreArticle } from '../../dessin/genreArticle'

/* Stock L5 — Achats : ce qui se DIT à partir des clés servies. Aucun chiffre n'est inventé : la cible d'un article
   est `quantite + disponible + en_route` (la formule du serveur), un montant n'existe que si un prix est servi. */

export const montant = (n) => formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 2 }).replace(/\u202f/g, '\u00a0')

/* « 10 coffrets », « 500 m de câble », « 72 panneaux Jinko… » : le premier mot seul prend le pluriel, et seulement
   quand il est un nom de genre connu ; sinon « n × nom ». */
const GENRES = { panneau: 'panneaux', onduleur: 'onduleurs', batterie: 'batteries', coffret: 'coffrets', crochet: 'crochets', pompe: 'pompes', variateur: 'variateurs', rail: 'rails', connecteur: 'connecteurs', cable: 'câbles' }
const motDe = (genre, n) => (n >= 2 ? GENRES[genre] : genre === 'cable' ? 'câble' : genre)

export function quantiteNommee(n, article, court = false) {
  const nom = article.nom ?? article.produit_nom ?? article.designation ?? ''
  const genre = genreArticle({ nom })
  if (article.unite && article.unite !== 'u') return `${quantite(n, article.unite)} de ${court && GENRES[genre] ? motDe(genre, 1) : nom.charAt(0).toLowerCase() + nom.slice(1)}`
  const [premier, ...reste] = nom.split(' ')
  if (!GENRES[genre] || premier.toLowerCase() !== motDe(genre, 1)) return `${quantite(n)} × ${nom}`
  return court ? `${quantite(n)} ${motDe(genre, n)}` : [quantite(n), motDe(genre, n), ...reste].join(' ')
}

/** La phrase sous le nom d'un article à commander : `{ avant, fort, urgent }` (urgent : il est déjà à découvert). */
export function phraseBesoin(a) {
  const dispo = toNumber(a.disponible)
  const demande = toNumber(a.quantite)
  if (dispo === null || demande === null) return null
  const u = a.unite && a.unite !== 'u' ? a.unite : ''
  const enRoute = toNumber(a.en_route) ?? 0
  const manque = 2 * (toNumber(a.seuil) ?? 0) - dispo - enRoute
  /* Un article au conditionnement : le serveur arrondit au-dessus de ce qui manque. */
  if (u && manque > 0 && demande > manque) return { avant: '', fort: `il manque ${quantite(manque, u)}` }
  const cible = quantite(demande + dispo + enRoute, u)
  return dispo < 0
    ? { avant: `on vise ${cible}, `, fort: `il en manque ${quantite(-dispo, u)}`, urgent: true }
    : { avant: `on vise ${cible}, `, fort: `il en reste ${quantite(dispo, u)}` }
}

/** Le tarif de CE fournisseur, sinon le prix d'achat de la fiche, sinon rien (« prix à demander »). */
export function prixDe(article, fournisseurId, details) {
  const tarif = (details?.tarifs?.[article.produit_id] ?? []).find((t) => t.fournisseur === fournisseurId)
  const prix = toNumber(tarif?.prix_achat) ?? toNumber(details?.fiches?.[article.produit_id]?.prix_achat)
  return prix !== null && prix > 0 ? prix : null
}

export function delaiDe(articles, fournisseurId, details) {
  const jours = articles.map((a) => (details?.tarifs?.[a.produit_id] ?? [])
    .find((t) => t.fournisseur === fournisseurId)?.delai_livraison_jours).filter((n) => Number.isFinite(n) && n > 0)
  return jours.length ? Math.max(...jours) : null
}

export function plusTard(iso, jours) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + jours)
  return d.toISOString().slice(0, 10)
}

/** « livre en 2 jours : au plus tôt mercredi 30, jour de la pose (Riad Fassi) » */
export function phraseDelai(articles, fournisseurId, details, auj) {
  const delai = delaiDe(articles, fournisseurId, details)
  if (delai === null) return null
  const arrivee = plusTard(auj, delai)
  const pose = articles.flatMap((a) => details?.promis?.[a.produit_id]?.lignes ?? []).find((l) => l.date_pose === arrivee)
  const base = `livre en ${compte(delai, 'jour')}`
  return pose ? `${base} : au plus tôt ${jour(arrivee, { auj })}, jour de la pose (${pose.nom})` : base
}

export function phrasePonctualite(perf) {
  const n = perf?.otd_nb_mesures
  const pct = toNumber(perf?.otd_a_lheure_pct)
  if (!n || pct === null) return null
  if (n < 3) return { bon: false, texte: `${compte(n, 'livraison')}, trop peu pour juger` }
  const aLheure = Math.round((pct * n) / 100)
  return { bon: aLheure / n >= 0.9, texte: `${aLheure} livraisons sur ${n} à l'heure` }
}

/** La date longue (« jeudi 24 décembre ») d'une échéance passée : le mois toujours, l'année jamais. */
export const jourEntier = (iso) => jour(iso, { relatif: false, auj: `${iso.slice(0, 4)}-${iso.slice(5, 7) === '01' ? '02' : '01'}-01` })

export const resteDe = (ligne) => toNumber(ligne.quantite_restante) ?? toNumber(ligne.quantite) ?? 0
export const nomDe = (ligne) => ligne.produit_nom || ligne.designation || 'article sans nom'
