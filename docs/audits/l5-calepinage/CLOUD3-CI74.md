# CLOUD3-CI74 : les rouges de la CI de la PR 1721 (lot 74)

Branche `lot69/cloud3-ci74`, partie de `origin/lot69/base-73b` (92cf61fe8), qui contient déjà la tête
rouge `dev-lot74` 5abfe9b51d (run 51425661641) plus huit commits. Un commit par cause, poussé à chaque fois.
Aucun plafond relevé, aucune liste d'exceptions allongée, aucun fichier de test neuf.

## Causes et commits

| # | Rouge | Cause | Correction | Commit |
|---|---|---|---|---|
| 1 | `test_imports_croises_ventes…test_aucune_hausse` | `calepinage/services/arbitrage_devis.py` importait `apps.ventes.services` : 47 fichiers pour un plafond de 46. L'autre sens (ventes vers calepinage) est à 25 / 1, au plafond, pas au-dessus. | La lecture passe par la porte déjà comptée `services/ecart_devis.py`. Mesuré après : 46 / 5 et 25 / 1. | 252eec65f |
| 3 | `test_services_surface…test_la_surface_publique_est_exacte` | `ventes.services.ligne_comparee_au_calepinage` est neuve et voulue (elle sert le choix par article). | Ajoutée à la liste attendue. | 71d1b1351 |
| 2 | `test_acal_services_sans_orphelin` et `check_services_appeles.py` | `choix_par_article` (arbitrage_devis) et `etape_du_calcul` (rapport_ombrage) n'ont d'appelant que dans leur propre module. | Rendues privées (`_choix_par_article`, `_etape_du_calcul`). | d10b01901 |
| 4 | `test_calepinage_villa…test_le_moteur_ne_reference_jamais_apps_web` | La docstring de `core/calepinage/recouvrement.py` citait le chemin du jumeau TypeScript. | Reformulée sans le chemin. | f8b0c8564 |
| 5 et 10 | `check_tests_source_regex.py` et `check_tests_sautes_environnement.py` | Le même test, `test_p102_03_la_case_visee_existe_a_l_ecran` : il lisait le source du front et se sautait quand le front manquait. | Remplacé par deux tests de comportement : côté serveur, les cibles que les services produisent sont exactement quatre identifiants ; côté écran, `SaisiesElectriques.test.jsx` rend le composant et retrouve ces quatre cases. Aucune exception signée. | cda38b050 |
| 9 | `frontend-static`, VX75 | `EtapeToit.helpers.js:295` appelait `.toLocaleString('fr-FR')`. | `formatNumber` de `lib/format.js`. | 8d1513c47 |
| 6a | `test_acal_contour_croise…test_papillon_nouveau_refuse_400_nomme` | Refus plus ancien masqué : la borne neuve des 1 000 m par côté passait avant le refus « se croise ». | Code corrigé : `_pan_trop_grand` ne mesure plus un contour qui se croise, son refus propre le nomme. Le test n'est pas touché. | 761646963 |
| 6b | `test_cal216_import_export…test_pente_hors_bornes_refusee_en_clair_a_l_import` | Test en retard : la phrase de la pente a changé exprès (borne 0 à 60°, « degrés ou % »). Le champ et le pan nommés sont inchangés. | Le test attend la phrase neuve, avec deux assertions au lieu d'une. | b032c46bc |
| 8 | `api-fuzz-pr`, `POST …/arbitrer-devis/` | Le schéma déclarait `garde` comme « n'importe quel JSON » ; la vue n'accepte qu'un côté, ou un côté par article. | Schéma exact (`oneOf` : `devis` / `calepinage`, ou objet `onduleur` / `panneau` / `batterie`, au moins une clé, aucune autre). Un test prouve « conforme au schéma ⇔ jamais 400 » sur 16 corps. Rien dans `api_fuzz_dette.txt`. | 16b72fabb |
| 7 | `backend-openapi` | Instantané en retard. | `check_openapi_schema.py --write` : `CalepinageAsBuiltEnCours` ajouté, `GardeEnum` retiré. Disparition voulue : `garde` était un choix unique (commit 745fe2b20), devenu un choix par article (25111b6c7). | 1b44f892e |
| 11 | `stage-names`, `check_duplicats_litteraux.py` (absent de la liste reçue, rouge dans le même run) | Un bloc de 7 lignes recopié de `EtapeResultats.test.jsx` vers `EtapeSchema.test.jsx`. | Le test déplacé lit l'exemple du contrat tel quel : le bloc recopié ne servait à aucune de ses assertions. | 60e3a8d61 |
| 12 | Suite du commit de la cause 2 | Le renommage dans `rapport_ombrage.py` fait bouger l'empreinte figée du code de rendu (`test_le_code_de_rendu_ne_change_pas_sans_la_version`). | Refigée par `garde_rendu.py`. `VERSION_RENDU` reste à 4 : le document imprimé ne change pas. | 9e376a191 |

## Ce qui a été exécuté

Base Postgres 16 réelle du conteneur (pgvector, unaccent, pg_trgm), Python 3.11. Les tables sont créées
depuis les modèles, sans rejouer les 2 400 migrations (mesuré : 546 migrations en 40 minutes, soit environ
3 heures pour le tout).

- Avant / après sur la base : les deux tests de la cause 6 rouges sans la correction, verts avec.
- Avant / après sans base : causes 1, 2, 3, 4, 5, 9, 10, 11, chacune rouge puis verte par sa garde ou son test.
- Modules entiers touchés : 177 tests verts (`test_api_equipements`, `test_acal_resync_annonce`,
  `test_acal_services_sans_orphelin`, `test_imports_croises_ventes`, `test_calepinage_villa`,
  `test_services_surface`, `test_calx225_troncons_sections`), puis `test_acal_contour_croise` et
  `test_cal216_import_export` (32 verts), les 35 modules `core.tests.*calepinage*` (632 verts).
- `python scripts/ci_guards.py backend-lint-fast` : vert, code 0.
- `python scripts/ci_guards.py stage-names` : 197 gardes vertes, 1 rouge propre à ce conteneur
  (`test_nightly_qa_scripts` exige PowerShell, absent ici ; ce test était vert dans le run).
- `lint-imports` depuis `backend/django_core` : 22 contrats tenus, 0 cassé.
- flake8 à 120 colonnes sur tous les fichiers Python modifiés : propre.
- `check_forme_code.py --base origin/main` et `check_test_placement.py --base origin/main` : verts.
- Front : `node --test "src/**/*.test.mjs"` 4 734 passés, 0 échec ; vitest sur `SaisiesElectriques.test.jsx`
  (12), le dossier `etapes/` (534) et `EtapeSchema.test.jsx` (55) ; eslint propre sur les fichiers modifiés.
- Schéma OpenAPI complet généré : le corps de `arbitrer-devis` y porte bien le `oneOf` attendu.

## Ce qui reste

- `api-fuzz-pr` n'a pas été rejoué (il faut le serveur lancé et Schemathesis). La preuve est le test
  « conforme ⇔ jamais 400 » et la lecture du schéma généré.
- La suite calepinage complète a tourné ici (9 445 tests) avec 78 échecs. Ils viennent du conteneur, pas de la
  branche, à une exception près, corrigée (cause 12) :
  - les réponses 500 viennent du stockage MinIO, absent ici (56 erreurs serveur, 71 refus de connexion au
    port 9000 dans le journal) ; elles n'ont pas été rejouées une à une sur la base intacte ;
  - 15 échecs sans rapport avec le stockage (valeurs de référence de production, performance, tri, deux tests
    de migration qui demandent le graphe des migrations) sont identiques, test pour test, sur
    `origin/lot69/base-73b` intact.
- Des tests tentent de joindre le service d'ensoleillement PVGIS quand rien ne le simule : le proxy du
  conteneur a refusé chaque connexion, aucune n'est partie.
- À la fusion avec d'autres lanes qui touchent le code de rendu, l'empreinte de la cause 12 sera à refiger
  (`python backend/django_core/apps/calepinage/tests/garde_rendu.py`).
- Rouges connus restants dans la liste du run 51425661641 : 0.

## Suite 1 : branche `lot69/cloud3-ci74b` (fusionnée)

| Commit | Cause |
|---|---|
| b3c1841412 | Le test de la garde `next` de la connexion lisait l'ancienne forme du code de `Login.jsx` ; il lit la nouvelle. |
| 93057df138 | Fuzz : la lecture de facture reçoit une vraie image au lieu d'octets au hasard (constat nouveau du mode PR). |
| bffa7b7f93 | Régression de temps réelle (`cal224`) : la pose des noms de pans parcourait tous les modules pour chaque étiquette. Une grille de voisinage ramène 150 ms à 12 ms, dessin identique à l'octet. |

Dans la première passe j'avais classé à tort ce rouge de temps comme du bruit de machine.

## Suite 2 : branche `lot69/cloud3-ci74c` (file permanente du 23/12)

Base : `origin/lot69/base-73b` à ffbd2de254.

| Commit | Cause | Preuve |
|---|---|---|
| 3e335eb044 | Découpe en triangles d'un toit en L dont le creux tombe sur une diagonale : faux recouvrement de pans, dans les deux jumeaux (`core/calepinage/recouvrement.py`, `roofPro11/recouvrementPans.ts`). | 4 rotations fausses sur 14 avant, 0 après ; test Python et test vitest rouges sans la correction. |
| ef8bd48850, aa5b525545 | Rouge `stage-names` du run 51460188377 : la ligne calepinage de l'index de mémoire dépassait 300 caractères. Le premier commit en laissait 312 (mesuré en octets par erreur), le second la remet à la forme de `main` (286). | `python -m unittest scripts.tests.test_plan_claims` : OK. |
| aa7ba2e15b | Feuille A4 par pan (P102-20) : un obstacle qui dépasse la rive recevait les distances de la rive d'en face (« N 0,05 m » pour 7,05 m réels). Il est maintenant écrit « dépasse du bord du pan, non coté ». | Test rouge sans la correction ; 154 tests des planches par pan verts ; empreinte de rendu inchangée. |

### Exécuté sur cette base

- Fuzz en mode PR avec stockage S3 local : `apps.calepinage` 182 opérations, `apps.ventes` 362 opérations, 0 constat nouveau dans les deux.
- Revue adverse du diff du lot par dossier (services, documents et `core`, toit `roofPro11`, front calepinage) ; `ventes`, vues calepinage et tests affaiblis encore en cours à l'écriture de ces lignes.
- Jumeau Python / TypeScript du recouvrement de pans : 20 016 cas comparés, aucun écart d'aire à 0,01 m² près.

### Constats non corrigés, à trancher par l'orchestrateur

1. `VERSION_RENDU` reste à 4 alors que le lot change le contenu du rapport d'étude (ligne « Profil d'horizon », section pompage omise) et le dessin des planches. Sans défaut si aucun document du niveau 4 n'a été remis en production avant ce lot ; état de la production non vérifié (hors de mes droits).
2. Les noms des pans (P102-17) apparaissent sur la planche client ; la coupure « devis signé » de D-ACAL-351 est en cours de vérification.
3. Libellé de l'atelier : « Aucune prise de terre n'est au devis » (`GroupesPretAEnvoyer.jsx`) alors que la condition du serveur est la case du calepinage (« n'est vendue sur ce dossier »). Choix de mots, non modifié.
4. `roofPro11/panneauxEnDouble.ts` : `retirerDUnAutrePan` réduit les panneaux sans recalculer `kwc` ; atteignabilité en cours de vérification.
5. Pour 0,06 m² de recouvrement, le serveur écrit « 0,1 » et l'atelier « 0,06 » (arrondi différent, même calcul).
