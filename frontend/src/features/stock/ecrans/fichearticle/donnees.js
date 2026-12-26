import api from '../../../../api/axios'
import fetchAllPages from '../../../../utils/fetchAllPages'
import { jour, lieu, quantite } from '../../commun/mots'
import { genreArticle } from '../../dessin/genreArticle'

/* Fiche d'un article : ses numéros de série (route de l'entrepôt) et la mise en mots des données servies. */
export function lireSeries(id) {
  return fetchAllPages((page, { page_size: taille } = {}) => api.get('/installations/series-entrepot/', {
    params: { produit: id, page, page_size: taille }, suppressErrorToast: true,
  }).then((r) => r.data)).then((d) => (Array.isArray(d) ? d : d?.results ?? []))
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

/* Stock présent : tout ce qui n'est pas parti (`sorti`). */
export const estPresent = (serie) => serie.statut !== 'sorti'

/* numéro -> chantier qui l'attend (d'après « Promis à »). */
export function promisParNumero(lignes) {
  const carte = new Map()
  for (const l of lignes ?? []) for (const n of l.numeros_serie ?? []) carte.set(n, l.nom)
  return carte
}

export function etatSerie(serie, promis) {
  if (!estPresent(serie)) return { ton: 'pose', texte: 'posé' }
  const chantier = promis.get(serie.numero_serie)
  if (chantier) return { ton: 'promis', texte: `promis à ${chantier}` }
  if (serie.statut === 'reserve') return { ton: 'promis', texte: 'réservé' }
  if (serie.statut === 'retourne') return { ton: 'libre', texte: `libre, rendu le ${jourMois(serie.date_modification)}` }
  return { ton: 'libre', texte: 'libre' }
}

/* La casier commun à tous les numéros présents, sinon rien. */
export function casierCommun(series) {
  const casiers = new Set((series ?? []).filter(estPresent).map((s) => s.bin_code || ''))
  return casiers.size === 1 ? [...casiers][0] : ''
}

/* « 5 au dépôt, allée B · 0 en camionnette » : seules les lignes servies, les camionnettes d'après les lieux. */
export function ouEstIl(produit, lieux, casier) {
  const lignes = produit.stock_par_emplacement
  if (!lignes) return null
  const camionnettes = new Set((lieux ?? []).filter((l) => l.est_camionnette).map((l) => l.id))
  const somme = (liste) => liste.reduce((s, l) => s + Number(l.quantite || 0), 0)
  const depot = somme(lignes.filter((l) => l.is_principal))
  const morceaux = [`${quantite(depot)} au dépôt${casier ? `, ${casier}` : ''}`]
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
    lignes.push(`${lieu(entree.de.nom)} → ${bas(lieu(entree.vers.nom))}${entree.note ? `, ${entree.note}` : ''}`)
  } else {
    const principal = entree.installation?.nom || entree.note || entree.reference || (entree.vers ?? entree.de)?.nom
    if (principal) lignes.push(principal)
  }
  const fin = [entree.par?.nom ? `par ${entree.par.nom}` : null, entree.annulee_par ? 'annulé' : null].filter(Boolean).join(' · ')
  if (fin) lignes.push(fin)
  return { titre, icone, lignes, total: article?.en_tout ?? null, date: jourMois(entree.date) }
}
