import { useSelector, useDispatch } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'
import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
// VX154 — mot-symbole soleil-éclair de la marque (remplace le <Zap> générique).
import TaqinorMark from '../../ui/TaqinorMark'
import {
  Menu, Search, KeyRound, LogOut, User as UserIcon, Settings, Bot, LayoutGrid,
  SlidersHorizontal, Sun, Moon, Monitor, Megaphone, MonitorSmartphone,
} from 'lucide-react'
// VX185 — imports DIRECTS (jamais le barrel `../../ui`) : Header est statique
// (Layout.jsx → router/index.jsx → main.jsx), donc TOUT ce que le barrel
// touche (dont `datatable` → recharts/pdfjs-dist, dernière ligne du barrel)
// finissait en `<link rel="modulepreload">` sur CHAQUE page, `/login` inclus
// (~350 Ko gzip avant l'écran de connexion, sur le 4G marocain).
import { Avatar, AvatarFallback, initials } from '../../ui/Avatar'
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator,
} from '../../ui/DropdownMenu'
import { logoutUser } from '../../features/auth/store/authSlice'
import { toggleCopilot } from '../../features/ia/store/iaSlice'
import GlobalSearch from './GlobalSearch'
import CompanySwitcher from './CompanySwitcher'
// NTADM26 — bascule d'ENTITÉ active (filtre d'affichage ; rend `null` tant
// que l'utilisateur n'a pas accès à 2 entités ou plus).
import EntiteSwitcher from '../../features/entites/EntiteSwitcher'
import NotificationBell from './NotificationBell'
import { useTachesActives } from '../../features/taches/presence/useTachesActives'
import BackgroundJobsBell from './BackgroundJobsBell'
import SyncStatusBadge from './SyncStatusBadge'
import Breadcrumbs from './Breadcrumbs'
import LanguageSwitcher from './LanguageSwitcher'
// Lot 66 — la place de l'en-tête (champ entier, loupe, compact) : rien ne se recouvre jamais.
import { useEtatEntete } from './placeEntete'
// VX9 — Lanceur d'applications (overlay grille). ODY5 — il n'est PLUS branché
// sur le bouton ⊞ de l'en-tête : ce bouton est devenu LA sortie canonique vers
// le Menu d'accueil. Le lanceur reste un RACCOURCI power-user par-dessus le
// paradigme (déclenché par l'événement window `taqinor:app-launcher`, dont
// ODY28 câble le binding clavier unique) — jamais un substitut à la sortie.
import AppLauncher from './AppLauncher'
// ODY4/ODY5 — app active (identité + sections) et chemin du Menu d'accueil.
import { useActiveApp, HOME_MENU_PATH } from '../../lib/apps/ActiveAppContext'
import { moduleConfigs } from '../../router/moduleRoutes'
import { estAutoriseEntree } from '../../router/moduleGating'
import { titleFor, breadcrumbsFor } from './routes.meta'
import { useLibelleFilCourant } from './libelleFil'
import { ThemeToggle } from '../../design/ThemeToggle'
import { useTheme } from '../../design/theme-context'
import { useT } from '../../i18n'
import { getCurrentTenantTheme, subscribeTenantTheme } from '../../design/tenantTheme'
// QJ-EQUIPE-3 — voir le useEffect plus bas pour le contexte.
import { enregistrerNavigateurEquipe } from '../../lib/appareilEquipe'
// VX46 — « Mes préférences » : panneau ouvert depuis le menu utilisateur.
import PreferencesPanel from '../../pages/preferences/PreferencesPanel'
import { initPreferences } from '../../pages/preferences/prefs'

// SCA24 — marque produit neutre par défaut (build-time), écrasée par le
// `nom_affichage` du TenantTheme de la société quand il est renseigné.
// TCH123 — pastille ✓+ « tâches liées à cette fiche » : chargée à part, et seulement avec `taches_voir`.
const PanneauAide = lazy(() => import('../../features/onboarding/priseEnMain/PanneauAide'))
const AccesReferent = lazy(() => import('../../features/onboarding/priseEnMain/AccesReferent'))
const BoutonTachesIci = lazy(() => import('../../features/taches/presence/BoutonTachesIci'))

const PRODUCT_NAME = import.meta.env.VITE_PRODUCT_NAME || 'ERP'

// I35 — Déclenche la palette de commandes (⌘K) construite par l'autre lane,
// qui écoute cet événement exact. On ne construit PAS la palette ici.
function fireCommandPalette() {
  try {
    window.dispatchEvent(new CustomEvent('taqinor:command-palette'))
  } catch { /* environnement sans window : silencieux */ }
}

const ROUTES_DU_MENU_COMPTE = moduleConfigs.flatMap((c) => c.routes ?? [])

export default function Header({ onMenu, priseEnMain }) {
  // PEM33 — « ? Aide » : rien sans accord (compte portail, interrupteur éteint).
  const [aideOuverte, setAideOuverte] = useState(false)
  const fermerAide = useCallback(() => setAideOuverte(false), [])
  const location = useLocation()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const user = useSelector((state) => state.auth.user)
  const palier = useSelector((state) => state.auth.role)
  const droits = useSelector((state) => state.auth.permissions)
  const nomDeRole = useSelector((state) => state.auth.role_nom)
  // TP-03 — une entrée du menu n'est proposée que si la garde de sa route
  // laisse passer ce compte (même déclaration, même règle, jamais recopiée).
  const ouvre = (chemin) => estAutoriseEntree(
    ROUTES_DU_MENU_COMPTE.find((r) => r.path === chemin), palier || 'normal', droits, nomDeRole,
  )
  // QJ-EQUIPE-3 (14-16/09/2026) — Reda/Meryem ouvraient le vrai lien client
  // depuis leur téléphone pour vérifier un devis, ce qui déclenchait la
  // notification « devis ouvert » comme si c'était le prospect. Désormais
  // tout navigateur connecté à l'ERP s'enregistre lui-même comme appareil
  // équipe côté serveur (registre scopé société + cookie d'identifiant partagé),
  // sans geste manuel — au plus une fois par 24 h, en best-effort.
  useEffect(() => {
    if (user?.id) enregistrerNavigateurEquipe(user)
  },
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : ne se redéclenche QUE si l'id utilisateur change (jamais sur un changement d'identité de l'objet `user` qui laisse le même id) — même convention que VisiteursPage.jsx. (D-ENF22)
  [user?.id])
  const peutTaches = useTachesActives() // F4 revue #15 : permission ET module Tâches actif
  const t = useT()
  // VX181 — le ThemeToggle segmenté disparaît sous md (voir plus bas) ; ces 3
  // options du menu utilisateur restent le SEUL accès au thème sur mobile.
  const { theme, setTheme } = useTheme()
  // SCA24 — thème de société (logo/nom) posé par Layout ; Header s'abonne
  // sans refetch (pub/sub en mémoire, cf. design/tenantTheme.js). Repli neutre
  // (PRODUCT_NAME, pas de logo) tant qu'aucun thème n'est chargé/renseigné.
  const [tenantTheme, setTenantThemeState] = useState(getCurrentTenantTheme)
  useEffect(() => subscribeTenantTheme(setTenantThemeState), [])
  const brandName = tenantTheme.nomAffichage || PRODUCT_NAME
  const brandLogoUrl = tenantTheme.logoUrl

  // VX46 — applique la préférence de réduction de mouvement déjà stockée, une
  // fois par montage de la coquille (Header est présent sur tout écran
  // authentifié — thème/densité ont leur propre init via <ThemeProvider>).
  useEffect(() => { initPreferences() }, [])
  const [prefsOpen, setPrefsOpen] = useState(false)

  // N93 — titre de page traduit via t() ; FR reste le repli (titleFor accepte
  // le traducteur et retombe sur le libellé FR pour tout titre non couvert).
  const title = titleFor(location.pathname, t) || brandName
  const username = user?.username ?? 'Utilisateur'
  // ODY4/ODY5 — app active : identité affichée à gauche (pastille) et 1er
  // segment du fil d'Ariane. `null` hors immersion ⇒ en-tête neutre inchangé.
  const activeApp = useActiveApp()
  // T4-X1-016 — l'objet que l'écran courant édite (« Réviser » → DEV-…), s'il le nomme.
  const libelleFil = useLibelleFilCourant()
  // Lot 66 — état publié sur `.header[data-entete]`, appliqué par deploy/02-coquille.css (bureau seulement).
  const refEntete = useRef(null)
  const etatEntete = useEtatEntete(refEntete, `${location.pathname}|${title}|${libelleFil || ''}`)

  // Le raccourci clavier global ⌘K / Ctrl+K est capté dans GlobalSearch (monté
  // juste à côté) ; ici on fournit le déclencheur VISIBLE de la palette.

  const handleLogout = async () => {
    await dispatch(logoutUser())
    navigate('/login')
  }

  return (
    <header ref={refEntete} className="header" data-entete={etatEntete || undefined}>
      <div className="header-left">
        {/* Hamburger : visible uniquement ≤ 768 px (CSS) */}
        <button type="button" className="header-menu-btn" onClick={onMenu}
                aria-label="Ouvrir le menu">
          <Menu size={22} aria-hidden="true" />
        </button>
        {/* I136 — repère de marque cliquable. ODY5 — il ramène désormais au
            MENU D'ACCUEIL (`/apps`) et non plus à `/dashboard` : dans le
            paradigme ERP-Apps, « accueil » = mes apps, et le tableau de bord
            n'est qu'une app parmi elles (sa route reste valide et sa tuile
            existe dans la grille).
            SCA24 — si la société a un logo white-label (TenantTheme), il
            remplace la pastille ; sinon repli neutre (icône éclair). */}
        <button type="button" className="header-brand" onClick={() => navigate(HOME_MENU_PATH)}
                aria-label={`Accueil — ${brandName}`} title="Accueil">
          {brandLogoUrl ? (
            <img src={brandLogoUrl} alt={brandName} className="header-brand-logo" />
          ) : (
            <span className="header-brand-bolt" aria-hidden="true">
              <TaqinorMark size={18} />
            </span>
          )}
        </button>
        {/* ODY5 — pastille d'app : l'utilisateur sait TOUJOURS dans quelle app
            il se trouve (icône + nom + liseré accent VX8). Cliquable = menu
            rapide des sections de CETTE app (jamais des autres). */}
        {activeApp && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="header-app-pill"
                style={activeApp.accent
                  ? { '--module-accent': `var(--module-accent-${activeApp.accent})` }
                  : undefined}
                aria-label={`Application ${activeApp.label} — ouvrir le menu de ses sections`}
                title={activeApp.label}
              >
                <span className="header-app-pill-icon" aria-hidden="true">{activeApp.icon}</span>
                <span className="header-app-pill-name">{activeApp.label}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="header-app-menu">
              <DropdownMenuLabel>{activeApp.label}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {activeApp.items.map((item) => (
                <DropdownMenuItem key={item.to} onSelect={() => navigate(item.to)}>
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <div className="header-heading">
          {/* ODY5 — en immersion, le 1er segment est l'APP et pointe vers son
              cockpit (VX11) ; le fil reste une hiérarchie app › section › fiche. */}
          <Breadcrumbs pathname={location.pathname} app={activeApp} title={title}
                       crumbs={libelleFil
                         ? breadcrumbsFor(location.pathname, activeApp)
                           .map((c) => (c.current ? { ...c, label: libelleFil } : c))
                         : undefined} />
          {/* Titre de page en élément non-heading : évite la collision de rôle
              `heading` avec le <h2> de chaque page (les tests e2e ciblent le
              titre de page par getByRole('heading')). La classe .header-title
              reste le point d'ancrage des assertions e2e/mobile. */}
          <div className="header-title">{title}</div>
        </div>
      </div>

      <div className="header-right">
        {/* VX2 — les 8 contrôles de l'en-tête regroupés en 3 grappes visuelles
            (wrappers CSS uniquement, aucun changement de comportement) :
            Recherche · Communication · Préférences + compte. */}
        <div className="header-cluster header-cluster-search">
          <GlobalSearch />
          {/* Déclencheur ⌘K — visible quand la barre de recherche est masquée
              (mobile) et toujours utilisable comme raccourci palette. */}
          <button type="button" className="header-cmdk" onClick={fireCommandPalette}
                  aria-label="Recherche et commandes ⌘K" title="Recherche et commandes ⌘K">
            <Search size={16} aria-hidden="true" />
            <kbd className="header-cmdk-kbd">⌘K</kbd>
          </button>
          {/* ODY5 — LA SORTIE CANONIQUE du mode immersion : le bouton ⊞ ramène
              au Menu d'accueil (`/apps`). C'est cette sortie que teste la gate
              e2e du paradigme (ODY31) et celle qui restaure le focus (ODY32) —
              une seule sortie, jamais deux comportements concurrents. Le
              lanceur overlay VX9 (monté juste après, à l'écoute de
              `taqinor:app-launcher`) reste un RACCOURCI power-user par-dessus,
              dont ODY28 câble le binding clavier unique. */}
          <button type="button" className="nb-btn" onClick={() => navigate(HOME_MENU_PATH)}
                  aria-label="Toutes les apps" title="Toutes les apps">
            <LayoutGrid size={18} aria-hidden="true" />
          </button>
          <AppLauncher />
        </div>

        <div className="header-cluster header-cluster-comm">
          {/* PEM42 — l'entrée du référent ; rien s'il n'accompagne personne. */}
          <Suspense fallback={null}><AccesReferent /></Suspense>
          {priseEnMain && (
            <button type="button" aria-expanded={aideOuverte} data-aide-bouton onClick={() => setAideOuverte((v) => !v)}
              className="min-h-11 min-w-11 cursor-pointer whitespace-nowrap rounded-xl border-0 bg-[#f5f4f0] px-3.5 text-sm font-semibold text-[#0c1335] aria-expanded:bg-[#0c1335] aria-expanded:text-white dark:bg-[#1a2350] dark:text-white">
              ?{' '}<span className="header-aide-mot">Aide</span>
            </button>
          )}
          {priseEnMain && aideOuverte && createPortal(
            <Suspense fallback={null}>
              <PanneauAide donnees={priseEnMain} ecran={location.pathname} onFermer={fermerAide} />
            </Suspense>, document.body,
          )}
          {/* FG350 — bascule du tiroir Copilote (agent FastAPI) accessible
              partout dans l'app shell. */}
          <button
            type="button"
            className="nb-btn"
            aria-label="Ouvrir le Copilote"
            title="Copilote"
            data-testid="copilot-toggle"
            onClick={() => dispatch(toggleCopilot())}
          >
            <Bot size={19} aria-hidden="true" />
          </button>
          {/* TCH123 — ✓+ : tâches liées à la fiche affichée (rien sans `taches_voir`). */}
          {peutTaches && (
            <Suspense fallback={null}>
              <BoutonTachesIci />
            </Suspense>
          )}
          {/* NTMOB3 — statut de synchro de l'outbox terrain, visible partout
              (masqué quand tout est synchronisé et le réseau présent). */}
          <SyncStatusBadge />
          {/* WIR137 — progression des jobs de fond (exports lourds/imports). */}
          <BackgroundJobsBell />
          <NotificationBell />
        </div>

        <div className="header-user header-cluster header-cluster-account">
          {/* XPLT19 — sélecteur de société active (multi-sociétés uniquement). */}
          <CompanySwitcher />
          {/* NTADM26 — bascule d'entité affichée (2 entités accessibles ou
              plus). Filtre de confort : ne change AUCUN droit. */}
          <EntiteSwitcher />
          {/* N93 — sélecteur de langue d'interface (FR / EN / العربية). */}
          <LanguageSwitcher />
          {/* VX181 — `.header-right` débordait à 320-375px (9 cibles
              interactives, dont ce sélecteur segmenté jamais masqué) : masqué
              sous md, ses 3 options rejoignent le menu utilisateur ci-dessous
              (checkbox items) pour rester accessibles sur mobile. */}
          <ThemeToggle className="hidden md:flex" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              {/* Le nom lu COMMENCE par ce qui est écrit sur le bouton (initiales, puis nom) : axe-core 4.14
                  compare par mots entiers (label-content-name-mismatch). L'espace en tête du nom sépare les deux
                  textes pour le lecteur ; il n'est pas rendu (début de ligne). */}
              <button type="button" className="header-usermenu-trigger"
                      aria-label={`${initials(username) || 'U'} ${username} — Menu utilisateur`}>
                <Avatar className="header-user-avatar-rt">
                  <AvatarFallback className="text-primary-foreground">{initials(username) || 'U'}</AvatarFallback>
                </Avatar>
                <span className="header-user-name">{` ${username}`}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="header-usermenu">
              <DropdownMenuLabel>{username}</DropdownMenuLabel>
              {user?.email && <div className="header-usermenu-email">{user.email}</div>}
              <DropdownMenuSeparator />
              {/* VX181 — thème accessible même sous md, où le ThemeToggle du
                  header est masqué (débordement 320-375px, `.header-right`
                  n'a aucune garde de largeur). */}
              <DropdownMenuLabel className="md:hidden">Thème</DropdownMenuLabel>
              <DropdownMenuCheckboxItem className="md:hidden" checked={theme === 'light'}
                                         onSelect={() => setTheme('light')}>
                <Sun aria-hidden="true" /> Clair
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem className="md:hidden" checked={theme === 'system'}
                                         onSelect={() => setTheme('system')}>
                <Monitor aria-hidden="true" /> Système
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem className="md:hidden" checked={theme === 'dark'}
                                         onSelect={() => setTheme('dark')}>
                <Moon aria-hidden="true" /> Sombre
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator className="md:hidden" />
              {/* TP-01 — « Mon compte » : ouvert à tout compte connecté. */}
              <DropdownMenuItem onSelect={() => navigate('/mon-compte')}>
                <UserIcon aria-hidden="true" /> Mon compte
              </DropdownMenuItem>
              {/* VX46 — « Mes préférences » : thème/densité/atterrissage/mouvement. */}
              <DropdownMenuItem onSelect={() => setPrefsOpen(true)}>
                <SlidersHorizontal aria-hidden="true" /> Mes préférences
              </DropdownMenuItem>
              {/* TR-19 — la page s'ouvre à tout compte connecté. */}
              <DropdownMenuItem onSelect={() => navigate('/mot-de-passe')}>
                <KeyRound aria-hidden="true" /> Changer mon mot de passe
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/mes-appareils')}>
                <MonitorSmartphone aria-hidden="true" /> Mes appareils
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/annonces')}>
                <Megaphone aria-hidden="true" /> Annonces
              </DropdownMenuItem>
              {ouvre('/parametres') && (
                <DropdownMenuItem onSelect={() => navigate('/parametres')}>
                  <Settings aria-hidden="true" /> Paramètres
                </DropdownMenuItem>
              )}
              {ouvre('/admin/users') && (
                <DropdownMenuItem onSelect={() => navigate('/admin/users')}>
                  <UserIcon aria-hidden="true" /> Utilisateurs
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={handleLogout}>
                <LogOut aria-hidden="true" /> Déconnexion
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <PreferencesPanel open={prefsOpen} onOpenChange={setPrefsOpen} />
        </div>
      </div>
    </header>
  )
}
