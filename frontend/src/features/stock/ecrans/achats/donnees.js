import { toNumber, formatNumber } from '../../../../lib/format'
import { frenchError } from '../../../../lib/frenchError'
import { compte, decaler, heure, jour, quantite } from '../../commun/mots'
import { genreArticle } from '../../dessin/genreArticle'

/* Stock L5 — Achats : ce qui se DIT à partir des clés servies. Aucun chiffre n'est inventé : la cible d'un article
   est `quantite + disponible + en_route` (la formule du serveur), un montant n'existe que si un prix est servi. */

export const montant = (n) => formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 2 }).replace(/\u202f/g, '\u00a0')

/* « 10 coffrets », « 500 m de câble », « 72 panneaux Jinko… » : le premier mot seul prend le pluriel, et seulement
   quand il est un nom de genre connu ; sinon « n × nom ». */
const GENRES = { panneau: 'panneaux', onduleur: 'onduleurs', batterie: 'batteries', coffret: 'coffrets', crochet: 'crochets', pompe: 'pompes', variateur: 'variateurs', rail: 'rails', connecteur: 'connecteurs', cable: 'câbles' }
const motDe = (genre, n) => (n >= 2 ? GENRES[genre] : genre === 'cable' ? 'câble' : genre)
/* « unité », « pièce » : on compte des articles, ce n'est pas une unité à écrire. */
export const uniteDite = (u) => (u && quantite(1, u) !== '1' ? u : '')

export function quantiteNommee(n, article, court = false) {
  const nom = article.nom_court || article.nom || article.produit_nom || article.designation || ''
  const genre = genreArticle({ nom })
  if (uniteDite(article.unite)) return `${quantite(n, article.unite)} de ${court && GENRES[genre] ? motDe(genre, 1) : nom.charAt(0).toLowerCase() + nom.slice(1)}`
  const [premier, ...reste] = nom.split(' ')
  if (!GENRES[genre] || premier.toLowerCase() !== motDe(genre, 1)) return `${quantite(n)} × ${nom}`
  return court ? `${quantite(n)} ${motDe(genre, n)}` : [quantite(n), motDe(genre, n), ...reste].join(' ')
}

/** La phrase sous le nom d'un article à commander : `{ avant, fort, urgent }` (urgent : il est déjà à découvert).
    Le serveur retire l'en-route ET les brouillons de ce qu'il propose : la cible les rajoute. */
export function phraseBesoin(a) {
  const dispo = toNumber(a.disponible)
  const demande = toNumber(a.quantite)
  if (dispo === null || demande === null) return null
  /* Le serveur dit lui-même le conditionnement : « il manque 440 m, vendu par rouleau de 500 m ». */
  if (a.arrondi) return { avant: '', fort: a.arrondi, urgent: dispo < 0 }
  const u = uniteDite(a.unite)
  const couvert = (toNumber(a.en_route) ?? 0) + (toNumber(a.en_brouillon) ?? 0)
  const manque = 2 * (toNumber(a.seuil) ?? 0) - dispo - couvert
  /* Un article au conditionnement : le serveur arrondit au-dessus de ce qui manque. */
  const conditionne = u && manque > 0 && demande > manque
  if (dispo < 0) {
    const fort = `il en manque ${quantite(-dispo, u)}`
    return { avant: conditionne ? '' : `on vise ${quantite(demande + dispo + couvert, u)}, `, fort, urgent: true }
  }
  if (conditionne) return { avant: '', fort: `il manque ${quantite(manque, u)}` }
  return { avant: `on vise ${quantite(demande + dispo + couvert, u)}, `, fort: `il en reste ${quantite(dispo, u)}` }
}

/** Le tarif de CE fournisseur, sinon le prix d'achat de la fiche, sinon rien (« prix à renseigner »). */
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

/* « du Riad Fassi », « de la villa Amrani » ; sans nom commun reconnu, le nom entre parenthèses. */
const deQui = (nom) => {
  if (/^(riad|hangar|lycée|bâtiment|dépôt|domaine|magasin|collège|centre) /i.test(nom)) return `du ${nom}`
  if (/^(villa|ferme|résidence|station|mosquée|clinique) /i.test(nom)) return `de la ${nom}`
  return `(${nom})`
}

/** « livre en 2 jours : au plus tôt mercredi 30, jour de la pose (Riad Fassi) » */
export function phraseDelai(articles, fournisseurId, details, auj) {
  const delai = delaiDe(articles, fournisseurId, details)
  if (delai === null) return null
  const arrivee = decaler(auj, delai)
  const pose = articles.flatMap((a) => details?.promis?.[a.produit_id]?.lignes ?? []).find((l) => l.date_pose === arrivee)
  const base = `livre en ${compte(delai, 'jour')}`
  return pose ? `${base} : au plus tôt ${jour(arrivee, { auj })}, jour de la pose ${deQui(pose.nom)}` : base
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

/* Pas de réponse de l'application (réseau coupé, passerelle muette) : on ne sait pas si c'est parti. */
export const sansReponse = (e) => !e?.response || (e.response.status >= 500 && typeof e.response.data?.detail !== 'string')

/** Pourquoi un geste n'a pas abouti, en une phrase. */
export function raison(e) {
  if (e?.phrase) return e.phrase
  if (!e?.response) return "pas de réseau, ou le serveur n'a pas répondu."
  const { status, data } = e.response
  if (typeof data?.detail === 'string') return data.detail
  if (status >= 500) return `le serveur est en panne (erreur ${status}).`
  return frenchError(e, `le serveur a refusé (erreur ${status}).`)
}

export const CANAL = { courriel: 'par courriel', whatsapp: 'par WhatsApp', telephone: 'par téléphone', autre: 'autrement' }

/** « dimanche 20 décembre à 10:15, par Reda » d'une tentative servie. */
const quandQui = ({ le, par }, auj) => [le && `${jour(le.slice(0, 10), { auj })} à ${heure(le)}`, par && `par ${par}`].filter(Boolean).join(', ')

/** Ce que le serveur sait d'un brouillon qu'on a voulu envoyer : le doute et l'échec se disent. */
export function phraseEnvoi(envoi, auj) {
  if (envoi?.etat !== 'inconnu' && envoi?.etat !== 'echec') return null
  const quoi = envoi.canal === 'whatsapp' ? 'le message WhatsApp' : 'le courriel'
  const tente = quandQui(envoi, auj)
  const suite = tente ? ` (tenté ${tente})` : ''
  return envoi.etat === 'inconnu' ? `on ne sait pas si ${quoi} est parti${suite}.` : `${quoi} n'est pas parti${suite}.`
}
