import { estIncomplet } from './BandeauProvenanceProduction.helpers'

/* ============================================================================
   Lot 23 (rejeu R89) — LES LECTURES PARTAGÉES des chiffres servis par `GET resultat/`.
   L'étape Résultats de l'atelier et « Montrer au client » lisent ici, avec la MÊME
   fonction, l'état de la simulation : la vue client ne peut plus montrer un autre
   chiffre que l'atelier pour le même calepinage. Module pur, sans moteur du toit
   (la vue client charge le moteur à part, ACAL1353) : rien n'est calculé, tout est lu.
   ========================================================================== */

/**
 * L'état de la simulation servie : `simule` (simulée ET non périmée), `incomplet` (borne haute : des pertes non
 * comptées), `complet` (simulée, à jour, complète, P50 servi) — LA « Simulation à jour » dont l'étape Résultats
 * montre le P50 sous « Production la première année » (D-ACAL-86 : le chiffre le plus réaliste).
 */
export function etatSimulation(resultat) {
  const simule = resultat?.simule === true && resultat?.simulation_perimee !== true
  const total = resultat?.production?.total
  const incomplet = simule && estIncomplet(total)
  const complet = simule && !incomplet && typeof total?.p50_kwh === 'number'
  return { simule, incomplet, complet }
}
