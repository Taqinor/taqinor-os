# Lot 90 — critique finale du diff serveur avant fusion dans `main`

**Verdict : PEUT FUSIONNER SAUF 1 correction** (B1 : la CI serveur est rouge sur la tête, cause déterministe,
reproduite ici). Trois défauts MOYENS suivent ; ils ne conditionnent pas la fusion mais deux d'entre eux changent
un classement sans passer par la coupure.

- Tête jugée : `dev-lot90` à `1a4674b1e9732af85dbbb1e95a0602ccaa1e558b` (PR 1770, `dev-lot90 -> main`).
- Objet : `git diff origin/main...HEAD -- backend ':!*tests*'` (86 fichiers, +1882/−356), puis les tests.
- Lecture seule : aucun fichier du produit touché, aucune branche changée, rien poussé. Ce fichier est le seul créé.
- Moyens : lecture du diff, greps, Python pur (classifieur exécuté sur `origin/main` et sur la tête), journaux de
  la CI. Aucune suite Django, aucune base, aucun navigateur.

---

## BLOQUANT

### B1 — `backend-tests-shard (2)` est rouge : le cliquet des imports croisés `calepinage -> ventes` est dépassé (47 pour 46)

- Où : `backend/django_core/apps/calepinage/services/devis_apercu.py:599`
  (`from apps.ventes.selectors_puissance import role_range`), ajouté par `f97cb07a81` « Lot 90, C16 — le lecteur du
  rôle rangé vit avec les lecteurs de puissance ». Garde : `apps/calepinage/tests/test_imports_croises_ventes.py:57`
  (`PLAFONDS[('calepinage', 'ventes')] = (46, 5)`), test `CliquetDesImportsCroisesTest.test_aucune_hausse`.
- Règle : n° 6 (frontières d'app). L'import passe bien par une porte `selectors*` (le compte « hors portes » reste
  à 5) ; c'est le NOMBRE de fichiers qui monte, et le cliquet « ne fait que baisser ».
- CI (journal du job 161048536772 de l'exécution 52084255970) :
  `FAIL: test_aucune_hausse … AssertionError: … "47 fichiers de apps/calepinage importent apps.ventes (plafond 46)"`,
  `Ran 8008 tests … FAILED (failures=1, skipped=2)`.
- Reproduit ici, sans base (le test est une lecture AST) :
  `python -m unittest apps.calepinage.tests.test_imports_croises_ventes` → `FAILED (failures=1)`, même message.
- Mesure des deux arbres par la fonction `mesurer` du test lui-même :

  ```
  main ventes->calepinage 25 1 plafond 25 1
  main calepinage->ventes 46 5 plafond 46 5
  tete ventes->calepinage 25 1 plafond 25 1
  tete calepinage->ventes 47 5 plafond 46 5
  calepinage->ventes ajoutes : ['calepinage/services/devis_apercu.py'] | hors portes ajoutes : []
  ```

- Le rapport des auteurs (`docs/audits/l5-calepinage/cloud/lot90-A-RAPPORT.md`, l. 313-314) dit avoir traité ce même
  cliquet pour A21 (« Plafond inchangé (46) ») ; C16, écrit après, l'a refait monter. Le rapport prévenait que la CI
  devait rejouer C14 à C17 : elle l'a fait, et elle est rouge.
- Correction attendue (au choix des auteurs, ce n'est pas à ce critique de l'écrire) : lire `role_range` par un
  module de `calepinage` qui importe déjà `ventes` (`calepinage/services/equipements.py:50` en importe déjà
  `apps.ventes.selectors`), ou relever le plafond à 47 avec sa ligne de justification, comme les hausses
  précédentes documentées dans `PLAFONDS`.

## MAJEUR

Aucun défaut majeur trouvé.

## MOYEN

### M1 — `est_prestation` : un VRAI panneau sans puissance lisible dans son nom, dont le nom porte un mot d'entretien, n'est plus un panneau

- Où : `backend/django_core/core/product_roles.py:431-432` (`est_prestation`, branche `entretien`) ; mots :
  `ENTRETIEN_RE` l. 420 (`nettoyage|lavage|entretien|maintenance|dépannage|visite|main d'œuvre`).
- Cause : la branche « pose » garde un panneau nommé AVANT le mot (`not est_panneau(d[:pose.start()])`) ; la branche
  « entretien » exige en plus une puissance (`puissance and est_panneau(...)`). Sans « 550W » dans le nom, tout mot
  d'entretien fait une prestation.
- Exécution (classifieur de `origin/main` et de la tête, mêmes chaînes) :

  ```
  'Panneau solaire Jinko Tiger Neo, entretien offert'            main: pan=True cl=panneau | tete: prest=True pan=False cl=None
  'Panneau solaire bifacial sans maintenance'                    main: pan=True cl=panneau | tete: prest=True pan=False cl=None
  'Panneau photovoltaïque monocristallin - entretien facile'     main: pan=True cl=panneau | tete: prest=True pan=False cl=None
  'Panneau solaire Longi Hi-MO 6 (visite technique offerte)'     main: pan=True cl=panneau | tete: prest=True pan=False cl=None
  'Panneaux solaires Canadian Solar - maintenance incluse 2 ans' main: pan=True cl=panneau | tete: prest=True pan=False cl=None
  'Module photovoltaïque bifacial maintenance réduite'           main: pan=True cl=panneau | tete: prest=True pan=False cl=None
  'Kit installation solaire 3 kWc : 6 panneaux'                  main: pan=True cl=panneau | tete: prest=True pan=False cl=installation
  'Panneau solaire Jinko 550W entretien offert'                  main: pan=True cl=panneau | tete: prest=False pan=True cl=panneau   (puissance lue : gardé)
  ```

- Qui est touché : un produit SANS rôle déclaré ET sans fiche technique (les deux passent avant le nom :
  `ventes/domain/lignes.py::_role_a_la_creation`, `classe_ligne.vend_une_prestation` l. 111). Pour lui, sur un
  brouillon ou une ligne neuve : la ligne n'est plus comptée comme panneau (nombre de panneaux, kWc, garantie de
  panneau), et le taux de repli d'une ligne sans taux ni `Produit.tva` devient le taux standard au lieu du taux
  panneaux (`ventes/serializers.py:52`, `'panneau' in d and not est_prestation(d)`, lu aussi par
  `facturation/serializers.py:162`). Un devis envoyé avant la clé garde son classement par la coupure, sauf par les
  lecteurs directs de M2.
- Portée mesurée : AUCUN nom du catalogue de semis ne change de classe entre `origin/main` et la tête (806 chaînes
  passées par les deux classifieurs). Le défaut demande un nom saisi par une société.
- Faux négatifs, inchangés depuis `main` (constat, pas une régression) : « Pose de panneaux 550W » (la puissance en
  fait un panneau), « Raccordement des panneaux », « Remplacement de panneaux », « Câblage panneaux » restent des
  panneaux (exécuté, mêmes sorties sur les deux arbres).

### M2 — le classement neuf est lu SANS coupure par le dossier 82-21 : fausse alerte « modification du dossier » sur un dossier déjà déposé

- Où : `backend/django_core/apps/ventes/domain/dossier_8221.py:136-140` (`_est_declare` → `classer_produit(nom)`,
  défaut neuf `prestation_exclue=True`, aucun `devis` passé), lu par `equipements_du_devis` (l. 162) et par
  `alertes_modification_dossier` (comparaison à `equipements_figes`, figé UNE fois au dépôt par
  `figer_equipements_dossier_8221`).
- Règle : n° 1 (toute règle de classement neuve passe par la coupure).
- Scénario : avant le déploiement, un devis vend le produit « Nettoyage des panneaux » (ou « Transport des
  panneaux », « Structure de montage pour panneaux ») ; son dossier est déposé : sur `main`,
  `classer_produit('Nettoyage des panneaux') == 'panneau'`, le produit entre donc dans `equipements_figes`. Après
  le déploiement, `classer_produit` rend `None` : `equipements_du_devis` ne le liste plus, sa signature diffère de
  la liste figée, et `alertes_modification_dossier` rend « modification du dossier — accord préalable requis
  (loi 82-21 art. 9) », origine `devis`, sur un devis que personne n'a touché.
- Exécution (le changement de classe ; la suite est lue dans le code, pas exécutée, faute de base) :

  ```
  'Nettoyage des panneaux'             [('est_panneau', True, False), ('classer', 'panneau', None), ('is_panel', True, False)]
  'Structure de montage pour panneaux' [('est_panneau', True, False), ('classer', 'panneau', None), ('is_panel', True, False)]
  ```

- Gravité : alerte interne (jamais un blocage, jamais un document client), et il faut un tel produit sur un dossier
  déposé. Même famille, non suivie jusqu'au bout : `ventes/domain/pompage.py:1431-1432` (`facture_du_devis` compte
  les panneaux par `classer_produit(produit.nom)` sans coupure ; consommateurs non tracés).

### M3 — `vend_une_prestation` répond différemment selon que le produit de la ligne est déjà chargé ou non

- Où : `backend/django_core/apps/ventes/domain/classe_ligne.py:104-107`. Produit non chargé : la fonction rend
  `False` dès que la désignation ne dit pas À LA FOIS un travail et des panneaux. Sa docstring dit que « la question
  reste au lecteur (`repli`) » ; or `role_stocke` (l. 161) rend alors le rôle rangé `panneau`, et `verdict` répond
  sans jamais appeler `repli`.
- Scénario : ligne écrite avant C8 (rôle rangé `panneau`) sur le produit de service « Nettoyage des panneaux »,
  désignation retouchée par le vendeur, devis en brouillon.
- Exécution (doublures : relation à `is_cached`, coupures ouvertes) :

  ```
  'Nettoyage des panneaux'       produit NON charge -> panneau=False role_stocke=None    | produit charge -> panneau=False role_stocke=None
  'Nettoyage annuel'             produit NON charge -> panneau=True  role_stocke=panneau | produit charge -> panneau=False role_stocke=None
  'Entretien annuel (2 visites)' produit NON charge -> panneau=True  role_stocke=panneau | produit charge -> panneau=False role_stocke=None
  'Contrat 2 passages par an'    produit NON charge -> panneau=True  role_stocke=panneau | produit charge -> panneau=False role_stocke=None
  ```

- Lecteur réel sans produit chargé, lu dans le code : `ventes/domain/pipeline.py:750`
  (`_panneaux_par_variante(devis.lignes.all(), devis)`, l. 723 `role_de_ligne(li, désignation)`), qui compare ce
  compte à celui des lignes reçues pour décider de réécrire structure et socles. Les autres lecteurs relus
  (`electrical_service.py:381-386`, `conditions_commerciales.py:346-351`, `conception/moteur.py:436`) lisent
  `ligne.produit` avant de demander : ils voient « pas un panneau ». Deux lecteurs du même brouillon peuvent donc
  compter un nombre de panneaux différent.
- Limite de la preuve : la conséquence de bout en bout (quantités réécrites) n'est PAS exécutée ; je n'ai pas établi
  si les lignes reçues portent `role_devis`, donc pas si `main` avait déjà cet écart sur ce chemin. Le défaut prouvé
  est la réponse qui dépend du cache.

---

## Règle n° 1, clé par clé (deux clés neuves)

| | `en-service:ventes.barres_de_la_pose` (ACAL999) | `en-service:ventes.prestation_jamais_panneau` (C8) |
|---|---|---|
| Posée où | `selectors_deploiement.marquer_mise_en_service`, à la première connexion à la base d'un processus serveur (`brancher_mise_en_service`, `VentesConfig.ready`, `core.health.est_processus_serveur`), `bulk_create(ignore_conflicts=True)` | idem (même liste `CLES_MISE_EN_SERVICE`) |
| Entre le déploiement et la pose | clé absente : un devis envoyé est lu « sorti avant » (ancienne règle), un brouillon lit la règle neuve (`regles_calcul._sorti_du_brouillon_avant`) | idem |
| Devis envoyé PENDANT la fenêtre | dans un processus au code neuf, la clé est posée avant toute requête : pas de fenêtre. Reste, HÉRITÉ du mécanisme et non propre au lot : un processus à l'ANCIEN code qui enverrait un devis après l'instant de la clé (chevauchement de déploiement) — non vérifié | idem |
| Cache par processus | `_CACHE` ne retient que les valeurs TROUVÉES : pas de divergence durable entre gunicorn et celery | idem |
| Lecture en liste (N+1) | une requête par processus ; aucune lecture de clé vue dans `calepinage/services/lecture_liste.py` | idem |

Lu dans le code, non exécuté contre une base.

Barres mensuelles : `etude_chiffrage._roi_principal` ne pose `prod_profil_mensuel` que si
`barres_de_la_pose_ouvertes(devis)` ; `builder.build_quote_data` n'ajoute la clé que présente ; un devis parti avant
garde donc ses données et son empreinte. Le total annuel ne change pas (`productible.production_mensuelle` normalise
des poids).

## Règle n° 2 — classements qui CHANGENT entre `origin/main` et la tête

Catalogue de semis : aucun. Noms adverses qui changent (tous `est_prestation=True`) :

| Nom | `main` | tête |
|---|---|---|
| Pose de panneaux solaires | panneau | non classé |
| Installation de panneaux solaires 6 kWc | panneau | installation |
| Nettoyage des panneaux ; Nettoyage de panneaux solaires 550W ; Entretien annuel des panneaux | panneau | non classé |
| Main d'oeuvre pose panneaux ; Dépose et repose des panneaux ; Livraison panneaux sur site | panneau | non classé |
| Transport des panneaux | panneau | transport |
| Structure de montage pour panneaux ; Structure aluminium pour pose de panneaux | panneau | non classé (pas « structure ») |
| Câble de transport DC panneaux | `est_panneau` vrai, classe `cable_dc` | `est_panneau` faux, classe `cable_dc` |
| les sept noms de M1 | panneau | non classé / installation (FAUX POSITIFS) |

Inchangés (vrais panneaux) : « Panneau solaire pose comprise », « Panneau Jinko 710W - installation incluse »,
« Kit 10 panneaux Jinko 550W installation incluse », « Fourniture et pose de panneaux solaires », « Panneau solaire
livraison incluse », « Panneau Jinko 710W (visite technique offerte) ». Batteries et onduleurs à « installation
incluse » ou « sans entretien » gardent leur classe.

## Autres règles — ce qui a été vérifié

- **N° 3, multi-société** : `lecture_liste` (SQL brut, `WHERE c.company_id = %s AND c.id = ANY(%s)`), `nature_rangee`,
  `lire_les_reglages`, `_hybride` / `_produit_ecarte` / `raison_fiche_a_completer` (`get_produit_scoped(company, …)`),
  `suivre_le_lien_calepinage` (`_devis_verrouille(devis_id, company_id)`) : filtrés. Aucun `company` lu du corps vu
  dans le diff. Rien trouvé.
- **N° 4, prix d'achat et marge** : aucune ligne ajoutée du diff ne sert `prix_achat` ni une marge (grep des lignes
  `+` : seules occurrences, un test qui les INTERDIT et un commentaire). Le bilan de révision ne sert que des prix de
  vente, à `IsResponsableOrAdmin`.
- **N° 5, pompage** : `arbitrage_pompage` ne compare que panneau, pompe et variateur ; le choix est NOTÉ dans
  `calepinage.resultat`, aucune ligne de devis écrite. Rien trouvé.
- **N° 6, frontières** : voir B1. Aucun import neuf de `models` ou `views` d'une autre app dans les lignes ajoutées (seule occurrence :
  `apps.ventes.models` lu par une commande de `ventes` elle-même) ;
  `core.tests.test_calepinage_purete` passe ici (7 tests). `lint-imports` non relancé par moi (CI
  `backend-lint-fast` : vert).
- **N° 7, migration 0046** : `AddField textes_d_origine` (JSON, non unique) + `RunPython(reecrire, rendre)`,
  réversible, ne touche que `ParametresCalepinage`, garde l'original. Vérifié par exécution : les cinq textes figés
  dans `ORIGINES` sont, au caractère près, ceux que `data/profil_depart.json` a produits de `eba3040231` (23/11) à
  `6857212b94` (21/12) — état `ORIGINE` pour les cinq clés sur les huit versions — et leur réécriture est exactement
  la version `81383cff43`. Une référence modifiée par une société ne correspond à aucun texte figé : elle n'est pas
  touchée. L'empreinte de simulation lit le texte d'origine (`sections_pour_l_empreinte`) : aucune simulation
  périmée.
- **N° 8, concurrence** : `reviser_devis` (atomique, `select_for_update`, relecture d'`is_active` → 409),
  `arbitrer` (atomique). Lu, non exécuté.
- **Tests et empreintes** : les cinq `golden/split_*.json` modifiés sont des instantanés AST de fonctions, alignés
  sur des changements de code voulus ; aucun instantané chiffré recapturé. Un seul test assoupli, déjà relevé par
  la première critique (`test_conception_lead._hors_catalogue`, phrase exacte → début + cause + geste).
  `test_acal_ombrage_etude_devis` est durci.

## État de la CI à la rédaction (`gh pr checks 1770`)

- Serveur : `backend-tests-shard` 0, 1, 3, 4, 5, 6, 7 verts ; **2 rouge (B1)**, d'où `backend-tests` et `ci-gate`
  rouges. Le test de B1 est le SEUL échec de la part 2 (`Ran 8008 tests … failures=1`). `api-fuzz-pr` 0 à 7, `backend-lint`, `backend-lint-fast`, `backend-openapi`, `backend-rls`, `bandit`, `semgrep` : verts.
- Hors de mon périmètre, mais rouges sur la même PR : `frontend-lint`, `frontend-vitest-shard (2)` et `(3)`
  (`EtapeResultats.test.jsx` et `usePlanALEntreeDEtape.test.jsx`, ACAL1832 :
  `expected 'clamp(260px, calc(100cqh - 286px), 44…' to be '260px'`). Non analysés.

## Non couvert

- Aucune suite Django lancée, aucune base : le nombre de lignes de production concernées par C8 est inconnu (la
  commande `acal_dryrun_prestation_panneau` n'a pas été lancée en production, dit le rapport des auteurs).
- Les deux rouges locaux que le rapport des auteurs attribue à leur environnement (`test_moteur_golden_legacy`,
  `test_split_devis_solar`) : non vérifiés ici ; les parts de CI finies ne les montrent pas.
- Le frontend, `apps/web`, les appelants de `source_meteo_a_un_essai`, les consommateurs de
  `pompage.facture_du_devis`, le chevauchement ancien/nouveau code au déploiement, l'effet de
  `moteur_ci/composition._avec_la_tension_de_la_fiche` sur une comparaison devis/composition d'un devis déjà envoyé.
- Parties du diff NON lues : `conception/moteur.py`, `conception/valeurs.py`, `domain/apercu_etude.py`,
  `comparaison_pose` (lignes 1782 à 2400 du diff, hors `conception/brouillons.py` qui a été lu).

## OPTIONNEL (ni justesse ni règle : à la discrétion des auteurs)

- `batterie_verdict.faits_de_la_serie` : le taux sans batterie est maintenant `round(direct / production, 4)` sur les
  sommes brutes, l'ancien arrondissait d'abord les deux sommes à 3 décimales ; un écart d'une unité à la 4e décimale
  est possible à une nouvelle simulation.
- `economie_ci._est_panneau` ne donne pas la priorité au nom du produit comme `is_panel` ; `economie_ci_view.py:94`
  l'appelle sans devis (aperçu).
- « Structure de montage pour panneaux » sort de la classe `panneau` (juste) sans entrer dans `structure`.
- `acal_dryrun_prestation_panneau` parcourt toutes les sociétés par défaut (outil d'opérateur, lecture seule).
- `suivre_le_lien_calepinage` avale ses exceptions avec un avertissement journalisé.
- Le SQL brut de `lecture_liste` nomme la table `ventes_devis` depuis `calepinage` (l'ORM la traversait déjà).
