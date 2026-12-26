# TelComptage (téléphone) : FIDÈLE (relecture 3)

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

## Relecture 2 : PROCHE

Tête b6102570ff, port 5310, vrai Chromium, planche recapturée et mesurée des deux côtés à 390 × 844. Serveur toujours simulé.

**Visuel.** Code « B3 » à 22 px et « vous recomptez » : corrigés. Plus aucun écart mesuré au-dessus de 2 px. Reste : les vignettes de la liste « Ensuite » (`dessin/genreArticle.js`, socle commun).

| Défaut 1re relecture | Verdict | Preuve |
|---|---|---|
| 1. « Garder 4 » puis bouton doré | corrigé | la case prend 4, « Le nombre tombe juste », « Continuer » ; 1 seul PATCH, base 4, Karim |
| 2. Deux corrections hors ligne | corrigé | 1 seul geste, 1 clé, valeur 5, 409 au retour ; base 4 (8 essais sur 8) |
| 3. Conflit reçu après coup | **pas corrigé** | voir A |
| 4. Nouvelle feuille vide | corrigé | 1 POST, 12 articles ; double appui : 1 POST ; réponse perdue : 2 POST, même clé ; 409 : « Reprendre ce comptage » ouvre `?comptage=9` ; feuille sans ligne : le dit et n'ouvre rien |
| 5. Nom long | corrigé | 98 caractères à 360 px : trois lignes puis points, rien ne se touche |
| 6. En-tête à 360 px | partiel | corrigé sans refus (texte jusqu'à 224, bouton à 232). Avec un refus : voir B |
| 7. Unité au mètre | corrigé | « 1 m de plus », « Le système en attendait 3 m » |

60 lignes à 360 px : aucun débordement, le bouton doré reste atteignable.

### Défauts restants
- **A. BLOQUANT. Le conflit après coup ne pose pas la question.** 3 hors ligne, Karim compte 4, retour du réseau : « Refusé… Réessayer / Abandonner », sans « Garder 4 / Prendre 3 » (attendu 20 s). « Réessayer » renvoie la même chose et reçoit encore 409. Rouvrir l'article affiche « gardé, à envoyer », ce qui est faux. Après rechargement, la question vient et ses deux boutons marchent. Cause : `file.js::suiviDe` ne contient que les clés ; un geste gardé puis refusé garde la même, la feuille n'est pas relue. Correction : mettre l'état (gardé ou refusé) dans la chaîne.
- **B. Refus illisible dans l'en-tête, à 390 px.** « Finir plus tard » (x 262 à 374, y 71 à 119) couvre le titre (jusqu'à 319) et la raison du refus, qui sort aussi de l'écran (392 pour 390). On ne lit ni l'article ni la raison. Correction : sortir le cadre des refus de la ligne du bouton.

## Relecture 3 : FIDÈLE

Tête 5a4a07fa3f, port 5310, vrai Chromium, planche recapturée et mesurée des deux côtés. Serveur toujours simulé.

- **Visuel.** Aucun écart au-dessus de 2 px. Les vignettes de « Ensuite » sont celles de la planche.
- **A corrigé.** Sans recharger, la question « Garder 4 / Prendre 3 » vient au retour du réseau, sur un autre article, sur le même, et quand tout est compté. « Garder 4 » : 1 PATCH, base 4, Karim. « Prendre 3 » : second PATCH avec le compte montré, base 3. Le refus disparaît ensuite.
- **B corrigé.** Avec un refus, à 390 px : « Finir plus tard » y 8 à 56, cadre du refus y 64 à 204, x 16 à 374. À 360 px : cadre x 16 à 344, texte jusqu'à 330. Rien ne se couvre, tout se lit.

Remarque : la phrase de la question touche le haut de sa bande, sans marge. Le cadre « Réessayer / Abandonner » reste affiché en même temps que la question.
