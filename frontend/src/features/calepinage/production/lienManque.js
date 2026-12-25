import { PARAM_ONGLET } from '../atelier/onglets'
import { PARAM_CHAMP } from '../atelier/ouvrirChamp'
import { premierOngletEtape } from '../atelier/parcoursGuide'
import { manqueClair } from './nomsPertes'

const CHAMPS_FICHE_LEAD = { facture: 'facture_hiver' }

/** ACAL700 — la fiche d'un produit au catalogue ; `champ` = la clé de fiche servie (`cible.champ`, `cle`) : `StockList`
    ouvre la fiche SUR cette valeur (une clé qu'il ne connaît pas laisse la fiche s'ouvrir comme d'habitude). */
export const lienFicheProduit = (produit, champ) => `/stock?produit=${encodeURIComponent(produit)}${
  champ ? `&${PARAM_CHAMP}=${encodeURIComponent(champ)}` : ''}`

/* Lien vers le champ exact d'une cible de parcours (ACAL397) : onglet +
   `champ`, ou l'écran des réglages. Partagé par « Ce qui manque encore »
   et l'état « résultat incomplet ». */
export function lienManque(calepinageId, cible) {
  // Critique O (A3) — la facture du lead se renseigne sur SA fiche (`suppositions.py::cible_fiche_du_lead`).
  // R104-4 — la fiche s'ouvre SUR le champ servi (`LeadDetailPage` lit `?champ=<champ du lead>`) : « facture » est le
  // nom que le serveur donne à la facture mensuelle de la fiche (`facture_hiver`), tout autre champ passe tel quel.
  if (cible?.lead) {
    const champLead = CHAMPS_FICHE_LEAD[cible.champ] ?? cible.champ
    return `/crm/leads/${encodeURIComponent(cible.lead)}${champLead ? `?champ=${encodeURIComponent(champLead)}` : ''}`
  }
  // R44-8 (rejeu 9) — la fiche technique d'un produit sans fiche s'ouvre sur SA fiche du catalogue (`StockList` lit
  // `?produit=`), comme « Pour un résultat complet » des Résultats ; pas sur l'onglet Matériel électrique.
  if (cible?.produit_id != null) return lienFicheProduit(cible.produit_id, cible.champ)
  const onglet = cible?.onglet || ''
  const champ = cible?.champ || ''
  if (onglet === 'reglages') {
    // ACAL1630 (revue) — les allées de la société ont leur écran (`/calepinage/reglages/allees`), pas un champ du registre.
    if (champ === 'allees') return '/calepinage/reglages/allees'
    // Le champ d'une clé de registre est monté sous `calx69-<clé>` (ReglagesSimulation) ; le serveur de
    // « à renseigner » (ACAL700) sert la clé nue, celui des refus de simulation l'id déjà préfixé. Les autres
    // ancres (`norme`, `lestage`, `lestage-<clé>`…) n'ont pas de « _ » et passent telles quelles.
    const id = champ && champ.includes('_') && !champ.startsWith('calx69-') ? `calx69-${champ}` : champ
    return id ? `/calepinage/reglages#${id}` : '/calepinage/reglages'
  }
  const p = new URLSearchParams()
  if (onglet) p.set(PARAM_ONGLET, onglet)
  if (champ) p.set(PARAM_CHAMP, champ)
  // R26-9 — le pan NOMMÉ par un refus d'angle et l'angle à renseigner (`cibleDuManque`), lus par l'étape Toit.
  if (cible?.pan) p.set('pan', cible.pan)
  if (cible?.pan && cible?.angle) p.set('angle', cible.angle)
  const q = p.toString()
  return `/calepinage/${calepinageId}${q ? `?${q}` : ''}`
}

/** R5B-N5 — LA destination d'une ligne de `parcours.manque`, pour TOUS ses lecteurs (« Pour un résultat complet » des
    Résultats, « Ce qui manque encore » du panneau Production) : une ligne dont le code nomme une ÉTAPE (`manqueClair` :
    les ombres → Panneaux, où l'ombre de chaque panneau se calcule) ouvre l'écran de cette étape (`state.etapeChoisie`,
    comme le clic sur l'étape, jamais la feuille « Avancé ») ; sinon la cible servie. `{ to, state }`. */
export function destinationManque(calepinageId, m) {
  const etape = manqueClair(m).etape
  return etape
    ? { to: lienManque(calepinageId, { onglet: premierOngletEtape(etape) }), state: { etapeChoisie: true } }
    : { to: lienManque(calepinageId, m?.cible), state: undefined }
}

/* Les codes dont chaque phrase est une valeur distincte : « Pour un résultat complet » les réunit à part (lot 41). */
const VALEURS_DISTINCTES = new Set(['divers', 'fiche_panneau', 'fiche_onduleur'])

/* ACAL700 — deux lignes au même titre, à la même phrase claire et à la même destination disent UN geste (le serveur ne fond
   que les phrases servies identiques : « aucune norme » a la sienne par source) : UNE ligne, qui garde chaque phrase.
   `entrees` = `[{ m, … }]` ; la ligne gardée porte les autres dans `doublons`. Partagé par les deux listes de manques. */
export function sansDoublon(entrees, destinationDe) {
  const vues = new Map()
  return entrees.flatMap((e) => {
    if (e.membres || VALEURS_DISTINCTES.has(e.m?.code)) return [e]
    const { titre, ligne } = manqueClair(e.m)
    const cle = JSON.stringify([titre, ligne, destinationDe(e.m)])
    const deja = vues.get(cle)
    if (deja) {
      deja.doublons.push(e.m)
      return []
    }
    const gardee = { ...e, doublons: [] }
    vues.set(cle, gardee)
    return [gardee]
  })
}

/** ACAL1940 — la ligne de `parcours.manque` qui dit, par la phrase servie, qu'AUCUN onduleur n'est désigné. */
export const estOnduleurNonDesigne = (m) => m?.code === 'materiel_designe' && /onduleur non désigné/i.test(m?.message || '')

/** ACAL1940 — le lien vers l'ÉCRAN d'une étape (son premier onglet), p. ex. « Désigner » l'onduleur → Électrique. */
export function lienEtape(calepinageId, etape) {
  return lienManque(calepinageId, { onglet: premierOngletEtape(etape) })
}
