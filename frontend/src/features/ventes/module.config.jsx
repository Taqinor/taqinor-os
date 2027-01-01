import { createElement, lazy } from 'react'
import {
  FileText, Receipt, Wallet, Clock, Tags, ListChecks, HandCoins, Box,
  Truck, Undo2, Landmark, FileCheck, Upload,
} from 'lucide-react'
import { appGlyph } from '../../lib/apps/appGlyph'
import { REPLI_ROLES } from '../../router/moduleGating'

/* ============================================================================
   ARC54 — Migration des routes legacy Ventes vers le registre (phase 2, après
   les pilotes ARC48 stock/sav).
   ----------------------------------------------------------------------------
   Mêmes règles de migration que `features/crm/module.config.jsx` (titres
   laissés à `routes.meta.js`, aucune entrée `roles` → `authLoader`).

   NON-MIGRABLES (laissées dans index.jsx, cf. rapport de lane) :
   `/ventes/devis/:id/3d` et `/devis-design/:id` portent un `errorElement`
   dédié (`<RouteErrorBoundary />`) que `buildModuleRoutes` ne sait pas
   exprimer (le registre ne construit que `{ path, loader, element }`).

   ODX7 — la section `nav` ci-dessous est le littéral VENTES qui vivait dans
   `Sidebar.jsx` (`NAV_SECTIONS`), déplacé ici À L'IDENTIQUE (regroupement
   fonctionnel only, zéro changement visuel). Sidebar lit désormais cette
   section par clé (`navFor('ventes')`), à la même place dans l'ordre
   d'affichage.

   WIR23 — `ListesPrixPage` : lecture ouverte à tout rôle authentifié (écriture
   Responsable/Admin gardée serveur, cf. `apps/ventes/views/liste_prix.py`).

   Ventes L5 (D-VENTES-2) — le menu : « À faire » d'abord, puis les écrans de
   tous les jours ; `plus: true` range un écran peu servi sous « Plus » (Sidebar,
   BottomTabBar). Rien n'est retiré. « À faire » remplace le cockpit et « Action
   requise » (D-VENTES-1) : leurs adresses y mènent.
   ========================================================================== */

/* T4-X8-014 — un rôle FIN sans `ventes_voir` (le Technicien) ne voit plus ces
   écrans, et leur adresse tapée rend la page « Accès refusé » (`/403`, garde
   `roleLoader`) au lieu d'un écran à moitié chargé : même règle que le serveur
   (`LectureDuModule`, apps/ventes/gardes_lecture.py) — un compte légacy garde
   son palier. Le générateur exige `ventes_creer` (le serveur refuse la création
   sans lui). Restent ouverts à son palier : « Dossiers réglementaires » (lus
   par le chantier, octroi `installation_voir` — OCTROIS_LECTURE) et « Remises
   d'encaissement » (le technicien déclare SA collecte, PACT46). */
const ROLES_VENTES = ['normal', 'responsable', 'admin']
const LECTURE_VENTES = { perm: 'ventes_voir', permRepliPalier: REPLI_ROLES }
const CREATION_DEVIS = { roles: ROLES_VENTES, perm: 'ventes_creer', permRepliPalier: REPLI_ROLES }

const navIcon = (Comp) => createElement(Comp, { size: 17, strokeWidth: 1.75, 'aria-hidden': 'true' })

// Pages chargées à la demande (code-splitting préservé — <Suspense> côté routeur).
// Ventes L5 — « À faire » : porte d'entrée de l'app.
const AFairePage = lazy(() => import('../../pages/ventes/AFairePage'))
const VersAFaire = lazy(() => import('./aFaire/VersAFaire'))
const DevisList = lazy(() => import('../../pages/ventes/DevisList'))
const DevisGenerator = lazy(() => import('../../pages/ventes/DevisGenerator'))
// Fondateur 18/08 — « une vraie app pour ça » : entrée de nav de plein droit
// pour le layouteur 3D (jusqu'ici atteignable seulement depuis une fiche lead
// ou une ligne de la liste des devis). Choisit un devis brouillon puis ouvre
// LE MÊME écran ToitureDesign (`/ventes/devis/:id/design`) — aucun doublon.
const Conception3DPage = lazy(() => import('../../pages/ventes/Conception3DPage'))
// APX15 — le fichier portait un nom qui MENTAIT (« VentesKanban ») alors
// qu'il rend la LISTE des bons de commande : renomme honnetement, URL
// `/ventes/bons-commande` strictement inchangee.
const BonCommandeList = lazy(() => import('../../pages/ventes/BonCommandeList'))
const FactureList = lazy(() => import('../../pages/ventes/FactureList'))
const AvoirsPage = lazy(() => import('../../pages/ventes/AvoirsPage'))
const RelancesPage = lazy(() => import('../../pages/ventes/RelancesPage'))
const PaiementsPage = lazy(() => import('../../pages/ventes/PaiementsPage'))
// XSAL1-2 — administration des listes de prix clients (écriture Responsable/Admin, gardée serveur).
const ListesPrixPage = lazy(() => import('../../pages/ventes/ListesPrixPage'))
// WIR104 — écran unique du cluster réglementaire / mise en service
// (FG245, FG268-287), jusqu'ici complet côté serveur et sans consommateur.
const DossiersReglementairesPage = lazy(() => import('../../pages/ventes/DossiersReglementairesPage'))
// PACT46 — remises d'encaissement terrain (espèces/chèques) : déclaration
// technicien, clôture responsable, écart JAMAIS masqué + bordereau PDF.
const RemisesEncaissementPage = lazy(() => import('../../pages/ventes/RemisesEncaissementPage'))

const config = {
  key: 'ventes',
  order: 50,
  nav: {
    label: 'VENTES', labelKey: 'nav.section.ventes',
    // ODY34 — glyphe d’APP (contrat APX1 `nav.icon`, prioritaire sur
    // `items[0].icon`) : le portail montre le métier du module, jamais
    // l’icône de son premier écran. Unique sur tout le portail — garanti
    // par `lib/apps/appGlyph.test.jsx`.
    icon: appGlyph(HandCoins),
    accent: 'brass',
    items: [
      // PREMIER item : `nav.items[0].to` est l'écran d'accueil de l'app (AppLauncher,
      // PinnedApps, préférence d'atterrissage VX46).
      { to: '/ventes/a-faire', label: 'À faire', k: 'nav.ventes_a_faire', icon: navIcon(ListChecks), roles: ['normal','responsable','admin'], ...LECTURE_VENTES },
      { to: '/ventes/devis', label: 'Devis', k: 'nav.devis', icon: navIcon(FileText), roles: ['normal','responsable','admin'], ...LECTURE_VENTES },
      // ODY16 — `navGroup: 'facturation'` : le lot qu'ODX18 déplacera tel quel.
      { to: '/ventes/factures', label: 'Factures', k: 'nav.factures', icon: navIcon(Receipt), roles: ['normal','responsable','admin'], navGroup: 'facturation', ...LECTURE_VENTES },
      { to: '/ventes/paiements', label: 'Encaissements', k: 'nav.encaissements', icon: navIcon(Wallet), roles: ['normal','responsable','admin'], navGroup: 'facturation', ...LECTURE_VENTES },
      { to: '/ventes/relances', label: 'Relances et impayés', k: 'nav.relances', icon: navIcon(Clock), roles: ['responsable','admin'], navGroup: 'facturation', ...LECTURE_VENTES },
      // Fondateur 18/08 — ouvert sans contexte, il fait choisir un devis brouillon.
      { to: '/ventes/conception-3d', label: 'Conception 3D', k: 'nav.conception_3d', icon: navIcon(Box), roles: ['normal','responsable','admin'], ...LECTURE_VENTES },
      // Sous « Plus ».
      { to: '/ventes/bons-commande', label: 'Bons de commande', k: 'nav.bons_commande', icon: navIcon(Truck), roles: ['normal','responsable','admin'], plus: true, ...LECTURE_VENTES },
      { to: '/ventes/avoirs', label: 'Avoirs', k: 'nav.avoirs', icon: navIcon(Undo2), roles: ['normal','responsable','admin'], plus: true, navGroup: 'facturation', ...LECTURE_VENTES },
      // WIR265 — même écran que les encaissements ; garde serveur `IsResponsableOrAdmin`.
      { to: '/ventes/paiements/import-releve', label: 'Import relevé bancaire', k: 'nav.import_releve', icon: navIcon(Landmark), roles: ['responsable','admin'], plus: true, navGroup: 'facturation', ...LECTURE_VENTES },
      { to: '/ventes/listes-prix', label: 'Listes de prix', k: 'nav.listes_prix', icon: navIcon(Tags), roles: ['normal','responsable','admin'], plus: true, ...LECTURE_VENTES },
      { to: '/ventes/dossiers-reglementaires', label: 'Dossiers réglementaires', k: 'nav.dossiers_reglementaires', icon: navIcon(FileCheck), roles: ['normal','responsable','admin'], plus: true },
      // PACT46 — déclaration ouverte à tout rôle, clôture gardée serveur.
      { to: '/ventes/remises-encaissement', label: 'Remises d\'encaissement', k: 'nav.remises_encaissement', icon: navIcon(Upload), roles: ['normal','responsable','admin'], plus: true, navGroup: 'facturation' },
    ],
  },
  // Aucun générique `/ventes` dans `routes.meta.js` pour masquer ce titre.
  titles: [
    ['/ventes/a-faire', 'À faire'],
  ],
  routes: [
    { path: '/ventes/a-faire', component: AFairePage, roles: ROLES_VENTES, ...LECTURE_VENTES },
    // Anciennes adresses (favoris, liens de l'assistant) : elles mènent à « À faire ».
    { path: '/ventes/cockpit', component: VersAFaire, roles: ROLES_VENTES, ...LECTURE_VENTES }, // contextuelle: ancienne adresse, mène à « À faire »
    { path: '/ventes/devis/action-requise', component: VersAFaire, roles: ROLES_VENTES, ...LECTURE_VENTES }, // contextuelle: ancienne adresse, mène à « À faire »
    { path: '/ventes/devis', component: DevisList, roles: ROLES_VENTES, ...LECTURE_VENTES },
    { path: '/ventes/devis/nouveau', component: DevisGenerator, ...CREATION_DEVIS },
    // Fondateur 18/08 — entrée standalone du layouteur 3D (choisit un devis
    // brouillon puis ouvre `/ventes/devis/:id/design`).
    { path: '/ventes/conception-3d', component: Conception3DPage, roles: ROLES_VENTES, ...LECTURE_VENTES },
    { path: '/ventes/bons-commande', component: BonCommandeList, roles: ROLES_VENTES, ...LECTURE_VENTES },
    { path: '/ventes/factures', component: FactureList, roles: ROLES_VENTES, ...LECTURE_VENTES },
    { path: '/ventes/avoirs', component: AvoirsPage, roles: ROLES_VENTES, ...LECTURE_VENTES },
    { path: '/ventes/relances', component: RelancesPage, roles: ROLES_VENTES, ...LECTURE_VENTES },
    // WIR265 — la route d'import précède `/ventes/paiements` (préfixe plus
    // spécifique) et rend le MÊME écran, assistant d'import ouvert.
    { path: '/ventes/paiements/import-releve', component: PaiementsPage, roles: ['responsable', 'admin'], ...LECTURE_VENTES },
    { path: '/ventes/paiements', component: PaiementsPage, roles: ROLES_VENTES, ...LECTURE_VENTES },
    { path: '/ventes/listes-prix', component: ListesPrixPage, roles: ROLES_VENTES, ...LECTURE_VENTES },
    // WIR104 — écran consommateur du cluster réglementaire (FG245, FG268-287).
    { path: '/ventes/dossiers-reglementaires', component: DossiersReglementairesPage },
    // PACT46 — remises d'encaissement terrain (écart + bordereau PDF).
    { path: '/ventes/remises-encaissement', component: RemisesEncaissementPage },
  ],
}

export default config
