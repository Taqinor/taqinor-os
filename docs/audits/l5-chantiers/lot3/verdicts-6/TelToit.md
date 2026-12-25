# Sur le toit (téléphone, 390×844) : verdict du tour 6 (relecteur neuf)

Pile réelle (écran 5261, serveur 8051), profil `rev_technicien` (Hamza Chef), intervention 4 (Usine Atlas Plast, pose, jour 2 sur 4), jeudi 24/12/2026, 11:00 à 11:34.
Tête attendue 3d3e6c5a89. L'écran ne porte pas son SHA : je le déduis du dossier de code servi (`code-3d3e6c5a8`) et du paquet servi, identique à celui bâti à 10:51.
Maquette : `maquettes/TelIntervention.dc.html`. Captures : `lot3/preuve-6/TelToitFin-NN-*.png` (cité « NN »), planche `TelToitFin-toit-cote-a-cote.png`.

## Verdict : PROCHE

La forme est celle de la maquette, à 1 px près, et cinq des six points du tour 5 sont réglés.
Aucun point majeur. Deux points moyens empêchent FIDÈLE : la photo qu'on vient de prendre reste sans image, et une case refusée par le serveur reste cochée.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T5-TOIT-3 | Moyen | **La photo qu'on vient de prendre n'a ni image ni compte.** Sa tuile est un rectangle bleu nuit. La toucher ouvre « La photo est enregistrée, mais son image ne s'affiche pas. Réessayez plus tard ; si cela dure, prévenez le bureau. » Le compte l'exclut (« 1 à envoyer · 3 sur 6 ») ; la maquette la compte. Vu cinq fois, deux images, réseau lent et hors ligne. L'image ne vient qu'après être passé par « Ma journée ». (10, 11, 12, 14, 20, 21 ; 28, 29) | Par le code |
| T6-TOIT-1 | Moyen | **Case de la check-list refusée par le serveur (500 simulé) : elle reste cochée.** « Mise à jour impossible. » passe environ 4 s, puis la case reste dorée plus de 15 s, le compte reste « 6 / 11 » et l'en-tête dit « Tout est envoyé ». Au rechargement, elle est vide. Le technicien croit le point noté. Rejoué deux fois (11:21:49, 11:23:11). (51, 56, 57) | Par le code |
| T6-TOIT-2 | Forme | Hors ligne, revenir de « Ma journée » affiche « Connexion perdue. Vérifiez le réseau, puis réessayez. » par-dessus l'étape « Fin de journée » et par-dessus la photo ouverte, alors que tout est gardé. (28, 29) | Par le code |
| T5-TOIT-4, reste | Forme | Dicter un mémo sans réseau reste impossible ; l'écran le dit maintenant. | **Demande une décision de Reda** |

Cause de T5-TOIT-3, mesurée dans le navigateur : l'image préparée pour la tuile pèse 34 octets de texte (« func… ») au lieu de 39 102. L'écran prend `source.bytes` pour des données, alors que c'est une fonction du fichier dans les navigateurs récents. Le fichier d'origine, lui, se lit. Vu avec Chromium ; pas essayé sur un vrai téléphone.

## Sort des points du tour 5

**5 RÉGLÉ, 1 PARTIEL, 0 NON FAIT, 0 RÉGRESSION.**

| Point | Sort | Constat | Preuve |
|---|---|---|---|
| T5-TOIT-1 étape bloquée pendant l'envoi | RÉGLÉ | Photo de 12 Mpx à 300 kbit/s, 17 s d'envoi : aucun bouton éteint. J'ai coché une case, pris une deuxième photo et ouvert « Scanner » pendant ce temps. | 11b, 13, 14, 15 |
| T5-TOIT-2 « Arrivée » change une heure sans demander | RÉGLÉ | « Remplacer l'heure d'arrivée ? Une heure est déjà notée : 08:12. Elle sera remplacée. » Même question pour le départ, et pour le retour au dépôt. Rien n'est écrit avant l'accord ; « Annuler » dans le message arrête bien l'envoi. | 30 à 35 |
| T5-TOIT-3 photo en attente | PARTIEL | La toucher ne rouvre plus l'appareil photo. Image et compte manquent : voir plus haut. | 10 à 14, 20, 21 |
| T5-TOIT-4 micro éteint sans un mot | RÉGLÉ | Pied : « Tout est gardé. La dictée demande le réseau. » | 20, 22, 23 |
| T5-TOIT-5 « Tout est envoyé » trop tôt | RÉGLÉ | Réponses et lectures ralenties de 2,5 s : jamais les deux à la fois. Le compte suit 1,7 s après la tuile. | 03b.log, 07.log |
| T5-TOIT-6 cases qui descendent sous le doigt | RÉGLÉ | Cases à y 522 avant et après la coupure. | 05.log |

Contre-vérifications demandées :
- Signature des consignes ralentie de 3 s : « 1 à envoyer », puis « Tout est envoyé ». RÉGLÉ.
- Numéros de série après suppression : 97 puis 96, sur la feuille en 4 s environ, sur la carte en 13 s environ, sans recharger (41, 42, 45, 46). RÉGLÉ, avec ce retard sur une pile chargée.
- Consommation (hors maquette) : 216 proposés pour 96 relevés ; l'écran prévient et offre « Reprendre 96 » (94). Inchangé, non compté.

## Ce qui est juste, à ne pas casser
- Photo refusée par le serveur : motif lisible, la tuile redevient « suivante », « 1 en échec » (43, 44).
- Consigne refusée : la case redevient vide, contrairement à la check-list.
- Coche hors ligne : comptée tout de suite, partie seule au retour.
- Suppression d'un numéro : confirmation « Garder / Supprimer ».
- Après la fin de journée : « Journée terminée », cinq étapes lisibles, « Voir le bilan du jour » (77).
- Aucun « DH » sur les écrans ouverts.

## Remarques, non comptées
- À 6 sur 6, le grand bouton dit encore « Prendre la photo suivante » (52).
- Les boutons de confirmation du dernier numéro de série sont à demi sous le bord de la feuille (41).
- « Annuler », dans le message d'heure, est petit (environ 24 px, estimé à l'œil).

## Forme mesurée, étape 3 (réel / maquette, en px)
Carte y 212 / 213, h 410 / 410 ; tuiles y 282 et 350 / 283 et 351, h 62 ; cases y 450 et 502 / 451 et 503, h 48 ; pied y 740 / 740, h 104 / 104 ; bouton photo h 56. Tout tient en 844 px sans défiler.

## Tâche ACHT1407 : TENUE À L'ÉCRAN, avec une réserve
Les écarts nommés dans la tâche restent levés : tuiles, deux points suivants, séries, ligne d'arrivée, étapes à venir, étape 4 qui mène à « Fin de journée ». Réserve : T5-TOIT-3, l'image de la photo en attente. L'onglet « Photos » du détail n'a pas été rouvert.

## Pas essayé, ou à vérifier
- Étape 5, signature du client : interdite. Code-barres par la caméra, vrai mémo vocal, vrai téléphone : impossibles ici.
- `rev_technicien2` : arrêté à l'accord de géolocalisation, que je n'avais pas le droit de donner (90, 91). L'accès d'un technicien non affecté à l'intervention 4 n'est donc pas jugé.
- Clients des chantiers 81 et 82 : ils n'apparaissent pas sur ces deux écrans.
- Rechargement sans réseau : la pile n'a pas de service worker.

## Données
- Remis : « Coffret DC » et « Onduleur » décochés (6 / 11) ; numéros SN-T6-A et SN-T6-B, créés par moi, supprimés (96 / 222).
- Reste changé : accord GPS de `rev_technicien` ; douze consignes signées par Hamza Chef (11:04) ; six photos demandées ajoutées ; des rapports d'erreur créés par l'application pendant mes coupures. Suite dans `TelFin.md`.
