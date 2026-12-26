# Relecture : planche Fiche (`/stock/produits/2`, bureau 1440 × 900)

**Verdict : PROCHE.** Cartes, héros, colonnes, tableau et pastilles tombent à 2 px près, mais il reste des écarts visibles
qui ne viennent pas du serveur, la fenêtre 1180 × 820 est cassée, et cinq défauts de code sont à corriger.

Capture refaite (`capturer.mjs Fiche`) : `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides, 1 bouton doré, page de 900 px.
`npx vitest run src/features/stock/ecrans/FicheArticle.test.jsx` : 5 tests passés sur 5. Aucun des défauts 1 à 5 n'y est couvert.

## Écarts à la planche (corrigeables dans l'écran)

| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Ligne d'accès, x des libellés | Compatibilités 274,5 ; Utilisé dans 408,4 ; En route 524,9 ; Prévisions 634,2 | 276,5 ; 412,4 ; 530,9 ; 642,2 (+2, +4, +6, +8) | −2 px de large par bouton (écart mot/flèche) |
| Ligne d'accès, dernière flèche | x 697,5 | 707,5 (+10) | même correction |
| « départ à confirmer sur le certificat », « visible par vous seulement » | graisse 600 | 500 | 600 |
| « 5 en stock, 5 numéros : le compte est juste. » | graisse 600 | 700 | 600 |
| Historique, 1re ligne | « Camionnette Youssef → dépôt, » puis « non posé » seul sur sa ligne, gris rgb(101,107,140) | coupé « non / posé », tout en rgb(74,80,114) | mettre la note sur sa propre ligne, en gris |
| « Commander 5 », centre du texte | y 814 | 811,5 | +2,5 px |
| Compteur | bord 1 px, traits − / + 1,9 | bord 1,5 px, traits 2,2 | 1 px et 1,9 |
| Icône d'alerte du seuil | trait 1,9 | 2,2 | 1,9 |

Coque partagée, hors de cette lane : « Autres actions » rayon 11 → 12, ombre 0 2 6 → 0 6 14.

## Écarts dus au serveur (non comptés)

- « Libérer » absent des 4 lignes de « Promis à » ; la quantité glisse donc de x 912 à 1008.
- « Prix d'achat » au lieu de « Prix d'achat moyen ».
- Numéros de série absents des 7 lignes de l'historique (« par Youssef » au lieu de « 0414 · par Youssef »).

## Défauts de code

1. **1180 × 820 : l'historique est illisible.** `styles/stock/79-fiche-l5.css` : `.sfi-combien` 400 px et `.sfi-milieu` 512 px ont
   `flex: none`, `.sfi-histo` prend le reste avec `min-width: 0`. Mesuré : l'historique fait 100 px de large, ses lignes ont 64 px
   utiles pour 153 px de contenu, les quantités « en stock » et « Annuler » sont hors de la fenêtre, « du plus récent… » déborde de la
   carte. La ligne d'accès est coupée aussi (611 px de contenu dans 590 : la flèche de Prévisions disparaît), et la note sous
   « Commander » demande un défilement. Largeur de l'historique : 200 px à 1280, 286 px à 1366. BRIEF-LANES : « rien n'est coupé ».
2. **Numéro rendu au fournisseur affiché « libre » et compté en stock.** `fichearticle/donnees.js::estPresent` teste
   `statut !== 'sorti'`. Côté serveur, `RETOURNE` = « Retourné (réception annulée) », « elle n'est plus en stock »
   (`installations/models_serie_entrepot.py`, identique sur `claude/l5-stock-lot1`). Rendu avec 4 en stock dont un numéro `retourne` :
   « En stock 5 », « HW6K-2611-0416 libre, rendu le 20 déc. », « 4 en stock, 5 numéros : le compte ne tombe pas juste. »,
   « 4 numéros libres ». Correction : présent = `en_stock` ou `reserve`. Le banc masque le défaut en servant `retourne` pour 0414 ;
   « libre, rendu le 11 déc. » n'a alors plus de donnée servie et devient un écart serveur.
3. **Égalité fausse dans le héros.** `Combien.jsx` écrit « stock − promis = disponible », mais
   `stock/serializers.py::get_quantite_disponible` retire aussi la quarantaine. Rendu avec 1 pièce mise de côté :
   « 5 en stock − 4 promis = 0 disponible ». Correction : ajouter « − 1 mis de côté » quand la donnée est servie, sinon ne pas écrire l'égalité.
4. **« Régler » n'amène pas au seuil.** `FicheArticle.jsx` ouvre `{ genre: 'modifier', champ: 'seuil_alerte' }`, or
   `useChampInitial` cherche un **id** (`document.getElementById`) et le champ s'appelle `pf-seuil` (`ProduitForm.jsx`). Constaté :
   le curseur est dans « Nom », le seuil est plus bas, hors de vue. Correction : `champ: 'pf-seuil'`.
5. **« Sous le seuil » à égalité.** `get_is_low_stock_disponible` teste `<=`. Rendu : « Sous le seuil : 3 pour un seuil de 3 ».
   Correction : « Au seuil » quand les deux nombres sont égaux.

Mineur, lu dans le code et non rendu : `etatSerie` écrit « posé » pour tout `sorti`, y compris une vente au comptoir sans chantier.

## Essayé dans le navigateur (serveur simulé)

- Menu « Autres actions » : 3 entrées. Fiche complète s'ouvre ; son bouton « Modifier la fiche » ouvre l'édition.
- Modifier l'article s'ouvre ; après enregistrement (essayé depuis « Régler ») un seul PATCH, la fenêtre se ferme, la fiche est relue.
- Mettre au rebut : un seul POST `/stock/produits/2/rebuter/` `{"quantite":1,"motif":"casse"}`, la fenêtre se ferme.
- Les 5 liens d'accès ouvrent le bon onglet (données secondaires vides).
- Scanner : sans lecteur de code-barres, message et saisie à la main proposés.
- Annuler : même clé d'idempotence rejouée après 409 et « Annuler quand même ».
- Pannes : « Réessayer » dans chaque carte ; article en panne ou inconnu : message propre. Champs `null` : « à renseigner », « Seuil à
  définir », jamais un faux zéro de stock. Noms longs et 30 lignes à 1440 : ça défile dans les cartes.
- Omar et Youssef : ni prix d'achat, ni « Régler », ni « Commander ».

## Non vérifié

Lecture réelle par la caméra ; serveur réel ; contenu des onglets avec de vraies données ; pages d'arrivée des liens
(`/stock/achats`, `/stock/recevoir`… sont encore des ébauches sur cette branche).
