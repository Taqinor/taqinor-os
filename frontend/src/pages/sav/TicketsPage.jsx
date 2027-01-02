import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import useStatutConfig from '../../features/parametres/useStatutConfig'
import { useDispatch, useSelector } from 'react-redux'
import {
  Ticket as TicketIcon, AlertTriangle, RotateCcw,
  CalendarDays,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
// APX31 — MÊME garde champ-de-saisie que la file J/K des leads (LW) : une
// seule définition dans tout l'ERP, jamais une copie locale.
import { isTypingTarget } from '../../providers/shortcuts'
import { dialogueParDessus } from '../../providers/focusedRecordShortcuts'
import { fetchTickets } from '../../features/sav/store/ticketsSlice'
import savApi from '../../api/savApi'
import { useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import useDroitMetier from '../../features/sav/useDroitMetier' // ACSV62 / ADRG39
import { buildCopyTSVAction } from '../../ui/datatable/BulkActionBar'
// NTUX37 — toast « Annuler » (NTUX6) après une édition en masse réussie.
import { notifyBulkUpdateWithUndo } from '../../ui/datatable/notifyBulkUpdateWithUndo'
import {
  EMPTY_TICKET_FILTERS,
  TICKET_STATUSES,
  TICKET_PRIORITES,
  prioriteBulkLabel,
  filterTickets,
  sortTickets,
  statusLabel,
  statusCountsIndependants, filtresToutesColonnes,
  filtresPourStatut, descriptionListeVide,
} from '../../features/sav/ticketStatuses'
import {
  TooltipProvider,
  Button,
  Badge,
  EmptyState,
  confirmLeaveIfDirty, isAnyFormDirty,
  DataTable,
  toast,
} from '../../ui'
import {
  annulerEditionStatut, executerEditionStatut,
} from './ticketsLogique'
import { TicketCalendarView } from './TicketCalendarView'
import { BandeauListePasAJour, ErreurChargement, SqueletteListe, TicketsReserves } from './SavCommun'
import { useServerSavedViews } from '../../features/uxviews/useServerSavedViews'
import ViewsManagerPopover from '../../features/uxviews/ViewsManagerPopover'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { useDeepLinkId } from '../../hooks/useDeepLinkId'
import {
  StatutPill,
  BadgeARenseigner,
  PrioriteBadge,
  TicketDelai,
} from '../../components/sav/TicketBadges'
import { TicketDetail } from '../../components/sav/TicketDetail'
import { VuesTickets, ComptesStatut } from '../../components/sav/VuesTickets'
import { EnteteTickets } from '../../components/sav/EnteteTickets'
import { COLONNES_TICKETS, COLONNES_AU_DEPART } from '../../components/sav/colonnesTickets'
import { useVuesTickets } from '../../components/sav/vuesTickets'
import { useFiltresTickets } from '../../components/sav/useFiltresTickets'
import { BarreFiltresTickets } from '../../components/sav/BarreFiltresTickets'
import { appliquerLot } from '../../components/sav/actionsLotTickets'
import { AffecterDaterDialog } from '../../components/sav/AffecterDaterDialog'
import { FileMessages } from '../../components/sav/MessageClient'

// WIR21 — vues sauvegardées côté serveur (apps.uxviews.SavedView, NTUX1/2).
const TP_ECRAN = 'sav.tickets'

// XS-S9 — cibles de la table partagée, agrandies depuis cet écran : 24 px
// partout, 44 px au téléphone (la case garde 24 px, sa zone tactile déborde).
const CIBLES_TABLE = [
  '[&_th_button]:min-h-6 [&_[role=checkbox]]:relative [&_[role=checkbox]]:size-6',
  'max-sm:[&_[role=checkbox]]:min-h-6 max-sm:[&_[role=checkbox]]:after:absolute',
  'max-sm:[&_[role=checkbox]]:after:-inset-2.5 max-sm:[&_button:not([role=checkbox])]:min-w-11',
  // Marges de cellule resserrées : toutes les colonnes tiennent à 1440 px.
  '[&_td]:px-2 [&_th]:px-2',
  // Carte du téléphone : les libellés répétés restent pour les lecteurs d'écran.
  '[&_[data-dt-cards]_.justify-between>span:first-child]:sr-only',
].join(' ')

// L295 — colonne Kanban (un statut) : cartes ticket cliquables, couleur de
// statut (mot + icône) en bandeau de tête. Ordre funnel garanti par
// l'appelant (TICKET_STATUSES). Couleur jamais le seul signal — le libellé reste.
export function KanbanColumn({ statut, tickets, onSelect }) {
  return (
    <div className="flex w-64 shrink-0 flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-border bg-card px-2.5 py-1.5">
        <StatutPill statut={statut} />
        <span className="text-xs text-muted-foreground">{tickets.length}</span>
      </div>
      <div className="flex flex-col gap-2">
        {tickets.length === 0 && <p className="px-1 text-xs text-muted-foreground">—</p>}
        {tickets.map((t) => (
          <button key={t.id} type="button" onClick={() => onSelect(t)}
                  className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-2.5 text-left text-sm hover:border-primary/40">
            <span className="flex items-center gap-1.5 font-medium">
              {t.reference}
              {t.annule && <Badge tone="neutral">Annulé</Badge>}
            </span>
            <span className="text-xs text-muted-foreground">{t.client_nom ?? '—'}</span>
            <span className="flex flex-wrap items-center gap-1">
              <PrioriteBadge value={t.priorite} />
              {/* APX30 — l'échéance est visible sur la CARTE aussi, pas
                  seulement en ligne : c'est la vue du terrain. */}
              <TicketDelai ticket={t} />
              <BadgeARenseigner ticket={t} />
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default function TicketsPage() {
  // VX82 — titre d'onglet dédié (chrome navigateur vivant).
  useDocumentTitle('Tickets SAV')
  // APAR54 — libellés de statuts réglés dans Paramètres › Statuts.
  useStatutConfig('sav')
  const dispatch = useDispatch()
  const { items, loading, error, refuse } = useSelector((s) => s.tickets)
  const [selected, setSelected] = useState(null)
  const [searchParams, setSearchParams] = useSearchParams()
  // XS-S3 / XS-S8 — vue et filtres lus dans l'adresse (retour de fiche, rechargement).
  const { filtres: filters, setFilters, setF, effacer, actifs: hasFilters, vue, choisirVue } = useFiltresTickets(searchParams, setSearchParams)
  const [view, setView] = useState('table') // L295/ZMFG3 — 'table' | 'kanban' | 'calendrier'
  // VX172 — pending visible sur « Exporter Excel » (VX49 pose déjà le toast
  // d'erreur ; ceci ajoute juste l'état chargement manquant).
  // WIR21 — vues sauvegardées côté serveur (remplace le localStorage FG11 :
  // vues EQUIPE désormais visibles par l'équipe, cf. ViewsManagerPopover).
  const { createView: createTicketView } = useServerSavedViews(TP_ECRAN)
  // PACT174 — l'assistant ne propose « Partagée à l'équipe » qu'aux rôles qui
  // ont réellement ce droit (SavedViewViewSet répond 403 sinon).
  const peutPartagerVue = useIsAdminOrResponsable(), peutLire = useDroitMetier('sav_voir'), peutGerer = useDroitMetier('sav_gerer'), peutReassigner = useDroitMetier('sav_reassign'), peutLireChantiersListe = useDroitMetier('installation_voir') // ADRG22 ; T4-U2-016
  const saveCurrentTicketView = () => {
    const name = window.prompt('Nom de la vue enregistrée :')
    const trimmed = (name || '').trim()
    if (!trimmed) return
    createTicketView({
      nom: trimmed, configuration: { filters }, visibilite: 'PERSONNELLE',
    }).catch(() => toast.error('Enregistrement de la vue impossible.'))
  }
  const applyTicketView = (configuration) => {
    if (configuration?.filters) setFilters({ ...EMPTY_TICKET_FILTERS, ...configuration.filters })
  }

  const reload = () => dispatch(fetchTickets())
  // ENF28 — l'effet-événement lit toujours la fonction courante (dépendances = déclencheurs).
  const chargerAuMontage = useEffectEvent(reload)
  useEffect(() => { chargerAuMontage() }, [])

  // VX79 — lien interne partageable : /sav?id=<pk> ouvre la fiche du ticket
  // ciblé (patron ?lead= de LeadsPage — état DÉRIVÉ, aucun effet). Fermer retire
  // le paramètre pour ne pas ré-ouvrir la fiche. Un id absent des tickets
  // chargés est signalé par un EmptyState inline (jamais une page blanche).
  // Un ticket hors de la liste chargée (accès par l'assistant, portée de la fiche plus large) est lu par son id.
  const { wantedId, deepItem: deepTicket, deepLoading, clearDeepLink } = useDeepLinkId(searchParams, setSearchParams, items, { fetchById: (id) => savApi.getTicket(id), chargement: loading })
  const deepMissing = !!wantedId && !loading && !deepLoading && !deepTicket

  // Panneau ouvert : sélection manuelle OU ticket ciblé par le lien profond.
  const detailTicket = selected ?? deepTicket
  const closeDetail = () => { setSelected(null); clearDeepLink() }

  const technicienOptions = useMemo(
    () => [...new Set(items.map((it) => it.technicien_nom).filter(Boolean))].sort(),
    [items])
  // XS-S3 — les lignes d'une vue et ses nombres viennent du serveur.
  const { lignes, compteurs, enCours: vueEnCours, enErreur: vueEnErreur, relire: relireVue } = useVuesTickets(vue, items)

  // Une vue fixe son propre périmètre : le filtre « ouverts » par défaut ne la rogne pas.
  const rows = useMemo(
    () => sortTickets(filterTickets(lignes, (vue && { ...filters, ouvert: 'tous' })
      || (view === 'kanban' && filtresToutesColonnes(filters)) || filters), 'statut', 'asc'),
    [lignes, vue, view, filters])

  // L306/L314 — comptes par statut (ordre funnel) ; ACSV106 : hors filtres statut/ouverts.
  const counts = useMemo(() => statusCountsIndependants(lignes, filters), [lignes, filters])

  /* APX31 — J/K + Entrée/Échap sur la liste des tickets.
     -------------------------------------------------------------------------
     Le patron existe déjà côté leads (LW, `LeadWorkspace.jsx`) mais AUCUNE
     navigation clavier de liste n'existait côté SAV — or c'est l'agent qui en
     traite 40 par jour qui en a le plus besoin. Mêmes gardes que LW :
     `isTypingTarget` (on ne vole jamais une touche à un champ de saisie) et
     aucun modificateur (⌘/Ctrl/Alt restent aux raccourcis du navigateur).
       J = ticket suivant · K = précédent · Entrée = ouvrir · Échap = fermer.
     J/K DÉPLACENT la sélection dans la liste FILTRÉE et TRIÉE affichée
     (`rows`), donc ce que le clavier parcourt est exactement ce que l'œil voit.
     Effet AVEC dep array (jamais un ré-abonnement à chaque rendu). */
  // AERR25 — UN seul point de changement de sélection (ligne, kanban,
  // calendrier, J/K), gardé par la saisie non enregistrée de la fiche.
  const selectionner = useCallback((row) => {
    if (row?.id === detailTicket?.id) setSelected(row)
    else confirmLeaveIfDirty(isAnyFormDirty()).then((ok) => ok && setSelected(row))
  }, [detailTicket])
  const deplacerSelection = useCallback((pas) => {
    if (!rows.length) return
    const i = detailTicket ? rows.findIndex((r) => r.id === detailTicket.id) : -1
    // Aucune sélection : J entre par le haut, K par le bas.
    const cible = i < 0
      ? (pas > 0 ? 0 : rows.length - 1)
      : Math.min(Math.max(i + pas, 0), rows.length - 1)
    selectionner(rows[cible])
  }, [rows, detailTicket, selectionner])

  // `closeDetail` est recréé à chaque rendu (fermeture + nettoyage d'URL) :
  // l'effet-événement en lit toujours la version courante.
  const fermerDetail = useEffectEvent(() => closeDetail())
  // AERR27 — racine de la page : une boîte posée par-dessus fait taire J/K/Entrée/Échap.
  const racineRef = useRef(null)
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.defaultPrevented) return
      if (isTypingTarget(e.target) || dialogueParDessus(racineRef.current)) return
      if (e.target?.closest?.('[role="listbox"], [role="menu"]')) return
      if (e.key === 'j' || e.key === 'J') { e.preventDefault(); deplacerSelection(1) }
      else if (e.key === 'k' || e.key === 'K') { e.preventDefault(); deplacerSelection(-1) }
      else if (e.key === 'Enter' && !detailTicket && rows.length && !e.target?.closest?.('button, a, [role="button"]')) {
        // Entrée ouvre le premier ticket quand rien n'est encore sélectionné ;
        // avec une sélection, le panneau est DÉJÀ ouvert — on ne vole donc pas
        // Entrée à un bouton ou un lien qui a le focus.
        e.preventDefault()
        setSelected(rows[0])
      } else if (e.key === 'Escape' && detailTicket) {
        confirmLeaveIfDirty(isAnyFormDirty()).then((ok) => ok && fermerDetail())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [deplacerSelection, detailTicket, rows, searchParams])

  // ZSAV10 — action groupée atomique par opération ; XS-S11 : échecs nommés.
  const bulkAction = async (ids, lignesLot, operations, clear) => {
    if (await appliquerLot(ids, lignesLot, operations, setAPrevenir)) clear?.()
    // Toujours recharger : certains tickets ont pu changer côté serveur.
    reload()
  }
  const [aPrevenir, setAPrevenir] = useState([]) // D18 — clients à prévenir après un lot.
  // XS-S11 — sélection en cours d'affectation / datation.
  const [lot, setLot] = useState(null)

  /* PACT174 — le changement de STATUT en lot passe désormais par l'aperçu
     AVANT/APRÈS du moteur (BulkEditDialog/NTUX5) : même requête atomique
     `actions-groupees` qu'avant (ZSAV10), mais l'utilisateur voit ligne à
     ligne ce qui va changer AVANT toute écriture, et un échec partiel reste
     affiché avec sa raison au lieu d'un simple compteur dans un toast.
     Traduit la réponse serveur ({traites, echecs:[{id, raison}]}) dans le
     contrat attendu par le tiroir ({updated, failed:[{id,label,reason}]}). */
  const bulkEditStatut = async (selRows, statut) => {
    try {
      return await executerEditionStatut(savApi, selRows, statut)
    } catch {
      return {
        updated: [],
        failed: selRows.map((r) => ({
          id: r.id, label: r.reference, reason: 'Mise à jour groupée impossible.',
        })),
      }
    } finally {
      reload()
    }
  }

  // NTUX37 — annulation (NTUX6, fenêtre 10 s) : ré-applique le statut AVANT
  // de chaque ligne via le MÊME endpoint gardé. ASAV48 : le message dit ce que
  // le serveur a réellement fait (`traites` / `echecs`), jamais « annulée »
  // quand rien n'a été rétabli.
  const revertBulkStatut = async (rows) => {
    try {
      const r = await annulerEditionStatut(savApi, rows)
      if (r.nbEchecs === 0) toast.success('Édition en masse annulée.')
      else toast.error(`${r.nbEchecs} ticket(s) n'ont pas pu être rétablis.`)
    } catch {
      toast.error('Annulation impossible.')
    } finally {
      reload()
    }
  }

  /* PACT174 — note groupée (BulkNoteDialog/NTUX20) : la MÊME note part dans
     l'historique de chaque ticket sélectionné via l'endpoint `noter` qui
     existe déjà (savApi.noterTicket) — aucun nouveau modèle, aucune écriture
     cross-app. `allSettled` : un ticket refusé n'annule pas les autres. */
  const bulkNoteTickets = async (selRows, note) => {
    const issues = await Promise.allSettled(
      selRows.map((r) => savApi.noterTicket(r.id, note)))
    const updated = []
    const failed = []
    issues.forEach((res, i) => {
      const row = selRows[i]
      if (res.status === 'fulfilled') updated.push({ id: row.id })
      else failed.push({ id: row.id, label: row.reference, reason: 'Note refusée.' })
    })
    reload()
    return { updated, failed }
  }

  /* PACT174 — YDOCF1/ZSAV10 : le statut en lot quitte la liste plate d'actions
     pour l'aperçu AVANT/APRÈS du moteur. Même endpoint gardé (machine d'états
     respectée côté serveur), une confirmation explicite en plus. */
  const ticketsBulkEdit = {
    fieldLabel: 'Statut',
    options: TICKET_STATUSES.map((k) => ({ value: k, label: statusLabel(k) })),
    getRowLabel: (row) => row.reference,
    getOldValue: (row) => row.statut,
    formatValue: (v) => (v ? statusLabel(v) : '—'),
    onConfirm: bulkEditStatut,
    // NTUX37 — toast succès + bouton « Annuler » (NTUX6). Silencieux si tout
    // a échoué (`result.updated` vide) — voir notifyBulkUpdateWithUndo.js.
    // ASAV48 — « Annuler » seulement si le retour est dans `statuts_suivants`
    // pour CHAQUE ligne ; sinon simple confirmation, sans bouton trompeur.
    onDone: (res) => {
      const n = res?.updated?.length || 0
      if (n === 0) return
      if (res.updated.every((u) => u.annulable)) {
        notifyBulkUpdateWithUndo(res, { fieldLabel: 'statut', onUndo: revertBulkStatut })
      } else {
        toast.success(`${n} ligne${n > 1 ? 's' : ''} (statut) mise${n > 1 ? 's' : ''} à jour`)
      }
    },
  }

  // PACT174 — note groupée dans l'historique de chaque ticket sélectionné.
  const ticketsBulkNote = { getRowLabel: (row) => row.reference, onConfirm: bulkNoteTickets }

  /* PACT174 — assistant de vue (colonnes / filtres / nom) branché sur les vues
     serveur déjà listées par <ViewsManagerPopover> juste au-dessus. On conserve
     les filtres d'écran EN COURS à côté de la configuration de l'assistant :
     `applyTicketView` ne sait ré-appliquer que ceux-là aujourd'hui, les colonnes
     et filtres visuels sont persistés pour le côté application (NTUX1) qui en
     est propriétaire. Un échec REMONTE : l'assistant reste ouvert et affiche sa
     propre erreur au lieu de se fermer sur une vue inexistante. */
  const ticketsViewBuilder = {
    ecran: TP_ECRAN,
    canShareTeam: peutPartagerVue,
    onCreate: (payload) => createTicketView({
      ...payload,
      configuration: { ...payload.configuration, filters },
    }).then(() => toast.success('Vue enregistrée.')),
  }

  return refuse && !peutLire ? <TicketsReserves /> : ( // P49-03 — un refus de droit n'est pas une panne
    <TooltipProvider delayDuration={200}>
      <div ref={racineRef} className="ui-root flex flex-col gap-3 p-1 tabular-nums">
        <EnteteTickets nombre={rows.length} affichage={view} onAffichage={setView} peutCreer={peutGerer}
          onOuvrir={selectionner} ticketOuvert={detailTicket} ids={rows.map((r) => r.id)} />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <VuesTickets vue={vue} compteurs={compteurs} onChange={choisirVue} />
          {!loading && !error && (
            <ComptesStatut comptes={counts} actif={filters.statut}
              onChoisir={(statut) => setFilters((f) => filtresPourStatut(f, statut))} />
          )}
        </div>

        {/* VX79 — lien profond ?id=<pk> pointant vers un ticket introuvable :
            EmptyState inline (jamais une page blanche). */}
        {deepMissing && (
          <EmptyState
            icon={AlertTriangle}
            title="Ticket introuvable"
            description="Le ticket de ce lien n'existe plus ou n'est pas accessible."
            action={<Button size="sm" variant="outline" onClick={clearDeepLink}>Fermer</Button>}
          />
        )}

        <BarreFiltresTickets filtres={filters} setF={setF} effacer={effacer} techniciens={technicienOptions}>
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="link" size="sm" className="max-sm:min-h-11" onClick={saveCurrentTicketView}>
              ⭐ Enregistrer cette vue
            </Button>
            <ViewsManagerPopover ecran={TP_ECRAN} onApply={applyTicketView} />
          </div>
        </BarreFiltresTickets>

        {/* VX31 — boîte de réception SAV : à partir de 1280px (xl), la liste et
            le panneau de détail vivent CÔTE À CÔTE (pattern inbox Linear/Plain) —
            la liste ne disparaît jamais derrière un tiroir. Sous ce seuil,
            `TicketDetail` retombe seul sur son `Sheet` plein-tiroir (fallback
            mobile/tablette inchangé), donc pas de wrapper flex nécessaire ici. */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-start">
          <div className={`min-w-0 flex-1 ${CIBLES_TABLE}`}>
            {/* AERR32 — une relecture en cours ou ratée garde les lignes chargées. */}
            {error && items.length > 0 && <BandeauListePasAJour onRetry={reload} className="mb-3" />}
            {(loading && items.length === 0) || vueEnCours ? (
              <SqueletteListe lignes={6} />
            ) : (error && items.length === 0) || vueEnErreur ? (
              <ErreurChargement description="Les tickets n'ont pas pu être chargés. Réessayez." onRetry={vueEnErreur ? relireVue : reload} retryIcon={<RotateCcw />} />
            ) : rows.length === 0 && vue && !hasFilters ? (
              <EmptyState icon={TicketIcon} title="Aucun ticket dans cette vue" description="Rien à traiter ici pour le moment."
                action={<Button size="sm" variant="outline" onClick={() => choisirVue('')}>Voir tous les tickets</Button>} />
            ) : rows.length === 0 ? (
              // L315 — distinguer « aucun ticket ouvert » de « aucun match ».
              <EmptyState
                icon={TicketIcon}
                title={hasFilters ? 'Aucun résultat' : 'Aucun ticket ouvert'}
                description={descriptionListeVide(hasFilters, peutGerer)} // T4-U2-016 — où (avec le droit), qui (sans)
                action={hasFilters
                  ? <Button size="sm" variant="outline" onClick={effacer}><RotateCcw /> Tout effacer</Button>
                  : (peutGerer && peutLireChantiersListe ? <Button size="sm" variant="outline" asChild><Link to="/chantiers">Choisir le chantier</Link></Button> : undefined)}
              />
            ) : view === 'kanban' ? (
              // L295 — vue Kanban : colonnes Nouveau → Clôturé via TICKET_STATUSES.
              <div className="flex gap-3 overflow-x-auto pb-2">
                {TICKET_STATUSES.map((k) => (
                  <KanbanColumn key={k} statut={k}
                                tickets={rows.filter((r) => r.statut === k)}
                                onSelect={selectionner} />
                ))}
              </div>
            ) : view === 'calendrier' ? (
              // ZMFG3 — vue calendrier : tickets datés (date_tournee) par jour,
              // glisser-déposer pour replanifier, création rapide depuis un créneau.
              <TicketCalendarView tickets={rows} onSelect={selectionner} onReload={reload} />
            ) : (
              <DataTable codeExport="sav_export"
                data={rows}
                columns={COLONNES_TICKETS}
                initialColumnState={COLONNES_AU_DEPART}
                getRowId={(row) => row.id}
                searchable={false}
                selectable
                onRowClick={selectionner}
                exportName="tickets"
                emptyTitle="Aucun ticket"
                emptyDescription="Aucun ticket ne correspond à votre recherche."
                bulkActions={(selRows, selKeys, clear) => [
                  // VX246(c) — « Copier » la sélection en TSV (colle en colonnes dans Excel).
                  buildCopyTSVAction({ rows: selRows, filteredRows: selRows, columns: COLONNES_TICKETS }),
                  // XS-S11 — technicien et date de tournée, une confirmation.
                  ...(peutGerer ? [{
                    id: 'affecter',
                    label: peutReassigner ? 'Affecter et dater' : 'Date de tournée',
                    icon: CalendarDays,
                    onClick: () => setLot({ ids: selKeys, lignes: selRows, clear }),
                  }] : []),
                  // ZSAV10 — priorité en lot (nouveau, n'existait pas avant).
                  ...(peutGerer ? TICKET_PRIORITES : []).map((p) => ({
                    id: `priorite-${p.value}`,
                    label: prioriteBulkLabel(p),
                    onClick: () => bulkAction(selKeys, selRows, [['priorite', { priorite: p.value }]], clear),
                  })),
                  // ZSAV10 — annulation en lot (nouveau, n'existait pas avant).
                  ...(peutGerer ? [{
                    id: 'annuler',
                    label: 'Annuler',
                    onClick: () => bulkAction(selKeys, selRows, [['annuler', {}]], clear),
                  }] : []),
                ]}
                bulkEdit={peutGerer ? ticketsBulkEdit : undefined}
                bulkNote={peutGerer ? ticketsBulkNote : undefined}
                viewBuilder={ticketsViewBuilder}
              />
            )}
          </div>

          {lot && (
            <AffecterDaterDialog nombre={lot.ids.length} items={items} peutReassigner={peutReassigner}
              onFermer={() => setLot(null)}
              onAppliquer={(operations) => { setLot(null); bulkAction(lot.ids, lot.lignes, operations, lot.clear) }} />
          )}

          <FileMessages messages={aPrevenir} setMessages={setAPrevenir} />
          {detailTicket && (
            <TicketDetail ticket={detailTicket} onClose={closeDetail} onSaved={reload} />
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}
