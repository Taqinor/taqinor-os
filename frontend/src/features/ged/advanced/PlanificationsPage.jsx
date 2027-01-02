import { useMemo, useState } from 'react'
import { Plus, Trash2, CheckCircle2 } from 'lucide-react'
import { ListShell, statusPill } from '../../../ui/module'
import {
  Button, Label, Input, Select, SelectTrigger, SelectValue, SelectContent,
  SelectItem, toast,
} from '../../../ui'
import { formatDate } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import {
  toutesLesPages, useChargementGed, actionAvecToast,
} from './shared.js'
import { ChampDocument } from './ChampsGed.jsx'
import DialogueFormulaire from './DialogueFormulaire.jsx'
import { todayLocalIso } from '../../../lib/dateLocale'
import { toastSiMuet } from '../listesGed'
import { annonceAnnulable, CARTES_AU_DOIGT } from '../../../components/annonceAnnulable'
import { useConfirmDialog } from '../../../ui/confirm'

/* ============================================================================
   PACT137 — Planifications de document (XGED15).
   ----------------------------------------------------------------------------
   Une échéance + un assigné sur un document (« relancer le J+7 »),
   volontairement LOCALE à la GED (pas `records.Activity` générique).
   Notification à échéance gérée côté serveur (best-effort) — cet écran est
   purement la liste, la création et le marquage « faite ».
   ========================================================================== */

const StatutPlanification = statusPill({
  faite: { label: 'Faite', tone: 'success' },
  en_retard: { label: 'En retard', tone: 'danger' },
  a_venir: { label: 'À venir', tone: 'warning' },
})

function statutDe(r) {
  if (r.faite) return 'faite'
  const today = todayLocalIso()
  return r.echeance && r.echeance < today ? 'en_retard' : 'a_venir'
}

export default function PlanificationsPage() {
  const { confirmDelete } = useConfirmDialog()
  const [planifications, setPlanifications] = useState([])
  const [documents, setDocuments] = useState(null) // null : pas encore lus
  const [users, setUsers] = useState([])
  const [showCreate, setShowCreate] = useState(false)

  const { loading, error, load } = useChargementGed(async () => {
    const [p, docs, u] = await Promise.all([
      // ADOC31 — toutes les pages, jamais la seule première.
      toutesLesPages(gedApi.getPlanificationsDocument),
      toutesLesPages(gedApi.getDocumentsList),
      toutesLesPages(gedApi.getUsers),
    ])
    setPlanifications(p.data)
    setDocuments(docs.data)
    setUsers(u.data)
  }, 'Impossible de charger les planifications.')

  const columns = useMemo(() => [
    { id: 'libelle', header: 'Planification', accessor: (r) => r.libelle },
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}`, width: 180 },
    {
      id: 'echeance', header: 'Échéance', width: 130,
      accessor: (r) => r.echeance, cell: (v) => formatDate(v),
    },
    { id: 'assigne', header: 'Assigné à', accessor: (r) => r.assigne_a_nom || '—', width: 150 },
    {
      id: 'statut', header: 'État', width: 110,
      accessor: (r) => statutDe(r), cell: (v) => <StatutPlanification status={v} />,
    },
  ], [])

  const rowActions = (r) => (r.faite ? [] : [
    {
      id: 'faite', label: 'Marquer faite', icon: CheckCircle2,
      onClick: async () => {
        try {
          await gedApi.updatePlanificationDocument(r.id, { faite: true })
          annonceAnnulable('Planification marquée faite.', () => actionAvecToast(
            () => gedApi.updatePlanificationDocument(r.id, { faite: false }), 'Planification remise à faire.', load))
          load()
        } catch (err) { toastSiMuet(err) }
      },
    },
    {
      id: 'delete', label: 'Supprimer', icon: Trash2, destructive: true,
      onClick: async () => await confirmDelete({ title: 'Supprimer cette planification ?', description: `La planification « ${r.libelle} » sera supprimée.` }) && actionAvecToast(
        () => gedApi.deletePlanificationDocument(r.id), 'Planification supprimée.', load),
    },
  ])

  return (
    <>
      <ListShell
        className={CARTES_AU_DOIGT}
        title="Planifications de document"
        subtitle="Les échéances à suivre sur vos documents (par exemple « relancer dans 7 jours »)."
        actions={<Button onClick={() => setShowCreate(true)}><Plus /> Nouvelle planification</Button>}
        columns={columns} rows={planifications} loading={loading} error={error}
        rowActions={rowActions} searchable exportName="planifications-document"
        emptyTitle="Aucune planification" emptyDescription="Créez une échéance sur un document."
      />

      {showCreate && (
        <CreatePlanificationDialog
          documents={documents} users={users}
          onClose={() => setShowCreate(false)}
          onDone={() => { setShowCreate(false); load() }}
        />
      )}
    </>
  )
}

// ── Dialogue ──────────────────────────────────────────────────────────────

function CreatePlanificationDialog({ documents, users, onClose, onDone }) {
  const [documentId, setDocumentId] = useState('')
  const [libelle, setLibelle] = useState('')
  const [echeance, setEcheance] = useState('')
  const [assigneA, setAssigneA] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!documentId) { toast.error('Sélectionnez un document.'); return }
    if (!libelle.trim()) { toast.error('Libellé requis.'); return }
    if (!echeance) { toast.error('Échéance requise.'); return }
    setSaving(true)
    try {
      await gedApi.createPlanificationDocument({
        document: documentId, libelle: libelle.trim(), echeance,
        assigne_a: assigneA || undefined,
      })
      toast.success('Planification créée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouvelle planification" onClose={onClose} submit={submit} saving={saving}>
      <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} ariaLabel="Choisir un document" />
      <div>
        <Label>Libellé</Label>
        <Input aria-label="Libellé de la planification" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
      </div>
      <div>
        <Label>Échéance</Label>
        <Input aria-label="Échéance" type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
      </div>
      <div>
        <Label>Assigné à (optionnel)</Label>
        <Select value={assigneA} onValueChange={setAssigneA}>
          <SelectTrigger aria-label="Choisir un assigné"><SelectValue placeholder="Choisir un utilisateur…" /></SelectTrigger>
          <SelectContent>
            {users.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.username || u.email}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </DialogueFormulaire>
  )
}
