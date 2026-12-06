# Critique lot 22 — restes-c (apps/web), restes-b, reprise-schéma

Lecture seule, branche `dev-lot22`. Chaque commit a été relu sur son diff (`git show <sha>`) puis sur ses appelants (grep ciblé).
Ce qui a tourné :
- vitest `apps/web` hors de l'arbre (apps/web n'a pas de node_modules) : copie de `src/`, `tests/`, `worker/` dans le scratchpad, jonction `node_modules` vers `frontend/node_modules`, config minimale. Tests prefill, optimizer, environment, underlay, zones, contactPrefillW110 : `Tests 1 failed | 430 passed (431)`. Relancé depuis la racine du worktree (`--root`) : environment + zones donnent `167 passed, 1 failed`. L'échec restant est `zones` ACAL514, `ENOENT` sur `repere.py`, un artefact de chemin propre à la copie, sans lien avec les commits relus.
- Sonde `noteChassis` (vitest, même copie), sortie citée en C2.
- `python -m unittest core.tests.test_ciq664_schema_mt` : 18 OK. `TitreDeBlocLongTest` passé par un harnais ast hors Django : 7 OK. `_lignes_titre` sondé directement en python.
- `python -m flake8 --max-line-length=120` sur sld_export.py, sld.py, rapport/electrique.py, rapport/pompage.py, core/electrique/schema.py, test_acal_dossier_schema_natif.py, test_calx235_sld_dxf.py : rc=0.
- NON LANCÉ, faute de Django et de rest_framework (ModuleNotFoundError) : tous les tests Django de calepinage touchés (test_calx235_sld_dxf, test_acal_dossier_schema_natif, pertes, pompage).

## Constats (correction / écart)

C1 — 2ac9e63cc — partiel. La surface refusée n'est pas jugée sur la même grandeur selon l'écran.
- `apps/web/src/scripts/roofPro11/prefill.ts:156-168` (`prefillLead`) teste la surface INCLINÉE : projetée / cos(pente), `Math.cos` à la ligne 163.
- L'écran `apps/web/src/lib/roof.ts::roofAreaLabel` (123-128) et `roof-tool-pro11.ts:430` testent la surface PROJETÉE.
- Exemple : un tracé de 90 000 m² projetés sur un toit à 30°. L'écran affiche « ~90 000 m² », mais le formulaire vide le champ et dit « Tracé de plus de 10 ha », ce qui est faux.
- Sur les anciens outils (`toiture.astro`, `toiture-3d*.astro`), `scripts/roofToolShared.ts:180` (`res-area`) affiche la surface sans aucun seuil, alors que `ecrireSurfaceDuToit` (l. 21) vide le champ : deux écrans disent deux choses.
- Commande : `grep -n "Math.cos\|surfaceToitRefusee" prefill.ts roof.ts roofToolShared.ts`, puis lecture des lignes citées.

C2 — 25e742786 — partiel. La note châssis désormais servie a des fautes d'accord, et elle ne compte pas la même pose que la note voisine.
- (a) Fautes d'accord dans `apps/web/src/scripts/roofPro11/chassisPavage.ts::noteChassis` (69-87). Sortie de la sonde :
  - `1 => 1 modules posés : moins d’un châssis de 2 × 10 (20 modules)`
  - `21 => 1 châssis de 2 × 10 posé et un châssis entamé (1 modules sur 20)`
  - `41 => 2 châssis … et un châssis entamé (1 modules sur 20)`

  Il faut « 1 module posé » et « 1 module sur 20 ».
- (b) Écart de compte en disposition dessinée.
  - `optimizer.ts:871` (`renderLiveWinner`) et `optimizer.ts:716` (`renderConfig`) passent à `majNoteChassis` le compte du SOLVEUR (`poseSousSeuil`, l. 868 / 703).
  - Dans la même passe, `syncNeedControl` prend le compte DESSINÉ (`poseDessineeDuPanActif`, l. 662).
  - Résultat : une note châssis de 27 modules à côté de « 20 posés ».
  - Le titre du commit (« le nombre POSÉ ») n'est donc pas tenu sur le chemin de la disposition dessinée.
- Commande : `grep -n "majNoteChassis\|poseDessineeDuPanActif\|poseSousSeuil(" optimizer.ts`.

C3 — 92b460abe — partiel. Le correctif de l'écran n'est pas porté sur son jumeau PDF.
- (a) Le PDF imprime encore le code brut de la source d'irradiation.
  - `backend/django_core/apps/calepinage/services/rapport/pompage.py::_bloc_volumes` (235-237) : `libelle('pmp_source_irradiation') % escape(str(source))`, avec la chaîne « Source d'irradiation : %s. » (`libelles_document.py:424`).
  - La source vient des codes `pvgis_ville_proche:…~12km` (`views/pompage.py:526-529`).
  - Le client lit donc un code technique dans le document. L'écran a été corrigé, le PDF non.
- (b) À trancher : la note « aucun variateur du catalogue… » est retirée de l'écran.
  - Quand elle se déclenche, `variateur_servi` reste None (`views/pompage.py:464-480`).
  - Le PDF montre alors une pompe sans ligne variateur et sans réserve : rien ne dit au lecteur qu'il manque un variateur.
- Commande : `sed -n 165,180p` et `sed -n 230,240p rapport/pompage.py`, `grep -n pmp_source_irradiation libelles_document.py`.

C4 — c88c23a45 — partiel (jumeau non traité).
- `rapport/electrique.py::motif_du_schema` (237-249) ne réécrit QUE `MOTIF_SCHEMA_SANS_PANNEAU`.
- Le motif jumeau `sld.py::MOTIF_SCHEMA_SANS_CHAINE` (601-604, panneaux posés mais aucune chaîne calculée) passe tel quel dans le rapport d'étude et dans le dossier réglementaire (`reglementaire.py:679-681` → `bloc_schema_unifilaire`). On y lit « Aucun schéma unifilaire n'est disponible … — les chaînes de ce calepinage ne sont pas calculées, … ouvrez l'étape Électrique pour voir ce qui manque. »
- C'est la consigne d'atelier que le commit déclare bannir d'un document (« un rapport ne parle pas des étapes de l'écran »).
- Commande : `sed -n 600,625p sld.py`, `sed -n 236,260p rapport/electrique.py`, `grep -rn "motif_du_schema\|bloc_schema_unifilaire"`.

C5 — cf7608140 — mineur. Le titre de bloc peut couper une référence en plein modèle.
- `core/electrique/schema.py::_lignes_titre` coupe la 2e ligne par « … ». Sonde python :
  - `Huawei SUN2000-100KTL-M2-EU` → `('Huawei','SUN2000-100KTL-M…')`
  - `Trina Vertex N TSM-NEG21C.20 700W` perd « 700W »
  - `Canadian Solar CS7N-665MB-AG 665 W` perd « 665 W »
- Le cartouche (1320-1325) répète en entier le module, l'onduleur et la batterie, mais PAS le `branche.get("modele")` des groupes multi-onduleurs (l. 487) : ce modèle-là n'est lisible nulle part en entier.
- La docstring promet « JAMAIS coupé au milieu d'un … modèle », ce que le code ne tient pas.

## Verdicts par commit

| Commit | Verdict |
|---|---|
| 2f5f18429 | ok. L'ancienne attente 1,5 était fausse : pan sans moduleId, donc module par défaut 720 W, donc 2,16, comme `layoutEditor.ts:1335` et la grille complète. |
| 2ac9e63cc | partiel (C1) |
| 25e742786 | partiel (C2) |
| aa23c9efc | ok (`environment.ts::deplacerEnvironment` 78-94, environment.test vert) |
| 905b08ec4 | ok (liste bornée `min(40vh, 18rem)`, `scrollIntoView nearest`) |
| cf7608140 | partiel mineur (C5). Le passage de ' \| ' à ' ' dans `test_ciq664` est une mise à jour légitime, pas un test affaibli : 18 OK. |
| e424821e6 | ok. Les 5 clés n'existent qu'en raccordement/étapes ; `source_cos_phi` des visites a le même sens. |
| 1f4a8f978 | ok. `pertes.py::_ligne_etape` imprime `couverture.texte`. Test Django non lancé. |
| 92b460abe | partiel (C3) |
| 63d591fbb | ok. Tous les `<text>` passent par `etiquettesFixes` / `placerNomsObstructions`. |
| 1252ae8fc | ok. Le suffixe « caractéristique devinée » ne reste que pour `manquantes`. `test_calx235:560-570` (« un PDF d'aspect officiel ») utilise `_ConceptionMuette`, donc garde son suffixe ; aucun autre test ni e2e ne porte l'ancien suffixe (grep backend, frontend/src, frontend/e2e). Tests non lancés. |
| a6981f7b6 | ok. Titre « Schéma pas encore disponible » pour les deux motifs « sans dessin » ; le nouveau « : » de la phrase n'est plus lu comme champ (`sld_export.py:146` force `schema`). Aucun e2e ni contrat ne porte l'ancienne phrase (grep). Tests Django non lancés ; vitest du front laissé à la voie intégration-front. |
| c88c23a45 | partiel (C4) |

Bilan : 8 ok, 5 partiels, 0 non-fait, 0 faux, 0 régression.

## ROUGE CI PROBABLE

Aucun trouvé. Greps de l'ancienne phrase « aucun panneau … rien à dessiner — posez », de « caractéristique devinée », de « Conception non conforme » et de « Protection découplage » dans les tests backend, `frontend/e2e`, `apps/web/tests` : rien de périmé. Mais les tests Django modifiés n'ont PAS tourné (Django absent).

## Non couvert

- Tests Django (calepinage, pompage, pertes) : non lancés.
- vitest `frontend/` : laissé à la voie intégration-front.
- Rendu PDF réel : non produit.
- Le cas « solveur à 0 posé » (`zones.ts::liveActiveResult` 507-525) n'est pas vérifié à l'écran.

## FACULTATIF

- 2f5f18429 : module archivé avec pmax mais sans cotes. L'écran (`zones.ts::moduleDuPan` 1191-1195) compte son wattage, le document prend 720 W. L'écart existait déjà pour la grille complète.
- 2ac9e63cc : `lib/enrichment.ts:47` (`ROOF_AREA_MAX`) duplique le seuil et écarte en silence une saisie au-delà ; l'input n'a pas de `max`. C'était déjà ainsi. Le kWc reste écrit quand le tracé est refusé.
- 92b460abe : `_source_hmt` (pompage.py:170-178) ne connaît que calculee/saisie ; l'écran a ajouté mesuree/mesure.
- 63d591fbb : un nom masqué ne se lit que dans `<title>`, sans survol possible au tactile.
- `sld.py::MOTIF_SCHEMA_MICRO_SEUL` (581-584) cite « QAC.N », « W2.N » dans un texte lu. C'était déjà ainsi.

A REPRENDRE: 2ac9e63cc 25e742786 92b460abe c88c23a45 cf7608140
