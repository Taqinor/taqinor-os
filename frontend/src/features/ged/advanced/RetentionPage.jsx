import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import {
  Plus, Trash2, Archive, Lock, Unlock, Link2, XCircle, ShieldAlert,
  CheckCircle2, PlayCircle, FileCheck2,
} from 'lucide-react'
import { ListShell, statusPill } from '../../../ui/module'
import {
  Button, Dialog, DialogHeader, DialogTitle, DialogFooter,
  Label, Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent,
  SelectItem, Checkbox, Tabs, TabsList, TabsTrigger, TabsContent,
  Card, Stat, StatusPill, MultiSelect, toast,
} from '../../../ui'
import { formatDateTime, formatNumber } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import { ActionEcheance, errMessage, formatOctets, toutesLesPages } from './shared.js'
import { ChampDocument, PiedFermer } from './ChampsGed.jsx'
import DialogueFormulaire from './DialogueFormulaire.jsx'
import DecisionDialogue from './DecisionDialogue.jsx'
import { useHasPermission, useHasRole } from '../../../hooks/useHasPermission'
import { toastSiMuet } from '../listesGed'
import { libelleAcces } from '../libellesDetails'
import { useDuree } from '../dureeLien'
import { ChoixDuree } from '../LienPublic'
import { useConfirmDialog } from '../../../ui/confirm'
import ContenuFenetre from '../ContenuFenetre'

/* ============================================================================
   UX46 — Rétention, archivage légal & partage.
   ----------------------------------------------------------------------------
   Onglets : Politiques (durées de conservation GED22), Échus (documents
   dépassés — consultatif), Archivages légaux (write-once GED23), Legal holds
   (gel anti-suppression GED24 — la levée peut renvoyer 403, surfacé en toast),
   Partages (liens publics tokenisés GED20 : expiry/quota/révocation),
   Dispositions (PACT134 — revue humaine avant destruction/archivage en fin de
   rétention XGED23 : demandeur → approbateur, certificat immuable à
   l'exécution, opération IRRÉVERSIBLE donc confirmation explicite), et
   Stockage (quota GED36 + journal d'accès GED35).
   ========================================================================== */

// PACT134 — statuts d'une demande de disposition (backend : en_attente/
// approuvee/rejetee/executee).
const StatutDisposition = statusPill({
  en_attente: { label: 'En attente', tone: 'warning' },
  approuvee: { label: 'Approuvée', tone: 'info' },
  rejetee: { label: 'Rejetée', tone: 'danger' },
  executee: { label: 'Exécutée', tone: 'success' },
})

const ACTION_DISPOSITION_LABELS = { detruire: 'Détruire', archiver: 'Archiver' }

export default function RetentionPage() {
  const { confirmDelete } = useConfirmDialog()
  const [politiques, setPolitiques] = useState([])
  const [echus, setEchus] = useState([])
  const [archivages, setArchivages] = useState([])
  const [holds, setHolds] = useState([])
  const [partages, setPartages] = useState([])
  const [journal, setJournal] = useState([])
  const [documents, setDocuments] = useState(null) // null : pas encore lus
  const [quota, setQuota] = useState(null)
  const [dispositions, setDispositions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [showPolitique, setShowPolitique] = useState(false)
  const [showPartage, setShowPartage] = useState(false)
  const [showHold, setShowHold] = useState(false)
  // ADRG85 — purge / legal holds : `ged_gouvernance` (repli hérité : palier sans rôle fin).
  const droitGouvernance = useHasPermission('ged_gouvernance')
  const palierEcriture = useHasRole(['admin', 'responsable'])
  const roleNom = useSelector((s) => s.auth.role_nom)
  const peutGouverner = droitGouvernance || (palierEcriture && !roleNom)
  const [showArchivage, setShowArchivage] = useState(false)
  const [showDisposition, setShowDisposition] = useState(false)
  const [decisionDisposition, setDecisionDisposition] = useState(null) // { demande, type:'approuver'|'rejeter' }
  const [executeDisposition, setExecuteDisposition] = useState(null)   // demande à exécuter (confirmation)
  const [certificatsFor, setCertificatsFor] = useState(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [p, e, a, h, pa, j, docs, q, disp] = await Promise.all([
        // ADOC31 — toutes les pages, jamais la seule première.
        toutesLesPages(gedApi.getPolitiquesRetention),
        gedApi.getDocumentsEchus(),
        toutesLesPages(gedApi.getArchivagesLegaux),
        toutesLesPages(gedApi.getLegalHolds),
        toutesLesPages(gedApi.getPartages),
        toutesLesPages(gedApi.getJournalAcces),
        toutesLesPages(gedApi.getDocumentsList),
        gedApi.getQuotaEtat(),
        toutesLesPages(gedApi.getDemandesDisposition),
      ])
      setPolitiques(p.data)
      setEchus(e.data)
      setArchivages(a.data)
      setHolds(h.data)
      setPartages(pa.data)
      setJournal(j.data)
      setDocuments(docs.data)
      setQuota(q.data)
      setDispositions(disp.data)
    } catch (err) {
      setError(errMessage(err, 'Impossible de charger la rétention.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load-on-mount loading state (D-ENF22)
    load()
  }, [])

  // ── Politiques ──────────────────────────────────────────────────────────
  const politiqueColumns = useMemo(() => [
    { id: 'nom', header: 'Politique', accessor: (r) => r.nom },
    { id: 'scope', header: 'Portée', accessor: (r) => r.cabinet_nom || r.folder_nom || r.type_document || 'Société', width: 160 },
    {
      id: 'duree', header: 'Conservation', width: 140,
      accessor: (r) => r.duree_conservation_jours,
      cell: (v) => `${formatNumber(v)} j`,
    },
    {
      id: 'action', header: 'À échéance', width: 130,
      accessor: (r) => r.action_echeance,
      cell: (v) => <ActionEcheance status={v} />,
    },
    {
      id: 'actif', header: 'État', width: 100,
      accessor: (r) => (r.actif ? 'actif' : 'inactif'),
      cell: (v) => <StatusPill status={v} tone={v === 'actif' ? 'success' : 'neutral'} label={v === 'actif' ? 'Actif' : 'Inactif'} />,
    },
  ], [])

  const politiqueActions = (r) => !peutGouverner ? [] : [ // ADRG135
    {
      id: 'delete', label: 'Supprimer', icon: Trash2, destructive: true,
      onClick: async () => {
        if (!await confirmDelete({ title: 'Supprimer cette politique ?', description: `La politique de rétention « ${r.nom} » sera supprimée.` })) return
        try { await gedApi.deletePolitiqueRetention(r.id); toast.success('Politique supprimée.'); load() }
        catch (err) { toastSiMuet(err) }
      },
    },
  ]

  const echusColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom },
    { id: 'politique', header: 'Politique', accessor: (r) => r.politique_nom, width: 180 },
    {
      id: 'depasses', header: 'Jours dépassés', width: 150,
      accessor: (r) => r.jours_depasses,
      cell: (v) => <span className="font-medium text-destructive">{formatNumber(v)} j</span>,
    },
    {
      id: 'action', header: 'Action prévue', width: 130,
      accessor: (r) => r.action_echeance,
      cell: (v) => <ActionEcheance status={v} />,
    },
  ], [])

  const archivageColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}` },
    { id: 'motif', header: 'Motif', accessor: (r) => r.motif || '—' },
    { id: 'par', header: 'Par', accessor: (r) => r.archive_par_nom || '—', width: 140 },
    {
      id: 'retain', header: 'Conservé jusqu\'au', width: 160,
      accessor: (r) => r.object_lock_retain_until || '—',
    },
    {
      id: 'le', header: 'Archivé le', width: 150,
      accessor: (r) => r.archive_le, cell: (v) => formatDateTime(v),
    },
  ], [])

  const holdColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}` },
    { id: 'motif', header: 'Motif', accessor: (r) => r.motif || '—' },
    {
      id: 'actif', header: 'État', width: 110,
      accessor: (r) => (r.actif ? 'actif' : 'leve'),
      cell: (v) => <StatusPill status={v} tone={v === 'actif' ? 'danger' : 'neutral'} label={v === 'actif' ? 'Actif' : 'Levé'} />,
    },
    { id: 'par', header: 'Posé par', accessor: (r) => r.place_par_nom || '—', width: 140 },
    {
      id: 'pose', header: 'Posé le', width: 150,
      accessor: (r) => r.date_pose, cell: (v) => formatDateTime(v),
    },
  ], [])

  const holdActions = (r) => (r.actif && peutGouverner ? [
    {
      id: 'lever', label: 'Lever le blocage', icon: Unlock,
      onClick: async () => {
        const nom = r.motif || r.document_nom || `#${r.document}`
        if (!await confirmDelete({ title: `Lever le blocage « ${nom} » ?`, description: 'Le document redevient supprimable.', confirmLabel: 'Lever le blocage' })) return
        try {
          const res = await gedApi.leverLegalHold(r.id)
          toast.success(`${res.data?.leves ?? 0} rétention(s) levée(s).`)
          load()
        } catch (err) {
          // GED24 — la levée peut être refusée (403) : surfacer proprement.
          toastSiMuet(err, 'Levée refusée pour ce document.')
        }
      },
    },
  ] : [])

  const partageColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}` },
    {
      id: 'lien', header: 'Lien public', accessor: (r) => r.public_url,
      // ADOC6 — le lien n'est servi qu'au créateur du partage et à l'admin.
      cell: (v) => (v
        ? <span className="break-all text-xs">{`${window.location.origin}${v}`}</span>
        : <span className="text-xs text-muted-foreground">Masqué</span>),
    },
    {
      id: 'expire', header: 'Expire', width: 150,
      accessor: (r) => r.expires_at, cell: (v) => (v ? formatDateTime(v) : 'Jamais'),
    },
    {
      id: 'quota', header: 'Téléch.', width: 120,
      accessor: (r) => r.telechargements,
      cell: (v, r) => `${formatNumber(v)}${r.quota_max ? ` / ${formatNumber(r.quota_max)}` : ''}`,
    },
    {
      id: 'etat', header: 'État', width: 120,
      accessor: (r) => (r.actif && r.is_accessible ? 'actif' : 'inactif'),
      cell: (v) => <StatusPill status={v} tone={v === 'actif' ? 'success' : 'neutral'} label={v === 'actif' ? 'Actif' : 'Inactif'} />,
    },
  ], [])

  const partageActions = (r) => (r.actif ? [
    {
      id: 'revoquer', label: 'Révoquer', icon: XCircle, destructive: true,
      onClick: async () => {
        if (!await confirmDelete({ title: `Révoquer le partage de « ${r.document_nom || `#${r.document}`} » ?`, description: 'Le lien public cessera de fonctionner.', confirmLabel: 'Révoquer' })) return
        try { await gedApi.revoquerPartage(r.id); toast.success('Partage révoqué.'); load() }
        catch (err) { toastSiMuet(err) }
      },
    },
  ] : [])

  const journalColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}` },
    { id: 'utilisateur', header: 'Utilisateur', accessor: (r) => r.utilisateur_nom || 'Public', width: 150 },
    { id: 'type', header: 'Type d\'accès', accessor: (r) => libelleAcces(r.type_acces), width: 180 },
    { id: 'ip', header: 'IP', accessor: (r) => r.adresse_ip || '—', width: 130 },
    {
      id: 'le', header: 'Le', width: 150,
      accessor: (r) => r.created_at, cell: (v) => formatDateTime(v),
    },
  ], [])

  // ── PACT134 — Dispositions (revue humaine avant destruction/archivage) ──
  const dispositionColumns = useMemo(() => [
    { id: 'libelle', header: 'Lot', accessor: (r) => r.libelle },
    {
      id: 'action', header: 'Action', width: 110,
      accessor: (r) => ACTION_DISPOSITION_LABELS[r.action] || r.action,
    },
    {
      id: 'documents', header: 'Documents', width: 100,
      accessor: (r) => r.documents?.length ?? 0,
    },
    {
      id: 'statut', header: 'Statut', width: 120,
      accessor: (r) => r.statut, cell: (v) => <StatutDisposition status={v} />,
    },
    { id: 'demandeur', header: 'Demandeur', accessor: (r) => r.demandeur_nom || '—', width: 140 },
    { id: 'approbateur', header: 'Approbateur', accessor: (r) => r.approbateur_nom || '—', width: 140 },
    {
      id: 'certificats', header: 'Certificats', width: 100,
      accessor: (r) => r.certificats?.length ?? 0,
    },
  ], [])

  const dispositionActions = (r) => {
    const acts = []
    if (r.statut === 'en_attente' && peutGouverner) {
      acts.push(
        { id: 'approuver', label: 'Approuver', icon: CheckCircle2, onClick: () => setDecisionDisposition({ demande: r, type: 'approuver' }) },
        { id: 'rejeter', label: 'Rejeter', icon: XCircle, destructive: true, onClick: () => setDecisionDisposition({ demande: r, type: 'rejeter' }) },
      )
    }
    if (r.statut === 'approuvee' && peutGouverner) {
      acts.push({ id: 'executer', label: 'Exécuter', icon: PlayCircle, destructive: true, onClick: () => setExecuteDisposition(r) })
    }
    if (r.certificats?.length > 0) {
      acts.push({ id: 'certificats', label: 'Voir les certificats', icon: FileCheck2, onClick: () => setCertificatsFor(r) })
    }
    return acts
  }

  return (
    <>
      <Tabs defaultValue="politiques">
        <TabsList className="flex-wrap">
          <TabsTrigger value="politiques">Politiques</TabsTrigger>
          <TabsTrigger value="echus">Échus</TabsTrigger>
          <TabsTrigger value="archivages">Archivages légaux</TabsTrigger>
          <TabsTrigger value="holds">Documents bloqués</TabsTrigger>
          <TabsTrigger value="partages">Partages</TabsTrigger>
          <TabsTrigger value="dispositions">Dispositions</TabsTrigger>
          <TabsTrigger value="stockage">Stockage</TabsTrigger>
        </TabsList>

        <TabsContent value="politiques">
          <ListShell
            title="Politiques de rétention"
            subtitle="Durée de conservation par classe de documents (consultatif — aucune suppression automatique)."
            actions={peutGouverner && <Button onClick={() => setShowPolitique(true)}><Plus /> Nouvelle politique</Button>}
            columns={politiqueColumns} rows={politiques} loading={loading} error={error}
            rowActions={politiqueActions} searchable exportName="politiques-retention"
            emptyTitle="Aucune politique" emptyDescription="Définissez une durée de conservation."
          />
        </TabsContent>

        <TabsContent value="echus">
          <ListShell
            title="Documents échus"
            subtitle="Documents ayant dépassé leur durée de conservation (purement consultatif)."
            columns={echusColumns} rows={echus} loading={loading} error={error}
            searchable exportName="documents-echus"
            emptyTitle="Aucun document échu" emptyDescription="Aucun document n'a dépassé sa politique."
          />
        </TabsContent>

        <TabsContent value="archivages">
          <ListShell
            title="Archivages légaux"
            subtitle="Documents figés à valeur probante (copies figées, non modifiables)."
            actions={<Button onClick={() => setShowArchivage(true)}><Archive /> Archiver un document</Button>}
            columns={archivageColumns} rows={archivages} loading={loading} error={error}
            searchable exportName="archivages-legaux"
            emptyTitle="Aucun archivage" emptyDescription="Archivez un document à valeur probante."
          />
        </TabsContent>

        <TabsContent value="holds">
          <ListShell
            title="Documents bloqués"
            subtitle="Blocage légal : un document bloqué ne peut pas être supprimé."
            actions={peutGouverner && <Button onClick={() => setShowHold(true)}><Lock /> Bloquer un document</Button>}
            columns={holdColumns} rows={holds} loading={loading} error={error}
            rowActions={holdActions} searchable exportName="documents-bloques"
            emptyTitle="Aucun document bloqué" emptyDescription="Bloquez un document pour empêcher sa suppression."
          />
        </TabsContent>

        <TabsContent value="partages">
          <ListShell
            title="Partages publics"
            subtitle="Liens de partage : date de fin, nombre de téléchargements, désactivation."
            actions={<Button onClick={() => setShowPartage(true)}><Link2 /> Nouveau partage</Button>}
            columns={partageColumns} rows={partages} loading={loading} error={error}
            rowActions={partageActions} searchable exportName="partages"
            emptyTitle="Aucun partage" emptyDescription="Créez un lien de partage public."
          />
        </TabsContent>

        <TabsContent value="dispositions">
          <ListShell
            title="Demandes de disposition"
            subtitle="Revue humaine avant destruction/archivage en fin de rétention (circuit demandeur → approbateur, certificat immuable à l'exécution)."
            actions={<Button onClick={() => setShowDisposition(true)}><Plus /> Nouvelle demande</Button>}
            columns={dispositionColumns} rows={dispositions} loading={loading} error={error}
            rowActions={dispositionActions} searchable exportName="demandes-disposition"
            emptyTitle="Aucune demande de disposition" emptyDescription="Proposez un lot de documents échus à destruction ou archivage."
          />
        </TabsContent>

        <TabsContent value="stockage">
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4 sm:p-5">
                <Stat label="Utilisé" value={quota ? formatOctets(quota.usage_octets) : '—'} icon={Archive} />
              </Card>
              <Card className="p-4 sm:p-5">
                <Stat label="Quota" value={quota ? (quota.illimite ? 'Illimité' : formatOctets(quota.quota_octets)) : '—'} />
              </Card>
              <Card className="p-4 sm:p-5">
                <Stat label="Restant" value={quota ? (quota.illimite ? 'Illimité' : formatOctets(quota.restant_octets)) : '—'} />
              </Card>
              <Card className="p-4 sm:p-5">
                <Stat
                  label="État"
                  value={quota?.depasse ? 'Dépassé' : 'OK'}
                  icon={quota?.depasse ? ShieldAlert : undefined}
                />
              </Card>
            </div>
            <ListShell
              title="Journal d'accès"
              subtitle="Audit des consultations / téléchargements (historique conservé tel quel)."
              columns={journalColumns} rows={journal} loading={loading} error={error}
              searchable exportName="journal-acces"
              emptyTitle="Aucun accès journalisé" emptyDescription="Les accès aux documents apparaîtront ici."
            />
          </div>
        </TabsContent>
      </Tabs>

      {showPolitique && (
        <PolitiqueDialog onClose={() => setShowPolitique(false)} onDone={() => { setShowPolitique(false); load() }} />
      )}
      {showArchivage && (
        <ArchivageDialog documents={documents} onClose={() => setShowArchivage(false)} onDone={() => { setShowArchivage(false); load() }} />
      )}
      {showHold && (
        <HoldDialog documents={documents} onClose={() => setShowHold(false)} onDone={() => { setShowHold(false); load() }} />
      )}
      {showPartage && (
        <PartageDialog documents={documents} onClose={() => setShowPartage(false)} onDone={() => { setShowPartage(false); load() }} />
      )}
      {showDisposition && (
        <DispositionDialog echus={echus} onClose={() => setShowDisposition(false)} onDone={() => { setShowDisposition(false); load() }} />
      )}
      {decisionDisposition && (
        <DecisionDispositionDialog
          decision={decisionDisposition}
          onClose={() => setDecisionDisposition(null)}
          onDone={() => { setDecisionDisposition(null); load() }}
        />
      )}
      {executeDisposition && (
        <ExecuterDispositionDialog
          demande={executeDisposition}
          onClose={() => setExecuteDisposition(null)}
          onDone={() => { setExecuteDisposition(null); load() }}
        />
      )}
      {certificatsFor && (
        <CertificatsDialog demande={certificatsFor} onClose={() => setCertificatsFor(null)} />
      )}
    </>
  )
}

// ── Dialogues ─────────────────────────────────────────────────────────────

function PolitiqueDialog({ onClose, onDone }) {
  const [nom, setNom] = useState('')
  const [duree, setDuree] = useState('365')
  const [action, setAction] = useState('signaler')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!nom.trim()) { toast.error('Nom requis.'); return }
    const jours = Number(duree)
    if (!Number.isFinite(jours) || jours <= 0) { toast.error('Durée strictement positive requise.'); return }
    setSaving(true)
    try {
      await gedApi.createPolitiqueRetention({
        nom: nom.trim(), duree_conservation_jours: jours, action_echeance: action,
      })
      toast.success('Politique créée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouvelle politique de rétention" onClose={onClose} submit={submit} saving={saving}>
      <div>
        <Label>Nom</Label>
        <Input value={nom} onChange={(e) => setNom(e.target.value)} />
      </div>
      <div>
        <Label>Durée de conservation (jours)</Label>
        <Input type="number" min="1" step="1" value={duree} onChange={(e) => setDuree(e.target.value)} />
      </div>
      <div>
        <Label>Action à l'échéance</Label>
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="signaler">Signaler</SelectItem>
            <SelectItem value="archiver">Archiver</SelectItem>
            <SelectItem value="supprimer">Supprimer</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </DialogueFormulaire>
  )
}

function ArchivageDialog({ documents, onClose, onDone }) {
  const [documentId, setDocumentId] = useState('')
  const [motif, setMotif] = useState('')
  const [retain, setRetain] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!documentId) { toast.error('Sélectionnez un document.'); return }
    setSaving(true)
    try {
      await gedApi.createArchivageLegal({
        document: documentId, motif, retain_until: retain || undefined,
      })
      toast.success('Document archivé légalement.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Archiver légalement" onClose={onClose} submit={submit} saving={saving} libelle="Archiver" libelleEnCours="Archivage…">
      <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} />
      <div>
        <Label>Motif (optionnel)</Label>
        <Textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} />
      </div>
      <div>
        <Label>Conserver jusqu'au (optionnel)</Label>
        <Input type="date" value={retain} onChange={(e) => setRetain(e.target.value)} />
      </div>
    </DialogueFormulaire>
  )
}

function HoldDialog({ documents, onClose, onDone }) {
  const [documentId, setDocumentId] = useState('')
  const [motif, setMotif] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!documentId) { toast.error('Sélectionnez un document.'); return }
    setSaving(true)
    try {
      await gedApi.createLegalHold({ document: Number(documentId), motif })
      toast.success('Document bloqué : il ne peut plus être supprimé.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Bloquer un document" onClose={onClose} submit={submit} saving={saving} libelle="Bloquer" libelleEnCours="Blocage…">
      <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} />
      <div>
        <Label>Motif (optionnel)</Label>
        <Textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} />
      </div>
    </DialogueFormulaire>
  )
}

function PartageDialog({ documents, onClose, onDone }) {
  const [documentId, setDocumentId] = useState('')
  const duree = useDuree()
  const [quota, setQuota] = useState('')
  const [password, setPassword] = useState('')
  const [watermark, setWatermark] = useState(false)
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!documentId) { toast.error('Sélectionnez un document.'); return }
    if (!duree.fin) { toast.error('Choisissez un jour à venir.'); return }
    setSaving(true)
    try {
      await gedApi.createPartage({
        document: documentId,
        expires_at: duree.fin.toISOString(),
        quota_max: quota ? Number(quota) : undefined,
        password: password || undefined,
        watermark,
      })
      toast.success('Lien de partage créé.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouveau partage public" onClose={onClose} submit={submit} saving={saving} libelle="Créer le lien">
      <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} />
      <ChoixDuree duree={duree} />
      <div>
        <Label>Quota de téléchargements (optionnel)</Label>
        <Input type="number" min="1" step="1" value={quota} onChange={(e) => setQuota(e.target.value)} />
      </div>
      <div>
        <Label>Mot de passe (optionnel)</Label>
        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={watermark} onCheckedChange={setWatermark} />
        Filigraner le document servi
      </label>
    </DialogueFormulaire>
  )
}

// ── PACT134 — Dispositions (revue humaine avant destruction/archivage) ─────

function DispositionDialog({ echus, onClose, onDone }) {
  const [libelle, setLibelle] = useState('')
  const [action, setAction] = useState('detruire')
  const [documentIds, setDocumentIds] = useState([])
  const [saving, setSaving] = useState(false)

  const options = useMemo(() => echus.map((e) => ({
    value: String(e.document), label: e.document_nom || `#${e.document}`,
  })), [echus])

  const submit = async () => {
    if (!libelle.trim()) { toast.error('Libellé requis.'); return }
    if (documentIds.length === 0) { toast.error('Sélectionnez au moins un document échu.'); return }
    setSaving(true)
    try {
      await gedApi.createDemandeDisposition({
        libelle: libelle.trim(), action, documents: documentIds.map(Number),
      })
      toast.success('Demande de disposition créée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouvelle demande de disposition" onClose={onClose} submit={submit} saving={saving} libelle="Proposer">
      <div>
        <Label>Libellé</Label>
        <Input aria-label="Libellé du lot" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
      </div>
      <div>
        <Label>Action</Label>
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="detruire">Détruire</SelectItem>
            <SelectItem value="archiver">Archiver</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label htmlFor="disposition-documents">Documents échus concernés</Label>
        <MultiSelect
          id="disposition-documents"
          options={options}
          value={documentIds}
          onChange={setDocumentIds}
          placeholder="Choisir des documents échus…"
          emptyText="Aucun document échu : rien à proposer."
        />
      </div>
    </DialogueFormulaire>
  )
}

function DecisionDispositionDialog({ decision, onClose, onDone }) {
  return (
    <DecisionDialogue
      decision={decision} onClose={onClose} onDone={onDone} objet="la disposition"
      appels={{
        approuver: (id, corps) => gedApi.approuverDisposition(id, corps),
        rejeter: (id, corps) => gedApi.rejeterDisposition(id, corps),
      }}
    >
      Lot : <strong>{decision.demande.libelle}</strong> ({decision.demande.documents?.length ?? 0} document(s))
    </DecisionDialogue>
  )
}

function ExecuterDispositionDialog({ demande, onClose, onDone }) {
  const [saving, setSaving] = useState(false)

  const confirmer = async () => {
    setSaving(true)
    try {
      await gedApi.executerDisposition(demande.id)
      toast.success('Disposition exécutée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Exécuter la disposition ?</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">
          « {demande.libelle} » — {demande.documents?.length ?? 0} document(s)
          {demande.action === 'detruire' ? ' seront détruits' : ' seront archivés'}. Un certificat
          immuable sera émis par document réellement traité. <strong>Cette opération est
          irréversible.</strong>
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button variant="destructive" onClick={confirmer} disabled={saving}>
            {saving ? 'Exécution…' : 'Exécuter définitivement'}
          </Button>
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}

function CertificatsDialog({ demande, onClose }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Certificats — {demande.libelle}</DialogTitle></DialogHeader>
        <ul className="flex flex-col gap-2">
          {(demande.certificats || []).map((c) => (
            <li key={c.id} className="text-sm">
              <span className="font-medium">{c.document_nom}</span>
              {' — '}{c.politique_appliquee || 'sans politique'}
              {' — '}
              <span className="text-muted-foreground">détruit le {formatDateTime(c.detruit_le)}</span>
              {c.detruit_par_nom && <span className="text-muted-foreground"> par {c.detruit_par_nom}</span>}
            </li>
          ))}
        </ul>
        <PiedFermer onClose={onClose} />
      </ContenuFenetre>
    </Dialog>
  )
}
