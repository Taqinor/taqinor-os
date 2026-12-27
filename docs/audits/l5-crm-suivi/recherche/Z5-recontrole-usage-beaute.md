# Z5 — Recontrôle, page lue, de R6 (facilité) et R7 (beauté), et d'un échantillon de R4 (études)

Lu le 27/12/2026 par un contrôleur neuf, qui n'a écrit aucun des trois rapports. 0 recherche web sur 25, 60 lectures de page
sur 60 (deux essais ratés, deux refus et deux relectures en texte brut compris). Aucun fichier de code touché.

## Comment lire ce fichier

- **CONFIRMÉE** : la page dit bien cela. **DÉFORMÉE** : la page dit autre chose, ou le rapport en tire trop.
  **INTROUVABLE** : page absente ou muette. **NON LISIBLE** : le site a refusé la lecture, je n'ai pas insisté.
- **[L]** = page rendue par l'outil de lecture, à qui le passage exact a été demandé. **[T]** = texte intégral relu.
  **[C]** = vérifié dans le code du dépôt. Un verdict [L] est un peu moins solide.
- **Écart avec la consigne, assumé** (comme dans Z1) : elle demandait une citation par constat. La règle de droit d'auteur de
  ma session en autorise une seule, gardée pour la correction la plus importante (R6-9). Ailleurs, la colonne dit où regarder
  dans la page et ce qu'elle dit, reformulé.
- Un verdict porte sur ce que dit la PAGE. Aucun produit n'a été ouvert, aucun écran de l'ERP n'a été regardé.
- Toutes les lectures sont du 27/12/2026 ; la date entre parenthèses est celle de la page, quand elle l'affiche.

## 1. R6 — facilité d'usage

| N° | Ce qu'il affirme | Verdict | Ce que la page dit, et la correction | Adresse |
|---|---|---|---|---|
| R6-1 | Zendesk « Play » : envoyer passe au suivant, « Skip » sans effet, tickets occupés sautés, vue rafraîchie toutes les 5 min | CONFIRMÉE [L] | Tout y est, y compris l'option pour rester sur le ticket. En fin de vue, retour au premier | support.zendesk.com/hc/en-us/articles/9186492658714 |
| R6-2 | Le mode imposé « retire la liste à l'agent » ; motif de saut facultatif | DÉFORMÉE [L] | L'agent garde la liste de SES tickets ; ce sont les autres vues qui s'ouvrent directement en lecture. Motif facultatif : exact ici, mais la page de R6-1 dit que l'administrateur peut l'exiger | …/articles/4408825479066 |
| R6-3 (Close) | « Next Lead », plus ancien d'abord, trois onglets | CONFIRMÉE [L] | Tri modifiable ; pas de recherche dans la boîte | help.close.com/docs/inbox |
| R6-3 (HubSpot) | Flèches pour passer et revenir, report dans la barre | CONFIRMÉE [L] | **Précision qui compte : rien n'avance tout seul.** Après « terminé », il faut cliquer la flèche. Siège payant exigé | knowledge.hubspot.com/tasks/complete-tasks |
| R6-4 | Linear : 1, 2, 3, H ; la veille se lève à l'échéance ou à la première activité | CONFIRMÉE [L] | La page ne dit PAS que l'élément suivant s'ouvre. Page « inbox » non rouverte | linear.app/docs/triage |
| R6-6 | Panneau latéral non modal pour garder la liste | CONFIRMÉE [L] | Une fenêtre modale cache les lignes voisines ; le panneau les laisse visibles. Partie Apple non rouverte | nngroup.com/articles/data-tables/ (03/04/2022) |
| R6, contre-argument 1 | Pas d'enchaînement rigide | CONFIRMÉE [L] | Règle 3 : sauter, revenir en arrière, sans perdre l'avancement | nngroup.com/articles/complex-application-design/ (08/11/2020) |
| R6, contre-argument 2 | Ordre imposé « faciles d'abord » : meilleure qualité ; cacher la file ne change rien à la longue | CONFIRMÉE [L] | **Oubli** : quand c'est la personne qui CHOISIT de faire le facile d'abord, le résultat est moins bon que dans l'ordre d'arrivée | arxiv.org/abs/2607.28820 (30/07/2026) |
| R6-9 | NN/g « réserve la confirmation aux actions les plus dangereuses et rares » | **DÉFORMÉE [T]** | La phrase vise les confirmations INHABITUELLES (faire taper un mot avant d'effacer), pas toute confirmation : « nonstandard response options have to be reserved for the most dangerous and rare actions ». La règle ordinaire : confirmer ce qui a des conséquences sérieuses, jamais la routine, et offrir l'annulation | nngroup.com/articles/confirmation-dialog/ (18/02/2018, revu 07/08/2026) |
| R6-10 (messages) | Un message qui disparaît peut être manqué ; garder l'action ailleurs | CONFIRMÉE [L] | Plus fort que le rapport : l'auteur DÉCONSEILLE en général un bouton « Annuler » dans un message éphémère, sauf si le même geste existe ailleurs | scottohara.me/blog/2019/07/08/a-toast-to-a11y-toasts.html |
| R6-11 (Gmail) | j = plus ancien, k = plus récent, e, x, ? ; à activer | CONFIRMÉE [L] | Aussi : z annule, b met en veille, # supprime | support.google.com/mail/answer/6594 |
| R6-11 et §3-1 (Intercom) | J = précédent, K = suivant (sens inverse) ; Z = reporter ; modifiables | CONFIRMÉE [L] | Chez Gmail Z annule, chez Intercom Z reporte : ne pas prendre Z seul pour une des deux choses sans l'écrire | intercom.com/help/en/articles/6272267 |
| R6-12 (2.1.4) | Raccourci d'une seule lettre : le couper, le réaffecter, ou l'activer au focus seulement | CONFIRMÉE [L] | Niveau A ; une seule des trois suffit | w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html |
| R6-12 (2.4.11) | L'élément focalisé ne doit pas être entièrement caché par un bandeau collant | CONFIRMÉE [L] | Niveau AA ; un recouvrement partiel est admis | …/focus-not-obscured-minimum.html |
| R6-12 (2.5.8) | Cible de 24 × 24 px ou espacement équivalent | CONFIRMÉE [L] | AA. La page conseille 44 × 44 (critère 2.5.5) pour les commandes importantes | …/target-size-minimum.html |
| R6-13 | Après suppression d'une ligne, focus sur la suivante | CONFIRMÉE [L] | Rubrique « Persistence of focus » ; sinon le navigateur renvoie au corps de page | w3.org/WAI/ARIA/apg/practices/keyboard-interface/ |
| R6-14 | Raccourci écrit près de la commande, infobulle, liste complète en dernier | CONFIRMÉE [L] | Jamais le seul chemin ; pour les gestes répétés | nngroup.com/articles/ui-accelerators/ (18/10/2024) |
| R6, contre-argument clavier | Même des habitués n'adoptent pas les raccourcis | NON LISIBLE | Page « Access Denied » d'un filtre anti-robot. Pas insisté | hal.sorbonne-universite.fr/hal-03537963 |
| R6-15 | Carbon : 24, 32, 40, 48, 64 px ; la plus haute pour deux lignes de contenu | CONFIRMÉE [L] | Lu dans le fichier source public du site (le nom du site ne se résolvait pas, deux essais). 64 px est donc la valeur prévue pour deux lignes ; 56 px n'y figure pas | raw.githubusercontent.com/carbon-design-system/carbon-website/main/src/pages/components/data-table/style.mdx |
| R6-16 | Première colonne lisible, ordre d'importance, en-tête figé, surlignage | CONFIRMÉE [L] | En-tête figé quand le tableau dépasse l'écran | nngroup.com/articles/data-tables/ |
| R6-17 | Une ou deux actions en clair ; au-delà, serré ou caché | CONFIRMÉE [L] | Le reproche fait aux rangées d'actions vise des ICÔNES SANS LIBELLÉ. Quatre boutons écrits ne sont ni recommandés ni condamnés par la page | même page |
| R6-18 | Une option seulement quand elle concerne l'élément en cours | CONFIRMÉE [L] | Règle 6 de l'article. Page « progressive-disclosure » non rouverte | nngroup.com/articles/complex-application-design/ |
| R6-19 | Deux densités, confortable par défaut ; compacte parfois écrasante | CONFIRMÉE [L] | Le choix revient à l'utilisateur ; la page dit aussi que le compact peut ralentir la lecture | cloudscape.design/foundation/visual-foundation/content-density/ |
| R6-20 | Vide : dire le statut et le geste suivant ; jamais « rien » pendant le chargement | CONFIRMÉE [L] | Règles 1 à 3 de l'article | nngroup.com/articles/empty-state-interface-design/ (19/09/2021) |
| R6-21 (squelette) | Pour une page entière ; pas de « cadre seul » | CONFIRMÉE [L] | Ajout : sous 1 s, ne rien montrer ; au-delà de 10 s, barre de progression | nngroup.com/articles/skeleton-screens/ (revu 02/09/2026) |
| R6-23 | Hors ligne : dire l'état, ne pas bloquer, mettre en file | CONFIRMÉE [L] | Ajout : éviter le mot « hors ligne », dire ce qui se passe et ce qui est gardé | web.dev/articles/offline-ux-design-guidelines |
| R6-25 | Retirer la ligne avant la réponse du serveur : « non fondé par une source reconnue » | **DÉFORMÉE [L]** | Une page que R7 a lue le recommande : mettre à jour tout de suite si le succès est probable, puis revenir en arrière ou offrir l'annulation en cas d'échec. Le contre-argument de R6 reste valable | vercel.com/design/guidelines |
| R6-30 (NN/g) | 1 cm × 1 cm au moins | CONFIRMÉE [L] | Fondé sur une étude de 2006 (pouce, une main) | nngroup.com/articles/touch-target-size/ (05/05/2019) |
| R6-30 (Android) | 48 dp, 8 dp d'écart | CONFIRMÉE [L] | — | support.google.com/accessibility/android/answer/7101858 |
| R6-30 (Apple) | 44 pt par défaut, 28 pt au minimum | CONFIRMÉE [L] | Sur ordinateur : 28 et 20 pt | developer.apple.com, données de la page « Accessibility » |
| R6-30 (chez nous) | Boutons `sm` : 32 px, 28 en compact | CONFIRMÉE [C] | 2rem et 1,75rem ; rien ne les agrandit au doigt dans `tokens.css` | frontend/src/design/tokens.css:658 et :671 ; frontend/src/ui/Button.jsx:44 |
| R6-31 | Balayage : peu découvrable, attendu comme destructeur, jamais seul | CONFIRMÉE [L] | **La page va plus loin** : réserver le balayage aux gestes qui suppriment. « Balayer = fait » va contre elle | nngroup.com/articles/contextual-swipe/ (12/02/2017) |

## 2. R7 — beauté

| N° | Ce qu'il affirme | Verdict | Ce que la page dit, et la correction | Adresse |
|---|---|---|---|---|
| R7-1 | Close : à traiter, fait, à venir ; plus ancien d'abord | CONFIRMÉE [L] | « Fait » montre ce qui est terminé récemment | help.close.com/docs/inbox |
| R7-2 | « Next Lead » | CONFIRMÉE [L] | — | même page |
| R7-3 | Tout solder ou reporter depuis la fiche | CONFIRMÉE [L] | Seulement depuis la fiche, pas depuis la liste | même page |
| R7-4 | Todoist : section du retard repliable, retard qui fait paniquer | CONFIRMÉE [L] | 31/03/2023 ; ordinateur et navigateur seulement | todoist.com/help/articles/whats-new-january-december-2023-PxOOr1WEV |
| R7-5 | Pipedrive : carte rouge après N jours, réglé par étape | CONFIRMÉE [L] | Ne regarde pas la prochaine activité prévue : une affaire planifiée peut quand même devenir rouge. À ne pas copier | support.pipedrive.com/en/article/the-rotting-feature |
| R7-6 | Annuler plutôt que confirmer ; trop confirmer émousse | CONFIRMÉE [T] | R7 lit cette page plus juste que R6. Nuance : la page veut l'annulation EN PLUS de la confirmation des actes graves | nngroup.com/articles/confirmation-dialog/ |
| R7-20 | Refonte de Front : la plainte dominante est les actions cachées (≈ 20 auteurs) | CONFIRMÉE [L] | Mon recomptage sur 4 pages : 15 auteurs pour les actions cachées, 5 densité, 3 contraste, 2 couleur, 3 éloges (dont 2 à demi). Page 5 non rouverte : « environ 20 » plausible, non prouvé. L'ordre des thèmes tient | community.front.com, annonce 2812 pages 1 à 3 ; fil 2906 |
| R7-21 | Actions au survol difficiles à découvrir | CONFIRMÉE [L] | Même reproche pour un menu générique, avec un risque d'accessibilité | nngroup.com/articles/data-tables/ |
| R7-24 | Attente : montrer après 150-300 ms, tenir 300-500 ms | CONFIRMÉE [L] | — | vercel.com/design/guidelines |
| R7-26 | États vides : accueillants, une action principale, pas de ton joueur sur une erreur | CONFIRMÉE [L] | Le ton accueillant vaut si la fonction n'a jamais servi ; si c'est vide pour l'instant, expliquer pourquoi | primer.style/product/ui-patterns/empty-states/ |
| R7-27 | Pas de message de succès si le résultat se voit | CONFIRMÉE [L] | **Oubli** : l'état doit quand même être dit aux lecteurs d'écran | primer.style/product/ui-patterns/notification-messaging/ |
| R7-30 | Linear : navigation assombrie, bordures adoucies, gris plus chaud, moins d'icônes | CONFIRMÉE [L] | Aucune hauteur de ligne ni aucun contraste publié : on ne peut pas en tirer de mesure | linear.app/now/behind-the-latest-design-refresh (12/03/2026) |
| R7-33 | Le clair se lit mieux ; pas d'écart de fatigue | CONFIRMÉE [L] | **Incomplet** : le même article cite un essai (7 personnes) où le clair s'accompagne d'un signe lié à la myopie, et dit que le clair ne gagne que la nuit dans une autre étude. Conclusion de la page : ne pas imposer le sombre, toujours le proposer | nngroup.com/articles/dark-mode/ (02/02/2020) |
| R7-34 | Superhuman : cinq gris, blanc à 90 %, pas de noir pur, accents plus saturés | CONFIRMÉE [L] | C'est l'éditeur qui parle de lui | blog.superhuman.com/how-to-design-delightful-dark-themes/ (10/10/2019) |
| R7-35 (1.4.3) | 4,5:1 ; grand texte 3:1 dès 24 px, ou 18,5 px gras | CONFIRMÉE [L] | Pas d'arrondi permis | w3.org/WAI/WCAG22/Understanding/contrast-minimum.html |
| R7-35 (1.4.11) | 3:1 pour les composants ; bordure seulement si elle est le seul indice | CONFIRMÉE [L] | La page ne parle pas des bordures de carte ni des séparateurs : c'est une déduction | …/non-text-contrast.html |
| R7-35 (APCA) | Lc 90, 75, 60, 45, 30 ; WCAG 2 surestime les couleurs sombres | CONFIRMÉE [L] | **Oubli utile** : Lc 15 est le minimum d'un séparateur ; dessous, le tenir pour invisible | github.com/Myndex/SAPC-APCA, « APCA in a Nutshell » |
| R7-36 (chiffres) | Tableau de contrastes de nos jetons | CONFIRMÉE [C] | Les 14 valeurs retrouvées à l'identique (voir §4) | tokens.css |
| R7-36 (même or) | En sombre, `--warning` = `--primary` | CONFIRMÉE [C] | Lignes 505 et 523 ; l'anneau de focus aussi (576) | tokens.css |
| R7-36 (conclusion) | « Tout le texte passe AA », « le problème n'est pas la couleur du texte » | **DÉFORMÉE [C]** | Faux dans la file elle-même, en thème clair : deux liens de 12 px utilisent la couleur de remplissage au lieu de la couleur de texte (voir §4) | RelancesDuJourWidget.jsx:200 et :397 |
| R7-40 (1.4.1) | Jamais la couleur seule | CONFIRMÉE [L] | Niveau A. Un écart de clarté de 3:1 peut suffire, sauf si le sens dépend d'une couleur précise (rouge = mauvais) | …/use-of-color.html |
| R7-40 (daltonisme) | 8 % des hommes d'ascendance européenne ; vermillon ; pas de texte rouge sur fond sombre | CONFIRMÉE [L] | La page donne aussi 5 % (Asie) et 4 % (Afrique) ; aucun chiffre pour le Maroc | jfly.uni-koeln.de/color/ |
| R7-41 | Un seul repère rouge sur un tableau gris | CONFIRMÉE [T] | Texte exact retrouvé ; critique des jauges et feux aussi | PDF de Few, blogs.ischool.berkeley.edu (2007) |
| R7-50, consignes Vercel | Chiffres tabulaires ; rayon enfant ≤ parent ; préférence pour APCA | CONFIRMÉE [L] | Ajout : cible de 24 px sur ordinateur, 44 px sur téléphone | vercel.com/design/guidelines |
| R7-51 | Un chiffre sans contexte ne dit rien ; petite courbe, barre à repère | CONFIRMÉE [T] | — | PDF de Few |
| R7-60 | 100 ms ; 200-300 ms ; 100 à 500 ms au total ; sortie plus courte | CONFIRMÉE [T] | À 500 ms, la page dit que cela pèse déjà ; elle vise plutôt 400 au plus | nngroup.com/articles/animation-duration/ (09/02/2020) |
| R7-62 | Le message éphémère ne doit pas être le seul chemin | CONFIRMÉE [L] | Aucune durée en secondes dans la page : R7 avait raison de le dire | m1.material.io/components/snackbars-toasts.html |
| R7-70 | Isoler noms et notes : `dir="auto"` ou `bdi`, pas `bdo` | CONFIRMÉE [L] | `dir="auto"` si un élément serre déjà le texte ; `bdi` sinon | w3.org/International/articles/inline-bidi-markup/ |
| R7-71 | Arabe : pas d'interlettrage, pas de justification, interligne ≥ 1,5, Noto Kufi | **DÉFORMÉE [L]** | Interlettrage et justification : exacts, pour le corps du texte. Mais l'interligne 1,5 n'est pas propre à l'arabe (exemple donné en latin), et **la page conseille 16 px au minimum**, ce que R7 tait alors qu'il propose 15 et 13 px | designsystem.gov.ae/guidelines/typography |
| §4.2 (Todoist) | Abandon du bandeau rouge, « raison non donnée » | CONFIRMÉE [L] | Le bandeau prenait la couleur de thème choisie ; la page parle d'une mise en page simplifiée. Rien sur le retard | même page que R7-4 |
| §5 (Carbon) | Texte 14/400, en-tête 14/600, ligne « md » 40 px | CONFIRMÉE [L] | — | même source que R6-15 |

## 3. R4 — études (échantillon)

| N° | Ce qu'il affirme | Verdict | Ce que la page dit | Adresse |
|---|---|---|---|---|
| R4-1 | 5 min contre 30 : 100 fois et 21 fois ; ne mesure pas la vente ; 6 entreprises, 3 ans, plus de 15 000 prospects | CONFIRMÉE [T] | Tous les chiffres et l'aveu y sont | content.marketingsherpa.com/…/LeadResponseManagementReport.pdf (2007) |
| R4-2 | 495 réponses ; environ -4 % et -2 % par palier | CONFIRMÉE [T] | Partie 1 du rapport | même PDF |
| R4-8 (S1) | Après 20 h, chaque appel de plus nuirait à la qualification | CONFIRMÉE [T] | Il s'agit de 20 HEURES après l'arrivée de la demande, pas de « 20 h » du soir : écrire « vingt heures après » | même PDF |
| R4-9 (80 %) | Sondage de 1942, moins de 40 personnes | CONFIRMÉE [L] | — | smei.org/sales-statistics/ |
| R4-9 (70 %) | Repris de travaux antérieurs, pas mesuré | CONFIRMÉE [T] | — | opus.lib.uts.edu.au/…/2-s2.0-84873283649.pdf |
| R4-11 (S1) | 16-18 h : +114 % ; mercredi-jeudi contre mardi : +49,7 % | CONFIRMÉE [T] | — | PDF de R4-1 |
| R4-13 | SMS avant l'appel, 9 000 mobiles | NON LISIBLE | Page de contrôle du navigateur. R4 dit l'avoir lue ; je ne peux ni confirmer ni infirmer | pmc.ncbi.nlm.nih.gov/articles/PMC4769066/ |
| R4-15 | Le contrôle par le responsable va avec moins de suivi (-0,89), surtout chez les expérimentés (-0,55) ; 461 commerciaux | CONFIRMÉE [T] | Chiffres exacts. **À garder à côté** : le contrôle ne diminue que le suivi des demandes venues du marketing, pas de celles que le commercial trouve seul. Presque toutes les nôtres viennent de la publicité | même PDF que 70 % |
| R4-22 | File plus riche : 8 points de plus de dossiers rendus, appels 13 % plus courts, 4,5 points de moins de signatures | CONFIRMÉE [L] | Le résumé dit environ 5 points ; la file s'enrichit parce qu'une IA a pris les dossiers tièdes | arxiv.org/abs/2610.25603 |
| R4-24 (Duke) | 237 personnes ; trois lots par jour ; tout couper rend anxieux | CONFIRMÉE [L] | La notice se contredit sur la productivité (meilleure, puis moindre) | scholars.duke.edu/publication/1402953 |
| R4-26 (S21) | 25 études, 101 effets, 3 025 personnes, g = 0,12 | CONFIRMÉE [T] | Les sous-groupes (0,21 ; 0,35 ; 0,06) aussi | uni-muenster.de/…/2019_thielsch_et_al.pdf |

## 4. Les deux contrôles dans le dépôt

**1. Même or en sombre : VRAI.** `frontend/src/design/tokens.css:505` donne `--primary: oklch(85.9% 0.0961 89)` et
`tokens.css:523` donne `--warning: oklch(85.9% 0.0961 89)`, dans le bloc `.dark` ouvert ligne 487. Suivent la même valeur :
`--primary-text` (510), `--warning-text` (527) et **`--ring`, l'anneau de focus (576)**. En clair les deux valeurs diffèrent
(lignes 82 et 111 : `#e8b54a` et `#c8870f`), mais restent deux ors, à 1,61:1 l'un de l'autre.

**2. Bordure de carte en sombre, environ 1,5:1 : VRAI.** `--border: oklch(33% 0.03 270)` (`tokens.css:574`) sur
`--card: oklch(19.3% 0.028 270)` (`tokens.css:500`). Recalcul en Python : **1,50:1**. Sur le fond de page (496) : 1,59:1. En
clair : 1,29:1. Les autres valeurs du tableau de R7 retombent à l'identique (texte 15,52 et 18,10 ; secondaire 8,99 et 5,81 ;
or 11,97 et 1,89 ; rouge 5,56 et 5,70 ; vert 6,70 et 6,50 ; carte sur fond 1,06).

**Trouvé en vérifiant, contre la conclusion de R7 (lu dans le code, pas vu à l'écran) :**
- `RelancesDuJourWidget.jsx:397` : le lien « Voir le suivi » est en `text-primary`, 12 px. En thème clair sur carte blanche :
  **1,89:1**, pour 4,5 exigés. Il fallait `text-primary-text`.
- `RelancesDuJourWidget.jsx:200` : « N cadences échues à clore » est en `text-warning`, 12 px. En clair : **3,03:1**. Il
  fallait `text-warning-text` (6,06:1).
- `CockpitEquipePage.jsx:43` : même usage de `text-warning` ; taille du texte non vérifiée.
- En sombre, ces deux liens de la même file, l'un pour naviguer, l'autre pour alerter, sont exactement de la même couleur.

**Complément APCA** (R7 ne l'avait pas mesuré ; formule 0.0.98G recopiée de mémoire, trois valeurs témoins retrouvées, donc
indicatif) : en sombre sur carte, texte 95, secondaire 62, **vert 48, rouge 41** ; la bordure est sous le plancher de 15. Donc
rouge et vert passent WCAG AA mais restent faibles pour du petit texte sur fond sombre : écrire le mot en clair, garder la
couleur pour l'icône.

## 5. Constats qui tombent ou qui changent

**Tombe**
1. R7-36, conclusion « tout le texte passe AA » : deux liens de la file ne passent pas en thème clair.
2. R6-25 « non fondé » : une source existe (Vercel). La décision reste ouverte, mais plus au motif qu'aucune source ne le dit.

**À réécrire**
3. **R6-9** : NN/g ne dit pas de réserver toute confirmation aux cas rares. Version juste : pas de confirmation sur la routine ;
   confirmation simple pour ce qui a des conséquences sérieuses ; geste inhabituel pour le très dangereux seulement.
   « Pas de réponse » en un clic avec « Annuler » reste bien fondé ; « Client refuse » et « Arrêter la cadence » restent confirmés.
4. **R6-2** : l'agent garde la liste de ses tickets.
5. **R7-71** : ajouter 16 px au minimum. Un nom arabe à 15 px et une note à 13 px sont sous ce conseil ; la page admet
   moins si le contexte l'exige. L'interlettrage vit aussi chez nous dans les petits textes (`--text-small-ls` 0,005em et
   `--text-caption-ls` 0,02em, `tokens.css:314-315`), pas seulement dans `.text-eyebrow` et les titres : le neutraliser là aussi.

**Vrais, mais à compléter avant d'en faire une exigence**
6. **Avance automatique** (R6-1, R6-3, R7-2) : parmi les pages rouvertes, seul Zendesk avance tout seul. HubSpot demande un clic,
   Close un bouton, Linear ne le dit pas. L'idée tient par la règle de focus (R6-13), pas par un usage général.
7. **Boutons visibles** : R6 (idée 4) en veut deux, R7 (idée 1) quatre. La page NN/g ne tranche pas : elle critique les icônes
   sans libellé et les menus. Les plaintes contre Front penchent pour garder les gestes fréquents visibles. À trancher par
   un essai à l'écran, avec la largeur réelle.
8. **Hauteur 56-64 px** : 64 est la valeur publiée pour deux lignes ; 56 est une déduction (R7 l'écrit « goût »).
9. **Balayage** (R6-31) : si l'on suit la page, pas de « balayer = fait » du tout.
10. **« Annuler » dans un message éphémère** (R6-10, R7-62) : seulement si le même « Annuler » existe ailleurs à l'écran.
11. **Clair ou sombre** (R7-33) : laisser le choix ; l'argument santé n'est pas à sens unique.
12. **R4-15** : l'effet négatif du contrôle porte justement sur les demandes venues du marketing, c'est-à-dire les nôtres.

## 6. Ce qui n'a pas été contrôlé

- **R6** : R6-5 (Front, Gmail Android), R6-7 et R6-8 (Webex, Close, Google, HubSpot mobile), les durées de R6-10 (Superhuman, Gmail,
  Todoist), Linear « inbox », Todoist, Close, GitHub et Superhuman dans R6-11, les critères 2.1.1, 2.4.3, 2.4.7 et 4.1.3, les seuils de
  0,1 / 1 / 10 s, R6-22, R6-24, R6-26 à R6-29, R6-32, R6-33, R6-34 (le PDF de 2005 ; un autre texte du même auteur, relu,
  va dans le même sens), R6-35 à R6-40. **Dates en un geste (R6-28) et retour d'appel (R6-33) touchent l'écran** et restent à revoir :
  le plafond de lectures était atteint.
- **R7** : R7-7, R7-22, R7-23 (extrait), R7-25, R7-31 (dont « 98 variables »), R7-32, R7-42 (goût), R7-61, R7-72, l'étude de 2025 sur
  tablette, Stripe, Things, Raycast, Attio, Atlassian, shadcn, tailles Primer ; page 5 du fil Front.
- **R4** : R4-3 à R4-7, R4-10, R4-12, R4-14, R4-16 à R4-21, R4-23, R4-25, R4-27.
- **Dans le code** : le rendu réel (survols, opacités, fonds superposés), et les autres écrans du module.

**Sites non lus** : hal.sorbonne-universite.fr (filtre anti-robot) ; pmc.ncbi.nlm.nih.gov (contrôle du navigateur) ;
carbondesignsystem.com (nom non résolu, deux essais ; lu par son dépôt public officiel). Rien n'a été contourné.

**Texte adressé à une IA** : je n'en ai relevé aucun dans les pages rouvertes. La page Linear de 2024, que R7 signale pour
cela, n'a pas été rouverte.

## 7. Comptes

| Verdict | R6 | R7 | R4 | Total |
|---|---|---|---|---|
| CONFIRMÉE | 28 | 29 | 10 | **67** |
| DÉFORMÉE | 3 | 2 | 0 | **5** |
| INTROUVABLE | 0 | 0 | 0 | **0** |
| NON LISIBLE | 1 | 0 | 1 | **2** |
| Total | 32 | 31 | 11 | **74** |

Les constats de R4 sont les plus exacts. Dans R6 et R7, les erreurs vont dans le même sens que celles vues par Z1 : une
phrase vraie pour un cas étroit, écrite comme une règle générale.

## 8. Thèmes nouveaux rencontrés en chemin

1. **La maison a déjà un gabarit de liste.** Le module Tâches fixe dans `tokens.css:420-429` une ligne de 52 px, une cible de
   44 px et une méta à 14 px. Ni R6 ni R7 ne le citent, et ils proposent autre chose (56-64 px, méta 13 px). À trancher : s'aligner,
   ou dire pourquoi la file diffère.
2. **Couleur de remplissage prise pour une couleur de texte.** Le défaut du §4 est une famille : deux autres modules
   l'ont déjà corrigé chez eux (`styles/calepinage/50-coque-atelier.css:917`, `styles/chantiers/67-ma-journee.css:293-294`). Une
   garde automatique vaudrait mieux qu'une correction par écran.
3. **L'anneau de focus est du même or** que l'action et l'alerte en sombre : l'avance automatique du focus se verrait mal sur
   un bouton doré.
4. **Le choix « facile d'abord » fait par la personne** donne de moins bons résultats que l'ordre d'arrivée (prépublication, pas
   de la vente) : un argument de plus pour un ordre servi par l'outil.
5. **Le mot « hors ligne »** est du jargon selon web.dev : dire « Vos gestes partiront au retour du réseau ».
6. **La touche Z** annule chez Gmail et reporte chez Intercom : si l'on ajoute des raccourcis, écrire la lettre sur le bouton.
