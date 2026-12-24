# Fiche du chantier : verdict de fidélité, TOUR 3

Relecteur neuf. Pile de relecture 8a8f175c96, écran http://127.0.0.1:5261, jour du semis 24/12/2026.
Maquette : `maquettes/captures/Fiche.png` (1440 x 900). Captures : `lot3/preuve-3/Fiche-*.png`.

## Verdict : PROCHE

La fiche de Bennani (69) reproduit la maquette à 2 px près : mêmes blocs, même ordre, mêmes boutons.
Quatre points gênants l'empêchent d'être FIDÈLE : la fenêtre du rappel WhatsApp coupée (T3-F1, le geste principal de l'écran),
la rangée ajoutée sur 72 et 73 (T3-F2), la date de pose trompeuse d'une pose commencée (T3-F6), et le numéro de série que le
technicien tape et perd (T3-F8).

(Jugement écrit AVANT d'ouvrir `verdicts-2/Fiche.md`. Après cette lecture, ajoutés : T3-F8, T3-F9, la ligne « Responsable » et le
sort du tour 2 en fin de fichier.)

## Mesures contre la maquette (69, 1440 x 900, en px)

| Bloc | Maquette | Réel |
|---|---|---|
| En-tête | 16,16 / 1408 x 56 | identique |
| Carte de la frise | 188 de haut, barres y 197 | 188, barres y 197,5 |
| Titre de la prochaine action | y 133 | y 135 |
| Bouton doré | 1018,202 / 382 x 52 | identique |
| Prêt à poser | 199,6 de haut | identique |
| L'argent | 203,4 de haut | 202,7 |
| Client | 157 de haut | 157,8 |
| « Matériel commandé » | 115 de large | 117,2 |

Aucun écart de plus de 4 px. Preuve : `Fiche-reel-69.png`.

## Ce qui sépare de FIDÈLE (liste complète)

### (a) Forme à corriger dans l'écran

- **T3-F1 (gênant)** : la fenêtre « Rappeler la pose à Youssef Bennani » déborde. L'adresse de suivi ne passe pas à la
  ligne : contenu 629 px dans 510 à 1440, 629 dans 356 à 390. Le message est coupé à droite, donc on ne peut pas le relire
  alors que la fenêtre le demande. À 1440 le bouton vert ne montre que « Ouv » ; à 390 « Ouvrir Whats » et « Ne pas envoye ».
  Gestes : fiche 69, « Envoyer le rappel par WhatsApp ». Rejoué deux fois à 1440, une fois à 390.
  `Fiche-69-rappel-whatsapp.png`, `Fiche-69-rappel-whatsapp-rejeu.png`, `Fiche-dir390-69-rappel.png`.
  Attendu : adresse qui passe à la ligne, message lisible en entier, deux boutons entiers.
- **T3-F2 (gênant)** : fiches 72 et 73 (Directeur), un bouton « Replanifier la pose » seul dans une rangée de 60 px entre le
  bandeau et le fil, absente de la maquette. Tout descend de 60 px et la carte client est coupée en bas (552 px de contenu
  dans 532). `Fiche-reel-72.png`, `Fiche-reel-73.png`. Attendu : le geste rangé (menu « … » ou bandeau), sans rangée ajoutée.
- **T3-F3 (finition)** : la colonne de droite coupe l'ombre des cartes : un cadre rectangulaire plus foncé se voit aux coins et
  entre les cartes (x 994 et 1424, y 884). `Fiche-ombres-coupees.png`. Attendu : ombres libres, comme la maquette.
- **T3-F4 (finition)** : les fenêtres ouvertes au-dessus de la fiche (rappel, passe-outre, replanifier, recette) n'assombrissent
  pas le fond ; elles se confondent avec les cartes blanches. `Fiche-72-replanifier.png`, `Fiche-directeur-69-cloture-1-refus.png`.
- **T3-F5 (finition)** : à 390 px, « Ouvrir tout le détail » ouvre le détail sous le bas de l'écran sans y descendre : seul le
  libellé du bouton change. `Fiche-tech390-69-detail.png`.

- **T3-F8 (gênant)** : technicien, fiche 69, Jalons, liste de contrôle : deux champs « N° de série (optionnel) » s'ouvrent à la
  saisie sans aucun bouton pour enregistrer. Numéro tapé, puis « Fermer » : la fiche se ferme sans avertir, rien n'est envoyé au
  serveur, et au retour le champ est vide. Rejoué deux fois. `Fiche-technicien-69-serie-saisie.png`,
  `Fiche-technicien-69-serie-fermer.png`. Attendu : un bouton, un enregistrement automatique, ou un avertissement avant de
  fermer. Non essayé : cocher la ligne enregistre peut-être le numéro ; rien ne le dit à l'écran.
- **T3-F9 (finition)** : dans la même liste, les cases à cocher sont des rectangles de 24 x 44 px, pas des cases carrées.
  `Fiche-technicien-69-checklist.png`.

### (b) Donnée du semis

- « Youssef Bennani » au lieu de « Villa Bennani » / « M. Youssef Bennani » (civilité vide), « suivi par » vide, ligne d'accès vide.
- 6 / 6 au lieu de 14 / 14, 0 photo, 0 document, 60 % au lieu de 40 %, dossier « Non concerné », coûts 37 540 / 37 540.
- Contenu et dates du fil : tout au 24 décembre 03:56, pas de message au client du 16, pas de vignettes de visite.
- Le fil dit « Pose prévue le jeudi 24 décembre » quand la pose est le 28 (69), le 27 (72), le 16 (75) ; à 75 il dit aussi
  « Date de pose réelle : jeudi 24 décembre » quand l'Aperçu dit 16/12. À vérifier : dates changées par le semis sans ligne de
  journal, ou geste de l'application qui n'en écrit pas.

### (c) Clé non servie par le serveur

- « 1 onduleur » sans « 6 kW » (puissance de l'onduleur vide ; le produit s'appelle pourtant « Onduleur hybride 5kW »).
- « Matériel commandé, 24 déc. » sans « reçu le … ».
- Détail de la prochaine action : « Pose du 28 déc. : le client n'a pas encore confirmé. » au lieu de « Tout est prêt de notre
  côté. Il n'a pas encore répondu au message du 16. »
- **T3-F6 (gênant)** : pose commencée, la fiche donne la date de la PROCHAINE journée comme si c'était la date de pose.
  73 : « pose le jeudi 24 décembre » alors qu'elle a commencé le 23 et que sa carte dit « jour 2 sur 4 ».
  72 : « En cours · pose le dimanche 27 décembre » alors qu'une journée est faite le 20 et que la carte dit « suite dim. 27 déc. ».
  Le serveur sert `equipe_pose.date_debut` sans les journées terminées. `Fiche-reel-73.png`, `Fiche-cartes-tableau.png`.
- **T3-F7 (finition)** : onglet Jalons, « Signé — » sans date, quand la frise de la même fiche dit « Signé 24 déc. » (69, 75).
  `Fiche-75-action-jalons.png`.

### (d) Décision de Reda

- Lien « Noter l'appel » à côté de « en attente » (D-CHL5-3) : ajout voulu, présent.
- « Tout le détail / Ouvrir tout le détail » sous la fiche (à partir de y 900) : absent de la maquette, hors du premier écran.
- « Industriel / Commercial » sur la fiche, « Professionnel » sur la carte du même chantier (72, 73, 77, 79) : un seul mot à choisir.

## Les sept points demandés

1. **Bouton doré de Bennani : REVENU.** Il ouvre l'aperçu du message ; rien n'est envoyé, aucun lien ouvert. La fenêtre
   déborde (T3-F1).
2. **Refus puis Annuler (Directeur) : BON.** 69 vers Clôturé et 78 vers Matériel commandé : refus 409 motivé, fenêtre « Passer
   outre en tant que directeur ? ». Après « Annuler », plus aucun refus affiché, le champ Statut revient à « Planifié » et à
   « Signé », et la fiche rechargée le confirme. Passe-outre jamais confirmé. `Fiche-directeur-69-cloture-*.png`,
   `Fiche-directeur-78-materiel-*.png`.
3. **Recette de 75 : elle dit ses deux réserves ouvertes** (goulotte, étiquetage), avec échéance, responsable et « Lever ».
   Échéances écrites « 2026-12-28 » et non « 28 déc. ». L'onglet Jalons, lui, ne les annonce pas tant que la fiche de recette
   n'est pas ouverte, alors que « Marquer réceptionné » est juste en dessous. `Fiche-75-recette.png`.
4. **Équipe de 75 : une seule lecture.** Équipe Youssef dans le bandeau et dans « Prêt à poser ». L'Aperçu et l'onglet
   Interventions nomment Hamza Ouazzani, technicien du contrôle du 26/12 : autre intervention, pas une contradiction.
5. **72 et 73 : le geste ne contredit plus l'action.** « Terminer la pose », « À faire sur place, par l'équipe de pose », sans
   bouton doré. « Replanifier la pose » est à part (T3-F2).
6. **Technicien : BON, sauf un point (T3-F8).** 4 sur 5 (69) et 4 sur 4 (73), comme au bureau. Tous les champs de l'Aperçu sont verrouillés avec
   « Lecture seule : ces informations se modifient au bureau ». Pas de formulaire d'ajout d'intervention. Prochaine action dès
   y 160 à 390 px. Aucun montant ni prix d'achat à l'écran ; aucun dans les réponses JSON lues (69, 73, liste, fil, matériel,
   produits, contrats, tournée). Chantier 75, hors de son équipe : 404 et « Chantier introuvable ».
7. **État de la fiche et de la carte : cohérent** sur les 13 chantiers (« À l'heure » partout, « En retard 0 » au tableau).

## Autres gestes essayés, qui marchent

« Ce que voit le client » (sans prix), « Noter l'appel » (ouvert, non confirmé), menu « … », fenêtre d'annulation (ouverte puis
fermée), les cinq pastilles, « à facturer » vers le devis, liens Appeler / WhatsApp / Itinéraire, « Replanifier la pose »
(ouverte, non enregistrée), « Noter » (note écrite et relue après rechargement). Aucune erreur de console ni réponse 4xx / 5xx
hors les refus attendus et le 404 du technicien.

Responsable (69) : bouton doré présent, L'argent sans la ligne du coût. `Fiche-responsable-69.png`.

## À vérifier

- Technicien, fiche 73, onglet Contrats : un bouton « Émettre » sur la livraison et la réception (documents « Version sans
  montant »). Non cliqué. À confirmer : ce geste est-il voulu pour lui ?

## Données changées

- Chantier 80 : une note « Relecture tour 3 : note de contrôle » (par Directeur).
- Un rapport automatique de problème côté client au tout premier essai, causé par mon propre blocage réseau.

## Non essayé

Confirmer un passe-outre, envoyer le rappel, noter la confirmation du client, enregistrer une replanification, enregistrer une
recette, lever une réserve, glisser une photo ou un document dans le fil.

## Sort des écarts et défauts du tour 2

| Tour 2 | Sort | Constat du tour 3 |
|---|---|---|
| F1. Bouton doré absent | RÉGLÉ | présent pour admin, Directeur et Responsable ; sa fenêtre déborde (nouveau, T3-F1) |
| F2. Phrase de la prochaine action | NON FAIT | toujours « Pose du 28 déc. : le client n'a pas encore confirmé. » |
| F3. « 28 déc. · Équipe Hamza » | RÉGLÉ | « 28 déc. · Hamza », même largeur que la maquette (93,3 px) |
| F4. Surtitre 128 px | RÉGLÉ | 119,8 x 16, comme la maquette |
| F5. Onduleur sans kW, suivi, civilité, accès | NON FAIT | toujours vides (semis et clés) |
| F6. Nom, dossier, « reçu le », photos | NON FAIT | toujours la donnée du semis |
| F7. « Noter l'appel » | décision | présent, voulu |
| G1. Refus qui reste après « Annuler » | RÉGLÉ | aucun refus affiché, Statut revenu ; essayé vers Clôturé, Installé (69) et Matériel commandé (78) ; « Fermer » ferme sans question ; le mot « gate » a disparu |
| G2. Recette 75 « Aucune réserve » | RÉGLÉ | les deux réserves ouvertes y sont |
| G3. Deux lectures de l'équipe, 75 | RÉGLÉ | « 16 déc. · Youssef », 4 sur 4 |
| G4. Bouton WhatsApp sur « Terminer la pose » | RÉGLÉ | plus de bouton doré sur 72 et 73 ; la rangée « Replanifier la pose » gêne la forme (T3-F2) |
| G5. Titre collé au bord, fond non assombri | PARTIEL | le titre a sa marge ; le fond n'est toujours pas assombri (T3-F4) |
| G6. Jargon des Jalons, « Signé » sans date | PARTIEL | phrase réécrite en français simple ; « Signé — » reste (T3-F7) |
| G7. Phrases du fil | NON FAIT | « Sortie faite par la vente … » et « Chantier créé » répété en dessous ; Nadia Berrada nommée deux fois dans l'historique |
| T1. 4 sur 4 contre 4 sur 5 | RÉGLÉ | 4 sur 5 pour les deux |
| T2. Saisie sans enregistrement | PARTIEL | Aperçu verrouillé et annoncé ; le numéro de série reste saisissable et se perd, sans avertir (T3-F8) |
| T3. Formulaire d'ajout d'intervention | RÉGLÉ | absent pour le technicien |
| T4. Prochaine action à y 716 à 390 px | RÉGLÉ | y 160, au-dessus de la frise |

Total : 10 RÉGLÉS, 3 PARTIELS, 4 NON FAITS (dont 2 de semis), 1 décision. Aucune RÉGRESSION constatée.
Restes du tour 1 encore ouverts au tour 2 : G3 et G6 RÉGLÉS ; G7 (« cycle de vie », « gate ») RÉGLÉ ; clés vides NON FAIT (semis) ;
relevés du technicien (« Noter mes relevés ») : bouton présent, enregistrement non essayé.
