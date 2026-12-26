// Ce que les gestes sur les factures font à la TAILLE d'étude non tapée. Sorti
// de DevisGenerator.jsx (fichier-mur, règle C20). Le reducer garde seul la règle
// « un nombre de panneaux TAPÉ tient ».
import { DEFAULT_MONTHLY_BILLS } from '../../../features/ventes/solar'

export function gestesTailleFactures({
  editId, fHiver, provenanceMois, setMonthly, setProvenanceMois, dispatchSizing,
  setRealBillMad, setRealBillKwh, setRealBillSaisi,
}) {
  // Facture d’hiver EFFACÉE (création) : ses mois dérivés repartent avec elle, la taille d’étude aussi.
  const oublierFactureHiver = () => {
    if (editId || !(parseFloat(fHiver) > 0)) return
    if (!provenanceMois.includes('tapee')) { setMonthly(DEFAULT_MONTHLY_BILLS); setProvenanceMois(Array(12).fill('exemple')) }
    dispatchSizing({ type: 'CONSO_EFFACEE' })
  }
  // Consommation TAPÉE (réelle, un mois) : rouvre comme hiver / été l'attente moteur. CRÉATION seulement :
  // en ÉDITION la taille enregistrée ne bouge ni à la frappe ni à l'effacement d'une facture.
  const rouvrirTaille = (v) => !editId && dispatchSizing({
    type: v || fHiver ? 'PROFIL_SITE_APPLIQUE' : 'CONSO_EFFACEE', profil: { facture_hiver: v || fHiver },
  })
  const saisirRealBillMad = (v) => { setRealBillMad(v); setRealBillSaisi(true); rouvrirTaille(v) }
  const saisirRealBillKwh = (v) => { setRealBillKwh(v); setRealBillSaisi(true); rouvrirTaille(v) }
  return { oublierFactureHiver, rouvrirTaille, saisirRealBillMad, saisirRealBillKwh }
}
