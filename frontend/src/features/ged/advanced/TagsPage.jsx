import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Tag as TagIcon, Link2, Unlink } from 'lucide-react'
import { ListShell } from '../../../ui/module'
import {
  Button, Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  Label, Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent,
  SelectItem, Tag, Tabs, TabsList, TabsTrigger, TabsContent, toast,
} from '../../../ui'
import { formatDateTime } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import { errMessage, CIBLES_LIEN, toutesLesPages } from './shared.js'
import { ChampDocument } from './ChampsGed.jsx'
import DialogueFormulaire from './DialogueFormulaire.jsx'
import { toastSiMuet } from '../listesGed'
import { ChoixDeFiche } from '../LierDialog'
import { useConfirmDialog } from '../../../ui/confirm'
import ContenuFenetre from '../ContenuFenetre'
import { CARTES_AU_DOIGT } from '../../../components/annonceAnnulable'

/* ============================================================================
   UX47 — Tags & liens transverses.
   ----------------------------------------------------------------------------
   Onglets : Taxonomie (tags hiérarchiques GED9 + affectation à un document) et
   Liens (liens polymorphes document↔lead/client/devis/facture/chantier/ticket
   GED6, montrés des deux côtés via `target_model`/`target_label`). Données via
   gedApi (useState/useEffect).
   ========================================================================== */

function unpage(data) {
  if (Array.isArray(data)) return data
  return data?.results ?? []
}

// Deux noms sont les mêmes sans tenir compte des majuscules ni des accents.
const nomCompare = (nom) => nom.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

export default function TagsPage() {
  const { confirmDelete } = useConfirmDialog()
  const [tags, setTags] = useState([])
  const [assignments, setAssignments] = useState([])
  const [liens, setLiens] = useState([])
  const [documents, setDocuments] = useState(null) // null : pas encore lus
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [showTag, setShowTag] = useState(false)
  const [showAssign, setShowAssign] = useState(false)
  const [showLien, setShowLien] = useState(false)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [t, a, l, docs] = await Promise.all([
        // ADOC31 — toutes les pages, jamais la seule première.
        toutesLesPages(gedApi.getTags),
        toutesLesPages(gedApi.getTagAssignments),
        toutesLesPages(gedApi.getLiens),
        toutesLesPages(gedApi.getDocumentsList),
      ])
      setTags(unpage(t.data))
      setAssignments(unpage(a.data))
      setLiens(unpage(l.data))
      setDocuments(unpage(docs.data))
    } catch (err) {
      setError(errMessage(err, 'Impossible de charger les tags.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load-on-mount loading state (D-ENF22)
    load()
  }, [])

  // ── Tags ─────────────────────────────────────────────────────────────────
  const tagColumns = useMemo(() => [
    {
      id: 'nom', header: 'Étiquette', accessor: (r) => r.nom,
      cell: (v, r) => <Tag style={r.couleur ? { borderColor: r.couleur } : undefined}>{v}</Tag>,
    },
    { id: 'chemin', header: 'Emplacement', accessor: (r) => r.chemin || r.nom },
    { id: 'parent', header: 'Rangé sous', accessor: (r) => r.parent_nom || '—', width: 150 },
    {
      id: 'count', header: 'Documents', width: 120,
      accessor: (r) => r.document_count ?? 0,
    },
  ], [])

  const tagActions = (r) => [
    {
      id: 'delete', label: 'Supprimer', icon: Trash2, destructive: true,
      onClick: async () => {
        if (!await confirmDelete({ title: 'Supprimer cette étiquette ?', description: `L’étiquette « ${r.nom} » sera retirée de tous ses documents.` })) return
        try { await gedApi.deleteTag(r.id); toast.success('Étiquette supprimée.'); load() }
        catch (err) { toastSiMuet(err) }
      },
    },
  ]

  const assignColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}` },
    {
      id: 'tag', header: 'Étiquette', accessor: (r) => r.tag_nom,
      cell: (v) => <Tag>{v}</Tag>,
    },
    {
      id: 'created_at', header: 'Affecté le', width: 150,
      accessor: (r) => r.created_at, cell: (v) => formatDateTime(v),
    },
  ], [])

  const assignActions = (r) => [
    {
      id: 'detacher', label: 'Détacher', icon: Unlink, destructive: true,
      onClick: async () => {
        if (!await confirmDelete({ title: 'Détacher cette étiquette ?', confirmLabel: 'Détacher', description: `L’étiquette « ${r.tag_nom} » sera détachée de « ${r.document_nom || `#${r.document}`} ».` })) return
        try { await gedApi.deleteTagAssignment(r.id); toast.success('Étiquette détachée.'); load() }
        catch (err) { toastSiMuet(err) }
      },
    },
  ]

  // ── Liens polymorphes ─────────────────────────────────────────────────────
  const lienColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}` },
    {
      id: 'cible', header: 'Fiche liée',
      accessor: (r) => `${cibleLabel(r.target_model)} — ${r.target_label || `#${r.target_id}`}`,
    },
    { id: 'type', header: 'Type', accessor: (r) => cibleLabel(r.target_model), width: 160 },
    {
      id: 'created_at', header: 'Lié le', width: 150,
      accessor: (r) => r.created_at, cell: (v) => formatDateTime(v),
    },
  ], [])

  const lienActions = (r) => [
    {
      id: 'delier', label: 'Délier', icon: Unlink, destructive: true,
      onClick: async () => {
        if (!await confirmDelete({ title: 'Délier ce document ?', confirmLabel: 'Délier', description: `Le lien entre « ${r.document_nom || `#${r.document}`} » et ${r.target_label || `#${r.target_id}`} sera supprimé.` })) return
        try { await gedApi.deleteLien(r.id); toast.success('Lien supprimé.'); load() }
        catch (err) { toastSiMuet(err) }
      },
    },
  ]

  return (
    <>
      <Tabs defaultValue="taxonomie">
        <TabsList className="flex-wrap">
          <TabsTrigger value="taxonomie">Étiquettes</TabsTrigger>
          <TabsTrigger value="affectations">Affectations</TabsTrigger>
          <TabsTrigger value="liens">Liens transverses</TabsTrigger>
        </TabsList>

        <TabsContent value="taxonomie">
          <ListShell
            className={CARTES_AU_DOIGT}
            title="Étiquettes"
            subtitle="Vos étiquettes et leur couleur ; une étiquette peut être rangée sous une autre."
            actions={<Button onClick={() => setShowTag(true)}><Plus /> Nouvelle étiquette</Button>}
            columns={tagColumns} rows={tags} loading={loading} error={error}
            rowActions={tagActions} searchable exportName="etiquettes"
            emptyTitle="Aucune étiquette" emptyDescription="Créez votre première étiquette."
          />
        </TabsContent>

        <TabsContent value="affectations">
          <ListShell
            className={CARTES_AU_DOIGT}
            title="Documents et leurs étiquettes"
            subtitle="Les étiquettes posées sur vos documents."
            actions={<Button onClick={() => setShowAssign(true)}><TagIcon /> Poser une étiquette</Button>}
            columns={assignColumns} rows={assignments} loading={loading} error={error}
            rowActions={assignActions} searchable exportName="etiquettes-posees"
            emptyTitle="Aucune étiquette posée" emptyDescription="Posez une étiquette sur un document."
          />
        </TabsContent>

        <TabsContent value="liens">
          <ListShell
            className={CARTES_AU_DOIGT}
            title="Liens transverses"
            subtitle="Rattachement d'un document à un lead, client, devis, facture, chantier ou ticket SAV."
            actions={<Button onClick={() => setShowLien(true)}><Link2 /> Nouveau lien</Button>}
            columns={lienColumns} rows={liens} loading={loading} error={error}
            rowActions={lienActions} searchable exportName="liens"
            emptyTitle="Aucun lien" emptyDescription="Rattachez un document à une fiche."
          />
        </TabsContent>
      </Tabs>

      {showTag && (
        <TagDialog tags={tags} onClose={() => setShowTag(false)} onDone={() => { setShowTag(false); load() }} />
      )}
      {showAssign && (
        <AssignDialog documents={documents} tags={tags} onClose={() => setShowAssign(false)} onDone={() => { setShowAssign(false); load() }} />
      )}
      {showLien && (
        <LienDialog documents={documents} onClose={() => setShowLien(false)} onDone={() => { setShowLien(false); load() }} />
      )}
    </>
  )
}

function cibleLabel(model) {
  return CIBLES_LIEN.find((c) => c.value === model)?.label || model || '—'
}

// ── Dialogues ─────────────────────────────────────────────────────────────

function TagDialog({ tags, onClose, onDone }) {
  const [nom, setNom] = useState('')
  const [parent, setParent] = useState('')
  const [couleur, setCouleur] = useState('#2563eb')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  // Un nom ne sert qu'une fois au même niveau ; sous un autre tag, il reste permis.
  const dejaPris = tags.some((t) => nomCompare(t.nom) === nomCompare(nom) && String(t.parent ?? '') === parent)

  const submit = async () => {
    if (!nom.trim()) { toast.error('Nom requis.'); return }
    if (dejaPris) { toast.error('Une étiquette porte déjà ce nom.'); return }
    setSaving(true)
    try {
      await gedApi.createTag({
        nom: nom.trim(),
        parent: parent ? Number(parent) : null,
        couleur,
        description,
      })
      toast.success('Étiquette créée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouvelle étiquette" onClose={onClose} submit={submit} saving={saving}>
      <div>
        <Label>Nom</Label>
        <Input aria-label="Nom de l’étiquette" aria-invalid={dejaPris} value={nom} onChange={(e) => setNom(e.target.value)} />
        {dejaPris && <p role="alert" className="mt-1 text-sm text-destructive">Une étiquette porte déjà ce nom.</p>}
      </div>
      <div>
        <Label>Rangé sous (facultatif)</Label>
        <Select value={parent} onValueChange={setParent}>
          <SelectTrigger><SelectValue placeholder="Aucun (premier niveau)" /></SelectTrigger>
          <SelectContent>
            {tags.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.chemin || t.nom}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Couleur</Label>
        <Input type="color" value={couleur} onChange={(e) => setCouleur(e.target.value)} className="h-10 w-20" />
      </div>
      <div>
        <Label>Description (facultatif)</Label>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
      </div>
    </DialogueFormulaire>
  )
}

function AssignDialog({ documents, tags, onClose, onDone }) {
  const [documentId, setDocumentId] = useState('')
  const [tagId, setTagId] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!documentId || !tagId) { toast.error('Choisissez le document et l’étiquette.'); return }
    setSaving(true)
    try {
      await gedApi.createTagAssignment({ document: documentId, tag: tagId })
      toast.success('Étiquette posée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Poser une étiquette" onClose={onClose} submit={submit} saving={saving} libelle="Poser" libelleEnCours="Enregistrement…">
      <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} />
      <div>
        <Label>Étiquette</Label>
        <Select value={tagId} onValueChange={setTagId}>
          <SelectTrigger><SelectValue placeholder="Choisir une étiquette…" /></SelectTrigger>
          <SelectContent>
            {tags.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.chemin || t.nom}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </DialogueFormulaire>
  )
}

function LienDialog({ documents, onClose, onDone }) {
  const [documentId, setDocumentId] = useState('')
  const [saving, setSaving] = useState(false)

  // DT-37 — la fiche se choisit par son nom, jamais par un numéro interne.
  const lier = async (model, fiche) => {
    setSaving(true)
    try {
      await gedApi.createLien({ document: documentId, model, id: fiche.id })
      toast.success(`Document lié à ${fiche.label}.`)
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <ContenuFenetre>
        <DialogHeader>
          <DialogTitle>Lier un document à une fiche</DialogTitle>
          <DialogDescription>Le document reste à sa place dans la bibliothèque.</DialogDescription>
        </DialogHeader>
        <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} />
        {documentId && <ChoixDeFiche occupe={saving} onChoisir={lier} />}
      </ContenuFenetre>
    </Dialog>
  )
}
