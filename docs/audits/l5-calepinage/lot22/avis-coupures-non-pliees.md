# Lot 22 — avis sur les branches du lot 21 non pliées (coupures #4 et #7, simulation-vitesse-2)

Critique en lecture seule, 05/12/2026. Base : `origin/dev-lot22` = `1c9535775`. Aucun fichier produit modifié,
aucun worktree créé ni touché (le worktree de la lane goldens n'a été que LU par `git -C … diff/status`).
Pas de Docker, pas de base : les tests Django n'ont PAS été lancés. Les assertions de prédicat des tests ont été
rejouées hors Django par un script (fichiers `regles_calcul.py` extraits de chaque branche par `git show`,
`ZoneInfo` remplacé par un fuseau fixe UTC+1 faute de `tzdata` sur le poste) :
`C:\Users\kasri\AppData\Local\Temp\claude\s\966809459046\scratchpad\harness\rejouer.py`.

## 0. Les branches réellement présentes

| Branche | Où | Tête | Commits au-dessus de dev-lot22 |
|---|---|---|---|
| `lot21/coupures-restantes` | origin | `36b02ce00` | `fa5ba74c4` (#4), `36b02ce00` (#7) |
| `lot21/coupures-goldens` | **locale seulement** (`git fetch` : `couldn't find remote ref`) | `4ccda274f` | les deux ci-dessus + `4ccda274f` (« A1 : RETRAIT_COUPURES_LOT21_LE ») |
| `lot21/simulation-vitesse-2` | origin | `8fd8e8aaa` | `e718b70d4`, `8fd8e8aaa` |

`coupures-goldens` CONTIENT `coupures-restantes` : plier la première plie la seconde.
Malgré son nom, `coupures-goldens` ne touche AUCUN golden.

État de la lane goldens (jamais de rapport) : **laissée en plan**. Dernier commit `4ccda274f` (22:15 UTC), dont
le message dit lui-même « Valeur PROVISOIRE (08/12/2026 00:00 Casablanca), à caler sur la mise en service réelle du
lot 21 avant fusion ». Son worktree `agent-a054b610c0d5aab38` porte en plus des modifications NON COMMITÉES sur
9 fichiers (`git -C … diff --stat` : `pvgis_profils.py`, `pvgis_reference_20.py`, `inclinaison_etudes.py`,
`inclinaison_residentielle.py`, `regles_calcul.py`, `etude.py`, `etude_horaire.py`, `test_pv73_pvgis_cache.py`,
`test_regles_calcul_nouveaux_rendus.py` ; 65+/34-) : le retrait de la coupure #11 `COUPURE_INCLINAISON_20`
(`inclinaison_20_ouverte` → `_ouvert_hors_signature_anterieure(…, RETRAIT_COUPURES_LOT21_LE)`). Ce retrait-là
change un CHIFFRE vu par le client (inclinaison supposée 30° → 20° pour un devis envoyé avant le 04/12 non signé
électroniquement : production et économies recalculées) ; il n'est ni commité, ni testé, ni revu, et le golden
d'origine est annoncé « à recapturer en CI » par l'inventaire (§ « Non retirées », #11). Hors de cet avis.

## 1. Ce que change chaque branche ; pliage

Commandes : `git diff origin/dev-lot22...origin/<b> --stat`, `git merge-tree --write-tree origin/dev-lot22 <b>`.

- `coupures-restantes` : 7 fichiers, 112+/52-. Code : `regles_calcul::schema_electrique_ouvert` et
  `regles_calcul::schema_ats_srm_ouvert` passent de `_ouvert_aux_nouveaux_rendus` à
  `_ouvert_hors_signature_anterieure` (mêmes arguments). Le reste est commentaire/docstring
  (`electrical_service.py`, `artefacts_rendu.py`, `core/electrique/schema_blocs_svg.py`, `schema_electrique.py`)
  et tests (`test_l_choix_avec_sld.py`, `test_regles_calcul_rendu_origine.py`). merge-tree : arbre
  `59caacaa4…`, aucun conflit.
- `coupures-goldens` : 7 fichiers, 148+/59-. En plus : `RETRAIT_COUPURES_LOT21_LE = datetime(2026, 12, 8, 0, 0,
  Africa/Casablanca)` ; `_signe_electroniquement_avant_retrait(devis, retrait=RETRAIT_COUPURES_LE)` et
  `_ouvert_hors_signature_anterieure(…, retrait=RETRAIT_COUPURES_LE)` prennent l'instant en paramètre ; #4 et #7
  passent `RETRAIT_COUPURES_LOT21_LE`. Les 9 coupures du lot 20 gardent `RETRAIT_COUPURES_LE` (défaut).
  Un test ajouté : `SchemaElectriqueNouveauxRendusTests::test_lot21_retrait_du_schema_a_son_propre_instant`.
  merge-tree : arbre `2ce0b54a8…`, aucun conflit.
- `simulation-vitesse-2` : voir § 6.

Lecteurs (twins) : `git grep` sur la branche — `schema_electrique_ouvert` n'est lu que par
`regles_calcul::drapeaux_schema_electrique` (lu par `artefacts_rendu::ajouter_artefacts_rendu` et
`regles_calcul::drapeaux_nouveaux_rendus`) ; `schema_ats_srm_ouvert` n'est lu que par
`electrical_service::_options_de_dessin` (page client via `diagram_views` → `schema_electrique_du_devis`, annexe
PDF, fiche ERP, tous par `_document_de_l_option`) et `electrical_service::_rendre_schema_de_l_annexe`. Front :
aucune règle de coupure (seul `apps/web/src/lib/schemaElectrique.ts:346` garde la traduction « Compteur ONEE »,
toujours servie pour un devis signé avant). **Aucun appelant oublié.**

## 2. Justesse du retrait

Rejeu des assertions (`python -I …\harness\rejouer.py <dossier>`) :

```
===== base (dev-lot22)
ROUGE #4 envoye veille non signe ouvert: obtenu=False attendu=True
ROUGE #7 envoye veille non signe ouvert: obtenu=False attendu=True
info: #4 envoye 26/11 signe le 07/12 (apres RETRAIT_COUPURES_LE) -> ouvert = False
===== restantes
ok    #4/#7 (8 assertions de la branche)
info: #4 envoye 26/11 signe le 07/12 (apres RETRAIT_COUPURES_LE) -> ouvert = True
===== goldens
ok    #4/#7 (8 assertions)
ROUGE A1 schema_electrique_ouvert signe entre les deux instants -> ferme: obtenu=True attendu=False
ROUGE A1 schema_electrique_ouvert signe 1 s avant LOT21 -> ferme: obtenu=True attendu=False
ok    A1 schema_ats_srm_ouvert (3 assertions)
ok    A1bis schema_electrique_ouvert envoye 26/11 signe entre -> ferme
```

- Signés électroniquement intouchés : oui pour un devis signé AVANT l'instant de retrait passé (assertion
  « envoyé veille signé → fermé » verte sur les deux branches).
- **Constat B1 (bloquant, `coupures-restantes`)** — la consigne « constante de date à part, jamais
  `RETRAIT_COUPURES_LE` » n'est PAS tenue : `regles_calcul::schema_electrique_ouvert` et `::schema_ats_srm_ouvert`
  appellent `_ouvert_hors_signature_anterieure` sans instant, donc `RETRAIT_COUPURES_LE` (06/12 00:00, retrait du
  lot 20). Conséquence prouvée par la ligne `info` : un devis envoyé le 26/11 et signé électroniquement le 07/12
  (encore sous l'ancien code du schéma, le lot 21 n'étant pas en service) est fermé sur la base et OUVERT sur la
  branche → après déploiement, l'annexe PV46 et le schéma de la page client de ce devis signé changent (schéma
  électrique ajouté, ATS, « Compteur SRM », schéma en blocs). Viole D-ACAL-194 « signés électroniquement
  intouchés ». Corrigé par le commit `4ccda274f` de `coupures-goldens`.
- **Constat B2 (bloquant, `coupures-goldens`)** — `regles_calcul::RETRAIT_COUPURES_LOT21_LE` vaut une date
  PROVISOIRE (08/12/2026 00:00) que le commit lui-même demande de « caler sur la mise en service réelle du lot 21
  avant fusion ». Trop tard : un devis signé entre le 08/12 et la mise en service change après signature ; trop
  tôt : un devis signé après la mise en service mais avant le 08/12 garde l'ancien schéma alors que son client a
  signé le neuf. Doit être l'instant réel de mise en service, décidé par le fondateur.
- Chiffre vu par un client qui bouge : **aucun montant, aucun prix, aucune production**. `_options_de_dessin` ne
  rend que `{"avec_ats": True, "titre_reseau": "Compteur SRM"}` (dessin). Ce qui bouge pour un devis envoyé
  avant le 27/11 (#4) ou le 02/12 (#7) et NON signé électroniquement (accepté à la main compris) : l'annexe
  technique du PDF gagne le schéma électrique (calibres et sections issus de la conception rangée, une page par
  option quand les deux conceptions sont rangées) ; le schéma de la page client et de la fiche ERP gagne l'ATS
  (option avec batterie), « Compteur ONEE » devient « Compteur SRM », l'annexe passe au schéma en blocs. Sens :
  ajout/remplacement de dessin, conforme à la décision.

## 3. Goldens, budgets, listes d'exceptions

- Aucune des deux branches ne modifie un golden, un budget, une liste d'exceptions ou un contract_sample
  (`--stat` : 7 fichiers `.py`, aucun `.json`). Rien de généré sous Windows.
- Goldens raisonnés inchangés (NON exécutés, pas de base) :
  - `golden/moteur/build_quote_data/` (`test_moteur_golden_build_quote_data`, instant figé 2026-10-01, fixture
    `accepte_signe` sans `DevisSignature` → ouverte par le retrait) : `accepte_signe__include_annexe_technique` a
    le même sha256 que `accepte_signe__defaut` (`c9a0c32d…`), et ses `cles` ne contiennent ni `sld_svg`, ni
    `electrical_design`, ni `schema_electrique_annexe` → les fixtures n'ont pas de conception électrique, le
    chemin d'annexe (`_design is not None`) n'est jamais pris.
  - `golden/regles_calcul_origine.json` : pour `accepte_signe`, `variante_signee`, `residentiel_deux_options`,
    `reseau_batterie`, le hachage `__include_annexe_technique` == `__defaut` (même script python) → même
    conclusion. Le risque noté par l'inventaire (lignes #4 et #7) ne se réalise pas.
- Consigne « goldens à vérifier sous Linux » : rien à recapturer d'après ce raisonnement ; une exécution CI de ces
  deux tests reste la seule preuve (non faite ici).

## 4. Les tests prouvent-ils le retrait ?

- `coupures-restantes` : oui pour le retrait. Les 4 assertions « envoyé/accepté avant, non signé → ouvert » sont
  ROUGES sur dev-lot22 et vertes sur la branche (rejeu ci-dessus) ; « signé avant → fermé » vert des deux côtés.
  Les tests de `test_l_choix_avec_sld.py` (`SchemaAtsEtCompteurSrmTest`, `AnnexeSchemaEnBlocsTest`) et
  `AnnexeParOptionTests` couvrent page, annexe, annexes par option (non exécutés : SimpleTestCase sous Django).
  Aucun test ne fixe l'instant de retrait des coupures #4/#7 (d'où B1 invisible).
- **Constat B3 (bloquant, `coupures-goldens`)** —
  `test_regles_calcul_rendu_origine::SchemaElectriqueNouveauxRendusTests::test_lot21_retrait_du_schema_a_son_propre_instant`
  est ROUGE sur sa propre branche pour le sous-cas `schema_electrique_ouvert` : la doublure est envoyée le 01/12,
  APRÈS la coupure #4 (27/11), donc `_ouvert_aux_nouveaux_rendus` l'ouvre quelle que soit la signature
  (`obtenu=True attendu=False`, deux assertions). Le code est juste (A1bis : envoyé le 26/11, signé entre les deux
  instants → fermé, vert) ; c'est le test qui est faux. Correction : une date d'envoi antérieure aux DEUX coupures
  (≤ 26/11) dans `signe_le`, ou une doublure par prédicat.
- Tests non affaiblis : les anciens cas « envoyé avant → fermé » sont devenus « envoyé avant ET signé → fermé » et
  le cas non signé est AJOUTÉ en ouvert (pas supprimé) ; conforme à la décision.

## 5. Verdicts

- `lot21/coupures-restantes` : **À ABANDONNER au profit de `lot21/coupures-goldens`** (qui la contient). Pliée
  seule, elle viole la décision (B1).
- `lot21/coupures-goldens` : **PLIABLE APRÈS CORRECTIONS** :
  1. `regles_calcul::RETRAIT_COUPURES_LOT21_LE` : remplacer la valeur provisoire par l'instant réel de mise en
     service du lot 21 (décision fondateur), et retirer « #11 inclinaison 20° » de son commentaire tant que #11
     n'est pas commité sur la branche.
  2. `test_regles_calcul_rendu_origine::test_lot21_retrait_du_schema_a_son_propre_instant` : envoi ≤ 26/11 pour
     le sous-cas `schema_electrique_ouvert` (aujourd'hui rouge).
  3. Pousser la branche (elle n'existe pas sur origin) et faire passer en CI Linux, au minimum,
     `test_regles_calcul_rendu_origine`, `test_l_choix_avec_sld`, `test_moteur_golden_build_quote_data`,
     `test_regles_calcul_nouveaux_rendus`.
  Ne PAS plier les modifications non commitées (#11) du worktree de la lane : travail en plan, non revu.

## 6. `lot21/simulation-vitesse-2` — écart confirmé

Confirmé. Le seul gain mesuré est en APPELS de fonction (message de `8fd8e8aaa` : « 8 787 878 -> 8 087 619 … (-8 %) »),
aucune durée, et l'égalité 10 ans y porte « 1 écart ». Le préfixe passe par
`simulation_modules::_JOUER_LE_PREFIXE = chaine_pertes.appliquer_chaine`, lié à l'import, que le
`mock.patch.object(chaine_pertes, 'appliquer_chaine', …)` de `test_calx389_budget_simulation::mesurer` ne voit
pas : le préfixe sort du compte de passages, volontairement (commentaire de la branche : « il reste hors du compte
de passages de CALX389 »).

## Non vérifié

- Aucun test Django exécuté (ni rouge/vert réel, ni goldens en CI) ; seulement le rejeu hors Django des prédicats.
- Le rendu réel des PDF/pages après retrait (dessin) n'a pas été regardé.
- La date de mise en service du lot 20 (`RETRAIT_COUPURES_LE`) n'a pas été contrôlée.

## Optionnel (hors constats)

- `regles_calcul::_signe_electroniquement_avant_retrait` et `::_ouvert_hors_signature_anterieure` : les docstrings
  citent encore seulement `RETRAIT_COUPURES_LE`.
- `apps/web/src/lib/schemaElectrique.ts:346` : commentaire « un devis envoyé avant le 02/12/2026 sert toujours
  « Compteur ONEE » » à préciser (signé électroniquement avant le retrait).
- `docs/audits/l5-calepinage/lot20/inventaire-coupures.md` : § « État après ce lot » non mis à jour pour #4 et #7.
