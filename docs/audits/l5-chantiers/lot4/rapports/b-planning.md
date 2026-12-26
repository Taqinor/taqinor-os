# Lot 4 : « Planning », de PROCHE vers FIDÈLE

Branche `lane/l5ch4b-planning`, tirée de `dev-l5-chantiers-lot3` (137d610aa7), après fusion de `l5ch4-ecrans-proches` (a99e4fdb02) puis de `l5ch4-reponses-2412` (ef8ad6827d). Aucune PR, aucun déploiement.

**Rien n'a été vu à l'écran réel.** Les mesures viennent d'une page statique à 1440 x 900, rendue avec les échantillons des contrats. Le verdict FIDÈLE reste à rendre par un relecteur sur la pile.

Conflit de fusion : `tests_montants_reserves.py`, les deux côtés gardés, compilé ; ces tests n'ont pas été exécutés.

## Sort de chaque écart du verdict 12

| Point | Sort | Commit |
|---|---|---|
| T12-PLA-1, hauteurs | Fusion, puis bande météo ramenée de 44 à 36 px plus son filet : une ligne, texte court, phrase entière à l'infobulle et aux lecteurs d'écran | 44843aea25, ca5c3b51e3, a83e484854 |
| T12-PLA-2, titre « À placer » | Déjà corrigé par la fusion | 45765d80d6 |
| T12-PLA-3, « par le bureau » | Déjà corrigé par la fusion | eb441222a4 |
| Météo de la ville sans position | Déjà faite par la fusion ; signalée ici par un astérisque, légendé « * météo de la ville » | c16a206b17, ca5c3b51e3, a83e484854 |
| Changer de semaine sans signe | « Lecture du 28 décembre… », grille estompée, second clic ignoré | 8f51393629 |
| F1, cartes sous le pli | Trois cartes entières au lieu de deux, le bord de la quatrième visible ; les suivantes en défilant | ccfdb6632f |
| Date serrée contre « Indisponibilité », cinquième équipe coupée | Bouton moins large ; la grille dépasse de 1 px au lieu de 16 | e433715710 |
| F3, « Passer outre » se contredit | Le Directeur ne lit plus « Choisissez une autre date » avant l'effet de son geste ; les autres comptes le lisent toujours | b3183040ec |
| PLA6-M2, ligne du dossier sur la fiche | Elle ouvre le champ, pour qui peut l'écrire | f318b04ec2 |
| PLA9-F1, Calendrier | Déjà corrigé par la fusion, raison du serveur affichée | dfeaece79a |

## Mesures (pixels)

| Repère | Maquette | Verdict 12 | Page statique |
|---|---|---|---|
| Trait sous les jours | 212 | 189 | 212 |
| Début de la grille | 249 | 234 | 249 |
| Trait de la légende | 835 | 844 | 836 |
| Écart entre les cartes de droite | 16 | 10 | 16 |

Avec trois équipes et deux cartes au plus, la colonne de droite reprend les espaces de la maquette.

## Dossier 82-21 : prévenir (9745c97608, dc2727071e)

Le Planning disait « Dossier réseau non approuvé », la fiche « Dossier requis non approuvé (Déposé). » et le Matériel « Loi 82-21 : … ». Les trois disent maintenant « Dossier réseau … » suivi de « à renseigner », « refusé » ou « non approuvé ». La fiche et le Matériel ajoutent l'état entre parenthèses, « (Déposé) » ; le Planning, plus court, ne l'ajoute pas.

Au Planning, le dossier n'empêche ni « Prête », ni de glisser la carte, ni de fixer une date (lecture de `planification_pose.py`). Il bloque encore ailleurs, dans du code antérieur : voir la question 2. Deux textes n'ont pas été alignés : la Réception (« Dossier refusé. ») et la garde d'étape (« Dossier loi 82-21 requis non approuvé »).

Ménage : `posable` et `direDossier`, sans lecteur, retirés (00e079a315).

## Tests

- Sur le code final : 305 tests passés (fichiers du Planning et du Kanban), eslint sans erreur sur `pages/installations`.
- Avant les trois derniers commits : fiche, Planning et Matériel, 499 tests passés ; `node --test`, 4 763 passés sur 4 766, aucun échec.
- Huit tests échouent sans les corrections d'écran.
- Serveur, sans base (Django installé dans un dossier temporaire) : 7 tests passés dans `tests_garde_absence.py`.

**N'a pas tourné :**
- la suite vitest complète : lancée puis coupée à la demande d'arrêt, aucun résultat ;
- les tests serveur avec base, dont ceux dont le texte attendu a changé (`tests_materiel_chantiers`, `tests_prochaine_action`, `tests_rejeu_droits_tour7`) et `tests_carte_chantier` ;
- le jeu complet des gardes et `node --test` après les trois derniers commits.

**Gardes en échec, hors de ce travail :**
- `check_openapi_schema` : la route `chantiers/{id}/photos-client/{photo_id}/fichier/` manque au schéma. À régénérer par l'intégrateur (`python scripts/check_openapi_schema.py --write`).
- `check_forme_code` : `documents/tests/test_contrats_api.py`, 2 001 lignes.
- `check_test_placement` : `frontend/src/styles/chantiers/materiel.test.mjs`.
- `check_cve_severite`, `check_lighthouse`, `check_mutation_score` : échec ici, cause non cherchée pour le premier et le dernier ; « score absent » pour lighthouse.

## Reste à faire

1. Suite vitest complète, tests serveur avec base, gardes.
2. Rejeu sur la pile : verdict du Planning, puis placement sur une absence (F3), changement de semaine, météo après saisie d'une position, météo sur téléphone (la correction du téléphone n'a pas été mesurée).
3. T12-PLA-2, partiel : « 2 prêts » compte un chantier déjà daté, que la liste « À placer » ne montre pas.
4. Avec cinq équipes, la grille dépasse encore de 1 px.
5. Hors de cet écran, non touché : « 14 chantiers sans position » sans lien dans « Tous les chantiers » ; marge haute de « Passer outre » sur les pages autres que le Planning (`.safe-top`).

## Questions fermées pour le fondateur (rien de construit)

1. La bande météo doit-elle montrer aussi le ciel et la température, comme la maquette (« Soleil 19° ») ? Oui ou non.
2. Quand une société a configuré ses étapes, « Autorisations & dossier 82-21 » est bloquante par défaut : un dossier non approuvé empêche de changer le statut du chantier. Faut-il qu'elle prévienne seulement, comme au Planning ? Oui ou non.
