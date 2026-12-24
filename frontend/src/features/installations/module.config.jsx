import { createElement, lazy } from 'react'
import { CalendarClock, HardHat, ClipboardList, Wrench, Boxes, BarChart3, MapPin } from 'lucide-react'
import { appGlyph } from '../../lib/apps/appGlyph'
import CoqueChantiers from './coque/CoqueChantiers'

/* ============================================================================
   ARC54 — Migration des routes legacy Chantiers / Installations / Production
   vers le registre (phase 2, après les pilotes ARC48 stock/sav).
   ----------------------------------------------------------------------------
   Mêmes règles de migration que `features/crm/module.config.jsx` (titres
   laissés à `routes.meta.js`, aucune entrée `roles` → `authLoader`).

   ODX7 — la section `nav` ci-dessous est le littéral CHANTIERS qui vivait dans
   `Sidebar.jsx` (`NAV_SECTIONS`), déplacé ici À L'IDENTIQUE (regroupement
   fonctionnel only, zéro changement visuel). Sidebar lit désormais cette
   section par clé (`navFor('installations')`), à la même place dans l'ordre
   d'affichage.
   ========================================================================== */

const navIcon = (Comp) => createElement(Comp, { size: 17, strokeWidth: 1.75, 'aria-hidden': 'true' })

// ACHT1101 — chaque écran routé du module est servi dans la coque (portée des
// jetons v2, rail des vues et « Plus ») ; chemins, rôles et permissions inchangés.
// `config` est lu au rendu, quand ce module est déjà évalué.
const enCoque = (mod) => {
  const Ecran = mod.default
  return {
    default: function EcranEnCoque(props) {
      return <CoqueChantiers config={config}><Ecran {...props} /></CoqueChantiers>
    },
  }
}

// Pages chargées à la demande (code-splitting préservé — <Suspense> côté routeur).
const InstallationsPage = lazy(() => import('../../pages/installations/InstallationsPage').then(enCoque))
const DemandesAchatList = lazy(() => import('../../pages/installations/DemandesAchatList').then(enCoque))
// WIR110 — consultation approvisionnement avancé (6 familles FG310-318).
const ApprovisionnementPage = lazy(() => import('../../pages/installations/ApprovisionnementPage').then(enCoque))
// WIR113 — suivi GPS terrain web-first (XFSM23) : consentements + carte live.
const SuiviGpsPage = lazy(() => import('../../pages/installations/SuiviGpsPage').then(enCoque))
const InterventionsPage = lazy(() => import('../../pages/interventions/InterventionsPage').then(enCoque))
const PlanificationPage = lazy(() => import('../../pages/installations/PlanificationPage').then(enCoque))
const MaJourneePage = lazy(() => import('../../pages/interventions/MaJourneePage').then(enCoque))
// ACHT1350 — téléphone « Sur le toit » : l'arrêt du jour en cinq étapes.
const SurLeToitPage = lazy(() => import('./InterventionFieldExecution').then((m) => enCoque({ default: m.SurLeToitPage })))
// ACHT1361 / fix-tel S2 — téléphone « Fin de journée » plein écran (route propre, bouton retour).
const FinDeJourneePage = lazy(() => import('../../pages/interventions/MaJourneePage').then((m) => enCoque({ default: m.FinDeJourneePage })))
const ParcInstallePage = lazy(() => import('../../pages/installations/ParcInstallePage').then(enCoque))
const AteliersPage = lazy(() => import('../../pages/installations/AteliersPage').then(enCoque))
// PACT56 — import et douane : dossiers, frais, coût débarqué (FG315-316).
const SuiviImport = lazy(() => import('./SuiviImport').then(enCoque))
// PACT61 — paramétrage des kits d'assemblage : le kit, sa nomenclature, sa
// gamme d'étapes et son modèle de contrôle qualité (FG328, XMFG13/14).
const ParametrageKits = lazy(() => import('./ParametrageKits').then(enCoque))
const ProductionPage = lazy(() => import('../../pages/monitoring/ProductionPage').then(enCoque))
const FleetPage = lazy(() => import('../../pages/monitoring/FleetPage').then(enCoque))
const OmAnalyticsPage = lazy(() => import('../../pages/monitoring/OmAnalyticsPage').then(enCoque))
const WarrantiesPage = lazy(() => import('../../pages/monitoring/WarrantiesPage').then(enCoque))
const Co2Page = lazy(() => import('../../pages/monitoring/Co2Page').then(enCoque))
const CleaningsPage = lazy(() => import('../../pages/monitoring/CleaningsPage').then(enCoque))
const OmReportPage = lazy(() => import('../../pages/monitoring/OmReportPage').then(enCoque))
const ClientPortalPage = lazy(() => import('../../pages/monitoring/ClientPortalPage').then(enCoque))
const OutillagePage = lazy(() => import('../../pages/outillage/OutillagePage').then(enCoque))
// ACHT1311 — vue « Aujourd'hui » : elle pose SA coque (pour lui passer le badge
// Matériel servi par la synthèse), d'où `config` transmis au lieu d'`enCoque`.
const AujourdhuiChantiers = lazy(() => import('./ecrans/AujourdhuiChantiers').then((mod) => {
  const Ecran = mod.default
  return { default: function AujourdhuiAvecConfig(props) { return <Ecran {...props} config={config} /> } }
}))
// ACHT1321 — vue « Matériel » : l'écran lit sa réponse et rend lui-même la coque
// (`Coque`, stable) pour que le badge Matériel du rail lise la clé servie.
function CoqueDuModule(props) { return <CoqueChantiers config={config} {...props} /> }
const MaterielChantiers = lazy(() => import('./ecrans/MaterielChantiers').then((mod) => {
  const Ecran = mod.default
  return { default: function EcranCoqueLue(props) { return <Ecran {...props} Coque={CoqueDuModule} /> } }
}))

const config = {
  key: 'installations',
  order: 60,
  // ODY18 — métadonnées d'app pour le futur registre unifié (ODY1
  // `useInstalledApps()` / ODY9 `AppIcon.jsx`, aucun des deux livré ici) :
  // MIROIR EXACT du manifest backend (`apps/installations/apps.py::module_manifest`
  // — icône 'hard-hat', description identique) pour que ce futur registre
  // n'ait rien à réconcilier entre backend et frontend.
  icon: HardHat,
  description: 'Installations et interventions terrain.',
  // ODY18 — cockpit (`/chantiers`, InstallationsPage.jsx) : ModuleHero VX15
  // DÉLIBÉRÉMENT NON posé ici, contrairement à Stock (ODY17)/Magasin. Le
  // <h2> existant PORTE le compteur + les raccourcis « pose(s) à venir »/
  // « nouveau(x) chantier(s) » (VX218/N14) et son texte « Chantiers » est la
  // cible EXACTE d'un test e2e LIVE (pas fixme) : `frontend/e2e/mobile.spec.js`
  // MB6, `getByRole('heading', { name: 'Chantiers' })` — Playwright fait un
  // match sous-chaîne/casse-insensible, donc SUPERPOSER un second heading
  // contenant « Chantiers » (ModuleHero) casserait ce test en mode strict
  // (2 correspondances). `mobile.spec.js` n'est pas dans les fichiers
  // possédés par cette tâche (STAY IN YOUR FILES) : convertir proprement cet
  // en-tête (déplacer les badges hors du <h2>, ajuster le test dans LE MÊME
  // commit) est un lot pour une tâche future coordonnée avec ce fichier
  // e2e — pas ODY18. La richesse existante (funnel N14, badges VX218, export,
  // copier-lien, bascule de vue) reste « actions rapides + KPI » de fait.
  nav: {
    label: 'CHANTIERS', labelKey: 'nav.section.chantiers',
    // ODY34 — glyphe d’APP (contrat APX1 `nav.icon`, prioritaire sur
    // `items[0].icon`) : le portail montre le métier du module, jamais
    // l’icône de son premier écran. Unique sur tout le portail — garanti
    // par `lib/apps/appGlyph.test.jsx`.
    icon: appGlyph(HardHat),
    accent: 'success',
    items: [
      { to: '/ma-journee',           label: 'Ma journée',       k: 'nav.ma_journee', icon: navIcon(CalendarClock),       roles: ['normal','responsable','admin'], perm: 'installation_voir', permRepliPalier: true },
      { to: '/chantiers',            label: 'Chantiers',        k: 'nav.chantiers',  icon: navIcon(HardHat),    roles: ['normal','responsable','admin'] },
      // Rejeu lot 2 R4 — la liste est gardée par `LectureDuModule` (module installations) : un profil sans
      // code du module (Commercial, Admin Ventes) reçoit 403 ; l'entrée suit le code de lecture du module.
      { to: '/chantiers/demandes-achat', label: "Demandes d'achat", k: 'nav.demandes_achat', icon: navIcon(ClipboardList), roles: ['normal','responsable','admin'], perm: 'installation_voir', permRepliPalier: true },
      { to: '/chantiers/approvisionnement', label: 'Approvisionnement', icon: navIcon(ClipboardList), roles: ['responsable','admin'] },
      { to: '/chantiers/import', label: 'Import & douane', icon: navIcon(Boxes), roles: ['responsable','admin'] },
      { to: '/interventions',        label: 'Interventions',    k: 'nav.interventions', icon: navIcon(Wrench), roles: ['normal','responsable','admin'], perm: 'installation_voir', permRepliPalier: true },
      { to: '/planification',        label: 'Planification',    k: 'nav.planification', icon: navIcon(CalendarClock),    roles: ['normal','responsable','admin'], perm: 'installation_voir', permRepliPalier: true },
      { to: '/planification/suivi-gps', label: 'Suivi GPS',     icon: navIcon(MapPin), roles: ['responsable','admin'] },
      { to: '/parc',                 label: 'Parc installé',    k: 'nav.parc',       icon: navIcon(Boxes),  roles: ['normal','responsable','admin'] },
      { to: '/atelier',              label: 'Atelier',          k: 'nav.atelier',    icon: navIcon(Wrench),    roles: ['normal','responsable','admin'] },
      { to: '/atelier/kits',         label: 'Paramétrage des kits', icon: navIcon(Wrench), roles: ['responsable','admin'] },
      { to: '/production',           label: 'Production',       k: 'nav.production', icon: navIcon(BarChart3),   roles: ['normal','responsable','admin'] },
      { to: '/outillage',            label: 'Outillage',        k: 'nav.outillage',  icon: navIcon(Wrench),  roles: ['normal','responsable','admin'] },
      // ACHT1311 — l'écran du matin du gérant (entrée « Aujourd'hui » du rail).
      { to: '/chantiers/aujourdhui', label: "Aujourd'hui", icon: navIcon(CalendarClock), roles: ['normal','responsable','admin'], perm: 'installation_voir', permRepliPalier: true },
      // fin-ecrans — lecture du module (comme Aujourd'hui) : le technicien y lit sa liste à charger, le serveur réduit la réponse.
      { to: '/chantiers/materiel',   label: 'Matériel',         icon: navIcon(Boxes), roles: ['normal','responsable','admin'], perm: 'installation_voir', permRepliPalier: true },
    ],
  },
  // L5 coque-cadre — `plein: 'bureau'` : l'écran remplit la fenêtre sur bureau (rail +
  // en-tête du module, sans le cadre de l'ERP) ; téléphone inchangé. ACHT1523 (Reda, 23/12) :
  // les cinq vues du rail ET toutes les pages de « Plus » (sous-écrans de Production compris) :
  // une seule navigation. Chaque route ainsi déclarée a sa ligne dans
  // `e2e/helpers.js::ECRANS_PLEIN_ECRAN` (gardé par RailChantiers.test.jsx).
  routes: [
    { path: '/chantiers', component: InstallationsPage, plein: 'bureau' },
    { path: '/chantiers/demandes-achat', component: DemandesAchatList, plein: 'bureau' },
    { path: '/chantiers/approvisionnement', component: ApprovisionnementPage, roles: ['responsable', 'admin'], plein: 'bureau' },
    { path: '/chantiers/import', component: SuiviImport, roles: ['responsable', 'admin'], plein: 'bureau' },
    { path: '/interventions', component: InterventionsPage, roles: ['normal', 'responsable', 'admin'], perm: 'installation_voir', permRepliPalier: true, plein: 'bureau' },
    { path: '/planification', component: PlanificationPage, roles: ['normal', 'responsable', 'admin'], perm: 'installation_voir', permRepliPalier: true, plein: 'bureau' },
    { path: '/planification/suivi-gps', component: SuiviGpsPage, roles: ['responsable', 'admin'], plein: 'bureau' },
    { path: '/ma-journee', component: MaJourneePage, roles: ['normal', 'responsable', 'admin'], perm: 'installation_voir', permRepliPalier: true, plein: 'bureau' },
    { path: '/ma-journee/sur-le-toit/:id', component: SurLeToitPage, roles: ['normal', 'responsable', 'admin'], perm: 'installation_voir', permRepliPalier: true, plein: true },
    { path: '/ma-journee/fin-de-journee/:id', component: FinDeJourneePage, roles: ['normal', 'responsable', 'admin'], perm: 'installation_voir', permRepliPalier: true, plein: true },
    { path: '/parc', component: ParcInstallePage, plein: 'bureau' },
    { path: '/atelier', component: AteliersPage, plein: 'bureau' },
    { path: '/atelier/kits', component: ParametrageKits, roles: ['responsable', 'admin'], plein: 'bureau' },
    { path: '/production', component: ProductionPage, plein: 'bureau' },
    { path: '/production/parc', component: FleetPage, plein: 'bureau' },
    { path: '/production/analytique', component: OmAnalyticsPage, plein: 'bureau' },
    { path: '/production/garanties', component: WarrantiesPage, plein: 'bureau' },
    { path: '/production/co2', component: Co2Page, plein: 'bureau' },
    { path: '/production/nettoyages', component: CleaningsPage, plein: 'bureau' },
    { path: '/production/rapports', component: OmReportPage, plein: 'bureau' },
    { path: '/production/portail-client', component: ClientPortalPage, plein: 'bureau' },
    { path: '/outillage', component: OutillagePage, plein: 'bureau' },
    { path: '/chantiers/aujourdhui', component: AujourdhuiChantiers, roles: ['normal', 'responsable', 'admin'], perm: 'installation_voir', permRepliPalier: true, plein: 'bureau' },
    { path: '/chantiers/materiel', component: MaterielChantiers, roles: ['normal', 'responsable', 'admin'], perm: 'installation_voir', permRepliPalier: true, plein: 'bureau' },
  ],
}

export default config
