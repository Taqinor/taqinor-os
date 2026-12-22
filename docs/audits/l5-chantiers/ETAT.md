# Chantiers L5 — état de la campagne (à lire EN PREMIER pour reprendre, sur ce poste ou un autre)

Dernière écriture : 19/12/2026, registre du lot 1 (lane `registre`, branche `lane/l5ch-registre`, partie de
`dev-l5-chantiers-lot1` tête `9b1afa99d2`). L'état du tour 0 (recherche, maquette, contrat) est dans `etat-archive.md`.

**Prochaine action unique** : ouvrir le lot 2 avec `PROMPT-SESSION-SUIVANTE.md` : d'abord rendre verte la CI de
`dev-l5-chantiers-lot1` (rouges listés plus bas), puis fusionner le lot 1 dans `main`, puis les tâches ouvertes du
groupe « Lot 2 : écarts restants » de `docs/plans/PLAN_AUDIT_CHANTIERS.md`.

## Ce que le lot 1 a livré (tout est sur `dev-l5-chantiers-lot1`, PAS encore sur `main`)
Tâches cochées au registre (`docs/plans/PLAN_AUDIT_CHANTIERS.md`, groupe ACHT du 19/12, DONE LOG en fin de fichier) :

| Bloc | Tâches | Ce qui existe |
|---|---|---|
| Serveur d'abord | ACHT1000-1003 | une règle de retard (`installations/retard_chantier.py`), `pret_a_poser` et `prochaine_action` au détail, `…/argent/`, `…/fil/` |
| Coque | ACHT1100-1105 | jetons v2, rail à cinq vues et « Plus », bandeau, frise des sept étapes, prochaine action, carte ; plein cadre au bureau |
| Fiche | ACHT1200-1208 | fiche v2 dans le dialogue `/chantiers?id=`, fil, prêt à poser, argent, client, « Tout le détail », clés servies, aperçu client, lien WhatsApp derrière `peut_contacter` |
| Vues du bureau | ACHT1300-1331 | Tous les chantiers (par étape), Aujourd'hui, Matériel, Planning de la semaine, et leurs lectures serveur |
| Téléphone | ACHT1340, 1350, 1360, 1361 | ma tournée enrichie, « Sur le toit », bilan du jour, « Fin de journée » |
| Client et réception | ACHT1370, 1371, 1380 | suivi public par jeton, « Ce que voit le client », Réception sur tablette |
| Critique adverse | ACHT1390, 1391 | 2 bloquants (B1, B2) et 7 importants (I1-I7) levés |
| Preuve | ACHT1190 | `frontend/e2e/installations-maquettes.spec.js` : captures aux tailles des maquettes |

Restée ouverte : **ACHT1341** (« Ma journée » sur téléphone) : construite, mais verdict tour 2 ÉLOIGNÉ ; elle se coche
avec ACHT1342.

## Verdicts de fidélité (relecteur neuf, capture posée à côté de la maquette)
Fichiers : `lot1/verdicts/<écran>.md` (tour 1) et `<écran>-T2.md` (tour 2) ; captures dans `lot1/preuve/`.

| Écran | Tour 1 | Tour 2 |
|---|---|---|
| Chantiers | ÉLOIGNÉ | PROCHE |
| Fiche | PROCHE | PROCHE |
| Main (Aujourd'hui) | PROCHE | PROCHE |
| Matériel | PROCHE | PROCHE |
| Planning | ÉLOIGNÉ | PROCHE |
| Réception | ÉLOIGNÉ | PROCHE |
| TelClient | PROCHE | PROCHE |
| TelIntervention | PROCHE | PROCHE |
| TelJournee | ÉLOIGNÉ | ÉLOIGNÉ |
| TelPhotos | PROCHE | PROCHE |

Aucun écran n'est FIDÈLE : chaque PROCHE garde des écarts nommés, repris en tâches ACHT1342 et ACHT1400-1408.

## Gel K10
Le gel (`backend/django_core/apps/installations/test_gel_l5_chantiers.py`, détail `lot1/GEL-K10.md`) est vert sur
`a2162de68b` : job `backend-tests` en succès sur le run CI 50430736303. Trois attentes ont été recalées sur le
comportement réel du code intact (commit 95625d1924, fusionné par a2162de68b) ; journal : `contrat-de-sortie.md` §4.

## CI de la tête du lot (`9b1afa99d2`, run 50450055130) : ROUGE, à régler en premier au lot 2
- `stage-names` : paramètre `?message=` de `GET …/chantiers/{id}/lien-whatsapp/` non déclaré au schéma OpenAPI
  (`frontend/src/api/installationsApi.js`) ; duplicata littéral ≥ 6 lignes ; forme du code et placement des tests
  (ces deux derniers : traités par le registre du lot 1, à revérifier sur la CI suivante).
- `frontend-vitest-shard (4)` : `src/features/parametres/useStatutConfig.test.jsx`, cas « chantiers : la synthèse par
  statut suit un réglage arrivé APRÈS la liste ».
- `e2e-shard (1)` : `e2e/fumee-ecrans.partition.js`, fumée des écrans installations (22 routes).
- `frontend-lint` est l'agrégat des lanes frontend (rouge par la lane vitest).
- Tests instables vus par l'orchestrateur, hors module : ACAL2133 (calepinage) et ATCH71 (tâches), ouverts.

## Ce qui n'est PAS fait (dans l'ordre où le faire)
1. CI verte sur la tête du lot, puis fusion dans `main` (une seule fusion, PR depuis `dev-l5-chantiers-lot1`).
2. Les rejeux d'acceptation P1 à P7 sur la pile de revue (aucun enregistrement n'a été fabriqué) :
   P1 fiche v2 en Directeur ; P2 droits ; P3 Aujourd'hui / Matériel / Planning ; P4 téléphone du technicien ;
   P5 page publique de suivi ; P6 Réception ; P7 refus d'un changement d'étape dit en clair.
   La table « tâche → étape » est dans le DONE LOG du plan.
3. Fidélité : ACHT1342 (Ma journée, de ÉLOIGNÉ à PROCHE) et ACHT1400-1408 (de PROCHE à FIDÈLE ou PROCHE sans écart).
4. Données : ACHT1410 (`suivi_par`), 1413 (vignettes du fil), 1414 (totaux des séries en lot), 1416 (check-list du
   jour), 1421 (prix des demandes d'achat), 1423 (une équipe de pose), 1424 (badge Matériel).
5. Transverse (`docs/plans/PLAN_AUDIT_TRANSVERSE.md`) : ACHT1990 (axe et parcours en PR, complété), ACHT1991
   (acompte et type de tranche en lot), ACHT1992 (cockpit sur la règle unique du retard), ACHT1993 (garde des formes
   et fonctions imbriquées).
6. Écart connu non corrigé : « Matériel commandé » avance dès qu'un bon de commande fournisseur est en brouillon
   (`_avancer_materiel_commande` avec `exiger_couverture=False`) : GATED ACHT1908 / D-CHL5-17.
7. Tours de relecteurs sur le produit réel en WebKit, semaine simulée, puis l'étape de vraie vie avec Reda.

## Rejeux en direct sur la pile réelle (19/12/2026, un dossier par rejeu dans `lot1/`)
Chaque rejeu : un agent neuf sur la pile locale (base `erp_revue`), étapes P1 à P7, captures et constats chiffrés.
- Rejeu 1 (`rejeu-direct/`, tête 9b1afa99d2) : P3 et P4 FAIL (C7 check-list en 404 du technicien, C8 faux succès, C9) ; corrigé par ACHT1392.
- Rejeu 2 (`rejeu-direct-2/`, ae6ccde775) : P1, P3, P4, P6, P7 PASS ; P2 FAIL (le technicien lit 110 400 DH dans Contrats) ; P5 FAIL (page client « 4/7 » contre fiche « 1/7 »).
- Rejeu 3 (`rejeu-direct-3/`, 4d4969a9ba) : NE PAS FUSIONNER ; P1, P4, P5, P6, P7 PASS ; P2 FAIL (prix de vente servi au technicien par l'API, le PDF et l'aperçu ; Émettre et Modifier offerts) ; P3 FAIL (équipe et « prêt à poser » différents, fausse date transitoire).
- Rejeu 4 (`rejeu-direct-4/`, c62a5d1) : aucun défaut bloquant prouvé ; P1, P4, P5, P6, P7 PASS ; P2 FAIL (console 403/404 du technicien) ; P3 FAIL (Aujourd'hui « Pas de chantier » pour un technicien qui a une pose, flash de date fausse). GED du PDF figé et `/acte/<jeton>` non essayés (aucun acte émis).
- Rejeu 5 (`2b7cdb218d`) : P1, P3, P4, P5, P6, P7 PASS ; P2 FAIL (un seul appel refusé en console : l'écran Réception du technicien demandait `argent/`). Aucun prix visible sans le droit, aucun défaut bloquant. Enregistrement : `docs/audits/acceptation/ACHT/2026-12-19-2b7cdb218.md`.
- Rejeu 6 (`d86a56fb1b`, ciblé P2 après correction de la Réception) : P2 PASS (aucun appel refusé, aucun montant ; à 390 px le bouton « Ajouter » d'une réserve sort de l'écran sur la Réception, ouvert pour le lot 2) ; détail dans `docs/audits/acceptation/ACHT/` (second enregistrement du 19/12) et `lot1/rejeu-direct-6/`.
- Reste vu au rejeu 5, non corrigé (lot 2) : Aujourd'hui dit encore « Pas de chantier aujourd'hui » pour un technicien dont l'intervention du jour est arrivée puis rentrée au dépôt sans changer de statut ; recherche de l'en-tête coupée à 390 px ; Échap ne ferme pas « Ce que voit le client » ; nom du client écrit « Omar Tazi » ou « Tazi Omar » selon l'écran.
Corrections faites après chaque rejeu : la fuite de prix des actes fermée par tous les chemins, GED comprise (D-CHL5-18) ; les refus dits à l'écran en mots clairs ; Aujourd'hui dit « pas encore parti » ; le chargement de la fiche sans fausse valeur ; les appels refusés du technicien supprimés.
Constats restés ouverts après le rejeu 4, en tâches : ACHT1425 (verdict « prêt à poser » unique), ACHT1430 (nom de personne, Planning « Sans équipe »), ACHT1431 (date de pose stockée deux fois), ACHT1432 (pied offert au technicien, GATED avec ACHT1426), ACHT1433 (documents GED nés de devis ou factures, à vérifier, plan Documents), ACHT1434 (facture de démo hors échéancier, plan Sécurité).

## Décisions : ouvertes, et défauts pris par l'orchestrateur À CONFIRMER
Toutes dans `docs/audits/decisions.yml`, `reponse: ouverte`. Ce ne sont PAS des décisions de Reda.
- Questions sans défaut (GATED, rien construit) : D-CHL5-1 à 5 (indisponibilités, météo, confirmation de date,
  trois photos, client sans nouvelle), D-CHL5-15 (droits du technicien sur noter / lien-rapport), D-CHL5-16 (marque
  sur un lien expiré), D-CHL5-17 (BCF brouillon).
- Défaut de plus : D-CHL5-18 aucun acte du dossier contractuel ne se lit ni ne s'émet sans le droit de voir les prix de vente ; le technicien ne fait plus signer un bon de livraison ou un PV, le bureau envoie le lien (alternative : une version sans montant).
- Défauts appliqués, réversibles, avec leur coût si faux : D-CHL5-6 règle unique du retard ; 7 fiche = dialogue
  `/chantiers?id=` plein cadre, détail replié ; 8 module plein cadre au bureau ; 9 « Par étape » par défaut ;
  10 technicien et commercial sans droit d'achat ne voient que « à charger » ; 11 « à encaisser » = acompte et
  solde ; 12 « Nouveau chantier » non affiché ; 13 ni choix de photos ni confirmation de date ; 14 initiale d'équipe =
  première lettre du nom sans « Équipe ».

## Leçons du lot 1
- (a) Une branche `claude/*` ne reçoit qu'une CI légère : intégrer sur une branche `dev-*`.
- (b) Les claims de plan sont refusés depuis le cloud (403 sur `refs/plan-claims/*`).
- (c) Une pile locale sans Docker est possible dans le cloud : Postgres 16 + pgvector ; migrations à froid 2 h 40 ;
  2 421 fichiers. La lancer au début de la session, en tâche de fond.
- (d) L'outil de capture qui sert l'exemple complet cache les clés non servies : toujours une variante « serveur réel ».
- (e) Des lanes écrites sans base donnent une première CI rouge prévisible (fabriques, droits, N+1).
- (f) La critique adverse a trouvé 2 bloquants qu'aucun test ni relecteur n'avait vus : la garder.
- (h) Un rejeu sur maquette d'API masque les clés non servies : le rejeu sur la pile réelle a trouvé 3 séries de défauts que la CI verte et les captures n'avaient pas vues.
- (i) L'agent de rejeu ne peut pas émettre un acte (garde-fou de session) : les chemins qui exigent un acte émis se prouvent par des tests serveur.
- (g) Une machine de 4 cœurs sature à 8 agents avec un navigateur.

## Coût du lot 1
Session cloud ; quota hebdomadaire illisible. 38 fusions « Pli de la lane » ; 10 relecteurs au tour 1, 10 au tour 2,
1 critique adverse ; 6 rejeux en direct sur la pile et leurs lanes de correction ; environ 75 agents en tout. 154 commits hors fusions ; 234 fichiers, +19 014 / −363 contre
`7887b47cb`.

## Où est quoi
- Découpe et briefs du lot : `lot1/DECOUPE.md`, `lot1/BRIEF-*.md` ; moitiés serveur : `lot1/MOITIES-SERVEUR.md`.
- Critique adverse : `lot1/CRITIQUE-SERVEUR.md` ; gel : `lot1/GEL-K10.md`.
- Contrat de sortie et journal : `contrat-de-sortie.md` ; maquette : `maquettes/` (fait foi, Reda, 19/12).

## Après le lot 1 : trois décisions de Reda construites le 19-20/12 (sur `main`, non déployé)
- PR #1693 : le Technicien remplit les cases, ne modifie ni n'annule un chantier (D-CHL5-19) ; Commercial et
  Commercial responsable lisent l'état seulement, « à facturer » gardé (D-CHL5-20) ; Admin Ventes garde tout.
  Rejeu en direct des cinq profils : `lot1/rejeu-roles/`.
- PR #1694 : bon de livraison et PV de réception en version sans montant pour le technicien (D-CHL5-18 répondue).
  Rejeu en direct (émission, lien, signature à distance, arabe, GED) : `lot1/rejeu-actes/`.
- Restes pour le lot 2, vus à ces rejeux : vue « Par étape » illisible à 390 px et qui dit encore au technicien de
  glisser ; trois appels SAV refusés à Admin Ventes sur une fiche (existait avant) ; « Livré le » vide après une
  signature à distance ; deux cartes « Livraison du matériel » de même référence ; l'ancien lien du technicien
  survit à une régénération par le bureau (sert la version sans montant) ; quelle version le bureau voit comme
  signée après régénération puis signature sur place : à vérifier ; test instable
  `frontend/src/features/calepinage/atelier/PoseReelle.test.jsx` (« 1,5 » lu « 1.5 », tombé une fois en file).
- Pile locale du conteneur : le stockage de fichiers se remplace par `moto_server` (S3 en mémoire, port 9000).

## Lot 2 : fait le 21-22/12/2026 (poste DESKTOP-APTAHF6, branche `dev-l5-chantiers-lot2`, PR #1719 — une fusion par la file, non déployé)
- Livré : les dix tâches de données (ACHT1410, 1413, 1414, 1416, 1421, 1423, 1424, 1425, 1430, 1431), les restes du lot 1
  écrits puis construits (ACHT1440 à 1448), ACHT1990 à 1992, ACHT1433. 25 tâches cochées, chacune avec un test vert en CI
  et, quand sa preuve est à l'écran, une étape PASS d'un enregistrement (`docs/audits/acceptation/ACHT/2026-12-22-*.md`).
- Une seule date de pose (`apps/installations/date_de_pose.py`) et une seule règle du retard (`retard_chantier.py`,
  `selectors_lot.py::chantiers_en_retard_qs`) pour la liste, la fiche, Par étape, Aujourd'hui, Matériel, Planning, le
  pilotage. Un seul compte de check-list. Une prestation n'est jamais proposée dans « Il me manque ».
- Fidélité : deux passes sur la pile RÉELLE. Les dix écrans sont PROCHE, aucun FIDÈLE. ACHT1341, 1342, 1400 à 1408 restent
  ouvertes ; les écarts restants, mesurés, sont dans `lot2/verdicts-2/<Écran>.md` (une trentaine, le plus gros par écran
  en tête de chaque fichier).
- Rejeux en direct (relecteurs neufs, `lot2/rejeu-direct` à `rejeu-direct-5`) : P1, P2, P5, P6, P7 PASS au n° 3, P3 PASS
  au n° 4 ; P4 (technicien) FAIL aux n° 3, 4 et 5 sur des défauts chaque fois corrigés ensuite ; le dernier (compte de
  check-list de la fin de journée) a été vu corrigé sur `e83a4ced0` (`lot2/verdicts-2/_verifs.md`). P4 n'a donc JAMAIS
  été vu PASS en entier d'un seul rejeu : à rejouer en premier au lot 3.
- Critique adverse du diff serveur : `lot2/CRITIQUE-SERVEUR.md` (0 bloquant, C1 à C6 corrigés). Gel K10 intact.
- CI : verte sur `e83a4ced03` (36 jobs). Neuf passages au total (détail des rouges : `lot2/CI-RUN1.md` et l'historique de la PR).

## Ce qui reste après le lot 2 (dans l'ordre)
1. Rejouer P4 en entier ; fermer R5-3 (après « Terminer la journée », « Ma journée » propose encore « Continuer le
   chantier » et « Sur le toit » dit « Fin de journée — à venir », `MaJourneePage.jsx` vers la ligne 250).
2. Fidélité : fermer les écarts de `lot2/verdicts-2/`, écran par écran, « Ma journée » d'abord (contenu de 946 px pour
   844 visibles), puis rejuger. Les onze tâches de fidélité ne se cochent qu'à FIDÈLE.
3. ACHT1434 : revoir sur une base semée à neuf (la pile `chl5` date d'avant le correctif du semis).
4. ACHT1993 : bloquée, le correctif attend sur `lane/l5ch2-divers-acht1993-bloque` (20 écarts chez d'autres propriétaires).
5. Non traités : test instable `PoseReelle.test.jsx` ; double navigation des pages « Plus » (Demandes d'achat,
   Approvisionnement, Interventions…) — question de design, un essai en plein cadre a cassé la fumée des écrans et a été
   annulé ; le calendrier (`InstallationsPage.jsx:112`) lit encore `date_pose_prevue` ; la page publique
   (`suivi_client.py:113`) lit encore la fin prévue brute ; le choix du technicien dit « homonyme 1 sur 2 » tant que
   `crm/views.py::assignable_users` ne sert pas le nom ; une dizaine de champs `*_nom` servent encore l'identifiant.
6. Clés non servies, laissées vides à l'écran : heure de départ du dépôt de demain, position du chantier pour la carte,
   date de pose et équipe de la Réception, image de signature, photo ou mémo d'une réserve, civilité du client,
   téléphone du conseiller ; aucune route pour supprimer une réserve.
7. GATED, inchangé : ACHT1428, ACHT1900 à 1908.

## Décisions à prendre par Reda (registre `docs/audits/decisions.yml`)
- D-CHL5-6 à 14 : défauts du lot 1, toujours à confirmer.
- D-CHL5-21 : le Directeur peut-il sauter une étape du chantier ? (aujourd'hui non, « un pas à la fois »).
- D-CHL5-22 : le Technicien peut-il émettre un acte ? (aujourd'hui oui, version sans montant).
- D-CHL5-23 : quand une échéance entre-t-elle dans « à encaisser » ? (aujourd'hui à la réception seulement).
- D-CHL5-24 : promettre « Nous vous écrivons à chaque étape » ? (défaut : non, aucun message automatique n'existe).
- D-CHL5-25 : nom d'un compte sans prénom ni nom (défaut : courriel, puis « un membre de l'équipe »).
- Défaut pris au lot 2, à confirmer : le bordereau de remise est caché au technicien.

## Leçons du lot 2
- Une correction « faite » par une lane n'atteint pas toujours l'écran : trois défauts ont survécu à deux lanes parce
  qu'un AUTRE lecteur (liste, dialogue, nomenclature gelée) lisait encore l'ancienne source. Chercher tous les lecteurs
  d'une valeur avant de corriger, et rejouer à l'écran après chaque pli.
- Un brief de rejeu faux fabrique un faux échec (P7 décrit par le mauvais geste) : relire le brief contre le gel.
- Ne jamais passer une page en plein cadre sans l'ajouter à `frontend/e2e/helpers.js::ECRANS_PLEIN_ECRAN`.
- La pile de revue doit être semée à neuf après un correctif du semis, sinon la preuve reste rouge pour une donnée.

## Coût du lot 2
134 $ au tarif API (orchestrateur 36 $, 40 agents 99 $ dont opus 90 $) ; 0 % du coût des agents au-dessus de 200 000
tokens de contexte ; orchestrateur à 264 000 de contexte moyen : un lot 3 = une session neuve.

## Pile de revue du lot 2
`C:/dev/taqinor-pile-chl5/` (`batir.sh <ref>`, `DONNEES.md`, `comptes.txt` hors dépôt) ; écran 127.0.0.1:5261, serveur
127.0.0.1:8051 ; la prestation de démonstration y a été rangée à la main dans une catégorie de type service.
