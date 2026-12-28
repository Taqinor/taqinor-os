// VX24 — ScoreBadge extrait de ListView.jsx vers un composant partagé : le
// score de qualité du lead n'existait jusqu'ici QUE dans la vue Liste ; VX24
// le pose aussi sur la carte Kanban (à côté du nom) et sur le bandeau de
// faits clés de la fiche lead (LeadSummaryBar).
// Présentation pure : aucune mutation, aucun appel réseau.
import { forwardRef } from 'react'
import { scoreTooltip } from './scoreTooltip'

// Badge de score : couleur selon le libellé renvoyé par scoring.py.
// VX26 — dérivé des tokens de marque (design/tokens.css --score-*) au lieu
// de hex locaux.
const SCORE_COLORS = {
  Chaud: { bg: 'var(--score-chaud-bg)', color: 'var(--score-chaud-fg)', border: 'var(--score-chaud-border)' },
  'Tiède': { bg: 'var(--score-tiede-bg)', color: 'var(--score-tiede-fg)', border: 'var(--score-tiede-border)' },
  Froid: { bg: 'var(--score-froid-bg)', color: 'var(--score-froid-fg)', border: 'var(--score-froid-border)' },
}

/**
 * ScoreBadge — badge de score de qualité.
 * LW17 — prop ADDITIVE `asTrigger` : rendu en `<button>` (déclencheur d'un
 * Popover de raisons dans le rail identité) au lieu du `<span>` par défaut. Le
 * rendu par défaut (kanban/liste) est INCHANGÉ. `forwardRef` pour que
 * `PopoverTrigger asChild` puisse injecter ref/handlers.
 * @param {{score?: number, score_label?: string, score_reasons?: Array}} lead
 */
const ScoreBadge = forwardRef(function ScoreBadge({ lead, asTrigger = false, ...props }, ref) {
  const score = lead?.score ?? null
  const label = lead?.score_label ?? null
  const hasScore = !(score === null && label === null)
  const s = score ?? 0
  const lbl = label ?? (s >= 70 ? 'Chaud' : s >= 45 ? 'Tiède' : 'Froid')
  const c = SCORE_COLORS[lbl] ?? SCORE_COLORS.Froid
  const className = hasScore ? 'lv-score-badge' : 'lv-muted'
  const style = hasScore ? { background: c.bg, color: c.color, border: `1px solid ${c.border}` } : undefined
  const title = hasScore ? scoreTooltip(lead) : undefined
  const content = hasScore ? s : '—'
  if (asTrigger) {
    return (
      <button
        type="button"
        ref={ref}
        className={className}
        style={style}
        title={title}
        aria-label={hasScore ? `Score de qualité ${s} sur 100 — voir le détail` : 'Score indisponible'}
        {...props}
      >
        {content}
      </button>
    )
  }
  return (
    <span ref={ref} className={className} style={style} title={title} {...props}>
      {content}
    </span>
  )
})

export default ScoreBadge
