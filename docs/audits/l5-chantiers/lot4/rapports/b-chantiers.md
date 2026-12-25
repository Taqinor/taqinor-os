# Lot 4 : restes de « Tous les chantiers »

Branche `lane/l5ch4b-chantiers`, tirée de `137d610aa7`, avec `lane/l5ch4-reserve-conflit` fusionnée (`1d28be3e3a`).
**Rien n'a été vu à l'écran.** Preuves : tests d'écran et règle serveur appelée sans base. Le nouveau test Django n'a pas été lancé (aucune base de test permise).

Conflit de la fusion : `ReceptionChantier.jsx`, bouton « Lever ». Gardés : le droit servi (`peutLever`, P410-04) et le « Modifier » de RC7-3 ; 152 tests verts sur la réception et « Aujourd'hui ».

## Écarts du verdict 10

| Point | État | SHA | Preuve |
|---|---|---|---|
| C5-4 jour de reprise de Kasbah | Corrigé, **côté serveur** (phrase de la carte) : « En retard de 2 jours, reprise le 27 déc. », lu « reprise dim. 27 déc. » sur la carte. Rien n'est ajouté sans journée à venir ni si une pose est prévue aujourd'hui. La fiche dit la même phrase | `e9cb381fa0` | `etat_et_action` appelée sur 5 cas ; test Django écrit, à jouer par la CI ; test d'écran (déjà vert avant : l'écran savait lire la phrase) |
| C10-1 « Mes chantiers » de Hamza | **Non corrigé** : filtre du serveur, pas un champ de la carte ; sens à confirmer (question 1) | | `views/installation.py`, `mine` → `technicien_responsable` |
| C10-2 phrase anglaise quand le serveur est lent | Corrigé, aussi pour « Request failed… » ; vaut pour Interventions et la bibliothèque du calepinage, qui partagent cet écran d'erreur | `96ab4913c8` | test vu rouge avant |
| C10-3 référence appelée « numéro de série » | Corrigé : `CHT-AAAAMM-…` et `DEV-AAAAMM-…` ne lancent plus la recherche par série | `08ac2efca6` | test vu rouge avant |

C5-9, C5-10 et D8 : questions 2 à 5. Les autres points du verdict 10 y sont notés RÉGLÉ.

## Noms de personnes

`82b350b5fd` : la réaffectation (colonnes, tableau, interventions) montre le `nom` servi. Écart avec la consigne : sans nom servi, elle dit « un membre de l'équipe » et non
l'identifiant, car D-CHL5-25 (Reda, 23/12) interdit l'identifiant à l'écran. Relevé par grep sur `pages/installations`, `features/installations`, `pages/interventions` et `ui` : plus aucun `username`
hors tests. Côté serveur, l'identifiant ne reste que dans les journaux enregistrés (voulu par D-CHL5-25), la recherche et le filtrage de la page client.

## Contact refusé

`fd15912d09` (tests seuls, aucun code à changer) : la carte n'a ni appel ni WhatsApp, pour personne. Ces boutons sont sur la fiche : fermés pour « Maison Opposée », ouverts pour
« Maison Sans Nouvelle », même après neuf jours sans nouvelle. La phrase « sans nouvelle » reste sur la carte.

## Questions pour Reda (rien de construit)

1. « Mes chantiers » d'un technicien doit-il montrer tous les chantiers où il est affecté à une pose, et pas seulement ceux dont il est responsable ? (oui / non)
2. Faut-il écrire « Commerce » ou « Industrie » au lieu de « Industriel / Commercial » sur les cartes ? (oui / non)
3. Faut-il afficher la puissance d'un pompage en CV au lieu de kWc ? (oui / non)
4. Faut-il garder le lien « Tableau complet » en bas de l'écran ? (oui / non)
5. Faut-il ajouter le bouton « Nouveau chantier » de la maquette ? (oui / non)

## Contrôles

- vitest (`pages/installations`, `features/installations`, `pages/interventions`, `ui`, `components`) : 2 717 réussis, 0 échec. Suite vitest entière non lancée.
- `node --test "src/**/*.test.mjs"` : 4 763 réussis, 0 échec. Lint et neuf gardes `check_*.py` : code 0.

## Vu, non traité

- Recherche par numéro de série : 3,5 à 10,8 s mesurées par le relecteur sur une pile chargée.
- « Aucun relevé. » à côté de « 96/222 relevés » (onglet « N° série ») : autre écran, non reproduit au tour 8.

## Passation (arrêt de la session cloud, la suite se fait en local)

Tout est commité et poussé ; aucun travail en cours, aucun point commencé à moitié.

Reste à faire :
- Jouer le test Django `tests_carte_chantier.py::test_retard_en_cours_dit_le_jour_de_reprise` (`e9cb381fa0`) et le reste de la suite serveur : rien n'en a tourné ici.
- Jouer la suite vitest entière, puis regarder les cinq corrections à l'écran sur la pile.
- Refusionner `dev-l5-chantiers-lot3`, qui a avancé depuis la création de la branche.
- C10-1 : attend la réponse à la question 1. Si oui, changer le filtre `mine` de `InstallationViewSet.get_queryset` (`views/installation.py`).
- Questions 1 à 5 : sans réponse de Reda à cette date.
