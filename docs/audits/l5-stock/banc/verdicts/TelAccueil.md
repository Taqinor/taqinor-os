# TelAccueil — verdict : PROCHE
Relu sur `726eba7936`, capture reprise au port 5302 : `deborde`, `petits`, `basses`, `erreurs` vides, `dores` 1. Mesures à 390 × 844, des deux côtés, avec Playwright.

## Écarts à corriger
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Lignes « À faire », vignettes et textes | vignette x 26, texte x 76 | x 22 et x 72 | `.st-at-ligne` : `padding: 0 6px 0 10px` (les deux côtés sont inversés) |
| Chevrons des lignes | x 353 | x 349 | même correction |
| Chevron de « Pompe OSP 7,5 CV » | présent, x 353 | absent (`lignesDuJour`, `retards` sans `to`) | donner une destination, par exemple la fiche `/stock/produits/<produit_id>` |
| Chevron de « Riad Fassi » | présent, x 353 | absent (`to` nul si ça manque et que la pose n'est ni aujourd'hui ni demain) | donner une destination |
| Titres des lignes et « Charger Villa Idrissi » | interlettrage -0,01em (153,7 px) | normal (157,2 px) | `letter-spacing: -0.01em` sur `.st-at-ligne__textes strong` et `.st-at-faire h2` |

« au bureau de relancer » : y 389 contre 390,5. Tuiles, recherche, bouton doré, barre du bas : ≤ 2 px.

## Écart dû au serveur
- « Aujourd'hui · 6 rails, 40 m de câble » : `a_rendre[]` ne sert pas le jour du retour ; le réel écrit « 6 rails, 40 m de câble ».

## Défauts de code
1. `accueiltelephone/phrases.js::resume` : le nom compté est celui du DESSIN, pas de l'article. Exécuté : 10 disjoncteurs + 3 parafoudres → « 13 coffrets » ; 200 vis → « 200 crochets » ; 2 structures → « 2 rails ». Un magasinier attend ou rend le mauvais matériel. Ne regrouper que si le premier mot du nom est ce mot de métier.
2. Même fonction : l'unité est perdue hors câble. 12 m de rail → « 12 rails ».
3. `lignes.js::lignesDuJour` : seul `manque[0]` est dit. Trois articles manquants se lisent « Il manque 1 … », sans dire qu'il y en a d'autres (lu dans le code).
4. `phrases.js::partiesManque` : « Il manque 440 m Câble solaire 6 mm² noir, pas commandé. » (exécuté) ; `nombreDe` dit « 440 m de câble… ».

## Clés lues, contre `aujourdhui_stock.json`
Toutes les clés servies que lit l'écran existent dans l'échantillon, sauf `nom_court`, lu avec repli sur `nom`, et `manque[].reste`, lu avant `quantite`. Le banc AJOUTE `nom_court` : avec l'échantillon tel quel, l'écran écrit « Pompe immergée OSP 7,5 CV » et « Coffret AC 63 A ». `reception_commencee.par` est lu, mais l'échantillon ne montre que `null` : forme non vérifiable.

## États difficiles (360 px)
Noms longs et 30 chargements, sections `null`, panne 500 : rien de coupé ni de superposé, aucun zéro inventé. Les titres longs touchent les filets : 0 px au-dessus et au-dessous (ajouter environ 8 px de marge verticale à `.st-at-ligne`).

## Non vérifié
La route `aujourdhui/` elle-même : absente de `apps/stock/urls.py` sur cette branche.

# Relecture 2 — verdict : PROCHE (deux corrections d'une ligne)
Relu sur `b99cf97ed5`, port 5322, capture reprise : `deborde`, `petits`, `basses`, `erreurs` vides, `dores` 1, `hauteurPage` **845**. Textes, blocs et icônes relevés des deux côtés à 390 × 844.

## Écarts qui restent
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Hauteur de page | 844 | 845 à 390 × 844 : la page glisse d'un pixel. 1re ligne de la liste : 73 au lieu de 72 | `.st-at-alerte` (inline-flex) agrandit sa ligne de texte (41 px pour 38). Ajouter `vertical-align: top` : essayé dans la page, 844 et 72 |
| Tuile « Compter », bout droit de la barre | arrondi 3 px | carré, 0 px | `border-radius: 3px` sur `.st-at-barre span` |

Tout le reste ≤ 2 px, mêmes polices, graisses et couleurs (« au bureau de relancer » : +2 px). Non servi : le jour du retour (« Aujourd'hui · 6 rails… »).

## À 360 px de large
Page de 883 px pour 844 : ce n'est pas un pixel de trop, ce sont des textes qui passent à la ligne (882 après la correction). Aucun débordement en largeur, rien de coupé ni de superposé (normal, noms longs et 30 chargements, sections `null`, panne 500).

## Défauts de la relecture 1, rejoués dans le navigateur
| Défaut | Verdict | Preuve |
|---|---|---|
| Vignettes, textes, chevrons, interlettrage | ok | aucun écart relevé ; chevrons de la pompe et de Riad Fassi présents, vers `/stock/produits/<id>` |
| 1. Nom du dessin au lieu de l'article | ok | « 10 disjoncteurs, 3 parafoudres, 200 × Vis inox, … 2 structures » |
| 2. Unité perdue | ok | « 12 m · Rail alu » |
| 3. Seul `manque[0]` était dit | ok | trois manques dits, chacun avec son état de commande |
| 4. « 440 m Câble… » | ok | « 440 m de câble solaire 6 mm² noir, commandé » |
| Titres longs collés aux filets | ok | 5 px de marge en haut et en bas |

## Non vérifié
La route `aujourdhui/` : toujours absente de `apps/stock/urls.py` sur cette branche. `reception_commencee.par` : l'échantillon ne montre que `null`.

# Relecture 3 — verdict : FIDÈLE
Relu sur `8ea8aa08ce`, port 5322, capture reprise : `deborde`, `petits`, `basses`, `erreurs` vides, `dores` 1, `hauteurPage` 844. Textes, blocs et icônes relevés des deux côtés à 390 × 844.
- Hauteur de page : ok, 844 ; première ligne de la liste à 72.
- Barre de « Compter » : ok, bout droit arrondi, aucun écart de bloc relevé.
- Seul écart : « Aujourd'hui · 6 rails, 40 m de câble » devient « 6 rails, 40 m de câble ». `a_rendre[]` ne sert pas de date ; l'écran l'omet sans rien inventer, mais ne le signale pas.
- 360 px (882 de haut), 412 px, noms longs et 30 chargements, sections `null`, panne 500 : rien de coupé, aucun débordement.
- Non vérifié : la route `aujourdhui/` au serveur.
