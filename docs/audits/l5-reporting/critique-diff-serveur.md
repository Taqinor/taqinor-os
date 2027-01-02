# Critique du diff serveur — L5 Reporting (lots 1 et 2)

Diff lu : `git diff origin/main...HEAD -- backend/` (29 fichiers), tête `2abd48ed`, base `6376250d`.
Lecture seule ; la suite de tests n'a pas été jouée. Les preuves ci-dessous viennent du code lu, des
gardes CI statiques et de petits scripts sans base.
Chemins relatifs à `backend/django_core/apps/reporting/` sauf mention contraire.

**Bilan : 3 BLOQUANTS, 1 CORRECTION.** Lot 1 (droits, chiffres) : aucun défaut trouvé.

## BLOQUANTS

### B1 — 500 sur l'export filtré par période : field service et SLA SAV (régression)
- Où : `reports_field.py:265` (`field_service_report`) et `sav_sla.py:276` (`sav_sla_insight`) ;
  l'erreur est levée dans `export_fichier.py::nom_periode`.
- Scénario : `GET reporting/reports/field/?export=xlsx&from=2026-12-01&to=2026-12-31` (idem
  `insights/sav-sla/`) → 500 au lieu du fichier. `from` seul ou `to` seul échoue aussi.
- Preuve : `query_params.date_param` rend une CHAÎNE (`'2026-12-01'`). Passée telle quelle en `debut`/`fin`
  à `export_xlsx`, elle donne `AttributeError: 'str' object has no attribute 'isoformat'` (exécuté).
  Avant le diff, ces vues n'utilisaient les bornes que dans `.filter()`.
- Portée réelle : les deux paramètres sont publiés, mais aucun écran actuel ne les envoie avec l'export
  (`SavSlaReportPage.jsx:49` exporte sans période). L'échec touche l'API, et l'écran dès qu'il aura un filtre.
- Aucun test ne le voit : `tests_reports_field.py:207` et `tests_sav_sla.py:161` exportent sans `from`/`to`.
- Les autres appelants (`reports.py`, `insights.py`, `technicien_scorecard.py`) passent bien des `date`.

### B2 — La garde CI `check_exports_bornes` passe au rouge
- Où : `scripts/check_exports_bornes.py:35` (`DECLENCHEURS`) et ses exceptions datées ; cause : les appels
  remplacés par `export_xlsx` / `reponse_xlsx` / `octets_xlsx`.
- Preuve : `python3 scripts/check_exports_bornes.py` → code 1, 10 « exception morte » (`archive`,
  `balance_export`, `insights`, `rapport_abonnements`, `rapport_builder`, `reports`, `reports_field`,
  `sav_sla`, `scheduled_reports`, `technicien_scorecard`). Même commande sur la base : code 0.
  `scripts.tests.test_check_exports_bornes::test_depot_vert` échoue aussi (`1 != 0`).
- Effet : le job `backend-lint-fast` échouera. La CI en cours porte sur `4158ac32`, avant le lot 2 : elle ne
  l'a pas encore montré.
- Attention au remède : supprimer seulement les 10 exceptions rendrait la garde verte mais aveugle, car elle
  ne connaît pas les nouveaux constructeurs. Il faut les ajouter à `DECLENCHEURS`.

### B3 — Formule active dans les en-têtes d'un tableau croisé exporté (défaut antérieur, repris)
- Où : `export_fichier.py:117` (`_remplir`) : `value=titre`, sans `_valeur`, alors que le corps est neutralisé.
- Scénario : un lead se nomme `=HYPERLINK("http://evil","voir")` ; un rapport sur `crm_leads` croise avec
  `columns=['nom']` (ou `ville`). `_lignes_pivot` fait de cette donnée un en-tête.
- Preuve (`build_pivot` → `_lignes_pivot` → `octets_xlsx`, relu par openpyxl) : la cellule d'en-tête est de
  type `f` (formule active) ; la même valeur dans le corps ressort en texte, préfixée d'une apostrophe.
- Chemins : téléchargement `.xlsx` du rapport, pièce jointe d'abonnement, lien public. Le CSV de
  `rapport_builder` n'est pas touché (`EcrivainCsvNeutralise`).
- Ce n'est PAS une régression : `apps/records/xlsx.py` fait pareil. Classé bloquant selon la définition
  donnée (injection de formule) ; à corriger dans le nouveau fichier, et dans son jumeau.

## CORRECTION

### C1 — « Export limité à N lignes » affiché alors que rien n'est coupé
- Où : `export_fichier.py:82` (`plafond_atteint`, `nombre >= limite`), lu par `rapport_builder.py:277`,
  `rapport_abonnements.py:246` et `scheduled_reports.py:286`.
- Scénario : une requête avec `limit: 10` dont la société a exactement 10 lignes → le fichier complet se
  termine par « Export limité à 10 lignes ». Idem à 1000 lignes exactes sans limite posée.
- Preuve : `plafond_atteint({'limit': 10}, 10)` → `10` ; avec 9 lignes → `None` (exécuté). `run_query` coupe
  à `[:lim]` sans dire s'il restait une ligne : il faut en lire une de plus pour le savoir.

## Vérifié, sans défaut
- Société : chaque requête ajoutée ou modifiée garde son filtre `company` ; rien n'est lu du corps.
- Classeur : propriétaire, administrateur (classeur sans propriétaire) et partage « édition » conservés ;
  pas de verrouillage de l'administrateur ni des comptes hérités sur les nouvelles gardes de module.
- Calendrier, ICS, cloche, intégrité, pivot SAV : gardes cohérentes avec celles des listes sources.
- `?bucket=x` → 400, `all` ou absent → tout. Filtre identique à celui de `BalanceAgeePage.jsx`.
- Tests modifiés : relus contre le code, aucune contradiction ni assertion affaiblie trouvée.
- `lint-imports` : 22 contrats tenus, 0 rompu. `flake8` : 0 erreur.
- Gardes CI : `backend-lint-fast`, 57 sur 59 vertes (les 2 rouges = B2). `stage-names`, 4 rouges dues au
  poste : 2 par clone superficiel (vertes une fois ce contrôle contourné), 2 rouges aussi sur la base.

## Non couvert
- Aucun test Django ni appel HTTP réel : le 500 de B1 est prouvé sur les fonctions, pas par une requête.
- Le lot front, fusionné pendant la critique (`61f53ac8`), n'est pas jugé ; `backend/` et `scripts/` sont
  inchangés depuis `2abd48ed`, les constats tiennent donc sur la tête actuelle.

## OPTIONNEL
- `views.py:279` : l'export du tableau de bord garde un nom fixe et n'a pas d'en-tête de filtres. Ses chiffres
  ne dépendent pas de `from`/`to`, donc rien de faux, mais la date du relevé manque.
- `balance_export.py` : la date d'arrêté est la date UTC (même base que `jours_retard`). Quand le Maroc est à
  UTC+1, entre 0 h et 1 h, elle a un jour de retard et les tests comparés à `date.today()` échoueraient.
- `balance_export.py` : plus de 5000 factures ouvertes → 413, alors que le résumé seul passait avant.
- `classeur.py` : un partage « édition » peut aussi changer `partage` (visibilité société).

## Suites données (01/01/2027, orchestrateur)
- B1 corrigé : `export_fichier.py` accepte une période en texte ISO (test `tests_reports::TestExportsFideles::test_periode_recue_en_texte_et_entete_neutralise`).
- B2 corrigé : `scripts/check_exports_bornes.py` — `octets_xlsx` (sans plafond) ajouté aux déclencheurs ; les 7 exceptions des exports passés par `reponse_xlsx` (plafonnés à la source, réponse 413 au-delà du seuil) retirées ; la garde et ses 12 tests passent en local.
- B3 corrigé dans le reporting : les titres de colonnes sont neutralisés (même test). `apps/records/xlsx.py` (hors périmètre) garde le défaut : à écrire dans le plan de son propriétaire.
- C1 laissé : sans lire une ligne de plus que le plafond, on ne peut pas savoir si quelque chose a été coupé ; un avertissement de trop vaut mieux qu'une coupure muette.
- Effet à connaître : un export du reporting de plus de 5 000 lignes répond maintenant « Export trop volumineux … filtrez la période » au lieu de tout charger en mémoire.

---

# Critique des lots 3 à 6 (relecteur neuf, lecture et sondes exécutées, tête `c75cada5`)

| # | Gravité | Constat | Suite |
|---|---|---|---|
| 1 | bloquant | Un compte sans droit Reporting (écran : 403) recevait le rapport de ventes par e-mail | corrigé, `test_ventes_sans_le_module_reporting` |
| 2 | bloquant | Envoi arrêté après le premier destinataire : les autres ne recevaient rien, sans trace (un mois perdu en mensuel) | corrigé, `test_envoi_interrompu_repris_sans_doublon` (quotidien, mensuel) |
| 3 | bloquant | Abonnement arrêté puis rejoué : double e-mail | corrigé, même nom de test côté abonnements |
| 4 | correction | « Chantiers en retard » annonçait la date de pose ; le serveur juge la FIN de pose | libellés corrigés |
| 5 | correction | « Temps affecté » : chaque intervention compte une journée entière | définition corrigée |
| 6 | correction | Quote-to-Cash : fin choisie seule donnait un début après la fin ; « Tout » montrait 12 mois | corrigé, testé ; « 12 derniers mois » |
| 7 | correction | `/rapports` : une réponse tardive remplaçait les chiffres de la nouvelle période | corrigé, testé |
| 8 | correction | « CA signé » de l'attribution est en TTC sans le dire | « CA signé TTC » |

Question laissée au fondateur : D23 (droit de voir sans droit d'exporter). 
## Contre-vérification (agent neuf, 01/01/2027)
1, 3, 4, 5, 7, 8 : ok. 6 : ko sur l'écran réel (la date de début par défaut était figée à la saisie de la fin). 2 : partiel
(envoi mensuel ou abonnement arrêté puis repris une autre heure ou le lendemain). Nouveau : double envoi quand la même
adresse est écrite en deux casses ; propriétaire sans droit Reporting, adresse extérieure servie. TOUT est corrigé avec
tests : `test_envoi_interrompu_repris_sans_doublon` (dont reprise le lendemain), `test_envoi_interrompu_repris_a_l_heure_suivante`,
`test_meme_adresse_en_deux_casses_un_seul_envoi`, `test_liste_modifiee_apres_l_envoi_attend_le_suivant`,
`test_proprietaire_sans_le_module_reporting`, « une fin saisie depuis la vue par défaut ». Ces dernières corrections n'ont pas
été relues par un troisième agent ; un vrai arrêt de Celery n'a pas été joué.
