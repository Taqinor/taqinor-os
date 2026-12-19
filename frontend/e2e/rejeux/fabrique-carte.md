# Fabrique de dossiers de rejeu : la carte

`fabrique-dossiers.mjs` crée par l'API les dossiers que les scripts de rejeu lisent par
`dossierFabrique('clé')` / `ficheFabrique('clé')` (`_commun.mjs`). Les formes sont décrites dans
`fabrique-formes.mjs::FORMES`, une entrée par clé. Pour en ajouter une, ajoute une entrée et rien d'autre.

## Lancer

```
cd frontend
BASE_API=… COMPTE=… MOT_DE_PASSE=… node e2e/rejeux/fabrique-dossiers.mjs
SANS_ECRITURE=1 …   # n'écrit rien : liste ce qui existe, ce qui serait créé, et relit l'existant
REFAIRE=pose_centree,toit_plein_20 …   # remet ces formes dans leur état de départ, sans rien supprimer (voir « Générations »)
```

La fabrique affiche une ligne par clé, avec l'un de ces statuts :
- créé ;
- réutilisé ;
- complété ;
- refait ;
- alias de <clé> (même dossier que la cible) ;
- non fabricable : raison ;
- échec : raison ;
- à créer (en `SANS_ECRITURE`).

Une forme qui a un `a_faire` le dit en fin de ligne (« à faire à la main : … »). Elle affiche ensuite le chemin du JSON,
puis la liste des formes non vérifiées. Elle sort toujours avec le code 0.

Chaque clé du JSON porte :
- `calepinage` : `null` pour `lead_neuf`, et pour toute forme non fabricable ou en échec ;
- `lead` : `{id, nom}` (lu par `lotA-outils.mjs::idLeadDeFiche` et `lotA-trace-neuf-bureau.mjs`) ;
- `titre` : titre du calepinage (celui de la génération) ;
- `generation` : numéro de génération quand il dépasse 1 ;
- `devis` : `{id, reference, statut}` relu, pour les formes à devis brouillon et `conception_rapide` ;
- `a_faire` : ce qui reste à faire à la main ;
- `ecrit_par` : le script de rejeu qui écrit dans ce dossier ;
- `alias_de` : la clé cible, pour un alias ;
- `forme` ;
- `statut` ;
- `gestes` ;
- `verifie` ;
- `lu` : ce qui a été relu ;
- `materiel` : produits retenus ;
- `raison` ;
- `fabrique_le`.

## Règles tenues par le script

- **Identifiants.** Le compte et le mot de passe viennent de l'environnement. Ils ne sont jamais écrits, et toute sortie passe par `_commun.mjs::masquer`.
- **Connexion.**
  - `POST /api/django/token/` pose des cookies httpOnly dans le contexte `request.newContext` de Playwright (même geste que `frontend/e2e/helpers.js::connexionApi`).
  - En cas de 429, la fabrique réessaie après 15, 30 puis 45 s.
  - `GET /api/django/auth/me/` contrôle la session.
  - Sur un 401, la fabrique fait un seul `POST /api/django/auth/token/refresh/`.
  - Les cookies sont SameSite=Lax et il n'y a pas d'en-tête CSRF (`backend/django_core/authentication/views.py::_set_auth_cookies`).
- **Garde** (`fabrique-dossiers.mjs::garde`).
  - Seuls GET et POST passent : jamais PUT, PATCH ni DELETE.
  - Un POST n'est permis que vers `token/`, `auth/token/refresh/`, `crm/leads/`, `calepinage/calepinages/`, `calepinages/<id>/layout/`, `calepinages/<id>/entree-electrique/`, `calepinages/<id>/fond-plan/`, `calepinages/<id>/generer-devis/`, `ventes/devis/auto/` et `calepinages/depuis-modele/`.
  - Sont toujours refusés les motifs de `_commun.mjs::ECRITURES_INTERDITES` (importés, pas recopiés) : `/parametres/`, `/calepinage/reglages`, `/calepinage/parametres`, `envoyer`, `accepter`, `signer` et `marquer-envoye`.
  - Un devis n'est créé que BROUILLON, par les deux routes de génération existantes (`apps/ventes/views/devis.py::auto`, `apps/calepinage/views/calepinages.py::generer_devis`). Jamais d'envoi, d'acceptation ni de signature.
  - Avec `SANS_ECRITURE=1`, tout POST autre que la connexion est refusé.
- **Idempotence.**
  - Le lead est cherché par `GET crm/leads/?search=REJEU <clé>` ; `nom` doit valoir exactement « REJEU <clé> » ou « REJEU <clé> #n » (`apps/crm/views.py::LeadViewSet.search_fields`). La génération la plus haute l'emporte.
  - Le calepinage est cherché par `GET calepinage/calepinages/?lead=<id>` (`apps/calepinage/views/calepinages.py::CalepinageViewSet.get_queryset`). Un lead n'a qu'un calepinage ouvert : un second POST rend 409 avec `calepinage_existant`, et la fabrique le reprend (`CalepinageViewSet.create`).
  - Le document n'est écrit que si le calepinage vient d'être créé, si son document est vide (ni `zones` ni `poseSurfaces`) ou si la clé est dans `REFAIRE`.
  - Le matériel n'est écrit que si ce qui est voulu n'est pas contenu dans l'entrée relue, et le plan que s'il n'y a pas d'`underlay` de genre `plan`.
  - Le devis brouillon n'est généré que si le calepinage n'en a pas (`GET cal/<id>/` → `devis`), ou si le calepinage est neuf ou à refaire. Le serveur déduplique sur `lead` + `layout_hash`.
- **Générations (REFAIRE).** Rien n'est jamais supprimé ni remis par PATCH.
  - Forme qu'un script de rejeu écrit (`ecritPar`, 23 formes) : `REFAIRE` crée un lead neuf « REJEU <clé> #n » (n = plus haute génération + 1) et son calepinage, au titre de la génération. Le JSON pointe ensuite sur cette génération. L'ancienne reste en base.
  - Autre forme : `REFAIRE` réécrit en place le document, le matériel, le plan et, s'il y a lieu, le devis.
  - Un alias n'est jamais refait : refaire sa cible.
- **Écriture du document.**
  - `GET calepinages/<id>/layout/` donne `empreinte_document`.
  - `POST calepinages/<id>/layout/` envoie `{roof_layout}` avec l'en-tête `If-Match: "<empreinte>"` (`CalepinageViewSet.layout` → `apps/calepinage/services/layout.py::enregistrer_layout`).
  - `modules: []` : aucun produit n'est suivi par `services/suivi_module_pose.py::suivre_le_module_pose`.
- **Matériel.** Il est choisi par `GET /api/django/stock/fiches-techniques/?page=N` (`apps/stock/views/fiche_technique.py::FicheTechniqueViewSet`). Seules les fiches complètes comptent :
  - module : `pmax_wc`, `vmp_v`, `voc_v`, `isc_a`, `imp_a` ;
  - onduleur : `ond_n_mppt`, `ond_mppt_v_min`, `ond_mppt_v_max`, `ond_v_max_abs`, `ond_i_max_mppt_a`, `ond_ac_kw`.

  Genres de module : `standard` (première fiche complète), `pmax710` (fiche complète de 710 Wc, Jinko d'abord), `fort_courant` (`imp_a` > 13,5), `sans_vmp` (fiche module TELLE QU'ELLE EST au catalogue, Pmax renseignée et Vmp absente), `deux` (deux fiches complètes de Pmax distinctes). Onduleur `standard` : le premier qui admet l'Imp du module. Batterie : première fiche `batterie`, ou la première Dyness.

  Le produit doit ensuite figurer dans `candidats` de `GET calepinages/<id>/entree-electrique/` (`apps/calepinage/services/electrique.py::entree_electrique_servie`). Sinon la forme est non fabricable. Aucun produit n'est jamais créé ni modifié.
- **Document de base.** C'est l'`exemple` de `apps/calepinage/contract_samples/roof_layout_v2.schema.json`.
  - Sont retirés : `underlay` (pièce 512 inexistante), `jeuReglages` (préréglage d'une autre société), `consumption`, `billKwh`, `shading12x24`, `horizonProfile` et les autres saisies de l'exemple. Les listes sont vidées.
  - Aucun chiffre de production, d'économie ou d'ombrage n'est écrit. `panelWatt` et `kwc` ne sont écrits que depuis le `pmax_wc` lu sur une fiche du catalogue.
  - Les 84 documents ont été validés hors ligne contre ce schéma (jsonschema 4.26, `validator_for`) : 0 invalide.
  - Une forme née rapide (`conception_rapide`) et `calepinage_sans_toit` n'ont pas de document écrit.

## Les formes

Les routes du tableau sont relatives à `/api/django/`, et `cal/` vaut `calepinage/calepinages/`. Toutes les formes appellent d'abord :
- la recherche du lead ;
- `POST crm/leads/` (`{nom, ville:'Casablanca', type_installation:'residentiel', facture_hiver:'800'}`, ou ce que dit `lead` de la forme : `facture_hiver` ABSENT veut dire non envoyé, `gps` envoie `gps_lat`/`gps_lng`), si le lead manque ;
- `GET cal/?lead=` ;
- `POST cal/` (`{lead, titre}`) puis `GET cal/<id>/design-context/`, si le calepinage manque ;
- `GET`, puis `POST cal/<id>/layout/`.

Toutes relisent :
- `GET crm/leads/<id>/` ;
- `GET cal/<id>/` : `titre`, `lead`, `layout_nb_panneaux` (`apps/calepinage/serializers.py::nb_panneaux_du_document`). Ce dernier doit égaler le compte attendu quand celui-ci vaut plus de 0 ;
- `GET cal/<id>/layout/` : `roof_layout`.

| clé | forme exacte | routes appelées en plus | ce qui est relu pour vérifier | limites |
|---|---|---|---|---|
| `toit_plein_20` | toit à un pan 8 × 12 m (sud, 15°), 20 panneaux posés en 4 rangées de 5 ; module 710 Wc du catalogue (Jinko de préférence) et onduleur du catalogue ; lead résidentiel, facture d’hiver 800 | fiches-techniques, `POST cal/<id>/entree-electrique/` (module pmax710, onduleur standard) | `layout_nb_panneaux` 20 ; `entree.module_produit` = module retenu ; `zones[z1].geometry.panels` 20 ; `entree.onduleur_produit` présent (chaînes laissées au serveur, non relues) | écrit par lotO1-ecritures : REFAIRE = génération neuve |
| `toit_etroit_1_sur_6` | toit plat 3 × 1,5 m : 6 panneaux demandés (neededPanels), 1 posé ; module 710 Wc du catalogue (Jinko de préférence) | fiches-techniques, `POST cal/<id>/entree-electrique/` (module pmax710, onduleur aucun) | `layout_nb_panneaux` 1 ; `entree.module_produit` = module retenu ; 1 posé ; `neededPanels` 6 ; module de 710 Wc | Un module de 2,384 m sur 1,5 m de profondeur dépasse le toit (forme demandée par le lot, non vérifiée à l’écran). |
| `toit_4_pans` | toit à quatre pans 12 × 9 m, pente 25° : sud et nord trapèzes, est et ouest triangles ; 3 panneaux sur le pan sud | aucune | `layout_nb_panneaux` 3 ; 4 zones ; azimuts {0, 90, 180, 270} ; 3 posés sur `z1` | Pas d’arêtes ni de faîtage déclarés : 4 pans indépendants. |
| `champ_sol_petit` | champ au sol 30 × 15 m (sud, tables à 20°), 50 modules (engine.modules) | aucune | `layout_nb_panneaux` 50 ; `kind` `sol` ; `engine.modules` 50 | Le moteur de pose n’est PAS appelé : compte déclaré, `engine.tables` vide. ; écrit par lotA-devis-champ-sol : REFAIRE = génération neuve |
| `champ_sol_grand` | Même chose sur 80 × 55 m, `engine.modules` 600. | aucune | `engine.modules` vaut 600 ; `layout_nb_panneaux` vaut 600 | Mêmes limites que `champ_sol_petit`. |
| `pose_centree` | Pan de 10 × 6 m. 2 rangées de 5 modules centrées : 2,033 m libres de chaque côté. | aucune | marges gauche et droite de chaque rangée, recalculées depuis le document, égales à 5 mm près | Il n'existe pas de champ « alignement » enregistré : le mode est DÉDUIT des positions par l'écran (`apps/web/src/scripts/roofPro11/alignementRangees.ts::modeAlignementDe`). La symétrie est prouvée par calcul, pas par la lecture de l'écran. |
| `fort_courant_13a5` | Pan de 8 × 6 m, 10 modules. Module du catalogue d'`imp_a` > 13,5 A (le plus fort). Onduleur dont `ond_i_max_mppt_a` vaut 13,5 A (±0,05). | `GET stock/fiches-techniques/`, `GET`, puis `POST cal/<id>/entree-electrique/` (`{module_produit, onduleur_produit}`) | `entree.module_produit` et `entree.onduleur_produit` égaux aux produits retenus ; `imp_a` > 13,5 ; `ond_i_max_mppt_a` vaut 13,5 | « Non fabricable » si le catalogue n'a pas ces fiches. Le verdict électrique n'est pas relu. |
| `sans_onduleur` | Pan de 8 × 6 m, 10 modules. `module_produit` choisi, `onduleur_produit` null. | idem | `entree.onduleur_produit` null et `materiel.onduleur` null | Si la société résout un onduleur par défaut, `materiel.onduleur` sera rempli et `verifie` false. Ce cas n'est pas contourné, car cela demanderait un réglage de société. |
| `non_raccordes` | pan sud 8 × 9 m, 15 panneaux (3 rangées de 5) ; module et onduleur choisis ; affectation_manuelle : z1#15 décâblé (chaîne, MPPT, onduleur null) | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 15 ; `entree.module_produit` = module retenu ; 15 posés ; ligne `z1#15` relue avec `chaine` et `onduleur` null ; onduleur retenu | Clé de module `<pan>#<n>` de `services/production.py::cle_de_module` ; la table calculée n’est pas relue. ; voir « À faire à la main » |
| `plan_importe_a_completer` | Pan de 10 × 8 m sans module. PNG de 800 × 600 (cadre et cloisons) généré par le script et téléversé en fond. | `GET cal/<id>/layout/` (jeton), `POST cal/<id>/fond-plan/` en multipart (`fichier`, `base_empreinte`), `GET cal/<id>/plan-importe/` | `underlay.kind` `plan` ; `attachmentId` présent ; `calage` null ; `plan-importe.attachment` présent | `apps/calepinage/views/fond_plan.py::fond_plan` pose `calage:null` : c'est le « calage à compléter ». Il faut que le stockage d'objets de la pile réponde. Un `REFAIRE` crée une nouvelle pièce, sans supprimer l'ancienne. |
| `obstacles_relus` | Toit plat de 12 × 10 m, 4 modules. Obstacles `cheminee` 0,8 × 0,6 m h 1,2 ; `climatiseur` 1,0 × 0,5 m h 0,8 ; `lanterneau` 1,2 × 1,2 m h 0,4 ; tous en provenance `RELEVE`. | aucune | `type`, `lengthM`, `widthM`, `heightM` des 3 obstacles | Le contrat n'a pas de libellé d'obstacle : le « nom » est le `type`. |
| `photo_datee` | Pan de 8 × 6 m, 4 modules. `imageCapture` {`date` 2026-06-21, `source` « page du fournisseur »}. `buildings[0]` avec `hauteurM` 6 et `source` « mesurée au télémètre ». | aucune | `imageCapture` ; `buildings[0].hauteurM` et `source` | aucune |
| `toit_3x1_5` | toit plat tracé 3 m (est-ouest) × 1,5 m (nord-sud), aucun module | aucune | dimensions recalculées depuis les sommets relus (±1 cm) ; `roofType` `flat` | écrit par lotO1-toit-gestes : REFAIRE = génération neuve |
| `toit_10x7` | toit plat tracé 10 m (est-ouest) × 7 m (nord-sud), aucun module ; lead facture d’hiver 1200 | lead : `facture_hiver` 1200 | idem ; `facture_hiver` 1200 | écrit par lotO1-toit-gestes : REFAIRE = génération neuve |
| `pan_nord` | un seul pan 8 × 6 m orienté au nord (facingAzimuthDeg 0, pente 22°), AUCUN module posé | aucune | `facingAzimuthDeg` et `geometry.azimuthDeg` 0 ; `pitchDeg` 22 ; 0 posé | aucune |
| `zones_multiples` | Trois zones de pose côte à côte, « Zone 1 », « Zone 2 », « Zone 3 », de 4 × 6 m chacune, 2 modules chacune. | aucune | 3 zones ; 2 posés par zone | J'ai lu « plusieurs zones de pose » comme plusieurs `zones[]` (le contrat les appelle surfaces de pose ou pans). |
| `lead_neuf` | lead résidentiel (facture d’hiver 800), AUCUN calepinage | aucun calepinage | `type_installation` `residentiel` ; `GET cal/?lead=<id>` vide | Le script crée un calepinage sur ce lead : `verifie` false au rejeu suivant, d’où la génération neuve. ; écrit par lotA-trace-neuf-bureau : REFAIRE = génération neuve |
| `villa_nador` | lead à Nador ; pan sud 8 × 6 m, 6 panneaux 710 Wc (Jinko de préférence) posés en 2 rangées de 3 | lead : `ville` Nador ; fiches-techniques, `POST cal/<id>/entree-electrique/` (module pmax710, onduleur aucun) | `layout_nb_panneaux` 6 ; `entree.module_produit` = module retenu ; lead `ville` Nador ; module retenu de 710 Wc | aucune |
| `lead_commercial_pose` | lead COMMERCIAL ; pan sud 10 × 11 m, 20 panneaux (4 rangées de 5) ; module et onduleur du catalogue | lead : `type_installation` commercial ; fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 20 ; `entree.module_produit` = module retenu ; lead `type_installation` `commercial` | aucune |
| `lead_residentiel` | lead résidentiel, facture d’hiver 800 ; pan sud 8 × 6 m, 10 panneaux ; module et onduleur du catalogue | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; lead `residentiel`, `facture_hiver` > 0 | aucune |
| `elec_1969` | pan sud 8 × 9 m, 15 panneaux (3 rangées de 5) ; module ET onduleur du catalogue (Imp ≤ entrée MPPT) ; chaînes laissées au serveur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 15 ; `entree.module_produit` = module retenu ; `entree.onduleur_produit` égal à l’onduleur retenu | aucune |
| `arret_rapide_a_regler` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; arrêt rapide NON renseigné (protections.exigences.arret_rapide absent) | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `entree.protections.exigences.arret_rapide` absent | écrit par lotB-electrique-dossiers : REFAIRE = génération neuve |
| `arret_rapide_oui` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; protections.exigences.arret_rapide « oui » | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) ; + champs d’entrée de la forme | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `arret_rapide` vaut « oui » | aucune |
| `phase_saisie_1` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; phases saisies : 1 (monophasé) | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) ; + champs d’entrée de la forme | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `entree.phases` vaut 1 | aucune |
| `modules_ombres_6` | pan sud 8 × 6 m, 6 panneaux (2 rangées de 3) au nord d’une cheminée relevée 0,8 × 0,8 m h 1,5 m posée au bas du pan ; module et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 6 ; `entree.module_produit` = module retenu ; 1 obstacle sur `z1` | écrit par lotB-electrique-dossiers : REFAIRE = génération neuve ; voir « À faire à la main » |
| `pan_14_modules` | pan sud 10 × 6 m, 14 panneaux (2 rangées de 7) ; module et onduleur ; aucun cheminement saisi | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 14 ; `entree.module_produit` = module retenu | écrit par lotB-electrique-dossiers : REFAIRE = génération neuve |
| `sans_module_electrique` | pan sud 8 × 6 m, 10 panneaux posés ; AUCUN matériel électrique (entrée vide) | aucune | `layout_nb_panneaux` 10 | écrit par lotB-electrique-lecture : REFAIRE = génération neuve |
| `toit_plat_a_remplir` | toit plat 20 × 12 m, AUCUNE pose enregistrée | aucune | `roofType` `flat` ; dimensions recalculées | écrit par lotB-expert-pose-bureau : REFAIRE = génération neuve |
| `pose_5_panneaux` | toit plat tracé 28 × 12 m, 5 panneaux 710 Wc (Jinko de préférence) en une rangée, aucun châssis réglé | fiches-techniques, `POST cal/<id>/entree-electrique/` (module pmax710, onduleur aucun) | `layout_nb_panneaux` 5 ; `entree.module_produit` = module retenu ; module de 710 Wc | écrit par lotB-expert-pose-bureau : REFAIRE = génération neuve |
| `sans_devis_rail_300` | pan sud 8 × 6 m, 6 panneaux 710 Wc (Jinko de préférence) ; aucun devis | fiches-techniques, `POST cal/<id>/entree-electrique/` (module pmax710, onduleur aucun) | `layout_nb_panneaux` 6 ; `entree.module_produit` = module retenu ; module de 710 Wc | voir « À faire à la main » |
| `seuil_98_cheminee` | pan sud 8 × 6 m, cheminée relevée 0,8 × 0,8 m h 1,1 m ; cible 6, 3 panneaux posés | aucune | `layout_nb_panneaux` 3 ; `neededPanels` 6 ; `heightM` 1,1 de l’obstacle | voir « À faire à la main » |
| `pan_existant` | pan sud 8 × 6 m DÉJÀ POSÉ (existant true), 6 panneaux | aucune | `layout_nb_panneaux` 6 ; `existant` true | aucune |
| `cheminee_toit_plat` | toit plat 10 × 8 m, cheminée relevée 0,8 × 0,8 m h 1,2 m au centre, aucun module | aucune | 1 obstacle ; `roofType` `flat` | aucune |
| `pose_partielle_6` | pan sud 8 × 6 m, cible 8, 6 panneaux posés (2 rangées de 3) : place pour 2 de plus | aucune | `layout_nb_panneaux` 6 ; `neededPanels` 8 | aucune |
| `ville_casablanca` | lead à Casablanca ; pan sud 8 × 6 m, 6 panneaux | lead : `ville` Casablanca | `layout_nb_panneaux` 6 ; lead `ville` Casablanca | aucune |
| `ville_fes` | lead à Fès ; MÊME toit que ville_casablanca | lead : `ville` Fès | `layout_nb_panneaux` 6 ; lead `ville` Fès | aucune |
| `batterie_secours` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; batterie Dyness du catalogue, 1 pack, stratégie secours (un réfrigérateur 0,2 / 0,8 kW, 4 h) | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard, batterie dyness) ; + champs d’entrée de la forme | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `entree.batterie` : produit retenu, `strategie` backup, `duree_secours_h` 4 | voir « À faire à la main » |
| `voiture_electrique` | pan sud 8 × 6 m, 10 panneaux ; consommation saisie en courbe (33,4 kWh/jour) + charge véhicule 30 km/jour à 16 kWh/100 km | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `consumption.charges` porte le véhicule (30 km/jour) | voir « À faire à la main » |
| `hors_reseau_2j` | pan sud 8 × 6 m, 10 panneaux ; module, onduleur et batterie du catalogue ; hors réseau actif, 2 jours d’autonomie | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard, batterie toute) ; + champs d’entrée de la forme | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `entree.hors_reseau` actif, `jours_autonomie` 2 | voir « À faire à la main » |
| `acces_solaire` | pan sud 8 × 6 m, 6 panneaux au nord d’une cheminée h 1,5 m ; module et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 6 ; `entree.module_produit` = module retenu | voir « À faire à la main » |
| `fiche_incomplete_vmp` | pan sud 8 × 6 m, 6 panneaux ; module du catalogue dont la fiche n’a PAS de Vmp (champs_manquants), aucun onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module sans_vmp, onduleur aucun) | `layout_nb_panneaux` 6 ; `entree.module_produit` = module retenu ; le module retenu a `vmp` dans `candidats.modules[].champs_manquants` | aucune |
| `resultat_incomplet` | pan sud 8 × 6 m, 6 panneaux ; module SANS Vmp (fiche incomplète) et onduleur du catalogue | fiches-techniques, `POST cal/<id>/entree-electrique/` (module sans_vmp, onduleur standard) | `layout_nb_panneaux` 6 ; `entree.module_produit` = module retenu ; idem (Vmp manquante) | voir « À faire à la main » |
| `conception_rapide` | lead résidentiel, facture d’hiver 800 ; devis BROUILLON par ventes/devis/auto/, calepinage né RAPIDE par depuis-modele, jamais enregistré | `POST ventes/devis/auto/` `{lead}` (`Idempotency-Key`), `POST cal/depuis-modele/` `{devis_id, titre}` ; AUCUNE écriture de layout | `etat_conception` `rapide` ; devis `statut` `brouillon` (`GET ventes/devis/<id>/`) | `devis/auto` crée aussi un lien de partage (`ShareLink.for_devis`) : ce n’est pas un envoi. 409 si les données de dimensionnement manquent. ; écrit par aucun script (sécurité : un enregistrement le passe en complet) : REFAIRE = génération neuve |
| `champ_sol_non_composable` | champ au sol 30 × 15 m, 50 modules DESSINÉS avec la Pmax d’un module B ; entrée électrique : module A (Pmax différente) et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module deux, onduleur standard) | `layout_nb_panneaux` 50 ; `entree.module_produit` = module retenu ; `engine.modules` 50 ; `moduleWc` dessiné = Pmax du module B ≠ Pmax du module A de l’entrée | Dossier distinct de `champ_sol_module_substitue` : D tente `generer-devis` sur celui-ci. |
| `champ_sol_module_substitue` | même forme que champ_sol_non_composable (dossier séparé : le script tente generer-devis et attend 409 module_substitue) | fiches-techniques, `POST cal/<id>/entree-electrique/` (module deux, onduleur standard) | `layout_nb_panneaux` 50 ; `entree.module_produit` = module retenu ; idem | écrit par lotD-pdf-api : REFAIRE = génération neuve |
| `rapport_pertes_non_renseignees` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; aucune perte saisie | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | voir « À faire à la main » |
| `rapport_sans_simulation` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; JAMAIS simulé | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | aucune |
| `plan_pose_ombriere_12_poteaux` | ombrière 12 × 6 m, 24 modules, poteaux au pas de 3 m, section 0,15 m (le serveur en compte 12 sur le périmètre de 36 m) | aucune | `layout_nb_panneaux` 24 ; `kind` `ombriere` ; `appuis` {`pasM` 3, `sectionM` 0,15} | aucune |
| `plan_pose_titre_long` | pan sud 8 × 6 m, 6 panneaux ; titre du calepinage long : « REJEU plan_pose_titre_long — toiture terrasse du bâtiment B côté jardin, relevé de visite et plan de pose pour validation avant chantier » | `POST cal/` avec le titre long | `layout_nb_panneaux` 6 ; `titre` du calepinage égal au titre long | aucune |
| `pose_touchant_rives_no` | pan sud 8 × 6 m, 6 panneaux (2 rangées de 3) dont les bords touchent la rive NORD et la rive OUEST | aucune | `layout_nb_panneaux` 6 ; marge gauche de chaque rangée ≤ 5 mm (recalculée) | aucune |
| `rapport_consommation_layout` | pan sud 8 × 6 m, 10 panneaux ; consommation SAISIE dans le document (méthode courbe, 33,4 kWh/jour) | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `consumption.methode` `courbe`, 24 valeurs | voir « À faire à la main » |
| `rapport_consommation_facture` | lead facture d’hiver 800, AUCUNE consommation dans le document ; pan sud 8 × 6 m, 10 panneaux ; module et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; aucune `consumption` ; `facture_hiver` > 0 | voir « À faire à la main » |
| `documents_pret_a_envoyer` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; aucun point à régler connu | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | voir « À faire à la main » |
| `documents_trois_points_a_regler` | pan sud 8 × 6 m, 6 panneaux ; un obstacle relevé HORS du pan (x = 7 m) ; module SANS onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur aucun) | `layout_nb_panneaux` 6 ; `entree.module_produit` = module retenu ; `onduleur_produit` null ; 1 obstacle | aucune |
| `inclinaison_22` | pan sud 8 × 6 m, pente 22° CONFIRMÉE (pitchSource mode degres, 22), 6 panneaux | aucune | `layout_nb_panneaux` 6 ; `pitchDeg` 22 ; `pitchSource.mode` `degres` | aucune |
| `quatre_cartes_panneaux` | pan sud 10 × 6 m, 10 panneaux (2 rangées de 5) ; module du catalogue | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur aucun) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | aucune |
| `production_p90_non_publie` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | voir « À faire à la main » |
| `economie_horizon` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; lead facture d’hiver 800 | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | voir « À faire à la main » |
| `deux_pans_pente_a_confirmer` | deux pans 8 × 6 m (sud et ouest), pente 22° JAMAIS confirmée (pas de pitchSource), 6 panneaux chacun | aucune | `layout_nb_panneaux` 12 ; 2 zones à 22°, sans `pitchSource` | écrit par lotD-ecritures : REFAIRE = génération neuve |
| `toit_a_passer_en_deux_pans` | UN pan 10 × 8 m (sud, 22°), 6 panneaux : le script le scinde en deux pans | aucune | `layout_nb_panneaux` 6 ; 1 zone | écrit par lotD-ecritures : REFAIRE = génération neuve |
| `variantes_deux_modules_complets` | pan sud 8 × 6 m, 10 panneaux ; DEUX modules du catalogue à fiches complètes et Pmax distinctes (A dans l’entrée, B noté dans la fiche) ; onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module deux, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; deux modules retenus de Pmax distinctes | écrit par lotD-ecritures : REFAIRE = génération neuve |
| `variantes_rail` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | écrit par lotD-ecritures : REFAIRE = génération neuve |
| `lead_sans_facture` | lead résidentiel SANS facture ; pan sud 8 × 6 m, 6 panneaux | lead : `facture_hiver` ABSENT | `layout_nb_panneaux` 6 ; lead sans `facture_hiver` | écrit par lotD-ecritures : REFAIRE = génération neuve |
| `modules_vides_148` | pan sud 46 × 12 m, 148 panneaux posés (4 rangées de 37), `modules[]` VIDE | aucune | `layout_nb_panneaux` 148 ; `modules[]` vide | aucune |
| `lead_gps_corrige` | lead avec GPS à 250 m au nord de l’épingle ; épingle déplacée à la main (pinSource manuel), repère NON acquitté ; pan sud 8 × 6 m, 6 panneaux ; module SANS onduleur | lead : `gps` 250 m au nord de l’origine ; fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur aucun) | `layout_nb_panneaux` 6 ; `entree.module_produit` = module retenu ; `pinSource` `manuel` ; `repereAcquitte` absent ; écart GPS du lead / épingle > 100 m | Champs `gps_lat`/`gps_lng` envoyés à la création du lead (6 décimales) : acceptation non vérifiée en direct. |
| `cible_estimee_facture` | lead résidentiel, facture d’hiver 800 ; pan sud 10 × 8 m SANS cible saisie (pas de neededPanels) ni module | aucune | pas de `neededPanels` ; `facture_hiver` > 0 | aucune |
| `lead_commercial_ci` | lead COMMERCIAL ; pan sud 10 × 8 m sans cible ni module | lead : `type_installation` commercial | lead `commercial` | aucune |
| `releve_visite` | deux pans 8 × 6 m (sud, ouest, 15°) avec un obstacle chacun ; 11 panneaux (6 + 5) | aucune | `layout_nb_panneaux` 11 ; 2 zones, 1 obstacle chacune | écrit par lotE-telephone : REFAIRE = génération neuve ; voir « À faire à la main » |
| `calepinage_sans_toit` | lead résidentiel ; calepinage créé, AUCUN document de toiture écrit | `POST cal/` sans écriture de layout | ni zone ni surface de pose | aucune |
| `hors_reseau_sans_facture` | lead SANS facture ; pan sud 8 × 6 m, 10 panneaux ; module, onduleur, batterie ; hors réseau actif (1 jour) | lead : `facture_hiver` ABSENT ; fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard, batterie toute) ; + champs d’entrée de la forme | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `hors_reseau` actif ; lead sans facture | écrit par lotO1-ecritures : REFAIRE = génération neuve |
| `lead_lie_sans_devis_envoye` | lead résidentiel, facture d’hiver 800 ; pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; AUCUN devis | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | écrit par lotO1-resultats-gestes : REFAIRE = génération neuve |
| `modifie_puis_enregistre` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | voir « À faire à la main » |
| `hors_reseau_groupe_sous_veille` | pan sud 8 × 6 m, 10 panneaux ; module, onduleur, batterie ; hors réseau actif, seuils 30/20/10 %, groupe 5 kW démarrage 25 % (SOUS la veille 30 %), arrêt 80 %, 8 h/jour | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard, batterie toute) ; + champs d’entrée de la forme | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `hors_reseau.seuils` et `groupe` relus tels qu’écrits | aucune |
| `batterie_fenetres_autoconso` | pan sud 8 × 6 m, 10 panneaux ; module, onduleur, batterie ; autoconsommation, charge 10-13 h, décharge 18-21 h | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard, batterie toute) ; + champs d’entrée de la forme | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `batterie.strategie` et `fenetres` relues | aucune |
| `jumeau_27_panneaux` | pan sud 16 × 14 m, 27 panneaux (3 rangées de 9) ; même toit que jumeau_60_panneaux (autre lead) | aucune | `layout_nb_panneaux` 27 | aucune |
| `jumeau_60_panneaux` | pan sud 16 × 14 m, 60 panneaux (5 rangées de 12) ; même toit que jumeau_27_panneaux (autre lead) | aucune | `layout_nb_panneaux` 60 | aucune |
| `facture_900_mad` | lead facture d’hiver 900 ; pan sud 8 × 6 m, 10 panneaux ; module et onduleur | lead : `facture_hiver` 900 ; fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; `facture_hiver` 900 | aucune |
| `lie_devis_900_mad` | même forme que facture_900_mad + devis BROUILLON par generer-devis | lead : `facture_hiver` 900 ; fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) ; `POST cal/<id>/generer-devis/` `{}`, `GET ventes/devis/<id>/` | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu ; devis `brouillon` ; `facture_hiver` 900 | voir « À faire à la main » |
| `champ_sol_devise` | champ au sol 30 × 15 m, 50 modules ; module et onduleur ; devis BROUILLON par generer-devis | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) ; `POST cal/<id>/generer-devis/` `{}`, `GET ventes/devis/<id>/` | `layout_nb_panneaux` 50 ; `entree.module_produit` = module retenu ; devis `brouillon` | aucune |
| `atelier_2030` | pan sud 8 × 6 m, 10 panneaux ; module à fiche COMPLÈTE et onduleur du catalogue | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | aucune |
| `calepinage_sans_devis_lie` | pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; AUCUN devis | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | écrit par lotO2-geste-devis-2047 : REFAIRE = génération neuve |
| `deux_modules_simule` | deux pans 8 × 6 m (sud, ouest), 6 panneaux chacun ; `modules[]` porte DEUX modules du catalogue (Pmax distinctes), un par pan (geometry.moduleId) | fiches-techniques, `POST cal/<id>/entree-electrique/` (module deux, onduleur standard) | `layout_nb_panneaux` 12 ; `entree.module_produit` = module retenu ; 2 modules dans `modules[]` ; `z2.geometry.moduleId` `mod-b` | voir « À faire à la main » |
| `lead_sans_facture_ni_socle` | lead SANS facture ; pan sud 8 × 6 m, 6 panneaux ; aucune consommation | lead : `facture_hiver` ABSENT | `layout_nb_panneaux` 6 ; lead sans facture ; aucune `consumption` | écrit par lotO2 (enregistrement depuis l’écran) : REFAIRE = génération neuve |
| `resultat_complet` | pan sud 8 × 6 m, 10 panneaux ; module à fiche complète et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 10 ; `entree.module_produit` = module retenu | voir « À faire à la main » |
| `tableau_par_pan` | deux pans 8 × 6 m (sud, ouest), 6 panneaux chacun ; module et onduleur | fiches-techniques, `POST cal/<id>/entree-electrique/` (module standard, onduleur standard) | `layout_nb_panneaux` 12 ; `entree.module_produit` = module retenu ; 2 zones | aucune |
| `pan_anneau_vide` | pan sud 2 × 2 m sans module ; retraits de rive 1,2 m (latéral et extrémité) : aucun anneau posable | aucune | `setbacksM.lateralM` 1,2 | aucune |
| `pan_avec_ombriere` | pan sud 10 × 8 m sans module, portant une ombrière 6 × 4 m (bâtiment bat-1, 8 modules, poteaux au pas de 3 m, section 0,15 m) | aucune | `layout_nb_panneaux` 8 ; une `poseSurface` `ombriere` de `buildingId` `bat-1` | aucune |

## Alias

Même dossier que la cible ; aucun script n'écrit dans la cible. Le JSON copie la fiche de la cible avec `alias_de`.

- `schema_complet` → `elec_1969`
- `decisions_arret_rapide` → `elec_1969`
- `fiche_module_incomplete` → `fiche_incomplete_vmp`
- `note_calcul_sans_simulation` → `rapport_sans_simulation`
- `obstacle_fautif` → `documents_trois_points_a_regler`
- `cheminement_omissions` → `production_p90_non_publie`

## Non fabricables

La fabrique n'appelle AUCUNE route pour ces clés et n'essaie aucun contournement.

- `calepinage_lead_1742_devis_envoye` : exige un devis ENVOYÉ : la fabrique n’envoie ni n’accepte jamais
- `module_hors_catalogue` : exige un module retiré du catalogue : l’entrée électrique n’accepte que des candidats actifs, et retirer un produit est une écriture produit interdite
- `gabarit_verifie_19_10_2025` : exige un gabarit de zone vérifié : réglage de société
- `temperatures_proposees` : exige la météo type (TMY) de la société : réglage de société
- `ecretage_non_nul` : exige la météo pluriannuelle de la société (étape écrêtage) : réglage de société ; le script retombe sur non_raccordes
- `pluriannuel_ecretage_hors_reseau` : exige la météo pluriannuelle de la société : réglage de société
- `plan_pose_echafaudage` : exige un réglage de fixation (échafaudage) de la société : réglage de société
- `chaine_au_dessus_pvgis` : le dépassement d’une chaîne au-dessus de PVGIS est un RÉSULTAT de calcul : aucune saisie ne le commande
- `tableau_site_2_ensembles` : forme non établie (déduit sans preuve : 176 × 710 Wc + 208 × 670 Wc sur deux ensembles) : à décrire avant de fabriquer

Sont aussi non fabricables À L'EXÉCUTION, avec la raison dans le JSON, les formes dont le catalogue n'a pas le matériel : module de 710 Wc, module sans Vmp, deux modules complets de Pmax distinctes, batterie (Dyness pour `batterie_secours`), onduleur à 13,5 A. Aucun produit n'est créé ni modifié pour elles.

## À faire à la main

Aucune route synchrone ne lance la simulation (`POST cal/<id>/simuler/` rend 202 et un travail en file) : la fabrique ne simule jamais.

- `non_raccordes` : C (production.hors_chaine) : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `modules_ombres_6` : ombrage des 6 modules : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `sans_devis_rail_300` : distance du rail au bord 300 mm (distance_rail_bord_mm) : saisie de pose, aucune route de la fabrique ne l’écrit
- `seuil_98_cheminee` : accès solaire minimal 98 % : réglage de l’étape Toit à poser puis enregistrer (la fabrique n’écrit pas de seuil)
- `batterie_secours` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `voiture_electrique` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `hors_reseau_2j` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `acces_solaire` : accès solaire (calculé, jamais écrit) puis rapport d’ombrage : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `resultat_incomplet` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat ; le résultat doit lister la fiche à renseigner
- `rapport_pertes_non_renseignees` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `rapport_consommation_layout` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `rapport_consommation_facture` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `documents_pret_a_envoyer` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `production_p90_non_publie` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat ; le P90 non publié dépend de la météo servie
- `economie_horizon` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat, puis saisir l’horizon d’analyse 25 ans à l’étape Économie
- `releve_visite` : le relevé de visite lui-même (photos, mesures au téléphone) : aucune route de la fabrique ne l’écrit
- `modifie_puis_enregistre` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat, puis modifier à l’écran et Enregistrer (aucun brouillon en attente)
- `lie_devis_900_mad` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `deux_modules_simule` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat
- `resultat_complet` : lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat

## Désaccords entre lots

- `CALEPINAGE_SCHEMA` désigne `sans_onduleur` (A), `schema_complet` (B) et `toit_plein_20` (D) : trois dossiers différents sous la même variable.
- `CALEPINAGE_DEUX_PANS` désigne `toit_4_pans` (A) et `deux_pans_pente_a_confirmer` (D).
- `CALEPINAGE_SANS_FACTURE` désigne `lead_sans_facture` (D) et `lead_sans_facture_ni_socle` (O2).
- `CAL_DEVIS_900` est partagé par `facture_900_mad` et `lie_devis_900_mad` ; `CAL_HORS_RESEAU` par `hors_reseau_sans_facture` et `hors_reseau_groupe_sous_veille`.
- `toit_plein_20` est lu par B, D (trois scripts) et O1 (deux), et écrit par `lotO1-ecritures`. Il porte un onduleur (`onduleur_produit`) ; les chaînes sont laissées au serveur. Le cas électrique a sa propre clé, `elec_1969` : `lotO1-electrique-bureau.mjs` devrait lire `elec_1969` pour `CAL_ELEC` au lieu de `toit_plein_20`.
- `pan_nord` : la passe 1 posait 6 modules à 15° ; O2 veut 22° sans module. La forme suit O2.
- `toit_4_pans` : 12 × 8 m (passe 1) contre 12 × 9 m (carte du lot) ; la forme suit le lot.
- `toit_3x1_5` et `toit_10x7` sont lus par B et O1 (lecture), et écrits par `lotO1-toit-gestes`.
- `champ_sol_petit` est lu par A, qui y génère aussi un devis (`lotA-devis-champ-sol`).
- `toit_etroit_1_sur_6` : toit plat de 3 × 1,5 m pour un module de 2,384 m.

## Ce qui n'est pas vérifié en direct

Aucune pile n'était disponible pendant l'écriture. Les routes, les champs et les codes de retour ont été lus dans le code. Les seuls contrôles lancés sont :
- `node --check` et `eslint` ;
- un essai hors ligne des 87 relectures sur les documents produits, avec un matériel factice : 85 passent ; `fort_courant_13a5` et `plan_importe_a_completer` échouent seulement parce que l'essai ne simule ni une Imp > 13,5 A ni le fond posé par le serveur. Les 6 alias pointent vers une cible que nul script n'écrit ;
- un essai hors ligne du choix du matériel sur un catalogue factice ;
- la validation des 84 documents contre `roof_layout_v2.schema.json` ;
- le contrôle des CRC du PNG.

Les contrôles serveur suivants n'ont jamais été joués :
- `enregistrer_layout` : contours croisés, caractères interdits, factures ;
- les refus de `enregistrer_entree` ;
- le stockage du fond de plan ;
- `ventes/devis/auto/` (409 si le dimensionnement manque), `depuis-modele` depuis un devis (`etat_conception` `rapide` attendu) et `generer-devis` (corps `{}`) ;
- la création d'un lead `commercial`, sans facture ou avec GPS ;
- la clé `produit` de `batterie` : le service l'accepte (`services/batterie_declaration.py::CLES_BATTERIE`), le schéma publié de `champs_entree.py::_batterie` ne la nomme pas ;
- les formes `quatre_cartes_panneaux`, `variantes_rail`, `toit_a_passer_en_deux_pans`, `documents_trois_points_a_regler` (2 des 3 points seulement sont posés) : lues dans les cartes, pas confirmées à l'écran ;
- les clés écrites par `lotA-production-approbation` et `lotC-toit-expert` (pas de `dossierFabrique(` trouvé).

**Effet de bord connu.** La création d'un lead passe par `apps/crm/leads_creation.py::creer_lead_saisi` : journal, score et relance planifiée. Aucun téléphone n'est donné, ce qui écarte la cadence de contact. Rien n'est envoyé.
