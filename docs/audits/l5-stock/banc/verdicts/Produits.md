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
