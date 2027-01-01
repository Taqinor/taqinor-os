import { useEffect, useRef, useState } from 'react'
import { Badge, DatePicker, FieldSavedPulse } from '../../../ui'
import AssigneePicker from '../../../components/AssigneePicker'
import { getField } from './draftCore'

// LW15 — Date locale « YYYY-MM-DD » depuis l'objet Date du DatePicker (jamais
// via toISOString → pas de décalage UTC, cf. classe de bug LW5).
function toIsoLocal(d) {
  if (!d) return ''
  const dt = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(dt.getTime())) return ''
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const j = String(dt.getDate()).padStart(2, '0')
  return `${dt.getFullYear()}-${m}-${j}`
}

// L5F-202 — le suivi du rail : responsable, prochaine action, date de relance.
// Toute écriture passe par `onAction`. `aideRappel` : le repère de prise en
// main, écrit par le rail (la table des gestes le cherche dans son source).
export default function SuiviIdentite({
  state, users, onAction, exemple, peutReassigner, peutModifier, 'data-aide': aideRappel,
}) {
  const server = state.server || {}

  // ── Triade (LW15) : responsable · prochaine action · relance ────────────────
  // La relance pulse (FieldSavedPulse) au succès de sauvegarde qui suit une
  // édition faite depuis le rail. saveState hoisté (scalaire) pour la dep.
  const saveState = state.saveState
  const [relancePulse, setRelancePulse] = useState(0)
  const relancePendingRef = useRef(false)
  useEffect(() => {
    if (saveState === 'saved' && relancePendingRef.current) {
      relancePendingRef.current = false
      setRelancePulse((n) => n + 1)
    }
  }, [saveState])
  const owner = getField(state, 'owner')
  const relance = getField(state, 'relance_date')
  const nextActivity = server.next_activity
  const onRelanceChange = (d) => {
    relancePendingRef.current = true
    onAction('set-field', { key: 'relance_date', value: toIsoLocal(d) })
  }

  // Triade obligatoire (LW15) : responsable · prochaine action · relance.
  return (
    <div className="lw-rail-triade">
      <div className="lw-rail-field">
        <span className="lw-rail-label">Responsable</span>
        <AssigneePicker
          users={users} disabled={!peutReassigner || exemple}
          value={owner ?? ''} nomServi={server.owner_nom}
          onChange={(id) => onAction('set-field', { key: 'owner', value: id ?? '' })}
        />
        {exemple && (
          <span className="text-xs text-muted-foreground">Fiche d’exemple : elle reste à votre nom.</span>
        )}
      </div>
      <div className="lw-rail-field">
        <span className="lw-rail-label">Prochaine action</span>
        {nextActivity ? (
          <span className="lw-rail-nextact" data-state={nextActivity.state}>
            ⏰ {nextActivity.summary} — {nextActivity.due_date}
          </span>
        ) : (
          <button
            type="button"
            className="lw-rail-nextact-empty"
            onClick={() => onAction('plan')}
            title="Aucune activité planifiée — planifier une prochaine action"
          >
            <Badge tone="warning" className="lw-badge-aa">Sans prochaine action</Badge>
            <span className="lw-rail-nextact-cta">Planifier</span>
          </button>
        )}
      </div>
      {/* A3-05 — le repère est le champ entier : sur le bouton de la date, la consigne posée
          au-dessus entrait dans le sélecteur et sa croix « Effacer la date » flottait dedans. */}
      <div className="lw-rail-field" data-aide={aideRappel}>
        <span className="lw-rail-label">Relance le</span>
        <FieldSavedPulse pulseKey={relancePulse}>
          <DatePicker
            value={relance ? new Date(`${relance}T00:00:00`) : null}
            onChange={onRelanceChange}
            min={new Date()} // A4-07 — un rappel ne se fixe pas dans le passé
            disabled={!peutModifier}
            clearable
          />
        </FieldSavedPulse>
      </div>
    </div>
  )
}
