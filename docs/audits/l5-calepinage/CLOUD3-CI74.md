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

> **État au 24/12 :** le lot 74 est fusionné dans `main` (PR 1721) SANS cette branche : aucun des commits ci-dessous n'est dans `main` ni dans `origin/lot69/base-73b`. Ils sont à reprendre dans le lot 75. La base du lot 75 (1e42e5cf2f) est fusionnée dans la branche (ae9fd3a51f, sans conflit). La course de `BandeauxCoque.test.jsx` signalée par l'orchestrateur est déjà établie et corrigée ici (f81255b76b : défaut du produit, voir plus bas).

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

### Corrections suivantes de la même branche (revue adverse)

| Commit | Défaut prouvé | Preuve |
|---|---|---|
| b1a7cb57aa | R104-14 remettait en page la page « Bon pour accord » de TOUT devis, accepté compris (marge 28 → 43 px au devis final, contenu mis à l'échelle : texte lisible différent sur un devis déjà signé). Un devis dont la date d'acceptation est posée garde maintenant la page d'avant, octet pour octet. | Test neuf rouge sans la correction (2 sous-cas), 25 tests de `test_quote_engine` verts avec. |
| 42da5c1ca3, acc789c21a | `GET calepinages/<id>/resultat/` servait au technicien (sans droit sur les devis) la phrase d'écart du devis lié, avec ses montants (« 9 229 MAD par an au devis »), contre D-ACAL-106. La clé `ecart` n'est plus servie sans le droit de lire les devis. | Rejeu de bout en bout du relecteur : la phrase a disparu pour le technicien, devis brouillon et envoyé ; 51 tests de `test_acal_ecart_devis` verts ; schéma OpenAPI inchangé. |
| 6dfd9b8097 | Saisies électriques : « Abandonner ma saisie » cliqué alors que le curseur est dans un champ enregistrait la saisie abandonnée (le champ quitté s'envoie), puis l'écran montrait l'ancienne valeur avec « Saisies enregistrées. ». | Test vitest rouge sans la correction (`[{ dc_m: 33 }]` envoyé), 305 tests du dossier `electrique` verts avec. |
| ed2240c0a1 | `export-projet.json` copiait la phrase d'écart du devis lié, avec ses montants, pour tout lecteur du calepinage (la garde des montants ne lit que les noms de clés). | Test neuf rouge sans la correction. |
| 7492f112bc | La réponse de `POST entree-electrique/` servait la même phrase à qui ne lit pas les devis (le `GET resultat/` était déjà fermé par 42da5c1ca3). | Test de bout en bout neuf (lecture et enregistrement, compte sans droit sur les devis) rouge sans la correction ; 101 tests verts avec. |

### Rognage en anglais et tests lents ou instables (même branche)

| Commit | Cause | Preuve |
|---|---|---|
| (repris de `lot69/cloud3-ci74c-anglais`, 7fe7120724) | Page « Bon pour accord » en anglais : « Next steps » restait rogné. La hauteur du bloc d'accord était sous-estimée (« Without battery » passe sur deux lignes à sa largeur naturelle), donc la place du contenu surestimée. L'ancienne condition reste, une seconde s'y ajoute. | 6 cas anglais rouges avant (4 à 8 hypothèses, standard et final), verts après ; HTML français et arabe identique avant et après ; toujours 4 pages. L'anglais « devis final » à 0-3 hypothèses change de mise à l'échelle (son cadre était déjà rogné). Le texte est garanti, le bas du cadre peut encore perdre jusqu'à 13 px de blanc. |
| 22cbcce7e8 | `ToitureDesign.cibleServie` « 09:02 / 08:02 » : le test posait l'heure dans le fuseau du poste, l'écran affiche celle du Maroc. Instant posé en UTC. | Rouge reproduit à `TZ=Europe/Paris`, vert sur 5 fuseaux. |
| 18e5b4ae39 | `perf.test.ts` (`serializeLayout`, borne 300 ms inchangée) : une seule passe à froid, 354 à 508 ms sous charge (4 échecs sur 20) pour ~20 ms à chaud. Meilleure de 5 passes, registre de numérotation oublié avant chacune. À VALIDER par l'orchestrateur : la borne n'est pas relevée, mais la mesure n'est plus celle de la passe à froid. | 20/20 sous charge. |
| 42c7e87a87 | `estimatorPreviewPro11` « reenterCustomLayout » : l'import de l'éditeur était payé dans le corps du test (2,8 à 12 s). Imports remontés en tête. | 0,14 s seul, 92/92. |
| b33552be2e | `usePlanALEntreeDEtape` ACAL1832 : première transformation du chunk paresseux payée dans le test (2 à 10 s). Amorçage en `beforeAll`. | 0,2 s seul, 13/13. |
| f81255b76b | Rouge `frontend-vitest-shard (3)` du run 51464971777 (`BandeauxCoque.test.jsx`, « calepinage neuf : le rail refuse Panneaux… ») : défaut du PRODUIT. `CoqueAtelier.jsx` mettait à jour la fonction de changement d'étape dans un effet passif ; un clic tombé entre la disparition du refus et cet effet lisait l'ancien refus et l'étape restait « toit ». Passé en `useLayoutEffect`. | Test déterministe neuf rouge 3 fois sur 3 sans la correction, vert avec ; 30 rejeux de suite sous charge ; 699 tests du dossier `atelier/coque` verts. La course d'origine n'a pas été revue d'elle-même en local : le lien avec la CI repose sur le symptôme identique. |

Reste non expliqué : sous charge extrême (8 boucles de calcul plus les autres agents), `ToitureDesign.cibleServie.test.jsx` a échoué sur ACAL1816 et ACAL1738 (délais de 20 s dépassés) ; cause non établie.

### Reprise de b1a7cb57aa (second tour sur les devis envoyés ou signés)

Mon premier verrou (« une date d'acceptation est posée ») était faux dans deux cas, prouvés par un second relecteur : un devis envoyé APRÈS la mise en service puis accepté revenait à l'ancienne page rognée (« Prochaines étapes » disparaissait de l'exemplaire signé), et un accepté sans date (donnée ancienne) était remis en page. Remplacé par la coupure du dépôt : `regles_calcul.drapeau_page_accord_d_avant` pose `page_accord_d_avant` pour un devis accepté ou signé avant l'instant réel de mise en service (le même que R104-15, livrés ensemble). Tests : règle (7 cas), moteur (drapeau posé : page d'avant octet pour octet ; tampon seul : page neuve). 114 tests du moteur et des rendus de référence : seul `etude_production_unique` reste rouge, déjà rouge ici sur la base seule.

Second tour, vérifié sans défaut : aucune écriture nouvelle du lot ne touche un devis envoyé ou clos (verrou de ligne et statut relus) ; 1 040 paires de rendus `main` / lot : aucun chiffre ni nombre de pages ne change ; les deux règles neuves (R104-15, P102-12) ont leur coupure.

Phrase d'écart : 173 routes de `/api/django/calepinage/` balayées avec un compte sans droit sur les devis, aucune autre porte ouverte.

### Critique finale de la branche par un relecteur neuf (24/12)

| Commit | Ce que la critique a prouvé | Preuve |
|---|---|---|
| 0a824f3ae4 | Ma correction 3e335eb044 de la découpe du toit en L était incomplète : exacte en mètres, fausse une fois le toit projeté en GPS et tourné (le sommet du creux sort à peine négatif). Un L tourné de 3° « recouvrait » de 6,3 m² le pan logé dans son creux, alerte bloquante fausse ; les deux jumeaux se contredisaient sur 85 cas. Tolérance ajoutée des deux côtés. Le « 0 après » écrit plus haut ne valait que pour mes 14 rotations en mètres. | Tests neufs (7 départs × 120 angles) rouges sans la tolérance, verts avec, côté serveur et côté outil de toit. |
| 18b50edc2c | Ma phrase « dépasse du bord du pan » (aa7ba2e15b) était écrite à tort pour un obstacle rond entièrement dans le pan mais dont l'emprise rectangulaire sort, ou posé exactement sur la rive. Phrase devenue « au ras du bord du pan ou au-delà, non coté ». | 51 tests de la planche verts, empreinte de rendu inchangée. |

Affirmation corrigée : « HTML français et arabe identique avant et après » (rognage en anglais) est faux pour le devis final ACCEPTÉ : en français à 6 hypothèses et en arabe à 7, l'échelle passe de 0,78 à 0,76 ; le texte ne change pas.

À trancher : un devis accepté à la main le jour même de la mise en service, avant l'heure, prend la page neuve (convention écrite de `accepte_ou_signe_avant_retrait` : le jour même compte comme postérieur), alors que son schéma garde l'ancien dessin. Mise en page seule.

Vérifié sans défaut par la critique : le drapeau de la page d'accord sur 11 états ; 162 pages fr/ar/en (texte inchangé, boucle finie) ; aucune mutation du résultat servi ; 80 000 essais de triangulation sans régression ; les 4 tests stabilisés ne perdent aucune assertion ; gardes vertes. Non couvert : rendu PDF réel comparé avant/après, copie signée réelle, navigateur.

### Suites complètes sur la tête fusionnée avec la base du lot 75 (24/12)

`apps.ventes`, `apps.calepinage` et `core`, 25 287 tests (hors rendus PDF réels), base locale sans migrations : 16 échecs et 5 erreurs.

- Deux venaient de cette branche, corrigés par 966a0ae106 : la route `resultat/` exigeait `request.user` (un test existant appelle la vue sans utilisateur) ; `test_d_acal_102_phrases_profil_nouveaux_rendus` n'attendait pas le drapeau `page_accord_d_avant` d'un devis signé avant.
- Un troisième était dû à un changement de phrase fait pendant le lancement (planche par pan), vert depuis.
- Les 17 autres lignes d'échec (8 modules : heure locale, références d'ensoleillement, tri par titre, migrations, générateurs d'application) sont IDENTIQUES sur la base seule et sur la branche (comparaison exécutée sur un second arbre de travail) ; les empreintes HTML de `test_split_devis_solar` aussi. Ils tiennent à cette machine (pas de migrations, versions de bibliothèques), pas au lot.

Pendant ces suites, des tests existants tentent de joindre le service d'ensoleillement ; le proxy de la session refuse chaque connexion (403), rien ne sort.

Revue des tests du lot : aucun test affaibli trouvé (aucun `skip`, aucune borne relevée, aucun fichier de dette grossi).

Run 51464971777 (tête e363d16df1) : `frontend-vitest-shard (3)` rouge sur `BandeauxCoque.test.jsx` (« calepinage neuf : le rail refuse Panneaux… », 10,7 s puis `data-etape` resté à `toit`) ; vert 3 fois sur 3 en local, corrigé par f81255b76b ; `frontend-lint` rouge par ricochet. Le run est vert à sa deuxième tentative.

Run 51460188377 : seul rouge réel `stage-names` (corrigé ci-dessus). `e2e-shard (2)` a été ANNULÉ après 26 minutes sans sortie (nouvelle poussée sur la PR) : ni vert ni rouge, à relire sur le run suivant (51464971777, tête e363d16df1).

`test_moteur_golden_legacy` (scénario `etude_production_unique`, segment 3) est rouge sur ma machine AVANT comme APRÈS mes commits, et vert en CI : écart d'environnement, pas du lot.

### Constats non corrigés, à trancher par l'orchestrateur

HORS LOT (présent sur `main`), prouvé : `GET calepinages/<id>/publier-devis/apercu/` (`views/assistant.py::publier_devis_apercu`, garde `PeutGererCalepinage` seule) sert la référence et les totaux TTC du devis à un compte qui ne lit pas les devis (D-ACAL-106). Non corrigé : hors du diff du lot.

0. PROUVÉ, non corrigé (touche `ToitureDesign.jsx`, réservé à une seule lane, et demande un choix de conception) : après l'arbitrage où l'on garde le CALEPINAGE pour une batterie que seul le devis porte (cas mixte nouveau du lot, et cas « tout calepinage » déjà présent sur `main`), le serveur réécrit le dessin et son empreinte change, mais l'atelier garde l'ancien jeton (`ToitureDesign.jsx` l.583 `garderJeton: true`, envoyé l.884). Si l'utilisateur annule l'aperçu puis enregistre, ou avait une retouche non enregistrée avant de choisir, il reçoit un 409 « modifié ailleurs » pour son propre choix. Reprendre seulement le jeton frais ne suffit pas : le serveur accepterait alors l'ancien dessin et annulerait le choix en silence (prouvé). Pistes : enregistrer le dessin avant d'arbitrer puis mettre la scène à jour, ou recharger la page après le choix. Preuves : `revue/jeton/` du bac à sable de la session (serveur : 3 tests ; front : 5 tests).

1. `VERSION_RENDU` reste à 4 alors que le lot change le contenu du rapport d'étude (section pompage omise : 14 sections au lieu de 15 pour les mêmes entrées) et le dessin des planches. Mécanisme prouvé : une version 4 remise sous `main` serait resservie telle quelle. Sans effet si aucun document n'a été remis en production entre le lot 73 et le lot 74 (D-ACAL-352 : déployés ensemble) ; état de la production non vérifié. Correctif si besoin : passer à 5 et l'assertion `== 4` du test.
2. Noms des pans (P102-17) sur la planche du devis : prouvé, un devis ACCEPTÉ les reçoit aussi (aucune coupure ; `main` n'en dessine aucun). D-ACAL-351 ne vise que le schéma unifilaire, donc pas une violation écrite, mais le dessin d'un devis accepté change (aucun chiffre). Le PDF signé stocké n'est pas touché ; un accepté à la main ou sans PDF signé est re-rendu avec les noms.
3. (corrigé depuis, voir plus haut) « Next steps » rogné en anglais sur la page « Bon pour accord ».
4. Libellé de l'atelier : « Aucune prise de terre n'est au devis » (`GroupesPretAEnvoyer.jsx`) alors que la condition du serveur est la case du calepinage. Choix de mots, non modifié.
5. `roofPro11/panneauxEnDouble.ts` l.88-90 : la branche `renderPlan` seul ne recalcule pas `kwc` ; jugée inatteignable par lecture (tout chemin enregistre ou efface avant), code mort fautif.
6. `services/arbitrage_devis.py::arbitrer` compare le jeton sans verrou de ligne (antérieur au lot, non prouvé).
7. Pour 0,06 m² de recouvrement, le serveur écrit « 0,1 » et l'atelier « 0,06 ».
