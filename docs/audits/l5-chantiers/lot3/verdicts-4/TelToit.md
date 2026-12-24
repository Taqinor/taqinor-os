# Sur le toit (téléphone, 390×844), relecture du tour 4

Pile réelle (écran 5261, serveur 8051), tête ae2cef46ef, base fraîche, profil `rev_technicien`, intervention 4
(Usine Atlas, pose, jour 2 sur 4), jeudi 24/12/2026 entre 07:04 et 07:20. Maquette : `maquettes/TelIntervention.dc.html`.
Verdict écrit avant la lecture du tour 3.

## Verdict : PROCHE

La forme est FIDÈLE : à l'étape 3, tous les blocs mesurés tombent à 3 px au plus de la maquette (carte y 212 / 213,
h 410 / 410 ; tuiles 282 et 350 / 283 et 351 ; cases 450 et 502 / 451 et 503 ; pied 740 / 740, h 104 / 104), et tout
tient en 844 px sans défiler. Ce qui reste est de l'usage : la pastille ment pendant la signature des consignes, la
coche de sécurité ne répond pas au doigt, et le compte des numéros de série reste faux après une suppression.

## Ce qui sépare de FIDÈLE

### Majeurs
Aucun.

### Moyens
- **T4-TOIT-1. « Tout est envoyé » reste affiché pendant l'envoi de la signature des consignes.** Réseau ralenti de
  3 s, « Signer les consignes » : envoi parti à 07:08:48.997, réponse à 07:08:52.610 ; le relevé image par image ne
  montre AUCUN changement de la pastille entre les deux (elle dit « Tout est envoyé » avant, pendant et après). Tous
  les autres envois essayés (coches, photo, numéro de série) passent bien à « 1 à envoyer ». Le bouton est seulement
  grisé, sans « Envoi… » (`TelToit-11`). Limite : à ce moment l'en-tête est défilé hors de vue ; vu une fois, non
  rejouable sur l'intervention 4 (consignes signées). Fermable par le code.
- **T4-TOIT-2. La case de sécurité touchée reste VIDE pendant l'envoi, et les onze autres sont bloquées.** Réseau
  ralenti de 2,5 s, on touche « EPI portés » : la case reste blanche jusqu'à la réponse, toutes les cases sont
  éteintes (`TelToit-08`). Les douze consignes se cochent donc une par une : 07:07:02 à 07:07:51, 49 s. La check-list de pose, elle, montre la coche tout
  de suite (`TelToit-17`). Sur un toit au réseau faible, le technicien croit que son doigt n'a pas pris.
  Fermable par le code.
- **T4-TOIT-3. Le compte des numéros de série reste faux après une suppression.** « Scanner », ajouter un numéro,
  puis le supprimer par la corbeille : la feuille dit « 96/222 », on la ferme, la carte dit encore « 97 / 222
  appareils » 8 s après (`TelToit-38` avant, relevé 07:16:55 ; rejoué deux fois). Seul un rechargement corrige.
  Fermable par le code.

### Forme
- **T4-TOIT-4.** La corbeille d'un numéro de série supprime au premier toucher, sans confirmation ni « Annuler »,
  dans une liste de 96 lignes (`TelToit-37`, envoi `supprimer-serial` parti 0 s après le toucher). Fermable par le code.
- **T4-TOIT-5.** Consignes de sécurité illisibles (réponse 500 forcée) : la carte dit bien « Consignes indisponibles.
  Réessayer », sans « En cours », mais « Prendre la photo suivante » reste allumé, alors que consignes lues et non
  signées il est éteint avec « Photo possible une fois la sécurité signée » (`TelToit-07` contre `TelToit-08`).
  Fermable par le code.
- **T4-TOIT-6.** Un chevron « › », absent de la maquette, déborde dans la marge droite de la carte après « 6 / 11 »
  (`TelToit-16`). Il dit que la ligne s'ouvre : utile, mais hors de la colonne. Fermable par le code.

Écarts de texte qui ne comptent pas : « 222 appareils » au lieu de « 216 panneaux » (l'intervention compte aussi 6
onduleurs, le mot de la maquette serait faux) ; « Arrivée déclarée, sans position » et « 12 sur 12 » (données du semis).

## Points demandés exprès
- Aucune étape « En cours » avant la lecture de la sécurité : **ok**. Lecture retardée de 6 à 8 s : l'écran reste sur
  « Chargement de la journée… » sans « En cours », consignes signées ou non (`TelToit-06`, `TelToit-13`).
- « Tout est envoyé » jamais pendant un envoi : **partiel**. Ok pour les coches, la photo, le numéro de série et le retour du
  réseau ; faux pour la signature des consignes (T4-TOIT-1). Hors ligne, il réapparaît aussi 43 ms au dépôt d'une photo
  (07:14:05.553 à .596), invisible à l'œil.

## À ne pas casser
- Hors ligne : la photo et la coche sont gardées, la pastille compte « 1 » puis « 2 à envoyer », la tuile dit « à
  envoyer », le pied dit « Hors ligne : tout est gardé sur le téléphone. » ; au retour du réseau tout part seul et la
  pastille ne repasse à « Tout est envoyé » qu'après la dernière réponse (07:14:39.95) (`TelToit-32` à `36`).
- L'heure du geste est gardée : coche faite hors ligne à 07:14:09, envoyée à 07:14:31 avec 07:14:09.
- « Voir tout » : qui, quand, et décocher ; « Arrivée », « Sécurité », « Fin de journée », la photo en grand : tout
  s'ouvre et revient. Aucun montant, à l'écran comme dans les réponses lues.

## Non essayé
- Lecture d'un code-barres par la caméra, enregistrement réel d'un mémo (pas de micro : l'écran répond « Micro
  indisponible. », `TelToit-31`), un vrai téléphone, l'étape 5 (signature du client, interdite).
- À vérifier : hors ligne, le message « Connexion perdue. Vérifiez le réseau, puis réessayez. » est dans la page avec
  « Photo en file, envoi automatique au retour du réseau » (texte relevé à 07:14:09), mais je ne l'ai vu devant sur
  aucune capture (`TelToit-33`, `39`, `40`) : pas compté.

## Données
- Remis : « Coffret DC » décoché (6 / 11), les trois numéros « SN-ESSAI-T4B / T4C / T4D » supprimés (96 / 222).
- Reste changé : conditions GPS acceptées, douze consignes cochées et signées par Hamza Chef (07:08:52), photos 153
  (toiture avant) et 154 (tableau avant), relevés de position partis de « Ma journée ».
- PAS de moi : une photo est arrivée à 07:18 dans « Toiture avant pose » (une capture de « Ma journée »,
  `TelToit-44-detail-photos.png`). Un autre relecteur écrit donc aussi sur l'intervention 4.

---

## Sort des points du tour 3 (lu après ce qui précède, puis rejoué)

| Tour 3 | Sort | Preuve |
|---|---|---|
| M1 « Tout est envoyé » pendant qu'une photo part | RÉGLÉ pour la photo, PARTIEL pour l'écran | photo ralentie de 3 s : « 1 à envoyer » en tête, au compteur et sur la tuile (`TelToit-15`) ; reste la signature des consignes (T4-TOIT-1) |
| M2 vignettes cassées hors ligne et après | RÉGLÉ | Ma journée, « Continuer », réseau coupé, coche + numéro : vignettes intactes, et encore au retour (`TelToit-39` à `43`) |
| Moyen 1, pied à deux lignes hors ligne | RÉGLÉ | pied y 740, h 104, une ligne (`TelToit-42`) |
| Moyen 2, pastille ambre quand tout est parti | RÉGLÉ | blanche, coche verte (`TelToit-16`) ; « Ma journée » garde l'ambre et le nuage (`TelToit-26`, autre écran) |
| Moyen 3, noms de photo qui débordent | RÉGLÉ | deux lignes au plus, « Tableau / (avant) » (`TelToit-16`) |
| Moyen 4, feuille des séries pas à jour hors ligne | RÉGLÉ | feuille « 97/222 », écran « 97 / 222 » (`TelToit-41`, `42`) ; le défaut existe maintenant à la suppression (T4-TOIT-3, non testé au tour 3) |
| Moyen 5, messages sur la barre d'avancement | RÉGLÉ | ils sortent en bas, sur les étapes à venir, quelques secondes (`TelToit-40`) |
| Forme, « 11 prises » | RÉGLÉ | un seul compte |
| Forme, « › » hors de l'alignement | NON FAIT | T4-TOIT-6 |
| Forme, « appareils » | gardé | mot juste, voir plus haut |
| Forme, libellés du détail sous leur case | RÉGLÉ | `TelToit-24` |
| Reste du tour 2 : G7 photo avant signature des consignes | RÉGLÉ | éteint et expliqué (`TelToit-08`), sauf consignes illisibles (T4-TOIT-5) |
| Reste du tour 2 : G8 « Arrivée » ouvre le détail | PARTIEL, inchangé | `TelToit-23` |
| Reste du tour 2 : G9 signature offerte tous les jours | RÉGLÉ | « Le client signe le dernier jour. » (`TelToit-44-detail-signature`) |
| Reste du tour 2 : G6 consommation pré-remplie au prévu | PARTIEL, inchangé | 216 pour 96 relevés, « Reprendre 96 » (`TelToit-44-detail-conso`) |

Aucune régression.
