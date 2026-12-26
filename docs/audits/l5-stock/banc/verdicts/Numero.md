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
