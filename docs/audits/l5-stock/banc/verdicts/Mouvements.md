# Mouvements : PROCHE, avec un défaut de code bloquant

Relu sur le banc (port 5307, `/api/**` intercepté), commit `724b6d6b0a`. Mesures à 1440 × 900 des deux côtés.
Tout ce qui est dit « joué » l'a été dans le navigateur ; « lu » veut dire vu dans le code seulement.
Le serveur réel n'a pas été lancé.

**Bloquant.** Sortir, ou Entrée sans commande, de 3 articles : si le 2e est refusé et qu'on appuie de nouveau,
le 1er est compté deux fois dans le stock (défaut 1).

## Écarts à la planche

À 1440 × 900, les blocs ont la position, la taille et l'arrondi de la planche. Restent :

| Zone | Planche | Réel | Correction |
|---|---|---|---|
| « Annuler » (toutes les lignes), « Déclarer une casse », « Changer » du numéro de série | graisse 600 | 400 | `.stock-l5 .mv-ecran button.mv-lien { font-weight: 600 }` (`font: inherit` l'emporte aujourd'hui) |
| Nom d'article de la ligne annulée (07:33) | rgb(74,80,114) | rgb(101,107,140) | `.mv-annulee .mv-article b { color: var(--st-texte-2) }` |
| Unité d'un article ajouté à la main | nom de l'unité | son identifiant : « 111 1 resteront au dépôt », câble « 1 2 » | `lignesGeste.js::ligneDe` : `uniteDe(article)` au lieu de `produit.unite` |

États que la planche ne dessine pas, joués :

| Zone | Mesuré | Correction |
|---|---|---|
| 1180 × 820, panneau ouvert (les 5 gestes) | journal large de 548 px, contenu de 682 à 784 px : Quantité, En tout après et Annuler cachés, Exporter sous le panneau (x 764, panneau dès 684), filtre « Article » et onglet « Casse » qui débordent dessus | grille resserrée ou défilante sous 1410 px environ, onglets et filtres à la ligne |
| Noms longs, 1440 × 900 | panneau de 938 px au lieu de 480, journal réduit à 349 px | `.mv-panneau { min-width: 0; width: 480px }`, noms coupés ou à la ligne |
| Rendre, phrase du chantier | collée aux onglets (0 px au lieu de 8), nom environ 14 px plus haut que « Changer » | `margin-top: 8px; align-items: center` |

1180 × 820 panneau fermé : rien ne déborde. Journal vide, casse, 409 : mise en page propre.

## Écart dû au serveur (à part)

- « Voir le bon de pose » (ligne Pose, x 720,7 y 669,5, 112,9 × 17) : absent, donnée non servie.
- Données du banc, pas de l'écran : les « 1 » et « 2 » après les quantités du journal viennent de
  `banc/ecrans/Mouvements.mjs`, qui donne l'identifiant de l'unité là où le serveur sert son code.
  Unités corrigées, le journal tombe juste.

## Réponses aux trois questions

1. **2e ligne sur 3 refusée, second appui : la clé n'est PAS stable.** Voir défaut 1.
2. **« Annuler » : bonne route.** Joué : `geste-12` donne `/stock/gestes/12/annuler/`, `mouvement-811` donne
   `/stock/mouvements/811/annuler/`. Mais sans clé stable (défaut 6). Je n'ai pas vu ces routes au lot 1.
3. **Droits : oui, des boutons refusés sont visibles.** Voir défaut 5.

## Défauts de code

1. **BLOQUANT, stock compté deux fois.** `mouvements/useGeste.js::lancer` vide `cles` et `faites` à chaque appui
   hors « quand même ». Joué :
   - Sortir, 2e ligne refusée puis second appui : produit 1 envoyé deux fois, clés `889042` puis `26b557`.
   - Entrée sans commande : même chose (`cd2ed3` puis `288c2c`), puis « Entrée enregistrée · 3 articles ».
   - 409, quantité corrigée, nouvel appui : ligne 1 renvoyée (`657a70` puis `3bdee1`).

   Rien ne dit quelles lignes sont passées. Correction : clé attachée à la ligne et à son contenu, ligne passée
   retirée du formulaire ou marquée « sortie ». Aucun test ne joue ce cas.
2. **Dépassement accepté sans être montré.** `useGeste.js::lancer` : « Sortir quand même » sur la 2e ligne envoie
   aussi la 3e avec `accepter_depassement: true`, sans que son dépassement ait été affiché (joué).
   Ne l'accepter que pour la ligne refusée.
3. **Chantier caché.** `Gestes.jsx::Sortir` : avec `?geste=sortir&chantier=999` hors de la liste, l'écran montre
   « Dépannage » mais envoie `installation: 999` (joué).
4. **Succès annoncé à tort.** `useGeste.js::lancer` ignore `etat: 'garde'`. Sur 503 ou coupure, l'écran dit
   « Sortie enregistrée · 1 article » alors que le geste attend seulement l'envoi (joué). Dire « En attente d'envoi ».
5. **Boutons refusés visibles.** `Mouvements.jsx` ne teste que `stock_magasin` pour le panneau :
   - sans `stock_mouvement` : bouton doré « Sortir » actif, puis « Vous n'avez pas la permission » (403 joué) ;
   - sans `stock_magasin` : panneau absent (bien), mais 12 « Annuler », puis « Impossible : Interdit ».
     `Journal.jsx` ne regarde que `annulable`.
6. **« Annuler » sans clé stable.** `Panneau.jsx::annuler` et `Journal.jsx::annuler` n'en passent pas ; le brief
   en demande une (lu).
7. **Casse à virgule.** `Gestes.jsx::Casse` envoie 1,5 (joué) ; `views/produit.py::rebuter` exige un entier et
   répond 400 (lu). Je n'y ai pas vu de protection par `Idempotency-Key` : un renvoi peut compter la casse deux fois
   (lu, côté serveur).
8. **Panne ou section non servie dite « Aucun ».** Charger affiche « Aucun chantier à charger » quand `a_charger`
   est null ou en 500 ; Recevoir laisse un titre sans rien dessous si `livraisons` est null (joué).
   `lieux` et `produits` en échec donnent des listes vides, sans message (lu).
9. **Export non conforme à la vue.** `Journal.jsx::exporter` n'envoie que l'article : période, chantier, personne et
   geste sont ignorés (lu).
10. **Liste d'articles coupée à 200.** `Mouvements.jsx` demande 500, le serveur plafonne à 200 : au-delà, article
    impossible à choisir et scan « aucun article trouvé » (lu).
11. **Scan d'un autre objet.** `articles.jsx::Ajout.lu` ne vérifie pas `type === 'produit'` : le code de
    l'emplacement 5 ajoute le produit 5 (lu dans l'écran et dans `views/produit.py::resolve`).
12. **Retour sans « Annuler ».** `Gestes.jsx::Rendre` : le bandeau de succès ne l'offre pas, Charger oui (joué).
13. **Accords.** `Charger.jsx` : « chargée · 1 articles », « l'onduleur comme chargés » (joué).
14. **Casse depuis un autre lieu.** `Gestes.jsx::Casse` : « N au dépôt aujourd'hui » reste celui du dépôt (lu).

## Ce qui tient

- Charger : 409 puis « Charger quand même » garde la même clé ; succès, « Annuler », retour à la liste (joués).
- Rendre : envoi conforme (source, installation, état). `/stock/recevoir` existe bien.
- Banc : ni débordement, ni erreur, un seul bouton doré. Aucun prix d'achat vu.
- `vitest` sur `Mouvements.test.jsx` : 5 sur 5.

## Non vérifié

Serveur réel (routes journal, charger, rendre, annuler non vues au lot 1), caméra du scan, téléphone.

## Facultatif

Bouton du numéro de série haut de 44 px au lieu de 40, invisible.
