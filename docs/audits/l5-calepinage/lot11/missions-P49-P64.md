# Missions de rejeu en direct : lots P49 à P64 et tâches périmées tranchées (R1 à R15)

Sources : lignes ACAL de `docs/plans/PLAN_AUDIT_*.md` ; lots d'origine : `preuves-dues-lots-precedents.md` (b) P49 à P64 (122 tâches) et `perimees-tranchees.md` (33 tâches « à rejouer », l'identifiant donné est celui de la tâche d'origine A). Lots RE-GROUPÉS par montage commun (R1 à R15, les ids ne suivent plus P49 à P64). Écran de référence : 1440 × 900, thème clair, sauf mention. « PA… » = repère du parcours cité dans la ligne. Les numéros de calepinage / lead sont ceux de la pile de revue. Aucune écriture au catalogue ni aux réglages société : les tâches qui l'exigent sont en fin de fichier (« à part »).

Vérification des éléments par `git grep -F` dans `frontend/src`, `apps/web/src`, `backend/django_core` (symboles et textes cités) : tous présents sauf un. ÉLÉMENT INTROUVABLE : `frontend/e2e/calepinage-perf.limite.json` (cité par ACAL890 ; la spec `calepinage-perf.spec.js` existe et saute si le fichier est absent : la tâche est donc à part).

### R1
Montages : atelier ERP `/calepinage/:id`, calepinage à 1 pan tracé sur un lead avec carte (fond factice), Expert, 1440 × 900 clair ; obstacles (cheminée) à poser ; pas de simulation.

- ACAL504 — Saisie de HAUTEUR du bâtiment et panneau « Bâtiment ». (1) « 6 m » + « mesurée au télémètre » règlent la hauteur de toit de l'ombrage. (2) 6 m sans provenance est refusé sous le champ. Où : atelier, panneau « Bâtiment » (`BuilderDom.jsx`). Piège : la hauteur OSM proposée (`setBatimentOsmPropose`) n'est pas montée, hors périmètre.
- ACAL497 — Outil « Mesurer une hauteur par son ombre ». (1) Date et heure déclarées, pied puis bout d'une ombre de 10 m ajoutent une ligne « hauteur estimée … à confirmer ». (2) L'ombrage est recalculé. Où : atelier, outil ombre ; capture de la ligne et de la perte annuelle. Piège : image avec arbre et ombre à fournir ; sans photo aérienne (clé factice) : fond de carte à simuler.
- ACAL496 — Date et heure solaire saisies au lieu du soleil supposé. (1) Tracer une ombre sans date ou sans heure est refusé avec message. (2) Avec les deux, la hauteur proposée = ombre × tan(hauteur du soleil). Où : outil d'ACAL497. Piège : l'heure légale n'est pas convertie (« midi solaire = 12 h »).
- ACAL509 — Date de prise de vue de l'image. (1) Date + source saisies survivent à l'enregistrement et à la réouverture sous `imageCapture`. Où : atelier, saisie de la date ; recharger. Piège : un lecteur du navigateur doit la rendre (relire après F5).
- ACAL493 — Hauteur de l'obstacle et bandeau « Compte NON engageable ». (1) Une cheminée sélectionnée prend une hauteur 1,2 m, porte une ombre dans l'accès solaire. (2) Le bandeau s'allume dès qu'un obstacle est « Deviné ». Où : carte « Obstacle sélectionné ». Piège : aucune hauteur par défaut d'un type.
- ACAL492 — Ctrl + D. (1) L'aide des raccourcis dit « Dupliquer l'obstacle sélectionné ». (2) Sans sélection, Ctrl + D écrit « Sélectionnez d'abord un obstacle à dupliquer. » dans la barre d'état ; avec un obstacle : la copie. Où : atelier, aide des raccourcis et barre d'état.
- ACAL533 — Tableau replié « Objets du site ». (1) 30 obstacles se listent (type, cotes, hauteur, provenance, pan). (2) Filtre par type et provenance ; un clic de ligne sélectionne l'obstacle sur la carte. Où : atelier, tableau « Objets du site ». Piège : poser 30 obstacles à la main (trame d'ACAL1032 non requise).
- ACAL498 — Menu « Type d'obstacle » à six types. (1) Un climatiseur posé arrive au moteur en `CLIMATISEUR`, une citerne en `NATURE_INCONNUE`. (2) Le type survit à l'enregistrement et à la réouverture. Où : atelier, menu type d'obstacle. Piège : lire le type au moteur (document enregistré), pas seulement à l'écran.
- ACAL508 — Source de l'image sous la carte. (1) Chaque fournisseur du registre rend sa ligne (fournisseur, résolution publiée avec source, ou « date et résolution non annoncées par le fournisseur »). (2) Aucune résolution estimée. Où : sous la carte de l'atelier. Piège : la ligne dépend du jeton fournisseur de la société (France / Maroc) ; sans jeton valide, ne dire que la ligne du fournisseur actif.
- ACAL506 — Coordonnées collées. (1) « 33.5731, -7.5898 » collé dans le champ d'adresse propose « Coordonnées collées ». (2) La carte se centre sans requête réseau (onglet Réseau vide d'appel géocodeur). Où : champ d'adresse de l'atelier.

### R2
Montages : atelier ERP, calepinage à 1 pan avec un obstacle proche (ombre), Expert, bascule « Carte d'accès solaire », barre du soleil ; calepinage à objets d'environnement (arbre, poteau, haie) ; 1440 × 900 clair.

- ACAL436 — Bascule « Carte d'accès solaire ». (1) `#rp9-heatmap-toggle` et `#rp9-heatmap-note` montés. (2) Un clic teinte les panneaux et publie l'accès solaire du pan. Où : atelier, pan avec obstacle.
- ACAL441 — Légende de la carte d'accès. (1) Rampe rouge, jaune, vert aux extrémités nommées sous la bascule, construite par `solarAccessColorRGB`. (2) Elle disparaît à l'extinction ; vue en année puis en décembre. Où : sous la bascule d'ACAL436.
- ACAL434 — Barre du soleil. (1) `#rp9-sun-controls` : curseur 6-18 h, deux saisons, date, lecture jour. (2) L'ombre portée de la 3D suit (captures à 12 h et 16 h). Où : atelier, barre du soleil.
- ACAL435 — Quatre vues de caméra. (1) Dessus, Sud, 3/4, Face aux panneaux : un bouton chacune, transition douce, captures. (2) Avec `prefers-reduced-motion`, le changement est instantané. Où : boutons de vue sur un toit tracé. Piège : émuler `prefers-reduced-motion`.
- ACAL717 — Courbe « direct perdu » sous la barre du soleil. (1) Hiver puis « Lecture jour » : la courbe suit le mois, creux à midi solaire de décembre pour un mur au sud. (2) Scène sans ombre : « aucune ombre saisie », pas de courbe à zéro. Où : sous la barre du soleil.
- ACAL449 — Diagramme de la course du soleil avec zones d'ombrage. (1) Cellules teintées d'après la table azimut × hauteur par-dessus course, horizon et obstructions. (2) Absence de table nommée. Où : onglet Course du soleil, calepinage avec obstacle proche.
- ACAL729 — Info-bulle de module. (1) Survol d'un module ombré puis dégagé : « accès solaire 82 % · chaîne 2 » si l'affectation est servie, rien d'inventé sinon. Où : atelier, mode disposition, pan actif. Piège : le survol réel est à jouer ; le kWh par module est hors périmètre.
- ACAL502 — Arbre : hauteur future et « Supposer coupé ». (1) « dans N ans : H m » et la case survivent à l'enregistrement. (2) Un arbre supposé coupé ne fait plus d'ombre (ombrage avant et après). Où : objet d'environnement arbre au sud.
- ACAL501 — Genre « ligne » (haie, mur). (1) Haie de 20 m, 3 m de haut, 0,5 m d'épaisseur se trace en polyligne, se relit après enregistrement. (2) Elle fait de l'ombre (ombrage avant et après). Où : haie au bord d'un toit.
- ACAL500 — Genre « poteau ». (1) Poteau 8 m de haut, 0,3 m de diamètre posé au clic survit à l'enregistrement. (2) Il fait de l'ombre dans le calcul d'ombrage (perte visible). Où : atelier rouvert après enregistrement.

### R3
Montages : atelier ERP, calepinage à 2 ou 3 pans, pan existant, Expert, 1440 × 900 clair ; fond de carte factice ; écriture seulement dans le document du calepinage de revue.

- ACAL515 — « Pivoter le site ». (1) Deux pans tracés, 90 saisi, un clic pivote pans, obstacles et objets. (2) Un seul Annuler défait tout. Où : panneau de géométrie des pans.
- ACAL520 — Cadenas par pan. (1) Pan 1 verrouillé : suppression, glissé d'un sommet et un troisième geste refusent « Pan 1 verrouillé — déverrouillez-le d'abord ». Où : atelier, cadenas du pan.
- ACAL510 — Pan « existant ». (1) Case + année saisie survivent à l'enregistrement. (2) Le glissé d'un module est refusé en nommant la raison. Où : pan posé, case « Pan existant ».
- ACAL511 — Pan existant reconnu. (1) Liste des pans : « Existant 2019 ». (2) Plan 2D hachuré (`Vue2DPlan`). Où : liste des pans et plan 2D.
- ACAL574 — Pan existant intouchable. (1) Pivoter, redimensionner, changer de module, re-paver, « Déplacer les panneaux » refusés en nommant le pan. (2) Modules identiques après chaque geste ; bouton grisé avec raison. Où : atelier. Piège : jumeau d'ACAL510 ; rejeu après le motif visible (ACAL1524).
- ACAL728 — « Trier par ensoleillement ». (1) Trois pans dont un seul avec ombre : le tri classe, pan non calculé en dernier. (2) Visiter un autre pan puis revenir : le pan quitté garde sa valeur. Où : liste des pans, étape Panneaux.
- ACAL553 — Copier / coller de panneaux. (1) Rangée du pan A collée dans le pan B (Ctrl+C, Ctrl+V). (2) Collage près d'une rive : refus nommé, rien ne change. Où : placement libre, deux pans.
- ACAL554 — « Appliquer ces réglages à… ». (1) Pan A (module 550 Wc) appliqué à B et C : repavage avec ce module. (2) Liste des pans déjà réglés ; l'annulation rend l'état. Où : ligne d'un pan, trois pans. Piège : le module 550 Wc doit déjà exister au catalogue (sinon à part).
- ACAL584 — Alignement des rangées. (1) « Centre » sur une rangée de 9 modules de 1,13 m dans un tronçon de 10,30 m laisse 0,065 m de chaque côté. (2) Compte inchangé, Ctrl+Z défait. Où : pan à rangées courtes.
- ACAL551 — Silhouette de glissé. (1) Glisser un panneau libre sur la cheminée : silhouette rouge et note. (2) Au relâchement la silhouette disparaît, rien déplacé ; ambre près de la rive. Où : placement libre.

### R4
Montages : atelier ERP, toit plat 1 pan (pose en châssis, orientation), calepinage à besoin couvert par une pose, 1440 × 900 clair ; pas de simulation.

- ACAL552 — Poses Portrait / Paysage chiffrées. (1) Pan à cheminée : deux lignes cliquables (panneaux, accès moyen) sous les puces. (2) Pan sans obstruction retenue : rien. Où : toit plat ombré, sous les puces.
- ACAL585 — Châssis N × M. (1) Pan plat sud : saisir 2 / 10 / 0,03 / source sous « Personnaliser la disposition », « Remplir » : blocs entiers de 20 panneaux, note du nombre de châssis. (2) Sans saisie le pavage est inchangé ; les champs reviennent à la réouverture. Où : atelier, toit plat.
- ACAL579 — Pieds de châssis. (1) 12 modules contigus au pas 1,15 m : 13 triangles, avec portée 2,4 m et source : 7. (2) Rouvrir : 7 ; vider : 13 ; la vue publique du devis garde 13. Où : vue 3D du toit plat, « Personnaliser la disposition ». Piège : la visionneuse publique du devis ne doit pas changer (D-ACAL-38).
- ACAL546 — Tableau « Comparer les poses ». (1) Configuration, panneaux, kWc, kWh/an, % du besoin ; tri par kWh/an, clic de ligne change la pose. (2) Aucune cellule en MAD. Où : atelier, toit plat.
- ACAL547 — Carte « Couvre le besoin ». (1) Quatre cartes dont la première porte N panneaux et le mot « estimation » ; un clic pose N. (2) Toit qui n'atteint jamais le besoin : maximum mesuré. Où : cartes de variantes de l'atelier, toit plat.
- ACAL470 — Cible de production annuelle. (1) 12 000 kWh/an : « Panneaux nécessaires » = plus petit N dont l'énergie affichée atteint l'objectif. (2) Objectif irréaliste : phrase du maximum. Où : champ « Production visée ». Piège : la cible n'est pas persistée.
- ACAL607 — kWc du tableau Site. (1) Champ de 176 modules saisis à 710 Wc affiche 124,96 kWc, pas « — ». Où : onglet Terrain puis tableau Site. Piège : le tableau lit `computeSiteStats` ; `moduleWc` absent ⇒ kWc nul avec motif (clause d'origine à rejouer).
- ACAL610 — kWc du champ au sol dans Terrain. (1) 176 modules à 710 Wc : cellule `cal-terrain-kwc` « 124,96 kWc ». (2) Plan relu d'une surface enregistrée sans `kwc` : recalculé. Où : onglet Terrain. Piège : l'ACAL1511 (mise en page) ne couvre pas ces clauses.
- ACAL577 — Coupures de pavage lues par le serveur. (1) Les bandes `zones[].coupuresPavage` deviennent des zones INTERDITE du moteur, mêmes début et largeur que l'atelier au centimètre pour un pas imposé. (2) `POST moteur/pose/` via le calepinage : la phrase de règle cite la coupure et sa source. Où : pan à coupure, API. Piège : l'égalité des COMPTES de modules atelier / serveur est hors périmètre (le pas diffère).

### R5
Montages : atelier ERP, calepinage 1 pan sans simulation, Expert ; onglets Horizon, Photos du site, Reprise de la visite, repères de chantier ; lead avec visite validée ; 1440 × 900 clair.

- ACAL458 — Import d'un profil d'horizon. (1) Fichier de huit directions : points dans la liste aux bons azimuts, enregistrables par le bouton existant. (2) Ligne illisible ou tour incomplet refusé en nommant la ligne. Où : onglet Horizon ; recharger. Piège : fichier d'essai à fabriquer ; convention d'azimut choisie par l'utilisateur.
- ACAL529 — « Voir sur la photo ». (1) Les 4 coins de calage reviennent sur leurs pixels à moins d'un pixel. (2) L'image PNG montre les modules du pan. Où : page Photos du site, photo calée. Piège : photo d'essai à fournir ; image interne, jamais dans `/proposal`.
- ACAL527 — Bandeau « n écarts avec la visite ». (1) Visite validée à 22° et pan à 15° : le bandeau ouvre le tableau Visite / Dessin / Écart. (2) L'écart de pente se lit sans ouvrir la visite. Où : onglet « Reprise de la visite ».
- ACAL593 — Repères de chantier. (1) Ancre antichute de rayon 2 m posée sur un pan : liste, revient à la réouverture avec son cercle et son texte. (2) Rayon vide refusé sous le champ ; recentrer sur le lead : le repère suit. Où : couche « Repères de chantier ». Piège : l'impression est ACAL1065.
- ACAL948 — Recherche par titre « Calepinage #12 ». (1) « #12 » et « Calepinage #12 » trouvent le calepinage dans la liste. (2) Même chose dans la recherche de modèles (Bibliothèque › « Calepinage à marquer comme modèle »). Où : liste `/calepinage` et Bibliothèque. Piège : ne marque rien comme modèle (lecture).
- ACAL549 — Cause d'un pan vide. (1) Pan de 3 × 1,5 m, retrait de rive 0,80 m : phrase avec chiffres sous « Panneaux nécessaires ». (2) `motifsPansVides` se relit après enregistrement. Où : pan étroit. Piège : jumeau d'ACAL1970 (pan nord) ; pan plat seulement.
- ACAL466 — Pente du relief (GLO-30). (1) « Lire la pente du relief » affiche pente, azimut, source, attribution. (2) « Utiliser cette pente » remplit le champ ; hors ligne : motif. Où : onglet Terrain, champ au sol à Casablanca. Piège : réseau requis (tuiles) ; la pente n'entre pas dans le calcul.

### R6
Montages : thème clair puis sombre ; petit écran 390 × 844 et iPhone 13 en émulation WebKit ; atelier et liste `/calepinage` ; onglets Pompage et Fiches incomplètes ; pas de vrai iPhone.

- ACAL423 — Atelier au téléphone. (1) À 390 × 844, aucun défilement horizontal de la barre d'outils. (2) Cibles tactiles ≥ 44 px pour chaque puce et bouton `.rp9-host`. Où : atelier, spec `calepinage-atelier-telephone`. Piège : seule la barre est due ; menu tiroir (ACAL1807) et champs Horizon (ACAL1815) sont d'autres tâches.
- ACAL428 — 11 panneaux de l'atelier aux jetons ERP. (1) Relevé, Pertes, Versions, Séries : textes lisibles en clair et en sombre. (2) Aucun bloc blanc sur fond sombre. Où : atelier, quatre onglets au choix.
- ACAL429 — 8 écrans de la racine aux jetons ERP. (1) Pente, Horizon, Allées lisibles en clair et en sombre. (2) Rien de blanc sur blanc. Où : écrans Pente, Horizon, Allées.
- ACAL432 — 11 écrans de la racine (fiche, bouton devis, …). (1) Fiche d'un calepinage et « Générer le devis » en clair et en sombre. (2) Le refus 400 « Approbation » reste nommé à l'écran. Où : fiche d'un calepinage. Piège : le bouton crée un devis (écriture de la pile).
- ACAL442 — 9 fichiers des sous-dossiers aux jetons ERP. (1) Onglets Pompage et Fiches incomplètes en clair et en sombre. (2) Bandeau de provenance de la production lisible. Où : onglets Pompage, Fiches incomplètes, Production. Piège : calepinage pompage requis.
- ACAL437 — Squelettes de chargement. (1) `Rail.jsx` et `EtatEcranAtelier.jsx` montrent des squelettes à la place de la roue seule. (2) `role="status"` conservé ; Production : squelette puis contenu sans saut. Où : ouverture de Production, réseau ralenti. Piège : ralentir le réseau pour voir le squelette.
- ACAL957 — Filtres repliés sous 768 px. (1) Recherche seule d'abord et bouton « Filtres » (`aria-expanded`, ≥ 44 px). (2) Première ligne visible sans défiler ; « N actifs » ; tout affiché à ≥ 768 px. Où : `/calepinage` avec 16 calepinages, iPhone 13 émulé. Piège : ne pas confondre avec ACAL1819 (première carte).

### R7
Montages : étapes guidées Panneaux et Électrique, calepinage 1 de la pile de recette (mode guidé, 1 pan, thème clair, 1440 × 900), à côté de `docs/audits/l5-calepinage/maquettes/Panneaux.dc.html` et `Electrique.dc.html` rendues en `file://` à la même taille ; relecteur neuf requis pour les verdicts FIDÈLE ; calepinage sans matériel (8 modules) pour ACAL935.

- ACAL1295 — « Combien de panneaux ? » en deux cartes. (1) « Couvrir la facture » (badge « Recommandé ») et « Le plus de panneaux » lisent leurs chiffres dans la recommandation du script. (2) Portrait / Paysage / Au mieux écrivent la valeur d'aujourd'hui. Où : étape Panneaux guidée. Piège : les chiffres des cartes relèvent d'ACAL1514.
- ACAL1296 — Alerte d'ombrage. (1) « N panneaux à l'ombre de … » n'apparaît que si le script rapporte des panneaux sous le seuil, et nomme l'obstacle. (2) « Retirer ces N panneaux » écrit le document comme le bouton actuel ; « Garder » ferme sans écrire. Où : étape Panneaux. Piège : le calepinage de recette doit avoir des panneaux sous le seuil ; pas de seuil saisi à écrire (sinon à part).
- ACAL1297 — Pastille et lecteur du soleil. (1) Pastille « Panneaux | Puissance | Production | De la facture » dans le DOM du script. (2) Légende « Ombragé → Plein soleil » en dégradé ; lecteur jour/heure pilote `rp9-sun-hour` et `data-sun-season`. Où : carte de l'étape Panneaux.
- ACAL1298 — Assemblage de l'étape Panneaux. (1) « Étape 2 sur 5 · Les panneaux », carte Panneau, deux cartes, sens de pose, alerte, pastille. (2) Bouton or « Raccorder les panneaux → » et verdict FIDÈLE d'un relecteur neuf. Où : étape Panneaux guidée. Piège : sans verdict d'un relecteur neuf la tâche reste due.
- ACAL1299 — Chaînes colorées sur la carte Électrique. (1) Pastille (Chaînes, Onduleur, Câble côté panneaux), « Raccorder automatiquement », « Modifier une chaîne ». (2) Légende des chaînes lue de l'affectation servie ; aucune longueur de câble ni position d'onduleur inventée. Où : étape Électrique.
- ACAL1300 — Assemblage de l'étape Électrique. (1) « Étape 3 sur 5 · Le raccordement », carte onduleur, « Comparer avec N autres onduleurs », « Prêt à envoyer ? » court, carte Schéma. (2) Bouton « Voir les résultats → », verdict FIDÈLE. Où : étape Électrique guidée. Piège : relecteur neuf requis.
- ACAL935 — Cadre de génération du devis. (1) Après « Générer le devis », le cadre et le résumé d'affectation disent la même phrase « À compléter : N points ». (2) Jamais « indéterminé » ni « conforme ». Où : calepinage de 8 modules sans matériel. Piège : le bouton crée un devis.
- ACAL619 — Tension de chaque chaîne. (1) Après « Affecter la sélection » (12 modules, chaîne 3), une bulle sous le bouton. (2) Tableau « Tension par temps froid » du verdict avec « Voc à froid … V / … V, Vmp à chaud … ». Où : Panneaux › Affectation, puis Verdict. Piège : fiche module et onduleur complètes requises (lues, non modifiées).
- ACAL642 — Motif d'affectation en U. (1) Pan 2 × 10 : le motif « aller-retour en U » met les modules 1 à 10 puis 20 à 11 dans la même chaîne. (2) Le défaut reproduit l'ordre d'aujourd'hui. Où : Panneaux › Affectation des chaînes, pan de deux rangées. Piège : le motif s'écrit au document (`motif_parcours`) ; la saisie à l'écran peut manquer.

### R8
Montages : étape Électrique du calepinage 1 (1 pan, simulé ou non), 1440 × 900 clair ; calepinage à fiche onduleur complète (lue) ; chaînes affectées ; un calepinage à ombre sur un module.

- ACAL874 — « ? » des grandeurs électriques. (1) Chaque grandeur (élévation de tension, marge, puissance injectée, déséquilibre, chutes DC/AC, sections, longueurs, alertes) porte un « ? » dont la phrase cite la valeur servie. Où : étape Électrique, section Raccordement.
- ACAL725 — Drapeau « optimiseur » par module. (1) Un module marqué porte un liseré et « optimiseur ». (2) L'enregistrement envoie `optimiseur: true`, le rechargement les retrouve marqués. Où : Affectation. Piège : le liseré à 28 × 48 px est connu ; le 400 serveur est ailleurs.
- ACAL724 — Exemption de chaîne. (1) Deux modules marqués optimiseur, simuler : la carte « chaîne touchée par l'ombre » n'apparaît plus pour la chaîne dont le module ombré est équipé. (2) Chaîne partiellement équipée garde une perte entre les deux bornes. Où : étape Électrique, après ACAL725. Piège : calepinage simulé requis.
- ACAL723 — Étape `optimiseur`. (1) 2 modules équipés sur 10 avec rendement de fiche 99,0 % retirent 0,20 % de l'énergie du pan. (2) Sans optimiseur déclaré l'étape est omise sans bruit. Où : `GET resultat/` / onglet Pertes d'un calepinage simulé. Piège : la fiche de l'optimiseur doit déjà porter le rendement, sinon à part.
- ACAL628 — « Contrôle rapide d'une chaîne ». (1) Module + onduleur, 22 modules, −5 °C : « trop haut, 1 177 V pour 1 000 V » au premier essai. (2) Champ vide désigné sous le champ, cibles ≥ 44 px, texte ≥ 12 px. Où : étape Électrique, onglet de contrôle rapide. Piège : deux produits du catalogue lus seulement.
- ACAL974 — Températures proposées. (1) Champs vides de Saisies électriques montrent la proposition « proposée — à confirmer » et « Utiliser ces températures ». (2) Rien si pas de TMY. Où : étape Électrique › Saisies électriques. Piège : PVGIS doit être joignable ; calepinage avec épingle et module à fiche complète.
- ACAL686 — Bandeau du schéma sans norme. (1) Sans norme, le bandeau nomme disjoncteur AC, compteur de production, TGBT, compteur du réseau et le réglage « Norme électrique ». (2) Avec une norme : bandeau vide. Où : onglet Schéma unifilaire. Piège : calepinage sans norme choisie requis ; ne pas choisir de norme dans les réglages.

### R9
Montages : revue de données par API sur calepinage simulé de la pile (`GET resultat/`, `comparer/`), sans écran ou presque ; calepinage à courbe de charge et fiche à garantie ; ombre portée sur un module ; réponse brute à citer.

- ACAL733 — Drapeau optimiseur serveur. (1) `POST …/entree-electrique/` avec `optimiseur: true` sur deux modules : `GET resultat/` rend `electrique.affectation[]` avec ces deux lignes marquées. (2) Les autres lignes n'en portent pas. Où : API.
- ACAL692 — Poste principal de pertes. (1) `validation.poste_principal` nomme le plus gros poste quand la chaîne perd plus que PVGIS. (2) L'échantillon porte `chaine_locale_kwh`. Où : API.
- ACAL693 — `production.duree_de_vie`. (1) `garantie.pct_a_25_ans` égale la fiche. (2) Horizon et motif d'omission servis à côté de `projection`. Où : API, fiche à garantie.
- ACAL705 — `production.bilan_mensuel`. (1) 12 lignes température moyenne et PR par mois. (2) Mois d'été à température plus haute ; somme pondérée = PR annuel. Où : API.
- ACAL706 — `production.gain_inclinaison`. (1) `gain_pct` positif pour un toit incliné, égal au rapport de deux irradiations servies. (2) Requête impossible : motif nommé sans arrêter la simulation. Où : API. Piège : PVGIS joignable ; fichier déposé sans horizontale pour le motif.
- ACAL736 — Histogramme d'écrêtage. (1) `entree.distribution` non nul dans l'étape `ecretage`, énergie écrêtée et part. Où : API, ratio DC/AC élevé.
- ACAL779 — Charge « déjà dans les factures ». (1) Charge cochée : aucune énergie ajoutée, simulation aboutit. (2) Un avertissement nomme la charge ignorée. Où : API ou formulaire de consommation (case d'ACAL780). Piège : la case d'ACAL780 doit exister.
- ACAL883 — Comparatif « mêmes hypothèses ». (1) Deux variantes à réglages différents : la réponse nomme les différences. (2) Variantes identiques : dit « mêmes hypothèses ». Où : API `comparer/`. Piège : créer deux variantes dont une avec une autre poussière.

### R10
Montages : routes serveur du « prêt à envoyer ? », verdicts, réglages en LECTURE seulement ; calepinage 1 de la pile (1 pan, un lié à un devis de niveau < 15 si besoin) ; réponses brutes à citer.

- ACAL627 — `POST calepinages/controle-chaine/`. (1) 22 modules de Voc 49,5 V à −5 °C sur 1 000 V : rouge avec la borne nommée. (2) 400 nommant `temperature_min_c` ; 404 produit d'une autre société ; fiche incomplète ⇒ `indetermine` + `manquantes` ; rien écrit. Où : API. Piège : produit d'une autre société à fabriquer en lecture (second compte).
- ACAL687 — Phases lues dans « Saisies électriques ». (1) 1 phase saisie à un seul endroit n'est plus redemandée par le verdict `evaluer-electrique`. (2) Le dit. Où : API et écran Verdict. Piège : l'écran Raccordement est ACAL1512.
- ACAL675 — Coupure d'urgence DC. (1) « oui » fait apparaître l'organe au schéma unifilaire et à la nomenclature. (2) « non renseigné » s'affiche tel quel. Où : décisions de protections, schéma, nomenclature. Piège : question côté serveur (`checklist_protections`), saisie écran à part.
- ACAL860 — `GET calepinages/<pk>/pret-a-envoyer/`. (1) Réponse suit le contrat : rouge, orange, info, vert. (2) Tout vert se réduit à `pret: true`. Où : route API sur un calepinage réel.
- ACAL858 — Contrôles électriques du « prêt à envoyer ? ». (1) Calepinage sans onduleur désigné : « matériel non désigné » est orange, plus de « Publiable » seul. Où : panneau « Prêt à envoyer ? » / route d'ACAL860.
- ACAL859 — Contrôles de résultat et de dossier. (1) Tolérance saisie fait passer l'écart PVGIS en « à régler ». (2) Dossier incomplet nommé. Où : route d'ACAL860. Piège : la tolérance est un réglage société ; si absente, à part.
- ACAL964 — Libellés des réglages de simulation. (1) Chaque ligne `enum` porte un libellé par valeur. (2) La liste « Valeur » les montre et envoie la valeur technique inchangée. Où : Réglages › simulation, lecture. Piège : ne pas enregistrer.
- ACAL961 — Champs d'un préréglage. (1) « Ajouter un préréglage » liste les champs que l'atelier applique, avec unité. (2) Les champs non reconnus sont gardés. Où : écran des préréglages. Piège : ne pas enregistrer de préréglage.

### R11
Montages : étape Résultats / onglets Production et Pertes d'un calepinage SIMULÉ (1 pan), 1440 × 900 clair ; fiche module à dégradation et garantie (lues) ; société sans salissure pour une clause ; ce sont des écrans de l'atelier, jamais le PDF client.

- ACAL735 — Ligne « Fenêtre MPPT ». (1) Étape dépliée : « n heures, ≈ x kWh » et « information : non retirée ». (2) Étape sans ces clés : aucune ligne ; `entree` en objet sans erreur. Où : onglet Pertes. Piège : fiche onduleur à tension de démarrage (lue).
- ACAL710 — Ligne « Année basse ». (1) « Année basse (9 fois sur 10 au-dessus) : x kWh · Dans N ans : y kWh (garantie fabricant : z %) » et le repli « Sur N ans ». (2) Dégradation retirée de la fiche : le repli donne la raison. Où : onglet Production. Piège : fiche à dégradation requise (jouée en lecture).
- ACAL703 — Pastille « inhabituel ». (1) Perte hors bande : pastille et lien vers la page citée. (2) « Dans la plage habituelle » sous « Pertes au total » ; étape sans bande : rien. Où : onglet Pertes.
- ACAL696 — Carte « Du soleil au réseau ». (1) Cinq postes en barres, « Soleil reçu », « Électricité produite », « Voir les N étapes ». (2) Société sans salissure : « Poussière : non compté » avec la raison. Où : étape Résultats.
- ACAL700 — État « résultat incomplet ». (1) « Production la première année · au plus », « n étapes sur N », liste « Pour un résultat complet » avec « Renseigner ». (2) Le résultat complet ne rend pas cet écran. Où : étape Résultats d'une société neuve. Piège : « Renseigner » ouvre un champ ; ne rien saisir au réglage société (sinon à part).
- ACAL709 — Tuile « De la consommation ». (1) Courbe de charge présente : couverture en %. (2) Sans consommation : « non calculée » avec le motif. Où : rangée du chiffre héros, onglet Production.
- ACAL767 — Pas de toast sur la lecture automatique. (1) Production ouverte, toit modifié dans un autre onglet : « simulation périmée » dans la carte, sans toast rouge. Où : onglet Production (`TapisHoraire`). Piège : deux onglets de navigateur.

### R12
Montages : documents imprimés (rapport d'étude interne et planches PDF) d'un calepinage SIMULÉ à 2 chaînes ; aperçu HTML du rapport ; ouvrir les PDF et lire ; jamais le PDF client.

- ACAL773 — Schéma « où va l'énergie ». (1) `rapport-etude.pdf` porte le SVG sous le diagramme des pertes. (2) Un schéma refusé imprime son motif. Où : section « pertes » du rapport.
- ACAL772 — Table IAM. (1) Le rapport porte la table (angle, facteur) avec modèle et indice du verre. (2) Étape IAM omise : pas de table. Où : section « pertes ».
- ACAL708 — Colonnes du tableau mensuel. (1) Irradiation horizontale, température ambiante, PR. (2) « — » pour une valeur absente. Où : rapport d'étude, section production.
- ACAL694 — Tableau pluriannuel. (1) Année, production, facteur, garantie sous les quantiles. (2) Dégradation retirée de la fiche : le motif remplace le tableau. Où : rapport d'étude.
- ACAL697 — Fiche « les pertes expliquées en 5 postes ». (1) Une page, cinq phrases, un poste non compté dit pourquoi. (2) Remise versionnée par `remettre-document`. Où : Documents, PDF. Piège : « Remettre » écrit un document dans la pile ; aucun kWh imprimé.
- ACAL643 — Sens de numérotation des chaînes. (1) Chaque chaîne de plus d'un module du `plan-cablage.pdf` porte sa flèche. (2) Légende « sens de numérotation — la polarité se vérifie sur site ». Où : Documents, plan de câblage à deux chaînes.
- ACAL590 — Feuille A4 par pan. (1) Dernière page A4 du plan de pose : deux teintes, numéros, flèches. (2) Imprimé à 1 m les numéros se lisent. Où : Documents, plan de pose. Piège : impression A4 papier.
- ACAL591 — Cotes aux rives. (1) Pan 10 × 6 m : quatre cotes égales aux marges connues. (2) Une cote par zone interdite qui le recoupe ; comparer à l'outil de mesure CAL102. Où : plan de pose.
- ACAL726 — « Joindre la carte de chaleur ». (1) L'image déposée porte les couleurs d'accès solaire même carte éteinte. (2) La carte reste éteinte après ; scène sans ombre : refus avec motif. Où : Documents, atelier ERP, carte éteinte.

### R13
Montages : étape Documents guidée (fin de parcours) et barre fixe, 1440 × 900 clair ; calepinage 1 lié à un devis brouillon ; « Générer le devis » écrit un devis dans la pile ; calepinage sans ombre saisie pour ACAL732 et ACAL942.

- ACAL868 — Bouton d'étape dans la barre fixe. (1) De chaque étape (« Poser les panneaux », « Raccorder les panneaux », « Voir les résultats », « Préparer les documents »), le bouton se voit sans défiler. (2) Il ouvre l'étape suivante. Où : `BarreEnregistrement`, 5 étapes (PA2.5).
- ACAL867 — Étape Documents en fin de parcours. (1) « Prêt à envoyer ? » en tête, « Générer le devis » dessous, puis documents. (2) Générer et ouvrir le devis sans quitter l'écran. Où : étape Documents guidée, à côté de `Documents.dc.html`.
- ACAL866 — Carte de succès du devis. (1) Carte « Devis DEV-… créé — Voir le devis », lien vers `/ventes/devis?devis=<id>`, y compris génération propre. (2) Lignes techniques repliées « pour le technicien ». Où : après « Générer le devis ».
- ACAL878 — « ? » du comparatif et des documents. (1) Modules, kWc, P50, écarts d'un comparatif de deux variantes et pages par pièce, statut, avancement du dossier portent une explication. (2) Le « ? » de l'écart se lit. Où : comparatif de variantes, Dossiers réglementaires, panneau Documents.
- ACAL732 — Consigne du rapport d'ombrage. (1) Sans ombre saisie, le manque dit de saisir une ombre ou un obstacle avec sa hauteur puis d'enregistrer. (2) Saisir un obstacle, enregistrer, rouvrir : le rapport devient disponible. Où : Documents, calepinage sans ombre.
- ACAL911 — Pose est-ouest dans le devis. (1) Est-ouest 15° sur toit 22° sud : `etude_params.toiture.pans` porte deux faces 15° à 90° et 270°. (2) Jamais « 22° Sud ». Où : devis généré (REV-COUTURE, T1-S1-005). Piège : le kWh du PDF reste celui de la ville (écart publié).
- ACAL942 — Motif « Conception enregistrée — il manque le calcul ». (1) Après Enregistrer, Documents sert ce motif, pas « Aucune conception enregistrée ». (2) La fiche dit « Oui » sans F5. Où : Documents puis fiche (rejeu T1-S2-011).

### R14
Montages : calepinage à 2 pans simulé, pompage (agricole), batterie ; routes d'API et rapport ; 1440 × 900 clair.

- ACAL811 — Verdict de série dans Pompage. (1) 21 modules en série : ligne rouge avec la longueur maximale. (2) Longueur maximale : verte ; sans fiche complète : dit quoi saisir. Où : onglet Pompage. Piège : calepinage agricole requis.
- ACAL831 — Enregistrement du dimensionnement de pompage. (1) POST `pompage/` complet laisse `pompage_dernier` dans le résultat stocké et répond `enregistre: true`. (2) Rien écrit sur un calepinage verrouillé. Où : API. Piège : écrit dans le résultat de la pile (calepinage de revue).
- ACAL834 — Section « Pompage » du rapport. (1) Le PDF l'imprime telle que servie après un POST `pompage/`. (2) Omise sans dimensionnement. Où : rapport d'étude PDF.
- ACAL757 — Section « Autoconsommation et batterie ». (1) Taux, bilan, plafond d'injection, batterie, tableau mensuel, même couverture que la tuile Production. (2) Sans courbe de charge : le dit. Où : aperçu HTML du rapport. Piège : calepinage avec batterie et courbe de charge.
- ACAL901 — Compatibilité du matériel. (1) Un onduleur incompatible rend une ligne orange avec sa raison. (2) Matériel inconnu rend « inconnu ». Où : « Prêt à envoyer ? » (via ACAL906). Piège : règle déclarée au catalogue requise, lue seulement ; sinon à part.
- ACAL595 — Module de chaque variante. (1) `GET comparer/` donne pour chaque variante libellé, puissance, cotes du module ou « mixte ». Où : API sur le projet de démonstration. Piège : créer les variantes (ACAL594) dans la pile.
- ACAL711 — Bornes par chaîne sur deux pans. (1) Étape `mismatch_ombrage` publie les chaînes des deux pans. Où : API deux pans. Piège : calepinage à deux pans simulé, `seuil_derivation_acces` à lire (s'il manque : à part).
- ACAL712 — Carte « chaîne touchée par l'ombre ». (1) Étape Électrique, section Verdict : carte avec modules ombrés, perte entre deux valeurs, parades fixes sans gain chiffré. (2) « Modifier une chaîne » arrive sur Affectation. Où : calepinage à deux pans, ombre sur un module. Piège : sans chaîne touchée, rien.

### R15
Montages : surfaces autres que le calepinage : chantier (recette, check-list, « Ma journée »), pile locale migrée ; chantier issu d'un devis à calepinage retenu ; lecture d'un plan de pose SVG ; page d'aide (lexique) ; barre du haut en thème sombre avec iPhone 13 WebKit émulé.

- ACAL667 — Valeurs attendues par chaîne. (1) `GET recettes-commissioning/<id>/valeurs-attendues/` rend 495 V pour une chaîne de 10 modules à Voc 49,5 V. Où : API. Piège : chantier issu d'un devis à calepinage retenu.
- ACAL668 — « Reprendre les valeurs du calepinage ». (1) Bouton dans le relevé I-V de la recette : remplit Voc, Isc, Pmax attendus de la chaîne choisie. (2) Le technicien ne tape plus que la mesure. Où : recette d'un chantier.
- ACAL597 — Points de contrôle de pose. (1) Chantier neuf à calepinage retenu liste « Système de fixation… » et « Chaîne 1… » après ses étapes habituelles, cochables. Où : check-list de la fiche chantier. Piège : créer un chantier de démonstration (migrate + rebuild d'abord).
- ACAL589 — Plan de pose dans « Ma journée ». (1) Onglet « Plan » d'un arrêt ouvert en ligne puis réseau coupé : le plan se réaffiche avec « Données hors-ligne, dernière synchro à HH:MM ». (2) `ma-tournee/` garde son nombre de requêtes. Où : « Ma journée », DevTools Hors connexion. Piège : le pincement sur vrai téléphone reste un geste de Reda.
- ACAL588 — Plan de pose SVG. (1) `plan_pose_svg_pour_devis(devis, société)` rend le SVG du calepinage retenu, ou `svg: None` avec motif. (2) Ouvert sans réseau : R1…, sens de pose, liste des chaînes. Où : `manage.py shell` sur la pile. Piège : sélecteur lu seulement ; pas de montant.
- ACAL977 — Icône du menu en thème sombre. (1) `.header-menu-btn` sans couleur fixe, ☰ lisible. Où : barre du haut, iPhone 13 WebKit émulé, thème sombre. Piège : émulation seulement.
- ACAL902 — Lexique. (1) `/aide/lexique` définit Voc, Vmp, Isc, ratio DC/AC en une phrase. (2) Le « ? » d'une tension de l'atelier mène à la définition. Où : page lexique et atelier.

## À part (non jouables dans ce montage)

| id | raison |
|---|---|
| ACAL1171 | exige un devis de niveau de règles 15 (contrôle `un_seul_chiffre`) |
| ACAL1194 | exige une copie anonymisée de la base de production (`qa_import_anonymise`), hors pile de revue |
| ACAL890 | écrit un fichier committé (`calepinage-perf.limite.json`, ÉLÉMENT INTROUVABLE) après un relevé à 2 000 / 5 000 / 10 000 modules : mesure à part, orchestrateur |
| ACAL384 | `--update-snapshots` de la spec visuelle : écrit des captures committées (relevé orchestrateur) |
| ACAL385 | `CAL_MESURES_ECRIRE=1` : écrit la base JSON committée des mesures (relevé orchestrateur) |
| ACAL701 | revue de données : relecture de 100 % des URL publiées par une lane indépendante, pas un écran |
| ACAL714 | écrit le réglage société `seuil_acces_retrait` (Réglages simulation) |
| ACAL669 | écrit le réglage société de résistance d'isolement minimale |
| ACAL670 | exige le seuil d'isolement société saisi (réglage de ACAL669) |
| ACAL561 | écrit la table société des retraits par type d'arête |
| ACAL562 | exige la table société d'ACAL561 saisie |
| ACAL572 | écrit les réglages société « Lestage » |
| ACAL678 | écrit la limite société de surface de boucle de chaîne |
| ACAL636 | écrit le facteur de regroupement société |
| ACAL824 | écrit la clé société `gabarit_verification_max_jours` |
| ACAL647 | écrit le seuil société d'accès pour l'optimiseur |
| ACAL748 | enregistre `albedo_mensuel` aux réglages simulation de la société |
| ACAL495 | crée un gabarit de zone aux réglages société (bande coupe-feu, servitude) |
| ACAL571 | écrit la zone de serrage sur une fiche module au catalogue (Fiches techniques) |
| ACAL663 | écrit des champs de fiche produit au catalogue (formulaire produit) |
| ACAL664 | exige une fiche onduleur portant la réduction de puissance (écriture catalogue) |
| ACAL721 | exige un module à 3 sous-chaînes de fiche (écriture catalogue) |
| ACAL722 | exige un module à 3 sous-chaînes de fiche (écriture catalogue) |
| ACAL598 | saisit un composant « Échafaudage » dans un système de fixation (catalogue) |
| ACAL578 | exige un système de fixation à règle « 4 par table » (catalogue) |
| ACAL569 | exige une règle de quantité de fixation sur une base nouvelle (catalogue) |
| ACAL566 | exige deux systèmes de fixation à couvertures déclarées (catalogue) |
| ACAL568 | exige un système de pose avec distance déclarée et une fiche module à zone de serrage (catalogue) |
| ACAL565 | exige un système lesté et les quatre paramètres de lestage (catalogue et réglages) |
| ACAL580 | exige un système d'ombrière à entraxe et section saisis (catalogue) |
| ACAL592 | exige un système de fixation saisi (catalogue) |
| ACAL959 | crée un modèle de calepinage avec matériel et températures (écriture bibliothèque) ; « Partir d'un modèle » crée un calepinage |

Aucun des éléments des 155 tâches n'est « vrai iPhone » ni « site public » : les deux seules clauses de ce type (pincement sur téléphone d'ACAL589, vue publique du devis d'ACAL579) sont notées en piège dans leur bloc.
