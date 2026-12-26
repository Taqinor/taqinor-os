# Amélioration 2 — décisions communes à tous les écrans (26/12/2026)

Sources : les six dossiers `A1-*.md` (amélioration 1), la relecture `../maquettes/RELECTURE-1.md`, les réponses du tour 4
de recherche (`../recherche/R26…R31`), la vérification du serveur `V1-constats-serveur.md` (si elle est rendue), et les
quatre réponses de Reda du 26/12/2026.

## Réponses de Reda (26/12/2026, question posée une fois)
1. La veille d'une pose, le matériel est **chargé dans la camionnette** : il passe du dépôt à la camionnette de l'équipe et
   reste à la société ; il ne sort du stock qu'à la pose. Les camionnettes sont des lieux, comptés à part.
2. Droits : un nouveau rôle **Magasinier** (reçoit, charge, sort, rend, compte ; aucun prix) ; le **technicien** valide
   seulement le chargement de SON chantier et rend ce qu'il rapporte, sans prix.
3. Quatre écrans en plus, tous voulus : **Rendre du matériel**, **Charger la camionnette**, **Suivre un numéro de série**,
   **Démarrage guidé**.
4. Article à zéro ou tout promis : **laisser passer, « à vérifier »** : la sortie est acceptée avec un avertissement clair
   et tombe dans une liste « à vérifier » du gérant. Le terrain n'est jamais bloqué.

## Liste des écrans, version 2 (18 planches)
Bureau (1440 × 900) : `Main` (Aujourd'hui), `Produits`, `Fiche`, `Achats`, `Reception`, `Mouvements` (journal + panneau
« Charger une camionnette »), `Inventaire`, `Numero` (suivre un numéro de série), `Demarrage` (démarrage guidé),
`Plus` (tout ce qui est rangé, rien de supprimé).
Téléphone (390 × 844) : `TelAccueil` (magasinier), `TelAccueilTech` (technicien), `TelProduit`, `TelCharger`
(remplace TelSortie), `TelRendre`, `TelReception`, `TelComptage`, `TelNumero`.
Menu du bureau inchangé : Aujourd'hui, Produits, Achats, Mouvements, Inventaire, Plus. `Numero` s'ouvre depuis la recherche
du bandeau et depuis la Fiche ; `Demarrage` depuis « Plus » et depuis « Aujourd'hui » tant que le premier comptage n'est
pas fini. Onglets du téléphone : Accueil, Chercher, Chargements, Plus.

## Règles communes (elles s'ajoutent aux dix règles de `../maquettes/BRIEF-MAQUETTES.md`)
1. **Mots.** « En stock », « Promis », « Disponible », « En route ». Disponible = En stock − Promis. En route = commandes
   ENVOYÉES seulement (les brouillons sont à part, jamais comptés). « Promis » partout (jamais « réservé »), à confirmer au
   dépôt. Une commande n'a que ces états : brouillon, envoyée, confirmée, en retard, reçue en partie, reçue.
2. **Lieux.** Chaque quantité dit son lieu quand il compte : « 112 au dépôt · 12 camionnette Hamza · 24 camionnette Karim · 148 en tout ».
   « Charger » est un déplacement (le total ne change pas, écrit sans signe : « 12 déplacés ») ; seule la pose retire du
   stock ; « Rendre » ramène au dépôt. À la fin d'un chantier on voit : chargé / posé / à rendre.
3. **Zéro et manque.** Un zéro simple reste neutre ; un manque s'écrit en brique avec les mots « il en manque 2 ». Une
   sortie au-delà du disponible passe, avec la phrase « Il n'en reste qu'un de libre : les autres sont promis à … » et
   la marque « à vérifier ».
4. **Le bouton doré dit ce qu'il valide** (« Charger 3 articles », « Valider : 70 panneaux, 1 onduleur ») ; ce qui n'est pas
   prêt reste « à charger ». Après toute validation, l'écran d'après est dessiné ou annoncé : « Enregistré · Annuler »,
   l'annulation écrit un mouvement inverse visible et lié.
5. **Téléphone : état d'envoi réel** sous le titre, en trois textes possibles : « Tout est envoyé », « 2 à envoyer »,
   « Sans réseau : gardé sur le téléphone » (jamais une phrase fixe sur le réseau). Heure des chiffres affichée.
6. **Deux personnes.** Une tâche commencée dit par qui et où elle en est (« commencée par Karim, 3 sur 5 · Reprendre ») ;
   jamais de verrou sans sortie ; un comptage n'en écrase jamais un autre en silence.
7. **Réception.** L'attendu est montré en gris, rien n'est prérempli ; « Tout est arrivé comme commandé » remplit tout en un
   geste explicite ; « Abîmé + 1 » baisse seul « En bon état » ; un abîmé ouvre « Que fait-on des 2 abîmés ? » (refusé ou
   gardé ; remplacé, avoir, remboursé ou « à décider » ; photo et numéro de série des abîmés seulement) ; un trop-reçu est
   dit (« 8 en trop : garder ou rendre ? ») ; aucun délai légal chiffré à l'écran.
8. **Comptage.** « Attendu » = la quantité DU LIEU compté ; caché avant la saisie, montré après ; raisons selon le sens de
   l'écart, aucune cochée d'avance ; « Appliquer » éteint tant qu'une raison manque ; ce qui n'est pas compté ne change
   pas ; compter et valider sont deux gestes (le magasinier compte, le gérant valide).
9. **Garantie et dates.** On affiche la DURÉE saisie et « départ à confirmer sur le certificat » ; jamais une date de fin
   calculée. Batteries : « à recharger avant le … », délai réglé par article, marqué « à construire ».
10. **Avant le premier comptage**, aucun chiffre de santé ni de valeur : « 12 articles comptés sur 64 » et un lien vers le
    démarrage guidé. La valeur du stock n'apparaît qu'avec le droit, jamais sur « Aujourd'hui ».
11. **Commandes proposées** : le calcul est écrit (« 1 disponible, seuil 3, 0 en route »), tout arrondi est expliqué
    (« il manque 440 m, vendu par rouleau de 500 m »), la quantité se corrige, « Pas cette fois » existe. « Relire et
    envoyer » par UN canal ; après l'envoi : canal, jour, heure, personne, ou « Pas partie ».
12. **Beauté.** Cinq tailles de texte au plus par écran ; première colonne figée et titres triables dans les tableaux ;
    état = couleur + forme + mot ; icône toujours avec son mot ; cibles 44 px au bureau, 48 px au téléphone, contours
    visibles au soleil pour −, + ; petit texte au contraste 4,5 pour 1 au moins ; ranger par urgence (en retard,
    aujourd'hui, demain).
13. **Prix.** Tout montant en DH porte « visible par vous seulement » (ou n'existe pas pour le rôle). Aucun prix au
    téléphone.
14. **Données d'exemple** : celles de `../maquettes/BRIEF-MAQUETTES.md`, corrigées par la relecture 1 (les 20 constats),
    plus : panneaux 112 au dépôt + 12 camionnette Hamza + 24 camionnette Karim = 148 (la table de vérité de `A2-HARMONISATION.md` prime) ; le coffret AC 63 A reste « à commander » (aucune
    commande passée) ; l'écart d'inventaire n'a pas de valeur en DH inventée.
