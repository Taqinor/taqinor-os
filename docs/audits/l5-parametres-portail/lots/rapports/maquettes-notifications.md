# Notifications : l'écran à côté de la maquette

Captures de l'application réelle (base d'essai, lundi 04/01/2027 à 9 h 10), à 1440 et 390 px, dans `captures-maquettes-notifications/`. À gauche la maquette quand il y en a une : cloche, cloche sur téléphone, liste complète, réglages, réglages sur téléphone. Aucune maquette n'existe pour la cloche vide, à 40 lignes, groupée ou reportée sur ordinateur, ni pour les règles de l'administrateur et l'annonce : ces écrans sont jugés sur les mêmes règles (mêmes cartes, mêmes boutons, mêmes mots).

## Corrigé (c565142c2be et la suite)

| N° | Écran | Écart vu | Ce qui change |
|---|---|---|---|
| 1 | Cloche | L'heure répétée sous « Reçu pendant vos heures calmes » | Une seule heure, en haut à droite |
| 2 | Cloche | Le geste principal d'une mention restait blanc | « Répondre » en or quand c'est la première chose à faire |
| 3 | Cloche | Une coche devant « Tout marquer lu », une roue dentée pour les réglages | Texte seul ; icône de réglages de la maquette |
| 4 | Cloche | « Tout marquer lu (4) » dans une ligne groupée, en plus des gestes de la ligne | Retiré : chaque geste vaut pour toute la ligne groupée |
| 5 | Cloche | Un aperçu au survol répétait la ligne et recouvrait le bas du panneau au toucher | Retiré |
| 6 | Cloche, téléphone | Panneau collé en haut, sans poignée ni voile ; toucher à côté ne fermait pas | Feuille du bas avec poignée et voile ; toucher le voile ferme |
| 7 | Cloche, téléphone | Lignes séparées par un trait, icônes dans les boutons | Une carte par ligne, boutons sans icône |
| 8 | Cloche, 40 lignes | « Voir toute la liste » disparaissait sous la ligne de flottaison | Toujours visible en bas du panneau |
| 9 | Cloche | « Confié à vous » dit autrement selon le type, « Vous avez été mentionné » | « Confié à vous », « Votre nom est cité », « Vous suivez ce dossier », « Vous êtes responsable » |
| 10 | Cloche, liste | Un guillemet ou un « ? » seul en début de ligne | Espaces insécables |
| 11 | Cloche vide, panne | Pas de coche ; panne en texte gris | Coche verte ; cadre rouge clair, triangle, « Réessayer » |
| 12 | Panne | Un message rouge en plus du cadre, pour la même panne | Le cadre seul |
| 13 | Liste | Gestes et raison empilés ; pas de bande de section | Gestes à gauche, raison et « Régler » à droite ; bandes « Nouveau » et « Précédent » |
| 14 | Réglages | Choix actif en gris clair | Choix actif foncé |
| 15 | Réglages, téléphone | « Reçu ces 7 derniers jours » avant les familles | Les familles d'abord |
| 16 | Règles | Titres collés au bord, de tailles différentes | Un seul style de titre, celui des autres cartes |
| 17 | Règles | « Événement », « Rôle cible » ; un texte qui disait que la règle s'ajoute aux personnes du dossier | « Qui reçoit quoi », « Notification », « Destinataires » ; le texte dit ce que fait le serveur |
| 18 | Règles | « 2027-01-11 », « 8.00 », « Récurrent » | « 11/01/2027 », « 8 », « Chaque année » |
| 19 | Règles, téléphone | Champs de quatre largeurs ; la corbeille passait à la ligne | Pleine largeur ; une ligne par règle |
| 20 | Annonce | Message sur une seule ligne, champs à des hauteurs différentes | Un vrai champ de texte ; titre, message, destinataires, lecture obligatoire, l'un sous l'autre |
| 21 | Annonces reçues | « Par m_omar », « 02 janvier » | « Par Omar Tahiri », « 2 janvier » |
| 22 | Panne | « Réessayer » en blanc, sans icône | Bouton foncé avec sa flèche, comme la maquette |
| 23 | Réglages | La famille « Administration » montrée à un technicien qui écrit ses interventions | Réservée à l'encadrement (droit du rôle, `est_manager`) |
| 24 | Cloche, téléphone | « Régler » et « Changer mes heures » décalés du texte | Au ras du texte |

## Gardé, et pourquoi

| N° | Écart avec la maquette | Raison |
|---|---|---|
| 25 | Panneau sous la cloche, pas au bord droit | La barre du haut a d'autres boutons à droite de la cloche : le panneau s'ouvre sous le bouton touché |
| 26 | Fond bleuté, barre et menu différents | Couleurs et cadre communs à toute l'application |
| 27 | « Non lues seulement » et « Marquer comme lu » dans la cloche | Demandés par NT-34 et NT-20, après la maquette |
| 28 | Onglet « Reportées », choix « Confort / Compact », donc deux rangées | NT-19 et NT-56 |
| 29 | « Je la prends » et « Noter la relance » absents | Aucune route ne fait ces gestes dans ce module (NT-21, demande déjà écrite) |
| 30 | La mention de Hamza n'a pas « Répondre » | Son rôle n'ouvre pas les prospects : le bouton mènerait à un refus |
| 31 | Le plus récent en premier, la maquette montre samedi avant dimanche | Ordre annoncé par les sections et attendu d'une liste datée |
| 32 | « 1 nouvelle notification » en pastille flottante, pas en bande | NT-35 : aucune ligne ne bouge sous le doigt |
| 33 | Réglages : « Sur cet ordinateur » en premier ; pas de bouton quand le navigateur bloque | NT-29 ; l'application ne peut pas lever ce blocage, le texte dit où le faire |
| 34 | Réglages : la bascule « Par e-mail » absente | L'envoi d'e-mails n'est pas branché sur la base d'essai ; elle revient quand il l'est |
| 35 | Réglages : la famille sans information ne propose que « Tout » et « Rien » | « L'important » y voudrait dire la même chose que « Tout » |
| 36 | Réglages, téléphone : toutes les familles, pas « Voir les autres familles » | Un réglage caché ne se trouve pas ; la recherche est au-dessus |
| 37 | « Confié » et non « Confiée » | La raison vaut pour un prospect, un ticket ou une tâche |
| 38 | « mm/dd/yyyy » dans le champ de date | Affichage du navigateur d'essai, en anglais ; un navigateur français montre « jj/mm/aaaa » |

## Relecture à part

Un relecteur qui n'avait pas lu ce document a comparé les cinq maquettes aux captures. Verdict : PROCHE pour les cinq, aucune FIDÈLE ; la plus loin est « réglages sur téléphone ». Ses écarts sont tous dans les deux tableaux : les lignes 22 à 24 viennent de lui, le reste est gardé pour les raisons ci-dessus.

## Captures

`1-cloche-1440`, `2-cloche-etats-1440` (vide, 40 lignes, groupée « À faire », groupée « Pour information », reportées), `3-cloche-390`, `4-cloche-etats-390`, `5-liste-1440`, `6-liste-etats-1440` (vide, reportées, terminées, panne), `7-liste-390`, `8-reglages-1440`, `9-reglages-390`, `10-regles-et-annonce-1440`, `11-regles-et-annonce-390`.
