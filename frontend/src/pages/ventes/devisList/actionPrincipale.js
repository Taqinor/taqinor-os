// Lot 8 (V-E-10) — UNE action par devis, décidée ICI : la rangée, la carte du téléphone et le pied du panneau la
// lisent toutes. Aucun droit ni statut nouveau : ce sont les conditions des boutons que la rangée portait déjà.
import { peutFacturerAcompte, peutFacturerComplete, peutFacturerSolde } from '../../../features/ventes/vente/venteEtat.js'
import { estDevisExemple } from './devisListHelpers.js'

// VNT79 — les gestes de facturation sont dits par le serveur (`vente.peut`), jamais sur une version remplacée.
export const peutFacturerDevis = (d) => !!d.vente && d.vente.est_tete !== false && d.is_active !== false
  && (peutFacturerAcompte(d) || peutFacturerSolde(d) || peutFacturerComplete(d))

// ADEV8 — une version REMPLACÉE est en lecture seule : ni relance, ni réponse du client.
export const attendReponse = (d) => d.statut === 'envoye' && d.is_active !== false

// Dans l'ordre : la première ligne vraie gagne. Un devis expiré garde le statut « envoyé » : il se relance.
const TABLE = [
  { cle: 'envoyer', libelle: 'Envoyer', quand: (d, droits) => d.statut === 'brouillon' && droits.peutModifier },
  {
    cle: 'relancer', libelle: 'Relancer',
    quand: (d, droits) => attendReponse(d) && droits.peutModifier && !estDevisExemple(d),
  },
  { cle: 'facturer', libelle: 'Facturer', quand: (d) => d.statut === 'accepte' && peutFacturerDevis(d) },
  { cle: 'pdf', libelle: 'Voir le PDF', quand: (d, droits) => droits.peutPdf },
]

// → { cle, libelle } ou null : sans le droit, pas de bouton.
export function actionPrincipale(d, { peutModifier = true, peutPdf = true } = {}) {
  return TABLE.find((a) => a.quand(d, { peutModifier, peutPdf })) ?? null
}
