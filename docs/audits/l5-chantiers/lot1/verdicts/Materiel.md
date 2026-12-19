ecran: Materiel (/chantiers/materiel)
maquette: docs/audits/l5-chantiers/maquettes/Materiel.dc.html + maquettes/captures/Materiel.png
taille: 1440 × 900
profil: directeur (+ achats_commander, comme la maquette)
sha: b168d8f032 (branche integ-l5ch)
verdict: PROCHE

Instrument : vite local port 5232 + capturer.mjs ; AUCUN serveur réel, routes simulées depuis le contrat
`chantiers_materiel`. 0 erreur console sur l'écran. Preuves : preuve/Materiel-reel.png, Materiel-paire.png,
Materiel-rel5232-bas.png, Materiel-rel5232-geste1..4.png, Materiel-rel5232-sonde-*.png.

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| 1 | cadre | écran plein, tout tient dans 900 px | barre latérale globale 240 px + barre du haut ; contenu 1136 px ; la zone défile (1110 px pour 848) : « Usine Atlas Plast », pied « La liste… vient du devis signé », « À charger demain matin » et « Imprimer » sous la flottaison | FORME (coque globale, ACHT1101) | S2 |
| 2 | « Par chantier » | une ligne par chantier : date · texte · barre x/y · pastille · bouton, ~78 px de haut | barre, pastille et bouton tombent sur une 2e ligne sous le texte ; ~130 px par chantier ; la liste ne tient plus | FORME | S2 |
| 3 | ligne Riad Fassi | pastille « À commander » seule, sans bouton | bouton « Commander les manques » en plus (doublon du bouton or, libellé sur 2 lignes) | FORME (bloc en trop) | S3 |
| 4 | bandeau | recherche + Ctrl K, « Tout est à jour », « Nouveau chantier » navy | recherche et état présents ; « Nouveau chantier » et Ctrl K absents | FORME | S3 |
| 5 | recherche « Riad » | — | la liste se filtre (bien) mais le bouton or garde « (3 articles) » pour 2 articles listés, et le dialogue reprend Usine Atlas Plast | FORME | S3 |
| 6 | « Liste de chargement » (Villa Bennani) | liste de chargement du chantier | ouvre la fiche générale du chantier (/chantiers?id=101), aucune liste de chargement | FORME (geste) | S3 |
| 7 | « Fixer la date » (Villa Idrissi) | fixer la date de ce chantier | lien vers /planification générique, sans dialogue « Planifier la pose » | FORME (geste) | S3 |
| 8 | « À commander maintenant » | icône propre à chaque article (coffret, câble, crochet) | même icône « boîte » pour les trois | FORME | S4 |
| 9 | barre du haut / onglet | — | « directeur » (identifiant de connexion) ; onglet « TAQINOR — ERP Agentique » | FORME (coque globale) | S3 |

Mesures DOM (réel / maquette) : cibles visibles 19 / 19 ; cibles < 44 px : liens de nom de chantier 21 px (maquette
18 px) et champ de recherche 21 px (son cadre visible fait ~44 px) ; plus petit texte 12 / 12 px ; boutons dorés 1
(« Préparer la commande (3 articles) ») / 1 ; clés brutes : aucune ; montants / « DH » / « prix » / « marge » : aucun ;
identifiant de connexion visible : « directeur » ; débordement horizontal : aucun ; vertical : 1110 > 848 px.

3 gestes :
1. Filtrer : taper « Riad » → seule la ligne Riad Fassi reste, « À commander » ne garde que ses 2 articles (bien) ; le
   bouton or dit encore 3 articles (écart 5).
2. « Liste de chargement » → fiche du chantier 101, pas de liste de chargement (écart 6).
3. Action principale « Préparer la commande (3 articles) » → dialogue « Préparer la commande » : « Un bon de commande en
   brouillon par fournisseur. Vous relisez la commande avant tout envoi au fournisseur. », Riad Fassi : Coffret AC, Câble
   6 mm² ; Usine Atlas Plast : Crochets de toit ; Annuler / Créer les bons en brouillon. Aucun envoi sans clic (bien).
   « Imprimer la liste de chargement » : aucun effet visible en navigateur sans tête (à vérifier sur un vrai poste).

Ce qui empêcherait FIDÈLE : la coque globale qui resserre et fait défiler (1) ; la ligne de chantier cassée en deux
étages (2) ; le bouton « Commander les manques » ajouté sur Riad Fassi et les gestes « Liste de chargement » / « Fixer
la date » qui n'ouvrent pas ce qu'ils nomment (3, 6, 7).
