// Rejeu 24 (ACAL2028) — la part de la consommation de la pose simulée, pour la bande de l'étape Panneaux. Module à part de
// `sources.js` : il charge le prédicat de taille du moteur du toit (`@roofpro/tailleConception`), que la vue client ne doit
// évaluer qu'à la demande (VueClient.test.jsx) et qui atteint `sources.js` par l'étape Toit.
import { formatNumber } from '../../../../../../lib/format'
import { kwcDeLaConception, partDAutreTaille, partServie as partDeLaSimulation } from '../../../../production/chiffresServis'
import { phraseTailles, tailleDifferente } from '@roofpro/tailleConception'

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
