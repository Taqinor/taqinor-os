# Missions de rejeu en direct : R72 à R83 (tâches triées « hors missions » dont la preuve est un GESTE à l'écran)

RAPPELS : ceux de `missions-R40-suite.md` (en tête), sans changement. En bref : pile de revue seulement, reconstruite sur main avant de rejouer ; écritures au catalogue et aux réglages société permises (D-ACAL-182 : lire la valeur d'avant, la copier dans la trace, la remettre à l'identique, le redire) ; D-ACAL-183 : une clause impossible à l'écran est couverte par un test nommé (fichier::nom) ; JAMAIS d'envoi de devis ; travaille sur TES objets (lead « Preuve-<mission> », copie par `POST calepinages/<id>/dupliquer/`) ; aucun montant, nom de client ni adresse dans les écrits ; une seule simulation à la fois (environ 2 min).
- Règles de pile propres à cette suite : (1) un SEUL relecteur simule à la fois : les missions marquées « SIMULE » (R76, R77, R78, R79, R80) se jouent l'une après l'autre ; (2) un SEUL relecteur écrit les réglages société à la fois : seule R83 les écrit (R83 écrit aussi la table société d'ACAL562 et le modèle IAM d'ACAL979) ; les autres missions lisent seulement ; (3) chacun sur ses propres objets.
- Sortie : `docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-<R>.md`, verdicts PROUVEE / DEFAUT / PERIMEE / NON-JOUEE, clause par clause.
- Format : `FAIRE` = les gestes (déjà écrits dans les tris et vérifications du lot 22 ; la ligne du plan fait foi), `VOIR` = ce qui doit se lire. « Geste à préciser » = le geste manque dans les sources, la raison est dite.
- Vérifié par `grep -n -E "^- \[x\] ACAL<n> " docs/plans/PLAN_AUDIT_CALEPINAGE.md` : aucune des tâches ci-dessous n'est cochée. ACAL712 et ACAL811 (liste lot20-f) le sont : sorties.
- Une tâche dont le texte du plan est à amender (cité à la ligne « VOIR ») se rejoue quand même : le verdict porte sur le geste, l'amendement du texte revient à l'orchestrateur.

Sources : `tri-corriger-dabord-a.md`, `tri-corriger-dabord-b.md`, `verification-preuves-lot22-a.md` à `-g.md`, `missions-R40-suite.md` (gestes lot20-d/e/f), gestes rendus par les lanes du lot 22.

---

### R72 : Toit — carte d'accès solaire, ombre, soleil légal, adresse

Montages : Expert > Toit, calepinage d'essai sur une copie, 1440 × 900 clair (sombre si dit). Aucune écriture société (lecture seule).

- ACAL441 — Légende de la carte d'accès solaire (le texte du plan dit rouge-vert ; D-ACAL-193 a répondu bleu→or).
  FAIRE : atelier ERP, allumer la carte d'accès en année puis en décembre, lire la barre sous la bascule, puis l'éteindre.
  VOIR : trois repères bleu→or, deux bouts nommés (« à l'ombre 0 % / plein soleil 100 % »), « Période évaluée : décembre », la barre disparaît à l'extinction ; texte du plan à corriger.
- ACAL501 — Genre « ligne » (haie, mur) : le « sans effet » vu en R2 est conforme au texte (toit supposé de 6 m).
  FAIRE : toit bas dont la hauteur est saisie AVEC provenance (par ex. 2,5 m), haie 20 m × 3 m × 0,5 m, lire `#rp9-solar-access` en décembre avant/après ; recharger.
  VOIR : la valeur baisse après la haie ; la haie revient au rechargement.
- ACAL496 — Soleil de prise de vue saisi (date ET heure exigées).
  FAIRE : saisir une date de photo, la VIDER (le refus s'affiche), saisir l'heure 10,5, armer « Mesurer une hauteur par son ombre », tracer pied puis bout ; puis avec date + heure.
  VOIR : date vidée : « Renseignez la date et l'heure solaire… », aucun obstacle créé ; avec date et heure : hauteur proposée ≈ ombre × tan(hauteur du soleil).
- ACAL506 — Coordonnées collées dans « Adresse » (le défaut annoncé est faux : les 2 appels sont les contrôles de pays d'ACAL507).
  FAIRE : coller `33.5731, -7.5898` dans « Adresse », onglet Réseau ouvert ; clic ou Entrée.
  VOIR : aucun appel `geocoding/<texte>.json` de recherche, seulement les deux appels au couple ; UNE ligne « Coordonnées collées » ; la carte se centre (si une imagerie est disponible).
- ACAL719 — Heure légale à côté de l'heure solaire (0 min de décalage est juste depuis le décret de septembre 2026).
  FAIRE : date 11/02/2026 puis 15/07/2027 ; reste à jouer : retirer le fuseau du profil société (lecture seule d'abord ; si l'écriture est nécessaire, la rendre à R83 et marquer NON-JOUEE ici).
  VOIR : « 12 h solaire (13 h 45 heure légale) » puis « 12 h 36 heure légale » ; site sans fuseau : la ligne dit pourquoi l'heure légale manque.
- ACAL1447 — « Course du soleil » lit la hauteur du bâtiment saisie même sans `buildingId` sur le pan.
  FAIRE : sur une copie, `buildings=[{id:'bat-sans-id', hauteurM:6, source:'mesurée au télémètre'}]`, supprimer `buildingId` de chaque zone, POST `layout/` avec `If-Match`, puis GET ; ouvrir Toit > Avancé > Course du soleil ; verdict d'un relecteur neuf.
  VOIR : aucune zone ne porte `buildingId` ; « hauteur du bâtiment : 6 m (mesurée au télémètre) » pour le toit et chaque obstruction.
- ACAL1444 — Diagramme de la course du soleil lisible, clair et sombre.
  FAIRE : pile à partir de `2c5a1fdab`, bascule de thème, `?onglet=course-soleil` sur un calepinage avec cheminée, poteau et arbre ; captures claire et sombre.
  VOIR : libellés à 12 px au moins, « 90° » lu entier, sombre réellement différent du clair.
- ACAL1410 — Champ d'adresse en Guidé tant qu'aucun toit n'est tracé.
  FAIRE : pile à la tête AVEC une clé de géocodeur (sinon NON-JOUEE : pas de géocodeur sur la pile) ; mesurer `#rp9-address` ; « Agadir » puis Localiser ; capture à côté de `maquettes-v2/Main.dc.html`.
  VOIR : le champ mesure 44 px de haut (`55dcc5b92`), « Agadir » centre la carte.

### R73 : Toit — tracé, contour choisi, obstacles, panneau Expert

Montages : Étape Toit, calepinage neuf ou copie, 1440 × 900 clair puis sombre. Lecture seule côté société.

- ACAL1423 — Épingle du lead remise après « Effacer » (clause 2 : prémisse fausse, rien n'est écrit).
  FAIRE : lead avec GPS, tracer 4 coins, Terminer, Enregistrer, RECHARGER, Expert > Effacer + confirmer ; `GET /layout/` sans enregistrer ; puis nouveau tracé.
  VOIR : repère du lead visible, carte « 1 · Localisez le toit » ; document inchangé ; repère masqué à la fermeture du nouveau tracé.
- ACAL1420 — Surface d'un pan tracé à la main dans « Site ».
  FAIRE : en Expert, « Ajouter un pan » sans le tracer ; lire le tableau Site ; puis tracer un pan à la main.
  VOIR : « contour du pan non tracé » pour le pan non tracé ; surface comptée pour le pan tracé.
- ACAL1422 — Vue Plan gardée et toit cadré après « Terminer le tracé » et « Créer le toit » (soit défaut, soit geste : le double-clic cadrait ~70 px).
  FAIRE : calepinage neuf, tracé de 9 × 7 zoomé à environ 450 px ; double-clic, puis bouton, puis « Créer le toit » ; glisser un coin ; capture à côté de la maquette.
  VOIR : le toit occupe au moins 40 % de la carte dans les trois cas, vue Plan gardée.
- ACAL1920 — Plus de « pan existant — ses modules ne se modifient pas » à l'ouverture.
  FAIRE : rouvrir un pan existant enregistré en Guidé puis en Expert sans geste, capturer `#rp9-status` ; puis tenter de changer le module ou la disposition.
  VOIR : aucune phrase à l'ouverture ; sur geste refusé, le motif « pan existant (déjà posé) » est visible.
- ACAL1438 — Mode Expert partagé entre tous les composants, sans recharger.
  FAIRE : en Guidé, Avancé ouvert sur Image HD, poser `window.__marque = 1`, cliquer Expert ; capture avec les deux boutons ; puis cliquer Guidé.
  VOIR : `isVisible()` vrai sur les deux boutons et `__marque === 1` après Expert ; les boutons disparaissent au retour en Guidé, la marque reste.
- ACAL1441 — Carte « Obstacle sélectionné » remise en ordre (sélecteur contenu dans la carte, `a44375fdf`).
  FAIRE : pile à la tête, thème sombre puis clair, Ajouter un obstacle puis clic sur le toit ; capture à côté de `maquettes-v2/Main.dc.html` ; verdict d'un relecteur neuf.
  VOIR : titre en tête, « Type d'obstacle » ne dépasse pas de la carte, dans les deux thèmes.
- ACAL1442 — Panneau Expert de l'étape Toit au niveau de la coque.
  FAIRE : toit à 2 pans en Expert, `scrollIntoView` du « Retrait d'acrotère » en clair et en sombre ; « TOTAL — TOUTES LES ZONES » après simulation avec `getBoundingClientRect` enregistré dans un fichier ; capture de la liste des pans en sombre à côté de `Main.dc.html`.
  VOIR : valeur 0,5 du retrait lue, étiquettes au-dessus des champs, aucun chevauchement des totaux, sombre différent du clair.
- ACAL1977 — Fond de carte sombre sans imagerie (SIMULE : non).
  FAIRE : pile à la tête, thème sombre, calepinage sans imagerie ; lire `--cal-carte-fond` et le fond de `#rp9-map` sur Toit, Panneaux et Électrique ; capture à côté de `maquettes-v2/ToitSombre.dc.html`.
  VOIR : `rgb(10 15 42)` en sombre aux trois étapes.
- ACAL2042 — Contour du toit choisi en or, 2 px, avec poignées de coin.
  FAIRE : captures claire et sombre à côté de `Main.dc.html` et `ToitSombre.dc.html` ; `map.getPaintProperty` de la couche `rp9-contour-choisi` ; verdict d'un relecteur neuf ; Given 12,4 × 8,1 à restituer ; puis le test utilisateur de la partie 2.
  VOIR : épaisseur 2 px mesurée, or, poignées de coin, aucun trait sombre sur le bord haut en clair.

### R74 : Panneaux — « Comparer les poses », sens de pose, seuil d'accès solaire

Montages : Étape Panneaux, Guidé ET Expert (plusieurs clauses n'existent qu'en Guidé), 1440 × 900 ; un pan avec cheminée ; une seule écriture de pose par objet. Aucune écriture société.

- ACAL552 — Deux poses chiffrées sous les puces Portrait / Paysage d'un toit plat ombré.
  FAIRE : pan SANS châssis saisi (vider les 4 champs ET enregistrer), toit plat, une cheminée posée avec provenance ; cliquer Paysage ; pan sans obstruction.
  VOIR : deux lignes « Portrait : N panneaux, accès solaire moyen X % » et « Paysage : N … » ; plan, total et ligne marquée suivent le clic ; aucune ligne sans obstruction.
- ACAL1533 — Le chiffre de « Portrait / Paysage » est celui qu'on obtient.
  FAIRE : un pan avec cheminée où les deux sens posent plus de 0 panneau : capturer, cliquer « Portrait : n panneaux », relire nombre posé, ligne marquée et « Marge de rive », capturer.
  VOIR : le nombre posé après le clic égale le nombre annoncé.
- ACAL1505 — « Comparer les poses » a la cible de la facture du lead.
  FAIRE : lead à facture, plat 10 × 7, Expert > Panneaux, lire « N panneaux », ouvrir « Comparer les poses », capture 1440 × 900 avec l'en-tête « % du besoin » et les cartes, relire « N panneaux ».
  VOIR : en-tête « % du besoin » et cartes visibles ; nombre posé inchangé.
- ACAL1520 — Même puissance pour la même pose.
  FAIRE : 5 × 710 Wc, faire défiler `#rp9-layout-kwc` dans la vue, capture du bandeau de « Déplacer les panneaux » et de la pastille ; garder la sortie.
  VOIR : bandeau et pastille lisent 3,55 kWc.
- ACAL1525 — « Comparer les poses » lisible dans 320 px.
  FAIRE : largeur 1024 ou 1279 px (et 320 si possible), mesurer `scrollWidth` contre `clientWidth` du défileur, capture des puces et du tableau à côté de `t3-tableau-1.png`.
  VOIR : aucun défilement horizontal ; puces d'objectif et en-tête visibles.
- ACAL1501 — Pastille de l'étape et bande « Année 1 », l'ombre garde sa valeur au rechargement.
  FAIRE : calepinage 307 en GUIDÉ, étape Panneaux : lire la puce avant l'enregistrement, après rechargement et à t + 15 s ; capturer « Année 1 ».
  VOIR : puce identique aux trois lectures, bande « Année 1 » visible.
- ACAL1515 — Chaque panneau coloré par son ensoleillement.
  FAIRE : en GUIDÉ, étape Panneaux, pan à accès étalé (moins de 80 % pour le plus ombragé) : cliquer le titre « Ensoleillement de chaque panneau », puis Hiver, puis Été ; capture à côté de `maquettes-v2/Panneaux.dc.html`.
  VOIR : teinte différente d'un panneau à l'autre, pastille présente, Hiver et Été changent les teintes.
- ACAL1526 — Note sous « Panneaux nécessaires » dit la pose réelle (n sur m).
  FAIRE : un pan dont le seuil 98 écarte une partie des emplacements ; capturer la note, Enregistrer, recharger, capturer de nouveau.
  VOIR : note « n sur m » juste et identique après rechargement ; en-tête sans compte périmé (défaut probable de `scene3d.ts::renderScene` : « 6 panneaux » pour 0 posés).
- ACAL1530 — « Personnaliser la disposition » reste disponible quand un seuil écarte des emplacements.
  FAIRE : 307, seuil 98, Enregistrer, recharger, Expert > Panneaux ; capture du bloc et de sa phrase « pourquoi indisponible » ; rouvrir.
  VOIR : le bloc reste disponible, la phrase est lue, la réouverture tient.

### R75 : Panneaux — module du pan, châssis, pose enregistrée, optimiseur

Montages : Calepinage d'essai (copie), étape Panneaux, Expert. Aucune écriture société.

- ACAL1415 — Le choix du module d'un pan survit à l'enregistrement.
  FAIRE : enregistrer, recharger, lire « à confirmer » sur le pan non touché, puis le module choisi.
  VOIR : « module de départ, à confirmer » sur le pan non touché ; le module choisi tient.
- ACAL1523 — Châssis N × M : rangs jointifs, note « N châssis de 2 × 10 posés… ».
  FAIRE : GET `roof_layout` : lire `zones[0].chassis` et l'espacement tiré de `panels[].cy` ; vérifier les champs remplis après rechargement ; capturer la note.
  VOIR : champs châssis remplis au rechargement, espacement cohérent, note lue.
- ACAL1900 — Pose enregistrée rejouée à l'ouverture, quelle que soit la cible.
  FAIRE : plat 12 × 8, module 710 W, cible 5, « Remplir automatiquement » (16) ; Enregistrer ; recharger ; relever `cx/cy` de `zones[].geome…` (voir la ligne du plan).
  VOIR : nombre rechargé 16, en-tête « 16 panneaux · 11,36 kWc », empreinte serveur identique avant/après ; emplacements et phrase d'écart (« N posés / T cible · k de plus que la cible ») vus.
- ACAL2030 — Éditeur du mode Expert habillé comme le Guidé.
  FAIRE : Expert, étape Panneaux 1440 × 900, calepinage de 11 panneaux : `getComputedStyle` de `#rp9-image-date` et de l'entrée « Rangs par châssis » contre `#cal-toit-longueur` ; rectangles des boutons de carte.
  VOIR : bordure, rayon, hauteur (44 px) identiques ; libellé visible sur chaque champ ; boutons disjoints.
- ACAL1642 — « Affecter la sélection » avec Optimiseur = Oui marque les modules.
  FAIRE : remettre 8 × Non, marquer exactement 3, lire `isDisabled` du bouton avant et après ; capture de chaque état.
  VOIR : désactivé avant (vrai), actif après (faux), 3 modules marqués.
- ACAL1330 — 60 modules enregistrés ⇒ 60 relus (D-ACAL-75).
  FAIRE : enregistrer 60 modules sur une copie, recharger, compter ; relever les écritures au simple rechargement (journal réseau).
  VOIR : 60 relus ; aucune écriture au rechargement.
- ACAL1552 — Reprise d'ACAL1330 : mêmes 60 modules relus (D-ACAL-75).
  FAIRE : même objet que ACAL1330, second chemin d'ouverture (voir la ligne du plan) ; ne pas confondre avec ACAL1330.
  VOIR : 60 relus ; aucune écriture au rechargement.

### R76 : Électrique et « Prêt à envoyer ? » (SIMULE pour ACAL1253 et ACAL1666)

Montages : Étape Électrique et Documents, 1440 × 900 clair puis sombre ; ordre v2 : Prêt à envoyer, Onduleur, Contrôles. Écritures : seulement sur la copie ; aucune société.

- ACAL1300 — Ordre de l'étape Électrique (le texte du plan est antérieur à la v2 ; l'ordre inversé est faux).
  FAIRE : étape Électrique 1440 × 900 clair puis sombre (la capture sombre de la maquette n'avait pas été rendue) ; comparer à `maquettes-v2/Electrique.dc.html`.
  VOIR : ordre Prêt à envoyer, Onduleur + « Comparer avec N autres onduleurs », Contrôles ; batterie sous le Schéma ; sombre rendu.
- ACAL1512 — L'onglet Raccordement lit les phases de « Saisies électriques ».
  FAIRE : calepinage 294, Électrique > Réglages avancés > Raccordement, défiler jusqu'à « Régime de l'onduleur face au branchement », capturer ; garder la réponse de `POST evaluer-electrique/` dans un fichier.
  VOIR : phrase à l'écran cohérente avec `evaluer-electrique` (bloquant, source « saisie — phases »).
- ACAL1550 — Question « Coupure d'urgence DC / arrêt rapide exigé ? » dans Décisions.
  FAIRE : recharger 294, ouvrir Décisions, capturer la liste avec « Oui » ; joindre `GET entree-electrique/`.
  VOIR : « Oui » lu à l'écran, `arret_rapide = "oui"` à l'API.
- ACAL1709 — « Un seul chiffre de production » orange avec « Resynchroniser le devis ».
  FAIRE : « Prêt à envoyer ? » d'un calepinage lié à un devis récent resté aux règles d'avant.
  VOIR : ligne orange avec « Resynchroniser le devis », jamais grise sans geste.
- ACAL1729 — Le « ? » s'ouvre à Entrée comme à Espace (déjà corrigé sous ACAL1728, `4b4406161`).
  FAIRE : pile ≥ `4b4406161`, calepinage avec Prêt à envoyer, Tab jusqu'au « ? » (`.cdoc-aide`, groupe Toit), Entrée, Espace, Échap.
  VOIR : Entrée passe `aria-expanded` à true ; Espace le rebascule ; Échap ferme.
- ACAL1253 — La copie d'un calepinage reprend le matériel (D-ACAL-65, D-ACAL-205).
  FAIRE : copier un calepinage, GET de l'export de la copie (`saisies.onduleur_repris`, provenance), simuler, comparer le P50 à celui de l'original.
  VOIR : matériel repris avec sa provenance ; P50 comparable ; texte du plan à amender (« celui de la copie s'il convient »).
- ACAL1666 — Écrêtement de pointe : aucune mention de réserve de secours.
  FAIRE : calepinage 105 en Effacement de pointe, relancer la simulation quand la météo répond, lire le résultat de la batterie.
  VOIR : aucune mention « Réserve de secours déduite de 2 appareil(s) ».

### R77 : Résultats — onglets Production, Pertes, Économie (SIMULE)

Montages : Calepinage simulé, Guidé puis Expert, 1440 × 900 ; écriture société seulement pour la ligne 979 (déplacée en R83). Une simulation à la fois.

- ACAL700 — Écran Résultats : « Production la première année » (état incomplet de la maquette).
  FAIRE : étape Résultats d'un calepinage à résultat incomplet ; capture à côté de `maquettes-v2/Resultats.dc.html`.
  VOIR : le titre dit « Production la première année ».
- ACAL1304 — Écran Résultats plein largeur (le bloc pris pour « messages techniques » est la production de la conception ; D-ACAL-202 a ajouté « Ce que ce résultat suppose »).
  FAIRE : guidé, Résultats d'un calepinage simulé à `uniqueChiffre` vrai (même kWc que la conception, sans devis lié ni désignation) ; comparer à `maquettes-v2/Resultats.dc.html`.
  VOIR : pied « Année basse », note « Valeurs publiées », « Préparer les documents → », « Simulation à jour · HH:MM » seulement si servie ; texte du plan à réaligner.
- ACAL995 — Le calepinage dit sa production sous le devis (le défaut annoncé est faux ; D-ACAL-203).
  FAIRE : calepinage de MÊME kWc que la conception, source `standard_ville`, état servi : onglet Production ; puis un devis lié non à jour.
  VOIR : « Le devis annonce : N kWh/an … (étude technique : ±X %) » ; l'absence d'écart est expliquée.
- ACAL710 — Ligne « sur la durée » : la garantie s'affiche telle que servie, le « % » ne passe pas seul à la ligne.
  FAIRE : calepinage simulé avec dégradation et garantie en fiche : onglet Production, tableau ouvert ; retirer la dégradation de la fiche (restaurer) : le repli donne la raison.
  VOIR : « 84,9 % » sur la ligne et sur l'année 25 (une valeur à décimale reste à décimale) ; « % » jamais isolé en fin de ligne ; « Dans 25 ans ».
- ACAL1612 — Barre du total de l'atelier : « estimation · simulation : P50 (écart N %) » (défaut de relais à corriger d'abord, puis rejeu).
  FAIRE : atelier d'un calepinage simulé à facture connue, après une simulation à jour.
  VOIR : « estimation · simulation : P50 (écart N %) » ; aucune dégradation inventée.
- ACAL1633 — Tableau mensuel complet en Expert.
  FAIRE : onglet Production, tableau mensuel ; une colonne dont le bloc n'est pas servi.
  VOIR : la colonne reste, avec « — » et son motif une seule fois.
- ACAL1948 — « Entrée » d'une étape dépliée de la cascade.
  FAIRE : déplier « inter-rangées » (ou une étape appliquée dont l'entrée est un objet) sur un calepinage où elle est appliquée.
  VOIR : l'entrée affichée, lisible, sans « [object Object] ».
- ACAL883 — Comparatif des variantes : « mêmes hypothèses de pertes et de météo ».
  FAIRE : copier un calepinage simulé, créer 2 variantes, les simuler sous les mêmes réglages ; `GET calepinage/calepinages/<pk>/comparer/` ; conserver la réponse ; ouvrir le comparatif à l'écran.
  VOIR : `hypotheses = {identiques: true, comparees: 2, differences: []}` ; la phrase s'affiche à l'écran.

### R78 : Rapport d'étude et plan de pose (SIMULE ; PDF rendus)

Montages : Calepinage simulé et câblé, rapports rendus par l'aperçu HTML ou le PDF ; lecture seule côté société.

- ACAL756 — Section « Synthèse » : ligne « Écart avec PVGIS » dit son motif.
  FAIRE : relancer la simulation d'un calepinage, ouvrir l'aperçu du rapport d'étude, lire la ligne « Écart avec PVGIS ».
  VOIR : la ligne dit son motif.
- ACAL1322 — « Dossier technique » dans le budget de 120 s.
  FAIRE : sur un calepinage simulé, « Remettre » d'abord le rapport d'étude (français, toutes sections), puis « Composer le dossier technique » sans autre charge ; chronométrer.
  VOIR : moins de 60 s.
- ACAL1636 — La transposition faite par PVGIS est nommée au rapport.
  FAIRE : POST `meteo-fichier/` avec un EPW horizontal, simuler, ouvrir la page 4 du rapport.
  VOIR : la p. 4 nomme le modèle de transposition.
- ACAL588 — Plan de pose servi pour un chantier issu d'un devis à pans.
  FAIRE : `GET installations/chantiers/<id>/plan-pose/` sur un chantier issu d'un devis à pans.
  VOIR : `plan_pose_svg` non nul avec `motif` vide.
- ACAL590 — Feuille A4 par pan : modules teintés par chaîne, numéro de chaque module.
  FAIRE : rendre `plan-pose.pdf` d'un calepinage câblé, lire la dernière page.
  VOIR : aucun numéro de module sous la flèche de sa chaîne.
- ACAL1660 — Rapport d'ombrage : pourcentages imprimés avec une VIRGULE.
  FAIRE : pile ≥ `137d3c2d7` : télécharger le rapport d'ombrage d'un calepinage à accès mesuré, lire la page 2 ET le bloc des moyennes mensuelles.
  VOIR : pourcentages à une décimale au plus, avec une virgule (défaut voisin à surveiller : `services/ombrage_chaines.py` l. 319 imprime « 95.1 % contre 99.3 % » avec un point).

### R79 : Fixation et pompage (SIMULE pour ACAL834 ; écritures catalogue permises)

Montages : Écritures au catalogue permises (D-ACAL-182) : sauvegarder le produit pompe avant, le restaurer après.

- ACAL578 — Nomenclature de fixation : bases `tables`, `poteaux`.
  FAIRE : surface au sol de N tables à 4 pieds par table ; portée retirée sur un pan qui porte des modules ; ombrière avec entraxe et section ; portée ≥ 2 × le pas (ou test nommé pour le cas littéral). À rejouer pile rebâtie sur main.
  VOIR : tables comptées au sol ; refus qui nomme la portée ; poteaux comptés.
- ACAL569 — Bases « rangées en portrait / en paysage / modules… » de la fixation.
  FAIRE : poser une rangée mixte portrait + paysage ; lire sur les lignes de rangées de la nomenclature ; rejouer 569_4 (deux pans d'orientations différentes comptés ensemble, ancien document ⇒ refus qui nomme le pan).
  VOIR : motif « Rangée(s) mixte(s)… » sur les lignes de rangées, quantité inchangée ; refus nommant le pan.
- ACAL807 — Onglet Pompage : « Réservoir jour par jour », saisies du niveau d'eau, alertes (geste commun avec ACAL877).
  FAIRE : sauvegarder le produit pompe, lui écrire une courbe chiffrée ; onglet Pompage, réservoir 30 m³, besoin, niveaux été et hiver ; forcer un calage trop haut, un tubage trop étroit, un plafond de forage ; restaurer la pompe.
  VOIR : « Jours où l'eau manque », « Jours où le réservoir est plein », « Besoin couvert », 12 barres ; 3 alertes sous leur champ.
- ACAL877 — « ? » de la famille POMPAGE (même geste qu'ACAL807).
  FAIRE : mêmes gestes ; lire le « ? » de m³ (PVGIS) et celui de Couverture ; capture `877_02`-équivalente de la zone du « ? » (pas du bandeau de chargement).
  VOIR : les « ? » donnent débit à la HMT, pompe retenue, variateur, autonomie.
- ACAL834 — Section « Pompage » du rapport d'étude.
  FAIRE : rendre `rapport-etude.pdf` APRÈS `POST pompage/` (avec `kwc`).
  VOIR : entrées, HMT, pompe, variateur et 12 volumes tels que servis.

### R80 : Liste, création, Documents, vue client (SIMULE pour ACAL1621)

Montages : `/calepinage` puis un calepinage d'essai simulé ; 1440 × 900 ; la vue client au bureau ET au téléphone (390 × 844).

- ACAL1336 — Aperçu du toit sur la carte de la liste (un 9 SANS image).
  FAIRE : /calepinage, choisir une ligne avec `apercu_toit` non nul et `image.url` nul ; une ligne sans contour ; planche à côté de `maquettes-v2/Liste.dc.html`.
  VOIR : la carte montre les pans en contours ; ligne sans contour : « Aucun aperçu » ; texte du plan à corriger.
- ACAL2047 — Création sans doublon quand la réponse arrive trop tard.
  FAIRE : `/calepinage/nouveau`, lead d'essai neuf ; retenir `depuis-modele/` 26 s ET faire échouer la recherche de repli (`calepinages/?lead=` → 500) ; recliquer « Créer le calepinage ».
  VOIR : même `Idempotency-Key` sur les deux POST, même id ; `GET calepinages/?lead=<id>` → 1.
- ACAL1931 — Cartes de documents indisponibles grisées avec leur motif ; heure « Faits à partir de la version enregistrée à … ».
  FAIRE : enregistrer sans recharger, lire l'heure avant puis après.
  VOIR : cartes grisées avec motif ; l'heure suit l'enregistrement.
- ACAL1621 — « Joindre la carte de chaleur » dépose une image teintée avec légende 0-100 %.
  FAIRE : sur une copie, obstacle avec hauteur pour que l'accès soit mesuré ; Expert (le bouton exige `builderApi`) > Documents > « Joindre la carte de chaleur » ; ouvrir la pièce déposée, la capturer.
  VOIR : modules teintés, bandeau de légende (dégradé, « 0 % » à gauche, « 100 % » à droite).
- ACAL2023 — Vue client de la conception courante : « calcul en cours » tient en entier.
  FAIRE : vue client d'un calepinage pendant un calcul, 1440 × 900 à côté de `maquettes-v2/Presentation.dc.html`, ET au téléphone ; verdict d'un relecteur neuf.
  VOIR : « calcul en cours » non rogné dans la tuile chiffrée aux deux tailles ; texte du plan à amender (l'économie est gardée par « rien d'argent »).
- ACAL1941 — Police Archivo en tête du titre et des boutons.
  FAIRE : vue client d'un calepinage : `getComputedStyle` du grand chiffre.
  VOIR : `font-family` commence par Archivo.

### R81 : Planches v1 | v2 | réel — cadre d'étape et écrans de l'atelier

Montages : `frontend/e2e/calepinage-maquettes.spec.js` ou capture à la taille native ; un relecteur neuf rend le verdict (FIDÈLE ou liste des écarts chiffrés). Lecture seule.

- ACAL1285 — Cadre du panneau d'étape (tête visible seulement aux étapes 1 à 3 ; D-ACAL-190).
  FAIRE : 1440 × 900, étapes 4 puis 5 ; lire le DOM `[data-testid=cal-plein-etape-tete]` (~1 px, `sr-only`) et le rail `aria-current="step"`.
  VOIR : aucune tête visible aux étapes 4 et 5, bouton or, rail courant ; texte du plan à amender.
- ACAL1986 — La barre de progression dit l'étape COURANTE.
  FAIRE : planche à côté de la maquette v2, aux cinq étapes ; verdict d'un relecteur neuf.
  VOIR : trait doré de l'étape courante aux étapes 1 à 3.
- ACAL1803 — Tête et pied v2 du panneau d'étape (cinq traits, « Étape n sur 5 »).
  FAIRE : même planche ; verdict d'un relecteur neuf.
  VOIR : pas de barre aux étapes 4 et 5, comme la maquette.
- ACAL1802 — Bleu nuit sur tout état actif, or sur la SEULE action suivante.
  FAIRE : même planche.
  VOIR : tuile choisie comme la maquette.
- ACAL1804 — Pièces posées sur la carte au langage v2 (barre d'outils 56 px, rayon 18, boutons 44).
  FAIRE : même planche.
  VOIR : barre d'outils comme la maquette.
- ACAL1801 — Carte décor de l'atelier (bandeau, rail, panneau d'étape).
  FAIRE : planche avec `calepinage-maquettes.spec.js` sur 2 pans et 2 obstacles ; verdict d'un relecteur neuf ; rejouer tablette et téléphone.
  VOIR : verdict rendu, pièces opaques à Résultats et Documents.
- ACAL1834 — Écran « Atelier — Documents » à sa maquette v2.
  FAIRE : calepinage localisé à données de la maquette (un point dans Toit), étape Documents 1440 × 900 ; planche v1 | v2 | réel.
  VOIR : trois colonnes 580 / 320 / 386, titres 24 px, aperçu du PDF.
- ACAL1826 — Écran « Démarrage rapide » à sa maquette v2.
  FAIRE : `/calepinage/reglages/demarrage-rapide` à 1440 × 900, mesurer valeurs, pastille, fond, commandes ; état identique des deux côtés (profil appliqué) ; verdict d'un relecteur neuf.
  VOIR : écarts 3, 5 et 7 mesurés et chiffrés, ou FIDÈLE.
- ACAL1315 — Contrôle permanent des 13 maquettes.
  FAIRE : rejouer la spec avec `CAL_MAQUETTES_SORTIE`, puis un verdict de relecteur neuf par paire dans `docs/audits/acceptation/ACAL/<date>-<sha9>.md`.
  VOIR : `paires.json` produit, un verdict par paire.

### R82 : Téléphone et tablette — relevé de visite, planches tactiles

Montages : WebKit 390 × 664 / 390 × 844 et 1180 × 820 tactile. Un seul relecteur sur le relevé hors ligne (comptes A et B distincts).

- ACAL1319 — « Terminer » enregistre et revient à la fiche.
  FAIRE : toit avec pan dessiné, en ligne ; taper Longueur et Largeur sur place (pas « reprises du toit ») ; aucune photo en file ; « Terminer » ; tête actuelle (`ReleveVisite.jsx` a changé).
  VOIR : l'URL revient à la fiche ; `GET calepinages/<id>/releve/` relit les mesures.
- ACAL1812 — « Terminer le relevé » répond EN VUE.
  FAIRE : calepinage à toit INCLINÉ, WebKit 390 × 664 ; taper 22°, « Terminer » ; capturer la carte de pente ; recharger ; rejouer le refus « sans précision » s'il existe.
  VOIR : « 22° · saisie à la main » après rechargement ; refus avec le champ fautif ramené à l'écran, ou clause à faire acter comme tombée.
- ACAL1949 — Relevé hors ligne lié à son utilisateur et à une clé d'idempotence.
  FAIRE : pile ≥ `1ba9fbb4b` : A, hors ligne, toit incliné, tape une pente puis « Terminer » ; A se déconnecte, B se connecte, le réseau revient ; rejouer aussi le rejeu coupé.
  VOIR : aucun POST `layout/section/` sous B ; aucun brouillon de A visible par B ; `localStorage` sans `taqinor.releve.*` ; un seul relevé.
- ACAL1979 — Panneau d'étape en feuille flottante à droite en tablette.
  FAIRE : calepinage LOCALISÉ (sans bandeau d'alerte), 1180 × 820 tactile, étape Panneaux ; capture à côté de `maquettes-v2/Tablette.dc.html`.
  VOIR : feuille de 344 × ≈ 712.
- ACAL1835 — Écran « Tablette (étape Panneaux) » à sa maquette v2.
  FAIRE : WebKit 1180 × 820 tactile sur 30 panneaux avec une conception de la taille de la pose ; planche ; écarts 1 à 6 mesurés ; contrôles comptés selon la spec ; verdict d'un relecteur neuf.
  VOIR : cartes non vides, au plus 19 contrôles visibles, verdict rendu.
- ACAL1837 — Écran « Téléphone — Montrer au client » à sa maquette v2.
  FAIRE : `calepinage-maquettes.spec.js` à 390 × 844 sur un calepinage à 4 panneaux ; lister chaque écart avec ses deux mesures. Etat d'attente sur appareil réel.
  VOIR : verdict FIDÈLE ou écarts chiffrés d'un relecteur neuf.
- ACAL1838 — Écran « Montrer au client — grand écran (Présentation) » à sa maquette v2.
  FAIRE : calepinage simulé dont la conception a la taille de la pose, 1440 × 900 à la souris ; planche v2 | réel ; écarts 1 à 5 mesurés (curseur 6 h–18 h / « 20 juin » contre 6 h–21 h / « 21 juin ») ; verdict d'un relecteur neuf.
  VOIR : carte héros avec chiffre, « Estimation » et mention du devis ; « Aucun prix » tenu.

### R83 : Réglages société — un SEUL relecteur écrit (D-ACAL-182)

Montages : `/calepinage/reglages` à 1440 × 900. Avant toute écriture : `GET parametres/`, copier la section entière dans la trace ; après chaque preuve, `PUT parametres/` de la section entière avec `source`, et le redire. Aucune autre mission n'écrit en même temps.

- ACAL495 — Gabarits de ZONE de la société (bande coupe-feu, servitude).
  FAIRE : PUT `zones_types` avec sauvegarde puis restauration ; ajouter une entrée de genre `polygone` ; capture.
  VOIR : l'entrée de genre `polygone` affichée en lecture seule (« contour tracé dans l'atelier »), supprimable.
- ACAL1434 — Refus d'un gabarit de réglages dit une seule fois, sous le champ.
  FAIRE : pile ≥ `c61e4ecd5`, Réglages > Gabarits d'obstacle, gabarit sans source, « Enregistrer » ; puis Retraits ; verdict d'un relecteur neuf.
  VOIR : un seul message sous Source, ni toast ni bandeau ; sous Retraits le toast est gardé.
- ACAL1736 — Valeurs structurées en clair, source préremplie.
  FAIRE : pile ≥ `9a17a8fe0` : enregistrer une fenêtre d'arrêt, recharger, capturer la ligne ENREGISTRÉE ; Uc/Uv ; relire le document `{valeur, source, reference}` ; retirer la ligne ; restaurer.
  VOIR : pas de JSON brut ; source dite en clair ; document relu juste.
- ACAL979 — Valeur HÉRITÉE du réglage société sur chaque poste de pertes.
  FAIRE : sur un calepinage sans postes : saisir un pourcentage et une source sur « Incidence (IAM) », enregistrer, relire `GET pertes/` ; puis régler `modele_iam` = ashrae (sauvegarde puis restauration) et relire le poste.
  VOIR : `postes` non vide ; aucune ligne « Réglage société » sur le poste saisi ; « Réglage société : ASHRAE, b0 = 0,05 ».
- ACAL562 — Retrait de la table société posé d'office à la fermeture d'un pan en pente.
  FAIRE : table société égout 0,4 / rive 0,3 / faîtage 0,2 (sauvegarder l'ancienne) ; fermer un pan en pente ; typer 2 rives et 1 faîtage sur les arêtes inconnues ; lire les retraits avant et après enregistrement ; restaurer.
  VOIR : 0,3 / 0,3 / 0,2 / 0,4 marqués « société », avant et après enregistrement. (Défaut produit confirmé au lot 20 : `edgesUi.ts::setEdgeType` avec `edges.ts::deduceEdgeDetails` ; rejeu après correction.)

---

## Hors missions

### Attend une réponse du fondateur (DÉCISION ouverte)
- ACAL828 : plage inversée ou chevauchante, 400 (texte) ou 409 (code) ?
- ACAL864 : pan vide quand un autre est garni, INFO grise (code, ACAL1734) ou contrôle orange (texte) ?
- ACAL1956 : « Production retenue par le devis » avec devis envoyé sans simulation, ou la phrase de la conception (ACAL2015) ?
- ACAL1298 : phrase de la maquette « Les retirer coûte peu de production » (Q8) ou seuil réglé sans « coûte peu » ?
- ACAL1827 : champs Dimensions : cote du toit entier (maquette) ou cote du pan choisi (R5B-N7) ?
- ACAL1821 : la note nomme-t-elle les couleurs bleu nuit → or, ou renvoie-t-elle à la légende ?
- ACAL1411 : libellé « Comparaison à faire à la main : deux pans » ou « pans à rapprocher à la main » (serveur) ?
- ACAL1930 : amender le texte vers le libellé servi (T4-X7-013 n'est ni tâche ni décision) : orchestrateur, aucun geste.

### Autres, sans geste d'écran
- ACAL1648 : défaut RÉEL (partiel) à corriger d'abord (ligne « longueur de chaîne » sans titre ni « ? », `BandeauProvenanceProduction.jsx::Suppose`), puis geste ; plus décision sur « 16 par défaut ».
- ACAL1171 : impossible sur la pile (niveau 14) ; demande un code de niveau 15 (migration 0165).
- ACAL2018 : défaut de code (`ventes/conception/porte_calepinage.py` importe `calepinage.services.simulation`) : corriger d'abord.
- ACAL1670, ACAL984 : preuves par test (garde par ligne, rouge d'abord), D-ACAL-183.
- ACAL404, ACAL701 : relecture indépendante des URL, sans écran ; ACAL890 : mesure serveur `CAL_PERF_ECRIRE=1` et commit du JSON ; ACAL1280 : assertions 44 px / focus / tailles à écrire dans `Rail.test.jsx`.
- ACAL712, ACAL811 : déjà cochées au plan.
