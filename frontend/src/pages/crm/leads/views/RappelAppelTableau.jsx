// VX87 — nudge post-appel : proposé au retour dans l'onglet après un tap tel:
// sur une ligne, jamais intrusif — dismissable.
import CallLogPopover from '../../../../features/crm/CallLogPopover'
import { fullName } from './outilsLigneLead'

export default function RappelAppelTableau({ lead, onFerme }) {
  return (
    <div className="lv-call-nudge" role="status">
      <span className="lv-call-nudge-text">
        Appel terminé avec {fullName(lead) || 'ce lead'} — noter le résultat ?
      </span>
      <CallLogPopover
        leadId={lead.id}
        // EZ1 — relance déjà posée transmise : affichée, jamais écrasée
        // en silence.
        relanceActuelle={lead.relance_date ?? null}
        trigger={<button type="button" className="lv-call-nudge-log">Noter</button>}
        onLogged={onFerme}
      />
      <button
        type="button"
        className="lv-call-nudge-dismiss"
        aria-label="Ignorer"
        onClick={onFerme}
      >
        ✕
      </button>
    </div>
  )
}
