# Preuves R61 — Gabarits de zone et réglages société (seul relecteur qui écrit les réglages, D-ACAL-182)

- Code servi : `702c2e3f5` (main, lot 21 compris). Front : http://127.0.0.1:5251. API : :8041. Compte : `anon_admin`.
- Date : 06/12/2026. Toutes les heures de la trace sont en UTC.
- Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/R61/`. Chaque capture citée a été REGARDÉE avant le verdict.
- Sauvegarde intégrale des réglages, prise avant toute écriture : `SAUVEGARDE_0.json` (GET `calepinage/parametres/`, 200, 14 sections, 02:37:25Z).
- Objets créés : lead 1815 « Preuve-R61 … » et calepinage 543 « Preuve-R61 copie 404 » (CAL-2612-0543), copie de 404 par `POST calepinages/404/dupliquer/`. Détail en fin de trace.
- Aucune simulation lancée (un autre relecteur simule). Aucun devis envoyé.

## ACAL716 — trois clés d'ombrage au registre, sans valeur

Scripts `s0.mjs` (lecture), `a1.mjs` (écran vide) et `j1.mjs` (écriture, recharge, remise, refus). Sorties `s0.out`, `a1.out` et `j1.out`.

| clause | geste | vu | verdict |
|---|---|---|---|
| `GET parametres/` publie les trois clés typées, avec une référence qui dit « aucune valeur proposée par défaut » | `GET calepinage/parametres/` (02:37:25Z), lecture de `registre.simulation` (43 entrées) | Rang 33 : `seuil_acces_retrait` « Accès solaire sous lequel on propose de retirer un module », type `nombre`, [0, 1], unité vide, référence « HelioScope — Optimize shaded modules (…) ; aucune valeur proposée par défaut ». Rang 34 : `ombrage_borne_courant_pct` « Perte d'ombrage à partir de laquelle on la dit courante », `pourcentage` [0, 100], unité %. Rang 35 : `ombrage_borne_importante_pct` « … importante », même type. Les rangs 34 et 35 ont la référence « Reonic — PV heatmap (https://docs.reonic.com/docs/en/offers-plan-pv-heatmap : lecture de l'ombrage par niveaux, relue le 21/11/2026 sans bande de perte chiffrée) ; aucune valeur proposée par défaut ». | vue |
| La section `simulation` ne porte aucune des trois valeurs | même GET | Les trois clés sont absentes des 15 valeurs de la section `simulation` (`s0.out` : `sim_*` = « ABSENTE »). Cette société n'est pas neuve, mais aucune des trois clés n'y est saisie. | vue |
| Réglages simulation : les trois lignes sont vides, la référence est citée, rien n'est prérempli | `/calepinage/reglages` › Réglages simulation | Les trois lignes ont Valeur vide et Source « — aucune — ». Sous le libellé : la référence citée mot pour mot et l'aide « Nombre entre 0 et 1 » ou « Pourcentage entre 0 et 100 ». Captures `716_0_viewport.png`, `716_0_seuil_acces_retrait.png`, `716_0_ombrage_borne_courant_pct.png` et `716_0_ombrage_borne_importante_pct.png` | vue |
| PUT valeur 12 / source société accepté | À l'écran, ligne « … dit courante (%) » : Valeur 12, Source « Réglage société », puis « Enregistrer les réglages » | PUT 200 à 02:43:08Z. Message « Réglages enregistrés. ». Document relu `{"source":"societe","valeur":12,"reference":""}`. Après rechargement de la page, la ligne affiche Valeur « 12 » et Source « Réglage société ». Captures `716_1_saisi.png` et `716_2_recharge_row.png` | vue |
| PUT « abc » refusé en 400, avec le nom de la clé | `PUT parametres/ {simulation:{ombrage_borne_courant_pct:{valeur:"abc",source:"societe"}}}` (après la remise) | 400 `{"simulation":{"ombrage_borne_courant_pct":"Valeur de type texte reçue : « ombrage_borne_courant_pct » (Perte d'ombrage à partir de laquelle on la dit courante) attend un pourcentage (nombre entre 0 et 100)."}}`. Clé relue absente, aucune section différente de la sauvegarde (02:43:19Z). | vue |

Remise : à 02:43:18.900Z, PUT `simulation` = sauvegarde + `ombrage_borne_courant_pct: null`, réponse 200. Clé relue absente, aucune section différente de `SAUVEGARDE_0.json`. L'écran rechargé montre de nouveau la ligne vide, Source « — aucune — » (`j1.out` › `final_ecran`). Fenêtre d'écriture : 11 s.

Verdict ACAL716 : **PROUVEE**.

Avis de relecteur neuf : la ligne est claire. On lit le libellé, la source publiée et la plage admise, et rien n'est prérempli. Le message de refus de l'API nomme la clé interne (`ombrage_borne_courant_pct`) avant le libellé. Je n'ai pas vérifié ce refus à l'écran : il a été joué par l'API.

## ACAL499 — dégagement d'un nouveau type d'obstacle lu dans les réglages société

Scripts `j2.mjs` (écriture, pose, menu), `j3.mjs` et `j4.mjs` (nouvelle fenêtre d'écriture, pan tourné au sud, pavage), `j5.mjs` et `j6.mjs` (sans écriture : contre-épreuve avec la citerne). Sorties `j2.out` à `j6.out`. Méthode : on écrit `degagements`, on ouvre l'atelier 543, puis on remet tout de suite le réglage. L'atelier lit les réglages à son ouverture (`obstaclesUi.ts`, `poserDegagementsSociete(reglages?.degagements)`). La fenêtre d'écriture dure donc le temps du chargement de l'atelier.

| clause | geste | vu | verdict |
|---|---|---|---|
| Une société a saisi `lanterneau: 1.8` avec la source « DS 1-15 §2.1.1.4 » : la clé est admise | `PUT parametres/ {degagements:{retraits_par_arete:[], lanterneau:1.8, source:"DS 1-15 §2.1.1.4"}}` (02:53:11Z) | 200, section relue `{"source":"DS 1-15 §2.1.1.4","lanterneau":1.8,"retraits_par_arete":[]}` | vue |
| Le menu de l'atelier dit « Dégagement autour : 1,8 m (réglage de votre société — …) » | Atelier 543, Expert. « 1 pan », zoom ×3, « Ajouter un obstacle (cheminée…) », glisser un rectangle sur le pan, puis Type d'obstacle « Lanterneau » | Juste après la pose (type par défaut « autre ») : « 1,0 × 1,3 m · Dégagement autour : 0,3 m ». Après le choix « Lanterneau » : « 1,0 × 1,3 m · Dégagement autour : 1,8 m (réglage de votre société — DS 1-15 §2.1.1.4) ». Captures `499_2_lanterneau.png` et `499_2_lanterneau_dims.png` | vue |
| Le pavage laisse 1,8 m autour du lanterneau | Le pan « 1 pan » est créé orienté au nord : « 0 posés / 15 cible — Aucun module : pan en pente (22°) orienté au nord ». Nouvelle fenêtre d'écriture (02:57:20Z → 02:58:03Z), puis Face du pan « Sud » et « Enregistrer le calepinage ». Le layout est relu par `GET calepinages/543/layout/` | « Panneaux qui tiennent : 6 ». Les 6 modules du pan restent dans les colonnes x = −5,01 et x = +4,61 m. Les colonnes −2,60, −0,20 et +2,20 m sont vides. L'écart le plus court entre un module et le lanterneau (1,29 × 0,97 m, centre à (0,19 ; −0,22) m) est de 2,58 m, donc au moins 1,8 m. Contre-épreuve sans réglage (`j6.mjs`) : le même obstacle passé en « Citerne » donne 11 modules ; les colonnes −2,60, −0,20 et +2,20 m reviennent, et l'écart le plus court tombe à 0,47 m, donc au moins 0,3 m. Captures `499_5_sud.png`, `499_7b_sans_reglage.png` (écart visible entre le lanterneau et la colonne de droite) et `499_9_citerne.png` (les modules reviennent autour de la citerne) | vue |
| Une citerne sans réglage porte le recul de base, nommé comme tel | Même obstacle, Type d'obstacle « Citerne / réservoir » | « 1,0 × 1,3 m · Dégagement autour : 0,3 m (recul de base, aucun dégagement société pour ce type) ». Capture `499_4_citerne_dims.png` | vue |
| Le serveur applique 1,8 m et dit « Lanterneau : 1.80 m (réglage de votre société — DS 1-15 §2.1.1.4) », et pour la citerne « Citerne : 0.30 m (recul de base, …) » | La phrase serveur ne voyage que dans `regle_appliquee` du moteur (`traduction.py::_obstacles`). Elle n'est visible qu'après une simulation, que je n'ai pas le droit de lancer. Aucun écran de l'atelier ne l'affiche sans simulation | Couverte par les tests automatiques (D-ACAL-183) : `backend/django_core/apps/calepinage/tests/test_degagements.py::UnNouveauTypeLitLeReglageSociete::test_un_lanterneau_saisi_porte_la_valeur_et_la_source` et `::test_une_citerne_sans_reglage_porte_le_recul_de_base_nomme` | non-jouée à l'écran (aucune simulation) ; couverte par test |
| Une clé négative ou non numérique est refusée sous `degagements.<type>` | Après la remise du réglage, `PUT degagements {lanterneau:-1, source:"x"}` puis `{citerne:"abc", source:"x"}` | 400 `{"degagements.lanterneau":"« Lanterneau » ne peut pas être négatif (reçu : -1)."}` et 400 `{"degagements.citerne":"« Citerne » doit être un nombre de mètres (reçu : str)."}`. Relu ensuite : `degagements` = `{"retraits_par_arete":[]}`, aucune section différente de la sauvegarde (02:53:33Z) | vue |

Remises : 02:53:32Z (`j2`), 02:56:15Z (`j3`) et 02:58:03Z (`j4`). Chaque fois : PUT `degagements` = sauvegarde, réponse 200, relu `{"retraits_par_arete":[]}`, aucune section différente.

Verdict ACAL499 : **PROUVEE** pour le menu, le pavage et la validation. La phrase serveur ne peut pas être rejouée sans simulation ; elle est couverte par `test_degagements.py` (D-ACAL-183).

Avis de relecteur neuf : le menu de l'obstacle dit le chiffre ET d'où il vient, ce qui est clair. Le refus « doit être un nombre de mètres (reçu : str) » laisse passer un mot de code (`str`) ; il n'est servi que par l'API, je ne l'ai pas vu à l'écran.

## ACAL1433 et ACAL1432 — un gabarit de zone n'est pas un gabarit d'obstacle ; poser une bande depuis un gabarit

Script `j7.mjs`, sortie `j7.out`. Méthode : on écrit `zones_types` avec deux entrées, on ouvre l'atelier 543, puis on remet le réglage. Les deux entrées :
- `r61_souche` : un gabarit d'obstacle complet, « Preuve-R61 souche », rectangle cheminée 0,9 × 0,6 m.
- `r61_bande` : un gabarit de zone, « Preuve-R61 bande coupe-feu », genre bande, `largeur_m` 1,2, côté nord, nature INTERDITE.

Les deux portent la source « Preuve R61 (essai de relecture) ». Écrit à 03:05:27.437Z (PUT 200). Remis `{}` à 03:06:15.976Z, relu `{}`, aucune section différente.

| tâche | clause | geste | vu | verdict |
|---|---|---|---|---|
| 1433 | Le gabarit de zone n'apparaît pas parmi les gabarits d'obstacle | Atelier 543, Expert, panneau « Gabarit de votre société » (`#rp9-obs-gabarit`) | La liste ne propose que « Preuve-R61 souche ». Aucun mot « bande » dans ce bloc. Aucun motif de refus affiché (`-vide` vide). Capture `1433_1_gabarit_obstacle.png` | vue |
| 1433 | Aucun nom de champ interne (`longueur_m`, `largeur_m`) dans la page | Texte complet de la page, atelier ouvert | 0 occurrence de `longueur_m` ou `largeur_m` (`j7.out`) | vue |
| 1433 | Le gabarit de zone est proposé là où il sert | Panneau « Gabarit réglementaire » (`#rp9-zone-gabarit`) | Option « Preuve-R61 bande coupe-feu — Preuve R61 (essai de relecture) ». Le bouton « Poser une zone depuis ce gabarit » est actif. Captures `1433_2_gabarit_zone.png` et `1433_3_viewport.png` (les deux panneaux côte à côte, en-tête « 41 panneaux · 29,37 kWc ») | vue |
| 1433 | Un gabarit d'obstacle INCOMPLET est refusé avec un motif en français (« la longueur n'est pas saisie ») | Impossible à mettre en place sur la pile : le serveur refuse d'enregistrer un rectangle sans `longueur_m` ou `largeur_m` (`zones_reglementaires.py::_modele`). Aucun gabarit incomplet ne peut donc arriver à l'écran par les réglages | Couverte par test (D-ACAL-183) : `apps/web/src/scripts/roofPro11/obstaclesUi.test.ts` › « ACAL1433 — gabarit de zone absent des refus d'obstacle ; motifs sans `longueur_m` » | non-jouée à l'écran ; couverte par test |
| 1432 | Poser la bande depuis le gabarit, avec un message qui la nomme | « Poser une zone depuis ce gabarit » | Message : « Zone « Preuve-R61 bande coupe-feu » posée (Preuve R61 (essai de relecture)). » La liste des zones montre la zone Interdite, avec son libellé et « Supprimer ». L'en-tête passe de 41 à 36 panneaux : la rangée haute du pan sud est retirée. Captures `1432_1_pose.png` et `1432_2_pose_zoom.png` | vue |
| 1432 | La bande longe le bord nord du pan, sur 1,2 m | « Enregistrer le calepinage », puis `GET calepinages/543/layout/` | `exclusionZones` : `zone-1`, libellé « Preuve-R61 bande coupe-feu », nature INTERDITE, source « Preuve R61 (essai de relecture) ». Ses 4 sommets vont de la longitude −30,0000643 à −29,9999357 (toute la longueur du pan, 12,4 m). Côté nord : latitude 30,00001931377861, soit exactement l'arête nord du pan `area-5`. Côté sud : latitude 30,000008533995196. Profondeur : 1,0779784e-5° × 111 319 m/° ≈ 1,20 m | vue |
| 1432 | La zone persiste | Relecture API à 03:09:43Z (`fin.mjs`, `fin.out`) | `exclusionZones` contient toujours `zone-1` avec son libellé, sa nature et sa source | vue (API) |
| 1432 | Sans côté ou sans largeur, le geste dit ce qui manque | Le serveur range une bande sans `cote` sous `perimetre`, et refuse une bande sans largeur. Le cas ne peut donc pas être servi à l'écran | Couverte par test : `obstaclesUi.test.ts` › « un gabarit sans cote n'est PAS proposé… » (attend « la largeur n'est pas saisie ») et « ACAL1432 — gabarit bande nord 1,2 m : sommets au nord du pan, largeur 1,2 m » | non-jouée à l'écran ; couverte par test |

Verdicts : ACAL1433 **PROUVEE** et ACAL1432 **PROUVEE** pour tout ce qui peut être servi. Les cas « gabarit incomplet » ne peuvent pas être écrits dans les réglages, car le serveur les refuse ; ils sont couverts par les tests cités.

Avis de relecteur neuf : le geste est simple et le message dit d'où vient la zone. Sur la carte, en revanche, je n'ai pas distingué de remplissage propre à la bande posée : on la devine surtout à la rangée de modules qui disparaît (`1432_2_pose_zoom.png`). Je le range sous « à vérifier » ci-dessous.

## ACAL1548 — « Vérifié le <date> » sous un gabarit daté sans fichier

- Geste : `GET calepinage/calepinages/1998/` donne 404 : le calepinage 1998 de la clause n'existe pas sur cette pile. `GET calepinage/gabarits-dossiers/` (03:09:43Z) donne 200 avec 0 gabarit. La sauvegarde ne contient aucune valeur `gabarit_verification_max_jours` : la clé n'est qu'au registre.
- Pour jouer la clause, il faudrait créer un gabarit de dossier daté du 19/10/2025. Ce gabarit vaut pour toute la société et apparaîtrait dans l'onglet Dossiers de tous les calepinages. Je ne l'ai donc pas créé : ce n'est pas l'un des objets qui me sont permis.
- Code servi : `frontend/src/features/calepinage/DossiersReglementaires.jsx` (702c2e3f5, lignes 408-414). La ligne s'affiche sur `gabarit.verifie_le` seul : la condition `gabarit.present` a disparu.
- Couverte par test (D-ACAL-183) : `frontend/src/features/calepinage/DossiersReglementaires.test.jsx` › « ACAL1548 — la date « Vérifié le » se lit même sans fichier déposé, à côté du bandeau périmé ».

Verdict ACAL1548 : **NON-JOUEE**. La pile n'a ni calepinage 1998, ni gabarit de dossier. Le code servi et le test cité vont dans le sens attendu.

## ACAL1349 et ACAL895 — modèles « Exemple » semés

- Geste : `GET calepinage/modeles/` (02:37Z) donne 200 `[]`. Aucun modèle « Exemple » n'est semé sur la pile.
- Le semis demande `manage.py semer_exemples_calepinage --apply`, c'est-à-dire une commande dans le conteneur. Elle m'est interdite (pas de `docker`).
- L'exemple « complet » d'ACAL1349 demande en plus une simulation, que je ne lance pas.
- Couverture par tests (D-ACAL-183) : `backend/django_core/apps/calepinage/tests/test_acal_archivage_actif.py::ExemplesDeBibliothequeTest`, avec :
  - `test_dry_run_ne_cree_rien`
  - `test_semis_deux_fois_trois_modeles_sans_rattachement`
  - `test_aucune_liste_ni_kpi_ne_les_compte`
  - `test_la_bibliotheque_sert_le_drapeau_exemple_en_lecture_seule`
  - `test_creer_depuis_un_exemple_donne_une_copie_non_exemple`
- Pour ACAL1349, voir aussi `test_acal_pertes_servies.py` (ligne 68).

Verdicts : ACAL1349 **NON-JOUEE** et ACAL895 **NON-JOUEE** (semis hors de portée, aucune simulation).

## ACAL1968 — profil de départ sur une société neuve

Le geste demande une société NEUVE, puis « Démarrage rapide » et une simulation. Je n'ai pas de société neuve, et je ne lance aucune simulation. Appliquer le profil de départ à la société de revue écrirait en bloc des réglages qui servent aux autres relecteurs : je ne l'ai pas fait. Couverte par tests : `test_acal_ombrage_servi.py::DemarrageRapideResultatCompletTest::test_societe_neuve_sans_profil_reste_incomplete` et `::test_profil_applique_donne_un_resultat_complet_accepte_du_devis`, ainsi que `test_calx166_lid.py`, `test_calx169_ohmique_dc.py` et `test_calx173_ohmique_ac.py` (cas ACAL1968).

Verdict ACAL1968 : **NON-JOUEE**.

## Réglages société touchés (D-ACAL-182)

| réglage | avant | pendant (UTC) | remis (relu, UTC) |
|---|---|---|---|
| `simulation.ombrage_borne_courant_pct` | absente | `{valeur:12, source:"societe"}`, 02:43:08Z → 02:43:18.900Z | absente, relue à 02:43:19Z |
| `simulation.ombrage_borne_courant_pct` = « abc » | absente | refusé (400), rien n'est écrit | absente |
| `degagements` | `{"retraits_par_arete":[]}` | `+ lanterneau:1.8, source:"DS 1-15 §2.1.1.4"`, en trois fenêtres : 02:53:11Z → 02:53:32Z, 02:55:29Z → 02:56:15Z, 02:57:20Z → 02:58:03Z | `{"retraits_par_arete":[]}` relu après chaque fenêtre |
| `degagements` lanterneau −1 et citerne « abc » | `{"retraits_par_arete":[]}` | refusés (400), rien n'est écrit | identique, relu à 02:53:33Z |
| `zones_types` | `{}` | `r61_souche` et `r61_bande`, 03:05:27.437Z → 03:06:15.976Z | `{}`, relu à 03:06:16Z |

Contrôle final, `fin.mjs` à 03:09:43Z : `GET calepinage/parametres/` donne 200 et 14 sections. La comparaison section par section avec `SAUVEGARDE_0.json` ne trouve **aucune section différente** (`fin.out` › `diff: []`). La plus longue fenêtre d'écriture a duré 49 s.

## Autres observations (à vérifier, non prouvées comme défauts)

- **Bande posée peu visible sur la carte** (`1432_2_pose_zoom.png`) : je n'ai pas distingué de remplissage ou de contour propre à la zone interdite. Ce qui se voit, c'est la rangée retirée. À confirmer avec une capture plus rapprochée.
- **Phrase « Le devis chiffre … » en retard jusqu'à l'enregistrement** : 2,5 s après la pose de la bande, et avant l'enregistrement, une même lecture de la page (`j7.out` › `st`) donnait l'en-tête « 36 panneaux · 25,77 kWc » et la ligne « Le devis chiffre : Zone 1 (11) + Zone 3 (30) = 41 modules ». Après l'enregistrement et la réouverture (`j8.mjs`, 03:12:30Z), la ligne dit « Zone 1 (6) + Zone 3 (30) = 36 modules » (capture `1432_3_rouvert.png`, regardée). La ligne suit donc l'état enregistré, sans le dire. Je n'ai pas de capture de l'écart lui-même : à rejouer avec une capture entre la pose et l'enregistrement.
- **Puissance de modules mélangée** (`j8.out`, `1432_3_rouvert.png`) : la carte du pan `area-5` dit « 4,32 kWc · 6 × 720 W ». Le panneau de droite dit « Le devis portera : module Panneau Canadien Solar 715W », et l'en-tête dit « 36 panneaux · 25,77 kWc ». Or 30 × 715 W + 6 × 720 W = 25,77 kWc, alors que 36 × 715 W = 25,74 kWc. Le pan créé par « 1 pan » sur cette copie semble donc porter un module de 720 W que le devis ne nomme pas. Je n'ai capturé que le panneau de droite, pas la carte « 6 × 720 W » : à vérifier, en dehors du périmètre R61.
- **Erreurs 403 à chaque ouverture de l'atelier** : la console montre 2 à 4 « Failed to load resource: … 403 » (par exemple `e2.out`). Rien n'est visible pour l'utilisateur ; la ressource n'est pas identifiée.
- **Copie de 404 avec des zones qui se chevauchent** : `area-3` et `area-4` sont héritées de 404, et « 1 pan » a créé `area-5` par-dessus. C'est l'état de départ de l'objet copié, pas un geste de la mission.
- **« 1 pan » crée un pan orienté au nord**, avec 0 module (« Aucun module : pan en pente (22°) orienté au nord ») : il faut régler la face à la main. C'est attendu si le dessin part du faîtage, mais à confirmer.

## Objets créés (à nettoyer)

- Lead 1815 « Preuve-R61 … ».
- Calepinage 543 « Preuve-R61 copie 404 » (CAL-2612-0543), copie de 404. État en fin de mission (03:09:43Z) :
  - `area-5`, pan unique, face sud, 6 modules, avec un obstacle de type citerne ;
  - `area-3` et `area-4`, héritées de 404 ;
  - une zone d'exclusion `zone-1` « Preuve-R61 bande coupe-feu ».
- Aucun gabarit de dossier ni modèle n'a été créé. Les réglages société sont remis (voir le tableau).
