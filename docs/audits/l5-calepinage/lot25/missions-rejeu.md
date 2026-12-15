# Missions de rejeu à l'écran (lot 25) — tâches B et C du tri

Source : `lot24/tri-taches-ouvertes.md` (91 tâches), verdicts `verdicts-R*.md` (lot22, lot24), traces 2026-12-05, 06 et 15, plan `docs/plans/PLAN_AUDIT_CALEPINAGE.md`.
Aucun montant, aucun nom de client, aucune référence de devis dans ce fichier. Rien n'a été exécuté pour l'écrire : les tests nommés sont confirmés EXISTANTS par recherche dans le code, pas rejoués.

## Règles de pile (reprises de `lot22/missions-R84-suite.md`)
- Un seul relecteur « SIMULE » à la fois (enregistrer un calepinage lance une simulation serveur : toute mission qui enregistre compte comme SIMULE).
- Un seul relecteur écrit le CATALOGUE, un seul écrit les RÉGLAGES de la société.
- Travailler sur ses propres objets (lead « Preuve-<mission> », copie par `POST calepinages/<id>/dupliquer/`). Ne jamais envoyer un devis.
- Une clause impossible à l'écran est couverte par un test nommé (`fichier::nom`). Les « TÊTE » dépendent d'un commit plus récent que `8c0964867`.
- Chaque mission écrit `traces/<date>/preuves-<R>.md`.

---
# PARTIE 1 — Tâches écartées

Aucune tâche B ou C n'a de verdict « sans réserve » : rien à écarter à ce titre. La seule déjà favorable est la 1633.

## 1a. Déjà favorable
- ACAL1633 : « COCHABLE AVEC TEST NOMMÉ » (`lot24/verdicts-R87.md`) ; colonnes vues à l'écran, clause « colonne absente » par `frontend/src/features/calepinage/production/PanneauProduction.test.jsx` « ACAL1633 — un bloc entier absent : la colonne reste, dit « — » UNE fois avec son motif (jamais 12 fois) » et « ACAL1633 — le motif servi par le serveur remplace le motif générique ». Réserve de mise en page D4 hors périmètre.

## 1b. Dépendent d'un code pas encore livré (d'après un verdict ou le tri)
- ACAL487 : page hôte non routée (plan : GATED).
- ACAL2056 : code seulement sur `lot25/bouton-resynchro` / dev-lot24 (601c778de, 39ae40ba3, ba24d9598), absent de main.
- ACAL1666 : non cochable (R86) ; la simulation échoue (« pose non simulée »), correctif sur `origin/lot24/simulation-resynchro` non fusionné ; la clause « le résultat ne dit plus… » reste à lire après fusion.
- ACAL1709 : non cochable (R86) ; la ligne ne passe pas au vert après « Resynchroniser » ; correctif sur `lot24/simulation-resynchro`. Branche orange couverte par `backend/django_core/apps/calepinage/tests/test_pret_a_envoyer.py::test_acal1709_devis_recent_a_regles_anciennes_a_resynchroniser` (l.1184) seulement.
- ACAL1630 : défaut (R87) ; `PanneauProduction.jsx::PanneauProduction` ne monte pas `Suppose` en Expert > Production. À rejouer après correction, en désignant l'onduleur : le test nommé n'est pas admissible. (Test existant, partiel : `EtapeResultats.test.jsx` « suppose servi ⇒ section rendue sous la production… ».)
- ACAL1758 : `calepinage-perf.limite.json` absent, limite à fixer d'abord.
- ACAL1426 : spec `frontend/e2e/calepinage-visuel.spec.js` présent, aucune image de référence versionnée ni exécution en CI de PR ; relève du lanceur CI, pas d'un relecteur.
- ACAL2068 : aucune ligne du plan retrouvée (statut inconnu) : à identifier avant toute mission.

## 1c. Prouvables par un test nommé, sans écran (fichiers et intitulés vérifiés par recherche)
Les verdicts de lot22 les jugent « AVEC TEST NOMMÉ » sauf mention contraire.
- ACAL982 : `backend/django_core/apps/calepinage/tests/test_acal_verdict_unique.py` — `test_l_ecart_devis_est_calcule_sur_chaque_cas` (l.462) et `test_chaque_cas_une_valeur`, `test_la_garde_nomme_un_document_faux`.
- ACAL984 : `.../tests/test_cal171_planche.py` — `test_planche_dxf_et_cablage_ont_les_emprises_de_la_conception` (l.580) ; `.../tests/test_acal_compte_surfaces_pose_partout.py` — `test_218_egal_42_plus_176_chaque_surface_une_fois` (l.119). Réserve : « rouge d'abord » non collé (verdict NON COCHABLE reporté) ; le geste manquant est de rejouer sur `684d77f02`, pas un geste d'écran.
- ACAL1010 : `.../tests/test_acal_verdict_unique.py` — `test_chiffrage_egal_devis` (l.632). Le cas était absent lors du tri ancien, il existe maintenant.
- ACAL1670 : `.../tests/test_acal_annee_moyenne.py::GardeAnneeMoyenneTest` (l.989). Réserve R83 : lignes « énergies P50 / par pan » et « heures » non gardées une à une.
- ACAL1674 : `.../tests/test_acal_pertes_servies.py` — `test_aucune_chaine_a_bandes_diodes_omise_motivee_et_non_comptee` (l.282) et jumeau `test_un_vrai_manque_de_diodes_reste_compte`.
- ACAL1961 : `.../tests/test_calx195_validation.py` — `test_une_chaine_qui_produit_plus_que_pvgis_ne_cite_aucun_poste` (l.503) et `test_au_dela_de_la_tolerance_le_poste_principal_est_nomme`.
- ACAL2058 : `.../tests/test_acal_ecart_devis.py` — `test_rapport_etude_imprime_ecart` (l.180) ; la ligne « Production la première année (kWh/an) » vient de `libelles_document.py` ; lecture du PDF d'étude non faite (voir mission M6).
- ACAL1957 : `frontend/src/features/calepinage/atelier/useAtelierBoot.test.js` — `describe('ACAL1957 — après « Générer le devis » (201), l'atelier RELIT design-context …')` (l.280). Réserve R-lot11 : devis, facture et pose valaient le même nombre, la source n'était pas distinguée.
- ACAL1707 : `apps/web/src/scripts/roofPro11/zones.test.ts` — `describe('ACAL1707 — « 2 pans » sur un toit à 4 panneaux pose et enregistre 4 panneaux')` (l.1980). Réserve : la clause « répartis sur les deux pans » est contredite à l'écran (tout sur un pan) ; à trancher par le fondateur.

Non confirmés (titre de test non retrouvé, ne pas les compter) : 1620 (`shadingUi.test.ts`), 1608 (`FactureDuLeadTests`), 1655, 1667, 1933, 1959. Ils restent dans les missions ci-dessous.

Total prouvables par test nommé : 9 (982, 984, 1010, 1670, 1674, 1961, 2058, 1957, 1707). Écartées au 1b : 8. Déjà favorable : 1 (1633). Restent 73 tâches, réparties en 11 missions.

---
# PARTIE 2 — Missions

Échelle « cochables probables » : estimation d'après les traces précédentes (une tâche déjà PROUVEE à l'écran avec une seule réserve compte ; une NON-JOUEE faute de simulation compte à moitié). Estimation, pas un verdict.

## M1 — Toit, Guidé puis Expert (calepinages déjà posés, lecture seule) — LIT SEULEMENT — cochables probables : 5
Préparation : calepinage de départ du toit (le 104 a servi), à 1440 × 900, clair puis sombre quand la tâche le dit. Ne rien enregistrer.
- ACAL1286 — fini quand : le spec de l'étape Toit passe sous le plafond de commandes. Geste : lancer le spec depuis une copie de `frontend/e2e` (identifiants de `helpers.js` changés). Mesurer : nombre d'éléments d'action de la première hauteur. Piège : « Spec non lancée, plafond dépassé » (R1a).
- ACAL1293 — fini quand : Guidé > Toit tient au plus 33 contrôles. Geste : ouvrir Guidé, étape « Le toit », compter les contrôles visibles. Mesurer : le compte (36-37 vus : défaut réel). Piège : la maquette `Main.dc.html` n'a jamais été ouverte.
- ACAL1620 — fini quand : l'ombrage non renseigné est dit tel. Geste : lire l'info-bulle ombrage d'un module. Capturer. Piège : test `shadingUi.test.ts` non confirmé ; trace « non jouée ».
- ACAL1737 — fini quand : le tracé d'allée sans pays réglé dit où le régler, section d'arrivée visible. Geste : Expert > Toit > « Tracer une allée de circulation », suivre le lien. Piège : section d'arrivée hors écran (défaut).
- ACAL1907 — fini quand : clause à relire dans le plan (aucune trace précise retrouvée). Geste : à écrire d'après le plan avant de partir. Piège : aucune trace ni verdict repéré.
- ACAL1925 — fini quand : champs du panneau Expert en colonne, sélecteur de module contenu. Geste : panneau du pan, clair puis sombre. Mesurer : largeur du sélecteur contre le panneau. Piège : capture sombre manquante (R4a).
- ACAL1945 — fini quand : Guidé > Toit n'affiche aucun panneau, la pose revient inchangée aux Panneaux. Geste : aller-retour Toit → Panneaux, comparer l'empreinte et `modifie_le`. Piège : l'en-tête passe à « Modifications non enregistrées » sans geste (clause « pose non modifiée » non prouvée) ; capture à côté de `Main.dc.html` manquante.
- ACAL1966 — fini quand : un toit sans module dit la cause (retrait de rive). Geste : toit de 3 × 1,5 m, trois retraits de 0,8 m, Expert. Capturer la note DANS la zone visible. Piège : la note n'était que dans le JSON ; branche « aucun anneau posable » non exercée (`motifPanVide.ts::causeDuPanVide`).

## M2 — Pose et enregistrement sur copie — SIMULE / ÉCRIT — cochables probables : 4
Préparation : copie par `dupliquer/` du calepinage de 60 panneaux. Une seule personne à la fois.
- ACAL1330 — fini quand : 60 enregistrés, 60 relus, aucune écriture au rechargement. Geste : document de 60 panneaux dont le pan n'a AUCUN `moduleId` résoluble ; rouvrir, lire 60 ; retirer un panneau ; Enregistrer ; GET : n = 59 ; relever les écritures au rechargement (journal réseau). Piège (R85 O-1) : la preuve précédente ne distinguait pas un re-pavage, le module se résolvait.
- ACAL1552 — fini quand : mêmes 60 relus, sans écriture. Geste : Expert > « Remplir automatiquement » > Appliquer > Enregistrer > recharger > Enregistrer sans geste ; comparer empreinte et `modifie_le`. Piège : « Remplir » a posé 28 puis 42 au lieu de 60 : lire ce qui s'affiche et le dire ; le cas « Remplir (60) » n'a jamais été joué.
- ACAL1532 — fini quand : l'alerte de seuil se lit, et après rechargement. Geste : poser jusqu'au seuil, lire la phrase, enregistrer, recharger. Piège : alerte absente après rechargement sans explication.
- ACAL1641 — fini quand : un module hors chaîne dit « · non raccordé ». Geste : Électrique > « Modifier une chaîne », retirer un module de la chaîne 1, Enregistrer, recharger, Expert > « Déplacer les panneaux », survoler CE module. Capturer. Piège : jamais vu (code `shadingUi.ts` l.1287-1289).
- ACAL1665 — fini quand : le choix enregistré « Le plus de panneaux » affiche « N posés — le plus possible ». Geste : choisir, Enregistrer, recharger. Piège : la branche `cible` passe avant `estLePlus` (`affichageErp.ts` l.224-231) ; le choix n'était pas enregistré.
- ACAL1735 — fini quand : « Prêt à envoyer ? » ne redemande plus la pente. Geste : couper le toit en 2 pans, confirmer la pente, enregistrer, recharger, ouvrir « Prêt à envoyer ? » à l'étape TOIT. Piège : la ligne est rangée sous Toit (`PretAEnvoyer.helpers.js` l.20), pas sous Électrique ; pente non propagée après rechargement (défaut).
- ACAL1980 — fini quand : un module retiré du pan est dit à l'étape Électrique. Geste : intercepter la réponse `modules-disponibles` (route Playwright), lire le bandeau. Piège : jamais joué.

## M3 — Résultats et Production, calepinage déjà simulé — LIT SEULEMENT — cochables probables : 4
Préparation : un calepinage dont la simulation est TERMINÉE (vérifier avant de partir ; sinon la mission est vide). Guidé puis Expert > Production, 1440 × 900.
- ACAL1629 — fini quand : clause à relire dans le plan. Piège : « non jouée ».
- ACAL1631 — fini quand : le cas « avec courbe » se lit, pas seulement « sans courbe ». Geste : calepinage avec courbe de charge, Résultats. Piège : seul « sans courbe » vu.
- ACAL1634 — fini quand : la fiche avec dégradation se lit. Geste : Expert > Production, ligne de l'année basse. Piège : la moitié « avec dégradation » n'a pas été jouée.
- ACAL1638 — fini quand : clause à relire dans le plan. Piège : aucune simulation terminée.
- ACAL1646 — fini quand : idem. Piège : aucune simulation terminée.
- ACAL1650 — fini quand : réglage partagé honoré. Piège : réglage partagé avec une autre mission : ne pas lancer en même temps qu'une mission qui écrit les réglages (R91/R83).
- ACAL1652 — fini quand : cas à relire dans le plan. Piège : « cas inatteignable sur la pile » : prévoir un montage ou le déclarer non jouable.
- ACAL1657 — fini quand : le cas « météo seule » nomme ce qui est servi. Geste : lire la ligne d'incertitude et la comparer à `incertitude.composantes` du serveur (GET résultat). Piège : les composantes servies n'étaient pas enregistrées.

## M4 — Électrique, batterie, hors réseau, charges (écrit) — SIMULE / ÉCRIT — cochables probables : 3
Préparation : calepinage copié, lead d'essai. Enregistre des déclarations.
- ACAL1643 — fini quand : douze barres entières lisibles à 1440 et à 375. Geste : saisir les 12 mois à 375. Piège : « facture » et « estimé » coupés en milieu de mot (`overflow-wrap:anywhere`), saisie à 375 échouée.
- ACAL1644 — fini quand : déclaration d'appareils, un champ par ligne, case « groupe » d'au moins 44 px. Geste : captures 1440 et 375 ; provoquer la 2e fenêtre de charge refusée. Piège : le message montrait un chemin technique ; case groupe non mesurée.
- ACAL1645 — fini quand : charge « climatisation » postée et relue. Geste : ajouter la charge, relire le corps POST (type `clim`, pas le littéral « climatisation »), recharger. Piège : le script cherchait le mauvais littéral.
- ACAL1661 — fini quand : onglet Batterie vérifié. Piège : onglet jamais visité.
- ACAL1667 — fini quand : l'avertissement « le groupe démarre sous le seuil » se lit à l'écran, au rechargement. Geste : hors réseau, veille 30 %, groupe démarrant à 20 %, Enregistrer, capturer, recharger. Piège : l'avertissement n'était sur aucune capture.
- ACAL1668 — fini quand : calepinage lié à un devis brouillon portant une ligne batterie. Geste : construire le devis brouillon (jamais l'envoyer). Piège : aucun montage construit.
- ACAL1608 — fini quand : courbe de charge issue de la facture du lead. Piège : la file de calcul était bloquée ; test `FactureDuLeadTests` à confirmer.

## M5 — Résultats avancés (production, cascade, plan de câblage) — LIT SEULEMENT — cochables probables : 4
Préparation : mêmes que M3, plus un calepinage à plusieurs chaînes (9 chaînes pour 1934).
- ACAL1914, ACAL1932, ACAL1933, ACAL1934, ACAL1939, ACAL1940, ACAL1959 — intitulés et clauses à relire dans le plan (aucun verdict ni trace retrouvé pour ces sept tâches). Pour chacune : ouvrir l'étape Résultats ou le document concerné à 1440 × 900, capturer, lire. Pièges connus : 1934 = chaînes courtes invisibles sur 9 chaînes ; 1933 et 1959 relèvent de `test_calx195_validation.py` / `test_calx166_lid.py` (titres non confirmés).

## M6 — Documents PDF et devis (génération) — SIMULE / ÉCRIT — cochables probables : 3
Préparation : calepinage copié, jamais d'envoi. Lire le PDF généré page par page.
- ACAL1320 — fini quand : l'aperçu de « Resynchroniser le devis » prévient avant toute écriture. Geste : jouer les deux clauses, pas seulement la première. Piège : clause 1 vue seulement.
- ACAL1655 — fini quand : le contrat en cascade se lit complet. Piège : le tri a jugé « erreur du relecteur » (26 étapes jamais ouvertes sur 55) : ouvrir TOUTES les étapes.
- ACAL1716 — fini quand : aucun nom de clé ni de chemin dans le rapport d'étude. Geste : générer le rapport d'un calepinage simulé, lire les pages. Piège : « (core.electrique) » et chemins `electrical.equipements[]` vus p.13 et p.15 (défaut confirmé).
- ACAL1719 — fini quand : flèche foncée à liseré pour toute longueur de chaîne, câblage ET pose. Geste : chaîne de 3 modules, puis de 9. Piège : seules les chaînes de 3, 5 et 8 vues ; plan de pose non lu.
- ACAL1722 — fini quand : nomenclature de fixation. Piège : cas absent de la pile : monter le cas.
- ACAL2035 — fini quand : rapport d'étude à deux productions et « Réviser le devis » rejoués. Geste : PA2.8 et PA3 sur le dossier du lead d'essai : proposition et rapport côte à côte, puis « Réviser le devis ». Capturer 1440 × 900, lire le PDF. Piège : le cas « productions égales ⇒ un seul chiffre » doit aussi être joué ; la ligne « Production la première année » vient de `libelles_document.py` (ligne du rapport non lue).

## M7 — Fidélité à la maquette v2 (planches) — LIT SEULEMENT — cochables probables : 2
Préparation : thème clair et sombre, 1440 × 900, planche v1 | v2 | réel à taille native.
- ACAL450 — fini quand : conseils du moteur affichés ; aucun conseil ⇒ aucune carte. Geste : Expert > Panneaux > « Remplir automatiquement ». Piège : la clause « aucune carte » n'est pas vue (test `remplissage_prouve.test.jsx` couvre la carte).
- ACAL1193 — fini quand : rail de l'atelier conforme (test `atelier/Rail.test.jsx`). Piège : aucun verdict retrouvé.
- ACAL1508 — fini quand : schéma conforme (test `EtapeSchema.test.jsx`). Piège : aucun verdict retrouvé.
- ACAL1825 — fini quand : liste jugée FIDÈLE ou chaque écart listé avec correction chiffrée. Geste : mesurer boîtes, textes, rayons, couleurs, nombre de commandes des deux côtés. Piège : la bande de 1200 × 32 px au-dessus de la liste (`57-liste.css::.cliste-page`) doit avoir disparu (correctif `3c667dbb4`, à confirmer servi) ; écarts listés sans correction chiffrée ; aucune colonne v1.
- ACAL1828 — fini quand : Toit sombre fidèle. Geste : thème sombre, mesurer. Piège : le pan est gris identique en clair et en sombre (`underlay.ts::specCoucheFond`) ; imagerie satellite indisponible.
- ACAL1831 — fini quand : Schéma fidèle. Piège : le Given demande d'écrire le catalogue (fiches complètes) : ne pas le faire en même temps qu'un autre relecteur du catalogue.

## M8 — Téléphone et petits écrans (WebKit iPhone 13, 390 × 664) — LIT SEULEMENT, sauf 1808 — cochables probables : 4
Préparation : navigateur WebKit, 390 × 664. 1808 crée un calepinage neuf : le jouer en dernier, une fois la pile libre.
- ACAL1808 — fini quand : au 3e toucher, « Touchez le premier coin pour fermer ». Geste : 4 touchers. Piège : message jamais vu ; jouer hors plein écran.
- ACAL1813 — fini quand : le voile de gestes ne bloque pas. Geste : glissé à un doigt. Piège : déjà PROUVEE ; rejouer sur le code servi.
- ACAL1815 — fini quand : aucun chevauchement sur l'onglet Horizon. Geste : ouvrir le tiroir à la main (le chemin `?onglet=horizon&mode=expert` rend 0 px). Piège : le message d'enregistrement passe sous la barre du bas.
- ACAL1819 — fini quand : recherche et « Filtres » sur une autre ligne. Piège : Filtres est sur une 3e rangée ; capture « avant » manquante.
- ACAL1824 — fini quand : le spec de couche fixe passe. Piège : deux échecs dès l'authentification ; la mesure de 1815 contredit la garde.
- ACAL1982 — clause à relire dans le plan ; aucune trace retrouvée.
- ACAL1841 — acceptation phone : clause à relire dans le plan.

## M9 — Acceptation en direct, lot A (rejeu orchestrateur) — SIMULE / ÉCRIT — cochables probables : 3
- ACAL351, ACAL490, ACAL1031, ACAL1254, ACAL1327 — tâches d'acceptation à rejouer en direct sur la pile (le tri les range « rejeu orchestrateur »). Pour chacune : relire l'intitulé et le « fini quand » dans le plan avant de partir, faire le parcours, enregistrer le fichier `docs/audits/acceptation/ACAL/<date>-<sha9>.md`. Piège général : l'enregistrement doit couvrir chaque identifiant cité et dater le code servi.

## M10 — Acceptation en direct, lot B — SIMULE / ÉCRIT — cochables probables : 2
- ACAL1449, ACAL1554, ACAL1673, ACAL1757, ACAL1975 — même consigne que M9. ACAL1673 : trace partielle, `test_calx5_simulation.py::test_troisieme_livraison_d_un_job_deja_en_cours_echec_dit` couvre le job tué.
- ACAL1347 — fini quand : trois passes chronométrées au repos sous le plafond (`e2e/calepinage-perf.spec.js`). Piège : le banc crée son lead par l'API via `E2E_DJANGO_EXEC` (donc `docker`) : ne se joue que quand la pile tourne ; mesure sensible à la charge du poste, ne rien lancer en parallèle.

## M11 — Parcours de bout en bout (simulation, devis, reprise) — SIMULE / ÉCRIT — cochables probables : 3
Une seule personne à la fois ; jamais d'envoi de devis.
- ACAL2028, ACAL2029 — rejeux d'acceptation (calepinages 2028 et 2029) ; clauses à relire dans le plan.
- ACAL2034 — ombre d'obstacle (ACAL1407), calepinage 1931.
- ACAL2038 — nouveau calepinage : en-tête « Modifications non enregistrées » à 3 s et 16 s ; la réouverture propose « Brouillon d'un autre poste ».
- ACAL2052 — reprise de l'onduleur désigné sur une copie : même lead, puis un autre lead (D-ACAL-217). Piège : la copie ne doit rien changer à l'original.
- ACAL2053 — annonce d'onduleur hybride avant la génération du devis (D-ACAL-218). Piège : ne pas générer le devis jusqu'au bout.

---
# PARTIE 3 — Mode et ordre

Classement par nombre de tâches cochables probables (estimation), les égalités par ordre de risque croissant.

| Rang | Mission | Mode | Tâches | Cochables probables |
|---|---|---|---|---|
| 1 | M1 Toit | lit seulement | 8 | 5 |
| 2 | M2 Pose sur copie | simule / écrit | 7 | 4 |
| 3 | M3 Résultats | lit seulement | 8 | 4 |
| 4 | M5 Résultats avancés | lit seulement | 7 | 4 |
| 5 | M8 Téléphone | lit seulement (1808 écrit, à part) | 7 | 4 |
| 6 | M4 Électrique, charges | simule / écrit | 7 | 3 |
| 7 | M6 Documents, devis | simule / écrit | 6 | 3 |
| 8 | M9 Acceptation A | simule / écrit | 5 | 3 |
| 9 | M11 Parcours | simule / écrit | 6 | 3 |
| 10 | M7 Planches | lit seulement | 6 | 2 |
| 11 | M10 Acceptation B + perf | simule / écrit | 6 | 2 |

- LIT SEULEMENT (parallélisables) : M1, M3, M5, M7, M8. Cinq missions.
- SIMULE / ÉCRIT (une à la fois) : M2, M4, M6, M9, M10, M11. Six missions. M7 (1831) et M10 (1347, mesure) ont chacune une contrainte supplémentaire : catalogue pour 1831, aucune charge parallèle pour 1347.
- Décompte : 8+7+8+7+7+7+6+5+6+6+6 = 73 tâches. Les 18 autres sont écartées en partie 1 (1 favorable, 8 dépendantes, 9 prouvables par test). Le total couvre 91 : 73 + 18.

## Points non couverts
- Aucun test n'a été exécuté ; l'existence des tests nommés est confirmée par recherche textuelle dans le code.
- Pour 1907, 1914, 1932, 1933, 1934, 1939, 1940, 1959, 1629, 1638, 1646, 1652, 1982, 1841, 351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1975, 2028, 2029, 2034, 2038, 2052, 2053, l'intitulé et la clause fine sont à relire dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` avant la mission : aucun verdict précis n'a été retrouvé.
- L'estimation « cochables probables » n'est pas un verdict.
