// F4 — Interventions (sorties chantier) : liste + kanban groupé par statut
// PROPRE de l'intervention (machine à états distincte du chantier et de
// STAGES.py). Même langage visuel que le kanban chantiers/leads : glisser pour
// changer de statut, réassignation du technicien, cartes portant client,
// ville, type, date prévue, équipe et statut. Tout le texte est en français.
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MapPin, CalendarDays, Users, Wrench } from 'lucide-react'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useSensor, useSensors } from '@dnd-kit/core'
import installationsApi from '../../api/installationsApi'
import crmApi from '../../api/crmApi'
import { useCanListAssignableUsers } from '../../hooks/useHasPermission'
import useDroitMetier from '../../features/sav/useDroitMetier'
import fetchAllPages from '../../utils/fetchAllPages'
import { hapticTap } from '../../lib/haptics'
// VX132 — anti-scintillement propagé : un Spinner nu clignotait sur tout
// chargement (même sous 300 ms). useDelayedLoading (déjà sur InstallationsPage)
// n'affiche rien tant que l'attente reste imperceptible.
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import PageErreurChargement from '../../components/PageErreurChargement'
import {
  INTERVENTION_STATUSES,
  INTERVENTION_STATUS_LABELS,
  INTERVENTION_STATUS_COLORS,
  interventionStatusLabel, interventionEtatLabel,
  INTERVENTION_TYPES,
  NO_TECH,
  raisonRefusStatut,
} from '../../features/installations/statuses'
import {
  Button,
  Badge,
  Spinner,
  EmptyState,
  Card,
  StatusPill,
  StatusAccentCard,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Textarea,
  toast,
  // EZ9 — bascule « Plein soleil » (écran terrain).
  SunlightToggle,
} from '../../ui'
import { useIsMobile } from '../../ui/ResponsiveDialog'
import { usePullToRefresh } from '../../ui/usePullToRefresh'
import {
  PreparationPanel, TrajetPanel, PhotosPanel,
} from '../../features/installations/InterventionFieldExecution'
import {
  SerialsPanel, ConsommationPanel, MemosPanel, ReservesPanel,
  ToolReturnPanel, SafetyPanel, FichePanel, CompteRenduButton, CodePanel,
} from '../../features/installations/InterventionCapturePanels'
// WIR264 — boutons « Partager » des deux liens publics (suivi + compte-rendu).
import InterventionLiensPublicsPanel from '../../features/installations/InterventionLiensPublicsPanel'
import { SignatureClientPanel } from '../../features/installations/SignatureClientPanel'
import { ecritureOuverte } from '../../features/installations/ecritures'
import OfflineSyncIndicator from '../../features/installations/offline/OfflineSyncIndicator'
import { dateHeureMaroc, formatDate } from '../../lib/format'
import { errorMessageFrom, toastWithUndo } from '../../lib/toast'
import { useConfirmDialog } from '../../ui/confirm'
import { direLigne, nomsDesCreneaux, porteUneCle } from '../../features/installations/nomsCreneaux'
import { useDeepLinkId } from '../../hooks/useDeepLinkId'
import { SelecteurVue } from '../../ui/SelecteurVue'
import { ColonneStatut, ItemsUtilisateurs, SelectReaffectation } from '../../ui/kanbanAffectation'
import { TableauLignes } from '../../ui/TableauDefilant'
import IndicateurTirerPourActualiser from '../../ui/IndicateurTirerPourActualiser'

// VX43 — repli « changer le statut au menu » sans drag, sous 768px : le
// glisser-déposer @dnd-kit (TouchSensor delay 150ms) reste utilisable au
// pouce, mais un menu <select> natif est une alternative sans ambigüité de
// geste sur les petits écrans (même besoin que StageMover côté leads).
function useIsMobileViewport() {
  return useIsMobile('(max-width: 767px)')
}

const TYPE_LABELS = Object.fromEntries(
  INTERVENTION_TYPES.map((t) => [t.value, t.label]))
const typeLabel = (k) => TYPE_LABELS[k] ?? k ?? '—'

// ACHT1529 — valider est un geste du bureau : l'écran ne l'offre que si le serveur sert
// `peut_valider` vrai. Sans lui, « Validée » n'est pas proposée et une intervention déjà
// validée se lit sans se changer. La date et l'annulation ne se changent pas sur cet écran.
const peutValider = (it) => it?.peut_valider === true && ecritureOuverte(it, 'valider')
// Le statut se lit sans se changer aussi quand le serveur refusera l'écriture à ce compte.
const statutFige = (it) => !ecritureOuverte(it, 'statut') || (it?.statut === 'validee' && !peutValider(it))
const statutsOfferts = (it) => INTERVENTION_STATUSES.filter((s) => s !== 'validee' || peutValider(it))

// Une équipe rentrée ne compte pas parmi celles qui sont sur place : « 0 · 1 rentrée ».
const compteColonne = (its) => {
  const rentrees = its.filter((it) => it.rentree_au_depot).length
  return rentrees ? `${its.length - rentrees} · ${rentrees} rentrée${rentrees > 1 ? 's' : ''}` : its.length
}

function InterventionCard({ it, users, onReassign, onChangeStatus }) {
  return (
    <StatusAccentCard accent={INTERVENTION_STATUS_COLORS[it.statut]}>
      <div className="kc-card-top">
        <span className="kc-card-ref">{it.installation_reference ?? `#${it.id}`}</span>
        <StatusPill status={it.statut} label={interventionEtatLabel(it)} dot={false} />
      </div>
      <div className="kc-card-sub">{it.client_nom ?? '—'}</div>
      <div className="kc-chips">
        <span className="kc-chip"><Wrench className="kc-chip-icon" aria-hidden="true" />{typeLabel(it.type_intervention)}</span>
        {it.site_ville && (
          <span className="kc-chip"><MapPin className="kc-chip-icon" aria-hidden="true" />{it.site_ville}</span>
        )}
        {formatDate(it.date_prevue) !== '—' && (
          <span className="kc-chip"><CalendarDays className="kc-chip-icon" aria-hidden="true" />{formatDate(it.date_prevue)}</span>
        )}
        {(it.equipe_noms?.length ?? 0) > 0 && (
          <span className="kc-chip"><Users className="kc-chip-icon" aria-hidden="true" />{it.equipe_noms.join(', ')}</span>
        )}
      </div>
      {/* VX43 — repli SANS glisser sous 768px : le glisser-déposer @dnd-kit
          reste actif (delay tactile 150ms), mais un <select> natif offre une
          alternative univoque au pouce, masqué en desktop (`sm:hidden`, comme
          le reste du repli mobile du DataTable). */}
      {onChangeStatus && !statutFige(it) && (
        <div className="kc-status-mover sm:hidden"
             onPointerDown={(e) => e.stopPropagation()}
             onTouchStart={(e) => e.stopPropagation()}
             onClick={(e) => e.stopPropagation()}>
          <label className="sr-only" htmlFor={`kc-status-${it.id}`}>
            Changer le statut de {it.client_nom || it.installation_reference || `l'intervention #${it.id}`}
          </label>
          <select
            id={`kc-status-${it.id}`}
            className="form-control h-8 w-full rounded-md border border-input bg-card px-2 text-xs"
            value={it.statut}
            onChange={(e) => onChangeStatus(it, e.target.value)}
          >
            {statutsOfferts(it).map((s) => (
              <option key={s} value={s}>{INTERVENTION_STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
      )}
      {/* T4-J3 — le menu n'existe que pour qui reçoit la liste des comptes ; sinon le nom, en texte. */}
      {!users?.length && <p className="kc-card-sub">Technicien : {it.technicien_nom || 'à renseigner'}</p>}
      {onReassign && users?.length > 0 && (
        <SelectReaffectation valeur={it.technicien} users={users} label="Technicien"
          onChange={(tech) => onReassign(it, tech)} />
      )}
    </StatusAccentCard>
  )
}

function DraggableCard({ it, users, onReassign, onChangeStatus }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: it.id, data: { it }, disabled: statutFige(it),
  })
  return (
    <div ref={setNodeRef}
         className={isDragging ? 'kb-drag-wrap kb-drag-source' : 'kb-drag-wrap'}
         {...listeners} {...attributes}>
      <InterventionCard it={it} users={users} onReassign={onReassign} onChangeStatus={onChangeStatus} />
    </div>
  )
}

function KanbanView({ items, onOpen, onChangeStatus, users, onReassign }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
  )
  const [active, setActive] = useState(null)

  const columns = useMemo(() => {
    const byCol = Object.fromEntries(INTERVENTION_STATUSES.map((s) => [s, []]))
    for (const it of items ?? []) {
      if (byCol[it.statut]) byCol[it.statut].push(it)
      else byCol[INTERVENTION_STATUSES[0]].push(it)
    }
    return INTERVENTION_STATUSES.map((s) => ({
      key: s,
      label: INTERVENTION_STATUS_LABELS[s],
      color: INTERVENTION_STATUS_COLORS[s],
      items: byCol[s],
      compte: compteColonne(byCol[s]),
    }))
  }, [items])

  const handleDragEnd = ({ active: a, over }) => {
    setActive(null)
    const it = a.data.current?.it
    if (it && over && over.id !== it.statut) onChangeStatus?.(it, over.id)
  }

  return (
    <DndContext sensors={sensors}
                onDragStart={({ active: a }) => setActive(a.data.current?.it ?? null)}
                onDragEnd={handleDragEnd}
                onDragCancel={() => setActive(null)}>
      <div className="kb-board">
        {columns.map((col) => (
          <ColonneStatut key={col.key} col={col} vide="Aucune intervention">
            {col.items.map((it) => (
              <div key={it.id} onClick={() => onOpen?.(it)}>
                <DraggableCard it={it} users={users} onReassign={onReassign} onChangeStatus={onChangeStatus} />
              </div>
            ))}
          </ColonneStatut>
        ))}
      </div>
      <DragOverlay>
        {active ? (
          <div className="kb-drag-overlay"><InterventionCard it={active} /></div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function ListView({ items, onOpen }) {
  if (!items.length) {
    return (
      <Card className="p-0">
        <EmptyState
          title="Aucune intervention"
          description="Les interventions se créent depuis la fiche d'un chantier."
          className="border-0"
        />
      </Card>
    )
  }
  return (
    <TableauLignes enveloppe="table-scroll" className="data-table"
      tete={(
        <thead>
          <tr>
            <th>Chantier</th>
            <th>Client</th>
            <th className="m-hide">Ville</th>
            <th>Type</th>
            <th className="m-hide">Date prévue</th>
            <th className="m-hide">Équipe</th>
            <th>Statut</th>
          </tr>
        </thead>
      )}>
      {items.map((it) => (
        <tr key={it.id} className="lv-row" onClick={() => onOpen(it)} style={{ cursor: 'pointer' }}>
          <td data-label="Chantier">{it.installation_reference ?? `#${it.id}`}</td>
          <td data-label="Client">{it.client_nom ?? '—'}</td>
          <td data-label="Ville" className="m-hide">{it.site_ville ?? '—'}</td>
          <td data-label="Type">{typeLabel(it.type_intervention)}</td>
          <td data-label="Date prévue" className="m-hide">{formatDate(it.date_prevue)}</td>
          <td data-label="Équipe" className="m-hide">{(it.equipe_noms ?? []).join(', ') || '—'}</td>
          <td data-label="Statut">
            <StatusPill status={it.statut} label={interventionEtatLabel(it)} dot={false} />
          </td>
        </tr>
      ))}
    </TableauLignes>
  )
}

// AERR29/172 — Terminée / Validée résolvent le ticket SAV lié : confirmation nommée (kanban + fiche).
function confirmerStatutFinal(confirm, it, statut) {
  if (statut !== 'terminee' && statut !== 'validee') return true
  const nom = it.reference ?? it.installation_reference ?? `#${it.id}`
  const label = interventionStatusLabel(statut)
  return confirm({ title: `Passer ${nom} à « ${label} » ?`, confirmLabel: 'Confirmer', cancelLabel: 'Annuler',
    description: `${nom} passera à « ${label} » : le ticket SAV lié sera résolu.`, destructive: false })
}

// Le champ et son bouton vont ensemble : le parent ne les pose pas si le serveur refusera la note.
// Le brouillon vit dans la fiche : changer d'onglet démonte ce champ sans perdre la note.
function AjoutNote({ interventionId, note, setNote, onAjoutee }) {
  const [busy, setBusy] = useState(false)
  const addNote = async () => {
    const body = note.trim()
    if (!body) return
    setBusy(true)
    try {
      await installationsApi.noterIntervention(interventionId, body)
      setNote('')
      await onAjoutee()
      toast.success('Note ajoutée.')
    } catch {
      toast.error('Note non enregistrée — réessayez.')
    } finally { setBusy(false) }
  }
  return (
    <>
      <Textarea value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="Ajouter une note…" rows={2} />
      <Button size="sm" onClick={addNote} disabled={busy || !note.trim()}>
        Ajouter la note
      </Button>
    </>
  )
}

function DetailSheet({ intervention, users, onClose, onChanged }) {
  const { confirm } = useConfirmDialog()
  const [hist, setHist] = useState([])
  const [creneaux, setCreneaux] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  // VX225 — raison de blocage EXACTE renvoyée par le backend
  // (`transition_block_reason`, field_services.py) sur un 400 de changement
  // de statut ; jusqu'ici jetée à la poubelle par un `catch` muet (patron
  // déjà correct dans ChantierGateTimeline pour les gates chantier).
  const [statutBlockReason, setStatutBlockReason] = useState(null)
  // VX43 — bottom-sheet sous 768px (glisser-vers-le-bas-pour-fermer inclus
  // nativement par Sheet.jsx pour side="bottom") ; tiroir latéral inchangé
  // sur desktop.
  const isMobile = useIsMobileViewport()

  useEffect(() => {
    let alive = true
    installationsApi.getInterventionHistorique(intervention.id)
      .then((r) => { if (alive) setHist(r.data ?? []) })
      .catch(() => { if (alive) setHist([]) })
    return () => { alive = false }
  }, [intervention.id])

  // Les noms des créneaux ne sont lus que si une ligne en porte encore la clé.
  const aNommer = creneaux === null && hist.some((e) => porteUneCle(e.body))
  useEffect(() => {
    if (!aNommer) return undefined
    let alive = true
    Promise.resolve().then(() => installationsApi.getPhotos(intervention.id))
      .then((r) => { if (alive) setCreneaux(nomsDesCreneaux(r?.data)) })
      .catch(() => { if (alive) setCreneaux({}) })
    return () => { alive = false }
  }, [aNommer, intervention.id])

  const reloadHist = () =>
    installationsApi.getInterventionHistorique(intervention.id)
      .then((r) => setHist(r.data ?? [])).catch(() => {})

  const setStatut = async (statut) => {
    if (!(await confirmerStatutFinal(confirm, intervention, statut))) return
    setBusy(true)
    setStatutBlockReason(null)
    try {
      await installationsApi.updateIntervention(
        intervention.id, { statut }, { suppressErrorToast: true })
      toast.success('Statut mis à jour.')
      hapticTap()
      await reloadHist()
      onChanged?.()
    } catch (err) {
      // VX225 — le 400 porte {statut:[raisons]} (transition_block_reason) :
      // rendre le message EXACT du serveur sous le sélecteur, toast générique
      // en repli seulement si le corps ne contient pas de raisons exploitables.
      const raison = raisonRefusStatut(err)
      if (raison) {
        setStatutBlockReason([raison])
      } else {
        toast.error('Impossible de changer le statut.')
      }
    } finally { setBusy(false) }
  }

  const setTech = async (v) => {
    setBusy(true)
    try {
      await installationsApi.updateIntervention(
        intervention.id, { technicien: v === NO_TECH ? null : v }, { suppressErrorToast: true })
      toast.success('Technicien mis à jour.')
      onChanged?.()
    } catch (err) {
      toast.error(errorMessageFrom(err, 'Impossible de réassigner.'))
    } finally { setBusy(false) }
  }

  const techValue = intervention.technicien ? String(intervention.technicien) : NO_TECH

  // Badges d'alerte F5/F8 sur les onglets : préparation non confirmée, photos
  // obligatoires manquantes.
  const prepPct = intervention.preparation_completion
  const photosManquantes = intervention.photos_obligatoires_manquantes ?? 0

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className={isMobile ? 'max-h-[85vh] w-full overflow-y-auto' : 'w-full sm:max-w-md overflow-y-auto'}
      >
        <SheetHeader>
          <SheetTitle>
            {typeLabel(intervention.type_intervention)} — {intervention.installation_reference ?? `#${intervention.id}`}
          </SheetTitle>
        </SheetHeader>

        {/* N91/F21 — état de la synchro terrain hors-ligne (silencieux si en
            ligne et file vide). */}
        <OfflineSyncIndicator />

        <Tabs defaultValue="detail" className="mt-2">
          <TabsList className="flex w-full justify-start overflow-x-auto">
            <TabsTrigger value="detail" className="shrink-0">Détail</TabsTrigger>
            <TabsTrigger value="preparation" className="shrink-0">
              Préparation
              {!intervention.preparation_confirmee && prepPct != null && (
                <Badge tone="warning" className="ml-1.5">{prepPct}%</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="trajet" className="shrink-0">Trajet</TabsTrigger>
            <TabsTrigger value="securite" className="shrink-0">Sécurité</TabsTrigger>
            <TabsTrigger value="fiche" className="shrink-0">Fiche</TabsTrigger>
            <TabsTrigger value="photos" className="shrink-0">
              Photos
              {photosManquantes > 0 && (
                <Badge tone="danger" className="ml-1.5">{photosManquantes}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="serie" className="shrink-0">N° série</TabsTrigger>
            <TabsTrigger value="conso" className="shrink-0">Consommé</TabsTrigger>
            <TabsTrigger value="memos" className="shrink-0">Mémos</TabsTrigger>
            <TabsTrigger value="reserves" className="shrink-0">Réserves</TabsTrigger>
            <TabsTrigger value="signature" className="shrink-0">Signature</TabsTrigger>
            <TabsTrigger value="outils" className="shrink-0">Outils</TabsTrigger>
          </TabsList>

          <TabsContent value="preparation">
            <PreparationPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="trajet">
            <TrajetPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="securite">
            <SafetyPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="fiche">
            <FichePanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="photos">
            <PhotosPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="serie">
            <SerialsPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="conso">
            <ConsommationPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="memos">
            <MemosPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="reserves">
            <ReservesPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="signature">
            <SignatureClientPanel intervention={intervention} onChanged={onChanged} />
          </TabsContent>
          <TabsContent value="outils">
            <div className="flex flex-col gap-3 py-2">
              <CompteRenduButton intervention={intervention} />
              <InterventionLiensPublicsPanel intervention={intervention} />
              <ToolReturnPanel intervention={intervention} onChanged={onChanged} />
              <CodePanel intervention={intervention} />
            </div>
          </TabsContent>

          <TabsContent value="detail">
        <div className="flex flex-col gap-4 py-2 text-sm">
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground">Client</span>
            <span>{intervention.client_nom ?? '—'}</span>
          </div>
          {intervention.site_ville && (
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground">Ville</span>
              <span>{intervention.site_ville}</span>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground">Date prévue</span>
            <span>{formatDate(intervention.date_prevue)}</span>
          </div>
          {(intervention.equipe_noms?.length ?? 0) > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground">Équipe</span>
              <span>{intervention.equipe_noms.join(', ')}</span>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground">Statut</span>
            {statutFige(intervention) ? (
              <StatusPill status={intervention.statut} label={interventionEtatLabel(intervention)}
                          dot={false} className="self-start" />
            ) : (
              <Select value={intervention.statut} onValueChange={setStatut} disabled={busy}>
                <SelectTrigger aria-label="Statut">
                  {intervention.rentree_au_depot
                    ? <SelectValue>{interventionEtatLabel(intervention)}</SelectValue> : <SelectValue />}
                </SelectTrigger>
                <SelectContent>
                  {statutsOfferts(intervention).map((s) => (
                    <SelectItem key={s} value={s}>{INTERVENTION_STATUS_LABELS[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {intervention.rentree_au_depot && (
              <span className="text-xs text-muted-foreground">Équipe rentrée au dépôt : la journée est finie, l'intervention reste ouverte.</span>
            )}
            {statutBlockReason?.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-xs text-destructive" role="alert">
                {statutBlockReason.map((r) => <li key={r}>• {r}</li>)}
              </ul>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground">Technicien</span>
            {!users?.length ? <span className="font-medium">{intervention.technicien_nom || 'à renseigner'}</span> : (
            <Select value={techValue} onValueChange={setTech} disabled={busy}>
              <SelectTrigger aria-label="Technicien">
                <SelectValue placeholder="— Technicien —" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_TECH}>— Technicien —</SelectItem>
                <ItemsUtilisateurs users={users} />
              </SelectContent>
            </Select>)}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground">Historique</span>
            {hist.length === 0
              ? <span className="text-muted-foreground">Aucune activité.</span>
              : (
                <ul className="flex flex-col gap-2">
                  {hist.map((e) => (
                    <li key={e.id} className="rounded border border-border p-2">
                      <div className="text-xs text-muted-foreground">
                        {e.user_nom ?? '—'} · {dateHeureMaroc(e.created_at)}
                      </div>
                      <div>
                        {e.kind === 'modification'
                          ? `${e.field_label} : ${e.old_value} → ${e.new_value}`
                          : direLigne(e.body, creneaux)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            {ecritureOuverte(intervention, 'noter') && (
              <AjoutNote interventionId={intervention.id} note={note} setNote={setNote} onAjoutee={reloadHist} />
            )}
          </div>
        </div>
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}

const VIEW_KEY = 'taqinor.interventions.view'
const VALID_VIEWS = ['liste', 'kanban']

export default function InterventionsPage() {
  // ADRG139 — `installations/interventions/` : lecture du module (LectureDuModule) ; sinon 403.
  const peutLire = useDroitMetier('installation_voir')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(peutLire)
  const [error, setError] = useState(null)
  const [users, setUsers] = useState([])
  const peutAssignables = useCanListAssignableUsers()  // ADRG113/ADRG134 — sinon 403 (Technicien)
  const [selected, setSelected] = useState(null)
  const [fStatut, setFStatut] = useState('')
  const [fType, setFType] = useState('')

  // CHT8 — lien interne partageable : /interventions?id=<pk> ouvre la fiche
  // de l'intervention ciblée (état DÉRIVÉ, aucun effet — même patron ?id= que
  // InstallationsPage.jsx:343). Prérequis des liens de notification CHT9
  // (règle WIR176 : jamais un paramètre qu'aucune page ne lit).
  const [searchParams, setSearchParams] = useSearchParams()
  const { wantedId, deepItem, clearDeepLink } = useDeepLinkId(searchParams, setSearchParams, items)
  // id demandé mais introuvable (une fois le chargement terminé) : EmptyState
  // inline plutôt qu'un panneau vide ou une page blanche.
  // ACHT62 — un id absent de la liste chargée est résolu par `getIntervention(id)`
  // (jamais « introuvable » avant la réponse du serveur).
  const [deepRemote, setDeepRemote] = useState(null)
  useEffect(() => {
    if (!wantedId || loading || deepItem) return undefined
    let off = false
    const id = String(wantedId)
    Promise.resolve().then(() => installationsApi.getIntervention(id))
      .then((r) => { if (!off) setDeepRemote({ id, item: r?.data ?? null }) })
      .catch(() => { if (!off) setDeepRemote({ id, item: null }) })
    return () => { off = true }
  }, [wantedId, loading, deepItem])
  const remote = deepRemote && deepRemote.id === String(wantedId) ? deepRemote : null
  const deepFound = deepItem ?? remote?.item ?? null
  const deepMissing = !!wantedId && !loading && !deepFound && remote !== null
  // Panneau ouvert : sélection manuelle OU intervention ciblée par le lien profond.
  const detailItem = selected ?? deepFound
  const closeDetail = () => { setSelected(null); clearDeepLink() }

  const [view, setView] = useState(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY)
      return VALID_VIEWS.includes(saved) ? saved : 'kanban'
    } catch { return 'kanban' }
  })
  useEffect(() => {
    try { localStorage.setItem(VIEW_KEY, view) } catch { console.warn('InterventionsPage (closeDetail) : stockage indisponible') }
  }, [view])

  // Récupère sans toucher `loading` de façon synchrone (compat règle hooks) :
  // l'état initial est déjà `true`, et un rafraîchissement de fond ne fait pas
  // clignoter le spinner du kanban.
  // ACHT65 — `?installation=<id>` (lien « photos de l'intervention » de la fiche
  // chantier) : filtre serveur existant `installation`.
  const installationFiltre = searchParams.get('installation')
  const fetchData = () => fetchAllPages((page, { page_size: pageSize } = {}) =>
    installationsApi.getInterventions({
      page, page_size: pageSize, ...(installationFiltre ? { installation: installationFiltre } : {}),
    }).then((r) => r.data))
    .then((rows) => { setItems(Array.isArray(rows) ? rows : (rows?.results ?? [])); setError(null) })
    .catch(() => setError('Impossible de charger les interventions. Réessayez.'))
    .finally(() => setLoading(false))
  const reload = () => { setLoading(true); return fetchData() }
  useEffect(() => { if (peutLire) fetchData() }, [installationFiltre, peutLire]) // eslint-disable-line react-hooks/exhaustive-deps -- fetchData relu à chaque changement du filtre chantier (ACHT65, D-ENF22)
  useEffect(() => {
    if (!peutAssignables) return
    crmApi.getAssignableUsers()
      .then((r) => setUsers(r.data?.results ?? r.data ?? [])).catch(() => {})
  }, [peutAssignables])

  const filtered = useMemo(() => (items ?? []).filter((it) =>
    (!fStatut || it.statut === fStatut)
    && (!fType || it.type_intervention === fType)
  ), [items, fStatut, fType])

  const { confirm } = useConfirmDialog()
  const patchStatus = async (it, statut) => {
    // ACHT1529 — la colonne « Validée » reste visible : un dépôt sans le droit se refuse ici.
    if (!statutsOfferts(it).includes(statut)) {
      toast.error('Seul le bureau valide une intervention.')
      return
    }
    // AERR29 — Terminée / Validée résolvent le ticket SAV lié (sans retour) :
    // confirmation nommée ; les autres statuts : appliqué + « Annuler » (inverse).
    const nom = it.reference ?? it.installation_reference ?? `#${it.id}`
    const label = interventionStatusLabel(statut)
    const final = statut === 'terminee' || statut === 'validee'
    if (!(await confirmerStatutFinal(confirm, it, statut))) return
    const avant = it.statut
    // Optimiste : reflète immédiatement, recharge en arrière-plan.
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, statut } : x)))
    // ACHT61 — même raison que la fiche, UN seul toast (pont axios coupé).
    installationsApi.updateIntervention(it.id, { statut }, { suppressErrorToast: true })
      .then(() => {
        if (final) toast.success('Statut mis à jour.')
        else toastWithUndo({ message: `${nom} passée à « ${label} ».`, onUndo: () => installationsApi
          .updateIntervention(it.id, { statut: avant }).catch(() => toast.error('Annulation impossible.')).finally(fetchData) })
        fetchData()
      })
      .catch((err) => {
        toast.error(raisonRefusStatut(err) ?? 'Changement de statut impossible.')
        fetchData()
      })
  }
  const reassign = (it, technicien) => {
    // Optimiste : reflète immédiatement, puis resynchronise. En cas d'échec on
    // recharge (rollback) pour que le Select ne reste pas sur le technicien
    // choisi alors que le serveur garde l'ancien.
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, technicien } : x)))
    installationsApi.updateIntervention(it.id, { technicien }, { suppressErrorToast: true })
      .then(() => { toast.success('Technicien mis à jour.'); fetchData() })
      .catch((err) => { toast.error(errorMessageFrom(err, 'Réassignation impossible.')); fetchData() })
  }

  // VX43 — pull-to-refresh maison : `overscroll-behavior: contain` a coupé le
  // rubber-band natif sans rien remettre à sa place. Relance `fetchData` (pas
  // `reload` — un rafraîchissement de fond ne doit pas faire clignoter la vue).
  // Appelé AVANT tout early-return : les hooks doivent s'exécuter dans le même
  // ordre à chaque rendu (rules-of-hooks).
  const { containerProps, pullDistance, refreshing } = usePullToRefresh(fetchData)
  // VX132 — anti-scintillement : rien tant que l'attente reste imperceptible
  // (< 300 ms), un spinner discret seulement si elle se prolonge vraiment.
  const { showSpinner } = useDelayedLoading(loading)

  if (loading) {
    return (
      <div className="page lp-page">
        {showSpinner && (
          <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
            <Spinner /> Chargement des interventions…
          </div>
        )}
      </div>
    )
  }
  // AERR34 — l'erreur ne couvre l'écran QUE si rien n'est chargé ; une relecture
  // de fond rejetée (après un geste, tirer-pour-actualiser) garde la liste.
  if (error && items.length === 0) {
    return <PageErreurChargement title="Impossible de charger les interventions" error={error} onRetry={reload} />
  }

  return (
    <div className="page lp-page overflow-y-auto" {...containerProps}>
      <IndicateurTirerPourActualiser pullDistance={pullDistance} refreshing={refreshing} />
      {error && (
        <div role="alert" className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <span className="flex-1">Liste pas à jour — la relecture a échoué.</span>
          <Button size="sm" variant="outline" onClick={fetchData}>Réessayer</Button>
        </div>
      )}
      <div className="page-header lp-header">
        <h2 className="flex items-center gap-2">
          Interventions
          <Badge tone="primary">{filtered.length}</Badge>
        </h2>
        <div className="page-header-actions lp-header-actions flex flex-wrap items-center gap-2">
          {/* EZ9 — même bascule que « Ma journée » : un seul réglage persisté. */}
          <SunlightToggle />
          <Select value={fStatut || '__all__'}
                  onValueChange={(v) => setFStatut(v === '__all__' ? '' : v)}>
            <SelectTrigger className="h-9 w-40" aria-label="Filtrer par statut">
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Tous les statuts</SelectItem>
              {INTERVENTION_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{INTERVENTION_STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={fType || '__all__'}
                  onValueChange={(v) => setFType(v === '__all__' ? '' : v)}>
            <SelectTrigger className="h-9 w-44" aria-label="Filtrer par type">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Tous les types</SelectItem>
              {INTERVENTION_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SelecteurVue view={view} onChange={setView}
            options={[
              { value: 'liste', label: 'Liste' },
              { value: 'kanban', label: 'Kanban' },
            ]} />
        </div>
      </div>

      {/* CHT8 — ?id=<pk> introuvable : EmptyState inline (jamais une page
          blanche, règle WIR176). */}
      {deepMissing && (
        <EmptyState
          title="Intervention introuvable"
          description="L'intervention de ce lien n'existe plus ou n'est pas accessible."
          action={<Button size="sm" variant="outline" onClick={clearDeepLink}>Fermer</Button>}
          className="my-2 border-warning/40"
        />
      )}

      <div className="lp-view-area">
        {view === 'liste' && <ListView items={filtered} onOpen={setSelected} />}
        {view === 'kanban' && (
          <KanbanView items={filtered} onOpen={setSelected}
                      onChangeStatus={patchStatus} users={users} onReassign={reassign} />
        )}
      </div>

      {detailItem && (
        <DetailSheet
          intervention={filtered.find((x) => x.id === detailItem.id) ?? detailItem}
          users={users}
          onClose={closeDetail}
          onChanged={fetchData}
        />
      )}
    </div>
  )
}
