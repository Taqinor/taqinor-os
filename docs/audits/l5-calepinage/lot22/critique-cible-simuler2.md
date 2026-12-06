# Lot 22 — critique (lecture seule) : cible-module (voie A) et simuler-relance (voie B)

Critique adversariale. Aucune commande git en écriture, aucun fichier du produit modifié.
Les 7 commits sont ancêtres de HEAD (`git merge-base --is-ancestor` : A_in_HEAD, B_in_HEAD).
Ce rapport ne contient ni montant ni nom de client.

## Verdicts

| Commit | Objet | Verdict |
|---|---|---|
| `4ccde6e23` | cible : watt du module lu (fiche, puis désignation), plus le quotient kWc/nb | **BON AVEC RÉSERVE** (R-A1 faible, R-A2 doc, R-A3 jumeau interne) |
| `4059eceb2` | phrase « calcul en cours » + contrat texte | **BON** |
| `7e75ef339` | site public : l'atelier ERP ne dit plus « recevez l'étude » | **BON** (vitest apps/web non exécuté, voir Non couvert) |
| `30c198aa8` | R1 : aucune simulation rangée ≠ « terminé » | **BON** |
| `641ec228e` | la dernière simulation du contexte gagne (pop refus/manquants) | **BON** |
| `cf904d561` | R2 : pompage dit son motif, sans bouton qui boucle | **BON AVEC RÉSERVE** (R-B1 optionnelle, voir plus bas) |
| `d5e34f427` | R3 : test du matériel imposé lu des lignes | **BON** (test seul) |

Rien de bloquant.

## Outils exécutés (cette session)

- `python -m py_compile` sur devis_retenu.py, tasks.py, porte_calepinage.py, test_acal_cible_lead.py, test_calx5_simulation.py → `compile_ok`
- `flake8 --max-line-length=120` sur les mêmes → `flake8_rc=0`
- `lint-imports` (backend/django_core) → `Contracts: 22 kept, 0 broken.`
- `PYTHONIOENCODING=utf-8 python scripts/check_api_shapes.py` → `OK : 361 endpoint(s) agrege(s) + 447 ressource(s) ... 0 dette(s) historique(s).` `rc=0`
- `cd frontend && npx vitest run src/features/calepinage/atelier/coque/etapes/EtapePanneaux` → `Test Files 1 passed (1) / Tests 104 passed (104)`
- `cd apps/web && npx vitest run src/scripts/roofPro11/etatVide.test.ts` → **non exécuté** : `ERR_MODULE_NOT_FOUND` au chargement de la config (environnement, pas une assertion).
- Tests Django : **non exécutés** (pas de Django sur l'hôte, pas de Docker par consigne). Revue à la lecture seulement.

## Voie A

### A.1 — `services/devis_retenu.py::_watt_du_module_de_la_conception`

- Fiche produit lue par le sélecteur de l'app propriétaire : `apps.stock.selectors.get_produit_scoped(company, produit_id)` (= `Produit.objects.filter(id=pk, company=company).first()`) puis `dimensions_de_pose(produit)` (réexporté de `selectors_fiche_technique.py`). `company` = `calepinage.company`, jamais le corps de la requête. Garde `isinstance(int) and not bool` et `company.pk` présent. Conforme (lint-imports 22 kept).
- `dimensions_de_pose` rend `{}` si pas de fiche ou `type_fiche != 'module'` → retombe sur la désignation. `pmax_wc` Decimal → `int` si entier.
- `WATT_RE = (\d{3,4})\s*(?:wc|w)\b` (core/product_roles.py) : même regex que le moteur. « 15 kW » ne matche pas (le `k` sépare). « 2×715W » → 715. Sans « W » → None (sûr).
- **R-A1 (faible, pas une régression)** — deux modèles de panneaux : `ventes/conception/valeurs.py` prend `module_produit = panneaux[0].produit_id` et `module = panneaux[0].designation`, alors que `nb_panneaux` est le TOTAL de toutes les lignes. `panel_watt` = watt de la 1re ligne, `panneaux` = total : la phrase « la conception compte N panneaux de X W, K kWc » est incohérente (N × X ≠ K). Avant le commit, le quotient kWc/nb donnait un module qui n'existe pas : ce n'est pas pire. Correctif possible : rendre `None` quand les lignes panneaux portent des watts différents (pas de conversion, pas de phrase fausse).
- Lecteurs de `panel_watt` / `module_wc` et comportement sur `None` (tous sûrs) :
  - `views/toiture_lead.py::_cible_des_factures` : `nombre(None)` → `None`.
  - `views/calepinages.py::_cible` : passe tel quel ; `_cible_du_devis_agricole` le remplace par la valeur du devis.
  - `services/devis.py::_cible_du_calepinage` (`taille_non_dimensionnee`, `_question_pose_sur_cible`) : n'utilise pas `panel_watt`.
  - Front : `panneaux/sources.js` (`?? null`), `cibleAuModule.js` (`!watt || !(Number(w)>0)` → pas de conversion, pas d'alerte ; `panneauxDuModule` → « N panneaux » sans « null W »), `EtapePanneaux.jsx::cibleDuModule`, `AtelierPanneaux.jsx`, `EtapeResultats.jsx` (`?? null`), `useAtelierBoot.js`, `contexteAtelier.js`.
  - apps/web : `affichageErp.ts` (`Number(null)=0` → `memeModule` vrai), `prefill.ts` (`positiveInt(null)` → null), `roof-tool-pro11.ts::moduleDeDepart(..., null)` → premier choisissable ; `devisOrigin?.panelWatt ?? wattPlan`.

### A.2 — jumeau `services/plan_par_defaut.py::_taille`

- Branche `nb_conception and kwc` : `watt = kwc*1000/nb` (quotient).
- Chemin moteur : `porte_calepinage.productible_du_plan_par_defaut` appelle `production_du_plan_par_defaut(company, lead, kwc, produits)` SANS `nb_panneaux` → branche inatteignable ; et la supposition `puissance_module_de_la_conception` est dans `CODES_FICHE_VIDE` → le plan n'est jamais servi dans ce cas.
- Seul chemin atteint : commande de gestion `remplir_conceptions --ecarts-sans-toit` (`_ecarts_du_plan_par_defaut` passe `nb_panneaux`). La production « après » et le rendement imprimés au fondateur sont simulés avec un module au quotient (écart de l'ordre de 0,2 %), la ligne est marquée « puissance prise de la conception ». Sortie interne, pas client.
- **R-A3 (faible)** — correctif : dans `_ecarts_du_plan_par_defaut`, passer le watt lu de la désignation (`WATT_RE` sur `valeur('module')`, même logique que le helper) ; `_taille` prend `watt_conception` au lieu de le dériver de kWc/nb, et rend une taille nulle (refus) si illisible.
- Autre jumeau noté : `ventes/domain/lignes.py` (repli quotient arrondi à 10 W, chemin devis) — hors périmètre de ce lot, à signaler.

### A.3 — contrat

- `git show 4059eceb2 -- .../contract_samples/calepinage_cible_factures.json` : seule la chaîne `exemple_en_cours.refus` change (ancienne phrase « … elle s'affichera dans quelques secondes. » → « Calcul de la conception du lead en cours. »). Aucune clé, aucun nombre. Texte seul (D-ACAL-242 respecté).
- `check_api_shapes.py` : rc=0 (voir plus haut).
- **R-A2 (doc)** — le `pourquoi` du contrat décrit `cible_factures = {panneaux, kwc, module_wc}` ou `null` mais ne dit PAS que `module_wc` peut être `null`, et aucun exemple ne le montre ; depuis 4ccde6e23 c'est un cas réel (watt illisible). `calepinage_design_context.json` montre déjà `"panel_watt": null`. À ajouter : un mot « `module_wc` : null quand le watt du module n'est lisible ni sur la fiche ni dans la désignation ».
- Phrase écran (`EtapePanneaux.jsx`, `data-zone="conception-en-calcul"`) « Calcul en cours — cette page se met à jour toute seule. » : vraie tant que `calculAbandonne` est faux ; `panneaux/lectures.js` met `calculAbandonne = calculEnCours && relectures >= RELECTURES_CALCUL`, branche qui a sa propre phrase (« … toujours pas calculée. Modifiez un champ … puis « Actualiser » »). 104/104 vitest verts.

### A.4 — 3 tests serveur de `apps/calepinage/tests/test_acal_cible_lead.py` (lus, non exécutés)

- Désignation « … 715W », kWc ne divisant pas en 715 exactement : attend `panel_watt` 715 et `module_wc` 715.0 → cohérent avec `WATT_RE` + `nombre`.
- Fiche : `Produit.objects.create(...)` mêmes champs que le setUp existant ; `FicheTechnique.objects.create(company, produit, type_fiche='module', pmax_wc=715)` — champs existants, `TypeFiche.MODULE == 'module'`, `related_name='fiche_technique'` ; relu Decimal('715.00') → `int` 715 → cohérent.
- Sans watt : attend `None` / `None` → cohérent (`nombre(None)`).
- Test existant `test_devis_envoye…` (550 lu de la désignation) tient toujours.
- Je n'ai trouvé aucun test qui échouerait en CI à la lecture. Non prouvé par exécution.

## Voie B — `apps/calepinage/tasks.py::_refus_de_la_pose`

Ordre lu : refus_pose (en cours / refusée / inattendu) → manquants_pose → `simulee = bool(hash_entree)` ; sous `lecture_de_liste`, `simulee and not perimee` → `None` (terminé) → marché `agricole` → `('marche', MOTIF_POSE_POMPAGE)` → manques de `pose_servie` → refus du moteur `(champ or 'conception', MOTIF_RELANCE_REFUSEE % message)` → `('', NON_SIMULEE)` si simulée, sinon `('simulation', JAMAIS_SIMULEE)`.

- **R1 levée** : diff `- if not entete.get('hash_entree') or not perimee: return None` → `+ if simulee and not perimee: return None`. Sans hash, la tâche ne finit plus « terminée ».
- **Pas de boucle** : `suiviSimulation.js::CHAMPS_RELANCABLES = ['', 'parametres.simulation.fenetre_annees']` ; `simulation` et `marche` n'y sont pas → pas de « Réessayer ». `refusRenvoieAuxReglages` (préfixe `parametres.` ou `fuseau`) faux → pas de lien réglages. `cibleDuManque` → `cibleHorsReglages` ne connaît que `plans` / `site.pin` → `null` → `LienHorsReglages` ne rend rien. Écran : le motif seul, aucune clé brute.
- **R2 / vérité du motif pompage** : `resultat.marche` vient de `entrees.marche_du_lead(lead)` (type_installation, défaut résidentiel) ou, sans lead, de `moteur.lead_du_calepinage` = `devis.mode_installation`. Le moteur agricole n'a pas de pose (`moteur.pose_reelle` rend None si `marche == 'agricole'`) → le motif « le moteur ne simule pas la pose d'un dossier agricole » est vrai. Jamais émis hors `agricole` (comparaison stricte). `Resultat.marche: str` est posé à la construction (moteur.py l.193), avant le calcul : présent aussi quand le moteur refuse.
- **R3** : test seul (`d5e34f427`) ; `resoudre_materiel` est importé dans la fonction depuis `.electrique`, donc le patch `apps.calepinage.services.electrique.resoudre_materiel` s'applique.
- `641ec228e` : `porte_calepinage` vide `refus_pose` / `manquants_pose` avant chaque simulation → la dernière gagne ; si une simulation antérieure a rangé puis une suivante échoue, le refus est gardé (sens sûr).
- Tests modifiés/ajoutés dans `test_calx5_simulation.py` (lus, non exécutés) : le test existant du niveau 15 passe de « done » à `failed` + `('simulation', MOTIF_POSE_JAMAIS_SIMULEE)` — assertion renforcée, pas affaiblie. Test R1 (cas `ville` via `refus_localisation`, cas `facture_hiver` via AutoDevisError) cohérent avec moteur.py (`'champ': exc.field or ''`). Test pompage : `moteur._agricole` existe (l.599), `resultat.pose_a_produire` est un attribut (l.87). Aucun échec CI trouvé à la lecture ; non prouvé par exécution.

## Non couvert

- Aucun test Django exécuté (ni les 3 de A.4, ni ceux de la voie B).
- vitest apps/web (`etatVide.test.ts`) non exécuté : `ERR_MODULE_NOT_FOUND` au chargement.
- Pas de rejeu en direct (pas de Docker).

## OPTIONNEL (hors correction)

- **R-B1** — un lead `agricole` dont le calepinage est lié à un devis d'un autre mode recevrait « … pour un devis de pompage » : le marché vient du lead, pas du devis. Cas hypothétique, non reproduit.
- `('', MOTIF_POSE_NON_SIMULEE)` (simulée mais périmée, sans manque ni refus) garde le champ `''` donc un « Réessayer » qui peut redonner le même résultat. C'est antérieur à ce lot (ligne `- return '', MOTIF_POSE_NON_SIMULEE` du diff).
- `WATT_RE` prend la première correspondance (« Kit 3000W … 550W » → 3000 ; « 12715W » → 2715). C'est la même regex que le moteur, et ces cas sont hypothétiques.
- Le helper ne lit que la désignation, alors que le moteur lit aussi le nom du produit. L'écart ne mène qu'à `None` (sûr). Quand le watt est illisible et que le module posé diffère, le nombre n'est plus converti (avant, le quotient l'approchait).
