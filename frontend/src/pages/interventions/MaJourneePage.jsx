// F22 — « Ma journée » : l'écran unique du technicien sur le terrain. Affiche
// les interventions du jour qui lui sont assignées, dans l'ordre, chacune
// s'ouvrant directement sur son flux préparation → capture sur site →
// complétion (les mêmes panneaux F5–F19 que le volet détail). Pensé
// thumb-reachable et 100 % en français. La portée « seulement les miennes » est
// garantie côté serveur par le rôle Technicien (scope_queryset) ; aucun prix
// d'achat ni marge n'est exposé.
//
// VX42 — Terrain un-tap : deux boutons directs (téléphone, navigation) sur
// chaque carte — l'action la plus fréquente d'un technicien garé était à
// 3 taps (ouvrir la fiche → onglet Trajet → bouton). Rail d'onglets
// icône+libellé (au lieu des 9 icônes seules) avec bandeau « Prochaine
// action ». FAB « Photo rapide » posé au pouce.
import {
  useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from 'react'
import { ReactReduxContext } from 'react-redux'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  MapPin, ChevronRight, ChevronDown, ClipboardList, Navigation, Camera,
  Tag, ScanBarcode, ListChecks, Mic, ShieldCheck, Wrench, AlertOctagon, CloudRain, Phone,
  PenLine, RefreshCw, CircleCheck, Map as MapIcon, Package, ArrowRight, MoonStar,
} from 'lucide-react'
import PlanPoseTerrain from '../../features/installations/PlanPoseTerrain'
import { safeGet, safeRemove, safeSet } from '../../lib/safeStorage'
import installationsApi from '../../api/installationsApi'
import CartePriseEnMain from '../../features/onboarding/priseEnMain/CartePriseEnMain'
import useFonctionAllumee from '../../features/onboarding/priseEnMain/useFonctionAllumee'
import BoutonAide from '../../features/installations/terrain/BoutonAide'
import useAideTerrain from '../../features/installations/terrain/useAideTerrain'
import '../../features/installations/terrain/unSeulOr.css'
import { LIEUX, aFaire, adresseDe } from '../../features/onboarding/priseEnMain/commun'
import { designerDesQuIlParait } from '../../features/onboarding/priseEnMain/viser'
import { premiereErreurDeLaCoupure } from '../../lib/apiError'
import { deLigne, mesure } from '../../features/installations/libelleArticle'
import {
  Skeleton, EmptyState, Badge, StatusPill, StatusAccentCard, Button,
  Sheet, SheetContent, SheetHeader, SheetTitle,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  toast,
  // APX26 — bandeau « Prochaine action » partagé avec la fiche chantier
  // (la duplication était auto-documentée juste sous NEXT_ACTION).
  NextActionBanner,
  // EZ9 — bascule « Plein soleil » (écran terrain).
  SunlightToggle,
} from '../../ui'
import { useIsMobile } from '../../ui/ResponsiveDialog'
import { usePullToRefresh } from '../../ui/usePullToRefresh'
// Revue chantier 26/10/2026 — suivi de position AUTOMATIQUE pendant la
// session d'intervention ouverte (en route / sur site), bandeau visible, après
// un accusé de réception unique de la notice (loi 09-08). Monté au niveau de
// la PAGE (plus dans la fiche) : il tourne sans que le technicien ouvre quoi
// que ce soit. Coexiste avec le check-in manuel F6, jamais remplacé.
import GpsTrackingToggle, {
  MesPositionsDuJour, viderTamponsGpsEnAttente,
} from '../../features/installations/GpsTrackingToggle'
// Fondateur 27/10/2026 — l'accord aux conditions d'utilisation
// (géolocalisation) est une condition BLOQUANTE de l'écran terrain.
import ConsentementGpsBloquant, {
  consentementBloquant,
} from '../../features/installations/ConsentementGpsBloquant'
import {
  PreparationPanel, TrajetPanel, PhotosPanel, VoletSurPlace, JourneeEnLecture, RetourMaJournee,
} from '../../features/installations/InterventionFieldExecution'
import {
  SerialsPanel, ConsommationPanel, MemosPanel, ReservesPanel,
  ToolReturnPanel, SafetyPanel, FichePanel, CompteRenduButton, CodePanel,
} from '../../features/installations/InterventionCapturePanels'
import { SignatureClientPanel } from '../../features/installations/SignatureClientPanel'
import ChantierChecklist from '../installations/ChantierChecklist'
import ManqueMateriel from '../../features/installations/terrain/ManqueMateriel'
import { direDemande } from '../../features/installations/terrain/direDemande'
import ChargementNonConfirme from '../../features/installations/terrain/ChargementNonConfirme'
import BarreJournee from '../../features/installations/terrain/BarreJournee'
import useLignesEntieres from '../../features/installations/terrain/useLignesEntieres'
import PastilleEnvoi from '../../features/installations/terrain/PastilleEnvoi'
import useEstTelephone from '../../hooks/useEstTelephone'
import { cleOnboarding } from '../../features/offlinesync/aideTerrain'
// APX29 — carte des arrêts, partagée avec l'onglet « Ma tournée » (planification).
import TourneeStops from '../../features/installations/TourneeStops'
import AFaireAujourdhui from '../../features/offlinesync/mobile/AFaireAujourdhui'
import MeteoTerrainCard from '../../features/installations/MeteoTerrainCard'
import { readCache } from '../../features/offlinesync/readCache'
import { surTourneeTardive } from '../../features/offlinesync/lectureRapide'
import { prefetchRoute } from '../../router/prefetchMap'
import {
  chargementAConfirmer, declareAujourdhui, estDuJour, etatJournee, finDeJourneeLe, finDuSuivi,
} from '../../features/installations/terrain/etatJournee'
import DonneesHorsLigneBanner from '../../features/offlinesync/DonneesHorsLigneBanner'
import OnboardingTerrain from '../../features/offlinesync/OnboardingTerrain'
import {
  interventionStatusLabel, INTERVENTION_TYPES, raisonRefusStatut,
  INTERVENTION_STATUSES, INTERVENTION_STATUS_LABELS,
  // EZ6 — rang dans la machine à états (miroir de Intervention.STATUT_ORDER).
  interventionStatusRank,
} from '../../features/installations/statuses'
// EZ6 — toast « Annuler » 6 s (VX95 : l'effet a déjà eu lieu, l'undo l'inverse).
import { toastWithUndo } from '../../lib/toast'
// VX132 — anti-scintillement propagé (voir InstallationsPage.jsx).
import useWakeLock from '../../hooks/useWakeLock'
import useDroitMetier from '../../features/sav/useDroitMetier'
import { heureMaroc, todayLocalIso } from '../../lib/dateLocale'
import IndicateurTirerPourActualiser from '../../ui/IndicateurTirerPourActualiser'
// ACHT1341 — état d'envoi de la file hors ligne (MÊME crochet que le badge d'en-tête).
import { useFieldOutbox } from '../../features/installations/offline/useFieldOutbox'
import OfflineSyncIndicator from '../../features/installations/offline/OfflineSyncIndicator'
import { arretAvecSaisies, useSaisiesEnAttente } from '../../features/installations/terrain/saisiesEnAttente'
import { useOnlineStatus } from '../../ui/OfflineState'
import FinDeJournee from '../../features/installations/terrain/FinDeJournee'
import { ecritureOuverte } from '../../features/installations/ecritures'
// fix-tel S2 — écran plein (sans la mise en page de l'ERP) : le verrou d'écran local reste monté.
import AppLockGate from '../../features/pwa/AppLockGate'

// VX105 — clés de persistance de session (survit à un backgrounding suivi d'un
// rechargement — appel entrant en chantier) : fiche ouverte + onglet visité.
const SS_ACTIVE = 'mj.activeId'
const SS_TAB = 'mj.tab'

const TYPE_LABELS = Object.fromEntries(
  INTERVENTION_TYPES.map((t) => [t.value, t.label]))
const typeLabel = (k) => TYPE_LABELS[k] ?? k ?? '—'

// VX149 — accent par TYPE d'intervention (pose/raccordement/mise en
// service/contrôle/dépannage) — un axe différent du statut (déjà porté par
// StatusPill) : chaque ligne se différencie visuellement au premier coup
// d'œil, même style d'accent que le kanban (`ui/StatusAccentCard`).
const TYPE_ACCENT = {
  pose: '#3b82f6',
  raccordement: '#a855f7',
  mise_en_service: '#16a34a',
  controle: '#0ea5e9',
  depannage: '#f59e0b',
}
const typeAccent = (k) => TYPE_ACCENT[k] ?? '#64748b'

// VX226(a) — `priorite` (XFSM4, Intervention.Priorite : urgente/haute/
// normale) est déjà annotée + TRIÉE côté serveur (views/intervention.py,
// `priorite_rang`) mais n'était JAMAIS rendue ici : une réaffectation
// urgente se noyait visuellement parmi les interventions normales, dans le
// même ordre que le tri serveur sans aucun repère. `normale` = comportement
// actuel (aucune puce — silence visuel, pas de bruit sur le cas courant).
const PRIORITE_BADGE = {
  urgente: { tone: 'danger', label: 'Urgente' },
  haute: { tone: 'warning', label: 'Haute' },
}

// ── EZ6 — dérivation du statut depuis les horodatages ────────────────────────
// Les trois horodatages terrain (F6) et le statut (F3) qu'ils IMPLIQUENT.
// L'ordre compte : si plusieurs sont posés d'un coup (retour de synchro
// hors-ligne), c'est le plus avancé qui gagne.
const HORODATAGE_STATUT = [
  ['depart_depot_le', 'en_route'],
  ['arrivee_site_le', 'sur_site'],
  ['retour_depot_le', 'terminee'],
]

/**
 * EZ6 — statut à appliquer après un horodatage, ou `null` s'il n'y a rien à
 * faire. Pur (testable) et volontairement CONSERVATEUR :
 *  - il faut un horodatage NOUVEAU (absent avant, présent après) ;
 *  - jamais de RECUL automatique (un check-in retapé ne ramène pas « Sur site »
 *    une intervention déjà « Terminée ») — reculer reste une action manuelle ;
 *  - rien si le statut est déjà celui déduit.
 * « Tout est chargé » confirmé après coup : l'horodatage du jour, refusé jusque-là, compte comme nouveau.
 */
// eslint-disable-next-line react-refresh/only-export-components -- helper pur co-localisé (D-ENF22)
export function statutDerive(avant, apres) {
  if (!avant || !apres) return null
  let cible = null
  const vientDeCharger = chargementAConfirmer(avant) && apres.preparation_confirmee === true
  for (const [champ, statut] of HORODATAGE_STATUT) {
    if (apres[champ] && (!avant[champ] || (vientDeCharger && estDuJour(apres[champ])))) cible = statut
  }
  if (!cible || apres.statut === cible) return null
  if (interventionStatusRank(apres.statut) > interventionStatusRank(cible)) return null
  return cible
}

/**
 * EZ6 — statuts PROPOSÉS par le Select manuel : les voisins immédiats dans
 * `INTERVENTION_STATUSES` (miroir de `Intervention.STATUT_ORDER`, rang ±1) plus
 * le statut courant. C'est un ordre de LISTE, pas une règle métier : la vraie
 * garde reste `transition_block_reason` côté serveur (VX105).
 */
// eslint-disable-next-line react-refresh/only-export-components -- helper pur co-localisé (D-ENF22)
export function statutsProposables(statut) {
  const r = interventionStatusRank(statut)
  return INTERVENTION_STATUSES.filter(
    (s) => Math.abs(interventionStatusRank(s) - r) <= 1)
}

function todayISO() {
  return todayLocalIso()
}

// VX42 — Lien tel: nettoyé (chiffres et + initial), même convention que
// LeadCard.jsx/ListView.jsx.
function telHref(phone) {
  const s = String(phone ?? '').trim()
  if (!s) return null
  const cleaned = s.replace(/[^\d+]/g, '')
  return cleaned ? `tel:${cleaned}` : null
}

/**
 * ACHT1516 (lot 3) — contact du site d'un arrêt, lu dans la clé `contact_site`
 * {nom, telephone, peut_appeler, motif} du contrat `ma_tournee_journee.json` :
 *  - `href`   : lien `tel:` seulement si le serveur dit `peut_appeler` ;
 *  - `motif`  : la phrase du refus, dite telle quelle (personne opposée) ;
 *  - `manque` : un contact est connu mais sans téléphone (« à renseigner »).
 * Clé absente (réponse d'avant le lot 3, cache hors ligne) : repli sur
 * `contact_site_telephone`, que le serveur vide lui-même en cas de refus.
 */
// eslint-disable-next-line react-refresh/only-export-components -- helper pur co-localisé (D-ENF22)
export function contactSite(stop) {
  const c = stop?.contact_site
  if (c === undefined) return { href: telHref(stop?.contact_site_telephone), motif: null, manque: false }
  if (c === null) return { href: null, motif: null, manque: false }
  const href = c.peut_appeler ? telHref(c.telephone) : null
  return { href, motif: c.motif || null, manque: !href && !c.motif }
}

// VX42 — Navigation maps UNIVERSELLE : geo: sur Android (ouvre le choix
// d'appli installée), repli Google Maps web partout ailleurs (iOS Safari, etc.
// — aucune dépendance à une appli installée). Priorité aux coordonnées GPS du
// chantier (plus précises), repli sur la ville.
function mapsHref(interv) {
  const lat = interv.gps_lat, lng = interv.gps_lng
  if (lat != null && lng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
  }
  if (interv.site_ville) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(interv.site_ville)}`
  }
  return null
}

// ── ACHT1341 — téléphone « Ma journée » (maquette TelJournee) ────────────────
// Prénom du profil (store lu par son CONTEXTE, comme useDroitMetier : rendu sans
// <Provider> possible). Jamais l'identifiant de connexion.
const sansAbonnement = () => () => {}
function usePrenom() {
  const store = useContext(ReactReduxContext)?.store
  return useSyncExternalStore(store?.subscribe ?? sansAbonnement,
    () => String(store?.getState().auth?.user?.first_name ?? '').trim())
}
// ACHT1953 — le compte connecté, LU À L'INSTANT : le tampon GPS le relit avant chaque envoi.
const useLireCompte = () => {
  const store = useContext(ReactReduxContext)?.store
  return useCallback(() => store?.getState().auth?.user?.id ?? null, [store])
}
const useIdCompte = () => {
  const store = useContext(ReactReduxContext)?.store
  return useSyncExternalStore(store?.subscribe ?? sansAbonnement, useLireCompte())
}
// Accord GPS gardé pour la lecture hors ligne : au nom du COMPTE, vidé à chaque déconnexion
// (`session-bridge.js::PREFIXES_VIDES_A_LA_DECONNEXION`). Sans compte connu, rien n'est gardé ni lu.
const cleAccordGps = (compte) => `taqinor.gps-accord.${compte}`
const accordGarde = (compte) => compte != null && safeGet(cleAccordGps(compte)) === 'actif'
const garderAccord = (compte, statut) => {
  if (compte == null) return
  if (statut === 'actif') safeSet(cleAccordGps(compte), 'actif')
  else safeRemove(cleAccordGps(compte))
}
// La croix vaut pour la session, et pour ce seul compte (téléphone partagé).
const clePriseEnMain = (compte) => `mj.priseEnMainFermee.${compte}`
const priseEnMainFermee = (compte) => {
  try { return sessionStorage.getItem(clePriseEnMain(compte)) === '1' } catch { return false }
}
const fermerPriseEnMain = (compte) => {
  try { sessionStorage.setItem(clePriseEnMain(compte), '1') } catch { console.warn('MaJourneePage (fermerPriseEnMain) : stockage indisponible') }
}
const fr = (iso, o) => (iso ? new Intl.DateTimeFormat('fr-FR', o).format(new Date(iso)) : null)
const jourLong = (iso) => fr(`${iso}T12:00:00`, { weekday: 'long', day: 'numeric', month: 'long' })
const pluriel = (n, mot, suite = '') => `${n} ${mot}${n > 1 ? 's' : ''}${suite && ` ${suite}${n > 1 ? 's' : ''}`}`
const A_RENSEIGNER = 'à renseigner'
// ACHT1342 — « 60 panneaux, 4 rails » (maquette) : le premier mot d'une
// désignation se met au pluriel s'il est un nom commun du matériel ; une
// marque ou un modèle (« Huawei SUN2000 ») n'est jamais accordé.
const NOMS_MATERIEL = new Set(['panneau', 'module', 'rail', 'onduleur', 'micro-onduleur', 'batterie',
  'câble', 'cable', 'connecteur', 'coffret', 'crochet', 'pince', 'structure', 'profilé', 'boîtier',
  'disjoncteur', 'parafoudre', 'compteur', 'gaine', 'tube', 'support', 'fixation', 'attache',
  'rallonge', 'sectionneur', 'fusible', 'kit', 'cornière', 'lest', 'écrou', 'boulon', 'vis'])
// Tour 8 (T8-J1) — ce qui se mesure ne se compte pas : « 20 m de câble solaire 6 mm² », jamais
// « 20 câbles ». Le libellé est alors celui de l'écran Matériel (`deLigne`), jamais une copie.
function quantiteMateriel(l) {
  if (mesure(l).unite) return deLigne(l)
  const { quantite } = l
  const designation = String(l.designation ?? '')
  const [mot, ...reste] = designation.split(' ')
  const nom = mot.toLowerCase()
  if (!NOMS_MATERIEL.has(nom)) return `${quantite} ${designation}`
  const accorde = Number(quantite) > 1 && !/[sxz]$/.test(nom) ? `${nom}${/(eau|au|eu)$/.test(nom) ? 'x' : 's'}` : nom
  return [quantite, accorde, ...reste].join(' ')
}

// Pictos de la maquette absents de la bibliothèque d'icônes (nuage, boîte, presse-papiers,
// calendrier, épingle).
function PictoMaquette({ children, className = 'size-5', trait = 2 }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
  )
}
const PictoManque = () => (
  <PictoMaquette><path d="M12 3l8.5 4.5v9L12 21l-8.5-4.5v-9z" /><path d="M12 9v4M12 16.2v.1" /></PictoMaquette>)

const PictoCheckList = (p) => (
  <PictoMaquette trait={1.9} {...p}>
    <rect x="4.5" y="4" width="15" height="17" rx="2" /><path d="M9 3v2.5h6V3" /><path d="M8.5 11.5l1.8 1.8 3.4-3.4M8.5 17h7" />
  </PictoMaquette>)
const PictoCalendrier = (p) => (
  <PictoMaquette trait={1.9} {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></PictoMaquette>)
const PictoEpingle = (p) => (
  <PictoMaquette className="size-3.5" trait={2.6} {...p}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2" /></PictoMaquette>)

function EnteteJournee({ titre, date, puce, aide }) {
  if (!aide) return <><div className="min-w-0">{titre}{date}</div>{puce}</>
  const rangee = 'flex items-center justify-between gap-3'
  return (
    <div className="min-w-0 flex-1">
      <div className={rangee}><div className="min-w-0">{titre}</div>{aide}</div>
      <div className={rangee}><div className="min-w-0">{date}</div>{puce}</div>
    </div>
  )
}

// Verdict P4 n°1 (G5) — toucher la puce répond toujours : une feuille dit ce qui
// attend sur ce téléphone, et l'envoi part tout de suite si le réseau est là.
function PuceEnvoi({ horsLigne }) {
  const { pending, pendingPhotos, failed, flushing, flush } = useFieldOutbox()
  const [ouvert, setOuvert] = useState(false)
  const n = pending + pendingPhotos
  const envoyer = () => { if (!horsLigne && n > 0 && !flushing) flush().catch(() => {}) }
  const attente = [pending > 0 && pluriel(pending, 'saisie'), pendingPhotos > 0 && pluriel(pendingPhotos, 'photo')]
    .filter(Boolean).join(' et ')
  return (
    <>
      <PastilleEnvoi className="ch-journee__envoi" echecs={failed.length} attente={n} enCours={flushing} horsLigne={horsLigne}
        aria-haspopup="dialog" onClick={() => { setOuvert(true); envoyer() }} />
      <VoletSurPlace titre="Envoi au bureau" ouvert={ouvert} onFermer={() => setOuvert(false)}
        description="Ce que vous saisissez sans réseau est gardé sur ce téléphone, puis envoyé.">
        <div className="ch-journee__envoi-detail">
          <p role="status">
            {n > 0 ? `À envoyer : ${attente}.` : failed.length > 0 ? 'Aucune autre saisie en attente.' : 'Tout est envoyé : rien n’attend sur ce téléphone.'}
            {horsLigne && (n > 0 ? ' Vous êtes hors ligne : l’envoi se fera tout seul au retour du réseau.'
              : ' Vous êtes hors ligne : vos prochaines saisies seront gardées ici.')}
          </p>
          {failed.length > 0 ? <OfflineSyncIndicator /> : n > 0 && !horsLigne && (
            <button type="button" className="ch-journee__manque" onClick={envoyer} disabled={flushing}>
              {flushing ? 'Envoi en cours…' : 'Envoyer maintenant'}
            </button>)}
        </div>
      </VoletSurPlace>
    </>
  )
}

// ACHT1342 — « jour 2 sur 4 » : rang du jour de pose servi par le serveur
// (`jour_chantier` {n, total}) ; absent ou null = rien d'affiché, jamais inventé.
function libelleJour(j) {
  // T6-J3 — un chantier d'un seul jour n'a pas de rang à dire.
  return j && j.n > 0 && j.total > 1 ? `jour ${j.n} sur ${j.total}` : null
}

// eslint-disable-next-line react-refresh/only-export-components -- la règle vit dans terrain/etatJournee.js ; même nom ici pour ses lecteurs
export { etatJournee }
// Le suivi GPS s'arrête dès que la journée est terminée (« finie ») OU que le retour au dépôt est noté (« retour ») ;
// un nouveau départ du dépôt le relance (`etatJournee` rend alors null). Un arrêt encore ouvert où le serveur refuse
// déjà les positions (`suivi_arrete_le`) n'en envoie pas non plus.
const suiviTermine = (stop) => etatJournee(stop) !== null || finDuSuivi(stop) !== null
// Rejeu P4 n°1 (9) — un chantier est COMMENCÉ dès un départ ou une arrivée noté,
// un statut « En route » ou au-delà, ou un jour de pose après le premier.
function estCommence(stop) {
  return !!(stop.depart_depot_le || stop.arrivee_site_le || stop.jour_chantier?.n > 1)
    || interventionStatusRank(stop.statut) >= interventionStatusRank('en_route')
}
const PASTILLE_JOURNEE = { finie: 'Journée terminée', retour: 'Retour au dépôt noté' }

// Rejeu P4 n°1 (9) — une journée déjà finie ne disparaît pas quand l'arrêt
// suivant prend la carte : une ligne la dit et mène à son bilan.
function JourneesFinies({ finis }) {
  if (finis.length === 0) return null
  const dernier = finis.at(-1)
  const nom = dernier.client_nom || dernier.installation_reference || '—'
  const etat = PASTILLE_JOURNEE[etatJournee(dernier)].toLowerCase()
  const reste = finis.length > 1 ? ` (et ${pluriel(finis.length - 1, 'autre')})` : ''
  return (
    <Link to={`/ma-journee/fin-de-journee/${dernier.id}`} className="ch-journee__finie"
      aria-label={`${nom} : ${etat}${reste}, voir la fin de journée`}>
      <CircleCheck className="size-4" aria-hidden="true" />
      <span className="ch-journee__finie-nom">{nom}</span>
      <span>{` : ${etat}${reste}`}</span>
      <ChevronRight className="size-4" aria-hidden="true" />
    </Link>
  )
}

function ChantierEnCours({ stop, onToit, onLigne, gps = null, apres = null, materiel = null }) {
  const nom = stop.client_nom || stop.installation_reference || '—'
  const contact = contactSite(stop)
  const tel = contact.href
  const maps = stop.itineraire_url || mapsHref(stop)
  // Arrivée ou départ déclaré, statut retenu par le serveur : l'écran dit où est l'équipe, puis ce qui retient la suite.
  const declare = declareAujourdhui(stop)
  const surSite = (declare?.statut ?? stop.statut) === 'sur_site'
  // ACHT1521 (R5-3) — journée finie : la pastille le dit, plus « Maintenant ».
  const etat = etatJournee(stop)
  const pastille = PASTILLE_JOURNEE[etat]
    ?? (surSite || declare || stop.statut === 'en_route' ? 'Maintenant' : 'Prochaine intervention')
  // Heure du Maroc (celle des documents), jamais celle du téléphone.
  const heure = (instant) => (instant ? heureMaroc(instant) : null)
  const debut = declare?.le ?? (surSite ? stop.arrivee_site_le : stop.depart_depot_le)
  // Arrêt reporté après un retour : l'heure d'avant ce retour est celle d'un autre jour, elle ne se dit pas.
  const dUnAutreJour = !etat && stop.retour_depot_le && new Date(debut) <= new Date(stop.retour_depot_le)
  const depuis = dUnAutreJour ? null : heure(debut)
  const retour = heure(finDeJourneeLe(stop))
  const { checklist: ck, series, bilan_du_jour: bilan } = stop
  const restants = ck ? ck.total - ck.faits : null
  // NEUF-B (rejeu 4) — un seul compte fait foi : celui du chantier (`checklist`),
  // le même qu'Aujourd'hui, la feuille ouverte et le Responsable. Les points
  // cochés CE jour (`checklist_jour`, ACHT1416) se disent à part, sans « / total ».
  const ckJour = bilan?.checklist_jour
  // Verdict P4 n°1 — le libellé est celui de la maquette ; le compte du jour reste
  // dans l'info-bulle et pour les lecteurs d'écran.
  const duJour = ckJour?.faits > 0 ? `${pluriel(ckJour.faits, 'coché')} aujourd’hui` : null
  // Valeur d'une ligne : le nombre en gras, l'unité en petit (maquette).
  const val = (n, unite, ton) => ({ n, unite, ton })
  const lignes = [
    // TelGeste — « Cocher le matériel » à un toucher d'ici, le temps que ce geste reste à faire.
    // `sansBande` : la carte le dit déjà, pas de seconde invitation posée sur la ligne.
    ...(materiel ? [{ Icon: Package, label: 'Matériel à charger', tab: 'preparation', repere: 'geste-cocher-materiel',
      valeur: val(null, materiel.attente ? 'À envoyer' : 'À confirmer', 'or') }] : []),
    { Icon: Camera, label: 'Photos du jour', tab: 'photos', valeur: bilan?.photos == null ? null : val(bilan.photos, bilan.photos > 1 ? 'prises' : 'prise') },
    { Icon: PictoCheckList, label: 'Check-list', tab: 'checklist', valeur: !ck ? null : restants > 0 ? val(restants, pluriel(restants, 'point', 'restant').replace(/^\d+ /, ''), 'or') : val(null, 'Tout est fait', 'fait') },
    { Icon: ScanBarcode, label: 'Numéros de série', tab: 'serials', valeur: !series ? null : series.total != null ? val(series.faits, `sur ${series.total}`) : val(series.faits, series.faits > 1 ? 'saisis' : 'saisi') },
  ]
  return (
    <>
      <section className="ch-journee__hero" aria-label={pastille}>
        <div className="ch-journee__hero-haut">
          <span className="ch-journee__pastille">{pastille}</span>
          {pastille === 'Maintenant' && depuis && (
            <span className="ch-journee__depuis"><PictoEpingle />
              {surSite ? 'Sur site' : 'En route'} depuis {depuis}</span>)}
          {retour && (
            <span className="ch-journee__depuis">{etat === 'finie' ? 'Retour au dépôt à' : 'à'} {retour}</span>)}
          {PRIORITE_BADGE[stop.priorite] && (
            <Badge tone={PRIORITE_BADGE[stop.priorite].tone}>{PRIORITE_BADGE[stop.priorite].label}</Badge>)}
        </div>
        {/* fid-tel-2 (D-CHL5-19) — le nom mène à « Sur le toit » de CET arrêt,
            jamais à la feuille du bureau. */}
        <h2 className="ch-journee__nom"><button type="button" onClick={() => onToit(stop)}>{nom}</button></h2>
        <p className="ch-journee__lieu">{[stop.site_ville, stop.type_intervention && [typeLabel(stop.type_intervention).toLowerCase(), libelleJour(stop.jour_chantier)].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</p>
        <div className="ch-journee__ck">
          <span className="ch-journee__ck-libelle" title={duJour ?? undefined}>Check-list du jour
            {duJour && <span className="sr-only">{` (${duJour})`}</span>}</span>
          <span className="ch-journee__ck-val" data-vide={!ck || undefined}>
            {ck ? <span className="whitespace-nowrap"><strong>{ck.faits}</strong> <span>/ {ck.total}</span></span> : A_RENSEIGNER}</span>
        </div>
        {ck?.total > 0 && (
          <div className="ch-journee__barre" role="progressbar" aria-label="Check-list du chantier"
            aria-valuemin={0} aria-valuemax={ck.total} aria-valuenow={ck.faits}>
            <span style={{ width: `${Math.round((ck.faits / ck.total) * 100)}%` }} />
          </div>)}
        {(tel || maps || contact.manque || contact.motif) && (
          <div className="ch-journee__liens">
            {maps && (
              <a href={maps} target="_blank" rel="noopener noreferrer"
                aria-label={`Ouvrir l'itinéraire vers ${stop.site_ville || 'le chantier'}`}>
                <Navigation className="size-5" aria-hidden="true" /> Itinéraire
              </a>)}
            {tel && (
              <a href={tel} aria-label={`Appeler le client, ${nom}`}>
                <Phone className="size-5" aria-hidden="true" /> Appeler le client
              </a>)}
            {contact.motif && (
              <button type="button" disabled aria-describedby="mj-contact-refus">
                <Phone className="size-5" aria-hidden="true" /> Appeler le client
              </button>)}
            {/* ACHT1516 — contact connu sans numéro : dit, jamais un bouton mort. */}
            {contact.manque && (
              <span className="ch-journee__liens-vide">
                <Phone className="size-5" aria-hidden="true" /> Téléphone : {A_RENSEIGNER}
              </span>)}
          </div>)}
        {/* ACHT1516 — refus de contact : la phrase du serveur, telle quelle. */}
        {contact.motif && <p id="mj-contact-refus" className="ch-journee__contact-refus">{contact.motif}</p>}
        <ChargementNonConfirme stop={stop} onConfirmer={() => onLigne(stop, 'prep')} />
      </section>
      {apres}
      <section className="ch-journee__bloc" aria-labelledby="mj-afaire-titre">
        <div className="ch-journee__h2-rang">
          <h2 id="mj-afaire-titre" className="ch-journee__h2">À faire sur ce chantier</h2>
          {gps}
        </div>
        <div className="ch-journee__liste">
          {lignes.map((l) => {
            const contenu = (<>
              <span className="ch-journee__tuile"><l.Icon className="size-5.5" aria-hidden="true" /></span>
              <span className="ch-journee__libelle">{l.label}</span>
              {l.valeur ? (
                <span className="ch-journee__valeur" data-ton={l.valeur.ton}>
                  {l.valeur.n != null && <strong>{l.valeur.n}</strong>}
                  <span className="ch-journee__unite">{l.valeur.unite}</span>
                </span>
              ) : <span className="ch-journee__valeur" data-vide>{A_RENSEIGNER}</span>}
            </>)
            return l.tab ? (
              <button key={l.label} type="button" className="ch-journee__ligne" onClick={() => onLigne(stop, l.tab)}
                data-aide={l.repere} data-aide-sans-bande={l.repere ? '' : undefined}>
                {contenu}<ChevronRight className="size-5 shrink-0" aria-hidden="true" />
              </button>
            ) : <div key={l.label} className="ch-journee__ligne">{contenu}</div>
          })}
        </div>
      </section>
    </>
  )
}

// fid-tel-2 — maquette « 60 panneaux, 4 rails » : un RÉSUMÉ d'une ligne (les
// deux premières lignes servies, puis « et N autres ») ; la liste entière est
// derrière « Voir la liste ».
function resumeCharge(charge) {
  const tete = charge.slice(0, 2).map(quantiteMateriel).join(', ')
  const reste = charge.length - 2
  return reste > 0 ? `${tete} et ${pluriel(reste, 'autre')}` : tete
}

// Lot 3 (écart 4) — « Demain samedi 19 · Usine Atlas, jour 3 » sur UNE ligne
// (maquette). Verdict P4 n°1 : sans heure de départ, la seconde ligne de la rangée
// est libre, un nom long y passe au lieu d'être coupé ; avec une heure, la date et
// le rang restent entiers et le nom finit par « … ». Le texte entier (avec
// « sur M ») reste dans l'info-bulle.
function LigneArret({ arret, quand, court = quand, heure = false, libre = !heure }) {
  const nom = arret.client_nom || arret.installation_reference || ''
  const j = arret.jour_chantier
  const rang = libelleJour(j)
  const entier = `${quand} · ${[nom, rang].filter(Boolean).join(', ')}`
  // Une seule ligne libre (l'heure prend la seconde) et texte trop long pour
  // 280 px : le jour s'abrège (« ven. 25 »), jamais le nom. Sinon la date reste entière.
  const dit = heure && `${quand} · ${nom}, jour ${j?.n}`.length > 40 ? court : quand
  return (
    <span className="ch-journee__demain" title={entier} data-deux-lignes={libre || undefined}>
      <span className="ch-journee__demain-fixe">{dit === quand ? dit
        : <>{dit.split(' ')[0]}<span className="ch-journee__demain-date">{dit.slice(dit.indexOf(' '))}</span></>}{nom || rang ? ' ·\u00a0' : ''}</span>
      {nom && <span className="ch-journee__demain-nom">{nom}</span>}
      {rang && <span className="ch-journee__demain-fixe">{nom ? ', ' : ''}{`jour\u00a0${j.n}`}</span>}
    </span>
  )
}
// `libre` : aucune seconde ligne dessous, un nom trop long y passe au lieu d'être coupé.
const LigneDemain = ({ demain, libre = false }) => (
  <LigneArret arret={demain} heure libre={libre}
    quand={`Demain ${jourLong(demain.date).replace(/ \S+$/, '')}`}
    court={`Demain ${fr(`${demain.date}T12:00:00`, { weekday: 'short', day: 'numeric' })}`} />)

// Tour 5 (T3-J1) — un arrêt d'AUJOURD'HUI n'est jamais caché : ceux qui restent après la carte
// passent avant demain, dans l'ordre de l'heure promise au client ; sans heure, à la suite,
// dans l'ordre de la tournée.
function arretsSuivants(rows, courant) {
  return rows.filter((r) => r !== courant && !r.annulee && !etatJournee(r))
    .sort((a, b) => String(a.fenetre_debut ?? '99').localeCompare(String(b.fenetre_debut ?? '99')))
}
const heureCourte = (h) => String(h).slice(0, 5)
// Tour 6 (T6-J4) — la ligne mène à « Sur le toit » de CET arrêt, comme le nom sur la carte.
function LigneSuivante({ arret, onToit }) {
  const { fenetre_debut: debut, fenetre_fin: fin } = arret
  return (
    <button type="button" className="ch-journee__ligne ch-journee__ligne--demain" onClick={() => onToit(arret)}>
      <span className="ch-journee__tuile"><PictoCalendrier className="size-5.5" /></span>
      <span className="ch-journee__libelle">
        <LigneArret arret={arret} quand="Aujourd’hui" heure={!!debut} />
        {debut && (
          <span className="ch-journee__petit">{fin ? 'Attendu entre ' : 'Attendu à '}
            <strong>{heureCourte(debut)}</strong>{fin && <> et <strong>{heureCourte(fin)}</strong></>}</span>)}
      </span>
      <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
    </button>
  )
}

// `demain` : undefined = inconnu (cache, clé non servie), null = rien demain ;
// `a_charger` null = aucune préparation (jamais lu comme « rien à charger »).
/* Tours 4 à 6 (T4-J2, T5-J1, T6-J1) — « À charger » dit ce que dit l'écran Matériel, CHANTIER PAR
   CHANTIER : `a_charger.equipes` porte une liste et un nom par chantier, on ne les mélange jamais.
   `demain.installations` = les chantiers où ce technicien va demain. La préparation du premier
   (`demain.a_charger`), quand elle existe, garde la main pour lui : elle seule sait ce qui est déjà
   coché « chargé ». Rend `{ chantiers, reste }` ; `reste` = chantiers servis sans nom ni liste. */
/* Tour 7 — un article sans stock n'est pas « à charger », il est MANQUANT : l'état de chaque ligne est
   SERVI (`lignes[].etat`, la source de l'écran Matériel et de son imprimé), jamais recalculé ici. La
   préparation ne le porte pas : elle le prend dans la liste du même chantier. Sans état lu, la
   disponibilité est dite inconnue. Une ligne que cette liste écarte (prestation) ne se charge pas. */
const LISTE_VIDE = { charge: { texte: 'Tout est chargé' }, deja_sorti: { texte: 'Rien, tout est déjà sorti' }, a_renseigner: { texte: A_RENSEIGNER, vide: true } }
function chargeDe(sorties, prep, source) {
  // Deux équipes sur un chantier sans préparation reçoivent la même nomenclature : comptée une fois.
  const nomenclature = sorties.find((e) => e.source === 'nomenclature')
  const servies = sorties.filter((e) => e.source !== 'nomenclature' || e === nomenclature).flatMap((e) => e.lignes ?? [])
  const etats = new Map()
  const unites = new Map(servies.map((l) => [l.designation, l.unite])) // la préparation ne la porte pas
  for (const l of servies) if (etats.get(l.designation) !== 'manquant') etats.set(l.designation, l.etat)
  const ecartees = sorties.some((e) => e.source === 'preparation')
  const parArticle = new Map()
  for (const l of prep ?? servies) {
    if (prep && ecartees && !etats.has(l.designation)) continue
    const deja = parArticle.get(l.designation)
    parArticle.set(l.designation, { designation: l.designation, unite: l.unite ?? unites.get(l.designation), quantite: Number(l.quantite) + (deja?.quantite ?? 0) })
  }
  const de = (...voulus) => [...parArticle.values()].filter((l) => voulus.includes(etats.get(l.designation)))
  if (parArticle.size) return { lignes: de('a_charger'), manquants: de('manquant'), inconnus: de(undefined) }
  // Une liste vide dit la raison que le serveur sert (`source`), jamais une autre.
  const raisons = prep != null && source ? [source] : sorties.map((e) => e.source)
  if (prep != null && !raisons.length) return LISTE_VIDE.charge
  if (raisons.some((r) => !LISTE_VIDE[r])) return { texte: prep != null ? 'Tout est chargé' : 'Aucun article listé' }
  return LISTE_VIDE[['charge', 'deja_sorti', 'a_renseigner'].find((r) => raisons.includes(r)) ?? 'a_renseigner']
}
const EN_LECTURE = { texte: 'Chargement…', vide: true, lit: true }
const NON_LUE = { texte: 'Liste non chargée', vide: true }
function chantiersDeDemain(data, demain, sansListe = NON_LUE) {
  const premier = demain.installation
  const ids = demain.installations
  const sorties = data?.a_charger?.jour === demain.date ? data.a_charger.equipes ?? [] : []
  const autres = [...new Set(sorties.map((e) => e.installation_id))]
    .filter((id) => id !== premier && (!ids || ids.includes(id)))
  const de = (id) => sorties.filter((e) => e.installation_id === id)
  return {
    chantiers: [
      { id: premier, arret: demain,
        charge: data || (demain.a_charger != null && sansListe !== EN_LECTURE)
          ? chargeDe(de(premier), demain.a_charger, demain.a_charger_source) : sansListe },
      ...autres.map((id) => {
        const [e] = de(id)
        return { id, charge: chargeDe(de(id)), arret: { date: demain.date, client_nom: e.chantier,
          jour_chantier: e.jour_total ? { n: e.jour_rang, total: e.jour_total } : null } }
      }),
    ],
    reste: (ids ?? []).filter((id) => id !== premier && !autres.includes(id)).length,
  }
}

const enEntier = (lignes) => lignes.map(quantiteMateriel).join(', ')
const Charge = ({ charge }) => (
  <span className="ch-journee__charge" data-vide={charge.vide || (charge.lignes && !charge.lignes.length) || undefined}
    aria-busy={charge.lit || undefined} title={charge.lignes?.length ? enEntier(charge.lignes) : undefined}>
    {charge.lignes?.length ? resumeCharge(charge.lignes)
      : charge.texte ?? (charge.inconnus.length ? 'Disponibilité à renseigner' : 'Rien en stock')}
  </span>)
// Ce qui n'est pas « à charger » est dit à part, en entier sur l'écran (jamais coupé par « … »).
const HorsCharge = ({ charge }) => (<>
  {charge.manquants?.length > 0 && (
    <span className="ch-journee__hors-charge" title={enEntier(charge.manquants)}>
      <strong>Manquant :</strong> {resumeCharge(charge.manquants)} — prévenez le bureau
    </span>)}
  {charge.inconnus?.length > 0 && (
    <span className="ch-journee__hors-charge" title={enEntier(charge.inconnus)}>
      {resumeCharge(charge.inconnus)} : disponibilité à renseigner
    </span>)}
</>)
const VoirLaListe = () => <Link to="/chantiers/materiel" className="ch-journee__voir">Voir la liste</Link>

// `materiel` : undefined = en cours de lecture ; null = lecture impossible. `plusieurs` : deux
// chantiers demain ou plus, une rangée par chantier avec SON matériel dessous.
function Ensuite({ demain, illisible, materiel, suivants, onToit, suite }) {
  const { chantiers, reste } = !demain ? { chantiers: [], reste: 0 }
    : materiel?.chantiers ? materiel : chantiersDeDemain(null, demain, materiel === undefined ? EN_LECTURE : NON_LUE)
  const plusieurs = chantiers.length + reste > 1
  // ACHT1515 — la ligne n'est là que si le serveur sert une heure ; sinon elle est omise : le
  // technicien ne peut pas la renseigner.
  const depart = demain?.heure_depart_depot && (
    <span className="ch-journee__petit">Départ du dépôt à <strong>{demain.heure_depart_depot}</strong></span>)
  return (
    <section className="ch-journee__bloc" aria-labelledby="mj-ensuite-titre">
      <div className="ch-journee__h2-rang">
        <h2 id="mj-ensuite-titre" className="ch-journee__h2">Ensuite</h2>
        {suite}
        {plusieurs && <VoirLaListe />}
      </div>
      <div className="ch-journee__liste">
        {suivants.map((r) => <LigneSuivante key={r.id} arret={r} onToit={onToit} />)}
        {plusieurs && chantiers.map((c) => (
          <div key={c.id} className="ch-journee__ligne ch-journee__ligne--demain" data-chantier={c.id}>
            <span className="ch-journee__tuile"><PictoCalendrier className="size-5.5" /></span>
            <span className="ch-journee__libelle">
              <LigneDemain demain={c.arret} />
              <span className="ch-journee__a-charger"><span className="ch-journee__petit">À charger :</span><Charge charge={c.charge} /></span>
              <HorsCharge charge={c.charge} />
            </span>
          </div>))}
        {plusieurs && (reste > 0 || depart) && (
          <div className="ch-journee__ligne ch-journee__ligne--depart">
            {reste > 0 && <span className="ch-journee__petit">{`Demain aussi : ${pluriel(reste, 'autre')} ${reste > 1 ? 'chantiers' : 'chantier'}`}</span>}
            {depart}
          </div>)}
        {!plusieurs && (
          <div className="ch-journee__ligne ch-journee__ligne--demain">
            <span className="ch-journee__tuile"><PictoCalendrier className="size-5.5" /></span>
            <span className="ch-journee__libelle">
              {demain === undefined ? `Demain : ${illisible ? 'indisponible pour l’instant' : A_RENSEIGNER}` : demain === null ? 'Aucune intervention prévue demain'
                : <LigneDemain demain={demain} libre={!depart} />}
              {depart}
            </span>
          </div>)}
        {demain && !plusieurs && (
          <div className="ch-journee__ligne ch-journee__ligne--charge">
            <span className="ch-journee__tuile"><Package className="size-5.5" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="ch-journee__petit">À charger demain matin</span>
              <Charge charge={chantiers[0].charge} />
            </span>
            {/* ACHT1342 — « Voir la liste » : l'écran Matériel (liste à charger), route
                déjà ouverte au technicien. Lot 3 (écart 6) — le lien est là comme
                dans la maquette, même sans préparation : c'est l'écran Matériel
                qui dit ce qu'il y a à charger (ou qu'il n'y a rien encore). */}
            <VoirLaListe />
            <HorsCharge charge={chantiers[0].charge} />
          </div>)}
      </div>
    </section>
  )
}

// fix-tel S2 — partagé par « Ma journée » et la route plein écran « Fin de journée ».
function useStatutAuto(load) {
  // ── EZ6 — les HORODATAGES font le statut ──────────────────────────────────
  // Le technicien faisait jusqu'à 5 changements manuels de Select que l'app peut
  // déduire : départ dépôt → En route, check-in → Sur site, retour dépôt →
  // Terminée. La transition est appliquée AUTOMATIQUEMENT après l'horodatage,
  // avec un toast-undo 6 s (le recul est explicitement autorisé côté serveur).
  // Si le serveur refuse (photos obligatoires manquantes, « Tout est chargé »
  // non confirmé…), c'est un NO-OP SILENCIEUX + un indice inline — JAMAIS un
  // toast rouge : le technicien n'a rien demandé, il a juste horodaté.
  // La garde `transition_block_reason` reste la SEULE autorité (VX105) : on ne
  // duplique aucune règle ici, on affiche le message renvoyé.
  const [indiceStatut, setIndiceStatut] = useState(null)

  // C8 (rejeu) — l'issue est RENDUE à l'appelant (`{ cible, applique, raison }`,
  // ou null sans transition) : « Fin de journée » ne peut plus annoncer un succès
  // sur un refus.
  const onFieldChanged = useCallback(async (avant) => {
    const stops = await load()
    if (!avant) return null
    const apres = (stops ?? []).find((s) => String(s.id) === String(avant.id))
    const cible = statutDerive(avant, apres)
    if (!cible) return null
    const nonApplique = `Statut « ${interventionStatusLabel(cible)} » non appliqué automatiquement.`
    // Le serveur refusera ce changement à ce compte : rien ne part, l'écran le dit.
    if (!ecritureOuverte(apres, 'statut')) {
      setIndiceStatut(nonApplique)
      return { cible, applique: false, raison: nonApplique }
    }
    const ancien = apres.statut
    try {
      await installationsApi.updateIntervention(
        apres.id, { statut: cible }, { suppressErrorToast: true })
      setIndiceStatut(null)
      load()
      toastWithUndo({
        message: `Statut : ${interventionStatusLabel(cible)}.`,
        onUndo: () => {
          installationsApi.updateIntervention(apres.id, { statut: ancien })
            .then(() => load())
            .catch(() => setIndiceStatut(
              "Annulation impossible — changez le statut à la main ci-dessus."))
        },
      })
      return { cible, applique: true }
    } catch (err) {
      // NO-OP silencieux : le statut reste ce qu'il est, l'horodatage est gardé.
      // ACHT61 — la raison est lue dans sa forme réelle (liste sous « statut »).
      const raison = raisonRefusStatut(err) ?? nonApplique
      setIndiceStatut(raison)
      return { cible, applique: false, raison }
    }
  }, [load])
  return { indiceStatut, setIndiceStatut, onFieldChanged }
}

export default function MaJourneePage() {
  // ADRG151 — `ma-tournee/` : lecture du module (LectureDuModule), sinon 403 : aucune lecture sans le droit.
  const peutLire = useDroitMetier('installation_voir')
  const [rows, setRows] = useState([])
  const [tourneeServie, setTourneeServie] = useState(null) // la dernière réponse du serveur, jamais une copie
  const [loading, setLoading] = useState(peutLire)
  const [active, setActive] = useState(null)
  // NTMOB29 — une fiche d'intervention ouverte EST une session de capture
  // (checklist, photos, séries) : l'écran reste allumé tant qu'elle l'est.
  useWakeLock(active != null)
  // VX42 — le FAB « Photo rapide » ouvre la fiche directement sur l'onglet
  // Photos ; sinon la fiche s'ouvre normalement sur la préparation.
  const [initialTab, setInitialTab] = useState('prep')
  const today = useMemo(() => todayISO(), [])
  // VX105 — ne restaure la fiche persistée qu'UNE fois (pas à chaque
  // pull-to-refresh, sinon la fiche se rouvrirait après fermeture).
  const restoredRef = useRef(false)

  // VX105 — ouvrir/fermer la fiche en persistant l'état de session.
  const openInterv = useCallback((interv, tab = 'prep') => {
    setInitialTab(tab); setActive(interv)
    try {
      sessionStorage.setItem(SS_ACTIVE, String(interv.id))
      sessionStorage.setItem(SS_TAB, tab)
    } catch { console.warn('MaJourneePage (MaJourneePage) : stockage indisponible') }
  }, [])
  const closeInterv = useCallback(() => {
    setActive(null)
    try { sessionStorage.removeItem(SS_ACTIVE) } catch { console.warn('MaJourneePage (MaJourneePage) : échec ignoré (dégradé)') }
  }, [])

  // VX88 — « Ma tournée » (FG73) : les interventions du jour du technicien
  // ordonnées géographiquement (plus proche voisin), déjà scopées à lui côté
  // serveur, avec un lien Itinéraire (`itineraire_url`) prêt par arrêt. On
  // remplace `getInterventions({date_prevue})` (ordre priorité-puis-insertion,
  // sans sens géographique) par cet endpoint déjà construit et testé.
  // VX226(b) — horodatage du dernier fetch (ref, pas de re-rendu) : pilote le
  // throttle du refetch sur `visibilitychange` ci-dessous.
  const lastFetchedAtRef = useRef(0)
  // NTMOB27 — horodatage de la donnée servie DEPUIS LE CACHE (null = en ligne).
  const [cachedAt, setCachedAt] = useState(null)
  // AERR36 — tournée illisible SANS cache : le dire, jamais une journée vide.
  const [erreur, setErreur] = useState(false)
  // Tour 7 — lecture à refaire seule : pas de réponse, ou panne du serveur (jamais un refus 4xx).
  const [aRelire, setARelire] = useState(false)
  const [demain, setDemain] = useState(undefined)
  // T8-J2 — demain n'a pas pu être lu (ni réponse, ni copie) : ce n'est pas un oubli du bureau.
  const [demainIllisible, setDemainIllisible] = useState(false)
  // T4-J2 — ce que l'écran Matériel dit de la pose de demain (`undefined` : pas
  // encore lu, jamais « à renseigner » ; `null` : lecture impossible).
  const [materielDemain, setMaterielDemain] = useState(undefined)
  const prenom = usePrenom()
  const horsLigne = !useOnlineStatus()
  // Tour 7 (T4-FIN-2) — au retour de « Fin de journée », le cadre de l'ERP se remonte et relit ses
  // cloches, l'entité, la maintenance, le thème : hors ligne, la première qui échouait levait
  // « Connexion perdue » sur la journée terminée. Cet écran dit la coupure lui-même (« Hors ligne ·
  // données de … ») : il la note dite, et la règle « une fois par coupure » fait le reste.
  // Le téléphone se dit sans réseau avant que la sonde ne l'ait vérifié : c'est ce délai qui laissait passer le message.
  useEffect(() => { if (horsLigne || navigator.onLine === false) premiereErreurDeLaCoupure() }, [horsLigne])
  // T4-J1 — « Mes chantiers » et « Voir la liste » : le code de ces deux écrans est chargé
  // tant qu'il y a du réseau ; hors ligne, ils s'ouvrent et disent eux-mêmes « Hors ligne ».
  useEffect(() => {
    if (loading || horsLigne) return
    prefetchRoute('/chantiers')
    prefetchRoute('/chantiers/materiel')
    prefetchRoute('/interventions') // T7-J2
  }, [loading, horsLigne])
  // Verdict P4 n°1 (G2) — la check-list de chaque chantier du jour est gardée sur le
  // téléphone tant qu'il y a du réseau : elle s'ouvre ensuite sans réseau, même
  // jamais ouverte avant. Une fois par chantier et par ouverture de l'écran ; sans bruit.
  // Verdict du tour 2 (G1, G2) — de même pour les photos (`photos`) et les numéros de
  // série (`series` : { lignes, attendus }), et les consignes (`securite`), de chaque arrêt, par intervention.
  const gardeesRef = useRef(new Set())
  const garderFeuilles = useCallback((stops) => {
    const muet = { suppressErrorToast: true }
    const garder = (type, id, lire) => {
      const cle = `${type}:${id}`
      if (!id || gardeesRef.current.has(cle)) return
      gardeesRef.current.add(cle)
      lire().then((donnees) => readCache.put(type, id, donnees))
        .catch(() => gardeesRef.current.delete(cle))
    }
    for (const s of stops) {
      garder('checklist', s.installation, async () => (await installationsApi.getChecklist(s.installation, muet))?.data)
      garder('photos', s.id, async () => (await installationsApi.getPhotos(s.id, muet))?.data)
      garder('securite', s.id, async () => (await installationsApi.getSafety(s.id, muet))?.data)
      garder('preparation', s.id, async () => (await installationsApi.getPreparation(s.id, muet))?.data)
      garder('series', s.id, async () => {
        const [lignes, attendus] = await Promise.all([
          installationsApi.getSerials(s.id, muet), installationsApi.getSerialsAttendus(s.id, muet)])
        return { lignes: lignes?.data ?? [], attendus: attendus?.data ?? null }
      })
    }
  }, [])
  // Les arrêts de la dernière réponse du serveur : une lecture qui échoue après elle ne remet pas la copie à l'écran.
  const serviRef = useRef(null)
  const load = useCallback(() => {
    const avant = serviRef.current
    return (!peutLire ? Promise.resolve([]) : installationsApi
    // Pas de message passager : une lecture ratée est dite par l'écran lui-même.
    .getMaTournee(today, { suppressErrorToast: true })
    .then((r) => {
      // Réponse : { date, stops: [ {...intervention, itineraire_url} ] }.
      const stops = r.data?.stops ?? []
      serviRef.current = stops
      setRows(stops)
      setTourneeServie(r.data ?? null)
      // ACHT1341 — `demain` (clé additive) : `null` = rien demain ; absente = inconnu.
      setDemain(r.data && 'demain' in r.data ? r.data.demain : undefined)
      setDemainIllisible(false)
      lastFetchedAtRef.current = Date.now()
      // VX105 — restauration one-shot de la fiche/onglet persistés (au retour
      // après un backgrounding qui a rechargé la page).
      if (!restoredRef.current) {
        restoredRef.current = true
        try {
          const savedId = sessionStorage.getItem(SS_ACTIVE)
          if (savedId) {
            const found = stops.find((s) => String(s.id) === savedId)
            // Rejeu P4 n°1 (11) — la fiche d'un arrêt fini ne se rouvre pas :
            // elle cacherait le prochain arrêt.
            if (found && etatJournee(found)) sessionStorage.removeItem(SS_ACTIVE)
            else if (found) {
              setInitialTab(sessionStorage.getItem(SS_TAB) || 'prep')
              setActive(found)
            }
          }
        } catch { console.warn('MaJourneePage (MaJourneePage) : stockage indisponible') }
      }
      // NTMOB27 — la tournée fraîche alimente le cache de LECTURE hors-ligne
      // (jamais l'inverse : rien de ce cache ne repart vers le serveur).
      setCachedAt(null)
      setErreur(false)
      setARelire(false)
      readCache.put('tournee', today, stops)
      // Tour 2 (G5) — « Demain » a sa copie, à part : la tournée gardée reste une liste.
      if (r.data && 'demain' in r.data) {
        const d = r.data.demain
        if (!d) readCache.put('demain', today, { demain: d })
        else {
          Promise.resolve(installationsApi.getChantiersMateriel?.({ suppressErrorToast: true }))
            .then((m) => m?.data ?? null, () => null)
            .then((m) => {
              const materiel = m || d.a_charger != null ? chantiersDeDemain(m, d) : null
              // Une relecture ratée n'efface pas la liste déjà lue pour ce jour.
              setMaterielDemain((avant) => (m ? materiel : avant ?? materiel))
              if (m) return readCache.put('demain', today, { demain: d, materiel })
              return readCache.get('demain', today).then((g) => readCache.put('demain', today,
                { demain: d, materiel: g?.data.demain?.date === d.date ? g.data.materiel ?? materiel : materiel }))
            }).catch(() => {})
        }
      }
      garderFeuilles(stops)
      // EZ6 — `load()` rend les arrêts frais : le dérivateur de statut compare
      // l'avant/après sans re-lire un état React pas encore commis.
      return stops
    })
    // NTMOB27 — réseau indisponible : on sert la dernière tournée mise en
    // cache (LECTURE SEULE) avec son bandeau d'ancienneté, au lieu d'un écran
    // vide « aucune intervention » qui ferait croire à une journée libre.
    .catch((e) => Promise.all(['tournee', 'demain'].map((cle) => readCache.get(cle, today).catch(() => null))) // copie illisible = sans copie
      .then(([entree, garde]) => {
        if (serviRef.current !== avant) return serviRef.current
        setARelire(!(e?.response?.status < 500))
        if (!e?.response) premiereErreurDeLaCoupure() // dite par l'écran
        setDemain(garde?.data.demain) // dernière valeur connue ; sans copie : illisible
        setDemainIllisible(!garde)
        setMaterielDemain(garde?.data.materiel ?? null)
        if (!entree) { setRows([]); setErreur(true); return [] }
        setRows(entree.data)
        setCachedAt(entree.cachedAt)
        setErreur(false)
        return entree.data
      })
      .catch(() => { setRows([]); setErreur(true); return [] }))
    .finally(() => setLoading(false)))
  }, [today, peutLire, garderFeuilles])
  useEffect(() => { load() }, [load])
  // Le serveur a répondu après le repli sur la copie : sa réponse la remplace, quel que soit son délai.
  useEffect(() => surTourneeTardive(() => { load() }), [load])
  // Tour 7 — « Tournée indisponible » avec du réseau restait affichée : l'écran relit seul toutes les
  // 10 s tant que la lecture échoue, et dès le retour du réseau. Plus rien une fois lue.
  const coupeRef = useRef(false)
  useEffect(() => {
    if (horsLigne) { coupeRef.current = true; return undefined }
    if (!aRelire) return undefined
    if (coupeRef.current) load()
    coupeRef.current = false
    const id = setInterval(load, 10_000)
    return () => clearInterval(id)
  }, [aRelire, horsLigne, load])
  // Verdict P4 n°1 (G3) — les comptes affichés comprennent ce qui attend sur le
  // téléphone ; une fois envoyé, la tournée est relue.
  const saisies = useSaisiesEnAttente(load)
  // Rejeu P4 n°1 (11) — quitter l'écran (navigation dans l'app) oublie la fiche ;
  // seul un rechargement subi (VX105, aucun démontage React) la rouvre. Avant la
  // première lecture rien n'est oublié : la restauration n'a pas encore eu lieu.
  useEffect(() => () => {
    if (!restoredRef.current) return
    try { sessionStorage.removeItem(SS_ACTIVE) } catch { console.warn('MaJourneePage (démontage) : stockage indisponible') }
  }, [])

  // EZ6 — les HORODATAGES font le statut (crochet partagé avec la route Fin de journée).
  const { indiceStatut, setIndiceStatut, onFieldChanged } = useStatutAuto(load)

  // VX226(b) — `load()` n'était appelé qu'au montage : une réaffectation
  // dispatchée à 10 h restait invisible jusqu'au rechargement manuel de
  // l'onglet (aucun bouton refresh, aucun `visibilitychange`, et le
  // pull-to-refresh natif est coupé par `overscroll-behavior: contain`).
  // Throttlé à un retour visible après ≥ 2 min depuis le dernier fetch —
  // JAMAIS un poll actif (aucun setInterval, uniquement l'événement
  // navigateur `visibilitychange`).
  useEffect(() => {
    const REFRESH_THROTTLE_MS = 2 * 60 * 1000
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastFetchedAtRef.current < REFRESH_THROTTLE_MS) return
      load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  // Revue 26/10/2026 (F3) — positions GPS restées en attente d'une session
  // fermée hors ligne (le suivi s'est démonté à « terminée ») : envoyées à
  // l'ouverture de la page et au retour du réseau, une fois la tournée LUE : elle
  // dit jusqu'à quand une position est acceptée (avant elle, un 409 à l'ouverture).
  const lireCompte = useLireCompte()
  useEffect(() => { if (tourneeServie) viderTamponsGpsEnAttente(tourneeServie, lireCompte) }, [tourneeServie, lireCompte])
  useEffect(() => {
    // Une lecture ratée est déjà relancée au retour du réseau, plus haut.
    const enLigne = () => { if (!aRelire) load() }
    window.addEventListener('online', enLigne)
    return () => window.removeEventListener('online', enLigne)
  }, [load, aRelire])

  // VX226(b) — bouton « Actualiser » discret (cohérent OfflineSyncIndicator :
  // RefreshCw + rotation pendant le fetch).
  const [manualRefreshing, setManualRefreshing] = useState(false)
  const refreshNow = () => {
    setManualRefreshing(true)
    load().finally(() => setManualRefreshing(false))
  }

  // VX43 — sheet terrain alignée sur le bottom-sheet mobile (au lieu de
  // side="right", un tiroir latéral peu naturel au pouce sur un écran de
  // technicien) ; desktop garde le tiroir latéral existant.
  const isMobile = useIsMobile()

  // VX43 — pull-to-refresh maison : `overscroll-behavior: contain` a coupé le
  // rubber-band natif sans rien remettre à sa place. Relance le fetch existant
  // (`load`), sans changer son contrat.
  const { containerProps, pullDistance, refreshing } = usePullToRefresh(load)

  // Revue chantier 26/10/2026 — l'intervention dont la session est OUVERTE
  // (en route / sur site) porte le suivi de position automatique.
  // ACHT1521 (lot 3) — une session dont la journée est finie cède la place à la
  // suivante ; seule, elle garde la puce, qui dit que le suivi est arrêté.
  const sessions = rows.filter(
    (r) => ['en_route', 'sur_site'].includes(r.statut) && !r.annulee)
  const sessionGps = sessions.find((r) => !suiviTermine(r)) ?? sessions[0] ?? null
  // ACHT1341 — le chantier « Maintenant » : la session ouverte, sinon le premier
  // arrêt pas encore terminé. Les autres arrêts restent dans la liste du jour.
  // ACHT1521 (R5-3) — un arrêt dont la journée est finie (retour au dépôt noté)
  // cède la place au suivant ; il ne reste « courant » que s'il n'y a plus rien.
  const courant = rows.find((r) => r === sessionGps && !etatJournee(r))
    ?? rows.find(declareAujourdhui)
    ?? rows.find((r) => !r.annulee && !etatJournee(r))
    ?? sessionGps ?? rows[0] ?? null
  const journeeFinie = etatJournee(courant)
  // Rejeu P4 n°1 (9) — les autres arrêts dont la journée est finie, le plus récent
  // retour en dernier ; « Fin de journée » vise le chantier commencé, sinon le
  // dernier fini, jamais un chantier où rien n'a commencé.
  const finis = rows.filter((r) => r !== courant && !r.annulee && etatJournee(r))
    .sort((a, b) => String(a.retour_depot_le ?? '').localeCompare(String(b.retour_depot_le ?? '')))
  const commence = !!courant && estCommence(courant)
  const aFinir = commence || journeeFinie ? courant : finis.at(-1) ?? null
  const navigate = useNavigate()

  // Fondateur 27/10/2026 — `mon-consentement` (le serveur crée l'accord en
  // attente d'un utilisateur terrain ; un responsable/admin reste « absent »).
  // Réseau indisponible : rien ne bloque (le serveur, lui, refuse le départ).
  // Point figé 14 (« jamais de GPS à l'insu »), téléphone PARTAGÉ : l'accord est celui de la
  // personne CONNECTÉE. Seuls la réponse du serveur pour ELLE, ou l'accord gardé à SON nom,
  // ouvrent le suivi ; ni l'accord d'un collègue, ni la tournée (son champ `gps_consentement`
  // est celui du technicien de l'intervention, et sa copie hors ligne est commune au téléphone).
  const compte = useIdCompte()
  const aideAllumee = useFonctionAllumee()
  const [lectureGps, setLectureGps] = useState(null) // { compte, data } ; data `null` : sans réponse
  const [essaiGps, setEssaiGps] = useState(0)
  const lueGps = lectureGps?.compte === compte ? lectureGps : null
  const consentementGps = lueGps?.data ?? null
  const setConsentementGps = (data) => { garderAccord(compte, data?.statut); setLectureGps({ compte, data }) }
  useEffect(() => {
    let vivant = true
    const sansReponse = () => {
      if (!vivant) return
      const data = accordGarde(compte) ? { statut: 'actif' } : null
      setLectureGps((l) => (l?.compte === compte && l.data ? l : { compte, data }))
    }
    Promise.resolve(installationsApi.getMonConsentementGps?.({ suppressErrorToast: true }))
      .then((r) => {
        if (!vivant) return // compte parti entre-temps : sa réponse ne se garde plus
        if (!r?.data?.statut) { sansReponse(); return }
        garderAccord(compte, r.data.statut)
        setLectureGps({ compte, data: r.data })
      })
      .catch(sansReponse)
    return () => { vivant = false }
  }, [compte, horsLigne, essaiGps])
  // fix-tel S1 — « Carte et liste du jour » : fermé par défaut.
  const [jourOuvert, setJourOuvert] = useState(false)
  // ACHT1341 (lot 3, écart 1) — sur téléphone le pli (absent de la maquette) ne
  // prend plus de place au premier écran : « Plus » → « Carte et liste du jour »
  // l'ouvre SOUS le chantier et y amène l'écran. Rien n'est retiré.
  const jourRef = useRef(null)
  const ouvrirJour = () => setJourOuvert(true)
  // fin-tel — la visite guidée ne s'impose plus : un lien la propose.
  const [visite, setVisite] = useState(0)
  const revoirVisite = () => {
    try { window.localStorage.removeItem(cleOnboarding()) } catch { console.warn('MaJourneePage (revoirVisite) : stockage indisponible') }
    setVisite((n) => n + 1)
  }
  // fin-tel — sur téléphone l'écran est plein (ni barre du haut ni barre
  // d'onglets de l'ERP, masquées en CSS) et porte sa propre barre du bas.
  const telephone = useEstTelephone()
  const [relu, setRelu] = useState(0) // un geste fait ici : la carte et l'aide se relisent
  // UNE lecture pour la carte, « ? Aide » et la ligne du matériel : un seul « sur 5 ».
  // B4-08 — la journée n'est « ouverte » qu'affichée : accord répondu et non bloquant.
  const donneesAide = useAideTerrain(relu,
    lueGps && !consentementBloquant(consentementGps) ? 'ouvrir_ma_journee' : null)
  // C05 — le serveur coche à la lecture : chaque écriture faite ici relit la carte, une fois.
  const apresGeste = useCallback(() => { setRelu((n) => n + 1); return load() }, [load, setRelu])
  useEffect(() => {
    if (telephone && jourOuvert) jourRef.current?.scrollIntoView?.({ block: 'start' })
  }, [telephone, jourOuvert])
  // Tour 2 (G5) — au téléphone, l'âge des données lues dans la copie tient dans la ligne
  // de la date : le bandeau (44 px) poussait « Il me manque » sous le bouton or.
  const etatLecture = telephone && cachedAt
    ? `${horsLigne ? 'Hors ligne · données' : 'Données gardées'} de ${heureMaroc(new Date(cachedAt).toISOString())}` : null
  const finDeJournee = aFinir ? `/ma-journee/fin-de-journee/${aFinir.id}` : null
  // ACHT1342 (écart D) — la carte du pli lit `gps_lat`/`gps_lng` ; un arrêt de
  // « Ma tournée » porte le GPS du chantier en `site_lat`/`site_lng` (celui
  // qu'« Itinéraire » utilise) : même point, plus de « Aucun arrêt géolocalisé ».
  const arretsCarte = useMemo(() => rows.map((r) => (r.gps_lat == null && r.site_lat != null
    ? { ...r, gps_lat: r.site_lat, gps_lng: r.site_lng } : r)), [rows])
  // fix-tel S2 / fid-tel-2 — chaque geste fait ce que dit son libellé, SUR
  // cet écran, en feuille basse : « Photos du jour » → les photos du chantier
  // (prises et à prendre) ; « Check-list » → la check-list du chantier,
  // cochable (mêmes opérations hors ligne) ; « Numéros de série » → la saisie
  // des séries ; « Il me manque du matériel » → une feuille sans aucun prix.
  const [volet, setVolet] = useState(null) // { stop, tab }
  const voletSeries = volet?.tab === 'serials' ? volet.stop : null
  const [manqueInfo, setManqueInfo] = useState(null)
  const [manque, setManque] = useState(null)
  const ouvrirLigne = (stop, tab) => { setIndiceStatut(null); setVolet({ stop, tab }) }
  // « Tout est chargé » : la carte se relit, et l'intervention suit l'heure déjà déclarée.
  const apresChargement = async () => {
    setRelu((n) => n + 1)
    if ((await onFieldChanged(volet.stop))?.applique) setVolet(null)
  }
  // « Le faire maintenant » / « Y aller » : le geste demandé (état de navigation) s'ouvre sur le
  // chantier du jour ; sans chantier pour lui, l'écran le dit et donne la suite.
  const { pathname, state: arrivee } = useLocation()
  const demande = arrivee?.viser
  const sansLieu = arrivee?.sansLieu
  useEffect(() => {
    if (!demande || loading) return
    const stop = LIEUX[demande.cle]?.fin ? aFinir : courant
    if (!stop) {
      navigate(pathname, { replace: true, state: {
        sansLieu: erreur ? `Votre journée n’a pas pu être lue : « ${demande.titre} » attendra.`
          : courant ? `« ${demande.titre} » se fait une fois un chantier commencé.`
            : `Aucun chantier dans votre journée aujourd’hui : « ${demande.titre} » se fera sur votre prochain chantier.`,
      } })
      return
    }
    const ici = demande.cle === 'cocher_materiel'
    navigate(ici ? pathname : adresseDe(demande.cle, stop.id, { signe: !!stop.signe_le }),
      { replace: true, state: null })
    if (ici) queueMicrotask(() => setVolet({ stop, tab: 'preparation' }))
    setTimeout(designerDesQuIlParait, ici ? 100 : 0, demande) // D2 — le bouton de la feuille, pas la ligne qu'elle recouvre
  }, [demande, loading, erreur, courant, aFinir, pathname, navigate])
  const versLeToit = (stop) => navigate(`/ma-journee/sur-le-toit/${stop.id}`)
  // La demande partie se garde aussi dans la copie du téléphone, à l'âge de cette copie : rouvert sans réseau, l'écran
  // la redit au lieu de proposer de demander une seconde fois. La relecture qui suit fait foi dès qu'elle répond.
  const demandeEnvoyee = async (demande, stop) => {
    setManqueInfo(direDemande(demande))
    const garde = await readCache.get('tournee', today).catch(() => null)
    if (garde) {
      await readCache.put('tournee', today, garde.data.map((s) => (s.installation === stop.installation
        ? { ...s, demande_materiel: { ...demande, autres: s.demande_materiel ? (s.demande_materiel.autres ?? 0) + 1 : 0 } } : s)),
      garde.cachedAt).catch(() => {})
    }
    load()
  }
  const demanderMateriel = (stop) => {
    if (!stop.installation) {
      setManqueInfo("Aucun chantier rattaché à cette intervention : prévenez votre responsable.")
      return
    }
    // fin-tel — feuille basse SUR l'écran (jamais la page bureau et ses
    // champs de prix) ; hors ligne, la feuille le dit et n'envoie rien.
    setManqueInfo(null)
    setManque(stop)
  }

  const suivants = arretsSuivants(rows, courant)
  const horsCharge = !!materielDemain?.chantiers?.some(({ charge: c }) => c.manquants?.length || c.inconnus?.length)
  const demainPlusieurs = (materielDemain?.chantiers?.length ?? demain?.installations?.length ?? 0) > 1
  const serre = suivants.length > 0 || demainPlusieurs || horsCharge
  const repere = useRef(null)
  const { plusBas, descendre } = useLignesEntieres(repere, telephone && !jourOuvert, serre)

  if (consentementBloquant(consentementGps)) {
    return (
      <ConsentementGpsBloquant consentement={consentementGps} barre={telephone ? <BarreJournee /> : null}
        onAccepte={(data) => {
          setConsentementGps(data ?? { ...consentementGps, statut: 'actif' })
          document.getElementById('contenu')?.scrollTo?.(0, 0) // T4-J4 — la notice a fait défiler la page ; l'écran s'ouvre par le haut.
          load() // les interventions relisent `gps_consentement: 'actif'`
        }} />
    )
  }

  // Rejeu P4 n°1 (6) — la réponse (envoyée, ou refus en clair) prend la PLACE du bouton, à la même
  // hauteur : l'écran tient toujours en 844 px.
  // La demande envoyée se relit sur l'arrêt servi : elle reste dite après un rechargement.
  const manqueDit = manqueInfo ?? direDemande(courant?.demande_materiel)
  // PEM29 — sous le chantier en cours (TelJournee) ; sans chantier, sous l'en-tête.
  const priseEnMain = aideAllumee && !priseEnMainFermee(compte) && (
    <CartePriseEnMain variante="journee" prenom={prenom} lire={null} donnees={donneesAide}
      onFermer={() => fermerPriseEnMain(compte)} className="shrink-0" />)
  const gesteMateriel = donneesAide?.paliers.flatMap((p) => p.gestes).find((g) => g.cle === 'cocher_materiel')
  const materiel = gesteMateriel && (aFaire(gesteMateriel) || gesteMateriel.attente) ? gesteMateriel : null
  // « Le faire maintenant » mène à Ma journée, où l'on est déjà : le matériel s'ouvre ici.
  const surLaCarte = (e) => {
    if (materiel && courant && donneesAide.geste_suivant === 'cocher_materiel'
      && e.target.closest('[data-variante="journee"] a[href="/ma-journee"]')) { setVolet({ stop: courant, tab: 'preparation' }); setTimeout(designerDesQuIlParait, 100, materiel) }
  }
  const besoin = courant && (manqueDit ? (
    <div className="ch-journee__manque-rang">
      <p role="status" className="ch-journee__info" title={manqueDit}><span>{manqueDit}</span></p>
      <button type="button" className="ch-journee__manque" onClick={() => demanderMateriel(courant)}
        aria-label="Il me manque du matériel : autre demande">Autre demande</button>
    </div>
  ) : (
    <button type="button" className="ch-journee__manque" onClick={() => demanderMateriel(courant)}>
      <PictoManque /> Il me manque du matériel
    </button>
  ))

  return (
    <div
      data-serre={serre || undefined}
      className="chantiers-v2 ch-journee mx-auto flex max-w-2xl flex-col gap-3 overflow-y-auto p-3 sm:p-4"
      {...containerProps}
      onClick={surLaCarte}
    >
      <IndicateurTirerPourActualiser pullDistance={pullDistance} refreshing={refreshing} />
      {/* ACHT1341 — TelJournee : le prénom (jamais l'identifiant de connexion)
          et l'état d'envoi de la file hors ligne, toujours visible. */}
      <header ref={repere} className="ch-journee__entete" data-aide="geste-ouvrir-ma-journee">
        {/* TelJournee — avec « ? Aide » (téléphone, employé accordé), deux rangées :
            le bonjour et l'aide, puis la date et l'état d'envoi. Verdict P4 n°1 (1) :
            « Hors ligne » se dit ici, le bandeau général de l'ERP étant masqué. */}
        <EnteteJournee
          aide={telephone && donneesAide ? <BoutonAide donnees={donneesAide} /> : null}
          puce={<PuceEnvoi horsLigne={horsLigne} />}
          titre={<h1 className="ch-journee__bonjour" data-long={prenom.length > 10 || undefined}>{prenom ? `Bonjour ${prenom}` : 'Bonjour'}</h1>}
          date={(
            <p className="ch-journee__date" role={horsLigne || etatLecture ? 'status' : undefined}>
              {etatLecture ? <>{etatLecture}<span className="sr-only">{`, ${jourLong(today)}`}</span></>
                : horsLigne ? `Hors ligne · ${jourLong(today)}` : jourLong(today)}</p>
          )} />
      </header>
      {sansLieu && (
        <p role="status" ref={(n) => n?.scrollIntoView?.({ block: 'nearest' })}
          className="m-0 shrink-0 rounded-[20px] bg-card p-4 text-[15px] shadow-sm">{sansLieu}</p>
      )}

      {/* NTMOB27 — la tournée affichée vient du cache hors-ligne : on datte
          la donnée plutôt que de la faire passer pour fraîche. */}
      {!telephone && <DonneesHorsLigneBanner cachedAt={cachedAt} />}

      {/* Sans réponse du serveur ni accord à son nom : aucun relevé, et l'écran le dit. La notice
          pleine page revient dès que le serveur répond. */}
      {lueGps && !consentementGps && sessionGps && !suiviTermine(sessionGps)
        && ['actif', 'a_accepter'].includes(sessionGps.gps_consentement) && (
        <section className="shrink-0 rounded-[20px] bg-card p-4 shadow-sm" aria-label="Conditions de géolocalisation" role="status">
          <p className="text-[15px] font-semibold">Conditions de géolocalisation à lire</p>
          <p className="mt-1 text-[14px]">Elles n&apos;ont pas pu être chargées. Votre position n&apos;est pas
            relevée tant que vous ne les avez pas acceptées.</p>
          <Button variant="outline" className="mt-2 min-h-11" onClick={() => setEssaiGps((n) => n + 1)}>
            Réessayer
          </Button>
        </section>
      )}
      {courant && <JourneesFinies finis={finis} />}
      {courant && <ChantierEnCours stop={arretAvecSaisies(courant, saisies)} onToit={versLeToit} onLigne={ouvrirLigne} apres={priseEnMain}
        materiel={materiel}
        gps={sessionGps && (
          <div className="ch-journee__gps">
            {/* L'accord de la personne connectée décide seul ; donné ici, il l'emporte aussi sur une
                tournée lue avant lui (T4-J4). Pas encore de réponse : ni suivi, ni puce. */}
            <GpsTrackingToggle key={`${compte}-${sessionGps.id}`} compact lireCompte={lireCompte}
              intervention={{ ...sessionGps, gps_consentement: consentementGps?.statut !== 'actif'
                ? consentementGps?.statut ?? null
                : sessionGps.gps_consentement === 'a_accepter' ? 'actif' : sessionGps.gps_consentement }}
              journeeFinie={suiviTermine(sessionGps)} />
          </div>)} />}
      {!loading && !courant && priseEnMain}
      {/* Revue chantier 26/10/2026 — suivi de position de l'intervention EN
          COURS (en route / sur site) : démarre seul ; fondateur 27/10/2026 —
          puce discrète « ● Suivi actif » (l'accord est demandé en pleine page
          ci-dessus). Rien hors session. ACHT1342 — la puce reste visible
          (figé 14 : aucun suivi caché), à 13 px ; verdict P4 n°1 (2) — dans le
          rang « À faire sur ce chantier » (le suivi est celui du chantier, pas de
          demain), sans prendre de hauteur. */}
      {!loading && <Ensuite demain={demain} illisible={demainIllisible} materiel={materielDemain} suivants={suivants} onToit={versLeToit}
        suite={plusBas > 0 && (
          <button type="button" className="ch-journee__suite" onClick={descendre}>{`↓ ${pluriel(plusBas, 'ligne')} plus bas`}</button>)} />}
      {!telephone && besoin}
      {/* ACHT1342 — sur téléphone, « Fin de journée » (absent de la maquette)
          passe dans « Plus » de la barre du bas : le geste reste joignable. */}
      {finDeJournee && !telephone && (
        <button type="button" className="ch-journee__manque"
          onClick={() => navigate(finDeJournee)}>
          <MoonStar className="size-5" aria-hidden="true" /> Fin de journée
        </button>
      )}
      <ManqueMateriel stop={manque} ouvert={!!manque} onFermer={() => setManque(null)}
        onEnvoyee={demandeEnvoyee}
        libelleIntervention={manque ? [typeLabel(manque.type_intervention),
          manque.date_prevue && `du ${jourLong(manque.date_prevue)}`].filter(Boolean).join(' ') : null} />
      <VoletSurPlace titre="Numéros de série" ouvert={!!voletSeries}
        description="Scannez ou saisissez le numéro : il est gardé sur le téléphone, même sans réseau."
        onFermer={() => setVolet(null)}>
        {voletSeries && (
          <div className="ch-journee__series">
            <SerialsPanel intervention={voletSeries} onChanged={apresGeste} terrain />
          </div>)}
      </VoletSurPlace>
      {/* Le même geste par deux portes : la ligne « Matériel à charger », et le rappel d'une heure déjà déclarée. */}
      {[['preparation', 'Matériel à charger', "Cochez ce qui est chargé, puis confirmez : c'est gardé sur le téléphone, même sans réseau."],
        ['prep', 'Confirmer le chargement', "Cochez ce qui est chargé, puis confirmez : l'intervention suit l'heure déjà déclarée."],
      ].map(([tab, titre, description]) => (
        <VoletSurPlace key={tab} titre={titre} description={description} ouvert={volet?.tab === tab} onFermer={() => setVolet(null)}>
          {volet?.tab === tab && (
            <div className="ch-journee__series">
              <PreparationPanel intervention={volet.stop} versDemandeAchat={false} onChanged={apresChargement} />
              {indiceStatut && <p role="status">{indiceStatut}</p>}
            </div>)}
        </VoletSurPlace>))}
      <VoletSurPlace titre="Photos du jour" ouvert={volet?.tab === 'photos'}
        description="Les photos du chantier : touchez un emplacement pour prendre la photo."
        onFermer={() => setVolet(null)}>
        {volet?.tab === 'photos' && (
          <div className="ch-journee__series">
            <PhotosPanel intervention={volet.stop} onChanged={apresGeste} terrain />
          </div>)}
      </VoletSurPlace>
      <VoletSurPlace titre="Check-list" ouvert={volet?.tab === 'checklist'}
        description="Cochez chaque point fait : c'est gardé sur le téléphone, même sans réseau."
        onFermer={() => setVolet(null)}>
        {volet?.tab === 'checklist' && (
          <div className="ch-journee__series">
            {volet.stop.installation
              ? <ChantierChecklist installationId={volet.stop.installation} intervention={volet.stop} onChanged={apresGeste} />
              : <p role="status">Cette intervention n'est rattachée à aucun chantier : pas de check-list à cocher.</p>}
          </div>)}
      </VoletSurPlace>

      {/* Chargement / tournée illisible / journée vide : toujours visibles
          (jamais rangés derrière l'accès « Carte et liste du jour »). */}
      {loading ? (
        /* Tour 5 (T5-J2) — la silhouette de l'écran dès la première image : l'attente ne se voyait
           qu'entre 300 et 500 ms (`showSpinner` retombe quand la phase « squelette » commence). */
        <div role="status" aria-busy="true" className="ch-journee__squelette">
          <span className="sr-only">Chargement de vos interventions…</span>
          <Skeleton className="h-[213px] rounded-[24px]" />
          <Skeleton className="h-[206px] rounded-[18px]" />
          <Skeleton className="h-[127px] rounded-[18px]" />
        </div>
      ) : erreur && rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Tournée indisponible — vérifiez la connexion"
          action={<Button size="sm" onClick={load}>Réessayer</Button>} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Aucune intervention aujourd'hui"
          description="Si vous attendiez un chantier, prévenez votre responsable." />
      ) : null}

      {/* ACHT1341 — la journée complète (carte + autres arrêts, aide, météo,
          « À faire aujourd'hui », photo rapide, mes positions) reste là, sous
          le chantier en cours : rien n'est retiré, tout est rangé derrière UN
          accès (fix-tel S1 — plus de « seconde page » ni de visite guidée
          par-dessus l'écran du chantier). */}
      {(!telephone || jourOuvert) && (
      <section ref={jourRef} className="ch-journee__jour" aria-labelledby="mj-jour-titre">
      <h2 id="mj-jour-titre" className="ch-journee__h2-plus">
        <button type="button" className="ch-journee__plus" aria-expanded={jourOuvert}
          aria-controls="mj-jour-contenu" onClick={() => setJourOuvert((o) => !o)}>
          <MapIcon className="size-5" aria-hidden="true" />
          <span>Carte et liste du jour</span>
          <ChevronDown className="ch-journee__plus-chevron size-5" aria-hidden="true" />
        </button>
      </h2>
      {jourOuvert && (
      <div id="mj-jour-contenu" className="ch-journee__jour-contenu">
      {/* fin-tel — plus de second titre « Ma journée » (l'écran le porte déjà). */}
      <div className="flex items-center gap-2">
        <button type="button" className="ch-journee__visite" onClick={revoirVisite}>
          Revoir la visite guidée
        </button>
        {/* EZ9 — bascule « Plein soleil » à portée de pouce sur l'écran terrain. */}
        <SunlightToggle className="ml-auto ch-journee__cible" />
        {/* VX226(b) — actualisation manuelle discrète (repli au throttle
            visibilitychange ci-dessus, pour un besoin immédiat). */}
        <Button size="sm" variant="ghost" onClick={refreshNow} disabled={manualRefreshing}
                aria-label="Actualiser" className="ch-journee__cible">
          <RefreshCw className={`size-4${manualRefreshing ? ' animate-spin' : ''}`} aria-hidden="true" />
        </Button>
      </div>

      {/* NTMOB33 — aide contextuelle terrain : seulement sur demande
          (« Revoir la visite guidée »), jamais imposée dans le pli. */}
      {visite > 0 && <OnboardingTerrain key={visite} />}

      {/* NTMOB21 — alerte météo du jour au point du premier chantier
          (Open-Meteo, informatif : ne bloque et ne masque jamais rien). */}
      <MeteoTerrainCard stops={rows} />

      {/* NTMOB19 — widget unifié « À faire aujourd'hui » (tous modules) :
          même composant que les accueils mobiles par rôle, pour que le
          technicien voie aussi ce qui l'attend hors interventions. Les
          interventions sont EXCLUES ici : cet écran en est déjà la vue
          complète (pas de doublon, ni de second appel à `ma-tournee`). */}
      <AFaireAujourdhui exclure={['intervention']} />

      {!loading && !erreur && rows.length === 0 && (
        <p className="text-[14px] text-muted-foreground">Aucun arrêt aujourd&apos;hui : ni carte ni liste à afficher.</p>)}

      {!loading && rows.length > 0 && (
        <>
        {/* APX29 — la tournée sur la CARTE (le GPS du chantier dormait) :
            arrêts numérotés dans l'ordre + tracé simple, composant PARTAGÉ avec
            l'onglet « Ma tournée » de la planification. Les données viennent de
            l'endpoint tournée DÉJÀ appelé — zéro endpoint nouveau. Les cartes
            terrain riches ci-dessous (VX42/VX226) restent inchangées. */}
        <div className="ch-journee__carte">
          <TourneeStops stops={arretsCarte} showList={false} mapHeight="220px"
            onStopClick={(stop) => openInterv(stop, 'trajet')} />
        </div>
        <ol className="flex flex-col gap-2">
          {/* Rejeu P4 n°1 (10) — TOUS les arrêts du jour, l'arrêt en cours compris,
              au rang de `rows` : le même que celui du repère sur la carte. */}
          {rows.map((interv, i) => {
            const fini = etatJournee(interv)
            const { href: tel, motif: refusContact } = contactSite(interv)
            // VX88 — un seul lien maps : l'itinéraire optimisé de « Ma tournée »
            // (`itineraire_url`, GPS du chantier) prime ; repli sur mapsHref
            // (GPS/ville) quand la tournée n'a pas pu le calculer.
            const maps = interv.itineraire_url || mapsHref(interv)
            return (
              <li key={interv.id}>
                <StatusAccentCard
                  variant="compact"
                  accent={typeAccent(interv.type_intervention)}
                  className="overflow-hidden !p-0">
                  <button type="button" onClick={() => openInterv(interv, 'prep')}
                    className="flex w-full items-center gap-3 p-3 text-left active:bg-accent">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{interv.client_nom || interv.installation_reference || '—'}</span>
                        <StatusPill status={fini ? 'terminee' : interv.statut} dot={false}
                          label={PASTILLE_JOURNEE[fini] ?? interventionStatusLabel(interv.statut)} />
                        {/* VX226(a) — puce distincte du rang de la liste : une
                            intervention urgente/haute reste identifiable même
                            après un tri/filtre. */}
                        {PRIORITE_BADGE[interv.priorite] && (
                          <Badge tone={PRIORITE_BADGE[interv.priorite].tone}>
                            {PRIORITE_BADGE[interv.priorite].label}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground">
                        <span>{typeLabel(interv.type_intervention)}</span>
                        {interv.site_ville && (
                          <span className="flex items-center gap-1"><MapPin className="size-3.5" aria-hidden="true" />{interv.site_ville}</span>)}
                        {interv.photos_obligatoires_manquantes > 0 && (
                          <span className="flex items-center gap-1 text-destructive">
                            <AlertOctagon className="size-3.5" aria-hidden="true" />
                            {pluriel(interv.photos_obligatoires_manquantes, 'photo', 'requise')}
                          </span>)}
                        {/* XFSM21 — risque météo J+3 (pluie/vent) sur une pose planifiée. */}
                        {interv.meteo_risque && (
                          <span className="flex items-center gap-1 text-warning">
                            <CloudRain className="size-3.5" aria-hidden="true" />
                            Météo à risque
                          </span>)}
                      </div>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                  {/* VX42 — un-tap terrain : appeler / naviguer SANS ouvrir la
                      fiche. Masqués individuellement si la donnée manque
                      (aucun numéro de contact site, ni GPS/ville). */}
                  {refusContact && (
                    <p id={`mj-refus-${interv.id}`} className="border-t border-border px-3 py-2 text-[12px] text-muted-foreground">{refusContact}</p>)}
                  {(tel || maps || refusContact) && (
                    <div className="flex border-t border-border">
                      {refusContact && (
                        <button type="button" disabled aria-describedby={`mj-refus-${interv.id}`}
                          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] font-medium text-muted-foreground opacity-60">
                          <Phone className="size-4" aria-hidden="true" /> Appeler
                        </button>
                      )}
                      {tel && (
                        <a href={tel}
                          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] font-medium text-primary active:bg-accent"
                          aria-label={`Appeler le contact sur site pour ${interv.client_nom || interv.installation_reference || 'cette intervention'}`}>
                          <Phone className="size-4" aria-hidden="true" /> Appeler
                        </a>
                      )}
                      {tel && maps && <span className="my-2 w-px bg-border" aria-hidden="true" />}
                      {maps && (
                        <a href={maps} target="_blank" rel="noopener noreferrer"
                          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] font-medium text-primary active:bg-accent"
                          aria-label={`Ouvrir l'itinéraire vers ${interv.site_ville || 'le chantier'}`}>
                          <Navigation className="size-4" aria-hidden="true" /> Itinéraire
                        </a>
                      )}
                    </div>
                  )}
                </StatusAccentCard>
              </li>
            )
          })}
        </ol>
        {/* VX42 — « Photo rapide » (ex-FAB, désormais dans le flux : le bas
            d'écran porte le bouton or) — Photos de l'arrêt en cours. */}
        <Button variant="outline" className="ch-journee__cible" onClick={() => openInterv(courant, 'photos')}>
          <Camera className="size-5" aria-hidden="true" /> Photo rapide
        </Button>
        </>
      )}

      {/* Revue chantier 26/10/2026 — droit d'accès (loi 09-08 art. 7) : le
          technicien consulte ses propres positions du jour (chargées à
          l'ouverture du volet seulement). */}
      <MesPositionsDuJour />
      </div>
      )}
      </section>
      )}

      {/* ERR103 — dériver la fiche de l'état VIVANT (rows), pas du snapshot
          capturé au tap : les changements de statut/photos faits dans la fiche
          se reflètent sans avoir à la rouvrir. */}
      <InterventionFlowSheet
        key={active ? `${active.id}:${initialTab}` : 'none'}
        interv={active ? (rows.find((r) => r.id === active.id) ?? active) : null}
        initialTab={initialTab}
        isMobile={isMobile}
        onClose={() => { setIndiceStatut(null); closeInterv() }}
        indiceStatut={indiceStatut}
        onIndiceStatut={setIndiceStatut}
        /* EZ6 — chaque action terrain repasse par le dérivateur de statut. */
        onChanged={(avant) => { setRelu((n) => n + 1); return onFieldChanged(avant) }} />

      {/* ACHT1341 — l'UNIQUE bouton or, au pouce : la prochaine étape du flux.
          fin-tel — dans le flux, collé en bas : la liste s'arrête au-dessus de
          lui (jamais une ligne dessous), la barre du téléphone sous lui. */}
      {(telephone || (courant && !journeeFinie)) && (
        <div className="ch-journee__zone-or">
          {/* T6-J2 — au téléphone, ce bouton vit dans le pied collant : entier à l'ouverture, quels
              que soient le nombre d'arrêts et la taille de l'écran. */}
          {telephone && besoin}
          {/* ACHT1521 (R5-3) — journée finie : plus de « Continuer le chantier »,
              plus de bouton or ; au téléphone un accès neutre au bilan (au
              bureau, le bouton « Fin de journée » est déjà là). */}
          {courant && journeeFinie && (
            <Link to={finDeJournee} className="ch-journee__bilan">
              {journeeFinie === 'finie' ? 'Voir le bilan du jour' : 'Voir la fin de journée'}
              <ArrowRight className="size-5" aria-hidden="true" />
            </Link>)}
          {courant && !journeeFinie && (
            <button type="button" className="ch-journee__or"
              onClick={() => navigate(`/ma-journee/sur-le-toit/${courant.id}`)}>
              {commence ? 'Continuer le chantier' : 'Commencer le chantier'} <ArrowRight className="size-5" aria-hidden="true" />
            </button>)}
          {telephone && (
            <BarreJournee actions={[
              ...(finDeJournee ? [{ to: finDeJournee, label: 'Fin de journée', icon: <MoonStar className="size-5" /> }] : []),
              { label: 'Carte et liste du jour', icon: <MapIcon className="size-5" />, onClick: ouvrirJour },
            ]} />)}
        </div>
      )}
    </div>
  )
}

// VX42 — rail d'onglets : icône + libellé court (au lieu de l'icône seule),
// défilable horizontalement plutôt que replié en grille serrée.
const FLOW_TABS = [
  { value: 'prep', label: 'Prépa', Icon: ClipboardList },
  { value: 'trajet', label: 'Trajet', Icon: Navigation },
  { value: 'safety', label: 'Sécurité', Icon: ShieldCheck },
  { value: 'fiche', label: 'Fiche', Icon: ClipboardList },
  { value: 'plan', label: 'Plan', Icon: MapIcon }, // ACAL589 — plan de pose, lu hors ligne
  { value: 'photos', label: 'Photos', Icon: Camera },
  { value: 'serials', label: 'N° série', Icon: Tag },
  { value: 'conso', label: 'Conso', Icon: ListChecks },
  { value: 'memos', label: 'Mémos', Icon: Mic },
  { value: 'reserves', label: 'Réserves', Icon: AlertOctagon },
  { value: 'signature', label: 'Signature', Icon: PenLine },
  { value: 'outils', label: 'Outils', Icon: Wrench },
]

// VX42 — bandeau « Prochaine action » (pattern ch6-next-action de
// ChantierGateTimeline) : une phrase FR qui dit au technicien où aller
// ensuite dans le flux, dérivée du statut PROPRE de l'intervention (F3).
const NEXT_ACTION = {
  a_preparer: { tab: 'prep', text: 'terminer la liste de préparation.' },
  prete: { tab: 'trajet', text: 'enregistrer le départ dépôt.' },
  en_route: { tab: 'trajet', text: 'faire le check-in à l’arrivée sur site.' },
  sur_site: { tab: 'photos', text: 'compléter les photos obligatoires.' },
  terminee: { tab: 'outils', text: 'confirmer le retour d’outillage.' },
}

/**
 * EZ7 — la signature entre dans la SÉQUENCE : sur site, une fois les photos
 * obligatoires faites (le serveur dit `photos_obligatoires_manquantes === 0`),
 * la prochaine action devient « faire signer le client » — sinon elle restait
 * l'onglet 9/10 que personne n'ouvrait.
 * Tant que le compte de photos manquantes est INCONNU (champ non servi), on ne
 * suppose rien : la séquence historique s'applique.
 */
// eslint-disable-next-line react-refresh/only-export-components -- helper pur co-localisé (D-ENF22)
export function prochaineAction(interv) {
  const suite = suiteDuStatut(interv)
  // Le bandeau n'envoie pas vers un départ, une arrivée ou un retour que le serveur refusera.
  return suite?.tab === 'trajet' && !ecritureOuverte(interv, GESTE_DE_TRAJET[interv.statut]) ? null : suite
}

const GESTE_DE_TRAJET = { prete: 'depart_depot', en_route: 'checkin', sur_site: 'retour' }

function suiteDuStatut(interv) {
  if (!interv) return null
  if (interv.statut === 'sur_site' && interv.photos_obligatoires_manquantes === 0) {
    if (!interv.signe_le) {
      return { tab: 'signature', text: 'faire signer le client.' }
    }
    return { tab: 'trajet', text: 'enregistrer le retour dépôt.' }
  }
  return NEXT_ACTION[interv.statut] ?? null
}

// Changement refusé à ce compte : le statut se lit seulement, dans la pastille de l'en-tête.
function ChoixStatut({ interv, onChoisir, busy }) {
  const valider = ecritureOuverte(interv, 'valider')
  if (!ecritureOuverte(interv, 'statut') || (interv.statut === 'validee' && !valider)) return null
  return (
    <>
      <span className="text-[12px] text-muted-foreground">Statut</span>
      <Select value={interv.statut} onValueChange={onChoisir} disabled={busy}>
        <SelectTrigger aria-label="Statut de l'intervention" className="h-9">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statutsProposables(interv.statut).map((s) => (s !== 'validee' || valider) && (
            <SelectItem key={s} value={s}>{INTERVENTION_STATUS_LABELS[s]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  )
}

function InterventionFlowSheet({
  interv, initialTab, isMobile, onClose, onChanged,
  indiceStatut, onIndiceStatut,
}) {
  // Le tab initial est fixé au montage ; le parent remonte le composant
  // (via `key={id:initialTab}`) quand l'intervention ou l'onglet visé change,
  // ce qui ré-initialise `tab` sans effet-setState (règle no-setstate-in-effect).
  const [tab, setTab] = useState(initialTab || 'prep')
  const [busy, setBusy] = useState(false)
  // VX105 — changer d'onglet persiste le choix (repris au retour après un
  // rechargement provoqué par un backgrounding).
  const changeTab = (t) => {
    setTab(t)
    try { sessionStorage.setItem(SS_TAB, t) } catch { console.warn('MaJourneePage (changeTab) : stockage indisponible') }
  }
  // EZ6 — les panneaux terrain (F5-F19) appellent `onChanged()` sans argument :
  // on leur passe l'intervention AVANT l'action pour que le parent puisse
  // comparer les horodatages et en déduire le statut.
  const panelChanged = () => onChanged?.(interv)
  // VX105 — changement de statut depuis la fiche terrain. La garde serveur
  // (`transition_block_reason`) n'est JAMAIS dupliquée côté client : on affiche
  // le message 400 renvoyé tel quel.
  const changeStatut = async (statut) => {
    if (!interv || statut === interv.statut) return
    setBusy(true)
    try {
      await installationsApi.updateIntervention(
        interv.id, { statut }, { suppressErrorToast: true })
      toast.success('Statut mis à jour.')
      onIndiceStatut?.(null)
      // EZ6 — le changement MANUEL ne repasse pas par le dérivateur (aucun
      // horodatage nouveau) : `onChanged(interv)` recharge, c'est tout.
      onChanged?.(interv)
    } catch (err) {
      // ACHT61 — même raison que l'indice automatique, UN seul toast (le pont
      // axios est coupé par `suppressErrorToast`).
      const raison = raisonRefusStatut(err) ?? 'Changement de statut impossible.'
      onIndiceStatut?.(raison)
      toast.error(raison)
    } finally { setBusy(false) }
  }
  if (!interv) return null

  const next = prochaineAction(interv)

  // VX43 — bottom-sheet sous 768px (glisser-vers-le-bas-pour-fermer inclus
  // nativement par Sheet.jsx pour side="bottom") ; tiroir latéral inchangé
  // sur desktop.
  return (
    <Sheet open={!!interv} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className={isMobile ? 'max-h-[85vh] w-full overflow-y-auto p-0' : 'w-full max-w-md overflow-y-auto p-0'}
      >
        <SheetHeader className="border-b border-border p-4">
          <SheetTitle className="flex items-center gap-2">
            {interv.client_nom || interv.installation_reference}
          </SheetTitle>
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
            <Badge>{typeLabel(interv.type_intervention)}</Badge>
            <StatusPill status={interv.statut} label={interventionStatusLabel(interv.statut)} dot={false} />
            {interv.site_ville && <span>{interv.site_ville}</span>}
            {/* Fondateur 27/10/2026 — silence du suivi pendant la session
                (calculé serveur, `null` hors session). */}
            {interv.gps_suivi_interrompu_depuis_min != null && (
              <span className="text-warning" data-testid="mj-suivi-interrompu">
                Suivi interrompu depuis {interv.gps_suivi_interrompu_depuis_min} min
              </span>
            )}
          </div>
          {/* VX105 — changer le statut depuis « Ma journée » : un technicien
              qui finit peut marquer « Terminée » sans passer par l'écran
              bureau. La garde de transition reste côté serveur.
              EZ6 — ce Select n'est plus le chemin NORMAL (les horodatages font
              le statut) : il reste pour les cas manuels, réduit aux voisins
              immédiats de la liste d'états (rang ±1). */}
          <div className="flex flex-col gap-1 pt-1">
            <ChoixStatut interv={interv} onChoisir={changeStatut} busy={busy} />
            {/* EZ6 — refus serveur d'une transition AUTOMATIQUE : indice inline,
                jamais un toast rouge (le technicien n'a pas demandé ce
                changement, il a horodaté). */}
            {indiceStatut && (
              <p className="text-[12px] text-muted-foreground" data-testid="mj-indice-statut" role="status">
                {indiceStatut}
              </p>
            )}
          </div>
          {/* Revue chantier 26/10/2026 — le suivi de position vit au niveau de
              la page (bandeau en tête de « Ma journée »), plus ici. */}
          <div className="pt-1"><CompteRenduButton intervention={interv} /></div>
        </SheetHeader>

        {/* VX42 — bandeau « Prochaine action » : masqué si le statut n'a pas
            de suite mappée (ex. « validée », fin du flux). */}
        {next && (
          <NextActionBanner
            compact
            data-testid="mj-next-action"
            action={(
              <button type="button" onClick={() => changeTab(next.tab)}
                className="shrink-0 font-medium text-info underline-offset-2 active:underline">
                Y aller
              </button>
            )}
          >
            {next.text}
          </NextActionBanner>
        )}

        {/* VX105 — `forceMount` : chaque panneau se monte UNE fois et reste
            monté (masqué quand inactif par Radix), au lieu de se
            remonter-refetcher à chaque re-visite d'onglet — une app
            backgroundée (appel entrant) ne perd plus la saisie en cours. */}
        {/* NTMOB22 — `oh-tabs` : en mode « une main », la barre d'onglets
            passe dans le tiers bas (zone du pouce). Purement CSS. */}
        <Tabs value={tab} onValueChange={changeTab} className="oh-tabs p-3">
          <TabsList className="flex w-full gap-1 overflow-x-auto" data-testid="mj-tab-rail">
            {FLOW_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="shrink-0 flex-col gap-0.5 px-2.5 py-1.5 text-[11px] leading-tight">
                <t.Icon className="size-4" aria-hidden="true" />
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="prep" forceMount hidden={tab !== 'prep'}><PreparationPanel intervention={interv} onChanged={panelChanged} /></TabsContent>
          <TabsContent value="trajet" forceMount hidden={tab !== 'trajet'}><TrajetPanel intervention={interv} onChanged={panelChanged} /></TabsContent>
          <TabsContent value="safety" forceMount hidden={tab !== 'safety'}><SafetyPanel intervention={interv} onChanged={panelChanged} /></TabsContent>
          <TabsContent value="fiche" forceMount hidden={tab !== 'fiche'}><FichePanel intervention={interv} onChanged={panelChanged} /></TabsContent>
          <TabsContent value="plan" hidden={tab !== 'plan'}><PlanPoseTerrain installationId={interv.installation} /></TabsContent>
          <TabsContent value="photos" forceMount hidden={tab !== 'photos'}><PhotosPanel intervention={interv} onChanged={panelChanged} terrain versSecurite={() => changeTab('safety')} /></TabsContent>
          <TabsContent value="serials" forceMount hidden={tab !== 'serials'}><SerialsPanel intervention={interv} onChanged={panelChanged} terrain /></TabsContent>
          <TabsContent value="conso" forceMount hidden={tab !== 'conso'}><ConsommationPanel intervention={interv} onChanged={panelChanged} /></TabsContent>
          <TabsContent value="memos" forceMount hidden={tab !== 'memos'}><MemosPanel intervention={interv} onChanged={panelChanged} /></TabsContent>
          <TabsContent value="reserves" forceMount hidden={tab !== 'reserves'}><ReservesPanel intervention={interv} onChanged={panelChanged} /></TabsContent>
          <TabsContent value="signature" forceMount hidden={tab !== 'signature'}><SignatureClientPanel intervention={interv} onChanged={panelChanged} /></TabsContent>
          <TabsContent value="outils" forceMount hidden={tab !== 'outils'}>
            <ToolReturnPanel intervention={interv} onChanged={panelChanged} />
            <CodePanel intervention={interv} />
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}

// ACHT1361 / fix-tel S2 — route `/ma-journee/fin-de-journee/:id` : « Fin de
// journée » en PLEIN ÉCRAN (route `plein`, sans barre du haut ni barre
// d'onglets), avec son propre bouton retour. Même tournée, même consentement GPS
// et même dérivation de statut (EZ6) que « Ma journée » ; la tournée en cache
// (lecture seule, NTMOB27) sert hors ligne.
export function FinDeJourneePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const telephone = useEstTelephone()
  const peutLire = useDroitMetier('installation_voir')
  const today = useMemo(() => todayISO(), [])
  const [rows, setRows] = useState(null)
  const [nonLue, setNonLue] = useState(false)
  const [demain, setDemain] = useState(null)
  const load = useCallback(() => (!peutLire ? Promise.resolve([]).then((s) => { setRows(s); return s })
    // Muet : l'écran dit lui-même la panne, et une journée gardée ne se réessaie pas.
    : installationsApi.getMaTournee(today, { suppressErrorToast: true })
      .then((r) => {
        const stops = r.data?.stops ?? []
        // Verdict du tour 3 — ouvert par son adresse, l'écran garde aussi sa copie : sans elle, terminer sans
        // réseau le vidait.
        Promise.resolve(readCache.put('tournee', today, stops)).catch(() => undefined)
        setNonLue(false); setRows(stops); setDemain(r.data?.demain ?? null); return stops
      })
      // Une panne ne retire jamais ce qui est affiché.
      .catch((e) => readCache.get('tournee', today).catch(() => null)
        .then((entree) => {
          if (!e?.response) premiereErreurDeLaCoupure() // dite par l'écran : pas de second message au retour
          setNonLue(!entree)
          setRows((avant) => (avant?.length ? avant : entree?.data ?? []))
          return entree?.data ?? []
        }))), [today, peutLire])
  useEffect(() => { load() }, [load])
  const { indiceStatut, onFieldChanged } = useStatutAuto(load)
  const [consentement, setConsentement] = useState(null)
  useEffect(() => {
    let vivant = true
    installationsApi.getMonConsentementGps?.({ suppressErrorToast: true })
      ?.then((r) => { if (vivant) setConsentement(r?.data ?? null) })
      .catch(() => {})
    return () => { vivant = false }
  }, [])
  if (consentementBloquant(consentement)) {
    return <ConsentementGpsBloquant consentement={consentement} barre={telephone ? <BarreJournee /> : null}
      onAccepte={(data) => { setConsentement(data ?? { ...consentement, statut: 'actif' }); load() }} />
  }
  const stop = rows?.find((r) => String(r.id) === String(id))
  return (
    <>
      <AppLockGate />
      {rows === null ? (
        <JourneeEnLecture />
      ) : !stop && nonLue ? (
        <div className="flex flex-col items-start p-4 text-sm">
          <p role="status">Journée non chargée : pas de réseau, ou serveur injoignable.{' '}
            <button type="button" className="min-h-12 underline" onClick={load}>Réessayer</button></p>
          <RetourMaJournee />
        </div>
      ) : !stop ? (
        <p className="p-4 text-sm">Cette intervention n'est pas dans votre journée.{' '}
          <Link to="/ma-journee" className="underline">Ma journée</Link></p>
      ) : (
        <FinDeJournee stop={stop} arretsDuJour={rows} demain={demain} date={today} indiceStatut={indiceStatut}
          onRetour={() => navigate('/ma-journee')} onTerminee={onFieldChanged}
          onCompleter={(s, partie) => navigate(`/ma-journee/sur-le-toit/${s.id}${partie ? `?detail=${partie}` : ''}`)}
          onSigner={(s) => navigate(adresseDe('signer_fin_journee', s.id))} />
      )}
    </>
  )
}
