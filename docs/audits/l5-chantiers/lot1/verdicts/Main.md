ecran: Main (« Aujourd'hui », /chantiers/aujourdhui)
maquette: docs/audits/l5-chantiers/maquettes/Main.dc.html + maquettes/captures/Main.png
taille: 1440 × 900
profil: directeur
sha: b168d8f032 (branche integ-l5ch)
verdict: PROCHE

Instrument : vite local port 5232 + capturer.mjs ; AUCUN serveur réel, toutes les routes /api/* sont simulées depuis les
contrats (`chantiers_aujourdhui` exemple). 0 erreur console sur l'écran. Preuves : preuve/Main-reel.png, Main-paire.png,
Main-rel5232-plein.png, Main-rel5232-bas.png (bas de l'écran après défilement), Main-rel5232-sonde-*.png (gestes).

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| 1 | cadre | écran plein 1440 : bandeau + rail + contenu de 1408 px, tout tient dans 900 px | barre latérale globale (240 px) + barre du haut (52 px) autour ; contenu 1136 px de large ; la zone défile (1008 px pour 848 visibles) : pied « Une ligne disparaît… », bandeau pluie et « Ouvrir le planning » sous la ligne de flottaison | FORME (coque globale gardée par ACHT1101) | S2 |
| 2 | bandeau | recherche « Client, ville, référence ou numéro de série » Ctrl K, « Tout est à jour · 08:41 », bouton navy « Nouveau chantier » | seulement « Chantiers  Vendredi 18 décembre » ; les trois éléments manquent | FORME | S2 |
| 3 | bouton or « Replanifier et prévenir » | geste de replanification de l'Hôtel Al Kasbah + prévenir le client | simple lien vers /planification (semaine générique, aucun dialogue, Al Kasbah absent de la grille servie, personne n'est prévenu) | FORME (geste) | S2 |
| 4 | colonnes | lignes sur 1-2 lignes, « 4, du plus urgent… » à côté du titre, statut « Sur site depuis 08:12 » à droite, Check-list/Photos/Numéros sur une ligne | noms coupés sur 2 lignes (« Hôtel Al Kasbah — / Marrakech »), sous-titre sous le titre, statut sur sa propre ligne, compteurs sur 2 lignes, étiquettes de la frise « Matériel / commandé », « En / cours » coupées | FORME (suite de 1) | S3 |
| 5 | « Commander les manques » | même geste que sur Matériel | ouvre « Nouvelle demande d'achat » (champ Chantier vide dans l'instrument), alors que le même libellé sur Matériel ouvre « Préparer la commande » (bons en brouillon) | FORME | S3 |
| 6 | barre du haut | aucun identifiant | « directeur » = identifiant de connexion affiché à la place du nom (Reda Benjelloun) | FORME (coque globale) | S3 |
| 7 | carte Équipe Karim | lien bleu « Voir le planning » à droite | lien noir souligné sous le texte | FORME | S4 |
| 8 | onglet du navigateur | « Chantiers — Aujourd'hui » | « TAQINOR — ERP Agentique » | FORME | S4 |

Mesures DOM (réel / maquette) : cibles visibles 18 / 18 ; cibles < 44 px : liens de nom de chantier 21-42 px et liens de
carte terrain 39 px (maquette : mêmes liens à 17-18 px) ; plus petit texte 12 px / 12 px ; boutons dorés 1 (« Replanifier
et prévenir ») / 1 ; clés brutes : aucune ; « DH » visible (À encaisser, servi au directeur : attendu) ; identifiant de
connexion visible : « directeur » ; débordement horizontal : aucun (1440 = 1440) ; débordement vertical : 1008 px > 848.

3 gestes :
1. Rail « Matériel » → /chantiers/materiel, l'écran Matériel s'ouvre (bon).
2. « Voir le planning » (Équipe Karim) → /planification (bon, mais rien n'y désigne Karim).
3. Action principale « Replanifier et prévenir » → atterrit sur /planification, aucun geste de replanification ni
   d'avis au client : le bouton ne fait pas ce qu'il dit. Autres : « Fixer la réception » / « Donner des nouvelles » /
   noms → fiche du chantier (la fiche plante dans l'instrument, `historique.map is not a function`, sur une réponse
   simulée `{count, results}` : à vérifier sur pile réelle, pas imputé à l'écran).

Ce qui empêcherait FIDÈLE : la coque globale qui resserre et fait défiler l'écran (1) ; le bandeau amputé de la
recherche, de l'état et de « Nouveau chantier » (2) ; le bouton or qui n'ouvre pas le geste promis (3).
