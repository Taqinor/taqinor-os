# Demarrage — relecture neuve : PROCHE, avec des défauts de justesse à corriger avant fusion

Méthode : capture reprise (port 5312, aucune erreur de console), planche et réel mesurés avec Playwright à 1440 × 900 ; écran manœuvré avec un serveur simulé ;
`fichier.js` et `dataimport/parsing.py` exécutés sur les mêmes neuf fichiers. Les écritures du serveur ont été LUES, pas exécutées sur une base.

## Risque « envoyé deux fois » : réfuté côté serveur (par lecture)
- `services.py::_commit_raw` est atomique et prend `_verrou_lot` (société + cible) avant toute lecture. `_doublon_produit` ignore une référence déjà présente, ou, sans référence, un nom actif
  sans référence. Le modèle porte en plus les contraintes uniques (société, référence) et `stock.0135`. Un second envoi identique rend `created: 0` : ni article ni quantité en double.
- Double clic : une seule requête partie (mesuré). Pas d'`Idempotency-Key` : le renvoi ne rend pas la première réponse.
- Article existant avec un stock : ligne ignorée, quantité, prix et nom inchangés.
- Limite : un article du catalogue AVEC référence et le même nom dans le tableur SANS référence (ou avec une autre) ne se rapprochent pas : second article créé.

## Défauts de code (justesse)
1. **BLOQUANT. Brouillon non vidé à la déconnexion.** `useImport.js::useImport` écrit `stock.demarrage.<compte>` ; `session-bridge.js::PREFIXES_VIDES_A_LA_DECONNEXION` vide `stock:demarrage:`.
   Mesuré : après `emitAuthLogout()`, la clé `stock.demarrage.1` est toujours là, prix compris. `Demarrage.test.jsx` fige la mauvaise clé. Correction : `stock:demarrage:${compte}` aux deux endroits.
2. **BLOQUANT. Prix d'achat gardé sans le droit** (`useImport.js::garder`), deux chemins mesurés sans `prix_achat_voir` :
   a) l'en-tête « prix d'achat » n'est pas reconnu par le serveur, seule la colonne reconnue est vidée : 1390 et 2222 restent dans `lignes` ;
   b) le prix récrit reste dans `corrections[n].prix_achat`. Correction : sans le droit, ne garder que les colonnes reconnues hors prix, et retirer `prix_achat` des corrections.
3. **BLOQUANT. Conflit posé sur la mauvaise ligne** (`fichier.js::lireTableur`). Une ligne `;;` compte pour le serveur (CSV), l'écran la saute.
   Mesuré : le serveur signale B, l'écran bloque C et annonce B prêt. Même décalage pour une ligne XLSX faite d'espaces. Correction : garder le rang du serveur avant de filtrer.
4. **BLOQUANT. « Nouvelle référence » perdue sans colonne référence** (`fichier.js::fichierCorrige`). Mesuré : la ligne passe « prête » avec R-2, le fichier envoyé reste `nom;quantité / Rail;5 / Rail;9` ;
   le serveur refusera la seconde. Correction : ajouter la colonne manquante au fichier envoyé.
5. **BLOQUANT. Lignes à corriger effacées après l'écriture** (`useImport.js::ecrire`, `garder(null)`). L'écran dit « laissez-les pour plus tard » et « chaque étape reprend là où vous l'avez laissée ».
   Mesuré : 1 écrit, 2 laissées, brouillon vide. Correction : garder les lignes bloquées et refusées.
6. **Renvoi après coupure mal dit.** Mesuré : première réponse perdue, « Connexion perdue. Vérifiez le réseau, puis réessayez. » ; au renvoi, « 0 article écrit », chaque ligne « doublon (SKU existe) », étape 1 « Fait · 0 article écrit. ».
   Les articles sont pourtant au catalogue. Correction : dire que l'écriture a peut-être abouti, et au renvoi « déjà au catalogue ».
7. **XLSX, autre feuille que le serveur** (`fichier.js::lireXlsx` lit `sheet1.xml`, le serveur la feuille active). Mesuré : « Stock » active en second, serveur 1 article, écran aucune colonne.
   Si les deux feuilles ont les mêmes en-têtes, ce sont les quantités de la mauvaise feuille qui partent (déduit du code).
8. **XLSX, prix valides bloqués** (`lireXlsx`, `prixValide`) : `2.2999999999999998` dans le XML (écriture d'Excel sur 17 chiffres, simulée ici) est 2.3 au serveur, « n'est pas un nombre » à l'écran. Correction : passer les cellules numériques par `String(Number(v))`.
9. **Espace fine U+202F** : « 1 200 » est prêt à l'écran, invalide au serveur (`_nombre_saisi` n'ôte que l'espace et U+00A0). Correction : envoyer le nombre normalisé.
10. **Plus de 200 articles déjà au catalogue** (lu) : `conflits` est borné à 200, `conflits_tronques` est ignoré ; les suivants sont annoncés prêts puis refusés.
11. **Article existant mal expliqué** (`CarteCorriger.jsx::Blocage`) : rien ne dit que la quantité du tableur ne sera PAS ajoutée. « Même article » retire la ligne sans la compter au bilan (`restees` = bloquées seules).
    Pour deux lignes sans référence de même nom, le texte dit « même référence » : faux.

Mêmes résultats des deux côtés : virgule et point-virgule, guillemets, retour à la ligne dans une cellule, BOM, latin-1, espace insécable, `2.7` refusé.

## Écarts à la planche (px, 1440 × 900) ; 77 éléments sur 95 identiques à 2 px près
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Chiffre « 61 » | rgb(30,122,87) | rgb(12,19,53) | colorer le nombre en vert |
| Chiffre « 3 » | rgb(194,65,12) | rgb(12,19,53) | colorer le nombre en orange |
| Les trois chiffres | x 806 / 926 / 1052 | 816 / 936 / 1062 | −10 |
| Colonnes reconnues, « Voir » | x 1144 | 1164 | −20 |
| Rayon des cartes « Le fichier », « Valider » | 22 | 20 | 22 |
| « Sans nom » | graisse 700 | 400 | 700 |

Assumés : « exemple du premier jour » omis ; « ligne 5 » au lieu de « ligne 40 » (donnée du banc).

## Dû au serveur
- « Vous pourrez annuler tout l'import… » est omis : l'annulation (ASTK297) n'existe pas. L'omission est juste.
- L'en-tête « prix d'achat » de la planche n'est PAS reconnu par `FIELD_MAPS['products']` (il devient `prix_d'achat`). Le banc le sert reconnu : la capture montre 5 colonnes, le vrai serveur en rendrait 4 et le prix d'achat ne serait pas importé.
- `comptage_initial` n'existe ici que dans l'échantillon. L'import écrit une vraie entrée de stock ; que ces quantités soient ensuite marquées « à compter » n'est pas vérifié.

## États difficiles
- Trois lectures en panne : états omis, rien d'inventé. 1180 × 820 : aucun débordement de page ; troisième article prêt coupé à mi-hauteur, « Nouvelle référence » tronqué, noms raccourcis.
- 360 px : aucun débordement horizontal mesuré ; seul le haut de la page a été regardé.
- Compte sans le droit d'ajouter : lu dans le code et le test, pas rendu.

---

# Relecture 2 — œil neuf, commit 8fee34ab10 : PROCHE

Méthode : capture reprise (port 5332, aucune erreur de console, rien de non servi). Écran manœuvré dans Chromium ; l'aperçu et l'écriture étaient simulés par `parsing.py` réel et les fonctions
`_map_headers`, `_row_to_fields`, `_nombre_saisi`, `_valider_ligne_produit`, `_raison_doublon_produit` extraites de `services.py`, sur un catalogue en mémoire.
Pas de base Django : droits, verrou et contraintes du serveur non rejoués. `Demarrage.test.jsx` : 12 sur 12.

## 1) Défauts du verdict 1
| N° | Verdict | Preuve mesurée |
|---|---|---|
| 1 Déconnexion | ok | clé `stock:demarrage:1` présente avant, absente après `emitAuthLogout()` |
| 2 Prix d'achat gardé | ok | trois colonnes de prix (« prix_achat », « prix d'achat », « Coût ») et un prix récrit : aucune valeur dans localStorage ni sessionStorage, avant correction, après correction, après écriture ; compte avec et sans `prix_achat_voir` |
| 3 Mauvaise ligne | ok | CSV avec `;;` et ligne vide, XLSX avec ligne d'espaces : la bonne ligne est bloquée, les autres partent |
| 4 Nouvelle référence | ok | envoyé : `nom;quantité;sku / Rail;5; / Rail;9;R-2` ; 2 articles créés |
| 5 Lignes pour plus tard | ok | 1 écrit, 2 gardées, toujours là après rechargement, puis écrites ; brouillon vidé ensuite. Reste le défaut A |
| 6 Coupure | partiel | « l'écriture a peut-être eu lieu », puis « 2 articles déjà au catalogue ». Reste le défaut B |
| 7 Feuille active | ok | « Stock » active en second : c'est elle qui est lue |
| 8 `2.2999999999999998` | ok | envoyé 2.3 |
| 9 U+202F | ok | « 1 200 » envoyé 1200, « 3 500,50 » envoyé 3500,50 |
| 10 Plus de 200 | ok | 450 au catalogue et 1 neuf : 450 à corriger, 1 prêt, 1 envoyé |
| 11 Textes | ok | quantité non ajoutée dite ; « même nom » juste ; lignes écartées comptées au bilan |

Double clic : une seule écriture (mesuré).

## Défauts restants ou nouveaux
- **A. Total faux à l'étape 1** (`avancement.js::etapes`, branche `bilan`). 1 article écrit, puis 2 après correction : l'étape dit « Fait · 2 articles écrits. », il y en a 3.
  `bilan.ecrits` est celui du dernier envoi. Correction : y mettre le cumul `brouillon.ecrits + data.created` (et `deja` de même).
- **B. Après une coupure, quantité mal dite** (`Demarrage.jsx::Bilan`). La première écriture avait abouti, quantités 1 et 2 comprises ; au renvoi : « la quantité du tableur n'a pas été ajoutée ».
  Risque : la ressaisir. Correction : après un envoi sans réponse, dire que ces articles ont pu être écrits par l'envoi précédent, avec leur quantité.
- **C. 360 px, boutons démesurés** (`91-demarrage-l5.css`) : les `flex-basis` de largeur deviennent des hauteurs en colonne. « Continuer plus tard » environ 190 px de haut, le bouton doré environ 290 ;
  carte « Valider » 572 px ; carte « Le fichier » 518 px, dont une grande moitié basse vide. Correction en forme téléphone : `flex: none` sur `.dm-valider .st-bouton` et `.dm-colonnes`.
- **D. 360 px, titre « 4 à corriger »** : coupé sur deux lignes dans un en-tête de 36 px, il touche la première ligne. Correction : en-tête `height: auto; flex-wrap: wrap`.

## 2) Planche contre réel (1440 × 900)
83 textes sur 88 identiques (position à 2 px près, taille, graisse, couleur). Les cinq autres : trois assumés (« exemple du premier jour », « ligne 40 », phrase d'annulation) et deux écarts réels.
Les six écarts du verdict 1 sont corrigés.
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Textes d'attente « Nouvelle référence » et « Écrire le nom » | rgb(101,107,140) | encre à 50 % (gris plus clair) | `.dm-correction input::placeholder { color: var(--st-texte-3); opacity: 1 }` |

Blocs : 33 sur 38 identiques. Les deux cartes de listes ont un rayon de 20 au lieu de 22 (dans la tolérance) ; les trois traits entre étapes sont des pseudo-éléments que la mesure ne voit pas, ils sont à leur place sur la capture.
Ce seul écart de couleur empêche FIDÈLE.

## 3) États
- 1180 × 820 : aucun débordement de page, bouton doré visible. Comme au verdict 1 : « Nouvelle référence » tronqué (71 px pour 120), « Récrire le prix d'achat » aussi (130 pour 139), noms raccourcis, troisième article prêt coupé en bas. « Choisir un autre fichier » passe sur deux lignes.
- 360 px : aucun débordement horizontal, page entière regardée ; défauts C et D.
- Sans droit d'ajout (Technicien), 1440 et 360 : « Ajout d'articles réservé », ni choix de fichier ni bouton doré.
- Trois lectures en panne : états omis, rien d'inventé.
