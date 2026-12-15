# Lot 25 — champ au sol tracé : repère des tables (session cloud)

Branche `cloud/champ-trace-serveur`, partie de `lot25/champ-trace-3d`, avancée sur `lot25/pli-2` (a46b07d6).
Aucune PR, aucune fusion, aucun déploiement, rien contre la production. Décision D-ACAL-264.

## Le marqueur
`poseSurfaces[].engine.repereTables = "rangees"` : les tables sont dans le repère des rangées (contour tourné par
`versRepereRangees(·, ·, rowAzimuthDeg)`). Absent : tables dans le repère de `contourM`, aucune rotation.
- Écrit seulement quand la demande au moteur a réellement été tournée (champ tracé, azimut saisi ≠ 180 mod 360).
  Plein sud : pas de marqueur, document enregistré identique à avant.
- Un lecteur tourne si et seulement si marqueur + azimut saisi ≠ 180 mod 360.
- « À recalculer » : champ au sol tracé, azimut ≠ sud, tables présentes, marqueur absent. Une phrase, une source
  (`numerotation.ts::PHRASE_CHAMP_A_RECALCULER`), dite par le mode terrain, l'atelier et le plan PDF.
- Aucune migration, aucun document réécrit ; le calcul de l'empreinte de pose n'est pas touché.

## Commits
| Sujet | Commits |
|---|---|
| 3D (apps/web `poseSurfaces.ts`) : lecture, écriture, phrase | 0fb7ac74, 825a499a, 06621642 |
| Écran ERP : marqueur écrit et relu, 2D, phrase, atelier | 65e5204d, 9bccb77b, 72b2c6d2 |
| L'atelier ne tourne que le champ tracé, comme le mode terrain | 0dfef21f |
| Serveur : tests rouges, fonction commune `services/repere_tables.py`, planche + DXF (+ tableur par l'étendue) | e23d4270, a869f54f |
| Liste blanche de la 3D publique, schéma `roof_layout_v2` (ajout additif) | 0ae01b2f, 76a2546c |
| Plan PDF : ligne « à recalculer », phrase à source unique, rotation serveur privée | 44bb65d6 |
| Critique finale : réponse du moteur arrivée après un changement de saisie, écartée | dernier commit de la branche |

## Lecteurs
Corrigés : planche SVG/PDF, DXF, tableur (encombrement), plan de câblage (par la planche), liste blanche publique,
2D du mode terrain, 3D de l'atelier et de la page publique de proposition.
Non concernés (ne lisent que des comptes, l'azimut, le pas ou le contour) : `fixation.py`, `chaines.py`,
`simulation.py`, `core/calepinage/ombre_rangees.py`, `pans_poses.py`, `ventes/domain/geometrie.py`,
`terrain_glo30.py`, `balayage.py`, `layout.py`, `repere.py`, l'image du toit du devis (rendue par l'écran).

## Preuves (commandes jouées dans cette session)
- Serveur, `cd backend/django_core; DB_HOST=localhost python manage.py test
  apps.calepinage.tests.test_acal_planche_surfaces_pose apps.calepinage.tests.test_golden_trois_projets
  apps.ventes.tests.test_roof_layout_v2` : `Ran 47 tests … OK`. Rouge d'abord : `Ran 20 tests … FAILED
  (failures=12, errors=6)` (le tableur rendait 40 × 49,5 m au lieu de 40 × 10), puis `Ran 22 … FAILED (errors=6)`
  pour la ligne du plan. Azimuts 180, 90, 270, 135 : chaque coin de table dans le contour sur la planche, le DXF
  et le tableur ; sans marqueur et plein sud : empreintes SHA-256 des sorties figées sur le code d'avant.
- `flake8 --max-line-length=120` sur les fichiers changés : 0 ; `lint-imports` : 22 contrats tenus ;
  `check_api_shapes.py` et `check_calepinage_cles_document.py` : OK.
- apps/web : `npx vitest run src/scripts/roofPro11` : 60 fichiers, 1963 tests passés (avant la phrase commune) ;
  `poseSurfaces.test.ts` + `numerotation.test.ts` après : 141 passés.
- frontend : `npx vitest run src/features/calepinage` (branche finale) : 123 fichiers, 3137 tests passés ;
  `node --test surfacePose.test.mjs` : 19 passés ; eslint sur les fichiers changés : rien.
- Critique finale (vérificateur neuf) : formules TS et Python égales au bit près à dix azimuts ; sans marqueur,
  écran et serveur comparés au code d'avant sans écart, hors la ligne ajoutée au plan.

## Critique finale : constats
1. CORRIGÉ — azimut changé pendant le calcul : la réponse en retard (tables et marqueur de l'ancien azimut)
   pouvait être enregistrée sous le nouveau. Elle est écartée ; test rouge puis vert dans `ModeTerrain.test.jsx`.
2. NON TRAITÉ — l'atelier dit « recalculez-le » mais n'a pas de bouton pour recalculer une surface existante :
   le recalcul se fait dans le mode terrain.
3. NON TRAITÉ (document invalide seulement) — le serveur accepte un azimut écrit en texte (`"90"`), pas la 3D.
4. NON TRAITÉ (aucun écrivain ne le produit) — une ombrière portant le marqueur serait tournée par le serveur,
   pas par la 3D.

## À faire par l'orchestrateur
- `contract_samples` : rien à ajouter aux exemples existants (leur champ est plein sud, donc sans marqueur). Pour
  un exemple marqué, il faudrait un nouvel exemple d'azimut ≠ 180 avec `"engine": {"repereTables": "rangees"}`.
- `check_services_appeles.py` sur cette branche : plus rien de `repere_tables.py` ; il cite encore
  `etapes/vieillissement.py::phrase_sans_degradation` et `suppositions.py::cible_fiche_du_lead` (autres branches).
- Registre e2e : `cal-terrain-a-recalculer` inscrit dans `E2E_HOOKS.md` et `e2eHooks.test.mjs`.
- Les commits 65e5204d, 9bccb77b et 72b2c6d2 portent la ligne d'attribution « Opus 5.5 » (posée par la lane) ;
  l'historique poussé n'a pas été réécrit.

## Non vérifié
- Les modules de test avec base de données (planche, DXF, tableur, export, fixation, liste blanche entière) :
  la migration de la base de test dépasse le temps disponible ici ; à jouer en CI.
- Aucun rejeu dans un navigateur, aucun build, aucun e2e. Octets bruts du xlsx (horodatés) non comparés.
