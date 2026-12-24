# « Fin de journée » (maquette `TelPhotos`) — tour 3

**Verdict : PROCHE.**

La composition est celle de la maquette et le choix des trois photos marche bien avec du réseau. Ce qui sépare de FIDÈLE : une journée terminée sans réseau ferme l'intervention (M3), tout le bas est décalé de 11,5 px, le choix des photos ne se garde pas hors connexion (la maquette montre justement cet état), et la carte « Pour le client » disparaît sans un mot quand on rouvre l'écran sans réseau.

Pile : front 5261, serveur 8051, tête efd8759f37. Compte `rev_technicien`, 390×844, intervention 4 (Usine Atlas Plast, chantier 73), jeudi 24/12/2026.
Captures : `preuve-3/TelFin-*.png` ; l'état le plus proche de la maquette est `TelFin-03-trois-choisies.png` ; à l'ouverture `TelFin-reel.png`.

## Mesures (réel / maquette, px)

| Élément | Réel | Maquette | Écart |
|---|---|---|---|
| En-tête, x / y / l / h | 12 / 10 / 366 / 56 | 12 / 10 / 366 / 56 | 0 |
| Titre, x | 72 | 70 | 2 |
| Carte « Aujourd'hui », y / h | 74 / 211,5 | 78 / 196 | **-4 / +15,5** |
| Carte « Pour le client », y / h | 293,5 / 238 | 282 / 238 | **+11,5** / 0 |
| Grille de photos, y ; case | 377,5 ; 103×66 | 366 ; 103×66 | **+11,5** ; 0 |
| Carte « Un mot pour demain », y / h | 539,5 / 112 | 528 / 112 | **+11,5** / 0 |
| Carte d'envoi, y / h | 659,5 / 56 | 648 / 56 | **+11,5** / 0 |
| Pied, y / h | 720 / 124 | 720 / 124 | 0 |
| Bouton doré, y / h / couleur | 732 / 56 / rgb(226,181,74) | 732 / 56 / #e2b54a | 0 |
| Phrase sous le bouton, milieu | y 803 | y 812 | **-9** |

## Écarts majeurs

**M1. Sans réseau, le choix des trois photos est refusé.** Type c.
Gestes : ouvrir l'écran, couper le réseau, toucher une photo. Réponse : « Choix non enregistré : pas de réseau, ou serveur injoignable. Refaites-le avec du réseau. » La pastille reste à « 2 sur 3 ».
Attendu : la carte jaune de la maquette, « 3 photos partiront dès qu'il y a du réseau. Rien n'est perdu. » C'est le moment où le technicien quitte un chantier sans réseau. Le message est honnête, mais le geste échoue. Preuve : `TelFin-12-coupe-choix.png`.

**M2. Rouvert sans réseau, l'écran perd toute la carte « Pour le client », sans rien dire ; elle ne revient pas quand le réseau revient.** Type c.
Gestes : réseau coupé, flèche retour, puis retour sur l'écran. La carte n'est plus là. Réseau revenu, toujours absente 37 s plus tard ; elle ne revient qu'au rechargement (avec les deux photos déjà choisies, rien n'est perdu). Le technicien peut terminer sa journée sans savoir qu'il devait choisir. Preuves : `TelFin-14-coupe-revenu.png`, `TelFin-15-reseau-revenu.png`, `TelFin-16-recharge.png`.

**M3. Terminée sans réseau, la journée ferme l'intervention et note une mauvaise heure de retour.** Type c.
Gestes : ouvrir l'écran (jour 2 sur 4), couper le réseau, « Terminer la journée », « Terminer » à 05:34:12, puis réseau revenu.
Constat : l'envoi différé est appliqué, et le serveur répond `statut: terminee`, `retour_depot_le: 05:34:31`. Il était « sur site » juste avant ; l'historique du chantier porte, à cette même seconde et à cette seule occasion, « Intervention modifiée : Pose ». La même action avec du réseau laisse « sur site », et l'écran écrit d'ailleurs dans les deux cas « L'intervention reste ouverte. »
Deux conséquences : une pose de quatre jours est close au deuxième, et l'heure notée est celle de l'envoi, pas celle du geste. Ici 19 secondes ; un soir sans réseau, l'écart devient des heures.
Attendu : même résultat qu'avec du réseau, à l'heure du geste. Vu une fois ; je n'ai pas pu rejouer, l'intervention étant désormais terminée. Preuves : `TelFin-41-depuis-ma-journee.png`, `TelToit-51-terminee-par-hors-ligne.png`, réponse de `POST …/installations/sync/`.

**M4. La position est encore relevée après la fin de journée, sur un téléphone qui n'a pas fait lui-même le geste.** Type c, avec une réserve sur le semis.
Constat : journée terminée à 05:17:49 (par un autre parcours, même compte). Dans un navigateur neuf, « Ma journée » dit toujours « Sur site depuis 08:12 », « Suivi actif », « Continuer le chantier », et la position part, acceptée (201), à 05:18:14, 05:19:21, 05:20:21, 05:22:48 et 05:26:50. Rejoué après ma propre fin de journée (05:27:08), navigateur neuf : 05:30:45 et 05:31:54.
Attendu : la fenêtre de confirmation promet « votre position n'est plus relevée ».
Réserve : le semis date l'arrivée de 08:12, donc APRÈS le retour réel (05:17 ou 05:27). L'appli peut croire à une nouvelle arrivée. À rejouer avec une arrivée antérieure au retour avant de corriger. Preuves : `TelFin-24-ma-journee-apres.png`, `TelFin-34-nouveau-telephone.png`.
Sur le téléphone qui termine, tout est juste (voir « Fin de journée rejouée »).

## Écarts moyens

1. **Tout le bas est décalé de 11,5 px**, parce que « Au total : 98 sur 222 séries relevées · 98 aujourd'hui » passe sur deux lignes. Maquette, une ligne : « Au total : 148 sur 216 posés, séries relevées ». Type a. `TelFin-reel.png`.
2. **Les noms des photos sont coupés** : « Vue d'ense… », « Onduleur in… », « Tablea… après », « Chantier ne… ». La maquette montre un mot entier (« Coffret », « Vue large »). On ne reconnaît la photo qu'à l'image. Type a.
3. **« Tout est envoyé. » s'affiche alors que le mot pour demain n'est que sur le téléphone.** Mot écrit, aucun envoi parti, et la carte verte dit que tout est envoyé ; dès qu'une photo est choisie, la phrase du pied ne dit plus que le mot partira avec « Terminer la journée ». Type c. `TelFin-07-note.png`.
4. **Pendant la dictée, le bouton montre un micro barré rouge avec le mot « Dicter ».** On lit « micro indisponible » alors que l'appli écoute ; rien à l'écran ne dit « j'écoute » ni « toucher pour arrêter ». Type a. `TelFin-08-dicter.png`.
5. **« 97 panneaux posés » et « 98 séries relevées »** côte à côte : la différence est l'onduleur, rien ne le dit. Type a.

6. **Ouvert directement à son adresse, puis terminé sans réseau, l'écran devient une page vide** : « Cette intervention n'est pas dans votre journée. » Elle reste ainsi 15 s après le retour du réseau. Rien n'est perdu : au rechargement la journée est terminée et envoyée. N'arrive pas si l'on est passé par « Ma journée » avant (vérifié deux fois). Type c. `TelFin-37-termine-coupe.png`, `TelFin-38-termine-reseau-revenu.png`.
7. **Rouvert sur un autre téléphone, l'écran invite à terminer une journée déjà terminée** : bouton doré actif au-dessus de « Retour au dépôt enregistré à 05:17. », mot pour demain vide alors qu'il a été envoyé. Retoucher remplace l'heure de retour (05:17:49 est devenu 05:27:08, puis 05:32:21), sans prévenir. Même réserve de semis que M4. `TelFin-35-rouvert-neuf.png`.

## Écarts de forme

- Le troisième chiffre de la maquette (« 8 h 10 sur site ») manque tant que la journée n'est pas terminée ; les deux autres s'élargissent.
- « Check-list : 7 sur 11 · 7 cochés aujourd'hui » au lieu de « Check-list du jour : 11 sur 11 ».
- « Choisissez 3 photos. Le bureau les relit avant de les montrer au client. » sur deux lignes, au lieu de « … avant l'envoi. »
- Sixième case « Voir les 8 autres » à la place d'une photo : utile, puisqu'il y en a plus de six.
- « 1 envoi partira dès qu'il y a du réseau » au lieu de « 3 photos partiront… ».
- « Le client verra les photos relues par le bureau. » au lieu de « Le client reçoit : étape, 3 photos, heure de retour demain. » : gardé par la décision D-CHL5-4 (pas d'envoi automatique), ne compte pas.
- Chantier, date, chiffres, images : données semées, ne comptent pas.

## Ce qui marche, à ne pas casser

- Le choix : numéros dans l'ordre des touches, renumérotés quand on en retire une, refus clair de la quatrième (« Au plus 3 photos pour le client : retirez-en une d'abord. »), conservé après rechargement.
- « Voir les autres » déplie la grille sur place ; le mot pour demain est conservé après rechargement et sans réseau.
- « Chantier nettoyé : prendre la photo » marche sans réseau : « 1 envoi partira dès qu'il y a du réseau. Rien n'est perdu. », puis part seul au retour du réseau (201) et la ligne devient « Chantier nettoyé, photo prise ».
- Hors connexion, la carte dit « Hors ligne : rien en attente. » et non « Tout est envoyé ».
- Aucun montant ni prix d'achat à l'écran, ni dans les réponses lues.
- Terminer sans réseau, en passant par « Ma journée » : « Journée terminée, en attente d'envoi : elle part dès qu'il y a du réseau. », bouton éteint, « 1 envoi partira… » (`TelFin-45-coupe-parcours.png`).

## Fin de journée rejouée (points demandés)

| Point | Résultat | Preuve |
|---|---|---|
| Fenêtre de confirmation | Oui : « Terminer la journée ? », deux boutons, « Annuler » sélectionné ; boutons de 40 px de haut | `TelFin-22`, `TelFin-29` |
| Mot pour demain et retour envoyés | Deux envois, 201 et 200 ; bouton « Journée terminée » éteint, « Journée terminée, envoyée. L'intervention reste ouverte. » | `TelFin-31` |
| Position après la fin, même téléphone | **Aucun relevé** pendant 2 min 40 (dont 2 min 20 sur « Ma journée ») alors que la position bougeait ; « Suivi arrêté ». Toujours aucun 80 s après rechargement | `TelFin-32`, `TelFin-36` |
| Position après la fin, autre téléphone | **Relevés encore envoyés** : M4 | `TelFin-34` |
| Heures | Justes, à l'heure du Maroc (GMT) : 05:17, 05:27 et 05:34 affichés = heures réelles. Fausse seulement pour un envoi différé (M3) | `TelFin-35`, `TelFin-41` |
| « Tout est envoyé » | Vrai après la fin. Faux tant qu'un mot écrit n'est pas parti (moyen 3) | `TelFin-07`, `TelFin-31` |
| Montants, prix d'achat | Aucun à l'écran. Dans les réponses lues, seuls des réglages vides (`null`) de `/parametres/` portent un nom de prix | relevé réseau |

## À vérifier

- M4 et le moyen 7 avec une arrivée antérieure au retour.
- Le troisième chiffre « h sur site » : le serveur rend `null`, le retour précédant l'arrivée semée. Non jugeable sur ce semis.
- Dictée avec un vrai micro.
- « Terminer la journée » est actif sur un chantier où l'on n'est pas arrivé (Omar Tazi). Voulu ou non, je ne sais pas.

## Non essayé

- Envoi d'une journée terminée sans réseau ET avec un mot pour demain ; fin sans réseau rejouée jusqu'à l'envoi (intervention close).
- Appli fermée puis rouverte sans réseau : cette pile n'a pas de service worker.
- Vrai téléphone, vrai appareil photo, grands caractères, lecteur d'écran.

## Données changées

Intervention 4 (chantier 73), compte `rev_technicien` : conditions GPS acceptées ; 12 points de sécurité cochés ; huit photos de test (dont 153 à 156, 158, 160, 162 et « chantier nettoyé ») ; numéro de série `T3-TOIT-OND-01` ; « Coffret DC » coché ; trois photos client choisies ; mot pour demain envoyé (historique 154) ; relevés de position de test ; retour au dépôt 05:34:31 ; **intervention passée de « sur site » à « terminée »** par M3. Le retour de 05:17:49 vient du rejeu P4, pas de moi. Intervention 2 (Omar Tazi) : essai sans réseau, navigateur fermé avant tout envoi, rien d'écrit. Aucun acte client signé, aucun message envoyé, aucun fichier du produit touché.

## Sort des points du tour 2 (lu après avoir écrit le verdict, puis rejoué)

| Tour 2 | Sort | Constat |
|---|---|---|
| E1 heures sur site absentes | NON FAIT | toujours absentes, y compris après la fin ; cause semis possible |
| E2 carte d'envoi sous le pied | RÉGLÉ | carte entière, y 659,5 à 715,5, au-dessus du pied (720) |
| E3 étiquettes coupées | PARTIEL | une ligne de 22 px, la photo se voit ; noms toujours coupés |
| E4 textes check-list et total | NON FAIT | toujours autres que la maquette, sur deux lignes (moyen 1) |
| E5 « 1 envoi partiront » | RÉGLÉ | « 1 envoi partira » |
| E6 accent de « Chantier nettoyé » | NON VÉRIFIÉ | étiquette coupée avant l'accent |
| E7 petits décalages | NON FAIT | titre +2, corps -4 |
| K1 phrase du pied | décision | ne compte pas |
| G1 position relevée après la fin | PARTIEL | réglé sur le téléphone qui termine ; M4 ailleurs |
| G2 mot perdu | RÉGLÉ | gardé au retour, au rechargement et sans réseau |
| G3 écran rouvert qui ne dit pas « terminée » | PARTIEL | réglé sur le même téléphone, même rechargé ; pas sur un autre (moyen 7) |
| G4 « Sur le toit » après la fin | PARTIEL | « Journée terminée » et « Voir le bilan du jour » quand l'intervention est close ; encore « 3 sur 5 » et « En cours » après une fin avec réseau, vue d'un autre téléphone |
| G5 pas de confirmation | RÉGLÉ | fenêtre avec « Annuler » |
| G6 ordre des photos perdu | RÉGLÉ | ordre gardé |
| G7 compteur de photos en retard | RÉGLÉ | mis à jour tout de suite |
| G8 « Connexion perdue » à côté de « Rien n'est perdu » | NON FAIT | les deux encore ensemble à la fin sans réseau |

Bilan : 6 RÉGLÉ, 4 PARTIEL, 4 NON FAIT, 1 NON VÉRIFIÉ, 1 gardé par décision.
