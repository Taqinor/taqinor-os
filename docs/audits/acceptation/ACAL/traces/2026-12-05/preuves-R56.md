# Preuves en direct — R56 : lectures en liste, fiche module, photo de facture, palette

Relecteur neuf, 2026-12-06. Pile de revue : front `http://127.0.0.1:5251`, API `:8041`, compte `anon_admin`.
Code servi : `main` = `702c2e3f5` (lot 21 compris, correctifs du lot 22 absents). Navigateur : scripts Playwright
(Node), 1440 × 900 sauf mention. Scripts, captures et sorties : `C:/dev/taqinor-pile-revue/tmp/preuves/R56/`.

Contraintes de la nuit appliquées : AUCUNE simulation, aucune requête non-GET vers une adresse contenant `simul`,
`generer` ou `devis` (garde `garde56` de `lib.mjs` : toute requête de ce type partant de la page est AVORTÉE et
journalisée dans `bloque` ; aucune n'a été émise sauf mention) ; aucune écriture des réglages société ; aucune écriture
au catalogue (aucune ligne de R56 ne l'exigeait) ; aucun envoi de devis.

## Tableau

| id | verdict | clauses vues, texte lu | capture / sortie | DEFAUT : reproduction |
|---|---|---|---|---|
| ACAL913 | NON-JOUEE (2 clauses prouvées, 2 non jouables cette nuit) | voir § ACAL913 | `913_03_enregistre.png`, `913_04_panneaux.png`, `913.json`, `913b.json` | — |
| ACAL840 | PROUVEE (OCR simulé par interception réseau, conformément au montage ; l'OCR réel est hors pile) | voir § ACAL840 | `840s_02_grille.png`, `840m_03_ligne_lue.png`, `840m_04_garder_sans_mois.png`, `840m_05_mois_rempli.png`, `840s_.json`, `840m_.json` | — |
| ACAL1340 | PROUVEE pour la clause de pile (site public hors pile ; légende du PDF non atteignable en direct) | voir § ACAL1340 | `1340_1_01_horizon.png`, `1340_1_02_carte.png`, `1340_1.json`, `rap_566.pdf` | — |
| ACAL1511 | PROUVEE (saisie au point décimal ; `s08-B` introuvable, comparée à P2 `j4_a_calcule.png`) ; langage v2 : PROCHE (4 écarts) | voir § ACAL1511 | `1511_565_1440_point_02_calcule.png`, `_03_chiffres.png`, `_04_champs.png`, `1511_565_1440_point.json`, `1511s.json` | — |
| ACAL1194 | NON-JOUEE (commande `manage.py` = Docker, interdit ; copie de prod = orchestrateur) | voir § ACAL1194 | — | — |
| ACAL373 | NON-JOUEE (aucun calepinage lié à un devis agricole / multi-villa sur la pile ; en créer un = non-GET « devis », interdit) | voir § ACAL373 | `r0.json`, `r1.json` | — |

## ACAL913 — module de départ = premier module choisissable du catalogue

Objet : lead d'essai « Preuve-R56 913 … » (id 1837), calepinage neuf 565 (`POST calepinages/` → 201).
Geste : `j913.mjs` — ouverture de `/calepinage/565`, « Commencer », toit Plat 12,4 × 8,6 m, « Créer le toit »,
« Enregistrer le calepinage » (réseau : `POST calepinages/565/layout/` → 200, aucun choix de module fait) ; puis
`j913b.mjs` — réouverture, rail « Panneaux ».

| clause | verdict | preuve |
|---|---|---|
| Le pan neuf porte le premier module CHOISISSABLE du catalogue | PROUVEE | `GET calepinages/565/modules-disponibles/` (`913.json`, `md`) : premier de la liste = « Panneau Canadien Solar 715W », `produitId` 1165, `selectionnable: true`, `par_defaut: true` ; `module_de_depart` = `{produitId: 1165, origine: "defaut"}`. Le pan posé porte ce module (ci-dessous). |
| Mention « <libellé> — module de départ, à confirmer » | PROUVEE | `913_04_panneaux.png`, étape 2 « Les panneaux » : sous le sélecteur « Panneau Canadien Solar 715W / 715 Wc · 2,38 × 1,3 m », texte lu au DOM « Panneau Canadien Solar 715W — module de départ, à confirmer ». En-tête « 30 panneaux · 21,45 kWc » (30 × 715 Wc, cohérent). |
| Le document d'une séance sans choix porte `zones[].geometry.moduleId` et `modules[]` | PROUVEE | `GET calepinages/565/layout/` après l'enregistrement (`913.json`, `layout`) : `zones[0]` (`area-2`, 30 modules) `geometry.moduleId = "produit-1165"` ; `modules[]` = une entrée `{id: "produit-1165", produitId: 1165, pmaxWc: 715, libelle: "Panneau Canadien Solar 715W", 2384 × 1303 mm, source: "fiche produit"}`. |
| « simuler (plus de 409) » : la simulation lit ce module | NON-JOUEE | Interdit cette nuit (aucune simulation). Il aurait fallu : `POST calepinages/565/simuler/` (ou « Simuler » à l'écran) et constater 200/202 sans 409 `verifier_simulable`. `GET pret-a-envoyer/` (lecture seule) dit seulement « Simulation à jour : Jamais lancée » et ne nomme aucun refus de module (`913b.json`). |
| « générer : même module » : le devis lit ce module | NON-JOUEE | Interdit cette nuit (« Générer le devis » lance une simulation dans sa requête). Il aurait fallu : « Générer le devis » sur 565 et lire au devis « 30 × 715 W », 21,45 kWc. |

Verdict de la tâche : NON-JOUEE — les deux clauses « simulation et devis lisent ce module » restent à jouer (une
simulation + une génération sur le calepinage 565, qui est prêt pour cela).

## ACAL840 — « Lire une photo de facture » seulement quand le serveur la dit disponible

Objet : calepinage 565 (le mien). Largeur 375 × 812 (la tâche demande 375 px). Script `j840.mjs` : ouverture de
`/calepinage/565?mode=expert&onglet=consommation`, « Affiner ma consommation », dépli de « Mes factures (1 à 12 mois) ».
Montage « OCR simulé » : la pile n'a pas de clé (réponse réelle ci-dessous), donc la phase « lecture disponible » est
jouée en interceptant dans le navigateur `GET …/consommation/lire-facture/` → `{disponible: true, motif: null, lignes: []}`
et `POST …/consommation/lire-facture/` → `{disponible: true, motif: null, lignes: [{mois: null, kwh: 412}]}` (valeurs du
contrat `calepinage_consommation_photo_facture.json`, `exemple`). Le reste de l'écran parle au vrai serveur
(`POST consommation/proposer/` → 200).

| clause | verdict | preuve |
|---|---|---|
| Indisponible (pile sans clé, comme la prod) : aucun bouton, la raison en petit texte | PROUVEE | Réponse réelle `GET calepinages/565/consommation/lire-facture/` = 200 `{disponible: false, motif: "La lecture de photo de facture est désactivée sur ce serveur : demandez à l'administrateur de l'activer.", lignes: []}` (`r0.json`, sur le calepinage 1, même réponse servie au 565 : `840s_.json`, `lf`). À l'écran (`840s_02_grille.png`) : sous la grille (nov., déc.), seule la phrase « La lecture de photo de facture est désactivée sur ce serveur : demandez à l'administrateur de l'activer. » en petit ; `[data-cons-photo-fichier]` absent (compte 0). |
| Disponible : « Lire une photo de facture » montré | PROUVEE | `840m_.json` : `blocTxt` = « Lire une photo de facture », un champ fichier `aria-label="Lire une photo de facture"` (compte 1) ; `840m_03_ligne_lue.png`. |
| La ligne lue se propose : mois à choisir dans une liste obligatoire, kWh modifiable, « Garder » / « Ignorer » | PROUVEE | Après choix de `facture.png` : une ligne `[data-cons-photo-ligne]` = liste « Choisir le mois / janv. … déc. » (valeur initiale vide : la lecture ne rend aucun mois), champ kWh = « 412 » (modifiable), boutons « Garder », « Ignorer » (`840m_03_ligne_lue.png`). « Garder » sans mois → refus « Choisissez le mois de cette facture. » (`840m_04_garder_sans_mois.png`). |
| « Garder » remplit un mois de la grille en kWh et relance la proposition | PROUVEE | Mois « mars » choisi puis « Garder » : la ligne proposée disparaît, la grille porte `mars = 412`, unité `kwh` (`840m_.json`, `grille`) ; `840m_05_mois_rempli.png` montre « mars  412 » ; réseau : `POST consommation/proposer/` → 200 aussitôt après (relance). |
| OCR réel | hors pile | Clause « OCR réel » sortie de la mission (montage : pas de clé, pas de lecture réelle). |

Verdict de la tâche : PROUVEE sur les clauses jouables (OCR simulé).
Voir aussi « Autres observations » n° 1 : remplir un seul mois (par la photo OU à la main) redimensionne le calepinage
de 30 à 5 panneaux sans le dire.

## ACAL1340 — palette bleu → or dès le démarrage de l'atelier

Objet : calepinage 1 (désigné par la mission), ouvert en LECTURE SEULE : le script `j1340.mjs` avorte toute requête
non-GET vers `calepinages/1/` ; aucune n'est partie (`1340_1.json` : `net` vide, `bloque` vide). Geste : ouverture
directe de `/calepinage/1?mode=expert&onglet=horizon`, attente, clic sur « Carte d'accès solaire »
(`#rp9-heatmap-toggle`).

| clause | verdict | preuve |
|---|---|---|
| Ouverte en Expert SANS passer par l'étape Panneaux | PROUVEE | `1340_1.json` : le rail porte `cal-etape-toit` courant (`aria-current`), l'étape Panneaux n'a jamais été ouverte dans la séance (lien direct sur l'onglet Horizon). |
| La carte d'accès solaire est bleu → or | PROUVEE | Avant le clic (`1340_1_01_horizon.png`) : bouton `aria-pressed="false"`, panneaux sombres. Après (`1340_1_02_carte.png`) : `aria-pressed="true"`, panneaux teintés or / jaune (pixels lus ≈ 143,111,21 et 193,173,60), aucun rouge ni vert sur la toiture. |
| … comme sa légende | PROUVEE | `#rp9-heatmap-legend` visible, fond lu au DOM `linear-gradient(to right, rgb(31, 59, 115), rgb(94, 196, 182), rgb(245, 158, 11))` = bleu nuit → turquoise → or, bornes « à l'ombre (0 %) » / « plein soleil (100 %) », « Période évaluée : année entière ». Note lue : « Carte d'accès solaire (année entière) : teinte de chaque panneau selon la légende ci-dessous, de l'ombre (0 %) au plein soleil (100 %)… ». |
| Le site public reste rouge → vert | hors pile | Sortie de la mission (site public, à faire par l'orchestrateur). |
| Le rapport d'ombrage PDF garde sa légende rouge → vert | NON-JOUEE en direct | La légende n'est dessinée QUE sous une carte de chaleur déposée (`rapport_ombrage.py::html_carte_de_chaleur` → `_html_legende_acces`). Seul rapport rendu sur la pile en lecture (`GET calepinage/calepinages/566/rapport-ombrage.pdf/` → 200, `rap_566.pdf`, objet d'un autre relecteur, simple lecture) : « Aucune carte de chaleur déposée », donc aucune légende à voir ; 567/568/1 → 409 « Aucune matrice d'ombrage 12 × 24 ». Déposer une carte = écrire sur un objet : non fait. Code servi lu : `rapport_ombrage.py::STOPS_LEGENDE = ((0, (1, 0, 0)), (0.5, (1, 1, 0)), (1, (0, 1, 0)))` = rouge → jaune → vert, inchangé. |

Verdict de la tâche : PROUVEE pour la clause de pile (rampe atelier bleu → or = légende, sans l'étape Panneaux) ;
site public hors pile ; légende du PDF non atteignable en direct (constante servie rouge → vert lue).

## ACAL1511 — les cinq chiffres du champ au sol, colonne de droite, 1440 × 900

Objet : le calepinage 1960 n'existe pas sur la pile ; joué sur MON calepinage 565 (équivalent : atelier, colonne de
droite). Geste (`j1511.mjs 565 1440 900 point|virgule`) : ouverture, « Expert », rail « Toit », onglet « Terrain »,
saisie 30 / 22 / 180 / 25 / 2,384 / 1,303 / 710 / 2 au clavier, « Calculer le champ au sol ». Réseau : un seul
non-GET, `POST calepinage/moteur/pose/` → 200 (calcul sans écriture ; aucune adresse simul/generer/devis, `bloque`
vide). Les décimales n'ont donné le résultat attendu qu'avec le POINT (« 2.384 ») : voir « Autres observations » n° 2.

| clause | verdict | preuve |
|---|---|---|
| « 93,72 kWc » et « 56,3 % » ne se chevauchent plus à 1440 × 900 | PROUVEE | `1511_565_1440_point_02_calcule.png` et `_03_chiffres.png` : 132 / 66 / 6,1 m / 93,72 kWc / 56,3 % empilés, chacun avec sa légende dessous. Boîtes lues (`1511_565_1440_point.json`) : `kwc` dd y 1170-1188, `taux` dd y 1232-1249, même x 1112-1352 ; contrôle des 5 × 5 boîtes (chiffre + légende) : `ov` = aucun recouvrement ; aucun chiffre rogné (`scrollWidth` = `clientWidth` = 240). |
| Écrits à la française | PROUVEE | Texte DOM « 93,72 kWc », « 56,3 % », « 6,1 m ». |
| Chiffres rangés sur une ou deux colonnes selon la largeur de l'ONGLET (requête de conteneur, pas de fenêtre) | PROUVEE | Onglet large de 290 px, liste `dl` en `grid-template-columns: 240px` = une colonne, alors que la fenêtre de 1440 px dépasse tout point de rupture de fenêtre (l'ancienne règle `sm:grid-cols-5` aurait donné 5 colonnes de ≈ 40 px). Code servi : `ModeTerrain.jsx::ModeTerrain`, `<dl … @xs:grid-cols-2 @3xl:grid-cols-5>` dans un `@container`. |
| Chaque libellé de champ tient sur une ligne | PROUVEE | Les 10 libellés de saisie mesurés à 1 ligne (hauteur 16 px = interligne 16 px) : « Largeur du terrain (m) », « Profondeur du terrain (m) », « Pente du terrain (°) », « Orientation des rangées (°) », « Inclinaison des tables (°) », « Module — grand côté (m) », « Module — petit côté (m) », « Module — puissance (Wc) », « Modules par table », « Allée entre rangées (m) » ; les précisions sont passées en aide sous le champ (« 180 = plein sud. », « Imposée par vous ; laissée vide, elle est calculée contre l'ombre d'hiver. ») (`_04_champs.png`, `virgule_01_saisie.png`). Les LÉGENDES des chiffres (pas des champs) « Pas inter-rangées (mesuré sur le plan) » et « Puissance du champ (modules posés × puissance saisie) » font 2 lignes, sans chevauchement. |
| Capture à côté de `s08-B-terrain-calcule.png` du relecteur | non faisable | Ce fichier n'existe ni dans le dépôt ni sous `tmp/preuves` (recherche refaite ; P2 l'avait déjà constaté). Comparé à la place à la capture P2 `tmp/preuves/P2/j4_a_calcule.png` (même saisie, calepinage 191) : mêmes cinq chiffres, même rangement ; la différence porte sur les libellés de saisie (P2 : 2 à 3 lignes ; ici : 1). |

Langage v2 (`maquettes-v2/LANGAGE.md`, écran expert sans maquette propre) : **PROCHE**. Mesuré (`1511s.json`) :
conformes, chiffres tabulaires (`tabular-nums`), texte 1 `#0c1335`, légendes 12 px, champs à rayon 8 px. Écarts :
(1) police des chiffres `ui-monospace, "SF Mono", "Segoe UI"…`, graisse 800 : la règle 3 demande Archivo en 600 ou 700 ;
(2) l'unité (« kWc », « % », « m ») est de même taille et de même couleur que le chiffre, alors que la règle 3 la veut
plus petite (≈ un tiers) et grise ; (3) la carte « Mode terrain » est cerclée d'un filet gris de 1 px
(`rgb(221,227,240)`) sans ombre, alors que la règle 4 dit « plus de cadre gris autour de chaque bloc » ; (4) saisies en
14 px, contre 16 px dans l'échelle.

Verdict de la tâche : PROUVEE (avec le point décimal ; capture de référence `s08-B` introuvable).

## ACAL1194 — lister en lecture seule les calepinages dont l'azimut des surfaces changera avec ACAL921

Verdict : NON-JOUEE. La commande se lance par `manage.py` DANS le conteneur Django (Docker), interdit cette nuit ; la
copie de prod `qa_import_anonymise` relève de l'orchestrateur. Il aurait fallu : `manage.py acal_dryrun_azimut_surfaces
--dry-run` sur la copie anonymisée, et lire, surface par surface, la valeur saisie, la face lue aujourd'hui, la face lue
après ACAL921, le devis lié, et la ligne « aucune écriture ». Ce que j'ai pu établir sans jouer : la commande existe
dans le code servi (`backend/django_core/apps/calepinage/management/commands/acal_dryrun_azimut_surfaces.py`) et ses
tests portent les clauses : `test_acal_compte_surfaces_pose_partout.py::CommandeAzimutSurfacesTest::test_dry_run_liste_sans_ecrire`
(sortie « DRY-RUN ACAL1194 (lecture seule) — aucune écriture »), `::test_sans_dry_run_refuse_avant_toute_lecture`
(« ajoutez --dry-run »), `EcartsAzimutSurfacesTest::test_sol_180_lu_270_aujourd_hui_180_apres`,
`::test_surface_sans_azimut_numerique_rien`. Lecture de code, pas une preuve en direct.

## ACAL373 — une seule porte « conception modifiable » (devis agricole ou multi-villa)

Verdict : NON-JOUEE. Sur la pile (`r0.json`, `r1.json`, lectures GET) : 630 devis dont 30 agricoles, AUCUN calepinage
lié à un devis agricole ni multi-villa (25 calepinages liés, tous à des devis résidentiels ou sans type). Pour en
fabriquer un, il faudrait créer un devis agricole ou multi-villa et y lier un calepinage (`POST ventes/devis/` ;
`Calepinage.devis` est en lecture seule au sérialiseur, le seul écrivain est `calepinage/services/liens.py::lier_devis`) :
des non-GET vers une adresse contenant « devis », bloqués par la consigne de la nuit. Il aurait fallu : un calepinage lié à
un devis agricole puis à un devis multi-villa ; à l'écran, la bannière de lecture seule avec sa raison ; puis une
écriture (`POST …/layout/`) refusée en 409 avec la MÊME raison, et `GET …/design-context/` `modifiable: false`. Le
dry-run fondateur d'ACAL42 (prod) relève de l'orchestrateur. Code servi lu : `ventes/selectors_calepinage.py::devis_concevables`
exclut agricole et multi-villa, `raison_lecture_seule_conception` porte la raison ; tests
`apps/calepinage/tests/test_acal_verrou_predicat_ventes.py::VerrouPredicatVentesTest::test_design_context_egal_a_la_porte_agricole_et_multi_villa`
et `::test_passe_outre_jamais_franchi_agricole_ni_multi_villa`. Lecture de code, pas une preuve en direct.

## Autres observations (sans verdict)

1. **Remplir un seul mois de factures redimensionne en silence un calepinage dessiné (30 → 5 panneaux)** — gravité
   proposée S2. Reproduction, deux fois (`840r_main.json` à la main, `840r_mock.json` par la photo + « Garder ») :
   calepinage 565 enregistré à 30 panneaux · 21,45 kWc ; Expert, onglet consommation, « Affiner ma consommation »,
   « Mes factures (1 à 12 mois) », saisir 412 kWh en mars. Vu : la requête `POST consommation/proposer/` → 200
   (`kwh_annuel` 4944, « 11 mois estimés par interpolation ») ; ≈ 3 s plus tard l'en-tête passe de « 30 panneaux ·
   21,45 kWc | Enregistré à 05:36 » à « 5 panneaux · 3,58 kWc | Modifications non enregistrées » (`840r_main.png`) et
   un `PUT calepinages/565/brouillon/` → 200 part seul ; le plan enregistré reste à 30 (`GET layout` : 30). Aucun
   message ne dit que les panneaux posés ont été retirés. Attendu : un calepinage dessiné n'est pas réduit sans le
   dire ni sans le demander. Cause lue dans le code servi :
   `apps/web/src/scripts/roofPro11/consumption.ts::applyConsumptionToSizing` (appelée par `renderConsumption` via
   `appliquerProposition`) : quand `ctx.neededAuto` est vrai, elle fixe `ctx.neededPanels` et appelle `renderActive()`.
   Conséquence visible ensuite : à chaque réouverture du 565, bandeau « BROUILLON D'UN AUTRE POSTE … brouillon non
   enregistré du 05:46 » (`1511_565_1440_point_02_calcule.png`).
2. **« 2,384 » tapé à la française devient 2384 m sans avertissement, et l'écran affiche un entraxe absurde** —
   gravité proposée S2. Onglet Terrain du 565, Chromium (contexte `locale: fr-FR`), saisie au clavier de « 2,384 » et
   « 1,303 » dans « Module — grand côté (m) » / « petit côté (m) » (`type="number"`) : les champs affichent « 2384 » et
   « 1303 » (`1511_565_1440_virgule_01_saisie.png`, valeurs lues `2384` / `1303`), « Calculer le champ au sol » part
   (`POST moteur/pose/` → 200) et rend 0 module, « Aucune table ne tient dans ce terrain… Réduisez le nombre de modules
   par table ou agrandissez le terrain » et « Entraxe calculé contre l'ombre d'hiver : 6 078,2 m (latitude 33,6°) »
   (`1511_565_1440_virgule_02_calcule.png`, rejoué deux fois : `1511_565_1440.json`, `1511_565_1440_virgule.json`).
   Attendu : la virgule acceptée comme séparateur décimal, ou au moins un refus « module de 2 384 m ? » au lieu d'un
   conseil faux et d'un chiffre aberrant. À vérifier sur un Chrome français réel (le traitement de la virgule d'un
   `type="number"` dépend de la langue du navigateur) ; P2 avait déjà noté le refus de la virgule.
3. Rampe de l'atelier (ACAL1340) `#1f3b73 → #5ec4b6 → #f59e0b` : `LANGAGE.md` (jetons, « Ensoleillement d'un module »)
   donne une autre rampe, `#00224e … #fee838` « lisible par les daltoniens ». La tâche demande « bleu → or » et c'est
   tenu ; l'écart au jeton est signalé pour la campagne maquettes.

## Objets créés

- Lead d'essai « Preuve-R56 913 … » (id 1837).
- Calepinage 565 (lead 1837) : toit plat 12,4 × 8,6 m, plan enregistré à 30 panneaux (module produit 1165) ;
  un BROUILLON serveur à 5 panneaux (`PUT …/brouillon/`, 05:46)
  laissé par l'observation n° 1 : à effacer avec le calepinage.
- Aucune copie, aucun devis, aucune simulation, aucune écriture au catalogue ni aux réglages société. Le champ au sol
  calculé sur le 565 n'a pas été enregistré (« Enregistrer le champ » non cliqué).
- Lectures seules sur des objets d'autres relecteurs : calepinage 1 (atelier, écritures avortées), 566/567/568
  (`GET rapport-ombrage.pdf/`).
