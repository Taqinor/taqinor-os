// Rejeu 24 (ACAL2028) — la part de la consommation de la pose simulée, pour la bande de l'étape Panneaux. Module à part de
// `sources.js` : il charge le prédicat de taille du moteur du toit (`@roofpro/tailleConception`), que la vue client ne doit
// évaluer qu'à la demande (VueClient.test.jsx) et qui atteint `sources.js` par l'étape Toit.
import { formatNumber } from '../../../../../../lib/format'
import { kwcDeLaConception, partDAutreTaille, partServie as partDeLaSimulation } from '../../../../production/chiffresServis'
import { memeTaille, phraseTailles, tailleDifferente } from '@roofpro/tailleConception'
import { phrasePartOmise } from './sources'

/**
 * Rejeu 24 (ACAL2028) — la part de la consommation de la pose SIMULÉE pour la bande (production publiée) : LE chiffre de la tuile
 * « De la consommation » des Résultats (`autoconsommation.taux_couverture`, mêmes sélecteurs, arrondi à l'unité), jamais celui
 * du constructeur. Sinon un tiret, sa raison courte et le motif servi : une autre taille que la conception (phrase des deux
 * tailles, T4-X9-008), ou la part non servie (`motif_absence`).
 */
export function partDeLaPosePubliee(resultat, chiffrage) {
  if (partDAutreTaille(resultat, chiffrage, tailleDifferente)) {
    return { valeur: '—', court: 'autre taille',
      motif: phraseTailles('Part de la consommation', kwcDeLaConception(chiffrage, resultat.conception), resultat.pose.kwc) }
  }
  const taux = partDeLaSimulation(resultat?.autoconsommation)
  if (taux != null) return { valeur: `${formatNumber(Math.round(taux * 100))} %` }
  const motif = resultat?.autoconsommation?.motif_absence
  return { valeur: '—', court: 'non calculée', motif: typeof motif === 'string' && motif.trim() ? motif : null }
}

/**
 * F28-3 — la carte compte LES panneaux posés (`pose.total_modules`, servi) dans le même module : c'est la pose, même si son kWc
 * diffère de `pose.kwc` (le DOM compte au watt du document, le serveur à la fiche du stock ; une cible servie à son kWc). Un
 * module d'une autre puissance (watt servi des deux côtés, écart d'un demi-watt ou plus) n'est pas la même pose.
 */
function memePose(pose, { panneaux, watt } = {}) {
  if (!(Number.isInteger(panneaux) && panneaux > 0 && pose?.total_modules === panneaux)) return false
  return !(watt > 0 && pose.puissance_module_wc > 0 && Math.abs(watt - pose.puissance_module_wc) >= 0.5)
}

/**
 * Lot 60 (41 % / 45 %) — la part d'une carte de taille (`kwc`) qui EST la pose simulée À JOUR (`memeTaille`, le signal de
 * `affichageErp.ts::ombreServie`) : LE chiffre de Résultats (`partDeLaPosePubliee`, même arrondi, sans « ≈ »), à la forme de
 * `sources.js::partServie` ; `null` sinon (la carte garde sa part servie à sa taille, `≈`, jamais celle d'une autre taille).
 */
export function partSimuleeALaTaille(resultat, chiffrage, kwc, carte = {}) {
  if (resultat?.simule !== true || resultat.simulation_perimee !== false) return null
  if (!memePose(resultat.pose, carte) && !memeTaille(resultat.pose?.kwc, kwc)) return null
  const { valeur, court, motif } = partDeLaPosePubliee(resultat, chiffrage)
  // F28-3 — omise : aucun tiret vide dans la ligne, UNE phrase sous la carte (celle des deux tailles telle quelle).
  if (valeur === '—') return { texte: null, motif: court === 'autre taille' ? motif : phrasePartOmise(motif) }
  // ACAL1917 (rejeu) — la même forme que l'autre carte (`partServie`, « ≈ ») : deux cartes côte à côte ne disent jamais leur
  // part de deux façons ; le chiffre reste celui de Résultats.
  const energie = resultat.autoconsommation?.energie
  const depasse = energie?.consommation_kwh > 0 && energie.production_kwh > energie.consommation_kwh
  return { pct: Math.round(partDeLaSimulation(resultat.autoconsommation) * 100), texte: `≈ ${valeur} de la consommation`, depasse }
}

/** L93 (ACAL1835, Tablette.dc.html) — la mention de « Le plus de panneaux » : « dépasse la consommation » quand la simulation de CETTE
    pose produit plus qu'elle ne consomme sur l'année (deux énergies du même bilan servi) ; sinon la part. */
export const mentionDuPlus = (part) => (part?.depasse ? 'dépasse la consommation' : part?.texte ?? null)
