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
 * Lot 60 (41 % / 45 %) — la part d'une carte de taille (`kwc`) qui EST la pose simulée À JOUR (`memeTaille`, le signal de
 * `affichageErp.ts::ombreServie`) : LE chiffre de Résultats (`partDeLaPosePubliee`, même arrondi, sans « ≈ »), à la forme de
 * `sources.js::partServie` ; `null` sinon (la carte garde sa part servie à sa taille, `≈`, jamais celle d'une autre taille).
 */
export function partSimuleeALaTaille(resultat, chiffrage, kwc) {
  if (resultat?.simule !== true || resultat.simulation_perimee !== false || !memeTaille(resultat.pose?.kwc, kwc)) return null
  const { valeur, court, motif } = partDeLaPosePubliee(resultat, chiffrage)
  // F28-3 — omise : aucun tiret vide dans la ligne, UNE phrase sous la carte (celle des deux tailles telle quelle).
  if (valeur === '—') return { texte: null, motif: court === 'autre taille' ? motif : phrasePartOmise(motif) }
  return { pct: Math.round(partDeLaSimulation(resultat.autoconsommation) * 100), texte: `${valeur} de la consommation` }
}
