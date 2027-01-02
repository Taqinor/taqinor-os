# Jugement téléphone — L5 CRM suivi commercial, groupe 10

Le 2 janvier 2027, 10 h 38 – 11 h 28. 390 × 844, Chromium mobile et WebKit (moteur de Safari, pas un vrai iPhone), clair et sombre, compte commercial.
Captures : `C:\Users\kasri\AppData\Local\Temp\claude\s\667202303875\scratchpad\essai-g10\tel\cap\` (noms ci-dessous sans le chemin).

## Verdict : PAS PRÊT

Les trois bloquants d'avant sont levés dans les deux moteurs. Mais il y en a un nouveau dans WebKit : le formulaire qui demande la date s'ouvre hors de l'écran (N1).

## A. Bloquants

### N1 (NOUVEAU, BLOQUANT) — WebKit : le formulaire de date s'ouvre hors de l'écran
Pas :
1. WebKit, 390 × 844, /crm/relances, une ligne d'appel, ouvrir le « Script d'appel ».
2. Toucher « À rappeler le… » (ou « Visite acceptée », ou « Autre issue »).
3. Le panneau se ferme. L'écran montre d'autres clients, sans aucun signe. Le formulaire est ouvert au-dessus : champ de date de y −370 à −326, « Confirmer » de −168 à −124, fin de la ligne à −88.

Attendu : le champ de date sous les yeux, comme dans Chromium (date de y 446 à 490).
Vu 6 fois sur 6 pour « À rappeler le… » (étapes 243, 231, 235, clair et sombre), 2 sur 2 pour « Visite acceptée », 3 sur 3 pour « Autre issue » (champ de note y −294 à −228).
Conséquence : le commercial peut croire son rappel noté ; rien n'est écrit.
Captures : `06-date1-243-rappel-webkit-dark.png`, `06r-231-1-webkit-light.png`.

### Les trois anciens
| | État | Mesure |
|---|---|---|
| B1 date avant d'enregistrer | LEVÉ, deux moteurs, rejoué deux fois | 0 écriture avant la date ; ensuite un seul envoi avec `rappel_le` et `rappel_heure`. Mais voir N1. |
| B2 bandeau « Annuler » visible | LEVÉ, deux moteurs | bandeau y 571–697 (jusqu'à 499–697 quand le texte est long), « Annuler » 643–687, sans défiler. « Annuler » remet l'étape et la fiche (retour à « Nouveau »). |
| B3 première ligne du cockpit sous 420 | LEVÉ | 310–414 dans les deux moteurs et les deux thèmes. Nom de 49 lettres (réponse du serveur modifiée par mon script) : 310–**424**, 4 px de trop, et nom coupé « … » dans le cockpit ; sur /crm/relances 302–416, nom entier. `04-long-cockpit-webkit-dark.png` |

## Défauts nouveaux (non bloquants)
- **N2 (moyen) — « Pas sur WhatsApp » est trop loin.** /crm/relances, ligne de message récente, « ⋯ », « Pas sur WhatsApp ». La ligne s'ouvre en grand, la case « Vous n'avez pas ouvert de message WhatsApp pour cette étape — c'est normal si vous avez appelé à la place. » doit être cochée, et « Confirmer » est à y 1343 (un demi-écran plus bas), inactif. De plus ce choix reste ouvert : en touchant ensuite « Classer », « Noter » ou « Confier » sur la même ligne, leur formulaire s'ajoute AU-DESSUS, avec deux boutons « Annuler ». Deux moteurs. `10-horswa-chromium-light.png`, `10-classer-chromium-light.png`
- **N3 (moyen) — une réponse du script refusée par le serveur redevient « choisie » après rechargement.** Toucher « Absent en journée » pendant que le serveur refuse : le message rouge « la réponse n'a pas pu être enregistrée — réessayez » est bien là. Recharger la page : la réponse est toujours marquée choisie, le message rouge a disparu. Le commercial la croit sur la fiche ; elle n'y est pas. Vu avec un vrai refus 502 (WebKit, 11 h 21, fiche 2620) et rejoué avec un refus simulé (Chromium). `13-refus8s-chromium-light.png`, `13-recharge-chromium-light.png`
- **N4 (moyen) — dans la grille du panneau d'appel, la suite de chaque réponse est coupée par « … »** : « Le suivi continue : son étape suivant… », « La prise de contact s'arrête. Aucune… ». Six réponses sur six (celles qui ont une suite). Depuis la ligne, les mêmes textes sont entiers. `13-recharge-chromium-light.png`
- **N5 (petit) — « demain » pour lundi.** « Client joint » noté le samedi 2 depuis le panneau : « Prochaine étape, demain », alors que l'étape est lundi 4.
- **N6 (petit) — écarts de 4 px** dans la ligne ouverte, entre ses gestes (WhatsApp, Pas ouvert, Répondu) et le numéro / « Copier ». Deux moteurs.

## B. Défauts F1 à F9
| | État | Ce que j'ai vu |
|---|---|---|
| F1 | CORRIGÉ | « Pas de réponse. Prochain appel programmé le 4 janvier à 09:00. », aucun faux retard, panneau et ligne, deux moteurs. |
| F2 | CORRIGÉ dans les cas vus | bandeau 571–697, ligne suivante marquée 433–537, ses gestes libres. |
| F3 | CORRIGÉ | une phrase dit pourquoi les réponses sont grisées ; case cochée, elles deviennent actives. |
| F4 | CORRIGÉ dans le cas vu | après « Appel d'ouverture », plus de « WhatsApp prêt » (l'étape suivante est un appel). Le cas où l'étape suivante est un message n'a pas pu être essayé. |
| F5 | CORRIGÉ | 229 et 230 lignes mesurées (deux moteurs) : 132 px au plus (136 avec le titre), 0 au-dessus de 140, 0 nom coupé. |
| F6 | EN PARTIE | titre et pastilles sans chiffre. Mais pendant le chargement et la panne, le cockpit garde « 92 suivis en retard à clore », et au chargement « 462 points à voir ». `04-charge-cockpit-chromium-light.png`, `04-panne-cockpit-webkit-dark.png` |
| F7 | EN PARTIE | la ligne ouverte garde ses gestes (Appeler, Pas joint, Répondu, Reporter), deux moteurs. Mais « Appeler » sur la ligne n'ouvre toujours pas le script (rien après 2,5 s ; WebKit clair étape 243, Chromium sombre étape 251). `05-b-appel-chromium-dark.png` |
| F8 | NON CORRIGÉ | « Ouvrir la fiche » : aucun signe à 200, 600 et 1500 ms dans les deux moteurs ; fiche là à 3 s (Chromium), toujours rien à 3 s et 4,5 s (WebKit), là à 6 s. L'adresse change tout de suite, l'écran non. `10-fiche600-chromium-light.png`, `10-fiche3000-webkit-dark.png` |
| F9 | EN PARTIE | panneau d'appel et onglets : plus d'écart sous 8 px. Reste 4,0 px au cockpit entre les gestes de la première ligne et le titre « En retard ». « Rappels posés à la main » non remesurés. |

## C. Par tâche
| Tâche | Jugement | Mesure |
|---|---|---|
| 176 | PROUVÉ | relances 302–406, cockpit 310–414 ; 6 lignes entières ; 1 seul or ; largeur 390. Réserve : nom très long, 424 au cockpit. |
| 177 | EN PARTIE | 0 cible sous 44 px dans le suivi, les menus et le panneau d'appel. Restent les écarts de 4 px (F9, N6). Seul petit élément à l'écran : « CRM » du fil d'Ariane, 17 × 13 (barre commune, hors suivi). |
| 178 | PROUVÉ | deux touches ; feuille y 189–844 (Chromium), 210–844 (WebKit), sans défiler. |
| 173 | EN PARTIE | trois textes et trois gestes distincts, jamais « c'est fait » en chargement ou en panne. Manque : des chiffres restent (F6) ; « pas à jour » pas vu. |
| 174 | PROUVÉ au téléphone | lignes grises et vraies lignes au même endroit, 0 px : cockpit Chromium (310,4–414,4), relances WebKit (302,4–406,4). |
| 187 | PROUVÉ | « Ce geste a fait passer la fiche de « Nouveau » à « Contacté » (Joint). », panneau et ligne, deux moteurs ; « Annuler » remet « Nouveau ». |
| 142 | PROUVÉ | un geste, un envoi `{"outcome":"non_joint"}`, annulation acceptée ; « WhatsApp » ouvre le message, rien ne part seul. |
| 144 | EN PARTIE | depuis la ligne : suites entières, rien sans date, « Ne plus me contacter » avertit. Dans le panneau : suites coupées (N4) et N1. |
| 145 | EN PARTIE | étape suivante marquée, bandeau qui ne la couvre pas. Mouvement réduit (Chromium) : la hauteur passe de 104 à 63 d'un coup, sans pli. Pas au clavier, sauf le focus : il va sur l'étape suivante dans Chromium, pas dans WebKit. |
| 154 | EN PARTIE | réponse et forme gardées au changement de forme (Chromium) ; réponse, forme et note gardées au rechargement (deux moteurs). Réserve N3. Note pendant le changement de forme : non vue, le panneau se ferme quand la note s'ouvre. |
| 155 | PROUVÉ | script entier ouvert : numéro 61–105, issues visibles au-dessus de la barre (791), 0 or, 0 défilement (WebKit clair). En Chromium sombre, le script n'était pas arrivé (502) : ne compte pas. |
| 167 | EN PARTIE | avant de prendre : « 103 fiches », « 0 / 30 », « 30 sur 103 affichées, dans l'ordre où elles se prennent. », 0 écriture, deux moteurs. Prise, refus et liste changée non essayés. |
| 189 | EN PARTIE | « Pas sur WhatsApp » ne propose jamais Perdu : « Le numéro peut encore s'appeler. » Numéro corrigé non essayé. Trop de gestes (N2). |
| 251 | PROUVÉ | 4 onglets de 27 à 363 px, 44 px de haut, largeur 390. |
| 182 / 213 | PROUVÉ | contraste le plus bas sur ce qui est actif : 4,71 (sombre), 4,78 (clair) ; aucun bloc blanc en sombre ; un seul or. Boutons inactifs 2,9 à 3,5. |
| 138 | EN PARTIE | 1440 × 900, clair et sombre : lignes de 60 px, 10 entières avant de défiler. 1280, 1366 et 1920 non faits ici. |
| 139 | PROUVÉ | gestes selon le canal et l'âge de l'étape ; colonnes alignées sur 229 lignes. |

## D. Régressions
- Largeur 390 partout où j'ai mesuré.
- Aucun 4xx ou 5xx venant du produit. Des 502 du serveur d'essai (mémoire) à 10 h 40, 10 h 49, 11 h 02 – 11 h 08, 11 h 15, 11 h 17 et 11 h 21 – 11 h 27. L'un a refusé une vraie écriture (étape 783) : l'écran a dit « Non enregistré : « Pas de réponse ». Votre saisie est gardée. » avec « Réessayer ». C'est bien.
- Console : ces 502 ; un 401 isolé vers 11 h 09 (session renouvelée seule) ; dans WebKit, des lectures coupées quand mon script change de page. Aucune erreur du suivi lui-même.

### À vérifier
- WebKit, première ouverture : deux fois un écran d'erreur « undefined is not an object (evaluating 'e._result.default') », puis la page se charge. Rejoué 3 fois en laissant la première page finir : 0 fois. Vient sans doute de la vitesse de mon script.

## Ce qui est bon, à ne pas casser
Date demandée avant d'écrire ; bandeau « Annuler » et annulation réelle ; message quand l'étape change ; refus du serveur dit en clair sur la ligne ; lignes alignées et courtes ; liste froide lisible avant de prendre ; panneau d'appel sans défilement.

## Style (à part, ne compte pas dans le verdict)
- Haut d'écran : titres réduits à « C… » et « S… » / « C… ».
- « Équipe : 228 reta… » coupé.
- « 229 relances » d'un côté, « 234 relances à faire » de l'autre : deux écrans, deux comptes sans explication.
- Ligne faite : nom coupé (« CAL93-G ACAL988… »).
- Après « Annuler », aucun mot ne dit que c'est annulé.
- « À rappeler » répond « Prochain whatsapp programmé » pour un client qui demande un appel.

## Étapes et fiches modifiées
- Notées puis annulées (acceptées par le serveur, toutes de nouveau ouvertes, fiches à « Nouveau », relu à 11 h 23) : 233, 235, 237, 243, 251, 663, 675, 682, 692, 698, 705, 791.
- 783 : écriture refusée (502), étape toujours à faire.
- **Fiche 2616 : type de bien mis à « Riad », laissé tel quel.** Fiche 2620 : réponse refusée, rien d'écrit.
- « Composer le numéro » touché sur 243, 251, 675, 698 : l'ERP a noté l'essai, aucun appel réel. Aucun message envoyé.

## Non couvert
- Vrai iPhone et vrai téléphone Android ; clavier à l'écran.
- « WhatsApp prêt » quand l'étape suivante est un message (F4) : l'étape 877 prévue n'était pas dans la liste affichée.
- 167 : prise réelle, refus, liste changée. 189 : numéro corrigé. 145 : clavier dans WebKit avec mouvement réduit.
- « Rappels posés à la main » (F9). Autres comptes que le commercial.
- Nom long : simulé, aucun trouvé sur la première ligne.

