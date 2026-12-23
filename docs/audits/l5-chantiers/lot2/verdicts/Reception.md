# Réception — tablette (1180×820), chantier 75, relecteur neuf du lot 2

Pile `chl5` (assemblage 4380e184c), compte `rev_responsable`, Chromium 1180×820, horloge figée au 21/12/2026 10:30,
route `/chantiers/reception?id=75`. Maquette : `maquettes/captures/Reception.png`.
Preuves :
- `lot2/preuve/Reception-reel.png` ;
- `Reception-reel-entier.png` (page de 958 px, donc 138 px à faire défiler) ;
- `Reception-geste.png` (état après l'ajout puis la levée de la réserve de test, page rechargée).

Le scratchpad contient R-ajout.png, R-lever-dialog.png, R-leve.png, j3.json et j5.json.

## Verdict : PROCHE

On retrouve les 4 étapes en tête, « Ce que nous avons vérifié ensemble », « Réserves » avec l'ajout en ligne et
« Aucune autre réserve », la colonne de droite « Remis au client aujourd'hui », la zone « Signer ici » et le gros bouton
doré « Faire signer la réception ». Ce que l'on remarque en premier :
- « Vérifié ensemble » est vide et renvoie vers la fiche ;
- « Remis au client » est une liste d'états (« Manquant ») et non des coches ;
- la page dépasse l'écran de la tablette de 138 px ;
- une réserve ajoutée par erreur ne peut être que « levée », jamais retirée.

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | Hauteur de 958 px contre 820 : la page défile de 138 px. Le lot 1 mesurait 928 px, l'écart s'est donc agrandi. « Aperçu du procès-verbal (PDF) » et « Reste à régler sur la vente : 24 300 DH » ne sont visibles qu'après défilement. | page |
| 2 | a | Aucune réserve ne peut être retirée : chaque ligne n'a que « Lever ». Pour la réserve de test, ajouter puis « Lever » laisse la ligne « Relecture L2 : réserve de test (à retirer) · Levée », et le compteur passe à « 2 réserves ouvertes sur 3 notées » (Reception-geste.png). Une faute de frappe reste donc dans la liste, devant le client. | Réserves |
| 3 | b/c | « Ce que nous avons vérifié ensemble » affiche « Aucune fiche de recette : aucun essai n'est encore saisi » et un bouton « Saisir les essais (fiche du chantier, onglet Jalons) ». Le geste fait quitter l'écran de réception, alors que la maquette montre 6 coches avec leurs mesures. | haut gauche |
| 4 | a | « Remis au client » montre 6 pastilles rouges « ! » avec « Manquant » ou « Manquant · facultatif » et « 1 sur 6 prêt », sans coche ni durée de garantie. La maquette a 7 coches vertes, des durées et « Créer maintenant ». La lane l'assume : la liste se lit et ne se coche pas. | droite |
| 5 | c | Photo et Dicter sont absents (clés `photo`, `memo_vocal` manquantes, annoncé). Le bandeau n'a ni date de pose ni équipe (clés `date_pose`, `equipe_nom`, annoncé). « À l'heure » est en petit. Ni « Tout est enregistré sur la tablette » ni « N à envoyer ». | bandeau, Réserves |
| 6 | a | Étape 1 sur 3 lignes : « En cours · Aucun essai / saisi ». La phrase « Une réserve n'empêche pas de signer… » est absente. | tête, Réserves |

## Gestes (sans signature)
- Ajouter « Relecture L2 : réserve de test (à retirer) » : POST `chantiers/75/reserves/` répond 201. Le message « Réserve notée : « … ». Elle s'affiche dans la liste ci-dessus. » apparaît. L'étape 2 passe à « 3 ouvertes ». Sur la capture prise juste après (R-ajout.png), la liste montrait encore 2 lignes et tous les boutons étaient grisés : la requête était en cours, ce n'est pas compté comme défaut.
- Retirer : impossible (écart 2). Seul « Lever » existe. Il ouvre « Lever cette réserve ? », avec Annuler et « Lever la réserve » (le T2-4 du lot 1 est réglé). J'ai confirmé, POST `reserves/4/lever/` a répondu 200, et après rechargement la ligne est « Levée ». **La réserve de test reste donc sur le chantier 75, à l'état Levée.**
- Rien n'a été signé ni émis. 0 erreur console, 0 réponse 4xx/5xx. « 24 300 DH » est visible pour le responsable, comme dans la maquette.

## Annonces de la lane (`fid/bureau-b-lane.md`, ACHT1405), vérifiées
- Le bandeau ne montre plus la référence : vrai (« Résidentiel · 14 panneaux · 8,1 kWc · 1 onduleur »).
- Le lien « Tout le détail du chantier » est retiré : vrai. Le retour « < » du bandeau reste.
- La phrase « Après la signature : le procès-verbal est figé… » : non vue. L'état actuel (« À émettre ») affiche « Deux temps : le procès-verbal de réception est préparé, puis le client le signe ici. ». La lane place la phrase dans l'état « signer », que je n'ai pas atteint, sur consigne.
- « Hauteur 928 contre 820 à re-mesurer » : re-mesuré, 958 px (écart 1).

## À vérifier
- La phrase d'après signature et les deux fenêtres de signature (non joué : signer est interdit).
