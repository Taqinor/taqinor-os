# Chantiers L5 — état de la campagne (à lire EN PREMIER pour reprendre, sur ce poste ou un autre)

Dernière écriture : 25/12/2026, fin du lot 4 (branche `dev-l5-chantiers-lot4-final`, PR #1735, une seule fusion par la file ;
NON déployé : le déploiement est le geste de Reda). Les lots 1 à 3 sont sur `main`.

**Prochaine action unique** : le lot 5, dans une session NEUVE. Rejouer d'abord les étapes en échec du lot 4 (scripts à
réparer, section ci-dessous), puis les constats D1 à D5, la fermeture des deux détours du rôle « Directeur », APOD80,
ACHT1984 et les six tâches de fidélité.

## Lot 4 : état final (25/12/2026, PR #1735, branche `dev-l5-chantiers-lot4-final`)
- Périmètre GELÉ par Reda le 25/12 (« Gèle le périmètre ») : plus aucune correction sauf défaut bloquant ou rouge de CI.
- 81 tâches cochées par la PR, 33 laissées OUVERTES avec leur raison (table : `docs/plans/`, journaux du 25/12) :
  - fidélité : ACHT1401, ACHT1404, ACHT1405, ACHT1406, ACHT1408.
  - étape en direct en échec : ACHT1402, ACHT1908, ACHT1911, ACHT1924, ACHT1961, ACHT1971, ACHT1978, ACHT1981, APOD14, APOD15, APOD21, APOD22.
  - aucune étape jouée (données ou comptes absents de la pile) : ACHT1533, ACHT1920, ACHT1927, ACHT1932, ACHT1966, APOD1, APOD10, APOD2, APOD20, APOD79.
  - autre : ACHT1968, ACHT1983, ACHT1984, ACTR4, ACTR71, APOD77.
  - Détail des étapes en échec : c09 (aucun PDF d'essai ne porte de lien public), c18 et c23 (préparation du script
    refusée par une règle du produit), c21 (le bandeau de la fiche ne nomme pas l'étape cherchée ; le serveur passe bien
    à « Matériel commandé »), c24 (le dialogue d'annulation ne dit pas l'effet sur l'abonnement ; abonnement actif du
    chantier d'essai non établi), c06 (parc SAV fermé prouvé sur la fiche, pas sur « Sur le toit »), k19 (ACTR4) et
    k23 (ACTR71). ACHT1927 (vitesse) : aucune mesure de comparaison sur `main`.
- Acceptation en direct jouée par l'orchestrateur : `docs/audits/acceptation/ACHT/2026-12-25-faf2e59ff.md` et
  `-ac6e6096b.md`, `ACTR/2026-12-25-faf2e59ff.md`, `APOD/2026-12-25-faf2e59ff.md`. Trois étapes arbitrées sur pièce
  (k07, k12, c17 : le script attendait un autre libellé ; l'arbitrage est écrit sur chaque étape).
- Contrat de sortie : P1 à P7 et les cinq profils PASS en UN rejeu d'un relecteur neuf (`lot4/rejeu-final-2/`), joué sur
  `f5133b0378`, donc AVANT les dernières corrections ; celles-ci ont été revues à part par un relecteur neuf sur
  `ac6e6096bd` (`lot4/verif-ciblee/RAPPORT.md`) : 7 corrigées, aucune régression, 1 non jouable (justification d'un
  écart au PDF du bureau : aucune consommation validée au semis ; tenue par un test). Garde d'avant fusion
  (`lot4/garde-fusion-2/`) : bon pour fusion. Écrans : 4 FIDÈLE, 6 PROCHE ; contrat NON tenu sur les dix écrans FIDÈLE.
- Constats de la vérification ciblée, NON corrigés (gel), pour le lot 5 : D1 quantité de « Consommé » tapée sans quitter
  le champ puis Échap, F5 ou retour : perdue sans avertissement ; D2 « Aperçu » de l'archive documentaire dans une
  bande de 24 px, illisible ; D3 Technicien : « Archive indisponible » (404) sur 70 et 68 ; D4 Technicien : « Aperçu »
  offert puis refusé (403) sur 73 ; D5 pack de remise de 74, « 6 pièces manquent » contre « 3 manquent ».
- Restes du second rejeu pour Reda : R2-13 (replanifier une visite écrase l'existante), R2-16 (photo avant la signature
  de sécurité : deux règles contraires), R2-17 (« Terminer la journée » muet sur une sécurité non signée), R2-12 (auteur
  d'une pièce cochée : fait à la Réception, vu en direct le 25/12).
- Décidé par Reda, PAS construit dans ce lot : fermer les deux détours du rôle « Directeur » (D-CHL5-73 à écrire) ;
  brouillon non relu, non testé sur la branche `lane/l5ch5-detours-directeur` (commit `d2046fbf31`).
- Autres ouverts : APOD80 (devis accepté modifié par passe-outre, contrat encore signable à l'ancien prix), ACHT1984
  (numéros de série), D-CHL5-61, D-CHL5-40 à 62, champs de la Réception qui demandent une migration ; le journal des
  réglages montre commission et prix cible à qui reçoit « Voir le journal » (Directeur seul par défaut) ; la migration
  du droit de passe-outre sert tout rôle NOMMÉ « Directeur ».
- Coût au tarif API (`cout_session.py`, 25/12, lots 3 et 4 de cette session) : 864 $ (orchestrateur 285 $, 212 agents
  579 $, dont opus 569 $) ; 702 $ à la fin du lot 3 ; 0 % au-dessus de 200k ; sessions cloud non comptées.
- CI de la branche : 13 passages en échec, 32 annulés avant la tête finale.
- Scripts d'économie de tokens (PR #1738) servis en fin de lot : `scripts/controle_branche.py` annonce sur ce poste
  5 rouges d'heure de Casablanca que la CI n'a pas (écart de fuseau probable, non vérifié).
- Seize sessions cloud arrêtées restent à fermer par Reda ; les deux gardées (« serveur fiche », « transverse ») aussi.

## Lot 3 : état final (25/12/2026)
- Acceptation en direct jouée par l'orchestrateur sur la pile re-semée (code `5ed2daa95e`) : 42 tâches couvertes,
  `docs/audits/acceptation/ACHT/2026-12-25-5ed2daa95.md`. 48 tâches cochées par la PR.
- Laissées OUVERTES faute de preuve à l'écran (construites et testées) : ACHT1508 (signature remontrée à la Réception),
  ACHT1533 (tranche « mise en service »), ACHT1908 (bon en brouillon puis envoyé ; au plan transverse).
- Contrat de sortie NON tenu en entier. Rejeu final d'un relecteur neuf (`lot3/rejeu-final-3/RAPPORT.md`) : P1, P3, P5,
  P6, P7 PASS ; P2 FAIL pour l'Admin Ventes seul (« Générer le pack de remise » offert puis refusé 403, Réception de 73 et
  75) ; P4 FAIL au sens strict (journée terminée : ouvrir « Ma journée » envoie encore une position, refusée 409, erreur
  de console). Aucun montant vu par le Technicien ni le Commercial. Les deux écarts partent au lot 4, non corrigés ici
  (périmètre gelé le 24/12).
- Autres constats du rejeu final, lot 4 : fiche 73, onglet Matériel, « 0/216 » numéros de série quand les autres écrans
  disent 97 sur 222 ; la corbeille d'une photo supprime sans confirmation (le relecteur a ainsi supprimé par erreur la
  photo 155 de la pile de revue) ; journée finie encore dite « Sur site ».
- Garde d'avant fusion (`lot3/garde-fusion-3/RAPPORT.md`) : parcours client PASS, sauf **B1, déjà sur `main` avant le
  lot** : le compte rendu d'intervention remis au client (page publique et PDF) imprime comme posé le matériel
  pré-rempli à l'ouverture de l'onglet « Consommé », sans validation (`field_capture.py::ensure_consommation`,
  `intervention_pdf.py::_consommation_payload`). Envoyé à la session « serveur fiche » en tête du lot 4, avec quatre
  mineurs (PDF « Aucune photo enregistrée », lien délivré avant la fin puis 404, boutons de lien offerts sur un client
  opposé, pose de 80 au 30/12 d'un côté et 29/12 de l'autre).
- Écrans : sept FIDÈLE, trois PROCHE (tableau plus bas, inchangé). ACHT1401, 1402 et 1408 restent ouvertes au plan bien
  que les derniers verdicts les donnent FIDÈLE : à cocher au lot 4 avec un enregistrement.
- Coût local au tarif API (`cout_session.py`, 25/12) : 702 $ (orchestrateur 223 $, 190 agents 480 $, dont opus 470 $) ;
  0 % du coût des agents au-dessus de 200k de contexte ; les sessions cloud ne sont pas comptées.
- CI de la branche : 24 passages en échec et 60 annulés avant la tête finale ; la fusion passe par la file.
- Pile de revue `chl5` : sert `5ed2daa95e`, données marquées par l'acceptation et deux rejeux ; à re-semer avant le lot 4
  (cela change aussi les mots de passe et jetons d'essai que des relecteurs ont laissé paraître).

## Lot 3 (23-24/12/2026, PR #1725) : ce qui est livré
- Les dix écrans repris jusqu'à la maquette ; les réponses de Reda des 23 et 24/12 construites (`lot3/DECISIONS-2312.md`).
- Droits : bureau seul pour valider, annuler et redater une intervention ; « Matériel commandé » exige un bon envoyé
  (le Directeur passe outre) ; le bon de livraison se signe seul, le PV n'existe qu'à partir de « Installé » ; montants
  écrits dans un texte libre masqués à qui n'a pas le droit (ACHT1909) (`lot3/DECISIONS-2312.md`, plan Chantiers).
- Ampleur (commandes git du 24/12, contre `origin/main` 235d6c3b2a) : 997 commits hors fusions ; 5 772 fichiers,
  +77 166 / −5 176, dont hors `docs/` 491 fichiers, +56 393 / −5 078.

## Lot 3 : verdict par écran (dernier relecteur neuf)
| Écran | Verdict | Ce qui sépare de la maquette | Source |
|---|---|---|---|
| Sur le toit | FIDÈLE | rien vu (tour 9 : non-régression seule) | `lot3/verdicts-9/TelToit.md` |
| Ma journée | FIDÈLE | mineur T8-J1, dit réglé ensuite | `lot3/verdicts-8/TelJournee.md`, `verdicts-10/Materiel.md` |
| Matériel | FIDÈLE | 2 mineurs (dont T6-3, recherche « installation ») | `lot3/verdicts-10/Materiel.md` |
| Tous les chantiers | FIDÈLE | mineurs C10-1 à C10-3, C5-4 ; points de forme pour Reda (C5-9, C5-10, D8) | `lot3/verdicts-10/Chantiers.md` |
| Fiche | FIDÈLE | mineurs seulement (T6-3, T10-2, T10-3 à rejouer, F-10, F12-1…) | `lot3/verdicts-12/Fiche.md` |
| Aujourd'hui | FIDÈLE | 8 mineurs corrigeables sans Reda ; météo (décision) | `lot3/verdicts-12/Aujourdhui.md` |
| Fin de journée | FIDÈLE sur ce qui est visible | réserve : « Terminer la journée », choix de photo et note non rejouables ; T9-FIN-2, T12-FIN-1 | `lot3/verdicts-12/TelFin.md` |
| Réception | PROCHE | RC7-3 (moyen) : pas de « Modifier » sur une réserve (ACHT1972, sans Reda) ; mineurs ACHT1973, 1974, 1959, RC12-1 ; RC7-10 à 14 attendent Reda (D-CHL5-42 à 46) | `lot3/verdicts-12/Reception.md` |
| Page du client | PROCHE | PC12-01 (moyen) : pastille « Vous êtes ici » coupée à 390 et 360 px ; PC5-05 (ACHT1932), PC3-04 (ACHT1981) ; Reda : D-CHL5-47 et 48 | `lot3/verdicts-12/PageClient.md` |
| Planning | PROCHE | aucun majeur ; T12-PLA-1 (hauteurs, plus de 4 px d'écart, sans Reda) et météo sans ciel ni température (D-CHL5-40) ; aussi D-CHL5-41 | `lot3/verdicts-12/Planning.md` |

Attention : `verdicts-12` donnent FIDÈLE à Fiche, Aujourd'hui et Fin de journée, mais le patch de coches (fait sur les
tours 9 et 10) laisse ACHT1401, 1402 et 1408 OUVERTES comme PROCHE. voir « Lot 3 : état final » : cocher ou dire pourquoi.

## Lot 3 : parcours rejoués
- Tête `85267443ff` (`lot3/rejeu-final-2/RAPPORT.md`) : P1, P2, P3, P5, P6, P7 et Terrain technicien PASS ; P4 joué à part.
  Neufs : RF2-1 (pastille), RF2-2 (PDF du bon de livraison à +1 heure, cause non prouvée), RF2-3 (mémos comptés comme
  photos). Toujours là : RF-1 photo cassée dans l'aperçu bureau (ACHT1903, D-CHL5-59), RF-3, RF-7 à RF-9. Non joués :
  signatures, PV, contrat, envoi WhatsApp réel, boutons du client, hors ligne, météo et carte. À vérifier en production
  avant le premier envoi : le lien client commençait par `http://127.0.0.1:8051` (sans doute un réglage de la pile).
- P4 droits, même tête (`lot3/rejeu-p4-9/RAPPORT.md`) : Directeur et Commercial PASS ; Responsable, Technicien et Admin
  Ventes FAIL (P49-01 mémos vocaux, P49-03 écran SAV, P49-05 planning du technicien). 46 PASS, 4 FAIL, aucune fuite de
  montant. Corrections faites ensuite (6223973077, 036eb5caad, 2ac9da8a38, e13e201880), PAS ENCORE vues à l'écran :
  `lot3/rejeu-p4-10/` n'a que des captures, pas de rapport. Résultat : voir « Lot 3 : état final ».

## Lot 3 : tâches cochées et ouvertes
Patch de coches (`cochage-v2/resume.md` du scratchpad), appliqué dans l'arbre mais PAS committé :
- 51 cochées (45 prévues, 6 livrées sans tâche : ACHT1529 à 1533 et 1909).
- 8 anciennes ouvertes : ACHT1401, 1402, 1404, 1405, 1406, 1408 (écrans), 1999 et 1429.
- 62 nouvelles ouvertes : 23 GATED (D-CHL5-40 à 62), 39 à construire.
- Il manque l'enregistrement d'acceptation : 45 coches à preuve en direct portent un marqueur d'enregistrement, rempli le 25/12
  (`docs/audits/acceptation/ACHT/`). Sans preuve en direct suffisante : ACHT1903 (FAIL en aperçu), 1508, 1511, 1532,
  1901 (non jouables), 1902, 1528 (non joués).
- Rejugement à l'aveugle (`aveugle-J.md`, `aveugle-K.md`) : 49 tâches, 39 TENUE, 6 PARTIELLE (1515, 1517, 1999, 1506,
  1509, 1516), 0 NON TENUE, 4 NON JUGEABLE (1403, 1405, 1525, 1909). ACHT1506, 1509, 1515, 1516, 1517 et 1525 sont
  cochées au plan : suite donnée à ces verdicts : voir « Lot 3 : état final ».

## Lot 3 : gel K10, figés et CI
- Gel : quatre attentes recalées par l'orchestrateur seul (commit c0b22e877c), aucune valeur attendue changée
  (`contrat-de-sortie.md`). 48 comportements figés au code `6fecc6f7be` : 43 tenus, 2 changés par décision (n° 8 et 9),
  3 non jugés, 0 cassé ; 22 des 26 tests du gel non exécutés à ce contrôle (`figes-48-lot3.md` du scratchpad).
- CI de la tête `4f299fd2f4` (run 51681900308) : ROUGE, `stage-names` seul (plus `ci-gate`) : `test_contrats_api.py` à
  2 001 lignes (C20) et 30 fichiers de test mal placés (AMET84 ; le résumé des coches dit que la garde passe une fois le
  patch committé, non vérifié en CI). Aucun passage vert sur la branche : 22 échecs, 54 annulés.
- Critique adverse (`critique-finale-lot3.md`, code `6fecc6f7be`) : B1 (montant d'une réserve sur le PV) corrigé et revu au
  rejeu P4 (PV 75) ; G1 (portail) : voir « Lot 3 : état final ». Ouverts, d'avant le lot : G2 (texte de réserve copié dans la note d'un devis),
  M1 (les réglages de la société, commission comprise, lisibles par tout compte interne : `reglages-tout-role.md`), M2, M3.

## Lot 3 : ce qui attend Reda
- D-CHL5-40 à 62, toutes `reponse: ouverte` (`docs/audits/decisions.yml`).
- Les choix de l'orchestrateur à confirmer (liste dans `docs/claude-memory/chantiers-decisions-l5.md`).
- La fusion puis le déploiement (`scripts/deploy-prod.ps1`), son geste (corps de la PR #1725).

## Reprise au lot 4 (`etat-lot4.md` du scratchpad, état du 24/12 à 19 h 14)
- Base `dev-l5-chantiers-lot4` (2c4f857ed5 sur le distant) ; décision D-CHL5-30 (`lot4/DECISIONS-2412.md`) : la
  réouverture d'un chantier clôturé passe par le dialogue commun ; deux attentes du gel à recaler par l'orchestrateur.
- Ordre proposé : `test_contrats_api.py` à 2 000 lignes ou moins ; base ← lot 3 ; puis `contrats-onglet`,
  `ecran-directeur`, `srv-directeur` avec le recalage du gel ; empreinte de `docs/CODEMAP.md` ; correction M2 (acte retiré
  encore au portail, non faite).
- 24 tâches sur 24 en code, 22 complètes, APOD10 et APOD17 partielles, aucune cochée ; 101 APOD et ACTR ouvertes ;
  7 migrations (0142 à 0148).

## Coût du lot 3
voir « Lot 3 : état final » (aucun chiffre de coût ni de quota dans les sources lues).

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

## Décisions du lot 1 — historique (D-CHL5-1 à 17 répondues depuis, `decisions.yml`)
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

## Ce qui reste après le lot 2 (dans l'ordre) — historique, repris au lot 3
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

## Décisions qui attendaient après le lot 2 — historique : toutes répondues le 23/12 (`lot3/DECISIONS-2312.md`)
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
