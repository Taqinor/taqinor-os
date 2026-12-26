# Numero (bureau) : PROCHE

Relecture neuve du commit `923e363355`. Capture reprise avec `capturer.mjs` (port 5311) : aucun débordement, aucune erreur console, aucune route non servie. Planche et réel mesurés avec Playwright. Aucun fichier du produit modifié.

## Écarts à la planche (lane)
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Carte nuit, numéro (14 px) et lien article (13 px) | `rgb(199 204 227)` | blanc | `89-numero-l5.css`, `.st-num__heros h1` et `a` : `--st-nuit-texte` vaut `rgb(255 255 255)` dans `72-jetons-l5.css` ; écrire `rgb(199 204 227)` |
| Carte nuit, vignette | y 192 | y 195 | remonter de 3 px |
| « Départ à confirmer » | y 248 | y 251 | remonter de 3 px |
| « Ouvrir le chantier » (Sa vie) | x 904 | x 908 | 4 px à gauche |
| Bouton de la carte de droite | « Voir les 7 numéros » | « Ouvrir le chantier » | reprendre le texte, ou dire pourquoi il change |
| Bord des boutons blancs | alpha .14 | alpha .10 | .14 |

## Écarts dus au serveur (non comptés)
- Étape « Chargé dans la camionnette » absente : la frise passe de 4 à 3 étapes (y 451/542/633/724 -> 467/588/709).
- « rendu le 11 déc. », « Enregistrée chez le fabricant ? », « Photo de l'étiquette » : absents. « Réclamation » remonte de y 452 à y 319 et laisse un vide dans la carte Garantie.
- « par Karim » (chargement) : non servi. « par Omar » (réception) est en revanche SERVI : `recu_par_username`, `apps/stock/serializers.py:1948`, sur `/stock/receptions-fournisseur/` que `lireFiche` lit déjà. Cette part revient à la lane.
- Nom court : `nom_court` est dans le banc (`base.mjs`) mais dans aucun fichier de `apps/stock`. D'où des noms sur deux lignes dans « Les numéros de Villa Tazi ». L'écran devrait tout de même passer par `nomCourt()` (`commun/mots.js`), ce qu'il ne fait pas.
- `GET /stock/gestes/bilan/` n'existe pas dans le backend de cette branche. Rendu avec 404 : ville, date promise et « sur N » disparaissent, sans faux chiffre.

## Défauts de code (rendus, sauf mention)
1. **Date de pose sans année.** `numero/donnees.js::dateLongue` retire l'année. Appareil posé le 2024-11-25 : « depuis le lundi 25 novembre », à côté de « 763 jours après la pose ». Garder l'année quand elle n'est pas l'année en cours.
2. **Appareil remplacé ou hors service affiché « Posé ».** `donnees.js::etatDe` ignore `Equipement.statut`. Avec `remplace` puis `hors_service` : grand mot « Posé », et l'appareil compte dans « Posés 3 ».
3. **« Aucune réclamation » affirmé sans le savoir.** `donnees.js::lireFiche`, ligne 78. Si le parc répond sans l'appareil (hors de la portée du technicien, ou mis au rebut : exclu par défaut côté serveur), l'écran dit « Sorti, aucune réclamation » et « 0 posés ». Un numéro sorti sans appareil visible doit laisser la réclamation absente.
4. **Appareil au rebut absent du registre** : « Ce numéro n'est pas chez nous. », alors que la société l'a eu. Lire avec `?rebut=tous`.
5. **Compte plafonné à la page.** Aucun `page_size` envoyé ; le serveur en rend 50. 68 numéros correspondants : « 50 appareils trouvés / 50 numéros contiennent ». `chercherNumero` doit lire `count`. Au-delà de 50 numéros, la liste d'un article perd ses comptes (« Liste partielle », honnête).
6. **Noms longs à 1180 x 820.** Article de 95 signes et chantier de 39 : dans la carte nuit (hauteur fixe 196 px) le lien article recouvre la ligne du chantier et sort de la carte (202 px pour 196) ; « Ouvrir la fiche article » passe sur trois lignes, rogné. Avec un nom d'article de 49 signes : pas de recouvrement, mais le bouton tient sur deux lignes et « promis à… » est rogné sans points de suspension. Correction : `min-height` ou coupe à deux lignes, `white-space: nowrap` sur le bouton.
7. **Accords** : « 1 reçus », « 1 posés », « 1 jours après la pose ».

## Vérifié sans défaut
- Demande de garantie refusée (400, 403) : le motif est affiché, rien n'est annoncé comme fait. L'écriture passe par `useEnvois`.
- 500 sur cette demande : « Gardé, partira avec le réseau » (règle commune de `useEnvois`). Risque de doublon au renvoi non vérifié.
- Toutes routes en panne : message et « Réessayer ». Article nul : zones absentes, pas de zéro. Liste de 30 numéros : elle défile, rien de superposé.
- « Voir la réception » : `/stock/achats` s'ouvre aussi pour un technicien et un magasinier (pas de renvoi vers `/403`).

## Non couvert
Backend non exécuté (droits et champs lus dans le code). `Numero.test.jsx` lu, non lancé. Impression d'étiquette non rendue.

## Relecture 2 (œil neuf, correctif 5706ce4773) : PROCHE
Il ne reste qu'un écart de la lane, petit. `Numero.test.jsx` lancé : 17 tests passés. Backend non exécuté.

### Défauts du verdict 1, rejoués à 1180 x 820
| Défaut | Verdict | Rendu |
|---|---|---|
| 1. Année | ok | « depuis le lundi 25 novembre 2024 », « mardi 12 novembre 2024 », « 763 jours après la pose » |
| 2. Remplacé, hors service | ok, avec une régression (ci-dessous) | « Remplacé », « Hors service » ; « 8 reçus, 5 en stock, 2 posés » |
| 3. « Aucune réclamation » non su | ok | Appareil hors de portée : « Sorti », sans ligne de réclamation ni « 0 posé ». Parc en 403 : « Posé ou sorti », « Votre compte ne voit pas le parc installé. » Parc en 500 : « Le parc installé ne répond pas. » Réclamations en 500 : ligne absente |
| 4. Rebut absent | ok | « Au rebut ». Numéro inconnu avec parc refusé : « Numéro introuvable pour le moment. » |
| 5. `count` | ok | 68 : « 68 appareils trouvés ». 260 : « Au moins 260 », « Liste coupée : 200 numéros montrés. Précisez la saisie. » |
| 6. Noms longs | ok | Carte nuit : rien ne se recouvre ni ne sort. Bouton du haut sur une ligne, noms coupés avec points de suspension. La date de pose est coupée dans la carte nuit, mais lisible dans « Sa vie » ; les comptes sous le titre de la liste sont coupés, mais lisibles sur les onglets |
| 7. Accords | ok | « 1 reçu, 0 en stock, 1 posé », « 1 jour après la pose » |

### Régression
**Total du chantier faux après un remplacement.** `numero/donnees.js::lireFiche` retire maintenant l'appareil `remplace` de `releves`, et `releveDuChantier` ne lit que les articles qui ont encore un appareil. Au banc, le bilan de Villa Tazi dit 1 onduleur et 8 panneaux posés. Onduleur en `remplace` : la ligne onduleur disparaît et la carte dit « 6 relevés sur 8 » au lieu de « 6 relevés sur 9 » avec « 0 sur 1, 1 à relever ». Même effet pour un appareil au rebut (déjà vrai avant le correctif). Correction : garder la ligne des articles dont l'appareil est retiré, avec 0 relevé et la quantité du bilan.

### Écart restant (lane), 1440 x 900
- « Voir la réception » : x 915 sur la planche, 911 au réel (4 px à gauche).

### Écarts dus au serveur (non comptés)
- Étape « Chargé dans la camionnette Karim » absente : les trois étapes sont à y 467, 588, 709 au lieu de quatre à 451, 542, 633, 724.
- Absents : « rendu le 11 déc. », « par Karim », « Enregistrée chez le fabricant ? » (Oui / Pas encore), « Photo de l'étiquette » (Ajouter).
- `emplacement_nom` et `installation_nom` : servis par le banc, pas par le backend de cette branche ; présents dans l'exemple de contrat de `claude/l5-stock-lot1`.

### Non couvert
Étiquette imprimée, envoi réel d'une demande de garantie.

## Relecture 3 (tête 824f7d3f58) : FIDÈLE
Aucun écart de la lane à 1440 x 900. Les données non servies (liste de la relecture 2) laissent des vides et n'affichent rien de faux. `Numero.test.jsx` : 21 tests passés.
- **« Voir la réception » : ok.** x mesuré 915,4 au réel, 915 sur la planche. « Ouvrir le chantier » : 904,1 pour 904.
- **Total du chantier : ok.** Onduleur remplacé, puis au rebut : « 6 relevés sur 9 », onduleur « 0 sur 1, 1 à relever ». Hors service : toujours compté, « 7 relevés sur 9 ».
- **Ce que dit le bilan** (`stock/bilan_chantier.py::bilans`, branche `claude/l5-stock-lot1`, lu) : `pose` vient des sorties de stock. Il ignore l'état de l'appareil au parc, donc un remplacé ou un rebut reste dans la quantité posée.

### Défauts restants, non bloquants
1. **« 0 sur 0 » avec une coche verte** (rendu avec un bilan forcé à `pose: 0`). Cas : seul appareil de l'article au rebut ou remplacé, sortie de pose non enregistrée pour cet article. `numero/donnees.js::releveDuChantier` accepte `pose >= 0`. Correction : `sur` seulement si `pose > 0`.
2. **Remplaçant chargé pour le même chantier** (lu, non rendu) : le bilan dirait 2 posés pour 1 en place, donc « 1 sur 2, 1 à relever » alors que rien ne manque. À trancher quand le remplacement passera par un chargement.
