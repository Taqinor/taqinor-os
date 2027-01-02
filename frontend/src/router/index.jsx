import { createBrowserRouter, redirect, useLocation, useLoaderData } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { store } from '../store'
import { fetchMe, ouvrirDepuisProfilGarde } from '../features/auth/store/authSlice'
import { abonnerEtatReseau } from '../lib/sondeReseau'
import Layout from '../components/layout/Layout'
// Providers UX dépendant du contexte routeur (useNavigate) → montés DANS le
// router, au chokepoint commun des écrans authentifiés (WithLayout).
import { CommandPalette } from '../providers/CommandPalette'
import { ShortcutsProvider } from '../providers/ShortcutsProvider'
// NTUX10 — hôte du quick-create universel (⌘K → « Créer… »), même chokepoint
// que CommandPalette ci-dessus (indépendant de son cycle de vie).
import TachesPresence from '../features/taches/presence/TachesPresence'
import QuickCreateModalHost from '../features/uxviews/quickcreate/QuickCreateModalHost'
// O65 — Repli « skeleton-first » pendant le chargement lazy d'un bundle de page.
import RouteFallback from '../components/RouteFallback'
// L880 — Error-boundary de route globale : écran FR de récupération au lieu
// d'une application blanche sur une erreur de rendu non capturée.
import RouteErrorBoundary from '../components/RouteErrorBoundary'
import HorsLigneDemarrage from './HorsLigneDemarrage'
// UX1 — Registre de modules : chaque module « coquille » (Compta, Paie, RH,
// Flotte, QHSE, Contrats, Projet, GED, KB, Litiges…) enregistre ses routes via
// un fichier `features/<module>/module.config.jsx`, sans toucher ce fichier.
// NTADM26 — entité affichée (filtre de confort) : entre dans la clé de
// remontage de l'écran pour que la bascule filtre les listes sans reload.
import { useEntiteActive } from '../lib/entiteActive'
import { buildModuleRoutes } from './moduleRoutes'
// ODX6 — source unique des modules désactivés (état /auth/me/ → store).
import { isModuleDisabled, estAutoriseEntree, REPLI_ROLES } from './moduleGating'
import { LECTURE_RECEPTION } from '../features/installations/gardesLecture'
// ODY3 — résolution de l'atterrissage (préférence VX46 → dernier module VX11 →
// mono-app → Menu d'accueil `/apps`), partagée avec Login.jsx.
import { resolveLandingFromAuth } from '../lib/apps/landing'
// NTPRT8/20/27 — portée d'un compte PORTAIL externe (source unique, pure).
import {
  PORTEE_CLIENT, PORTEE_FOURNISSEUR, PORTEE_PARTENAIRE,
  peutEntrerDansPortail, portalHomePath, cheminMotDePassePortail,
} from '../features/portail/portalScope'

// ── Pages lazy ────────────────────────────────────────────────────────────────
const Landing = lazy(() => import('../pages/Landing'))
const Login = lazy(() => import('../pages/Login'))
// PACT116 — inscription d'une nouvelle societe (onboarding SaaS). Le backend
// `POST /auth/register-company/` existait deja ; il n'avait AUCUNE porte.
const RegisterCompany = lazy(() => import('../pages/RegisterCompany'))
const MotDePasseOublie = lazy(() => import('../features/auth/MotDePasseOublie'))
const NouveauMotDePasse = lazy(() => import('../features/auth/NouveauMotDePasse'))
const Dashboard = lazy(() => import('../pages/Dashboard').then(m => ({ default: m.Component })))
// NTDMO26 — assistant first-run « société réelle » (voir la route ci-dessous).
const DemarrageWizard = lazy(() => import('../pages/onboarding/DemarrageWizard'))
// ODY2 — Menu d'accueil plein écran (`/apps`) : la porte d'entrée du paradigme
// « j'ouvre → MES apps ». Grille des apps installées ∩ autorisées (ODY1).
const HomeMenu = lazy(() => import('../pages/home/HomeMenu'))
// ODY8 — écran « App non activée » (module OFF pour la société), à la place du
// renvoi muet vers /dashboard.
const AppNotInstalled = lazy(() => import('../pages/home/AppNotInstalled'))
const ToitureDesign = lazy(() => import('../pages/ventes/ToitureDesign'))
const RoofViewerPage = lazy(() => import('../pages/ventes/RoofViewerPage'))
// ACAL866 (a) — `/ventes/devis/:id` : la fiche d'UN devis (D-ACAL-247) — écran de détail (lot 24).
const FicheDevisParId = lazy(() => import('../features/ventes/FicheDevisParId'))
// ACHT1380 — vue tablette « Réception avec le client » (ouverte depuis l'onglet Jalons).
const ReceptionChantier = lazy(() => import('../features/installations/reception/ReceptionChantier'))
const AgentChat = lazy(() => import('../pages/ia/AgentChat'))
const OcrUpload = lazy(() => import('../pages/ia/OcrUpload'))
// XPLT10 — kiosque TV public des dashboards partagés (sans layout ERP).
const DashboardsTvPage = lazy(() => import('../pages/reporting/DashboardsTvPage'))
const AgentActions = lazy(() => import('../pages/ia/AgentActions'))
// Vitrine interne du système UI (refonte, P68) — référence vivante des primitifs.
const UIShowcase = lazy(() => import('../pages/ui/UIShowcase'))
// XSAL17 — page publique de réservation de visite (placeholder {lien_rdv}).
const PublicBookingPage = lazy(() => import('../pages/crm/PublicBookingPage'))
// AFAC26 — page publique « Payer » (lien de paiement tokenisé, sans login ni layout ERP).
const PagePaiementPublic = lazy(() => import('../pages/ventes/factureList/PagePaiementPublic'))
// Acte du dossier contractuel reçu par WhatsApp : le client le lit et le signe (sans login ni layout ERP).
const ActePublicPage = lazy(() => import('../pages/installations/contrats/ActePublicPage'))
// ASTK219 — kiosque de quai public (check-in chauffeur par code, sans login).
const KiosqueQuaiPage = lazy(() => import('../pages/stock/KiosqueQuaiPage'))
// ASTK223 — solde public du dépositaire 3PL (sans login).
const DepotTiersSoldePage = lazy(() => import('../pages/stock/DepotTiersSoldePage'))
// ASTK228 — portail fournisseur par lien (documents, confirmation BCF, créneaux).
const PortailFournisseurLienPage = lazy(() => import('../pages/stock/PortailFournisseurLienPage'))
// NTCRM18 — page publique de la salle de vente digitale (sans login).
const PublicSalleVentePage = lazy(() => import('../pages/crm/salle-vente/PublicSalleVentePage'))
// XGED1/XGED2 — cérémonie de signature électronique publique (sans login).
const PublicSignaturePage = lazy(() => import('../pages/ged/PublicSignaturePage'))
// XGED7 — dépôt public de fichier (upload-request, sans login).
const PublicDepotPage = lazy(() => import('../pages/ged/PublicDepotPage'))
// ASEC77 — ouverture publique d'un partage GED (mot de passe, sans login).
const PublicPartagePage = lazy(() => import('../pages/ged/PublicPartagePage'))
// XSAV19 — page publique « Signaler un problème » via QR équipement.
const EquipementSignalerPage = lazy(() => import('../pages/sav/EquipementSignalerPage'))
// XSAV10/FG86 — page publique de suivi client d'un ticket SAV + CSAT.
const TicketSuiviPage = lazy(() => import('../pages/sav/TicketSuiviPage'))
// WIR264 — pages publiques d'intervention (suivi « en route » ZFSM/XFSM7 et
// compte-rendu signé ZFSM2), chacune sur son propre jeton.
const InterventionSuiviPublicPage = lazy(() => import('../pages/installations/InterventionSuiviPublicPage'))
const InterventionRapportPublicPage = lazy(() => import('../pages/installations/InterventionRapportPublicPage'))
// AVIS150 — pré-visite à distance : le client envoie ses photos (sans login).
const PreVisitePublicPage = lazy(() => import('../pages/visites/PreVisitePublicPage'))
const DocumentsPage = lazy(() => import('../pages/ged/DocumentsPage'))
// VX78 — Écran 404 déjà construit (ui/NotFound.jsx), jusqu'ici jamais importé
// par le routeur : le catch-all rebondissait en silence vers /dashboard.
const NotFound = lazy(() => import('../ui/NotFound'))
// VX131(c) — jumeau 403 de NotFound : un refus de rôle/permission rebondissait
// en silence vers /dashboard (aucun écran dédié, aucune explication).
const AccesRefuse = lazy(() => import('../features/auth/AccesRefuse'))
const MesDroits = lazy(() => import('../pages/admin/MesDroits'))
// VX247(d) — glossaire métier statique (les HelpTip VX47 y pointent).
const LexiquePage = lazy(() => import('../pages/aide/LexiquePage'))
// WIR177 — écran DESTINATAIRE des annonces internes (XKB5/XKB6). Atteint
// depuis les notifications « annonce publiée » et « relance de lecture », dont
// le lien porte désormais `/annonces?annonce=<pk>`.
// D-PP-18 — « Mes appareils », depuis le menu du compte et l'alerte de connexion.
const MesAppareilsPage = lazy(() => import('../features/auth/MesAppareilsPage'))
const NotificationsPage = lazy(() => import('../features/notifications/NotificationsPage'))
const AnnoncesPage = lazy(() => import('../features/notifications/AnnoncesPage'))
const MonCompte = lazy(() => import('../pages/parametres/MonCompte'))
// NTPRT8 — shell + écrans du PORTAIL CLIENT authentifié (hors shell ERP).
const PortalClientLayout = lazy(() => import('../features/portail/client/PortalClientLayout'))
const DossierClientPage = lazy(() => import('../features/portail/dossier/DossierClientPage'))
const PortailClientAccueil = lazy(() => import('../features/portail/client/PortailClientAccueil'))
const PortailClientDevis = lazy(() => import('../features/portail/client/PortailClientDevis'))
const PortailClientFactures = lazy(() => import('../features/portail/client/PortailClientFactures'))
const PortailClientLivraisons = lazy(() => import('../features/portail/client/PortailClientLivraisons'))
// NTPRT14 — « Mes chantiers » : timeline (jalons portail) + galerie photos.
const PortailClientChantiers = lazy(() => import('../features/portail/client/PortailClientChantiers'))
// ADOC135 — « Mes documents » (version en vigueur, téléchargement, dépôt).
const PortailClientDocuments = lazy(() => import('../features/portail/client/PortailClientDocuments'))
// ADOC136 — « Mes demandes SAV » (liste, création, fil client).
const PortailClientSav = lazy(() => import('../features/portail/client/PortailClientSav'))
// ADOC138 — « Mon équipe » (membres, invitations).
const PortailClientEquipe = lazy(() => import('../features/portail/client/PortailClientEquipe'))
// ADOC139 — « Mes contrats » de maintenance.
const PortailClientContrats = lazy(() => import('../features/portail/client/PortailClientContrats'))
// ADOC140 — « Ma consommation » (série de production, alertes ouvertes).
const PortailClientConsommation = lazy(() => import('../features/portail/client/PortailClientConsommation'))
// ADOC141 — « Mes données » : export zip (la recherche vit dans le shell).
const PortailClientMesDonnees = lazy(() => import('../features/portail/client/PortailClientMesDonnees'))
// AUD139 — changement OBLIGATOIRE du mot de passe temporaire (portail client).
// ADOC119 — écran COMMUN aux trois portées (fichier client = ré-export).
const PortailMotDePasse = lazy(() => import('../features/portail/PortailMotDePasse'))
const PortailClientMotDePasse = lazy(() => import('../features/portail/client/PortailClientMotDePasse'))
// ADOC117 — page PUBLIQUE d'acceptation d'une invitation (hors layout).
const PortailInvitationAccepter = lazy(() => import('../features/portail/PortailInvitationAccepter'))
// NTPRT20 — shell + tableau de bord du PORTAIL FOURNISSEUR.
const PortalFournisseurLayout = lazy(() => import('../features/portail/fournisseur/PortalFournisseurLayout'))
const PortailFournisseurAccueil = lazy(() => import('../features/portail/fournisseur/PortailFournisseurAccueil'))
// NTPRT21 — « Mes bons de commande » du portail fournisseur (liste + accusé).
const PortailFournisseurBcf = lazy(() => import('../features/portail/fournisseur/PortailFournisseurBcf'))
// NTPRT27 — shell + tableau de bord du PORTAIL PARTENAIRE.
const PortalPartenaireLayout = lazy(() => import('../features/portail/partenaire/PortalPartenaireLayout'))
const PortailPartenaireAccueil = lazy(() => import('../features/portail/partenaire/PortailPartenaireAccueil'))
// NTPRT28 — deal registration : enregistrer une affaire + suivi des soumissions.
const PortailPartenaireLeads = lazy(() => import('../features/portail/partenaire/PortailPartenaireLeads'))
// NTPRT30 — relevé de commissions du partenaire (écran + export PDF).
const PortailPartenaireCommissions = lazy(() => import('../features/portail/partenaire/PortailPartenaireCommissions'))

// ── Auth loader ────────────────────────────────────────────────────────────────
// Verifie la session via le cookie httpOnly — aucun token cote client.
//
// I37 (bug « C7 ») — Robustesse du tout premier chargement à froid sur desktop :
// au démarrage l'app pouvait nécessiter un 2e chargement. La cause : plusieurs
// loaders de routes (et le double-montage StrictMode en dev) déclenchaient
// CHACUN un `fetchMe()` concurrent au lieu de PARTAGER l'amorçage de session.
// On dédoublonne désormais via une UNIQUE promesse d'amorçage : le premier
// loader lance `fetchMe`, les suivants attendent le MÊME résultat. La première
// vue authentifiée n'est rendue qu'une fois la session résolue — un seul
// chargement suffit.
let bootstrapPromise = null

// ADEP19 — état « hors ligne » : `fetchMe` a échoué SANS refus d'authentification
// (aucune réponse, 5xx). Seul un 401/403 vaut « pas de session » (→ /login). Les
// loaders renvoient alors ETAT_HORS_LIGNE (donnée de loader) et l'écran
// HorsLigneDemarrage est rendu à la place de la route, URL inchangée.
// J3 — un serveur LENT n'est pas « hors ligne » : délai du client dépassé (ou 5xx) alors que le
// navigateur est en ligne ⇒ `lent` (« Le serveur met du temps à répondre », nouvel essai seul).
// Hors ligne = navigateur hors ligne, ou requête qui n'a joint personne.
const ETAT_HORS_LIGNE = { horsLigne: true }
const ETAT_SERVEUR_LENT = { horsLigne: true, lent: true }
const estHorsLigne = (x) => x?.horsLigne === true
const navigateurEnLigne = () => typeof navigator === 'undefined' || navigator.onLine !== false

const ensureSession = async () => {
  const state = store.getState().auth
  if (state.isAuthenticated) return true
  // Une amorce est déjà en cours (autre loader / double-montage) → on attend la
  // même, sans relancer un second appel réseau.
  if (!bootstrapPromise) {
    bootstrapPromise = store
      .dispatch(fetchMe())
      .then((result) => {
        if (fetchMe.fulfilled.match(result)) return true
        const status = result.payload?.status
        if (status === 401 || status === 403) return false
        const lent = (result.payload?.expire === true || status >= 500) && navigateurEnLigne()
        if (lent) return ETAT_SERVEUR_LENT
        // AVIS340 — échec RÉSEAU (aucune réponse) et session connue sur l'appareil : l'appli s'ouvre avec
        // le profil gardé ; l'écran « Hors ligne » ne reste que pour un appareil sans session connue.
        return status === null && store.dispatch(ouvrirDepuisProfilGarde()) ? true : ETAT_HORS_LIGNE
      })
      .finally(() => { bootstrapPromise = null })
  }
  return bootstrapPromise
}

// AVIS340 — au retour du réseau, une appli ouverte avec le profil gardé relit le profil pour de bon.
// Rend vrai si la session est refusée (401/403) : les loaders rejoués renvoient alors vers /login.
// Une seule relecture à la fois (`online` et la sonde peuvent arriver ensemble).
let relectureProfil = null
const relireProfilGarde = () => {
  if (!store.getState().auth.depuisProfilGarde) return Promise.resolve(false)
  relectureProfil ??= store.dispatch(fetchMe())
    .then((result) => !fetchMe.fulfilled.match(result) && [401, 403].includes(result.payload?.status))
    .finally(() => { relectureProfil = null })
  return relectureProfil
}

// VX65 — Lien profond survivant à une reconnexion : si la session a expiré,
// on capture l'URL d'origine (`?next=`) avant de rediriger vers /login, pour
// que Login.jsx puisse y revenir après une connexion réussie (au lieu de
// toujours retomber sur /dashboard). Le loader reçoit le `Request` de
// react-router — on lit son URL, pas `window.location` (SSR-safe/testable).
const buildLoginRedirect = (request) => {
  const url = new URL(request.url)
  const next = url.pathname + url.search + url.hash
  if (next && next !== '/') {
    return redirect(`/login?next=${encodeURIComponent(next)}`)
  }
  return redirect('/login')
}

// ── NTPRT8/20/27 — Frontière PORTAIL externe ⟷ ERP interne ────────────────────
//
// La garde qui FAIT AUTORITÉ est le backend (NTPRT5 : un compte `portee !=
// interne` reçoit 403 sur toute route interne). Ces loaders ne font qu'éviter à
// un client/fournisseur/partenaire d'atterrir sur une coquille ERP vide.
//
// `ensurePortalScope` garantit que la PORTÉE est connue avant de décider : au
// retour de `/token/`, le store ne porte que `{ username }` (le login ne
// rappelle pas /auth/me/), donc `user.portee` est encore `undefined` — décider
// sur cette valeur laisserait passer un compte portail vers /dashboard le temps
// d'un écran. On force alors UN `fetchMe()` (une seule fois : ensuite `portee`
// est défini, y compris à `interne`).
const ensurePortalScope = async () => {
  const ok = await ensureSession()
  if (estHorsLigne(ok)) return ok
  if (!ok) return null
  let user = store.getState().auth.user
  if (!user || user.portee === undefined) {
    await store.dispatch(fetchMe())
    user = store.getState().auth.user
  }
  return user || null
}

// Renvoie une redirection vers le shell portail si `user` est un compte
// externe, sinon `null` (compte interne — parcours inchangé).
const redirectSiPortail = (user) => {
  const home = portalHomePath(user)
  return home ? redirect(home) : null
}

// APFS102 — un compte INTERNE au mot de passe à changer (réinitialisé ou
// expiré) est amené sur `/mot-de-passe` avant toute coquille ERP (le serveur
// refuse le reste, APFS3).
const CHEMIN_MOT_DE_PASSE_INTERNE = '/mot-de-passe'
const redirectSiMotDePasseInterne = (user, request) => (
  user.must_change_password
    && new URL(request.url).pathname !== CHEMIN_MOT_DE_PASSE_INTERNE
    ? redirect(CHEMIN_MOT_DE_PASSE_INTERNE) : null
)

const authLoader = async ({ request }) => {
  const user = await ensurePortalScope()
  if (estHorsLigne(user)) return user
  if (!user) return buildLoginRedirect(request)
  return redirectSiPortail(user) || redirectSiMotDePasseInterne(user, request)
}

// Garde des routes `/portail/<scope>` : session valide + portée EXACTE.
// Un interne y est renvoyé sur /dashboard ; un compte portail d'une AUTRE
// portée (fournisseur sur l'espace client) est renvoyé sur SON portail —
// jamais toléré « parce qu'il est portail ».
// AUD139/ADOC119 — écran de rotation FORCÉE du mot de passe temporaire, par
// portée : chemin lu de `cheminMotDePassePortail` (portalScope.js, source
// unique), les trois routes sont déclarées plus bas.
const portalLoader = (portee) => async ({ request }) => {
  const user = await ensurePortalScope()
  if (estHorsLigne(user)) return user
  if (!user) return buildLoginRedirect(request)
  if (!peutEntrerDansPortail(user, portee)) {
    return redirectSiPortail(user) || redirect('/dashboard')
  }
  // AUD139 — le serveur refuse toute route portail (403
  // `mot_de_passe_a_changer`) tant que le mot de passe temporaire n'est pas
  // remplacé : on amène le client au formulaire au lieu d'un écran mort.
  const versMotDePasse = cheminMotDePassePortail(portee)
  if (versMotDePasse && user.must_change_password
      && new URL(request.url).pathname !== versMotDePasse) {
    return redirect(versMotDePasse)
  }
  return null
}

// ERR27 — Garde de rôle/permission sur les routes d'administration. Reflète
// EXACTEMENT le gating du menu (Sidebar.jsx) : une route n'est accessible que si
// le rôle (menu_tier) figure dans `roles` ET — si une permission est exigée —
// qu'elle est présente dans les permissions de l'utilisateur.
// VX131(c) — un refus rebondissait en SILENCE vers `/dashboard` (aucun écran
// dédié, aucune explication) : redirige désormais vers `/403` (features/auth/AccesRefuse.jsx), qui nomme le droit.
// WIR171 — `permRepliPalier` (3e argument, transmis par `buildModuleRoutes`
// depuis la route du module.config) sélectionne la sémantique serveur :
// `HasPermissionOrLegacy` (permission seule pour un rôle fin, repli palier
// responsable/admin pour un compte légacy) au lieu du ET strict par défaut.
// La règle elle-même vit dans `moduleGating.estAutoriseEntree` — source
// UNIQUE partagée avec la Sidebar, la BottomTabBar et le lanceur d'apps.
// T4-X8-016 — `permModule` (4e argument) : même sémantique que `LectureDuModule`.
const roleLoader = (roles, perm, permRepliPalier, permModule) => async ({ request }) => {
  const user = await ensurePortalScope()
  if (estHorsLigne(user)) return user
  if (!user) return buildLoginRedirect(request)
  // NTPRT8 — un compte portail externe ne franchit jamais une route interne,
  // même gardée par rôle : il rejoint son propre shell.
  const versPortail = redirectSiPortail(user)
  if (versPortail) return versPortail
  const versMotDePasse = redirectSiMotDePasseInterne(user, request) // APFS102
  if (versMotDePasse) return versMotDePasse
  const { role, permissions, role_nom: roleNom } = store.getState().auth
  const tier = role || 'normal'
  const allowed = estAutoriseEntree({ roles, perm, permRepliPalier, permModule }, tier, permissions, roleNom)
  const droit = perm || (permModule && `${permModule}_voir`)
  const reserve = roles?.length > 0 && !roles.includes('normal') && !roles.includes('responsable')
  if (allowed) return null
  const refus = new URLSearchParams(droit ? { droit } : reserve ? { niveau: 'admin' } : {})
  refus.set('page', new URL(request.url).pathname)
  return redirect(`/403?${refus}`)
}

// ODY3 — Garde de l'ENTRÉE `/`. Jusqu'ici `/` rendait Login SANS aucun loader :
// un utilisateur DÉJÀ connecté qui ouvre la racine (favori, PWA, retour
// d'onglet) revoyait l'écran de connexion. Il atterrit désormais sur SES apps
// (ou l'app d'atterrissage préférée VX46 / l'unique app en mono-app, cf.
// `lib/apps/landing.js`). Un visiteur ANONYME voit toujours le Login, ici même,
// sans redirection vers /login — comportement inchangé, et c'est pourquoi cette
// garde ne réutilise pas `authLoader` (qui redirigerait).
const rootLoader = async () => {
  const user = await ensurePortalScope()
  if (estHorsLigne(user)) return user
  if (!user) return null // anonyme : Login rendu sur `/`, comme avant
  // Un compte PORTAIL externe ne voit jamais la coquille interne.
  const versPortail = redirectSiPortail(user)
  if (versPortail) return versPortail
  return redirect(resolveLandingFromAuth(store.getState().auth))
}

// ODX6 — Garde de MODULE. Enveloppe un loader de base (auth ou rôle) : une fois
// la session/le rôle validés (le loader de base a renvoyé `null`), on décide du
// sort d'une route dont le module `key` est désactivé pour la société.
// Défaut (aucun toggle → liste vide) ⇒ le module n'est jamais désactivé, donc
// comportement byte-identique. La liste vient du store, alimentée par /auth/me/
// (déjà résolue par `ensureSession`).
//
// ODY8 — ce refus renvoyait EN SILENCE vers `/dashboard` : l'utilisateur
// changeait d'écran sans savoir pourquoi ni comment obtenir l'app. Il atterrit
// désormais sur l'écran dédié `/app-non-activee` (pages/home/AppNotInstalled),
// qui NOMME l'app et donne la marche à suivre selon le rôle. Cette fonction est
// l'UNIQUE implémentation du refus ; ses deux points d'appel (les routes du
// registre, injectées dans `buildModuleRoutes`, et les routes déclarées
// directement ici) en héritent automatiquement.
//
// L'ORDRE compte : `base(args)` s'exécute d'ABORD, donc un refus de RÔLE
// (roleLoader → `/403`, VX131) l'emporte et l'utilisateur n'apprend même pas si
// l'app est installée — aucune donnée révélée.
const moduleLoader = (key, base) => async (args) => {
  const result = await base(args)
  // Le loader de base a redirigé (login / rôle insuffisant) → on respecte.
  if (result) return result
  const disabled = store.getState().auth.modulesDesactives || []
  if (isModuleDisabled(disabled, key)) {
    return redirect(`/app-non-activee?app=${encodeURIComponent(key)}`)
  }
  return null
}

const relireAuRetourDuReseau = (enLigne = true) => {
  if (enLigne) relireProfilGarde().then((refusee) => { if (refusee) router.revalidate() })
}
if (typeof window !== 'undefined') window.addEventListener('online', () => relireAuRetourDuReseau())
abonnerEtatReseau(relireAuRetourDuReseau)

// O65 — squelette de page (en-tête + contenu) au lieu d'un texte brut, pour un
// chargement « skeleton-first » sur toutes les routes (publiques et authentifiées).
const Fallback = () => <RouteFallback />

function WithLayout({ children }) {
  // ShortcutsProvider + CommandPalette vivent ici : ils ont besoin du contexte
  // routeur (navigation clavier / ouverture d'un enregistrement) et ne
  // concernent que les écrans authentifiés. La palette s'ouvre sur ⌘K et sur
  // l'événement window émis par le bouton ⌘K du Header (autre lane).
  //
  // L880 — La page est enveloppée d'une error-boundary keyée par chemin : une
  // erreur de rendu non capturée affiche un écran FR de récupération (« Une
  // erreur est survenue — recharger ») au lieu d'une app blanche, et naviguer
  // ailleurs réinitialise la barrière (nouvelle key).
  const { pathname } = useLocation()
  const donneesLoader = useLoaderData()
  // NTADM26 — l'entité affichée fait partie de la CLÉ de remontage : basculer
  // d'entité dans l'en-tête refait immédiatement les listes de l'écran courant
  // (l'intercepteur axios pose alors `?entite=`), SANS rechargement de page.
  // `null` (toutes entités) laisse la clé exactement telle qu'avant.
  const entiteActive = useEntiteActive()
  const cleEcran = entiteActive ? `${pathname}|e${entiteActive}` : pathname
  // ADEP19 — démarrage hors ligne : écran dédié, URL inchangée.
  if (donneesLoader?.horsLigne) return <HorsLigneDemarrage />
  return (
    <ShortcutsProvider>
      <Layout>
        <RouteErrorBoundary key={cleEcran}>
          <Suspense fallback={<Fallback />}>
            {/* VX134(c) — le contenu de route post-Suspense apparaissait en cut
                dur ; même pattern de remontage par `key={pathname}` que
                RouteErrorBoundary ci-dessus, ici pour rejouer un fondu court
                à chaque navigation (View Transition API notée en option
                future — pas nécessaire pour ce simple fondu). */}
            <div key={cleEcran} className="route-fade">{children}</div>
          </Suspense>
        </RouteErrorBoundary>
      </Layout>
      <CommandPalette />
      <QuickCreateModalHost />
    </ShortcutsProvider>
  )
}

// Coque (calepinage, maquettes 22/11) — équivalent de `WithLayout` SANS la mise en page de l'ERP
// (ni barre latérale, ni en-tête) : l'atelier de calepinage plein écran porte son propre bandeau.
// Mêmes gardes : raccourcis + palette ⌘K, frontière d'erreur clée par chemin, Suspense squelette.
// Routes qui le demandent : `plein: true` dans un `module.config.jsx`, et la conception d'un devis.
function WithAtelier({ children }) {
  const { pathname } = useLocation()
  const donneesLoader = useLoaderData()
  if (donneesLoader?.horsLigne) return <HorsLigneDemarrage />
  return (
    <ShortcutsProvider>
      <RouteErrorBoundary key={pathname}>
        <Suspense fallback={<Fallback />}>{children}</Suspense>
      </RouteErrorBoundary>
      <CommandPalette />
      <QuickCreateModalHost />
      {/* TT-75 — « c t » et la palette créent une tâche ici aussi (rien sans `taches_voir`) */}
      <TachesPresence />
    </ShortcutsProvider>
  )
}

// NTPRT8/20/27 — équivalent de `WithLayout` pour les PORTAILS EXTERNES : même
// error-boundary + Suspense keyées par chemin, mais AUCUNE surface interne
// (pas de Layout ERP, pas de palette de commandes, pas de quick-create).
function WithPortal(props) {
  const { shell: Shell, children } = props
  const { pathname } = useLocation()
  const donneesLoader = useLoaderData()
  if (donneesLoader?.horsLigne) return <HorsLigneDemarrage />
  return (
    <RouteErrorBoundary key={pathname}>
      <Suspense fallback={<Fallback />}>
        <Shell>
          <div key={pathname} className="route-fade">{children}</div>
        </Shell>
      </Suspense>
    </RouteErrorBoundary>
  )
}

// ADEP19 — `/` : Login pour un anonyme, écran « Hors ligne » si le démarrage a échoué sans refus.
function RacineOuHorsLigne() {
  const donneesLoader = useLoaderData()
  if (donneesLoader?.horsLigne) return <HorsLigneDemarrage />
  return <Suspense fallback={<Fallback />}><Login /></Suspense>
}

// TR-20 / D-ASEC-2 — tant que l'inscription est fermée, sa page mène à la
// connexion (le serveur, lui, répond 404 à l'envoi).
const inscriptionLoader = () => (
  import.meta.env.VITE_TENANT_SIGNUP_ENABLED === '1' ? null : redirect('/login')
)

const router = createBrowserRouter([
  // Entrée de l'OS : un visiteur non connecté arrive DIRECTEMENT sur le login.
  // La landing reste dans le code (route /landing) mais n'est plus l'entrée.
  //
  // VX64 — Ces routes NUES (sans WithLayout) n'ont AUCUNE boundary : un throw de
  // rendu montrait une page blanche, y compris sur des flux publics tokenisés
  // vus par des clients externes (signature légale, portail, kiosque…). Chaque
  // élément est désormais enveloppé du même `RouteErrorBoundary` que WithLayout,
  // sans layout ERP autour.
  // ODY3 — `/` authentifié → SES apps (`rootLoader`) ; `/` anonyme → Login.
  { path: '/',      loader: rootLoader, element: <RouteErrorBoundary><RacineOuHorsLigne /></RouteErrorBoundary> },
  { path: '/landing', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><Landing /></Suspense></RouteErrorBoundary> },
  { path: '/login',  element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><Login /></Suspense></RouteErrorBoundary> },
  // TR-15 — mot de passe oublié : demander un lien, puis l'ouvrir (sans session).
  { path: '/mot-de-passe-oublie', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><MotDePasseOublie /></Suspense></RouteErrorBoundary> },
  { path: '/nouveau-mot-de-passe', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><NouveauMotDePasse /></Suspense></RouteErrorBoundary> },
  // PACT116 — inscription publique d'une societe (sans login, sans layout ERP).
  { path: '/register', loader: inscriptionLoader, element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><RegisterCompany /></Suspense></RouteErrorBoundary> },
  // Référence interne du design system (sans auth ni layout : page autonome).
  { path: '/ui', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><UIShowcase /></Suspense></RouteErrorBoundary> },
  // XSAL17 — réservation de visite publique (sans login, sans layout ERP).
  { path: '/rdv/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PublicBookingPage /></Suspense></RouteErrorBoundary> },
  // AFAC26 — page client « Payer » (URL absolue du lien de paiement, AFAC21).
  { path: '/payer/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PagePaiementPublic /></Suspense></RouteErrorBoundary> },
  // PT-24 — « Votre dossier », la page par lien du client (sans login, sans layout ERP).
  { path: '/dossier/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><DossierClientPage /></Suspense></RouteErrorBoundary> },
  // Lien d'un acte du dossier contractuel (message WhatsApp) : lire et signer, sans login ni layout ERP.
  { path: '/acte/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><ActePublicPage /></Suspense></RouteErrorBoundary> },
  // ASTK219 — kiosque de quai public (sans login, sans layout ERP).
  { path: '/quai/checkin', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><KiosqueQuaiPage /></Suspense></RouteErrorBoundary> },
  // ASTK223 — solde du dépositaire 3PL par lien (sans login, sans layout ERP).
  { path: '/depot-tiers/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><DepotTiersSoldePage /></Suspense></RouteErrorBoundary> },
  // ASTK228 — portail fournisseur par lien (sans login, sans layout ERP).
  { path: '/fournisseur/lien/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PortailFournisseurLienPage /></Suspense></RouteErrorBoundary> },
  // NTCRM18 — salle de vente digitale publique (sans login, sans layout ERP).
  { path: '/salle-vente/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PublicSalleVentePage /></Suspense></RouteErrorBoundary> },
  // XGED1 — cérémonie de signature publique (mono-signataire), sans login.
  { path: '/ged/signature/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PublicSignaturePage mode="signature" /></Suspense></RouteErrorBoundary> },
  // XGED2 — cérémonie de signature publique d'un destinataire (multi-signataires).
  { path: '/ged/signataire/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PublicSignaturePage mode="signataire" /></Suspense></RouteErrorBoundary> },
  // XGED7 — dépôt public de fichier (upload-request), sans login.
  { path: '/ged/depot/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PublicDepotPage /></Suspense></RouteErrorBoundary> },
  // ASEC77 — partage GED public (formulaire de mot de passe), sans login.
  { path: '/ged/partage/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PublicPartagePage /></Suspense></RouteErrorBoundary> },
  // XSAV19 — « Signaler un problème » via QR équipement (sans login, sans layout ERP).
  { path: '/e/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><EquipementSignalerPage /></Suspense></RouteErrorBoundary> },
  // XSAV10/FG86 — suivi client d'un ticket SAV + CSAT (sans login, sans layout ERP).
  { path: '/suivi/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><TicketSuiviPage /></Suspense></RouteErrorBoundary> },
  // XPLT10 — kiosque TV plein écran des dashboards partagés (authentifié,
  // sans layout ERP — rotation/rafraîchissement pilotés côté écran).
  // APFS102 — rotation forcée du mot de passe d'un compte INTERNE, sans
  // coquille ERP (même composant que les portails).
  { path: '/mot-de-passe', loader: authLoader, element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PortailMotDePasse /></Suspense></RouteErrorBoundary> },
  { path: '/dashboards-tv', loader: authLoader, element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><DashboardsTvPage /></Suspense></RouteErrorBoundary> },
  // WIR264/XFSM7 — suivi public « technicien en route » (sans login).
  { path: '/intervention/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><InterventionSuiviPublicPage /></Suspense></RouteErrorBoundary> },
  // WIR264/ZFSM2 — compte-rendu d'intervention signé, jeton DISTINCT.
  { path: '/intervention-rapport/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><InterventionRapportPublicPage /></Suspense></RouteErrorBoundary> },
  // AVIS150 — pré-visite à distance : photos + 4 questions du client (sans login).
  { path: '/pre-visite/:token', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PreVisitePublicPage /></Suspense></RouteErrorBoundary> },

  // NTPRT8 — PORTAIL CLIENT authentifié. Shell dédié (jamais le shell ERP) ;
  // `portalLoader` exige la portée EXACTE `portail_client` et renvoie tout
  // autre compte vers SON espace (ou /dashboard pour un interne).
  {
    path: '/portail/client',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientAccueil /></WithPortal>,
  },
  // NTPRT10 — « Mes devis » : liste + PDF `/proposal` (règle #4) + acceptation.
  {
    path: '/portail/client/devis',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientDevis /></WithPortal>,
  },
  // NTPRT11 — « Mes commandes & factures » + paiement en ligne GATÉ (CMI).
  {
    path: '/portail/client/factures',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientFactures /></WithPortal>,
  },
  // WIR216 — « Mes livraisons » : le lien de l'email de livraison (FG228/
  // XSTK22) pointait vers une section inexistante (404 systématique).
  {
    path: '/portail/client/livraisons',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientLivraisons /></WithPortal>,
  },
  // NTPRT14 — « Mes chantiers » : timeline (jalons portail CHT10/CHT11,
  // lecture seule) + galerie photos avant/pendant/après, jamais de montant.
  {
    path: '/portail/client/chantiers',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientChantiers /></WithPortal>,
  },
  // AUD139 — rotation FORCÉE du mot de passe temporaire. Même `portalLoader`
  // (donc même garde de portée) : le loader ne redirige PAS vers cette route
  // quand on y est déjà, il n'y a donc aucune boucle.
  {
    path: '/portail/client/mot-de-passe',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientMotDePasse /></WithPortal>,
  },
  // NTPRT20 — PORTAIL FOURNISSEUR : garde SYMÉTRIQUE (portée exacte
  // `portail_fournisseur`), shell dédié, jamais la coquille ERP.
  {
    path: '/portail/fournisseur',
    loader: portalLoader(PORTEE_FOURNISSEUR),
    element: <WithPortal shell={PortalFournisseurLayout}><PortailFournisseurAccueil /></WithPortal>,
  },
  // NTPRT21 — « Mes bons de commande » : porte XPUR22 (lien tokenisé) sur le
  // compte fournisseur réel, même garde de portée que le tableau de bord.
  {
    path: '/portail/fournisseur/commandes',
    loader: portalLoader(PORTEE_FOURNISSEUR),
    element: <WithPortal shell={PortalFournisseurLayout}><PortailFournisseurBcf /></WithPortal>,
  },
  // NTPRT27 — PORTAIL PARTENAIRE : garde symétrique (portée exacte
  // `portail_partenaire`), structure identique aux deux shells ci-dessus.
  {
    path: '/portail/partenaire',
    loader: portalLoader(PORTEE_PARTENAIRE),
    element: <WithPortal shell={PortalPartenaireLayout}><PortailPartenaireAccueil /></WithPortal>,
  },
  // NTPRT28 — « Mes affaires » : deal registration (anti-doublon 30 jours) et
  // suivi des soumissions, même garde de portée que le tableau de bord.
  {
    path: '/portail/partenaire/affaires',
    loader: portalLoader(PORTEE_PARTENAIRE),
    element: <WithPortal shell={PortalPartenaireLayout}><PortailPartenaireLeads /></WithPortal>,
  },
  // NTPRT30 — « Mes commissions » : relevé + PDF, lecture seule.
  {
    path: '/portail/partenaire/commissions',
    loader: portalLoader(PORTEE_PARTENAIRE),
    element: <WithPortal shell={PortalPartenaireLayout}><PortailPartenaireCommissions /></WithPortal>,
  },
  // ADOC135 — « Mes documents » du portail client.
  {
    path: '/portail/client/documents',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientDocuments /></WithPortal>,
  },
  // ADOC136 — « Mes demandes SAV » du portail client.
  {
    path: '/portail/client/sav',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientSav /></WithPortal>,
  },
  // ADOC138 — « Mon équipe » du portail client.
  {
    path: '/portail/client/equipe',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientEquipe /></WithPortal>,
  },
  // ADOC139 — « Mes contrats » du portail client.
  {
    path: '/portail/client/contrats',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientContrats /></WithPortal>,
  },
  // ADOC140 — « Ma consommation » du portail client.
  {
    path: '/portail/client/consommation',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientConsommation /></WithPortal>,
  },
  // ADOC141 — « Mes données » du portail client (export zip).
  {
    path: '/portail/client/mes-donnees',
    loader: portalLoader(PORTEE_CLIENT),
    element: <WithPortal shell={PortalClientLayout}><PortailClientMesDonnees /></WithPortal>,
  },
  // ADOC119 — mot de passe TEMPORAIRE des portails fournisseur et partenaire
  // (même écran commun, même garde de portée que leur accueil).
  {
    path: '/portail/fournisseur/mot-de-passe',
    loader: portalLoader(PORTEE_FOURNISSEUR),
    element: <WithPortal shell={PortalFournisseurLayout}><PortailMotDePasse /></WithPortal>,
  },
  {
    path: '/portail/partenaire/mot-de-passe',
    loader: portalLoader(PORTEE_PARTENAIRE),
    element: <WithPortal shell={PortalPartenaireLayout}><PortailMotDePasse /></WithPortal>,
  },
  // ADOC117 — lien de l'e-mail d'invitation : route PUBLIQUE hors layout, sans
  // `portalLoader` ni coquille ERP (l'invité n'a pas encore de session).
  { path: '/portail/invitation/accepter', element: <RouteErrorBoundary><Suspense fallback={<Fallback />}><PortailInvitationAccepter /></Suspense></RouteErrorBoundary> },

  // ODY2 — Menu d'accueil : la grille de MES apps. `/dashboard` reste une route
  // valide (l'app « Tableau de bord »), ce n'est plus la porte d'entrée.
  { path: '/apps', loader: authLoader, element: <WithLayout><HomeMenu /></WithLayout> },
  // ODY8 — porte dédiée d'une app non activée pour la société (`?app=<clé>`),
  // à la place du renvoi silencieux vers /dashboard.
  { path: '/app-non-activee', loader: authLoader, element: <WithLayout><AppNotInstalled /></WithLayout> },
  { path: '/dashboard', loader: authLoader, element: <WithLayout><Dashboard /></WithLayout> },
  // NTDMO26 — assistant first-run « Configurez votre société en 5 minutes »
  // (société RÉELLE, jamais démo). Auto-déclenché depuis Dashboard.jsx
  // (lien programmatique, jamais un item de menu statique).
  { path: '/onboarding/demarrage', loader: authLoader, element: <WithLayout><DemarrageWizard /></WithLayout> },
  // VX247(d) — glossaire métier (les HelpTip VX47 y pointent au lieu de dupliquer).
  { path: '/aide/lexique', loader: authLoader, element: <WithLayout><LexiquePage /></WithLayout> },
  // WIR177 — annonces internes reçues (`?annonce=<pk>` déplie celle visée).
  // contextuelle: atteinte depuis la cloche de notifications (annonce publiée / relance de lecture), pas depuis le menu
  { path: '/annonces', loader: authLoader, element: <WithLayout><AnnoncesPage /></WithLayout> },
  // contextuelle: ouverte par « Voir toute la liste » de la cloche, pas depuis le menu
  { path: '/notifications', loader: authLoader, element: <WithLayout><NotificationsPage /></WithLayout> },
  // TP-01 — « Mon compte » : mot de passe, double vérification, appareils ; tout compte connecté.
  // contextuelle: ouverte par le menu de l'avatar (en haut à droite), pas depuis le menu
  { path: '/mon-compte', loader: authLoader, element: <WithLayout><MonCompte /></WithLayout> },
  // contextuelle: atteinte depuis le menu du compte et l'alerte « nouvel appareil »
  { path: '/mes-droits', loader: authLoader, element: <WithLayout><MesDroits /></WithLayout> },
  { path: '/mes-appareils', loader: authLoader, element: <WithLayout><MesAppareilsPage /></WithLayout> },

  // Stock — migré vers frontend/src/features/stock/module.config.jsx (ARC48).

  // CRM — migré vers frontend/src/features/crm/module.config.jsx (ARC54).

  // Ventes — migré vers frontend/src/features/ventes/module.config.jsx (ARC54).
  // Non-migrables (errorElement dédié, non exprimable par buildModuleRoutes) :
  // ACAL866 (a) — D-ACAL-247 : « Voir le devis » (atelier) ouvre la fiche de CE devis : un VRAI écran de détail
  // (en-tête, lignes, totaux, aperçu PDF, actions de la liste). Même garde que la liste des devis (rôles ventes +
  // `ventes_voir` : un Technicien est renvoyé en /403) ; inconnu : « Ce devis est introuvable ». L'ancien lien
  // `/ventes/devis?devis=<id>&apercu=1` reste servi par la liste. `/ventes/devis/nouveau` et
  // `/ventes/devis/action-requise` (statiques) restent prioritaires.
  { path: '/ventes/devis/:id', loader: moduleLoader('ventes', roleLoader(['normal', 'responsable', 'admin'], 'ventes_voir', REPLI_ROLES)), errorElement: <RouteErrorBoundary />, element: <WithLayout><FicheDevisParId /></WithLayout> },
  // QG12 — Design 3D d'un devis en LECTURE SEULE, plein écran, ouvrable dans une fenêtre.
  { path: '/ventes/devis/:id/3d', loader: authLoader, errorElement: <RouteErrorBoundary />, element: <WithLayout><RoofViewerPage /></WithLayout> },
  // PV20 — Conception 3D SUR un devis existant : même écran, mode « devis »
  // (boot en UN SEUL appel sur design-context, hydraté par le calepinage et la
  // cible DÉJÀ vendus). Le mode lead ci-dessous reste strictement inchangé.
  { path: '/ventes/devis/:id/design', loader: authLoader, errorElement: <RouteErrorBoundary />, element: <WithAtelier><ToitureDesign mode="devis" /></WithAtelier> },
  // Conception 3D de la toiture (héberge le builder roofPro11 du site, en ERP).
  { path: '/devis-design/:id', loader: authLoader, errorElement: <RouteErrorBoundary />, element: <WithLayout><ToitureDesign /></WithLayout> },

  // Chantiers / Installations — migré vers
  // frontend/src/features/installations/module.config.jsx (ARC54).
  // ACHT1380 — `/chantiers/reception?id=` : écran contextuel plein écran (tablette),
  // ouvert par un lien de l'onglet Jalons ; jamais une entrée de menu.
  { path: '/chantiers/reception', loader: moduleLoader('installations', roleLoader(LECTURE_RECEPTION.roles, LECTURE_RECEPTION.perm, LECTURE_RECEPTION.permRepliPalier)), errorElement: <RouteErrorBoundary />, element: <WithAtelier><ReceptionChantier /></WithAtelier> },

  // GED — gestion documentaire (navigateur arborescent)
  { path: '/ged', loader: authLoader, element: <WithLayout><DocumentsPage /></WithLayout> },

  // Après-vente : migré vers frontend/src/features/sav/module.config.jsx (ARC48).

  // IA
  { path: '/ia/agent', loader: authLoader, element: <WithLayout><AgentChat /></WithLayout> },
  { path: '/ia/actions', loader: authLoader, element: <WithLayout><AgentActions /></WithLayout> },
  { path: '/ia/ocr', loader: authLoader, element: <WithLayout><OcrUpload /></WithLayout> },

  // Reporting — migré vers frontend/src/features/reporting/module.config.jsx (ARC54).

  // Administration — migré vers frontend/src/features/admin/module.config.jsx (ARC54).
  // Paramètres — migré vers frontend/src/features/parametres/module.config.jsx (ARC54).

  // UX1 — Routes des modules « coquille » enregistrées via le registre. Chaque
  // route est gatée par le même authLoader/roleLoader que le reste de l'app.
  ...buildModuleRoutes({ WithLayout, WithAtelier, authLoader, roleLoader, moduleLoader }),

  // VX131(c) — écran 403 dédié (roleLoader y redirige désormais un refus de
  // rôle/permission), rendu via authLoader seul (un utilisateur non connecté
  // qui atterrit ici passe d'abord par /login, comme toute route protégée).
  { path: '/403', loader: authLoader, element: <WithLayout><AccesRefuse /></WithLayout> },

  // Catch-all — VX78 : un favori/lien périmé affiche désormais l'écran 404
  // (ui/NotFound.jsx) au lieu de rebondir en silence vers /dashboard.
  // TR-21 — même garde que le reste de l'ERP : sans session, une adresse
  // inconnue mène à la connexion (elle montrait le menu complet) ; un compte
  // PORTAIL rejoint son espace (NTPRT8).
  { path: '*', loader: authLoader, element: <WithLayout><NotFound /></WithLayout> },
])

export default router

