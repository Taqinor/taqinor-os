import { Badge, Popover, PopoverTrigger, PopoverContent } from '../../../ui'
import { formatDate } from '../../../lib/format'
import ScoreBadge from '../ScoreBadge'
import { getField } from './draftCore'
import { contactDuLead } from './contactLead'

/* Les pièces de l'ancien rail identité, posées dans « Le reste de la fiche ». */

// LW17 — le score et ses raisons (groupe « Origine et suivi »).
export function ScoreExplique({ server }) {
  if (server.score == null && server.score_label == null) return null
  const raisons = Array.isArray(server.score_reasons) ? server.score_reasons : []
  return (
    <div className="lw-rail-score">
      <span className="lw-rail-label">Score</span>
      <Popover>
        <PopoverTrigger asChild>
          <ScoreBadge lead={server} asTrigger />
        </PopoverTrigger>
        <PopoverContent align="start" className="lw-rail-score-pop">
          <p className="lw-rail-score-title">Score de qualité — <span className="num">{server.score ?? 0}/100</span></p>
          {raisons.length > 0 ? (
            <ul className="lw-rail-score-reasons">
              {raisons.map((r, i) => (
                <li key={r.facteur ?? i}>
                  <Badge tone={r.points >= 0 ? 'success' : 'danger'}>{r.points >= 0 ? '+' : ''}{r.points}</Badge>
                  <span>{r.label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lw-rail-score-empty">Aucun facteur détaillé pour ce lead.</p>
          )}
          <p className="lw-rail-score-foot">Le score se recalcule à chaque modification.</p>
        </PopoverContent>
      </Popover>
    </div>
  )
}

// LW15 — la prochaine activité prévue, ou le bouton pour en prévoir une (« Origine et suivi »).
export function ProchaineActivite({ server, onAction }) {
  const activite = server.next_activity
  return (
    <div className="lw-rail-field">
      <span className="lw-rail-label">Prochaine activité</span>
      {activite ? (
        <span className="lw-rail-nextact" data-state={activite.state}>
          {activite.summary} — {formatDate(activite.due_date)}
        </span>
      ) : (
        <button type="button" className="lw-rail-nextact-empty" onClick={() => onAction('plan')}>
          <Badge tone="warning" className="lw-badge-aa">Sans prochaine action</Badge>
          <span className="lw-rail-nextact-cta">Planifier</span>
        </button>
      )}
    </div>
  )
}

// LW14 — numéro, courriel et carte, cliquables (groupe « Contact et adresse »).
export function LiensContact({ state }) {
  const leadId = state.server?.id ?? null
  const { callPhone } = contactDuLead(state)
  const email = (getField(state, 'email') || '').trim()
  const lat = getField(state, 'gps_lat')
  const lng = getField(state, 'gps_lng')
  const gps = lat != null && lat !== '' && lng != null && lng !== ''
  if (!callPhone && !email && !gps) return null
  return (
    <div className="lw-rail-contact">
      {callPhone && (
        <a
          className="lw-rail-contact-link" href={`tel:${callPhone}`}
          onClick={(e) => {
            if (!leadId) return
            e.preventDefault()
            window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId } }))
          }}
        >
          {callPhone}
        </a>
      )}
      {email && <a className="lw-rail-contact-link" href={`mailto:${email}`}>{email}</a>}
      {gps && (
        <a
          className="lw-rail-contact-link lw-gps-link" href={`https://www.google.com/maps?q=${lat},${lng}`}
          target="_blank" rel="noopener noreferrer"
        >
          Voir sur la carte
        </a>
      )}
    </div>
  )
}
