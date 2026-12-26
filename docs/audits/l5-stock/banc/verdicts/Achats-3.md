# Achats, relecture 3 — tête 34601da700

**Planche : FIDÈLE.** **Code : trois défauts bloquants (B1, B2, B3)**, hors comparaison d'image.

Preuves : vrai Chromium, vite sur 5298, `/api/**` simulé (serveur à état). Vrai serveur, courriel et WhatsApp réels : non essayés.

## Planche (1440x900)
- Les trois écarts de la relecture 2 sont corrigés : « Pompes du Sud » en 700 aux mêmes coordonnées ; « m » à 0,4 px ; « DH » des factures à 0,2 px.
- Seul écart restant de plus de 2 px relevé : le nom du câble, 7 px plus bas, car « vendu par rouleau de 500 m » n'est pas servi.
- Non servi, donc absent, sans rien de faux affiché : « Pas cette fois » (4 lignes), le canal d'envoi des bons en route (« Commande du … » à la place), la réclamation avec photos et avoir (tuile « Retours · 1 à valider » à la place).
- Capture : aucun débordement, aucune erreur, aucune route non servie.

## Bloquants
### B1. Des lignes jamais montrées partent au fournisseur, avec un total faux
`frontend/src/features/stock/ecrans/Achats.jsx:158-159` (`autres`), `ecrans/achats/Envoi.jsx:56` et son total.
Le PATCH garde les lignes du bon absentes de la carte ; le panneau « Relire » ne liste que celles de la carte.
- Cas 1 : Électro Casa, coffret à 0, garder (câble 500 m). Le serveur retire le câble de ses propositions. Saisir 10 coffrets, Relire : « 10 coffrets, Total 6 200 DH ». Part : 10 coffrets ET 500 m de câble, soit 10 450 DH.
- Cas 2 : garder 5 pompes par `?articles=12:5` ; une autre ligne (3 variateurs) est ajoutée au même bon ailleurs ; recharger, relire, envoyer. Le panneau dit « 5 pompes, 44 500 DH » ; le bon parti porte aussi les 3 variateurs.
- Attendu : le panneau liste toutes les lignes du bon et leur total.

### B2. Réponse perdue à l'envoi : « Pas partie » est affirmé, puis la commande part deux fois
`ecrans/achats/Envoi.jsx:85` ; `Achats.jsx:89` (`g.ici` prime sur le statut servi) ; `Achats.jsx:189` (`partie` non appelé, l'adresse garde l'article).
Reproduire : `?articles=12:5`, Relire, Envoyer ; le serveur envoie, la réponse se perd.
- L'écran dit « Pas partie … Le bon CF-0090 est gardé en brouillon ». Le serveur l'a envoyé.
- « Réessayer », ou Fermer puis renvoyer : le même bon part une 2e fois (l'envoi par courriel n'a pas de protection côté serveur).
- Recharger la page puis envoyer : CF-0091 est créé et part. **Deux commandes de 5 pompes.**
- Depuis la liste du serveur, sans lien d'adresse, le rechargement est sain ; avant lui, « Brouillon gardé … CF-0090 » reste affiché pour un bon envoyé.
- Attendu : sans réponse, dire que l'envoi est incertain, relire le bon, et le traiter comme parti s'il est « envoyé ».

### B3. Le nom d'un fournisseur d'une autre société reste lisible (petite correction)
`Achats.jsx:36` et `:89` (`!bons.donnees`) ; `frontend/src/providers/session-bridge.js:95-99` : `stock-l5.achats.` manque dans `PREFIXES_VIDES_A_LA_DECONNEXION`.
Reproduire : garder un brouillon, se déconnecter, ouvrir avec un compte d'une autre société sur le même navigateur, lecture des bons en 503 : « Brouillon gardé pour Pompes du Sud : CF-0090 ». Ni prix ni quantité.
- Attendu : le préfixe ajouté à la liste, et la clé séparée par compte.

## Non bloquants
1. **Autre navigateur** (`Achats.jsx:85-89`, `APreparer.jsx:99`) : même lien, le second navigateur voit seulement « 1 article déjà dans un brouillon. » et peut créer un second bon. Le serveur rend déjà les brouillons avec leurs lignes dans `stock/bons-commande-fournisseur/`, route que l'écran lit en entier : il peut nommer le bon ou le reprendre, sans travail serveur.
2. **Création sans réponse puis nouvelle garde** (`Achats.jsx:151` et suite) : après un changement de quantité ou un rechargement, deux brouillons existent. Rien n'est envoyé deux fois.

## Rejoué et correct
- N1 : 1 bon, 1 envoi, adresse vidée, carte partie, aussi après rechargement.
- N2 : après l'envoi et Fermer, la carte montre la quantité du serveur.
- N3 : garder puis envoyer, 1 bon ; corriger 11 en 12, 1 bon, 1 PATCH, 12 envoyés ; avec et sans rechargement.
- N4 : le message de brouillon reste quand le serveur retire la carte.
- Deux fournisseurs de suite : 2 bons, 2 envois, bons contenus. Création sans réponse puis second appui identique : 1 bon.
- Sans `prix_achat_voir` : aucun prix affiché, lu, envoyé ni gardé (localStorage, sessionStorage, IndexedDB).
- 1180x820 et 1440x900 avec 1 234 m et 1 250 m : ni coupure, ni chevauchement, ni débordement ; l'unité passe sous le nombre.
- `vitest run …/Achats.test.jsx` : 21 sur 21.

## Non couvert
Vrai serveur, envois réels, clavier, lecteur d'écran, téléphone.
