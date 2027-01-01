import { useContext, useMemo } from 'react'
import { isPerdu, latestDevisTotal, formatMAD } from '../../../features/crm/stages'
import { filtrerLeads } from './vuesLeads'
import { NombresExacts } from './nombresExacts'
import { useProbabilitesEtape, ponderer } from './useProbabilitesEtape'

// LB51 — le total Pipeline devient un TEXTE discret (blueprint cockpit,
// patron « résumé Pipedrive » à coût vertical zéro) : total MAD des leads
// FILTRÉS non perdus (un perdu compte 0 — mêmes chiffres que les têtes de
// colonnes, critique Fable LB #4), prévisionnel pondéré en INFOBULLE
// (« Prév. » quitte le visible — décision fondateur LB46). Masqué < 1600px
// par CSS (les en-têtes kanban le donnent alors). L5F-309 — absent du panneau
// « Filtres » au téléphone : un montant sans libellé, que la maquette n'a pas.
export default function PipelineTotal({ leads, filters, myUsername }) {
  const exact = useContext(NombresExacts)
  const probas = useProbabilitesEtape()
  const { brut, pondere } = useMemo(() => {
    const pool = filtrerLeads(leads, filters, { myUsername }).filter((l) => !isPerdu(l))
    return {
      brut: pool.reduce((s, l) => s + latestDevisTotal(l), 0),
      pondere: probas && pool.reduce(
        (s, l) => s + ponderer(probas, l.stage, latestDevisTotal(l)), 0,
      ),
    }
  }, [leads, filters, myUsername, probas])

  if (!exact) return null
  return (
    <span
      className="lp-pipeline-total num"
      title={`Prévisionnel pondéré : ${pondere == null ? '—' : formatMAD(pondere)} (probabilité de conversion par étape)`}
    >
      {formatMAD(brut)}
    </span>
  )
}
