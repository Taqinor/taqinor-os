# Tâches : numéro de tâche → commits

Lu dans `git log` de la branche (titres qui commencent par le numéro). « Ce qui a été fait » = titre du premier commit ; le détail et les tests sont dans le rapport.

| Tâche | Commits | Ce qui a été fait |
|---|---|---|
| TT-14 | `f144768152b` | la date écrite gagne sur le jour de semaine qui la précède |
| TT-15 | `d7346868891` | « le 1er de chaque mois » donne une série mensuelle à ce quantième |
| TT-16 | `875bec16a9b` | « tous les N jours ouvrés » fait bien un jour ouvré sur N |
| TT-17 | `f36569d880a` | l'horodatage et l'auteur d'un export WhatsApp collé sont retirés de chaque ligne |
| TT-18 | `f5d2651136e` `a5547a737f1` `ac4f7d48baf` | « du soir / du matin » lu juste après une heure |
| TT-19 | `fe7a8ab8c6b` | la date dite avec une récurrence est le départ de la série |
| TT-20 | `93c108eaae8` | une heure de nuit après « soir » est la nuit qui suit |
| TT-32 | `95e89a60557` | les écrans Projets suivent minuit et le retour au premier plan |
| TT-34 | `bc85b7751cc` `602a90f7453` | « Mon iPhone » ne lance qu'une création de jeton à la fois |
| TT-35 | `c39584035c6` | un rappel que le déplacement met dans le passé est annulé, et c'est dit |
| TT-36 | `7ac5902872c` | un texte collé aux accents décomposés est lu comme le texte normal |
| TT-37 | `e20014ff019` | 10 nouveaux projets au plus par envoi, sinon rien n'est écrit |
| TT-38 | `04008f9a082` | un doublon de collage se juge sur le titre et le projet |
| TT-39 | `c97b8e5aa4a` | « - Panneaux / - Onduleur » sous une étape : deux tâches, pas une sous-tâche |
| TT-40 | `5baadf5301f` | « à minuit / at midnight » lu comme 00:00 |
| TT-41 | `cc3313e4573` | reculer un projet va au jour travaillé précédent et garde l'ordre des tâches |
| TT-43 | `81ff8b85fcc` | « Plus tard » jamais en retard ; l'heure est celle de Casablanca ; deux étoiles de suite gardent le bon compte |
| TT-44 | `d48dc60869f` `235f90c6c26` | « Reporter » mène au même jour travaillé depuis la fiche que depuis l'appui long et le balayage |
| TT-46 | `4310f72b6bd` | au téléphone, la pastille des tâches liées n'écrase plus le titre de l'en-tête |
| TT-47 | `d97a2396fe6` | l'objet lié se voit et s'ouvre en haut de la fiche |
| TT-48 | `8f55b103b30` | « Tout est à jour » ne s'affiche plus avec des éléments en retard ou du jour à l'écran |
| TT-49 | `973e6cc137c` | au téléphone, « Mes activités » en cartes : Ouvrir, Reporter et Fait visibles, report en un toucher |
| TT-50 | `60d74d054d7` | « Fait » s'annule et les activités faites cette semaine se retrouvent |
| TT-51 | `d2dc96af8da` | une activité sans date est rangée sous « Sans date », plus sous « À venir » |
| TT-52 | `36cc600f622` | « Mes activités » écrit ses dates en JJ/MM/AAAA |
| TT-53 | `461d9f66718` | après un ajout daté d'un autre jour, le message dit où est la tâche |
| TT-54 | `564b0a500da` | une tâche reportée à la main ne revient pas sous Proposé le même jour |
| TT-55 | `7492d055097` | la recherche filtre « En retard » en un toucher et relit la semaine dernière |
| TT-56 | `87a7b6aef44` | en vue Semaine, toucher une tâche ouvre sa fiche |
| TT-57 | `4f689b5c263` | tuile « La semaine prochaine » dans le sélecteur Quand : le lundi suivant, sans doublon |
| TT-58 | `00e8c13625b` `27b3b66d0cd` | Sans réseau, cocher est gardé comme l'ajout et un seul message le dit |
| TT-59 | `4165b3a81b2` `f6cc100a763` `f39ed52e230` | À trier, Projets et Recherche offrent « Réessayer » sur une lecture ratée |
| TT-60 | `36962fcc107` `46c693bb501` | l'écran de rappel propose une heure à venir (heure de Casablanca) |
| TT-61 | `f616f74f63e` | sur ordinateur, l'agenda défile dans sa grille : titre et « Jour / Semaine / Mois » restent à l'écran |
| TT-62 | `fe98380785d` | un bloc posé sur l'agenda se glisse à la souris vers une autre heure, avec « Annuler » |
| TT-63 | `d6d4c2d2e69` | Le Calendrier a une vue Jour et une vue Semaine, avec heures et titres entiers ; le Jour par défaut au téléphone. |
| TT-64 | `a5903f6d643` `950f4f13ccf` `495d9204aa2` `71afd16dd6d` `bdc195a21f1` `da42092f2f2` `ad94a202482` | toucher une activité du Calendrier ouvre cette activité, mise en avant |
| TT-66 | `65234020d6f` | le collègue à qui on confie une activité est prévenu, avec le nom de la fiche |
| TT-71 | `6d2bde7d835` `241ee07890b` `5cabeab90eb` | un rappel peut insister : toutes les 10 min, 3 fois au plus |
| TT-73 | `da6c6784840` | un lead à relancer n'apparaît qu'une fois dans la journée Tâches |
| TT-74 | `1dfa1e5eb20` `bbb8775436e` `8cacd7945c8` `0051711ce47` (titré TT-72 par erreur) | une tâche née de l'ERP se ferme quand sa fiche avance : « Close par l'ERP » |
| TT-75 | `e109810d8f8` `8d52dab0fde` | les tâches liées se voient et se créent depuis un chantier |
| TT-76 | `36e5629955e` `241ee07890b` | appeler, écrire sur WhatsApp et partir sur place depuis la tâche, puis noter l'appel |
| TT-77 | `09da2ab9d8a` | « Imprimer ma journée » : une page A4 depuis Aujourd'hui |
| TT-78 | `14d00cf61ae` `3bf0b2c2202` `40f315ee042` `3960431e1a0` `07d737650c0` | « En attente de… » demande qui et quand relancer |
| TT-80 | `63491fe9a6b` `5dee9bfa815` | « À revoir » se trie en lot, annulable |
| TT-82 | `24ff901641b` `5dee9bfa815` `27de30dd4ef` (proposition e-mail) | créer une tâche par le partage du téléphone (saisie remplie, jamais créée sans un toucher) |
| TT-83 | `2b00fc50ceb` | les faites se relisent sur 4 semaines, par jour |
| TT-85 | `81ff8b85fcc` `27b3b66d0cd` `241ee07890b` `fb769edb48c` `996140d6fa9` `da3652a9710` (titré TT-86 par erreur) | « Plus tard » jamais en retard ; l'heure est celle de Casablanca ; deux étoiles de suite gardent le bon compte |
| TT-87 | `81ff8b85fcc` | « Plus tard » jamais en retard ; l'heure est celle de Casablanca ; deux étoiles de suite gardent le bon compte |
| TT-90 | `e648462def9` | « mardi le 15 décembre » et « remind me 15 min before » se lisent |
| TT-95 | `b03352bfb48` | réglage « Raccourcis clavier » : les touches à une lettre se coupent, sur l'appareil |
| TT-98 | `3ab7e46f4d7` | la pastille dit ce qu'elle compte, et peut n'être qu'un point (sur l'appareil) |
| TT-102 | `2706060cc14` | un titre ou une note en arabe se lit de droite à gauche (dir=auto) |
| TT-103 | `018480e5660` `5dee9bfa815` | choisir plusieurs tâches dans À trier et dans un projet |
| TT-105 | `732f432e651` | changer d'étape au téléphone, une seule petite ligne par tâche, un rendez-vous se reconnaît sans couleur ; l'étoile de la fiche marche |
| TT-106 | `e64d5fd5cf2` | une tâche avant 7 h ou après 21 h se voit à sa vraie heure |
| TT-107 | `55eb4f78cb7` | L'aperçu d'un collage propose de laisser les vieilles lignes d'un geste |
| TT-108 | `732f432e651` | changer d'étape au téléphone, une seule petite ligne par tâche, un rendez-vous se reconnaît sans couleur ; l'étoile de la fiche marche |
| TT-112 | `a8411f23f1f` | le retard se dit en mots : le rouge gras reste à l'échéance du jour |
| TT-113 | `732f432e651` | changer d'étape au téléphone, une seule petite ligne par tâche, un rendez-vous se reconnaît sans couleur ; l'étoile de la fiche marche |
| TT-118 | `72beea39052` | étiquettes et vues se renomment et se suppriment depuis l'écran |
| TT-120 | `12598c34126` | la CI joue aussi les specs Agenda et Bureau de Tâches |

| Point de la liste du fondateur | Commit | Ce que ça change |
|---|---|---|
| PT-1 | `a49793a217c` | une échéance dépassée passe en tête de Proposé |
| PT-2, 3, 4 | `247da078627` | jour non travaillé : la liste seule ; « 5 pour ton objectif, 4 qui pressent » ; alléger d'abord quand il y a trop |
| PT-7, 8 | `2880d8c87ae` | « lun. 11 · férié » avant de choisir ; seuls les jours évalués comptent |
| PT-9 | `15df60884b5` | un projet trop chargé avertit sans attendre cinq tâches faites |
| PT-10, 20 | `8d78e588c1f` | la cloche nomme la tâche ; Vie privée dit ce que peut un Administrateur |
| PT-12 | `c9315cdf5d4` | Ramadan : heures hors appels grisées |
| PT-14 | `6d0b0ca46c4` | « après N fois » (migration `0003_recurrence_fin_apres`) |
| PT-15, 16, 17 | `2d74dd553a7` | répétition réglable dans la fiche ; « chaque week-end » ; phrases en plus |
| PT-18 | `b3830a50951` `fa8356e7c47` | « celle-ci seulement » ou « toutes les suivantes », pour le jour puis pour l'heure (migration `0004_recurrence_heure_serie`) |
| PT-19 | `261e0f9f5ea` `e246526bfe1` | notes et check-lists sans réseau ; un point s'y coche |
| PT-18, 19, après relecture | `e488644a971` `e1c9715b7c4` `beff5f00a35` `d2c1f3b4926` `660e8d5c7c1` `e68b39d084c` `1bd30dc35d6` `c61d2301897` `037c98615d2` | le rappel suit l'heure de la série ; une vieille coche ne repasse plus |
| TT-79, 117, écrans faibles | `36ccb813852` `846786b7c72` | « Abandonner » au menu, À revoir, « Faites » ; Chronologie et Semaine |
| PT-23, 24 | `eaa97d8dd5f` `1fdbcbf9352` | date passée gardée dans une liste collée ; pastille « À trier » bleue |
| PT-21, 22 | `098fd974d63` | coche sans réseau comptée à son jour ; activité passée à un collègue |
| Demandes de Notifications | `00268eb2231` `c3906bf9b36` | plan du matin jamais compté ignoré ; projet négligé ouvert |

**Sans numéro TT**, parce que nés d'un constat et non du plan : ATCH62 `e3f2c41bf5f` ; semaines simulées (C1 à C27, F1 à F18), deux personnes à la fois (ATCH-C1 à C3), agenda, répétitions, téléphone sans réseau, maquettes, vitesse : commits dans le tableau du rapport.
