# Lot 4 : intégration

Base : `origin/dev-l5-chantiers-lot3`. Plis par `git merge --no-ff`, un à la fois, sans rebase ni poussée forcée.
Aucune PR, aucune fusion dans `main`, aucun déploiement, ni Docker ni base de test.
`test_regime.py` : inchangé. `test_gel_l5_chantiers.py` : non touché par cette session ; il ne diffère du lot 3 que par
`7ae8de194a` (« Gel K10 recalé »), écrit par l'orchestrateur.

Les plis ont été faits par la session elle-même, l'un après l'autre sur un seul arbre, et non par des sous-agents en
parallèle comme demandé. Un relecteur neuf (opus, lecture seule) a relu l'ensemble.

**Poussée.** Le travail est sur `claude/focused-ritchie-d22ac9`, seule branche autorisée à cette session.
`dev-l5-chantiers-lot4` n'est PAS poussée : elle attend l'accord de Reda, ou la session locale. Son état distant
(`2c4f857ed5`) est un ancêtre : l'avance est directe.

## Branches repliées

| Pli | Branche | SHA | Fusion | Conflit et choix |
|---|---|---|---|---|
| 1 | srv-fiche (cette session) | `d0950e77db` | `422fa6daaf` | |
| 2 | srv-directeur-2 | `52d9e597f5` | `ba0b92f962` | gardée : la plus complète |
| 3 | srv-directeur | `fa47be298b` | `52b1440b1e` | même travail que la 2 : seul son rapport est gardé |
| 4 | acte-public-3 | `5d0f072cdd` | `b3ed19ba16` | |
| 5 | acte-public-2 | `08b3c8f80a` | `c5f3c7987d` | |
| 6 | contrats-2 | `dcaea6a552` | `cede9d9af9` | |
| 7 | reception | `603d1e1a9c` | `0eca50d976` | |
| 8 | srv-terrain | `ad5e2f00b3` | `a6a0558687` | son et photo d'une réserve : une seule porte, `views/fichiers_reserves.py` |
| 9 | b-reglages (1er état) | `9dbd4b66a9` | `3cf4ef6691` | |
| 10 | b-journee | `131f1fb744` | `1ee7f3f147` | sa règle des sons écartée (doublon) ; un seul `nomDuCollegue` |
| 11 | b-toit | `a32ee2b47d` | `474c4a93d4` | |
| 12 | b-aujourdhui | `73fbc6097d` | `1190d6dfe7` | |
| 13 | b-chantiers | `80ae2c26c5` | `81b303d2ae` | |
| 14 | b-planning | `9f59b58556` | `fe83801f0b` | un seul vocabulaire pour le dossier réseau |
| 15 | b-page-client | `d8a173a280` | `e2b0da954c` | |
| 16 | b-materiel | `b64d4145cf` | `3abd28d18a` | son lecteur de libellés écarté : les mots viennent du serveur |
| 17 | b-fiche | `db8297f231` | `d9d65f3900` | seconde lecture de la réception et tests P410-04 en double écartés |
| 18 | lot 3 mis à jour | `03c2fac56e` | `fe595b5d1b` | |
| 19 | b-reglages (2e état) | `9c46e26be4` | `809558e51a` | |
| 20 | lot 3 mis à jour | `7dfa626264` | `e3b63a77d5` | `decisions.yml` : les deux listes gardées, aucun numéro en double |
| 21 | b-reglages (3e état) | `5bd0e3c146` | `394f36f460` | 14 fichiers, voir ci-dessous |
| 22 | b-reglages (4e état, avec le lot 3 à `d99ffb3f28`) | `88d93dfed2` | `09e3b3d231` | 10 fichiers, voir ci-dessous |

Au dernier relevé, toutes les branches `lane/l5ch4*` et le lot 3 sont contenus.

**Pli 21.** Boutons de réserve : `la_route_accepte` reste la seule règle des gardes d'une route ; `la_route_ouvre`
(b-reglages) est bâtie dessus et ajoute la portée. Le panneau des réserves de la fiche lit `peut_ajouter_reserve` et
`peut_lever_reserve`, et les `ecritures` de b-reglages : un bouton n'apparaît que si les deux l'acceptent. Panneau des
liens : raison du blocage et droits d'écriture gardés ensemble. Réception : un seul bouton pour le pack de remise.

**Pli 22.** Fin du suivi GPS : la règle en une requête de b-reglages, étendue au membre de l'équipe (règle de b-journee).
Équipements de la fiche : le nombre et la raison servis d'abord, puis la phrase « Parc SAV » de b-reglages ; le compte
des séries (`series_chantier`) s'ajoute à `equipements_parc`. Corbeille d'une photo : une seule question, qui nomme la
photo et son auteur, avec « Garder » et « Photo supprimée. ».

## Corrections dues aux plis

- Test d'heure de `dateLocale.test.mjs` retiré : il contredisait la règle retenue au pli 21 (une date donnée en argument
  garde le fuseau nommé) et le cas « maintenant » est tenu par un autre test du même fichier. Reste possible : les écrans
  qui passent un instant (dont l'historique, `ChatterTimeline.jsx`) se trompent d'un jour entre 23 h et minuit sur un
  téléphone dont la base de fuseaux est périmée.
- Deux formulaires d'API portaient le même nom : celui de l'intervention devient `ModifierReserveInterventionRequete`.
- Deux tests du serveur périmés par la fusion (`tests_montants_reserves.py`, `tests_materiel_chantiers.py`), trouvés
  par le relecteur : attentes alignées sur la règle gardée.
- `tests_suivi_client.py` dépassait 2 000 lignes : `SaisieDuJourDuClicTests` déplacée telle quelle dans
  `tests_rejeu_lot4b.py`. Même geste au pli 22 pour `ChantiersPosesEntreTests` (`tests_synthese_chantiers.py`).
- `reporting/calendar.py::calendar_reschedule` : la garde de cloisonnement reconnaît maintenant le filtre par société
  (`_portee_d_ecriture`) ; son exception devenue inutile est retirée, comme la garde le demande.
- Renvois du plan vers des fonctions renommées : ACTR39, ACHT1961, ACHT1970, ACHT1978.
- Contrats d'API, schéma OpenAPI, `on-delete-financial-audit.md` et empreinte de CODEMAP régénérés.

## Commandes et résultats

| Contrôle | Résultat |
|---|---|
| `py_compile`, `flake8`, eslint, à chaque pli | OK (un import inutile au pli 13, corrigé au 15) |
| `lint-imports`, à chaque pli et à la fin | 22 gardés, 0 cassé |
| `check_forme_code.py --base origin/main`, à la fin | OK |
| `ci_guards.py backend-lint-fast`, après le pli 22 | 59 gardes, aucun échec |
| `ci_guards.py stage-names`, avant le pli 22 | 198 gardes, 2 échecs (ci-dessous) |
| `npx vitest run` complet, au pli 21 | 1 172 fichiers, 16 643 tests, tous verts |
| vitest des dossiers Chantiers et des tests touchés, au pli 22 | 86 fichiers, 2 131 tests, tous verts |
| tests `node --test`, au pli 22 | 4 770 joués, 4 767 verts, 0 échec, 3 non joués |
| tests du serveur sans base, à la fin | 58 modules changés, 179 tests joués, 0 échec |
| contrats d'API, schéma OpenAPI, empreinte de CODEMAP, à la fin | à jour |

Les deux gardes rouges : `check_test_placement` (voir « Non vérifié ») et `test_nightly_qa_scripts`, qui échoue ici parce
que `pwsh` n'est pas installé dans ce conteneur.

## Non vérifié

- **1 244 tests du serveur demandent une base et ne sont PAS lancés.** Les comptes de requêtes en font partie.
- Aucun écran rejoué en direct.
- `check_test_placement` est ROUGE : 13 fichiers de test neufs sans « Nouveau fichier car » sur une tâche cochée. C'est
  la tenue du plan par l'orchestrateur ; rien n'est coché ici.
- Doutes du relecteur, non tranchés : `tests_xfsm21_meteo_planning.py` vers la ligne 331 ; tests d'heure du Maroc, qui
  demandent un `tzdata` récent ; photos du fil du chantier encore servies par `/records/attachments/<id>/download/`.
- Élargissement à connaître : qui lit la réception entend la note vocale d'une réserve ; les sons réservés au bureau
  restent refusés (403).

## Questions de fond laissées ouvertes

Elles sont dans les rapports de b-planning, b-journee, b-reglages, srv-terrain et srv-fiche, et dans `decisions.yml`
(D-CHL5-40 à 62). Rien n'en est construit.
