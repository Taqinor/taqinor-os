# Relecture du lot 25 réuni — verdict final

Tête jugée : `d93a29e34b` (`origin/lot25/pli-2` = `origin/dev-lot25`), comparée à `origin/main`.
Non exécuté ici, donc non prouvé : tests Django à base (pas de Postgres), Playwright / WebKit,
rendu réel d'un PDF ou d'un DXF. Les suites complètes vitest datent de a46b07d6b2 ; depuis, seuls
les fichiers touchés ont été rejoués.

## Fermé et revérifié sur cette tête ou ses ancêtres directs

- Consigne « recalculez-le… » : n'est plus écrite que sur la pièce de l'atelier (`interne=True`,
  `views/sorties.py`). Mutant (condition `interne` retirée) : 9 rouges sur 37. Lu et exécuté sur d93a29e34b.
- Infobulle de la pastille de puissance : un devis accepté lit « Puissance conçue… ». Mutant : 1 rouge.
- S8, section preuve du rapport : même phrase que le tableau pluriannuel, motif actuel, motif
  rangé avant le lot et ancien motif « OMIS » compris. Mutant : 1 rouge sur 14.
- Consigne au doigt (`chooseFromList`) : « indiquez les coins de votre toit ».
- Champ au sol tracé avant le lot : 0 coin hors contour (planche et DXF). S2 à S7, S9, S10 fermés.
- Règle du compteur, garde de la liste des devis, réponse en retard écartée : fermés, mutants rouges.
- Écrans E1, E2, E5 à E13 : fermés.
- Tests ajoutés pour les 13 verdicts refusés : 8 réparés (6 avec mutant rouge, 2 à la lecture),
  2 partiels (ACAL993 clause 3 sans test ; ACAL1237 ne rend aucun PDF), 3 sans test
  (ACAL508, 1639, 1641), dont aucune n'est cochée. Retrait des deux tests ACAL1227 : fondé (D-CIQ-28).
- Rejeux : `node --test` 4598 tests, 0 rouge ; vitest des fichiers touchés 850/850 (frontend)
  et 256/256 (apps/web) ; eslint 0 ; flake8 à 120 colonnes : rien ; 1348 tests Python sans base,
  0 rouge du code ; `check_services_appeles.py` rc 0.

## Bloquant réel restant (un seul, mineur)

**Test affaibli par dd54d6f0ef** —
`ventes/tests/test_acal_dryrun_inclinaison_20.py::test_ecriture_avalee_comptee_rendu_incomplet`.
- Entrée : la liste à blanc d'un devis envoyé dont une écriture est avalée au rendu.
- Attendu : le test garde le correctif cdc891d216 (`acal_dryrun_commun.Bilan.imprimer` liste
  `changent + incomplets` : un rendu incomplet figure dans la LISTE).
- Vu : l'assertion « devis … : rendu incomplet » est retirée, avec le commentaire « jamais dans la
  LISTE des changements », faux d'après le code. Sonde sans base : la LISTE imprime bien la ligne.
  Mutant (`+ incomplets` retiré) : l'ancienne assertion tomberait, la nouvelle reste vraie.
  Plus aucun test ne garde ce correctif. Test à base : non joué de bout en bout ici.
- Le code produit est juste ; seul le test est à reprendre. Cet outil sert la montée au
  niveau 15 : la reprise peut partir avec elle au lot 26 si l'orchestrateur le décide.

## Assumé par l'orchestrateur (D-ACAL-242) — pas des bloquants

`calepinageApi.golden.json` ; `repereTables` et `signe` aux `contract_samples` ;
`lignes[14].variante` de `ci_commercial_deux_options.json` ; une entrée de `exceptions_permanentes.yml`.

## À savoir, non bloquant

- Câblage (33b912f108) : le schéma électrique du PDF d'un devis déjà envoyé peut changer de
  section. Conforme à D-ACAL-181 ; aucun prix écrit. Lu, non joué de bout en bout.
- Le correctif du câblage dans `resultat_calepinage` n'a aucun test qui le garde (mutant vert).
- Non cochées, parties au lot 26 : ACAL1813, ACAL1982 (téléphone, WebKit), ACAL1808 (autres
  « cliquez » de `mapDraw.ts` : l.836, 887, 1260 à 1315).
- Déjà sur main : `electrique.py::options_de_la_conception` met encore un calcul en file sur la liste.
- `cloud/ci-compteur` a rebougé (33062f7dd4) et n'est plus repliée : sa suite n'est pas dans ce verdict.

A REPRENDRE:
- Rendre au test `test_ecriture_avalee_comptee_rendu_incomplet` l'assertion qui garde la présence
  d'un rendu incomplet dans la LISTE (ou acter son report au lot 26 avec la montée au niveau 15).
- Hors ce point, le lot réuni est prêt sur ce qui a pu être exécuté ici.

Arbitrage de l'orchestrateur (15/12/2026) : le point sur `test_ecriture_avalee_comptee_rendu_incomplet` est reporté au lot 26, avec la commande de montée au niveau 15 (ACAL2065), qui réécrit ces listes ; cette commande à blanc n'écrit rien et aucun écran ni document ne la lit. Le reste du verdict vaut PRÊTE.
