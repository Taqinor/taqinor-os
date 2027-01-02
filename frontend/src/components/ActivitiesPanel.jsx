/* Activités planifiées (style Odoo) pour n'importe quel enregistrement.
   Réutilisable : passe model ('crm.lead', 'crm.client'…) + id. */
import { useCallback, useEffect, useState } from 'react'
import recordsApi from '../api/recordsApi'
import AssigneePicker from './AssigneePicker'
import { useConfirmDialog } from '../ui/confirm'
import FollowToggle from './FollowToggle'
import { toastError, toastInfo } from '../lib/toast'
import { DatePicker } from '../ui/DatePicker'
import { today as todayDate } from '../ui/date-utils'
import { formatDate } from '../lib/format'

const STATE_DOT = {
  overdue: { c: '#dc2626', t: 'En retard' },
  today: { c: '#f59e0b', t: "Aujourd'hui" },
  upcoming: { c: '#16a34a', t: 'À venir' },
  none: { c: '#cbd5e1', t: 'Sans échéance' },
  done: { c: '#94a3b8', t: 'Fait' },
}

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const isoOf = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// VX210 — options du picker « ⏰ Plus tard » (vocabulaire convergent
// Outlook/Superhuman/Linear, VX85). `snoozed_until` est une DateField
// (granularité jour) : « demain » est la plus proche option représentable
// (un snooze same-day serait immédiatement visible — la file ne masque que
// tant que `snoozed_until` est STRICTEMENT dans le futur).
function snoozePresets() {
  const now = new Date()
  const demain = new Date(now); demain.setDate(demain.getDate() + 1)
  const lundi = new Date(now)
  const delta = (8 - lundi.getDay()) % 7 || 7
  lundi.setDate(lundi.getDate() + delta)
  const semaine = new Date(now); semaine.setDate(semaine.getDate() + 7)
  return [
    { label: 'Demain', value: isoOf(demain) },
    { label: 'Lundi', value: isoOf(lundi) },
    { label: '+1 semaine', value: isoOf(semaine) },
  ]
}

// VX174 — la roue native iOS (`<input type="date">`) IGNORE `min` : un
// technicien pouvait choisir une échéance dans le passé sur iPhone malgré la
// contrainte métier "pas d'échéance passée". `ui/DatePicker` est borné en JS
// (isDateDisabled), donc infranchissable sur toute plateforme. Conversion
// Date <-> "aaaa-mm-jj" (format déjà utilisé par le state/l'API).
const dateFromYmd = (ymd) => (ymd ? new Date(`${ymd}T00:00:00`) : null)
const ymdFromDate = (d) => (d
  ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  : '')

// CONC — écran périmé : le toast global a déjà dit le refus (409), un 404 se dit ici ; la liste se relit.
function echecGeste(e, relire, setErreur) {
  const statut = e?.response?.status
  if (statut !== 409 && statut !== 404) { setErreur('Action impossible — réessayez.'); return }
  if (statut === 404) toastError('Supprimée sur un autre écran.')
  relire()
}

// « Déjà faite par … » ou « Remplace le report … » : la phrase servie, dite calmement.
const direMessage = (res) => { if (res?.data?.message) toastInfo(res.data.message) }

export default function ActivitiesPanel({ model, id, users = [], onChange }) {
  const { confirmDelete } = useConfirmDialog()
  const [types, setTypes] = useState([])
  const [activities, setActivities] = useState([])
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ activity_type: '', summary: '', due_date: todayStr(), assigned_to: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  // Reprogrammation (« Reporter ») : id de l'activité en cours d'édition + la
  // nouvelle échéance saisie. '' = aucune reprogrammation ouverte.
  const [reschedId, setReschedId] = useState(null)
  const [reschedDate, setReschedDate] = useState('')
  // VX210 — « ⏰ Plus tard » (snooze actif, distinct de « Reporter » qui
  // change `due_date`) : id de l'activité dont le picker est ouvert + date
  // personnalisée saisie.
  const [snoozeId, setSnoozeId] = useState(null)
  const [snoozeCustomDate, setSnoozeCustomDate] = useState('')

  // VX204 — un échec de chargement était INDISCERNABLE de « aucune relance
  // due » (l'état `error` existait déjà mais n'était jamais alimenté ici).
  const load = useCallback(() => {
    recordsApi.getActivities(model, id)
      .then(r => { setActivities(r.data.results ?? r.data); setError(null) })
      .catch(() => setError('Impossible de charger les activités.'))
  }, [model, id])
  useEffect(() => {
    recordsApi.getActivityTypes()
      .then(r => {
        const list = r.data.results ?? r.data
        setTypes(list)
        setForm(f => ({ ...f, activity_type: f.activity_type || (list[0]?.id ?? '') }))
      }).catch(() => {})
    load()
  }, [model, id, load])

  const create = async () => {
    if (!form.activity_type) return
    // L'échéance ne peut pas être dans le passé : on bloque la création et on
    // explique, sans jamais recaler la valeur saisie.
    if (form.due_date && form.due_date < todayStr()) {
      setError("L'échéance ne peut pas être dans le passé.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      await recordsApi.createActivity({ model, id, ...form, assigned_to: form.assigned_to || undefined })
      setForm(f => ({ ...f, summary: '', note: '', due_date: todayStr() }))
      setAdding(false)
      load(); onChange?.()
    } catch {
      setError('Action impossible — réessayez.')
    } finally { setBusy(false) }
  }

  const markDone = async (act) => {
    setError(null)
    try { direMessage(await recordsApi.markActivityDone(act.id)); load(); onChange?.() } catch (e) { echecGeste(e, load, setError) }
  }
  const remove = async (act) => {
    // AERR68 — boîte maison qui nomme l'activité.
    const nom = [act.activity_type_nom, act.summary].filter(Boolean).join(' — ')
    if (!(await confirmDelete({ title: 'Supprimer cette activité ?', description: `${nom || 'Cette activité'} sera supprimée.` }))) return
    setError(null)
    try { await recordsApi.deleteActivity(act.id); load(); onChange?.() } catch { setError('Action impossible — réessayez.') }
  }

  // Reprogrammer (« Reporter ») : ouvre le date-picker pré-rempli sur l'échéance
  // actuelle, puis PATCH la due_date sans supprimer/recréer l'activité.
  const openResched = (act) => {
    setReschedId(act.id)
    setReschedDate(act.due_date || todayStr())
    setError(null)
  }
  const cancelResched = () => { setReschedId(null); setReschedDate('') }

  // VX210 — « ⏰ Plus tard » : pose `snoozed_until` (+ `snooze_trigger_event`
  // optionnel) SANS jamais toucher `due_date` (distinct de « Reporter »).
  const openSnooze = (act) => { setSnoozeId(act.id); setSnoozeCustomDate(''); setError(null) }
  const cancelSnooze = () => { setSnoozeId(null); setSnoozeCustomDate('') }
  const applySnooze = async (act, date, triggerEvent = '') => {
    if (!date) return
    setBusy(true)
    setError(null)
    try {
      direMessage(await recordsApi.snoozeActivity(act.id, date, triggerEvent))
      cancelSnooze()
      load(); onChange?.()
    } catch (e) {
      echecGeste(e, load, setError)
    } finally { setBusy(false) }
  }
  // VX210(c) — option contextuelle : un lead reçoit « jusqu'à réponse
  // client » (réveil dès la prochaine LeadActivity entrante, sweep
  // `reveiller_snoozes`), avec une échéance de secours à +30 j (l'horloge
  // reprend la main si le client ne répond jamais).
  const clientReplySnooze = (act) => {
    const d = new Date(); d.setDate(d.getDate() + 30)
    applySnooze(act, isoOf(d), `client_reply:${id}`)
  }
  const saveResched = async (act) => {
    if (!reschedDate) return
    if (reschedDate < todayStr()) {
      setError("L'échéance ne peut pas être dans le passé.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      await recordsApi.updateActivity(act.id, { due_date: reschedDate, echeance_attendue: act.due_date ?? null })
      cancelResched()
      load(); onChange?.()
    } catch (e) {
      echecGeste(e, load, setError)
    } finally { setBusy(false) }
  }

  const open = activities.filter(a => !a.done)
  const done = activities.filter(a => a.done)

  return (
    <div className="act-panel">
      <div className="act-head">
        <span className="act-count">{open.length === 0 ? 'Aucune activité ouverte'
          : `${open.length} activité${open.length > 1 ? 's ouvertes' : ' ouverte'}`}</span>
        <div className="act-head-actions">
          <FollowToggle model={model} id={id} />
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setAdding(v => !v)}>
            {adding ? 'Fermer' : '＋ Planifier une activité'}
          </button>
        </div>
      </div>

      {adding && (
        <div className="act-form">
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Type</label>
              <select className="form-select" value={form.activity_type}
                      onChange={e => setForm(f => ({ ...f, activity_type: Number(e.target.value) }))}>
                {types.map(t => <option key={t.id} value={t.id}>{t.icone} {t.nom}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Échéance</label>
              <DatePicker value={dateFromYmd(form.due_date)} min={todayDate()}
                          onChange={(d) => setForm(f => ({ ...f, due_date: ymdFromDate(d) }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Assigné à</label>
              <AssigneePicker users={users} value={form.assigned_to}
                              onChange={(uid) => setForm(f => ({ ...f, assigned_to: uid ?? '' }))} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Résumé</label>
            <input className="form-control" value={form.summary} placeholder="ex: Appeler pour la visite"
                   onChange={e => setForm(f => ({ ...f, summary: e.target.value }))} />
          </div>
          <div className="act-form-actions">
            <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={create}>
              {busy ? '…' : 'Créer'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}{' '}
          <button type="button" className="chatter-retry" onClick={load}>Réessayer</button>
        </p>
      )}

      <div className="act-list">
        {!error && open.length === 0 && done.length === 0 && (
          <p className="gen-hint">Aucune activité planifiée.</p>
        )}
        {open.map(a => {
          const s = STATE_DOT[a.state] || STATE_DOT.none
          return (
            <div key={a.id} className="act-item">
              <span className="act-dot" style={{ background: s.c }} title={s.t} />
              <span className="act-body">
                <strong>{a.activity_type_icone} {a.activity_type_nom}</strong>
                {a.summary ? ` — ${a.summary}` : ''}
                <span className="act-meta">
                  {a.due_date ? `échéance ${formatDate(a.due_date, { long: true })}` : 'sans échéance'}
                  {a.assigned_to_nom ? ` · ${a.assigned_to_nom}` : ''}
                </span>
              </span>
              <span className="act-actions">
                {reschedId === a.id ? (
                  <>
                    <DatePicker value={dateFromYmd(reschedDate)} min={todayDate()}
                                onChange={(d) => setReschedDate(ymdFromDate(d))} />
                    <button type="button" className="btn btn-sm btn-primary" disabled={busy}
                            onClick={() => saveResched(a)}>{busy ? '…' : 'OK'}</button>
                    <button type="button" className="btn btn-sm btn-outline" onClick={cancelResched}>Annuler</button>
                  </>
                ) : snoozeId === a.id ? (
                  // VX210 — picker « ⏰ Plus tard » : presets + option
                  // contextuelle « jusqu'à réponse client » sur un lead.
                  <>
                    {snoozePresets().map(p => (
                      <button key={p.value} type="button" className="btn btn-sm btn-outline"
                              disabled={busy} onClick={() => applySnooze(a, p.value)}>
                        {p.label}
                      </button>
                    ))}
                    {model === 'crm.lead' && (
                      <button type="button" className="btn btn-sm btn-outline" disabled={busy}
                              onClick={() => clientReplySnooze(a)}
                              title="Revient dès que le client répond, sinon dans 30 j">
                        Jusqu'à réponse client
                      </button>
                    )}
                    <input type="date" className="form-control form-control-sm" min={todayStr()}
                           value={snoozeCustomDate} onChange={e => setSnoozeCustomDate(e.target.value)} />
                    <button type="button" className="btn btn-sm btn-primary" disabled={busy || !snoozeCustomDate}
                            onClick={() => applySnooze(a, snoozeCustomDate)}>{busy ? '…' : 'OK'}</button>
                    <button type="button" className="btn btn-sm btn-outline" onClick={cancelSnooze}>Annuler</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => markDone(a)}>✓ Fait</button>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => openResched(a)}>Reporter</button>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => openSnooze(a)}>⏰ Plus tard</button>
                    <button type="button" className="btn-icon-danger" title="Supprimer" onClick={() => remove(a)}>✕</button>
                  </>
                )}
              </span>
            </div>
          )
        })}
        {done.length > 0 && <div className="act-done-sep">Terminées</div>}
        {done.map(a => (
          <div key={a.id} className="act-item act-item-done">
            <span className="act-dot" style={{ background: '#94a3b8' }} />
            <span className="act-body">
              <strong>{a.activity_type_icone} {a.activity_type_nom}</strong>
              {a.summary ? ` — ${a.summary}` : ''}
              <span className="act-meta">fait{a.done_at ? ` le ${new Date(a.done_at).toLocaleDateString('fr-FR')}` : ''}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
