import { useEffect, useRef, useState } from 'react'
import { DatePicker, FieldSavedPulse } from '../../../ui'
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

// La date de relance de la fiche d'exemple (geste guidé « fixer un rappel »). Une vraie
// fiche la change par « Reporter » ou dans « Origine et suivi ».
// `data-aide` : le repère de prise en main, écrit par l'appelant.
export default function SuiviIdentite({
  state, onAction, peutModifier, 'data-aide': aideRappel,
}) {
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
  const relance = getField(state, 'relance_date')
  const onRelanceChange = (d) => {
    relancePendingRef.current = true
    onAction('set-field', { key: 'relance_date', value: toIsoLocal(d) })
  }

  return (
    <div className="lw-rail-triade">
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
