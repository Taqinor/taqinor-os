# Lot 4 — cinq écarts du rejeu final du lot 3

Branche `lane/l5ch4b-reglages` (la même que b-reglages). Rejeu de départ : `lot3/rejeu-final-3/RAPPORT.md`, joué sur `5ed2daa95e`.
Aucune PR, aucune fusion dans le lot, aucun déploiement. **Aucun test Django avec base n'a tourné ici** (ni docker ni base) :
ceux cités « à lire en CI » sont écrits, pas joués.

## 1. Pack de remise offert puis refusé — RÉGLÉ (déjà sur la branche)
- Commits : `686e920ec9` (droit servi par `la_route_accepte`), `5bca461744` (Réception), `94481da803` (portes du chantier) : les deux
  seuls endroits qui offrent le bouton.
- Preuve : `npx vitest run src/features/installations/reception src/pages/installations/ChantierGateTimeline` = 111 réussis ;
  comparaison en mémoire drapeau contre route, tous les rôles semés : 504 comparaisons, 0 écart.

## 2. Position envoyée après « Terminer la journée » — RÉGLÉ
- Cause : le retour au dépôt était noté 02:37, avant l'arrivée de 08:12. Le serveur disait la journée finie ; le téléphone comparait
  les heures et concluait à une reprise.
- `9fa72383a1` : chaque arrêt sert `journee_terminee_le` et `suivi_arrete_le` (`gps_tracking_service.fins_du_suivi`, une requête pour
  tous) ; l'écran les lit. Les positions d'avant la fin partent, celles d'après sont jetées. `d2fe023cfc` : double point retiré.
- Tests : `npx vitest run src/features/installations/GpsTrackingToggle.test.jsx src/pages/interventions/MaJourneePage.test.jsx`,
  rouges avant, verts après. À lire en CI : `tests_journee_terrain.py`. Pas rejoué au navigateur : l'absence de 409 en console est
  prouvée par test d'écran, pas à l'œil.

## 3. « Sur site » après la fin — RÉGLÉ
- Une seule règle : `gps_tracking_service.fin_de_l_arret`. Lue par Ma journée, Sur le toit, Fin de journée (`9fa72383a1`),
  Aujourd'hui (`eddcc83b5d` : le « à vérifier » du rejeu était un vrai défaut) et la page du client (`cd1cfe1e71`, même défaut).
- Tests : mêmes fichiers d'écran, plus `terrain/FinDeJournee.test.jsx` et `InterventionFieldExecution.materiel.test.jsx`. À lire en
  CI : `tests_synthese_chantiers.py`, `tests_suivi_client.py`. Règle rejouée en mémoire (retour absent, avant, après l'arrivée).

## 4. « 0/216 » contre « 97/222 » — RÉGLÉ
- Cause : la fiche ne comptait que le parc SAV, vide tant que l'intervention n'est pas terminée ; et quand
  `/approvisionnement/` manquait, elle attendait un numéro pour toute la nomenclature (crochets, structures, mise en service).
- `7564d126f0`, `1c384e3e6b` : `selectors_lot.series_du_chantier`, servi au détail (`series_chantier`), affiché sans recalcul.
  `7964ad7f69` : Ma journée, Fin de journée et Aujourd'hui lisent la même règle en lot (`series_des_chantiers`).
- 222 = 216 panneaux + 6 onduleurs. Un compte sans droit de lire les séries (commerciaux, Admin Ventes, Admin RH, Magasin) lit
  « Les numéros de série ne sont pas ouverts à votre compte. » ; aucun droit ouvert.
- Tests : `npx vitest run src/pages/installations/InstallationDetail.appro.test.jsx`, 5 échecs avant, vert après. Rejeu en mémoire :
  fiche et capture 97/222, puis fiche et journée au même chiffre sur un cas avec parc, doublon, rail et dépassement (3/3). À lire en
  CI : `tests_revue_chantier_terrain.py`, `tests_rejeu_droits_tour7.py`, `tests_journee_terrain.py`.

## 5. Corbeille des photos du technicien — RÉGLÉ
- `f81c9a32a0` : dialogue commun de l'application (« Garder » / « Supprimer »), puis « Photo supprimée. » ; après une intervention
  terminée, le champ du motif prend la main.
- La trace existait côté serveur : « Photo supprimée — emplacement — motif — par » au journal de l'intervention
  (`tests_acht41_suppression_preuves.py`).
- Test : `npx vitest run src/features/installations/InterventionFieldExecution.materiel.test.jsx`, 2 échecs sans la correction, vert avec.

## Contrôles sur l'ensemble
Écrans Chantiers, Interventions, hors ligne, Calendrier : 2150 réussis. eslint, flake8, compileall, lint-imports (22 gardés, 0 cassé),
check_forme_code, api_shapes, choices, stages, ownership, date_jour_utc, garde_contact : verts. Tests sans base du module : 149 joués,
1 erreur de chargement (module `factory` absent de cette machine).

## À trancher ou à faire ailleurs
1. **Repartir le même jour sur la MÊME intervention** ne rouvre pas la journée : règle du serveur, voulue et testée au tour 3. Le message
   de refus promet pourtant la reprise « au prochain départ du dépôt ». Soit le nouveau départ efface le retour, soit le message change.
2. **Photos du chantier (fiche, bureau, `ChantierPhotos.jsx`)** : confirmation présente, mais un échec n'est pas dit et la route commune
   des pièces jointes (`records/views.py`, `perform_destroy`) n'écrit aucune trace. Hors du point 5 : non touché.
3. `docs/openapi-schema.yml` à régénérer (`series_chantier` au détail du chantier).
