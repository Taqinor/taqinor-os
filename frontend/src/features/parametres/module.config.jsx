import { lazy } from 'react'
import {
  ListChecks, LayoutList, Copy, Sparkles, Settings, UserCog, Shield,
  Key, ShieldCheck, DownloadCloud, AlertTriangle, ShoppingCart, Boxes,
  Paperclip, BadgePercent,
  Layers, Trash2,
  DatabaseBackup, HardDriveDownload, Gauge, Cable, Sun, History,
} from 'lucide-react'
import { appGlyph } from '../../lib/apps/appGlyph'
import { REPLI_ROLES } from '../../router/moduleGating'

/* ============================================================================
   ARC54 — Migration des routes legacy Paramètres vers le registre (phase 2,
   dernière app du lot, après les pilotes ARC48 stock/sav).
   ----------------------------------------------------------------------------
   Routes-only pour les entrées historiques (aucune section `nav` pour elles :
   Sidebar.jsx garde son menu Administration/Paramètres hard-codé, non touché —
   `buildModuleRoutes` traite `nav` comme optionnel via `.filter(Boolean)`, donc
   « Sidebar sans doublon » tient trivialement ici). Les titres de page
   (`routes.meta.js` → `BASE_PAGE_TITLES`/`SECTION_LABELS`) restent déjà
   déclarés là-bas pour ces chemins et ne sont PAS dupliqués ici. `/journal`
   est inclus ici (regroupé avec Paramètres dans la section ADMINISTRATION de
   Sidebar.jsx et dans le même bloc legacy de index.jsx) — aucune des 6 apps
   citées par ARC54 ne le possède plus naturellement.

   WIR14 — Playbooks (`Playbooks.jsx`, NTCRM13, CRUD des playbooks/étapes/
   tâches par stage STAGES.py) était construit/testé mais monté nulle part
   (ni route, ni menu). `parametres` n'étant PAS l'une des 6 clés legacy
   (cf. `LEGACY_NAV_KEYS` dans Sidebar.jsx), une section `nav` posée ici est
   auto-collectée par le registre générique (`moduleNavSections`,
   router/moduleRoutes.jsx) et insérée juste avant ADMINISTRATION. Un lien
   dans la section `nav` ci-dessous ; les autres routes ci-dessus restent
   routes-only, comme documenté ci-dessus.

   ODY23 — « admin/roles/users/paramètres → app Paramètres » (une seule app,
   pas deux) : la section `nav` gagne ici (a) un item « Aperçu » vers le
   cockpit `/parametres` lui-même (1er item = convention `nav.items[0]` du
   cockpit, cf. `AppLauncher.jsx buildEntries`), (b) les 4 écrans réellement
   « Administration » (Utilisateurs/Rôles/Sécurité & Identité/Gouvernance des
   accès) dont la ROUTE reste déclarée dans `features/admin/module.config.jsx`
   (inchangée — un item de nav peut pointer vers une route d'un AUTRE
   module.config, même mécanisme que Journal dans `reporting`), et (c) les 3
   écrans `/parametres/*` qui avaient une route mais aucune entrée de menu
   (Export/Sauvegarde, Alertes KPI). Gardes de rôle copiées à
   l'IDENTIQUE du littéral ADMINISTRATION historique de `Sidebar.jsx:187-209`
   (extrait par la lane ODY4, qui a besoin de cette `nav` complète pour
   atterrir). DÉLIBÉRÉMENT absent : `/admin/tenants` (console fondateur
   SCA22, superuser serveur — jamais eu d'entrée de menu, on ne l'invente pas
   ici) ; `/parametres/notifications` (atteint depuis `NotificationBell.jsx`,
   pas le menu app).

   PACT150 (07/08/2026) — route != menu : la garde d'atteignabilité vérifie
   désormais aussi l'entrée de nav (`nav.items[].to`/lien entrant réel/
   `// contextuelle:`), pas seulement la route. `/parametres/achats`
   (`AchatsParametresPage`, 182 lignes, WIR26) avait une route ici depuis
   ODY23 (alors notée « hors périmètre », domaine Stock/Achats lane ODY17)
   mais AUCUNE entrée de menu ni lien entrant réel n'y menait nulle part —
   un écran réel et fonctionnel, invisible. Ajouté à `nav.items` ci-dessous,
   même patron que le groupe ODY23(c).

   Gating préservé à l'identique (index.jsx:153-160 `roleLoader`) :
   - `/parametres`, `/parametres/alertes-kpi` (XPLT6) :
     `roles: ['responsable','admin']`, aucune `perm`.
   - `/parametres/export` : `roles: ['admin']`, comme son entrée de menu et le serveur.
   - `/parametres/notifications` : authLoader.
   - `/journal` : `roles: ['normal','responsable','admin']` ET
     `perm: 'journal_activite_voir'` — reflète EXACTEMENT
     `roleLoader(['normal','responsable','admin'], 'journal_activite_voir')`.
   ========================================================================== */

// Le menu des Paramètres reste à gauche de ces écrans à adresse propre.
// `CadreReglages` lit ce fichier (droits des routes) : il se charge à la demande.
const avecMenu = async (charger) => {
  const [{ default: Page }, { default: Cadre }] = await Promise.all([
    charger(), import('../../pages/parametres/CadreReglages'),
  ])
  return { default: () => <Cadre><Page /></Cadre> }
}

// Pages chargées à la demande (code-splitting préservé — <Suspense> côté routeur).
const ParametresEntreprise = lazy(() => import('../../pages/parametres/ParametresEntreprise'))
const ExportSauvegarde = lazy(() => avecMenu(() => import('../../pages/parametres/ExportSauvegarde')))
const NotificationsPreferences = lazy(() => import('../../pages/parametres/NotificationsPreferences'))
// XPLT6 — CRUD des alertes de seuil sur KPI agrégés (réservé responsable/admin,
// reflète `IsResponsableOrAdmin` côté backend).
const KpiAlertesPage = lazy(() => import('../../pages/parametres/KpiAlertesPage'))
const Journal = lazy(() => import('../../pages/Journal'))
// NTUX23 — rapport « configuration des vues actives » (réservé responsable/
// admin, reflète `IsResponsableOrAdmin` côté backend — `toutes-company/`/
// `export-xlsx/` de SavedViewViewSet).
const VuesConfigurationPage = lazy(() => import('../../pages/parametres/VuesConfigurationPage'))
// WIR14/NTCRM13 — Playbooks (CRUD des playbooks/étapes/tâches par stage) —
// même gating responsable/admin que les autres écrans de configuration CRM.
const Playbooks = lazy(() => import('./Playbooks'))
// NTOBS5 — Paramètres → Fiabilité → Sauvegardes : lecture seule du statut
// des sauvegardes/drills déjà produits (YOPSB1/2). Nav ET route ensemble
// (motif PACT150 : ne jamais répéter l'oubli de menu d'AchatsParametresPage).
const SauvegardesPage = lazy(() => avecMenu(() => import('../../pages/parametres/SauvegardesPage')))
// NTOBS7 — Paramètres → Fiabilité → Export de réversibilité (complète NTOBS6).
// Nav ET route ensemble (motif PACT150).
const ExportReversibilitePage = lazy(() => avecMenu(() => import('../../pages/parametres/ExportReversibilitePage')))
// NTOBS8 — Paramètres → Fiabilité → Limites & usage. Nav ET route ensemble
// (motif PACT150).
const LimitesUsagePage = lazy(() => avecMenu(() => import('../../pages/parametres/LimitesUsagePage')))
// NTOBS11 — Paramètres → Fiabilité → État des dépendances. Nav ET route
// ensemble (motif PACT150).
const EtatDependancesPage = lazy(() => avecMenu(() => import('../../pages/parametres/EtatDependancesPage')))
// NTOBS16 — Paramètres → Fiabilité → SLA (destination du badge Dashboard).
// Nav ET route ensemble (motif PACT150).
const SlaReportPage = lazy(() => avecMenu(() => import('../../pages/parametres/SlaReportPage')))
// NTOBS21 — Paramètres → Fiabilité → Réglages (notifications + badge SLA).
// Nav ET route ensemble (motif PACT150).
const ReliabilitySettingsPage = lazy(() => import('../../pages/parametres/ReliabilitySettingsPage'))
// NTOBS19 — Paramètres → Fiabilité → Assistant « Créer une fenêtre de
// maintenance » (wizard 3 étapes au-dessus de core.MaintenanceWindow, NTOBS9,
// tel quel — aucun nouveau modèle). Nav ET route ensemble (motif PACT150).
const MaintenanceWizard = lazy(() => import('../../pages/parametres/MaintenanceWizard'))
// NTOBS33 — Paramètres → Fiabilité → « Historique brut » (admin interne,
// core.ComponentStatusLog). Nav ET route ensemble (motif PACT150).
const HistoriqueStatutPage = lazy(() => import('../../pages/parametres/HistoriqueStatutPage'))
// WIR26 — Paramètres → Achats (`stock.AchatsParametres`, singleton par
// société) : conformité (XPUR1), RAS-TVA (XPUR2), tolérances 3-voies
// (XPUR10). Écriture réservée responsable/admin (le backend applique déjà
// `stock_modifier`/legacy responsable ; lecture ouverte à tout rôle).
const AchatsParametresPage = lazy(() => import('../../pages/parametres/AchatsParametresPage'))
// NTP2P30 — wizard de clôture de fin de mois achats (agrégateur lecture
// seule, atteint depuis /parametres/achats — même patron que /parametres/
// objets-personnalises pour ses écrans « Enregistrements » : pas d'entrée
// de menu séparée, la route suffit à le rendre atteignable).
const ClotureAchatsWizardPage = lazy(() => import('../../pages/parametres/ClotureAchatsWizardPage'))
// PVMRQ (fondateur 18/08/2026) — Paramètres → Gammes & marques
// (`ventes.ParametresGammes`, singleton par société) : bascule une/deux
// gammes, libellés renommables, marque préférée par gamme ET par rôle de
// composition automatique (lue par `solar.js::autoFillLines` côté générateur
// de devis). Écriture (ET lecture — même `permission_classes` sur le GET et
// le PATCH) réservée responsable/admin côté backend (`IsResponsableOrAdmin`)
// — nav ET route déclarées ensemble (motif PACT150, même précédent que
// NTLOG35/36 ci-dessous).
const GammesMarquesPage = lazy(() => import('../../pages/parametres/GammesMarquesPage'))
// NTMFG29 — Paramètres > Atelier MRP : SOL5 — nav + route DÉPLACÉES sous le
// module propriétaire (`features/mrp/module.config.jsx`). Déclarées ici, elles
// vivaient dans une section `parametres` SANS clé de module : ni le gating
// ModuleToggle (`moduleLoader`) ni l'édition ne pouvaient les retirer, et le
// module `parametres` (fondation) importait `pages/mrp/*`. Le chemin
// `/parametres/mrp` est INCHANGÉ.
// WIR152 — Paramètres → Doublons tiers (`tiers.TiersViewSet.doublons`,
// ARC20, admin-only côté backend — même gating ici).
const TiersDoublonsPage = lazy(() => avecMenu(() => import('../../pages/parametres/TiersDoublonsPage')))
// WIR153 — Paramètres → IA : panneau de diagnostic (provider/modèle LLM actif
// + tables autorisées de l'agent SQL, GET /sql-agent/schema — jusqu'ici sans
// appelant côté frontend). Admin-only (écran de configuration sensible).
const IaDiagnostic = lazy(() => avecMenu(() => import('./IaDiagnostic')))
// PACT140 — Objets métier personnalisés (XPLT16) : définition sans code d'un
// objet + de ses champs (mécanisme CustomFieldDef EXISTANT pointé sur
// `module: custom:<code>`), puis écran GÉNÉRIQUE de ses enregistrements rendu
// à partir des schémas auto-générés (NTEXT2 vue-liste / NTEXT3 vue-formulaire).
// Admin-only côté objets/champs (le backend applique `IsAdminRole`).
// TP-45 — journal des changements de réglages (atteint depuis « Avancé »).
const JournalChangementsPage = lazy(() => avecMenu(() => import('../../pages/parametres/JournalChangementsPage')))
const ObjetsPersonnalisesPage = lazy(() => import('./ObjetsPersonnalisesPage'))
// WIR270/FG10 — centre de pièces jointes société : l'endpoint transverse
// `records/attachments/all/` n'avait aucun écran (export client mort).
const PiecesJointesPage = lazy(() => avecMenu(() => import('../../pages/parametres/PiecesJointesPage')))
// WIR282/XSAL6 — plans de commission (moitié front de WIR281). Contrat
// partagé : apps/ventes/contract_samples/plan_commission.json.
const PlansCommissionPage = lazy(() => import('../../pages/parametres/PlansCommissionPage'))
const CustomObjectRecordsPage = lazy(() => import('./CustomObjectRecordsPage'))
// NTUX7 — Corbeille transverse 30 jours (`apps/trash`, backend déjà complet) :
// moitié frontend manquante, écran de gouvernance Directeur/Admin (reflète
// `IsAdminOrResponsableTier` côté serveur, `corbeille/` + `{id}/restaurer/`).
const CorbeillePage = lazy(() => import('../../pages/parametres/CorbeillePage'))
// NTUX27 — Réglages UX par tenant (`apps.uxviews.UxParametres`, backend déjà
// complet, singleton société) : moitié frontend manquante, Directeur/Admin
// uniquement (reflète `IsAdminOrResponsableTier` côté serveur en écriture).
const UxParametresPage = lazy(() => import('../../pages/parametres/UxParametresPage'))
// MSGACC1 — Messages d'accueil : bonjour/consigne posé pour un employé
// précis, plein écran dès l'heure choisie (PAS une notification). Réservé
// Responsable/Admin (reflète `IsAdminOrResponsableTier` côté serveur).
const MessagesAccueilPage = lazy(() => import('./MessagesAccueilPage'))

// Pages du palier responsable dont TOUTE la lecture exige un droit : sans lui, ni menu ni page
// (gardes du serveur : `PLAN_COMMISSION_PERMISSION`, `LectureDuModule` du CRM, `FiabilitePermission`).
const palierEtDroit = (perm, extra) => ({
  roles: ['responsable', 'admin'], perm, permRepliPalier: { dansLePalier: true, repli: REPLI_ROLES, ...extra },
})
const LECTURE_COMMISSION = palierEtDroit('prix_achat_voir')
const LECTURE_PLAYBOOKS = palierEtDroit('crm_voir')
const LECTURE_FIABILITE = palierEtDroit('fiabilite_voir', {
  octroi: ['fiabilite_administration'], nomsDeRole: ['Directeur', 'Administrateur'],
})

const config = {
  key: 'parametres',
  order: 90,
  nav: {
    label: 'PARAMÈTRES',
    // ODY34 — glyphe d’APP (contrat APX1 `nav.icon`, prioritaire sur
    // `items[0].icon`) : le portail montre le métier du module, jamais
    // l’icône de son premier écran. Unique sur tout le portail — garanti
    // par `lib/apps/appGlyph.test.jsx`.
    icon: appGlyph(Settings),
    accent: 'nuit',
    items: [
      // ODY23(a) — cockpit de l'app (1er item = lien du cockpit).
      { to: '/parametres', label: 'Aperçu', icon: <Settings size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // ODY23(b) — Administration (route déclarée dans features/admin/module.config.jsx).
      { to: '/admin/users', label: 'Utilisateurs', icon: <UserCog size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      { to: '/admin/roles', label: 'Rôles', icon: <Shield size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      { to: '/admin/securite-identite', label: 'Sécurité & Identité', icon: <Key size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
      { to: '/admin/gouvernance-acces', label: 'Gouvernance des accès', icon: <ShieldCheck size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
      { to: '/parametres/playbooks', label: 'Playbooks', icon: <ListChecks size={17} strokeWidth={1.75} aria-hidden="true" />, ...LECTURE_PLAYBOOKS },
      {
        to: '/parametres/vues',
        label: 'Vues sauvegardées',
        icon: <LayoutList size={17} strokeWidth={1.75} aria-hidden="true" />,
        roles: ['admin'], // ADRG82 — l'écran n'appelle que des routes administrateur
      },
      { to: '/parametres/tiers-doublons', label: 'Doublons tiers', icon: <Copy size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
      { to: '/parametres/ia', label: 'IA (diagnostic)', icon: <Sparkles size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
      // ODY23(c) — écrans /parametres/* qui avaient une route sans entrée de menu.
      { to: '/parametres/export', label: 'Export / Sauvegarde', icon: <DownloadCloud size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
      { to: '/parametres/alertes-kpi', label: 'Alertes KPI', icon: <AlertTriangle size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // PACT150 — même défaut que ODY23(c) : route déclarée (WIR26), aucune
      // entrée de menu, écran réel de 182 lignes invisible pour toujours.
      { to: '/parametres/achats', label: 'Achats', icon: <ShoppingCart size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // PVMRQ — nav ET route ensemble (voir commentaire du lazy import ci-dessus).
      { to: '/parametres/gammes', label: 'Gammes & marques', icon: <Layers size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // PACT140 — Objets métier personnalisés (l'écran des enregistrements
      // `/objets/:code` s'atteint depuis cette page, un lien par objet).
      { to: '/parametres/objets-personnalises', label: 'Objets personnalisés', icon: <Boxes size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
      // WIR270 — vue transverse des fichiers de la société (FG10).
      { to: '/parametres/pieces-jointes', label: 'Pièces jointes', icon: <Paperclip size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // WIR282 — plans de commission (XSAL6), gatés responsable/admin.
      { to: '/parametres/plans-commission', label: 'Plans de commission', icon: <BadgePercent size={17} strokeWidth={1.75} aria-hidden="true" />, ...LECTURE_COMMISSION },
      // NTUX7 — corbeille transverse (nav ET route ensemble, motif PACT150).
      { to: '/parametres/corbeille', label: 'Corbeille', icon: <Trash2 size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // NTUX27 — réglages UX par tenant (nav ET route ensemble, motif PACT150).
      { to: '/parametres/ux', label: 'UX', icon: <Settings size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // NTOBS5 — nav ET route ensemble (motif PACT150).
      { to: '/parametres/sauvegardes', label: 'Sauvegardes', icon: <DatabaseBackup size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // NTOBS7 — nav ET route ensemble (motif PACT150).
      // APUB1 — Directeur/Administrateur seulement (l'historique sert le jeton du ZIP).
      { to: '/parametres/export-reversibilite', label: 'Export de réversibilité', icon: <HardDriveDownload size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
      // NTOBS8 — nav ET route ensemble (motif PACT150).
      { to: '/parametres/limites-usage', label: 'Limites & usage', icon: <Gauge size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // NTOBS11 — nav ET route ensemble (motif PACT150).
      { to: '/parametres/etat-dependances', label: 'État des dépendances', icon: <Cable size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // NTOBS16 — nav ET route ensemble (motif PACT150).
      { to: '/parametres/sla', label: 'SLA', icon: <ShieldCheck size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // NTOBS21 — nav ET route ensemble (motif PACT150).
      { to: '/parametres/fiabilite-reglages', label: 'Réglages fiabilité', icon: <Settings size={17} strokeWidth={1.75} aria-hidden="true" />, ...LECTURE_FIABILITE },
      // NTOBS19 — création réservée Directeur/Administrateur côté serveur
      // (`IsDirecteurOrAdmin`, core/maintenance_windows.py) — nav ET route
      // ensemble (motif PACT150).
      { to: '/parametres/maintenance', label: 'Fenêtre de maintenance', icon: <AlertTriangle size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
      // MSGACC1 — nav ET route ensemble (motif PACT150).
      { to: '/parametres/messages-accueil', label: 'Messages d’accueil', icon: <Sun size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['responsable', 'admin'] },
      // NTOBS33 — nav ET route ensemble (motif PACT150). Réservé admin (le
      // serveur exige Directeur/Administrateur, IsDirecteurOrAdmin).
      { to: '/parametres/historique-statut', label: 'Historique brut (statuts)', icon: <History size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ['admin'] },
    ],
  },
  routes: [
    { path: '/parametres', component: ParametresEntreprise, roles: ['responsable', 'admin'] },
    { path: '/parametres/export', component: ExportSauvegarde, roles: ['admin'] },
    { path: '/parametres/notifications', component: NotificationsPreferences },
    { path: '/parametres/alertes-kpi', component: KpiAlertesPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/vues', component: VuesConfigurationPage, roles: ['admin'] }, // ADRG82
    { path: '/parametres/playbooks', component: Playbooks, ...LECTURE_PLAYBOOKS },
    { path: '/parametres/achats', component: AchatsParametresPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/achats/cloture', component: ClotureAchatsWizardPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/gammes', component: GammesMarquesPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/tiers-doublons', component: TiersDoublonsPage, roles: ['admin'] },
    { path: '/parametres/ia', component: IaDiagnostic, roles: ['admin'] },
    { path: '/parametres/objets-personnalises', component: ObjetsPersonnalisesPage, roles: ['admin'] },
    { path: '/parametres/pieces-jointes', component: PiecesJointesPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/plans-commission', component: PlansCommissionPage, ...LECTURE_COMMISSION },
    { path: '/parametres/corbeille', component: CorbeillePage, roles: ['responsable', 'admin'] },
    { path: '/parametres/ux', component: UxParametresPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/sauvegardes', component: SauvegardesPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/export-reversibilite', component: ExportReversibilitePage, roles: ['admin'] },
    { path: '/parametres/limites-usage', component: LimitesUsagePage, roles: ['responsable', 'admin'] },
    { path: '/parametres/etat-dependances', component: EtatDependancesPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/sla', component: SlaReportPage, roles: ['responsable', 'admin'] },
    { path: '/parametres/fiabilite-reglages', component: ReliabilitySettingsPage, ...LECTURE_FIABILITE },
    { path: '/parametres/maintenance', component: MaintenanceWizard, roles: ['admin'] },
    // MSGACC1 — nav ET route ensemble (motif PACT150).
    { path: '/parametres/messages-accueil', component: MessagesAccueilPage, roles: ['responsable', 'admin'] },
    // NTOBS33 — nav ET route ensemble (motif PACT150).
    { path: '/parametres/historique-statut', component: HistoriqueStatutPage, roles: ['admin'] },
    // Segment dynamique : un SEUL écran générique sert tous les objets. Atteint
    // depuis /parametres/objets-personnalises (un lien « Enregistrements » par
    // objet) — la lecture d'un enregistrement reste ouverte aux rôles autorisés
    // par la permission `custom_object.<code>.voir` côté serveur.
    { path: '/objets/:code', component: CustomObjectRecordsPage },
    // TP-45 — même droit de lecture que le journal d'activité.
    {
      path: '/parametres/journal',
      component: JournalChangementsPage,
      roles: ['responsable', 'admin'],
      perm: 'journal_activite_voir',
    },
    {
      path: '/journal',
      component: Journal,
      roles: ['normal', 'responsable', 'admin'],
      perm: 'journal_activite_voir',
    },
  ],
}

export default config
