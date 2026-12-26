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

## Passe courte, tête b6382fb9cb (1440 et 1180, serveur simulé)
**Planche : FIDÈLE** (capture identique à celle de la branche). **B1, B2, B3 : ok. Un nouveau défaut bloquant : B4.**
- **B1 ok** : coffrets 10 + câble 500 m montrés, 10 450 DH, 1 bon, 1 envoi `[8:500, 6:10]`. Ligne ajoutée ailleurs avant l'envoi : départ arrêté, 53 800 DH montrés, puis 1 envoi conforme.
- **B2 ok** : réponse perdue, bon envoyé : « le serveur marque le bon CF-0090 envoyé », 1 bon, 1 envoi, rechargé aussi. Encore en brouillon ou illisible : « On ne sait pas », renvoi sur accord.
- **B3 ok** : rien dans le navigateur ; ancienne clé ignorée par l'écran et effacée à la déconnexion.
- **Deux non bloquants ok** : autre navigateur, 1 bon et 1 envoi ; création sans réponse puis 5 → 6, 1 bon, 1 PATCH, 1 envoi de 6.
- **N1, N2, N4 ok ; N3 ok sans rechargement** (1 bon, 1 envoi ; 11 → 12 : 1 PATCH). N3 rechargé : voir a.
- **B4 bloquant, `Achats.jsx:122`** : le brouillon de n'importe quel collègue met à 0 ce que le serveur propose encore chez ce fournisseur. Reproduire : brouillon CF-0080 d'1 coffret chez Électro Casa ; le câble passe de 500 m à 0 (« il manque 440 m » reste écrit), le coffret montre 1, total 620 DH, « Relire et envoyer : 1 coffret ». Or la quantité servie retire déjà les brouillons (`ROUTES-SERVEUR.md:35`) : c'est un besoin en plus. Attendu : garder la quantité servie pour un article absent du brouillon, et dire le reste à commander pour un article déjà dedans.
- Non bloquants : **a.** `Achats.jsx:108-110`, fournisseur sans proposition du serveur : après rechargement la carte du brouillon disparaît, reste le lien vers le bon ; rouvrir `?articles=12:5` la rend (1 bon, 1 envoi). **b.** `Achats.jsx:127`, lien `12:8` avec un brouillon de 5 : l'écran montre 5 sans dire que 8 est écarté. **c.** Envoi incertain puis rechargement : le doute n'est plus dit, seulement « Brouillon gardé ».

## Passe très courte, tête 868cb20517 (1440 et 1180, serveur simulé qui retire les brouillons)
- **B4 ok** (1 bon, 1 envoi, montré = parti) : autre article `[5:3, 6:10, 8:500]`, 19 750 DH ; même article avec reste « 1 déjà au brouillon, 9 en plus » et sans reste `[6:10, 8:500]`, 10 450 DH. **a ok** : carte gardée après rechargement, 11 → 12, envoi `[12:12]`. **b ok** : « Garder 5 » envoie 5, « Mettre 8 » envoie 8 ; sans choisir, 5 montrés et envoyés.
- **Note et boutons ok** à 1440 et 1180, pièces et mètres (1 500 m / 2 500 m) : mesures et captures regardées, rien ne déborde ni ne se recouvre, boutons de 44 px.
- **B1 à B3 ok**, sans régression. **Capture 1440 : FIDÈLE**, image identique à celle de la branche.
- **B5 bloquant, `Achats.jsx` (`deja`, `sommes`, `prixBrouillon`)** : rangés par article sans le fournisseur, ils passent d'une carte à l'autre. Reproduire : brouillon de 2 batteries à 9 700 chez Électro Casa ; le serveur en propose 4 chez Atlas Solaire à 9 900. La carte Atlas montre 2 à 9 700, « 2 déjà au brouillon », et le bon Atlas part avec 2 batteries à 9 700. Attendu : 4 à 9 900, sans note. Remède : clé fournisseur + article.
- Non bloquant c inchangé. Non couvert : vitest sur cette tête, vrai serveur.

## Passe très courte, tête fc860f75ef (serveur simulé) : aucun défaut bloquant
- **B5 ok**, montré = parti : 2 au brouillon chez Électro, Atlas montre et envoie 4 à 9 900 `[2:5, 4:4]`, Électro `[4:2, 6:10, 8:500]` à 9 700 ; brouillon de 5, reste 1 : Atlas envoie 1. Tapé sur deux cartes : Atlas 2 et Électro 3 partent tels quels.
- **Parcours à trois fournisseurs ok** : taper, garder, recharger, envoyer, 3 bons, 3 envois égaux aux panneaux ; « Relancer » : 1 appel `whatsapp/` avec `marquer: false`, fenêtre ouverte. **« Mettre 8 » ok** à 1440 et 1180 : 8 px avant le trait, envoi `[12:8]`. **Capture 1440 FIDÈLE**, identique à la branche. **vitest 38/38**.
- Non bloquant **d.** `Achats.jsx` (`carteDuLien`), lien `4:7` et deux cartes proposant l'article 4 : 7 va à la première servie (Électro), Atlas garde 6, rien ne le dit, même si le brouillon ouvert est chez Atlas. Atlas gardé à 6 : le 7 n'est plus montré nulle part, puis revient au rechargement (« Garder 6 / Mettre 7 »).
- Non bloquant **e.** Quantité baissée exprès puis gardée : 3 batteries au lieu de 6 ; après rechargement la carte montre 6 (« 3 déjà au brouillon, 3 en plus ») et 6 partent. C'est la règle de B4, dite à l'écran, mais le choix de 3 est perdu : à trancher.
- Non bloquant **f.** 3 tapé chez Atlas, 7 gardé chez Électro (besoin 6) : la ligne Atlas disparaît sans un mot. **c** : non rejoué.
- Non couvert : vrai serveur ; je n'ai pas pu établir s'il peut proposer le même article chez deux fournisseurs.
