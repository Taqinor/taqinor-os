# Page publique du client — verdict de fidélité, tour 3

- Pile réelle `chl5` (5261 / 8051), tête efd8759f37, horloge du navigateur figée au jeudi 24/12/2026 10:30.
- Maquette : `maquettes/captures/TelClient.png`, `maquettes/TelClient.dc.html`.
- Chantiers ouverts sans session : 68, 69, 72, 73, 74, 75, 77, 80, chacun en 390×844, 360×640 et 1440×900 (24 ouvertures, toutes 200,
  aucune erreur de console). 76 (Tazi) n'a aucune intervention, donc aucun lien public : vu seulement par l'aperçu de la fiche.
- Captures : `lot3/preuve-3/PageClient-*.png`. Aucune ne montre une barre d'adresse.
- Ordre suivi : verdict et écarts écrits d'abord, lecture du tour 2 ensuite (dernière section).

## Verdict : PROCHE

La mise en page suit la maquette (carte du haut et étapes au pixel ou à 2 px près), la page défile jusqu'en bas sur écran court, répondre
à la date marche de bout en bout et rien d'interdit ne sort. Elle n'est pas FIDÈLE : une date passée est encore annoncée au futur, la carte
du haut contredit les étapes et la fiche du bureau, et le compte rendu ouvert depuis la page tombe sur une erreur sur cette pile.

## Points demandés exprès

| point | résultat | preuve |
|---|---|---|
| La page défile jusqu'en bas en 360×640 | RÉUSSI (69, 73, 80 ; molette, touche Fin, doigt). Dernier contenu à 549,7 px, pied à 571,7 px : 22 px de marge | `-defile-69-360x640`, `-defile-73-360x640`, `-defile-80-360x640` |
| Jamais « Votre pose est prévue » pour une date passée | ÉCHEC. Pose du 80 mise au 23/12, lue le 24/12 : « Votre pose est prévue mercredi 23 décembre » sur la page et dans l'aperçu du bureau. Le dépôt porte un correctif (61978c8dd4) qui n'est pas dans la version servie : non jugé | `-date-passee-80-390`, `-date-passee-80-360`, `-date-passee-80-apercu-bureau` |
| La phrase de l'équipe ne montre jamais un identifiant | RÉUSSI sur les données servies : Hamza, Karim, Solo. Un chef sans prénom : pas essayé | captures `-haut` |
| Le compte rendu ne montre que des prénoms | RÉUSSI, page et PDF : « Karim, Rachid, Ilyas », « Hamza, Anas, Mehdi ». Aucun montant dans le PDF | `-cr-72-page`, `-cr-73-page` |
| Photo d'un lien expiré | RÉUSSI : 200 avant, 404 une fois la pose au 20/12 | `-lien-expire-80` |
| Photo d'une intervention annulée | RÉUSSI : 200 avant, 404 après l'annulation, et la page devient neutre | `-lien-annule` |
| Photo non relue, puis retirée par le bureau | RÉUSSI : absente de la page avant relecture ; 404 dès « Retirer » | `-bureau-photos-a-relire`, `-photo-acceptee` |
| Aucun montant, prix d'achat ou nom de famille de technicien | RÉUSSI : écran et toutes les réponses JSON lues, avant et après chaque geste | relevés des réponses |
| Dépôt de photos par le client | ABSENT : aucun champ fichier sur la page ; les seuls gestes sont la date, WhatsApp, Appeler. Le bureau n'a donc rien à voir. Ni la maquette ni les décisions du lot ne le demandent | `-69-390x844-haut` |

## Ce qui sépare de FIDÈLE

### (a) à corriger

| n° | gravité | constat | preuve |
|---|---|---|---|
| PC3-01 | majeur | Date passée annoncée au futur (voir ci-dessus). La page reste ouverte jusqu'au lendemain de la pose : le client peut donc la lire. Correctif du dépôt à déployer puis à rejouer. | `-date-passee-80-390` |
| PC3-02 | majeur | 72 Kasbah : « Votre pose est en cours » puis « Date de votre pose : dimanche 27 décembre », trois jours plus tard ; la nouvelle dit « 24 déc. La pose a commencé » ; le compte rendu est du 20 déc. ; la fiche du bureau dit « pose le samedi 19 décembre ». Quatre dates pour une pose. 73 Atlas : « Date de votre pose : jeudi 24 décembre » alors que le compte rendu d'une pose du 23 est listé dessous. La page prend la date de l'intervention du lien et la nomme « votre pose » ; attendu « Votre équipe revient dimanche 27 ». | `-72-390x844-haut`, `-73-390x844-haut`, `-apercu-fiche-72` |
| PC3-03 | majeur sur la pile, cause à vérifier | « Ouvrir » du compte rendu (72 et 73) ouvre une page d'erreur « Page not found (404) » : l'adresse part sur le serveur (8051) et non sur l'écran (5261). La même adresse sur 5261 marche. Probablement propre à cette pile (deux ports, `PUBLIC_BASE_URL` vide) : à contrôler là où l'ERP est servi. | rejoué sur deux chantiers |
| PC3-04 | majeur | La page du compte rendu n'a aucune mise en forme : six lignes de texte brut, titres et texte de même taille, lien « Télécharger » sans couleur ni soulignement, donc rien ne dit qu'il se touche. Ni marque, ni nom du client, ni contact. Le PDF, lui, est soigné. | `-cr-72-page`, `-cr-73-page` |
| PC3-05 | moyen | La carte du haut et « Vous êtes ici » se contredisent : 68 « Votre pose est prévue aujourd'hui » avec l'étape « Devis signé » ; 80 « prévue lundi 28 décembre », bouton « Confirmer », et « Pose planifiée » encore à venir. | `-68-390x844-haut`, `-80-390x844-haut` |
| PC3-06 | moyen | 75 et 77 (et 76 en aperçu) : la carte du haut dit seulement « Votre installation : Mise en service » ou « Réception avec vous ». Ni date, ni ce qui se passe ensuite, ni ce que le client doit faire, alors qu'une visite est prévue le 26/12 sur le 75. Les nouvelles s'arrêtent à « La pose a commencé ». | `-75-390x844-haut`, `-77-390x844-haut` |
| PC3-07 | moyen | « Bonjour Hôtel », « Bonjour Usine », « Bonjour Ferme », « Bonjour École », « Bonjour Coopérative » : le premier mot du nom d'une société pris pour un prénom. Attendu « Bonjour » seul, ou le nom entier. | `-72-`, `-73-`, `-80-390x844-haut` |
| PC3-08 | moyen | « Aucun document à consulter pour le moment » alors que le devis est signé et l'acompte reçu (69). La maquette montre « Devis signé » et « Reçu de l'acompte ». La maquette écrit « 18 600 DH » sur le reçu, ce que la règle « aucun montant » interdit : le document peut être listé sans son montant, à trancher. | `-69-390x844-haut` |
| PC3-09 | moyen | Une photo est datée du jour de l'intervention, pas du jour où elle est prise : photo déposée le 24, affichée « 28 déc. · Photo de votre chantier », en tête et dans le futur. | `-photo-acceptee` |
| PC3-10 | moyen | 74 : « Votre équipe est en route. Arrivée prévue jeudi 24 décembre, entre 9 h et 10 h », lu à 10 h 30 : le créneau est passé, la phrase ne change pas. Le jour même, « aujourd'hui » serait attendu. | `-74-390x844-haut` |
| PC3-11 | forme | 69, étapes : carte à y = 471 (maquette 469), 189,5 px de haut (188). Troisième carte 155 px (264) et environ 150 px vides au-dessus du pied : conséquence de PC3-08 et de l'absence de photo. | mesures |
| PC3-12 | forme | « Matériel commandé · 24 déc. » : la maquette dit quand le matériel est reçu. « Pose planifiée » faite est sans date alors que ses voisines en ont une. | `-72-390x844-haut` |
| PC3-13 | forme | « Ouvrir » au lieu de « Télécharger ». En 360 px, « Compte rendu d'intervention · » passe à la ligne et laisse un point médian seul. « Compte rendu » sur la page, « Compte-rendu » sur la suivante. | `-defile-73-360x640` |
| PC3-14 | forme | Une fois la date confirmée, le lien seul laisse environ 30 px vides au-dessus et au-dessous : la carte fait 244 px, contre 217 avec le bouton. | `-confirme-apres` |
| PC3-15 | forme, au bureau | Fil de la fiche : « Le client a confirmé la pose du 28 déc.. » et « au lieu du 28 déc.. », deux points à la fin. | `-bureau-fiche-69`, `-bureau-fiche-80` |

### (b) donnée du semis

- Pied « TAQINOR Démo, votre installateur » au lieu de « Salma, votre conseillère » : le compte du semis s'appelle « Responsable ». Le 68 montre bien « Karim, suit votre dossier ».
- « 24 déc. » sur toutes les étapes faites : le semis a fait passer les étapes le même jour.
- « Bonjour Youssef » au lieu de « Bonjour M. Bennani » : civilité vide partout.
- Aucune vignette d'origine : aucune photo semée. Avec une photo acceptée, la vignette fait 44×44 px comme la maquette.

### (c) clé non servie

- « Garanties et notices : remises le jour de la réception » : la liste `garanties` arrive vide, la ligne n'apparaît pas.

### (d) gardé par décision

- « Nous vous écrivons à chaque étape » absent (D-CHL5-24). Lien expiré : page neutre sans marque (D-CHL5-16).

## Ce que voit le bureau

- 69 : « Le client a confirmé · par son lien · 24 déc. », « Prêt à poser 5 sur 5 », ligne dans le fil.
- 80 : « propose le 30 déc. » avec « Noter l'appel », ligne dans le fil ; la date du planning ne bouge pas.
- Photo choisie : bloc « Photos pour le client · 1 à relire », image, « Accepter », « Retirer ». Rien n'est visible du client avant « Accepter ».

## À ne pas casser

- Le défilement et la marge de 22 px au-dessus du pied ; aucun débordement horizontal à 360, 390, 1440.
- Répondre à la date : « Vous avez confirmé cette date. Merci. » gardé après rechargement ; refus en clair pour un champ vide, la même date, une date passée ; la phrase « Tant qu'une nouvelle date n'est pas fixée avec vous, la pose reste prévue lundi 28 décembre ».
- Une date déplacée au bureau remet la question au client (« Confirmer cette date » revenu sur le 80).
- La page du lien mort, la même pour expiré, annulé et faux, avec quoi faire.
- Photos servies seulement après relecture, coupées dès le retrait, l'expiration ou l'annulation, sans mise en cache.
- Carte du haut (16, 44, 358×217 px), bouton de 52 px, WhatsApp et Appeler de 48 px, pied de 68 px.

## Pas essayé, à vérifier

- Un chef d'équipe sans prénom (il faudrait modifier un compte).
- La fin d'un chantier (« Dossier complet et garanties ») : aucun chantier clôturé dans le semis.
- L'adresse du compte rendu sur une installation à une seule adresse (PC3-03).
- WhatsApp et Appeler : liens lus, non ouverts. « Prévenir le client » : non cliqué.
- Un vrai téléphone : Chromium seulement, en émulation tactile.

## Données changées

- 69 : pose du 28/12 confirmée par le lien du client (reste confirmée).
- 80 : date du 30/12 proposée par le client, puis pose déplacée au 23, au 20 et remise au 28/12, deux fois. État final relu : 28/12, « à confirmer ». Restent des lignes dans le fil et la tâche créée par la proposition (son état final n'a pas été relu).
- 80 : une image d'essai déposée sur l'intervention 16 ; état final « retirée », invisible du client, encore dans les photos de l'intervention.
- 80 : deux interventions d'essai créées (18 et 19), annulées puis supprimées ; il reste des lignes dans le fil.
- Liens de suivi et de compte rendu demandés pour toutes les interventions (2 à 17), donc créés s'ils n'existaient pas.
- Interventions 3 et 12 : lien du compte rendu COUPÉ. Pendant l'essai, la page d'erreur de PC3-03 a écrit ces deux jetons en entier dans
  la sortie de ma session. Coupés ensuite : page et PDF rendent 404. Les pages 72 et 73 n'ont donc plus de document. Les deux captures concernées sont supprimées.

## Sort des points du tour 2 (écrit après lecture de `verdicts-2/TelClient.md`)

| tour 2 | sort | constat du tour 3 |
|---|---|---|
| T2-1 GRAVE, bandeau écrasé, page qui ne défile pas | RÉGLÉ | carte du haut entière et bas atteint à 390×664, 375×553, 360×640 et 320×568 (`-80-320x568`, `-74-375x553`) ; bouton « Confirmer » de 52 px partout |
| T2-2 titre du HTML brut « TAQINOR — ERP Agentique », description de l'ERP | NON FAIT | relu dans la réponse brute ; aucune balise d'aperçu. L'onglet final est bon. Ce que WhatsApp montre reste à vérifier |
| T2-3 « Bonjour Coopérative » | NON FAIT | même défaut sur Hôtel, Usine, Ferme, École (PC3-07) |
| T2-4 « 10 h. » seul sur sa ligne | RÉGLÉ | « entre 9 h et 10 h. » tient sur une ligne à 360, 375 et 390 |
| T2-5 bouton sur deux lignes à 360 px | RÉGLÉ | une ligne à 360 et à 320 ; « votre installateur » aussi |
| T2-6 « 28 déc.. » dans le fil de la fiche | NON FAIT | PC3-15, aussi sur « autre date » |
| E1 ligne des garanties absente | NON FAIT | liste `garanties` servie vide |
| E2 « reçu le … » absent | NON FAIT | PC3-12 |
| E3 nouvelles pauvres | NON FAIT | seulement les changements d'étape ; rien après « La pose a commencé » (PC3-06) |
| E4 vide au-dessus du pied | NON FAIT | toujours environ 150 px sur le 69, 217 px sur le 74 |
| E5 affichage avec photos non vérifié | RÉGLÉ | vignette 44×44 px, ouverture et coupures vérifiées |
| E6 documents vides | NON FAIT, voulu | le tour 2 le dit gardé par la mission ; je propose seulement de trancher (PC3-08) |
| E7 civilité, E8 conseillère | NON FAIT, donnée | inchangé |
| E9 phrase omise | gardé par décision | D-CHL5-24 |
| Créneau de 9 h à 10 h encore « prévu » à 10 h 30 | NON FAIT | PC3-10 |
| Envoi d'une autre date, non joué | RÉGLÉ | envoyé, gardé après rechargement, vu sur la fiche ; date passée refusée en clair |
| Lien bâti vers 8051 | NON FAIT | touche maintenant un geste du client (PC3-03) |

Aucune régression constatée. Compte : 5 RÉGLÉ, 0 PARTIEL, 11 NON FAIT (dont 1 voulu et 1 de donnée), 1 gardé par décision, 0 RÉGRESSION.
