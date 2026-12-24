PRÊT À JUGER la tête qui porte ce fichier (61854b1f1a + fusion de main 923a096b45 + correction d'une garde ; Django et écran NON rejoués après la fusion)

# Cloud 7 — rapport de fin de tour (branche `lot69/cloud7b-suite`)

Écrit le 24/12/2026. Rien n'est coché. Aucun navigateur réel, aucun vrai serveur, aucun accès à la production,
aucun appel au service d'ensoleillement. La suite Django complète et la CI distante n'ont pas été jouées.

## Têtes

| Sha | Contenu | État |
| --- | --- | --- |
| `61854b1f1a` | dernière tête de travail : file prioritaire du 24/12 + corrections demandées | **à juger** |
| `923a096b45` | fusion d'`origin/main` (235d6c3b2a) par-dessus `61854b1f1a` | voir « Fusion de main » |

## Fusion de main (923a096b45)

- Deux conflits : `empreinte_livrable.py` et `docs/CODEMAP.md`.
- **Rendu imprimé : la version reste 10.** L'empreinte de 10 est refigée après la fusion :
  `d2d47849598f5e0d9de77caec8fceb408085bb515853a12cf208a7b305e2f97e` (avant fusion : `65d97401…`). L'empreinte de 7
  est celle de `main` (`060cbac4…`).
- `docs/CODEMAP.md` : empreinte de structure recalculée par `scripts/codemap_fingerprint.py --write`, `--check` rc=0.
- `python scripts/ci_guards.py backend-lint-fast` puis `stage-names` : résultat dans la section « Gardes » ci-dessous.
- NON rejoué après la fusion : tests Django, tests d'écran, outil de toiture.

## Corrections demandées par le vérificateur (point 1)

| Fait | Commit | Cause exacte | Jugement (juge Opus neuf) |
| --- | --- | --- | --- |
| D-ACAL-366 tenue dans l'atelier ; une seule source pour l'option retenue | `1fabe5cc89` (MAJEUR1d) | `calepinage/services/devis_retenu.py::option_retenue` lisait l'option brute ; lit maintenant `ventes/conception/livrabilite.py::livrabilite` (fiche, atelier, devis généré) ; test des deux écrans sur le même dossier dans `ventes/tests/test_pv78_conception_lead.py` | D sur cette tête → corrigé par 1e/1f/1g |
| Devis neuf calculé avec la pose du lead | `002e2f1409` (MAJEUR1) | `frontend/.../generator/hooks/useApercuEtude.js::calepinageDuDevis` rendait `null` hors édition ; pose résolue côté serveur (`ventes/conception/pose_de_l_apercu.py`) | **A** — 200 leads, deux graines, 146 poses : 0 option différente, 0 économie différente, 0 verdict opposé (fiche/devis neuf et fiche/atelier) |
| « Affiner » lit le verdict servi | `500b510d2b` (MAJEUR1b) | `apps/web/.../roofPro11/consumption.ts` recalculait | **B** — jamais vu dans un navigateur |
| Recommandation suivie ≠ choix du vendeur | `3d4f124d6b` (MAJEUR1e) | `frontend/src/features/ventes/quote/hooks/usePersistanceDevis.js::choixEcran` enregistrait l'option AFFICHÉE au lieu de « Auto » ; `ventes/conception/recommandation.py` la prenait pour un choix. L'écran envoie `null` sur « Auto » ; le serveur marque ce qu'il range (`etude_params.recommended_option_auto`). Pas de migration | jugement en cours |
| Conseil « Auto » de l'écran = option servie | `9bc9f4478b` (MAJEUR1f) | `frontend/src/pages/ventes/DevisGenerator.jsx::conseilAuto` ignorait la batterie de la pose | jugement en cours |
| Tests des 8 mutations survivantes | `61854b1f1a` (MAJEUR1g) | tests manquants | jugement en cours |

Écarts jugés NON bloquants par le juge : fiche sans verdict quand la pose dépasse la table de tailles enregistrée (le
devis dit « livrable », même option, mêmes économies) ; économies « avec » différentes dans la sonde = artefact (une
batterie imposée là où la fiche en porte 2 ou 3).

Restes signalés par la lane sur 1e, soumis au juge : la fenêtre d'acceptation (`DevisList.jsx::optionRecommandee`)
ne présélectionnerait plus d'option pour un devis enregistré sur « Auto » ; restaurer une version rejoue un « Sans
batterie » automatique comme un choix ; trois rafraîchissements d'étude ne relisent pas la recommandation
(`resynchroniser_conception` branche `inchange`, `calepinage/services/devis.py` vers l. 1172 et 1326) ; un brouillon
existant garde son option comme un choix jusqu'à ce que le vendeur repasse sur « Auto ».

## File prioritaire du 24/12 (défauts vus à l'écran)

| Fait | Commits | Cause exacte | Verdict |
| --- | --- | --- | --- |
| MAJEUR 1 — fiche « Avec batterie » contre devis « non livrable » | `d313cc1c82`, `c1b64d3c48`, `82bc96c8c9`, puis ci-dessus | voir ci-dessus | A / B / en cours |
| MAJEUR 2 — le calepinage disparaît de la fiche après un enregistrement | `2506b9a291`, `51ed0a5dc9`, `06d166966c`, `f6d3a3043e`, `ce3d5a8b12` | le PATCH d'enregistrement automatique ne porte pas `conception` (`crm/serializers.py::get_fields`) et `frontend/src/features/crm/workspace/draftCore.js::fusionnerServeur` l'écrasait ; puis courses entre fiches dans `useLeadDraft.js` | **A** à la 4e passe : 7 900 parties tirées, 0 faute ; calepinage affiché puis disparu 0/1 500 ; 11 mutations tuées sur 12 |
| 3 — ACAL2015 « Le devis annonce » lit le devis ENVOYÉ, nommé par sa référence | `2a4e2966a1`, `34607e71e6`, `b98792e184` | `frontend/.../etapes/EtapeResultats.jsx` ; aide partagée `BandeauProvenanceProduction.helpers.js::devisQuiAnnonce` | **A** |
| 4 — ACAL2024 l'atelier lit la couverture et l'autoconsommation de la conception | `9b451f72a9`, `c750179437`, `39bac6ec40`, `c0438d5fd8` | `calepinage/services/etapes/autoconsommation.py`, `rapport/autoconsommation.py::taux_du_rapport` | **B** (écran à voir) |
| 5 — ACAL2088 teinte sur le vrai min→max, légende chiffrée | `f0c8675e61`, `3dc2502697`, `ab2dbf9805` | `apps/web/.../roofPro11/legendeAcces.ts`, `shadingUi.ts::peindreCarte`, `EtapePanneaux.jsx::LegendeSoleil` | **A** ; pastille : rien changé, la maquette `Panneaux.dc.html` l. 211-213 la place en bas à gauche |
| 6 — ACAL2012 | aucun | rien construit | **QUESTION** ci-dessous |
| 7 — « Module de la conception » sans devis | `664fe1d6af` | `calepinage/services/equipements.py`, `module_de_depart.py` | **A** |
| 7 — textes citant une « étape Consommation » qui n'existe pas | `6475384b60`, `b087fff934`, `7e39762a98` | nouvelle source `core/calepinage/lieux_atelier.py::lieu_affiner_consommation` | **A** |
| 7 — Résultats hors ligne : mention + valeurs gardées à la reconnexion | `41de280e57`, `2d31cbe450` | `EtapeResultats.jsx`, `resultatPartage.js`, `simulationFraiche.js` | **A** |
| ACAL2162 — chaque cote déplacée a son trait de rappel | `e803b377da`, `0bade8334d` | `planche_pan.py` | **B** puis **A** pour le déplacement du test |

Défauts ANTÉRIEURS laissés sur MAJEUR 2 (non aggravés, mesurés par le juge) : (1) moyen, rare — modifier A, passer à
B, fermer B, rouvrir A, retaper le même champ pendant que la première écriture traîne : la base garde l'ancienne
valeur, l'écran dit « enregistré » ; (2) faible — réponse perdue mais écriture appliquée, puis champ remis à sa valeur
d'origine : la base garde l'intermédiaire ; (3) faible — statut « échec » qui reste sans rien à enregistrer.

## Question du point 6 (ACAL2012)

D-ACAL-97 (fondateur, 23/11/2026) dit : sans lead, le résultat est porté par le calepinage. La phrase de l'écran
(`EtapePanneaux.jsx:525`) ne la contredit pas. Mais sans lead la conception est toujours un refus
(`ventes/conception/moteur.py::lead_du_calepinage` n'a ni ville ni GPS ; figé par
`test_porteur_calepinage_avec_et_sans_lead_et_appel_d_offres`).

**Question exacte :** pour un calepinage sans lead, le moteur doit-il calculer une conception à partir de la ville ou
du GPS de la fiche client (comme D-AGR-SITE-CLIENT), ou reste-t-on au refus actuel ?
Options : (i) garder le refus et amender la clause d'ACAL2012 ; (ii) site lu sur la fiche client ou le toit, taille
seulement si une consommation est saisie ; (iii) exiger le rattachement à un lead. Recommandée : (i).

## Décisions ajoutées (« prise par l'orchestrateur, à confirmer par le fondateur »)

- D-ACAL-365 — la liste répète le verdict de l'ouverture du dossier, sans devis blanc par ligne (ACAL2173).
- D-ACAL-366 — une option batterie non livrable n'est jamais retenue automatiquement ; un choix explicite du vendeur
  est gardé avec le verdict affiché à côté (précise D-ACAL-109).
- Choix à confirmer : les taux de la conception ne s'affichent qu'à l'ÉCRAN de l'atelier, aucun document ne les imprime.

## Répartition avec cloud 11

**Rien n'a été poussé par cloud 7 sur ACAL2158, 2146, 2159, 2167, 1917, 1641, 2178, 2060, ADEV46, ADEV116,
ADEV163 : elles restent à cloud 11.** Cinq lanes lancées ici sur 2167, 1917, 2146, 2158, 2159 ont été arrêtées dès
la répartition reçue, sans commit replié ni poussé.
Suite de cloud 7 : tri de la moitié DÉBUT des tâches ouvertes en cours (hors tâches de cloud 11 et hors celles que
son rapport classe GATED ou « acceptation en direct ») ; candidates restantes à trier : ACAL487, 1286, 1346, 1347,
1426, 1828, 1831.

## Exécuté sur 61854b1f1a (par l'orchestrateur, après repli)

- Django, base réelle, sans migrations : 391 tests OK (`test_pv78_conception_lead`, `test_conception_lead`,
  `test_chiffrage_conception`, `test_qjr_etude_schema`, `test_acal_cible_lead`, `test_services_surface`).
- Écran : `src/pages/ventes` + `src/features/ventes/quote` 1 439 verts sur 1 441 ; les 2 rouges sont dans
  `ToitureDesign.golden.test.jsx` (`data-repete="0"`), fichier d'une autre session, non touché, déjà rouge avant.
  `etatDevis.test.mjs` 23 pass. eslint 0.
- Sur 1fabe5cc89 : Django 346 OK ; écran 1 872 OK ; outil de toiture 40 OK ; `npm run check` OK (56 gelées).
- Sur ce3d5a8b12 : fiche du lead 832 OK, page des leads 231 OK.

## Gardes sur 61854b1f1a (code de retour)

flake8 (120) 0 · check_moteur_unique 0 · check_read_modify_write 0 · check_api_shapes 0 · check_services_appeles 0 ·
check_platform 0 · check_money_rounding 0 · check_decisions 0 · check_duplicats_litteraux 0 · check_forme_code 0 ·
check_test_placement 0 · lint-imports 22 tenus, 0 cassé · garde_rendu VERSION_RENDU 10 inchangée.

## Gardes de CI sur 923a096b45

- `python scripts/ci_guards.py backend-lint-fast --jobs 4` : **rc=0** (59 gardes).
- `python scripts/ci_guards.py stage-names` : 107 gardes OK au moment d'écrire, **2 rouges corrigées dans le commit
  « TEXTES — … » qui suit la fusion**, le reste du lot encore en cours (résultat au prochain tour).
  Rouge trouvé : `check_tests_source_regex.py` (et son propre test) refusait
  `ventes/tests/test_acal_contrats_ventes_f06.py::test_les_textes_ecrits_hors_python_suivent_la_formule`, qui lisait
  `chiffresServis.js` par motif. Remplacé par un test qui EXÉCUTE `champDeLaConsommation` dans
  `production/lectureUnique.test.jsx` (42 verts). Après correction : `check_tests_source_regex.py` rc=0,
  check_forme_code 0, check_test_placement 0, flake8 0, eslint 0.
  **Ce rouge existe donc sur 61854b1f1a** : juger plutôt la tête poussée de ce rapport.

## Raisonné, non exécuté

- Tout ce qui est « à l'écran » : aucun parcours en navigateur sur cette file.
- Documents C&I, agricole et multi-villas rendus depuis « Auto » (`null` envoyé aussi) : soumis au juge.
- Le marqueur `recommended_option_auto` absent des charges clientes : lu dans le code.

## Autres écarts vus, non traités

- Atelier 64/77 % contre « Affiner » 68/82 % sur un même dossier : cause non établie.
- Atelier 0,7748 contre page 2 de la présentation compacte 0,1667 pour un bloc de source conception non omis
  (D-ACAL-310), antérieur.
- `contract_samples/calepinage_modules_disponibles.json` l. 190 cite encore « Module du devis ».
- `TimelineTab` ne passe pas `relanceActuelle` à `CallLogPopover`.
- Sur le banc : `test_acal_liste_forme::test_tri_titre…` rouge y compris sur la base ; `cablageHooks2` « ACAL1641 —
  entrée réelle » rouge (feuille de style de la carte refusée) ; `test_acal_remise_document` 14 échecs faute de
  stockage de fichiers local.
