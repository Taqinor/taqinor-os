# Preuves P20 — relecteur neuf, pile servant 2a28c75b2 (sans les corrections des lots 12 et 13)

Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P20/`. Aucune écriture catalogue/réglages société, aucun devis envoyé.

| id | verdict | clauses vues, texte lu | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1345 | PROUVEE | Calepinage 296 (3 zones enregistrées) : quatre clics sur « Voir » dans la liste des pans ; l'en-tête reste « Enregistré à 03:41 » ; 0 écriture brouillon (`PUT .../brouillon/`) et 0 écriture d'enregistrement (`POST .../layout/`, `roof-image`, `DELETE brouillon`) comptées pendant et 8 s après les clics. | `o1b_guide_clair.png`, `o2b_avant.png`, `o3b_0..3.png`, `ob_296.json` | — |
| ACAL1411 | PROUVEE (réserve de libellé) | Visite n° 2 validée (pente 30°) face à un toit 2 pans à 22° enregistré (calepinage 303), onglet `?onglet=reprise-visite` : bandeau « Comparaison à faire à la main », ligne « Motif : pans à rapprocher à la main » ; le tableau « Mesures relevées sur le toit » garde les valeurs de la visite (« Pente du toit (°) : 30 ° », etc.) ; « Aucun écart mesurable » absent du texte de l'onglet. Réserve : le bandeau n'affiche pas la phrase « ce toit a deux pans, la visite n'a qu'un jeu de mesures » du « Then » mais le motif servi par l'API (« pans à rapprocher à la main ») ; conforme à « le motif servi », moins explicite que le « fini quand » (« : deux pans »). L'endpoint `reprise-visite/` testé en GET direct rend 404 (l'onglet lit une autre route) : non exploité. | `t_reprise_303.png`, `t_303.json` | — |
| ACAL1412 | NON-JOUEE | Non atteint : exige de tracer à la souris un contour de 183 m² « comme un pan » sur le canevas, genre « Champ au sol », « Enregistrer le contour tracé », puis Documents (liste Zone 1 + « Champ au sol 1 », message de la barre d'état, Annuler, phrase « = 56 modules »). Je n'ai pas obtenu de geste de tracé fiable en script dans le budget ; rien lu à l'écran pour cette tâche. Il faudrait : un lead sans devis avec Zone 1 (6 modules) posée, puis un tracé manuel du contour. | — | — |
| ACAL1442 | PROUVEE partielle (à vérifier : liste en sombre, chevauchement des totaux) | Clair : libellés au-dessus des champs dans le panneau Expert ; acrotère affiche 0,5 ; 4 boutons d'environnement sur 2 rangées (150×60) ; boutons de la liste des pans 44 px sans chevauchement ; pas de défilement horizontal. Sombre : libellés du panneau Expert au-dessus des champs, pas de défilement horizontal. NON vus : la liste des pans en sombre (capture non faite) et la clause de totaux sans chevauchement (totaux calculés jamais affichés). | `q1_guide_*.png`, `q2_expert_*.png`, `q3_acrotere_*.png`, `q3_env_*.png`, `r_liste_light.png`, `q_light.json`, `q_dark.json` | — |
| ACAL1445 | NON-JOUEE (maquette non comparée) | Éléments vus en Guidé clair et sombre : bulle, boussole dans la carte de pente, bloc Soleil, pastille, « Je ne la connais pas » sur une seule ligne. Le verdict FIDÈLE/PROCHE/ÉLOIGNÉ exige la comparaison à `maquettes-v2/Main.dc.html` et `ToitSombre.dc.html`, que je n'ai pas ouvertes ; le calepinage 1943 est absent de la pile. | `q1_guide_*.png` | — |

## Autres observations
- Fixtures 1931 et 1943 absentes (404) : essais sur des calepinages créés par l'interface.
- Une copie de calepinage (213) a des surfaces absurdes (nombre à 12 chiffres en m²) : non utilisée pour un verdict ; à examiner par qui a créé cette fixture.
- À la réouverture d'un calepinage enregistré, hydratation lente (attente fixe de 9 s nécessaire avant que le toit apparaisse) ; observation non chronométrée.
- `GET calepinages/<id>/reprise-visite/` rend 404 alors que l'onglet affiche bien la visite : route consommée différente de celle que j'ai appelée, non investiguée.

## Objets créés
- Visite technique n° 2 (validée) sur le lead d'essai 1572.
- Calepinages 296, 303 (et essais antérieurs 273, 278, 289) ; calepinage dupliqué 213.
