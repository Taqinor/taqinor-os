PRÊT À JUGER 7501579dee (tête du code ; ce rapport est le commit suivant). Réserves : base de test posée sans les migrations de données ; attente de PVGIS réduite mais pas supprimée (décision) ; marge de la borne de la planche en CI non prouvée ; `ToitureDesign.golden.test.jsx` non lancé (aucun fichier frontend touché).

# Cloud 9 — lenteurs (lot69) — rapport

Branche `lot69/cloud9-lenteurs`, fusionnée avec `origin/main` f0d34ca399 (lots 82 et 83). Rien n'est coché, aucune PR,
aucune fusion, aucun déploiement, aucun appel à PVGIS. État au 25/12/2026.

## Ce tour-ci (relance du 25/12)

| Fait | Commit | Vérifié par |
|---|---|---|
| Fusion de `origin/main` f0d34ca399, 2 conflits résolus (`views/electrique.py`, `empreinte_livrable.py`) | e37d51d0ba | contrôle ci-dessous |
| Références d'identité régénérées par le code de `main` SEUL, bornes de requêtes remesurées et resserrées, script de mesure des lectures au dépôt | 18ea973757 | 13 tests d'identité et de bornes verts |
| Plan par défaut de l'aperçu sans les comparaisons facultatives (`comparer=False`) | 7501579dee | `SansAppelFacultatifTest`, dans le contrôle |

Rendu : `VERSION_RENDU` reste 8 (celle de `main`), aucun golden régénéré : la branche ne change aucun octet de sortie.
La valeur figée `EMPREINTE_DU_RENDU[8]` est refigée (e28ae3ad…, `main` : e249585c…) parce que la garde hache le CODE
qui imprime ; `garde_rendu.py` ne demande aucune montée de version.

## Mesures avant → après, après la fusion (toutes exécutées ce tour)

**Planche de 2 000 modules** — `python docs/audits/l5-calepinage/cloud/cloud9_mesure_planche.py <930d66a9f0> <f0d34ca399> .`
(charge 0,4 ; meilleur / médiane / moyenne en ms, 3 tours) :

| Code | Tour 1 | Tour 2 | Tour 3 | Octets |
|---|---|---|---|---|
| 930d66a9f0 (référence) | 2,5 / 2,6 / 2,6 | 2,5 / 2,7 / 2,7 | 2,6 / 2,9 / 3,2 | 121 882 |
| `main` f0d34ca399 (avant) | 7,5 / 7,9 / 7,9 | 5,8 / 6,0 / 6,0 | 7,4 / 7,6 / 7,7 | 123 148 |
| branche (après) | 4,9 / 5,2 / 5,2 | 5,0 / 5,3 / 5,4 | 5,0 / 5,4 / 5,8 | 123 148 |

Le tour 2 de `main` à 5,8 ms est un des deux régimes de cette machine (voir plus bas), pas un autre code.
`test_cal224_perf` (borne de 30 ms en moyenne, parité des 96 feuilles) : 7 tests verts, 3 lancements sur 3.

**Lectures de l'étape Électrique et aperçu** — `cd backend/django_core; DB_NAME=<base> python
../../docs/audits/l5-calepinage/cloud/cloud9_mesure_lectures.py [racine du code]`, 5 appels, charge ~0,8, PVGIS coupé.
Avant = `main` f0d34ca399, après = e37d51d0ba. Meilleur ms ; médiane ms ; requêtes SQL.

| Dossier « conception » | Meilleur | Médiane | SQL |
|---|---|---|---|
| resultat | 168 → 136 | 179 → 154 | 94 → 53 |
| entree-electrique | 179 → 150 | 202 → 159 | 96 → 61 |
| configurations-onduleur | 295 → 168 | 318 → 174 | 157 → 62 |
| raccordement | 238 → 141 | 246 → 146 | 117 → 54 |
| troncons | 165 → 122 | 179 → 131 | 87 → 49 |
| equipements | 15 → 14 | 15 → 15 | 5 → 5 |
| apercu-devis | 132 → 110 | 150 → 113 | 69 → 41 |
| pret-a-envoyer | 211 → 147 | 232 → 149 | 102 → 56 |
| evaluer-electrique | 323 → 151 | 333 → 159 | 165 → 57 |
| evaluer-electrique, essai | 182 → 129 | 206 → 139 | 90 → 52 |

| Dossier « saisi » | Meilleur | Médiane | SQL |
|---|---|---|---|
| resultat | 87 → 93 | 88 → 96 | 37 → 34 |
| entree-electrique | 107 → 106 | 114 → 109 | 43 → 41 |
| configurations-onduleur | 177 → 95 | 191 → 102 | 96 → 37 |
| raccordement | 124 → 93 | 128 → 96 | 54 → 33 |
| troncons | 64 → 68 | 67 → 70 | 26 → 25 |
| equipements | 36 → 34 | 38 → 35 | 14 → 12 |
| apercu-devis | 25 → 22 | 26 → 26 | 9 → 9 |
| pret-a-envoyer | 174 → 139 | 175 → 143 | 74 → 54 |
| evaluer-electrique | 298 → 157 | 305 → 159 | 146 → 58 |
| evaluer-electrique, essai | 94 → 82 | 98 → 84 | 42 → 29 |
| conception-electrique | 40 → 41 | 41 → 45 | 12 → 12 |

| Aperçu du générateur | Meilleur | Médiane | SQL |
|---|---|---|---|
| résidentiel libre | 897 → 544 | 961 → 607 | 176 → 37 |
| saisies de l'écran | 2268 → 1063 | 2321 → 1153 | 180 → 41 |
| 9 panneaux imposés | 1256 → 750 | 1564 → 792 | 155 → 40 |
| commercial, deux options | 919 → 851 | 1039 → 986 | 79 → 76 |
| agricole | 120 → 98 | 122 → 101 | 29 → 27 |

Rien à gagner, dit tel quel : `resultat`, `troncons` et `conception-electrique` du dossier « saisi » (± le bruit),
`equipements`, commerce / industrie et agricole (un seul calcul légitime).

**Plan par défaut de l'aperçu (attente de PVGIS)** — `DB_NAME=<base> python manage.py test
apps.calepinage.tests.test_plan_par_defaut` (dans le contrôle : vert). Appels réseau par aperçu, comptés sur un faux
transport au vrai client : module non bifacial 6 → 1 ; bifacial 6 → 2 (7 → 2 si PVGIS refuse la série à 0°) ; année
type 2 → 1. Le dict ENTIER rendu est égal avec et sans les comparaisons dans 7 cas (monofacial, bifacial au modèle
horaire, bifacial en repli, année type, année type bifaciale, horizon, bifacial + horizon). Sans la ligne du produit
la garde échoue (7 sous-tests, dit par la lane, non rejoué par moi). Le gain en SECONDES n'est pas mesuré (aucun
appel réel permis) : il vaut le nombre d'appels retirés × la latence de PVGIS.

## Contrôle complet après fusion (une fois, tête 7501579dee, un seul script, sortie résumée)

```
check_forme_code --base origin/main : exit 0 ; OK — forme du code conforme (C20).
check_test_placement : exit 0 ; OK — placement des tests conforme (AMET84).
codemap_fingerprint --check : exit 0 ; plan fingerprint OK (7d827af7…)
garde_rendu : exit 0 ; VERSION_RENDU 8 : e28ae3ad… ; fichiers modifiés : 0
flake8 calepinage+ventes : exit 0 ; 0 ligne
lint-imports : exit 0 ; Contracts: 22 kept, 0 broken.
tests (11 modules calepinage et ventes touchés) : exit 0 ; Ran 639 tests in 805.051s ; OK
ci_guards backend-lint-fast : exit 0
ci_guards stage-names : exit 1 ; UN seul pas rouge : QAH11
tests voisins du plan par défaut (4 modules) : Ran 140 tests in 136.528s ; OK
```

- QAH11 (`scripts.tests.test_nightly_qa_scripts`) : 1 échec, `test_message_suit_le_journal_du_serveur`, 7 tests
  sautés faute de `pwsh`. MÊME échec, même nom, sur `origin/main` f0d34ca399 pur dans cette machine (rejoué) : il
  ne vient pas de la branche.
- `node --test "src/**/*.test.mjs"` (bloc du job frontend-static) : 4 587 tests, 17 échecs sur la branche ET sur
  `origin/main` pur, MÊMES 17 noms (listes comparées par `diff`) ; pas de `node_modules` ici. La branche ne modifie
  aucun fichier de `frontend/` ni d'`apps/web/` (`git diff --name-only origin/main HEAD` : 0).
- `ToitureDesign.golden.test.jsx` : NON lancé (il lui faut `npm ci` et vitest) ; même raison, aucun fichier frontend.
- Modules de test : `test_pv78_conception_lead`, `test_conception_lead`, `test_calx390_budgets_requetes`,
  `test_cal224_perf`, `test_cal171_planche`, `test_acal_empreinte_livrable`, `test_cal174_endpoints_planche`,
  `test_acal_materiel_electrique`, `test_acal_cible_lead`, `test_plan_par_defaut`, `test_calx5_simulation` ; puis
  `test_acal_refus_nommes`, `test_chiffrage_conception`, `test_qf3_method_block`, `test_regles_calcul_nouveaux_rendus`.
- Non comparés par noms à `main` : inutile, tout est vert. Sur `main` pur, mes bornes sont rouges comme attendu
  (ex. « 176 not less than or equal to 40 », « 858 != 0 : 1144 compositions, 286 distinctes », evaluer 165 > 57).

## Réserves du rapport précédent, une par une

| Réserve | État |
|---|---|
| Base de test sans migrations de données (`migrate --run-syncdb`) | RESTE. 2 424 migrations : 1 326 après 95 min ici. La CI du lot fera foi. |
| Attente de PVGIS mesurée, non traitée | LEVÉE EN PARTIE : 6 appels → 1 par aperçu (7501579dee). RESTE : PVGIS muet coûte encore 5 s de températures + 3 essais × 30 s de la série du pan ; délais, mémoire d'un échec, tâche de fond = décision du fondateur (la réponse pourrait différer). |
| Marge de la borne de la planche en CI non prouvée | RESTE. Ici 5,2 ms de moyenne pour une borne de 30 ; la CI mesurait 36,4 et 32,8 avant un gain de ×1,5. Repli : `git revert c402366ad3` (retour au meilleur de 20). |
| Mesures pas rejouables au dépôt | LEVÉE pour la planche et les lectures (deux scripts au dépôt). RESTE pour le tableau « PVGIS muet / lent » (horloge simulée, scripts hors dépôt) ; le compte d'appels, lui, est un test. |
| Bornes de requêtes à resserrer | LEVÉE (18ea973757) : `REQUETES_MAX` remesuré après la fusion. |
| Temps des lectures pas mesurés au calme | LEVÉE : tableaux ci-dessus. |
| `dump.rdb` de Redis commité par erreur (c36679048f), retiré ensuite | RESTE dans l'historique de la branche (données d'essai seulement) ; un squash l'efface. Pas de réécriture d'historique permise ici. |
| Empreinte du rendu refigée sans montée de version | Information, pas un défaut : voir plus haut. |
| Non couverts par les relectures adverses : pompage, appel d'offres, `apercu-devis/?surfaces=`, pose réellement simulée, lead avec GPS | RESTE, non repris ce tour. |
| Défaut préexistant : `temperature_min_c` de 80 en base → erreur 500 | RESTE, hors mission, non traité. |

Non vérifié ce tour : les relectures adverses (2 030 réponses, 23 aperçus) datent d'AVANT la fusion de `main` ; après
la fusion, l'identité tient par les tests figés (références produites par `main` seul), pas par une nouvelle relecture.

# Détail par point (écrit avant la fusion ; base d'alors : `main` 235d6c3b2, chiffres d'alors)

## 1. Planche de 2 000 modules — TRAITÉ, sur la branche

**Temps** — script rejouable au dépôt, sans base ni réseau, un processus par arbre :
`python docs/audits/l5-calepinage/cloud/cloud9_mesure_planche.py <arbre de 930d66a9f0> <arbre de 235d6c3b2> .`
(20 appels de `svg_de_planche(geometrie_de_planche(LAYOUT_2000))` après chauffe ; meilleur / médiane / moyenne en ms).

| Code | Au calme (charge ~2,6), 3 tours | Dernier passage du script (charge ~1) |
|---|---|---|
| 930d66a9f0 (référence du 10/11) | 2,5 / 2,7 / 2,7 ; 2,4 / 2,7 / 2,7 ; 2,4 / 2,5 / 2,7 | 2,5 / 2,8 / 2,8 |
| `main` 235d6c3b2 (avant) | 7,3 / 7,9 / 8,0 ; 7,3 / 7,9 / 7,9 ; 7,5 / 7,9 / 7,9 | 7,5 / 8,9 / 10,0 |
| branche (après) | 4,8 / 5,1 / 5,1 ; 4,8 / 5,2 / 5,2 ; 4,8 / 5,2 / 5,2 | 4,9 / 9,4 / 8,0 |

Gain : ×1,5. Il reste ×1,9 au-dessus de la référence. À SAVOIR : cette machine virtuelle a deux régimes (le même
code passe de 5 à 10 ms d'un tour à l'autre, l'ancien de 7,5 à 15) ; le meilleur temps est stable, la moyenne non.
Sortie : 123 148 octets sur `main` et sur la branche (121 882 à la référence). Exécuté.

**Commits fautifs** (bissection de la lane, meilleur temps en ms, mesures bruitées) :
- 529a42ca42 (P102-16, pagination « n / N ») : 3,2 → 6,1.
- c16531a4de (P102-17, noms des pans écrits hors des modules) : 6,1 → 33. C'est la grosse marche.
- bffa7b7f93 (grille des noms, lot 74) l'avait déjà ramenée à 9,8 ; 58e0860d35 (24/12) à 7,8.

**Gains posés** (commits 9dd671b6fe, 2edc0558ed) : les modules sont projetés une seule fois par feuille (ils l'étaient
trois fois : dessin, noms, flèche du nord) ; les coins d'un module se lisent par décalages calculés une fois par pan ;
l'appartenance au pan n'est demandée qu'aux points réellement essayés pour le nom. Aucune mémoire ne survit à l'appel.

**Preuve d'identité** — exécutée par l'orchestrateur :
- `PlancheAuMemeOctetTest` (32 dossiers, 96 feuilles, SHA-256 figés), rangé dans `test_cal224_perf.py` (la garde de
  placement des tests refuse un fichier de test neuf sans tâche cochée) : VERT sur 235d6c3b2 SANS les optimisations
  (test posé seul sur l'ancien code), VERT après.
- `python backend/django_core/apps/calepinage/tests/garde_rendu.py` : `VERSION_RENDU` reste 7, aucun fichier modifié
  par la commande ; `test_acal_empreinte_livrable` : 12 tests verts.
- À SAVOIR pour le juge : la valeur figée `EMPREINTE_DU_RENDU[7]` a été refigée (une ligne de
  `services/empreinte_livrable.py`), comme l'avait fait 58e0860d35 : la garde hache le CODE qui imprime, pas la sortie.
  Aucune montée de version. `_emprise_du_pan` vit dans `planche_mentions.py` (`planche.py` est un fichier mur), que la
  garde ne hache pas : la parité des 96 feuilles le couvre.
- 62 tests verts : parité, `test_cal224_perf`, `test_cal171_planche`.

**Borne** : `test_composition_a_2000_modules_reste_sous_la_borne` est revenu à la MOYENNE (`_chronometre`), borne de
30 ms inchangée ; il passe ici au calme (3 fois sur 3) et à charge 16 (1 fois sur 1). Réserve honnête : la CI avait
mesuré 36,4 et 32,8 ms de moyenne avant 58e0860d35 ; avec un gain de ×1,5 la marge en CI parallèle n'est pas prouvée.
Si le juge préfère garder le meilleur de 20, il suffit d'annuler c402366ad3 (`git revert`).

**Reste lent, pourquoi** : environ 2× la référence. Ce qui reste est le travail ajouté depuis (grille des noms de
pans, sortie plus riche : 123 114 octets contre 121 852) et le formatage des nombres ; le retirer changerait la sortie.

## 2b. Lectures de l'étape Électrique — TRAITÉ, sur la branche (lane C, fusionnée après relecture adverse)

- Requêtes SQL par lecture, avant → après (cache vide, dossier « conception ») : resultat 95 → 71, entrée 95 → 77,
  configurations d'onduleurs 149 → 74, raccordement 113 → 69, tronçons 85 → 64, aperçu du devis 68 → 57,
  prêt à envoyer 100 → 71, évaluer 158 → 71. Dossier « saisi » : configurations 90 → 34, évaluer 138 → 55.
- Temps (médiane, ms, machine chargée ~20, mesure de la lane) : configurations 336 → 190, évaluer 339 → 182,
  prêt à envoyer 251 → 170. Pas remesuré au calme.
- Comment : conception, verdict de publication, produits et fiches lus une fois par appel (`en_une_lecture`), mémoire
  rendue à la fin de l'appel, réussi ou non. `apps/ventes/electrical_service.py` et `core/electrique/` ne sont PAS
  modifiés : ce ne sont pas les points chauds.
- Preuve de la lane : `IdentiteDesLecturesTest` et `RequetesDesLecturesTest` (rangés dans
  `test_calx390_budgets_requetes.py`) ; référence JSON générée avant tout changement ; bornes ROUGES sur 235d6c3b2
  (17 sous-tests, ex. « 158 not less than or equal to 71 »), vertes après. Rejoué par l'orchestrateur : vert.
- Relecture adverse (agent neuf, exécutée) : 2 030 réponses de 37 dossiers comparées octet par octet entre 235d6c3b2
  et la branche (cache froid puis tiède, variantes, 8 corps d'`evaluer-electrique`, écritures suivies de relectures) :
  identiques, hors `request_id` aléatoire de 8 erreurs 500 présentes des deux côtés et `simulation.duree_s`. Schéma
  OpenAPI au même SHA-256. Verdict : SÛR. Non couvert : pompage, appel d'offres, `apercu-devis/?surfaces=`.
- Défaut vu au passage, présent AVANT le lot, non traité : une `temperature_min_c` de 80 posée en base (maximum 70)
  donne une erreur 500 sur `configurations-onduleur/` et `pret-a-envoyer/`.

## 2a. Aperçu du générateur de devis — TRAITÉ, sur la branche (lane B, fusionnée après relecture adverse)

- Requêtes SQL d'un aperçu résidentiel : 176 → 37 (cas d'essai) ; 185 → 46 sur les données de démonstration.
- Calcul par aperçu (minimum / médiane de 5, secondes, machine chargée) : saisies de l'écran 2,19 / 2,31 → 1,02 / 1,05 ;
  compte de panneaux imposé 1,20 / 1,22 → 0,69 / 0,71 ; libre 0,82 → 0,51. Commerce et industrie 0,87 → 0,87 et
  agricole 0,06 → 0,06 : rien à gagner (un seul calcul, `dimensionner_ci`, fait 80 % du temps).
- Comment : un carnet qui vit UN calcul (`apps/ventes/domain/memo_calcul.py`) : réglage des gammes, catalogue et
  panneau par défaut lus une fois ; une même taille n'est composée qu'une fois (1 144 compositions demandées, 286
  distinctes) ; un même balayage de stockage n'est calculé qu'une fois.
- Preuve de la lane : `ApercuIdentiqueTests` (5 aperçus complets figés AVANT les gains), `ApercuRequetesTests`
  (ROUGE avant : « 176 not less than or equal to 40 » et « 858 != 0 : 1144 compositions, 286 distinctes » ; vert
  après), `CarnetDuCalculTests` — rangés dans `test_conception_lead.py`. Rejoué par l'orchestrateur : 11 tests verts.
- Relecture adverse (agent neuf, exécutée) : 23 aperçus avant / après identiques ; 15 375 relectures du carnet
  recalculées sans carnet : 0 écart, 0 objet partagé modifié. Verdict : SÛR, avec UNE faiblesse prouvée et corrigée
  par l'orchestrateur : deux barèmes (`TrancheTable`) de mêmes paliers mais de seuils différents avaient la même clé
  (leur `repr` ne dit pas le seuil). Aucun chemin actuel ne l'atteignait. La clé lit maintenant les attributs
  (`memo_calcul.empreinte`), test `test_un_bareme_ne_se_confond_pas_avec_un_autre_de_memes_paliers`.
- Non couvert : pose de calepinage réellement simulée, matériel désigné au calepinage, lead avec coordonnées GPS.

## Les 58 s et les > 20 s de la revue : NON reproduits ; l'attente de PVGIS est mesurée, pas traitée

Aucune lecture ne dépasse 2,3 s dans cette session. Les gains ci-dessus sont réels mais ne peuvent pas expliquer 20 ou
58 s. Mesure faite par un agent à part, avec un faux transport et une horloge simulée (aucun appel réel ; scripts hors
dépôt, PAS encore rejouables au dépôt) :

| Route, cache vide | PVGIS muet | PVGIS refusé tout de suite | PVGIS qui répond en 1 / 4,9 / 15 / 25 s | 2e appel |
|---|---|---|---|---|
| Aperçu, lead sans toit tracé, mode météo choisi, fiche du module remplie | 11 appels, 102 s de mur (326 s en série) | 7 s (pauses entre reprises) | 7 appels : 4 / 19,6 / 45 / 65 s | muet : 97 s encore (l'échec n'est pas gardé) |
| Aperçu sans mode météo ou sans fiche | 1 appel (températures), 5 s | 0 s | — | 0 s |
| Étape Électrique, températures non saisies | 1 appel au plus, 5 s | 0 s | — | 0 s (disjoncteur de 5 min) |
| Étape Électrique, températures saisies | 0 appel | 0 | 0 | 0 |

- Chemin de l'aperçu : `plan_par_defaut.simuler_plan_par_defaut` → `simulation.simuler_calepinage`, DANS la requête
  web : série de référence 3 essais × 30 s (+ 2 s + 5 s) après 5 s de températures = 102 s. Après un échec, seul le
  drapeau des températures est gardé (5 min) ; rien pour les séries, PVcalc ni NASA POWER.
- 58 s : un PVGIS LENT qui répond donne entre 45 s (15 s par appel) et 65 s (25 s par appel). C'est l'explication la
  plus probable ; la latence réelle de la pile de revue n'est pas connue d'ici.
- > 20 s à l'étape Électrique : PVGIS seul ne l'explique pas (5 s au plus, une fois). Inférence NON mesurée : un aperçu
  de 45 à 102 s occupe un worker (4 workers synchrones dans `docker-compose.yml`) et les lectures font la queue.
- Appels faits puis jetés par l'aperçu : tout sauf la série de référence (autre base, série horizontale pour un module
  non bifacial, PVcalc, NASA POWER).

**Ce qui pouvait être gagné sans changer la réponse — FAIT depuis (7501579dee, voir en tête)** ; texte d'origine : appeler le plan par défaut avec `comparer=False`
(paramètre existant de `simuler_calepinage`, déjà employé par le balayage). Vérifié par deux agents sur un cas : plan
identique, 7 appels → 2, 4 → 2 s à 1 s par appel ; à 15 s par appel, environ 20 s au lieu de 45 (calculé). Non fait
parce que non prouvé pour un module bifacial (la série horizontale y sert) ni sur un plan complet, et parce que cela
ne retire rien quand PVGIS est muet.

**Ce qui demande une décision du fondateur (la réponse peut différer)** : délai ou reprises plus courts pour le plan
dans la requête web ; garder un échec des séries quelques minutes ; calculer le plan en tâche de fond (le premier
aperçu montrerait la production de la ville) ; lire les températures sans réseau dans les lectures.

## Reste lent, et pourquoi

- Planche : ×1,9 la référence ; la grille des noms de pans et la sortie plus riche ne se retirent pas sans changer
  un octet.
- Aperçu : une composition par taille distincte (286 à 343 par aperçu résidentiel) et 54 balayages de stockage sont
  du calcul légitime ; commerce / industrie : `dimensionner_ci`, un seul calcul, 80 % du temps.
- Étape Électrique : la composition du devis à blanc et les relectures du lead, du tarif et des paramètres dans
  `selectors_conception`. Les 18 lectures du réglage des gammes par lecture ont dû tomber avec la lane B (le réglage
  est lu une fois pour tous les rôles) : NON remesuré, les bornes de requêtes pourraient être resserrées.
- Bissection des commits fautifs : faite pour la planche seulement. Pour l'aperçu et l'Électrique, aucun commit
  n'a été cherché : la lenteur vue en revue ne vient pas d'une régression de calcul mais de l'attente du réseau.
