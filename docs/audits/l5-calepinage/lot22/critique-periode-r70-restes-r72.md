# Critique lot 22 — reprise-periode (A), defauts-r70 (B), restes-a (C), defauts-r72 (D)

Critique en lecture seule, branche `dev-lot22`. Chaque commit est lu par `git show <sha>`. Aucun fichier produit modifié.
La config vitest temporaire (scratchpad) a été supprimée.

## Ce qui a tourné

- **vitest frontend** (`frontend/`, `npx vitest run`) sur les 7 fichiers de test touchés par A et C : CourseSoleil, EtapePanneaux, EtapeResultats, AffectationChaines, PompagePanel, BandeauProvenanceProduction, PanneauProduction.
  - Résultat : **7 fichiers, 535 tests passés**.
- **flake8**, avec les options de la CI (`scripts/ci_guards.py:751`, `--max-line-length=120 --exclude=migrations,parked`), sur les 16 fichiers Python touchés. Résultat : rc=0, aucun constat.
- **lint-imports** (backend/django_core) : `Contracts: 22 kept, 0 broken`.
- **Python pur** sur `services/periode_meteo.py`, chargé par importlib avec `python -I` :
  - preuves de A-1 (ci-dessous) ;
  - accords « non calculé(e)(s) » de toutes les clés `syn_*` / `auto_*` de `libelles_document`.
- **NON lancé** :
  - vitest apps/web (prefill, obstaclesUi, shadingUi, mapDraw, underlay, roofPro11QuoteFirstSizing). `apps/web/node_modules` est absent : la config temporaire échoue sur `Failed to load tsconfig 'astro/tsconfigs/strict'` et `Cannot find module`. C'est un échec d'environnement, pas un échec de test.
  - Tests Django : lus, non exécutés (Django absent).

## A — reprise-periode

### 90d4fc06f — À REPRENDRE

- **Ce qui tient (Q1).** Un résultat ordinaire garde le court-circuit « déjà calculé ».
  - Exécuté : `motif_range_comme_annuel` vaut `''` pour PVGIS, et `''` pour un résultat partiel recalculé, dont la portée est `periode_partielle`.
- **A-1 (justesse, message faux à l'écran + boucle de recalcul).**
  - Cause : `services/periode_meteo.py::periode_partielle` et `::motif_range_comme_annuel` n'excluent pas `meteo.mode == 'tmy'`. `::periode_de_la_serie` l'exclut, elle (`or mode == 'tmy'`).
  - Scénario : société en `mode_meteo='tmy'`, fichier de 7 mois déposé (`chaine_pertes.py:1328` passe `decision['mode']`).
    - Le résultat frais est stocké en portée `annee_moyenne`.
    - Exécuté : `periode_de_la_serie(frais tmy) -> None`, mais `motif_range_comme_annuel(stocké tmy) -> 'simulation périmée : ce résultat comptait comme une année les 7 mois (janvier à juillet)…'`.
    - `empreinte_deja_calculee` renvoie donc toujours False. Chaque clic « Simuler » relance un calcul complet, qui ressort aussitôt périmé.
    - L'écran promet « Relancez la simulation : elle publiera ces 7 mois sous leur nom ». C'est faux en tmy : boucle sans fin.
    - Avant le commit : `deja_calcule`. L'asymétrie date de R62, mais ce commit en fait une boucle et écrit la fausse promesse.
- **A-2 (jumeau non mis à jour).**
  - `services/simulation_auto.py:190-194::lancer_simulation_automatique` compare encore `entete.get('hash_entree') == empreinte` et renvoie `ETAT_A_JOUR`, sans `motif_range_comme_annuel`.
  - Le commit annonce pourtant « LA garde, lue par la vue et par le service ».
  - Scénario : résultat partiel stocké avant la règle, devis sur cette pose.
    - `apps/ventes/conception/porte_calepinage.py::productible_de_la_pose` voit un contrat périmé (`kwc_simule` None) et appelle la simulation automatique.
    - Celle-ci répond « à jour ». La vente lève `SimulationEnCours` alors que rien ne tourne, et le devis reste bloqué.
- **Q3.** `electrique.py` ajoute `periode_meteo` seulement si la période est partielle. `selectors_devis.contrat_depuis_servi` ne change le motif que dans ce cas. Aucun effet sur un calepinage ordinaire.
- **Q5.** `tests/test_acal_ombrage_servi.py:184-212` (`'7 mois (janvier à juillet)' in motif`) reste satisfait. Aucun rouge CI repéré. Le nouveau test est lu, non exécuté.

### fb142026b — TIENT

`ResultatIncomplet` affiche `periode.message`. `EtapeResultats` le monte sur `simule && periodeMeteo(data)`. Test EtapeResultats : vert.

### 828af03cf — À REPRENDRE (partiel)

- **A-3 (chiffre faux).**
  - `apps/web/src/scripts/roofPro11/prefill.ts` (ligne kWc de la grille vide) calcule `posed * wattDuDocument(ctx, meta) / 1000`.
  - `wattDuDocument` lit, dans l'ordre : `meta.panelWatt` (`panel_watt` du devis), puis `relu.panelWatt` (le watt MAJORITAIRE, écrit par `moduleSelect.ts::ecrireModulesDansDocument`), puis 720.
  - Or le kWc d'une grille non vide se calcule avec le module DU PAN (`lib/roofPro2.ts:478`, `panels.length * moduleP.watt`).
  - Scénario : pan A en module catalogue 450 W × 20 (majoritaire), pan B en module par défaut 720 W, pose libre de 3 panneaux sur grille vide.
    - Sortie : pan B à 3 × 0,45 = **1,35 kWc au lieu de 2,16**. `result.kwc` somme ce chiffre.
    - Même défaut si le `panel_watt` du devis n'est pas le module du pan.
  - Mieux qu'avant (0), mais faux. Lu, non exécuté (vitest apps/web non lancé).

### f9578a615 — TIENT

`consumption.ts` : l'ensemble `pansPoseGardee` et `poseGardeeIci()` sont cohérents.

## B — defauts-r70

### c12e1cb47 — TIENT

- `rapport/pompage.py::_RESERVES` : « n'ont pas de prix renseigné » est vidé, puis filtré par `if texte` (`pompage.py:263`).
- La vue émet des chaînes séparées (`views/pompage.py:486-494`), donc aucun message utile n'est perdu.

### 50d47c2fb — TIENT

- Toutes les clés `syn_*` / `auto_*` sont vidées avec leur accord calculé ; tous les accords sont justes.
  - Exemples : Débit → non calculé, Pertes totales → non calculées, Packs/Cycles → non calculés, P50/HMT → non calculée.
- L'anglais est inchangé.
- `test_calx297_rapport_etude.py:215` et `:1007` restent vrais. `test_calx296_langues_document::test_toute_la_table_est_bilingue` : les nouvelles clés existent en fr et en en.

### b4f83f41b — TIENT

`valeur()` passe par `formatNumber` (3 décimales au plus). Test PompagePanel : vert.

### 561cc8c23 — TIENT

Les regex de `motifDeLaCarte` couvrent les motifs serveur de `core/pompage/conception.py:441-455`.

### b7d224814 — TIENT

`estAtelierPompage` = `marche === 'agricole'`, même prédicat que Rail, AtelierCoque et EtapeResultats (D-ACAL-66).

## C — restes-a

- **650a180b7 — TIENT.** `PuceResume` reçoit `resultat` (`EtapePanneaux.jsx:730`). Test vert.
- **52dfb27f9 — TIENT.** Bouton « Réessayer la lecture » sur `lecture === 'non_relu'`.
- **a2aefc103 — TIENT.** Test réécrit, non affaibli : il garde `appelsProposition()` de longueur 0 et ajoute aria-disabled, la raison et la réactivation. Test vert.
- **860c04320 — TIENT.**
  - `_ratio_dc_ac` prend `verdict.detail` quand la valeur est None : `MOTIF_RATIO_SANS_RACCORDEMENT`, `electrique.py:3761-3774`.
  - L'échantillon de contrat `calepinage_pret_a_envoyer.json` porte une valeur non None, il n'est donc pas touché.
- **110367a53 — TIENT.**
  - `sans_pvgis_pour_un_fichier` n'agit que si `meteo.service == 'fichier'` et renvoie une copie : le résultat stocké est intact.
  - Appelants : `views/electrique.py:131,138,195`, `rapport/__init__.py:536`.
- **682f4a304 — TIENT.** `fr` est défini dans le composant (`CourseSoleil.jsx:105`). Test vert.

## D — defauts-r72 (apps/web roofPro11 ; vitest non lancé)

### 4c856cb66 — TIENT (lu)

- `imageCapture.ts::motifSaisieImageCapture` nomme le champ fautif : date vide, date refusée ou source vide.
- `shadingUi.ts::imagerySun` demande ensuite l'heure si `imageryHour == null`. Sinon il délègue à `shadingEngine.ts::declarationSoleilPriseDeVue`, qui contrôle toujours l'heure (plage 0-24).

### 85cd16775 — TIENT (lu)

- La consigne « Cliquez les coins » n'apparaît que sans toit.
- Le test porte sur `ctx.closed || ctx.vertices.length || areas[].vertices.length >= 3`. `AreaRecord[]` vient de `context.ts:225`.

### cc955eeb7 — TIENT (lu)

Le renvoi « affichée ci-dessus » n'est écrit que si `imagerySun().ok`.

### f5c4b890d — TIENT (lu)

- **Coexistence.** HEAD `obstaclesUi.ts` contient les deux changements :
  - `obstacleHorsDesPans` par l'emprise, avec `anneauxSeChevauchent` (l.310-327) ;
  - la couche `rp9-env-lignes` et `lignesEnvironnement` (l.564-611).
  - Le diff de f5c4b890d part de `6d6bd6048`, le blob produit par a4c778bd2.
- **Même géométrie.** La ligne dessinée lit `o.trace` ; l'ombre lit aussi `o.trace`, via `environment.ts:257` puis `environnementLigne.ts::entreesOmbreLigne`. C'est la même polyligne.
  - Une haie sans épaisseur est dessinée mais ne porte aucune ombre ; le panneau le dit déjà (`environmentNeedsFootprint`).
- **Constat déjà présent, hors commit.** `environment.ts::deplacerEnvironment` (l.78-89) translate le centre et `footprint`, jamais `trace`. Glisser la « poignée » d'une haie déplace donc le marqueur seul.
  - La ligne et l'ombre restent en place. Elles restent cohérentes entre elles, mais le commentaire de f5c4b890d (« le point du marqueur reste la poignée de déplacement ») est faux pour la haie.
  - Le commit rend le décalage visible ; il ne le crée pas.

### e5e24722b — TIENT

La distance est formatée en fr-FR. Voir la remarque OPTIONNELLE sur l'espace perdu.

## Rouges CI probables

Aucun repéré :
- flake8 rc=0 avec les options CI ;
- lint-imports 22/22 ;
- vitest frontend 535/535.

## OPTIONNEL (hors justesse)

- **e5e24722b.** `mapDraw.ts:1358` est passé de `m — ${source}` à `m —${source}` : l'espace après le tiret a sauté.
  - La source est trimée (`underlay.ts:617`), d'où l'affichage « distance saisie : 2,5 m —mesurée au télémètre). ».
  - Le test (`toContain('distance saisie : 2,5 m')`) ne le voit pas.
- **b4f83f41b.** Une valeur à plus de 3 décimales est désormais arrondie.
- **110367a53.** Les textes de `resultat_stocke` ne sont pas réécrits ; seule la lecture servie l'est.
- **Haie, poignée de glissé.** Il faudrait translater `trace` dans `deplacerEnvironment`, ou ne pas offrir le glissé pour une haie (constat déjà présent, ci-dessus).

A REPRENDRE: 90d4fc06f 828af03cf
