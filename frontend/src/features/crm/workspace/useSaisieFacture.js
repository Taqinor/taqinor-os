import { useState } from 'react'
import { getField } from './draftCore'
import { factureAuMois } from './reglesSections'

/* CAD158 — « elle couvre un mois ou deux mois ? » : sur deux mois, la commerciale
   tape le montant de la FACTURE et c'est le montant MENSUEL (÷ 2) qui part au
   serveur — et qui s'affiche. Rien n'est stocké sur la période (décision Q24).
   Le choix vaut pour CE lead seulement (état keyé par `leadId`). Une seule règle,
   partagée par la section Énergie et le bloc Énergie. */
export default function useSaisieFacture(state, setField) {
  const [saisie, setSaisie] = useState({ leadId: state.leadId, periodicite: 'mensuelle', montants: {} })
  const memeLead = saisie.leadId === state.leadId
  const periodicite = memeLead ? saisie.periodicite : 'mensuelle'
  const montants = memeLead ? saisie.montants : {}
  const bimestrielle = periodicite === 'bimestrielle'
  const v = (champ) => getField(state, champ) ?? ''
  const setPeriodicite = (p) => setSaisie({ leadId: state.leadId, periodicite: p, montants: {} })
  const valeurFacture = (champ) => (bimestrielle ? (montants[champ] ?? '') : v(champ))
  const saisirFacture = (champ, brut) => {
    if (!bimestrielle) { setField(champ, brut); return }
    setSaisie((s) => ({
      leadId: state.leadId,
      periodicite: s.leadId === state.leadId ? s.periodicite : 'mensuelle',
      montants: { ...(s.leadId === state.leadId ? s.montants : {}), [champ]: brut },
    }))
    setField(champ, factureAuMois(brut, periodicite))
  }
  const indiceMensuel = (champ) => (bimestrielle && v(champ) !== ''
    ? `Enregistré au mois : ${v(champ)} MAD/mois`
    : undefined)
  return { periodicite, setPeriodicite, bimestrielle, valeurFacture, saisirFacture, indiceMensuel }
}
