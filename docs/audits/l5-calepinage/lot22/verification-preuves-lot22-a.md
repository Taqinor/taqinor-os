# Vérification des preuves R36, R37, R38 (lot 22-a), 2026-12-05

Vérificateur indépendant, lecture seule. Traces lues :
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R36.md` ;
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R37.md` ;
- `preuves-R38.md`, lue par `git show origin/dev-lot19:docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R38.md` (absente de dev-lot22).

Pièces ouvertes par moi (`C:/dev/taqinor-pile-revue/tmp/preuves/`) :
- R36 : `712_a_carte.png`, `712_guide_electrique.png`, `710_positif_tableau_ouvert.png`, `694_s3_page13.png` ; `694_s3.txt`, `694_s4.txt`, `694_s5.txt` (passages lus) ; `res_s1/s2/s4/s5.json`, relus par script (étape `mismatch_ombrage`) ; `i2.mjs` ;
- R37 : en-tête des fichiers `834_517_apres_B_kwc10.pdf` et `834_515_apres.pdf` ;
- R38 : `979_01_postes_de_pertes.png`, `979_02_saisi.png`, `877_01_grandeurs.png`, `877_02_debit_hmt_pourquoi.png` ; `979.out`, `979b.out`, `979_pertes_518.json`, `979_pertes_519_saisi.json`, `698.out`, `698b.out`, `877.out`, `807.out`, `1171c.out`.

Code servi : `C:/dev/taqinor-pile-revue/code-555d628df` (ancêtre de HEAD). J'ai comparé chaque fichier cité au worktree avec `cmp` / `diff --strip-trailing-cr`. Fichiers identiques : `CarteChaineOmbragee.jsx`, `VerdictElectrique.jsx`, `LigneSurLaDuree.jsx`, `LigneValeursPubliees.jsx`, `BandeauProvenanceProduction.jsx`, `rapport/production.py`, `etapes/mismatch_ombrage.py`, `calepinage_pertes_cascade.json`, et les tests 168, 141 et 301. Fichiers qui diffèrent :
- `CarteChaineOmbragee.helpers.js` (90dc44672, lot 21 : filtre `ombresNonEquipes`) ;
- `EtapeElectrique.jsx` (lot 20, sans effet sur 712) ;
- `chaine_pertes.py` (2f373334a, optimisation hors fusion) ;
- `PanneauProduction.jsx` (hauteur du squelette).

Décision appliquée : D-ACAL-183. Aucun test lancé : pas de `node_modules` dans `frontend/` (vérifié) ; je n'ai lancé ni Docker, ni la pile, ni une base de test.

## Verdicts

| Tâche | Verdict | Preuve | Reste |
|---|---|---|---|
| ACAL711 | **COCHABLE SANS RÉSERVE** | R36, `res_s1/s2/s4/s5.json` relus par moi (détail ci-dessous). Je refais les chiffres à la main : linéaire 5,5 ; série 3 ; dérivation 5 ; 9,091 / 16,667 / 45,455 / 50 / 36,364, tous concordants. | Mutants et exemple de contrat : ce sont des tests, pas des clauses du Then (voir le détail) |
| ACAL694 | **COCHABLE SANS RÉSERVE** | R36, `694_s3_page13.png` ouvert : années 9 à 25, garantie 90,0 à l'année 10 et 84,9 à l'année 25, tiret ailleurs, note « L'année est un rang, pas un millésime. » ; `694_s4.txt` : horizon 20 ; `694_s5.txt` l. 565-568 : le motif remplace la table | Mutant « facteur à la place de p50 » : `test_calx301_section_production.py::TablePluriannuelleTest::test_lignes_imprimees_telles_que_servies` (l. 258-268, affirme `p50_kwh` ET `facteur` dans des `<td>`) |
| ACAL712 | **COCHABLE AVEC TEST NOMMÉ** | R36 + `712_a_carte.png` ouvert : une carte « Chaîne 1 touchée par l'ombre (pan Zone 1) », la phrase, l'hypothèse, les 3 parades sans %, et « Modifier une chaîne » ; aucune carte pour Zone 2 ; étape omise ⇒ 0 `acal712-*` | Parenthèse « section Verdict de l'étape guidée » : tranchée, ce n'est PAS un défaut (voir le détail). Portée par `frontend/src/features/calepinage/electrique/VerdictElectrique.test.jsx::'rien sans chaîne touchée, sans cascade, ou en guidé'` (l. 600-616) |
| ACAL710 | **NON COCHABLE (défaut)** | Toutes les clauses vues sauf une : `710_positif_tableau_ouvert.png` ouvert, « garantie fabricant : 85 % » et colonne Garantie de l'année 25 à « 85 % », alors que la fiche, l'API et le PDF 694 portent 84,9 | Corriger `LigneSurLaDuree.jsx` l. 44 et l. 68 (`formatNumber(…, { decimals: 0 })`), ajouter un cas 84,9 au test, puis rejouer le geste positif et lire « 84,9 % » |
| ACAL593 | **DÉJÀ COCHÉE** | `PLAN_AUDIT_CALEPINAGE.md` l. 1145 `[x]`, journal l. 1985 (critique lot21-f) | rien |
| ACAL834 | **NON COCHABLE** | Les « PDF » de R37 sont le JSON du 409 (en-tête lu : « Aucun résultat de moteur enregistré… ») | Geste de R37 l. 95 : POST `pompage/` avec `kwc` 10 sur 517, simulation, `rapport-etude.pdf`, puis lire les 12 m³ PVGIS et la source d'irradiation |
| ACAL979 | **NON COCHABLE** | « Réglage société : Fresnel, b0 = 0,05 » (`979_01` ouvert, `979_pertes_518.json`) ; « Réglage société : aucun » (`979b.out`) ; aucune ligne sur un poste sans clé (Niveau d'irradiance, `979_01`) | « Un poste SAISI garde son texte » n'est PAS montré : `979_pertes_519_saisi.json` a `pertes: []` et `postes: []`, et `979_02_saisi.png` ne montre que le total, pas le poste saisi |
| ACAL698 | **NON COCHABLE** | `698.out` : ligne avec compte et libellés ; bouton 44 px ; `<details>` fermé avant, ouvert après | « Aucun réglage publié ⇒ ligne ABSENTE » non joué, et rejouable. Le « défaut 13 contre 16 » de R38 est **faux** (voir le détail) |
| ACAL1171 | **NON COCHABLE** | Seule la branche `info` (niveau 14) est vue (`1171c.out`) | Le « fini quand » entier (« à régler » + « Relancer la simulation », puis « ok ») n'est pas vu ; il exige une pile qui sert le niveau 15 |
| ACAL807 | **NON COCHABLE** | Groupe « Le niveau d'eau » (`807.out` : champs à 44 px, 12 pastilles) ; motif « Bilan du réservoir non calculé : production non calculée » | Carte chiffrée et 3 alertes non jouées : pas de pompe à courbe |
| ACAL877 | **NON COCHABLE** | « ? » vus sur 6 `dt` (`807.out` `dt` : HMT, débit, pompe, variateur, autonomie, source d'irradiation) ; texte du débit à la HMT (`877_02` ouvert) | « ? » des m³ mensuels et de la couverture non vus. Ils sont dans l'en-tête de la table des volumes (`PompagePanel.jsx` l. 241-242), qui n'est rendue qu'avec des volumes : même geste que 807 |

## ACAL711 : COCHABLE SANS RÉSERVE

Vu dans `res_s1.json` (seuil 0,6, deux pans) :
- chaînes `Zone 1` et `Zone 2` ;
- chaîne 1 : `bornes.basse` {derivation, 9,091, 16,667}, `bornes.haute` {courant_serie, 45,455, 50}, `ecart_bornes_pct` 36,364, `modules_ombres` [{area-2#6, 0,5}], `module_le_plus_ombre` identique ;
- chaîne 2 : écart 0, `modules_ombres` [] ;
- `pans` [Zone 1, Zone 2], `bornes` null, `ecart_bornes_pct` null, `bornes_motif` « bornes agrégées non publiées : plusieurs pans ».

Autres cas, vus aussi :
- `res_s2.json` (seuil 0,4) : `modules_ombres` [], perte basse 8,333 ;
- `res_s4.json` (un seul pan) : `pan` présent, `bornes` chiffrées, ni `pans` ni motif ;
- `res_s5.json` : étape sans `entree`.

Tests lus (D-ACAL-183 n'est pas requise : ce ne sont pas des clauses du Then) :
- `backend/django_core/apps/calepinage/tests/test_calx168_mismatch_ombrage.py::BornesParChaine::test_bornes_de_la_chaine_et_modules_ombres` (l. 436-460) : valeurs recalculées dans le test à partir de `nominal`, plus le littéral (20, 40, 33,333, 50). Le mutant « perte rapportée à `lineaire` » échoue.
- `::BornesParChaine::test_deux_pans_les_deux_chaines_survivent` (l. 462-483) : le mutant « recopie le premier pan » échoue.
- `test_calx141_contrat_cascade.py::OmbrageChainesTest` (l. 410-428) : la variante `exemple_ombrage_chaines`.

## ACAL712 : la question « section Verdict du mode guidé absente » (tranchée par le code)

**Ce n'est pas un défaut : le texte de la tâche est contradictoire.**
- La tâche impose « visible en mode expert (`useModeExpert()`) ».
- `CarteChaineOmbragee.jsx::CarteChaineOmbragee` fait `if (!expert || chaines.length === 0) return null`.
- En guidé, l'étape « Le raccordement » (`EtapeElectrique.jsx`) range la section « Verdict » (`SECTIONS_ELECTRIQUES`, l. 38) sous l'accordéon replié « Réglages avancés » (l. 348-357). C'est pourquoi le mot « Verdict » n'est pas à l'écran (`712_guide_electrique.png` ouvert : l'accordéon est sous le pli). Une fois ouvert, il monte `VerdictElectrique`, qui monte la carte… et la carte rend `null`, parce que le mode n'est pas expert.
- En expert, `parcoursGuide.js::ecranCoque` rend `null` (l. 197) : l'étape guidée n'est pas montée, c'est l'onglet `verdict-electrique` qui l'est.
- La carte ne peut donc jamais apparaître dans « la section Verdict de l'étape guidée ». Elle y est montée (exigence d'Emplacement tenue) et masquée par la décision expert de la même tâche. Le test cité l'affirme (l. 612-615 : `localStorage.removeItem(CLE_EXPERT)` ⇒ `acal712-cartes` absent).

Écart de code après la preuve en direct : 90dc44672 (lot 21) ajoute le filtre `ombresNonEquipes` à `chainesTouchees` et `phraseChaine`. Ce code n'est pas servi par la pile.
- Le cas prouvé n'a pas d'optimiseur, donc il est inchangé.
- Le nouveau cas est porté par `VerdictElectrique.test.jsx::'lot 21 — modules ombrés déjà équipés, ou aucun module ombré servi : aucune carte'` (l. 584-598).
- Sur le code servi, le cas de `res_s2` (bornes 8,3 % à 50 %, `modules_ombres` []) rendrait une carte sans module nommé. R36 ne l'a pas capturé, et le lot 21 corrige précisément ce cas.

## ACAL710 : le défaut

- `frontend/src/features/calepinage/production/LigneSurLaDuree.jsx` l. 44 : `(garantie fabricant : ${formatNumber(garantieFinale, { decimals: 0 })} %)`.
- Même fichier, l. 68 : la colonne Garantie, avec le même arrondi.

La tâche exige « la garantie servie ». Le serveur sert 84,9 (R36 `res_s3`) et le PDF imprime 84,9 (vu sur `694_s3_page13.png`), mais l'écran dit 85 %. C'est le même chiffre de fiche, faux à l'écran et en désaccord avec le PDF. Écran interne, aucun client concerné.

Le test `PanneauProduction.test.jsx::'N lu dans la dernière année (2, 20, 25), garantie seulement à 10 ou 25 ans'` (l. 1328-1345) ne sert que 80 et 90 : il passe sur l'arrondi.

Toutes les autres clauses sont vues (R36 et ma capture) :
- « Dans 25 ans », « Sur 25 ans » replié, garantie aux seules années 10 et 25 ;
- N = 20 sans garantie ;
- motif d'omission, niveau expert.

## ACAL698 : le décompte de R38

`698b.out` compte 16 lignes marquées « valeur publiée », contre 13 dans la ligne. **Ce n'est pas un défaut.** `LigneValeursPubliees.helpers.js::reglagesPublies` exclut volontairement `electrique_societe.*` : c'est ACAL1632, commit b669376a5 (« la note ne compte plus les réglages électriques de la société »). Les 3 lignes `electrique_societe.*` de `698b.out` font exactement l'écart.

Le JSON brut et les clés brutes du tableau viennent de `ReglagesUtilises` (ACAL405/442), pas de cette tâche. La ligne d'ACAL698, elle, imprime des libellés (`698.out`).

Geste qui reste :
1. Ouvrir en expert l'onglet Production d'un calepinage simulé dont aucune `simulation.reglages_utilises[*].reference` ne commence par « Profil de départ — ». Le repérer par `GET resultat/` sur les calepinages simulés existants.
2. Constater l'absence de `acal698-ligne`.

S'il n'existe aucun tel résultat sur la pile, l'obtenir exige de réécrire environ 13 réglages société (D-ACAL-182, avec sauvegarde et restauration), puis de simuler. Test existant, lu : `PanneauProduction.test.jsx::'aucun réglage publié (ou mode guidé) : la ligne est absente, jamais « 0 réglage »'` (l. 976-988).

## Gestes pour les tâches non cochables

1. **ACAL979.** Sur un calepinage sans postes :
   1. saisir un pourcentage et une source sur « Incidence (IAM) », puis enregistrer ;
   2. relire `GET pertes/` : `postes` doit être non vide ;
   3. capturer le poste IAM : aucune ligne « Réglage société ».

   Il est recommandé, dans la même passe (D-ACAL-182, sauvegarde et restauration), de régler `modele_iam` = ashrae et de lire « Réglage société : ASHRAE, b0 = 0,05 », le littéral du « fini quand ».
2. **ACAL710.** Corriger l'arrondi de la garantie (défaut ci-dessus), puis rejouer le cas positif de R36 et lire « 84,9 % » sur la ligne et sur l'année 25.
3. **ACAL807 et ACAL877** (un seul geste) :
   1. sauvegarder le produit pompe du catalogue, puis lui écrire une courbe chiffrée (D-ACAL-182) ;
   2. onglet Pompage, réservoir 30 m³, besoin, niveaux été et hiver : lire « Jours où l'eau manque », « Jours où le réservoir est plein », « Besoin couvert » et les 12 barres ;
   3. forcer un calage trop haut, un tubage trop étroit et un plafond de forage pour voir les 3 alertes sous leur champ ;
   4. lire le « ? » de m³ (PVGIS) et celui de Couverture ;
   5. restaurer la pompe.
4. **ACAL1171.** Ce geste est impossible sur la pile actuelle (un nouveau devis y est au niveau 14) :
   1. faire servir à la pile un code de niveau 15 (migration 0165, cf. `docs/audits/l5-calepinage/lot20/essai-a-blanc-niveau-15.md`) ;
   2. lier un devis brouillon de niveau 15, simuler, modifier la pose sans resimuler : lire « à régler » et « Relancer la simulation » dans Prêt à envoyer ;
   3. resimuler : lire « ok ».
5. **ACAL834.** Le geste de R37, l. 95.

## Non couvert

- Aucun test exécuté : pas de `node_modules` frontend ; backend non lancé (aucune base de test). Les tests nommés sont lus, pas exécutés.
- Captures non ouvertes : `710_omis_ecran.png`, `710_guide_resultats.png`, `712_a_apres_clic.png`, `712_omise_verdict.png`, `694_s5_page12.png`, les captures 593 et 834 de R37, `698_01/02`, `807_*.png`, `1171_*.png`. Je me suis fié aux `.txt` et `.out` correspondants.
- Le numéro de module `area-2#6`, servi pour la 3ᵉ valeur d'accès (`i2.mjs`), n'est pas vérifié contre la numérotation stable (`production.py::cle_de_module`, `numeros`).
- L'écart d'en-tête « 6 / 30 panneaux » signalé par R38 (1171) n'est pas vérifié.

## Remarques en option (hors verdict)

- **694** : l'en-tête de la table n'est pas répété en haut de la page 13 (`694_s3_page13.png`).
- **710** : le « % » passe seul à la ligne (pas d'espace insécable), sur `710_positif_tableau_ouvert.png`.
- **979** : le résumé « Fresnel, b0 = 0,05 » imprime b0, coefficient du modèle ASHRAE, à côté de Fresnel. Le lecteur peut croire b0 utilisé. Je ne l'ai pas vérifié dans `services/pertes.py`.
- **R38** : `877.out` a lu la mauvaise zone (bandeau de chargement) pour tous les textes ; seule la capture `877_02` est probante.
