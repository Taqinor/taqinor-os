# Sur le toit (téléphone, 390×844) : verdict du tour 5 (relecteur neuf)

Pile réelle (écran 5261, serveur 8051), profil `rev_technicien` (Hamza Chef), intervention 4 (Usine Atlas Plast, pose, jour 2 sur 4), jeudi 24/12/2026, 09:38 à 10:02.
Tête attendue 5ff2fc0376. L'écran servi ne porte pas son SHA : je le déduis du dossier de code de la pile (`code-5ff2fc037`) et du paquet servi, identique à celui bâti le 24/12 à 09:07.
Maquette : `maquettes/TelIntervention.dc.html`. Captures : `lot3/preuve-5/TelToitFin-NN-*.png` (cité « NN »), planche `TelToitFin-toit-cote-a-cote.png`.

## Verdict : PROCHE

La forme est celle de la maquette, à 1 px près sur les blocs mesurés, et les six points du tour 4 sont réglés.
Aucun point majeur. Trois points moyens d'usage empêchent FIDÈLE : le réseau lent bloque l'étape, « Arrivée » change une heure au premier toucher, et une photo en attente ne se rouvre pas.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T5-TOIT-1 | Moyen | **Pendant qu'une photo part, toute l'étape est bloquée.** « Prendre la photo suivante », les deux cases de la check-list et cinq tuiles s'éteignent (7 boutons sur 10). Photo de 12 Mpx en 3G émulée (750 kbit/s) : 7,05 s de blocage. Hors ligne, rien n'est bloqué : un réseau faible est donc pire que pas de réseau. La maquette montre une photo « à envoyer » et le travail qui continue. (13, 26) | Par le code |
| T5-TOIT-2 | Moyen | **La feuille « Arrivée » change une heure au premier toucher.** « Départ dépôt · déjà noté » envoie un nouveau départ sans demander, à la place de 07:30 (envoi arrêté par mon script). « Retour dépôt » note la fin de journée sans la question que pose « Terminer la journée ». Aucun « Annuler ». « déjà noté », avec sa coche, se lit comme un état et non comme un bouton. (37, 74) | Par le code |
| T5-TOIT-3 | Moyen | **Une photo en attente ne se voit pas et ne se rouvre pas.** Sa tuile est vide, le compte reste « 3 sur 6 », et la toucher rouvre l'appareil photo. La maquette montre la vignette avec un nuage et une coche, la compte (« 4 sur 6 ») et la toucher l'ouvre. Hors ligne, le technicien ne peut pas vérifier la photo qu'il vient de prendre. (33) | Par le code |
| T5-TOIT-4 | Forme | Hors ligne, le micro est éteint sans un mot à l'écran (le motif n'existe que dans le libellé caché : « Note vocale, au retour du réseau »), alors que le pied dit « Hors ligne : tout est gardé sur le téléphone. » (30) | Par le code : dire le motif. Garder un mémo hors ligne **demande une décision de Reda** |
| T5-TOIT-5 | Forme | Après la réponse à une photo, l'en-tête dit « Tout est envoyé » pendant que la tuile et le compteur disent encore « 1 à envoyer » : 0,3 à 1 s d'ordinaire, 3 s quand les lectures sont ralenties de 2,5 s. (14, 23) | Par le code |
| T5-TOIT-6 | Forme | Consignes, hors ligne : la note « Sans réseau, les cases cochées sont gardées… » s'insère au-dessus et pousse les cases d'environ 100 px sous le doigt. (07) | Par le code |

## Sort des points du tour 4

**6 RÉGLÉ, 0 PARTIEL, 0 NON FAIT, 0 RÉGRESSION.**

| Point | Sort | Constat | Preuve |
|---|---|---|---|
| T4-TOIT-1 « Tout est envoyé » pendant la signature des consignes | RÉGLÉ | Réponses ralenties de 3 s. Signature à 09:40:00.11 : « 1 à envoyer » de .113 à 09:40:04.625, puis « Tout est envoyé ». Bouton « Envoi… » éteint. | 09, 10 |
| T4-TOIT-2 case de sécurité vide pendant l'envoi | RÉGLÉ | Réponses ralenties de 2,5 s : quatre cases touchées en moins d'une seconde, toutes cochées aussitôt, les autres actives. Refus 500 : la case redevient vide et l'écran le dit. | 04, 05, 06, 08 |
| T4-TOIT-3 compte des séries faux après suppression | RÉGLÉ | 97 après l'ajout ; 96 / 222 sur la feuille et sur la carte 1,5 s après la suppression, et une fois la feuille fermée. Après un ajout hors ligne envoyé puis supprimé : juste en 2,3 à 2,5 s, rejoué deux fois. | 18, 19, 20, 24 |
| T4-TOIT-4 corbeille sans confirmation | RÉGLÉ | « Supprimer ce relevé ? », Garder ou Supprimer. Hors ligne, refus clair : « Suppression non effectuée : pas de réseau… » | 19, 22b, 25 |
| T4-TOIT-5 photo allumée, consignes illisibles | RÉGLÉ | Éteint, avec « Photo possible une fois les consignes lues. » ; « Réessayer » ramène tout. | 12, 12b |
| T4-TOIT-6 chevron hors de la colonne | RÉGLÉ | Juste après « Check-list », dans la colonne. | 11 |

Restes plus anciens :
- G8, « Arrivée » : RÉGLÉ. La feuille s'ouvre sur place (37), avec le défaut T5-TOIT-2.
- G6, consommation pré-remplie au prévu : PARTIEL, inchangé. 216 proposés pour 96 relevés ; l'écran prévient et offre « Reprendre 96 » (41). Hors de la maquette, non compté.
- « Connexion perdue… » hors ligne : pour une photo, ce message est derrière « Photo en file ». Il passe devant quand on change d'écran sans réseau (voir T4-FIN-2 dans `TelFin.md`).

## Forme mesurée, étape 3 (réel / maquette, en px)
Carte y 212 / 213, h 410 / 410 ; tuiles y 282 et 350 / 283 et 351 ; cases y 450 et 502 / 451 et 503 ; pied y 740 / 740, h 104 / 104 ; bouton photo h 56. Tout tient en 844 px sans défiler.

## Tâche ACHT1407 : TENUE À L'ÉCRAN, avec une réserve
Écarts nommés dans la tâche :
- C, contradiction sur le réseau : levé pour la signature, les coches, les séries et hors ligne. Reste un bref désaccord après une photo (T5-TOIT-5) : c'est la réserve.
- D, champs à 40 px et champ de fichier natif : champs de « Consommation » à 48 px ; la prise de photo passe par le grand bouton. L'onglet « Photos » du détail n'a pas été rouvert.
- E, notification sur le bandeau : levé, les messages de cet écran sortent en bas.
- F, étape 4 : levé, elle mène à « Fin de journée » (43).
- « Arrivée » et description sur une ligne : levé.

La tâche vise « PROCHE sans écart nommé » : ses propres écarts sont levés ; les points T5 n'étaient pas dans sa liste.

## À ne pas casser
- Hors ligne : photo et coche gardées, « 1 » puis « 2 à envoyer », tout part seul au retour (09:48:29).
- Une photo déjà envoyée s'ouvre en grand sans réseau (34).
- « Check-list » : qui et quand sur chaque point, et décocher marche (36).
- « Tout le détail » revient bien à « Sur le toit » ; « Le client signe le dernier jour. » (42).

## Pas essayé
- Étape 5, signature du client : interdite. Donc « il passe les étapes 1 à 5 » est vu de 1 à 4.
- Lecture d'un code-barres par la caméra, enregistrement réel d'un mémo, vrai téléphone.
- Rechargement complet sans réseau : la pile n'a pas de service worker, elle ne peut pas le dire.

## Données
- Remis : « Coffret DC » et « Onduleur » décochés (6 / 11), numéros SN-T5-A à F supprimés (96 / 222).
- Reste changé : douze consignes cochées et signées par Hamza Chef (09:40:04) ; quatre photos ajoutées (toiture avant, tableau avant, toiture après, onduleur) ; des rapports d'erreur créés par l'application pendant mes coupures. Suite dans `TelFin.md`.
