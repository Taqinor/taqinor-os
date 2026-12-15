# Lot 25 — champ au sol tracé : repère des tables (session cloud)
Branche `cloud/champ-trace-serveur`, partie de `lot25/champ-trace-3d`, avancée sur `lot25/pli-2` (a46b07d6).
Aucune PR, aucune fusion, aucun déploiement. Décision D-ACAL-264.
## Le marqueur
`poseSurfaces[].engine.repereTables = "rangees"` : les tables sont dans le repère des rangées (contour tourné par
`versRepereRangees(·, ·, rowAzimuthDeg)`). Absent : tables dans le repère de `contourM`, aucune rotation.
- Écrit seulement quand la demande au moteur a réellement été tournée (champ tracé, azimut saisi ≠ 180 mod 360).
  Plein sud : pas de marqueur, document enregistré identique à avant.
- Un lecteur tourne si et seulement si marqueur + azimut saisi ≠ 180 mod 360. Atelier et mode terrain ne
  tournent que le champ tracé (un rectangle saisi est déjà dans le repère des rangées).
- « À recalculer » : champ au sol tracé, azimut ≠ sud, tables présentes, marqueur absent. Une phrase, une source
  (`numerotation.ts::PHRASE_CHAMP_A_RECALCULER`), dite par le mode terrain, l'atelier et le plan PDF.
- Aucune migration, aucun document réécrit ; le calcul de l'empreinte de pose n'est pas touché.
## Commits
| Sujet | Commits |
|---|---|
| 3D (apps/web `poseSurfaces.ts`) : lecture, écriture, phrase | 0fb7ac74, 825a499a, 06621642 |
| Écran ERP : marqueur écrit et relu, 2D, phrase, atelier | 65e5204d, 9bccb77b, 72b2c6d2, 0dfef21f |
| Serveur : tests rouges, fonction commune `services/repere_tables.py`, planche + DXF (+ tableur par l'étendue) | e23d4270, a869f54f |
| Liste blanche de la 3D publique, schéma `roof_layout_v2` (ajout additif) | 0ae01b2f, 76a2546c |
| Plan PDF : ligne « à recalculer », phrase à source unique, rotation serveur privée | 44bb65d6 |
| Critique finale : réponse du moteur arrivée après un changement de saisie, écartée | 22dc2fd0 |
## Lecteurs
Corrigés : planche SVG/PDF, DXF, tableur (encombrement), plan de câblage (par la planche), liste blanche publique,
2D du mode terrain, 3D de l'atelier et de la page publique de proposition.
Non concernés (comptes, azimut, pas ou contour seuls) : fixation, chaînes, simulation, ombrage entre rangées,
`pans_poses.py`, `ventes/domain/geometrie.py`, terrain, balayage, l'image du toit du devis (rendue par l'écran).
## Preuves (commandes jouées dans cette session)
- Serveur, `cd backend/django_core; DB_HOST=localhost python manage.py test
  apps.calepinage.tests.test_acal_planche_surfaces_pose apps.calepinage.tests.test_golden_trois_projets
  apps.ventes.tests.test_roof_layout_v2` : `Ran 47 tests … OK`. Rouge d'abord : `Ran 20 tests … FAILED
  (failures=12, errors=6)` (le tableur rendait 40 × 49,5 m au lieu de 40 × 10), puis `Ran 22 … FAILED (errors=6)`
  pour la ligne du plan. Azimuts 180, 90, 270, 135 : chaque coin de table dans le contour sur la planche, le DXF
  et le tableur ; sans marqueur et plein sud : empreintes SHA-256 des sorties figées sur le code d'avant.
- flake8 sur les fichiers changés : 0 ; `lint-imports` : 22 contrats tenus ; `check_api_shapes.py` : OK.
- apps/web : `npx vitest run src/scripts/roofPro11` : 1963 tests passés (avant la phrase commune) ; après,
  `poseSurfaces.test.ts` + `numerotation.test.ts` : 141 passés.
- frontend : `npx vitest run src/features/calepinage` (branche finale) : 123 fichiers, 3137 tests passés ;
  `node --test surfacePose.test.mjs` : 19 passés ; eslint : rien.
## Critique finale (vérificateur neuf)
Formules TS et Python égales au bit près à dix azimuts ; sans marqueur, écran et serveur comparés au code d'avant
sans écart, hors la ligne ajoutée au plan. Constats :
1. CORRIGÉ — azimut changé pendant le calcul : la réponse en retard (tables et marqueur de l'ancien azimut)
   pouvait être enregistrée sous le nouveau. Elle est écartée ; test rouge puis vert dans `ModeTerrain.test.jsx`.
2. NON TRAITÉ — l'atelier dit « recalculez-le » mais n'a pas de bouton pour recalculer une surface existante :
   le recalcul se fait dans le mode terrain.
3. NON TRAITÉ (documents invalides seulement) — azimut écrit en texte (`"90"`) accepté par le serveur, pas par
   la 3D ; une ombrière portant le marqueur serait tournée par le serveur, pas par la 3D.
## À faire par l'orchestrateur
- `contract_samples` : rien à ajouter aux exemples existants (champ plein sud, donc sans marqueur) ; un exemple
  marqué serait un NOUVEL exemple d'azimut ≠ 180 portant `"engine": {"repereTables": "rangees"}`.
- `check_services_appeles.py` : plus rien de `repere_tables.py` ; restent `phrase_sans_degradation`
  (`etapes/vieillissement.py`) et `cible_fiche_du_lead` (`suppositions.py`), venus d'autres branches.
- Registre e2e : `cal-terrain-a-recalculer` inscrit dans `E2E_HOOKS.md` et `e2eHooks.test.mjs`.
- 65e5204d, 9bccb77b et 72b2c6d2 portent l'attribution « Opus 5.5 » (posée par la lane) ; historique non réécrit.
## Non vérifié
- Modules de test avec base de données (planche, DXF, tableur, export, fixation, liste blanche entière) : la
  migration de la base de test dépasse le temps disponible ici ; à jouer en CI.
- Aucun rejeu dans un navigateur, aucun build, aucun e2e ; octets bruts du xlsx (horodatés) non comparés.
