import { jour, lieu, quantite } from '../../commun/mots'
import { todayLocalIso } from '../../../../lib/dateLocale'

/* Ce qu'un article dit à l'écran. Les quatre chiffres (en stock, promis, disponible, en route) sont ceux des clés
   servies ; rien n'est recalculé. Une clé absente donne `null` : la case reste vide. */
export const nombre = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))

/** Première date prévue des commandes en route (« AAAA-MM-JJ »), ou null. */
export const arrivee = (p) => (p?.bcf_sources_en_commande ?? [])
  .map((s) => s.date_livraison_prevue).filter(Boolean).sort()[0] ?? null

const jours = (de, a) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000)

/** « allée B », « 600 m, allée C » + « 40 m en camionnette ». `rangement` est servi ; sans lui, le nom du lieu. */
export function ou(p) {
  const places = p.stock_par_emplacement ?? []
  const depot = places.find((e) => e.is_principal)
  const ailleurs = places.filter((e) => !e.is_principal).reduce((s, e) => s + (nombre(e.quantite) ?? 0), 0)
  const depotQte = nombre(depot?.quantite) ?? 0
  const rangement = p.rangement || null
  const repere = rangement ?? (depot && depotQte > 0 ? lieu(depot.emplacement_nom) : null)
  const panneau = rangement ? `${rangement}, ${lieu(depot?.emplacement_nom ?? 'dépôt').toLowerCase()}` : repere
  if (!ailleurs) return { lignes: [repere].filter(Boolean), panneau }
  const premiere = depotQte > 0 ? [quantite(depotQte, p.unite), repere].filter(Boolean).join(', ') : repere
  return { lignes: [premiere, `${quantite(ailleurs, p.unite)} en camionnette`].filter(Boolean), panneau }
}

/** { etat, mot, detail, fort } pour la colonne État ; null si le serveur ne sert pas l'état. */
export function etatDe(p, auj = todayLocalIso()) {
  const servi = p.etat_stock
  if (!servi) return null
  const route = nombre(p.quantite_en_route)
  const date = arrivee(p)
  if (servi === 'a_commander') {
    const dispo = nombre(p.quantite_disponible)
    if (dispo !== null && dispo < 0) return { etat: servi, detail: `il en manque ${quantite(-dispo, p.unite)}`, fort: true }
    const propose = nombre(p.quantite_suggeree)
    return { etat: servi, detail: propose ? `proposé : ${quantite(propose, p.unite)}` : null }
  }
  if (date && route > 0 && date < auj) {
    const n = jours(date, auj)
    return { etat: 'en_retard', mot: `En retard de ${n} jour${n > 1 ? 's' : ''}`, detail: `prévue ${jour(date, { auj })}` }
  }
  if (servi === 'bas_en_route') {
    const quand = date ? jour(date, { auj }) : null
    return { etat: servi, detail: !quand ? null : quand === "aujourd'hui" ? "attendu aujourd'hui" : quand }
  }
  if (servi === 'bon' && route > 0 && date) {
    return { etat: servi, detail: `${quantite(route, p.unite)} attendu${route > 1 ? 's' : ''} ${jour(date, { auj })}` }
  }
  return { etat: servi }
}

/** La phrase sous les boutons : écrite seulement quand le compte tombe juste avec la quantité servie. */
export function explication(p) {
  const [seuil, dispo, route, propose] = [p.seuil_alerte, p.quantite_disponible, p.quantite_en_route, p.quantite_suggeree].map(nombre)
  if (!seuil || dispo === null || route === null || !propose || 2 * seuil - dispo - route !== propose) return null
  const q = (n) => quantite(n, p.unite)
  const vise = 2 * seuil
  if (dispo < 0 && !route) {
    return { texte: `On vise ${q(vise)}, il en manque déjà ${q(-dispo)} : `, calcul: `${vise} + ${-dispo} = ${q(propose)}` }
  }
  if (dispo < 0) return null
  return {
    texte: `On vise ${q(vise)}, deux fois le seuil de ${q(seuil)}. Il en reste ${q(dispo)}, ${route ? `${q(route)} en route` : "rien n'est en route"} : `,
    calcul: `${vise} − ${dispo}${route ? ` − ${route}` : ''} = ${q(propose)}`,
  }
}
