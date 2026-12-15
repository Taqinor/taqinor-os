# Preuves R94 — mission M1 (étape Toit), lecture seule

Pile 127.0.0.1:5251 / 8041, code servi f7a50050b (journal « Rebatie », ready 200). Compte anon_admin, 1440 × 900, thème clair. Objet : calepinage 104 (6 panneaux, enregistré le 04/12 à 22:01). Aucune écriture : journal réseau du script = 0 requête non-GET ; `modifie_le` et `layout_hash` identiques avant/après (2026-12-04T21:01:53Z, bebf8df9…).
Ids du plan (2045, 1936, 1899, 2063, 2048…) : 404 sur cette pile ; seul le 104 a été utilisé.
Remarque de contexte : sur le 104, un bandeau « BROUILLON D'UN AUTRE POSTE (22:59) » est présent dès l'ouverture (3 contrôles) ; pas touché.
Scripts : C:/dev/taqinor-pile-revue/tmp/preuves/R94/ (j1.mjs, j2.mjs, j2.json = liste des contrôles avec x,y,l,h).

## ACAL1293 — Guidé > Toit : ≤ 33 contrôles
- Geste : ouvrir /calepinage/104 (arrive sur l'étape 3), clic rail « Toit », attendre 3 s et 16 s.
- Lu : 38 contrôles visibles (boutons, liens, champs) dans la fenêtre 1440 × 900 ; 35 sans le bandeau brouillon. Détail : en-tête 5, bandeau brouillon 3, rail 6, zoom/plein écran/nord 4, barre d'outils 8 (Sélectionner, Ajouter un pan, Ajouter un obstacle, Mesurer, Annuler, Rétablir, Plan, 3D), panneau d'étape 12 (6 tuiles de forme, 2 champs `cal-toit-longueur` x=1075 y=484 et `cal-toit-largeur` x=1249 y=484, Confirmer, « Je ne la connais pas », « + Ajouter », « Poser les panneaux »). Total 38 > 33 : contredit.
- Ordre du panneau lu : « Étape 1 sur 5 », « Le toit », Forme (6 tuiles), Dimensions, « Pente et orientation » (carte « Toit plat… À confirmer »), « Obstacles », bouton or « Poser les panneaux → » ; aucun champ d'adresse ni rangée d'angles droits : conforme.
- Capture : R94/j2_toit_16s.png (relue). Non vu : comparaison à `Main.dc.html` (maquette non ouverte). Mode Expert rouvrant adresse et pente : voir section suivante.
- VERDICT : contredit sur « au plus 33 » (38 ; 35 hors bandeau), ordre/contenu conformes.

## ACAL1945 — Guidé > Toit sans panneau, retour inchangé aux Panneaux
- Geste : clic Toit puis capture ; clic Panneaux ; clic Toit ; relever l'en-tête et l'API.
- Lu : à l'étape Toit, la carte montre le contour gris seul, 0 panneau (j2_toit_16s.png) ; à l'étape Panneaux, 6 panneaux sont rendus (j2_panneaux.png). En-tête `cal-etat-enregistrement` = « Enregistré le 04/12 à 22:01 » à 0,5 s, 3 s, 8 s, 16 s sur Toit, sur Panneaux, puis à nouveau Toit. API avant/après aller-retour : `modifie_le`, `layout_hash`, `layout_nb_panneaux` (6) identiques ; 0 écriture réseau.
- Non vu : le passage à « Modifications non enregistrées » sans geste (ne s'est PAS produit sur le 104 ; le cas décrit était sur un calepinage à 5 panneaux, absent de la pile) ; capture côte à côte avec `Main.dc.html`.
- VERDICT : vu sur le 104 (panneaux absents au Toit, présents aux Panneaux, pose et en-tête inchangés).

## ACAL1737 — message d'allée sans pays : dit où le régler, section visible
- Geste : Expert > Toit, défiler le panneau jusqu'à « Tracer une allée de circulation » (non cliqué pour la lecture, puis cliqué une fois : mode tracé armé, rien écrit), lire le message, cliquer le lien.
- Lu : « Allée non tracée : le pays du site n'est pas réglé. Réglez-le dans Réglages simulation › Site & imagerie. » ; le lien est un `<a href="/calepinage/reglages#site">` (x=1120, y=618, 195 × 16 px à l'écran). Le clic ouvre un NOUVEL ONGLET sur `/calepinage/reglages#site` ; section « Site & imagerie » (`#site`) visible à y=282, hauteur 388 (fenêtre 900) : titre et champ « Pays » à l'écran. L'onglet d'origine reste sur `/calepinage/104?onglet=plan` (aucune navigation). Écritures réseau : 0.
- Captures : R94/j5_allee_message.png, R94/j6_apres_lien.png (relues).
- Non vu : le texte « Réglages › Site » ancien (il a disparu) ; `HeureLegale` (lien « Réglages › site ») non atteint.
- VERDICT : vu (texte, lien, section d'arrivée visible). Mesure : ouverture en nouvel onglet, non annoncée à l'écran.

## ACAL1925 — panneau du pan Expert : étiquettes au-dessus, sélecteur contenu
- Geste : Expert > Toit, défiler le panneau jusqu'à « Zone 1 », clair puis sombre (colorScheme).
- Lu (identique clair/sombre) : panneau latéral x=1040 largeur 384 (bord droit 1424). `label` en `flex/column`, étiquette au-dessus du champ : Largeur (champ 1132,498, 80 × 44 ; étiquette 20 px au-dessus), Longueur (1220,498), Rotation (1247,570), Rotation du site (1212,642), Décalage de la copie (1087,818). « Module du pan » : étiquette au-dessus, select 290 × 44 à x=1087 → bord droit 1377 < 1424 : contenu. Le champ Année de « Pan existant » reste en ligne (`flex/row`, étiquette à gauche).
- Défaut de présentation vu : les champs Rotation (x=1247) et Rotation du site (x=1212) sont posés à des x différents (en escalier), le mot « Zone 1 » est à gauche de la paire Largeur/Longueur ; les champs Rotation ne sont pas alignés sur la colonne de gauche.
- Captures : R94/j4_pan_light.png, R94/j4_pan_dark.png (relues). Non vu : côte à côte avec `Panneaux.dc.html`.
- VERDICT : vu (étiquettes au-dessus, sélecteur contenu, clair et sombre) ; alignement irrégulier noté.

## ACAL1620 — ombrage non renseigné dit tel (info-bulle d'un module)
- Geste : Expert > Toit > « Carte d'accès solaire », attente 12 s, survol de 4 points sur les modules (500/540/580,566 ; 520,560).
- Lu : le panneau dit « Accès solaire : non renseigné — aucune obstruction n'a été saisie et l'horizon lointain n'est pas modélisé… » et « Ombrage par module : non renseigné — aucune obstruction n'a été saisie… » (le 104 n'a pas d'obstacle, donc le texte est exact pour ce cas). Aucune info-bulle de module trouvée dans le DOM au survol (4 essais, aucun élément tooltip visible) ; capture R94/j7_survol.png (relue : modules clairs, pas de bulle).
- NON JOUÉ sur le fond : la clause « obstacle de 3 m » exige un calepinage à obstacle (id 1936 absent de la pile) ; l'info-bulle d'un module n'a pas été obtenue.

## ACAL1907 — carte : pile de zoom, panneau opaque Résultats, « Localiser » 44 px, pas de barre sombre
- Lu (1440 × 900, clair) : Guidé : pile de zoom x=963 y=157, 44 × 44 chacun, sous le bandeau brouillon (qui finit à y≈140) ; rien de coupé. Expert > Résultats : panneau plein couvrant la carte, rien de la barre d'adresse/« Localiser » visible (R94/j7_expert_resultats.png). « Localiser » (Expert > Toit) : 99 × 44 px (x=909, y=248), pas d'aplat étiré. Aucune barre sombre au-dessus du bandeau sur les captures j1_arrivee, j2_toit_16s, j7_expert_resultats.
- Non vu : bandeau GPS / C&I (calepinages 1974, 1997 absents), 2043 absent, calepinage neuf.
- VERDICT : vu partiellement sur le 104 (3 points sur 4 mesurés ; pile de zoom avec bandeau GPS/C&I non jouée).

## ACAL1286 — spec de l'étape Toit
- NON JOUÉ : lancer le spec Playwright demande la création d'un lead par l'API et `docker` (interdit) ; la clause « 33 contrôles » est mesurée sous ACAL1293 (38).

## ACAL1966 — toit sans module : cause (retrait de rive)
- NON JOUÉ : demande un toit de 3 × 1,5 m avec trois retraits de 0,8 m ; saisir ces valeurs sur le 104 fait passer l'en-tête à « non enregistré » et peut déclencher l'enregistrement d'un brouillon serveur (écriture) ; un calepinage neuf est une création. Aucun calepinage de la pile à toit de ce gabarit n'a été cherché.

## ACAL1907 (rappel plan) / 1945 : en-tête « Modifications non enregistrées »
- Geste exact tenté : aller-retour Toit > Panneaux > Toit, 3 s et 16 s : en-tête reste « Enregistré le 04/12 à 22:01 » (voir 1945). Le geste qui le fait passer à « non enregistré » n'a pas été reproduit sur le 104.

## Autres observations (sans verdict)
- Bandeau « BROUILLON D'UN AUTRE POSTE (22:59) » présent à chaque ouverture du 104, 3 contrôles supplémentaires, texte coupé (« …par votre compte d… ») à 1440 px.
- Ouverture du 104 : arrive sur l'étape 3 (Électrique) et non sur Toit.
- Expert > Toit : le bloc Adresse / Date de la photo / Source (≈ 230 px de haut) recouvre le haut de la carte.
- Console : 2 réponses 403 « Failed to load resource » à chaque ouverture (URL non identifiée).
