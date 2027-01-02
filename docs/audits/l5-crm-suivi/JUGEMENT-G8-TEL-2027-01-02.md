# Jugement TÉLÉPHONE — L5 suivi commercial (suivi/groupe8-pr e069ee1b7)

390 × 844, clair et sombre, Chromium mobile et WebKit (moteur d'iPhone, pas un vrai iPhone). ERP d'essai, 2 janvier 2027, 06:45 à 08:05. Captures : `tel\cap\`, mesures : `tel\*.json`.

## VERDICT : PAS PRÊT

Trois bloquants. Le reste tient : largeur 390 partout, cibles, contraste, un seul doré, file, feuille de retour d'appel, « Annuler » depuis la ligne.

## Bloquants

**B1. « À rappeler le… » dans le panneau d'appel enregistre sans demander la date (144).**
Pas : /crm/relances, toucher le nom d'une ligne d'appel (elle se déplie), « Script d'appel », puis « À rappeler le… » (texte : « L'étape suivante du suivi est programmée à la date choisie »).
Attendu : le choix du jour, comme le fait « Répondu » puis « À rappeler le… » sur la ligne (`03-rep1-webkit-dark.png`).
Vu : `POST …/fait/ {"outcome":"rappel"}` part aussitôt (200), sans date. L'étape est close et un appel est posé au 4 janvier 09:00, que personne n'a choisi.
Reproduit 2 fois sur 2 (étapes 682 et 692), Chromium clair. Captures : `06-692-chromium-light-250.png`, `-2000.png`, `-4000.png` (planche `P12.png`).

**B2. Après une issue notée depuis ce panneau, « Annuler » est hors de l'écran (187, 145).**
Pas : les mêmes. Deux issues essayées, « À rappeler le… » et « Client refuse », même résultat.
Vu : le bandeau est à y 2131-2275 (692, Chromium clair) et y 2577-2757 (698, WebKit sombre, « Client refuse ») pour un écran de 844. L'écran saute à d'autres fiches, sans message visible. « Client refuse » part aussi en un toucher.
Attendu : le bandeau au-dessus de la barre du bas, comme après un geste de la ligne (y 553-697).
Avec B1, l'utilisateur ne voit ni la date posée à sa place, ni comment revenir. Captures : `06-692-chromium-light-4000.png`, `06-698-webkit-dark-4000.png`.

**B3. /crm/cockpit : la première ligne finit à 464 px, pour 420 demandés (176, mesure du cahier).**
Pas : ouvrir /crm/cockpit. La ligne va de 360 à 464 px, dans les 4 passes (2 moteurs × 2 thèmes) et au rejeu ; jusqu'à 492 avec un nom de 48 lettres.
Cause visible : environ 50 à 65 px vides entre « 92 suivis en retard à clore » et « Ordre : du plus urgent… », puis le titre du groupe.
/crm/relances est bon : 280 à 384. Captures : `08-cockpit-chromium-light.png`, `08-cockpit-webkit-dark.png`.

## Défauts prouvés, non bloquants (à corriger)

- **F1. Nombre faux dans le bandeau.** Un samedi 2 janvier, après « Pas joint » : « Étape suivante déjà en retard : « Appel », prévue le 4 janvier à 09:00 (4 jours ouvrés de retard) ». Une date à venir est dite en retard. Étapes 649, 663, 692, 756, 762. `03-pasjoint-webkit-dark.png`.
- **F2. Le bandeau couvre la ligne suivante marquée**, qu'il faut traiter ensuite. Après « Joint » (675, Chromium clair) et après « Pas joint » (762, WebKit sombre, 2 fois). Pas systématique : cela dépend de la place de la ligne. `03-joint-chromium-light.png`, `03-retour-apres-webkit-dark.png`.
- **F3. « Répondu » sur un message : toutes les réponses sont grises** tant que « Le message est parti de mon téléphone » n'est pas coché, et rien ne l'explique. Contraste 2,93 clair, 3,98 sombre. Étape 528. `02-repondu-chromium-light.png`, `02-repondu-webkit-dark.png`.
- **F4. « Ouvrir le WhatsApp prêt » après « Pas joint » propose le script parlé** (« Je vous dérange deux minutes ? ») sous le titre « Script d'appel — envoi par WhatsApp », avec un paragraphe interne. Ce n'est pas un message à un client qui n'a pas répondu. Étapes 649, 756. `03-wapret-webkit-dark.png`.
- **F5. 8 lignes sur environ 236 dépassent 140 px** (7 à 148, une à 166) en comptant la phrase « Pas joint : Le suivi continue… ». La ligne seule fait 132 au plus. Étapes 663, 669, 675, 682, 692, 705, 839, 450.
- **F6. Chargement et panne : des nombres restent affichés** (« 92 suivis en retard à clore », « Action requise · 236 en retard ») et « pas à jour » n'apparaît pas au téléphone. `04-charge-cockpit-chromium-light.png`, `04-panne-cockpit-chromium-light.png`.
- **F7. « Appeler » sur la ligne n'ouvre pas le script.** Il faut déplier la ligne puis toucher « Script d'appel » ; une fois dépliée, « Pas joint » et « Répondu » ont disparu de la ligne. `05-b-appel-chromium-light.png`, `05-g-fiche-webkit-dark.png`.
- **F8. « Ouvrir la fiche » ne montre rien pendant l'attente** : entre 2,5 et 10 s avant la fiche (fiches 2601, 2604), sans signe. L'ERP d'essai est lent ; le manque de signe, lui, est réel. `09-webkit-dark-2-2500.png`.
- **F9. Écarts sous 8 px** : 0 entre « Script d'appel » et « Composer le numéro » ; 4 entre les gestes de la ligne et le titre pliable « En retard » (cockpit) ; 5 entre les onglets et « 92 suivis en retard à clore » (écran « C'est fait ») ; 0 entre les lignes « Rappels posés à la main ».

## Par tâche

| Tâche | État | Mesure |
|---|---|---|
| 176 | EN PARTIE | Relances 280-384, cockpit 360-464 (B3). 5 et 4 lignes entières file en haut, 1 doré, 390, nom de 48 lettres entier (ligne 114 et 132 px). F5. |
| 177 | EN PARTIE | 0 cible sous 44 px dans le suivi : ligne, Plus, pastilles, réponses, report, Annuler, contrôle, équipe, fenêtres message et « Déléguer ». Écarts : F9. |
| 178 | PROUVÉ (retour simulé) | Feuille « Alors, cet appel ? » sans défiler : 654/654 et 633/633 px, un toucher écrit. 2 moteurs. |
| 174 | PROUVÉ | Décalage 0 px : cockpit 360,4 (2 moteurs), relances 280,4 (Chromium clair). |
| 173 | EN PARTIE | Trois écrans et trois textes, signe 56 px, « Réessayer » et « Enlever le filtre » marchent, jamais « c'est fait » en panne. Mais F6, et relances vide dit « Rien à faire ici » sans geste. |
| 187 | EN PARTIE | Depuis la ligne : « de « Nouveau » à « Contacté » (Joint) » et « Annuler » rend « Nouveau » (2531, 2604). Depuis le panneau : B2. |
| 251 | PROUVÉ | 390/390, quatre onglets de 27 à 363 px, 44 px de haut, 4 passes. |
| 154 | EN PARTIE | Script entier par défaut, le choix tient au rechargement (2 moteurs). Réponses et note gardées : non essayé. |
| 155 | PROUVÉ | 0 doré ; numéro 61-105, script 113-401 qui défile, issues 489-777, barre du bas à 791. 2 moteurs. |
| 142 | EN PARTIE | « Pas joint » en un toucher, corps `{"outcome":"non_joint"}`, WhatsApp ouvert au deuxième, rien ne part seul, suite lisible avant. Mais F4. |
| 144 | NON TENU | Depuis la ligne : chaque réponse dit sa suite, date demandée, « Ne plus me contacter » avertit et confirme. Depuis le panneau : B1, et suites coupées par « … ». |
| 145 | EN PARTIE | Ligne « Fait à … » environ 0,12 s après l'accord du serveur, 0 animation. Étape nommée, suivante marquée. Elle reçoit le clavier en Chromium, pas en WebKit (3 essais sur 3). B2, F2. |
| 182 / 213 | PROUVÉ, sauf F3 | Minimum du texte actif 4,78 clair, 4,71 sombre. 0 bloc blanc, 1 doré. |
| 167 | EN PARTIE | 30 fiches vues avant de prendre, 0 envoi, « 30 sur 103 », 10 proposés, 1 à 30, « jamais appelée ». Prise, refus et liste changée : non essayés. |
| 138 | PROUVÉ à 1440 | Ligne 60 px, 0 coupé ; 11 (relances) et 10 (cockpit) lignes dans les 900 px de la page, la dernière sous le fondu du bas. 1280, 1366, 1920 et le nombre de couleurs : non mesurés. |
| 139 | PROUVÉ | Bons gestes par canal et ancienneté, noms lus entiers, colonnes alignées sur 235 lignes (43, 147, 216, 286, 307). |

Mesures du cahier à 1440 × 900, deux thèmes : première ligne 211-271 (relances) et 253-313 (cockpit), sous 320 ; ligne 60 px ; 1 doré ; contraste 4,71 clair, 4,84 sombre.

Erreurs : aucun geste en 4xx. Des 502 passagers sur des lectures (contrôle, notifications, file), sous charge. Une erreur WebKit « ResizeObserver loop » sur Contrôle, sans effet vu.

## PAS couvert / à vérifier

- Vrai iPhone, vrai appel, clavier virtuel, VoiceOver. Le retour d'appel est simulé dans la page.
- Aucun message envoyé. Liste froide jamais prise, délégation jamais validée, « Ne plus me contacter » et « Perdu » jamais confirmés.
- B1 en WebKit : non rejoué (en WebKit, c'est « Client refuse » qui l'a été).
- 174 sur /crm/relances en WebKit ; « moins d'animations » : hauteur stable, mais quelques animations courtes vues au toucher, nature non établie.
- À vérifier : après « Joint » puis « Annuler », la fiche 2604 dit « Nouveau depuis 0 j », contre « 4 j » sur 2601 jamais passée. L'ancienneté semble remise à zéro ; valeur d'avant non relevée.
- À vérifier : après « Pas joint » sur la dernière ligne chargée (756), la ligne marquée redevient la première de la file.

## Style (non bloquant)

- La phrase « Pas joint : Le suivi continue… » répétée sous chaque appel charge la liste.
- « Passer » et « Sauter » côte à côte sans différence dite. Pastille « Action r… » coupée.
- Nom d'une ligne faite sur 3 ou 4 lignes. Le nom du client n'est plus visible au-dessus du panneau d'appel.
- « Déléguer » en WebKit sombre : case à cocher étirée en rectangle, liste grise native.
- Tableau d'équipe : colonnes de délai cachées à droite.
- Hors lot, fiche et cadre : fermeture 30 × 44, champs de 40 px, titre de page réduit à « S.. » ou « C.. ».

## Étapes touchées

Écrites puis annulées (200) : 649, 663, 675, 682, 692, 698, 705, 756, 762, 775. Ouverte sans rien noter : 769. Fiches relues « Nouveau », étapes à faire : 2519, 2525, 2531, 2538, 2544, 2547, 2550, 2593, 2596, 2601, 2604. Il reste dans leur historique les lignes de ces essais et des « appel composé » (637, 663, 682, 762, 769).
