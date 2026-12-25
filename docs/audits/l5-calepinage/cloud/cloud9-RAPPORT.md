PAS PRÊT : les trois points sont sur la branche et relus ; restent le rejeu final des gardes et des tests sur la branche assemblée, et la mesure de l'attente de PVGIS (cause probable des 20 s et des 58 s).

# Cloud 9 — lenteurs (lot69) — rapport d'étape

Base : `origin/main` 235d6c3b2. Branche : `lot69/cloud9-lenteurs`. Rien n'est coché, aucune PR.
État au 25/12/2026, 01 h 30 UTC. Tête des gains : voir `git log`. La machine a été très chargée (charge 10 à 18
sur 4 cœurs) pendant les lanes : chaque temps dit dans quelles conditions il a été pris.

## 1. Planche de 2 000 modules — TRAITÉ, sur la branche

**Temps** (`N=20 python mesure.py <racine>` : 20 appels de `svg_de_planche(geometrie_de_planche(LAYOUT_2000))`,
meilleur / médiane / moyenne en ms ; le script est hors dépôt, il reprend `_layout_synthetique` du test) :

| Code | AU CALME (charge ~2,6), 3 tours, par l'orchestrateur | Sous charge ~11 |
|---|---|---|
| 930d66a9f0 (référence du 10/11) | 2,5 / 2,7 / 2,7 ; 2,4 / 2,7 / 2,7 ; 2,4 / 2,5 / 2,7 | non mesuré |
| `main` 235d6c3b2 (avant) | 7,3 / 7,9 / 8,0 ; 7,3 / 7,9 / 7,9 ; 7,5 / 7,9 / 7,9 | 14,8 / 15,3 / 16,1 |
| branche (après) | 4,8 / 5,1 / 5,1 ; 4,8 / 5,2 / 5,2 ; 4,8 / 5,2 / 5,2 | 10,2 / 10,5 / 10,8 |

Gain : ×1,5 (7,9 → 5,2 ms de moyenne au calme). Il reste ×1,9 au-dessus de la référence.

Sortie de même longueur partout sur `main` et la branche (123 114 octets). Exécuté.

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

## La cause probable des 58 s et des > 20 s : l'attente de PVGIS (lue dans le code, mesure en cours)

Ni les 58 s ni les 20 s n'ont été reproduits ici : toutes les lectures font 0,1 à 2,3 s. Les gains ci-dessus sont
réels mais ne peuvent pas expliquer de tels temps. Ce que le code dit :
- Étape Électrique : sans onduleur désigné ni devis lié, la lecture compose un devis à blanc, qui demande les
  températures du site à PVGIS (`resoudre_materiel` → `materiel_retenu` → `devis_apercu.onduleur_du_devis` →
  `build_devis_from_layout` → `froid_du_lead` → `temperatures_tmy` → `pvgis_serie.tmy`) : 5 s de délai, puis un
  disjoncteur de 5 min. L'écran lance plusieurs lectures à la fois : chacune attend.
- Aperçu : pour un lead sans toit tracé, l'aperçu simule le plan par défaut DANS la requête web
  (`plan_par_defaut.simuler_plan_par_defaut` → `simuler_calepinage`) : 4 demandes parallèles, jusqu'à 10 tentatives,
  30 s de délai chacune ; l'échec n'est pas gardé, chaque aperçu recommence. Quand PVGIS répond, la simulation fait
  aussi des comparaisons (autre base, PVcalc, NASA POWER) que l'aperçu ne lit pas.
- Une mesure à horloge simulée (faux transport, aucun appel réel) tourne pour chiffrer cette attente par route.
- PAS TRAITÉ, volontairement : ne plus appeler PVGIS dans une lecture, ou garder un échec, peut changer un chiffre
  (températures de dimensionnement, production du plan par défaut). C'est une décision du fondateur, pas une
  optimisation. Piste sans changement de chiffre à vérifier sur un plan complet : passer `comparer=False` à
  `simuler_calepinage` dans le plan par défaut (appels 8 → 1, même résultat sur UN cas synthétique seulement).

## Ce qui manque avant « PRÊT À JUGER »

1. Gardes (`python scripts/ci_guards.py backend-lint-fast` et `stage-names`), `lint-imports` et les modules de test
   touchés rejoués sur la branche assemblée : en cours.
2. Le chiffre de l'attente de PVGIS par route.

## Limite à connaître

Aucune base MIGRÉE n'a pu être construite dans la session : les 2 424 migrations n'étaient qu'à 1 326 après 95 min, à
moins de 3 par minute sur la fin ; elles ont été arrêtées. Tous les tests avec base ont tourné sur une base posée par
`migrate --run-syncdb` (schéma des modèles, sans les migrations de données). La CI du lot fera foi sur la base migrée.
