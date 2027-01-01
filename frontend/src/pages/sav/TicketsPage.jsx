import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import useStatutConfig from '../../features/parametres/useStatutConfig'
import { useDispatch, useSelector } from 'react-redux'
import {
  Ticket as TicketIcon, AlertTriangle, RotateCcw,
  Plus, Wrench,
  Zap, Link2,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
// APX31 — MÊME garde champ-de-saisie que la file J/K des leads (LW) : une
// seule définition dans tout l'ERP, jamais une copie locale.
import { isTypingTarget } from '../../providers/shortcuts'
import { openQuickCreate } from '../../features/uxviews/quickcreate/quickCreateEvents'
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
  TICKET_STATUS_COLORS,
  // APX30 — la liste des statuts OUVERTS vient de la source unique
  // (features/sav/ticketStatuses), jamais d'un littéral recopié ici.
  TICKET_OPEN_STATUSES,
  TICKET_TYPES,
  TICKET_PRIORITES,
  TICKET_PRIORITE_LABELS, prioriteBulkLabel,
  SOUS_GARANTIE_OPTIONS,
  SOUS_GARANTIE_LABELS,
  filterTickets,
  sortTickets,
  statusLabel,
  ticketAgeDays,
  statusCountsIndependants,
  filtresPourStatut, descriptionListeVide,
} from '../../features/sav/ticketStatuses'
import {
  TooltipProvider,
  Button,
  Badge,
  EmptyState,
  Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Segmented,
  confirmLeaveIfDirty, isAnyFormDirty,
  DataTable,
  toast,
} from '../../ui'
import {
  annulerEditionStatut, executerEditionStatut,
  parseBulkResult, ticketSlaEcheance, ticketSlaTri,
} from './ticketsLogique'
import { TicketCalendarView } from './TicketCalendarView'
import { BandeauListePasAJour, BoutonExportExcel, ErreurChargement, SqueletteListe, TicketsReserves } from './SavCommun'
import { useServerSavedViews } from '../../features/uxviews/useServerSavedViews'
import ViewsManagerPopover from '../../features/uxviews/ViewsManagerPopover'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { useDeepLinkId } from '../../hooks/useDeepLinkId'
import {
  StatutPill,
  PrioriteBadge,
  TicketSlaBadge,
  TicketSlaEcheanceChip,
  TicketPremiereReponseChip,
} from '../../components/sav/TicketBadges'
import { TicketDetail } from '../../components/sav/TicketDetail'
import { VuesTickets } from '../../components/sav/VuesTickets'
import { lireVue, useVuesTickets } from '../../components/sav/vuesTickets'

// WIR21 — vues sauvegardées côté serveur (apps.uxviews.SavedView, NTUX1/2).
const TP_ECRAN = 'sav.tickets'

// L295 — colonne Kanban (un statut) : cartes ticket cliquables, couleur de
// statut (TICKET_STATUS_COLORS) en bandeau de tête. Ordre funnel garanti par
// l'appelant (TICKET_STATUSES). Couleur jamais le seul signal — le libellé reste.
export function KanbanColumn({ statut, tickets, onSelect }) {
  return (
    <div className="flex w-64 shrink-0 flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm font-semibold"
           style={{ background: `${TICKET_STATUS_COLORS[statut]}1a`, color: TICKET_STATUS_COLORS[statut] }}>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: TICKET_STATUS_COLORS[statut] }} />
          {statusLabel(statut)}
        </span>
        <span className="rounded-full bg-card px-1.5 text-xs text-muted-foreground">{tickets.length}</span>
      </div>
      <div className="flex flex-col gap-2">
        {tickets.length === 0 && <p className="px-1 text-xs text-muted-foreground">—</p>}
        {tickets.map((t) => (
          <button key={t.id} type="button" onClick={() => onSelect(t)}
                  className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-2.5 text-left text-sm hover:border-primary/40">
            <span className="flex items-center gap-1.5 font-medium">
              {t.reference}
              {t.annule && <Badge tone="danger">Annulé</Badge>}
            </span>
            <span className="text-xs text-muted-foreground">{t.client_nom ?? '—'}</span>
            <span className="flex flex-wrap items-center gap-1">
              <PrioriteBadge value={t.priorite} />
              <TicketSlaBadge ticket={t} />
              {/* APX30 — l'échéance est visible sur la CARTE aussi, pas
                  seulement en ligne : c'est la vue du terrain. */}
              <TicketPremiereReponseChip ticket={t} />
              <TicketSlaEcheanceChip ticket={t} />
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
  const [filters, setFilters] = useState(EMPTY_TICKET_FILTERS)
  const [selected, setSelected] = useState(null)
  const [searchParams, setSearchParams] = useSearchParams()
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

  // VX79 — « Copier le lien » : URL INTERNE de l'ERP (jamais un lien public) que
  // l'on peut envoyer à un collègue — /sav?id=<pk> rouvre le même ticket.
  const copierLien = async (t) => {
    const url = `${window.location.origin}/sav?id=${t.id}`
    try { await navigator.clipboard?.writeText(url) } catch { console.warn('TicketsPage (copierLien) : presse-papier indispo') }
    toast.success('Lien du ticket copié.')
  }

  const setF = (k, v) => setFilters((f) => ({ ...f, [k]: v }))

  const technicienOptions = useMemo(
    () => [...new Set(items.map((it) => it.technicien_nom).filter(Boolean))].sort(),
    [items])
  // L317 — pour l'assignation en lot : techniciens (id+nom) disponibles.
  const technicienById = useMemo(() => {
    const m = new Map()
    for (const it of items) {
      if (it.technicien_responsable && it.technicien_nom) {
        m.set(String(it.technicien_responsable), it.technicien_nom)
      }
    }
    return m
  }, [items])

  // XS-S3 — la vue vient de l'adresse ; ses lignes et ses nombres, du serveur.
  const vue = lireVue(searchParams)
  const { lignes, compteurs, enCours: vueEnCours, enErreur: vueEnErreur, relire: relireVue } = useVuesTickets(vue, items)
  const choisirVue = (v) => setSearchParams((prev) => {
    const next = new URLSearchParams(prev)
    if (v) next.set('vue', v)
    else next.delete('vue')
    return next
  }, { replace: true, flushSync: true })

  // Une vue fixe son propre périmètre : le filtre « ouverts » par défaut ne la rogne pas.
  const rows = useMemo(
    () => sortTickets(filterTickets(lignes, vue ? { ...filters, ouvert: 'tous' } : filters), 'statut', 'asc'),
    [lignes, vue, filters])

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

  const hasFilters = filters.q || filters.statut || filters.type || filters.priorite
    || filters.technicien || filters.sous_garantie || filters.ouvert !== 'ouverts'
    || filters.annule || filters.urgent_garantie

  // ZSAV10 — action groupée atomique (une seule requête serveur), remplace le
  // fan-out de PATCH par ligne (ERR64). `operation` ∈ statut/technicien/
  // priorite/annuler ; `extra` porte la valeur (ex. {statut: 'planifie'}).
  const bulkAction = async (selectedKeys, operation, extra, clear) => {
    try {
      const { data } = await savApi.actionsGroupeesTickets(selectedKeys, operation, extra)
      const res = parseBulkResult(data)
      if (res.nbEchecs === 0) {
        toast.success('Tickets mis à jour')
        clear?.()
      } else if (res.nbTraites === 0) {
        toast.error('Mise à jour groupée impossible.')
      } else {
        toast.error(`${res.nbEchecs} ticket(s) sur ${selectedKeys.length} n'ont pas pu être mis à jour.`)
      }
    } catch {
      toast.error('Mise à jour groupée impossible.')
    }
    // Toujours recharger : certains tickets ont pu changer côté serveur.
    reload()
  }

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

  const columns = useMemo(() => [
    {
      id: 'reference',
      header: 'Référence',
      width: 150,
      cell: (_v, row) => (
        <span className="flex items-center gap-1.5 font-medium">
          {row.reference}
          {row.annule && <Badge tone="danger">Annulé</Badge>}
        </span>
      ),
      accessor: (r) => r.reference,
    },
    { id: 'client_nom', header: 'Client', width: 160, accessor: (r) => r.client_nom ?? '—' },
    { id: 'installation_reference', header: 'Chantier', width: 140, accessor: (r) => r.installation_reference ?? '—' },
    {
      id: 'statut',
      header: 'Statut',
      width: 130,
      searchable: false,
      cell: (_v, row) => <StatutPill statut={row.statut} />,
      exportValue: (row) => statusLabel(row.statut),
    },
    {
      // L298 — colonne SLA/âge (badge escaladé pour les ouverts en retard).
      // APX30 — la colonne porte désormais les DEUX horloges et devient
      // TRIABLE PAR ÉCHÉANCE : `accessor` renvoie le nombre de jours restants
      // (négatif = retard), donc un tri croissant remonte les dépassements en
      // premier et laisse les tickets sans SLA en fin de liste.
      id: 'sla',
      header: 'SLA',
      width: 200,
      searchable: false,
      sortable: true,
      accessor: (row) => ticketSlaTri(row),
      cell: (_v, row) => (
        <span className="flex flex-wrap items-center gap-1">
          <TicketSlaBadge ticket={row} />
          <TicketPremiereReponseChip ticket={row} />
          <TicketSlaEcheanceChip ticket={row} />
        </span>
      ),
      exportValue: (row) => {
        const e = ticketSlaEcheance(row)
        const age = ticketAgeDays(row)
        const ageTxt = age != null && TICKET_OPEN_STATUSES.includes(row.statut) && !row.annule
          ? `${age} j` : '—'
        if (!e) return ageTxt
        if (e.depasse) return `${ageTxt} · SLA dépassé`
        return `${ageTxt} · échéance ${e.dueIso}`
      },
    },
    { id: 'type', header: 'Type', width: 110, accessor: (r) => r.type_display ?? r.type },
    {
      id: 'priorite',
      header: 'Priorité',
      width: 110,
      searchable: false,
      cell: (_v, row) => <PrioriteBadge value={row.priorite} />,
      exportValue: (row) => TICKET_PRIORITE_LABELS[row.priorite] ?? row.priorite,
    },
    {
      id: 'garantie',
      header: 'Garantie',
      width: 120,
      searchable: false,
      accessor: (r) => r.sous_garantie_effectif_display ?? SOUS_GARANTIE_LABELS[r.sous_garantie_effectif] ?? '—',
    },
    { id: 'technicien_nom', header: 'Technicien', width: 140, accessor: (r) => r.technicien_nom ?? '—' },
  ], [])

  return refuse && !peutLire ? <TicketsReserves /> : ( // P49-03 — un refus de droit n'est pas une panne
    <TooltipProvider delayDuration={200}>
      <div ref={racineRef} className="ui-root flex flex-col gap-5 p-1">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Tickets SAV</h1>
            <p className="text-sm text-muted-foreground">
              {rows.length} ticket{rows.length > 1 ? 's' : ''}
            </p>
          </div>
          {/* MB5 — segmenté + bouton export : deux lignes sous 375px au lieu de déborder horizontalement. */}
          <div className="flex flex-wrap items-center gap-2">
            {peutGerer && <Button size="sm" onClick={() => openQuickCreate('ticket')}><Plus /> Nouveau ticket</Button>}{/* T4-V2-025 */}
            {/* L295 — bascule Table / Kanban. */}
            <Segmented
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: 'table', label: 'Table' },
                { value: 'kanban', label: 'Kanban' },
                { value: 'calendrier', label: 'Calendrier' },
              ]}
            />
            {/* VX79 — « Copier le lien » du ticket ouvert : URL INTERNE partageable (/sav?id=<pk>), pour un collègue. */}
            {detailTicket && (
              <Button variant="ghost" size="sm"
                      onClick={() => copierLien(detailTicket)}
                      title="Copier le lien interne de ce ticket (à envoyer à un collègue)">
                <Link2 /> Copier le lien
              </Button>
            )}
            <BoutonExportExcel cible="tickets" ids={rows.map((r) => r.id)} />
          </div>
        </header>

        <VuesTickets vue={vue} compteurs={compteurs} onChange={choisirVue} />

        {/* L306/L314 — rangée de comptes par statut (ordre funnel). */}
        {!loading && !error && (
          <div className="flex flex-wrap gap-2">
            {counts.map((c) => (
              <button key={c.key} type="button"
                      onClick={() => setFilters((f) => filtresPourStatut(f, c.key))}
                      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                        filters.statut === c.key ? 'border-primary bg-primary/10' : 'border-border bg-card'}`}>
                <span className="size-2 rounded-full" style={{ background: TICKET_STATUS_COLORS[c.key] }} />
                {c.label}
                <span className="font-semibold">{c.count}</span>
              </button>
            ))}
          </div>
        )}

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

        {/* ── Filtres ── */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[220px] flex-1">
            <Input placeholder="Rechercher (référence, client, chantier, description)…"
                   value={filters.q} onChange={(e) => setF('q', e.target.value)} />
          </div>
          {/* L305 — puce rapide « urgent & sous garantie ». */}
          <Button variant={filters.urgent_garantie ? 'default' : 'outline'} size="sm"
                  onClick={() => setF('urgent_garantie', !filters.urgent_garantie)}>
            <Zap /> Urgent & sous garantie
          </Button>
          <Select value={filters.statut || '__all'}
                  onValueChange={(v) => setF('statut', v === '__all' ? '' : v)}>
            <SelectTrigger className="w-auto min-w-[130px]"><SelectValue placeholder="Tous statuts" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Tous statuts</SelectItem>
              {TICKET_STATUSES.map((k) => <SelectItem key={k} value={k}>{statusLabel(k)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.type || '__all'}
                  onValueChange={(v) => setF('type', v === '__all' ? '' : v)}>
            <SelectTrigger className="w-auto min-w-[120px]"><SelectValue placeholder="Tous types" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Tous types</SelectItem>
              {TICKET_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.priorite || '__all'}
                  onValueChange={(v) => setF('priorite', v === '__all' ? '' : v)}>
            <SelectTrigger className="w-auto min-w-[130px]"><SelectValue placeholder="Toutes priorités" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Toutes priorités</SelectItem>
              {TICKET_PRIORITES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.technicien || '__all'}
                  onValueChange={(v) => setF('technicien', v === '__all' ? '' : v)}>
            <SelectTrigger className="w-auto min-w-[140px]"><SelectValue placeholder="Tous techniciens" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Tous techniciens</SelectItem>
              {technicienOptions.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.sous_garantie || '__all'}
                  onValueChange={(v) => setF('sous_garantie', v === '__all' ? '' : v)}>
            <SelectTrigger className="w-auto min-w-[150px]"><SelectValue placeholder="Garantie (tous)" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Garantie (tous)</SelectItem>
              {SOUS_GARANTIE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>Sous garantie : {o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.ouvert} onValueChange={(v) => setF('ouvert', v)}>
            <SelectTrigger className="w-auto min-w-[170px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ouverts">Ouverts seulement</SelectItem>
              <SelectItem value="tous">Tous (incl. clôturés/annulés)</SelectItem>
            </SelectContent>
          </Select>
          {/* L304 — filtre d'annulation (le backend supporte ?annule=only|sans). */}
          <Select value={filters.annule || '__all'}
                  onValueChange={(v) => setF('annule', v === '__all' ? '' : v)}>
            <SelectTrigger className="w-auto min-w-[150px]"><SelectValue placeholder="Annulés (tous)" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Annulés (tous)</SelectItem>
              <SelectItem value="only">Annulés seulement</SelectItem>
              <SelectItem value="sans">Sans annulés</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="link" size="sm" onClick={saveCurrentTicketView}>
              ⭐ Enregistrer cette vue
            </Button>
            <ViewsManagerPopover ecran={TP_ECRAN} onApply={applyTicketView} />
          </div>
        </div>

        {/* VX31 — boîte de réception SAV : à partir de 1280px (xl), la liste et
            le panneau de détail vivent CÔTE À CÔTE (pattern inbox Linear/Plain) —
            la liste ne disparaît jamais derrière un tiroir. Sous ce seuil,
            `TicketDetail` retombe seul sur son `Sheet` plein-tiroir (fallback
            mobile/tablette inchangé), donc pas de wrapper flex nécessaire ici. */}
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
          <div className="min-w-0 flex-1">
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
                  ? <Button size="sm" variant="outline" onClick={() => setFilters(EMPTY_TICKET_FILTERS)}><RotateCcw /> Réinitialiser</Button>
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
                columns={columns}
                getRowId={(row) => row.id}
                searchable={false}
                selectable
                onRowClick={selectionner}
                exportName="tickets"
                emptyTitle="Aucun ticket"
                emptyDescription="Aucun ticket ne correspond à votre recherche."
                bulkActions={(selRows, selKeys, clear) => [
                  // VX246(c) — « Copier » la sélection en TSV (colle en colonnes dans Excel).
                  buildCopyTSVAction({ rows: selRows, filteredRows: selRows, columns }),
                  // L317 — assignation technicien en lot.
                  ...(peutGerer && peutReassigner ? [...technicienById.entries()] : []).map(([tid, nom]) => ({
                    id: `tech-${tid}`,
                    label: `Assigner à ${nom}`,
                    icon: Wrench,
                    onClick: () => bulkAction(selKeys, 'technicien', { technicien: tid }, clear),
                  })),
                  // ZSAV10 — priorité en lot (nouveau, n'existait pas avant).
                  ...(peutGerer ? TICKET_PRIORITES : []).map((p) => ({
                    id: `priorite-${p.value}`,
                    label: prioriteBulkLabel(p),
                    onClick: () => bulkAction(selKeys, 'priorite', { priorite: p.value }, clear),
                  })),
                  // ZSAV10 — annulation en lot (nouveau, n'existait pas avant).
                  ...(peutGerer ? [{
                    id: 'annuler',
                    label: 'Annuler',
                    onClick: () => bulkAction(selKeys, 'annuler', {}, clear),
                  }] : []),
                ]}
                bulkEdit={peutGerer ? ticketsBulkEdit : undefined}
                bulkNote={peutGerer ? ticketsBulkNote : undefined}
                viewBuilder={ticketsViewBuilder}
              />
            )}
          </div>

          {detailTicket && (
            <TicketDetail ticket={detailTicket} onClose={closeDetail} onSaved={reload} />
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}
