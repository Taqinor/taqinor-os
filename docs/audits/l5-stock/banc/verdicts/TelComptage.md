# TelComptage (téléphone) : PROCHE

Relu au banc, port 5310, commit 9e895ee625. Mesures prises des deux côtés, 390 × 844. Le reste est à 2 px près.
Serveur simulé d'après `services_comptage.py` (branche `claude/l5-stock-lot1`), pas le vrai serveur.

## Écarts visibles
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Code « B3 » | 22 px, large de 29,0 | 20 px, large de 26,4 | `.st-tc__recompte b` : 22 px (`88-compter-telephone-l5.css`) |
| « vous recomptez » | x = 183,0 | x = 180,4 | suit la correction du code |
| Vignettes de la liste « Ensuite » | dessins propres | boîte générique | socle commun : `dessin/genreArticle.js` |

## Défauts
1. **« Garder 4 » puis le bouton doré écrase le compte de l'autre.** Karim a compté 4, Omar saisit 3, conflit, Omar touche « Garder 4 ». La case garde 3, la bande dit « Il en manque 1 » (faux : Karim tombe juste) et le bouton dit « Garder 3 et continuer ». Un appui envoie 3 avec le nouveau `compte_le_lu` ; le serveur simulé l'accepte : base = 3, Omar. Cause : `Telephone.jsx` ne remet pas `valeur` après `garderLAutre`. Correction : reprendre le nombre gardé et passer à la suite.
2. **Deux corrections hors ligne écrasent le compte d'un autre.** Omar saisit 3 puis 5 sans réseau ; Karim compte 4 entre-temps. Au retour : le premier envoi reçoit 409, le second part sans `compte_le_lu` et passe. Base finale 5, sans question posée. Cause : `useComptage.js::saisir` omet `compte_le_lu` si `enAttente`. Correction : garder le `compte_le` lu avant la coupure ; à vérifier au serveur, qui ne compare que pour une autre personne.
3. **Un conflit reçu après coup n'offre pas le choix.** Il arrive dans « Refusé » avec « Réessayer / Abandonner », sans les boutons « Garder / Prendre ».
4. **Nouvelle feuille vide, sans issue.** Choisir un lieu crée la feuille puis montre « Aucun article sur cette feuille. » (voir `Inventaire.md`, défaut 1).
5. **Nom long : textes superposés.** La zone de l'article ne grandit pas. À 360 px, un nom de 50 caractères descend à y = 223 alors que « Combien en voyez-vous ? » commence à 216 ; à 59 caractères, 235, et le code sort en haut de la carte (97 pour 112). Vers 100 caractères, il couvre aussi la case. Correction : hauteur libre, ou deux lignes au plus.
6. **En-tête à 360 px :** « chiffres de 08:39 » finit à x = 237, sous « Finir plus tard » qui commence à 232. Hors ligne, à 390 px, l'heure est cachée aussi.
7. **Article au mètre :** « Il en manque N » et « Le système en attendait N » sans unité (lecture seule).

## Ce qui tient (joué)
- Rien sur l'attendu dans le DOM avant « Garder », même après avoir tapé un nombre.
- « Étagère vide : 0 » envoie 0 ; « Passer » n'envoie rien ; double appui sur « Garder » : un seul envoi.
- « 12,5 » est refusé (« Un nombre entier seulement ») et le bouton reste éteint.
- Hors ligne : le compte est gardé, puis rejoué avec la même clé.
- 60 lignes à 360 px : aucun débordement de côté.
