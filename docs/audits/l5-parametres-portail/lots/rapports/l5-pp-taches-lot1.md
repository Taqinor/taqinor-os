# Rapport : `l5-pp/taches-lot1` (Tâches, lot 1 « Confiance », 1re partie)

Base `0bf8ae9939` (main). Dix tâches faites sur les 37 lignes du lot, aucune bloquée. Aucune migration, aucune PR, plan non coché.

| Tâche | SHA | Test (vu rouge avant le correctif) |
|---|---|---|
| ATCH64 (sécurité, modèle le plus fort) | `a1fd283d1c` | `test_jetons…test_jeton_emis_avant_le_changement_de_mot_de_passe_refuse` : rouge `200 != 404 : flux` |
| ATCH2 | `c40ef80b6f` | `test_api_taches…test_rejeu_avec_la_meme_cle_rend_la_reponse_gardee` : rouge `(200, 409) != (200, 200)` |
| ATCH9 | `cefd8ae0fd` | « un conflit survit au rechargement de la page » |
| ATCH3 | `934cb67e87` | « un 503 répété sur t12 ne renvoie ni ne marque t11 déjà appliquée » |
| ATCH1 | `2adc67dd8e` | « un geste refusé reste dit avec son motif et s'abandonne » |
| ATCH5 | `e997b015be` | « Tout effacer vide aussi la file et la journée gardées sur cet appareil » |
| ATCH4 | `888b2128fd` | « deux reports hors ligne de la même tâche : le dernier gagne sans conflit » |
| ATCH6 | `2f059abe34` | « une op faite en société 1 ne part jamais sous la société 2 » + file mélangée au retour |
| ATCH7 | `b822e8fe78` | « la société 2 ne lit jamais la journée gardée en société 1 » |
| ATCH8 | `34a339f58b` | « au montage, une op d'un autre compte retirée est dite » |

`5a7f88af85` corrige trois défauts de ATCH3, 1 et 5 vus à la relecture (ops toutes refusées jamais retentées, code « conflit_version » à l'écran, garde `check_frontend_errors` rouge). Le mutant de chaque tâche a été vu rouge ; pas de mutant pour ce commit.

## Sorties finales (tête `34a339f58b`)
- `manage.py test apps.taches --exclude-tag=pdf --exclude-tag=slow` : `Ran 1905 tests … OK` (base d'essai SANS migrations).
- `vitest run` (features/taches, pages/taches, tachesApi, providers) : `53 passed`, `1370 passed` ; eslint OK ; `check_forme_code` OK.
- `ci_guards.py backend-lint-fast` : sortie 0. `stage-names` : sortie 1, deux tests d'outillage rouges, rouges aussi ici sur `main` : `test_feuille_neuve_jugee_par_les_tests_de_logique_pure` et `test_message_suit_le_journal_du_serveur` (pwsh absent).

## Écarts au plan
- ATCH64 : le flux refusé répond 404, pas 401 : c'est déjà sa réponse à un jeton inconnu. Rien touché côté `authentication`.
- ATCH2 : la clé est rangée par compte ET par tâche (l'empreinte ne lit pas l'adresse). Sept tests d'écran réalignés : tout report porte maintenant une clé.
- ATCH9 avant ATCH5 (ordre du tri ; le plan dit l'inverse). ATCH4 : mise en file puis retrait, pour ne jamais perdre un report.
- ATCH5 vide l'appareil pour toutes les sociétés du compte, comme le plan le demande (D-ATCH-2).

## Non vérifié
Aucune preuve en direct (pile locale, navigateur, téléphone) ; rendu des lignes « Non envoyée » non regardé ni comparé à une maquette ; CI non lancée.

## Limites connues et vu hors du lot (pas touché)
- File où tout est refusé et serveur en panne : « autre société » peut devenir « Serveur indisponible » ; le geste est gardé.
- Montage et retour du réseau au même instant : le toast d'ATCH8 peut paraître deux fois. Deux onglets peuvent s'écraser la liste des conflits.
- `recover_owner` change le mot de passe sans poser `password_changed_at` : les anciens liens Tâches y survivent.
- `views/projets.py` : clés d'idempotence sans l'identifiant du projet. `docs/taches/reference/textes.md` (~l. 241) cite l'ancienne clé `taches:projets`.

## Suite et questions
Reste 27 lignes, à commencer par ATCH12, ATCH16, ATCH17, ATCH18, ATCH61, ATCH65 puis 66 puis 67 ; ATCH62 attend ATCH60 (Ventes). Aucune question pour le fondateur.
