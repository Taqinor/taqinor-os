# L5 étape 0 — Tâches et agenda : coût des tâches courantes (ligne de base)

Instrument `http://127.0.0.1:5261`, vendredi 1er janvier 2027 (samedi et dimanche non travaillés). Téléphone 390×844, ordinateur 1440×900.

**Comment lire.** Un « geste » est un toucher, un clic, un appui long, un balayage ou une touche. Une « saisie » est un champ rempli. Les secondes sont des **temps de script** (navigateur piloté, attentes d'affichage comprises), pas des temps humains : elles ne servent qu'à être remesurées avec les mêmes scripts (`scripts/`) après refonte. « non mesuré » = je n'ai pas de chiffre.

**Qui a quoi.** Seul `rev_directeur` a le module Tâches. `rev_responsable`, `rev_commercial` et `rev_technicien` font la même besogne dans « Mes activités » (`/activites`) et « Calendrier » (`/calendrier`) : les deux colonnes ne sont donc pas le même outil.

## A. Directeur (module Tâches)

| # | Tâche | Téléphone : gestes / saisies / écrans / s | Ordinateur : gestes / saisies / écrans / s | Hésitations |
|---|---|---|---|---|
| 1 | Voir ma journée à l'arrivée (depuis `/apps`) | 1 / 0 / 1 / 1,0 | 1 / 0 / 1 / 0,7 | Aucune. |
| 2 | Noter une tâche (titre seul) | 3 (tuile, +, Ajouter) / 1 / 1 / 0,8 pour ouvrir + 0,7 pour ajouter | 2 (n, Entrée) / 1 / 1 / 1,2 | Aucune ; curseur déjà dans le champ. |
| 3 | Noter avec une date (« demain 10h », « avant vendredi ») | 3 / 1 / 1 / non mesuré | 2 / 1 / 1 / non mesuré | La puce montre le jour avant l'ajout ; après, le message ne le redit pas (E0-11). « hier » n'est pas compris. |
| 4 | Noter avec une personne | impossible | impossible | Voulu (D-TCH-1, espace privé). |
| 5 | Noter liée à un lead (depuis la fiche du lead) | 4 (✓+, champ, titre, Ajouter) / 1 / 2 / 4,5 | non mesuré | Bouton absent quand le lead est ouvert depuis le pipeline (E0-03) ; titre du lead écrasé (E0-05). |
| 6 | Cocher puis annuler | 2 / 0 / 1 / 1,8 | 2 / 0 / 1 / 1,5 | Aucune. |
| 7 | Reporter à demain | 2 (ouvrir, « Reporter à… ») ou 3 (appui long, Choisir un jour, Demain) / 0 / 1 / non mesuré | 2 / 0 / 1 / 1,4 | La fiche propose samedi (non travaillé), le menu et le balayage proposent lundi (E0-02). |
| 8 | Reporter à la semaine prochaine | 5 au moins (appui long, Choisir un jour, Calendrier…, champ date, valider) / 1 / 2 / non mesuré | non mesuré | Aucun raccourci « semaine prochaine » (E0-15). |
| 9 | Créer une tâche récurrente (« chaque vendredi » dans le titre) | 3 / 1 / 1 / non mesuré | non mesuré (même saisie) | Aucune ; la coche annonce « Faite · prochaine ven. 8 ». |
| 10 | Retrouver une tâche faite la semaine dernière | 2 (loupe, « Faites cette semaine ») ou loupe + mot / 0 ou 1 / 1 / non mesuré | non mesuré | Pas de filtre « semaine dernière » : il faut connaître un mot du titre (E0-13). |
| 11 | Voir les tâches en retard | aucun filtre | aucun filtre | Lire la liste ligne à ligne (E0-13). |
| 12 | Agenda du jour / de la semaine | 1 / 0 / 1 ; semaine : +1 | 1 ; semaine : +1 | Ordinateur : l'écran s'ouvre défilé, titre et Jour/Semaine hors champ (E0-21). Téléphone : toucher une tâche en vue Semaine ouvre le jour, pas la tâche (E0-14). |
| 13 | Déplacer un élément dans l'agenda | « Planifier ma semaine » : ⋯, entrée, tâche, jour = 4 / 0 / 1 / non mesuré | Poser une tâche « À placer » : 1 glisser / 0 / 1 / 2,1. Déplacer un bloc déjà posé : impossible à la souris | Bloc posé non déplaçable, seul « Maj+↓ » (E0-22). |

## B. Responsable, commercial, technicien (« Mes activités » et « Calendrier »)

Téléphone joué avec le commercial et le technicien ; ordinateur vu avec les trois.

| # | Tâche | Téléphone : gestes / saisies / écrans / s | Ordinateur : gestes / saisies / écrans / s | Hésitations |
|---|---|---|---|---|
| 1 | Voir ma journée à l'arrivée (depuis `/apps`) | 3 (CRM, ☰, Mes activités) / 0 / 3 / commercial 2,9 ; technicien 2,8 | 2 (CRM, Mes activités) / 0 / 2 / 1,3 à 1,4 pour les trois | « Mes activités » est rangé sous CRM, dernier du menu ; absent de la barre du bas. Le CRM ouvre le pipeline (technicien : le calendrier), pas la journée. |
| 2 | Noter une tâche (titre seul) | 2 (champ, Ajouter) / 1 / 1 / 1,7 | non mesuré (même champ) | Sans date, elle part en bas sous « À venir » (E0-09). |
| 3 | Noter avec une date | champ « jj/mm/aaaa » en plus / 2 / 1 / non mesuré | non mesuré | Pas de « demain » ni de langage courant. |
| 4 | Noter avec une personne ou un lead | pas depuis « À faire » ; passe par la fiche du lead | idem (voir section C) | |
| 5 | Cocher puis annuler | 1 geste « Fait » après défilement horizontal / 0 / 1 / 2,2 ; **annulation impossible** | 1 / 0 / 1 / non mesuré ; annulation impossible | E0-07, E0-08. |
| 6 | Reporter à demain ou à la semaine prochaine | « Reporter » (après défilement), champ date, jour, OK : 4 au moins / 1 / 1 / 1,1 pour ouvrir le champ | non mesuré | Champ prérempli à aujourd'hui, aucun raccourci, champ coupé au téléphone (E0-07). |
| 7 | Tâche récurrente | non essayé | non essayé | Aucune option vue dans « À faire ». |
| 8 | Retrouver une tâche faite | impossible dans « Mes activités » | impossible | La ligne disparaît (E0-08). |
| 9 | Filtrer les retards | aucun filtre (badge « En retard » par ligne) | aucun filtre | Technicien : « Tout est à jour » affiché avec 7 retards (E0-06). |
| 10 | Agenda jour / semaine ; déplacer | Calendrier : 1 geste (barre du bas, depuis le CRM) ; mois seulement | mois seulement ; glisser + « Déplacer » = 2 gestes (annulé, non exécuté) | Titres coupés à 3 ou 4 lettres au téléphone (E0-23) ; clic = liste générale (E0-24). |

## C. Confier une action à un collègue (directeur, ordinateur)

Fiche lead → Activités → Planifier une activité → Non assigné → le collègue → Résumé → Créer : **6 clics, 1 saisie, 1 écran, 5,1 s**. Chez le collègue (commercial) : visible dans File de travail (sans le nom du lead), Mes activités et Calendrier ; aucune notification (E0-17).
