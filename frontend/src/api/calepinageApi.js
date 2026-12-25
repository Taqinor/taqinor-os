import api from './axios'
import { makeResourceFactory } from './resource'
import { publierMateriel } from './calepinageMateriel'
import { pivot } from './calepinage/_base'
import { projet } from './calepinage/projet'
import { LECTURE_LENTE, simulation } from './calepinage/simulation'
import { sorties } from './calepinage/sorties'

// ACAL316 — l'en-tête If-Match d'une écriture COMPLÈTE du document (obligatoire côté serveur,
// 428 sans lui) : l'empreinte « document » lue, ou l'ETag vide `""` quand le document est vide.
const jetonIfMatch = (empreinte) => ({ headers: { 'If-Match': empreinte || '""' } })

/* ============================================================================
   CAL33 — Client API du module Calepinage autonome (`apps/calepinage`).
   ----------------------------------------------------------------------------
   ARC44 — factory CRUD partagée (`api/resource.js`), JAMAIS un `axios.get`
   direct dans `features/calepinage/`.

   **LA VÉRITÉ EST LE SERVEUR, PAS CE FICHIER.**
   Un autre client d'API du dépôt a longtemps prétendu « publier le contrat que
   le backend enregistre ensuite » : construites en parallèle, les deux lanes
   ont divergé et neuf chemins appelés n'existaient sous AUCUNE route (404
   constatée en production le 03/08/2026). Ce fichier-ci ne rejoue
   pas cette faute : chaque chemin ci-dessous est RECOPIÉ d'une source écrite
   AVANT lui, et son test jumeau (`calepinageApi.test.mjs`) le relit à cette
   source — jamais à une supposition.

   LES DEUX SOURCES, DANS CET ORDRE :
     1. `backend/django_core/apps/calepinage/contract_samples/*.json` (PACT10) —
        la clé `endpoint` de chaque échantillon porte le verbe + le chemin EXACT
        tel qu'il sera enregistré. Ces fichiers ont atterri SEULS sur `main`
        avant toute lane productrice, précisément pour que les deux moitiés du
        contrat ne l'inventent pas chacune de son côté.
     2. `docs/PLAN2.md`, Groupe CAL — pour les actions dont l'agrégat n'a pas
        (encore) d'échantillon : le chemin y est écrit dans le texte de la tâche
        qui l'expose (CAL18 `layout`, CAL19 `roof-image`, CAL20 `versions` +
        `restaurer`, CAL21 `variantes` + `retenir`, CAL23 `moteur/resultat`,
        CAL24 `generer-devis`, CAL25 `sync-devis`, CAL231 `design-context`,
        CAL45 `parametres`).

   UNE SEULE FORME D'URL (décision de structure n°3 du Groupe CAL, et règle n°1
   du README des échantillons) : `/api/django/calepinage/calepinages/<pk>/…`,
   routeur DRF + sous-ressources en `@action` ; les réglages société vivent sous
   `/api/django/calepinage/parametres/`. Aucun autre préfixe n'est servi.

   ÉTAT DU SERVEUR AU MOMENT DE CETTE LANE (à dire, jamais à cacher) :
   `apps/calepinage/` ne porte encore QUE `contract_samples/` — ni `urls.py`, ni
   `views/`. Les routes ci-dessous sont construites en parallèle par les lanes
   backend (CAL4 monte le préfixe, CAL16/CAL17 le CRUD, CAL18-CAL25 les
   actions). C'est exactement la situation que PACT10 organise : le contrat est
   déjà là, les deux moitiés branchent dessus. Tant que `apps/calepinage/urls.py`
   n'existe pas, `scripts/check_api_contract.py` signale ces chemins comme sans
   route serveur — c'est un état TRANSITOIRE attendu, et le test jumeau le dit
   explicitement plutôt que de le masquer.

   AUCUN APPEL RÉSEAU À L'IMPORT : ce module ne fait que DÉCLARER des fonctions.
   ========================================================================== */

// Fabrique CRUD standard sur `/calepinage/<ressource>/`.
const crud = makeResourceFactory(api, '/calepinage')
// J3 — le DÉTAIL agrégé (22 à 42 s mesurés sous charge) est une lecture lente : délai de 60 s, sans
// toast d'expiration (l'écran qui le lit dit lui-même qu'il attend). Remplace le `get` du CRUD partagé.
const detailLent = { get: (id) => api.get(pivot(id), { silencieuxExpiration: true, timeout: 60000 }) }
// `update` du CRUD partagé, plus une `config` axios facultative : l'écran qui RELIT après une réponse perdue y passe
// `{ silencieuxExpiration: true }` et dit lui-même l'issue ; sans elle, le toast d'expiration reste.
const majAvecConfig = { update: (id, corps, { silencieuxExpiration } = {}) => api.patch(pivot(id), corps, { silencieuxExpiration }) }

// CALX37 — corps du POST de duplication d'une variante : `nom` saisi prime ;
// sans lui, un nom dérivé de la source évite un POST refusé pour nom vide.
// Fonction PURE (aucun appel réseau) : la garde CAL33 exige que chaque
// `api.<verbe>(` soit le corps direct d'une fonction fléchée.
// ACAL109 — la copie n'emporte JAMAIS le `resultat` : une simulation décrit la
// conception qui l'a produite, pas sa copie (elle se relance).
export function corpsDeCopieVariante(source, nom) {
  const src = source ?? {}
  const nomFinal = nom || (src.nom ? `${src.nom} (copie)` : 'Copie de variante')
  return { nom: nomFinal, roof_layout: src.roof_layout }
}

const calepinageApi = {
  /* ── Le calepinage lui-même (CAL16 liste + création, CAL17 détail agrégé) ──
     Les filtres de liste sont ceux RÉELLEMENT servis par CAL16 : `lead`,
     `client`, `statut`, `depuis`, `q`. La leçon PV22 est qu'un filtre ignoré
     par le serveur fait ouvrir le mauvais objet — on n'en invente donc aucun
     autre ici. */
  calepinages: {
    // ACAL120 — les SEULES méthodes CRUD servies : un calepinage ne se
    // supprime pas (DELETE/PUT ⇒ 405) — archiver est l'unique geste.
    ...(({ list, get, create, update }) => ({ list, get, create, update }))(crud('calepinages')),
    ...detailLent,
    ...majAvecConfig,

    // CAL199/CAL246 — les calepinages marqués MODÈLE de la société (drapeau
    // `records.Tag`, jamais un champ propre). Lecture pure.
    // Forme de réponse figée par contract_samples/calepinage_modeles.json (ENF15).
    modeles: () => api.get('/calepinage/calepinages/modeles/'),

    // CALA3 — le calepinage OUVERT d'un lead (même prédicat que le refus 409 de création) : `calepinage` nul avec
    // `a_faire: 'rien'` = un ouvert existe mais hors de la vue de l'appelant (jamais nommé). Lecture pure.
    duLead: (lead) => api.get('/calepinage/calepinages/du-lead/', { params: { lead } }),

    // CAL18 — le document `roof_layout` (contrat v2 : CAL232,
    // `contract_samples/roof_layout_v2.schema.json`). GET relit, POST
    // enregistre ; le serveur ne touche que `roof_layout`/`layout_hash` et ne
    // change AUCUN statut.
    layout: (id) => api.get(`${pivot(id)}layout/`, { silencieuxExpiration: true, timeout: 60000 }), // J3 : lecture lente du démarrage
    // ACAL364 — plus aucun écran n'écrit le document entier par `layout/` hors de l'atelier
    // (qui passe par `enregistrerLayoutCalepinageConditionnel`, If-Match) : la clé sans appelant est retirée.
    // CAL19 — l'image d'aperçu de toiture, stockée par le MÊME chemin que les
    // ventes (MinIO + URL présignée) ; aucun second chemin de stockage.
    // `corps` est un FormData : on laisse axios poser sa frontière multipart.
    envoyerImage: (id, corps, config) => api.post(`${pivot(id)}roof-image/`, corps, config),

    // CAL52 — les photos de site (drone/oblique/sol), MÊME magasin que
    // `roof-image`. `corps` est un FormData (photo, genre, prise_le, legende).
    photos: (id) => api.get(`${pivot(id)}photos/`, { silencieuxExpiration: true, timeout: 60000 }), // J3 : lecture lente du relevé
    // `idempotencyKey` (choisie AVANT le premier envoi, la même au rejeu de la file) part en `Idempotency-Key` : une
    // réponse perdue puis renvoyée rend la photo déjà rangée, jamais une seconde. Sans clé, l'appel reste celui d'avant.
    ajouterPhoto: (id, corps, { idempotencyKey } = {}) => api.post(`${pivot(id)}photos/`, corps, {
      suppressErrorToast: true, ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
    }), // l'écran dit le refus
    // CAL53 — le calage (4 coins [latitude, longitude]) d'UNE photo de site,
    // rechargé tel quel à la réouverture. `null` efface le calage.
    calerPhoto: (id, photoId, coins) =>
      api.patch(`${pivot(id)}photos/${photoId}/calage/`,
        { calage: coins ? { coins } : null }),
    // ACAL203 — corriger (genre, prise_le, legende) ou retirer une photo de site
    // (ACAL202 : PATCH → {photo, photos} ; DELETE → {photos}).
    modifierPhoto: (id, photoId, corps) =>
      api.patch(`${pivot(id)}photos/${photoId}/`, corps),
    supprimerPhoto: (id, photoId) =>
      api.delete(`${pivot(id)}photos/${photoId}/`),

    // CAL20 — historique. La restauration REJOUE une version en en créant une
    // NOUVELLE : jamais une réécriture, jamais une suppression d'historique.
    // Forme figée par contract_samples/calepinage_versions_liste.json (ENF15).
    versions: (id) => api.get(`${pivot(id)}versions/`),
    restaurerVersion: (id, versionId) =>
      api.post(`${pivot(id)}versions/${versionId}/restaurer/`),

    // CAL21 — variantes. `retenir` est une ACTION (elle dé-retient la
    // précédente), jamais un PATCH de ressource.
    // ACAL109 — la clé `variantes` (GET liste brute, sans appelant) est
    // retirée : la liste se lit par `comparer()`. La route serveur reste décrite par
    // contract_samples/calepinage_variantes_liste.json (ENF15).
    // T4-X9-010 — `config` (ex. `{ suppressErrorToast: true }`) : l'écran dit le refus sous « Retenir », le toast ne le répète pas.
    retenirVariante: (id, varianteId, config) =>
      api.post(`${pivot(id)}variantes/${varianteId}/retenir/`, undefined, config),
    // R104-10 — l'inverse : la conception d'avant « Retenir » revient (contrat calepinage_variante_ne_plus_retenir.json).
    nePlusRetenirVariante: (id, varianteId, config) =>
      api.post(`${pivot(id)}variantes/${varianteId}/ne-plus-retenir/`, undefined, config),

    // CALX37 — créer une variante (`services.creer_variante`, déjà servi par
    // `POST variantes/`) : `corps` porte `nom`/`roof_layout`/`resultat`, un nom
    // vide est refusé CÔTÉ ÉCRAN avant tout appel (la garde serveur existe
    // aussi, elle n'est jamais la seule).
    creerVariante: (id, corps) => api.post(`${pivot(id)}variantes/`, corps),

    // CALX37 — dupliquer : AUCUNE action serveur dédiée n'existe, c'est un
    // geste d'écran qui relit le détail complet de la source (`roof_layout`/
    // `resultat`, que le comparatif ne publie pas) puis crée une variante
    // neuve avec ce contenu. `nom` (saisi par l'utilisateur) prime ; sans lui,
    // un nom dérivé de la source évite un POST refusé pour nom vide.
    // Lecture de la variante : contract_samples/calepinage_variante_detail.json (ENF15).
    dupliquerVariante: (id, varianteId, nom) =>
      api.get(`${pivot(id)}variantes/${varianteId}/`)
        .then((res) => api.post(`${pivot(id)}variantes/`, corpsDeCopieVariante(res?.data, nom))),

    // CAL21 — comparatif des variantes, conforme à
    // `contract_samples/variantes_comparer.json`. Les ÉCARTS viennent du
    // serveur : un écran ne les recalcule jamais.
    comparer: (id) => api.get(`${pivot(id)}comparer/`, { silencieuxExpiration: true, timeout: 60000 }), // l'écran dit lui-même l'échec

    // CAL243 — les équipements RETENUS et leur complétude de fiche
    // (`contract_samples/calepinage_equipements.json`). Lecture PURE : aucune
    // clé de prix d'achat ni de marge n'y transite (gardé par CAL122).
    equipements: (id) => api.get(`${pivot(id)}equipements/`),

    // CAL92/93 — le profil d'horizon PVGIS du site (`printhorizon`),
    // contrat `contract_samples/calepinage_horizon.json`. Lecture PURE :
    // n'enregistre rien — `HorizonPanel.jsx` persiste ensuite le profil
    // choisi via `layout`/`enregistrerLayoutCalepinage` (CAL18).
    horizon: (id) => api.get(`${pivot(id)}horizon/`),

    // CAL159 — le dimensionnement du pompage (puits, besoin, réservoir,
    // courbe + point de fonctionnement, 12 volumes mensuels, pompe/variateur),
    // contrat `contract_samples/calepinage_pompage.json`. POST parce que
    // l'entrée est une SAISIE ; le serveur n'écrit RIEN.
    pompage: (id, corps) => api.post(`${pivot(id)}pompage/`, corps),

    // CAL244 — le résultat retenu du calepinage
    // (`contract_samples/calepinage_resultat.json`).
    resultat: (id) => api.get(`${pivot(id)}resultat/`, { silencieuxExpiration: true, timeout: 60000 }), // J3 : lecture lente du démarrage

    /* CAL125 — l'ENTRÉE du calcul électrique. Le matériel est DÉSIGNÉ et les
       longueurs/températures sont SAISIES ; la réponse est le `resultat`
       recalculé. CAL234 y fait voyager `affectation_manuelle` : c'est LÀ, et
       là seulement, qu'une affectation faite à la main est ENREGISTRÉE. */
    // ACAL1644 — `config` (ex. `{ suppressErrorToast: true }`) : l'écran qui dit le refus sous le champ coupe le toast global.
    enregistrerEntreeElectrique: (id, corps, config) =>
      api.post(`${pivot(id)}entree-electrique/`, corps, config).then((res) => { publierMateriel(id); return res }),

    /* CAL128 — le VERDICT à chaud, sans rien persister (garde en lecture).
       CAL234 : l'atelier y envoie l'affectation PROPOSÉE sous la MÊME clé
       `affectation_manuelle`, et lit les bloquants NOMMÉS (contrainte, pan,
       chaîne) avant de décider d'enregistrer. */
    evaluerElectrique: (id, corps) =>
      api.post(`${pivot(id)}evaluer-electrique/`, corps),

    // CAL195 — le schéma unifilaire du calepinage, en SVG inline. Le SVG est
    // composé PAR LE SERVEUR (même moteur que le devis, `core.electrique`) :
    // l'écran l'affiche, il ne dessine rien. `svg: null` + `bloquants` quand
    // la conception ne permet pas de dessiner — jamais un schéma approximatif.
    schemaUnifilaire: (id, config) => api.get(`${pivot(id)}schema-unifilaire/`, config),

    // CAL247 — les dossiers réglementaires
    // (`contract_samples/dossiers_reglementaires.json`).
    dossiersReglementaires: (id) => api.get(`${pivot(id)}dossiers-reglementaires/`),

    // CAL231 — le contexte de conception (pin/contour/ville résolus par le
    // serveur, CAL15) : toutes les clés toujours présentes, nulles si la source
    // manque. Aucune coordonnée devinée côté écran.
    // ACON80 — `params` = `{devis}` d'un devis porté par une VARIANTE : le contexte
    // sert alors `variante` et le document de la variante (calepinage_design_context.json).
    designContext: (id, params) => api.get(`${pivot(id)}design-context/`, { silencieuxExpiration: true, timeout: 60000, params }), // ACAL1351 : lecture lourde (cf. LECTURE_LENTE)

    // SOLMVP15 — `importer-contour-ao` (CAL240), venu de AO, est retiré. Le
    // contour de l'atelier reste `roof_layout.outline` (v2), posé par le tracé
    // sur carte.

    // CAL24/CAL25 — le devis. Le chemin canonique de création vit dans
    // `apps/ventes/services` et n'est pas doublé : ces deux actions l'appellent.
    // RÈGLE #4 : aucune ligne de devis n'est fabriquée ici, aucun PDF n'est
    // produit, aucun statut n'est écrit par l'écran.
    // T4-X5-007 — `config` (ex. `{ suppressErrorToast: true }`) : l'écran qui dit lui-même le refus coupe le toast global.
    // ACAL1946 — une génération dure (≈ 25 s pour un refus, plus pour un devis) : délai propre de 120 s, et
    // `idempotencyKey` (une par demande, la même au renvoi) part en `Idempotency-Key` : jamais deux devis.
    genererDevis: (id, corps, { idempotencyKey, ...config } = {}) => api.post(`${pivot(id)}generer-devis/`, corps, {
      silencieuxExpiration: true, timeout: 120000, ...config, // parametres-requete:
      // ACAL2145 (B3) — les en-têtes déjà posés (passe-outre du Directeur) restent : la clé s'y AJOUTE.
      ...(idempotencyKey ? { headers: { ...config.headers, 'Idempotency-Key': idempotencyKey } } : {}) }),
    // Lot 69 (A3/A7) — créer la version suivante d'un devis dure plus que les 20 s globaux sur une pile chargée : délai
    // long des lectures lourdes (60 s) par défaut, pour CHAQUE écran qui met à jour le devis ; l'appelant peut le surcharger.
    // parametres-requete: (aucun — `config` est la config axios : délai, toast coupé ; jamais des paramètres de requête)
    syncDevis: (id, corps, config) => api.post(`${pivot(id)}sync-devis/`, corps, { timeout: 60000, ...config }),

    ...sorties,

    ...simulation,

    // CALX109 — les modules que la société peut RÉELLEMENT poser, avec les
    // cotes de leur fiche technique (`views/modules_disponibles.py`, contrat
    // `calepinage_modules_disponibles.json`). L'atelier 3D ne connaissait
    // qu'un module écrit en dur : cette lecture lui sert le catalogue, dans
    // la forme EXACTE du catalogue `modules[]` du document v2 (CALX82), donc
    // sans traduction de clés. Une fiche incomplète est LISTÉE avec son motif
    // et n'est pas sélectionnable ; une liste vide porte son propre motif —
    // l'écran affiche CEUX-LÀ, il n'en invente aucun.
    modulesDisponibles: (id, config = {}) => api.get(`${pivot(id)}modules-disponibles/`, config), // T4-U4-026 : `config`
    // ACAL600 — une variante par module coché (1 à 3 `produit-<id>` servis par
    // `modulesDisponibles`), contrat `calepinage_variantes_par_module.json` ;
    // 400/409 nomment `modules`.
    variantesParModule: (id, modules) => api.post(`${pivot(id)}variantes-par-module/`, { modules }),

    // CALX107 — le FICHIER du plan de fond : son URL servie (pré-signée, même
    // magasin que les photos de site) et sa taille en PIXELS NATURELS
    // (`views/plan_importe.py`, contrat `calepinage_plan_importe.json`).
    // L'atelier sait peindre le calque de fond mais ne parle jamais à Django :
    // c'est l'écran qui va chercher la pièce jointe que le document désigne
    // (`underlay.attachmentId`) et la lui redonne. Une taille illisible vaut
    // `null` avec son motif — l'écran affiche CELUI-LÀ, il n'invente aucune
    // étendue.
    planImporte: (id) => api.get(`${pivot(id)}plan-importe/`),

    // CALX302 — dépose une image PRODUITE PAR LE NAVIGATEUR (carte de
    // chaleur d'ombrage, diagramme de pertes, rendu 3D). `genre` : un des
    // trois admis (`ombrage`, `sankey`, `plan3d`), `fichier` : une data-URL
    // base64 (`documents/deposerImage.js` la produit depuis un Blob) — le
    // serveur refuse tout le reste en NOMMANT le champ fautif (jamais une
    // confiance au type déclaré par le navigateur).
    deposerImageDocument: (id, { genre, fichier }) =>
      api.post(`${pivot(id)}image-document/`, { genre, fichier }),

    // CALX320 — l'inventaire des NEUF documents du lot 6 (CALX291/321/322),
    // contrat `contract_samples/calepinage_documents.json`, DISTINCT de
    // `sorties()` ci-dessus : chaque pièce porte `manque[]` (le champ NOMMÉ
    // qui manque, jamais une phrase générique) et `versions[]` (l'historique
    // retrouvable, la plus récente d'abord). C'est CET inventaire que
    // `documents/PanneauDocuments.jsx` consomme désormais — lecture PURE,
    // même discipline que `sorties()`.
    documents: (id) => api.get(`${pivot(id)}documents/`),

    // CALX320 — le téléchargement GÉNÉRIQUE d'UN document de l'inventaire
    // `documents()` ci-dessus : MÊME geste que `telechargerSortie`
    // (`endpoint` vient TOUJOURS de l'entrée servie, jamais reconstruit),
    // nommé à part — un document du lot 6 n'est pas une sortie technique.
    // `params` (`{langue}`) n'accompagne que les pièces multilingues de
    // LANGUES_PAR_DOCUMENT (services/documents) — leurs routes, pour la garde
    // check_frontend_query_params.py :
    // chemins-requete: /calepinage/calepinages/{id}/rapport-etude.pdf/ /calepinage/calepinages/{id}/rapport-ombrage.pdf/ /calepinage/calepinages/{id}/diagramme-pertes.svg/ /calepinage/calepinages/{id}/diagramme-energie.svg/
    telechargerDocument: (endpoint, params, options) =>
      api.get(endpoint, { responseType: 'blob', params,
        ...(options?.suppressErrorToast ? { suppressErrorToast: true } : {}),
        ...(options?.timeout ? { timeout: options.timeout } : {}) }),

    ...projet,

    // ACAL82 — persiste le système de fixation CHOISI (ACAL81, contrat
    // `calepinage_fixation_bom.json` › `fixation_post`) : `{systeme_id|null}`
    // → `{systeme, systeme_source}` ; `null` retire le choix.
    appliquerFixation: (id, corps) => api.post(`${pivot(id)}fixation/`, corps), // ACAL

    // ACAL238 — joindre (multipart `{dossier, piece, fichier}`) ou retirer
    // (`{dossier, piece, retirer: true}`) une pièce d'un dossier réglementaire
    // (contrat `dossiers_reglementaires.json` › `joindre_piece`).
    joindrePiece: (id, corps) => api.post(`${pivot(id)}joindre-piece/`, corps), // ACAL

    // ACAL149 — la RELECTURE de l'entrée électrique enregistrée + le matériel
    // résolu et les candidats (contrat `calepinage_entree_electrique.json`).
    // Le POST reste `enregistrerEntreeElectrique` (au-dessus).
    // Lectures LOURDES (souvent plus de 20 s sur une pile chargée) : le délai des lectures lourdes.
    entreeElectrique: (id, config) => api.get(`${pivot(id)}entree-electrique/`, { timeout: LECTURE_LENTE.timeout, ...config }),
    // ACAL617 (contrat calepinage_configurations_onduleur.json) — l'onduleur retenu et ses deux voisins, évalués à chaud ; lecture pure.
    configurationsOnduleur: (id) => api.get(`${pivot(id)}configurations-onduleur/`, { timeout: LECTURE_LENTE.timeout }), // ACAL
    // ACAL628 (contrat calepinage_controle_chaine.json) — le verdict d'UNE chaîne sans dessin ; rien n'est écrit.
    controleChaine: (corps) => api.post('/calepinage/calepinages/controle-chaine/', corps), // ACAL
    // ACAL631 (contrat calepinage_import_affectation.json) — un plan de chaînes CSV verdicté ; rien n'est enregistré.
    importerAffectation: (id, csv) => api.post(`${pivot(id)}importer-affectation/`, { csv }), // ACAL

    // ACAL161 — l'ÉDITION du schéma unifilaire (libellés et repères par clef de bloc ;
    // `null` efface une rubrique). Le serveur fusionne clé par clé (ACAL160) et renvoie le
    // MÊME document que le GET `schemaUnifilaire`, édition appliquée.
    enregistrerEditionSld: (id, edition, config) => api.post(`${pivot(id)}schema-unifilaire/`, edition, config),

    // ACAL222 — la REMISE explicite d'un document (`{code, langue}`) : 201
    // nouvelle version, 200 `deja_remise` (même empreinte des entrées), 400
    // sous le champ nommé (contrat `calepinage_documents.json` › `remise`).
    // L62A-G2-03 — `options` : le délai des téléchargements (OPTIONS_TELECHARGEMENT, 120 s) ; la remise rend le document.
    // parametres-requete: (aucun — `options` est la config axios : délai, toast coupé ; jamais des paramètres de requête)
    remettreDocument: (id, corps, options) => api.post(`${pivot(id)}remettre-document/`, corps, options), // ACAL
    // ACAL223 — une pièce de méthode POST (dossier de fin de chantier) : l'`endpoint` vient
    // TOUJOURS de l'entrée servie ; `params` (ex. `{langue}`) voyagent en query.
    // chemins-requete: /calepinage/calepinages/{id}/dossier-fin-chantier/
    // parametres-requete: (aucun — la seule pièce POST est appelée sans `params` ; `options` est la config axios)
    declencherDocument: (endpoint, params, options) => api.post(endpoint, null, { params, ...options }), // ACAL
    // ACAL223 — l'aperçu HTML EXACT d'une pièce (`apercu-document?code=&langue=`), texte brut.
    // Réponse text/html décrite par contract_samples/calepinage_apercu_document.json (ENF15).
    apercuDocument: (id, code, params) => api.get(`${pivot(id)}apercu-document/`, // ACAL
      { responseType: 'text', params: { code, ...params } }),
    // ACAL23 — contrat calepinage_layout_section.json (ACAL1/ACAL22). L'écriture COMPLÈTE
    // porte l'empreinte « document » lue au boot (ou rendue par la dernière écriture) dans
    // l'en-tête If-Match : un document modifié ailleurs répond 409 `document_modifie`, rien
    // n'est écrasé. Sans empreinte connue : l'ETag vide (ACAL316 — l'en-tête est obligatoire).
    // T4-U4-027 — `config` (ex. `{ suppressErrorToast: true }`) : l'écran qui dit lui-même le refus coupe le toast global.
    enregistrerLayoutCalepinageConditionnel: (id, corps, empreinte, config = {}) => api.post( // ACAL
      // parametres-requete: (aucun — `config` est la config axios : délai, toast coupé ; jamais des paramètres de requête)
      `${pivot(id)}layout/`, corps, { ...jetonIfMatch(empreinte), ...config }),
    // ACAL23 — l'écriture d'UNE section (`{cle, valeur | zone_id + champs, base_empreinte}`).
    // Réponse perdue : l'écran relit et parle seul (`useDocumentCalepinage.js`).
    enregistrerSectionLayout: (id, corps) => api.post(`${pivot(id)}layout/section/`, corps, { silencieuxExpiration: true }), // ACAL
    // ACAL192 (D-ACAL-13, contrat calepinage_design_context.json › geometrie.derive) — le GPS
    // du lead a été corrigé après le tracé : le SERVEUR translate toute la géométrie (nouvelle
    // version) ou acquitte la dérive (`repereAcquitte`). Aucune translation côté navigateur.
    recentrerSurLead: (id) => api.post(`${pivot(id)}recentrer-sur-lead/`, {}), // ACAL
    garderRepere: (id) => api.post(`${pivot(id)}garder-repere/`, {}), // ACAL
    // ACAL207 (D-ACAL-28, contrat calepinage_releve.json › appliquer_cote) — `{zone_id,
    // cote_index, longueur_m}` → `{roof_layout, version}` : le SERVEUR recale le côté choisi
    // par homothétie (400 nommé : cote à confirmer, pan croisé ; 409 : verrou).
    appliquerCoteReleve: (id, releveId, corps) => api.post( // ACAL
      `${pivot(id)}releve/${releveId}/appliquer-cote/`, corps),
    // ACAL66 — la DÉCISION sur une suggestion de pente IGN, par le serveur (ACAL65) :
    // `{operation: 'proposer' | 'accepter' | 'refuser', zone_id?, base_empreinte}`. La
    // suggestion est persistée dans le pan (« pente du terrain »), jamais recopiée dans
    // la pente du pan (D-ACAL-19). 409 `document_modifie` si le jeton est périmé.
    decisionSuggestionPente: (id, corps) => api.post(`${pivot(id)}suggestions-pente/`, corps), // ACAL
    // ACAL73 — le téléversement d'une IMAGE de plan (PNG/JPEG) comme fond du document
    // (ACAL72) : `corps` est un FormData (`fichier`, `base_empreinte`) — axios pose sa
    // frontière multipart. Le serveur écrit `underlay` par section et rend `{underlay,
    // empreinte_document}` ; 409 `document_modifie` si le jeton est périmé.
    envoyerFondPlan: (id, corps) => api.post(`${pivot(id)}fond-plan/`, corps), // ACAL
    // ACAL535 (contrat calepinage_suggestion_pente.json › relief) — « Lire la pente sur un relief
    // de drone » : `corps` est un FormData (`relief` = GeoTIFF WGS84, `base_empreinte`, `zone_id?`).
    // Réponse de `suggestions-pente/` (`roof_layout`, `empreinte_document`) ; la suggestion garde
    // sa source « relief fourni par l'installateur », jamais recopiée dans la pente du pan.
    // 400 nommant `relief` (illisible, en mètres) ; 409 `document_modifie` si le jeton est périmé.
    suggestionPenteRelief: (id, corps) => api.post(`${pivot(id)}suggestions-pente-relief/`, corps), // ACAL
    // ACAL109 — renommer (PATCH `{nom}`) et supprimer une variante ; le refus
    // serveur (variante RETENUE) est affiché tel quel par l'écran.
    modifierVariante: (id, varianteId, corps) => api.patch(`${pivot(id)}variantes/${varianteId}/`, corps), // ACAL
    supprimerVariante: (id, varianteId) => api.delete(`${pivot(id)}variantes/${varianteId}/`), // ACAL
    // ACAL113 (D-ACAL-17, contrat calepinage_simulation.json › corps_variante) — simuler UNE
    // variante : le résultat est écrit SUR LA VARIANTE (202 + job, suivi par useSuiviJob).
    simulerVariante: (id, varianteId) => api.post(`${pivot(id)}simuler/`, { variante_id: varianteId, forcer: true }), // ACAL
    // ACAL268 — retirer le relevé de pose d'un pan (ligne ORPHELINE comprise) :
    // DELETE pose-reelle/<zone_id>/ → 204 ; 404 {detail} sans relevé
    // (contrat calepinage_asbuilt_ecarts.json › delete_pose_reelle).
    supprimerPoseReelle: (id, zoneId) => api.delete(`${pivot(id)}pose-reelle/${encodeURIComponent(zoneId)}/`), // ACAL — libellés hérités (« Toit N/E », « Pan 1.2 ») encodés
    // ACAL311 — la consommation PROPOSÉE par le serveur (ACAL310, contrat
    // calepinage_consommation_proposee.json) : LECTURE PURE, `{consumption, kwh_annuel,
    // courbe24, saisons, avertissements}` ; 400/409 nomment le champ, 404 lead absent.
    proposerConsommation: (id, corps) => api.post(`${pivot(id)}consommation/proposer/`, corps), // ACAL
    // ACAL840 (contrat calepinage_consommation_photo_facture.json, ACAL839) — LIRE une photo de facture :
    // GET = la lecture est-elle ouverte ? ; POST multipart `fichier` = lignes `{mois: null, kwh}` à
    // confirmer (rien n'est écrit, la photo n'est pas stockée).
    lireFactureDisponible: (id) => api.get(`${pivot(id)}consommation/lire-facture/`), // ACAL
    lireFactureConsommation: (id, corps) => api.post(`${pivot(id)}consommation/lire-facture/`, corps), // ACAL
    // ACAL469 — le BALAYAGE d'un pan libre (contrat calepinage_balayage.json) : 202 + job,
    // suivi par `moteur.resultat(jobId)` ; rien n'est écrit au calepinage.
    balayer: (id, corps) => api.post(`${pivot(id)}balayage/`, corps), // ACAL
    // ACAL488 (contrat calepinage_detection_toit.json) — la détection du toit : GET = disponibilité,
    // POST multipart (`image`, `emprise` JSON, `origine`) = PROPOSITION « à confirmer », jamais écrite ;
    // `config.signal` (AbortController) coupe l'attente.
    detectionToitDisponible: (id) => api.get(`${pivot(id)}detection-toit/`), // ACAL
    detectionToit: (id, corps, config) => api.post(`${pivot(id)}detection-toit/`, corps, config), // ACAL
    // ACAL466 (contrat calepinage_pente_terrain.json) — pente et orientation du RELIEF sous un champ au sol
    // (Copernicus GLO-30) : lecture pure ; `pente_deg: null` + `motif` quand le relief n'est pas lisible.
    penteTerrain: (id, surface) => api.get(`${pivot(id)}pente-terrain/`, { params: { surface } }), // ACAL
    // ACAL719 (contrat calepinage_soleil_legal.json, ACAL730) — l'écart heure légale − heure solaire d'un jour
    // (`params = {date}` AAAA-MM-JJ) : 409 `{site.fuseau|site.pin: [motif]}` quand le site ne le permet pas.
    soleilLegal: (id, params, config = {}) => api.get(`${pivot(id)}soleil-legal/`, { params, ...config }), // ACAL ; T4-U4-015 : `config`
  },

  /* ── Le moteur, porte HTTP NEUTRE (CAL22/CAL23) ──────────────────────────
     `calculer` rend soit le résultat, soit 202 `{job_id}` au-delà du seuil de
     coût (CAL23) ; `resultat(jobId)` suit alors le travail de fond. Une seule
     file, un seul `kind` — jamais une seconde. */
  moteur: {
    calculer: (corps) => api.post('/calepinage/moteur/calculer/', corps),
    // `pose` (contrat `pose.json`) : le relevé voyage sous `demande`, la
    // réponse porte la pose ET son régime de preuve.
    pose: (corps) => api.post('/calepinage/moteur/pose/', corps),
    // Suivi en fond : un délai dépassé ne montre aucun message (le suivi relit seul), comme `resultat/` plus haut.
    resultat: (jobId) => api.get(`/calepinage/moteur/resultat/${jobId}/`, { silencieuxExpiration: true }),
  },

  /* ── Réglages société (CAL45) ────────────────────────────────────────────
     UN enregistrement par société, sections JSON. Singleton : pas de `<pk>`,
     GET pour lire, PUT pour écrire. À vide, le serveur garde le comportement
     actuel — aucune valeur par défaut n'est inventée côté écran. */
  parametres: {
    get: () => api.get('/calepinage/parametres/'),
    // ACAL1434 — `{ suppressErrorToast: true }` : l'écran qui pose le refus
    // SOUS le champ coupe le toast de l'intercepteur (sinon dit deux fois).
    update: (corps, config) => api.put('/calepinage/parametres/', corps, config),

    // D-ACAL-374 — le facteur d'émission du réseau (valeur, date, source) :
    // contract_samples/calepinage_facteur_co2.json.
    facteurCo2: () => api.get('/calepinage/parametres/facteur-co2/'),
    enregistrerFacteurCo2: (corps, config) => api.put('/calepinage/parametres/facteur-co2/', corps, config),

    // ACAL960 — le catalogue du matériel de la société (modules, onduleurs,
    // optimiseurs ACTIFS, sans prix, favoris marqués) pour COCHER les favoris
    // de la Bibliothèque. Route de l'objet métier (`detail=False`), droit
    // `calepinage_voir`. Forme : contract_samples/calepinage_catalogue_materiel.json.
    catalogueMateriel: () => api.get('/calepinage/calepinages/catalogue-materiel/'),

    // ACAL133 — « Tout recalculer » après un changement de réglage société :
    // relance en tâche de fond chaque simulation périmée de la société
    // (`views/parametres.py::RecalculerSimulationsView`, ACAL134). Rend 202
    // `{soumis, jobs: [{calepinage, job_id}], hors_portee, reste, suivant}` — au plus
    // 200 par appel ; lot 40 : l'appel suivant passe `{ apres: suivant }` et reprend après.
    recalculerSimulations: (corps) => api.post('/calepinage/parametres/recalculer-simulations/', corps),

    // CALX29 — suggestion de pente par LiDAR IGN (France seule,
    // `services/lidar_ign.py`). GET est une LECTURE LOCALE : elle dit si le
    // service est offert à la société de l'appelant SANS émettre de requête
    // sortante, même quand il l'est — c'est elle qui commande l'affichage du
    // bouton. POST envoie le document de conception et reçoit une suggestion
    // par pan, jamais persistée côté serveur : c'est l'écran qui accepte ou
    // jette, puis enregistre via `enregistrerLayoutCalepinage` (CAL18).
    // Forme figée par contract_samples/calepinage_suggestion_pente.json (ENF15).
    suggestionPenteDisponible: () => api.get('/calepinage/parametres/suggestion-pente/'),
    suggererPentesIGN: (roofLayout) =>
      api.post('/calepinage/parametres/suggestion-pente/', { roof_layout: roofLayout }),

    // CALX30 — les PROFILS TYPES de consommation de la société (CAL149,
    // `views/consommation.py`, servi sous le préfixe `parametres` parce
    // qu'aucun identifiant de calepinage n'y entre). Le GET sert les profils
    // SAISIS puis les replis ÉTIQUETÉS « hypothèse interne » ; le PUT
    // REMPLACE les profils saisis — un repli n'en est pas un, il n'est donc
    // jamais renvoyé comme une saisie.
    // Forme figée par contract_samples/calepinage_profils_types.json (ENF15).
    profilsTypes: () => api.get('/calepinage/parametres/profils-types/'),
    enregistrerProfilsTypes: (profils) =>
      api.put('/calepinage/parametres/profils-types/', { profils }),

    // ACAL405 — le PROFIL DE DÉPART sourcé (D-ACAL-31, ACAL403, contrat
    // `calepinage_profil_depart.json`). Action de liste de `calepinages` :
    // GET lit, POST remplit les seules clés vides, DELETE retire ce que le
    // profil a posé et qui n'a pas été retouché.
    profilDepart: () => api.get('/calepinage/calepinages/profil-depart/'),
    // `cles` (liste de clés du profil) : ne remplir que celles-là ; sans liste, tout le profil (F4).
    appliquerProfilDepart: (cles) => api.post('/calepinage/calepinages/profil-depart/', Array.isArray(cles) ? { cles } : undefined),
    retirerProfilDepart: () => api.delete('/calepinage/calepinages/profil-depart/'),
  },

  // ACAL — ACAL242 : les GABARITS des dossiers réglementaires de la société
  // (contrat `gabarits_dossier_reglementaire.json`, porte ACAL238). `creer` part
  // en multipart (`FormData` : champs + `pieces_attendues`/`champs` en JSON +
  // `fichier` PDF) ; un 400 nomme le champ fautif, un 409 refuse de supprimer
  // un gabarit utilisé.
  gabarits: {
    liste: () => api.get('/calepinage/gabarits-dossiers/'),
    creer: (corps) => api.post('/calepinage/gabarits-dossiers/', corps),
    modifier: (gabaritId, corps) => api.patch(`/calepinage/gabarits-dossiers/${gabaritId}/`, corps),
    supprimer: (gabaritId) => api.delete(`/calepinage/gabarits-dossiers/${gabaritId}/`),
  },
  // ACAL559 — le catalogue des systèmes de fixation de la société (contrat
  // `calepinage_systemes_fixation.json`, routes ACAL558) ; un 400 nomme le champ
  // par son chemin (`provenance`, `composants[1].source`). ACAL568 : un système
  // porte `controles_pose` (mm, sourcés) ; `bom-fixation/` rend `alertes`.
  systemesFixation: {
    liste: () => api.get('/calepinage/calepinages/systemes-fixation/'),
    creer: (corps) => api.post('/calepinage/calepinages/systemes-fixation/', corps),
    modifier: (systemeId, corps) => api.patch(`/calepinage/calepinages/systemes-fixation/${systemeId}/`, corps),
    supprimer: (systemeId) => api.delete(`/calepinage/calepinages/systemes-fixation/${systemeId}/`),
  },
}

export default calepinageApi
// ACAL3 — contrat calepinage_publication.json (M0)
// ACAL9 — contrat calepinage_entree_electrique.json (M0)
// ACAL9 — contrat calepinage_publication_electrique.json (M0)
// ACAL11 — contrat calepinage_liste.json (M0)
// ACAL12 — contrat calepinage_creation_conflit.json (M0)
// ACAL13 — contrat calepinage_photos.json (M0)
// ACAL15 — contrat gabarits_dossier_reglementaire.json (M0)
// ACAL21 — contrat calepinage_consommation_proposee.json (M0)
// ACAL386 — contrat calepinage_parcours_guide.json (M0)
// ACAL391 — contrat calepinage_detection_toit.json (M0)
// ACAL996 — contrat calepinage_productible_pose.json (M0)
// ACAL611 — contrat calepinage_evaluation_electrique.json (M0)
// ACAL618 / ACAL632 / ACAL677 — clés servies par ce contrat : `chaines`
// (tension par chaîne), `onduleurs_suggeres`, `boucles_dc` (boucles de chaîne).
// ACAL614 — contrat calepinage_configurations_onduleur.json (M0)
// ACAL626 — contrat calepinage_controle_chaine.json (M0)
// ACAL629 — contrat calepinage_import_affectation.json (M0)
// ACAL870 — contrat calepinage_explications.json (M0)
// ACAL856 — contrat calepinage_pret_a_envoyer.json (M0)
// ACAL594 — contrat calepinage_variantes_par_module.json (moitié serveur ; écran ACAL600)
// ACAL557 — contrat calepinage_systemes_fixation.json (M0)
// ACAL201 — l'URL d'un fichier servi par le proxy Django (chemin relatif + origine d'API).
export { urlFichierCalepinage } from '../lib/calage/fichierCalepinage'
