# R6 — Facilité d'usage d'un écran de travail quotidien (lane de recherche, round 1)

Lecture du 27/12/2026. Question : qu'est-ce qui rend rapide, sûr et peu fatigant un écran où une personne enchaîne des
dizaines de petites tâches, sur ordinateur et parfois sur téléphone ?

**Format de preuve.** « page lue » = texte de la page lu directement (HTML ou PDF converti en texte), souvent filtré
sur les passages utiles. Chaque constat donne l'adresse ; la date est celle de la page quand elle est affichée, sinon la
lecture du 27/12/2026. **Écart au brief, assumé** : une seule citation textuelle dans ce fichier (règle de droit
d'auteur de la session) ; les autres constats sont reformulés. Un contrôleur doit rouvrir la page.

Niveaux : norme · guide (éditeur de design ou laboratoire d'ergonomie) · documenté (doc produit) · étude · extrait
(vu seulement dans un résultat de recherche : ne fonde rien).

## 1. Ce qui a été lu

| Adresse | Sert à établir |
|---|---|
| nngroup.com/articles/ten-usability-heuristics/ (revu 30/01/2024) | heuristiques 1, 3, 5, 6, 7 |
| nngroup.com/articles/confirmation-dialog/ | limite des confirmations |
| alistapart.com/article/neveruseawarning/ (21/07/2007) | habitude, annulation |
| nngroup.com/articles/slips/ | erreurs d'inattention |
| nngroup.com/articles/the-power-of-defaults/ · /recognition-and-recall/ · /date-input/ · /fitts-law/ | saisie |
| lawsofux.com/hicks-law/ | loi de Hick (résumé) |
| nngroup.com/articles/ui-accelerators/ | découverte des raccourcis |
| nngroup.com/articles/data-tables/ · /progressive-disclosure/ · /contextual-menus/ | densité, actions de ligne |
| nngroup.com/articles/complex-application-design/ · /modal-nonmodal-dialog/ | flux non linéaire, interruptions |
| nngroup.com/articles/empty-state-interface-design/ · /skeleton-screens/ · /response-times-3-important-limits/ · /error-message-guidelines/ | états |
| web.dev/articles/offline-ux-design-guidelines | hors ligne |
| scottohara.me/blog/2019/07/08/a-toast-to-a11y-toasts.html | messages éphémères |
| carbondesignsystem.com/…/data-table/specifications · /notification/guidelines | hauteurs de ligne |
| cloudscape.design/foundation/visual-foundation/content-density/ | deux densités |
| w3.org/WAI/WCAG22/Understanding/ : keyboard, character-key-shortcuts, focus-order, focus-visible, focus-not-obscured-minimum, target-size-minimum, status-messages | normes |
| w3.org/WAI/ARIA/apg/practices/keyboard-interface/ | focus après suppression |
| docs.github.com/en/get-started/accessibility/keyboard-shortcuts | aide « ? », désactivation |
| linear.app/docs/triage · /inbox · /creating-issues (rubrique sélection) | file de tri |
| support.zendesk.com : Play mode (9186492658714), Guided mode (4408825479066), agent collision (9186264597146) | file « une à la fois » |
| knowledge.hubspot.com/tasks/use-task-queues · /complete-tasks | file de tâches |
| knowledge.hubspot.com/calling/make-calls-from-the-hubspot-mobile-app · /manage-caller-id-…-call-logs-… | retour d'appel mobile |
| help.close.com : /feature-guide/inbox, /best-practices/keyboard-shortcuts, /feature-guide/outcomes, power dialer | boîte commerciale |
| help.superhuman.com : Undo (46005666743309), Mark Done (47439134613773, partiel) | E / Z |
| intercom.com/help : Command-K (6272267), Snooze (6564538) | palette, report |
| help.front.com/en/articles/2033 · /2350 · /2403 | élément suivant, archive, collision |
| support.google.com/mail : 6594 (raccourcis), 6562 (auto-advance Android), 2819488 (annuler l'envoi), 7622010 (snooze) | conventions |
| todoist.com/help : raccourcis (16/12/2026), dates (22/12/2026) · culturedcode.com/things/support : 2803579, 9780167, 2785159 | dates, annulation |
| help.webex.com/article/4zxpoz · docs.cloud.google.com/contact-center/ccai-platform : disposition timing, queue wrap-up | clôture d'appel |
| nngroup.com/articles/touch-target-size/ · /contextual-swipe/ | téléphone |
| support.google.com/accessibility/android/answer/7101858 | cible 48 dp |
| developer.apple.com (données JSON des pages HIG) : accessibility, undo-and-redo, gestures, split-views, lists-and-tables | Apple |
| smashingmagazine.com/2016/09/the-thumb-zone-… | zone du pouce |
| developer.mozilla.org : Elements/a (tel:), visibilitychange | appel et retour |
| perceptualedge.com/articles/Whitepapers/Common_Pitfalls.pdf (2005) · nngroup.com/articles/dashboards-preattentive/ · /vanity-metrics/ · learn.microsoft.com/…/service-dashboards-design-tips | tableau de bord |
| hal.sorbonne-universite.fr/hal-03537963 (étude sur l'adoption des raccourcis) | contre-argument clavier |
| arxiv.org/abs/2607.28820 (30/07/2026, prépublication) | ordre et visibilité d'une file |

**Non lus** (rien n'a été contourné) :
- Refus (HTTP 403) : core.ac.uk ; tandfonline.com (étude de Lane et al. 2005) ; help.superhuman.com à partir de la
  deuxième salve (après deux pages lues).
- Vide ou inaccessible : pmc.ncbi.nlm.nih.gov (page vide) ; scidok.sulb.uni-saarland.de (certificat non vérifiable) ;
  uxmatters.com (Hoober 2013), addyosmani.com, blog.superhuman.com, help.front.com/en/articles/2189 (nom non résolu au
  moment de la lecture) ; height.app (connexion TLS coupée).
- Introuvables (404) : documentation Missive, « peek » de Linear, aide « auto-advance » de Gmail web.
- Pages sans contenu lisible sans navigateur : m3.material.io (Material Design 3), pages HTML d'Apple (contournées par
  leurs données JSON publiques, pas par un cache).
- **Superhuman « auto-advance » : non vérifié.** **Height : non vérifié.** **Aircall : non cherché.**

---

## 2. Constats

### 2.1 FONCTIONNALITÉS

**a) File « une à la fois » contre liste**

- **R6-1 · Mode lecture de file (Zendesk).** « Play » ouvre le premier ticket d'une vue triée ; « Submit » passe seul au
  suivant ; « Skip » passe sans rien modifier ; l'agent peut choisir de rester sur le ticket ; les tickets ouverts par un
  collègue sont sautés ; la vue est rafraîchie toutes les cinq minutes. Documenté, page lue (9186492658714).
  *Pour nous* : « Fait » ouvre la suivante, avec « Passer » et un moyen de rester.
- **R6-2 · Mode imposé (Zendesk Enterprise).** Le « Guided mode » retire la liste à l'agent ; « Skip » ouvre une fenêtre
  de motif (facultatif) que l'administrateur relit. Documenté, page lue (4408825479066).
  *Pour nous* : « Sauter » avec motif visible au contrôle existe déjà ; retirer la liste serait excessif à 1-3 personnes.
- **R6-3 · Bouton « suivant » dans la fiche (Close, HubSpot).** Close : « Next Lead » depuis la fiche, tri par défaut du
  plus ancien au plus récent, onglets à faire / fait / futur. HubSpot : tâches enchaînées dans la vue, flèche droite =
  passer (la tâche reste ouverte), « Reschedule » dans la même barre, flèche gauche = revenir. Documenté, pages lues.
  *Pour nous* : une barre de file persistante (précédent, suivant, reporter, fait) quand on ouvre la fiche.
- **R6-4 · Tri à la frappe (Linear).** Triage : accepter 1, refuser 2, doublon 3, mettre en veille H ; inbox : J/K pour
  parcourir, H pour reporter ; la veille se lève à l'échéance ou dès une nouvelle activité. Documenté, pages lues.
  *Pour nous* : une réponse entrante doit réveiller l'étape reportée.
- **R6-5 · Élément suivant réglable.** Front : au-dessus, en dessous, ou « Smart » (selon le sens de parcours) quand la
  conversation courante disparaît. Gmail Android : plus ancien, plus récent, ou retour à la liste. Documenté, pages lues.
  *Pour nous* : le minimum est « la ligne suivante, au même endroit » ; pas besoin d'un réglage au départ.
- **R6-6 · Liste + panneau latéral non modal** pour voir et modifier une fiche sans perdre la liste (NN/g data tables) ;
  Apple demande de garder la sélection surlignée dans la liste d'une vue partagée. Guide, pages lues.
  *Pour nous* : remplace le clic sur le nom qui quitte la file.

**Contre-arguments à la file « une à la fois ».**
(1) NN/g recommande, pour les applications complexes, d'éviter les enchaînements rigides sans échappatoire : pouvoir
sauter, revenir, aller n'importe où (complex-application-design, page lue).
(2) Une prépublication (Kagan, expériences en ligne pré-enregistrées, préparation de commandes, pas de vente) trouve
qu'un ordre imposé « faciles d'abord » améliore la qualité, qu'un ordre imposé peut ralentir les meilleurs, et que
retirer la visibilité de la file ne change pas la performance à long terme (arxiv 2607.28820, résumé lu).
(3) Une commerciale qui reçoit un appel hors file doit retrouver une fiche : la liste reste nécessaire.

**Clôture d'appel (« dispositions »).**
- **R6-7** Webex : liste de motifs obligatoire après l'appel, avec compte à rebours et motif par défaut envoyé
  automatiquement à l'échéance. Close : issue facultative, proposée seulement pour un appel décroché, repliée après 24 h.
  Google CCAI : en mode « disposition timing », l'agent choisit parmi ses sessions passées laquelle clôturer.
  Documenté, pages lues. *Pour nous* : permettre la saisie après coup en lot (le constat « réponse posée après coup » de
  05-taches-comptees) ; **jamais** d'issue par défaut écrite toute seule, elle fausserait le contrôle.
- **R6-8** HubSpot mobile : après raccrochage, boîte « Log call » avec issue, note et interrupteur « tâche de suivi » ;
  la même invite pour un appel passé hors de l'application n'existe que sous Android. Documenté, pages lues.
  *Pour nous* : un navigateur ne voit pas la fin d'un appel ; au mieux on détecte le retour sur la page (R6-33).

**Fiches « à garder / à éviter »**

| Produit | À garder (problème résolu) | À éviter (pourquoi, chez nous) |
|---|---|---|
| Zendesk Play | enchaînement, saut sans effet, tickets occupés sautés : plus de recherche de la ligne suivante | retour au début en fin de vue ; mode imposé sans liste |
| Linear | une touche par verdict, veille réveillée par l'activité : la file se vide vraiment | touches 1/2/3 pensées pour des experts du clavier |
| HubSpot files | « passer » et « reporter » dans la barre : ne pas revenir à la liste | enchaînement réservé aux sièges payants ; les « queues » ne sont que des étiquettes |
| Close Inbox | onglets à faire / fait / futur, « Next Lead » : une seule liste d'entrants et de tâches | pas de recherche dans l'inbox |
| Superhuman | E = fait, Z = annuler : geste appris, erreur réparable | fenêtre d'annulation de 10 s non réglable |
| Front | indicateur « un collègue répond » : pas de double réponse | réglages nombreux pour 1-3 personnes |

### 2.2 FACILITÉ D'USAGE

**a bis) Annuler après, plutôt que confirmer avant**

- **R6-9** NN/g réserve la confirmation aux actions les plus dangereuses et rares (« reserved for the most dangerous and
  rare actions », nngroup.com/articles/confirmation-dialog/) : répétée, elle devient un automatisme. Raskin (2007) :
  l'habitude fait valider sans lire, d'où l'annulation. Apple : aider à prévoir ce que l'annulation défait et montrer le
  résultat. Guide, pages lues.
  *Pour nous* : « Pas de réponse » = un clic, sans « Confirmer », avec « Annuler » ; garder la confirmation pour
  « Client refuse » et « Arrêter la cadence ».
- **R6-10** Fenêtres observées : Superhuman 10 s ; Gmail (envoi) 5, 10, 20 ou 30 s ; Todoist seulement tant que le
  message est affiché. Documenté, pages lues. **Contre-argument** : un message qui disparaît peut être manqué (lecteur
  d'écran, inattention) ; il faut que le manquer soit sans conséquence, ou garder l'annulation retrouvable
  (scottohara.me, qui renvoie à WCAG 2.2.1 ; guide, page lue). Nous avons déjà une liste « Annuler » (session) et
  « Annuler » 24 h : c'est mieux qu'un toast, à rendre visible depuis la file.

**b) Clavier, focus, normes**

- **R6-11 · Conventions.** Gmail : j = plus ancien, k = plus récent, e = archiver, x = sélectionner, ? = aide ; les
  raccourcis sont **à activer** dans les réglages. Linear : J/K ou flèches, Ctrl/Cmd+K. Todoist : Q ajouter, Échap,
  Ctrl+Z, ?, Ctrl+K. Close : « ? » ouvre la liste. GitHub : « ? », et on peut couper les raccourcis à un caractère.
  Intercom : Ctrl/Cmd+K, Z = reporter, raccourcis hors de la zone de rédaction, modifiables. Documenté, pages lues.
- **R6-12 · WCAG 2.2.** 2.1.1 : tout se fait au clavier. 2.1.4 (A) : un raccourci fait d'une seule lettre doit pouvoir
  être coupé, réaffecté avec Ctrl/Alt, ou n'agir que si le composant a le focus. 2.4.3 : ordre de focus qui garde le
  sens. 2.4.7 : focus visible, sans limite de temps. 2.4.11 : l'élément focalisé ne doit pas être entièrement caché par
  un bandeau collant. 2.5.8 (AA) : cible d'au moins 24 × 24 px CSS ou espacement équivalent. 4.1.3 : les messages d'état
  sont annoncés sans prendre le focus. Norme, pages « Understanding » lues.
- **R6-13 · Après disparition d'une ligne**, placer le focus sur l'élément suivant ; sinon le navigateur le renvoie au
  corps de page et l'utilisateur clavier le perd (ARIA APG). Guide, page lue.
  *Pour nous* : c'est aussi la base de l'enchaînement pour la souris (surligner la suivante).
- **R6-14 · Faire découvrir.** Raccourci écrit à côté de la commande (menu, bouton), infobulle au survol (inutile au
  tactile), liste complète en dernier recours ; un accélérateur ne doit jamais être le seul chemin ; n'en donner qu'aux
  gestes répétés (NN/g ui-accelerators). Guide, page lue.

**Contre-argument clavier.** Beaucoup d'utilisateurs, même expérimentés, n'adoptent pas les raccourcis et gardent le
chemin lent (revue de littérature, hal-03537963, page lue ; étude de référence de Lane et al. 2005 non lue). Le gain
principal doit donc venir du nombre de clics, pas du clavier. Second risque : une lettre tapée hors champ déclenche une
action (motif même de 2.1.4) — nous avons déjà eu un lead archivé par la touche « a » (mémoire du projet, non revérifié
ici) ; règle maison « aucun raccourci destructif » à garder.

**c) Densité et lecture**

- **R6-15** Carbon propose cinq hauteurs de ligne : 24, 32, 40, 48 et 64 px ; la plus haute seulement pour deux lignes de
  contenu. Guide, page lue. *Pour nous* : ≈ 150 px par étape = plus de deux fois le maximum. À titre d'arithmétique
  (déduction, pas mesure) : à 56-64 px, 10 à 12 étapes visibles au lieu de 4-5 à 900 px de haut.
- **R6-16** Première colonne = identifiant lisible par un humain ; colonnes dans l'ordre d'importance ; en-tête figé,
  bordures légères, surlignage au survol pour garder sa ligne (NN/g data-tables). Guide, page lue.
- **R6-17** Actions de ligne : une ou deux en clair tiennent ; au-delà, soit c'est serré et sans libellé, soit c'est caché
  au survol ou dans un menu et donc peu trouvable (NN/g data-tables). Un menu contextuel doit être doublé d'un autre
  chemin (contextual-menus). Guide, pages lues. *Pour nous* : « Fait » et le geste du canal en clair ; Reporter, Pièce
  reçue, Sauter, Arrêter dans « … » (déduction).
- **R6-18** Divulgation progressive : montrer d'abord les quelques options principales, le reste à la demande (NN/g
  progressive-disclosure) ; « staged disclosure » = n'afficher une option que lorsqu'elle concerne l'élément en cours
  (complex-application-design). Guide, pages lues. *Pour nous* : sept réponses d'un coup → « Pas de réponse » et
  « Joint » d'abord, selon les fréquences réelles (59 % non joints).
- **R6-19** Deux densités (confortable par défaut, compacte au choix de l'utilisateur) : Cloudscape. Guide, page lue.

**Contre-argument densité.** La même page Cloudscape note qu'une vue compacte peut paraître écrasante à certains ; et les
cibles tactiles (R6-30) interdisent la densité bureau sur téléphone. Cacher des actions les rend moins trouvables
(R6-17).

**d) États**

- **R6-20 · Vide.** Un écran totalement vide fait douter (chargement ? erreur ? filtre ?) : dire le statut, et proposer le
  geste suivant. Ne jamais annoncer « rien » pendant que ça charge (NN/g empty-state). Guide, page lue.
- **R6-21 · Chargement.** Repères : 0,1 s = instantané, 1 s = le fil de pensée tient, 10 s = l'attention décroche
  (NN/g response-times). Squelette pour une page entière, avec la forme du contenu ; le squelette « cadre seul » est
  déconseillé (skeleton-screens). Guide, pages lues. *Pour nous* : 3,7 s et 598 Ko pour 393 lignes dépassent le seuil
  de 1 s.
- **R6-22 · Erreur.** Message visible près de la cause, en langage courant, qui préserve la saisie et dit quoi faire
  (error-message-guidelines). Guide, page lue.
- **R6-23 · Hors ligne.** Dire l'état et ce qui reste possible ; ne pas bloquer l'écran par une attente modale ; mettre
  les actions en file et les envoyer au retour du réseau, avec un retour visuel distinct (web.dev). Guide, page lue.
- **R6-24 · Modifié par un autre.** Zendesk : bandeau « ticket mis à jour » avec auteur, icône quand un collègue le
  regarde, contour quand il le modifie. Front : indicateur « répond » et brouillon partagé. Documenté, pages lues.
- **R6-25 · Mise à jour optimiste** (retirer la ligne avant la réponse du serveur) : **non fondé** par une source
  reconnue dans ce round (extraits de blogs seulement).

**Contre-argument états.** L'optimisme d'affichage et la file hors ligne peuvent faire croire un geste enregistré alors
qu'il ne l'est pas : pour un contrôle « ce qui devait être fait l'a-t-il été », ne retirer la ligne qu'à la réponse du
serveur est plus sûr, quitte à viser une réponse sous 1 s.

**e) Réduire la saisie**

- **R6-26** Heuristiques appliquées (page NN/g) : 1 statut visible (compteur « reste N ») ; 3 sortie et annulation ;
  5 prévenir (contraintes, bons défauts, annulation) ; 6 reconnaître plutôt que rappeler (nom, numéro, dernier échange
  sur la ligne) ; 7 accélérateurs pour les habitués. Guide, page lue.
- **R6-27** Les gens suivent le défaut (NN/g power-of-defaults : sur une page de résultats, le premier lien reçoit des
  clics au-delà de sa pertinence). Les erreurs d'inattention frappent surtout les experts en pilotage automatique ;
  parades : contraintes, suggestions, bons défauts, saisie tolérante (slips). Guide, pages lues.
  **Contre-argument** : un défaut faux sera accepté sans être lu (ex. 09:00 pour l'heure de rappel) ; ne préremplir que
  ce qu'on sait, et l'afficher.
- **R6-28** Dates : Todoist accepte une date et une heure relatives (demain 16 h) et des récurrences en langage naturel, en anglais (tchèque et turc non
  reconnus ; arabe non vérifié) ; Things accepte demain, lundi, la semaine prochaine, en français aussi ; Intercom offre
  une liste de durées réglable par l'équipe (dans 2 jours, demain 9 h, lundi prochain) plus « date précise » ; Gmail
  « Snooze » propose des moments nommés. NN/g : laisser taper la date même quand un calendrier existe. Pages lues.
  **Contre-argument** : la reconnaissance de texte peut prendre un mot pour une date (Todoist le signale et permet de
  couper). Des puces « Demain matin / Dans 3 jours / Lundi » + date précise suffisent chez nous (déduction).
- **R6-29** Fitts : le temps de visée dépend de la distance et de la taille de la cible (NN/g) : geste fréquent grand et
  près de l'endroit où l'on vient de cliquer, toujours à la même place. Hick : décider prend plus de temps quand les
  choix sont plus nombreux et complexes (lawsofux, résumé) — **contre-argument** : la loi vise le temps de choix, pas la
  lecture d'une liste que l'on connaît par position ; un classement stable par fréquence compte plus que le nombre
  (déduction, non sourcée).

**f) Téléphone**

- **R6-30** Cibles : NN/g au moins 1 cm × 1 cm ; Android 48 × 48 dp avec 8 dp d'écart ; Apple : taille par défaut
  44 × 44 pt sur iOS, minimum 28 × 28 pt ; WCAG 2.5.8 24 × 24 px. Guides et norme, pages lues.
  *Pour nous* : nos boutons `sm` font 32 px (28 en compact) : légaux pour WCAG, petits au doigt.
- **R6-31** Balayage : sans signe visible, peu découvrable, attendu surtout comme geste destructeur, incohérent d'une
  application à l'autre, et peut masquer le nom de l'élément (NN/g contextual-swipe). Apple et NN/g : toujours un second
  moyen. Superhuman : balayer = fait, avec « Undo ». Pages lues.
  *Pour nous* : balayage au plus en raccourci d'un bouton visible, jamais seul.
- **R6-32** Zone du pouce (Smashing, d'après Hoober : environ la moitié des personnes tiennent le téléphone d'une
  main) : gestes fréquents en bas. **Contre-argument** : la prise change selon la tâche et la posture ; la critique de la
  « thumb zone » n'a été vue qu'en extrait, l'étude d'origine n'a pas été lue.
- **R6-33** `tel:` compose seul sur un téléphone ; sur ordinateur cela dépend d'un logiciel installé (MDN). Passer à une
  autre application rend la page « hidden », le retour la rend visible (`visibilitychange`, MDN). Guide, pages lues.
  *Pour nous* : au retour après « Appeler », ouvrir la saisie d'issue de cette fiche (déduction ; ne prouve pas que
  l'appel a eu lieu, ne rien marquer seul). Sur ordinateur, afficher le numéro en gros et copiable.

**g) Tableau de bord du responsable**

- **R6-34** Few (2005) : l'essentiel sur un seul écran, lu d'un coup d'œil ; donner un point de comparaison ; éviter le
  détail excessif ; ce qui réclame une action doit ressortir ; le haut gauche est la meilleure place. Guide, PDF lu en
  passages. NN/g : un tableau opérationnel sert une action urgente ; préférer longueur et position aux jauges et
  camemberts. Microsoft : un écran, le plus important en haut à gauche, le détail derrière un clic. Pages lues.
- **R6-35** Un chiffre qui ne conduit à aucune action ou sans contexte est un « vanity metric » (NN/g). Guide, page lue.
  *Pour nous* : chaque chiffre du contrôle ouvre sa liste, et depuis la liste on peut traiter.
- **R6-36** « Exceptions d'abord, chiffre + liste » : cohérent avec R6-34, mais **aucune source lue ne traite du risque
  d'une note unique**. La décision « pas de note unique » n'est ni confirmée ni infirmée ici. Deux méta-analyses sur la
  surveillance électronique (pas sur les notes composites) : extraits seulement, ne fondent rien.

**Contre-argument tableau.** « Tout sur un écran » pousse à entasser ou à fragmenter (Few le dit lui-même difficile) ; et
un bloc de contrôle en tête, même bon, repousse le travail du jour.

### 2.3 BEAUTÉ (lisibilité de l'écran de travail ; la lane R7 porte le reste)

- **R6-37** Hiérarchie par la place et la taille : si tout a la même taille, l'œil ne trouve pas l'important
  (learn.microsoft.com, page lue). Few : ni décoration inutile ni couleur en excès (PDF, sommaire et passages lus).
- **R6-38** Retirer l'encombrement sans retirer la capacité : options montrées seulement quand elles concernent
  l'élément en cours (NN/g complex-application-design). Chez nous, la pastille « En retard » doublée et le nombre sans
  libellé sont de l'encombrement pur (déduction d'après 04-ecrans-reels).
- **R6-39** Densité cohérente sur tout l'écran (une échelle compacte appliquée à tous les composants, Cloudscape).
- **R6-40** Ton des états : un vide qui dit où l'on en est et quoi faire ensuite (R6-20). Aucun produit « le plus beau »
  n'est établi par une source lue dans cette lane.

---

## 3. Ce qui se contredit

1. **J et K inversés** : Gmail j = plus ancien, k = plus récent ; l'aide Intercom dit J = conversation précédente,
   K = suivante. Suivre J = descendre (Gmail, Linear, et notre fiche qui utilise déjà J/K) — sens exact dans la fiche non
   revérifié.
2. **Issue d'appel** : Webex l'impose avec défaut automatique ; Close la laisse facultative ; Zendesk rend le motif de
   saut demandé mais non exigé.
3. **Cacher contre montrer** : divulgation progressive (R6-18) contre découvrabilité (R6-17, R6-31).
4. **Enchaînement** : Zendesk l'active par défaut, Gmail et Front le laissent choisir.
5. **Ordre de file** : Close trie du plus ancien au plus récent ; la prépublication trouve un gain de qualité à
   « faciles d'abord » dans une tâche qui n'est pas de la vente.
6. **Chez nous** : 04-ecrans-reels dit « Appeler » grisé sans motif visible ; 02-ecrans dit que les motifs de grisage
   sont rendus sous les boutons. À vérifier à l'écran.

---

## 4. Les dix idées les plus utiles, classées

1. Enchaîner : après un geste, la suivante est surlignée et focalisée au même endroit ; « Passer » sans effet (R6-1,
   R6-3, R6-13).
2. « Pas de réponse » en un clic depuis la ligne, sans « Confirmer », avec « Annuler » retrouvable (R6-9, R6-10, R6-18).
3. La file en premier à l'écran ; contrôle et vue d'équipe après, ou résumés en une ligne (R6-34, R6-37).
4. Ligne de 56-64 px : nom, numéro, motif, retard ; deux boutons en clair, le reste dans « … » (R6-15 à R6-17).
5. Fiche et script en panneau latéral non modal, la liste reste, sélection surlignée (R6-6).
6. Report en un geste : puces de moments nommés + date précise ; heure préremplie seulement si elle est connue
   (R6-27, R6-28).
7. Clavier en plus, jamais seul : J/K ou flèches, Entrée, Échap, une touche par geste non destructif, « ? », touches
   écrites sur les boutons, interrupteur pour couper (R6-11 à R6-14).
8. États complets : squelette, réessayer sans vider la liste partout, vide différencié (fini / filtré / pas chargé),
   mention hors ligne, « modifié par X » (R6-20 à R6-24).
9. Téléphone : cibles 44-48 px, gestes fréquents en bas, au retour d'un appel la saisie d'issue est ouverte (R6-30 à
   R6-33).
10. Contrôle = exceptions, chaque chiffre ouvre une liste où l'on agit, avec comparaison (R6-34, R6-35).

---

## 5. Notre écran aujourd'hui → ce que disent les références → écart

Sources « aujourd'hui » : 04-ecrans-reels.md et 05-taches-comptees.md (complétés par 02-ecrans.md pour le code). Les
comptes « lus » dans le code restent à rejouer à l'écran.

| Notre écran aujourd'hui | Ce que disent les références | Écart |
|---|---|---|
| Message sans réponse (cas le plus fréquent) : « Fait », réponse parmi sept, « Confirmer » = 4 clics dans l'ERP | un geste + annulation pour l'action courante et réparable (R6-9) | grand |
| La ligne disparaît, rien ne mène à la suivante ; aucun déplacement du focus | élément suivant automatique, focus sur le suivant (R6-1, R6-13) | grand |
| Aucun raccourci hors la frise du contrôle | 2.1.1 (tout au clavier) puis accélérateurs visibles et coupables (R6-12, R6-14) | grand pour les raccourcis ; conformité 2.1.1 non testée |
| File au troisième écran du cockpit ; vue d'équipe avant la liste au Suivi | le travail et l'urgent en haut (R6-34) ; « file en tête » déjà décidé | grand |
| Ligne ≈ 150 px, 4-5 visibles pour 393 | 24 à 64 px (R6-15) | grand |
| Six boutons + « Arrêter la cadence » sous chaque ligne | 1-2 actions en clair (R6-17) | grand |
| Nombre sans libellé ; « En retard » affiché deux fois | chiffre avec contexte, pas de doublon (R6-35, R6-38) | moyen |
| Clic sur le nom quitte la file, sans retour | panneau non modal, liste conservée (R6-6) | grand |
| « Appeler » déplie le script, « Composer » tout en bas ; numéro absent de la ligne | reconnaissance : l'information utile visible (R6-26) ; `tel:` peu utile au bureau (R6-33) | grand |
| Reporter : panneau, type, date, heure 09:00, confirmer | moments en un geste + date précise (R6-28) | grand |
| Deux chemins pour le rappel convenu (« Reporter » et « Plus tard… ») | cohérence et normes (heuristique 4, non détaillée ici) | moyen |
| Chaque réponse du script écrit la fiche avec un message | statut visible (heuristique 1) : conforme ; messages à annoncer (4.1.3) | faible, annonce non vérifiée |
| Annulation : liste limitée à la session ; 24 h au Suivi | annulation retrouvable (R6-10) | faible : existe, à unifier et montrer |
| Erreur « Indisponible » sans « Réessayer » (file, Suivi) ; rafraîchissement raté conserve les lignes | erreur avec issue (R6-22) | moyen ; le second point est déjà bon |
| Même phrase vide pour « rien » et « tout filtré » | vide qui dit pourquoi (R6-20) | moyen |
| Aucun état hors ligne ; seule la note de « Fait » est gardée en brouillon | dire l'état, ne pas perdre la saisie (R6-22, R6-23) | moyen |
| Modification par un autre : rien relevé dans les lectures | bandeau / présence (R6-24) | non vérifié ; faible à 1-3 personnes |
| 598 Ko et 3,7 s pour 393 lignes (essai) | ≈ 1 s pour garder le fil (R6-21) | grand, à mesurer en production |
| Aucune adaptation mobile de la ligne ni du script ; boutons 32 px | 44-48 px au doigt (R6-30) | grand |
| Bandeau de contrôle : chiffres et listes, liens vers la fiche seulement | liste derrière le chiffre, avec action (R6-35) | moyen |
| La phrase des exceptions ignore les veilles échues | exceptions complètes et visibles (R6-34) | faible, défaut précis (02-ecrans §1.2) |

---

## 6. Non couvert

- Utilisabilité mesurée « une à la fois contre liste » pour une file commerciale : aucune étude trouvée.
- Critique sourcée d'une note unique de discipline : aucune trouvée (requêtes : « Stephen Few … single composite score »,
  « employee performance monitoring composite score harms motivation »).
- Missive, Height, Aircall, Pipedrive, Superhuman « auto-advance », Material Design 3 : non lus.
- Arabe et saisie de droite à gauche, fatigue visuelle sur une journée, thème sombre : non traités.
- Aucun écran des produits cités n'a été regardé (documentation seulement).

**Recherches web utilisées : 17 sur 30.**

## 7. Zones encore minces (pour le round 2)

1. (Fonctionnalités) À quoi ressemble à l'écran une file avec enchaînement dans un produit commercial pour petite équipe
   (Close, Pipedrive, Attio) : vidéo ou capture officielle, gestes comptés.
2. (Fonctionnalités) Comment traiter en lot des messages déjà envoyés sans fabriquer de faux « faits » ?
3. (Fonctionnalités) Quand une réponse arrive (WhatsApp, appel manqué), quels outils réveillent l'étape reportée et
   comment l'affichent-ils ?
4. (Facilité) Existe-t-il une étude mesurée liste contre élément unique pour des tâches répétitives de bureau ?
5. (Facilité) Retour d'appel sur mobile web ou PWA : quels produits ouvrent la saisie d'issue sans application native ?
6. (Facilité) Raccourcis sur clavier AZERTY : quelles lettres sûres, que font les produits français ?
7. (Facilité) Confirmer contre annuler pour une saisie qui alimente un contrôle de direction : source sur les données
   fausses par clic unique.
8. (Beauté) Hauteur et composition réelles d'une ligne de file chez Linear, Front, Attio : mesures sur page officielle.
9. (Beauté) Code couleur du retard sans rouge partout : sources et exemples (contraste WCAG compris).
10. (Tableau de bord) Sources sur les effets d'une note unique ou d'un classement dans une équipe de 1 à 3 personnes.
