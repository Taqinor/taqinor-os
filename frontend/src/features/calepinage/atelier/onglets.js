import { lazy } from 'react'

/* ============================================================================
   CALX1 — LE REGISTRE DÉCLARATIF DES ONGLETS DE L'ATELIER.
   ----------------------------------------------------------------------------
   CONSTAT QUI JUSTIFIE CE FICHIER. `module.config.jsx` déclarait treize chemins
   profonds (`/calepinage/:id/fiches`, `.../pompage`, `.../plan`…) qu'AUCUN
   `Link` ni `navigate` du dépôt ne visait : treize écrans livrés, servis par le
   routeur, et introuvables par un utilisateur. L'atelier, lui, n'offrait que
   deux liens écrits en dur (variantes, photos). Un écran qu'on ne peut pas
   ouvrir n'existe pas — c'est exactement l'incident du 03/08/2026 que garde
   `scripts/check_ecrans_atteignables.py`.

   SURFACE APPEND-ONLY (décision D-CALX 13, déclarée dans
   `scripts/plan_lanes.py::_APPEND_ONLY_SUFFIXES` par CALX2). Un panneau neuf
   s'AJOUTE **en fin** du tableau `ONGLETS`, sur UNE ligne, terminée par son
   commentaire `// CALX<id>`. Jamais une réécriture, jamais un tri, jamais une
   insertion au milieu : deux lanes qui réordonnent ce fichier se fondent en une
   seule (mesuré : 13 des 16 fusions du groupe CALX venaient de ces surfaces) et
   le conflit de fold est garanti. L'ORDRE D'AFFICHAGE est porté par le champ
   `ordre` — pas par la position dans le tableau —, ce qui permet d'insérer un
   onglet entre deux autres (pas de 10) sans toucher une ligne existante.

   FORME D'UNE ENTRÉE, stable (les lanes suivantes s'y conforment) :
     { cle, libelle, groupe, ordre, composant }
       cle       — segment d'URL, EXACTEMENT celui de la route profonde
                   `/calepinage/:id/<cle>` de `module.config.jsx`, et valeur du
                   paramètre `?onglet=<cle>` de l'atelier ;
       libelle   — le texte affiché sur l'onglet, EN FRANÇAIS (D-CALX 10) ;
       groupe    — l'intertitre sous lequel l'onglet se range dans le rail ;
       ordre     — entier croissant (pas de 10) ; il seul décide de la place ;
       composant — `lazy(() => import('<chemin littéral>'))`. Le chemin reste
                   LITTÉRAL : c'est ce que suit l'analyse statique de
                   `check_ecrans_atteignables.py` (et le découpage de Vite).

   CE FICHIER NE REND RIEN et ne décide de rien d'autre : `atelier/Rail.jsx` le
   lit, l'affiche et monte le composant de l'onglet actif. Les treize routes
   profondes RESTENT servies telles quelles — elles sont les liens profonds qui
   ouvrent le même onglet.
   ========================================================================== */

/** Nom du paramètre d'URL qui pilote l'onglet actif de l'atelier. */
export const PARAM_ONGLET = 'onglet'

/* D-ACAL-197 (ACAL437) — la hauteur réservée par Production et Pertes. Le contenu final n'a pas UNE hauteur (à 1440 × 900 : Pertes 342,
   568 ou 1047 px, Production 470 ou 1596 px) et l'état n'est connu qu'à l'arrivée : la même hauteur est donc portée par le repli du
   rail, par le squelette ET par la carte finale. Plus court, le contenu ne fait rien remonter ; plus long, il grandit sous le bas de
   l'écran. 128 px = haut de la zone (88) + marge basse (16) + écart entre deux blocs (24) : le bloc suivant commence hors de l'écran.
   `hauteurMin` ci-dessous est la SEULE source de ce que le squelette réserve. Schéma (relevé 1 391 px) et Dossiers (le squelette, 192)
   portent la leur. */
export const HAUTEUR_RESERVEE = 'calc(100vh - 128px)'

/* APPEND-ONLY : on ajoute EN FIN, une ligne par panneau, `// CALX<id>` compris. */
export const ONGLETS = [
  { cle: 'plan', libelle: 'Plan importé', groupe: 'Site', ordre: 10, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PlanImporteCalage }))) }, // CALX1
  { cle: 'pente', libelle: 'Pente', groupe: 'Site', ordre: 20, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_SaisiePente }))) }, // CALX1
  { cle: 'terrain', libelle: 'Terrain', groupe: 'Site', ordre: 30, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_ModeTerrain }))) }, // CALX1
  { cle: 'ombriere', libelle: 'Ombrière', groupe: 'Site', ordre: 40, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_Ombriere }))) }, // CALX1
  { cle: 'horizon', libelle: 'Horizon lointain', groupe: 'Site', ordre: 50, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_HorizonPanel }))) }, // CALX1
  { cle: 'course-soleil', libelle: 'Course du soleil', groupe: 'Site', ordre: 60, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_CourseSoleil }))) }, // CALX1
  { cle: 'fiches', libelle: 'Fiches équipements', groupe: 'Système', ordre: 70, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_FichesIncompletes }))) }, // CALX1
  { cle: 'affectation', libelle: 'Affectation des chaînes', groupe: 'Système', ordre: 80, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_AffectationChaines }))), gesteEtape: { etape: 'electrique', libelle: 'Raccorder les panneaux' } }, // CALX1 ; ELEC-EXPERT — geste repris par l'étape Électrique en Expert (rail)
  { cle: 'schema', libelle: 'Schéma unifilaire', groupe: 'Système', ordre: 90, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_SchemaUnifilairePanel }))), hauteurMin: '1390px' }, // CALX1
  { cle: 'pompage', libelle: 'Pompage', groupe: 'Système', ordre: 100, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PompagePanel }))) }, // CALX1
  { cle: 'production', libelle: 'Production', groupe: 'Résultats', ordre: 110, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauProduction }))), hauteurMin: HAUTEUR_RESERVEE }, // CALX1
  { cle: 'pertes', libelle: 'Pertes', groupe: 'Résultats', ordre: 120, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_DiagrammePertes }))), hauteurMin: HAUTEUR_RESERVEE }, // CALX1
  { cle: 'dossiers', libelle: 'Dossiers réglementaires', groupe: 'Dossiers', ordre: 130, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_DossiersReglementaires }))), hauteurMin: '192px' }, // CALX1
  { cle: 'documents', libelle: 'Documents', groupe: 'Dossiers', ordre: 140, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauDocuments }))) }, // CALX19

  { cle: 'postes-pertes', libelle: 'Postes de pertes', groupe: 'Résultats', ordre: 150, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauPertes }))) }, // CALX18
  { cle: 'releve', libelle: 'Relevé terrain', groupe: 'Site', ordre: 160, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauReleve }))) }, // CALX25

  { cle: 'activite', libelle: 'Activité', groupe: 'Dossiers', ordre: 170, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauActivite }))) }, // CALX31
  { cle: 'versions', libelle: 'Versions', groupe: 'Dossiers', ordre: 180, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauVersions }))) }, // CALX36

  { cle: 'masse-lestage', libelle: 'Masse & lestage', groupe: 'Système', ordre: 190, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauMasseLestage }))) }, // CALX17

  { cle: 'series', libelle: 'Séries', groupe: 'Résultats', ordre: 200, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauSeries }))) }, // CALX6

  { cle: 'batterie', libelle: 'Batterie', groupe: 'Résultats', ordre: 210, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauBatterie }))) }, // CALX14

  { cle: 'equipements-electriques', libelle: 'Équipements électriques', groupe: 'Système', ordre: 220, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_EquipementsElectriques }))) }, // CALX222
  { cle: 'cheminement-cables', libelle: 'Cheminement & câbles', groupe: 'Système', ordre: 230, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_CheminementCables }))) }, // CALX229
  { cle: 'raccordement', libelle: 'Raccordement réseau', groupe: 'Système', ordre: 240, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_Raccordement }))) }, // CALX244

  { cle: 'coupe', libelle: 'Coupe', groupe: 'Site', ordre: 65, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_OngletCoupeRangees }))) }, // CALX121

  { cle: 'verdict-electrique', libelle: 'Verdict électrique', groupe: 'Système', ordre: 250, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_VerdictElectrique }))) }, // CALX249

  { cle: 'economie', libelle: 'Économie', groupe: 'Résultats', ordre: 260, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauEconomie }))) }, // CALX289

  { cle: 'approbation', libelle: 'Approbation', groupe: 'Dossiers', ordre: 271, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_Approbation }))) }, // CALX349 (ordre 271 : 270 collisionnait avec « projet » CALX371, fold M5)

  { cle: 'fixation', libelle: 'Fixation', groupe: 'Système', ordre: 195, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_Fixation }))) }, // CALX360
  { cle: 'reprise-visite', libelle: 'Reprise de la visite', groupe: 'Site', ordre: 165, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_RepriseVisite }))) }, // CALX365
  { cle: 'pose-reelle', libelle: 'Pose réelle', groupe: 'Dossiers', ordre: 186, composant: lazy(() => import('./panneauxChantier').then((m) => ({ default: m.P_PoseReelle }))) }, // CALX367 (ordre 186 : 185 collisionnait avec « diff-versions » CALX346, fold M5)
  { cle: 'projet', libelle: 'Projet', groupe: 'Dossiers', ordre: 270, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauProjet }))) }, // CALX371

  { cle: 'diff-versions', libelle: 'Comparer les versions', groupe: 'Dossiers', ordre: 185, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_DiffVersions }))) }, // CALX346

  { cle: 'materiel-electrique', libelle: 'Matériel électrique', groupe: 'Système', ordre: 215, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_MaterielElectrique }))) }, // ACAL149
  { cle: 'saisies-electriques', libelle: 'Saisies électriques', groupe: 'Système', ordre: 216, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_SaisiesElectriques }))) }, // ACAL153
  { cle: 'decisions-electriques', libelle: 'Décisions électriques', groupe: 'Système', ordre: 217, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_DecisionsElectriques }))) }, // ACAL154
  { cle: 'variantes', libelle: 'Comparer les variantes', groupe: 'Résultats', ordre: 205, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_VariantesCompare }))) }, // ACAL409
  { cle: 'photos', libelle: 'Photos du site', groupe: 'Site', ordre: 167, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PhotoSiteCalage }))) }, // ACAL409
  { cle: 'optimiser', libelle: 'Optimiser', groupe: 'Résultats', ordre: 265, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauOptimiser }))) }, // ACAL469
  { cle: 'detection-toit', libelle: 'Détection du toit', groupe: 'Site', ordre: 66, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_PanneauDetectionToit }))) }, // ACAL488
  { cle: 'controle-chaine', libelle: 'Contrôle rapide d’une chaîne', groupe: 'Système', ordre: 218, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_ControleChaine }))) }, // ACAL628
  { cle: 'consommation-mesuree', libelle: 'Consommation mesurée', groupe: 'Résultats', ordre: 289, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_EcartMesures }))) }, // ACAL847
  { cle: 'livre-prevu', libelle: 'Livré et prévu', groupe: 'Résultats', ordre: 290, composant: lazy(() => import('./panneauxAtelier').then((m) => ({ default: m.P_ProductionMesuree }))) }, // ACAL888
]

/**
 * Les onglets dans leur ORDRE D'AFFICHAGE (champ `ordre`, jamais la position
 * dans le tableau : un onglet ajouté en fin peut se placer n'importe où).
 * Renvoie une COPIE — le registre lui-même n'est jamais trié en place.
 */
export function ongletsTries() {
  return [...ONGLETS].sort((a, b) => a.ordre - b.ordre)
}

/** L'onglet portant cette clé, ou `null` — jamais une devinette. */
export function ongletParCle(cle) {
  if (!cle) return null
  return ONGLETS.find((o) => o.cle === cle) ?? null
}

/**
 * L'onglet actif pour une valeur de `?onglet=` :
 *   - absente (ou vide)  → `null` : l'atelier reste EXACTEMENT ce qu'il est
 *     aujourd'hui, le rail est visible et aucun panneau n'est ouvert ;
 *   - connue             → son onglet ;
 *   - INCONNUE           → le PREMIER onglet du rail. Une clé fautive (lien
 *     périmé, faute de frappe) ouvre donc un vrai panneau, jamais un écran
 *     blanc qui laisserait croire que l'atelier est cassé.
 */
export function resoudreOnglet(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return null
  return ongletParCle(valeur) ?? ongletsTries()[0] ?? null
}

/**
 * Les onglets regroupés pour l'affichage : `[{ groupe, onglets: [...] }]`,
 * groupes et onglets dans l'ordre du champ `ordre`.
 */
export function groupesOnglets() {
  const groupes = []
  for (const onglet of ongletsTries()) {
    const dernier = groupes[groupes.length - 1]
    if (dernier && dernier.groupe === onglet.groupe) dernier.onglets.push(onglet)
    else groupes.push({ groupe: onglet.groupe, onglets: [onglet] })
  }
  return groupes
}

/**
 * CALX55 — l'onglet que DÉSIGNE un chemin profond `/calepinage/<id>/<cle>`.
 *
 * Les treize panneaux du registre sont servis à deux adresses : l'onglet de
 * l'atelier (`?onglet=<cle>`) et la route profonde historique, dont le DERNIER
 * segment vaut exactement la clé. C'est ce que lit `atelier/RetourAtelier.jsx`
 * pour savoir d'où l'on revient, sans qu'aucun panneau ait à se nommer.
 *
 * Rend `null` — jamais un onglet par défaut — quand le chemin est l'atelier
 * lui-même (`/calepinage/<id>`) ou quand le dernier segment n'est pas une clé
 * du registre : un fil d'Ariane qui renverrait vers un AUTRE panneau que celui
 * qu'on lit mentirait, et ne rien afficher vaut mieux.
 */
export function ongletParChemin(chemin) { // CALX55
  if (!chemin) return null
  const segments = String(chemin).split('#')[0].split('?')[0].split('/').filter(Boolean)
  if (segments.length < 3) return null
  return ongletParCle(segments[segments.length - 1])
}
