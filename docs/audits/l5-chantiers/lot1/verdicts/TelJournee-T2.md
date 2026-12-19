ecran: TelJournee (« Ma journée », téléphone) — TOUR 2, relecteur neuf
maquette: docs/audits/l5-chantiers/maquettes/TelJournee.dc.html (+ captures/TelJournee.png)
taille: 390 × 844, tactile mobile (hasTouch, isMobile), fuseau Africa/Casablanca, géolocalisation accordée
profil: technicien — URL /ma-journee
sha: 6161091d8d (branche integ-l5ch ; tour 1 à e159a4d18e)
verdict: ÉLOIGNÉ
instrument: réponses SIMULÉES de capturer.mjs (routeur /api/*), PAS de serveur réel ; 0 erreur console (outil et parcours).
  NB : 08:12+01:00 s'affiche 07:12 (Chromium donne décalage 0 à Casablanca en décembre) — artefact, non compté.
preuves (scratchpad/t2-5273/) : J01-ouverture, J02-pleine, J03-en-bas, J-G1-photos … J-G9-appeler, J-G4-manque,
  M-manque-annule, M-manque-retour-arriere, C-deplie-1..4, TelJournee-paire-technicien.png ; mesures j1.json, j4.json

## Contre-vérification des écarts FORME du tour 1
| n° T1 | verdict | preuve |
|---|---|---|
| 1 seconde page empilée | partiel | repliée derrière « Carte et liste du jour » (J02), mais dépliée elle montre toujours un 2e titre « Ma journée 19 décembre 2026 », la visite guidée « 1/3 », « À faire aujourd'hui / Tous modules », « Photo rapide », « Mes positions du jour » (C-deplie-1..4) |
| 2 cadre / chrome | partiel | barre du bas réduite à 3 entrées, mais « Apps / Ma journée / Interventions » au lieu de « Ma journée / Mes chantiers / Plus » ; barre du haut (menu, logo, copilote, cloche, FR, avatar) toujours là (J01) |
| 3 « Photos du jour » | ok | mène à /ma-journee/sur-le-toit/31 (J-G1-photos) |
| 4 « Il me manque du matériel » | partiel | ne tombe plus sur « Tout est chargé », mais QUITTE l'écran : voir nouvel écart A |
| 5 bouton « Fin de journée » en trop | non-fait | toujours présent sous « Il me manque » (J03), seul accès à Fin de journée |
| 6 ligne GPS à 11 px | non-fait | « Suivi actif · Pourquoi ? » mesurée à 11 px (j1.json textesSous13) |
| 7 pluriel « Ensuite » | non-fait | « 60 Panneau 550 Wc, 4 Rail de fixation » (J03) |
| 8 « Appeler le client » | non-fait | libellé « Appeler » (J01) |
| 9 3e ligne mangée par le doré | non-fait | le doré flottant (645-701) couvre la ligne « Numéros de série » (J01) ; « Ensuite », « Il me manque », « Fin de journée » sous le pli |

## Nouveaux écarts
| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| A | « Il me manque du matériel » (geste) | signaler un manque sur place | part sur /chantiers/demandes-achat?chantier=12&intervention=31, fenêtre « Nouvelle demande d'achat » de bureau : colonne « Prix es[timé] » et mention « Le prix estimé est indicatif (interne) » montrées à un technicien ; « Chantier » vide malgré chantier=12 ; « Besoin le » en mm/dd/yyyy (J-G4-manque ; texte « indicatif (interne) » relevé dans j1.json). Après « Annuler » : page bureau « Demandes d'achat », 2 boutons dorés « Nouvelle demande », barre du bas revenue à 5 entrées, titre « Chanti… » tronqué (M-manque-annule) ; seul le retour navigateur ramène à Ma journée | FORME | S2 |
| B | « Numéros de série » (geste) | — | reste sur l'écran (feuille du bas) mais champs à 40 px, « Fermer » 24 px de large, champ fichier natif en anglais « Choose File / No file chosen » (J-G3-series) | FORME | S3 |
| C | sous le doré flottant | fond continu | bande beige opaque et vide 701-784 entre le doré et la barre du bas (J01) | FORME | S3 |
| D | « Carte et liste du jour » dépliée | — | « Aucun arrêt géolocalisé — la carte s'affichera dès qu'un chantier portera ses coordonnées GPS. » alors que l'arrêt porte site_lat/site_lng et qu'« Itinéraire » les utilise (33.6861,-7.3833) — contradiction (C-deplie-1..4, texte relevé dans j4.json) | FORME | S3 |
| E | barre du haut | rien | « ERP Solaire » 9,6 px, FR 11,2 px ; « Accueil — ERP » cible 30×44 (cap-TelJournee.txt) | FORME | S3 |

## Mesures DOM (j1.json, outil)
défilement dans MAIN.layout-content (731 visibles / 1143) ; largeur 390, aucun débordement ; 1 doré (« Continuer le chantier », 56 px) ;
textes < 13 px : 9,6 / 10,88 / 11 / 11,2 (barre du haut, ligne GPS) ; aucune clé brute, aucun login, aucun montant/DH/MAD/marge sur l'écran.

## 3 gestes
1. « Continuer le chantier » → /ma-journee/sur-le-toit/31 : reste dans l'enchaînement, OK (T01-depuis-continuer).
2. « Il me manque du matériel » → quitte vers la page bureau des achats avec prix (écart A).
3. « Fin de journée » → /ma-journee/fin-de-journee/31 : OK (J-G6-fin). « Itinéraire » ouvre Maps (nouvel onglet), « Appeler » tel:+212523000000.

## Ce qui empêcherait FIDÈLE
Le cadre : barre d'application en haut et barre du bas qui n'est pas celle de la maquette, alors que les deux autres écrans
téléphone sont plein écran ; le pli « Carte et liste du jour » qui garde une seconde page ; « Il me manque » qui éjecte vers
une page bureau montrant des prix ; le doré flottant qui couvre la 3e ligne.

## À vérifier (non prouvé ici)
« Tout est envoyé » / « Samedi 19 » vs « Demain samedi 19 », jour n sur m, « Voir la liste » absent : DONNÉE de la simulation.
