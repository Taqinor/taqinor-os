# Fiche du chantier — verdict du tour 5 : PROCHE

Pile http://127.0.0.1:5261, code servi `5ff2fc037` (attendu `5ff2fc0376`), horloge figée au jeudi 24/12/2026, 1440×900 puis 390×844. Profils demo_admin, rev_directeur, rev_responsable, rev_technicien, rev_commercial, rev_adminventes. Chantiers 69 à 80. Captures : `../preuve-5/Fiche-*.png`.

**En trois lignes.** La forme tient au gabarit de la maquette (69 à 1440 : textes et boîtes communs à 1,4 px près) et 8 des 12 points du tour 4 sont réglés, sans aucune régression.
Un seul point moyen empêche FIDÈLE : « Acompte reçu » affiche toujours tout l'argent encaissé dès qu'un deuxième paiement est entré (75, 76).
Le reste est mineur et fermable par le code, sauf un mot (« Industriel / Commercial » ou « Professionnel ») qui demande une décision de Reda.

## Ce qui sépare de FIDÈLE (liste exacte)

| Id | Gravité | Ce qu'on voit | Attendu | Qui ferme |
|---|---|---|---|---|
| F-2 | **moyen (bloque FIDÈLE)** | 75 : « Acompte reçu 56 700 DH ». Le fil de la même fiche porte 24 300 DH (4 déc.) puis 32 400 DH (15 déc.), et « Encaissé » dit aussi 56 700. 76 : « Acompte reçu 49 000 DH » pour une vente de 70 000 (acompte de 30 % = 21 000). Vu par admin, directeur, responsable, à 1440 et 390 | 24 300 et 21 000, ou un libellé « Encaissé » | fermable par le code (serveur) |
| F-9 | mineur | Technicien, 73 « En cours » : « Émettre » est proposé sur la livraison ET sur la réception des travaux, chantier non posé | « Émettre » de la réception absent avant « Installé », avec la raison écrite | fermable par le code (serveur) |
| F-10 | mineur | Fenêtre « Replanifier » à 1440 : date préremplie, mais « Technicien / Garder le technicien actuel » alors que la fiche dit « Équipe », et la date actuelle n'est pas rappelée. À 390 la fenêtre est juste | les mêmes mots qu'à 390 | fermable par le code |
| F-12 | mineur | 80 : la case « Planifié » de la frise n'a aucune mention dessous | une mention, comme les autres cases | fermable par le code (serveur) |
| N-1 | mineur, nouveau | « Prêt à poser ? » coche en vert « Dossier réseau (loi 82-21) : Non concerné » alors que l'Aperçu de la même fiche dit « Suggéré : Déclaration » (69, 75) ou « Suggéré : Accord de raccordement » (72, 37 kWc) | pas de coche verte tant que la suggestion diffère. La valeur vient de la graine ; la contradiction, elle, est à l'écran | fermable par le code |
| N-2 | mineur, nouveau | 73 (directeur) : la pastille dit « Photos 0 » et l'onglet « 0 photo », juste au-dessus de trois photos affichées dans « Photos pour le client » | un nombre qui les compte, ou une pastille qui dit de quelles photos elle parle | fermable par le code |
| D-1 | mineur | 73 : « Industriel / Commercial » sur la fiche, « Professionnel » sur la carte | un seul mot | **décision de Reda** : quel mot garder (c'est du vocabulaire métier, pas une erreur de code) |

Phrases du fil encore maladroites (mineur, fermable par le code) : « Chantier passé à Planifié, date de pose à fixer » à côté de « Le chantier passe de « Matériel commandé » à « Planifié » » (même fait deux fois) ; à 390 l'invite de la note est coupée (« …glisser une pho »).

Preuves : `Fiche-directeur-75-1440`, `Fiche-responsable-75-390`, `Fiche-admin-76-1440`, `Fiche-technicien-73-t-Contrats-1440`, `Fiche-admin-72-replanifier-1440`, `Fiche-admin-80-390`, `Fiche-admin-75-apercu-1440`, `Fiche-directeur-73-vignette-1440`, `Fiche-directeur-73-photos-onglet-1440`.

## Les 12 points du tour 4 : 8 RÉGLÉ, 3 PARTIEL, 1 NON FAIT, 0 RÉGRESSION

| Point | Sort | Vu à l'écran |
|---|---|---|
| F-1 fil « vide » pendant le chargement | RÉGLÉ | Fil retardé : « Chargement du fil… ». Erreur 500 simulée dans mon navigateur : « Le fil n'a pas pu être chargé. » et « Réessayer », qui ramène le fil. 12 ouvertures normales : jamais « Rien dans le fil » |
| F-2 acompte | **NON FAIT** | 75 et 76 faux ; juste sur 69 (18 600), 72 (93 000), 73 (294 000), 77 (57 000), qui n'ont qu'un paiement ou un acompte seul |
| F-3 « Replanifier la pose » à 390 | RÉGLÉ | Dans « … » sur 72 et 73, 44 px. Fenêtre « Journée à faire : dimanche 27 / vendredi 25 décembre… », date préremplie. Non enregistré |
| F-4 bandeau = carte | RÉGLÉ | 69, 72, 73, 75, 80 : même phrase des deux côtés |
| F-5 réceptionner avec réserves | RÉGLÉ | Fenêtre de l'ERP, fond assombri, les 2 réserves nommées, « checklist faite à 0 % ». Plus de boîte du navigateur. Non confirmé |
| F-6 réserves nommées dans Jalons | RÉGLÉ | Bloc « Réserves ouvertes » en tête : nom, équipe, date |
| F-7 pied fixe à 390 | RÉGLÉ | « Mettre à jour » et « Fermer » côte à côte, 44 px ; le reste est en fin de page |
| F-8 Article 33 | RÉGLÉ | Zone de 179×44 |
| F-9 « Émettre » du Technicien (décidé, D-CHL5-22) | PARTIEL | 69 : aucun. 73 : un bouton par acte, mais deux actes, dont la réception trop tôt |
| F-10 fenêtre Replanifier | PARTIEL | Date préremplie ; mots et rappel de date non repris à 1440 |
| F-11 frise à 390 | RÉGLÉ | Liste compacte de 7 lignes, environ 180 px au lieu de 450 |
| F-12 80 | PARTIEL | « Matériel 3 / 5 » en ambre ; « Planifié » toujours nu |

## Contre-vérifications demandées
- Fil pendant le chargement : TENU (F-1).
- Montant de « Acompte reçu » : NON TENU (F-2).
- « Replanifier la pose » à 390 sur 72 et 73 : TENU.
- « Émettre » du Technicien : un seul bouton par acte, pas un seul au total. Les deux aperçus PDF ont été regardés page par page : aucun montant, aucun prix, filigrane « PROJET — DOCUMENT NON ÉMIS » (`Fiche-technicien-73-pdf-livraison`, `-pdf-reception`). Aucun montant dans ses 7 onglets ni dans les réponses du serveur. Rien n'a été émis.

## Tâche de fidélité ACHT1401 : TENUE À L'ÉCRAN
- « à facturer » est un lien : il ouvre la vente (`Fiche-admin-69-facturer-1440`).
- « glisser une photo » est un vrai geste : contour pointillé au survol, puis envoi réellement tenté (`Fiche-directeur-69-survol-depot-1440`). J'ai bloqué l'envoi pour ne rien écrire : la réussite de MON dépôt n'est pas vue.
- Vignettes du fil : « 1 photo ajoutée » montre sa miniature de 44×44 (`Fiche-directeur-75-vignette-1440`, photo posée par un autre relecteur).
- « Le client a confirmé — en attente — Noter l'appel » : présent, fenêtre claire.
- Bandeau « En cours » (72, 73) : bloc bleu nuit sans bouton, mais une phrase dit qui agit, et « Replanifier la pose » est dans l'en-tête.

Le critère de la tâche est « PROCHE sans écart de la liste restant » : aucun des écarts listés ne reste. Le verdict PROCHE de l'écran vient de F-2, qui n'est pas dans cette liste.

## Forme au gabarit
- 69 à 1440 contre la maquette : en-tête, retour, « Ce que voit le client », « … », rail, bouton doré, pastilles, Noter et boutons client à leur place (1,4 px au plus). Deux déplacements non comptés : pastille « Matériel » (+14,6 px, compteur plus court : donnée) et « en attente » (−86 px : « Noter l'appel » est à côté, D-CHL5-3).
- Aucun débordement horizontal, à 1440 comme à 390.
- « reçu le », puissance de l'onduleur : toujours non affichés (donnée non servie, non compté).

## Ce qui est bon, à ne pas casser
- Le chargement et l'erreur du fil avec « Réessayer » ; les fenêtres « Réceptionné » et « Quitter sans enregistrer ? » ; le bloc « Réserves ouvertes ».
- Le menu « … » et la fenêtre Replanifier à 390 ; la frise compacte ; le pied à deux boutons.
- Le rappel WhatsApp : « Rien n'est encore envoyé », relecture avant envoi.
- Le cloisonnement : Technicien sans aucun montant ; coût réservé aux profils qui le voient déjà ; rev_commercial sur 69 lit « Chantier introuvable. Ce chantier n'est pas dans vos chantiers. ».
- La garde du numéro de série (rejouée, 69, Technicien).

## Non essayé, et pourquoi
- Émettre ou signer un acte, envoyer le WhatsApp, confirmer « Réceptionné », enregistrer une nouvelle date, confirmer l'appel, supprimer ou annuler : interdit ou écrirait dans une base partagée.
- **À vérifier** : le refus du serveur quand le Technicien émet la réception avant « Installé ». Lu dans le code, pas cliqué.
- La réussite d'un dépôt de photo par glisser (envoi bloqué chez moi).
- Accepter ou Retirer dans « Photos pour le client » (73) : un autre relecteur s'en servait.

## Données
- Aucune donnée métier changée : toute écriture métier était bloquée dans mon navigateur. Seuls ont pu s'inscrire les journaux automatiques (connexions) et, à l'ouverture du rappel WhatsApp de 69, un lien de suivi préparé par le serveur.
- Pas de moi : dates de pose de 69 déplacées, réserve et photo sur 75, photos client de 73.
- Le jeton du lien de suivi est masqué dans les deux captures du rappel.
