import {
  useEffect, useMemo, useState, useCallback, lazy, Suspense,
} from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import { X, Plus, } from 'lucide-react'
import { useIsAdmin, useCanListAssignableUsers } from '../../../hooks/useHasPermission'
import useDroitMetier from '../../../features/sav/useDroitMetier' // ADRG20 — code fin, sinon palier
import { fetchLeads, leadsUrgenceDAbord, leadStagePatched, leadPatchedFromServer,
  relireLeads, relireListe, creerLeadPuisRelire } from '../../../features/crm/store/crmSlice'
import crmApi from '../../../api/crmApi'
import { EMPTY_FILTERS, archivedParam, CONVERSION_STAGE } from '../../../features/crm/stages'
import {
  Button, IconButton, Spinner, FloatingActionButton, FadeSwap,
} from '../../../ui'
// LB27 — squelette EN FORME dans le shell (blueprint I9), même hook que
// ClientList/DevisList/LeadWorkspace : rien avant 300ms (anti-flash), un
// spinner discret jusqu'à 500ms, puis un squelette au-delà.
import { useDelayedLoading } from '../../../hooks/useDelayedLoading'
import ArchivedSearchHint from './ArchivedSearchHint'
import {
  filtresAffiches, filtresEffaces, listeEstComplete, rienAEffacer,
} from './vuesLeads'
import { NombresExacts } from './nombresExacts'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import { RefusDeDroit, estRefusDeDroit } from '../../../ui/Forbidden'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import { toastSuccess } from '../../../lib/toast'
import LeadWorkspace from '../../../features/crm/workspace/LeadWorkspace'
// EZ1 — LA surface unique de planification rapide (le même popover que le
// journal d'appel, en mode planification).
import CallLogPopover from '../../../features/crm/CallLogPopover'
import ExcelImport from '../../../components/ExcelImport'
import useRetourCouche from './useRetourCouche'
import DoublonsPanel from './DoublonsPanel'
import SigneDialog from './SigneDialog'
import LeadExpressModal from './LeadExpressModal'
import useFiltresLeads, { useAdresseLeads, useLienLead, useModeDeplacement } from './useFiltresLeads'
import BarreLeads, { BarreMasse, FichesMasquees, PiedLeads } from './BarreLeads'
// La liste reste STATIQUE : chargée à la demande, elle glissait un « Chargement de la vue » entre son squelette et ses lignes.
import ListView from './views/ListView'
import EnteteTableau from './views/EnteteTableau'
import useColonnesTableau from './views/useColonnesTableau'
import { lireListGroup, lireTri } from './views/memoireTableau'
import { TRIS_PAR_URGENCE } from './views/sectionsUrgence'
import BandeauxEtatLeads, { BandeauLienEchec, EchecLectureLeads, SqueletteVue } from './BandeauxEtatLeads'
import useActionsMasse, { echapDejaPris } from './useActionsMasse'
import useGestesLead from './useGestesLead'
import { estFicheLue, marquerFicheLue } from './useDeepLinkedLead'
// VX186 — KanbanView reste STATIQUE (vue par défaut la plus fréquente, zéro
// flash de chargement au premier rendu). Les 4 autres vues + Prévision sont
// désormais `lazy` : LeadsPage était le PLUS GROS chunk de route du repo
// (CarteView embarque leaflet, ChartsView embarque recharts) alors qu'une
// seule vue à la fois est visible.
import KanbanView from './views/KanbanView'
import EtatVideVueLeads from './views/EtatVideVueLeads'
import { useOuvrirNouveauParUrl } from '../../../hooks/useOuvrirNouveauParUrl'
const CalendarView = lazy(() => import('./views/CalendarView'))
const ChartsView = lazy(() => import('./views/ChartsView'))
const CarteView = lazy(() => import('./views/CarteView'))  // FG37
const ForecastView = lazy(() => import('./views/ForecastView'))  // XSAL15

// APX4 — « plein écran board » : préférence PROPRE à l'écran leads (jamais la
// préférence globale de sidebar, qui appartient au shell).
const BOARD_FULLSCREEN_KEY = 'taqinor.leads.boardFullscreen'

// Ce que chaque vue annonce : la liste et le pipeline suivent la vue d'urgence,
// les vues d'analyse non, et « Prévision » ne montre que les leads ouverts.
const leadsAnnonces = (view, filtered, pourAnalyse) => {
  if (view === 'kanban' || view === 'liste') return filtered
  if (view === 'prevision') return pourAnalyse.filter((l) => l.stage !== CONVERSION_STAGE)
  return pourAnalyse
}

const ATTENTE_MUETTE = { spinnerDelay: 1000, skeletonDelay: 1000 }

// L5F-188 — le tableau du bureau avant ses lignes : mêmes colonnes, même en-tête, mêmes hauteurs que la liste.
function SqueletteListe({ tri }) {
  const { visibleColumns } = useColonnesTableau()
  const avecActions = visibleColumns.some((c) => c.id === 'actions')
  const elastique = avecActions && !visibleColumns.some((c) => c.masqueeParDefaut)
  const groupee = !lireTri().key && lireListGroup() !== 'stage' && TRIS_PAR_URGENCE.includes(tri)
  return (
    <div className="lp-skeleton-liste lp-squelette-liste lv-view" aria-hidden="true">
      <div className="lv-wrap">
        <table className={`data-table lv-table calm-list${avecActions ? ' lv-avec-actions' : ''}${elastique ? ' lv-nom-elastique' : ''}`}>
          <colgroup>
            <col style={{ width: 36 }} />
            {visibleColumns.map((c) => <col key={c.id} data-col={c.id} style={{ width: c.width }} />)}
          </colgroup>
          <thead>
            <tr>
              <th className="lv-check-col"><span className="lp-squelette-case" /></th>
              {visibleColumns.map((c) => (
                <th key={c.id} className={c.classeEntete}>
                  <span className="inline-flex items-center gap-1"><span className="lv-th-btn">{c.header}</span></span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groupee && (
              <tr className="lv-titre">
                <td colSpan={visibleColumns.length + 1}><span className="lp-squelette-barre" style={{ width: 120 }} /></td>
              </tr>
            )}
            {Array.from({ length: 8 }).map((unused, i) => (
              <tr key={i}>
                <td className="lv-check-col"><span className="lp-squelette-case" /></td>
                {visibleColumns.map((c) => <td key={c.id} className={c.classeEntete}><span className="lp-squelette-barre" /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function LeadsPage() {
  // VX82 — titre d'onglet dédié (chrome navigateur vivant).
  useDocumentTitle('Leads')
  const dispatch = useDispatch()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    leads, leadsLoading, leadsError, leadsErrorStatus, leadsNonRelus, leadsParams, fetchLeadsInFlight, leadsCrees,
  } = useSelector(s => s.crm)
  // L5F-160 — la liste d'abord : les lectures d'appoint attendent la première page (ou son échec).
  const premierePageVenue = leadsParams != null || Boolean(leadsError)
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
    if (premierePageVenue && peutAssignables) crmApi.getAssignableUsers().then(r => setUsers(r.data.results ?? r.data)).catch(() => {})
  }, [premierePageVenue, peutAssignables])

  // ACVI73 — le minuteur « À contacter » du kanban lit le réglage servi.
  const [slaBreach, setSlaBreach] = useState(null)
  useEffect(() => {
    if (premierePageVenue) crmApi.getSlaBreach().then(r => setSlaBreach(r.data)).catch(() => {})
  }, [premierePageVenue])

  // WIR229/FG33 — modèles CRM pour le panneau « WhatsApp en masse » (choix
  // du modèle avant `prepare_whatsapp`, jamais un envoi automatique).
  const [messageTemplates, setMessageTemplates] = useState([])
  useEffect(() => {
    if (!premierePageVenue) return
    crmApi.getMessageTemplates()
      .then((r) => setMessageTemplates(r.data.results ?? r.data ?? [])).catch(() => {})
  }, [premierePageVenue])

  // Filtres, vue active, session et vues enregistrées du compte.
  const {
    view, setView, filters, setFilters, isFiltersStale, facets, filtered, pourAnalyse, kpiPool, recherche,
    savedViews, saveCurrentView, deleteSavedView, moveSavedView, erreurVues, verifierVues,
    activeViewName, applySavedView, buildShareUrl, dialogueSaisie, choisirFiltres, ouverture,
  } = useFiltresLeads({ searchParams, leads, currentUser, roleTier, telephone: isMobile })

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

  // (B1) — « MODE DÉPLACEMENT » du board au doigt.
  const { dragMode, setDragMode, exitDragMode, dragModeOffert } = useModeDeplacement(view)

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
  useEffect(() => { if (premierePageVenue) refreshDoublonsCount() }, [premierePageVenue])
  // Import CSV/XLSX (T9).
  const [showImport, setShowImport] = useState(false)
  // FG35 — saisie courte : le premier geste de « Nouveau lead » (L5F-182).
  const [showExpressModal, setShowExpressModal] = useState(false)

  const canDelete = useIsAdmin()
  const canReassign = useDroitMetier('crm_reassign'), canWrite = useDroitMetier('crm_modifier'), canExport = useDroitMetier('crm_export')

  // L5F-311 — le tri, dit au magasin AVANT la lecture ci-dessous (ordre des
  // effets) : en changer ne relit rien, et partir de l'écran l'oublie.
  useEffect(() => {
    dispatch(leadsUrgenceDAbord(filters.tri === 'urgence'))
    return () => { dispatch(leadsUrgenceDAbord(false)) }
  }, [dispatch, filters.tri])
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

  // Lien profond `?lead=<id>` : la fiche demandée par l'adresse.
  const { wantedLeadId, echecLien, setEchecLien, deepLead, oublierLienProfond } =
    useLienLead({ searchParams, setSearchParams, leads, leadsLoading })

  // L5F-111/112 — après un geste, seuls les leads touchés sont relus.
  const relire = useCallback((id) => dispatch(relireLeads([id])), [dispatch])

  // Gestes sur un lead : étape, perdu, responsable, relance, « Signé ».
  const {
    busyLeadId, stageError, setStageError, signeLead, setSigneLead, signeSaisie, setSigneSaisie,
    relanceLead, setRelanceLead, relanceOuverte, setRelanceOuverte, onPlanifierRelance,
    reassign, onInlineSave, onMarkPerdu, rouvrirSigne, changeStage,
  } = useGestesLead({ relire })

  // Sélection et actions de masse.
  const {
    visibleSelected, hasArchivedSelected, onToggleSelect, onToggleAll, clearSelection,
    runBulk, exportSelection, exportFiltered, bulkBusy, bulkMsg, setBulkMsg,
    waQueue, setWaQueue, waSkipped, setWaSkipped,
  } = useActionsMasse({ leads, filtered, annonces: leadsAnnonces(view, filtered, pourAnalyse) })

  const openNew = () => setShowExpressModal(true)
  const ouvrirFormulaireComplet = () => {
    setShowExpressModal(false)
    setEditLead(null); setFormDevisIntent(null); setFormFocusSection(null); setShowForm(true)
  }
  // VX187 — `useCallback` : cette fonction est passée à CHAQUE carte/ligne
  // via `viewProps` (LeadCard, ListView) ; recréée à chaque rendu de
  // LeadsPage, elle cassait React.memo(LeadCard) (nouvelle référence de prop
  // à chaque frappe ailleurs sur la page → re-rendu de TOUTES les cartes).
  // Les seules dépendances sont des setters `useState` — stables par
  // définition, `[]` suffit.
  const onOpenLead = useCallback((lead) => {
    setEditLead(lead); setFormDevisIntent(null); setFormFocusSection(null); setShowForm(true)
  }, [])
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
  const menuListes = useState(false)
  // Emplacement du pied où la liste pose ses réglages de tableau.
  const [piedHote, setPiedHote] = useState(null)
  const [colonneTriee, setColonneTriee] = useState(null)
  const [razTri, setRazTri] = useState(0)
  const [titreHote, setTitreHote] = useState(null)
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
    [menuListes[0], () => menuListes[1](false)],
    [voletFiltres[0], () => voletFiltres[1](false)],
  ])

  useAdresseLeads(filters, view, setSearchParams, adresseLibre, ouverture)

  // L5F-184 — la fiche du lead créé s'ouvre avec la réponse de la création (la liste
  // n'est pas relue) ; « Créer un autre » la referme et rouvre une saisie vide. La
  // fiche enregistre son brouillon en se fermant.
  const ouvrirLeadCree = (cree) => {
    onOpenLead(cree)
    toastSuccess('Lead créé', {
      duration: 10000,
      action: {
        label: 'Créer un autre',
        onClick: () => { setShowForm(false); setEditLead(null); setShowExpressModal(true) },
      },
    })
  }

  // VX220(b) — raccourci clavier « c l » (shortcuts.js/CommandPalette) navigue
  // vers /crm/leads?new=1 : câblage MINIMAL du paramètre — ouvre directement le
  // formulaire de création, jamais un deuxième mécanisme de quick-create
  // (NTUX possède la palette générique, périmètre réduit ici aux raccourcis
  // clavier directs, @coord NTUX9/10). Le paramètre est retiré une fois lu
  // pour ne pas rouvrir le formulaire à chaque re-render.
  useOuvrirNouveauParUrl(searchParams, setSearchParams, openNew)

  // Ouvrir un doublon depuis l'avertissement du formulaire : on charge la fiche
  // complète puis on bascule le formulaire dessus (même panneau, autre lead).
  const onOpenDuplicate = (id, apres) => {
    crmApi.getLead(id)
      .then(r => {
        setEditLead(marquerFicheLue(r.data)); setFormDevisIntent(null); setFormFocusSection(null); setShowForm(true)
        oublierLienProfond()
        apres?.()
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

  // LB6 — useMemo : `viewProps` était un objet LITTÉRAL neuf à CHAQUE rendu
  // de LeadsPage — même avec des callbacks individuellement stables
  // (useCallback ci-dessus), l'objet conteneur changeait quand même de
  // référence, ce qui aurait cassé le memo() de toute vue qui le recevrait
  // en un seul bloc. Placé AVANT les retours anticipés loading/error : les
  // Hooks doivent s'exécuter dans le MÊME ORDRE à chaque rendu (règle des
  // Hooks), jamais après un retour conditionnel.
  const viewProps = useMemo(() => ({
    leads: filtered,
    crees: leadsCrees,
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
    filtered, leadsCrees, filters.tri, onOpenLead, changeStage, onAutoQuote, onPlanifierRelance,
    refetch, busyLeadId, users, reassign, visibleSelected, onToggleSelect,
    onToggleAll, onInlineSave, onMarkPerdu, canWrite, canReassign,
  ])

  const propsAnalyse = useMemo(() => ({ ...viewProps, leads: pourAnalyse }), [viewProps, pourAnalyse])

  // Ce que les vues lisent : sous une recherche, sans la vue d'urgence.
  const filtresVus = useMemo(() => filtresAffiches(filters), [filters])

  // LB27 — au premier chargement la barre reste ; seule la zone de vue attend.
  // L5F-188 — rien avant 1 s, puis le squelette, à la forme de la vue.
  // Placé AVANT le retour anticipé error (règle des Hooks).
  const initialLoading = leadsLoading && leads.length === 0
  const { showSkeleton } = useDelayedLoading(initialLoading, ATTENTE_MUETTE)

  // ERR61 — message FR lisible plutôt qu'un objet d'erreur brut sérialisé. Le
  // slice stocke déjà `err.response.data ?? err.message` ; on reconstruit la
  // forme attendue par `errorMessageFrom` (qui lit `error.response.data`).
  // AERR100 — la liste ET la fiche restent montées quand une RELECTURE échoue :
  // le bloc plein écran n'est que pour un échec sans aucun lead en mémoire.
  const error = leadsError && leads.length === 0 ? leadsError : null
  // Un lead touché n'a pas pu être relu : sa ligne reste, la liste est dite « pas à jour ».
  const [nonRelu] = Object.values(leadsNonRelus)
  const complet = listeEstComplete({ leadsParams, fetchLeadsInFlight, leadsError })
  // Aucune page lue : l'écran n'affirme encore rien sur le contenu de la liste.
  const pasEncoreLu = leads.length === 0 && leadsParams == null && !leadsError
  // Rien à effacer : l'état vide n'offre pas un bouton sans effet.
  const effacerFiltres = rienAEffacer(filters) ? undefined : () => setFilters(filtresEffaces)
  // T4-U3-014 — la fiche ouverte par son lien (`?lead=<id>`) ne dépend JAMAIS de la liste : elle reste montée même
  // quand la liste n'a pas pu être lue.
  const fiche = (showForm || deepLead) && (
    <LeadWorkspace
      lead={showForm ? editLead : deepLead}
      ficheLue={estFicheLue(showForm ? editLead : deepLead)}
      onClose={closeForm}
      onSaved={onSaved}
      onSigneRefuse={rouvrirSigne}
      onOpenDuplicate={(id) => onOpenDuplicate(id)}
      initialDevis={showForm ? formDevisIntent : null}
      focusSection={showForm ? formFocusSection : null}
      // VX224 — session de qualification en rafale : `filtered` est déjà
      // la liste EN MÉMOIRE (même liste que ListView/KanbanView) —
      // aucune re-requête. `onOpenLead` fait déjà exactement ce qu'une
      // navigation ◀▶/J-K demande (basculer `editLead` SANS fermer la
      // fiche), réutilisé tel quel plutôt que dupliqué.
      leadsQueue={showForm ? filtered : null}
      leadsQueueComplete={complet}
      onNavigateLead={showForm ? onOpenLead : null}
    />
  )
  // L5F-109 — lien `?lead=` sans fiche : dire pourquoi. « Fermer » retire aussi le paramètre de l'adresse.
  const bandeauLien = !deepLead && echecLien && String(echecLien.id) === String(wantedLeadId) && (
    <BandeauLienEchec statut={echecLien.statut} onFermer={() => { setEchecLien(null); closeForm() }} />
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
  // L5F-165 — ce que la vue masque, dit au pied (au téléphone, en tête).
  const masquees = (
    <FichesMasquees view={view} filters={filters} setFilters={setFilters} leads={kpiPool}
      myUsername={currentUser?.username} complet={complet}
      court={isMobile} hote={isMobile && view === 'liste' ? titreHote : null}
      lienOwner={searchParams.get('owner')} lienEquipe={searchParams.get('equipe')} />
  )

  return (
    // LB2 — `data-view` pilote le contrat CSS de hauteur (index.css) : le
    // scrolleur change de propriétaire selon la vue active (board/liste vs
    // page-grow), sans dupliquer la logique en JS.
    <div
      className={`page lp-page crm-jetons${boardFullscreen ? ' lp-page--fullscreen' : ''}`}
      data-view={view}
    >
      <NombresExacts.Provider value={complet}>
      <BarreLeads
        activeViewName={activeViewName} error={error} savedViews={savedViews}
        choisirFiltres={choisirFiltres} menuListes={menuListes}
        listeComplete={complet} lecture={!complet && !leadsError && leads.length > 0}
        applySavedView={applySavedView} saveCurrentView={saveCurrentView} moveSavedView={moveSavedView}
        deleteSavedView={deleteSavedView} buildShareUrl={buildShareUrl} verifierVues={verifierVues}
        erreurVues={erreurVues} filters={filters} setFilters={setFilters} leads={leads} isMobile={isMobile}
        voletFiltres={voletFiltres} kpiPool={kpiPool} currentUser={currentUser} menuPlus={menuPlus}
        setMenuPlus={setMenuPlus} doublonsCount={doublonsCount} setShowExpressModal={setShowExpressModal}
        setShowDoublons={setShowDoublons} setShowImport={setShowImport} canExport={canExport}
        boardFullscreen={boardFullscreen} toggleBoardFullscreen={toggleBoardFullscreen}
        exportFiltered={exportFiltered} view={view} setView={setView} dragModeOffert={dragModeOffert}
        dragMode={dragMode} setDragMode={setDragMode} openNew={openNew} facets={facets}
        selection={visibleSelected.size > 0}
      />

      <BarreMasse
        visibleSelected={visibleSelected} view={view} users={users} canDelete={canDelete}
        hasArchivedSelected={hasArchivedSelected} bulkBusy={bulkBusy} runBulk={runBulk}
        exportSelection={exportSelection} clearSelection={clearSelection} messageTemplates={messageTemplates}
        canReassign={canReassign} canWrite={canWrite} canExport={canExport}
      />

      <BandeauxEtatLeads
        waQueue={waQueue} waSkipped={waSkipped} setWaQueue={setWaQueue} setWaSkipped={setWaSkipped}
        bulkMsg={bulkMsg} setBulkMsg={setBulkMsg} stageError={stageError} setStageError={setStageError}
        bandeauLien={bandeauLien} leads={leads} leadsError={leadsError} leadsErrorStatus={leadsErrorStatus}
        nonRelu={nonRelu} refetch={refetch}
      />

      {/* VX187 — atténuation discrète pendant que React rattrape le filtre
          différé (jamais sur l'input lui-même, seulement la liste rendue). */}
      {/* L5F-165 — au téléphone, la mention se lit à côté du premier titre de la
          liste, sinon au-dessus de la vue. */}
      {isMobile && !error && masquees}
      <div className="lp-view-area" style={isFiltersStale ? { opacity: 0.6 } : undefined}>
        {!error && (
          <ArchivedSearchHint
            q={filters.q}
            archived={filters.archived}
            count={filtered.length}
            recherche={recherche}
            complet={complet}
            loading={leadsLoading || pasEncoreLu}
            onWiden={() => setFilters((prev) => ({ ...prev, archived: 'tous' }))}
            onSansFiltres={() => setFilters((prev) => ({
              ...EMPTY_FILTERS, q: prev.q, tri: prev.tri, vue: prev.vue, archived: prev.archived,
            }))}
          />
        )}
        {/* Avant 1 s rien ne se voit ; l'attente est seulement annoncée. */}
        {pasEncoreLu && !showSkeleton && (
          <div className="sr-only" role="status">Lecture des leads…</div>
        )}
        {!(pasEncoreLu && !showSkeleton) && (!error ? (
        <FadeSwap
          loading={showSkeleton}
          className="lp-view-skeleton-swap"
          skeleton={showSkeleton && (view === 'liste' && !isMobile
            ? <SqueletteListe tri={filters.tri} />
            : <SqueletteVue view={view} />)}
        >
        {/* Avant la première page, aucune vue n'est montée sous le squelette. */}
        {pasEncoreLu ? null : (<>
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
            poolHorsListe={kpiPool}
            filtres={filtresVus}
            moi={currentUser?.username}
            onClearFilters={effacerFiltres}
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
          {/* L5F-307 — le téléphone ouvre sur la liste : sans aucun lead, elle
              dit comme « Par étape » quoi faire (créer au bouton flottant, importer). */}
          {view === 'liste' && isMobile && leads.length === 0 && (
            <EtatVideVueLeads totalLeads={0} title="Aucun lead"
              descriptionAucun="Créez votre premier lead ou importez votre liste pour démarrer le pipeline."
              actionAucun={(
                <Button type="button" variant="outline" size="sm" onClick={() => setShowImport(true)}>
                  Importer
                </Button>
              )} />
          )}
          {view === 'liste' && !(isMobile && leads.length === 0) && (
            <ListView {...viewProps} filtres={filtresVus} ficheOuverte={Boolean(fiche)} piedHote={piedHote}
              listeComplete={complet}
              razTri={razTri} onTriColonne={setColonneTriee} hoteMention={setTitreHote} />
          )}
          {view === 'calendrier' && <CalendarView {...propsAnalyse} />}
          {view === 'graphique' && (
            <ChartsView
              {...propsAnalyse}
              totalLeads={leads.length}
              onClearFilters={effacerFiltres}
            />
          )}
          {/* FG37 — Vue carte : leads par GPS, colorés par étape */}
          {view === 'carte' && (
            <CarteView
              leads={pourAnalyse}
              onOpenLead={onOpenLead}
            />
          )}
          {/* XSAL15 — Vue prévision : leads ouverts groupés par mois de clôture
              prévue, glisser une carte replanifie le mois. */}
          {view === 'prevision' && <ForecastView {...propsAnalyse} />}
        </Suspense>
        </>)}
        </FadeSwap>
        ) : (
          <EchecLectureLeads erreur={error} statut={leadsErrorStatus} onRetry={refetch} />
        ))}
      </div>

      {!isMobile && (
        <PiedLeads view={view} filters={filters} setFilters={setFilters} hoteRef={setPiedHote}
          masquees={!error && masquees} colonne={view === 'liste' ? colonneTriee : null}
          onTri={() => setRazTri((n) => n + 1)} />
      )}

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

      {/* FG35 — saisie courte d'un lead */}
      {showExpressModal && (
        <LeadExpressModal
          onClose={() => setShowExpressModal(false)}
          creer={(payload) => dispatch(creerLeadPuisRelire(payload))}
          onSaved={ouvrirLeadCree}
          onFormulaireComplet={ouvrirFormulaireComplet}
          // L5F-185 — la saisie ne se ferme qu'une fois la fiche lue : une lecture ratée ne perd rien.
          onOuvrirDoublon={(d) => onOpenDuplicate(d.id, () => setShowExpressModal(false))}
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
      </NombresExacts.Provider>
    </div>
  )
}
