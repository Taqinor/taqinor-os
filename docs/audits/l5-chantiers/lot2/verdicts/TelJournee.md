# TelJournee — « Ma journée » (téléphone 390×844), relecteur neuf du lot 2

Pile `chl5` (assemblage 4380e184c), compte `rev_technicien`, Chromium 390×844 tactile, fr-FR, Africa/Casablanca.
Horloge du navigateur figée au lundi 21/12/2026 à 10:30 (jour D du semis). Sans elle, l'horloge réelle passait au 22/12 en cours de session et l'écran basculait sur « Prochaine intervention ».
Référence : `maquettes/TelJournee.dc.html` et sa capture.
Preuves : `lot2/preuve/TelJournee-reel.png` et `TelJournee-reel-entier.png`. Les captures des gestes sont dans le scratchpad du relecteur (J-*, G-*, H-*).

## Verdict : PROCHE (à la limite d'ÉLOIGNÉ)

À la première vue, l'écran suit l'ordre de la maquette :
- en-tête plein écran ;
- carte « Maintenant » ;
- « À faire sur ce chantier » (Photos, Check-list, Numéros de série) ;
- « Ensuite » ;
- « Il me manque du matériel » ;
- le doré « Continuer le chantier » ;
- la barre du bas « Ma journée / Mes chantiers / Plus ».

Les écarts sont nommés et localisés. Mais trois d'entre eux changent le poids d'un bloc :
- le bloc « Ensuite » est gonflé ;
- le pli « Carte et liste » contient encore une seconde page ;
- la carte n'a pas de ligne « Appeler ».

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | Une ligne « Suivi actif · Pourquoi ? » est ajoutée (13 px, y=72). La carte commence à y=102 au lieu de 72 et mesure 232 px de haut au lieu de 212. | sous l'en-tête |
| 2 | b/c | « Appeler le client » est absent : 0 bouton /Appeler/. Le serveur renvoie `contact_site_telephone` à null. La carte n'a qu'« Itinéraire » (322×48). | carte Maintenant |
| 3 | a (geste) | La ligne « Check-list 5 points restants » est un div sans rôle : curseur auto, pas de chevron. La toucher ne change pas l'URL (J-check). Dans la maquette, c'est une ligne cliquable. | À faire |
| 4 | a | « À charger demain matin » donne toute la nomenclature du chantier (« 216 panneaux mono 550W, 6 onduleurs réseau 10kW, 20 kits fixation toit… »). La colonne fait 179 px de large et 203 px de haut ; la maquette n'a qu'une ligne courte. « Voir la liste » mène à `/chantiers/materiel`, un écran de bureau. Avec l'horloge réelle, la même ligne disait « à renseigner », sans « Voir la liste » (`a_charger` null). | Ensuite |
| 5 | c | Pas de « Départ du dépôt à 07:30 » : `demain.heure_depart_depot` vaut null. | Ensuite |
| 6 | a | À la première vue, « Il me manque du matériel » (y 696-744) est sous le doré « Continuer le chantier » (y 716-772). Le contenu défile : 956 px pour 844 visibles. | bas |
| 7 | a | Le pli « Carte et liste du jour » est hors de la vue. Une fois déplié (1984 px), il contient une seconde page : visite guidée, Plein soleil, Actualiser, « À faire aujourd'hui / Tous modules », une carte Leaflet, une liste clavier, « Photo rapide », « Mes positions du jour ». | sous le doré |
| 8 | b | La carte du pli ne montre que l'arrêt Omar Tazi : l'Usine Atlas Plast n'a pas de GPS semé. | pli |
| 9 | b | « Tout est envoyé » au lieu de « 3 à envoyer » ; 6 photos au lieu de 14 ; 222 séries au lieu de 216 ; « Sur site depuis 09:12 » (08:12Z semé, affichage juste). | carte et liste |

## Gestes du technicien (clés HTTP relevées, console : seulement des avertissements HydrateFallback et préchargement de polices)

- **Ouvrir l'arrêt** (toucher « Usine Atlas Plast ») : une grande feuille de BUREAU s'ouvre sur place (J-arret). Elle contient :
  - un sélecteur « Statut » modifiable ;
  - « Compte-rendu PDF » ;
  - « Prochaine action : faire signer le client. Y aller », alors qu'on est au jour 2 sur 4 ;
  - sept onglets.

  Pour un technicien sur le toit, ce n'est pas l'écran de la maquette.
- **Appeler le client** : impossible, le bouton est absent (écart 2).
- **Plus** : la feuille s'ouvre (J-plus) avec « Fin de journée » en tête, puis dix écrans de bureau (Demandes d'achat, Planification, Parc installé, Atelier, Production, Outillage…).
- **Voir la liste** : mène à `/chantiers/materiel`, hors de « Ma journée ».
- **Photos du jour (6 prises)** : mène à `/ma-journee/sur-le-toit/4`, sur l'étape Sécurité (H-photos). Aucune des 6 photos n'est visible, et l'étape « Pose et photos » ne se déplie pas. Le technicien qui veut voir ses photos ne les trouve pas.
- **Cocher un point de check-list** : IMPOSSIBLE depuis cet écran, car la ligne est inerte (écart 3).
  - Sur le toit, la check-list est dans l'étape 3, fermée tant que la sécurité n'est pas signée (non signée, consigne du relecteur).
  - « Tout le détail » n'offre que les cases du chargement (7 cases de 18×48, vides).
- **Relever un numéro de série** : la feuille s'ouvre sur place (G-series-avant).
  - Champs de 48 px, en 16 px, « Choisir une photo » en français.
  - Choix « Onduleur réseau 10kW (0/6) », saisie de « REVUE-L2-OND-0001 », appui sur « Ajouter le relevé » : `201 POST /installations/interventions/4/ajouter-serial/`, puis toast « N° de série enregistré. », compteur à 97/222 et Onduleur à 1/6 (G-series-apres). La ligne de « Ma journée » affiche 97 au rechargement.
  - Défaut : le libellé du bouton doré « Ajouter le relevé » est en 12 px, plus petit que les champs (16 px).
- **Il me manque du matériel** : une feuille sur place, sans prix (J-manque).

## Sort des écarts du lot 1 (TelJournee-T2)

| écart lot 1 | sort |
|---|---|
| 1 seconde page sous la journée | partiel : repliée dans « Carte et liste du jour », mais toujours là (écart 7) |
| 2 cadre de l'ERP | réglé |
| 3 Photos du jour | partiel : la ligne est un bouton, mais elle mène au toit sans montrer les photos |
| 4 / A « Il me manque » quitte l'écran | réglé (feuille sur place) |
| 5 bouton « Fin de journée » | réglé (dans « Plus ») |
| 6 GPS 11 px | réglé (13 px) ; la ligne reste en trop (écart 1) |
| 7 pluriel du matériel | changé : la ligne est devenue la nomenclature entière (écart 4) |
| 8 « Appeler le client » | régression visible : absent (téléphone null) |
| 9 doré qui masque une ligne | partiel : il masque maintenant « Il me manque » (écart 6) |
| B séries (champs, fichier) | réglé ; reste le libellé de 12 px |
| C bande beige | non vérifié sur cet écran |
| D carte « Aucun arrêt » | partiel : la carte montre Omar Tazi seul (b) |
| E barre du haut | réglé |

## « Restes » de la lane (`fid/TelJournee-lane.md`), vérifiés à l'écran

- #8 « Appeler le client » donné comme fait : NON VISIBLE, le bouton est absent avec cette donnée.
- « jour 2 sur 4 / jour 3 » donnée comme « clé manquante » : FAUX à l'écran. La carte affiche « Mohammedia · pose, jour 2 sur 4 » et « Ensuite » affiche « jour 3 sur 4 ».
- « Voir la liste » donné comme omis : FAUX. Le lien est présent et mène à `/chantiers/materiel`.
- « Départ du dépôt » donné comme clé manquante : confirmé (c).
- « Mes chantiers absent pour le technicien » : FAUX à l'écran. L'onglet « Mes chantiers » est présent dans la barre du bas.
- #9 « à re-mesurer » : mesuré, il reste un recouvrement (écart 6).

## À vérifier

- La destination de la ligne « Check-list » si elle devait être un lien.
- Le rendu de la ligne « Appeler le client » avec un téléphone de site servi.

## Écritures faites sur l'instrument

- Acceptation du consentement GPS (200).
- Relevé de série « REVUE-L2-OND-0001 » sur l'intervention 4 (série n° 97, Onduleur).
- Pings de position et enregistrement « ce navigateur » faits automatiquement par l'application.
