# Vérification de origin/lot25/pans-poses (ACAL1002)

## Ce qui a été vérifié

| Élément | Valeur |
|---|---|
| Branche | 68d00a22 « refactor(calepinage) : ACAL1002 lecture des pans posés réunie dans core/calepinage/pans_poses.py » ; parent d194537e |
| Arbre testé | `wt-pans-poses`, fusion LOCALE `git merge --no-edit origin/dev-lot24` (f7a50050). HEAD 14baceb4, jamais poussé |
| Diff | `git diff origin/dev-lot24...origin/lot25/pans-poses` : 4 fichiers, +408/-246 (copie dans `pp-diff.txt`) |
| Fichiers du diff | nouveau `core/calepinage/pans_poses.py` ; `apps/ventes/domain/geometrie.py` ; `apps/calepinage/tests/test_acal_parite_compte_modules.py` ; `apps/ventes/tests/test_qjr165_lecteur_layout.py` |
| Modèles | aucun champ ajouté, aucune migration |
| Base de test | RAPIDE (`clone-db.sh` → `DJANGO_SETTINGS_MODULE=settings_rapide`, `TEST.MIGRATE=False`) : bases `test_erp_pans`, `test_erp_pans1`, `test_erp_pans2`, `test_erp_pans3`. La base MIGRÉE n'était pas prête (`DB_PRETE` absent), donc RIEN n'a été rejoué sur la base migrée |
| Critique existante | aucune `critique-lot25-*.md` ne cite pans-poses ou ACAL1002. Seul `tri-taches-ouvertes.md:11-13` les cite, comme tâche à lancer |

## 1. Tests ajoutés ou modifiés par la branche

Commande :

`python manage.py test apps.calepinage.tests.test_acal_parite_compte_modules apps.ventes.tests.test_qjr165_lecteur_layout core.tests.test_calepinage_purete --keepdb --noinput`

Tous sont des SimpleTestCase, donc aucune base n'est en jeu. Fin de sortie :

```
Ran 27 tests in 0.975s
OK
```

## 2. Tous les modules de test qui lisent geometrie, pans_poses, la planche, le DXF ou le plan de câblage, et les autres dessins

### Construction de la liste

La liste a été obtenue par grep. Elle compte 186 modules réels, dans `pp-tous-propre.txt`.

- La première liste en comptait 237, mais 51 entrées étaient des chemins `__pycache__/*.pyc` et des goldens `.json` pris par erreur par mon grep.
- Ces 51 entrées ont produit 51 `unittest.loader._FailedTest` (ModuleNotFoundError).
- Chacune est une erreur de MA liste, pas du produit : le filtre « No module named » hors `__pycache__` / golden / `.json` ne renvoie rien.

### Exécution

Le premier essai avec `--parallel 3` s'est arrêté sur `MaybeEncodingError` : un test a renvoyé un 500 MinIO qui ne se sérialise pas entre processus. J'ai donc relancé en 3 processus séquentiels, chacun sur sa propre base `erp_pans1`, `erp_pans2` et `erp_pans3`, sur la base RAPIDE.

| Lot | Résultat |
|---|---|
| b0 | Ran 1267 tests, FAILED (failures=11, errors=21) |
| b1 | Ran 1230 tests, FAILED (failures=1, errors=21) |
| b2 | Ran 1621 tests, FAILED (errors=17, skipped=1) |

Hors les 51 `_FailedTest` de ma liste, il reste 20 rouges réels :

- `test_acal_remise_document` : 7 sous-tests `test_chaque_code_du_registre_remet_un_fichier`, plus `test_numerotation_concurrente_sans_doublon`, `test_remise_apres_modification_cree_v2_et_perime_v1` et `test_remise_deux_fois_sans_changement_un_seul_numero`.
  - Cause : 500 et `EndpointConnectionError` vers `localhost:9000/erp-uploads/...`, c'est-à-dire MinIO absent.
- `test_acal_affiche_depuis_calepinage` (×3), `test_acal_roof_image_proxy` (×4) et `test_contrat_override_parcours::RenduPdfReelTests` (×1).
  - Cause : `ConnectionRefusedError` vers MinIO.
- `test_acal_inventaire_vrai::test_hors_pompage_le_manque_du_chainage_reste_nomme`.
  - Échec : `['resultat'] != ['electrique.chainage']`.
- `test_services_surface::test_la_surface_publique_est_exacte`.
  - Échec : `([], ['jeton_de_la_relance']) != ([], [])`.

### Rejeu des 6 modules rouges sur la référence

Le rejeu a eu lieu sur `wt-base` (d194537e, parent de la branche), avec la même base RAPIDE `erp_pans` (journal `pp-rejeu-base.log`) :

```
Ran 80 tests in 579.643s
FAILED (failures=12, errors=8)
```

Les 20 rouges sont exactement les mêmes noms, avec la même répartition.

**Verdict : aucun rouge n'est dû à la branche.**

- 18 rouges sont environnementaux (MinIO absent).
- 2 sont déjà rouges sur la référence (inventaire_vrai et services_surface), sur base RAPIDE. Ils ne sont pas rejoués sur la base migrée, donc il reste possible qu'ils soient propres à la base rapide.

## 3. Contrats d'import

`lint-imports` → `Contracts: 22 kept, 0 broken.`

Cela inclut « The core foundation app imports downward only … KEPT » et « Le moteur de calepinage reste un noyau pur … KEPT ».

Contrôle manuel : `core/calepinage/pans_poses.py` n'importe que `math` et `core.calepinage.geo`.

## 4. Contrôles statiques

- `flake8 --extend-ignore=E501` sur les 4 fichiers : sortie 0.
- `py_compile` : OK.

## 5. AVANT / APRÈS sur les goldens et fixtures du dépôt

Script hors produit `pp-compare.py`. L'« avant » est le `geometrie.py` de dev-lot24, chargé sous le nom `apps.ventes.domain.geometrie_avant` (`geo-avant.py`). Fonctions comparées :

- `pans_du_document`, pour `toit_plat_corrige` × `face_saisie` ;
- `extract_roof_config` ;
- `layout_hash` ;
- `battery_du_document` ;
- `scenario_du_layout` ;
- `modeles_designes` ;
- `modules_affleurants` ;
- `lire_layout` ;
- `orientation_du_pan`, pour chaque zone ;
- `pans_poses` comparé aux anciens pans posés.

Sortie (`pp-compare-2.log`) :

```
documents: 269 (json 58, tests 211)
comparaisons: 5366 ; ecarts geometrie: 0 ; ecarts pans_poses: 0
exceptions (des deux cotes, identiques): {}
```

Aucun chiffre ne change, donc aucun devis envoyé ou lié n'est touché.

## 6. Constats

### C1 — correction, latent : la valeur par défaut de `face_saisie` de `pans_poses` contredit sa docstring et la lecture du devis

- Où : `core/calepinage/pans_poses.py::pans_poses` (l.293), qui appelle `lire_pans(..., face_saisie=face_saisie)` (l.313). Dans `lire_pans`, l'azimut d'une surface est décalé de 90° quand `face_saisie` est faux.
- Le problème : avec le défaut `None`, `pans_poses(document)` lit l'azimut d'une surface posée au niveau 14, avec le décalage de +90°. `pans_du_document` résout `None` en lisant le niveau courant (15) dans `geometrie.py::pans_du_document`.
- La docstring (l.299-300) promet « Compte et orientation sont ceux de lire_pans (la lecture du devis), au bit près ». C'est faux pour l'orientation.
- Preuve (script exécuté dans cette session) :

  ```
  SOL_340 devis(defaut) [('champ-1', 90.0)] | pans_poses(defaut) [('champ-1', 180.0)] | pans_poses(face_saisie=True) [('champ-1', 90.0)]
  MIXTE   devis(defaut) [..., ('champ-1', 90.0)] | pans_poses(defaut) [..., ('champ-1', 180.0)]
  ```

- Impact aujourd'hui : aucun, car aucun appelant de production. Grep hors tests : seul `geometrie.py:574` appelle `lire_pans`, et rien n'appelle `pans_poses`.
- Impact futur : ACAL1003, ou la lane qui construit la planche, appellera `pans_poses(document)`. Une surface au sol dessinée sur la planche aurait alors une orientation tournée de 90° par rapport au devis.
- Couverture des tests : `PansPosesTest` passe `face_saisie` explicitement (True et False). Aucun test ne couvre le défaut.

### C2 — garde affaiblie : le test QJR165 ne surveille plus le lecteur déplacé

- Où : `apps/ventes/tests/test_qjr165_lecteur_layout.py::test_geometrie_n_heberge_qu_une_seule_lecture_de_layout` (l.309-336).
- Ce qui a changé : l'ensemble attendu se réduit à `{'lire_layout','extract_roof_config','layout_hash'}` et le scan ne porte que sur `geometrie.py`.
- Conséquence : le même motif AST appliqué à `core/calepinage/pans_poses.py` trouve `{'lire_pans', '_faces_est_ouest'}`, qui ne sont plus gardés. Une seconde lecture de layout pourrait être ajoutée dans `pans_poses.py` sans faire rougir de test.
- L'assertion n'est pas affaiblie sur `geometrie.py` (le code y est réellement parti), mais la garde n'a pas suivi le code déplacé.

### Verdicts

| Point | Verdict |
|---|---|
| Parité compte / orientation par défaut (pans_du_document) | ok, 0 écart sur 5366 comparaisons |
| Noyau pur / imports | ok |
| Tests de la branche | ok, 27 OK |
| Modules lecteurs | ok, 0 rouge dû à la branche |
| `pans_poses` par défaut | partiel (C1) |
| Garde QJR165 | partiel (C2) |

## 7. NON vérifié

- Rien n'a été rejoué sur la base MIGRÉE. Les 2 rouges non-MinIO sont déjà rouges sur la référence en base rapide ; leur état en base migrée n'est pas connu.
- Les tests dépendant de MinIO ne sont pas probants ici.
- Le rejeu à blanc de la règle ACAL1003 (`pp-regle-a-blanc.py`) n'a pas été lancé : l'étude B est close et le fondateur a choisi une autre règle.
- Aucun test front.

A REPRENDRE:
1. core/calepinage/pans_poses.py:293 — rendre `face_saisie` obligatoire dans `pans_poses` (et `lire_pans` l.153), ou lui faire résoudre le niveau courant comme `pans_du_document`. Corriger la docstring l.299-300 et ajouter un test qui appelle `pans_poses(doc)` sans argument et compare l'azimut d'une surface à `pans_du_document(doc)` (cas SOL_340 : 90.0 attendu).
2. apps/ventes/tests/test_qjr165_lecteur_layout.py:322-336 — étendre le scan AST à `core/calepinage/pans_poses.py`, avec l'ensemble attendu `{'lire_pans', '_faces_est_ouest'}`, pour que la garde « une seule lecture de layout » suive le code déplacé.
