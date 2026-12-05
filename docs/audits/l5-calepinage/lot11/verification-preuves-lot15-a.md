# Vérification « lot15-a » — preuves P40 (calepinage L5)

Vérificateur neuf, lecture seule. Worktree `calepinage-l5-lot-11-22be67`, HEAD `6aeecb3e6`. Code servi par la pile : `c5ea98c4e` (ancêtre de HEAD et de `origin/main` ; depuis, sur les fichiers en cause, seul `services/pret_a_envoyer.py` a bougé, d'une ligne : `git diff --stat c5ea98c4e..HEAD -- <fichiers>`).
Sources : trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P40.md` (non suivie par git), les 13 captures de `C:/dev/taqinor-pile-revue/tmp/preuves/P40/` toutes ouvertes (y compris 1553_casa, 730_2026-02-11, 730_2026-03-20, 934_a, que le relecteur n'avait pas relues), `cap.json`, `cap2.json`, `cap3.json`, `objets.json`, et les lignes de `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l. 1898, 1500, 1467, 1033, 1147, 1319, 1227, 1545).
Aucun montant ni nom de client ci-dessous.

## Preuves de serveur : état de la CI
- Le dernier run CI de `main` (`48ede4fc3`, run 47488489961) est vert, mais **`backend-tests-shard` y est `skipped`** (et sur les 6 derniers runs de main). `backend-tests` est vert seulement parce qu'il accepte « tous passés ou sautés » (étape `All shards passed (or were skipped)`). L'hypothèse de l'appelant (« le dernier run de main les a fait tourner ») est donc **fausse** pour ce run-là.
- Dernier run de main où les shards ont VRAIMENT tourné : run 47421059457 sur `de2af7fd6` (2026-12-04T20:40Z), 8 × `backend-tests-shard` = success. `0ee8bb3dc` (ACAL1950) et `e7877121e` (ACAL1937) en sont des ancêtres. Les tests cités plus bas existent sur `origin/main` (vérifié par `git show origin/main:<fichier> | grep -c <test>`, 1 occurrence chacun) et n'ont pas changé entre `de2af7fd6` et HEAD (diff relu : seuls des tests voisins ont changé). « CI verte » veut donc dire ici : **verte au run 47421059457**.

## Verdicts par tâche

### ACAL1553 — COCHABLE
Clauses : (a) la décision est tranchée : oui, `docs/audits/decisions.yml` D-ACAL-80 `reponse: tmy` (2026-11-23). (b) `evaluer-electrique` cite la règle dans `temperatures.detail` : capture 1553_casa (374, Casablanca : froid_c 4.18, source tmy, detail « minimum de l'année type du lieu (règle D-ACAL-80) ») et 1553_fes (375, Fès : −2.82, même règle). Relu à l'œil : la capture dit bien ce que la trace annonce. (c) « Aucun chiffre de tension ne change sans que la décision le dise » : la décision garde le comportement d'avant, donc aucun avant/après à comparer. C'est prouvé par le test `test_acal_norme_et_variabilite.py::UneSeuleRegleDeFroidPourLeDevisEtLeCalepinage::test_devis_et_calepinage_du_meme_site_meme_longueur_maximale` et par `RegleDuFroidDesChainesTest` (CI verte, run 47421059457).
Réserve : la preuve en direct demandait aussi « tensions relevées ». Elles ne sont dans aucune capture. Ce n'est pas bloquant : avec la règle tmy, l'avant et l'après sont le même code.
Constat voisin (à classer hors de cette tâche, voir la correction C4) : la même réponse sert `mention` = « températures habituelles supposées : celles du site ne sont pas connues » (`cap.json` 1553_casa / 1553_fes) à côté de `source: tmy` et d'un froid tiré de l'année type du site.

### ACAL1333 — COCHABLE
- « La carte du 5 lit ⚠ N points à régler » : capture 1333_c, carte R5B-4 « 6 points à régler ». Capture 1333_d, API : le 5 a `points_a_regler=6`, `lu_le` renseigné, `perime=false`. La copie 374 a 5 points après sa lecture (1333_a, carte « 5 points à régler »).
- « Jamais lu ⇒ null, jamais 0 » : 1333_d (376 : null/null/null) et 1333_b (carte du 376 sans pastille).
- « La liste ne lance aucun contrôle » : les deux lectures identiques de la capture 1333_d ne le prouvent pas, puisque `ranger_verdict` ne réécrit rien quand l'empreinte et le verdict sont inchangés. La preuve valable est le test `test_acal_liste_forme.py::ValeursRangeesDeLaListeTest::test_points_a_regler_lus_sur_le_verdict_range` (`agreger` mocké, `assert_not_called`), CI verte.
- « Document modifié ⇒ périmé, l'écran dit seulement à relire » : test `test_points_a_regler_lus_sur_le_verdict_range` (ligne changée ⇒ `[None, lu_le, True]`) et `frontend/src/features/calepinage/CalepinageList.test.jsx` « ACAL1310 … À relire ». Rien n'a été joué en direct, mais la tâche déclare « API seulement — 0 écran ».
- Persistance (lecture complète seule, idempotente, `updated_at` intact) : `test_pret_a_envoyer.py::PretAEnvoyerRouteTest::test_la_lecture_complete_range_son_verdict_le_filtre_non`, CI verte.
- Compte de requêtes de la liste inchangé : `test_acal_liste_forme.py::ValeursRangeesDeLaListeTest::test_le_compte_de_requetes_ne_suit_pas_les_lignes` et `StatutsEtBudgetTest::test_budget_requetes_de_la_liste`, CI verte.

### ACAL1309 — DEFAUT PRODUIT
La preuve en direct de la tâche est « liste rejouée (6 calepinages), valeurs comparées au détail de chacun ». La comparaison faite par le relecteur (capture 1309_liste_6 et `cap3.json`) **échoue** sur `kwc` pour 2 lignes sur 6 :
- 211 : `kwc` = null dans la liste, 21.45 au résultat ;
- 208 : `kwc` = 21.45 dans la liste, 20.02 au résultat, et la liste sert à côté le P50 de cette simulation à 20.02 kWc.
Le verdict « PROUVEE pour les valeurs » du relecteur est donc **faux** : il a lui-même relevé l'écart sans le compter. Ce qui est bien prouvé : production 212/211/208 servie = P50 du résultat arrondi ; null pour 377/376/374 (jamais simulés) ; `compteurs_statut` somme à `tous` (381 = 381 + 0 + 0 + 0, toute la société, pas une liste de 6). Requêtes constantes et « aucun recalcul » : tests `test_le_compte_de_requetes_ne_suit_pas_les_lignes` et `test_six_lignes_lues_sans_rien_recalculer`, CI verte.
Cause et correction : voir « Observation kWc » plus bas.

### ACAL934 — DEFAUT PRODUIT (confirmé par le code)
Capture 934_a (379 : 8 panneaux, module et onduleur null) : `etat` = a_completer partout, mais `points` = 8 à la racine contre `publication.points` = 2 (titre « À compléter : 2 points »), alors que `publication.motifs` compte `{"non_verifiable":6,"omis":2}` = 8 et que le rail dit `nombre_a_regler` 2.
Cause lue à HEAD :
- `backend/django_core/apps/calepinage/services/etat_dossier_electrique.py::etat_de_publication` compte un point par motif `non_verifiable`/`omis`/`sans_source`, soit 8. C'est la règle d'ACAL934. `verdict_publiable`, `verdict_de_conception` (`services/electrique.py` l. 2368), `evaluation_electrique._lecture` (l. 2198 : la racine de la réponse) et `services/assistant.py::_bloc_electrique` (l. 158) servent ces 8.
- `backend/django_core/apps/calepinage/views/electrique.py::_points_du_rail` (ACAL1937, commit `e7877121e`, sur main) remplace ce compte par celui du rail (`nombre_a_regler + nombre_bloquants` de `pret_a_envoyer.agreger(..., etape='electrique')`), et ce **dans le seul bloc `publication`** de `POST evaluer-electrique`. Le remplacement passe par `services/synthese_publication.py::synthese_de_publication`, ligne `servie['points'] = points_du_rail`.
- Une même réponse sert donc deux nombres pour une même valeur, et l'assistant sert 8 pendant que l'écran dit 2. La clause d'ACAL934 « le même nombre de points dans les quatre lectures » est fausse au niveau HTTP. Le test `test_acal_verdict_unique.py::VerdictUnique::test_sans_module_ni_onduleur_quatre_fois_a_completer` reste vert parce qu'il appelle les quatre services directement, sans passer par la vue, donc sans le remplacement.
- ACAL1937 est encore `[ ]` au plan (l. 1855) : son « un seul nombre » n'a été appliqué qu'à un bloc sur quatre.
Non couvert : la bascule a_completer → bloquant « dans le temps » du 379 (`cap2.json` : 934_a/b/c en bloquant 1). Dans 934_x, l'état est bloquant avec `bloquants[]` = 0 et `manquantes[]` = 0 ; c'est cohérent avec le code (racine lue sur `verdict_publiable`, motif TERRE_JUSTIFICATION_MANQUANTE), pas un défaut de plus.

### ACAL594 — COCHABLE
Preuve en direct demandée : « POST variantes-par-module/ avec deux produits ⇒ GET variantes/ liste deux variantes nommées par module ». La capture 594 la montre : 374, `#5 « Module Panneau Canadien Solar 710W »`, `#6 « Module Panneau Jinko 710W »`, `a_repaver:false`. Le stock ne contient que des modules de mêmes cotes, d'où aucune variante « à re-poser » possible sans écrire au catalogue.
Clause « l'autre marquée à re-poser », kWc et panelWatt recalculés, refus nommant `modules`, autre société ⇒ 404 : `test_api_variantes.py::…::test_deux_modules_deux_variantes_nommees` (attend `['Module B 430', 'Module C 600 — à re-poser']`, `panelWatt` 430, `geometry.kwc` 4.3, `resultat` None), `test_cotes_differentes_a_repaver`, `test_fiche_inconnue_ou_incomplete_409_en_nommant_modules`, `test_autre_societe_404`, CI verte.
Verrou : `services/variantes_modules.py::creer_variantes_par_module` appelle `verrou.verifier_ecriture_autorisee` avant toute écriture. Le test couvre le 409 « archivé », pas le cas « devis figé » nommé par la tâche (remarque optionnelle).

### ACAL871 — COCHABLE
Clause 1 (servi, trié, entrées de l'exemple) : capture 871 (102 entrées, ordre famille/clé vrai, `production.p50_kwh`, `electrique.voc_froid`, `batterie.capacite_utile` présentes). Ce sont exactement les 3 clés de `contract_samples/calepinage_explications.json` (lu par python).
Clause 2 (« une phrase qui renvoie à un chemin inexistant fait échouer le test ») : `tests/test_explications.py::…::test_chemin_inexistant_echoue`, avec `test_trou_sans_valeur_echoue`, `test_chiffre_dans_la_phrase_echoue`, `test_cle_en_double_echoue`, `test_la_forme_est_celle_du_contrat_et_son_exemple_est_un_extrait`, CI verte.

### ACAL730 — COCHABLE
Clause 1 et preuve en direct : captures relues à l'œil. Le 2026-02-11 : `decalage_utc_min` 60, équation du temps −14.2, écart 104.6, midi 13.7433 h. Le 2026-03-20 : 0, −7.4, 37.8, 12.63. Le fuseau Africa/Casablanca vient de `profil_societe`. L'arithmétique est cohérente : 60 + 7.59 × 4 + 14.2 = 104.56 ; 12 + 104.6/60 = 13.743.
Clause 2 (« un site sans fuseau est refusé en nommant le champ ») et forme du contrat : `tests/test_acal_soleil_legal_http.py::…::test_409_sans_fuseau_jamais_deduit_de_la_longitude` (`{'site.fuseau': [MOTIF_SANS_FUSEAU]}`), `test_400_date_absente_ou_mal_formee`, `test_404_autre_societe`, `test_cal223_contrats.py::…::test_forme_du_soleil_legal`, CI verte.
Écart documenté, hors « fini quand » : épingle absente ⇒ 200 `{absence: {champ: 'site.pin'}}` au lieu du 409 du plan (T4-U1-018, `test_sans_epingle_l_absence_est_servie_en_200`).

### ACAL1950 — COCHABLE (preuve de serveur)
Fonction interne (`apps/ventes/selectors_calepinage.py::conception_retenue_du_devis`), lue par `apps/calepinage/services/equipements.py`. Aucune route ne la sert telle quelle, donc la clause est de nature serveur.
Le test est `tests/test_acal_design_context_devis.py::ConceptionRetenueTest` (et non `test_selectors.py` comme prévu au plan) :
- `test_recommandee_sans_rend_l_option_sans_et_ses_quantites` : option sans, 35, onduleur, `chaines` None ;
- `test_recommandee_avec_rend_l_option_avec` : avec, 48, chaînes 4 × 12 ;
- `test_option_unique_et_cle_absente_rend_null` : option unique, production None.
CI verte. Le contrat `calepinage_conception_retenue.json` ne contient ni `prix_achat` ni `marge` (lu par python : False/False).
Remarque de procédure : le contrat est arrivé dans le même commit que le code (`0ee8bb3dc`, 4 fichiers), pas « seul sur main ».

## Observation kWc liste ≠ résultat — confirmée (deux définitions, deux nombres)
- Liste : `services/lecture_liste.py::kwc_pose`, puis `_mesures`, puis `services/mesures.py::mesures_du_document(document, {'pose': …})`. Le kWc vient de la fiche du module de chaque pan du **document courant**. Il est remplacé par `resultat.pose.kwc` seulement si `pose.total_modules` ET `pose.kwc` existent et que le compte de modules est égal. Sinon il vaut null quand un pan n'a pas de fiche.
- Résultat : `frontend/src/features/calepinage/production/ResultatHeros.jsx` (« Puissance installée ») lit `production.total.kwc`, c'est-à-dire le kWc **figé à la simulation**.
- 211 (null contre 21.45) : document sans puissance de module par pan, et résultat rangé sans bloc `pose` complet. La liste ignore `production.total.kwc` alors qu'il est rangé.
- 208 (21.45 contre 20.02) : le document dit 30 × fiche = 21.45 et la simulation rangée a été faite à 20.02. `lecture_liste.py::production_annuelle` ne repère une simulation périmée que par `resultat.pose.total_modules` ; sans ce bloc, elle sert le P50 de la simulation à 20.02 sous un kWc de 21.45, donc un couple kWc / production qui ne se correspond pas.
- Ce qui reste à confirmer : la présence ou l'absence de `resultat.pose` en base sur 208 et 211. Les captures tronquent `production.total`, et je n'ai pas accès à la base de la pile.
- La garde prévue pour ce cas, ACAL982 (« la CI échoue dès qu'une grandeur — kWc, production, état électrique — prend deux valeurs »), est encore `[ ]`. Son test `test_acal_verdict_unique.py::GrandeurUnique` ne couvre ni la liste ni le bloc `publication`.

## Tableau récapitulatif

| Tâche | Verdict relecteur | Verdict ici | Ce qui manque / pourquoi |
|---|---|---|---|
| ACAL1553 | PROUVEE | COCHABLE | (réserve : tensions non relevées ; avant = après par décision) |
| ACAL1333 | clause 1 seule | COCHABLE | clauses de serveur prouvées par tests (CI verte au run 47421059457) |
| ACAL1309 | PROUVEE (valeurs) | DEFAUT PRODUIT | kWc liste ≠ résultat sur 211 et 208 ; P50 servi sous un autre kWc |
| ACAL934 | DEFAUT | DEFAUT PRODUIT (confirmé) | `points` 8 à la racine / assistant contre 2 dans `publication` (ACAL1937 appliqué à un bloc sur quatre) |
| ACAL594 | clause 1 seule | COCHABLE | « à re-poser » prouvé par test (stock sans autres cotes) |
| ACAL871 | clause 1 seule | COCHABLE | clause 2 = `test_chemin_inexistant_echoue` |
| ACAL730 | clause 1 seule | COCHABLE | clause 2 = `test_409_sans_fuseau_jamais_deduit_de_la_longitude` |
| ACAL1950 | NON-JOUEE | COCHABLE | `ConceptionRetenueTest` (3 cas), CI verte |

## Corrections à faire (prêtes pour une lane)

**C1 — ACAL934 / ACAL1937 : un seul `points` pour le dossier électrique** (`@lane: calepinage/electrique`)
- Constat : sur un dossier « à compléter », `POST evaluer-electrique` sert `points` = 8 à la racine et `publication.points` = 2. L'assistant sert 8, le titre et le rail disent 2.
- Plus petite correction :
  1. Déplacer `views/electrique.py::_points_du_rail` dans `services/pret_a_envoyer.py`, pour qu'un service puisse le lire sans importer une vue.
  2. Dans `views/electrique.py::evaluer_electrique`, après `synthese_de_publication`, poser `evaluation['points'] = evaluation[CLE_PUBLICATION]['points']` quand la publication n'est pas None.
  3. Dans `services/assistant.py::_bloc_electrique`, servir le même compte quand `etat == 'a_completer'`.
  4. Vérifier `GET resultat/` s'il porte `etat`/`points`.
  - Variante à faire trancher : retirer le remplacement d'ACAL1937 et faire compter au rail les motifs. Le fondateur a dit « un seul chiffre, celui du serveur », pas lequel.
- Test rouge d'abord : `backend/django_core/apps/calepinage/tests/test_acal_verdict_unique.py`. Nouveau cas HTTP dans `VerdictUnique` : 8 modules sans matériel, `pret_a_envoyer.agreger` mocké à 2 ⇒ racine, `publication` et bloc de l'assistant égaux à 2. Mutant : retirer l'alignement ⇒ 8 ≠ 2.

**C2 — ACAL1309 : le kWc de la liste et celui du résultat** (`@lane: calepinage/liste`)
- Constat : 211 a un kWc null dans la liste contre 21.45 au résultat ; 208 a 21.45 dans la liste contre 20.02 au résultat, avec le P50 de la simulation à 20.02.
- Plus petite correction dans `services/lecture_liste.py` :
  1. `annoter` extrait aussi `resultat.production.total.kwc` en SQL (zéro requête de plus).
  2. `production_annuelle` rend None quand le kWc simulé (`pose.kwc` ou, à défaut, `production.total.kwc`) diffère du kWc du document : simulation périmée, même règle que le compte de modules.
  3. `kwc_pose` retombe sur le kWc simulé quand le document n'a pas de fiche par pan et que le compte de modules est égal.
- Test rouge d'abord : `backend/django_core/apps/calepinage/tests/test_acal_liste_forme.py::LectureDeLaCarteSansBaseTest`. Cas « résultat sans bloc pose, `production.total.kwc` rangé ⇒ kwc servi » et « document 30 × fiche, simulation à un autre kWc ⇒ `production_kwh_an` null ».
- Avant de coder : lire `resultat.pose` de 208 et 211 en base pour confirmer la branche suivie.
- Lien : ACAL982 (garde CI « une grandeur, une valeur ») reste ouverte.

**C3 — preuve de CI** (orchestrateur)
- Le run vert de main cité par l'appelant n'a pas fait tourner `backend-tests-shard` (sauté sur les 6 derniers runs).
- Citer le run 47421059457 (`de2af7fd6`, 8 shards verts) comme preuve, ou relancer un run complet sur HEAD avant de cocher.

**C4 — optionnel, correction de texte** (`services/electrique.py::temperatures_site`, branche TMY sans `noct_c`)
- Constat : la branche sert `MENTION_NON_SOURCEE` (« celles du site ne sont pas connues ») alors que le froid vient de l'année type du site.
- Correction : une mention propre à cette branche, qui ne vise que la température chaude supposée.
- Test : `tests/test_acal_norme_et_variabilite.py`.

## Non couvert
- Aucun test lancé localement : pas de Docker, et `zoneinfo` est sans tzdata sur ce poste, donc les décalages 60/0 n'ont pas été recalculés ici.
- La base de la pile n'a pas été lue : `resultat.pose` de 208/211 et la cause de la bascule a_completer → bloquant du 379 restent ouverts.

## Optionnel (hors verdict)
- `midi_solaire_legal_h` servi avec un bruit de flottant (13.743333333333334) ; la valeur est juste au dixième de minute.
- ACAL594 : aucun test pour « devis lié figé ⇒ 409 » (le verrou partagé est appelé, le test couvre « archivé »).
- ACAL1950 : test rangé dans `test_acal_design_context_devis.py` au lieu de `test_selectors.py` ; contrat nommé `calepinage_conception_retenue.json` au lieu de `…_devis.json`.
