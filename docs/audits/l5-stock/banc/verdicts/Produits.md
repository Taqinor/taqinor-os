# Produits : verdict du relecteur

**VERDICT : PROCHE**

Capture refaite par le relecteur (port 5303, 1440 × 900) : aucun débordement, aucune erreur de console, aucune
adresse non servie, un seul or. Tous les blocs mesurés tombent à 2 px près, hors écarts serveur. Ce qui empêche
FIDÈLE : des couleurs visiblement différentes (écarts 1 à 4). Les défauts de code sont à corriger à part.

## Écarts avec la planche (causés par l'écran)

| # | Zone | Planche | Réel | Correction |
|---|---|---|---|---|
| 1 | « Où », première ligne quand il y en a deux (600 m, 112, 204, 280) et « allée B » de la ligne choisie | `rgb(12,19,53)` | `rgb(74,80,114)` | `.pr-col--ou` : `--st-texte` pour la première ligne s'il y a un second lieu, et sur la ligne choisie |
| 2 | Contour du compteur de commande | `rgba(12,19,53,.18)` | `--st-contour-fort`, nettement plus foncé | Contour `.18` (règle partagée de la feuille 75) |
| 3 | Contours de Charger et Sortir | `.18` | `.24` (`--st-contour`) | `.18` (règle partagée) |
| 4 | « 0 » En route de la ligne choisie | `rgb(74,80,114)` | `rgb(101,107,140)` | Ajouter `span[data-zero]` à la règle `[aria-selected='true']` de la feuille 78 |
| 5 | Phrase du calcul | Retour après « Il en reste 1, » | Retour après « rien » ; « 6 − 1 = 5 » à x 1167 au lieu de 1192 | Retour forcé après la virgule |

## Écarts causés par le serveur (hors verdict)

- « Tous les lieux » absent (planche x 904, 130 × 44) : pas de filtre par lieu. « Toutes les familles » glisse de 737 à 874.
- « tous rouleaux » absent : « 640 m » est 9 px plus bas.
- `etat_stock`, `quantite_en_route`, `quantite_mise_de_cote` : introuvables dans `apps/stock` d'`origin/main` ; les
  autres pièces du lot 1 (compteurs, promis, filtre `etat`) sont décrites en construction. Rendu simulé sans elles :
  chiffres vides et non zéro, pastilles réduites à « Tous », message « Les compteurs n'ont pas répondu ». Honnête,
  mais l'écran est très incomplet tant que le lot 1 n'est pas servi.

## Défauts de code (fichiers sous `frontend/src/features/stock/ecrans/` sauf mention)

1. **Étiquettes ne s'ouvrent jamais.** `Produits.jsx::etiquettes` par `utils/pdfBlob.js::openPdfInGesture`.
   `window.open('', '_blank', 'noopener')` rend toujours `null` (exécuté dans Chromium : `null` avec `noopener`, une
   fenêtre sans). Donc onglet blanc, et « Ouverture bloquée par le navigateur. » alors que rien n'est bloqué.
   Défaut antérieur et partagé (StockList a le même). Correction : ouvrir sans `noopener`, puis `win.opener = null`.
2. **Étiquettes montrées à qui n'y a pas droit.** Serveur : `etiquettes` n'est dans aucune liste de `get_permissions`
   (`views/produit.py`), donc repli `IsAdminRole`. L'écran montre le bouton à tous (vu avec omar) : refus 403 présenté
   comme « Réessayez ». Lu dans le code, le 403 n'a pas été joué.
3. **Régression : liens du serveur perdus.** `/stock?ci=a_completer&articles=…` et `/stock?pompage=a_completer`
   (`pret_devis_ci.py`, `pret_devis_agricole.py`, lus par `CatalogueTable.jsx`) ouvrent la liste entière, sans filtre
   (joué). `Produits.jsx` ne renvoie que `produit` et `scan`. Correction : renvoyer vers `/stock/catalogue` avec la requête.
4. **Faux lieu.** `produits/regles.js::ou` additionne tout ce qui n'est pas le dépôt principal en « en camionnette ».
   Joué : 2 au dépôt, 5 à « Dépôt Rabat », 3 « En transit » donnent « 8 en camionnette ».
5. **Égalité fausse.** `produits/Panneau.jsx::Disponible` ignore `quantite_mise_de_cote`. Joué avec 3 mis de côté :
   « 8 en stock − 2 promis = 3 disponible ». Correction : ajouter « − 3 mis de côté » quand la valeur dépasse 0.
6. **« Articles archivés » montre tout.** `show_archived=true` rend actifs ET archivés (`get_queryset`) ; l'ancien écran
   filtrait `is_archived` ensuite, pas celui-ci, et rien ne marque l'archivé. Appel vu, mélange établi par lecture.
7. **Suite en panne : message invisible.** `produits/useListe.js` et `Tableau.jsx`. Page 2 en 500 : « Réessayer » est
   rendu en haut de la liste, 1930 px au-dessus de l'écran ; la liste s'arrête à 50 sans explication. Remonter puis
   redescendre relance la page (60 lignes). Correction : le message au pied de la liste.
8. **1180 × 820 : la colonne État est hors de vue.** Le tableau garde 908 px dans un cadre de 708 : « En route » est coupé
   et « À commander » invisible sans défilement latéral, alors que le tri par défaut est l'état. La page ne déborde pas.
9. **Exporter perdu pour les comptes sans permissions fines.** `useHasPermission('stock_export')` seul ; StockList
   retombait sur le rôle. Lu, non joué ; reste possible par `/stock/catalogue`.

## Demandes de la mission

- **Accès de l'écran d'avant** : l'ancien StockList reste entier à `/stock/catalogue` (« Catalogue complet »), donc rien
  n'est inatteignable sur ordinateur ; seules les deux adresses du défaut 3 se perdent.
- **Recherche** : une seule, celle du bandeau, qui propose des fiches sans filtrer la liste. Pas de contradiction.
- **Total** : vient des compteurs du serveur ; il reste à 130 quand le filtre À commander donne 44 au pied.
- **Suite de la liste** : 50, 100, puis 130 en descendant.
- **Disponible négatif** : 0 rouge et « il en manque 3 ». Conforme à `libre()`.
- **Menus** : dans la fenêtre à 1440 et 1180 ; « Plus d'actions » défile à l'intérieur (hauteur 420).
- **Cases cochées** : barre dans le cadre ; un article : un seul or ; plusieurs : « Pour commander, cochez un seul article. »
- **Export** : sélection (3 identifiants) et tout (130) partent, le fichier est reçu.
- **Nouvel article** : la fenêtre s'ouvre, sans erreur. Enregistrement non essayé.
- **Tri et quantité** : `nom`, `quantite_stock`, `disponible` envoyés ; 0, vide et 2,5 refusés, 12 suivi.
- **Pannes** : liste, compteurs et promis en erreur donnent chacun un message et « Réessayer », jamais un zéro.

## Non couvert

Serveur réel (tout est simulé par le banc), téléphone, enregistrement d'un nouvel article, tests de la lane non rejoués.

## Facultatif

- `lireCategories` ne lit que la première page (50 familles).
- Les articles cochés le restent quand le filtre change.

## Relecture 2

Œil neuf, sur `f747bbd98b`, port 5323, capture reprise le 26/12/2026. Tout est joué sur le banc simulé, sauf mention.

**VERDICT : FIDÈLE.** 172 textes sur 178 identiques (position à 2 px près, taille, graisse, couleur, police) ; quatre autres
ne diffèrent que par leur découpage dans la page, à la même place. Restent « tous rouleaux », non servi, et « 640 m » 8,5 px plus bas de ce
fait. Les cinq écarts du verdict 1 sont corrigés. Ombre du bloc nuit différente dans le style (`0 6px 14px .28` contre
`0 12px 26px .24`), 15 niveaux sur 255 au plus sur la colonne lue : non visible. Capture : aucun débordement, aucune erreur, un seul or.
Le verdict porte sur la planche à 1440 × 900 ; les défauts ci-dessous restent à corriger.

### Défauts du verdict 1

| # | Défaut | Verdict | Preuve |
|---|---|---|---|
| 1 | Étiquettes | partiel | Le PDF (`application/pdf`) arrive dans l'onglet, `opener` nul, plus de faux « bloqué ». Reste : en 403 ou 500, l'onglet blanc reste ouvert, devant le message. `Produits.jsx::etiquettes` ne ferme pas `attente.win` |
| 2 | Droit des étiquettes | ok | Bouton présent pour l'administrateur ; absent pour omar et le responsable |
| 3 | `?ci=`, `?pompage=` | ok | Mènent à `/stock/catalogue` avec la requête ; 2 lignes au lieu de 12. `?produit=3` ouvre sa fenêtre, `?scan=1` mène à Chercher |
| 4 | Second dépôt | partiel | « 5 · Dépôt Rabat » et « 8 dans 2 autres lieux » justes. Avec une camionnette en plus : « 4 en camionnette, 5 · » puis coupé sans signe (183 px dans 122) |
| 5 | Mis de côté | ok | « 8 en stock − 2 promis − 3 mis de côté = 3 disponible » ; rien à 0 ou `null` |
| 6 | Articles archivés | ok | Retiré des filtres ; reste dans « Plus d'actions », vers le catalogue |
| 7 | Panne en page 2 | ok | Message au pied (y 793 sur 900) ; « Réessayer » donne 100 lignes, puis 130 en descendant |
| 8 | 1180 × 820 | partiel | « État » en vue (668 à 828, cadre 708 sans défilement). Restent les défauts A et B |
| 9 | Exporter sans permissions fines | ok | Présent pour administrateur et responsable, absent pour normal |

### Défauts restants ou nouveaux

- **A. Quantité amputée, donc fausse à lire.** `78-produits-l5.css`, `.pr-col` (`overflow: hidden`, aligné à droite) coupe le premier
  chiffre. « 10 480 m » promis perd 4 px à 1440 et 6 px à 1180 (il se lit « 0 480 m ») ; « 11 160 m » disponible perd 11 px à 1180.
  Il faut 10 000 m ou plus : juste à 1 480 m. Correction : élargir Promis à 60 px au moins (Disponible à 82 px à 1180).
- **B. 1180 × 820, noms longs** (nom de quatre lignes) : la ligne de 54 px coupe le DÉBUT du nom et la référence, l'article n'est plus
  reconnaissable. Correction : deux lignes au plus, puis points de suspension. Les noms de la planche passent.
- **C. À 1180 × 820**, « Commander 5 » est à moitié sous le bord du panneau (700 px de contenu pour 606), atteint en
  défilant ; « Plus d'actions » passe seul sur une seconde ligne.

### Filtre par lieu

Envoie `emplacement=<id>`, se cumule avec l'état, se retire par « Tous les lieux ». Hamza : 3 lignes, « 3 articles » ; Youssef :
« Aucun article pour ce filtre. ». Les pastilles restent 64, 4 et 3 : elles comptent tout le stock. Serveur : le filtre n'est pas sur
`origin/main`, il est écrit dans `origin/claude/l5-stock-lot1` (`profil_article.py::filtrer_par_lieu`, borné à la société ; lu, non joué).
Ne pas livrer l'écran avant lui : le code de `main` ne lit pas ce paramètre sur `produits/`, la liste resterait entière sous le nom d'un lieu.

### « Commander la sélection »

Un article : « Préparer la commande », `?article=2&quantite=5`. Trois : `?articles=2:5,6:10,8:500`. Un article sans quantité proposée est
annoncé « hors commande ». Un seul or. **D. L'arrivée ne suit pas** : `Achats.jsx` de `origin/lane/l5stk-achats` ne lit que `article` et
`quantite` ; `articles` est ignoré, la sélection se perd sans un mot (lu ; ici Achats est encore une page vide). À corriger dans cette lane.

### Contrôles et limites

`Produits.test.jsx` : 14 sur 14. `pdfBlob.test.mjs` : 11 sur 11. Non couvert : serveur réel, Safari, affichage du PDF par un navigateur avec
visionneuse (le Chromium du banc le télécharge), téléphone, enregistrement d'un nouvel article.
