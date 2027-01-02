import { catalogueCiBloque, raisonCatalogueCi } from './devisTabLogique'
import { releveEauRequis } from './missingFields'

/* L5F-219 — « le devis automatique peut-il partir ? », lu UNE fois pour la zone du
   haut (bouton) et le groupe Devis (puces). Tout vient du serveur, rien n'est calculé.
   ALEA50 : prêt inclut le catalogue C&I. T4-U3-017 : kWh contredit par les factures,
   pas prêt. R11-30 : relevé du point d'eau requis, pas prêt. */
export default function etatDevisAuto(server = {}, regle = false) {
  const auto = server.devis_auto
  const bloque = catalogueCiBloque(auto)
  const contredit = server.avertissements?.kwh_factures || null
  const releve = releveEauRequis(auto)
  return {
    pret: !!auto?.pret && !bloque && !contredit && !releve,
    raison: contredit || (bloque && raisonCatalogueCi(auto, regle)) || auto?.message || releve?.message
      || 'Renseignez la facture du lead pour activer le devis automatique.',
    // Le motif affiché est le catalogue et ce compte peut le régler : montrer les liens.
    reglage: regle && bloque && !contredit,
  }
}
