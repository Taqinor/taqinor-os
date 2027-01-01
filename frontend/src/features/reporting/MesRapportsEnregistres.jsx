import { useCallback, useEffect, useState } from 'react'
import { BarChart3, BookmarkPlus, Trash2, Pin, PinOff, Mail } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import fetchAllPages from '../../utils/fetchAllPages'
import {
  Button, Card, CardHeader, CardTitle, CardDescription, CardContent, Skeleton, EmptyState, Input,
} from '../../ui'
import { StateBlock } from '../../components/StateBlock'
import useDroitMetier from '../sav/useDroitMetier'
import { SCHEDULES, TARGET_KINDS } from './envoisProgrammesChoix'

// FG91 / D12 — onglet « Rapports enregistrés » de « Mes rapports » : CRUD des
// SavedReport, avec envoi automatique et épinglage (repris de pages/Rapports).

// Labels FR pour les choix server.
const KIND_LABELS = { sales: 'Ventes', stock: 'Stock', service: 'Service' }
const SCHEDULE_LABELS = { none: 'Aucune', daily: 'Quotidien', weekly: 'Hebdomadaire' }
// AFFICHAGE d'un rapport existant : tous les choix du modèle (« Envois programmés »).
const KIND_AFFICHES = Object.fromEntries(TARGET_KINDS)
const SCHEDULE_AFFICHEES = Object.fromEntries(SCHEDULES)

// Formulaire de création/édition d'un rapport sauvegardé.
function SavedReportForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name || '')
  const [kind, setKind] = useState(initial?.target_kind || 'sales')
  const sansExportStock = !useDroitMetier('stock_export') // ADRG158 / D-ADRG-15
  const [schedule, setSchedule] = useState(initial?.schedule || 'none')
  const [recipients, setRecipients] = useState(initial?.recipients || '')
  const [pinned, setPinned] = useState(initial?.pinned || false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) { setErr('Le nom est requis.'); return }
    setSaving(true)
    setErr('')
    try {
      await onSave({ name: name.trim(), target_kind: kind, schedule, recipients, pinned })
    } catch {
      setErr("Erreur lors de l'enregistrement.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">Nom *</label>
        <Input value={name} onChange={e => setName(e.target.value)}
               placeholder="Ex : Ventes mensuelles" maxLength={255} />
      </div>
      <div className="flex flex-wrap gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Type</label>
          <select value={kind} onChange={e => setKind(e.target.value)}
                  className="h-9 rounded-md border border-input bg-card px-2 text-sm">
            {Object.entries(KIND_LABELS).map(([v, l]) => (v === 'stock' && sansExportStock
              ? <option key={v} value={v} disabled>{`${l} (droit d'export du stock requis)`}</option> : <option key={v} value={v}>{l}</option>))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Envoi automatique</label>
          <select value={schedule} onChange={e => setSchedule(e.target.value)}
                  className="h-9 rounded-md border border-input bg-card px-2 text-sm">
            {Object.entries(SCHEDULE_LABELS).map(([v, l]) =>
              <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>
      {schedule !== 'none' && (
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Destinataires (séparés par virgule)
          </label>
          <Input value={recipients} onChange={e => setRecipients(e.target.value)}
                 placeholder="ex: boss@exemple.com, equipe@exemple.com" />
        </div>
      )}
      <div className="flex items-center gap-2">
        <input id="pinned" type="checkbox" checked={pinned}
               onChange={e => setPinned(e.target.checked)} className="accent-primary" />
        <label htmlFor="pinned" className="text-sm">Épingler sur le tableau de bord</label>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  )
}

// Liste + CRUD des SavedReport.
export default function MesRapportsEnregistres() {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  // S3 — une lecture ratée se dit ; elle n'est jamais une liste vide.
  const [erreur, setErreur] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)  // null = nouveau
  const [deletingId, setDeletingId] = useState(null)

  const load = useCallback(() => {
    setLoading(true)
    setErreur(false)
    // Toutes les pages (fetchAllPages), jamais la seule page 1.
    fetchAllPages((page, extra) => reportingApi.listSavedReports({ page, ...extra }).then(r => r.data))
      .then(rows => setReports(Array.isArray(rows) ? rows : (rows?.results || [])))
      .catch(() => setErreur(true))
      .finally(() => setLoading(false))
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- load-on-mount (D-ENF22)
  useEffect(() => { load() }, [load])

  const handleCreate = async (payload) => {
    await reportingApi.createSavedReport(payload)
    setShowForm(false)
    load()
  }

  const handleUpdate = async (id, payload) => {
    await reportingApi.updateSavedReport(id, payload)
    setEditing(null)
    load()
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Supprimer ce rapport sauvegardé ?')) return
    setDeletingId(id)
    try {
      await reportingApi.deleteSavedReport(id)
      load()
    } finally {
      setDeletingId(null)
    }
  }

  const togglePin = async (r) => {
    await reportingApi.updateSavedReport(r.id, { pinned: !r.pinned })
    load()
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2].map(i => <Skeleton key={i} className="h-20 w-full" />)}
      </div>
    )
  }

  if (erreur) {
    return <StateBlock error="Vos rapports n'ont pas pu être chargés." onRetry={load} />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Sauvegardez et planifiez l'envoi automatique de vos rapports par email.
        </p>
        {!showForm && !editing && (
          <Button size="sm" onClick={() => setShowForm(true)}>
            <BookmarkPlus className="mr-1 h-4 w-4" /> Nouveau rapport
          </Button>
        )}
      </div>

      {showForm && !editing && (
        <Card>
          <CardHeader><CardTitle>Nouveau rapport sauvegardé</CardTitle></CardHeader>
          <CardContent>
            <SavedReportForm
              onSave={handleCreate}
              onCancel={() => setShowForm(false)}
            />
          </CardContent>
        </Card>
      )}

      {reports.length === 0 && !showForm && (
        <EmptyState icon={BarChart3} title="Aucun rapport sauvegardé"
                    description="Créez votre premier rapport pour le consulter rapidement." />
      )}

      {reports.map(r => (
        <Card key={r.id}>
          {editing?.id === r.id ? (
            <>
              <CardHeader><CardTitle>Modifier : {r.name}</CardTitle></CardHeader>
              <CardContent>
                <SavedReportForm
                  initial={r}
                  onSave={(payload) => handleUpdate(r.id, payload)}
                  onCancel={() => setEditing(null)}
                />
              </CardContent>
            </>
          ) : (
            <>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <CardTitle className="flex items-center gap-2">
                    {r.pinned && <Pin className="h-4 w-4 text-warning" aria-label="Épinglé" />}
                    {r.name}
                  </CardTitle>
                  <CardDescription>
                    {KIND_AFFICHES[r.target_kind] || r.target_kind}
                    {' · '}
                    Envoi : {SCHEDULE_AFFICHEES[r.schedule] || r.schedule}
                    {r.schedule !== 'none' && r.recipients && (
                      <span className="ml-1 inline-flex items-center gap-1">
                        <Mail className="h-3 w-3" />
                        {r.recipients.split(/[,;\n]/).filter(Boolean).length} destinataire(s)
                      </span>
                    )}
                    {r.last_sent_at && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        Dernier envoi : {r.last_sent_at.slice(0, 10)}
                      </span>
                    )}
                  </CardDescription>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" title={r.pinned ? 'Désépingler' : 'Épingler'}
                          onClick={() => togglePin(r)}>
                    {r.pinned
                      ? <PinOff className="h-4 w-4 text-warning" />
                      : <Pin className="h-4 w-4" />}
                  </Button>
                  <Button variant="ghost" size="sm"
                          onClick={() => { setShowForm(false); setEditing(r) }}>
                    Modifier
                  </Button>
                  <Button variant="ghost" size="icon"
                          disabled={deletingId === r.id}
                          onClick={() => handleDelete(r.id)}
                          title="Supprimer">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardHeader>
            </>
          )}
        </Card>
      ))}
    </div>
  )
}
