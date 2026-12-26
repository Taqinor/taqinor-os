import api from '../../../../api/axios'
import fetchAllPages from '../../../../utils/fetchAllPages'
import { lectures } from '../../commun/api'
import { enClair, jour, lieu, nombreDe, quantite } from '../../commun/mots'
import { genreArticle } from '../../dessin/genreArticle'

/* Fiche d'un article : ses numéros de série (route de l'entrepôt) et la mise en mots des données servies. */
export function lireSeries(id) {
  return fetchAllPages((page, { page_size: taille } = {}) => api.get('/installations/series-entrepot/', {
    params: { produit: id, page, page_size: taille }, suppressErrorToast: true,
  }).then((r) => r.data)).then((d) => (Array.isArray(d) ? d : d?.results ?? []))
}

/* Le dernier événement d'un numéro libre : s'il est « rendu », sa date (série → date). La série ne la sert pas,
   la frise si, un numéro à la fois : au-delà de 20 numéros libres on ne la demande pas, et rien n'est dit. */
export async function lireRendus(numeros, produit) {
  if (!numeros.length || numeros.length > 20) return new Map()
  const lus = await Promise.all(numeros.map((numero) => lectures.frise({ numero, produit }).then((d) => {
    const dernier = d?.appareil?.numero_serie === numero ? d.appareil.frise.at(-1) : null
    return dernier?.etape === 'rendu' ? [numero, dernier.date] : null
  }).catch(() => null)))
  return new Map(lus.filter(Boolean))
}

const NOMS = { onduleur: 'onduleur', panneau: 'panneau', batterie: 'batterie', variateur: 'variateur', pompe: 'pompe', coffret: 'coffret' }
export const motArticle = (produit) => NOMS[genreArticle(produit)] ?? 'unité'

export const enRoute = (produit) => produit.quantite_en_route ?? produit.quantite_en_commande ?? null

/* « 10 ans » : la durée saisie sur la fiche, ou `null` (à renseigner). */
export function garantie(produit) {
  if (produit.garantie) return produit.garantie
  const mois = Number(produit.garantie_mois) || 0
  if (!mois) return null
  if (mois % 12) return `${mois} mois`
  return `${mois / 12} ${mois >= 24 ? 'ans' : 'an'}`
}

export const jourCourt = (iso) => {
  const texte = jour(iso, { relatif: false })
  return texte ? texte.split(' ')[0] : null
}
const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export function dateCourte(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? { jour: String(Number(m[3])), mois: MOIS[Number(m[2]) - 1] } : null
}
export const jourMois = (iso) => {
  const d = dateCourte(iso)
  return d ? `${d.jour} ${d.mois}` : ''
}
export const finSerie = (numero) => String(numero).split('-').pop()

/* En stock au sens du serveur : libre ou promis. `retourne` = rendu au fournisseur, `sorti` = parti. */
export const estPresent = (serie) => serie.statut === 'en_stock' || serie.statut === 'reserve'
/* « Posé » : parti sur un chantier (une vente au comptoir est « sortie », pas posée). */
export const estPose = (serie) => serie.statut === 'sorti' && Boolean(serie.installation)

/* numéro -> chantier qui l'attend (d'après « Promis à »). */
export function promisParNumero(lignes) {
  const carte = new Map()
  for (const l of lignes ?? []) for (const n of l.numeros_serie ?? []) carte.set(n, l.nom)
  return carte
}

export function etatSerie(serie, promis) {
  if (estPose(serie)) return { ton: 'pose', texte: 'posé' }
  if (serie.statut === 'sorti') return { ton: 'pose', texte: 'sorti' }
  if (serie.statut === 'retourne') return { ton: 'pose', texte: 'rendu au fournisseur' }
  const chantier = (serie.statut === 'reserve' && serie.installation_nom) || promis.get(serie.numero_serie)
  if (chantier) return { ton: 'promis', texte: `promis à ${chantier}` }
  if (serie.statut === 'reserve') return { ton: 'promis', texte: 'réservé' }
  return { ton: 'libre', texte: 'libre' }
}

/* Numéros d'une ligne d'historique : « 0414 », « 0411, 0414 », « 0409 à 0416 » (trois qui se suivent ou plus). */
export function numerosCourts(numeros) {
  const fins = (numeros ?? []).map(finSerie).sort()
  const suites = []
  for (const fin of fins) {
    const suite = suites.at(-1)
    if (suite && Number(fin) === Number(suite.at(-1)) + 1) suite.push(fin)
    else suites.push([fin])
  }
  return suites.map((s) => (s.length > 2 ? `${s[0]} à ${s.at(-1)}` : s.join(', '))).join(', ')
}

/* « 5 au dépôt, allée B · 0 en camionnette » : seules les lignes servies, les camionnettes d'après les lieux. */
export function ouEstIl(produit, lieux) {
  const lignes = produit.stock_par_emplacement
  if (!lignes) return null
  const camionnettes = new Set((lieux ?? []).filter((l) => l.est_camionnette).map((l) => l.id))
  const somme = (liste) => liste.reduce((s, l) => s + Number(l.quantite || 0), 0)
  const depot = somme(lignes.filter((l) => l.is_principal))
  const morceaux = [`${quantite(depot)} au dépôt${produit.rangement ? `, ${produit.rangement}` : ''}`]
  if (lieux) morceaux.push(`${quantite(somme(lignes.filter((l) => camionnettes.has(l.emplacement_id))))} en camionnette`)
  for (const l of lignes.filter((x) => !x.is_principal && !camionnettes.has(x.emplacement_id) && Number(x.quantite))) {
    morceaux.push(`${quantite(l.quantite)} : ${lieu(l.emplacement_nom)}`)
  }
  return morceaux.join(' · ')
}

const GENRES = {
  entree: ['Entrée', 'telecharger'], sortie: ['Sortie', 'haut'], chargement: ['Chargement', 'camion'], retour: ['Retour', 'depot'],
  pose: ['Pose', 'maison'], casse: ['Casse', 'alerte'], ajustement: ['Correction', 'fleches'], annulation: ['Annulation', 'retour'],
}
const bas = (texte) => (texte ? texte[0].toLowerCase() + texte.slice(1) : texte)

/* Une ligne d'historique pour CET article : titre, lignes, stock total après le geste. */
export function geste(entree, produitId) {
  const [mot, icone] = GENRES[entree.genre] ?? ['Geste', 'fleches']
  const article = (entree.articles ?? []).find((a) => String(a.produit_id) === String(produitId))
  const q = article ? Number(article.quantite) : null
  let titre = mot
  if (q !== null) {
    titre += entree.deplace
      ? ` · ${quantite(Math.abs(q))} déplacé${Math.abs(q) > 1 ? 's' : ''}`
      : ` · ${q > 0 ? '+' : '−'}${quantite(Math.abs(q))}`
  }
  const lignes = []
  if (entree.deplace && entree.de && entree.vers) {
    lignes.push(`${lieu(entree.de.nom)} → ${bas(lieu(entree.vers.nom))}${entree.note ? ',' : ''}`)
    if (entree.note) lignes.push(enClair(entree.note))
  } else {
    const principal = entree.installation?.nom || enClair(entree.note) || entree.reference || (entree.vers ?? entree.de)?.nom
    if (principal) lignes.push(principal)
  }
  const fin = [numerosCourts(article?.numeros_serie) || null, entree.par?.nom ? `par ${entree.par.nom}` : null, entree.annulee_par ? 'annulé' : null].filter(Boolean).join(' · ')
  if (fin) lignes.push(fin)
  return { titre, icone, lignes, total: article?.en_tout ?? null, date: jourMois(entree.date) }
}

/* Le mouvement inverse, dit avant d'être écrit : « 1 onduleur, camionnette Youssef → dépôt, n° 0414 ». */
export function mouvementInverse(entree) {
  const { deplace, de, vers } = entree
  return (entree.articles ?? []).map((a) => {
    const numeros = numerosCourts(a.numeros_serie)
    const sens = deplace && de && vers ? `${bas(lieu(vers.nom))} → ${bas(lieu(de.nom))}` : Number(a.quantite) > 0 ? 'retiré du stock' : 'remis au stock'
    return [nombreDe(Math.abs(Number(a.quantite)), a), sens, numeros ? `n° ${numeros}` : null].filter(Boolean).join(', ')
  }).join(' ; ')
}
