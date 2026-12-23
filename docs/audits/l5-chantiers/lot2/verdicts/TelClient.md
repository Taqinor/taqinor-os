# TelClient — « Suivi du client », page publique (téléphone 390×844), relecteur neuf du lot 2

Page ouverte sans connexion, par le lien de `C:/dev/taqinor-pile-chl5/liens.txt` : intervention 7, client « Agdal », équipe en route.

Preuves : `lot2/preuve/TelClient-reel.png` et `-reel-entier.png`.

Côté réseau, un seul appel : un GET public, en 200. Aucune erreur dans la console. Aucun montant n'est visible.

## Verdict : PROCHE

L'ordre de la page suit la maquette :
- la marque (« TAQINOR DÉMO ») ;
- le héros (« Bonjour », puis « Votre équipe est en route ») ;
- « Les étapes · étape 5 sur 7 » ;
- « Votre intervention » ;
- « Vos documents » ;
- le pied « conseiller · WhatsApp · Appeler », collé en bas.

Le scénario semé n'est pas celui de la maquette : l'équipe est en route, alors que la maquette montre une pose prévue avec « Confirmer » et « Proposer ».

Deux défauts restent visibles pour le client :
- l'heure servie n'est pas montrée ;
- le conseiller est nommé « Responsable ».

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | Le héros ne donne AUCUNE heure (« Votre équipe est en route », y 44-126). Pourtant le serveur sert `fenetre_debut` 09:00 et `fenetre_fin` 10:00 à la racine. L'écran lit `pose.fenetre_*`, qui vaut null. Pas non plus d'arrivée estimée (`eta` vaut null). | héros |
| 2 | b | Le pied dit « Responsable, / suit votre dossier », parce que `conseiller.prenom` vaut "Responsable". Le client lit un rôle à la place d'un prénom. | pied |
| 3 | b | « Matériel commandé · 21 déc. » vient APRÈS « Pose · 18 déc. » : la chronologie se lit à l'envers. « Devis signé » et « Pose planifiée » n'ont pas de date. | étapes |
| 4 | c | « Bonjour » seul, sans civilité (`client_civilite` absent ; décision C12). | héros |
| 5 | c | Il manque la ligne « Garanties et notices » : aucun document de garantie n'est servi. Le bloc affiche « Aucun document à consulter pour le moment. » | Vos documents |
| 6 | d | Il manque « Dernières nouvelles » et les photos (GATED ACHT1903), « Confirmer / Proposer une date » (ACHT1902) et la marque sur un lien expiré (ACHT1907). | — |
| 7 | a | Un grand vide entre y=478 et y=775, au-dessus du pied. C'est la conséquence des blocs 5 et 6. | bas |
| 8 | décision | La phrase « Nous vous écrivons à chaque étape… » est omise. Raison donnée : elle serait fausse sans envoi automatique. | — |

## Sort des écarts du lot 1 (TelClient-T2)

| écart lot 1 | sort |
|---|---|
| T2-1 pied blanc, pas collé en bas | réglé (pied y 786-834) |
| T2-2 panne lue comme un lien expiré | non vérifié (pas de 500 provoqué) |
| T2-3 confirmer la date | GATED (d) |
| T2-4 nouvelles et photos | GATED (d) |
| T2-5 en route | réglé pour le titre (« Votre équipe est en route ») ; l'heure n'est toujours pas montrée (écart 1) |
| T2-6 salutation et conseillère | partiel : « Bonjour » seul ; le conseiller s'affiche « Responsable » (b) |
| T2-7 marque sur un lien expiré | GATED (d), non vérifié |
| 4 garanties | non fait (c) |
| 5 « Nous vous écrivons » | non fait (décision) |

## « Restes » de la lane (`fid/tel-lane.md`, ACHT1406)

- « Salma, suit votre dossier » : avec la pile, c'est « Responsable, suit votre dossier ». La donnée est semée, mais le rendu n'a aucun garde-fou contre un prénom qui est un rôle.
- Titre d'onglet : non vérifié.
- Le reste est conforme à ce que la lane annonce (GATED et clés manquantes).
