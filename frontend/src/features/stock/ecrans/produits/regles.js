import { jour, libre, lieu, quantite, uniteDe } from '../../commun/mots'
import { todayLocalIso } from '../../../../lib/dateLocale'

/* Ce qu'un article dit à l'écran. Les quatre chiffres (en stock, promis, disponible, en route) sont ceux des clés
   servies ; rien n'est recalculé. Une clé absente donne `null` : la case reste vide. */
/* Le serveur classe la liste par nom et ignore `ordering=urgence`. Passer à `true` quand
   `apps/stock/views/produit.py` accepte ce tri et sert les articles les plus urgents en premier. */
export const TRI_PAR_URGENCE = false

export const nombre = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))

/** La date attendue d'une commande : celle que le fournisseur a confirmée prime sur la date demandée. */
export const dateAttendue = (s) => s.date_confirmee_fournisseur || s.date_livraison_prevue

/** Première date attendue des commandes en route (« AAAA-MM-JJ »), ou null. */
export const arrivee = (p) => (p?.bcf_sources_en_commande ?? [])
  .map(dateAttendue).filter(Boolean).sort()[0] ?? null

const jours = (de, a) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000)

/** « allée B », « 600 m, allée C » + « 40 m en camionnette ». `rangement` est servi ; sans lui, le nom du lieu.
    Est camionnette le lieu que `lieux/` dit tel ; les autres lieux gardent leur nom. */
export function ou(p, camionnettes = new Set()) {
  const places = p.stock_par_emplacement ?? []
  const unite = uniteDe(p)
  const depot = places.find((e) => e.is_principal)
  const ailleurs = places.filter((e) => !e.is_principal && nombre(e.quantite))
  const somme = (liste) => liste.reduce((s, e) => s + nombre(e.quantite), 0)
  const roulant = ailleurs.filter((e) => camionnettes.has(e.emplacement_id))
  const autres = ailleurs.filter((e) => !camionnettes.has(e.emplacement_id))
  const second = [
    roulant.length ? `${quantite(somme(roulant), unite)} en camionnette` : null,
    autres.length === 1 ? `${quantite(somme(autres), unite)} · ${autres[0].emplacement_nom}` : null,
    autres.length > 1 ? `${quantite(somme(autres), unite)} dans ${autres.length} autres lieux` : null,
  ].filter(Boolean).join(', ')
  const depotQte = nombre(depot?.quantite) ?? 0
  const rangement = p.rangement || null
  const repere = rangement ?? (depot && depotQte > 0 ? lieu(depot.emplacement_nom) : null)
  const panneau = rangement ? `${rangement}, ${lieu(depot?.emplacement_nom ?? 'dépôt').toLowerCase()}` : repere
  if (!second) return { lignes: [repere].filter(Boolean), panneau }
  // Camionnette et autre lieu ensemble ne tiennent pas dans la colonne : total court, détail en info-bulle.
  const melange = roulant.length && autres.length
  const court = melange ? `${quantite(somme(ailleurs), unite)} dans ${ailleurs.length} lieux` : second
  const premiere = depotQte > 0 ? [quantite(depotQte, unite), repere].filter(Boolean).join(', ') : repere
  return { lignes: [premiere, court].filter(Boolean), panneau, detail: melange ? second : null }
}

/** { etat, mot, detail, fort } pour la colonne État ; null si le serveur ne sert pas l'état. */
export function etatDe(p, auj = todayLocalIso()) {
  const servi = p.etat_stock
  if (!servi) return null
  const route = nombre(p.quantite_en_route)
  const date = arrivee(p)
  if (servi === 'a_commander') {
    const { manque } = libre(p.quantite_disponible)
    if (manque) return { etat: servi, detail: `il en manque ${quantite(manque, uniteDe(p))}`, fort: true }
    const propose = nombre(p.quantite_suggeree)
    return { etat: servi, detail: propose ? `proposé : ${quantite(propose, uniteDe(p))}` : null }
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
    return { etat: servi, detail: `${quantite(route, uniteDe(p))} attendu${route > 1 ? 's' : ''} ${jour(date, { auj })}` }
  }
  return { etat: servi }
}

/** La phrase sous les boutons : écrite seulement quand le compte tombe juste avec la quantité servie. */
export function explication(p) {
  const [seuil, dispo, route, propose] = [p.seuil_alerte, p.quantite_disponible, p.quantite_en_route, p.quantite_suggeree].map(nombre)
  if (!seuil || dispo === null || route === null || !propose || 2 * seuil - dispo - route !== propose) return null
  const q = (n) => quantite(n, uniteDe(p))
  const vise = 2 * seuil
  if (dispo < 0 && !route) {
    return { texte: `On vise ${q(vise)}, il en manque déjà ${q(-dispo)} : `, calcul: `${vise} + ${-dispo} = ${q(propose)}` }
  }
  if (dispo < 0) return null
  return {
    texte: `On vise ${q(vise)}, deux fois le seuil de ${q(seuil)}. Il en reste ${q(dispo)},\n${route ? `${q(route)} en route` : "rien n'est en route"} : `,
    calcul: `${vise} − ${dispo}${route ? ` − ${route}` : ''} = ${q(propose)}`,
  }
}
