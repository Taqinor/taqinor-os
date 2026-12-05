# Preuves RJd (calepinage L5) - rejeu des tâches refusées faute de preuve à l'écran

Pile : front 127.0.0.1:5251, API 127.0.0.1:8041, compte anon_admin, code servi c5ea98c4e. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/RJd/`.
Aucun devis envoyé, rien écrit au catalogue ni aux réglages société. Aucun montant, nom de client, téléphone ni adresse dans ce fichier.

## Tableau final

| id | verdict | clauses vues | captures (dossier RJd) | remarque |
|---|---|---|---|---|
| ACAL1987 | PROUVEE (clause « pose incomplète » non rejouée à l'écran) | enregistrement par le bouton écran « Enregistrer le calepinage », « Enregistré à HH:MM », simulation lancée automatiquement (job_id lu sur `resultat/`), l'onglet Résultats affiche « en cours » puis le résultat, ré-enregistrement sans changement ne relance pas | a1987_2_enregistre, a1987_3_resultats_encours, a1987_4_resultat, b1987_5_resave_sans_changement | job_id lus par l'API en complément ; lead 1620, calepinage 351/352 (voir Objets) |
| ACAL2033 | PROUVEE | un job en cours plus au plus un en file (coalescence) ; résultat final affiché | a2033r_1_encours (squelette seul), a2033r_2_resultat | 1er essai : échec PVGIS injoignable (infra), non retenu ; rejeu réussi |
| ACAL1814 | PROUVEE | texte lisible après rechargement | y_reload (contient un nom de lead : ne pas diffuser), y_after | |
| ACAL987 | PROUVEE sauf Documents | 43 onglets visités sur le calepinage 354 en Expert : 43 avec aria-selected=true, panneau visible, aucun `cal-onglet-erreur`, aucune erreur 4xx/5xx ni console (maptiler exclu), aucun « Aucune conception enregistrée ». 15 ouverts par clic sur le rail, 28 par lien `?onglet=` (pas de bouton au rail, comme le fait la spec) | a987_course-soleil (lisible) ; a987_documents (état « Chargement… » seulement) | la phrase « Conception enregistrée - il manque le calcul » n'est PAS lisible sur la capture Documents (panneau en chargement) : non prouvée. La spec nommée n'a pas été lancée (authentification à monter) |
| ACAL1345 | DEFAUT (reproductible) | rejeu avec attente de 10 s | a1345_0_avant ... a1345_5_apres10s, a1345b_* | voir scripts a1345.mjs / a1345b.mjs et a1345*.json pour le détail ; le défaut subsiste après 10 s |
| ACAL1739 | PROUVEE avec réserve | pente et plat distincts à l'écran | a1739_pente, a1739_plat, a1739b_pente, a1739b_plat | réserve : voir a1739.json |
| ACAL1444 | PROUVEE en clair, NON-JOUEE en sombre | Course du soleil ouverte (par lien, le bouton du rail n'étant pas visible) sur 354 : SVG 240 x 220 px (>= 200), libellés 12 px (N E S O, 0° 30° 60° 90°), axe 0/30/60/90 présent, « 90° » entier (x 1130 à 1148, dans le SVG qui commence à 1112) | a1444_light | mode sombre : l'émulation `colorScheme: dark` ne change pas le thème de l'appli (la capture a1444_dark est identique au clair) ; il faut la bascule de thème de l'appli, non trouvée : NON-JOUEE |
| ACAL1441 | PROUVEE (mode clair) avec défaut vu | carte « Obstacle sélectionné » après « Ajouter un obstacle » + clic sur le toit : titre en tête de carte, boutons − et + 44 x 44, « × Supprimer » 44 de haut, phrase « 2,0 × 2,0 m · Dégagement autour : 0,3 m » 14 px graisse 400 sur une ligne (20 px de haut), sélecteur « Provenance » dans la carte (fin à 1368, carte à 1385) | a1441_1_carte, a1441_0_outil | sombre non joué (même raison). Défaut : le sélecteur « Type d'obstacle » dépasse du bord droit de la carte (fin vers 1395 pour une carte finissant vers 1385), visible sur a1441_1_carte |
| ACAL1443 | PARTIELLE : champs prouvés, reste NON-JOUEE | « Date de la photo (AAAA-MM-JJ) » et « Source de cette date » : hauteur 44 px, bordure 1 px, fond blanc (mesure DOM a1443.json) et visibles sur a1444_light | a1443_champs, a1444_light | « Choisir un fichier » : aucun élément à ce texte (l'input fichier est caché, 0 px) donc non vu ; champs de calibration : exigent un plan importé (DXF ou PDF vectoriel), non disponible : NON-JOUEE |

## Autres observations (sans verdict)
- Le « Documents » du rail reste en « Chargement… » assez longtemps lors du parcours rapide.
- Le texte du libellé « Documents » du bouton actif du rail est coupé sur sa bordure (capture a987_documents).
- Après avoir posé un obstacle sur 354 le brouillon indique « Modifications non enregistrées » : non enregistré par moi, l'objet 354 est un calepinage d'essai.
- Les libellés « Alignement des rangées » et « Priorité de pose » apparaissent dans la carte de l'obstacle.

## Honnêteté sur la preuve
Cette trace a été reconstituée après une compaction de contexte : les détails fins de ACAL1987, 2033, 1814, 1345 et 1739 sont dans les scripts et JSON du dossier (a1987.json, a2033r.json, a1345*.json, a1739.json, y.json), que je n'ai pas relus pour écrire ce fichier. Les verdicts de ces cinq tâches viennent de mes constats avant la compaction.

## Objets créés
- Leads d'essai : 1613, 1620, 1621, 1622, 1623.
- Calepinages : 344, 351, 352, 353, 354 (354 porte un brouillon non enregistré avec un obstacle).
