import { useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import { Download, ChevronLeft, ChevronRight, Link2, Table2 } from 'lucide-react'
import { fetchInstallations, updateInstallation, upsertInstallation } from '../../features/installations/store/installationsSlice'
import {
  EMPTY_FILTERS,
  filterInstallations,
  statusLabel,
  statusColor,
  canonicalStatus,
  upcomingPoses,
  installerLoad,
  isNewlyAssigned,
  datePoseDe,
} from '../../features/installations/statuses'
import importApi from '../../api/importApi'
import installationsApi from '../../api/installationsApi'
import { downloadBlobInGesture } from '../../utils/downloadBlob'
import crmApi from '../../api/crmApi'
import useDroitMetier from '../../features/sav/useDroitMetier'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { useCanListAssignableUsers, useEstDirecteur, useHasPermission } from '../../hooks/useHasPermission'
import { Button, Badge, Spinner, EmptyState, Card, StatusAccentCard, toast } from '../../ui'
import PageErreurChargement from '../../components/PageErreurChargement'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import useStatutConfig from '../../features/parametres/useStatutConfig'
import FilterBar from './FilterBar'
import useDemandesTerrain from '../../features/installations/useDemandesTerrain'
import ListView, { CarteChantiers, ListeChantiers } from './views/ListView'
import KanbanView, { VueParEtape, estSituee } from './views/KanbanView'
import InstallationsSkeleton from './views/InstallationsSkeleton'
import { useConfirmDialog } from '../../ui/confirm'
import { toastWithUndo } from '../../lib/toast'
import { dateDuJourMaroc, todayLocalIso } from '../../lib/dateLocale'
import { MESSAGE_ECRITURE_EXPIREE, estEcritureExpiree } from '../../lib/apiError'
import { estRefusFranchissable } from '../../lib/passeOutre'
import InstallationDetail from './InstallationDetail'
import FicheChantier from '../../features/installations/fiche/FicheChantier'
import { resteAEncaisser } from '../../features/installations/fiche/useReservesOuvertes'
import { useDeepLinkId } from '../../hooks/useDeepLinkId'
import { SelecteurVue } from '../../ui/SelecteurVue'
import CelluleCalendrier from '../../ui/CelluleCalendrier'
import { AJourModule, DansEnteteModule, ChampRechercheModule } from '../../features/installations/coque/EnteteModule'
import { useCadrePlein, useGesteDansPlus } from '../../features/installations/coque/contexteCoque'
import VueEtatChantiers from './views/VueEtatChantiers'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import useEstTelephone from '../../hooks/useEstTelephone'

const VIEW_KEY = 'taqinor.chantiers.view'
// ACHT1950 — l'ancien écran (export, actions groupées, calendrier) s'ouvre depuis « Plus ».
const TABLEAU_COMPLET = { label: 'Tableau complet', icon: <Table2 className="size-5" /> }
const VALID_VIEWS = ['etape', 'liste', 'carte', 'tableau', 'kanban', 'calendrier']

// VX218 — horodatage de la dernière visite de l'écran (localStorage), pour
// distinguer un chantier NOUVELLEMENT confié d'un ancien (badge « Nouveau »).
// Accès défensif : un environnement sans localStorage (SSR, navigation privée
// bloquée) ne casse jamais l'écran, il désactive juste le badge.
const LAST_SEEN_KEY = 'taqinor.chantiers.lastSeen'

function safeStorage() {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null
  } catch {
    return null
  }
}

function readLastSeen() {
  try {
    return safeStorage()?.getItem(LAST_SEEN_KEY) ?? null
  } catch {
    return null
  }
}

function writeLastSeen(iso) {
  try {
    safeStorage()?.setItem(LAST_SEEN_KEY, iso)
  } catch { console.warn('InstallationsPage (writeLastSeen) : stockage indisponible') }
}

const sansAccents = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '')
const sansAccentsDe = (inst) => Object.fromEntries(
  Object.entries(inst).map(([cle, v]) => [cle, typeof v === 'string' ? sansAccents(v) : v]))

// Tour 8 (C5-1) — recherche par numéro de série, faite par le SERVEUR sur les deux sources (relevés de la
// pose et parc posé). Le nom du paramètre et la clé de refus de droit ne vivent qu'ici.
const PARAM_SERIE = 'serie'
const CLE_SERIE_IGNOREE = 'serie_ignoree'
const AUCUN_ID = []
async function chercherParSerie(serie) {
  let ignoree = false
  const lignes = await lireToutesLesPages((p) => installationsApi.getInstallations({ [PARAM_SERIE]: serie, ...p })
    .then((r) => { if (r.data?.[CLE_SERIE_IGNOREE] === true) ignoree = true; return r }))
  // Paramètre ignoré (droit absent) : la liste rendue n'est pas une réponse à ce numéro.
  return { ids: ignoree ? AUCUN_ID : lignes.map((c) => c.id), ignoree }
}

// Même règle qu'« Aujourd'hui » : quatre signes au moins, dont un chiffre. Une référence de chantier ou de
// devis (« CHT-202612-0010 ») n'est pas un numéro de série (C10-3).
const REFERENCE = /^(cht|dev)-\d{6}(-\d*)?$/i
function useChantiersParSerie(texte) {
  const [lu, setLu] = useState({ texte: '', ids: AUCUN_ID, echec: false })
  const [ignoree, setIgnoree] = useState(false)
  const serie = !ignoree && texte.length >= 4 && /\d/.test(texte) && !REFERENCE.test(texte) ? texte : ''
  useEffect(() => {
    if (!serie) return undefined
    let perime = false
    const minuteur = setTimeout(() => {
      chercherParSerie(serie).then(
        (r) => { if (!perime) { setLu({ texte: serie, ids: r.ids, echec: false }); setIgnoree(r.ignoree) } },
        () => { if (!perime) setLu({ texte: serie, ids: AUCUN_ID, echec: true }) })
    }, 250)
    return () => { perime = true; clearTimeout(minuteur) }
  }, [serie])
  const aJour = !serie || lu.texte === serie
  return { ids: serie && aJour ? lu.ids : AUCUN_ID, enCours: !aJour, cherchee: Boolean(serie) && aJour, echec: aJour && lu.echec, ignoree }
}

// Fin de lot L5 — refus SERVEUR d'un glisser, dit en clair : la raison servie
// (`statut`, `transition_block_reason`, `detail`) ou une phrase de repli, jamais
// un code ni un message technique (« Network Error », HTML d'une 500…).
const raisonServie = (err) => {
  if (!err || typeof err !== 'object') return null
  const t = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  if (Array.isArray(err.statut)) {
    const j = err.statut.map(t).filter(Boolean).join(' ')
    if (j) return j
  }
  return t(err.statut) ?? t(err.transition_block_reason) ?? t(err.detail)
}
const refusEnClair = (inst, err) => (
  `${inst.client_nom || inst.reference || 'Ce chantier'} reste à l’étape « ${statusLabel(inst.statut)} » : `
  + (raisonServie(err) ?? 'le changement n’a pas été accepté. Réessayez, ou ouvrez la fiche pour voir ce qui manque.')
)

// Paramètres SERVEUR dérivés des filtres « annulés » et « Mes chantiers ».
const serverParams = (filters) => {
  const p = {}
  if (filters.annule === 'seuls') p.annule = 'only'
  else if (filters.annule === 'sans') p.annule = 'sans'
  if (filters.mine === 'only') p.mine = 'only'
  return p
}

// ── Calendrier (inline) — miroir de la vue CRM, posé sur la date de pose servie ──
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const MAX_CHIPS_PER_DAY = 3
const pad2 = (n) => String(n).padStart(2, '0')
const localKey = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`

function poseKey(it) {
  const raw = datePoseDe(it) // ACHT1522 — la même date que la liste et la fiche
  if (!raw || typeof raw !== 'string') return null
  const [y, m, d] = raw.split('-').map((p) => parseInt(p, 10))
  if (!y || !m || !d) return null
  return localKey(y, m, d)
}

// VX149 — même mécanisme d'accent que le kanban interventions
// (`ui/StatusAccentCard`, `--kb-accent`) au lieu d'un `style={{background}}`
// posé à la main sur le point : le point lit désormais l'accent via CSS
// (`.cal-chip-dot` → `background: var(--kb-accent)`).
function Chip({ item, onOpen, onDragStart }) {
  const dot = item.annule ? '#dc2626' : statusColor(item.statut)
  const name = item.reference || item.client_nom || '(Sans réf.)'
  return (
    <StatusAccentCard
      as="button"
      variant="bare"
      accent={dot}
      type="button"
      draggable={!item.annule && item.peut_modifier !== false}
      onDragStart={(e) => onDragStart?.(e, item)}
      className={`cal-chip${item.annule ? ' cal-chip-perdu' : ''}`}
      title={`${name} — ${statusLabel(item.statut)}`}
      onClick={() => onOpen(item)}
    >
      <span className="cal-chip-dot" />
      <span className="cal-chip-name">{name}</span>
    </StatusAccentCard>
  )
}

const EFFETS_STATUT = { // AERR28 — statuts à effets durables (confirmation nommée)
  installe: 'le matériel réservé sortira du stock',
  receptionne: 'l’enquête de satisfaction et la proposition de contrat SAV partiront',
  cloture: 'le chantier sera verrouillé (réouverture : Directeur avec motif)',
}

function CalendarView({ items, onOpen, onReschedule }) {
  const [monthStart, setMonthStart] = useState(() => {
    const now = dateDuJourMaroc()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [expandedDays, setExpandedDays] = useState({})
  const [dragId, setDragId] = useState(null)

  // N4 — glisser-déposer : déposer une puce sur un autre jour met à jour
  // date_pose_prevue via le parent (qui journalise le changement côté serveur).
  const handleDragStart = (e, item) => {
    setDragId(item.id)
    try { e.dataTransfer.setData('text/plain', String(item.id)) } catch { console.warn('InstallationsPage (handleDragStart) : échec ignoré (dégradé)') }
    e.dataTransfer.effectAllowed = 'move'
  }
  const handleDrop = (cellKey) => {
    const item = (items ?? []).find((it) => it.id === dragId)
    setDragId(null)
    if (item && item.peut_modifier !== false && poseKey(item) !== cellKey) onReschedule?.(item, cellKey)
  }

  const goToday = () => {
    const now = dateDuJourMaroc()
    setMonthStart(new Date(now.getFullYear(), now.getMonth(), 1))
  }
  const goMonth = (delta) =>
    setMonthStart((d) => new Date(d.getFullYear(), d.getMonth() + delta, 1))
  const toggleDay = (key) =>
    setExpandedDays((prev) => ({ ...prev, [key]: !prev[key] }))

  const rawTitle = monthStart.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1)

  const byDay = useMemo(() => {
    const map = new Map()
    for (const it of items ?? []) {
      const key = poseKey(it)
      if (!key) continue
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(it)
    }
    return map
  }, [items])

  const cells = useMemo(() => {
    const year = monthStart.getFullYear()
    const month = monthStart.getMonth()
    const mondayOffset = (monthStart.getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const total = Math.ceil((mondayOffset + daysInMonth) / 7) * 7
    const out = []
    for (let i = 0; i < total; i += 1) {
      const date = new Date(year, month, 1 - mondayOffset + i)
      out.push({
        key: localKey(date.getFullYear(), date.getMonth() + 1, date.getDate()),
        dayNumber: date.getDate(),
        inMonth: date.getMonth() === month,
      })
    }
    return out
  }, [monthStart])

  const todayKey = todayLocalIso()

  // Aucune pose planifiée pour le mois affiché (aucune cellule du mois ne porte
  // de chantier) → indice FR explicite plutôt qu'un calendrier vide silencieux.
  const moisVide = cells.every(
    (cell) => !cell.inMonth || (byDay.get(cell.key) ?? []).length === 0)

  return (
    <div className="cal-root">
      <div className="cal-header">
        <div className="cal-nav flex items-center gap-1">
          <Button type="button" size="sm" variant="outline"
                  onClick={() => goMonth(-1)} aria-label="Mois précédent">
            <ChevronLeft />
          </Button>
          <Button type="button" size="sm" variant="outline"
                  onClick={() => goMonth(1)} aria-label="Mois suivant">
            <ChevronRight />
          </Button>
        </div>
        <h3 className="cal-title">{title}</h3>
        <Button type="button" size="sm" variant="outline" onClick={goToday}>
          Aujourd&apos;hui
        </Button>
      </div>

      {moisVide && (
        <p className="cal-empty-month py-2 text-center text-sm text-muted-foreground">
          Aucune pose planifiée ce mois.
        </p>
      )}

      <div className="cal-grid" role="grid" aria-label={`Calendrier ${title}`}>
        {WEEKDAYS.map((day) => (
          <div key={day} className="cal-weekday">{day}</div>
        ))}
        {cells.map((cell) => (
          <CelluleCalendrier
            key={cell.key}
            cell={cell}
            aujourdhui={cell.key === todayKey}
            items={byDay.get(cell.key) ?? []}
            deplie={Boolean(expandedDays[cell.key])}
            onBasculer={toggleDay}
            max={MAX_CHIPS_PER_DAY}
            classes={[dragId ? 'cal-cell-droppable' : '']}
            onDragOver={(e) => { if (dragId) e.preventDefault() }}
            onDrop={(e) => { e.preventDefault(); handleDrop(cell.key) }}
            rendrePastille={(it) => (
              <Chip key={it.id} item={it} onOpen={onOpen} onDragStart={handleDragStart} />
            )}
          />
        ))}
      </div>
    </div>
  )
}

export default function InstallationsPage() {
  // APAR54 — libellés de statuts réglés dans Paramètres › Statuts ; la version
  // change à l'arrivée du réglage et recalcule les libellés mémorisés.
  useStatutConfig('chantier')
  const dispatch = useDispatch()
  const { items, loading, error, vue, vueLue } = useSelector(s => s.installations)
  useDocumentTitle('Chantiers — Tous les chantiers') // titre d'onglet de la maquette Chantiers
  // ACHT1400 — « Tout est à jour » : l'instant RÉEL de la fin du dernier chargement réussi ; rien avant.
  const [chargeA, setChargeA] = useState(null)
  // ACHT1427 — vue SERVIE (`vue: "etat"`) : lecture de l'état seulement. L'écran
  // lit ce drapeau, jamais le rôle ; la coque garde son en-tête et son rail, qui
  // n'offre que les vues que ce lecteur peut ouvrir (garde de chaque route).
  const vueEtat = vue === 'etat'
  const currentUser = useSelector(s => s.auth?.user)
  const role = useSelector(s => s.auth?.role)

  // L5 coque-cadre (S2) — dans le cadre plein (bureau), « Par étape » est la vue
  // par défaut ; hors cadre (téléphone) la Liste reste le défaut. Seul un CHOIX
  // explicite (sélecteur de vue) est mémorisé : le défaut n'est jamais écrit.
  const plein = useCadrePlein()
  const [vueChoisie, setVueChoisie] = useState(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY)
      return VALID_VIEWS.includes(saved) ? saved : null
    } catch {
      return null
    }
  })
  // lot 2 — sur téléphone aussi, « Par étape » d'abord : la Liste (ancien écran)
  // y montrait les filtres avant le chantier du technicien.
  const telephone = useEstTelephone()
  const vueVoulue = vueChoisie ?? (plein || telephone ? 'etape' : 'tableau')
  // Synthèse SERVIE (lue plus bas) : « Carte » n'existe qu'avec une position ; sans
  // elle, « Par étape » s'affiche sans réécrire la préférence.
  const [syntheseServeur, setSyntheseServeur] = useState(null)
  const syntheseDemandee = useRef(0)
  const syntheseLue = useRef(0)
  const view = vueVoulue === 'carte' && !syntheseServeur?.positions?.some(estSituee) ? 'etape' : vueVoulue

  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const enEtape = view === 'etape'
  // Tour 6 (C6-3) — { id: statut visé } : la carte lâchée le dit tout de suite, sans changer de colonne.
  const [enRoute, setEnRoute] = useState({})
  // Verdict 1 (G4) — « Mes chantiers » relit le serveur : le dire jusqu'à la réponse.
  const [attenteMine, setAttenteMine] = useState(false)
  const basculerMine = () => {
    setAttenteMine(true)
    setFilters((f) => ({ ...f, mine: f.mine === 'only' ? EMPTY_FILTERS.mine : 'only' }))
  }
  const toutRetirer = () => {
    if (filters.mine !== EMPTY_FILTERS.mine) setAttenteMine(true)
    setFilters(EMPTY_FILTERS)
  }
  // Pastille du cadre (En retard…), gardée d'une vue de la maquette à l'autre.
  const [pastille, setPastille] = useState('tous')
  // ACHT1400 — les vues de la maquette partagent le cadre (sans l'ancien en-tête).
  const enCadre = enEtape || view === 'liste' || view === 'carte'

  // VX218 — badge « Nouveau » : chantiers assignés à moi depuis ma dernière
  // visite (lue UNE fois au montage — figée pour la session, sinon le badge
  // s'effacerait tout seul dès le premier rendu). Ouvrir l'écran efface le
  // marqueur pour la PROCHAINE visite (jamais la visite en cours).
  const [lastSeen] = useState(() => readLastSeen())
  useEffect(() => {
    writeLastSeen(new Date().toISOString())
  }, [])
  const nouveaux = useMemo(
    () => (items ?? []).filter((it) => isNewlyAssigned(it, currentUser?.id, lastSeen)),
    [items, currentUser, lastSeen],
  )
  const nouveauxIds = useMemo(() => new Set(nouveaux.map((it) => it.id)), [nouveaux])

  const texteCherche = filters.q?.trim() ?? ''
  const litLesSeries = useDroitMetier('installation_voir')
  // Le droit du PATCH d'un chantier (`installation_gerer`) ; en plus, la liste sert
  // `peut_modifier` par chantier : faux là où ce PATCH répondrait 403 ou 404.
  const peutGerer = useDroitMetier('installation_gerer')
  const parSerie = useChantiersParSerie(vueEtat ? '' : texteCherche)
  const filtered = useMemo(() => {
    // Verdict 3 (A5) — « kenitra » trouve « Kénitra » : la recherche lit les mêmes champs, sans accents des deux côtés.
    let base = filterInstallations(items, { ...filters, q: '' })
    if (texteCherche) {
      // Tour 7 — « kasbah marrakech » : chaque mot est cherché dans tous les champs (nom, ville, référence…).
      const trouves = new Set(sansAccents(texteCherche).split(/\s+/)
        .reduce((reste, mot) => filterInstallations(reste, { q: mot }), base.map(sansAccentsDe)).map((it) => it.id))
      base = base.filter((it) => trouves.has(it.id) || parSerie.ids.includes(it.id))
    }
    if (filters.nouveaux) base = base.filter((it) => nouveauxIds.has(it.id))
    // Rejeu P43-03 — sans le droit de la route d'écriture, aucune carte n'est modifiable, dans aucune vue.
    return peutGerer ? base : base.map((it) => ({ ...it, peut_modifier: false }))
  }, [items, filters, texteCherche, parSerie.ids, nouveauxIds, peutGerer])

  // Rien trouvé dans les noms et le parc répond encore : « Chargement… », jamais « aucun chantier ».
  const serieEnCours = parSerie.enCours && filtered.length === 0

  // N13 — poses à venir (≤ 7 j), calculées à la lecture. La répartition par
  // étape + le retard viennent de la synthèse SERVIE (L5 coque-cadre, voir plus bas).
  const aVenir = useMemo(() => upcomingPoses(items, 7), [items])
  const charge = useMemo(() => installerLoad(filtered, 14), [filtered])

  const [selected, setSelected] = useState(null)
  const [searchParams, setSearchParams] = useSearchParams()
  // VX172 — pending visible sur « Exporter Excel » (VX49 pose déjà le toast
  // d'erreur ; ceci ajoute juste l'état chargement manquant).
  const [xlsxBusy, setXlsxBusy] = useState(false)
  const [users, setUsers] = useState([])
  const peutListerUsers = useCanListAssignableUsers()
  // ADRG21 — « Exporter Excel » seulement avec le code de la route d'export.
  const peutExporter = useHasPermission('installation_export')
  // ADRG99 — (ré)affecter l'installateur : `technicien_assign` (route PATCH).
  const peutAffecter = useHasPermission('technicien_assign')
  // ACHT1500 — Directeur : un saut d'étape au glisser part au serveur.
  const sautDirecteur = useEstDirecteur()
  // ACHT1427 — attendre la vue servie : la vue « etat » n'affecte personne.
  const vueComplete = vueLue && !vueEtat
  // Maquette « Crochets 3 demandés » : les cartes et la liste portent la demande du chantier, pas les autres vues.
  const demandesTerrain = useDemandesTerrain(vueComplete && litLesSeries)
  const avecDemandes = useMemo(() => (demandesTerrain.size === 0 ? filtered
    : filtered.map((it) => (demandesTerrain.has(it.id) ? { ...it, demande_terrain: demandesTerrain.get(it.id) } : it))), [filtered, demandesTerrain])
  useEffect(() => {
    if (peutListerUsers && vueComplete) crmApi.getAssignableUsers().then(r => setUsers(r.data ?? [])).catch(() => {})
  }, [peutListerUsers, vueComplete])
  const setView = (v) => {
    setVueChoisie(v)
    // Les vues de la maquette n'ont pas de filtre de statut visible : un statut
    // choisi en « Tableau » n'y cache jamais des chantiers en silence.
    // Verdict 1 (G5) — l'ancien écran (Tableau, Kanban, Calendrier) s'ouvre pour la visite en
    // cours ; seule une vue de la maquette est retenue pour la suivante.
    if (v !== 'etape' && v !== 'liste' && v !== 'carte') return
    setFilters((f) => (f.statut ? { ...f, statut: EMPTY_FILTERS.statut } : f))
    try { localStorage.setItem(VIEW_KEY, v) } catch { console.warn('InstallationsPage (InstallationsPage) : stockage indisponible') }
  }

  // Les filtres « annulés » et « Mes chantiers » sont des dimensions SERVEUR :
  // on refait l'appel quand ils changent (les autres filtres restent côté client).
  // Rend les chantiers relus, ou null si la lecture a échoué.
  // ACHT1400 / ACHT1522 — une écriture répond sans les clés de carte (`etat_carte`,
  // `date_pose`…, servies par la liste seulement) : chaque geste réussi relit la liste.
  const refetch = () => Promise.resolve(dispatch(fetchInstallations(serverParams(filters))))
    .then((a) => {
      if (!a || a.error) return null
      setChargeA(new Date())
      return a.payload?.results ?? null
    })
  const { confirm } = useConfirmDialog()

  // N2 — glisser une carte change le statut ; un select réassigne l'installateur.
  // En cas d'échec serveur : message FR + resynchronisation (rollback) du tableau.
  // ACHT64 — variantes « strictes » (rejettent avec la raison du serveur) pour
  // l'action groupée de la liste, qui doit distinguer modifiés / refusés ; les
  // variantes historiques (kanban, glisser) gardent toast + resynchronisation.
  const raisonRefus = (err, repli) => {
    if (typeof err === 'string') return err
    const statut = err?.statut
    if (Array.isArray(statut) && statut.length) return statut.join(' ')
    return err?.detail || repli
  }
  const changeStatusStrict = (inst, statut) =>
    dispatch(updateInstallation({ id: inst.id, data: { statut } })).unwrap()
      .catch((err) => {
        // « Annuler » du dialogue « Passer outre » (refus marqué) : rien n'a échoué.
        throw Object.assign(new Error(raisonRefus(err, 'Changement de statut impossible.')),
          { sansSuite: err?.passe_outre === 'directeur' })
      })
  // Tour 4 (C4-10) — la réponse d'une écriture n'a pas l'état de la carte : elle garde ses autres
  // clés et dit « Mise à jour… » jusqu'à la relecture, jamais une ligne vide ni l'ancien verdict.
  const poserCarte = (carte, libelle) => dispatch(upsertInstallation({ ...carte, action: null, etat_carte: { niveau: null, libelle } }))
  const derniere = useRef({})
  const deplacer = (inst, statut) => {
    setEnRoute((r) => ({ ...r, [inst.id]: statut }))
    return installationsApi.deplacerChantier(inst.id, statut).then((res) => {
      derniere.current[inst.id] = { ...inst, ...res.data }
      poserCarte(derniere.current[inst.id], 'Mise à jour…')
    }).finally(() => setEnRoute((r) => ({ ...r, [inst.id]: undefined })))
  }
  const relire = (inst) => refetch().then((lus) => {
    if (!lus && derniere.current[inst.id]) poserCarte(derniere.current[inst.id], 'État à relire')
  })
  const reassignStrict = (inst, technicien) =>
    dispatch(updateInstallation({ id: inst.id, data: { technicien_responsable: technicien } })).unwrap()
      .catch((err) => { throw new Error(raisonRefus(err, 'Réassignation impossible.')) })
  // AERR28 — Installé / Réceptionné / Clôturé ont des effets durables :
  // confirmation nommée d'abord ; les autres pas : PATCH immédiat + « Annuler ».
  const onChangeStatus = async (inst, statut, { auGlisser = false } = {}) => {
    const nom = inst.reference || `#${inst.id}`
    const effet = EFFETS_STATUT[canonicalStatus(statut)]
    const reste = canonicalStatus(statut) === 'cloture' ? await resteAEncaisser(inst.id) : ''
    if (effet && !(await confirm({
      title: `Passer ${nom} à « ${statusLabel(statut)} » ?`,
      description: `${nom} passera à « ${statusLabel(statut)} » : ${effet}.${reste && ` ${reste}`}`,
      confirmLabel: 'Confirmer', cancelLabel: 'Annuler', destructive: false,
    }))) return
    const avant = inst.statut
    const reussi = () => {
      relire(inst)
      if (!effet) toastWithUndo({
        message: `${nom} passé à « ${statusLabel(statut)} ».`,
        onUndo: () => deplacer(inst, avant).then(() => relire(inst)).catch(() => { toast.error('Annulation impossible.'); refetch() }),
      })
      return null
    }
    // Fin de lot L5 — glisser refusé par le serveur : la phrase revient à la vue
    // (bandeau au-dessus du tableau), la carte reste dans sa colonne, on relit.
    if (auGlisser) {
      // Verdict 3 (A3) — le bandeau est le SEUL message : la bulle d'erreur commune est tue pour cette requête.
      return deplacer(inst, statut)
        .then(reussi)
        .catch((err) => {
          // « Annuler » du dialogue « Passer outre » : rien n'a échoué, aucun refus à redire (comme la fiche).
          if (estRefusFranchissable(err)) return undefined
          refetch()
          return estEcritureExpiree(err) ? MESSAGE_ECRITURE_EXPIREE : refusEnClair(inst, err?.response?.data)
        })
    }
    return changeStatusStrict(inst, statut).then(reussi)
      .catch((e) => { if (e?.sansSuite) return; toast.error(e?.message || 'Changement de statut impossible.'); refetch() })
  }
  const onReassign = (inst, technicien) =>
    reassignStrict(inst, technicien).then(refetch)
      .catch(() => { toast.error('Réassignation impossible.'); refetch() })
  // N4 — replanifier la pose via glisser-déposer sur le calendrier (le serveur
  // journalise le changement de date dans le chatter).
  // AERR30 — toast nommé + « Annuler » (appel inverse, patron PlanificationPage).
  // D-CHL5-52 — le serveur efface l'ancienne fin d'une pose reportée : défaire la rend.
  const replanifier = (inst, date, fin) =>
    dispatch(updateInstallation({ id: inst.id, data: { date_pose_prevue: date, ...(fin ? { date_pose_fin_prevue: fin } : {}) } })).unwrap()
  // ACHT1522 — une intervention de pose datée fait foi (`date_pose` servie) : la
  // date saisie du chantier ne la déplace pas. Le dire, sans rien laisser écrit,
  // plutôt qu'annoncer un déplacement que le calendrier ne montre pas.
  const jourMois = (iso) => iso.split('-').slice(1).reverse().join('/')
  const poseTenue = (inst, date) => toast.error(
    `La pose de ${inst.reference || `#${inst.id}`} reste au ${jourMois(date)} : une intervention de pose est planifiée ce jour-là. `
    + 'Déplacez-la dans le Planning.')
  const onReschedule = async (inst, dateKey) => {
    const avant = inst.date_pose_prevue ?? null
    const servie = datePoseDe(inst)
    if (servie && servie !== avant) { poseTenue(inst, servie); return }
    try {
      await replanifier(inst, dateKey)
      const relue = datePoseDe((await refetch())?.find((it) => it.id === inst.id))
      if (relue && relue !== dateKey) {
        await replanifier(inst, avant, inst.date_pose_fin_prevue)
        await refetch()
        poseTenue(inst, relue)
        return
      }
      toastWithUndo({
        message: `Pose de ${inst.reference || `#${inst.id}`} déplacée au ${jourMois(dateKey)}`,
        onUndo: () => replanifier(inst, avant, inst.date_pose_fin_prevue).then(refetch).catch(() => { toast.error('Annulation impossible.'); refetch() }),
      })
    } catch { toast.error('Replanification impossible.'); refetch() }
  }
  useEffect(() => {
    let perime = false // un filtre changé entre-temps : cette réponse ne lève plus l'attente
    Promise.resolve(dispatch(fetchInstallations(serverParams(filters))))
      .then((a) => { if (!perime && a && !a.error) setChargeA(new Date()) })
      .finally(() => { if (!perime) setAttenteMine(false) })
    return () => { perime = true }
    // intentionally narrow: only `annule`/`mine` are server-side dimensions
    // (see comment above); the other filter fields are applied client-side
    // and must NOT retrigger a server refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seuls `annule`/`mine` sont des dimensions serveur ; les autres filtres sont appliqués côté client (D-ENF22)
  }, [dispatch, filters.annule, filters.mine])

  // VX79 — lien interne partageable : /chantiers?id=<pk> ouvre le panneau du
  // chantier ciblé (patron ?lead= de LeadsPage — état DÉRIVÉ, aucun effet).
  // Fermer retire le paramètre pour ne pas ré-ouvrir la fiche. Un id absent des
  // chantiers chargés est signalé par un EmptyState inline (jamais page blanche).
  // Un chantier hors de la liste chargée (filtre « Mes chantiers », accès par l'assistant) est lu par son id.
  const { wantedId, deepItem, deepLoading } = useDeepLinkId(
    searchParams, setSearchParams, items,
    { fetchById: (id) => installationsApi.getInstallation(id), chargement: loading },
  )
  // VX79 — id demandé mais introuvable (une fois le chargement terminé) : on
  // affiche un EmptyState inline plutôt qu'un panneau vide ou une page blanche.
  const deepMissing = !!wantedId && !loading && !deepLoading && !deepItem

  // ACHT1301 — compteurs SERVEUR (`chantiers/synthese/`, tous les chantiers),
  // relus quand la liste change (ex. après un glisser) ; aucun recompte client.
  // L5 coque-cadre — lus par TOUTES les vues : la Liste et « Par étape » montrent
  // le même chiffre par étape (avant : Liste « Clôturé 0 » recompté sur la page
  // chargée, Par étape « Clôturé 23 » servi).
  useEffect(() => {
    // ACHT1427 — la synthèse n'est pas servie à la vue « etat » (403) : on attend la vue.
    if (!vueComplete) return undefined
    // Tour 4 (C4-10) — après un geste, la liste change deux fois (carte, puis relecture) : la
    // première synthèse arrivée s'affiche tout de suite, seule une plus ancienne est écartée.
    const rang = ++syntheseDemandee.current
    const poser = (valeur) => { if (rang > syntheseLue.current) { syntheseLue.current = rang; setSyntheseServeur(valeur) } }
    Promise.resolve(installationsApi.getChantiersSynthese?.())
      .then((r) => poser(r?.data ?? null))
      .catch(() => poser(null))
    return undefined
  }, [items, vueComplete])

  // RC7-4 — `?onglet=` ne vaut que pour la fiche du lien : il part avec elle.
  const clearDeepLink = () => {
    if (!searchParams.has('id')) return
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('id')
      next.delete('onglet')
      return next
    }, { replace: true })
  }

  // C3 — ouvrir une fiche POSE ?id=<pk> (entrée d'historique : « Précédent »
  // la ferme) ; fermer le retire. La fiche ouverte suit l'URL.
  const onOpen = (it) => {
    setSelected(it)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('id', String(it.id))
      next.delete('onglet')
      return next
    })
  }
  const onClose = () => { setSelected(null); clearDeepLink() }
  useGesteDansPlus(TABLEAU_COMPLET, vueComplete && ['etape', 'liste', 'carte'].includes(view), () => { onClose(); setView('tableau') })
  const onSaved = () => { refetch(); setSelected(null); clearDeepLink() }
  // C4 — « Mettre à jour » garde la fiche ouverte : on relit seulement la liste.
  const onEnregistre = () => { refetch() }

  // VX79 — « Copier le lien » : URL INTERNE de l'ERP (jamais un lien public) que
  // l'on peut envoyer à un collègue — /chantiers?id=<pk> rouvre le même chantier.
  const copierLien = async (it) => {
    const url = `${window.location.origin}/chantiers?id=${it.id}`
    try { await navigator.clipboard?.writeText(url) } catch { console.warn('InstallationsPage (copierLien) : presse-papier indispo') }
    toast.success('Lien du chantier copié.')
  }

  // Panneau ouvert : sélection manuelle OU chantier ciblé par le lien profond.
  // C3 — sans ?id= (Précédent, Fermer), aucune fiche : l'URL fait foi.
  const detailItem = wantedId
    ? ((selected && String(selected.id) === String(wantedId)) ? selected : deepItem)
    : null

  // J143 — chargement différé anti-scintillement (foundation useDelayedLoading) :
  // rien sous 300 ms, spinner discret jusqu'à 500 ms, puis squelette calqué sur
  // la vue active (kanban / liste / calendrier). Le squelette ne s'affiche que
  // lors d'un PREMIER chargement (aucun chantier déjà à l'écran) — un refetch en
  // arrière-plan garde le tableau en place.
  // Tour 6 (C5-6) — l'écran a déjà été servi une fois : le cadre reste, avec ses cartes en attente.
  const cadreGarde = Boolean(chargeA) && (enEtape || view === 'liste' || view === 'carte')
  const relecture = cadreGarde && loading && items.length === 0
  const firstLoad = loading && items.length === 0 && !cadreGarde
  const { showSpinner, showSkeleton } = useDelayedLoading(firstLoad)
  if (firstLoad && !showSkeleton) {
    // Phase imperceptible (rien) ou spinner discret — on ne monte pas encore le
    // squelette pour ne pas clignoter sur un chargement rapide.
    return (
      <div className="page lp-page">
        {showSpinner && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 py-16 text-sm text-muted-foreground"
          >
            <Spinner /> Chargement des chantiers…
          </div>
        )}
      </div>
    )
  }

  // Tour 3 — rien de servi : le dire, au lieu de colonnes vides. « Mes chantiers » ou un
  // technicien (portée bornée par le serveur) : rien ne lui est confié.
  let aucun = null
  if (!loading && items.length === 0 && filters.annule === EMPTY_FILTERS.annule) {
    if (filters.mine === 'only') aucun = 'Aucun chantier ne vous est confié pour le moment. « Tous » affiche les autres.'
    else aucun = role === 'normal' ? 'Aucun chantier ne vous est confié pour le moment.' : 'Aucun chantier pour le moment.'
  }

  // Tour 8 (C5-1) — le serveur a cherché ce numéro : le dire, ou dire que la recherche n'a pas répondu.
  if (!aucun && parSerie.cherchee && filtered.length === 0) {
    aucun = parSerie.echec
      ? 'La recherche par numéro de série n’a pas répondu. Réessayez dans un instant.'
      : `0 chantier pour ce numéro de série : « ${texteCherche} ». Aucun client, ville ou référence ne correspond non plus.`
  }

  // L'erreur ne couvre tout l'écran QUE si rien n'est chargé (échec initial).
  // Avec des chantiers déjà à l'écran, une erreur de fond (ex. écriture refusée)
  // s'affiche en bandeau au-dessus du tableau sans démonter le board, les
  // modales ouvertes ni la position de défilement.
  if (error && items.length === 0) {
    return <PageErreurChargement title="Impossible de charger les chantiers" error={error} onRetry={refetch} />
  }

  // ACHT1427 — Décision fondateur 19/12/2026 : lecture ouverte au commercial,
  // restreinte à l'état. Cartes + frise seulement, ni glisser ni action.
  if (vueEtat) {
    return <VueEtatChantiers items={items} wantedId={wantedId} onOpen={onOpen} onClose={onClose} />
  }

  return (
    <div className="page lp-page">
      {error && (
        <div role="alert"
             className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <span className="flex-1">
            {typeof error === 'string' ? error : 'Une erreur est survenue. Réessayez.'}
          </span>
          <Button size="sm" variant="outline" onClick={refetch}>Réessayer</Button>
        </div>
      )}
      {!enCadre && (<>
      <div className="page-header lp-header">
        <h2 className="flex flex-wrap items-center gap-2">
          Chantiers
          <Badge tone="primary">{filtered.length}</Badge>
          {/* NEUF-D (rejeu 4) — les pastilles héritaient du titre la police
              d'affichage (Archivo : espace de 0,2 em) et son interlettrage
              négatif calculé à 36 px (−0,9 px) : à 12 px l'espace tombait à
              ~1,5 px, mots collés. Police du corps, interlettrage normal, un
              seul nœud de texte. */}
          {aVenir.length > 0 && (
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full bg-info/10 px-2 py-0.5 font-brand text-xs font-semibold tracking-normal text-info"
              onClick={() => setFilters((f) => ({ ...f, statut: 'planifie' }))}
              title="Filtrer les chantiers planifiés"
            >
              {`${aVenir.length} pose(s) à venir (≤ 7 j)`}
            </button>
          )}
          {/* VX218 — raccourci « Mes nouveaux chantiers » : chantiers qui
              m'ont été assignés depuis ma dernière visite. */}
          {nouveaux.length > 0 && (
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 font-brand text-xs font-semibold tracking-normal text-success"
              onClick={() => setFilters((f) => ({ ...f, mine: 'only', nouveaux: true }))}
              title="Filtrer mes chantiers nouvellement assignés"
              data-testid="chantiers-nouveaux-shortcut"
            >
              {`${nouveaux.length} nouveau(x) chantier(s)`}
            </button>
          )}
        </h2>
        <div className="page-header-actions lp-header-actions flex flex-wrap items-center gap-2">
          {/* VX79 — « Copier le lien » du chantier ouvert : URL INTERNE
              partageable (/chantiers?id=<pk>), pour l'envoyer à un collègue. */}
          {detailItem && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => copierLien(detailItem)}
              title="Copier le lien interne de ce chantier (à envoyer à un collègue)"
            >
              <Link2 /> Copier le lien
            </Button>
          )}
          {peutExporter && <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={xlsxBusy}
            onClick={() => {
              const pending = downloadBlobInGesture()
              setXlsxBusy(true)
              importApi.exportList('chantiers', filtered.map(i => i.id))
                .then(r => pending.deliver(r.data, 'chantiers.xlsx'))
                .catch(() => {})
                .finally(() => setXlsxBusy(false))
            }}
          >
            {xlsxBusy ? <Spinner /> : <Download />} Exporter Excel
          </Button>}
          <SelecteurVue view={view} onChange={setView}
            options={[
              { value: 'etape', label: 'Par étape' },
              { value: 'liste', label: 'Liste' },
              { value: 'tableau', label: 'Tableau' },
              { value: 'kanban', label: 'Kanban' },
              { value: 'calendrier', label: 'Calendrier' },
            ]} />
        </div>
      </div>

      <FilterBar filters={filters} setFilters={setFilters} items={items} />
      </>)}

      {/* L5 coque-cadre — vue par étape en plein cadre : la recherche de la liste
          (même filtre `q`, celui de FilterBar, masquée ici) passe dans l'en-tête du module. */}
      {enCadre && (
        <DansEnteteModule>
          {/* Le numéro de série n'est promis que si le compte lit les chantiers (droit du module) et que le serveur ne l'a pas ignoré. */}
          <ChampRechercheModule libelle="Rechercher un chantier" placeholder={litLesSeries && !parSerie.ignoree ? 'Client, ville, référence ou numéro de série' : 'Client, ville ou référence'}
            valeur={filters.q} onChange={(q) => setFilters((f) => ({ ...f, q }))} />
          <AJourModule lueA={chargeA} />
        </DansEnteteModule>
      )}

      {/* VX79 — lien profond ?id=<pk> pointant vers un chantier introuvable :
          EmptyState inline (jamais une page blanche). */}
      {deepMissing && (
        <EmptyState
          title="Chantier introuvable"
          description="Le chantier de ce lien n'existe plus ou n'est pas accessible."
          action={<Button size="sm" variant="outline" onClick={clearDeepLink}>Fermer</Button>}
          className="my-2 border-warning/40"
        />
      )}

      {/* N14 — synthèse par étape + nb en retard, lus dans la synthèse SERVIE
          (L5 coque-cadre) ; rien de servi → la rangée est omise (aucun chiffre inventé). */}
      {!enCadre && Array.isArray(syntheseServeur?.par_etape) && syntheseServeur.par_etape.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 py-1 text-xs" data-testid="chantiers-synthese-liste">
          {syntheseServeur.par_etape.map((l) => (
            <button
              key={l.cle}
              type="button"
              className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 font-medium text-muted-foreground hover:bg-muted"
              onClick={() => setFilters((f) => ({ ...f, statut: l.cle }))}
              title={`Filtrer : ${statusLabel(l.cle)}`}
            >
              <span className="size-2 rounded-full" style={{ background: statusColor(l.cle) }} />
              {statusLabel(l.cle)}
              <span className="tabular-nums font-semibold text-foreground">{l.nombre}</span>
            </button>
          ))}
          {syntheseServeur.en_retard > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 font-semibold text-destructive">
              {syntheseServeur.en_retard} pose(s) en retard
            </span>
          )}
        </div>
      )}

      {/* N14 — charge installateur (poses à venir ≤ 14 j) sur Kanban/Calendrier. */}
      {(view === 'kanban' || view === 'calendrier') && charge.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 py-1 text-xs">
          <span className="font-semibold text-muted-foreground">Charge (≤ 14 j) :</span>
          {charge.map((c) => (
            <span key={c.nom}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
              {c.nom}
              <span className="tabular-nums font-semibold text-foreground">{c.count}</span>
            </span>
          ))}
        </div>
      )}

      <div className="lp-view-area">
        {showSkeleton && (
          <>
            <span className="sr-only" role="status" aria-live="polite">
              Chargement des chantiers…
            </span>
            <InstallationsSkeleton view={view === 'tableau' ? 'liste' : view} />
          </>
        )}
        {!showSkeleton && enEtape && (
          <VueParEtape items={avecDemandes} enRoute={enRoute} filtre={pastille} onFiltre={setPastille} sautDirecteur={sautDirecteur} synthese={syntheseServeur} onOpen={onOpen} onChangeStatus={onChangeStatus}
            mine={filters.mine === 'only'} onVue={setView} onTous={toutRetirer}
            restreint={Boolean(filters.q?.trim()) || filters.mine === 'only'}
            onListeStatut={(statut) => { setFilters((f) => ({ ...f, statut })); setView('tableau') }}
            onMine={basculerMine} attente={attenteMine || serieEnCours || relecture} aucun={aucun} />
        )}
        {!showSkeleton && view === 'liste' && (
          <ListeChantiers items={avecDemandes} filtre={pastille} onFiltre={setPastille} nouveauxIds={nouveauxIds} synthese={syntheseServeur} onOpen={onOpen}
            mine={filters.mine === 'only'} onVue={setView} onTous={toutRetirer}
            restreint={Boolean(filters.q?.trim()) || filters.mine === 'only'}
            onMine={basculerMine} attente={attenteMine || serieEnCours || relecture} aucun={aucun} />
        )}
        {!showSkeleton && view === 'carte' && (
          <CarteChantiers items={filtered} filtre={pastille} onFiltre={setPastille} synthese={syntheseServeur} onOpen={onOpen}
            mine={filters.mine === 'only'} onVue={setView} onTous={toutRetirer}
            restreint={Boolean(filters.q?.trim()) || filters.mine === 'only'}
            onMine={basculerMine} attente={attenteMine || serieEnCours || relecture} aucun={aucun} />
        )}
        {!showSkeleton && view === 'tableau' && (
          <ListView items={filtered} onOpen={onOpen} users={users}
                    onChangeStatus={onChangeStatus} onReassign={peutAffecter ? onReassign : undefined}
                    onChangeStatusStrict={changeStatusStrict}
                    onReassignStrict={peutAffecter ? reassignStrict : undefined} onBatchDone={refetch}
                    nouveauxIds={nouveauxIds} />
        )}
        {!showSkeleton && view === 'kanban' && (
          <KanbanView items={filtered} sautDirecteur={sautDirecteur} onOpen={onOpen} onChangeStatus={onChangeStatus}
                      users={users} onReassign={peutAffecter ? onReassign : undefined} nouveauxIds={nouveauxIds} />
        )}
        {!showSkeleton && view === 'calendrier' && (
          filtered.length === 0 ? (
            <Card className="p-0">
              <EmptyState
                title="Aucun chantier à planifier"
                description="Aucun chantier ne correspond aux filtres actuels."
                className="border-0"
              />
            </Card>
          ) : (
            <CalendarView items={filtered} onOpen={onOpen} onReschedule={onReschedule} />
          )
        )}
      </div>

      {detailItem && (
        <InstallationDetail installation={detailItem} onglet={searchParams.get('onglet') ?? undefined} onClose={onClose} onSaved={onSaved} onEnregistre={onEnregistre}
          fiche={(contexte) => <FicheChantier {...contexte} />} />
      )}
    </div>
  )
}
