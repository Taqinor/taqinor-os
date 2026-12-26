# États particuliers (ASTK330 à 334) : relecture neuve


Sha lu : 16ed3558f97a9fb6db5f3016ca9a14dc1bdabdb3 (base lane/l5stk-fid). HEAD est depuis 0e301a71e5 : ce commit ne touche
que `frontend/e2e/acceptation/astk6.spec.js`, le code produit est identique (`git diff --stat 16ed3558f9 HEAD -- frontend/src backend` vide).
Recaptures : 17 scénarios du banc + 5 scénarios à moi (`relecture3/banc/ecrans/V*.mjs`), images dans `relecture3/`.
« Vue de lane » = jugé seulement sur la capture de la lane, non recapturé.

| Écran | Verdict | Motif |
|---|---|---|
| Aujourd'hui (bureau) | À CORRIGER | carte « À vérifier » coupée : 2 |
| Accueil téléphone, magasinier et technicien | TENU | vue de lane |
| Plus, écran réservé | TENU | vue de lane |
| Produits | TENU | lieu, demander, exporter recapturés |
| Fiche article | TENU | vue de lane |
| « Est-ce qu'on l'a ? » (téléphone) | TENU | vue de lane |
| Numéro (bureau, téléphone) | TENU | promis recapturé, le reste vue de lane |
| Achats, planche | PROCHE | voir plus bas |
| Achats, états | À CORRIGER | réception commencée sans nom ni avancement : 6 |
| Réception (bureau, téléphone) | TENU | vue de lane |
| Démarrage guidé | À CORRIGER | lien mort : 1 ; « C'est fait » en doré : 5 |
| Mouvements et chargement au bureau | À CORRIGER | phrases contraires : 3 |
| Charger (téléphone) | À CORRIGER | « 0 prêt sur 0 » : 4 |
| Rendre (téléphone) | TENU | après et erreur recapturés |
| Inventaire (bureau) | TENU | vue de lane |
| Compter (téléphone) | TENU | état du banc recapturé, le reste vue de lane |

## Bloquant
1. `frontend/src/features/stock/ecrans/demarrage/CarteFichier.jsx:58`, ligne ajoutée par le lot : « ajouter à la main » mène à
   `/stock/produits`, qui n'est pas routé. Clic joué (`VLienMain`) : « Page introuvable (404) », hors de la coque Stock.
   Le test `etats-achats.test.jsx:272` fige cette adresse. Correction : `/stock`, et vérifier l'adresse contre les routes de module.config.

## À corriger
2. `frontend/src/styles/stock/76-aujourdhui-l5.css:58` (hauteur fixe 232 px) avec le bouton de `aujourdhui/AVerifier.jsx:123` hors de la zone
   qui défile. `MainAVerifier` : la demande de l'Équipe Youssef est coupée, son contenu est illisible. `MainPannes` : la dernière panne et son
   « Réessayer » sont coupés. Correction : bouton dans `.aj-defile`, ou hauteur minimale au lieu de fixe.
3. `ecrans/mouvements/Charger.jsx:150` et `:157`. `Mouvements-collegue` : « Commencé par Omar : 3 prêts sur 5 » au-dessus de « Omar a chargé
   cette liste ». Correction : taire la première phrase quand il ne reste rien à charger.
4. `ecrans/ChargerTelephone.jsx:93`, `:96`, `:124`. `TelCharger-collegue` : « 0 prêt sur 0 », « Tout est prêt » gris et « Rien dans la liste »
   autour de « Youssef a chargé cette liste ». Correction : masquer l'avancement et le pied quand la liste est vide.
5. `ecrans/demarrage/CarteEtape.jsx:27`, ligne antérieure au lot. `VDemComptage` : « pas encore compté » et seul bouton doré « C'est fait », que
   le serveur refuse (`apps/stock/demarrage.py:82-85`). Correction : doré sur « Ouvrir l'inventaire » tant qu'un lieu reste.
6. `ecrans/achats/EnRoute.jsx:113` et `selectors_aujourdhui_achats.py:66` : « Réception commencée · Reprendre », sans qui ni combien. A2-ecrans-achats demande
   « Commencée par Omar, 1 article sur 2 · Reprendre ». Le serveur ne sert que l'identifiant et la référence : à servir, ou écart à acter.

## Planche Achats : PROCHE
Disposition, tailles, couleurs et position de la carte « Réclamations » identiques, un seul doré. Écarts : bouton « Réglée », ligne du numéro
de série et « 1 retour à valider » en plus ; « Relancée lundi 21 par WhatsApp » et la date de livraison en moins ; données d'exemple différentes.

## Écartés après vérification
- « Annuler » absent de `TelRendre-apres` : la fausse réponse du banc n'a pas `annulable` ; le code l'affiche (`gestestelephone/Suite.jsx`).
- « Erreur. » sur quatre captures : texte du banc, pas du produit.
- Démarrage en panne : aucune étape ne se dit « Pas commencé » quand tout échoue (`VDemPanne`).
- « depuis aujourd'hui » si `jours` est vide : le serveur sert toujours un entier (`abimes_reception.py:66`, `:132`).

## Suite donnée (session front, même jour)
Points 1 à 5 corrigés, chacun avec son test ou sa recapture ; planches Main, Mouvements, TelCharger et Demarrage identiques au pixel.
Point 6 (« Commencée par Omar, 1 article sur 2 ») : non servi, l'écran dit « Réception commencée » et « Reprendre ». Écart accepté.
Ces corrections n'ont pas été relues par un œil neuf ; elles sont rejouées par la recette en direct (`astk7.spec.js`).
