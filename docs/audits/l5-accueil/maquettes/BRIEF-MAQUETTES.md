# Brief des maquettes — accueil et boîte d'approbations (L5, 01/01/2027)

Ces maquettes sont des PROPOSITIONS à montrer au fondateur avec les décisions H1 à H10 (`../decisions-a-poser.md`).
Rien n'est décidé. Chaque fichier porte en pied, en petit : « Proposition — attend H… » avec les numéros dont il dépend.

À lire avant de dessiner (dans cet ordre, rien d'autre) : ce brief ; `../SYNTHESE.md` § 4 (exigences E1-E7, A1-A10, B1) ;
`docs/ui-redesign/tokens.md` § 1 à 3 ; pour l'écran d'aujourd'hui, `frontend/src/pages/home/HomeMenu.jsx` (l'accueil
est un écran nuit, grille de tuiles) ou `frontend/src/pages/approbations/ApprobationsPage.jsx`.

## Format
- Un fichier HTML autonome par vue, dans ce dossier : tout le style en ligne ou dans UN `<style>` du fichier, aucun
  script, aucune ressource distante (pas de police ni d'image du réseau), pas d'émoji. Icônes : petits SVG en ligne.
- Première ligne : `<!-- titre | largeur | hauteur -->`. Bureau 1440 × 900, téléphone 390 × 844. La vue tient dans ce
  cadre (`body` de cette taille exacte, `overflow: hidden` ; ce qui dépasse dans la vraie page se coupe net en bas).
- Polices : pile système (`"Inter", "Segoe UI", system-ui, sans-serif`) ; les chiffres en `font-variant-numeric: tabular-nums`.
- Couleurs de la maison seulement : nuit `#070b1d` `#0b1226` `#101a3c` ; encre `#0c1335` `#3f4a6e` `#5a6488` ;
  azur `#dde5f8` `#b9c8f0` `#2342b5` `#1c3494` ; lune `#d6dbe9` `#adb5cd` `#8d96b4` ; laiton `#f3cc66` `#e8b54a`
  `#d39a2c` ; papier `#f5f4f0`, blanc ; alerte : rouge `#c0392b` (sur clair) / `#ff8a7a` (sur nuit), toujours avec un mot.
- Vrais `<button>`, `<a href="#">`, `<input aria-label>`. Français simple, pas de jargon, pas de tiret long dans une phrase.

## Règles mesurables (B1, A10, E5 : elles seront comptées)
1. Trois tailles de texte AU PLUS par écran (par exemple 13, 15, 22 px ; au téléphone rien sous 13 px, au bureau rien sous 12 px).
2. Tout espacement (marge, marge intérieure, écart) est un multiple de 4 px.
3. UN SEUL élément laiton plein par écran : l'action qui fait avancer. Le reste : contours, gris, bleu nuit.
4. Deux niveaux de profondeur au plus (fond, carte). Pas d'ombres empilées, pas de dégradés décoratifs.
5. Cibles : 40 px et plus au bureau ; au téléphone 48 px, et « Approuver » / « Refuser » 48 px de haut au moins.
6. Un signal n'est jamais porté par la couleur seule : « En retard » s'écrit. Un nombre dit ce qu'il compte (« 3 à approuver »).
7. Aucun geste de glissement obligatoire ; rien qui défile tout seul ; pas de bannières empilées.
8. Contraste : 4,5:1 pour le texte, 3:1 pour les contrôles (vérifier les gris sur nuit : `#8d96b4` est le plus sombre permis pour du texte sur `#070b1d`).

## Ce que montrent les vues

### Accueil (E1, E2, E4, E5, E6, E7)
Écran nuit. En tête : salutation courte et date. Puis la bande **« À traiter »** : une ligne par famille qui attend LA
PERSONNE, l'en retard d'abord, chacune avec son nombre entier, ce qu'il compte, un détail d'une ligne, et un toucher
qui ouvre la liste déjà filtrée. Aucune ligne pour une famille vide. Dessous : la grille d'applications d'aujourd'hui
(mêmes noms en capitales, tuiles carrées à icône), plus discrète, SANS chiffre décimal ni montant ; une tuile porte
au plus un petit nombre entier repris de la bande. La recherche et les favoris existants restent.
Au téléphone : la bande entière (4 lignes au plus) visible sans défiler, la grille dessous en 3 colonnes, coupée par le bas.

- `Accueil-Directeur.html` + `Accueil-Directeur-telephone.html` — Reda, 20 tuiles. Bande : « 6 à approuver, dont 2 en
  retard » (action laiton : « Décider ») ; « 4 relances en retard dans l'équipe » ; « 3 visites aujourd'hui » ;
  « 2 tâches pour aujourd'hui ».
- `Accueil-Commerciale.html` + `Accueil-Commerciale-telephone.html` — Salma, 12 tuiles (stock, SAV, CRM, visites,
  ventes, chantiers, calepinage, IA, tiers, analyse, tableau de bord, documents). Bande, seulement SES éléments :
  « 5 relances en retard » (action laiton : « Commencer », avec le premier nom : « Mme Bennani, devis envoyé il y a 6 jours ») ;
  « 3 relances aujourd'hui » ; « 1 visite aujourd'hui, 15:00, Villa Idrissi ». Aucun chiffre de société.
- `Accueil-Technicien.html` + `Accueil-Technicien-telephone.html` — Youssef, 12 tuiles. Bande : « 2 visites
  aujourd'hui » (action laiton : « Voir ma journée » ; 09:30 Villa Idrissi, Mohammedia ; 14:00 Riad Fassi) ;
  « 1 demande d'achat refusée, à revoir ».
- `Accueil-vide-telephone.html` — l'état vide : « Rien ne vous attend. » et une seule suite (« Ouvrir le calendrier »),
  la grille dessous.

Noms des 20 tuiles (ordre) : STOCK, SAV, CRM, VISITES, VENTES, CHANTIERS, CALEPINAGE, PORTAIL, PUBLICITÉ, TÂCHES, IA,
TIERS, ANALYSE, TABLEAU DE BORD, DOCUMENTS, PARAMÈTRES, ENTITÉS, ADMINISTRATION, DONNÉES, PRISE EN MAIN.

### Boîte d'approbations (A1 à A10)
Thème clair (fond papier, cartes blanches). Une seule file (les demandes libres y sont). En retard d'abord. Chaque
ligne : ce qui est demandé (objet réel, pas le nom d'une étape), par qui, depuis quand en jours ouvrés, le montant si la
personne a le droit de le voir, la source en petit. Boutons seulement sur ce que la personne peut décider.
Onglets : « À décider (6) », « Mes demandes (2) », « Délégations ».

- `Approbations.html` (1440 × 900) — Reda. File à gauche (6 lignes), fiche de la demande ouverte à droite SUR PLACE
  (ligne 1 choisie) : ce qui est demandé, par qui, montant, pièces jointes, historique court, et « Approuver » (laiton)
  / « Refuser » (contour) au même endroit. En bas de l'écran, la trace d'une décision juste prise :
  « Réquisition RQ-0142 approuvée · Annuler » (défaire pendant quelques secondes, H8). Cases à cocher du lot gardées,
  discrètes (A8 : on garde, on n'étend pas).
- `Approbations-telephone.html` (390 × 844) — la file en cartes : une carte = objet, demandeur, ancienneté, montant,
  et les deux boutons 48 px côte à côte. Pas de lot au téléphone. La trace « approuvée · Annuler » en bas.
- `Approbations-fiche-telephone.html` (390 × 844) — la fiche d'une demande ouverte en panneau montant sur la file
  (on voit la file derrière) : détail, pièce jointe, « Approuver » / « Refuser » fixes en bas.
- `Approbations-refus-telephone.html` (390 × 844) — le refus : motif obligatoire, une zone de texte, « Refuser » inactif
  tant que le motif est vide.

Données (inventées, les mêmes partout ; jour : lundi 4 janvier 2027, 08:40) :
| # | Ce qui est demandé | Par | Depuis | Montant | Source | État |
|---|---|---|---|---|---|---|
| 1 | Achat : 10 coffrets AC 63 A pour Riad Fassi (RQ-0143) | Omar, magasinier | 5 jours ouvrés | 8 400 DH | Achats | En retard |
| 2 | Remise de 12 % sur le devis DV-2701-018, Villa Bennani | Salma, commerciale | 4 jours ouvrés | 11 280 DH de remise | Ventes | En retard |
| 3 | Document « Contrat de maintenance, Hôtel Al Kasbah » à valider | Meryem | 2 jours ouvrés | — | Documents | |
| 4 | Achat : 500 m de câble solaire 6 mm² (RQ-0144) | Omar, magasinier | 1 jour ouvré | 6 500 DH | Achats | |
| 5 | Demande libre : avance de 2 000 DH pour le déplacement à Fès | Youssef, technicien | aujourd'hui | 2 000 DH | Demande libre | |
| 6 | Clôture du chantier Villa Idrissi, étape « Contrôle final » | Karim, chef d'équipe | aujourd'hui | — | Chantiers | |
« Mes demandes » de Reda : 2 (non dessinées en détail).

## Vérification et livraison
- Écrire aussi `capturer.cjs` SI il n'existe pas déjà (un seul des agents le crée : celui de l'accueil) : Playwright
  (`require('playwright')`, `chromium.launch()` sans option), lit la première ligne de chaque `.html` du dossier pour la
  taille, enregistre `captures/<Nom>.png` (deviceScaleFactor 2), et imprime par fichier : le nombre de tailles de texte
  distinctes réellement rendues, les espacements non multiples de 4, les cibles (`button`, `a`) sous la taille
  minimale, et si un élément dépasse du cadre en largeur.
- REGARDER chaque capture (outil Read sur le PNG) et corriger jusqu'à : 3 tailles au plus, 0 espacement hors grille,
  0 cible trop petite, 0 débordement en largeur, un seul laiton plein.
- Écrire UNIQUEMENT dans `docs/audits/l5-accueil/maquettes/`. Aucune commande git. Ne rien installer.
- Message final : 10 lignes au plus, avec la sortie de `capturer.cjs` pour ses fichiers.

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if
something is not yet verified, say so explicitly. If tests fail, say so with the output. »

---

# Tour 2 — corrections après le verdict (`VERDICT-EXIGENCES.md`) ; ce qui suit l'emporte sur ce qui précède

À lire : `VERDICT-EXIGENCES.md` en entier (ta part de la liste « À changer »), et tes fichiers existants. Même langage, mêmes règles mesurables.

## Données corrigées (les mêmes partout)
- Relances en retard : Salma 5, le reste de l'équipe 2, donc **« 7 relances en retard dans l'équipe »** chez Reda.
- Visites du jour de l'équipe : Youssef 09:30 Villa Idrissi et 14:00 Riad Fassi, Salma 15:00 Villa Idrissi : **« 3 visites de l'équipe aujourd'hui »**.
- « En retard » = **3 jours ouvrés ou plus d'attente** (réglage par défaut). Écrire « En retard · attend depuis 5 jours ouvrés » ;
  sans retard : « attend depuis 2 jours ouvrés », sans couleur ; le jour même : « demandé aujourd'hui ».
- Tuiles de Youssef (12, cet ordre) : STOCK, SAV, CRM, VISITES, VENTES, CHANTIERS, CALEPINAGE, IA, TIERS, ANALYSE, TABLEAU DE BORD, DOCUMENTS.

## Boutons
- « Approuver » laiton : fond `#e8b54a`, bord `#8f6a0e`. Autres « Approuver » d'une même file : fond blanc, bord `#2342b5`, texte `#1c3494`.
- Sous une tuile : le nombre ET ce qu'il compte (« 7 relances »), ou rien. « Refusée » s'écrit sans rouge.

## Vues de l'accueil à corriger ou ajouter
1. Technicien (2) : action laiton « En route · Villa Idrissi, 09:30 » ; « Voir ma journée » en second ; les 12 vraies tuiles.
2. `Accueil-Technicien-en-cours-telephone.html` : une visite commencée, « Reprendre la visite · Villa Idrissi ».
3. Directeur et Commerciale (4) : les chiffres ci-dessus. Tous : sections « Favoris », « Récents », « Applications » comme aujourd'hui
   (`frontend/src/lib/apps/appSearch.js::grouperApps`, lecture seule) ; au téléphone la bande passe toujours d'abord.
4. `Accueil-non-charge-telephone.html` (Reda) : une famille en panne dit « Visites : non chargé » + « Réessayer », les autres et la grille restent ;
   5 familles attendent, donc 4 lignes + « Voir tout (5) ».

## Vues de la boîte à corriger ou ajouter
5. Les quatre existantes : texte de l'attente, la définition du retard une fois par écran, bords des boutons, une zone « Alertes »
   dans la fiche (« Aucune alerte »), H11 au pied du refus. La décision juste prise se voit À LA PLACE de sa ligne :
   « Approuvé · Annuler · encore 8 s » (durée d'exemple, à essayer), plus de bandeau en bas.
6. `Approbations-confirmer-telephone.html` : ce qui ne se défait pas (approuver la remise de 11 280 DH de Salma : le devis part au client) :
   la fenêtre nomme l'effet, le montant, la personne, et son aspect diffère d'une simple fiche ; la fiche de remise montre le total avant et après
   (94 000 DH, puis 82 720 DH).
7. `Approbations-lot.html` (bureau) : 3 lignes cochées, « 3 choisies », confirmation du lot qui dit combien, le total et les personnes, ET le résultat
   par ligne après coup (2 approuvées, 1 refusée par le serveur avec sa raison, gardée cochée) : deux états côte à côte ou en deux zones claires.
8. `Approbations-mes-demandes-telephone.html`, vue par Youssef (il ne décide rien : pas d'onglet « À décider ») : ses demandes de toutes sources, l'état en
   mots, « attend la décision de Reda », une refusée avec son motif, une « complément demandé ».
9. `Approbations-fiche-libre-telephone.html` : l'avance de 2 000 DH de Youssef, avec « Demander un complément » en plus d'Approuver et Refuser.
10. `Approbations-decidees.html` (bureau) : l'onglet des décisions déjà prises ; une qu'on peut encore « Retirer », une qu'on ne peut plus, avec la raison.
11. `Approbations-delegations.html` (bureau) : mon suppléant, du, au (obligatoire), et une décision prise « au nom de Reda » par Karim.
12. `Approbations-vide-telephone.html` : rien à décider ; et, au-dessous dans la même vue, l'état « non chargé » avec « Réessayer », nettement différent.

---

# Tour 3 — une vue pour chaque question restée sans image (ce qui suit l'emporte)

Lis `VERDICT-TOUR-2.md` § 5 et `../decisions-a-poser.md`. Mêmes données, même langage, mêmes mesures. Ne modifie aucune vue existante.
1. `Approbations-suppleant-telephone.html` (H5), vue de Karim pendant la période : un bandeau « Vous remplacez Reda du mardi 12 au vendredi 15 janvier »,
   deux lignes reçues marquées « au nom de Reda », une ligne à lui ; date de la vue : mercredi 13 janvier 2027.
2. `Accueil-tuile-approbations-telephone.html` (H9), vue de Youssef (technicien) : la tuile « APPROBATIONS » à la place de « ANALYSE », avec « 1 complément ».
   La bande « À traiter » reste. Le reste identique à `Accueil-Technicien-telephone.html`.
3. `Approbations-refus-automatisation-telephone.html` (H11) : deux états l'un sous l'autre : ce que lit le demandeur aujourd'hui (« Refusée », sans motif) et
   ce qu'il lirait (« Refusée par Reda : … » avec le motif). Exemple : règle « Relancer un devis sans réponse », demandée par Salma.
4. `Approbations-passe-outre-telephone.html` (H7) : Reda ouvre SA propre demande d'achat ; aujourd'hui refusée (« Vous ne pouvez pas décider votre propre
   demande ») ; proposé : « Approuver en passe-outre du directeur », motif obligatoire, « cette décision sera notée au journal ».
5. `Approbations-fiche-remise-telephone.html` (H10) : la remise de la Villa Bennani (DV-2612-057) avec total avant et après, message de Salma, pièce (le devis),
   alerte réelle possible (« Remise au-dessus du seuil de 10 % » est un exemple, le dire au pied), historique.
6. `Accueil-choix-arrivee.html` (bureau, H1 option b) : le réglage « Écran d'ouverture » : Mes applications, Approbations, Mes visites, Mes relances ;
   seuls des écrans permis au compte y figurent.
