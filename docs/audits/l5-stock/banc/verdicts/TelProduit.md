# TelProduit (`ecrans/Chercher.jsx`) : verdict du relecteur neuf

**Verdict : PROCHE.** Relu sur f04da9b485, capture refaite (identique à celle déposée : aucun fichier modifié). Banc : `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides, `dores` 1.
Test de l'écran : 4 sur 4 verts. La mise en page suit la planche ; les défauts 1 à 3 ci-dessous sont **bloquants** avec les vraies données.

## Écarts avec la planche (390 × 844)
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Carte nuit, « disponible » | Archivo 600 22/26, -0,01em, largeur 103,8 | Hanken Grotesk 600 22/26, largeur 101,9 | `.ch-nuit__textes p span` : `font: 600 22px/26px var(--st-titre); letter-spacing: -0.01em` |
| Carte nuit, « 1 » | 52/54, bloc de 54, texte à y 162 | 52/48, bloc de 48, texte à y 165 (3 px trop bas) | hauteur et interligne 54 (avec le nom court sur une ligne) |
| Carte nuit, nom | « Onduleur Huawei 6 kW », 1 ligne, 16/21 | « Onduleur réseau Huawei 6 kW », 2 lignes ; référence à y 152 au lieu de 134 (+18) | `nom_court ?? nom` ; interligne 21, marge 2 |

Toutes les autres boîtes (barre, état d'envoi, carte nuit, Où, Promis à, arrivage, deux boutons, doré, onglets) sont à 2 px près ou moins.

### Écarts liés au serveur (lot 1), à brancher
Les clés sont décidées dans `BRIEF-LANES.md` (c24fe24bb4, branche `claude/l5-stock-ecrans`, pas encore fusionnée ici) ; l'écran n'en lit aucune.
- « Dépôt de Casablanca, allée B » / « Dépôt » : `rangement`, omis s'il est null.
- « Demander au bureau » (192, 582, 176 × 48) absent : `droits.demander_au_bureau`, `POST /installations/demandes-achat/`.
- `nom_court` : voir le tableau.

## Défauts de code
1. **Bloquant, le scanner ne trouve jamais l'article.** `Chercher.jsx::lu` compare `data.type === 'PRODUIT'` ; `stock/views/produit.py::resolve` rend toujours `'produit'`.
   Rejoué avec une caméra simulée, code `PRODUIT:2` : avec `'produit'`, « Rien trouvé pour « PRODUIT:2 » » ; avec `'PRODUIT'`, l'article s'ouvre. Correction : `'produit'`, et un test du scan (aucun aujourd'hui).
2. **Bloquant, faux nombres.** `Article.jsx::q`, `donnees.js::phrase`, `Resultats.jsx` passent `p.unite` à `quantite`. Dans `ProduitSerializer`, `unite` est la clé étrangère vers `UniteMesure` : un numéro, ou null.
   Rejoué avec `unite: 3` : « 1 3 disponible », « 5 3 », « Sous le seuil de 3 3 ». Avec null, les mètres disparaissent. Correction : `unite_stock` (le code). Le banc (`base.mjs`) sert `unite: 'u'`, forme que le serveur n'a pas : à corriger aussi.
3. **Bloquant, chiffre superposé pour un article au mètre.** Câble 6 mm² (640 m, données du banc), à 390 px : « 160 m » passe sur deux lignes et « m » recouvre « Promis ». À 360 px, « disponible » sort aussi de la carte.
   Correction : unité à part en 22 px, `white-space: nowrap`, taille réduite au-delà de 3 caractères.
4. **Nombre de numéros faux au-delà d'une page.** `donnees.js::lireNumeros` lit la première page (50, plus récents d'abord), puis retire les sortis. Rejoué avec `count: 148`, 46 sortis sur la page : « Les 4 numéros ».
   Correction : demander `statut=en_stock` et `statut=reserve`, `page_size=200`, afficher `count`, lire la suite.
5. **Son propre chantier caché.** `Promis.jsx` garde les deux premières lignes. Si le chantier du technicien est troisième, la carte montre Riad Fassi et Ferme Tazi, et le doré dit « Charger pour Villa Idrissi ». Correction : `votre_chantier` en premier (A2-ecrans-produits, « Pourquoi »).
6. **« Les 1 autres sont promis. »** quand `quantite_reservee` vaut 1 (`donnees.js::phrase`). Correction : « L'autre est promis. »
7. **Réponses coupées à 50 sans le dire.** `Resultats.jsx` lit `results` et ignore `count` et `next` (lu dans le code). Correction : charger la suite ou dire combien il en reste.
8. **Lettres perdues en corrigeant depuis un article.** `/stock/produits/2`, toucher le champ, taper « espace, a, b » à 120 ms : seul l'espace arrive, car la première lettre change d'adresse et remonte l'écran. Vu en mode développement seulement.
9. **Null rendu comme zéro.** `donnees.js::phrase` (`Number(null)`) écrit « Sous le seuil de 3. » quand le disponible est null ; `mesLignes` écrit « Votre camionnette 0 » quand `stock_par_emplacement` est null ; « à renseigner » en 52 px déborde. Le serveur actuel ne rend pas ces clés null.

## États difficiles
- 360 px, onduleur : rien de coupé. Liste de 30 réponses, rien trouvé, champ vide, panne de la liste ou de l'article : lisibles.
- Nom de chantier long à 360 px : « votre chantier » passe sur deux lignes et sort de sa pastille (`.ch-mien` : `flex: none; white-space: nowrap`).
- Champ vide : le texte d'aide touche le champ (marge haute à ajouter, 12 px).
- Pannes de `promis` et `aujourdhui` : dites, avec « Réessayer ». Pannes de `lieux` et des numéros : silencieuses, la zone disparaît.
- Sans caméra lisible, le message dit de saisir le code : le champ de recherche le permet.

## Vu sans défaut
Aucun prix à l'écran, aucun chiffre d'exemple dans le code, aucune écriture (ni `useEnvois` ni 409 en jeu). `/stock/rendre`, `/stock/charger`, `/stock/numero`, `/stock/chercher` sont routés.
## Non vérifié
Vrai serveur, vrai téléphone, vraie caméra, thème sombre, rôle omar, contenu des écrans ouverts par les boutons.

---
# Relecture 2 (œil neuf, sur a2359b4da6)

**Verdict : FIDÈLE.** Le seul écart de contenu est « de Casablanca », non servi. Restent deux défauts de code, A et B ci-dessous, hors de l'état dessiné.
Capture refaite : identique à celle déposée ; `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides, `dores` 1. Test de l'écran : 15 sur 15 verts.

## Planche contre réel (390 × 844)
36 textes, 20 boîtes et 15 icônes de la planche comparés à l'écran : position, taille, police, graisse, couleur, rayon.
- Boîtes : 20 sur 20 à 3 px près au plus, mêmes fond, rayon et bordure. Icônes : 15 sur 15 à 2 px près.
- Textes : tous à 1,3 px près au plus. Les trois écarts du verdict 1 (police de « disponible », hauteur du « 1 », nom court) sont corrigés.
- « Où » et « Promis à » : sans l'approche de -0,01em, 1,3 px de large au plus ; sous le seuil.
- Reste : « Dépôt, allée B » au lieu de « Dépôt de Casablanca, allée B » (ville non servie).

## Défauts du verdict 1, rejoués
| N° | Rejoué | Constat | Verdict |
|---|---|---|---|
| 1 | Caméra simulée, `PRODUIT:2`, réponse `'produit'` | l'article s'ouvre ; 404 : recherche du code ; 500 : le refus est dit | ok |
| 2 | `unite: 3` ; `unite: null` avec `unite_stock: 'm'` | « 1 disponible », « Sous le seuil de 3. » ; « 160 m », « 640 m » | ok |
| 3 | Câble à 390 et 360 px ; 12 345,50 m à 360 px | aucun chevauchement, rien hors de la carte | ok |
| 4 | 102 en stock + 46 réservés ; puis 260 sur deux pages | « Les 148 numéros », 148 liens ; « Les 260 numéros », 260 liens | ok |
| 5 | Chantier du technicien en troisième | premier de la carte ; le doré porte son nom | ok |
| 6 | `quantite_reservee: 1` | « L'autre est promis. » | ok |
| 7 | 73 réponses, 50 servies | la fin de liste dite est vérifiée par le test de l'écran (« Encore 72 ») | ok |
| 8 | Frappe à 40 et 120 ms depuis un article | en fin de texte, chaque lettre arrive ; au milieu du texte, non : défaut A | partiel |
| 9 | Toutes les quantités et `stock_par_emplacement` à null | « à renseigner », pas de carte « Où », aucun zéro, rien ne déborde | ok |

États difficiles du verdict 1 : nom long à 360 px (pastille entière), marge sous le champ vide, pannes de `lieux` et des numéros dites avec « Réessayer » : ok.

## Défauts restants
- **A. Corriger au milieu du texte brouille la recherche.** `Chercher.jsx`, champ « Article cherché » : sa valeur vient de l'adresse, mise à jour après coup ; après chaque frappe le curseur saute à la fin.
  Rejoué en développement ET sur la version construite, à 120 ms : « onduleur huawei », curseur après « ond », taper X, Y, Z donne « ondXuleur huaweiYZ ». Deux effacements au milieu de « onduleurr huawei », à 300 ms, donnent « ondueurr huawe ».
  Une frappe sans délai perd aussi des lettres (« onduleur » puis « huawei 6 » donne « onduleurhaw 6 »).
  Correction : garder la frappe dans un état local (`useState`) et écrire l'adresse à partir de lui. Le test actuel (`fireEvent.change`) ne peut pas voir ce défaut.
- **B. Scanner l'étiquette d'un numéro de série dit « Rien trouvé ».** `Chercher.jsx::lu` ne traite que `'produit'`. Pour `SERIE:<produit>:<numéro>` (étiquette de `labels.py`), `resolve` rend `'serie_entrepot'` et `numero_serie`.
  Rejoué : « Rien trouvé pour « SERIE:2:HW6K-2611-0412 » », alors que le serveur l'a reconnu. Correction : ouvrir `/stock/numero?n=<numero_serie>`. Non signalé au verdict 1.

## Compte omar (magasinier)
Doré « Charger pour Villa Idrissi » vers `/stock/charger?chantier=41` (première pose, sans pastille « votre chantier ») ; « Rendre » vers `/stock/rendre` ; pas de « Votre camionnette » ; panneaux : dépôt 112, Hamza 12, Karim 24. Aucun prix.
« Demander au bureau » : caché sans la clé et avec `false`, montré avec `true`. L'envoi en plusieurs appels sans clé, déjà connu, n'est pas rejugé.

## Non vérifié
Vrai serveur (`nom_court`, `rangement` et `demander_au_bureau` ne sont pas encore dans le code serveur de cette branche, seulement dans le brief et un échantillon), vrai téléphone, vraie caméra, thème sombre, écrans ouverts par les boutons.

---
# Relecture 3 (même relecteur, version finale 6df8992eba)

**Verdict : FIDÈLE.** Capture refaite identique à celle déposée, `dores` 1, listes vides ; mesures inchangées (seul écart : « de Casablanca », non servi). Test de l'écran : 17 sur 17 verts. Tout ce qui suit est joué dans Chromium, serveur simulé.

| Point | Rejoué | Constat | Verdict |
|---|---|---|---|
| A (et défaut 8) | X, Y, Z tapés après « ond », à 0, 40 et 120 ms, liste et article ; deux effacements au milieu | « ondXYZuleur huawei », curseur à 6 ; « ondeurr huawei » ; en fin de texte, rien ne se perd | ok |
| B | Caméra simulée, `serie_entrepot`, dont un numéro « A/B 1+2&3 » | `/stock/numero?n=…`, numéro relu intact ; Retour ramène à la recherche | ok |
| Demande en ligne | 360 px, quantité 2 | un envoi vers `/installations/demandes-achat/demander/`, `{"installation":41,"lignes":[{"produit":2,"quantite":2}]}`, avec clé ; rien ne déborde, un seul doré | ok |
| Demande hors ligne | réseau coupé, puis rendu | « Gardé sur le téléphone… » ; au retour, un seul nouvel envoi, même clé, même contenu | ok |
| Demande refusée (400) | puis second appui | « Refusé. », formulaire gardé, même clé, puis « Demande envoyée au bureau. » | ok |
| Droit sans chantier | omar ; youssef | omar : formulaire sans chantier, envoi sans `installation` ; youssef : bouton caché | ok |

Les défauts 1 à 9 du verdict 1, rejoués, donnent la même sortie qu'avant.

## Reste, mineur
- **C. Toucher l'onglet « Chercher » ne vide plus la recherche.** `Chercher.jsx`, `saisie` : sur `/stock/chercher?q=zzz`, l'onglet ramène l'adresse à `/stock/chercher`, mais le champ garde « zzz » et « Rien trouvé ». Avant, le champ suivait l'adresse. La croix et « Effacer » marchent.
- **D. Phrase périmée au retour du réseau.** « Gardé sur le téléphone : la demande partira avec le réseau. » reste sous « Tout est envoyé » une fois la demande partie, tant que l'écran reste ouvert.

Connu et corrigé ailleurs, non recompté : demande gardée puis refaite après réouverture. L'écran `/stock/numero` est encore vide sur cette tête (`Numero.jsx` et `NumeroTelephone.jsx` rendent `null`) : après le scan d'un numéro, rien ne s'affiche tant que sa lane n'est pas fusionnée.
Non vérifié : vrai serveur (la route `demandes-achat/demander/` n'est pas dans le code serveur de cette branche, seulement dans l'échantillon), vrai téléphone, vraie caméra, thème sombre.
