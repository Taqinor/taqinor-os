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
