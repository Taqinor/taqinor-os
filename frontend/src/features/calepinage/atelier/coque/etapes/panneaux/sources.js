// Étape « Panneaux » — les chiffres qui ne se lisent pas sur les contrôles `rp9-*` : chacun a UNE source
// nommée (réponse servie), jamais un nombre supposé.
import { estIncomplet } from '../../../../production/BandeauProvenanceProduction.helpers'
import { productionNulleAvecPanneaux } from '../../../../production/chiffresServis'
import { formatNumber } from '../../../../../../lib/format'

export const fmtKwc = (kw) => `${formatNumber(kw, { decimals: 2 })} kWc`

/**
 * LA taille tirée des FACTURES du lead, servie par `GET cible-factures/` (`cible_factures`, H3 — hors du design-context,
 * calculée côté serveur par
 * la fonction du garde R2-17 : `services/devis.py::_cible_du_calepinage` → `ventes.selectors.cible_depuis_lead`).
 * Accesseur UNIQUE de l'atelier (étape Panneaux, puce de l'étape Toit) : `{ panneaux, kwc, moduleWc }` ou `null`.
 */
export function cibleFactures(contexte) {
  const c = contexte?.cible_factures
  if (!c || !(Number(c.panneaux) > 0)) return null
  return { panneaux: Number(c.panneaux), kwc: typeof c.kwc === 'number' ? c.kwc : null, moduleWc: c.module_wc ?? null,
    couverture: c.couverture_pct ?? null } // ACAL1917 — la part de la consommation à CETTE taille, servie
}

/**
 * ACAL1917 — LA part de la consommation SERVIE pour la taille d'une carte (`couverture_pct` de `cible-factures/` ou de
 * `couverture/?kwc=`, une seule fonction serveur ; jamais un prorata à l'écran) : `{ texte, pct }` servie, `null` sans bloc
 * lisible (lecture en vol ou en échec : rien n'est affirmé). F28-3 — omise : `{ texte: null, motif }`, aucun tiret vide dans
 * la ligne de chiffres ; `motif` est UNE phrase (`phrasePartOmise`), dite sous la carte.
 */
export function phrasePartOmise(motif) {
  const raison = typeof motif === 'string' ? motif.trim() : ''
  const debut = 'Part de la consommation non calculée à cette taille'
  return raison ? `${debut} : ${raison[0].toLowerCase()}${raison.slice(1)}` : `${debut}.`
}

export function partServie(bloc, motif) {
  if (bloc?.etat === 'servi' && typeof bloc.valeur === 'number') {
    const pct = Math.round(bloc.valeur)
    return { pct, texte: `≈ ${formatNumber(pct)} % de la consommation` }
  }
  return bloc?.etat === 'omis' && motif ? { texte: null, motif: phrasePartOmise(motif) } : null
}

/**
 * Lot 69 (parcours, point 14) — la part d'une carte DEMANDÉE à `couverture/?kwc=` (`kwc` > 0) qui n'est ni servie ni
 * omise : en vol, la carte dit qu'elle la lit ; en échec, qu'elle n'a pas pu la lire, avec « réessayer ». Jamais une carte
 * muette, jamais un chiffre. `null` sans demande ou une fois la réponse arrivée (`partServie` la dit).
 */
export function partNonLue(lue, kwc) {
  if (!(kwc > 0) || !lue) return null
  if (lue.etat === 'echec') {
    return { texte: null, nonLue: 'echec', reessayer: lue.reessayer ?? null,
      phrase: 'Part de la consommation non lue à cette taille : la lecture a échoué.' }
  }
  if (lue.etat === 'chargement') return { texte: null, nonLue: 'chargement', phrase: 'Part de la consommation : lecture en cours…' }
  return null
}

/** Les motifs servis, sans doublon, joints par « ; » : seul le dernier garde son point final (jamais « . ; » à l'écran). */
const enUnePhrase = (motifs) => [...new Set(motifs)]
  .map((m, i, tous) => (i < tous.length - 1 ? m.replace(/[.\s]+$/, '') : m)).join(' ; ')

/**
 * L'état SERVI de la simulation quand elle n'est pas à jour — LA source du motif de la bande et des cartes, les phrases de
 * l'étape Résultats : elle tourne (`simulation_automatique.en_cours`), ou elle attend une donnée
 * (`simulation_automatique.manquants[].motif` : mode météo, matériel…). `null` : à jour, ou rien de servi à dire.
 */
function etatDeLaSimulation(resultat) {
  if (!resultat || (resultat.simule === true && resultat.simulation_perimee === false)) return null
  const auto = resultat.simulation_automatique
  if (auto?.en_cours === true) return { court: 'simulation en cours' }
  const manquants = (Array.isArray(auto?.manquants) ? auto.manquants : [])
    .map((m) => (typeof m?.motif === 'string' ? m.motif.trim() : '')).filter(Boolean)
  if (manquants.length === 0) return null
  return { court: 'simulation en attente', attend: `la simulation attend ceci — ${enUnePhrase(manquants)}` }
}

/**
 * ACAL1917 (rejeu) — la part d'une carte quand la simulation n'est pas à jour : le serveur ne la calcule pas et dit « aucune
 * simulation à jour : lancez la simulation ». La carte dit à la place l'état servi (`etatDeLaSimulation`). Une part dite, en
 * lecture, ou une simulation à jour : inchangée.
 */
export function partSelonLaSimulation(part, resultat) {
  if (part?.pct != null || part?.nonLue || !resultat) return part ?? null
  if (resultat.simule === true && resultat.simulation_perimee === false) return part ?? null
  const etat = etatDeLaSimulation(resultat)
  if (etat) {
    return { texte: null, court: etat.court,
      motif: etat.attend ? `Part de la consommation non calculée : ${etat.attend}`
        : 'Part de la consommation en attente de la simulation en cours : elle s’affiche à sa fin.' }
  }
  // Rechargement juste après l'enregistrement : simulation pas finie, ni « en cours » ni donnée attendue servis, aucune part
  // lue — la carte le dit (sans pourcentage inventé) au lieu de rester muette.
  return part ?? { texte: null, court: 'simulation non terminée',
    motif: 'Part de la consommation pas encore calculée : la simulation de cette pose n’est pas terminée.' }
}

/**
 * X1 (cloud4) — l'outil de pose dit « production au prochain enregistrement » ; quand la simulation tourne ou attend une
 * donnée, enregistrer n'y change rien : la bande dit cet état servi. `null` sinon (la phrase de l'outil reste).
 */
export function productionSelonLaSimulation(texte, resultat) {
  const etat = /au prochain enregistrement$/.test(texte ?? '') ? etatDeLaSimulation(resultat) : null
  return etat && { court: etat.court,
    motif: etat.attend ? `Production non calculée : ${etat.attend}`
      : 'Production en attente de la simulation en cours : elle s’affiche à sa fin.' }
}

/**
 * La production PUBLIÉE (GET resultat/) quand elle est fraîche (`simule`, `simulation_perimee === false`) ET complète
 * (un résultat incomplet est traité comme périmé par le devis : `calepinage/selectors_devis.py` ~55-61) : libellé de
 * l'étape Résultats (« Production la première année »), avec la pose simulée. `null` sinon — la puce garde alors
 * l'estimation du navigateur, nommée « estimation ».
 */
/** T4-X2-002 — la simulation de la pose est périmée : la bande le dit (jamais un chiffre simulé remplacé en silence). */
export { simulationARefaire } from '../../../../production/BandeauProvenanceProduction.helpers'

export function productionPubliee(resultat) {
  const total = resultat?.production?.total
  if (resultat?.simule !== true || resultat?.simulation_perimee !== false) return null
  if (typeof total?.p50_kwh !== 'number' || estIncomplet(total) || total.complete !== true) return null
  if (productionNulleAvecPanneaux(resultat)) return null // Rejeu 24 — jamais « 0 kWh » publié pour une pose qui a des panneaux
  // Panneaux POSÉS et kWc POSÉ vont ensemble : `total.kwc` ne compte que les raccordés depuis ACAL1602.
  const kwc = resultat?.pose?.kwc ?? total.kwc
  return {
    libelle: 'Production la première année',
    p50: total.p50_kwh,
    panneaux: resultat?.pose?.total_modules ?? null,
    kwc: typeof kwc === 'number' ? fmtKwc(kwc) : null,
  }
}

/**
 * UN-CHIFFRE-PANNEAUX — `resultat.pose` est-elle une AUTRE pose que celle à l'écran (`{panneaux, watt, kwc}`) ? Compte,
 * puis puissance : le watt du module, à défaut (modules mêlés) le kWc ; à 0,5 % près (717 ou 720 Wc : le même module).
 * Rien d'enregistré (`total_modules` 0) ou un écran illisible : non.
 */
export function autrePose(pose, ecran) {
  if (!(pose?.total_modules > 0) || !ecran) return false
  if (ecran.panneaux > 0 && ecran.panneaux !== pose.total_modules) return true
  const watt = pose.puissance_module_wc
  if (ecran.watt > 0 && watt > 0) return Math.abs(ecran.watt - watt) > watt * 0.005
  return ecran.kwc > 0 && pose.kwc > 0 && Math.abs(ecran.kwc - pose.kwc) > Math.max(0.011, pose.kwc * 0.005)
}

/**
 * Rejeu L11 C10 — la production publiée ne vaut que pour SA pose : la scène porte un autre nombre de panneaux (pose agrandie
 * ou réduite, pas encore enregistrée) ⇒ `null`, la bande suit la pose vivante (`site`, lue sur le document du constructeur)
 * et dit ce que dit sa carte (non raccordés compris). Sans lecture du document : la publication, comme avant.
 */
export function publieePourLaPose(publiee, site) {
  if (!publiee || !(site?.panneaux > 0) || publiee.panneaux == null) return publiee ?? null
  return site.panneaux === publiee.panneaux ? publiee : null
}

/**
 * ACAL1914 — la simulation FRAÎCHE mais INCOMPLÈTE (`total.complete === false`, p50 servi : borne haute, des panneaux ne
 * sont pas comptés) : `productionPubliee` la tait, la carte gardait l'estimation seule. Ici sa production servie, à DIRE à
 * côté de l'estimation (jamais à sa place : elle est incomplète). `null` sinon (rien de simulé, périmée, ou complète).
 */
export function simulationIncomplete(resultat) {
  const total = resultat?.production?.total
  if (resultat?.simule !== true || resultat?.simulation_perimee !== false) return null
  if (typeof total?.p50_kwh !== 'number' || !estIncomplet(total)) return null
  const horsChaine = resultat?.production?.hors_chaine?.modules // panneaux posés raccordés à aucune chaîne, servis par le résultat
  return { p50: total.p50_kwh, nonRaccordes: typeof horsChaine === 'number' && horsChaine > 0 ? horsChaine : 0 }
}

/**
 * Le module RÉELLEMENT posé sur chaque pan selon le serveur (`entree-electrique` → `materiel.modules_par_pan`,
 * ACAL359 ; à défaut `materiel.module`) — la même source que le schéma. Rend les désignations distinctes avec
 * leur produit et les pans qui les portent (`pans`, vide pour le module du projet), `[]` si rien n'est servi.
 */
export function modulesServis(entree) {
  const materiel = entree?.materiel ?? {}
  const lignes = Array.isArray(materiel.modules_par_pan) && materiel.modules_par_pan.length
    ? materiel.modules_par_pan : (materiel.module ? [materiel.module] : [])
  const vus = new Map()
  for (const l of lignes) {
    const nom = (l?.designation ?? '').trim()
    if (!nom) continue
    if (!vus.has(nom)) vus.set(nom, { designation: nom, produitId: l.produit_id ?? null, pans: [] })
    if (l.pan) vus.get(nom).pans.push(String(l.pan).trim())
  }
  return [...vus.values()]
}
