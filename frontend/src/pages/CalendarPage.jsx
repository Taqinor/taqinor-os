import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import reportingApi from '../api/reportingApi'
import crmApi from '../api/crmApi'
import { useCanListAssignableUsers, useEstTechnicien } from '../hooks/useHasPermission'
import MonthGrid from '../components/MonthGrid'
import { apiErrorMessage } from '../lib/apiError'
import { estRefusFranchissable } from '../lib/passeOutre'
import { useConfirmDialog } from '../ui/confirm'
import {
  Button, Spinner, Input, EmptyState,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../ui'

// N84 — Calendrier / agenda : poses, mises en service, interventions, visites
// de maintenance et activités de suivi sur une grille mensuelle. Glisser un
// évènement éditable vers un autre jour le reprogramme (jamais une visite de
// maintenance, qui est calculée).
//
// VX25 — restylé sur les mêmes primitives que la vue calendrier CRM
// (leads/views/CalendarView.jsx) : MonthGrid partagé (composants/tokens),
// plus aucune couleur hex codée en dur (les 5 types d'évènement utilisent la
// palette --module-accent-* déjà définie en clair/sombre dans tokens.css).

const TYPES = [
  { key: 'pose', label: 'Poses', token: '--module-accent-azur' },
  { key: 'mise_en_service', label: 'Mises en service', token: '--module-accent-success' },
  { key: 'intervention', label: 'Interventions', token: '--module-accent-warning' },
  { key: 'visite_maintenance', label: 'Maintenance', token: '--module-accent-brass' },
  { key: 'activite', label: 'Activités', token: '--module-accent-nuit' },
  { key: 'visite', label: 'Visites', token: '--module-accent-lune' },
]
const COLOR_VAR = Object.fromEntries(TYPES.map(t => [t.key, `var(${t.token})`]))
const ROUTE = {
  chantier: '/chantiers', contrat: '/sav/contrats',
}

const MAX_PAR_CASE = 3

// P42-07 — `TYPES_AGENDA_DU_BUREAU` (apps/installations/droits_intervention.py) : le
// Technicien lit ces dates, il ne les change pas (403) ; le glisser ne lui est pas offert.
const TYPES_DU_BUREAU = ['pose', 'mise_en_service', 'intervention']

// AVIS336 — « HH:MM » lu tel quel de `debut` (ISO du fuseau Africa/Casablanca
// servi par le calendrier) ; rien pour une journée entière ou une simple date.
const heureEvenement = (ev) => (
  !ev.journee_entiere && typeof ev.debut === 'string' && ev.debut.length > 10
    ? ev.debut.slice(11, 16) : '')

const ymd = (d) => {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export default function CalendarPage() {
  const navigate = useNavigate()
  const today = useMemo(() => new Date(), [])
  const [monthStart, setMonthStart] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1))
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [hidden, setHidden] = useState(new Set())
  const [assignee, setAssignee] = useState('')
  const [users, setUsers] = useState([])
  const [dragId, setDragId] = useState(null)
  const [joursDeplies, setJoursDeplies] = useState(new Set())
  const [err, setErr] = useState('')
  // AERR109 — échec de LECTURE du mois (distinct de `err`, réservé au glisser) :
  // jamais confondu avec un mois vide ; les évènements déjà lus restent.
  const [lectureEchec, setLectureEchec] = useState(false)
  const plageLueRef = useRef('')
  // FG6 — abonnement ICS (Google/Outlook). On ne charge l'URL signée qu'au clic.
  const [subUrl, setSubUrl] = useState('')
  const [subOpen, setSubOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const { confirm } = useConfirmDialog()
  const technicien = useEstTechnicien()
  const deplacable = (ev) => Boolean(ev.editable) && !(technicien && TYPES_DU_BUREAU.includes(ev.type))
  const peutAssignables = useCanListAssignableUsers() // ADRG113 — sinon 403 (Viewer, Technicien)

  // Bornes du mois affiché (semaines complètes, comme MonthGrid les calcule).
  const { from, to } = useMemo(() => {
    const year = monthStart.getFullYear()
    const month = monthStart.getMonth()
    const mondayOffset = (monthStart.getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const total = Math.ceil((mondayOffset + daysInMonth) / 7) * 7
    const first = new Date(year, month, 1 - mondayOffset)
    const last = new Date(year, month, 1 - mondayOffset + total - 1)
    return { from: first, to: last }
  }, [monthStart])

  const load = useCallback(() => {
    const params = { from: ymd(from), to: ymd(to) }
    if (assignee) params.assignee = assignee
    const plage = `${params.from}|${params.to}`
    reportingApi.getCalendar(params)
      .then(r => {
        plageLueRef.current = plage
        setLectureEchec(false)
        setEvents(r.data.events || [])
      })
      .catch(() => {
        setLectureEchec(true)
        // Même plage (glisser, responsable) : on garde ; autre mois : on vide.
        if (plageLueRef.current !== plage) setEvents([])
      })
      .finally(() => setLoading(false))
  }, [from, to, assignee])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (peutAssignables) crmApi.getAssignableUsers().then(r => setUsers(r.data || [])).catch(() => {})
  }, [peutAssignables])

  const byDay = useMemo(() => {
    const map = {}
    for (const ev of events) {
      if (hidden.has(ev.type)) continue
      ;(map[ev.date] = map[ev.date] || []).push(ev)
    }
    return map
  }, [events, hidden])

  // Aucun évènement visible ce mois-ci (après application des filtres de type).
  const monthEmpty = useMemo(
    () => Object.keys(byDay).length === 0, [byDay])

  const toggleType = (k) => setHidden(prev => {
    const next = new Set(prev)
    next.has(k) ? next.delete(k) : next.add(k)
    return next
  })

  const openEvent = (ev) => {
    if (ev.url) { navigate(ev.url); return }
    // TT-64 — l'activité cliquée, pas la liste nue.
    if (ev.link_type === 'activite') { navigate(`/activites?activite=${ev.link_id}`); return }
    const route = ROUTE[ev.link_type]
    if (route) navigate(route)
  }

  // FG6 — « S'abonner au calendrier » : récupère l'URL ICS signée et l'affiche
  // pour la coller dans Google Agenda / Outlook (abonnement, pas un import).
  const toggleSubscribe = useCallback(() => {
    setCopied(false)
    setSubOpen(open => {
      const next = !open
      if (next && !subUrl) {
        reportingApi.getCalendarSubscription()
          .then(r => setSubUrl(r.data?.url || ''))
          .catch(() => setErr('Lien d’abonnement indisponible.'))
      }
      return next
    })
  }, [subUrl])

  // ASEC82/ASEC83 — « Régénérer le lien » : nouveau jeton (ASEC45), l'ancien
  // lien .ics (fuité ?) est refusé ; l'URL affichée devient la nouvelle.
  const regenererSub = useCallback(async () => {
    const ok = await confirm({
      title: 'Régénérer le lien ?',
      description: "L'ancien lien cessera de fonctionner partout où il est abonné.",
      confirmLabel: 'Régénérer',
    })
    if (!ok) return
    setCopied(false)
    reportingApi.regenererCalendarSubscription()
      .then(r => setSubUrl(r.data?.url || ''))
      .catch(() => setErr('Régénération du lien impossible.'))
  }, [confirm])

  const copySub = useCallback(() => {
    if (!subUrl) return
    navigator.clipboard?.writeText(subUrl)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
      .catch(() => {})
  }, [subUrl])

  const onDrop = async (cellDate) => {
    const ev = events.find(e => e.id === dragId)
    setDragId(null)
    if (!ev || !deplacable(ev)) return
    const target = ymd(cellDate)
    if (target === ev.date) return
    // AERR110 — une confirmation NOMMÉE (titre + les deux dates) avant de replanifier.
    const jm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
    const ok = await confirm({
      title: `Déplacer « ${ev.title} » du ${jm(ev.date)} au ${jm(target)} ?`,
      confirmLabel: 'Déplacer',
      cancelLabel: 'Annuler',
      destructive: false,
    })
    if (!ok) return
    setErr('')
    try {
      await reportingApi.rescheduleCalendar(
        { type: ev.type, id: ev.obj_id, date: target })
      load()
    } catch (e) {
      // « Annuler » du dialogue « Passer outre » : le refus y a été lu, rien à redire.
      if (estRefusFranchissable(e)) return
      // Le serveur dit pourquoi (chantier clôturé, déjà posé, annulé…) : sa phrase, telle quelle.
      setErr(apiErrorMessage(e, 'Replanification impossible.'))
    }
  }

  const renderCell = (cell) => {
    const key = cell.key
    const isPast = key < ymd(today)
    const dayEvents = byDay[key] || []
    // AVIS336 — au plus 3 évènements par case, puis « +N » qui déplie la journée.
    const deplie = joursDeplies.has(key)
    const visibles = deplie ? dayEvents : dayEvents.slice(0, MAX_PAR_CASE)
    const reste = dayEvents.length - visibles.length
    return (
      <div
        key={key}
        className={[
          'cal-cell',
          cell.inMonth ? '' : 'cal-cell-out',
          cell.isToday ? 'cal-cell-today' : '',
        ].filter(Boolean).join(' ')}
        onDragOver={e => { e.preventDefault() }}
        onDrop={() => onDrop(cell.date)}
      >
        <span className="cal-day-number">{cell.dayNumber}</span>
        <div className="cal-chips">
          {visibles.map(ev => {
            const heure = heureEvenement(ev)
            return (
              <div
                key={ev.id}
                draggable={deplacable(ev)}
                onDragStart={() => setDragId(ev.id)}
                onClick={() => openEvent(ev)}
                title={heure
                  ? `${ev.title} · ${heure}${ev.assignee_nom ? ' — ' + ev.assignee_nom : ''}${isPast ? ' (en retard / passé)' : ''}`
                  : `${ev.type_label}${ev.assignee_nom
                    ? ' — ' + ev.assignee_nom : ''}${isPast
                    ? ' (en retard / passé)' : ''}`}
                className={`cp-event cp-t-${ev.type}${isPast ? ' cp-event-past' : ''}`}
                style={{
                  background: COLOR_VAR[ev.type] || 'var(--muted-foreground)',
                  cursor: deplacable(ev) ? 'grab' : 'pointer',
                }}
              >
                {heure && <b className="cp-event-heure">{heure}</b>}
                {heure ? ' ' : ''}{ev.title}
              </div>
            )
          })}
          {reste > 0 && (
            <button
              type="button" className="cal-more"
              onClick={() => setJoursDeplies(prev => new Set(prev).add(key))}
            >
              +{reste}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-header cp-page-header">
        <h2>Calendrier</h2>
        <div className="cp-header-actions">
          <Button variant="outline" size="sm" onClick={toggleSubscribe}>
            S'abonner au calendrier
          </Button>
          <Select value={assignee || 'all'} onValueChange={(v) => setAssignee(v === 'all' ? '' : v)}>
            <SelectTrigger className="w-56" aria-label="Filtrer par responsable">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les responsables</SelectItem>
              {users.map(u => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.username || u.nom || `#${u.id}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {subOpen && (
        <div className="cp-subscribe-box">
          <p className="cp-subscribe-hint">
            Copiez ce lien et ajoutez-le comme calendrier « par URL » dans
            Google Agenda ou Outlook pour voir vos poses, interventions et
            visites de maintenance sur votre téléphone.
          </p>
          <div className="cp-subscribe-row">
            <Input className="cp-subscribe-input" readOnly value={subUrl}
              onFocus={e => e.target.select()}
              placeholder="Génération du lien…" />
            <Button variant="outline" size="sm" onClick={copySub} disabled={!subUrl}>
              {copied ? 'Copié !' : 'Copier'}
            </Button>
            <Button variant="outline" size="sm" onClick={regenererSub} disabled={!subUrl}>
              Régénérer le lien
            </Button>
          </div>
        </div>
      )}

      <div className="cp-type-filters">
        {TYPES.map(t => (
          <button
            key={t.key}
            type="button"
            className={`cp-type-chip cp-t-${t.key}${hidden.has(t.key) ? ' cp-type-chip-off' : ''}`}
            style={{ '--cp-chip-color': `var(${t.token})` }}
            onClick={() => toggleType(t.key)}
          >
            <span className="cp-type-dot" />
            {t.label}
          </button>
        ))}
      </div>

      {err && <p className="cp-error" role="alert">{err}</p>}
      {lectureEchec && (
        <p className="cp-error" role="alert" data-testid="calendrier-lecture-echec">
          {events.length === 0 ? 'Calendrier indisponible' : 'Calendrier pas à jour'}{' — '}
          <Button variant="outline" size="sm" onClick={load}>Réessayer</Button>
        </p>
      )}
      {loading && (
        <p className="page-loading"><Spinner /> Chargement…</p>
      )}

      <MonthGrid initialMonth={monthStart} onMonthChange={setMonthStart} renderCell={renderCell} />

      {/* APX32 — état vide COHÉRENT avec la vue Carte voisine : les deux
          écrans transverses rendaient l'un un `<p>` nu, l'autre un
          `<EmptyState>` illustré. Même primitif des deux côtés. */}
      {!loading && monthEmpty && !lectureEchec && (
        <EmptyState
          title="Aucun évènement ce mois-ci"
          description="Les poses, mises en service et visites planifiées apparaîtront ici."
          className="my-4"
        />
      )}
    </div>
  )
}
