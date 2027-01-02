import { EnHaut } from './TimelineTab'
import { nombresIsoles } from './nombresIsoles'
import { dateEnColonne, horodatage } from './timelineFiltres'
import { useEpingle, useFuseau } from './filHooks'
import { OUTCOME_LABELS } from '../../../components/ChatterTimeline'

/* L5F-240 — à l'arrivée au téléphone, sous la prochaine action : la note épinglée (sinon la dernière
   note) et le dernier appel. Rien n'est écrit quand le fil n'en a pas. Toucher l'appel ouvre « Le fil ». */
export default function ApercuFil({ state, historique, refreshHistorique, onOuvrirFil }) {
  const fuseau = useFuseau()
  const togglePin = useEpingle(state.leadId, refreshHistorique)
  const chatter = historique?.length ? historique : (state.server?.chatter_recent ?? [])
  const entrees = [...chatter].sort((a, b) => horodatage(b.created_at) - horodatage(a.created_at))
  const appel = entrees.find((a) => a.kind === 'appel')
  const resultat = appel && OUTCOME_LABELS[appel.outcome]

  return (
    <div className="lw-apercu">
      <EnHaut entrees={entrees} fuseau={fuseau} onTogglePin={togglePin} />
      {appel && (
        <button type="button" className="lw-dernier-appel" onClick={onOuvrirFil}>
          <span className="lw-dernier-appel__date">
            Dernier appel · {dateEnColonne(appel.created_at, fuseau).court}
          </span>
          {resultat && <strong>{resultat}</strong>}
          {appel.body && <span className="lw-dernier-appel__texte" dir="auto">{nombresIsoles(appel.body)}</span>}
        </button>
      )}
    </div>
  )
}
