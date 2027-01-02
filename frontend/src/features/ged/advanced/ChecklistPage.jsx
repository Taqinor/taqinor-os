import { useEffect, useMemo, useState } from 'react'
import {
  Plus, Trash2, Bell, CheckCircle2, Stamp, ClipboardList, Loader2, Download,
} from 'lucide-react'
import { ListShell } from '../../../ui/module'
import {
  Button, Dialog, DialogHeader, DialogTitle, DialogFooter,
  Label, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Checkbox, Tabs, TabsList, TabsTrigger, TabsContent, Badge, EmptyState,
  Spinner, StatusPill, toast,
} from '../../../ui'
import { formatDateTime, formatNumber, todayLocalIso } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import { downloadBlobInGesture, filenameFromResponse } from '../../../utils/downloadBlob'
import { errMessage, toutesLesPages } from './shared.js'
import { ChampDocument, ChampDescription, ChampCabinet } from './ChampsGed.jsx'
import DialogueFormulaire from './DialogueFormulaire.jsx'
import { toastSiMuet } from '../listesGed'
import { useConfirmDialog } from '../../../ui/confirm'
import useDroitMetier from '../../sav/useDroitMetier'
import ContenuFenetre from '../ContenuFenetre'

/* ============================================================================
   WIR164 — GED avancée, groupe (a) : checklist de pièces (XGED8), validation
   OCR (XGED13) et tampons société (XGED16). Ces trois blocs étaient montés
   côté backend SANS AUCUN ÉCRAN (les tampons société n'avaient même pas de
   chemin d'écriture — voir apps/ged/views.py TamponSocieteViewSet, WIR164).
   ----------------------------------------------------------------------------
   PÉRIMÈTRE (à confirmer par le fondateur) : le groupe (b) — regles-dossier,
   regles-approbation, regles-acl-metadonnee, demandes-disposition, lots-envoi,
   planifications — reste NON construit ici (moteurs de règles/destruction/
   diffusion en masse, plus complexes/à risque). Backends déjà exposés
   (`/api/django/ged/{regles-dossier,regles-approbation,regles-acl-metadonnee,
   demandes-disposition,lots-envoi,planifications}/`) mais aucun écran —
   documenté ici comme NON PRIORITAIRE en attendant l'arbitrage fondateur,
   plutôt que deviné.
   ========================================================================== */

// Demande sans compte à prévenir : à la place de « Relancer », de quoi écrire soi-même.
function RelanceManuelle({ demande }) {
  const email = demande.destinataire_email
  return (
    <span className="flex flex-col">
      <span>À relancer vous-même</span>
      {email && (
        <a className="text-primary underline" onClick={(e) => e.stopPropagation()}
          href={`mailto:${email}?subject=${encodeURIComponent(`Pièce demandée : ${demande.libelle}`)}`}>
          {email}
        </a>
      )}
    </span>
  )
}

export default function ChecklistPage() {
  const { confirmDelete } = useConfirmDialog()
  const [folders, setFolders] = useState([])
  const [cabinets, setCabinets] = useState([])
  const [folderId, setFolderId] = useState('')
  const [checklist, setChecklist] = useState(null)
  const [exigences, setExigences] = useState([])
  const [demandes, setDemandes] = useState([])
  const [ocrEnAttente, setOcrEnAttente] = useState([])
  const [tampons, setTampons] = useState([])
  const [stampsDisponibles, setStampsDisponibles] = useState([])
  const [documents, setDocuments] = useState(null) // null : pas encore lus
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [showExigence, setShowExigence] = useState(false)
  const [showDemande, setShowDemande] = useState(false)
  const [showTampon, setShowTampon] = useState(false)
  // ADRG80 — créer/supprimer un tampon de société exige `ged_gouvernance`.
  const peutGouverner = useDroitMetier('ged_gouvernance')
  const [showApposer, setShowApposer] = useState(false)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [f, c, ex, de, ocr, ta, sd, docs] = await Promise.all([
        // ADOC31 — toutes les pages, jamais la seule première.
        toutesLesPages(gedApi.getDossiers),
        toutesLesPages(gedApi.getCabinets),
        toutesLesPages(gedApi.getExigences),
        toutesLesPages(gedApi.getDemandesDocument),
        toutesLesPages(gedApi.getValidationsOcr, { en_attente: 1 }),
        toutesLesPages(gedApi.getTamponsSociete),
        gedApi.getStampsDisponibles(),
        toutesLesPages(gedApi.getDocumentsList),
      ])
      setFolders(f.data)
      setCabinets(c.data)
      setExigences(ex.data)
      setDemandes(de.data)
      setOcrEnAttente(ocr.data)
      setTampons(ta.data)
      setStampsDisponibles(sd.data ?? [])
      setDocuments(docs.data)
    } catch (err) {
      setError(errMessage(err, 'Impossible de charger la GED avancée.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load-on-mount (D-ENF22)
    load()
  }, [])

  useEffect(() => {
    // Différé d'un microtask : un setState synchrone dans le corps d'un effet
    // déclenche un rendu en cascade (react-hooks/set-state-in-effect).
    if (!folderId) { Promise.resolve().then(() => setChecklist(null)); return }
    gedApi.getChecklist(folderId)
      .then((r) => setChecklist(r.data))
      .catch(() => setChecklist([]))
  }, [folderId])

  // ── Checklist (dossier sélectionné) ─────────────────────────────────────
  const folderLabel = (f) => `${f.cabinet_nom ? `${f.cabinet_nom} / ` : ''}${f.nom}`

  // ── Exigences (modèles de pièces requises) ──────────────────────────────
  const exigenceColumns = useMemo(() => [
    { id: 'libelle', header: 'Pièce', accessor: (r) => r.libelle },
    {
      id: 'scope', header: 'Portée', width: 180,
      accessor: (r) => r.folder_nom || (r.cabinet ? 'Toute l’armoire' : '—'),
    },
    {
      id: 'obligatoire', header: 'Obligatoire', width: 120,
      accessor: (r) => (r.obligatoire ? 'oui' : 'non'),
      cell: (v) => <StatusPill status={v} tone={v === 'oui' ? 'warning' : 'neutral'} label={v === 'oui' ? 'Obligatoire' : 'Facultative'} />,
    },
  ], [])
  const exigenceActions = (r) => [
    {
      id: 'delete', label: 'Supprimer', icon: Trash2, destructive: true,
      onClick: async () => {
        if (!await confirmDelete({ title: 'Supprimer cette exigence ?', description: `La pièce exigée « ${r.libelle} » sera supprimée.` })) return
        try { await gedApi.deleteExigence(r.id); toast.success('Exigence supprimée.'); load() }
        catch (err) { toastSiMuet(err) }
      },
    },
  ]

  // ── Demandes de pièces ───────────────────────────────────────────────────
  const demandeColumns = useMemo(() => [
    { id: 'libelle', header: 'Pièce demandée', accessor: (r) => r.libelle },
    { id: 'folder', header: 'Dossier', accessor: (r) => r.folder_nom, width: 160 },
    {
      id: 'destinataire', header: 'Destinataire', width: 180,
      accessor: (r) => r.utilisateur_nom || r.destinataire_nom || r.destinataire_email || '—',
    },
    {
      id: 'statut', header: 'Statut', width: 130,
      accessor: (r) => r.statut,
      cell: (v) => (
        <StatusPill status={v} tone={v === 'soldee' ? 'success' : v === 'annulee' ? 'neutral' : 'warning'}
          label={v === 'soldee' ? 'Soldée' : v === 'annulee' ? 'Annulée' : 'En attente'} />
      ),
    },
    {
      // Pas d'`align: 'right'` : la carte de téléphone afficherait le nombre sans son libellé.
      id: 'relances', header: 'Relances', width: 220,
      accessor: (r) => r.nombre_relances,
      cell: (v, r) => (r.statut === 'en_attente' && !r.relance_possible
        ? <RelanceManuelle demande={r} /> : v),
    },
  ], [])
  // Le serveur ne compte une relance que s'il a prévenu quelqu'un.
  const relancer = async (r) => {
    try {
      const res = await gedApi.relancerDemandeDocument(r.id)
      if (res?.data?.nombre_relances > r.nombre_relances) toast.success('Relance envoyée.')
      else toast.error('Personne n’a été prévenu : relancez cette personne vous-même.')
      load()
    } catch (err) { toastSiMuet(err) }
  }
  const demandeActions = (r) => (r.statut === 'en_attente' && r.relance_possible ? [
    {
      id: 'relancer', label: 'Relancer', icon: Bell,
      onClick: () => relancer(r),
    },
  ] : [])

  // ── Validation OCR ───────────────────────────────────────────────────────
  const ocrColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom },
    {
      id: 'score', header: 'Confiance', width: 120,
      accessor: (r) => r.score_confiance,
      cell: (v) => `${formatNumber(Math.round((v ?? 0) * 100))} %`,
    },
    {
      id: 'le', header: 'Extrait le', width: 160,
      accessor: (r) => r.created_at, cell: (v) => formatDateTime(v),
    },
  ], [])
  const ocrActions = (r) => [
    {
      id: 'valider', label: 'Valider', icon: CheckCircle2,
      onClick: async () => {
        try { await gedApi.validerOcr(r.id); toast.success('Extraction validée.'); load() }
        catch (err) { toastSiMuet(err) }
      },
    },
  ]

  // ── Tampons société ──────────────────────────────────────────────────────
  const tamponColumns = useMemo(() => [
    { id: 'libelle', header: 'Tampon', accessor: (r) => r.libelle },
    {
      id: 'cree', header: 'Créé le', width: 160,
      accessor: (r) => r.created_at, cell: (v) => formatDateTime(v),
    },
  ], [])
  const tamponActions = (r) => [
    {
      id: 'delete', label: 'Supprimer', icon: Trash2, destructive: true,
      onClick: async () => {
        if (!await confirmDelete({ title: 'Supprimer ce tampon ?', description: `Le tampon « ${r.libelle} » sera supprimé.` })) return
        try { await gedApi.deleteTamponSociete(r.id); toast.success('Tampon supprimé.'); load() }
        catch (err) { toastSiMuet(err) }
      },
    },
  ]

  return (
    <>
      <Tabs defaultValue="checklist">
        <TabsList className="flex-wrap">
          <TabsTrigger value="checklist"><ClipboardList size={14} /> Pièces attendues</TabsTrigger>
          <TabsTrigger value="exigences">Exigences</TabsTrigger>
          <TabsTrigger value="demandes">Demandes de pièces</TabsTrigger>
          <TabsTrigger value="ocr">Validation OCR</TabsTrigger>
          <TabsTrigger value="tampons"><Stamp size={14} /> Tampons</TabsTrigger>
        </TabsList>

        <TabsContent value="checklist">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Label>Dossier</Label>
                <Select value={folderId} onValueChange={setFolderId}>
                  <SelectTrigger aria-label="Choisir un dossier" className="w-72">
                    <SelectValue placeholder="Choisir un dossier…" />
                  </SelectTrigger>
                  <SelectContent>
                    {folders.map((f) => (
                      <SelectItem key={f.id} value={String(f.id)}>{folderLabel(f)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {!folderId ? (
              <EmptyState title="Choisissez un dossier" description="Ses pièces attendues et celles déjà reçues s’affichent ici." className="py-8" />
            ) : checklist === null ? <Spinner /> : checklist.length === 0 ? (
              <EmptyState title="Aucune exigence" description="Aucune pièce requise n'est définie pour ce dossier ou son armoire." className="py-8" />
            ) : (
              <ul className="flex flex-col gap-1.5" data-testid="ged-checklist">
                {checklist.map((item) => (
                  <li key={item.exigence.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
                    <span className="flex items-center gap-2">
                      <span className="font-medium">{item.exigence.libelle}</span>
                      {item.exigence.obligatoire && <Badge tone="warning">Obligatoire</Badge>}
                    </span>
                    <StatusPill status={item.statut} tone={item.statut === 'present' ? 'success' : 'danger'}
                      label={item.statut === 'present' ? 'Présente' : 'Manquante'} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="exigences">
          <ListShell
            title="Exigences de dossier"
            subtitle="Modèles de pièces requises — pour toute une armoire ou pour un dossier précis."
            actions={<Button onClick={() => setShowExigence(true)}><Plus /> Nouvelle exigence</Button>}
            columns={exigenceColumns} rows={exigences} loading={loading} error={error}
            rowActions={exigenceActions} searchable exportName="exigences-dossier"
            emptyTitle="Aucune exigence" emptyDescription="Définissez une pièce requise."
          />
        </TabsContent>

        <TabsContent value="demandes">
          <ListShell
            title="Demandes de pièces"
            subtitle="La pièce reste signalée comme manquante dans le dossier jusqu'à son dépôt."
            actions={<Button onClick={() => setShowDemande(true)}><Plus /> Nouvelle demande</Button>}
            columns={demandeColumns} rows={demandes} loading={loading} error={error}
            rowActions={demandeActions} searchable exportName="demandes-document"
            emptyTitle="Aucune demande" emptyDescription="Demandez une pièce à une personne de la société ou à un contact externe."
          />
        </TabsContent>

        <TabsContent value="ocr">
          <ListShell
            title="Validation OCR"
            subtitle="Extractions automatiques en attente de validation (score de confiance)."
            columns={ocrColumns} rows={ocrEnAttente} loading={loading} error={error}
            rowActions={ocrActions} searchable exportName="validations-ocr"
            emptyTitle="Aucune extraction en attente" emptyDescription="Les extractions OCR à valider apparaîtront ici."
          />
        </TabsContent>

        <TabsContent value="tampons">
          <ListShell
            title="Tampons de la société"
            subtitle="En plus des 3 tampons système (Payé, Validé, Confidentiel), toujours disponibles."
            actions={(
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setShowApposer(true)}>
                  <Stamp /> Apposer un tampon
                </Button>
                {peutGouverner && <Button onClick={() => setShowTampon(true)}><Plus /> Nouveau tampon</Button>}
              </div>
            )}
            columns={tamponColumns} rows={tampons} loading={loading} error={error}
            rowActions={peutGouverner ? tamponActions : undefined} searchable exportName="tampons-societe"
            emptyTitle="Aucun tampon propre" emptyDescription="Ajoutez un tampon propre à votre société."
          />
        </TabsContent>
      </Tabs>

      {showExigence && (
        <ExigenceDialog cabinets={cabinets} folders={folders}
          onClose={() => setShowExigence(false)} onDone={() => { setShowExigence(false); load() }} />
      )}
      {showDemande && (
        <DemandeDialog folders={folders} exigences={exigences}
          onClose={() => setShowDemande(false)} onDone={() => { setShowDemande(false); load() }} />
      )}
      {showTampon && (
        <TamponDialog onClose={() => setShowTampon(false)} onDone={() => { setShowTampon(false); load() }} />
      )}
      {showApposer && (
        <ApposerDialog documents={documents} stamps={stampsDisponibles}
          onClose={() => setShowApposer(false)} onDone={() => { setShowApposer(false); load() }} />
      )}
    </>
  )
}

// ── Dialogues ─────────────────────────────────────────────────────────────

function ExigenceDialog({ cabinets, folders, onClose, onDone }) {
  const [libelle, setLibelle] = useState('')
  const [description, setDescription] = useState('')
  const [obligatoire, setObligatoire] = useState(true)
  const [scope, setScope] = useState('cabinet') // 'cabinet' (générique) ou 'folder' (précis)
  const [cabinetId, setCabinetId] = useState('')
  const [folderId, setFolderId] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!libelle.trim()) { toast.error('Libellé requis.'); return }
    const target = scope === 'cabinet'
      ? { cabinet: cabinetId || undefined }
      : { folder: folderId || undefined }
    if (scope === 'cabinet' && !cabinetId) { toast.error('Choisissez une armoire.'); return }
    if (scope === 'folder' && !folderId) { toast.error('Choisissez un dossier.'); return }
    setSaving(true)
    try {
      await gedApi.createExigence({
        libelle: libelle.trim(), description, obligatoire, ...target,
      })
      toast.success('Exigence créée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouvelle exigence de dossier" onClose={onClose} submit={submit} saving={saving}>
      <div>
        <Label>Pièce requise</Label>
        <Input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Ex. Attestation CNSS" />
      </div>
      <ChampDescription description={description} setDescription={setDescription} />
      <div>
        <Label>Portée</Label>
        <Select value={scope} onValueChange={setScope}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="cabinet">Toute une armoire</SelectItem>
            <SelectItem value="folder">Un dossier précis</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {scope === 'cabinet' ? (
        <ChampCabinet cabinets={cabinets} cabinetId={cabinetId} setCabinetId={setCabinetId} />
      ) : (
        <div>
          <Label>Dossier</Label>
          <Select value={folderId} onValueChange={setFolderId}>
            <SelectTrigger><SelectValue placeholder="Choisir un dossier…" /></SelectTrigger>
            <SelectContent>
              {folders.map((f) => <SelectItem key={f.id} value={String(f.id)}>{f.nom}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={obligatoire} onCheckedChange={setObligatoire} />
        Pièce obligatoire
      </label>
    </DialogueFormulaire>
  )
}

const nomPersonne = (u) => [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || u.email

// Comptes ouverts du bureau, jamais un portail : les seuls qu'une relance peut prévenir.
const peutEtrePrevenu = (u) => u.is_active !== false && (u.portee ?? 'interne') === 'interne'
  && (!u.acces_jusquau || u.acces_jusquau >= todayLocalIso())

function usePersonnes() {
  const [personnes, setPersonnes] = useState([])
  useEffect(() => {
    toutesLesPages(gedApi.getUsers)
      .then((r) => setPersonnes(r.data.filter(peutEtrePrevenu)))
      .catch((err) => toastSiMuet(err, 'Impossible de lire la liste des personnes.'))
  }, [])
  return personnes
}

function DemandeDialog({ folders, exigences, onClose, onDone }) {
  const [folderId, setFolderId] = useState('')
  const [exigenceId, setExigenceId] = useState('')
  const [libelle, setLibelle] = useState('')
  const [qui, setQui] = useState('compte') // 'compte' (société) ou 'externe'
  const [utilisateurId, setUtilisateurId] = useState('')
  const personnes = usePersonnes()
  const [destinataireNom, setDestinataireNom] = useState('')
  const [destinataireEmail, setDestinataireEmail] = useState('')
  const [echeance, setEcheance] = useState('')
  const [saving, setSaving] = useState(false)

  const exigencesDuDossier = useMemo(
    () => exigences.filter((e) => !e.folder || String(e.folder) === folderId),
    [exigences, folderId],
  )

  const submit = async () => {
    if (!folderId) { toast.error('Sélectionnez un dossier.'); return }
    if (!libelle.trim()) { toast.error('Libellé requis.'); return }
    const compte = qui === 'compte'
    if (compte && !utilisateurId) {
      toast.error('Choisissez la personne, ou passez à « Un contact externe ».')
      return
    }
    setSaving(true)
    try {
      await gedApi.createDemandeDocument({
        folder: folderId, exigence: exigenceId || undefined,
        libelle: libelle.trim(), utilisateur: compte ? utilisateurId : undefined,
        destinataire_nom: compte ? '' : destinataireNom,
        destinataire_email: compte ? '' : destinataireEmail, echeance: echeance || undefined,
      })
      toast.success('Demande créée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouvelle demande de pièce" onClose={onClose} submit={submit} saving={saving}>
      <div>
        <Label>Dossier</Label>
        <Select value={folderId} onValueChange={setFolderId}>
          <SelectTrigger aria-label="Dossier"><SelectValue placeholder="Choisir un dossier…" /></SelectTrigger>
          <SelectContent>
            {folders.map((f) => <SelectItem key={f.id} value={String(f.id)}>{f.nom}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Exigence liée (optionnelle)</Label>
        <Select value={exigenceId} onValueChange={setExigenceId}>
          <SelectTrigger><SelectValue placeholder="Aucune…" /></SelectTrigger>
          <SelectContent>
            {exigencesDuDossier.map((e) => (
              <SelectItem key={e.id} value={String(e.id)}>{e.libelle}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label htmlFor="demande-piece">Pièce demandée</Label>
        <Input id="demande-piece" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
      </div>
      <div>
        <Label>Demander à</Label>
        <Select value={qui} onValueChange={setQui}>
          <SelectTrigger aria-label="Demander à"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="compte">Une personne de la société</SelectItem>
            <SelectItem value="externe">Un contact externe</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {qui === 'compte' ? (
        <div>
          <Label>Personne</Label>
          <Select value={utilisateurId} onValueChange={setUtilisateurId}>
            <SelectTrigger aria-label="Personne"><SelectValue placeholder="Choisir une personne…" /></SelectTrigger>
            <SelectContent>
              {personnes.map((u) => <SelectItem key={u.id} value={String(u.id)}>{nomPersonne(u)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <>
          <div>
            <Label htmlFor="demande-contact-nom">Nom du contact</Label>
            <Input id="demande-contact-nom" value={destinataireNom}
              onChange={(e) => setDestinataireNom(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="demande-contact-email">E-mail du contact</Label>
            <Input id="demande-contact-email" type="email" value={destinataireEmail}
              onChange={(e) => setDestinataireEmail(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              L’application ne prévient pas un contact externe : vous le relancerez vous-même.
            </p>
          </div>
        </>
      )}
      <div>
        <Label>Échéance (optionnelle)</Label>
        <Input type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
      </div>
    </DialogueFormulaire>
  )
}

function TamponDialog({ onClose, onDone }) {
  const [libelle, setLibelle] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!libelle.trim()) { toast.error('Libellé requis.'); return }
    setSaving(true)
    try {
      await gedApi.createTamponSociete({ libelle: libelle.trim() })
      toast.success('Tampon créé.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouveau tampon de société" onClose={onClose} submit={submit} saving={saving}>
      <div>
        <Label>Libellé</Label>
        <Input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Ex. Archivé RH" />
      </div>
    </DialogueFormulaire>
  )
}

function ApposerDialog({ documents, stamps, onClose, onDone }) {
  const [documentId, setDocumentId] = useState('')
  const [stamp, setStamp] = useState('')
  const [saving, setSaving] = useState(false)
  // XGED16/WIR249 — version tamponnée : le bouton d'export PDF annoté
  // n'apparaît qu'APRÈS une apposition réussie (le dialogue reste ouvert).
  const [annotatedVersionId, setAnnotatedVersionId] = useState(null)
  const [exporting, setExporting] = useState(false)

  const submit = async () => {
    if (!documentId) { toast.error('Sélectionnez un document.'); return }
    if (!stamp) { toast.error('Choisissez un tampon.'); return }
    setSaving(true)
    try {
      const versions = await toutesLesPages(gedApi.getVersions, { document: documentId })
      const rows = versions.data
      const derniere = rows.reduce(
        (best, v) => (!best || v.version > best.version ? v : best), null)
      if (!derniere) { toast.error('Ce document n’a aucune version.'); return }
      await gedApi.createAnnotation({
        version: derniere.id, type_annotation: 'tampon',
        page: 0, x: 10, y: 10, contenu: stamp,
      })
      toast.success('Tampon apposé.')
      setAnnotatedVersionId(derniere.id)
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  // XGED16/WIR249 — exporte le PDF annoté APLATI (nouveau fichier séparé).
  // Sans PyMuPDF côté serveur : 400 explicite, affiché tel quel — jamais un
  // fichier vide ou un contenu inventé côté client.
  const exportAnnote = () => {
    const pending = downloadBlobInGesture()
    setExporting(true)
    gedApi.exportPdfAnnote(annotatedVersionId)
      .then((res) => pending.deliver(res.data, filenameFromResponse(res, 'document-annote.pdf')))
      .catch((err) => toastSiMuet(err, 'Export impossible (PyMuPDF requis côté serveur).'))
      .finally(() => setExporting(false))
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Apposer un tampon</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} disabled={!!annotatedVersionId} ariaLabel="Choisir un document" />
          <div>
            <Label>Tampon</Label>
            <Select value={stamp} onValueChange={setStamp} disabled={!!annotatedVersionId}>
              <SelectTrigger aria-label="Choisir un tampon">
                <SelectValue placeholder="Choisir un tampon…" />
              </SelectTrigger>
              <SelectContent>
                {stamps.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">
            Posé sur la dernière version, en haut à gauche de la première page —
            une couche séparée (l’original n’est jamais modifié).
          </p>
          {annotatedVersionId && (
            <div className="rounded-md border border-border p-2 text-sm">
              <p className="mb-2 text-muted-foreground">
                Tampon apposé — le PDF annoté peut être exporté.
              </p>
              <Button variant="outline" onClick={exportAnnote} disabled={exporting}>
                {exporting
                  ? <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  : <Download className="size-4" aria-hidden="true" />}
                Télécharger le PDF annoté
              </Button>
            </div>
          )}
        </div>
        <DialogFooter>
          {annotatedVersionId ? (
            <Button onClick={onDone}>Terminé</Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose}>Annuler</Button>
              <Button onClick={submit} disabled={saving}>{saving ? 'Apposition…' : 'Apposer'}</Button>
            </>
          )}
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}
