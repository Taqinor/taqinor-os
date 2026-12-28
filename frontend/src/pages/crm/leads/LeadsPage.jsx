import {
  useEffect, useMemo, useRef, useState, useCallback, useDeferredValue, lazy, Suspense,
} from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
// VX45 — ⚡/🔀 (emoji fonctionnels, rendu variable selon l'OS) remplacés par
// Zap/GitMerge (GitMerge = même icône que la section « Doublons » de
// LeadForm.jsx, features/crm/stages : un seul vocabulaire visuel).
import { Upload, Download, X, Plus, MoreHorizontal, Zap, GitMerge, Maximize2, Minimize2, Move } from 'lucide-react'
import { useIsAdmin, useCanListAssignableUsers } from '../../../hooks/useHasPermission'
import useDroitMetier from '../../../features/sav/useDroitMetier' // ADRG20 — code fin, sinon palier
import StateBlock from '../../../components/StateBlock'
import { useSaisieCourte } from '../../../features/crm/useSaisieCourte'
import { fetchLeads, updateLead, leadStagePatched, leadPatchedFromServer,
  relireLeads, relireListe, ecrireLeads, leadsRetires, creerLeadPuisRelire } from '../../../features/crm/store/crmSlice'
import crmApi from '../../../api/crmApi'
import { downloadBlobInGesture } from '../../../utils/downloadBlob'
import { filterLeads, EMPTY_FILTERS, archivedParam, CONVERSION_STAGE, devisAccepteReference } from '../../../features/crm/stages'
import { refusEtape } from '../../../features/crm/raisonsFroid'
import {
  toggleId, toggleAll, pruneSelection, bulkResultMessage, rejouerSautsPasseOutre,
} from '../../../features/crm/bulk'
import { avecPasseOutre, CHAMP_MOTIF_PASSE_OUTRE, demanderPasseOutre } from '../../../lib/passeOutre'
import {
  Button, IconButton, Spinner, FloatingActionButton,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
  FadeSwap, SkeletonCard, SkeletonTableRow,
} from '../../../ui'
// LB27 — squelette EN FORME dans le shell (blueprint I9), même hook que
// ClientList/DevisList/LeadWorkspace : rien avant 300ms (anti-flash), un
// spinner discret jusqu'à 500ms, puis un squelette au-delà.
import { useDelayedLoading } from '../../../hooks/useDelayedLoading'
import { errorMessageFrom, toastWithUndo, toastError, toastSuccess } from '../../../lib/toast'
// LB49 — vues DE COMPTE (serveur, crm.SavedView) : useSavedViews
// (localStorage) reste aux autres écrans, la page leads passe au variant
// serveur — rang 1 = défaut de connexion, réordonnable.
import { useAccountViews } from '../../../hooks/useAccountViews'
// LB47 — le menu ⋯ porte le changement de vue sur mobile (une seule ligne
// de chrome) : même liste VIEWS que le sélecteur desktop, jamais une 2e.
import ViewSwitcher, { VIEWS } from './ViewSwitcher'
import ArchivedSearchHint from './ArchivedSearchHint'
import useDeepLinkedLead from './useDeepLinkedLead'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import { RefusDeDroit, estRefusDeDroit } from '../../../ui/Forbidden'
// VX236 — `?equipe=<id>` (lien depuis MesEquipesCard) filtre la liste sur les
// membres de cette équipe — filtre client-side, aucun endpoint nouveau.
import { useEquipeMembreIds } from '../../../hooks/useEquipeMembreIds'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import LeadWorkspace from '../../../features/crm/workspace/LeadWorkspace'
// EZ1 — LA surface unique de planification rapide (le même popover que le
// journal d'appel, en mode planification).
import CallLogPopover from '../../../features/crm/CallLogPopover'
import ExcelImport from '../../../components/ExcelImport'
// LB50 — le titre EST le sélecteur de vues (blueprint cockpit) ; la barre
// SavedViewsBar reste le composant des AUTRES écrans (ClientList).
import LeadViewPicker from './LeadViewPicker'
import QuickFilterChips from './QuickFilterChips'
import PipelineTotal from './PipelineTotal'
import { buildLeadFacets } from './leadFacets'
import useCanaux from '../../../features/crm/useCanaux'
import FilterBar from './FilterBar'
import useRetourCouche from './useRetourCouche'
import BulkActionBar from './BulkActionBar'
import DoublonsPanel from './DoublonsPanel'
import SigneDialog from './SigneDialog'
import LeadExpressModal from './LeadExpressModal'
import { SIGNE_INTERCEPT } from './signeIntercept'
// LB22 — URL partageable (blueprint D5/I7) : module PUR encode/decode
// filtres+vue ↔ URLSearchParams (urlFilters.js) — VALID_VIEWS y vit
// désormais en SEULE source (jamais une 2e liste déclarée ici).
import {
  VALID_VIEWS, hasUrlFilterState, readFiltersFromParams, readViewFromParams,
  writeFiltersToParams,
} from './urlFilters'
// VX186 — KanbanView reste STATIQUE (vue par défaut la plus fréquente, zéro
// flash de chargement au premier rendu). Les 4 autres vues + Prévision sont
// désormais `lazy` : LeadsPage était le PLUS GROS chunk de route du repo
// (CarteView embarque leaflet, ChartsView embarque recharts) alors qu'une
// seule vue à la fois est visible.
import KanbanView from './views/KanbanView'
import { useOuvrirNouveauParUrl } from '../../../hooks/useOuvrirNouveauParUrl'
import FacetteFiltre from './FacetteFiltre'
const ListView = lazy(() => import('./views/ListView'))
const CalendarView = lazy(() => import('./views/CalendarView'))
const ChartsView = lazy(() => import('./views/ChartsView'))
const CarteView = lazy(() => import('./views/CarteView'))  // FG37
const ForecastView = lazy(() => import('./views/ForecastView'))  // XSAL15

const VIEW_KEY = 'taqinor.leads.view'
const FILTERS_KEY = 'taqinor.leads.filters'
// APX4 — « plein écran board » : préférence PROPRE à l'écran leads (jamais la
// préférence globale de sidebar, qui appartient au shell).
const BOARD_FULLSCREEN_KEY = 'taqinor.leads.boardFullscreen'
// ERR-W33-WA-MOTIFS — les deux codes de réactivation renvoyés par `prepare_whatsapp`
// (les autres motifs du serveur sont déjà en français).
const MOTIFS_FILE_WA = {
  palier2_ferme: 'cette réactivation n’est pas encore ouverte',
  'hors seau': 'hors du groupe de réactivation choisi',
}

// L5F-109 — une phrase par cause d'un lien `?lead=` qui ne mène à rien.
function phraseEchecLien(statut) {
  if (statut === 404) return 'Ce lead est introuvable : il a peut-être été supprimé.'
  if (statut === 403) return 'Vous n’avez pas le droit d’ouvrir ce lead.'
  return 'Impossible d’ouvrir ce lead pour le moment : le serveur ou le réseau ne répond pas. Rechargez la page pour réessayer.'
}

// L5F-107 — la phrase d'un échec de lecture de la liste. Un corps en texte (page HTML, relais en panne, corps vide) ne
// s'affiche jamais : on écrit la phrase nous-mêmes, avec le code d'erreur quand on le connaît.
function phraseEchecListe(erreur, status) {
  const repli = status
    ? `Impossible de charger les leads (code ${status}). Réessayez dans un instant.`
    : 'Impossible de charger les leads.'
  if (typeof erreur === 'string' && (status || /^\s*</.test(erreur))) return repli
  return errorMessageFrom({ response: { data: erreur, status } }, repli)
}

// LB49 — filtres persistés en SESSIONSTORAGE (plus localStorage) : l'état
// survit aux allers-retours vers d'autres modules DANS la session ; une
// NOUVELLE connexion repart propre → la vue rang 1 du compte s'applique.
function loadFilters() {
  try {
    const raw = sessionStorage.getItem(FILTERS_KEY)
    if (!raw) return EMPTY_FILTERS
    const parsed = JSON.parse(raw)
    return { ...EMPTY_FILTERS, ...(parsed && typeof parsed === 'object' ? parsed : {}) }
  } catch {
    return EMPTY_FILTERS
  }
}

// LB27 — squelette EN FORME de la vue active (blueprint I9) : 6 colonnes ×
// 3 SkeletonCard en kanban/prévision (la forme du board), SkeletonTableRow en
// liste ; calendrier/graphique/carte retombent sur le même bloc kanban (des
// vues moins fréquentes au premier chargement, une forme neutre suffit).
function LeadsViewSkeleton({ view }) {
  if (view === 'liste') {
    return (
      <div className="lp-skeleton-liste" aria-hidden="true">
        <table className="lv-table">
          <tbody>
            {Array.from({ length: 8 }).map((unused, i) => (
              <SkeletonTableRow key={i} columns={7} />
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <div className="lp-skeleton-kanban" aria-hidden="true">
      {Array.from({ length: 6 }).map((unused, col) => (
        <div key={col} className="lp-skeleton-col">
          {Array.from({ length: 3 }).map((unused2, card) => (
            <SkeletonCard key={card} />
          ))}
        </div>
      ))}
    </div>
  )
}

// Échap revient d'abord à la fenêtre ouverte (critique Fable LB #6) : un
// dialogue, menu ou popover Radix pose `defaultPrevented` en se fermant, ou vit
// encore dans [data-state="open"]. La page n'agit (plein écran, sélection) que
// si rien de tel ne le consomme.
function echapDejaPris(e) {
  return e.defaultPrevented || Boolean(document.querySelector(
    '[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [data-radix-popper-content-wrapper]',
  ))
}

export default function LeadsPage() {
  // VX82 — titre d'onglet dédié (chrome navigateur vivant).
  useDocumentTitle('Leads')
  const dispatch = useDispatch()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    leads, leadsLoading, leadsError, leadsErrorStatus, leadsNonRelus, leadsParams, fetchLeadsInFlight,
  } = useSelector(s => s.crm)
  // VX224 — « Mes leads » par défaut : résout le toggle FilterBar.jsx contre
  // l'utilisateur COURANT (jamais un nom codé en dur) + décide du défaut par
  // rôle ci-dessous (normal=ON, manager=OFF, comportement historique inchangé).
  const currentUser = useSelector(s => s.auth.user)
  const roleTier = useSelector(s => s.auth.role)
  // LB47 — le gabarit décide du cockpit : desktop = tout en UNE ligne large ;
  // mobile = [titre|🔍|Filtres|⋯] et le reste (KPI, chips, vues, sélecteur)
  // déménage dans le panneau Filtres et le menu ⋯. Hook CANONIQUE.
  const isMobile = useIsMobile()
  // Employés assignables (avatar + nom) pour les sélecteurs de responsable des
  // cartes kanban et de la liste. Ouvert à la Commerciale (endpoint dédié).
  const [users, setUsers] = useState([])
  const peutAssignables = useCanListAssignableUsers() // ADRG113 — sinon 403 (Viewer)
  useEffect(() => {
    if (peutAssignables) crmApi.getAssignableUsers().then(r => setUsers(r.data.results ?? r.data)).catch(() => {})
  }, [peutAssignables])

  // ACVI73 — le minuteur « À contacter » du kanban lit le réglage servi.
  const [slaBreach, setSlaBreach] = useState(null)
  useEffect(() => {
    crmApi.getSlaBreach().then(r => setSlaBreach(r.data)).catch(() => {})
  }, [])

  // WIR229/FG33 — modèles CRM pour le panneau « WhatsApp en masse » (choix
  // du modèle avant `prepare_whatsapp`, jamais un envoi automatique).
  const [messageTemplates, setMessageTemplates] = useState([])
  useEffect(() => {
    crmApi.getMessageTemplates()
      .then((r) => setMessageTemplates(r.data.results ?? r.data ?? [])).catch(() => {})
  }, [])

  // Vue active, persistée (kanban par défaut, façon Odoo).
  // LB22 — priorité URL > localStorage > défaut (blueprint D5/I7) : une URL
  // collée (`?view=liste`) gagne toujours sur la vue persistée localement —
  // `readViewFromParams` renvoie `null` si `?view=` est absente/invalide, on
  // retombe alors sur le comportement historique (localStorage puis kanban).
  // LB49 — sources d'initialisation mémorisées UNE fois : le défaut de
  // connexion (vue rang 1 du compte) ne s'applique que si NI l'URL NI la
  // session n'ont déjà décidé.
  const [initSource] = useState(() => {
    let sessionView = false; let sessionFilters = false
    try {
      sessionView = sessionStorage.getItem(VIEW_KEY) != null
      sessionFilters = sessionStorage.getItem(FILTERS_KEY) != null
    } catch { console.warn('LeadsPage (LeadsPage) : stockage indisponible') }
    return {
      url: !!readViewFromParams(searchParams) || hasUrlFilterState(searchParams),
      session: sessionView || sessionFilters,
    }
  })
  const [view, setView] = useState(() => {
    const fromUrl = readViewFromParams(searchParams)
    if (fromUrl) return fromUrl
    try {
      const saved = sessionStorage.getItem(VIEW_KEY)
      return VALID_VIEWS.includes(saved) ? saved : 'kanban'
    } catch {
      return 'kanban'
    }
  })
  useEffect(() => {
    try { sessionStorage.setItem(VIEW_KEY, view) } catch { console.warn('LeadsPage (LeadsPage) : stockage indisponible') }
  }, [view])

  /* APX4 — « ⛶ Plein écran board ».
     -------------------------------------------------------------------------
     Objectif : rendre les 6 étapes du funnel (STAGES.py) visibles d'un regard
     en donnant TOUTE la largeur utile au board. L'intention du plan était de
     replier la sidebar via `COLLAPSE_KEY` ; ce n'est PAS atteignable depuis
     cet écran : `collapsed` est un `useState` LOCAL de `Layout.jsx` (lu une
     seule fois au montage) et `Layout.jsx` appartient à une autre lane — y
     écrire la clé en douce ne rafraîchirait rien ET écraserait la préférence
     GLOBALE de sidebar de l'utilisateur pour tout l'ERP. On obtient donc le
     même résultat, en mieux et sans couplage : la page passe en calque plein
     écran (`.lp-page--fullscreen`), ce qui libère la largeur de la sidebar ET
     celle du header. Préférence propre à l'écran leads, réversible, jamais
     globale. */
  const [boardFullscreen, setBoardFullscreen] = useState(() => {
    try { return localStorage.getItem(BOARD_FULLSCREEN_KEY) === '1' } catch { return false }
  })
  const toggleBoardFullscreen = useCallback(() => {
    setBoardFullscreen((v) => {
      const next = !v
      try { localStorage.setItem(BOARD_FULLSCREEN_KEY, next ? '1' : '0') } catch { console.warn('LeadsPage (LeadsPage) : échec ignoré (dégradé)') }
      return next
    })
  }, [])
  // Échap sort du plein écran (attente universelle d'un mode plein écran) —
  // écouteur monté UNIQUEMENT quand le mode est actif.
  useEffect(() => {
    if (!boardFullscreen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape' && !echapDejaPris(e)) {
        setBoardFullscreen(false)
        try { localStorage.setItem(BOARD_FULLSCREEN_KEY, '0') } catch { console.warn('LeadsPage (onKey) : échec ignoré (dégradé)') }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [boardFullscreen])

  /* (B1) — « MODE DÉPLACEMENT » du board au doigt. Le TouchSensor de dnd-kit
     pose un `touchmove` NON PASSIF permanent sur `window` dès qu'il est monté,
     ce qui alourdit TOUT le défilement au doigt de la page, drag ou pas. On ne
     le monte donc, en pointeur grossier, que lorsque ce mode est actif —
     allumé par l'entrée « Réorganiser par glisser » du menu ⋯ ci-dessous,
     éteint par la chip du board. Volontairement NON persisté : il retombe OFF
     à la navigation (ce n'est pas une préférence, c'est un geste). */
  const [dragMode, setDragMode] = useState(false)
  const exitDragMode = useCallback(() => setDragMode(false), [])
  // L'entrée n'a de sens que sur le board : les autres vues n'ont pas de drag.
  const dragModeOffert = view === 'kanban'

  // Filtres partagés par les quatre vues — persistés en localStorage (comme la
  // vue active) pour survivre à un rechargement de page.
  // LB22 — priorité URL > localStorage > défauts (blueprint D5/I7) : une URL
  // collée (3 filtres + vue) reproduit EXACTEMENT l'écran, même en
  // navigation privée (aucun localStorage) — quand l'URL porte AU MOINS un
  // filtre géré, elle est la SEULE source retenue (jamais un mélange avec le
  // localStorage), le défaut « Mes leads » (VX224) ne s'applique alors pas
  // (un lien partagé est déjà une intention explicite).
  const [filters, setFilters] = useState(() => {
    if (hasUrlFilterState(searchParams)) return readFiltersFromParams(searchParams)
    const loaded = loadFilters()
    // VX224 — « Mes leads » ON par défaut pour le rôle `normal`, UNIQUEMENT
    // au tout premier chargement (aucun filtre encore persisté) — un choix
    // déjà fait par l'utilisateur (y compris désactivé) n'est JAMAIS écrasé.
    let hasPersisted = false
    try { hasPersisted = sessionStorage.getItem(FILTERS_KEY) != null } catch { console.warn('LeadsPage (onKey) : échec ignoré (dégradé)') }
    return (!hasPersisted && roleTier === 'normal') ? { ...loaded, mesLeads: true } : loaded
  })
  useEffect(() => {
    try {
      sessionStorage.setItem(FILTERS_KEY, JSON.stringify(filters))
    } catch { console.warn('LeadsPage (onKey) : stockage indisponible') }
  }, [filters])
  // VX187 — `filterLeads` recalculait en SYNCHRONE dans le commit de CHAQUE
  // frappe de la recherche (le filtre est mis à jour à chaque `onChange`) :
  // `useDeferredValue` dérive `filtered` d'une valeur qui suit `filters` avec
  // un léger retard (React garde l'input dans la lane URGENTE, le recalcul
  // lourd dans la lane DIFFÉRÉE). `isFiltersStale` (repli visuel possible :
  // atténuer la liste pendant que React rattrape) est vrai UNIQUEMENT durant
  // la fenêtre transitoire — jamais persistant.
  const deferredFilters = useDeferredValue(filters)
  const isFiltersStale = deferredFilters !== filters
  // VX236 — `?equipe=<id>` : filtre additif sur les membres de l'équipe
  // (posé APRÈS filterLeads, jamais une 2e logique de filtre dupliquée).
  // LB52 — facettes desktop (rangée sœur conditionnelle) : même helper pur
  // que le panneau mobile de FilterBar.
  const { options: canalOptions } = useCanaux()
  const facets = useMemo(() => buildLeadFacets(filters, canalOptions), [filters, canalOptions])
  const equipeId = searchParams.get('equipe')
  const equipeMembreIds = useEquipeMembreIds(equipeId)
  // Cockpit d'équipe (28/10/2026) : `?owner=<id>` ouvre la liste d'UN membre
  // (même filtre additif client que `?equipe=`).
  const ownerId = searchParams.get('owner')
  const parProprietaire = useCallback(
    (liste) => (ownerId ? liste.filter((l) => String(l.owner) === ownerId) : liste),
    [ownerId])
  const filtered = useMemo(() => {
    const base = parProprietaire(filterLeads(leads, deferredFilters, { myUsername: currentUser?.username }))
    if (!equipeId || !equipeMembreIds) return base
    return base.filter((l) => equipeMembreIds.has(l.owner))
  }, [leads, deferredFilters, currentUser?.username, equipeId, equipeMembreIds, parProprietaire])
  // Pool KPI : les leads APRÈS le filtre additif équipe (mais AVANT les
  // filtres utilisateur — la tuile force sa dimension par-dessus `filters`).
  const kpiPool = useMemo(() => {
    const base = parProprietaire(leads)
    if (!equipeId || !equipeMembreIds) return base
    return base.filter((l) => equipeMembreIds.has(l.owner))
  }, [leads, equipeId, equipeMembreIds, parProprietaire])

  // LB49 — vues enregistrées DE COMPTE (crm.SavedView) : listées par rang,
  // la n°1 est le défaut appliqué à toute nouvelle connexion, réordonnables
  // depuis les chips (▲▼). L'adaptateur conserve la forme {name, state}
  // attendue par SavedViewsBar/applySavedView/buildShareUrl.
  const {
    views: accountViews, loaded: viewsLoaded, saveView, deleteView, moveView, refresh: refreshViews,
  } = useAccountViews('crm.leads')
  const savedViews = useMemo(
    () => accountViews.map((v) => ({ id: v.id, name: v.name, state: v.payload })),
    [accountViews],
  )
  // AERR117 — boîte maison (plus de `window.prompt`).
  const { demanderSaisie, dialogueSaisie } = useSaisieCourte()
  const saveCurrentView = async () => {
    const name = await demanderSaisie('Enregistrer la vue', 'Nom de la vue enregistrée')
    if (!name) return
    const ok = await saveView(name, { filters, view })
    if (!ok) toastError('Enregistrement impossible — la vue n’est pas enregistrée (nom déjà pris ou serveur injoignable).')
  }
  // L5F-110 — le hook rend `false` quand l'écriture échoue : on le dit, et l'écran ne change pas.
  const deleteSavedView = async (name) => {
    const v = savedViews.find((x) => x.name === name)
    if (v && !(await deleteView(v.id))) {
      toastError(`La vue « ${name} » n’a pas été supprimée.`)
      return
    }
    // Supprimer la vue ACTIVE rend son nom mensonger — retour au libellé neutre.
    setActiveViewName((actif) => (actif === name ? 'Pipeline' : actif))
  }
  const moveSavedView = async (v, dir) => {
    if (!(await moveView(v.id, dir))) toastError('L’ordre des vues n’a pas été enregistré.')
  }
  // L5F-110 — le hook tait une LECTURE en échec (liste vide) : à l'ouverture d'un menu sans vue, on relit pour
  // distinguer « aucune vue » de « pas lue ».
  const [erreurVues, setErreurVues] = useState(false)
  const verifierVues = (ouvert) => {
    if (!ouvert || savedViews.length > 0) return
    crmApi.listSavedViews('crm.leads')
      .then((r) => {
        setErreurVues(false)
        if ((r?.data?.results ?? r?.data)?.length) refreshViews()
      })
      .catch(() => setErreurVues(true))
  }
  // LB50 — libellé du trigger du picker : « Pipeline » par défaut, le nom
  // de la vue enregistrée après application (le compteur, lui, vit toujours).
  const [activeViewName, setActiveViewName] = useState('Pipeline')
  const applySavedView = useCallback((v) => {
    setActiveViewName(v.name)
    setFilters({ ...EMPTY_FILTERS, ...(v.state?.filters || v.filters || {}) })
    const savedView = v.state?.view ?? v.view
    if (VALID_VIEWS.includes(savedView)) setView(savedView)
  }, [])
  // LB49 — défaut de connexion : la vue RANG 1 s'applique une seule fois,
  // uniquement quand ni l'URL ni la session n'ont déjà décidé (nouvelle
  // connexion nue) — jamais un écrasement d'un état choisi.
  const defaultViewApplied = useRef(false)
  useEffect(() => {
    if (defaultViewApplied.current || !viewsLoaded) return
    defaultViewApplied.current = true
    if (initSource.url || initSource.session) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- réaction à l'ARRIVÉE des vues serveur (une seule fois, gardée par ref) : le défaut de connexion ne peut s'appliquer qu'après la réponse (D-ENF22)
    if (savedViews.length > 0) applySavedView(savedViews[0])
  }, [viewsLoaded, savedViews, initSource, applySavedView])
  // LB26 — « Copier le lien » d'une vue enregistrée (blueprint D5) : sérialise
  // via urlFilters.js (même module que l'URL live) sur une base VIERGE (pas
  // de `?lead=` résiduel dans un lien partagé) — le partage Reda→Meriem
  // devient un simple collage WhatsApp.
  const buildShareUrl = (v) => {
    const vFilters = { ...EMPTY_FILTERS, ...(v.state?.filters || v.filters || {}) }
    const vView = v.state?.view ?? v.view ?? 'kanban'
    const params = writeFiltersToParams(new URLSearchParams(), vFilters, vView)
    const qs = params.toString()
    return `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ''}`
  }

  // Formulaire lead (création / édition).
  const [showForm, setShowForm] = useState(false)
  const [editLead, setEditLead] = useState(null)
  // Intention « ouvrir directement le devis » à l'ouverture de la fiche (⚡).
  const [formDevisIntent, setFormDevisIntent] = useState(null)
  // QX25 — section à cibler à l'ouverture de la fiche (« Planifier une
  // relance » depuis la carte kanban → section « Suivi commercial »).
  const [formFocusSection, setFormFocusSection] = useState(null)
  // Atelier doublons (modal).
  const [showDoublons, setShowDoublons] = useState(false)
  // Nombre de groupes de doublons détectés (badge sur le bouton « Doublons »).
  const [doublonsCount, setDoublonsCount] = useState(0)
  const refreshDoublonsCount = () => {
    crmApi.getDoublons()
      .then(r => setDoublonsCount(Array.isArray(r.data) ? r.data.length : 0))
      .catch(() => setDoublonsCount(0))
  }
  useEffect(() => { refreshDoublonsCount() }, [])
  // Import CSV/XLSX (T9).
  const [showImport, setShowImport] = useState(false)
  // FG35 — Lead express quick capture modal.
  const [showExpressModal, setShowExpressModal] = useState(false)

  // Export Excel de la liste filtrée courante (T9) — respecte les filtres.
  // VX172 — geste ouvert AVANT le premier `await` (voir downloadBlob.js).
  // LB7 — bug recon2-03 #11 : catch silencieux (`/* ignore */`), l'export
  // échouait sans AUCUN signal visible. toastError FR désormais (I8).
  const exportFiltered = async () => {
    const ids = filtered.map((l) => l.id)
    if (!ids.length) return
    const pending = downloadBlobInGesture()
    try {
      const res = await crmApi.exportLeadsXlsx(ids)
      pending.deliver(new Blob([res.data]), 'leads.xlsx')
    } catch {
      toastError('Export indisponible — réessayez.')
    }
  }

  // Changement d'étape optimiste avec retour-arrière.
  const [busyLeadId, setBusyLeadId] = useState(null)
  const [stageError, setStageError] = useState(null)
  // A2 — lead en attente de confirmation « Signé » (choix du devis + option).
  const [signeLead, setSigneLead] = useState(null)
  // ACVI68 — la saisie du dialogue « Signé » refusé par le serveur, rendue à sa réouverture.
  const [signeSaisie, setSigneSaisie] = useState(null)

  // ── Sélection multiple (actions en masse, T3) ───────────────────────────
  const [selected, setSelected] = useState(() => new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkMsg, setBulkMsg] = useState(null)
  // WIR229/FG33 — file de liens wa.me pré-remplis (jamais un envoi auto : la
  // commerciale ouvre chaque lien un par un depuis cette liste).
  const [waQueue, setWaQueue] = useState(null)
  // ERR-CADV-WA-MOTIF (CADV10) — les leads écartés de la file, avec le motif du serveur.
  const [waSkipped, setWaSkipped] = useState([])
  const canDelete = useIsAdmin()
  const canReassign = useDroitMetier('crm_reassign'), canWrite = useDroitMetier('crm_modifier'), canExport = useDroitMetier('crm_export')

  // Le filtre « Archivés » est une dimension SERVEUR : on refait l'appel avec
  // le bon paramètre quand il change (les autres filtres restent côté client).
  // LB6 — useCallback : `refetch` entre dans `viewProps` (onRefetch) — une
  // référence fraîche à chaque rendu de LeadsPage cassait le memo() des vues
  // qui la reçoivent (bug #4).
  const refetch = useCallback(() => dispatch(relireListe()), [dispatch])
  // VX55 — annule la requête en vol au démontage / changement de filtre : sans
  // ça, une réponse tardive (3G qui cale) peut écraser l'état d'un AUTRE écran
  // après navigation. `thunk.abort()` coupe le signal jusqu'à axios.
  useEffect(() => {
    const thunk = dispatch(fetchLeads(archivedParam(filters.archived)))
    return () => thunk?.abort?.()
  }, [dispatch, filters.archived])

  // Lien profond depuis les ventes : /crm/leads?lead=<id> ouvre la fiche du
  // lead (liste chargée, sinon la fiche elle-même) ; fermer retire le paramètre de l'URL
  // pour que la fiche ne se ré-ouvre pas.
  const wantedLeadId = searchParams.get('lead')
  // Incident 02/10/2026 — repli sur la fiche elle-même quand le lead n'est
  // pas dans la liste chargée (lead ARCHIVÉ) : voir useDeepLinkedLead.
  const [echecLien, setEchecLien] = useState(null)
  const deepLead = useDeepLinkedLead(wantedLeadId, leads, leadsLoading, setEchecLien)

  useEffect(() => {
    if (!stageError) return undefined
    const t = setTimeout(() => setStageError(null), 6000)
    return () => clearTimeout(t)
  }, [stageError])

  // Le bilan d'une action en masse disparaît après quelques secondes.
  useEffect(() => {
    if (!bulkMsg) return undefined
    const t = setTimeout(() => setBulkMsg(null), 8000)
    return () => clearTimeout(t)
  }, [bulkMsg])

  // Sélection effective : on ignore (sans muter l'état `selected`) les leads
  // disparus après un refetch OU masqués par un filtre. Dérivé → pas d'effet
  // ni de rendu en cascade.
  // LB8 — bug recon2-03 #6 : élaguait contre `leads` (TOUS les leads chargés,
  // filtre ou pas) — un lead sélectionné puis masqué par un filtre restait
  // bulk-actionnable EN INVISIBLE (la barre bulk agissait sur un lead que
  // l'utilisateur ne voyait plus à l'écran). Élague désormais contre
  // `filtered` (blueprint I5) : `selected` (l'état brut) N'EST PAS touché —
  // retirer le filtre fait réapparaître naturellement les leads déjà cochés.
  const visibleSelected = useMemo(
    () => pruneSelection(selected, filtered.map((l) => l.id)),
    [selected, filtered],
  )

  // Au moins un lead archivé dans la sélection ? Sert à griser « Restaurer »
  // (sans effet en vue « Actifs » où aucun lead n'est archivé).
  const hasArchivedSelected = useMemo(
    () => leads.some((l) => visibleSelected.has(l.id) && l.is_archived),
    [leads, visibleSelected],
  )

  // LB6 — useCallback : passées à CHAQUE carte/ligne via viewProps ;
  // `setSelected` (useState) est stable par définition, `[]` suffit (bug #4).
  const onToggleSelect = useCallback((id) => setSelected((s) => toggleId(s, id)), [])
  const onToggleAll = useCallback(
    (visibleIds) => setSelected((s) => toggleAll(s, visibleIds)),
    [],
  )
  // LB25 — useCallback : référence stable pour le raccourci Échap ci-dessous
  // (barre bulk flottante) sans le ré-abonner à chaque rendu.
  const clearSelection = useCallback(() => setSelected(new Set()), [])
  // LB25 — barre bulk FLOTTANTE (blueprint D5) : Échap la ferme, même geste
  // que le bouton « Effacer » — n'écoute que tant qu'une sélection existe
  // (jamais de listener global superflu sur le reste de la page).
  useEffect(() => {
    if (visibleSelected.size === 0) return undefined
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      if (echapDejaPris(e)) return
      clearSelection()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [visibleSelected.size, clearSelection])

  // Action en masse : la règle métier (funnel, garde-fous, Historique) vit
  // côté serveur. On rafraîchit, on affiche le bilan et on garde la sélection
  // (élaguée aux leads encore présents par l'effet ci-dessus).
  // Passe-outre du directeur — archiver un lead signé dont la vente a une
  // suite : ses sauts marqués se proposent, puis se rejouent avec l'en-tête.
  // Chaque envoi, réussi ou refusé, finit par la relecture de ses leads ; les supprimés sortent sans être lus.
  const ecrireEnMasse = (ids, action, envoyer) => dispatch(ecrireLeads(ids, envoyer, {
    deplace: ['archive', 'unarchive', 'delete'].includes(action),
    aRelire: ({ data }) => {
      if (action !== 'delete') return ids
      const sautes = (data?.skipped ?? []).map((s) => s.id)
      dispatch(leadsRetires(ids.filter((id) => !sautes.includes(id))))
      return sautes
    },
  }))
  const bilanLot = (action, data) => (action === 'archive'
    ? rejouerSautsPasseOutre(data, {
      demander: demanderPasseOutre,
      // Le motif, facultatif, part dans le corps s'il est écrit (décision du 25/12/2026).
      relancer: async (sautes, motif) => (await ecrireEnMasse(sautes, action, () => crmApi.bulkLeads(
        { ids: sautes, action, ...(motif ? { [CHAMP_MOTIF_PASSE_OUTRE]: motif } : {}) }, avecPasseOutre()))).data,
    })
    : data)
  // L5F-111/112 — après un geste, seuls les leads touchés sont relus.
  const relire = useCallback((id) => dispatch(relireLeads([id])), [dispatch])
  const runBulk = async (action, params = {}) => {
    if (!visibleSelected.size) return
    const ids = [...visibleSelected]
    setBulkBusy(true)
    try {
      const envoyer = () => crmApi.bulkLeads({ ids, action, ...params })
      const { data } = await (action === 'prepare_whatsapp' ? envoyer() : ecrireEnMasse(ids, action, envoyer))
      // WIR229/FG33 — `prepare_whatsapp` ne modifie rien côté serveur : il
      // renvoie une file de liens wa.me à ouvrir un par un, jamais un bilan
      // de mise à jour (le bandeau `bulkMsg` habituel n'a pas de sens ici).
      if (action === 'prepare_whatsapp') {
        setWaQueue(data?.queue ?? [])
        setWaSkipped(data?.skipped ?? [])
        return
      }
      const bilan = await bilanLot(action, data)
      setBulkMsg(bulkResultMessage(bilan))
      // VX95 — archivage en masse déjà commis serveur : « Annuler » relance
      // l'action inverse (unarchive) sur le même lot d'ids.
      if (action === 'archive' || action === 'unarchive') {
        const reverse = action === 'archive' ? 'unarchive' : 'archive'
        toastWithUndo({
          message: action === 'archive' ? 'Leads archivés.' : 'Leads restaurés.',
          onUndo: async () => {
            try {
              await ecrireEnMasse(ids, reverse, () => crmApi.bulkLeads({ ids, action: reverse }))
            } catch { toastError('Annulation impossible.') }
          },
        })
      }
    } catch (err) {
      setBulkMsg(err?.response?.data?.detail
        ?? "L'action en masse a échoué — réessayez.")
    } finally {
      setBulkBusy(false)
    }
  }

  // LB7 — même signal que exportFiltered (toastError FR, I8) : au lieu du
  // bandeau `bulkMsg` local (une bannière pensée pour le BILAN d'une action
  // en masse déjà commise, pas pour un échec réseau).
  const exportSelection = async () => {
    if (!visibleSelected.size) return
    const pending = downloadBlobInGesture()
    setBulkBusy(true)
    try {
      const res = await crmApi.exportLeadsXlsx([...visibleSelected])
      pending.deliver(new Blob([res.data]), 'leads.xlsx')
    } catch {
      toastError('Export indisponible — réessayez.')
    } finally {
      setBulkBusy(false)
    }
  }

  const openNew = () => { setEditLead(null); setFormDevisIntent(null); setFormFocusSection(null); setShowForm(true) }
  // VX187 — `useCallback` : cette fonction est passée à CHAQUE carte/ligne
  // via `viewProps` (LeadCard, ListView) ; recréée à chaque rendu de
  // LeadsPage, elle cassait React.memo(LeadCard) (nouvelle référence de prop
  // à chaque frappe ailleurs sur la page → re-rendu de TOUTES les cartes).
  // Les seules dépendances sont des setters `useState` — stables par
  // définition, `[]` suffit.
  const onOpenLead = useCallback((lead) => {
    setEditLead(lead); setFormDevisIntent(null); setFormFocusSection(null); setShowForm(true)
  }, [])
  // Retire le lien profond ?lead=<id> : fiche fermée ou remplacée par une autre,
  // il la rouvrirait.
  const oublierLienProfond = () => {
    if (!searchParams.has('lead')) return
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      next.delete('lead')
      return next
    }, { replace: true })
  }
  const closeForm = () => {
    setShowForm(false)
    setEditLead(null)
    setFormDevisIntent(null)
    setFormFocusSection(null)
    oublierLienProfond()
  }
  // AERR100 — l'autosauvegarde passe la réponse du PATCH : sa seule ligne
  // change aussitôt, puis le lead MODIFIÉ (nommé par l'appel : la fiche ouverte
  // peut déjà en montrer un autre) est relu seul, écriture réussie ou refusée.
  // Sans lead (création, fusion), la liste est relue.
  const onSaved = (res, leadId = res?.id) => {
    if (res?.id != null) dispatch(leadPatchedFromServer(res))
    return leadId != null ? relire(leadId) : refetch()
  }

  // Le Retour du téléphone ferme d'abord ce qui est ouvert, du dessus au dessous.
  const [menuPlus, setMenuPlus] = useState(false)
  const voletFiltres = useState(false)
  const fermerDoublons = () => { setShowDoublons(false); refreshDoublonsCount() }
  // Le panneau « Doublons » n'est pas un dialogue Radix : Échap le ferme ici, sur `document`,
  // avant les écouteurs de `window` (plein écran, sélection), qui voient alors la touche prise.
  useEffect(() => {
    if (!showDoublons) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape' || echapDejaPris(e)) return
      e.preventDefault()
      fermerDoublons()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
  const adresseLibre = useRetourCouche([
    [showForm],
    [showExpressModal, () => setShowExpressModal(false)],
    [showDoublons, fermerDoublons],
    [menuPlus, () => setMenuPlus(false)],
    [voletFiltres[0], () => voletFiltres[1](false)],
  ])

  // LB22 — URL partageable (blueprint D5, invariant I7 : une seule écriture
  // d'URL) : chaque changement de filtres/vue réécrit l'URL en `replace`
  // (jamais un spam d'historique — l'utilisatrice n'a jamais navigué),
  // débouncé 300ms pour ne pas fragmenter chaque frappe de recherche.
  // `applySavedView` (setFilters+setView) traverse ce même effet, aucun
  // câblage séparé nécessaire. `writeFiltersToParams` ne touche QUE ses
  // propres clés : les deep-links `?lead=`/`?new=`/`?equipe=` traversent
  // intacts (mise à jour fonctionnelle sur les derniers params réels, jamais
  // une valeur `searchParams` figée par une closure obsolète).
  // Une navigation en cours (l'utilisatrice part, ou l'étape du Retour bouge)
  // passe avant : l'écriture attend, sinon elle l'annulerait.
  useEffect(() => {
    let t
    const ecrire = () => {
      if (adresseLibre()) setSearchParams((prev) => writeFiltersToParams(prev, filters, view), { replace: true })
      else t = setTimeout(ecrire, 50)
    }
    t = setTimeout(ecrire, 300)
    return () => clearTimeout(t)
  }, [filters, view, setSearchParams, adresseLibre])

  // VX220(b) — raccourci clavier « c l » (shortcuts.js/CommandPalette) navigue
  // vers /crm/leads?new=1 : câblage MINIMAL du paramètre — ouvre directement le
  // formulaire de création, jamais un deuxième mécanisme de quick-create
  // (NTUX possède la palette générique, périmètre réduit ici aux raccourcis
  // clavier directs, @coord NTUX9/10). Le paramètre est retiré une fois lu
  // pour ne pas rouvrir le formulaire à chaque re-render.
  useOuvrirNouveauParUrl(searchParams, setSearchParams, openNew)

  // Ouvrir un doublon depuis l'avertissement du formulaire : on charge la fiche
  // complète puis on bascule le formulaire dessus (même panneau, autre lead).
  const onOpenDuplicate = (id) => {
    crmApi.getLead(id)
      .then(r => {
        setEditLead(r.data); setFormDevisIntent(null); setFormFocusSection(null); setShowForm(true)
        oublierLienProfond()
      })
      .catch(() => {})
  }

  // ⚡ depuis une carte / la liste : ouvre la FICHE et y lance le devis auto
  // (tout reste dans la fiche du lead — aucune navigation ailleurs).
  // VX187 — useCallback (même raison que onOpenLead ci-dessus).
  const onAutoQuote = useCallback((lead) => {
    setEditLead(lead)
    setFormDevisIntent('auto')
    setFormFocusSection(null)
    setShowForm(true)
  }, [])

  // QX25 — « Planifier une relance » (bouton jusqu'ici inerte sur la carte
  // kanban, LeadCard.jsx) : ouvrait la fiche du lead sur la section « Suivi
  // commercial ».
  // EZ1 — il ouvre désormais LE MÊME popover que le journal d'appel, en mode
  // planification : une seule surface de planification rapide dans tout
  // l'écran (fin des 3 mécanismes rivaux), avec date libre, objet optionnel et
  // la relance existante AFFICHÉE. Ouvrir la fiche entière pour poser une date
  // coûtait la fiche entière.
  // LB6 — useCallback : passée à CHAQUE carte/ligne via viewProps ; les
  // setters `useState` sont stables par définition, `[]` suffit (bug #4).
  const [relanceLead, setRelanceLead] = useState(null)
  // AERR189 — fenêtre gardée montée : seule son ouverture bascule (saisie gardée).
  const [relanceOuverte, setRelanceOuverte] = useState(false)
  const onPlanifierRelance = useCallback((lead) => {
    setRelanceLead(lead)
    setRelanceOuverte(true)
  }, [])

  // (Ré)assignation rapide du responsable depuis la carte / la liste. Le PATCH
  // journalise ancien → nouveau côté serveur (Historique) et est ouvert à la
  // Commerciale comme à l'admin.
  // LB6 — useCallback : passée à CHAQUE carte/ligne via viewProps (bug #4).
  // LB7 — bugs recon2-03 #5/#11 : plus de refetch intégral après ce PATCH
  // mono-lead (updateLead.fulfilled remplace déjà le lead au complet dans le
  // store) ; le catch silencieux toaste désormais (I8).
  const reassign = useCallback(async (lead, ownerId, { relancer = false } = {}) => {
    // AERR117 — l'intercepteur axios toaste DÉJÀ le refus : aucun second toast.
    // AERR135 — `relancer` : le kanban (undo) doit savoir que l'écriture a échoué.
    try {
      await dispatch(updateLead({ id: lead.id, data: { owner: ownerId } })).unwrap()
    } catch (err) {
      if (relancer) throw err
      console.warn('LeadsPage (reassign) : refus déjà signalé par le toast global')
    }
  }, [dispatch])

  // Édition en place d'un champ de la liste (T4) : PATCH d'UN seul champ.
  // perform_update journalise ancien → nouveau dans l'Historique côté serveur.
  // Renvoie la promesse pour qu'InlineEdit restaure la valeur si ça échoue.
  // LB3 — l'interception « Signé » est honnête (blueprint I3, bug #2) :
  // A2 — passer un lead en « Signé » en place ouvre le dialogue d'acceptation
  // (choix du devis + option) au lieu de modifier l'étape directement. Ancien
  // code : `return Promise.resolve()` (faux succès) laissait useOptimisticSave
  // GARDER l'étape optimiste 'SIGNED' + « Enregistré » alors que rien n'était
  // enregistré. On REJETTE avec la sentinelle SIGNE_INTERCEPT : le select
  // revient honnêtement à l'étape réelle (rollback), et l'onError de
  // StageMover avale spécifiquement cette sentinelle sans toaster.
  // LB6 — useCallback : passée à CHAQUE carte/ligne via viewProps (bug #4).
  // LB7 — bug recon2-03 #5 : plus de refetch intégral après ce PATCH
  // mono-lead. `updateLead.fulfilled` (crmSlice.js) remplace déjà le lead au
  // COMPLET dans le store (score recalculé, stage_since_days, devis…) — le
  // `.then(() => refetch())` re-déclenchait un GET /leads ENTIER pour un
  // changement d'UN champ sur UN lead, en pure perte réseau.
  // ORDRE FONDATEUR 2026-08-01 — 4e argument `opts` : les MARQUEURS de la
  // famille write-only du LeadSerializer (jamais des champs de lead ; le
  // serveur les pop() dans validate() et ne les persiste jamais).
  //   • confirmeRecul → `confirme_recul` : l'utilisatrice a confirmé un retour
  //     en arrière d'étape dans une boîte de dialogue qui nommait le lead et
  //     les deux étapes ;
  //   • undo → `undo` (LB39) : annulation du dernier mouvement, revérifiée
  //     serveur contre le chatter.
  // Ils restent OMIS du corps quand ils sont faux — un `confirme_recul: false`
  // traînant dans chaque PATCH banaliserait le marqueur.
  const onInlineSave = useCallback((lead, field, value, opts = {}) => {
    if (field === 'stage' && value === CONVERSION_STAGE) {
      setSigneLead(lead)
      return Promise.reject(SIGNE_INTERCEPT)
    }
    const data = { [field]: value }
    if (opts.confirmeRecul) data.confirme_recul = true
    if (opts.undo) data.undo = true
    if (opts.parcRaison) data.parc_raison = opts.parcRaison
    return dispatch(updateLead({ id: lead.id, data })).unwrap()
      .catch((err) => {
        // Décision fondateur 08/10/2026 — un refus serveur de changement
        // d'étape (409 « Impossible de sortir ce lead de Signé : … ») est
        // montré tel quel ; InlineEdit revient seul à la valeur réelle.
        if (field === 'stage' && refusEtape(err)) {
          toastError(refusEtape(err))
        }
        throw err
      })
  }, [dispatch])

  // LB5 — « ✗ Perdu » passe ENFIN par le store (blueprint I2, bug #3) :
  // LeadCard.confirmPerdu appelait crmApi.updateLead en DIRECT (contournait
  // Redux) puis `onChanged?.()`, une prop que ni KanbanView ni ForecastView
  // ne passaient JAMAIS — la carte restait active jusqu'à un refetch sans
  // rapport. Callback stable unique, partagé par LeadCard/ListView/
  // ForecastView : dispatch updateLead (le store se met à jour SEUL,
  // updateLead.fulfilled remplace déjà le lead au complet — AUCUN refetch),
  // toastError + relance l'erreur en échec (I8) pour que l'appelant garde la
  // popover ouverte plutôt que de perdre le motif saisi.
  const onMarkPerdu = useCallback((lead, motif) => (
    dispatch(updateLead({ id: lead.id, data: { perdu: true, motif_perte: motif } }))
      .unwrap()
      .catch((err) => {
        // AERR117 — toast global déjà émis ; le refus nommé (400 `{motif_perte}`)
        // remonte à la popover, qui l'affiche sous le motif.
        throw err
      })
  ), [dispatch])

  // ACVI68 — refus d'acceptation : le dialogue revient pré-rempli (même depuis
  // une fiche fermée par la fête au clic). Conflit (`echec` absent) : rien.
  const rouvrirSigne = useCallback((fiche, echec) => {
    if (!echec) return
    setSigneSaisie({ ...echec.saisie, erreurs: echec.erreurs })
    setSigneLead(fiche)
  }, [])

  // VX187 — useCallback (même raison que onOpenLead/onAutoQuote ci-dessus) :
  // passé à chaque carte/ligne comme `onChangeStage`. Seule dépendance externe
  // réelle : `dispatch` (stable, useDispatch) — `setStageError`/`setBusyLeadId`
  // sont des setters `useState`, également stables.
  // ORDRE FONDATEUR 2026-08-01 — 3e argument `{ confirmeRecul }` : le drop
  // kanban peut désormais aller EN ARRIÈRE, à condition que KanbanView ait
  // obtenu un oui explicite avant d'appeler (la garde n'a pas disparu, elle
  // est devenue une question). Sans le marqueur, le serveur 400 toujours.
  const changeStage = useCallback(async (lead, newStage, { confirmeRecul = false, parcRaison } = {}) => {
    if (!lead || lead.stage === newStage) return
    // A2 — déplacer un lead dans « Signé » exige de choisir le devis accepté
    // et l'option : on ouvre le dialogue au lieu de déplacer l'étape.
    if (newStage === CONVERSION_STAGE) {
      setSigneLead(lead)
      return
    }
    const prev = lead.stage
    setBusyLeadId(lead.id)
    dispatch(leadStagePatched({ id: lead.id, stage: newStage }))
    try {
      const data = { stage: newStage }
      if (confirmeRecul) data.confirme_recul = true
      if (parcRaison) data.parc_raison = parcRaison
      await dispatch(updateLead({ id: lead.id, data })).unwrap()
      // ACVI9 — le parcage écrit état, raison et chatter : un « Annuler » ne
      // re-PATCHerait que l'étape et laisserait un lead parqué hors du Froid.
      if (parcRaison) {
        toastSuccess('Lead rangé au Froid.')
        return
      }
      // Décision fondateur 08/10/2026 — sortir de « Signé » a DÉS-ACCEPTÉ le
      // devis côté serveur : un « Annuler » qui re-PATCHerait l'étape Signé
      // laisserait un lead signé sans devis accepté. Pas d'undo ici : on
      // revient en « Signé » par le SigneDialog (ré-acceptation, célébrée).
      if (prev === CONVERSION_STAGE) {
        const ref = devisAccepteReference(lead)
        toastSuccess(ref
          ? `Étape modifiée — le devis ${ref} est repassé en « Envoyé ».`
          : 'Étape modifiée.')
        return
      }
      // VX95 — ce chemin est atteint par le drop kanban (jamais SIGNED —
      // gardé ci-dessus par SigneDialog). « Annuler » restaure l'étape
      // antérieure EXACTE : c'est l'undo de sa propre action, pas un recul
      // manuel. Le marqueur `undo` suffit dans les DEUX sens : annuler une
      // avancée recule (c'est le cas LB39 d'origine), annuler un recul
      // confirmé ré-avance (que la garde funnel autorise nativement).
      // LB39 — jusqu'ici ce PATCH arrière se prenait un 400 SYSTÉMATIQUE de la
      // garde funnel du serializer : chaque « Annuler » finissait en
      // « Annulation impossible » (l'undo VX95 était mort en production, le
      // test unitaire mockait le dispatch et ne l'a jamais vu). Le marqueur
      // `undo` n'AUTORISE rien à lui seul — le serveur revérifie dans le
      // chatter que c'est bien le mouvement inverse exact du dernier
      // changement d'étape de ce lead, dans une fenêtre courte.
      toastWithUndo({
        message: 'Étape modifiée.',
        onUndo: async () => {
          dispatch(leadStagePatched({ id: lead.id, stage: prev }))
          try {
            await dispatch(updateLead({
              id: lead.id, data: { stage: prev, undo: true },
            })).unwrap()
          } catch {
            dispatch(leadStagePatched({ id: lead.id, stage: newStage }))
            relire(lead.id)
            toastError("Annulation impossible — vérifiez votre connexion.")
          }
        },
      })
    } catch (err) {
      // ACNC53 — un rejet SANS corps (délai, réseau) ne prouve pas que le serveur
      // n'a rien appliqué (sortie de « Signé » appliquée, réponse expirée) : on
      // RELIT le lead et la carte prend l'étape SERVIE ; seule une relecture en
      // échec (ou un refus avec corps) remet l'étape précédente.
      let servie = prev
      if (typeof err === 'string' || err == null) {
        try { servie = (await crmApi.getLead(lead.id)).data?.stage ?? prev } catch { servie = prev }
      }
      dispatch(leadStagePatched({ id: lead.id, stage: servie }))
      relire(lead.id)
      if (servie === newStage) return
      // Décision fondateur 08/10/2026 — quitter « Signé » est REFUSÉ (409)
      // quand le devis accepté a une suite réelle (facture émise, chantier
      // avancé…) : le texte serveur nomme la cause, on l'affiche tel quel
      // (l'optimiste est déjà annulé ci-dessus). `unwrap()` rejette avec le
      // corps de la réponse (rejectWithValue de updateLead).
      // ACVI93 — le corps peut nommer le champ (`stage`) sans `detail`.
      setStageError(refusEtape(err)
        || "Le changement d'étape n'a pas pu être enregistré — vérifiez votre connexion et réessayez.")
    } finally {
      setBusyLeadId(null)
    }
  }, [dispatch, relire])

  // LB6 — useMemo : `viewProps` était un objet LITTÉRAL neuf à CHAQUE rendu
  // de LeadsPage — même avec des callbacks individuellement stables
  // (useCallback ci-dessus), l'objet conteneur changeait quand même de
  // référence, ce qui aurait cassé le memo() de toute vue qui le recevrait
  // en un seul bloc. Placé AVANT les retours anticipés loading/error : les
  // Hooks doivent s'exécuter dans le MÊME ORDRE à chaque rendu (règle des
  // Hooks), jamais après un retour conditionnel.
  const viewProps = useMemo(() => ({
    leads: filtered,
    // Ordre fondateur 2026-09-01 — tri global (FilterBar → kanban ET liste).
    tri: filters.tri,
    onOpenLead,
    onChangeStage: canWrite ? changeStage : undefined,
    onAutoQuote,
    onPlanifierRelance,
    onRefetch: refetch,
    busyLeadId,
    users,
    onReassign: canReassign ? reassign : undefined,
    selected: visibleSelected,
    onToggleSelect,
    onToggleAll,
    onInlineSave: canWrite ? onInlineSave : undefined,
    onMarkPerdu: canWrite ? onMarkPerdu : undefined,
  }), [
    filtered, filters.tri, onOpenLead, changeStage, onAutoQuote, onPlanifierRelance,
    refetch, busyLeadId, users, reassign, visibleSelected, onToggleSelect,
    onToggleAll, onInlineSave, onMarkPerdu, canWrite, canReassign,
  ])

  // LB27 — squelette EN FORME dans le shell (blueprint I9) : au lieu de
  // blanchir la page ENTIÈRE au premier chargement (VX147's ancien retour
  // anticipé), le shell (en-tête + FilterBar + KPI) reste visible tout de
  // suite — seule la zone de vue affiche un squelette qui a la FORME de la
  // vue active. `useDelayedLoading` (même hook que ClientList/DevisList/
  // LeadWorkspace) absorbe l'anti-flash : rien avant 300ms, un spinner
  // discret jusqu'à 500ms, un squelette au-delà — jamais les deux ensemble.
  // Placé AVANT le retour anticipé error (règle des Hooks, même raison que
  // `viewProps` ci-dessus).
  const initialLoading = leadsLoading && leads.length === 0
  const { showSpinner, showSkeleton } = useDelayedLoading(initialLoading)

  // ERR61 — message FR lisible plutôt qu'un objet d'erreur brut sérialisé. Le
  // slice stocke déjà `err.response.data ?? err.message` ; on reconstruit la
  // forme attendue par `errorMessageFrom` (qui lit `error.response.data`).
  // AERR100 — la liste ET la fiche restent montées quand une RELECTURE échoue :
  // le bloc plein écran n'est que pour un échec sans aucun lead en mémoire.
  const error = leadsError && leads.length === 0 ? leadsError : null
  // Un lead touché n'a pas pu être relu : sa ligne reste, la liste est dite « pas à jour ».
  const [nonRelu] = Object.values(leadsNonRelus)
  // T4-U3-014 — la fiche ouverte par son lien (`?lead=<id>`) ne dépend JAMAIS de la liste : elle reste montée même
  // quand la liste n'a pas pu être lue.
  const fiche = (showForm || deepLead) && (
    <LeadWorkspace
      lead={showForm ? editLead : deepLead}
      onClose={closeForm}
      onSaved={onSaved}
      onSigneRefuse={rouvrirSigne}
      onOpenDuplicate={onOpenDuplicate}
      initialDevis={showForm ? formDevisIntent : null}
      focusSection={showForm ? formFocusSection : null}
      // VX224 — session de qualification en rafale : `filtered` est déjà
      // la liste EN MÉMOIRE (même liste que ListView/KanbanView) —
      // aucune re-requête. `onOpenLead` fait déjà exactement ce qu'une
      // navigation ◀▶/J-K demande (basculer `editLead` SANS fermer la
      // fiche), réutilisé tel quel plutôt que dupliqué.
      leadsQueue={showForm ? filtered : null}
      onNavigateLead={showForm ? onOpenLead : null}
    />
  )
  // L5F-109 — lien `?lead=` sans fiche : dire pourquoi. « Fermer » retire aussi le paramètre de l'adresse.
  const bandeauLien = !deepLead && echecLien && String(echecLien.id) === String(wantedLeadId) && (
    <div className="lp-stage-error" role="alert" data-testid="lead-lien-echec">
      <span>{phraseEchecLien(echecLien.statut)}</span>
      <IconButton
        variant="ghost"
        className="lp-stage-error-close"
        label="Fermer le message du lien"
        onClick={() => { setEchecLien(null); closeForm() }}
      >
        <X />
      </IconButton>
    </div>
  )
  // T4-X8-016 — un 403 dit le droit manquant (jamais « Erreur » + « Réessayer » : réessayer ne donne pas le droit) ; la fiche
  // ouverte par son lien, elle, reste montée comme pour toute autre erreur de la liste.
  if (error && estRefusDeDroit(error)) return (
    <>
      <RefusDeDroit objet="les leads" />
      {bandeauLien}
      {fiche}
    </>
  )
  // L5F-108 — toute AUTRE panne à la première lecture garde la page : recherche, sélecteur de vue et « + Nouveau
  // lead » restent. Seuls les comptes et la zone de vue laissent la place au message : aucun nombre n'est connu.
  return (
    // LB2 — `data-view` pilote le contrat CSS de hauteur (index.css) : le
    // scrolleur change de propriétaire selon la vue active (board/liste vs
    // page-grow), sans dupliquer la logique en JS.
    <div
      className={`page lp-page${boardFullscreen ? ' lp-page--fullscreen' : ''}`}
      data-view={view}
    >
      {/* LB43 (retour fondateur) — UNE ligne de contrôle façon Odoo (anatomie
          vérifiée à la source : boutons d'action → titre → recherche+facettes
          → navigation) : titre+compteur, la barre recherche/facettes/Filtres
          (FilterBar) au centre, et à droite ⋯ (Express/Doublons/Importer/
          Exporter/Enregistrer la vue — tout ce qui est basse fréquence),
          + Nouveau, et le sélecteur de vues. Plus jamais 3 rangées de chrome. */}
      {/* LB46 (fondateur) — TOUT le cockpit en UNE ligne large : titre →
          recherche+facettes+Filtres → KPI en chips compactes → chips de vues
          enregistrées → ⋯ / Nouveau / sélecteur. Sous ~1450px la ligne se
          replie en 2 lignes MINCES ; au téléphone (LB47) il ne reste que
          [titre|🔍|Filtres|⋯] — KPI et chips vivent dans le panneau Filtres,
          les vues et le changement de vue dans ⋯, la création dans le FAB. */}
      <div className="page-header lp-header lp-controlbar">
        <LeadViewPicker
          activeName={activeViewName}
          count={error ? null : filtered.length}
          savedViews={savedViews}
          onApply={applySavedView}
          onSave={saveCurrentView}
          onMove={moveSavedView}
          onDelete={deleteSavedView}
          buildShareUrl={buildShareUrl}
          onOpenChange={verifierVues}
          erreurLecture={erreurVues}
        />
        <FilterBar
          filters={filters}
          setFilters={setFilters}
          leads={leads}
          mobile={isMobile}
          volet={voletFiltres}
          panelTop={isMobile && !error ? (
            <>
              <QuickFilterChips
                leads={kpiPool}
                filters={filters}
                setFilters={setFilters}
                myUsername={currentUser?.username}
              />
              <PipelineTotal leads={kpiPool} filters={filters} myUsername={currentUser?.username} />
            </>
          ) : null}
        />
        {/* LB51 — chips-filtres comptées (fusion tuiles KPI + chips
            fréquentes ; critique Fable LB #3 : pool kpiPool, jamais leads
            brut) + total Pipeline discret (masqué < 1600px). Sur mobile les
            deux rendent DANS le panneau Filtres (panelTop). */}
        {!isMobile && !error && (
          <QuickFilterChips
            leads={kpiPool}
            filters={filters}
            setFilters={setFilters}
            myUsername={currentUser?.username}
          />
        )}
        {!isMobile && !error && (
          <PipelineTotal leads={kpiPool} filters={filters} myUsername={currentUser?.username} />
        )}
        <div className="page-header-actions lp-header-actions">
          <DropdownMenu open={menuPlus} onOpenChange={setMenuPlus}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" title="Plus d'actions" aria-label="Plus d'actions">
                <MoreHorizontal />
                {doublonsCount > 0 && (
                  <span className="count-badge" title="Groupes de doublons détectés">
                    {doublonsCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setShowExpressModal(true)}>
                <Zap aria-hidden="true" /> Express
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowDoublons(true)}>
                <GitMerge aria-hidden="true" /> Doublons
                {doublonsCount > 0 && (
                  <span className="count-badge" title="Groupes de doublons détectés">
                    {doublonsCount}
                  </span>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowImport(true)}>
                <Upload /> Importer
              </DropdownMenuItem>
              {canExport && <DropdownMenuItem onSelect={exportFiltered}>
                <Download /> Exporter Excel
              </DropdownMenuItem>}
              {/* LB47 — au téléphone, ⋯ porte AUSSI le changement de vue
                  (items depuis la MÊME liste VIEWS que le sélecteur desktop)
                  et l'application des vues enregistrées du compte. */}
              {isMobile && (
                <>
                  <DropdownMenuSeparator />
                  {VIEWS.map((vw) => {
                    // Classe lint maison #23b : le rename de déstructuration
                    // (`icon: Icon`) n'est pas crédité par no-unused-vars.
                    const Icon = vw.icon
                    return (
                      <DropdownMenuItem
                        key={vw.value}
                        onSelect={() => setView(vw.value)}
                        aria-current={view === vw.value ? 'true' : undefined}
                      >
                        <Icon aria-hidden="true" /> {vw.label}{view === vw.value ? ' ✓' : ''}
                      </DropdownMenuItem>
                    )
                  })}
                  {/* (B1) — le drag tactile du board coûte un écouteur
                      `touchmove` non passif permanent : il s'allume à la
                      demande, et seulement là où il sert. */}
                  {dragModeOffert && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => setDragMode((v) => !v)}
                        aria-current={dragMode ? 'true' : undefined}
                      >
                        <Move aria-hidden="true" /> Réorganiser par glisser{dragMode ? ' ✓' : ''}
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {/* LB47 — au téléphone la création vit dans le FAB (déjà à portée
              de pouce) : le bouton d'en-tête ne rend qu'au desktop. */}
          {!isMobile && <Button onClick={openNew}>+ Nouveau lead</Button>}
          {!isMobile && (
            <div className="lp-header-sep" role="separator" aria-orientation="vertical" />
          )}
          {!isMobile && <ViewSwitcher view={view} setView={setView} />}
        </div>
      </div>

      {/* LB52 — rangée facettes CONDITIONNELLE (Twenty ViewBarDetails /
          Linear) : hors DOM à 0 facette — le chrome au repos = UNE rangée. */}
      {!isMobile && facets.length > 0 && (
        <div className="lp-facet-row">
          {facets.map((f) => (
            <FacetteFiltre key={f.key} facette={f}
              onRetirer={() => setFilters((prev) => ({ ...prev, [f.key]: EMPTY_FILTERS[f.key] }))} />
          ))}
          <Button
            type="button"
            variant="link"
            size="sm"
            className="fb-clear"
            onClick={() => setFilters(EMPTY_FILTERS)}
          >
            Effacer les filtres
          </Button>
        </div>
      )}

      {/* LB25 — barre bulk FLOTTANTE (blueprint D5) : l'ancienne barre inline
          poussait le layout à chaque sélection (le board sautait de
          hauteur) ; MÊME composant BulkActionBar (toutes les actions +
          BulkDestructiveConfirm conservées), seul le conteneur change. */}
      {visibleSelected.size > 0 && (
        <div className="lp-bulk-float">
          <BulkActionBar
            count={visibleSelected.size}
            ids={['kanban', 'liste', 'prevision'].includes(view) ? visibleSelected : undefined}
            users={users}
            canDelete={canDelete}
            hasArchivedSelected={hasArchivedSelected}
            busy={bulkBusy}
            onAction={runBulk}
            onExport={exportSelection}
            onClear={clearSelection}
            messageTemplates={messageTemplates}
            canReassign={canReassign} canWrite={canWrite} canExport={canExport}
          />
        </div>
      )}

      {/* WIR229/FG33 — file de liens WhatsApp pré-remplis (prepare_whatsapp) :
          chaque lien s'ouvre à la main, un par un — jamais un envoi auto. */}
      {waQueue && (
        <div className="lp-bulk-msg" role="status" data-testid="lp-wa-queue">
          {waQueue.length === 0 ? (
            <span>
              {waSkipped.length > 0
                ? 'Aucun message préparé :'
                : "Aucun lead sélectionné n'a de numéro WhatsApp/téléphone."}
            </span>
          ) : (
            <ul>
              {waQueue.map((q) => (
                <li key={q.lead_id}>
                  <a href={q.wa_url} target="_blank" rel="noopener noreferrer">
                    {q.nom} ({q.phone})
                  </a>
                </li>
              ))}
            </ul>
          )}
          {waSkipped.length > 0 && (
            <ul data-testid="lp-wa-skipped">
              {waSkipped.map((s) => <li key={s.id}>{s.nom} : {MOTIFS_FILE_WA[s.reason] ?? s.reason}</li>)}
            </ul>
          )}
          <IconButton
            variant="ghost"
            className="lp-stage-error-close"
            label="Fermer la file WhatsApp"
            onClick={() => { setWaQueue(null); setWaSkipped([]) }}
          >
            <X />
          </IconButton>
        </div>
      )}

      {bulkMsg && (
        <div className="lp-bulk-msg" role="status">
          <span>{bulkMsg}</span>
          <IconButton
            variant="ghost"
            className="lp-stage-error-close"
            label="Fermer le message"
            onClick={() => setBulkMsg(null)}
          >
            <X />
          </IconButton>
        </div>
      )}

      {stageError && (
        <div className="lp-stage-error" role="alert">
          <span>{stageError}</span>
          <IconButton
            variant="ghost"
            className="lp-stage-error-close"
            label="Fermer le message d'erreur"
            onClick={() => setStageError(null)}
          >
            <X />
          </IconButton>
        </div>
      )}

      {bandeauLien}

      {/* AERR100 — relecture échouée alors que des leads sont déjà là : la liste
          et la fiche restent, on le DIT et on offre de réessayer. */}
      {((leadsError && leads.length > 0) || nonRelu !== undefined) && (
        <div className="lp-stage-error" role="status" data-testid="leads-pas-a-jour">
          <span>Liste pas à jour — {leadsError
            ? phraseEchecListe(leadsError, leadsErrorStatus) : phraseEchecListe(null, nonRelu)}</span>
          <Button type="button" size="sm" variant="outline" onClick={refetch}>
            Réessayer
          </Button>
        </div>
      )}

      {/* VX187 — atténuation discrète pendant que React rattrape le filtre
          différé (jamais sur l'input lui-même, seulement la liste rendue). */}
      <div className="lp-view-area" style={isFiltersStale ? { opacity: 0.6 } : undefined}>
        {/* APX4 — « ⛶ Plein écran » : libère la largeur de la sidebar ET du
            header pour que les 6 étapes du funnel (STAGES.py) tiennent d'un
            regard. Masqué au téléphone (le plein écran y est déjà l'état
            naturel et la place est trop précieuse pour un bouton de plus). */}
        {!isMobile && (
          <button
            type="button"
            className="lp-fullscreen-btn"
            aria-pressed={boardFullscreen}
            title={boardFullscreen ? 'Quitter le plein écran (Échap)' : 'Plein écran — tout le funnel d’un regard'}
            aria-label={boardFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
            onClick={toggleBoardFullscreen}
          >
            {boardFullscreen
              ? <Minimize2 size={15} aria-hidden="true" />
              : <Maximize2 size={15} aria-hidden="true" />}
          </button>
        )}
        {/* LB27 — trois paliers, jamais deux affichés ensemble (blueprint
            I9) : 0-300ms rien (le contenu réel, encore vide, ne flashe pas
            à cette échelle) ; 300-500ms un spinner discret ; ≥500ms le
            squelette EN FORME de la vue active, avec un crossfade FadeSwap
            (même pattern que LeadWorkspace.jsx, LW25) vers le contenu réel
            une fois les leads arrivés. */}
        {!error && (
          <ArchivedSearchHint
            q={filters.q}
            archived={filters.archived}
            count={filtered.length}
            loading={showSpinner || leadsLoading}
            onWiden={() => setFilters((prev) => ({ ...prev, archived: 'tous' }))}
          />
        )}
        {showSpinner && (
          <div className="lp-view-loading"><Spinner /> Chargement des leads…</div>
        )}
        {!showSpinner && (!error ? (
        <FadeSwap
          loading={showSkeleton}
          className="lp-view-skeleton-swap"
          skeleton={<LeadsViewSkeleton view={view} />}
        >
        {/* LB9-wire — KanbanView (lane LB1, board) accepte désormais 4 props
            OPTIONNELLES pour ses empty states à deux paliers (0 lead du tout
            vs 0 résultat filtré), dégradant proprement quand absentes : même
            trio que ChartsView ci-dessous (totalLeads/onClearFilters) + les
            deux actions de coach « + Nouveau lead »/« Importer » déjà
            câblées ailleurs sur la page (openNew, l'item ⋯ Importer). */}
        {view === 'kanban' && (
          <KanbanView
            {...viewProps}
            sla={slaBreach}
            totalLeads={leads.length}
            onClearFilters={() => setFilters(EMPTY_FILTERS)}
            /* MB6 — en mobile le bouton flottant plus bas EST l'action de
               creation canonique (fixe, toujours atteignable au-dessus de la
               barre d'onglets). Laisser l'empty state du kanban en rendre un
               second ferait DEUX controles portant le meme nom accessible
               « + Nouveau lead » : ambigu pour un lecteur d'ecran, et le
               lecteur ne saurait lequel des deux est le principal. KanbanView
               masque proprement l'action quand la prop est absente. */
            onNewLead={isMobile ? undefined : openNew}
            onImportLeads={() => setShowImport(true)}
            /* (B1) — mode déplacement au doigt (menu ⋯ ci-dessus). */
            dragMode={dragMode}
            onExitDragMode={exitDragMode}
          />
        )}
        {/* VX186 — Suspense autour des vues lazy uniquement (Kanban reste
            synchrone, jamais de flash sur le rendu par défaut). */}
        <Suspense fallback={<div className="lp-view-loading"><Spinner /> Chargement de la vue…</div>}>
          {view === 'liste' && (
            <ListView {...viewProps} filtres={filters} ficheOuverte={Boolean(fiche)}
              listeComplete={leadsParams != null && !fetchLeadsInFlight} />
          )}
          {view === 'calendrier' && <CalendarView {...viewProps} />}
          {view === 'graphique' && (
            <ChartsView
              {...viewProps}
              totalLeads={leads.length}
              onClearFilters={() => setFilters(EMPTY_FILTERS)}
            />
          )}
          {/* FG37 — Vue carte : leads par GPS, colorés par étape */}
          {view === 'carte' && (
            <CarteView
              leads={filtered}
              onOpenLead={onOpenLead}
            />
          )}
          {/* XSAL15 — Vue prévision : leads ouverts groupés par mois de clôture
              prévue, glisser une carte replanifie le mois. */}
          {view === 'prevision' && <ForecastView {...viewProps} />}
        </Suspense>
        </FadeSwap>
        ) : (
          <StateBlock
            error={`Erreur : ${phraseEchecListe(error, leadsErrorStatus)}`}
            onRetry={refetch}
          />
        ))}
      </div>

      {fiche}

      {/* EZ1 — LA surface unique de planification rapide. Le MÊME popover que
          le journal d'appel, en mode planification : date libre + objet
          optionnel, et la relance déjà posée affichée avec le choix
          « Remplacer / Garder » (fin de l'écrasement silencieux). Ancré au
          centre de l'écran : il est ouvert depuis une carte ou une ligne, pas
          depuis un déclencheur fixe. */}
      {relanceLead && (
        <CallLogPopover
          key={relanceLead.id}
          leadId={relanceLead.id}
          mode="planification"
          relanceActuelle={relanceLead.relance_date ?? null}
          open={relanceOuverte}
          onOpenChange={(o) => setRelanceOuverte(o)}
          onLogged={() => { setRelanceLead(null); setRelanceOuverte(false); relire(relanceLead.id) }}
          onPartiel={() => relire(relanceLead.id)}
          trigger={<span className="lp-relance-anchor" aria-hidden="true" />}
        />
      )}

      {showDoublons && (
        <DoublonsPanel
          onClose={fermerDoublons}
          // Les devis de l'absorbé passent au lead gardé : plusieurs lignes changent.
          onAnyMerge={() => { refetch(); refreshDoublonsCount() }}
        />
      )}

      {showImport && (
        <ExcelImport
          target="leads"
          onClose={() => setShowImport(false)}
          onDone={refetch}
        />
      )}

      {dialogueSaisie}
      {signeLead && (
        <SigneDialog
          lead={signeLead}
          saisieInitiale={signeSaisie}
          onClose={() => { setSigneLead(null); setSigneSaisie(null); relire(signeLead.id) }}
          onConfirmed={() => {
            // La carte passe en « Signé » tout de suite (fête dès le clic) ;
            // le serveur confirme pendant la fête, puis on resynchronise.
            dispatch(leadStagePatched({ id: signeLead.id, stage: CONVERSION_STAGE }))
            setSigneLead(null)
          }}
          onAccepted={() => { setSigneSaisie(null); relire(signeLead.id) }}
          onFailed={(echec) => {
            if (echec) dispatch(leadStagePatched({ id: signeLead.id, stage: signeLead.stage }))
            relire(signeLead.id)
            rouvrirSigne(signeLead, echec)
          }}
        />
      )}

      {/* FG35 — Lead express quick capture */}
      {showExpressModal && (
        <LeadExpressModal
          onClose={() => setShowExpressModal(false)}
          creer={(payload) => dispatch(creerLeadPuisRelire(payload))}
        />
      )}

      {/* VX42 — FAB mobile : le pouce vit dans le tiers bas de l'écran ; le
          bouton « + Nouveau lead » du header n'y est pas toujours atteignable
          sans faire défiler. Même action que le bouton desktop (openNew). */}
      {/* LB47 — le FAB devient LE bouton de création au téléphone (l'en-tête
          n'en rend plus) : il porte le nom accessible « + Nouveau lead »
          attendu par gotoLeads/MB6 (aria-label passé en prop, spread après
          le aria-label={label} interne → il gagne). */}
      {/* Rendu UNIQUEMENT en mobile, symétriquement au bouton d'en-tête
          (`{!isMobile && …}` plus haut) : sans cette garde les DEUX coexistent
          dans le DOM pendant la fenêtre d'hydratation, ce qui donne deux
          contrôles portant le MÊME nom accessible « + Nouveau lead » — un
          défaut d'accessibilité, et la cause du échec e2e MB6 (strict mode). */}
      {isMobile && (
        <FloatingActionButton
          label="Nouveau lead"
          aria-label="+ Nouveau lead"
          icon={<Plus className="size-5" aria-hidden="true" />}
          onClick={openNew} />
      )}
    </div>
  )
}
