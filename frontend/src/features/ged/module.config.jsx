import { lazy } from 'react'
import { FolderOpen, Tags, Trash2, Files, Link2, ScanLine } from 'lucide-react'
import { appGlyph } from '../../lib/apps/appGlyph'

/* ============================================================================
   UX45-UX47 - Config du module GED (base + avance).
   ----------------------------------------------------------------------------
   S'auto-enregistre via le glob des module.config du dossier features - SANS
   toucher au routeur, a la Sidebar ni a routes.meta. VX153 avait scinde ce
   fichier ("DOCUMENTS - AVANCE") de la section DOCUMENTS codee en dur de
   Sidebar.jsx (qui ne portait que /ged, DocumentsPage) faute de config pour
   l'accueillir. ODY22 unifie : `key` reprend TEL QUEL la cle backend `ged`
   (`apps/ged/apps.py` - avant : `ged_advanced` + un alias dans
   scripts/check_modules.py, desormais inutile mais laisse en place) et
   `nav.items` porte AUSSI /ged en tete - ce module est la porte COMPLETE de
   l'app GED, prete a etre consommee par ODY4 quand la section en dur de
   Sidebar.jsx sera retiree (les deux lanes se rejoignent au meme lot, pas
   besoin d'attendre). /ged reste enregistree dans router/index.jsx
   (DocumentsPage) : pas d'entree `routes` ici pour ce chemin, sous peine de le
   declarer deux fois dans l'arbre du routeur - seuls nav/titles/sectionLabels
   pointent dessus (meme patron que /messages dans
   features/messaging/module.config.jsx). Les 6 ecrans avances restent gates
   responsable/admin ; /ged reste ouvert a tous les roles (identique a la
   route reelle : authLoader seul, aucune restriction de role).

   XGED12 - Ecran "Numeriser" (capture mobile photo -> PDF multi-pages classe
   en GED, cf. frontend/src/features/ged/NumeriserPage.jsx). Meme gating
   responsable/admin que le televerser existant (l'action serveur
   assembler-photos partage la meme permission que televerser/scan-lot).
   ========================================================================== */

const ApprobationPage = lazy(() => import('./advanced/ApprobationPage.jsx'))
const RetentionPage = lazy(() => import('./advanced/RetentionPage.jsx'))
const TagsPage = lazy(() => import('./advanced/TagsPage.jsx'))
const NumeriserPage = lazy(() => import('./NumeriserPage.jsx'))
// DT-04 — tout ce qu'une personne sans compte peut ouvrir ou envoyer.
const LiensOuvertsPage = lazy(() => import('./advanced/LiensOuvertsPage.jsx'))
const AClasserPage = lazy(() => import('./advanced/AClasserPage.jsx'))
const CorbeillePage = lazy(() => import('./advanced/CorbeillePage.jsx'))
// WIR164 — checklist de pièces (XGED8), validation OCR (XGED13), tampons
// société (XGED16) : groupe (a) monté côté backend sans écran jusqu'ici.
const ChecklistPage = lazy(() => import('./advanced/ChecklistPage.jsx'))
// PACT131 — coffres-forts documentaires (GED8), monté côté backend sans
// écran jusqu'ici.
const CoffresPage = lazy(() => import('./advanced/CoffresPage.jsx'))
// PACT132 — règles de dossier (XGED19), action automatique au dépôt.
const ReglesDossierPage = lazy(() => import('./advanced/ReglesDossierPage.jsx'))
// PACT133 — règles d'accès par métadonnée (XGED21), couche ACL dynamique.
const ReglesAclPage = lazy(() => import('./advanced/ReglesAclPage.jsx'))
// PACT136 — routage documentaire automatique (ZGED6).
const RoutagesPage = lazy(() => import('./advanced/RoutagesPage.jsx'))
// PACT137 — planifications de document (XGED15).
const PlanificationsPage = lazy(() => import('./advanced/PlanificationsPage.jsx'))

const ROLES = ['responsable', 'admin']
const TOUS = ['normal', 'responsable', 'admin']

export default {
  key: 'ged',
  order: 80,
  nav: {
    label: 'DOCUMENTS',
    // ODY34 — glyphe d’APP (contrat APX1 `nav.icon`, prioritaire sur
    // `items[0].icon`) : le portail montre le métier du module, jamais
    // l’icône de son premier écran. Unique sur tout le portail — garanti
    // par `lib/apps/appGlyph.test.jsx`.
    icon: appGlyph(Files),
    accent: 'lune', // VX8 — documentaire = accent lune (dérivé)
    // DT-41 (D-PP-13) — le menu s'arrête à ce qui sert. Les autres écrans sont
    // cachés, pas supprimés : routes, titres, données et droits sont inchangés ;
    // en remettre un au menu = lui rendre sa ligne ici (« Numériser », remis le 02/01/2027).
    items: [
      // ODY22 — /ged (DocumentsPage) déjà routé ailleurs (router/index.jsx) :
      // AUCUNE entrée `routes` correspondante ici (voir note d'en-tête).
      { to: '/ged', label: 'Documents', icon: <FolderOpen size={17} strokeWidth={1.75} aria-hidden="true" />, roles: TOUS },
      { to: '/ged/numeriser', label: 'Numériser', icon: <ScanLine size={17} strokeWidth={1.75} aria-hidden="true" />, roles: ROLES },
      { to: '/ged/liens', label: 'Liens ouverts', icon: <Link2 size={17} strokeWidth={1.75} aria-hidden="true" />, roles: TOUS },
      { to: '/ged/corbeille', label: 'Corbeille', icon: <Trash2 size={17} strokeWidth={1.75} aria-hidden="true" />, roles: TOUS },
    ],
  },
  titles: [
    ['/ged/liens', 'Liens ouverts'],
    ['/ged/numeriser', 'Numériser'],
    ['/ged/a-classer', 'À classer'],
    ['/ged/checklist', 'Checklist & tampons'],
    ['/ged/approbation', 'Approbation & signature'],
    ['/ged/retention', 'Rétention & archivage'],
    ['/ged/tags', 'Tags & liens'],
    ['/ged/corbeille', 'Corbeille'],
    ['/ged/coffres', 'Coffres-forts'],
    ['/ged/regles-dossier', 'Règles de dossier'],
    ['/ged/regles-acl', 'Règles ACL métadonnée'],
    ['/ged/routages', 'Routage documentaire'],
    ['/ged/planifications', 'Planifications'],
    ['/ged', 'Documents (GED)'],
  ],
  sectionLabels: { ged: 'Documents (GED)' },
  routes: [
    { path: '/ged/liens', component: LiensOuvertsPage, roles: TOUS },
    { path: '/ged/numeriser', component: NumeriserPage, roles: ROLES },
    { path: '/ged/checklist', component: ChecklistPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
    { path: '/ged/approbation', component: ApprobationPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
    { path: '/ged/retention', component: RetentionPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
    { path: '/ged/tags', component: TagsPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
    { path: '/ged/a-classer', component: AClasserPage, roles: TOUS }, // contextuelle: bouton « À classer » de la page Documents
    { path: '/ged/corbeille', component: CorbeillePage, roles: TOUS },
    { path: '/ged/coffres', component: CoffresPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
    { path: '/ged/regles-dossier', component: ReglesDossierPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
    { path: '/ged/regles-acl', component: ReglesAclPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
    { path: '/ged/routages', component: RoutagesPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
    { path: '/ged/planifications', component: PlanificationsPage, roles: ROLES }, // contextuelle: caché du menu par décision (D-PP-13), données et écran gardés
  ],
}
