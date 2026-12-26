import { useState, useEffect, lazy, Suspense } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useLocation, useNavigate, useNavigation } from 'react-router-dom'
import { fetchMe } from '../../features/auth/store/authSlice'
import { fetchProfile } from '../../features/parametres/store/parametresSlice'
import Sidebar from './Sidebar'
import Header from './Header'
import BottomTabBar from './BottomTabBar'
import RouteFocus from './RouteFocus'
import UsageTracker from './UsageTracker'
import OnboardingCoachmarks from '../../features/onboarding/OnboardingCoachmarks'
import ProductTour from '../ProductTour'
import { OfflineBanner } from '../../ui/OfflineState'
import AppLockGate from '../../features/pwa/AppLockGate'
import PrechargementTournee from '../../features/offlinesync/PrechargementTournee'
import PresentationModeBanner from './PresentationModeBanner'
import TrialExpiredBanner from './TrialExpiredBanner'
import ImpersonationBanner from './ImpersonationBanner'
import MaintenanceBanner from '../../ui/MaintenanceBanner'
import coreApi from '../../api/coreApi'
import { reabonnerPushSiAutorise } from '../../features/pwa/pushSubscribe'
import { setTenantTheme, resetTenantTheme } from '../../design/tenantTheme'
import { useTachesActives } from '../../features/taches/presence/useTachesActives'
// TCH123 — hôte « Créer une tâche » (c t, palette, ✓+). Il est importé EN DUR (une soixantaine de lignes, sans
// dépendance neuve) et monté seulement pour un compte qui a Tâches : il doit écouter dès que l'écran est là — chargé
// à part, un « c t » tapé pendant son chargement ne faisait rien (acceptation de la fusion 4, P142.3). Ce qui pèse,
// la feuille de saisie, reste chargé à part PAR lui.
import TachesPresence from '../../features/taches/presence/TachesPresence'
import { useMoi } from '../../features/onboarding/priseEnMain/commun'
import { lirePriseEnMain } from '../../features/onboarding/priseEnMain/priseEnMainApi'
import { isPortalUser } from '../../features/portail/portalScope'
import { useModuleActif } from '../../hooks/useModuleActif'

// I34 — État réduit de la sidebar persisté en localStorage. Défaut = false
// (comportement actuel : sidebar dépliée). Lecture défensive : tout accès au
// stockage est protégé pour ne jamais casser le rendu (mode privé, SSR…).
const COLLAPSE_KEY = 'taqinor.sidebar.collapsed'

// VX57 — CopilotPanel était monté en dur sur CHAQUE écran authentifié : son
// chunk (icônes, textarea, slice ia…) pesait sur le chemin froid même pour
// les utilisateurs qui n'ouvrent jamais le copilote. Chargé paresseusement
// (React.lazy) et rendu seulement une fois `copilotOpen` devenu vrai une
// première fois (patron AgentChat) — après quoi il reste monté (pas de
// démontage sur fermeture, pour ne pas perdre l'état de la conversation).
const CopilotPanel = lazy(() => import('../../features/ia/CopilotPanel'))


// NTIDE9 — CTA « Suggérer une amélioration » (Intercom-style), chargé
// paresseusement comme le copilote : n'ajoute rien au chemin froid pour un
// utilisateur qui ne l'ouvre jamais.

// NTIDE37 — bouton discret « Envoyer un retour » (canal feedback produit,
// FeedbackProduit — distinct de la boîte à idées ci-dessus), même patron de
// chargement paresseux.

function readCollapsed() {
  try {
    const memorise = window.localStorage.getItem(COLLAPSE_KEY)
    if (memorise != null) return memorise === '1'   // le choix de l'utilisateur prime
  } catch { /* stockage indisponible : repli sur la largeur */ }
  // ACAL1276 — iPad portrait (769–900 px) : replié par défaut, la carte garde sa largeur.
  return window.innerWidth > 768 && window.innerWidth <= 900
}

function writeCollapsed(v) {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, v ? '1' : '0')
  } catch { /* stockage indisponible : on ignore, l'état reste en mémoire */ }
}

/* PEM33 — la prise en main dans la coquille. Layout est remonté à chaque module :
   la dernière réponse est gardée pour que « ? Aide » ne clignote pas. */
const AidePosee = lazy(() => import('../../features/onboarding/priseEnMain/AidePosee'))
const ACCUEILS = ['/', '/apps', '/dashboard']
const sansAide = () => null
let memoire = { compte: null, donnees: undefined }

function usePriseEnMainCoquille(user, connecte, pathname) {
  const navigate = useNavigate()
  // Fonction éteinte pour la société : ni lecture, ni « ? Aide », ni accueil ; les anciennes aides restent.
  const allumee = useModuleActif('prise_en_main')
  const interne = allumee && connecte && user?.id != null && !isPortalUser(user)
  const compte = interne ? user.id : null
  const frais = useMoi(interne ? lirePriseEnMain : sansAide, `${compte}:${pathname}`)
  const garde = memoire.compte === compte ? memoire.donnees : undefined
  const donnees = frais === undefined ? garde : frais
  useEffect(() => { if (frais !== undefined) memoire = { compte, donnees: frais } }, [compte, frais])

  // Une fois, à la première arrivée sur l'accueil ; jamais sur un lien précis.
  useEffect(() => {
    if (compte == null || !frais) return
    const neuf = !frais.plus_tard_le && !frais.pret
      && !frais.paliers.some((p) => p.gestes.some((g) => g.etat === 'fait'))
    const cle = `priseEnMain.accueil.${compte}`
    const vue = pathname === '/prise-en-main'
    if (!vue && !(neuf && ACCUEILS.includes(pathname))) return
    try {
      if (window.localStorage.getItem(cle) && !vue) return
      window.localStorage.setItem(cle, '1')
    } catch { return /* sans mémoire, on ne redirige pas : mieux vaut jamais que toujours */ }
    if (!vue) navigate('/prise-en-main', { replace: true })
  }, [compte, frais, pathname, navigate])

  return donnees
}

export default function Layout({ children }) {
  const dispatch = useDispatch()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  // Tiroir mobile (≤ 768 px) — sans effet sur le bureau (classe ignorée
  // hors media query). Fermé à chaque navigation.
  const [drawerOpen, setDrawerOpen] = useState(false)
  const isAuthenticated = useSelector(s => s.auth.isAuthenticated)
  const user = useSelector(s => s.auth.user)
  const userId = user?.id
  const { pathname } = useLocation()
  const priseEnMain = usePriseEnMainCoquille(user, isAuthenticated, pathname)
  const profile = useSelector(s => s.parametres.profile)
  const navigation = useNavigation()
  const peutTaches = useTachesActives() // F4 revue #15 : permission ET module Tâches actif
  // VX57 — une fois `copilotOpen` vu vrai, on garde le panneau monté (le
  // fermer ne doit pas jeter son état/historique de conversation) ; tant
  // qu'il n'a jamais été ouvert, son chunk lazy n'est jamais demandé.
  const copilotOpen = useSelector(s => s.ia.copilotOpen)
  // Latch monotone en phase de rendu (patron React « ajuster l'état quand une
  // prop change ») : une fois ouvert, le panneau reste monté ; pas d'effet.
  const [copilotEverOpened, setCopilotEverOpened] = useState(false)
  if (copilotOpen && !copilotEverOpened) setCopilotEverOpened(true)

  // Layout est remonté à CHAQUE navigation de module : ne refetcher la
  // session et le profil entreprise que s'ils manquent — chaque clic de
  // menu coûtait deux allers-retours API inutiles.
  useEffect(() => {
    if (!isAuthenticated) dispatch(fetchMe())
    if (!profile) dispatch(fetchProfile())
  }, [dispatch]) // eslint-disable-line react-hooks/exhaustive-deps -- monté à chaque navigation de module : ne refetch session/profil que s'ils manquent au montage (D-ENF22)

  // Push : à la connexion, l'appareil est (ré)abonné au nom de l'utilisateur
  // connecté si la permission est déjà accordée et qu'il n'a pas coupé le
  // push ici (une tentative par page, sans invite) — pushSubscribe.js.
  useEffect(() => {
    if (!isAuthenticated || userId == null) return
    reabonnerPushSiAutorise(userId).catch(() => { /* best-effort */ })
  }, [isAuthenticated, userId])

  // SCA24 — thème white-label (TenantTheme) : posé une fois au montage du shell.
  // Résilient par construction : un échec réseau/permission ne doit JAMAIS
  // casser l'app, on retombe silencieusement sur le thème neutre par défaut.
  useEffect(() => {
    let cancelled = false
    coreApi.theme.getCourant()
      .then((res) => { if (!cancelled) setTenantTheme(res.data) })
      .catch(() => { if (!cancelled) resetTenantTheme() })
    return () => { cancelled = true }
  }, [])

  const toggleCollapsed = () => setCollapsed(v => {
    const next = !v
    writeCollapsed(next)
    return next
  })

  return (
    <div className={`layout${drawerOpen ? ' drawer-open' : ''}`}>
      {/* VX197 — skip-link + annonce de route : DOIT être le tout premier
          contenu du DOM pour que le skip-link soit le premier élément
          focalisable au Tab (WCAG 2.4.1). */}
      <RouteFocus />
      {/* WIR69 — suivi d'adoption : trace une visite d'écran par navigation. */}
      <UsageTracker />
      {/* NTMOB18 — verrou d'écran local (biométrie appareil). Rend null tant
          que l'utilisateur ne l'a pas activé sur CET appareil. */}
      <AppLockGate />
      {/* NTMOB28 — pré-chargement matinal SILENCIEUX de la tournée du jour
          dans le cache de lecture (NTMOB27). Rend null, no-op hors créneau. */}
      <PrechargementTournee />
      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed}
               onNavigate={() => setDrawerOpen(false)} />
      {drawerOpen && (
        <div className="drawer-overlay" onClick={() => setDrawerOpen(false)} />
      )}
      <div className="layout-main">
        <Header onMenu={() => setDrawerOpen(v => !v)} priseEnMain={priseEnMain} />
        {/* NTDMO10 — bandeau « mode présentation » (rend null hors mode). */}
        <PresentationModeBanner />
        {/* NTDMO20 — bandeau « essai expiré », non-bloquant (rend null tant
            que `essai_expire_le` n'est pas renseignée ET dépassée). */}
        <TrialExpiredBanner />
        {/* NTADM22 — bandeau permanent « session support active » : l'utilisateur
            assisté doit toujours savoir qu'un tiers agit dans son espace
            (rend null hors session d'impersonation). */}
        <ImpersonationBanner />
        {/* NTOBS9 — bandeau des fenêtres de maintenance planifiées/en cours
            (rend null tant qu'aucune fenêtre n'est pertinente). */}
        <MaintenanceBanner />
        {/* M61 — Bannière hors-ligne visible sur tous les écrans authentifiés.
            Inerte tant que la connexion est présente (rend null en ligne). */}
        <OfflineBanner />
        {/* VX197 — `id="contenu"` = cible du skip-link ET du focus déplacé
            après chaque navigation SPA (RouteFocus.jsx) ; `tabIndex={-1}`
            rend le conteneur focalisable par script sans l'ajouter à l'ordre
            de tabulation normal. */}
        <main id="contenu" tabIndex={-1} className="layout-content">
          {/* I36 — Barre de progression de navigation : feedback instantané,
              plus d'écran périmé muet. Ancrée en haut de la zone de contenu.
              VX197 — aria-live="polite" : un lecteur d'écran n'avait aucun
              moyen de savoir qu'une page était en cours de chargement. */}
          {navigation.state !== 'idle' && (
            <div className="route-progress" role="progressbar"
                 aria-label="Chargement de la page" aria-busy="true" aria-live="polite">
              <span className="route-progress-bar" />
            </div>
          )}
          {children}
        </main>
        {/* I36 — Barre d'onglets inférieure (mobile uniquement, via CSS).
            VX12 — « Plus » ouvre désormais son PROPRE tiroir compact (grille de
            modules), auto-porté par BottomTabBar : ne pilote plus `drawerOpen`
            (réservé au hamburger du Header → tiroir latéral complet). */}
        <BottomTabBar />
      </div>
      {/* FG350 — Copilote in-app : tiroir conversationnel global (agent FastAPI),
          piloté par la slice `ia`. VX57 — chargé et monté paresseusement, à
          partir de la première ouverture seulement (voir copilotEverOpened
          ci-dessus) ; fallback null pour ne jamais afficher de spinner sur un
          panneau encore fermé le temps du chunk. */}
      {copilotEverOpened && (
        <Suspense fallback={null}>
          <CopilotPanel />
        </Suspense>
      )}
      {/* PEM33 — avec la prise en main, les deux anciennes aides ne s'ouvrent plus ;
          on attend de savoir avant d'ouvrir l'une ou l'autre. */}
      {priseEnMain && (
        <Suspense fallback={null}>
          <AidePosee donnees={priseEnMain} ecran={pathname} />
        </Suspense>
      )}
      {/* FG16 — Guide d'accueil (coachmarks) : monté une fois, ne s'affiche
          qu'à la première visite (drapeau localStorage) et rejouable depuis
          les Paramètres. Rend null le reste du temps. */}
      {priseEnMain === null && <OnboardingCoachmarks />}
      {/* NTDMO14/15 — visites guidées PAR ÉCRAN (money-path : devis, leads,
          factures, chantiers, stock, dashboard), suivies côté serveur —
          distinct du guide global ci-dessus. Rend null hors des écrans
          ciblés / une fois vu. */}
      {priseEnMain === null && <ProductTour />}
      {/* TCH123 — hôte des Tâches (saisie depuis n'importe quel écran) : rien sans `taches_voir`. */}
      {peutTaches && <TachesPresence />}
      {/* NTIDE9/NTIDE37 — ORDRE FONDATEUR 2026-08-04 : les deux boutons
          flottants (« Suggérer une amélioration », « Envoyer un retour »)
          quittent l'écran — leurs modales vivent désormais dans le menu
          PROFIL du Header. Canaux inchangés (idées 1→N vs feedback produit). */}
    </div>
  )
}
