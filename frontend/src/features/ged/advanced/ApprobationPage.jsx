import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2, XCircle, FileSignature, FilePlus2, Send, ClipboardCheck,
  Users, Plus, Trash2, XSquare, Mail, BarChart3, Kanban as KanbanIcon,
  Download, Clock, Link2,
} from 'lucide-react'
import { ListShell } from '../../../ui/module'
import {
  Button, Dialog, DialogHeader, DialogTitle, DialogFooter,
  Label, Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent,
  SelectItem, Tabs, TabsList, TabsTrigger, TabsContent, StatusPill, MultiSelect,
  Card, CardContent, Badge, EmptyState,
  toast,
} from '../../../ui'
import { formatDateTime } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import crmApi from '../../../api/crmApi'
import { downloadBlobInGesture, filenameFromResponse } from '../../../utils/downloadBlob'
import { StatutApprobation, StatutSignature, errMessage, toutesLesPages } from './shared.js'
import { ChampDocument, ChampCommentaire } from './ChampsGed.jsx'
import DecisionDialogue from './DecisionDialogue.jsx'
import DialogueFormulaire from './DialogueFormulaire.jsx'
import { SuiviSignature } from './SuiviSignature.jsx'
import LiensASigner, { LiensASignerDialog } from './LiensASigner.jsx'
import { bilanDuLot, liensDe } from './liensSignature'
import useArriveeSignature from './useArriveeSignature'
import { toastSiMuet } from '../listesGed'
import { useConfirmDialog } from '../../../ui/confirm'
import ContenuFenetre from '../ContenuFenetre'

/* ============================================================================
   UX45 — Approbation & signature électronique.
   ----------------------------------------------------------------------------
   Quatre onglets : Approbations (workflow revue/décision GED18), Signatures
   (demandes e-sign GED30, stub no-op sans provider), Envoi en masse (PACT135
   — un modèle fusionné avec N destinataires, CSV OU sélection de clients CRM,
   produit UN document + UNE demande de signature PAR destinataire, suivis
   sous un lot XGED27 — un mode SUPPLÉMENTAIRE du même écran d'approbation,
   pas un écran séparé), et Modèles (fusion→PDF, dépôt en GED, GED27/28). Un
   document circule approbation→signature depuis l'UI : la carte d'un document
   approuvé propose « Demander la signature ». Toutes les données via gedApi
   (useState/useEffect, pas de react-query).
   ========================================================================== */

// Demande que l'utilisateur ne peut pas trancher : on dit qui est attendu.
function approbateurAffiche(r) {
  if (r.statut !== 'en_attente' || r.peut_decider) return r.approbateur_nom || '—'
  return r.approbateur_nom ? `En attente de ${r.approbateur_nom}` : 'En attente d’un approbateur'
}

export default function ApprobationPage() {
  const arrivee = useArriveeSignature()
  const [demandes, setDemandes] = useState([])
  const [signatures, setSignatures] = useState([])
  const [modeles, setModeles] = useState([])
  const [documents, setDocuments] = useState(null) // null : pas encore lus
  const [lots, setLots] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Boîtes de dialogue.
  const [reviewDoc, setReviewDoc] = useState(null)   // demander une revue
  const [decision, setDecision] = useState(null)     // { demande, type:'approuver'|'rejeter' }
  const [signFor, setSignFor] = useState(arrivee.signer)       // demander une signature (document)
  const [genModele, setGenModele] = useState(null)   // générer depuis un modèle
  const [showModele, setShowModele] = useState(false) // créer un modèle
  const [multiFor, setMultiFor] = useState(null)     // XGED2 — circuit multi-signataires
  const [roles, setRoles] = useState([])             // ZGED1 — rôles réutilisables
  const [showEnvoiMasse, setShowEnvoiMasse] = useState(false) // PACT135
  const [analytique, setAnalytique] = useState(null) // XGED26 — KPIs approbation/signature
  const [kanban, setKanban] = useState(null)         // ZGED3 — tableau de bord par statut
  const [prolongerFor, setProlongerFor] = useState(null) // WIR204 — prolonger l'échéance
  const [lienDe, setLienDe] = useState(null) // demande dont on renvoie le lien
  const { confirm } = useConfirmDialog()

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [d, s, m, docs, r, l, a, k] = await Promise.all([
        // ADOC31 — toutes les pages, jamais la seule première.
        toutesLesPages(gedApi.getDemandesApprobation),
        toutesLesPages(gedApi.getDemandesSignature),
        toutesLesPages(gedApi.getModelesDocument, { actif: 1 }),
        toutesLesPages(gedApi.getDocumentsList),
        // ZGED1 — rôles réutilisables (dégrade en liste vide si indisponible).
        toutesLesPages(gedApi.getRolesSignataire).catch(() => ({ data: [] })),
        toutesLesPages(gedApi.getLotsEnvoi),
        // XGED26/ZGED3 — réservés responsable/admin : dégradent en `null`
        // (jamais bloquant) si le rôle courant n'y a pas accès (403).
        gedApi.getAnalytique().catch(() => ({ data: null })),
        gedApi.getTableauBordSignatures().catch(() => ({ data: null })),
      ])
      setDemandes(d.data)
      setSignatures(s.data)
      setModeles(m.data)
      setDocuments(docs.data)
      setRoles(r.data)
      setLots(l.data)
      setAnalytique(a.data)
      setKanban(k.data)
    } catch (err) {
      setError(errMessage(err, 'Impossible de charger les approbations.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load-on-mount loading state (D-ENF22)
    load()
  }, [])

  // ── Colonnes ──────────────────────────────────────────────────────────
  const demandeColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}` },
    { id: 'demandeur', header: 'Demandeur', accessor: (r) => r.demandeur_nom || '—', width: 140 },
    { id: 'approbateur', header: 'Approbateur', accessor: approbateurAffiche, width: 200 },
    {
      id: 'statut', header: 'Statut', width: 130,
      accessor: (r) => r.statut,
      cell: (v) => <StatutApprobation status={v} />,
    },
    {
      id: 'created_at', header: 'Demandée le', width: 150,
      accessor: (r) => r.created_at,
      cell: (v) => formatDateTime(v),
    },
  ], [])

  const signatureColumns = useMemo(() => [
    { id: 'document', header: 'Document', accessor: (r) => r.document_nom || `#${r.document}` },
    { id: 'signataire', header: 'Signataire', width: 160,
      accessor: (r) => (r.signataires ?? []).map((s) => s.nom).join(', ') || r.signataire_nom || '—' },
    { id: 'email', header: 'Email', accessor: (r) => r.signataire_email || '—', width: 200 },
    {
      id: 'statut', header: 'Statut', width: 190,
      accessor: (r) => r.statut,
      cell: (_v, r) => <SuiviSignature demande={r} />,
    },
    {
      id: 'date_demande', header: 'Demandée le', width: 150,
      accessor: (r) => r.date_demande,
      cell: (v) => formatDateTime(v),
    },
  ], [])

  const modeleColumns = useMemo(() => [
    { id: 'nom', header: 'Modèle', accessor: (r) => r.nom },
    { id: 'categorie', header: 'Catégorie', accessor: (r) => r.categorie || '—', width: 160 },
    {
      id: 'actif', header: 'État', width: 110,
      accessor: (r) => (r.actif ? 'actif' : 'inactif'),
      cell: (v) => <StatusPill status={v} tone={v === 'actif' ? 'success' : 'neutral'} label={v === 'actif' ? 'Actif' : 'Inactif'} />,
    },
  ], [])

  // PACT135 — lots d'envoi en masse (XGED27) : compteurs envoyé/vu/signé/
  // refusé/erreur, tels que renvoyés par `LotEnvoiSerializer` (jamais un total
  // recalculé côté client).
  const lotColumns = useMemo(() => [
    { id: 'libelle', header: 'Lot', accessor: (r) => r.libelle || `Lot #${r.id}` },
    { id: 'modele', header: 'Modèle', accessor: (r) => r.modele_nom || '—', width: 160 },
    { id: 'total', header: 'Total', width: 80, accessor: (r) => r.total },
    { id: 'envoyes', header: 'Demandes', width: 100, accessor: (r) => r.nb_envoyes },
    { id: 'vus', header: 'Vus', width: 80, accessor: (r) => r.nb_vus },
    { id: 'signes', header: 'Signés', width: 90, accessor: (r) => r.nb_signes },
    { id: 'refuses', header: 'Refusés', width: 90, accessor: (r) => r.nb_refuses },
    { id: 'erreurs', header: 'Erreurs', width: 90, accessor: (r) => r.nb_erreurs },
    {
      id: 'created_at', header: 'Créé le', width: 150,
      accessor: (r) => r.created_at, cell: (v) => formatDateTime(v),
    },
  ], [])

  // ── Actions de ligne ──────────────────────────────────────────────────
  // `peut_decider` est calculé par le serveur avec sa propre règle.
  const demandeActions = (r) => (r.statut === 'en_attente' ? (r.peut_decider ? [
    { id: 'approuver', label: 'Approuver', icon: CheckCircle2, onClick: () => setDecision({ demande: r, type: 'approuver' }) },
    { id: 'rejeter', label: 'Rejeter', icon: XCircle, destructive: true, onClick: () => setDecision({ demande: r, type: 'rejeter' }) },
  ] : []) : [
    // Un document approuvé peut passer à la signature (approbation→signature).
    ...(r.statut === 'approuve'
      ? [{ id: 'signer', label: 'Demander la signature', icon: FileSignature, onClick: () => setSignFor({ id: r.document, nom: r.document_nom }) }]
      : []),
  ])

  const signatureActions = (r) => (r.statut === 'en_attente' ? [
    ...(liensDe(r).length ? [{ id: 'lien', label: 'Lien à envoyer', icon: Link2, onClick: () => setLienDe(r) }] : []),
    { id: 'signe', label: 'Marquer comme signée', icon: ClipboardCheck, onClick: () => markSigned(r) },
    // ZGED14 — prolonge l'échéance (versant émetteur des relances).
    { id: 'prolonger', label: 'Prolonger l’échéance', icon: Clock, onClick: () => setProlongerFor(r) },
    // XGED2 — annulation émetteur d'une demande encore en attente.
    { id: 'annuler', label: 'Annuler la demande', icon: XSquare, destructive: true, onClick: () => cancelSignature(r) },
  ] : r.statut === 'signe' ? [
    // XGED3/PACT185 — PDF final signé (champs aplatis), téléchargeable
    // uniquement une fois la demande passée à `signe`.
    { id: 'pdf-signe', label: 'Télécharger le PDF signé', icon: Download,
      onClick: () => telecharger(r, gedApi.pdfSigneDemande, `signature-${r.id}.pdf`) },
    { id: 'preuve', label: 'Télécharger la page de preuve', icon: ClipboardCheck,
      onClick: () => telecharger(r, gedApi.preuveDeSignature, `preuve-${r.id}.pdf`) },
  ] : [])

  const modeleActions = (r) => [
    { id: 'generer', label: 'Générer un document', icon: FilePlus2, onClick: () => setGenModele(r) },
  ]

  // ── Mutations ─────────────────────────────────────────────────────────
  // AERR65 — statut légal / demande envoyée à un tiers : confirmation nommée.
  const nomDoc = (r) => r.document_nom || `#${r.document}`
  const markSigned = async (r) => {
    if (!await confirm({
      title: 'Marquer la demande comme signée ?', confirmLabel: 'Marquer comme signée', destructive: false,
      description: `La demande de signature de « ${nomDoc(r)} » passera au statut signé.`,
    })) return
    try {
      await gedApi.marquerSigne(r.id)
      toast.success('Signature enregistrée.')
      load()
    } catch (err) { toastSiMuet(err) }
  }

  const cancelSignature = async (r) => {
    if (!await confirm({
      title: 'Annuler la demande de signature ?', confirmLabel: 'Annuler la demande', cancelLabel: 'Garder',
      description: `La demande de signature de « ${nomDoc(r)} » sera annulée pour ses signataires.`,
    })) return
    try {
      await gedApi.annulerDemandeSignature(r.id)
      toast.success('Demande annulée.')
      load()
    } catch (err) { toastSiMuet(err) }
  }

  // XGED3/PACT185 — `downloadBlobInGesture` DOIT être appelé SYNCHRONE, avant
  // le premier `await` (patron iOS/PWA déjà en place ailleurs dans l'ERP) :
  // pas de fonction `async` ici, une chaîne `.then/.catch` à la place. 409
  // (pas encore signée) et 404 (contenu introuvable) remontent le message
  // serveur tel quel — jamais un nom de fichier ou un contenu inventés.
  const telecharger = (r, lire, nom) => {
    const pending = downloadBlobInGesture()
    lire(r.id)
      .then((res) => pending.deliver(res.data, filenameFromResponse(res, nom)))
      .catch((err) => toastSiMuet(err, "Cette demande n'est pas encore signée."))
  }

  return (
    <>
      <Tabs defaultValue={arrivee.onglet}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="approbations">Approbations</TabsTrigger>
          <TabsTrigger value="signatures">Signatures</TabsTrigger>
          <TabsTrigger value="envoi-masse">Envoi en masse</TabsTrigger>
          <TabsTrigger value="modeles">Modèles</TabsTrigger>
          <TabsTrigger value="kanban"><KanbanIcon size={14} /> Tableau de bord</TabsTrigger>
          <TabsTrigger value="analytique"><BarChart3 size={14} /> Analytique</TabsTrigger>
        </TabsList>

        <TabsContent value="approbations">
          <ListShell
            title="Approbations & revue"
            subtitle="Faites relire un document, puis approuvez-le ou rejetez-le."
            actions={<Button onClick={() => setReviewDoc({})}><Send /> Demander une revue</Button>}
            columns={demandeColumns}
            rows={demandes}
            loading={loading}
            error={error}
            rowActions={demandeActions}
            searchable
            exportName="demandes-approbation"
            emptyTitle="Aucune demande"
            emptyDescription="Lancez une demande de revue sur un document."
          />
        </TabsContent>

        <TabsContent value="signatures">
          <ListShell
            title="Signatures électroniques"
            subtitle="Demandes de signature (mode local tant qu'aucun prestataire e-sign n'est configuré)."
            actions={(
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setMultiFor({})}>
                  <Users /> Circuit multi-signataires
                </Button>
                <Button onClick={() => setSignFor({})}><FileSignature /> Faire signer un document</Button>
              </div>
            )}
            columns={signatureColumns}
            rows={signatures}
            loading={loading}
            error={error}
            rowActions={signatureActions}
            searchable
            exportName="demandes-signature"
            emptyTitle="Aucune demande de signature"
            emptyDescription="« Faire signer un document » prépare le lien à envoyer à la personne."
          />
        </TabsContent>

        <TabsContent value="envoi-masse">
          <ListShell
            title="Envoi en masse"
            subtitle="Un même modèle pour plusieurs personnes : chacune reçoit son document à signer."
            actions={modeles.length > 0 && <Button onClick={() => setShowEnvoiMasse(true)}><Mail /> Nouvel envoi</Button>}
            columns={lotColumns}
            rows={lots}
            loading={loading}
            error={error}
            searchable
            exportName="lots-envoi"
            emptyTitle="Aucun envoi en masse"
            emptyDescription={modeles.length > 0
              ? 'Lancez un envoi en masse depuis un modèle de document.'
              : 'Il faut d’abord un modèle de document : créez-le dans l’onglet « Modèles ».'}
          />
        </TabsContent>

        <TabsContent value="modeles">
          <ListShell
            title="Modèles de documents"
            subtitle="Attestations, courriers : remplissez un modèle, le PDF est rangé dans les documents."
            actions={<Button onClick={() => setShowModele(true)}><Plus /> Nouveau modèle</Button>}
            columns={modeleColumns}
            rows={modeles}
            loading={loading}
            error={error}
            rowActions={modeleActions}
            searchable
            exportName="modeles-document"
            emptyTitle="Aucun modèle"
            emptyDescription="Créez un premier modèle : un texte à compléter à chaque utilisation."
          />
        </TabsContent>

        {/* ZGED3 — tableau de bord des demandes de signature, en colonnes par
            statut (kanban) avec drill-down = les signataires + % complétion.
            Réservé responsable/admin côté backend (dégrade en message si non
            chargé plutôt que de planter). */}
        <TabsContent value="kanban">
          {!kanban ? (
            <EmptyState title="Tableau de bord indisponible"
              description="Réservé aux rôles responsable/admin." className="py-8" />
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2" data-testid="ged-signatures-kanban">
              {Object.entries(kanban.colonnes || {}).map(([statut, lignes]) => (
                <div key={statut} className="min-w-[240px] flex-1">
                  <div className="mb-2 flex items-center gap-2">
                    <StatutSignature status={statut} />
                    <span className="text-xs text-muted-foreground">({lignes.length})</span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {lignes.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Aucune demande.</p>
                    ) : lignes.map((l) => (
                      <Card key={l.id}>
                        <CardContent className="p-3 text-sm">
                          <p className="truncate font-medium">{l.document_nom || `#${l.document_id}`}</p>
                          <p className="text-xs text-muted-foreground">
                            {l.emetteur || '—'} · {formatDateTime(l.date_demande)}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <Badge tone={l.pourcentage_completion >= 100 ? 'success' : 'info'}>
                              {l.pourcentage_completion ?? 0}%
                            </Badge>
                            {l.expires_at && (
                              <span className="text-xs text-muted-foreground">
                                échéance {formatDateTime(l.expires_at)}
                              </span>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* XGED26 — KPIs réels d'approbation + de signature (agrégats, pas de
            drill-down — voir l'onglet Tableau de bord pour l'opérationnel). */}
        <TabsContent value="analytique">
          {!analytique ? (
            <EmptyState title="Analytique indisponible"
              description="Réservé aux rôles responsable/admin." className="py-8" />
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="mb-2 text-sm font-semibold">Approbations</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <AnalytiqueCard label="Temps de cycle moyen"
                    value={analytique.approbations?.temps_cycle_moyen_jours}
                    suffix=" j" />
                  {Object.entries(analytique.approbations?.par_statut || {}).map(([k, v]) => (
                    <AnalytiqueCard key={k} label={k} value={v} />
                  ))}
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold">Signatures</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <AnalytiqueCard label="Taux de complétion"
                    value={analytique.signatures?.taux_completion} suffix="%" />
                  <AnalytiqueCard label="Délai moyen envoi → signature"
                    value={analytique.signatures?.delai_moyen_envoi_signature_jours} suffix=" j" />
                  {Object.entries(analytique.signatures?.par_statut || {}).map(([k, v]) => (
                    <AnalytiqueCard key={k} label={k} value={v} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {reviewDoc && (
        <DemanderRevueDialog
          documents={documents}
          onClose={() => setReviewDoc(null)}
          onDone={() => { setReviewDoc(null); load() }}
        />
      )}
      {decision && (
        <DecisionDialog
          decision={decision}
          onClose={() => setDecision(null)}
          onDone={() => { setDecision(null); load() }}
        />
      )}
      {signFor && (
        <DemanderSignatureDialog
          documents={documents}
          preselect={signFor.id ? signFor : null}
          onClose={() => setSignFor(null)}
          onDone={() => { setSignFor(null); load() }}
        />
      )}
      {showModele && (
        <NouveauModeleDialog
          onClose={() => setShowModele(false)}
          onDone={() => { setShowModele(false); load() }}
        />
      )}
      {genModele && (
        <GenererModeleDialog
          modele={genModele}
          onClose={() => setGenModele(null)}
          onGenere={load}
        />
      )}
      {multiFor && (
        <MultiSignataireDialog
          documents={documents}
          roles={roles}
          onClose={() => setMultiFor(null)}
          onDone={() => { setMultiFor(null); load() }}
        />
      )}
      {showEnvoiMasse && (
        <EnvoiMasseDialog
          modeles={modeles}
          onClose={() => setShowEnvoiMasse(false)}
          onDone={() => { setShowEnvoiMasse(false); load() }}
        />
      )}
      {lienDe && <LiensASignerDialog demande={lienDe} titre="Lien à envoyer" onClose={() => setLienDe(null)} />}
      {prolongerFor && (
        <ProlongerSignatureDialog
          demande={prolongerFor}
          onClose={() => setProlongerFor(null)}
          onDone={() => { setProlongerFor(null); load() }}
        />
      )}
    </>
  )
}

// Déscelle une réponse paginée DRF ({results:[…]}) ou une liste brute.
function unpage(data) {
  if (Array.isArray(data)) return data
  return data?.results ?? []
}

// XGED26 — petite carte KPI (valeur null/undefined → « — », jamais 0 fautif).
function AnalytiqueCard({ label, value, suffix = '' }) {
  return (
    <Card>
      <CardContent className="p-3">
        <p className="text-xs capitalize text-muted-foreground">{label.replace(/_/g, ' ')}</p>
        <p className="text-lg font-semibold">
          {value === null || value === undefined ? '—' : `${value}${suffix}`}
        </p>
      </CardContent>
    </Card>
  )
}

// ── Dialogues ─────────────────────────────────────────────────────────────

function DemanderRevueDialog({ documents, onClose, onDone }) {
  const [documentId, setDocumentId] = useState('')
  const [commentaire, setCommentaire] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!documentId) { toast.error('Sélectionnez un document.'); return }
    setSaving(true)
    try {
      await gedApi.demanderRevue(documentId, { commentaire })
      toast.success('Demande de revue envoyée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Demander une revue</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} />
          <ChampCommentaire commentaire={commentaire} setCommentaire={setCommentaire} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={submit} disabled={saving}>{saving ? 'Envoi…' : 'Envoyer'}</Button>
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}

function DecisionDialog({ decision, onClose, onDone }) {
  return (
    <DecisionDialogue
      decision={decision} onClose={onClose} onDone={onDone} objet="la demande"
      appels={{
        approuver: (id, corps) => gedApi.approuverDemande(id, corps),
        rejeter: (id, corps) => gedApi.rejeterDemande(id, corps),
      }}
    >
      Document : <strong>{decision.demande.document_nom || `#${decision.demande.document}`}</strong>
    </DecisionDialogue>
  )
}

// ZGED14 — Prolonge l'échéance d'une demande de signature `en_attente`
// (versant ÉMETTEUR des relances : réarme la notification d'expiration
// proche sans annuler ni recréer la demande). Refuse une échéance vide.
function ProlongerSignatureDialog({ demande, onClose, onDone }) {
  const [expiresAt, setExpiresAt] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!expiresAt) { toast.error('La nouvelle échéance est requise.'); return }
    setSaving(true)
    try {
      // `datetime-local` renvoie une chaîne sans fuseau ("AAAA-MM-JJTHH:mm") —
      // `new Date(...).toISOString()` la convertit en ISO UTC attendu par le
      // serveur (`parse_datetime`), jamais un format inventé côté client.
      const iso = new Date(expiresAt).toISOString()
      await gedApi.prolongerDemandeSignature(demande.id, { expires_at: iso })
      toast.success('Échéance prolongée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Prolonger l’échéance</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Document : <strong>{demande.document_nom || `#${demande.document}`}</strong>
          </p>
          <div>
            <Label htmlFor="prolonger-expires-at">Nouvelle échéance</Label>
            <Input id="prolonger-expires-at" type="datetime-local"
              value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={submit} disabled={saving}>{saving ? '…' : 'Prolonger'}</Button>
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}

function DemanderSignatureDialog({ documents, preselect, onClose, onDone }) {
  const [documentId, setDocumentId] = useState(preselect ? String(preselect.id) : '')
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [creee, setCreee] = useState(null)

  const submit = async () => {
    if (!documentId) { toast.error('Sélectionnez un document.'); return }
    if (!nom.trim() || !email.trim()) { toast.error('Nom et email du signataire requis.'); return }
    setSaving(true)
    try {
      const res = await gedApi.createDemandeSignature({
        document: Number(documentId), signataire_nom: nom.trim(), signataire_email: email.trim(),
      })
      toast.success('Demande de signature créée.')
      if (liensDe(res.data).length) setCreee(res.data)
      else onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  if (creee) return <LiensASignerDialog demande={creee} titre="Demande de signature créée" onClose={onDone} />

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Faire signer</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <ChampDocument documents={preselect?.nom ? [preselect] : documents} documentId={documentId} setDocumentId={setDocumentId} disabled={!!preselect} />
          <div>
            <Label>Nom du signataire</Label>
            <Input value={nom} onChange={(e) => setNom(e.target.value)} />
          </div>
          <div>
            <Label>Email du signataire</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={submit} disabled={saving}>{saving ? 'Création…' : 'Créer la demande'}</Button>
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}

// Texte saisi → HTML du modèle : « [Nom du client] » devient un champ à remplir.
function corpsDepuisTexte(texte) {
  const echappe = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
  const champ = (nom) => {
    const cle = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/\p{M}/gu, '').toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '')
    return cle ? `{{ ${cle} }}` : echappe(`[${nom}]`)
  }
  return texte.trim().split(/\n{2,}/)
    .map((p) => p.split(/\[([^\][\n]+)\]/).map((bout, i) => (i % 2 ? champ(bout) : echappe(bout))).join(''))
    .map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`)
    .join('')
}

function NouveauModeleDialog({ onClose, onDone }) {
  const [nom, setNom] = useState('')
  const [categorie, setCategorie] = useState('')
  const [texte, setTexte] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!nom.trim()) { toast.error('Donnez un nom au modèle.'); return }
    if (!texte.trim()) { toast.error('Écrivez le texte du document.'); return }
    setSaving(true)
    try {
      await gedApi.createModeleDocument({
        nom: nom.trim(), categorie: categorie.trim(), corps_html: corpsDepuisTexte(texte),
      })
      toast.success('Modèle créé.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouveau modèle de document" onClose={onClose} submit={submit} saving={saving}>
      <div>
        <Label htmlFor="modele-nom">Nom du modèle</Label>
        <Input id="modele-nom" value={nom} onChange={(e) => setNom(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="modele-categorie">Catégorie (facultative)</Label>
        <Input id="modele-categorie" value={categorie} onChange={(e) => setCategorie(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="modele-texte">Texte du document</Label>
        <Textarea id="modele-texte" rows={6} value={texte} onChange={(e) => setTexte(e.target.value)} />
        <p className="text-xs text-muted-foreground">
          Mettez entre crochets ce qui change à chaque fois, par exemple [Nom du client].
        </p>
      </div>
    </DialogueFormulaire>
  )
}

// ADOC13 — jetons {{ champ }} du modèle (corps + sections), dans l'ordre.
function jetonsDuModele(modele) {
  const textes = [modele?.corps_html || '']
  for (const section of (Array.isArray(modele?.sections) ? modele.sections : [])) {
    textes.push(section?.titre || '', section?.corps_html || '')
  }
  const vus = []
  for (const texte of textes) {
    // Lettres de toute langue, comme le moteur du serveur.
    for (const m of String(texte).matchAll(/\{\{\s*([\p{L}\p{M}\p{N}_]+)\s*\}\}/gu)) {
      if (!vus.includes(m[1])) vus.push(m[1])
    }
  }
  return vus
}

const nomChamp = (jeton) => jeton.replace(/_/g, ' ')

// « Armoire / Dossier » du document, tel que le serveur le sert ; '' s'il ne le dit pas.
async function lieuDuDocument(id) {
  try {
    const { data: document } = await gedApi.getDocument(id)
    const { data: dossier } = await gedApi.getDossier(document.folder)
    return [dossier.cabinet_nom, dossier.nom].filter(Boolean).join(' / ')
  } catch {
    return ''
  }
}

function GenererModeleDialog({ modele, onClose, onGenere }) {
  const [saving, setSaving] = useState(false)
  // ADOC13 — un champ par jeton ; état local au dialogue (vide à chaque
  // ouverture, jamais un état fantôme d'une génération précédente).
  const jetons = useMemo(() => jetonsDuModele(modele), [modele])
  const [valeurs, setValeurs] = useState({})
  const [manquants, setManquants] = useState([])
  const [genere, setGenere] = useState(null) // { document, created, lieu }

  const generer = async () => {
    const vides = jetons.filter((j) => !(valeurs[j] ?? '').trim())
    setManquants(vides)
    if (vides.length) {
      toast.error(`Remplissez : ${vides.map((j) => `« ${nomChamp(j)} »`).join(', ')}.`)
      return
    }
    setSaving(true)
    try {
      const contexte = Object.fromEntries(jetons.map((j) => [j, valeurs[j]]))
      const { data } = await gedApi.genererModele(modele.id, contexte)
      setGenere({ ...data, lieu: await lieuDuDocument(data.document) })
      onGenere()
    } catch (err) { toastSiMuet(err, 'Génération indisponible (moteur PDF).') } finally { setSaving(false) }
  }

  if (genere) return <DocumentGenereDialog genere={genere} onClose={onClose} />

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Générer depuis « {modele.nom} »</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">
          {jetons.length > 0
            ? 'Remplissez chaque champ : le PDF est ensuite rangé dans les documents.'
            : 'Le PDF est rangé dans les documents.'}
        </p>
        {jetons.length > 0 && (
          <div className="flex flex-col gap-2">
            {jetons.map((j) => (
              <div key={j}>
                <Label htmlFor={`gen-${j}`}>{nomChamp(j)}</Label>
                <Input id={`gen-${j}`} value={valeurs[j] ?? ''} aria-invalid={manquants.includes(j)}
                  onChange={(e) => setValeurs((v) => ({ ...v, [j]: e.target.value }))} />
                {manquants.includes(j) && !(valeurs[j] ?? '').trim() && (
                  <p className="text-xs text-destructive">Ce champ est à remplir.</p>
                )}
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={generer} disabled={saving}>{saving ? 'Génération…' : 'Générer'}</Button>
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}

function DocumentGenereDialog({ genere, onClose }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader>
          <DialogTitle>{genere.created ? 'Document généré' : 'Document à jour'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1 text-sm">
          <p className="break-words font-medium">{genere.document_nom}</p>
          {genere.lieu && <p>Rangé dans : <strong className="break-words">{genere.lieu}</strong></p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fermer</Button>
          <Button asChild><Link to={`/ged?document=${genere.document}`}>Voir le document</Link></Button>
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}

// ── XGED2/XGED3 — Circuit multi-signataires + champs positionnés ────────────
// Deux étapes : (1) définir le document, le routage (séquentiel/parallèle) et
// les destinataires ORDONNÉS (ordre/rôle) → creer-multi ; (2) une fois la
// demande créée, poser les champs de signature positionnés (page/x/y) via le
// CRUD champs-signature. L'étape 2 est facultative (fermer suffit).
// ADOC76 — rôle FERMÉ d'un destinataire : plus de saisie libre, qui créait
// une demande en attente à vie.
// source-choix: ged.SignataireDemande.role
const ROLE_DESTINATAIRE_OPTIONS = [
  { value: 'signataire', label: 'Signataire' },
  { value: 'copie', label: 'Copie' },
  { value: 'approbateur', label: 'Approbateur' },
]

const TYPE_CHAMP_OPTIONS = [
  { value: 'signature', label: 'Signature' },
  { value: 'initiales', label: 'Initiales' },
  { value: 'date', label: 'Date' },
  { value: 'texte', label: 'Texte' },
  { value: 'case', label: 'Case à cocher' },
]

function MultiSignataireDialog({ documents, roles, onClose, onDone }) {
  const [etape, setEtape] = useState(1)
  const [documentId, setDocumentId] = useState('')
  const [routage, setRoutage] = useState('sequentiel')
  const [destinataires, setDestinataires] = useState([
    { nom: '', email: '', role: 'signataire', role_signataire: '' },
  ])
  const [saving, setSaving] = useState(false)
  const [demande, setDemande] = useState(null)

  const majDest = (i, patch) =>
    setDestinataires((list) => list.map((d, idx) => (idx === i ? { ...d, ...patch } : d)))
  const ajouterDest = () =>
    setDestinataires((list) => [...list, { nom: '', email: '', role: 'signataire', role_signataire: '' }])
  const retirerDest = (i) =>
    setDestinataires((list) => (list.length > 1 ? list.filter((_, idx) => idx !== i) : list))

  const creer = async () => {
    if (!documentId) { toast.error('Sélectionnez un document.'); return }
    const valides = destinataires.filter((d) => d.nom.trim())
    if (!valides.length) { toast.error('Ajoutez au moins un destinataire nommé.'); return }
    setSaving(true)
    try {
      const res = await gedApi.creerDemandeMultiSignataires({
        document: Number(documentId),
        routage,
        destinataires: valides.map((d, i) => ({
          nom: d.nom.trim(),
          email: d.email.trim() || undefined,
          role: d.role || 'signataire',
          role_signataire: d.role_signataire || undefined,
          ordre: i + 1,
        })),
      })
      setDemande(res.data)
      toast.success('Circuit de signature créé.')
      setEtape(2)
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader>
          <DialogTitle>
            {etape === 1 ? 'Nouveau circuit de signature' : 'Circuit créé : liens et champs'}
          </DialogTitle>
        </DialogHeader>

        {etape === 1 ? (
          <div className="flex flex-col gap-3">
            <ChampDocument documents={documents} documentId={documentId} setDocumentId={setDocumentId} />
            <div>
              <Label>Ordre de signature</Label>
              <Select value={routage} onValueChange={setRoutage}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sequentiel">Séquentiel (un après l’autre)</SelectItem>
                  <SelectItem value="parallele">Parallèle (tous en même temps)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label>Destinataires (dans l’ordre)</Label>
              {destinataires.map((d, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <span className="w-5 text-sm text-muted-foreground">{i + 1}.</span>
                  <Input
                    placeholder="Nom" value={d.nom} className="min-w-[120px] flex-1"
                    onChange={(e) => majDest(i, { nom: e.target.value })}
                  />
                  <Input
                    placeholder="Email" type="email" value={d.email} className="min-w-[140px] flex-1"
                    onChange={(e) => majDest(i, { email: e.target.value })}
                  />
                  <Select
                    value={d.role}
                    onValueChange={(v) => majDest(i, { role: v })}
                  >
                    <SelectTrigger className="w-[130px]" aria-label={`Rôle du destinataire ${i + 1}`}>
                      <SelectValue placeholder="Rôle" />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLE_DESTINATAIRE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {roles.length > 0 && (
                    <Select
                      value={d.role_signataire}
                      onValueChange={(v) => majDest(i, { role_signataire: v })}
                    >
                      <SelectTrigger className="w-[130px]"><SelectValue placeholder="Rôle réutilisable" /></SelectTrigger>
                      <SelectContent>
                        {roles.map((rr) => (
                          <SelectItem key={rr.id} value={String(rr.id)}>{rr.nom}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button
                    variant="ghost" size="icon" type="button"
                    aria-label={`Retirer le destinataire ${i + 1}`}
                    onClick={() => retirerDest(i)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" type="button" onClick={ajouterDest}>
                <Plus /> Ajouter un destinataire
              </Button>
            </div>
          </div>
        ) : (
          <>
            <LiensASigner demande={demande} />
            <ChampsSignatureEditor demande={demande} />
          </>
        )}

        <DialogFooter>
          {etape === 1 ? (
            <>
              <Button variant="outline" onClick={onClose}>Annuler</Button>
              <Button onClick={creer} disabled={saving}>
                {saving ? 'Création…' : 'Créer le circuit'}
              </Button>
            </>
          ) : (
            <Button onClick={onDone}>Terminer</Button>
          )}
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}

// XGED3 — pose de champs de signature positionnés sur une demande créée. Chaque
// champ porte un type, une page et une position (x/y en %) ; le rendu public
// (PublicSignaturePage) demande la valeur des champs de saisie requis.
function ChampsSignatureEditor({ demande }) {
  const [champs, setChamps] = useState([])
  const [type, setType] = useState('signature')
  const [page, setPage] = useState('1')
  const [role, setRole] = useState('')
  const [requis, setRequis] = useState(true)
  const [saving, setSaving] = useState(false)
  const { confirmDelete } = useConfirmDialog()

  useEffect(() => {
    if (!demande?.id) return
    toutesLesPages(gedApi.getChampsSignature, { demande: demande.id })
      .then((res) => setChamps(unpage(res.data)))
      .catch(() => {})
  }, [demande?.id])

  const ajouter = async () => {
    setSaving(true)
    try {
      const res = await gedApi.createChampSignature({
        demande: demande.id, type_champ: type, page: Number(page) || 1,
        x: 10, y: 10, largeur: 30, hauteur: 8,
        role: role.trim() || undefined, requis,
      })
      setChamps((list) => [...list, res.data])
      toast.success('Champ ajouté.')
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  const supprimer = async (c) => {
    if (!await confirmDelete({ title: `Supprimer le champ ${c.role || c.type_champ} ?` })) return
    try {
      await gedApi.deleteChampSignature(c.id)
      setChamps((list) => list.filter((x) => x.id !== c.id))
    } catch (err) { toastSiMuet(err) }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Ajoutez les champs à faire remplir/signer. Vous pouvez terminer sans en poser.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label>Type</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TYPE_CHAMP_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Page</Label>
          <Input type="number" min="1" value={page} className="w-20"
            onChange={(e) => setPage(e.target.value)} />
        </div>
        <div>
          <Label>Rôle (optionnel)</Label>
          <Input value={role} className="w-[120px]"
            onChange={(e) => setRole(e.target.value)} />
        </div>
        <label className="mb-1.5 flex items-center gap-1 text-sm">
          <input type="checkbox" checked={requis} onChange={(e) => setRequis(e.target.checked)} />
          Requis
        </label>
        <Button size="sm" type="button" onClick={ajouter} disabled={saving}>
          <Plus /> Ajouter
        </Button>
      </div>
      {champs.length > 0 && (
        <ul className="flex flex-col gap-1">
          {champs.map((c) => (
            <li key={c.id} className="flex items-center justify-between text-sm">
              <span>
                {(TYPE_CHAMP_OPTIONS.find((o) => o.value === c.type_champ)?.label) || c.type_champ}
                {' '}· page {c.page}{c.role ? ` · ${c.role}` : ''}{c.requis ? ' · requis' : ''}
              </span>
              <Button variant="ghost" size="icon" type="button"
                aria-label="Supprimer le champ" onClick={() => supprimer(c)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── PACT135 — Envoi en masse de demandes de signature (XGED27) ─────────────
// Deux sources de destinataires, mutuellement exclusives : un CSV (nom/email/
// champs de fusion libres) OU une sélection de clients CRM (résolus en
// lecture seule côté serveur, jamais un import de `crm.models`).
function EnvoiMasseDialog({ modeles, onClose, onDone }) {
  const [modeleId, setModeleId] = useState('')
  const [libelle, setLibelle] = useState('')
  const [source, setSource] = useState('csv')
  const [csvFile, setCsvFile] = useState(null)
  const [clients, setClients] = useState([])
  const [clientIds, setClientIds] = useState([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (source !== 'clients' || clients.length > 0) return
    // ALEA33 — TOUTES les pages (jamais les 50 premiers clients seulement).
    toutesLesPages(crmApi.getClients).then((res) => {
      const data = res.data
      setClients(Array.isArray(data) ? data : (data?.results ?? []))
    }).catch(() => setClients([]))
  }, [source, clients.length])

  const clientOptions = useMemo(
    () => clients.map((c) => ({ value: String(c.id), label: c.nom })),
    [clients],
  )

  const submit = async () => {
    if (!modeleId) { toast.error('Sélectionnez un modèle.'); return }
    if (source === 'csv' && !csvFile) { toast.error('Choisissez un fichier CSV.'); return }
    if (source === 'clients' && clientIds.length === 0) { toast.error('Sélectionnez au moins un client.'); return }
    setSaving(true)
    try {
      const res = await gedApi.envoyerLotSignature({
        modele: modeleId, libelle: libelle.trim(),
        csvFile: source === 'csv' ? csvFile : undefined,
        clientIds: source === 'clients' ? clientIds : undefined,
      })
      const lot = res.data
      const [reussi, bilan] = bilanDuLot(lot)
      if (reussi) toast.success(bilan)
      else toast.error(bilan)
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Nouvel envoi en masse</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <div>
            <Label>Modèle</Label>
            <Select value={modeleId} onValueChange={setModeleId}>
              <SelectTrigger aria-label="Choisir un modèle"><SelectValue placeholder="Choisir un modèle…" /></SelectTrigger>
              <SelectContent>
                {modeles.map((m) => <SelectItem key={m.id} value={String(m.id)}>{m.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Libellé du lot (optionnel)</Label>
            <Input aria-label="Libellé du lot" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
          </div>
          <div>
            <Label>Destinataires</Label>
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger aria-label="Choisir la source des destinataires"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="csv">Fichier CSV (nom, email, …)</SelectItem>
                <SelectItem value="clients">Sélection de clients CRM</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {source === 'csv' ? (
            <div>
              <Label htmlFor="envoi-masse-csv">Fichier CSV</Label>
              <Input
                id="envoi-masse-csv" type="file" accept=".csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              />
            </div>
          ) : (
            <div>
              <Label htmlFor="envoi-masse-clients">Clients</Label>
              <MultiSelect
                id="envoi-masse-clients"
                options={clientOptions}
                value={clientIds}
                onChange={setClientIds}
                placeholder="Choisir des clients…"
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={submit} disabled={saving}>{saving ? 'Envoi…' : 'Lancer l’envoi'}</Button>
        </DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}
