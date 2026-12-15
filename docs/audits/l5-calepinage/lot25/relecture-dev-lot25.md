# Relecture du lot 25 réuni — `origin/lot25/pli-2`

Tête relue : `f2863682be` (comparée à `origin/main`). La suite `f2863682be..a0f1f50eef`
(correctif S8, tests refusés) est en cours de relecture ; ce verdict sera confirmé dessus.
Non exécuté ici : tests Django à base (pas de Postgres), Playwright / WebKit, PDF et DXF réels.

## Ce qui est fermé (revérifié, mutant exécuté quand c'était possible)

- Champ au sol tracé avant le lot (S1) : 0 coin hors contour, planche et DXF, tous les cas.
- S2, S4, S5, S6, S7, S9, S10 : corrigés. flake8 lancé comme la CI : rc 0.
  `check_services_appeles.py` : rc 0. Les 4 tests ACAL2085 perdus à une fusion sont revenus (23 tests).
- S3 (PDF « profil de la facture ») : corrigé, sans inversion, mutant rouge.
- Garde de la liste des devis (ni péremption ni calcul en file sur la liste) : corrigée.
- Règle du compteur (ci-compteur) : une seule définition, deux cas rejoués, mutant 2 rouges.
- Écrans E1, E2, E5 à E11, E13 : corrigés. Réponse en retard écartée (22dc2fd07a) : mutant rouge.
- Suites : `node --test` 4598 tests, 0 rouge. vitest complet frontend (13 154 tests) et
  apps/web (10 869) sur a46b07d6b2 : aucun rouge né du code ; 3 instables sous charge,
  1 rouge d'environnement. eslint : 0. `npm run check` apps/web : 0.
  141 tests Python sans base : 0 échec.

## Bloquants réels restants

1. **Consigne au concepteur imprimée sur le PDF client (44bb65d60d).** Une conception figée avant
   le lot, champ tracé non plein sud, sans marqueur de repère : la planche du PDF client
   (`artefacts_rendu._planche_calepinage` → `svg_de_planche`, `interne=False`) imprime
   « …recalculez-le pour que les tables suivent le tracé. ». Sonde : présent à 90° et 270°,
   absent à 180° et avec marqueur. Aucune décision ne le couvre.
2. **Infobulle fausse (bc568df37a, ACAL2021).** `IdentityRail.jsx` l.731-735 compare le libellé au
   mot exact : pour « conçus · devis accepté », l'infobulle dit « Puissance devisée… (pas encore
   accepté) ». Mineur, mais texte affiché faux.
3. **S8, `rapport/preuve.py::html_de_section`** imprime encore « …ne sont pas projetées » sur
   f2863682be. Correctif ca221c93d7 replié en a0f1f50eef : en cours de vérification.

## À acter par l'orchestrateur (D-ACAL-242), non bloquant s'il l'assume

- Golden `ci_commercial_deux_options.json` (`lignes[14].variante` : "" → "sans", ea15001cb6, lane).
- `scripts/exceptions_permanentes.yml` : 2 entrées ajoutées (7a54110870).
- Déjà assumés : `calepinageApi.golden.json`, `repereTables` et `signe` aux `contract_samples`.

## À savoir, non bloquant

- Câblage (33b912f108) : le schéma électrique du PDF d'un devis déjà envoyé peut changer de section
  (un tronçon passe de 2,5 à 4,0 mm² à F = 0,5). Conforme à D-ACAL-181 (les corrections touchent
  aussi les envoyés) ; aucun prix écrit. Lu dans le code, non joué de bout en bout.
- Le correctif du câblage dans `resultat_calepinage` n'a pas de test qui le garde (mutant vert).
- Tâches non cochées, donc pas des défauts du lot : ACAL1808 (consignes « cliquez » au doigt,
  `mapDraw.ts` l.836, 887, 1260-1315, 1711, 1760), ACAL1634 côté PDF, ACAL1813 et ACAL1982
  (preuves WebKit au téléphone jamais jouées). Ne pas les cocher dans ce lot.
- Résidu déjà sur main : `electrique.py::options_de_la_conception` met encore un calcul en file
  sur la liste quand l'onduleur n'est pas désigné.
- Montée au niveau 15 : sortie du lot 25 (lot 26). Aucun `--appliquer` dans pli-2.

A REPRENDRE:
- Retirer du PDF client la consigne « recalculez-le… » (planche d'une conception figée).
- Corriger l'infobulle de la pastille de puissance pour un devis accepté.
- S8 : confirmer le correctif de `preuve.py` sur a0f1f50eef (vérification en cours).
