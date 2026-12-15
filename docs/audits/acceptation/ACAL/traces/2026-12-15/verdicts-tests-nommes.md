# Lot 25 — mission 1c : cochable « avec test nommé » ? (12 tâches)

Vérificateur en lecture seule, 15/12/2026. Code lu : worktree `suspicious-pasteur-9b857a`, branche dev-lot24, tête f7a50050b.
**Aucun test lancé** (règle du brief : Django seulement sur CI, jamais « vert » déclaré ici). Chaque verdict « cochable »
vaut **sous condition : vert sur la CI du lot 24 (PR 1662)**, job indiqué par tâche. Jobs lus dans
`.github/workflows/ci.yml` : `backend-tests-shard` (l.1199, tests Django), `frontend-vitest-shard` (l.1922, vitest de
`frontend/`), `web-build-test` (l.2045, vitest de `apps/web`, ne tourne que sur un diff `apps/web/`, l.315 et l.71).
Le résultat de ces jobs sur la PR 1662 n'a PAS été lu.

Légende : PROD = le test passe par la fonction ou le chemin appelé en production ; FIXTURE = donnée fabriquée.
« Rougit ? » = raisonnement sur le code (mutant non exécuté), sauf trace rouge citée.

---

## ACAL982 — COCHABLE AVEC TEST NOMMÉ (sous CI verte, deux jobs)

Fini quand (plan l.1049) : sur le golden résidentiel (est-ouest 15°, module 710 W, toit + champ), la carte atelier, le
Total, le document, le résumé API et les onglets donnent la même valeur ; le kWc de la composition devis est le même ;
le seul écart atelier ↔ PDF est publié et nommé ; les 4 lectures du verdict sans matériel disent « à compléter ».

| Morceau | Test lu | Assertion décisive | Chemin | Rougit ? |
|---|---|---|---|---|
| carte, Total « Zones », document, onglet Production même valeur (4 cas dont champ 710 W) | `apps/web/tests/userJourneyPro11.test.ts` it.each « une grandeur, une valeur — $cas (ACAL982) » l.695 | l.735-739 : chaque surface `toBeCloseTo(attendu, 3)` ; champ au document l.714 ; « Total du site » = carte + 24 × 710 W | PROD (outil réel monté, `serializeLayout`, DOM) ; production PVGIS = FIXTURE `installProductionFetch` | oui si une surface diverge |
| résumé API, simulateur, mesures du document, composition devis, clés d'étude | `backend/.../calepinage/tests/test_acal_verdict_unique.py::GrandeurUnique::test_chaque_cas_une_valeur` l.455 (cas `CAS_982` l.382, lecteurs `surfaces_982` l.403) | une seule valeur par grandeur et par cas | PROD (lecteurs serveur réels, base réelle) | oui |
| écart atelier ↔ PDF publié et nommé | même fichier `::test_l_ecart_devis_est_calcule_sur_chaque_cas` l.462 et `::test_le_seul_ecart_admis_est_publie` l.494 | vrai Devis + `_ecart_devis_et_motif` : écart non nul et motif ; l.494 lit désormais `cles_ecart_devis` | PROD | oui |
| 4 lectures sans matériel = « à compléter » | `::VerdictUnique::test_sans_module_ni_onduleur_quatre_fois_a_completer` l.247 | ensemble des 4 lectures == `{('a_completer', …)}` | PROD (base réelle) | oui |

Jobs : `backend-tests-shard` + `web-build-test`. Réserve lot22-g (« AVEC TEST NOMMÉ sous CI verte ») : inchangée.
Non vérifié : la matrice `K-GRANDEUR-UNIQUE` n'a pas été recoupée ligne à ligne ; l'affichage de l'écart dans
`frontend/.../production/BandeauProvenanceProduction.acal.test.jsx` (l.31, `acal-ecart-devis`) est sur FIXTURE.

## ACAL984 — NON : rouge d'abord non montré et « modules chiffrés » (devis) non lu par le test

Fini quand (plan l.1051) : golden portrait + paysage, les emprises planche / DXF / câblage = conception ; l'échelle
mesurée = l'échelle imprimée ; une surface comptée une fois (Then 5 : total des modules chiffrés = somme des surfaces, 218).

- Emprises + échelle : `test_cal171_planche.py::CroisementDesDocumentsTest::test_planche_dxf_et_cablage_ont_les_emprises_de_la_conception`
  l.580. Attendus calculés indépendamment (2,384 × 1,303, cos 30°), boîtes SVG via la barre d'échelle mesurée,
  `abs(1000/echelle - rang) <= 0.5`, calques DXF, `_plan_de_cablage`. PROD. MAIS sur `_layout_croise` (6 modules,
  portrait + paysage), pas sur le projet toit + champ.
- Une surface une fois : `test_acal_compte_surfaces_pose_partout.py::UneSurfaceNEstComptee1FoisTest::test_218_egal_42_plus_176_chaque_surface_une_fois`
  l.119 : `pans_du_document`, `_pans_poses`, `_pans_du_layout` = 218. **Ne lit pas le nombre de modules du devis**
  (« modules chiffrés »).
- Rouge d'abord : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-rouges.md` (commit dedf63d61) ne montre
  qu'une ImportError (`coins_du_module`) et le test 218 VERT sur l'ancien code. Réserve lot22-g « rouge d'abord non
  collé » : **NON levée** (aucun commit ultérieur `--grep=ACAL984`).
- Manque : une assertion sur la quantité de modules du devis = 218, et un rouge sur assertion.

## ACAL1010 — COCHABLE AVEC TEST NOMMÉ (sous CI verte du lot 24)

Fini quand (plan l.1385) : un écart sur kWc / production / économie entre design-context chiffrage,
`chiffrer_conception` et l'étude du devis fait échouer la CI en nommant la grandeur et les deux valeurs.

- `test_acal_verdict_unique.py::ChiffrageEgalDevis::test_chiffrage_egal_devis` l.632 : lead → relancer →
  `build_devis_auto` → calepinage lié ; GET design-context (API réelle) ; production lue sur le rendu `/proposal`
  (`production_imprimee_de_l_option` l.560, `economie_imprimee_du_devis`). PROD. Pur : `ChiffrageEgalDevisPur` l.579.
- Rouge : run 47655481828, vert : PR 1637 run 47663328195 shard 7 (selon `lot24/verdict-ACAL1010.md`, non relu en CI ici).
- Réserve C3b (omission même motif côté devis) : non-bloquante, inchangée. Réserve « non rejoué après le pli
  `lot23/economie-arrondi` (pricing `entier_annuel`, `etude_chiffrage.py`, `etude_schema.py`) » : **levée seulement si
  vert sur `backend-tests-shard` de la PR 1662**.

## ACAL1633 — COCHABLE AVEC TEST NOMMÉ (sous CI verte)

Fini quand (plan l.1722) : l'onglet Production Expert montre par mois GlobHor, GlobInc, T°, production, PR quand
servis ; une colonne non servie dit « — » une fois avec son motif.

- Colonnes et valeurs : `frontend/src/features/calepinage/production/PanneauProduction.test.jsx` test ACAL707 l.1377
  (6 en-têtes, valeurs).
- « — » une fois : même fichier l.1401 « ACAL1633 — un bloc entier absent : la colonne reste, dit « — » UNE fois avec
  son motif (jamais 12 fois) » : longueur 1, `/^—\s*non servi/`, rowspan 12 ; l.1420 « ACAL1633 — le motif servi par
  le serveur remplace le motif générique ». Composant réel rendu ; données = échantillon du contrat
  `calepinage_resultat` modifié (FIXTURE de contrat). Rougit si le « — » est répété ou le motif perdu.
- Job : `frontend-vitest-shard`. Réserves antérieures : R87 cochable, R77 « 2 passed » ; mise en page D4 hors clause.

## ACAL1670 — COCHABLE AVEC TEST NOMMÉ (sous CI verte) — réserve R83 levée dans le code

Fini quand (plan l.1759) : test deux années identiques ; chaque `*_kwh`, `heures*`, `profil_mensuel` = une année ;
une assertion par ligne de la matrice `T2/classes/K-ANNEE-MOYENNE.md`.

- `test_acal_annee_moyenne.py::GardeAnneeMoyenneTest` l.989 :
  `test_deux_annees_identiques_publient_les_nombres_d_une_annee` l.1003 (7 scénarios, dont production simulée via le
  vrai `simuler_calepinage` sur météo rejouée `_ClientRejoue`, PROD) ;
  `test_chaque_ligne_d_heures_est_publiee_et_ramenee_a_une_annee` l.1019 (`LIGNES_HEURES` l.979, une assertion par
  ligne) ; `test_la_production_p50_mensuelle_par_pan_est_celle_d_une_annee` l.1036 ;
  `test_le_profil_mensuel_de_la_consommation_est_compare` l.1050 ;
  `test_la_charge_a_venir_et_l_ecretage_sont_bien_compares` l.1055.
- Ajoutés par 5b1d03d6d (06/12), postérieur à la base du verdict lot22-g → réserve « P50 par pan et heures
  seulement collectivement » **levée**. Rouge : 4 échecs sur f2f2348ec (`preuves-rouges.md`).
- Écart à noter : les lignes « pas de la série dit » et « fonction qui exige l'heure » de la matrice ne sont ni
  `*_kwh` ni `heures*` (hors clause, à mon avis) ; les scénarios simulent les blocs, pas la colonne du rapport d'étude.
- Job : `backend-tests-shard`.

## ACAL1674 — COCHABLE AVEC TEST NOMMÉ (sous CI verte)

Fini quand (plan l.1760) : sans bandes, la diode est omise avec un motif, non comptée dans `etapes_a_compter`
(22/9 → 21/9) et quitte `a_renseigner.non_localisables`.

- `test_acal_pertes_servies.py::DiodesSansBandesNonComptees::test_aucune_chaine_a_bandes_diodes_omise_motivee_et_non_comptee`
  l.282 : vrais `appliquer_chaine`, `completude_de_la_chaine`, `a_renseigner.construire` ; motif non vide, perte None,
  absente de non_renseignees / non_localisables / lignes ; avec bandes `etapes_a_compter` et `etapes_comptees` +1.
  Jumeau `test_un_vrai_manque_de_diodes_reste_compte` l.299. PROD.
- Nuance : l'assertion est relative (+1), pas le littéral 22/9 → 21/9. lot22-g : même verdict, inchangé.
- Job : `backend-tests-shard`.

## ACAL1705 — NON : la carte « visible dans la coque » se prouve à l'écran (à rejouer)

Fini quand (plan l.1603, tâche BLOCKED « preuve en direct due ») : après un 201, la carte est visible dans la coque avec
son lien ; après rechargement « Devis lié : DEV-… » est un lien.

- Lien après rechargement : `frontend/src/features/calepinage/BoutonDevis.test.jsx` describe l.1082 « ACAL1705 — le
  devis lié se rouvre d'un clic, lu sur le calepinage » : l.1083 `href` = `/ventes/devis/${id}` ; l.1090 carte avec
  « Voir le devis » + « Revenir à la conception ». l.210 : carte amenée dans la vue (scrollIntoView MOCKÉ) et focus.
- La cible a changé : `?devis=<id>` → `/ventes/devis/<id>` (commits 7df26cced, 818a74173 ; D-ACAL-247
  `fiche_du_devis` ; route `frontend/src/router/index.jsx` l.685). La clause du plan cite encore l'ancienne forme :
  à amender, sans effet sur le fond.
- Morceau écran : « visible dans la coque » (boîte non nulle, sous le pli ou non). R93 l'avait vu (≈ 236 px), mais
  `CoqueAtelier.jsx` a changé depuis (85404c5a3 ACAL1422 tiroir, folds lot24) : **geste à rejouer** sur cal lié,
  1440 × 900 : « Générer le devis » → 201 → la carte « Devis DEV-… créé — Voir le devis » est dans la vue sans
  défilement ; F5 → « Devis lié : DEV-… » cliquable ouvre la fiche `/ventes/devis/<id>`.
- Job des tests : `frontend-vitest-shard`.

## ACAL1957 — NON : le texte du bandeau et le cas « devis sans panneau » ne sont pas prouvés par un test lu

Fini quand (plan l.1642) : après création d'un devis à 30 panneaux (cal 2046), le bandeau ne dit plus « Aucune ligne
de panneau… », la cible lit les panneaux du devis ; un devis réellement sans panneau garde l'avertissement.

- `frontend/src/features/calepinage/atelier/useAtelierBoot.test.js` describe l.525 « ACAL1957 — après generer-devis, le
  contexte relu porte la cible du devis » : `annoncerDevisGenere('2046')` ⇒ design-context relu, `cible.source
  'devis'` — le contexte `CTX` est une FIXTURE ; prouve le re-fetch, pas la cible calculée par le serveur.
  `BoutonDevis.test.jsx` l.1101 : un 201 est annoncé, un refus non.
- Non prouvé par test lu : le texte du bandeau (aucune assertion sur « Aucune ligne de panneau ») ; le cas « devis sans
  panneau garde l'avertissement » (le test serveur cité par le plan, `ventes/tests/test_pv16_cible_depuis_lignes.py`,
  n'a PAS été lu). Réserve lot12-b (source devis / facture / pose non distinguée) : non levée par ces tests.
- Geste : PA2.3 sur cal 2046 (ou un lead dont facture et pose diffèrent du devis) → générer le devis → lire le bandeau
  et la source de la cible ; puis un devis sans ligne panneau → l'avertissement reste.

## ACAL1961 — COCHABLE AVEC TEST NOMMÉ (sous CI verte)

Fini quand (plan l.1870) : une chaîne qui produit PLUS que PVGIS (hors tolérance) ne cite aucun poste ; Then +8 % /
tolérance 5 % ⇒ null ; −8 % ⇒ le plus gros poste.

- `test_calx195_validation.py::PerteSystemeTest::test_une_chaine_qui_produit_plus_que_pvgis_ne_cite_aucun_poste` l.503 :
  `v._poste_principal(CASCADE_SYSTEME, pertes, 8.0, tolerance=5.0)` is None. Jumeau
  `test_au_dela_de_la_tolerance_le_poste_principal_est_nomme` l.494 (−8 ⇒ 'thermique', −3 ⇒ None).
- Fonction de production appelée directement ; cascade FIXTURE. Rougit si le signe n'est plus testé. lot22-g idem.
- Job : `backend-tests-shard`.

## ACAL2058 — NON : le libellé anglais n'est ni celui proposé ni montré au fondateur

Fini quand (plan l.1989) : le rapport d'étude imprime « Production la première année » au lieu de « Production
simulée de la pose, le chiffre le plus réaliste (kWh/an) », chiffre inchangé ; FR et EN ; EN proposé « Production in
the first year », « libellé PROPOSÉ … non validé par le fondateur : à lui montrer à la preuve en direct ».

- FR + chiffre : `test_acal_ecart_devis.py::EcartDevisTest::test_rapport_etude_imprime_ecart` l.180 via
  `services/rapport/production.py::html_de_section` : « Production la première année » présent, ancien libellé
  absent, valeurs 13 000,0 / 12 600,0 / +3,2 % puis calepinage réel 10 340,0 / 15 606,0 / +50,9 %. PROD (HTML de la
  section, pas le PDF rendu).
- EN : le test exige « First-year production » (`libelles_document.py` l.292-294, commit bf5b809a0, D-ACAL-219) ≠
  « Production in the first year » du plan ; aucune validation fondateur trouvée.
- Morceau non cochable par test : montrer le libellé EN au fondateur (preuve en direct prescrite par la clause).
  Geste : imprimer le rapport d'étude EN d'un calepinage lié, lui faire lire le titre de la ligne.
- Job : `backend-tests-shard`.

## ACAL554 — COCHABLE AVEC TEST NOMMÉ (sous CI verte) — réserve R92a levée

Fini quand (plan l.1115, tâche BLOCKED « preuve due ACAL1031 ») : appliquer le pan A (550 Wc) à B et C les repave avec
ce module et l'annulation rend l'état d'avant.

- `apps/web/src/scripts/roofPro11/jeuReglages.test.ts` describe l.192, test l.195 : `moduleId` M550 copié,
  `roofType 'flat'` l.207 et `pitchDeg 0` l.208 désormais assertés (réserve R92a « roofType non asserté » levée).
- `zones.test.ts` l.1256 (ACAL1527 : annulation, roofType `['flat','pitched','pitched']` l.1283, module rendu),
  l.1321 « Appliquer puis Confirmer sur 2 pans, puis ↶ » (vrai `createZones`, clics, `voir` appelé, annulation),
  l.1377 (D2 : pan actif d'avant z2 et ses curseurs 12/250 rendus, pente 30). Appelant de production
  `zones.ts` l.1021-1025 (`pushWorkshopHistory` puis `appliquerReglagesAuxPans`). Commits 385dea0aa, 928c9c741.
- Limite : le test de clic (l.1321) part d'un pan source sans module (`[null,null,null]`) ; la copie du module est
  prouvée sur la fonction pure. R92a avait vu la copie du module à l'écran.
- Job : `web-build-test`.

## ACAL1707 — NON : « répartis sur les deux pans » contredit, pose calculée par le test, « ≈ N % » à l'écran

Fini quand (plan l.1605) : « 2 pans » sur un toit à 4 panneaux recommandés laisse 4 panneaux (≈ 65 %) et non 15
(≈ 246 %) ; Then : répartis sur les deux pans, carte « Couvrir la facture » correspondante, ligne « ≈ N % » d'avant
la découpe.

- `apps/web/src/scripts/roofPro11/zones.test.ts` describe l.2084 « ACAL1707 — « 2 pans » sur un toit à 4 panneaux pose
  et enregistre 4 panneaux » (l.2112 fixé, l.2121 auto) : vrais `decouperContour`, `heriterDuPanDecoupe` (appelé par
  `roof-tool-pro11.ts` l.1197), `serializeLayout`. MAIS la pose est calculée dans le test
  (`Math.min(actif.neededPanels, cellules.length)`), pas par l'optimiseur : un mutant « repaver au maximum » ne
  rougirait pas. Les 4 panneaux sont assertés sur `zones[0]` seul, contraire à « répartis sur les deux pans »
  (`tailleAuto.ts::heriterDuPanDecoupe` l.68-78 ne pose le besoin que sur pans[0]).
- Morceaux écran : carte « Couvrir la facture » et « ≈ N % » avant / après. Geste : toit à 4 panneaux recommandés →
  « 2 pans » → lire le nombre posé par pan, la carte et le pourcentage avant / après. Réserves lot12-c (tout sur un
  pan) et R3a (6 panneaux ≈ 77 %, % avant non vu) : non levées. Décision fondateur à prendre sur « répartis ».

---

## Non vérifié dans cette session
- Aucun test exécuté ; aucun résultat de CI de la PR 1662 lu (jobs nommés d'après `ci.yml` seulement).
- Non lus : `ventes/tests/test_pv16_cible_depuis_lignes.py` (1957), matrice `K-GRANDEUR-UNIQUE` (982), PDF rendus
  (2058 : section HTML seulement), écrans (aucune capture regardée).
- Les « rougit ? » sont des raisonnements, sauf les traces rouges citées (984, 1010, 1670).
