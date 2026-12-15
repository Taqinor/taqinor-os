# Listes à blanc — ACAL2061, ACAL2059, ACAL2065 (pile de revue l5t, 15/12/2026)

Pile : conteneur `l5t-django`, base `l5t` (copie anonymisée, 631 devis, 1 société), code servi
`C:/dev/taqinor-pile-revue/code-b41ddcea3`. Migrations ventes appliquées : 0163, 0164, 0165 (rien au-delà).
Aucune écriture, aucun conteneur arrêté ni redémarré. CONFIDENTIEL : seulement des nombres.

## 0. Les commandes prévues par les tâches N'EXISTENT PAS
- `acal_dryrun_inclinaison_20` (ACAL2061), `acal_dryrun_pdf_lot10` (ACAL2059), `acal_dryrun_niveau_15_seul` (ACAL2065) :
  absentes du code servi (`docker exec l5t-django ls apps/ventes/management/commands/` : seules `acal_dryrun_capacite`,
  `_compte_layout`, `_kit_recree`, `_ligne_par_modele`, `_orientation`, `_planche_divergente`, `acal_etudes_perimees_dry_run`,
  `dryrun_acal102`, `regles_calcul_ecarts_dryrun`) et de TOUTE réf git (`git log --all -- <chemin>.py` : 0 commit pour chacune).
- Seule commande voisine : `regles_calcul_ecarts_dryrun --niveau 15`. Garde lu : `transaction.set_rollback(True)`
  (l.86 dans `ecarts_du_devis`, l.156 dans `Command._niveau`). NON jouée : elle RECALCULE l'étude
  (`rafraichir_etude_horaire_devis(devis, force=True)`, l.79), ce qu'ACAL2065 exclut (« niveau seul, sans recalcul »).
- Donc : lecture par `manage.py shell` dans une transaction `SET TRANSACTION READ ONLY` (contrôle imprimé :
  `transaction_read_only = on`), suivie de `transaction.set_rollback(True)`. Toute écriture SQL aurait levé une erreur.
  Effet de bord possible non exclu : le cache Redis des séries publiques (PVGIS) lu/écrit par le moteur de rendu (pas la base).

Commandes jouées (scripts dans le bloc-notes de session, non versionnés) :
1. `docker exec -i l5t-django python manage.py shell < comptes.py` (comptages, lecture seule)
2. `docker exec -i l5t-django python manage.py shell < rendus.py` (double rendu en mémoire `build_quote_data(devis, {'pdf_mode':'full'})`,
   figures `regles_calcul_ecarts_dryrun.FIGURES` + `totaux_all.ttc`, devis NON signés hors brouillon ; 173 devis, 217 s)

## 1. ACAL2061 — coupure n° 11 (20° au lieu de 30°)
Variante « pliée » : `mock.patch.object(regles_calcul, 'inclinaison_20_ouverte', lambda d: True)` (lu par
`angle_suppose_du_devis`, seul chemin : aucun autre appelant hors tests, grep sur `apps` et `core`).
- Coupure fermée (angle supposé 30°) : 173 non signés (accepté 7, envoyé 56, expiré 105, refusé 5) + 4 signés (accepté), intouchés.
- Rendu comparé des 173 non signés : 172 identiques, **0 change**, 1 rendu impossible (ValueError, au rendu de base, statut expiré).
- **Liste VIDE** (sur les figures client comparées ; 1 devis non évalué).

## 2. ACAL2059 — marque `regles_pdf_historique_lot10` (migration 0164)
Lecture : `Devis.objects.filter(etude_params__regles_pdf_historique_lot10=True)`.
- Marqués : 180. **Signés électroniquement : 4** (accepté, résidentiel) — à laisser intouchés.
- Marqués NON signés : 176 — accepté 8 ; envoyé 63 (résidentiel 58, C&I commercial 2, industriel 1, agricole 1, sans mode 1) ;
  expiré 103 (résidentiel 95, agricole 2, commercial 1, sans mode 5) ; refusé 2 (agricole 1, résidentiel 1).
- Lecteurs de la marque (`quote_engine/ci/onepage.py::pdf_historique_lot10`) : rendu une-page (`legacy_onepage.py:149`,
  mode choisi à la génération, non rangé sur le devis) et page 1 agricole (`agricole/pages.py:547`). Agricoles non signés marqués : 4.
- « Dont le PDF change » NON établi : exige un rendu PDF double (la commande prévue), non fait ici.
- **Liste NON VIDE (176 candidats non signés ; sous-ensemble réel inconnu, au plus 176, au moins 0)**.

## 3. ACAL2065 — montée au niveau 15 (niveau seul)
- Sous le niveau 15 : 173 non signés + 7 signés (accepté, niveau 14 — intouchés). Déjà au 15 ou plus : 451.
  Aucun non signé au niveau 14 (0165 les a montés).
- Non signés par niveau : 1 → 92 (accepté 3, envoyé 14, expiré 70, refusé 5) ; 2 → 24 (accepté 3, expiré 21) ;
  3 → 7 (expiré) ; 7 → 1 (accepté) ; 9 → 8 (envoyé 1, expiré 7) ; 10 → 4 (envoyé) ; 11 → 5 (envoyé) ; 12 → 32 (envoyé).
- **Liste NON VIDE (173 changeraient de niveau).**
- Chiffre (`regles_calcul = 15` posé EN MÉMOIRE, sans recalcul d'étude) : **115 changent**, 57 identiques, 1 rendu impossible
  (ValueError). Changent par niveau : 1 → 81/92, 2 → 21/24, 3 → 2/7, 7 → 0/1, 9 → 2/8, 10 → 0/4, 11 → 1/5, 12 → 8/32.
  Par statut : accepté 6, envoyé 23, expiré 81, refusé 5. Figures qui bougent (nb de devis) : savings_method 81,
  cashflow_avec 79, roi_a 47, eco_s_monthly 30, eco_a_monthly 30, eco_a_ann 19, avec_bullets 15, sans_bullets 15,
  cashflow_sans 9, prod_kwh 1.
- CONTRADICTION avec l'hypothèse de la tâche (« la montée du niveau seul ne change aucune page… écarts d'arrondi ≤ 0,04 % »,
  `niveau15-deux-controles.md` §6) : sur cette copie, la montée du niveau seul change des figures client pour 115 devis
  (méthode d'économie, ROI, flux). À instruire avant l'étape 2.

## Non couvert
- Les trois commandes prévues (à construire par les lanes) ; rendu PDF double pour ACAL2059 ; les 2 devis en ValueError ;
  les figures pompage rangées (`FIGURES_POMPAGE`) pour ACAL2061 et ACAL2065 ; les écarts en pourcentage (non imprimés : confidentiel).
