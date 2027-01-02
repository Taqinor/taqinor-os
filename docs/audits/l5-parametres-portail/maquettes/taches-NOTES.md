# Tâches et agenda : notes des maquettes

Six écrans, tous au téléphone (390 x 844). Sources : `maquettes/sources/Taches-<Ecran>.html` ; planche `maquettes/Taches-<Ecran>.dc.html` ; image `maquettes/captures/Taches-<Ecran>.png`.

Contrôle `capturer.cjs` : les six sortent `dehors []`, `coupe []`, `petits []`, `cibles []`, `dores 1`. `police` est vrai partout sauf TelMesActivites (aucun texte en police de titre sur cet écran).

Références : « TA-.. » = exigence de `recherche/taches-SYNTHESE.md` ; « E0-.. » = constat de `etape0/taches/constats.md` ; captures « avant » dans `etape0/taches/captures/` ; coûts « avant » dans `etape0/taches/cout.md`. Les coûts « visé » sont **notre choix** : des cibles à remesurer avec les mêmes scripts, pas des mesures.

## 1. TelAujourdhui : la journée du directeur

- **Exigences** : TA-F01 (cloche « Sonnera à 10:00 »), F04, F05, F15 (« 2 faites »), S03 (« Annuler » après un report), S18, B02, B04, B05, B06, B10 (7 tâches visibles).
- **Constats** : E0-02 (le report dit « mardi 5 », un jour travaillé).
- **Change** : un rendez-vous a sa propre forme (heure et barre, pas de case) ; le retard est écrit en mots ; le rappel se voit sur la ligne.
- **Avant** : `tel-directeur-apres-report-01.png`.
- **Limite** : « Imprimer ma journée » (TA-F09) n'est annoncé que par le nom du bouton ⋯ ; le menu et la page imprimée ne sont pas dessinés.

## 2. TelReporter : un seul « Reporter »

- **Exigences** : TA-F08 (Appeler, WhatsApp, Itinéraire), S05, S13, F01.
- **Constats** : E0-02 (même liste depuis la fiche, l'appui long et le balayage ; jours non travaillés sautés), E0-04 (la fiche liée est visible sans « Plus »), E0-15 (« La semaine prochaine »).
- **Notre choix** : la tuile « Après-demain » ; l'ordre des cinq choix ; le bouton doré sur « Demain ».
- **Avant** : `tel-directeur-report2-02.png` (« Reporter à sam. 2 » sur la fiche).

## 3. TelFicheLead : la tâche depuis le lead

- **Exigences** : TA-F07, F05, F08.
- **Constats** : E0-03 (bouton dans la fiche telle qu'on l'ouvre depuis le pipeline), E0-16 (la prochaine action se crée là où elle se lit), E0-05 (plus de bouton ✓+ dans l'en-tête).
- **Change** : bloc « Prochaine action » avec la tâche liée et « Nouvelle tâche liée ».
- **Notre choix** : pour un rôle sans le module, le même bouton dirait « Planifier une relance » (activité de l'ERP). Cette variante n'est pas dessinée.
- **Avant** : `tel-directeur-lead-tache-01.png`.

## 4. TelMesActivites : la commerciale, sans le module

- **Exigences** : TA-F05, F11, F15, S05, S17, B05.
- **Constats** : E0-06 (« En retard · 2 » au lieu de « Tout est à jour »), E0-07 (Fait, Reporter, Ouvrir visibles), E0-08 (« Faite · Annuler » et les faites de la semaine), E0-10 (dates en mots), E0-13 (filtre « En retard »), E0-17 (« confiée par Yassine »).
- **Change** : des cartes à la place du tableau à faire glisser.
- **Notre choix** : les trois filtres ; la barre du bas montrée est celle du CRM.
- **Avant** : `tel-commercial-act-01.png`, `tel-technicien-tech-01.png`.

## 5. TelRecu : on me confie une activité

- **Exigences** : TA-F02, F05. Respecte D-TCH-1 : c'est une activité de l'ERP assignée, pas une délégation dans Tâches.
- **Constats** : E0-17 (notification avec le nom de la personne, du lead, l'heure et la note ; « Ouvrir l'activité » en un toucher).
- **Notre choix** : la carte mise en avant en tête de liste ; le texte de la note est un exemple.
- **Avant** : `tel-commercial-recu-02.png` (la cloche ne dit rien de l'activité).

## 6. TelAgenda : le jour du technicien

- **Exigences** : TA-S18 (« Toute la journée » à part), B06, S17.
- **Constats** : E0-23 (un jour avec des heures et des titres entiers au lieu du mois seul).
- **Notre choix** : l'onglet « Chantiers » en bas à la place de « Forecast » (barre actuelle : Apps, Calendrier, Clients, Forecast, Plus).
- **Avant** : `tel-commercial-chem-05.png`.
- **Limite** : la vue « Semaine » n'est montrée que par la bande des jours et le sélecteur ; son écran n'est pas dessiné.

## Coût visé des tâches mesurées

| Tâche (`cout.md`) | Avant | Visé (notre choix) | Écran |
|---|---|---|---|
| Reporter à demain (directeur) | 2 ou 3 gestes, le jour change selon la voie | 2 gestes, le même jour partout | TelReporter |
| Reporter à la semaine prochaine | 5 gestes au moins, 2 écrans | 2 gestes, 1 écran | TelReporter |
| Noter liée à un lead | 4 gestes, 2 écrans, absent depuis le pipeline | 3 gestes, 1 écran, depuis toute fiche | TelFicheLead |
| Cocher dans « Mes activités » | 1 geste après défilement, pas d'annulation | 1 geste, annulation 1 geste | TelMesActivites |
| Reporter dans « Mes activités » | 4 gestes au moins et un champ date | 2 gestes, aucun champ | TelMesActivites |
| Voir les retards | aucun filtre | 1 geste | TelMesActivites |
| Retrouver une activité faite | impossible | 1 geste | TelMesActivites |
| Action reçue d'un collègue | aucune notification | 1 geste depuis la notification | TelRecu |
| Voir sa journée à heures (sans module) | mois seulement | 1 geste | TelAgenda |
| Voir sa journée à l'arrivée (sans module) | 3 gestes, 3 écrans | non visé ici : l'accueil est hors de ce module (à transmettre) | aucun |

## Non dessiné

- Aucun écran d'ordinateur : E0-21 (agenda déjà défilé) et E0-22 (bloc non déplaçable) sont des défauts de comportement, suivis au tri sans maquette.
- La page imprimée, la vue Semaine au téléphone, « En attente de… » avec date, le tri en lot.
