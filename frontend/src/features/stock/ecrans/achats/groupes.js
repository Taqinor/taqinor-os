import { toNumber } from '../../../../lib/format'
import { uniteDe } from '../../commun/mots'

/* Stock L5 — Achats : ce qui range les lignes servies, les brouillons et les liens dans les cartes des fournisseurs. */

/* `?article=&quantite=` et `?articles=<id>:<qte>,…` : une quantité qui n'est pas un nombre est ignorée. */
export function lireAjouts(adresse) {
  const paires = (adresse.get('articles') ?? '').split(',').map((p) => p.split(':'))
  if (adresse.get('article')) paires.unshift([adresse.get('article'), adresse.get('quantite')])
  const vus = new Map()
  for (const [texte, q] of paires) {
    const id = Number(texte)
    const n = toNumber(q)
    if (Number.isInteger(id) && id > 0 && !vus.has(id)) vus.set(id, n !== null && n >= 0 ? n : null)
  }
  return [...vus].map(([id, quantite]) => ({ id, quantite }))
}

/* La ligne demandée rejoint la carte de son fournisseur (ou « Sans fournisseur »). */
export function avecAjout(groupes, fiche, fournisseurs, id) {
  if (!fiche || groupes.some((g) => g.articles.some((a) => a.produit_id === id))) return groupes
  const article = {
    produit_id: fiche.id, nom: fiche.nom, nom_court: fiche.nom_court, unite: uniteDe(fiche), seuil: fiche.seuil_alerte, disponible: fiche.quantite_disponible,
    promis: fiche.quantite_reservee, en_route: fiche.quantite_en_route, en_brouillon: fiche.quantite_en_brouillon, quantite: null,
  }
  const chez = fiche.fournisseur?.id ?? fiche.fournisseur ?? null
  if (groupes.some((g) => g.fournisseur_id === chez)) return groupes.map((g) => (g.fournisseur_id === chez ? { ...g, articles: [...g.articles, article] } : g))
  const nom = fiche.fournisseur_nom ?? fiche.fournisseur?.nom ?? fournisseurs.find((f) => f.id === chez)?.nom ?? 'Sans fournisseur'
  return [...groupes, { fournisseur_id: chez, nom, articles: [article] }]
}

/* Servie « sans fournisseur » mais la fiche connaît son fournisseur habituel : la ligne va dans sa carte. */
export function chezLHabituel(aCommander, fiches, fournisseurs) {
  const groupes = [...aCommander.fournisseurs]
  const sans = []
  for (const a of aCommander.sans_fournisseur ?? []) {
    const fiche = fiches?.[a.produit_id]
    const chez = fiche?.fournisseur?.id ?? fiche?.fournisseur ?? null
    const i = groupes.findIndex((g) => g.fournisseur_id === chez)
    const nom = fiche?.fournisseur_nom ?? fiche?.fournisseur?.nom ?? fournisseurs.find((f) => f.id === chez)?.nom
    if (chez === null || (i < 0 && !nom)) sans.push(a)
    else if (i < 0) groupes.push({ fournisseur_id: chez, nom, articles: [a] })
    else groupes[i] = { ...groupes[i], articles: [...groupes[i].articles, a] }
  }
  return sans.length ? [...groupes, { fournisseur_id: null, nom: 'Sans fournisseur', articles: sans }] : groupes
}

/* La quantité de chaque article d'un bon (deux lignes du même article s'additionnent). */
export const parArticle = (bon) => (bon?.lignes ?? []).reduce((m, l) => (l.produit ? m.set(l.produit, (m.get(l.produit) ?? 0) + toNumber(l.quantite)) : m), new Map())

/* Les lignes du brouillon que la carte ne proposait pas la rejoignent : elles se voient et se retirent (à 0). */
export function avecBrouillon(groupe, bon, fiches) {
  const vus = new Set(groupe.articles.map((a) => a.produit_id))
  const enPlus = []
  for (const l of bon?.lignes ?? []) {
    if (!l.produit || vus.has(l.produit)) continue
    vus.add(l.produit)
    const fiche = { id: l.produit, nom: l.produit_nom || l.designation || `Article n° ${l.produit}`, ...fiches?.[l.produit] }
    enPlus.push(...avecAjout([], fiche, [], l.produit)[0].articles)
  }
  return enPlus.length ? { ...groupe, articles: [...groupe.articles, ...enPlus] } : groupe
}

/* L'adresse sans les articles déjà envoyés ou gardés : un retour sur la page ne les propose pas une seconde fois. */
export function sansArticles(adresse, ids) {
  const suite = new URLSearchParams(adresse)
  if (ids.has(Number(suite.get('article')))) { suite.delete('article'); suite.delete('quantite') }
  const reste = (suite.get('articles') ?? '').split(',').filter((p) => p && !ids.has(Number(p.split(':')[0])))
  if (reste.length) suite.set('articles', reste.join(','))
  else suite.delete('articles')
  return suite
}
