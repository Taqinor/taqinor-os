PAS PRÊT : la planche est sur la branche ; l'étape Électrique attend sa relecture adverse avant d'y entrer ; l'aperçu du générateur est encore en cours ; rien n'a encore été rejoué sur la base migrée.

# Cloud 9 — lenteurs (lot69) — rapport d'étape

Base : `origin/main` 235d6c3b2. Branche : `lot69/cloud9-lenteurs`. Rien n'est coché, aucune PR.
État au 25/12/2026, 00 h 45 UTC. La machine de la session est très chargée (charge 10 à 18 sur 4 cœurs) : tous les
temps ci-dessous sont bruités ; les comparaisons avant / après sont prises au même moment.

## 1. Planche de 2 000 modules — TRAITÉ, sur la branche

**Temps** (`N=20 python mesure.py <racine>` : 20 appels de `svg_de_planche(geometrie_de_planche(LAYOUT_2000))`,
meilleur / médiane / moyenne en ms ; le script est hors dépôt, il reprend `_layout_synthetique` du test) :

| Code | Mesure de la lane (charge ~4) | Mesure de l'orchestrateur (charge ~11) |
|---|---|---|
| 930d66a9f0 (référence du 10/11) | 2,5 / 2,7 / 3,2 | non refaite |
| `main` 235d6c3b2 (avant) | 14,6 / 18,8 / 17,9 | 14,8 / 15,3 / 16,1 puis 13,6 / 14,3 / 15,2 |
| branche (après) | 5,0 / 5,4 / 6,6 | 10,2 / 10,5 / 10,8 puis 10,0 / 10,5 / 10,9 |

Sortie de même longueur partout sur `main` et la branche (123 114 octets). Exécuté.

**Commits fautifs** (bissection de la lane, meilleur temps en ms, mesures bruitées) :
- 529a42ca42 (P102-16, pagination « n / N ») : 3,2 → 6,1.
- c16531a4de (P102-17, noms des pans écrits hors des modules) : 6,1 → 33. C'est la grosse marche.
- bffa7b7f93 (grille des noms, lot 74) l'avait déjà ramenée à 9,8 ; 58e0860d35 (24/12) à 7,8.

**Gains posés** (commits 9dd671b6fe, 2edc0558ed) : les modules sont projetés une seule fois par feuille (ils l'étaient
trois fois : dessin, noms, flèche du nord) ; les coins d'un module se lisent par décalages calculés une fois par pan ;
l'appartenance au pan n'est demandée qu'aux points réellement essayés pour le nom. Aucune mémoire ne survit à l'appel.

**Preuve d'identité** — exécutée par l'orchestrateur :
- `apps/calepinage/tests/test_planche_parite_octets.py` (32 dossiers, 96 feuilles, SHA-256 figés) : VERT sur
  235d6c3b2 SANS les optimisations (fichier de test posé seul sur l'ancien code), VERT après.
- `python backend/django_core/apps/calepinage/tests/garde_rendu.py` : `VERSION_RENDU` reste 7, aucun fichier modifié
  par la commande ; `test_acal_empreinte_livrable` : 12 tests verts.
- À SAVOIR pour le juge : la valeur figée `EMPREINTE_DU_RENDU[7]` a été refigée (une ligne de
  `services/empreinte_livrable.py`), comme l'avait fait 58e0860d35 : la garde hache le CODE qui imprime, pas la sortie.
  Aucune montée de version. `_emprise_du_pan` vit dans `planche_mentions.py` (`planche.py` est un fichier mur), que la
  garde ne hache pas : la parité des 96 feuilles le couvre.
- 62 tests verts : parité, `test_cal224_perf`, `test_cal171_planche`.

**Borne** : `test_composition_a_2000_modules_reste_sous_la_borne` est revenu à la MOYENNE (`_chronometre`), borne de
30 ms inchangée ; il passe ici à charge 16. Réserve honnête : la CI avait mesuré 36,4 et 32,8 ms de moyenne avant
58e0860d35 ; le gain est d'environ ×1,5 à ×2,7 selon la charge, la marge en CI parallèle n'est donc pas prouvée. Si le
juge préfère garder le meilleur de 20, il suffit de ne pas reprendre c402366ad3.

**Reste lent, pourquoi** : environ 2× la référence. Ce qui reste est le travail ajouté depuis (grille des noms de
pans, sortie plus riche : 123 114 octets contre 121 852) et le formatage des nombres ; le retirer changerait la sortie.

## 2b. Lectures de l'étape Électrique — MESURÉ et TRAITÉ par la lane, PAS encore sur la branche

Branche de la lane : `worktree-agent-a6790a758621d19bd`, tête fcb4b54750 (locale à la session, non poussée). Une
relecture adverse (mémoire par appel : peut-elle servir une valeur périmée ?) tourne ; la fusion attend son verdict.

- Requêtes SQL par lecture, avant → après (cache vide, dossier « conception ») : resultat 95 → 71, entrée 95 → 77,
  configurations d'onduleurs 149 → 74, raccordement 113 → 69, tronçons 85 → 64, aperçu du devis 68 → 57,
  prêt à envoyer 100 → 71, évaluer 158 → 71. Dossier « saisi » : configurations 90 → 34, évaluer 138 → 55.
- Temps (médiane, ms, machine chargée) : configurations 336 → 190, évaluer 339 → 182, prêt à envoyer 251 → 170.
- Test `apps/calepinage/tests/test_lot69_electrique_requetes.py` : JSON complet comparé à une référence générée avant
  tout changement ; bornes de requêtes ROUGES sur 235d6c3b2 (17 sous-tests, ex. « 158 not less than or equal to 71 »),
  vertes sur la branche. Rapporté par la lane, pas encore rejoué par l'orchestrateur.
- `apps/ventes/electrical_service.py` et `core/electrique/` : non modifiés, ce ne sont pas les points chauds.

**La vraie cause probable des > 20 s (lue dans le code, NON reproduite)** : sans onduleur désigné ni devis lié, ces
lectures composent un devis à blanc, qui demande les températures à PVGIS :
`resoudre_materiel` → `materiel_retenu` → `devis_apercu.onduleur_du_devis` → `build_devis_from_layout` →
`froid_du_lead` → `temperatures_tmy` → `pvgis_serie.tmy`. Sur une pile sans accès à PVGIS : 5 s par délai réseau,
jusqu'à 3 reprises, puis un disjoncteur de 5 min tenu dans le cache partagé ; des lectures lancées en parallèle
attendent chacune. Dans cette session l'appel est refusé tout de suite par le proxy, les lectures font 0,1 à 0,4 s.
Les gains ci-dessus ne retirent pas cette attente. Lire les températures sans réseau peut changer un chiffre quand le
cache est vide : c'est une décision, pas une optimisation ; elle n'est pas prise ici.

**Reste lent, hors des fichiers de la lane** : 18 lectures identiques du réglage `ventes_parametresgammes` par
lecture (`apps/ventes/domain/catalogue.py`, `carte_marques_composition` appelle `marque_preferee` une fois par rôle).

## 2a. Aperçu du générateur de devis — EN COURS

La lane tourne encore (test `apps/ventes/tests/test_lot69_apercu_requetes.py` en cours d'exécution). Rien à rapporter.

## Ce qui manque avant « PRÊT À JUGER »

1. Verdict de la relecture adverse de l'étape Électrique, puis fusion.
2. Rapport de la lane de l'aperçu, relecture, fusion.
3. Rejeu des tests sur la base MIGRÉE : les 2 424 migrations ne sont qu'à moitié passées après 75 min sur cette
   machine ; tout ce qui est dit « vert » ci-dessus l'est sur une base posée sans migrations (`migrate --run-syncdb`)
   ou sans base (tests de la planche).
4. `python scripts/ci_guards.py`, `lint-imports`, flake8 sur la branche assemblée.
