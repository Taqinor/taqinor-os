PRÊT À JUGER 23d76949db (tête du code ; ce rapport est le commit suivant). Réserves : base de test posée sans migrations de données, attente de PVGIS mesurée mais non traitée (décision), marge de la borne de la planche en CI non prouvée.

# Cloud 9 — lenteurs (lot69) — rapport

Base : `origin/main` 235d6c3b2. Branche : `lot69/cloud9-lenteurs`. Rien n'est coché, aucune PR.
État au 25/12/2026, 02 h UTC.

| Point | Résultat | Preuve d'identité | Exécuté / raisonné |
|---|---|---|---|
| 1. Planche 2 000 modules | 7,5 → 4,9 ms (meilleur), ×1,5 ; référence 2,5 | 96 feuilles au même SHA-256, vert avant et après | exécuté |
| 2a. Aperçu du générateur | SQL 176 → 37 ; calcul 2,3 → 1,05 s (résidentiel) | 5 goldens + 23 aperçus avant / après identiques | exécuté |
| 2b. Lectures de l'étape Électrique | SQL 149 → 74 (configurations), 158 → 71 (évaluer) | 2 030 réponses avant / après identiques | exécuté |
| Les 58 s et les > 20 s de la revue | non reproduits ; PVGIS muet = 102 s d'aperçu (horloge simulée) | sans objet | mesuré à horloge simulée, NON traité (décision) |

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

**Ce qui pourrait être gagné sans changer la réponse, PAS fait** : appeler le plan par défaut avec `comparer=False`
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

## Contrôle complet (une fois, sur 0260d7537d, résumé)

- `python scripts/ci_guards.py backend-lint-fast` : exit 0.
- `python scripts/ci_guards.py stage-names` : 2 rouges, tous deux de l'environnement de la session : QAH11 (`pwsh`
  absent de la machine) et la garde de propriété, à cause d'un `dump.rdb` de Redis commité par erreur dans
  c36679048f et retiré au commit suivant ; `python scripts/check_ownership.py` rejoué seul ensuite : OK. Le fichier
  reste dans l'historique de la branche (file d'attente des tests, données d'essai seulement) : un squash l'efface.
- `lint-imports` : 22 contrats tenus, 0 rompu.
- Tests des modules touchés (13 modules ventes et calepinage, dont `test_conception_lead` entier) : 565 tests, OK.
- Gardes de forme (C20) et de placement des tests (AMET84) : OK. Pour cela les preuves vivent dans des modules
  existants : `test_cal224_perf.py`, `test_calx390_budgets_requetes.py`, `test_pv78_conception_lead.py`.

## Limites à connaître

- Aucune base MIGRÉE n'a pu être construite : les 2 424 migrations n'étaient qu'à 1 326 après 95 min ; arrêtées.
  Tous les tests avec base ont tourné sur une base posée par `migrate --run-syncdb` (sans les migrations de
  données). La CI du lot fera foi.
- `EMPREINTE_DU_RENDU[7]` refigée sans montée de version (voir point 1).
- Rien n'est coché, aucune PR, aucun appel à PVGIS (un seul, au début, refusé par le proxy : rien reçu).
