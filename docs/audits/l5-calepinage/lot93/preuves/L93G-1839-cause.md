# ACAL1839 — pourquoi la maison n'arrive pas à l'écran (relecteur G, lot 94)

**Cause, établie dans le navigateur d'essai : la toile de la carte change de taille après son premier dessin.** Le WebKit de Playwright (26.5, sous Windows) n'affiche plus une toile WebGL une fois que sa largeur ou sa hauteur interne a changé. Dans le produit, ce changement arrive quand les chiffres de production arrivent après la création de la carte : la feuille du bas grandit et la carte perd de la hauteur.

**Un vrai iPhone reste NON JOUÉ.** Le défaut se reproduit sur une page blanche, sans une ligne du produit. Il appartient donc à ce WebKit, et rien ne prouve qu'un iPhone l'ait. Essai simple sur un vrai iPhone : ouvrir la page, tourner le téléphone, le remettre droit. Si la maison reste, le défaut est très probablement propre au navigateur d'essai.

Paquet `index-dxBHPzCq.js`, 28/12/2026, 10:27 à 11:08 UTC, lecture seule. Téléphone simulé 390 × 844, densité 2, une session neuve par ouverture.
Captures dans `C:/dev/taqinor-pile-revue/preuves-2812/` : `L93G-1839-cause-planche1.png` et `L93G-1839-cause-*.png`. Mesures et scripts dans `r-g/` : `cause.jsonl`, `csuite.jsonl`, `cfixe.jsonl`, `cgarde.jsonl`, `ccycle.jsonl`, `ccyclegarde.jsonl`, `c853.jsonl`, `cchrom.jsonl`, `mini.js` et `mini.txt`, `mini2.js` et `mini2.txt`.

## (d) Ce qui diffère entre une bonne et une mauvaise ouverture

Une seule chose : la hauteur de la toile à sa naissance, comparée à sa hauteur finale (pixels internes).

| 751, WebKit | Ouvertures | Naissance → fin |
|---|---|---|
| Maison là | 17 | taille inchangée dans les 17 : 868 → 868 (16 fois), 1098 → 1098 (1 fois) |
| Maison absente | 9 | taille changée dans les 9 : 1098 → 868 (6 fois), 1194 → 868 (2 fois), 1074 → 1098 (1 fois) |

26 ouvertures, aucun contre-exemple. Deux séries modifiaient un peu la page (hauteur du studio épinglée, sans effet réel ; surface conservée) : elles suivent la même règle. Le taux d'absence de ces séries ne remplace pas le 9 sur 20 de `L93G-ACAL1839.md`.
Tout le reste de l'état relevé est identique, sauf le nombre d'éléments de la page, qui varie aussi d'une bonne à l'autre.

**Le changement de taille suffit à provoquer le défaut.** Sur une bonne ouverture, je change la hauteur de la fenêtre puis je la remets : la maison disparaît, 8 fois sur 8.

**Sans le produit** (`mini.js`, `mini2.js` : page blanche, une toile orange redessinée 60 fois après le geste) :

| Geste | WebKit | Chromium |
|---|---|---|
| Rien, ou même taille réécrite | affichée | affichée (un premier essai blanc avant tout geste) |
| Hauteur interne 1098 → 868 | **blanche**, avec 4 jeux de réglages sur 4 | affichée |
| Hauteur interne 1098 → 1100 | **blanche** | non joué |
| 1098 → 868 → 1098 | **blanche** | non joué |
| Largeur interne 780 → 700 | **blanche** | non joué |
| Taille à l'écran seule, 549 → 434 pt, taille interne inchangée | **affichée** | non joué |

## (a) Pile au centre du toit, point (140, 226)

De haut en bas : `canvas.maplibregl-canvas`, `#rp9-map`, `.rp9-map-wrap`, `#rp9-studio-scene`, `main.cal-coque-centre`, `#rp9-studio`, `.rp9-host.cal-coque` (fond opaque, mais dessous), `#root`, `body`, `html`.
Trois éléments insensibles au doigt sont au-dessus : `.cal-coque-sur-carte-client` (transparent), `.maplibregl-mobile-message` et `.maplibregl-cooperative-gesture-screen`. Ils sont là aussi dans les bonnes ouvertures. **Aucun élément opaque ne couvre la toile**, et masquer chacun ne ramène rien.

## (b) La toile

Une seule toile : 780 × 868, boîte 0, 0, 390 × 434 pt, opacité 1, visible, `display: block`, `position: absolute`, sans `transform` ni `filter`. Densité 2, fenêtre 390 × 844.
Ancêtres : `isolation: isolate` sur le conteneur de la toile et sur `#rp9-studio-scene` ; `overflow: hidden` sur `#rp9-map` ; `overflow: clip` sur `.rp9-host`. Aucun `filter`, `backdrop-filter`, `will-change` ni `transform`. Identique dans les bonnes et les mauvaises.

## (c) Le contexte

Non perdu, WebGL 2. `alpha`, `premultipliedAlpha`, `depth`, `stencil` vrais ; `antialias` et `preserveDrawingBuffer` faux ; `high-performance` ; tampon 780 × 868. Identique dans les bonnes et les mauvaises. Forcer `preserveDrawingBuffer` à vrai ne corrige rien.

## (e) Essais sur les mauvaises ouvertures

| Essai | Pixels de toit à l'écran |
|---|---|
| Fenêtre + 1 px puis retour | 0 % (4 sur 4) |
| `translateZ(0)` sur la toile | 0 % (4 sur 4) |
| Retirer `filter`, `backdrop-filter`, `will-change` partout | 0 % (4 sur 4) |
| `display: none` puis retour | 0 % (4 sur 4) |
| Masquer un à un les trois éléments du dessus | 0 % (4 sur 4 chacun) |
| Ancêtres sans `overflow`, rayon, `isolation`, `contain` | 0 % (4 sur 4) |
| `position` changée puis rendue | 0 % (4 sur 4) |
| Toile retirée du document puis remise | 0 % (4 sur 4) |
| Copier la surface dans une toile 2D neuve, même place | **23,4 %** (4 sur 4) |
| **Perdre puis rendre le contexte WebGL** | **23,4 %** (5 sur 5, dont 2 sur de bonnes ouvertures dont j'avais fait disparaître la maison) |

23,4 % est la valeur d'une bonne ouverture. Après ce retour, un nouveau changement de hauteur efface encore la maison (4 sur 4).

## (f) Pourquoi 751 et pas 853

Sur 853, la toile naît à 780 × 904 et y reste (3 ouvertures sur 3) : la feuille du bas ne change pas de hauteur. Pile, ancêtres et sortes d'éléments sont les mêmes.
Sur 751, la feuille grandit à l'arrivée des chiffres. Si la carte est créée avant eux, elle naît à 1098 puis passe à 868. S'ils arrivent les premiers, elle naît à 868. L'absence dépend donc de l'ordre d'arrivée, pas du toit.
NON JOUÉ : forcer un changement de hauteur sur 853 ; relever 977. Pourquoi la feuille de 853 garde sa hauteur n'est pas établi en détail.

## (g) Même essai dans Chromium (149, même gabarit)

**7 ouvertures jouées sur les 10 demandées** (durée limite de la série). Aucun pré vide sans message. Six ont la maison, dont deux où la toile est passée de 1098 à 868. La septième (n° 2) affiche « La vue 3D n'a pas pu démarrer. Réessayer » sans toile : défaut annoncé, d'une autre nature.
Le défaut tient donc au WebKit d'essai, pas à la taille de l'écran.

## Pistes pour la session écran (aucune essayée dans le produit)

1. **Garder la toile à taille interne constante** : réserver dès l'attente la hauteur finale de la feuille, ou poser la feuille par-dessus une carte de hauteur fixe. Cela supprimerait aussi le saut de la carte à l'arrivée des chiffres, qui existe dans tous les navigateurs.
2. Pour un changement inévitable (rotation), recréer le contexte : la reprise du produit après perte de contexte ramène bien la maison ici. À réserver au cas où un vrai iPhone montrerait le défaut, car cela coûte un rechargement de la scène.
3. Le contrôle actuel par lecture de pixel ne pourra jamais voir ce défaut : la surface est pleine.

## Gravité de L93G-26

Le 9 sur 20 est prouvé dans le WebKit d'essai seulement. « Bloquant pour le client » est **à confirmer sur un vrai iPhone** ou un Safari sur Mac.
