ecran: TelJournee (« Ma journée », téléphone)
maquette: docs/audits/l5-chantiers/maquettes/TelJournee.dc.html (+ captures/TelJournee.png)
taille: 390 × 844, tactile mobile (hasTouch, isMobile), fuseau Africa/Casablanca
profil: technicien (hamza.idrissi) — URL /ma-journee
sha: e159a4d18e (branche integ-l5ch ; rien de rendu n'a changé depuis b168d8f032, seul un test de jetons)
verdict: ÉLOIGNÉ
instrument: réponses SIMULÉES de capturer.mjs (contrat ma_tournee_journee), PAS de serveur réel. Sortie outil : 0 erreur console.
  Le relecteur a dû corriger 4 formes simulées pour ses gestes (31/serials, memos, reserves, tool-return servis en objet paginé
  alors que le serveur rend une liste → plantage « rows.map » du panneau) et simuler 31/lien-rapport : défaut de l'OUTIL, pas du produit.
preuves: preuve/TelJournee-paire-technicien.png, rel-J-01-ouverture.png, rel-J-03-en-bas.png, rel-G1-photos-du-jour.png,
  rel-G2a-avant.png, rel-G2b-manque.png, rel-G3-continuer.png, rel-G4a-bouton-fin.png ; scripts et mesures : scratchpad/rev/j1.json, j2.json

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| 1 | sous « Continuer le chantier » (défilement) | l'écran s'arrête au bouton doré et aux onglets | une SECONDE page empilée : titre « Ma journée 19 décembre 2026 » + boutons soleil/actualiser, visite guidée « Voici vos interventions du jour. 1/3 », bloc « À faire aujourd'hui / Rien d'urgent aujourd'hui », « Aucun arrêt géolocalisé… », « Photo rapide », « Mes positions du jour » (cible de 18 px) — deux titres « Ma journée » sur le même écran | FORME | S1 |
| 2 | cadre | plein écran ; onglets du bas « Ma journée / Mes chantiers / Plus » (3) | barre d'application en haut (menu, « CHANTIERS / Ma jou… » tronqué, copilote, cloche, FR, avatar) + barre du bas à 5 entrées « Apps / Ma journée / Interventions / Planification / Aujourd'hui » à 9,9 px ; contenu dans un cadre à liseré sombre (contour du `main` focalisé, outline auto 1 px) | FORME | S2 |
| 3 | « Photos du jour » (geste) | mène aux photos du chantier en cours | ouvre l'ANCIEN tiroir d'intervention (statut, « Compte-rendu PDF », 7+ onglets Prépa/Trajet/…/« N° sé » coupé, boutons « Photo / Rafale / Ca… » coupés à droite), pas « Sur le toit » ; le tiroir se rouvre seul après rechargement | FORME | S2 |
| 4 | « Il me manque du matériel » (geste) | signaler un manque | ouvre l'ancien tiroir sur l'onglet Prépa : « Aucun matériel à préparer », bouton doré « Confirmer « Tout est chargé » » — l'inverse de ce que le bouton promet | FORME | S2 |
| 5 | entre « Il me manque » et le bouton doré | rien | bouton EN TROP « Fin de journée » (48 px) — seul accès à l'écran Fin de journée | FORME (utile, mais absent de la maquette) | S3 |
| 6 | sous l'en-tête | rien | ligne « Suivi interrompu — autorisez la géolocalisation · Pourquoi ? » à 11 px (cible 44 px) | FORME (taille) ; présence due au navigateur sans permission GPS | S3 |
| 7 | « Ensuite » | « 60 panneaux, 4 rails », « Départ du dépôt à 07:30 », lien « Voir la liste » | « 60 Panneau 550 Wc, 4 Rail de fixation » (pas de pluriel), pas d'heure de départ, pas de « Voir la liste » | FORME (pluriel) + DONNÉE (heure, liste) | S3 |
| 8 | carte « Maintenant » | « pose, jour 2 sur 4 » ; « Check-list du jour 6 / 11 » ; « Appeler le client » | « Pose » ; « Check-list du chantier 11 / 11 » ; « Appeler » | DONNÉE (jour n sur m non servi) + FORME (libellé) | S3 |
| 9 | « À faire sur ce chantier » | 3 lignes visibles sans défiler, puis « Ensuite » | la 3e ligne est mangée par le bouton doré flottant ; « Ensuite » et « Il me manque » demandent un défilement | FORME (chrome de l'appli + ligne GPS) | S3 |
| 10 | en-tête | « 3 à envoyer » ; « Vendredi 18 décembre » | « Tout est envoyé » ; « Samedi 19 décembre » mais « Ensuite : Demain samedi 19 » (date du contrat figée au 18) | DONNÉE (simulation) | S4 |

Mesures DOM (écran ouvert, haut de page) :
- boutons dorés visibles : 1 (« Continuer le chantier », 56 px) — conforme.
- cibles < 48 px dans le contenu : « Pourquoi ? » 44 px ; plus bas « Mes positions du jour » 18 px, « Étape suivante » / « Fermer l'aide » 24 px de large.
- plus petit texte visible : 9,92 px (barre du bas), 11 px (ligne GPS du contenu), 11,2 / 11,5 px (barre du haut) — sous le seuil 13 px.
- barre du haut : icônes copilote / cloche / accueil à 30-33 px de large (< 48).
- aucune clé brute, aucun identifiant de connexion, aucun montant / DH / MAD / prix / marge. Pas de débordement horizontal (390 = 390).

Les 3 gestes :
1. « Photos du jour » → reste sur /ma-journee, ancien tiroir onglet Photos (rel-G1-photos-du-jour.png).
2. « Il me manque du matériel » → ancien tiroir onglet Prépa, « Confirmer « Tout est chargé » » (rel-G2b-manque.png).
3. « Continuer le chantier » → /ma-journee/sur-le-toit/31, l'écran « Sur le toit » s'ouvre (rel-G3-continuer.png) ; sa flèche « Retour à Ma journée » ramène bien à /ma-journee. ENCHAÎNEMENT OK.
   « Fin de journée » (bouton en trop, n°5) → l'écran « Fin de journée » s'ouvre sur /ma-journee. ENCHAÎNEMENT OK.

Ce qui empêcherait FIDÈLE :
- la seconde page empilée sous le bouton doré (n°1) et le chrome d'application au lieu du cadre plein écran à 3 onglets (n°2) ;
- « Photos du jour » et « Il me manque du matériel » qui ouvrent l'ancien tiroir au lieu du geste promis (n°3, n°4).
