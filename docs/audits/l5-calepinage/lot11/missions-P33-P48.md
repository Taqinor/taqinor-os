# Missions de rejeu en direct — lots P33 à P48

Sources : lignes ACAL de `docs/plans/PLAN_AUDIT_*.md` (« fini quand » et « Preuve en direct ») ; lots d'origine : `preuves-dues-lots-precedents.md` (b). Les lots sont RE-GROUPÉS par montage commun. Écran de référence : 1440 × 900, thème clair, mode guidé, sauf mention. « PA… » = repère du parcours cité dans la ligne. « WebKit iPhone 13 » = émulation Playwright, pas un vrai iPhone. Le constructeur `rp9-*` vit dans `apps/web/src/scripts` mais se rejoue dans l'atelier ERP de la pile (pas sur le site public). Vérification `git grep -F` : tous les éléments cités existent encore, sauf un texte (ÉLÉMENT INTROUVABLE : « Mes factures (1 à 12 mois) », voir ACAL837 ; le module `apps/web/src/scripts/roofPro11/consommationMois.ts` existe).

### P33
Montages : petit écran 390 × 844 et 375 px, tablette tactile 1180 × 820, WebKit iPhone 13 (émulé) ; un cas hors ligne ; un cas thème sombre ; calepinages 2004 et 1 de la pile.

- ACAL1811 — « Voir en 3D » du relevé ouvre la vue client. (1) Le toucher mène à `/calepinage/<id>/client`, non à l'atelier. Où : relevé de visite (`ReleveVisite.jsx`), 390 × 844 ; captures s21-a. Piège : sans objet connu.
- ACAL1810 — Relevé tapé hors ligne envoyé seul au retour du réseau. (1) Un relevé terminé hors ligne apparaît dans `GET releve/` quelques secondes après le retour du réseau, sans geste. Où : relevé, `context.setOffline(true)`, Terminer, `setOffline(false)`, attendre 6 s ; captures s06-b, s06-c. Piège : tester le réseau coupé réellement, pas un mock.
- ACAL1809 — Entrée « Relevé » / « Montrer au client » dans le bandeau. (1) Le bouton est visible dans le premier écran à 390 × 844, 1180 × 820 et 1440 × 900. (2) Le compte de contrôles du premier écran ne dépasse pas la base. (3) Au doigt `cal-barre-releve` (≥ 44 × 44) ouvre `/calepinage/2004/releve` ; à la souris `cal-barre-montrer-client` ouvre `/calepinage/2004/client`. Où : bandeau de l'atelier, étape Panneaux, calepinage 2004. Piège : l'entrée dépend du pointeur (grossier / souris) ; rejouer les trois appareils.
- ACAL1348 — « Enregistrer » avant « Générer le devis » sur téléphone. (1) À 390 × 844, feuille « Avancé » fermée, « Enregistrer » est au-dessus de « Générer le devis » dans la première hauteur d'écran. Où : bandeau/pied de l'atelier ; `calepinage-mesures-ecran.spec.js` aux trois appareils (ACAL989 vert). Piège : fermer d'abord « Avancé ».
- ACAL1314 — Écran téléphone « Montrer au client ». (1) Maison 3D plein écran (même constructeur 3D), curseur jour/heure, Hiver/Été, trois tuiles lues du calepinage enregistré, « Retour au relevé », « Envoyer le lien » partage le lien. Où : `/calepinage/<id>/client` à 390 × 844, calepinage 1, à côté de `maquettes/TelephoneClient.dc.html` en `file://`. Piège : jugement d'un relecteur neuf requis (planche).
- ACAL969 — Retraits et notes du constructeur au style ERP. (1) Retraits en champs alignés à 390 px, clair puis sombre. (2) Après un toucher sur « Paysage », même état « choisi » que les autres puces. Où : atelier Toit/Panneaux, 390 px, deux thèmes. Piège : montage sombre obligatoire.
- ACAL837 — Grille « Mes factures (1 à 12 mois) » dans « Affiner ma consommation ». (1) 3 mois saisis donnent 12 barres dont 9 en pointillé « estimé » (interroge `consommation/proposer/`). Où : atelier, bloc consommation, capture à 375 px. Piège : ÉLÉMENT INTROUVABLE : « Mes factures (1 à 12 mois) » (texte exact absent de `frontend/src` et `apps/web/src`) ; chercher la grille par `consommationMois`.
- ACAL847 — Onglet « Consommation mesurée » réservé au droit `calepinage_approuver`. (1) Avec le droit, 12 saisies donnent 12 écarts en % et l'eau mesurée. (2) Sans le droit, l'onglet dit seulement que le droit manque et n'envoie aucune requête. Où : Résultats › Consommation mesurée (niveau expert), capture 375 px. Piège : deux comptes (Directeur et commercial).
- ACAL1312 — Coque à la tablette 1180 × 820. (1) Rail réduit aux icônes, panneau d'étape en tiroir bas avec poignée, titre + menu + bouton « Raccorder les panneaux → » sur une ligne, cartes dessous. (2) Toutes les `@media` de la coque dans une seule feuille. Où : atelier à 1180 × 820 tactile, calepinage 1, vs `maquettes/Tablette.dc.html`. Piège : (2) se lit dans le code, (1) à l'écran.

### P34
Montages : étapes Documents et « Prêt à envoyer ? » à 1440 × 900 ; calepinages 1899, 1945, 1975, 1977, 1969, 5, 9 et 1 ; un cas lead sans facture ; Django redémarré pour ACAL1342.

- ACAL1705 — Carte « Devis DEV-… créé — Voir le devis ». (1) Après « Générer le devis » (201), la carte est visible avec son lien. (2) Après rechargement, « Devis lié : DEV-… » est un lien. Où : étape Documents, calepinage 1899 ; `maquettes-v2/Documents.dc.html`. Piège : reprise d'ACAL866 (non fait) ; crée un devis.
- ACAL1703 — Chaque « Régler » mène à un onglet existant. (1) « Matériel électrique désigné » ouvre Matériel électrique, « Obstacles dans leur pan » la liste des obstacles du Toit, « Pertes » la page des réglages, plus le bloc « Plan importé ». Où : Documents › Prêt à envoyer ?, calepinage 1945, trois clics.
- ACAL1543 — « Prêt à envoyer ? » ne s'écrase plus après la génération. (1) Les lignes restent lisibles dans une boîte de hauteur suffisante. (2) Une seule ligne dorée « Régler » à la fois. Où : calepinages 1975 et 1977, avant/après « Générer le devis », vs `Electrique.dc.html`. Piège : reprise d'ACAL1300.
- ACAL1506 — « Régler » vers l'écran qui règle le point. (1) « Dossier électrique », « Chutes de tension des câbles », « Terre et protections » ouvrent Verdict, Cheminement & câbles, Décisions électriques, non Schéma. Où : calepinage 1969. Piège : « Proposer le tracé » hors périmètre.
- ACAL1342 — Plus de balayage de taille sans facture. (1) `controle_taille_sans_facture` ne lance aucun balayage pour un calepinage sans facture ni taille souhaitée. (2) Électrique puis Documents du calepinage 5, après redémarrage de Django : la liste « Prêt à envoyer ? » apparaît en moins de 10 s, sans toast d'expiration. Où : calepinage 5, chronométré. Piège : redémarrer Django avant ; pile au repos.
- ACAL1323 — Intitulés de métier, plus de chemin technique. (1) « Prêt à envoyer ? » et l'onglet Pertes n'affichent plus « ombrage.shading12x24 » mais l'intitulé (matrice d'ombrage 12 mois × 24 heures). (2) `champ` reste servi. Où : calepinage 9.
- ACAL1306 — « Prêt à envoyer ? » liste courte, groupée, filtrable. (1) Groupes Toit, Panneaux, Électrique, Résultats ; une ligne par contrôle (coche, titre, phrase, « ? »). (2) Un filtre ne montre que le groupe demandé. (3) Légende Bon / À régler / Bloque le devis. Où : Documents, calepinage 1, vs `maquettes/Documents.dc.html`.
- ACAL1307 — Étape Documents sur deux colonnes. (1) Cinq cartes (plan de pose, schéma, note de calcul, rapport d'étude, DXF) avec vignette, « Aperçu », « Télécharger ». (2) Bouton or « Générer le devis → ». (3) L'empreinte de la conception s'affiche. Où : Documents, calepinage 1, vs `Documents.dc.html`. Piège : vérifier qu'aucun montant d'achat n'apparaît sur les aperçus.
- ACAL906 — Contrôle de compatibilité panneau ↔ onduleur et batterie ↔ onduleur. (1) Une incompatibilité déclarée sort en orange avec ses raisons. Où : Documents › Prêt à envoyer ?, après désignation d'un onduleur incompatible. Piège : lecture du sélecteur ventes ; ne pas écrire au catalogue.

### P35
Montages : liste `/calepinage` (238 calepinages sur la pile de recette), 1440 × 900 ; création depuis un modèle ; comparaison de versions ; deux comptes (Commercial `rec_b` et un autre) ; `p12.mjs` pour R7-02 ; calepinage 9, 1934.

- ACAL1343 — Liste rapide. (1) `GET calepinages/?page_size=300` répond en moins de 5 s avec le même contenu. (2) `/calepinage` s'affiche en moins de 8 s (238 lignes). Où : route API et écran liste. Piège : pile au repos.
- ACAL1310 — Liste en trois colonnes de cartes. (1) Chaque carte lit sa ligne servie : aperçu, nom, ville, « kWc · panneaux · kWh/an », pastille d'état, « Modifié … », « ⚠ N point à régler », initiales. (2) Pastilles d'état à effectifs ; barre de sept filtres derrière. Où : `/calepinage`, vs `maquettes/Liste.dc.html`. Piège : valeurs non rangées doivent sortir vides, pas recalculées.
- ACAL1336 — Aperçu du toit sur la carte. (1) La carte du calepinage 9 montre ses pans en contours ; un calepinage sans contour garde « Aucun aperçu ». Où : `/calepinage`. Piège : jugement d'un relecteur neuf.
- ACAL967 — Titres et empreintes. (1) « Calepinage (copie) chargé » sans mot doublé. (2) Empreinte de 64 caractères affichée en 8. Où : création depuis un modèle, comparaison de deux versions.
- ACAL963 — Plus de codes de tâche ni de chemin du dépôt. (1) Aucun texte de Calepinage › Bibliothèque ne contient « CAL » + chiffres, « .py » ni « dépôt ». Où : Bibliothèque, cinq cartes et profils.
- ACAL1247 — Recalcul en masse sans fuite. (1) La réponse du recalcul lancé par un Commercial ne contient plus l'identifiant ni le motif d'échec d'un calepinage hors de sa portée (compte seulement). Où : API recalcul en masse, compte `rec_b`, calepinages 63, 40, 27 absents. Piège : fuite inter-comptes ; vérifier aussi le suivi.
- ACAL1246 — Calepinage d'un collègue : écran introuvable. (1) Un Commercial qui ouvre le calepinage d'un collègue (404 ou 403) voit « introuvable », outils inactifs. Où : `/calepinage/9` avec `rec_b`.
- ACAL1424 — Refus d'approbation dit une fois. (1) « Refuser » sans motif montre un seul message sous le champ Motif, sans bandeau « à corriger : motif ». Où : calepinage 1934, approbation. Piège : verdict d'un relecteur neuf.

### P36
Montages : étape Électrique et ses sous-écrans, 1440 × 900 ; calepinages 1969 (ratio 1,42 puis 0,71 ; onduleur 10 kW), 1977, 2003, un micro-onduleurs + plafond 0 kW ; Chromium et WebKit pour ACAL1516 ; import CSV et plan importé.

- ACAL1547 — Point de collecte relu. (1) Le point choisi (« Module n° 14 ») revient affiché après enregistrement et rechargement. Où : Électrique › Parcours du câble, par pan, calepinage 2003. Piège : calepinage écrit par script, à confirmer sur un calepinage dessiné à la main.
- ACAL1540 — Avertissements en phrases de métier. (1) L'avertissement de norme n'apparaît qu'une fois. (2) Aucune clé du code lue. Où : « Modifier une chaîne », « Cheminement & câbles », « Contrôle rapide », calepinage 1969.
- ACAL1538 — Un seul verdict de ratio. (1) 1,42 ne se lit plus « info sans verdict », « au-dessus de la borne 1,35 », « À surveiller » et « dans la fourchette … Passer outre » ensemble. Où : ligne de ratio, comparaison et Verdict, calepinage 1969 à 1,42 puis 0,71.
- ACAL1537 — Vraie cause d'écrêtage par un module. (1) Une entrée à une seule chaîne dont l'Imp dépasse le courant d'entrée dit « ce panneau ne convient pas à cet onduleur : … A pour … A » et ne conseille plus de répartir. Où : bulle « ? », calepinage 1969 avec onduleur Huawei 10 kW.
- ACAL1516 — Chaînes colorées sur la carte. (1) Chaîne 1 bleue, chaîne 2 orange, comme la légende. (2) En Chromium et en WebKit. Où : carte de l'étape Électrique, calepinage 1969 ; reprise d'ACAL1299.
- ACAL1188 — Raccordement, sixième contrôle. (1) Micro-onduleurs + plafond 0 kW : « Limitation de l'injection — À surveiller ». (2) Une erreur serveur s'affiche sous « Dispositif qui limite l'injection ». (3) Un dispositif saisi puis enregistré donne « Conforme ». Où : Électrique › Raccordement.
- ACAL1541 — Choix du fichier CSV en français. (1) « Choisir un fichier » et le nom du fichier choisi remplacent « Choose File No file chosen ». Où : import CSV, calepinage 1977, vs `Electrique.dc.html`.
- ACAL1535 — Résumé d'affectation lit l'état du serveur. (1) Un plan valide importé avec un dossier « À compléter : 10 points » ne dit plus « Verdict du serveur : Prêt ». Où : résumé après import, calepinage 1977.
- ACAL879 — Motifs sans chemin de code. (1) Verdict électrique et Raccordement n'affichent aucun `::`, `[]` ni `.py`. (2) Même mot pour le statut « omis ». Où : onglets Verdict électrique et Raccordement. Piège : garde aussi sur `electrique.py` (test serveur).

### P37
Montages : étape Toit, 1440 × 900 ; calepinage 1 (pan plat), 9, 12 ; lead avec obstacles ; halle avec lanterneau ; un devis partiel d'avant la correction X4 (pour ACAL1249).

- ACAL1341 — Pan plat sans pente écrite. (1) « Confirmer » et « Modifier la pente » sur un pan « Toit plat » n'écrivent aucun `pitchDeg` ; `roofType: flat` reste. (2) L'étape Toit lit « Toit plat · confirmé ». Où : document relu (`layout/`). Piège : relire le document enregistré.
- ACAL1328 — Cotes d'arêtes sur la carte. (1) Un toit de quatre arêtes (12,4 / 8,1 / 12,4 / 8,1 m) montre ces quatre cotes en Plan, aucune en 3D. (2) Elles suivent un sommet déplacé. (3) 0 requête d'écriture en déplaçant puis annulant. Où : calepinage 1 en Plan, vs `Main.dc.html`. Piège : jugement d'un relecteur neuf ; jumeau d'ACAL1924 (P3).
- ACAL1249 — Devis partiel relu sans « à resynchroniser » à vie. (1) Un devis listé par `acal_dryrun_compte_layout --pans-existants` ne porte plus le badge. Où : fiche du devis. Piège : exige un devis d'avant X4 sur la pile ; sinon le dire.
- ACAL1291 — Obstacles en lignes. (1) En-tête « Obstacles » + « + Ajouter » ; une ligne « nom ▪ dimensions · hauteur » par obstacle du document. (2) « + Ajouter » active l'outil existant. Où : étape Toit, calepinage 1, vs `Main.dc.html`.
- ACAL1290 — Carte pente et orientation. (1) « 22° · face sud » (valeur servie) avec « À confirmer » tant qu'aucune source n'est enregistrée. (2) « Confirmer » enregistre. (3) « Je ne la connais pas » garde la valeur de départ sans rien écrire. Où : étape Toit, calepinage 1.
- ACAL981 — « Bâtiment 1 ». (1) Le tableau des pans d'un toit tout juste fermé n'a ni « Bâtiment sans id » ni « contour du pan non tracé ». Où : tracer et fermer un toit.
- ACAL863 — Obstacle qui dépasse du pan. (1) Un contrôle orange « la lucarne dépasse du pan A » sans distance. Où : lucarne tracée à cheval sur la rive ; cheminée et lucarne de T1-F1-021.
- ACAL1032 — « Dupliquer » et « Poser en série ». (1) « Dupliquer » ajoute une copie. (2) « Poser en série » (3 m, 3 colonnes, 2 lignes) en fait 6 en tout. (3) Un seul « Annuler » les défait. Où : carte « Obstacle sélectionné », halle avec un lanterneau, captures avant/après.

### P38
Montages : coque de l'atelier (bandeau, rail, panneau d'étape) à 1440 × 900 clair, calepinage 1 et 1931 ; planche v1 | v2 | réel ; `calepinage-parcours.spec.js` sur la pile.

- ACAL1292 — Surcouches de la carte du Toit. (1) Pastille « Surface du toit | Pans | Besoin d'après la facture », pile de zoom, barre flottante (sélection/tracé, obstacle, mesure, annuler/rétablir, Plan/3D). (2) Angle, aimantation et grille passent dans « Avancé ». Où : étape Toit, calepinage 1, vs `Main.dc.html`.
- ACAL1285 — Cadre du panneau d'étape. (1) « Étape N sur 5 », titre, corps, bouton or de pied au libellé de l'étape, pour les cinq étapes. (2) L'ancienne carte d'atelier est dans « Avancé ». Où : panneau droit, calepinage 1.
- ACAL1284 — Rail vertical des étapes. (1) Rail visible dès l'ouverture : Toit, Panneaux, Électrique, Résultats, Documents, puis « Avancé ». (2) Un clic change le panneau sans recharger la carte. (3) « Avancé » et le mode expert rouvrent l'ancien. Où : colonne gauche.
- ACAL1283 — Bandeau du projet. (1) « ‹ Calepinages », nom et ligne du lead, état d'enregistrement, bascule Guidé/Expert, bouton or « Générer le devis ». (2) « Enregistré à HH:MM » tant que rien n'est modifié, puis « Modifications non enregistrées ». Où : bandeau de 52 px.
- ACAL1282 — Coque plein écran. (1) Plus de cadre ERP sur `/calepinage/:id` ; `#rp9-studio-scene` au centre, `#rp9-studio-inspecteur` à droite. (2) La conception d'un devis aussi. Où : atelier, calepinage 1.
- ACAL1281 — `BuilderDom` découpé par déplacement. (1) Identifiants `rp9-*` inchangés, groupes montés toute la session. (2) Tracer un pan puis poser des panneaux : rien n'a changé. Où : atelier calepinage 1 ; `calepinage-parcours.spec.js` vert. Piège : `ToitureDesign.jsx` doit avoir perdu des lignes (lecture du diff).
- ACAL1403 — « Annuler » / « Rétablir » actifs. (1) Après un coin glissé ou un obstacle posé, « Annuler » est actif et défait le geste. Où : barre du plan, calepinage 1931, Guidé, souris sans Ctrl + Z ; états avant/après relevés.
- ACAL1409 — Tableau « Objets du site ». (1) Deux obstacles posés, enregistrés, rouverts : la section Obstacles les liste avec nom, cotes, hauteur (« Obstacles · 2 »). Où : Toit, rechargement en Guidé, vs `maquettes-v2/Main.dc.html`.

### P39
Montages : documents et sorties (PDF schéma, PDF plan de pose, classeur tableur, dossier technique) ; calepinages 5, 9, 1898 ; fiche de module incomplète puis complétée ; ouvrir les PDF et lire les valeurs (aucun prix d'achat attendu).

- ACAL1606 — Écart PVGIS à pertes comparables. (1) La perte envoyée à PVcalc exclut réflexion, température, niveau d'éclairement, spectre. (2) La tuile « Écart avec PVGIS » du calepinage 1898 n'affiche plus l'écart fabriqué par double compte. Où : tuile et note du rapport. Piège : appel PVGIS, réseau sortant requis ; un refus réseau n'est pas une preuve.
- ACAL1337 — Une couleur par chaîne au schéma. (1) Le SVG servi du calepinage 5 colore chaque liaison de la couleur de sa chaîne. (2) Légende « Chaîne 1 · … Chaîne 4 ». (3) Même couleurs sur la carte et dans le PDF. Où : Schéma détaillé et PDF du schéma.
- ACAL1322 — Dossier technique dans le budget. (1) `POST calepinages/9/pack-technique/` répond en moins de 60 s. (2) L'écran reçoit le fichier (moins de 2 minutes à l'écran). Où : « Composer le dossier technique », calepinage 9.
- ACAL889 — Tension DC maxi à froid imprimée. (1) Le PDF du plan de pose porte une ligne par chaîne. (2) La consigne de sécurité de la société, si saisie, y figure mot pour mot. Où : PDF plan de pose d'un calepinage chaîné. Piège : la consigne vient des réglages société ; ne pas l'écrire, seulement constater si présente.
- ACAL1301 — Schéma unifilaire plein écran. (1) Schéma plein centre avec zoom, légende et cartouche lus des données servies. (2) « Télécharger (PDF) » et « DXF » livrent les sorties existantes. Où : écran Schéma, vs `Schema.dc.html`.
- ACAL885 — Feuille « Vérification » du tableur. (1) L'export contient les formules de la Voc à froid et du ratio DC/AC en texte, avec les valeurs de la fiche. (2) La Voc à froid de l'écran se retrouve à 0,1 V. Où : export du tableur d'un calepinage chaîné.
- ACAL1028 — Croquis de principe grisé. (1) Fiche incomplète : croquis « Croquis de principe, sans valeur » au-dessus de la liste des champs manquants. (2) Fiches complétées : le vrai schéma remplace le croquis. Où : onglet Schéma unifilaire. Piège : compléter les fiches de module écrit au catalogue ; utiliser un calepinage de la pile déjà complet pour l'état « après », sinon à part.

### P40
Montages : API seule, sans écran ; appels authentifiés sur la pile ; lead 1742 (devis envoyé, option sans recommandée) ; calepinage 5 (liste) ; Casablanca et Fès ; calepinage 1 de REV-F1 (8 modules sans matériel).

- ACAL1950 — `apps/ventes/selectors_calepinage.py` : conception retenue d'un devis. (1) « Les deux options » recommandé sans rend l'option sans et ses quantités ; recommandé avec rend l'option avec ; option unique rend elle-même. (2) Une clé absente du devis est traitée. Où : appel de la fonction sur le devis du lead 1742 puis sur un devis recommandé avec. Piège : contrat seul, 0 écran.
- ACAL1553 — Règle de température froide du Voc (décision D-ACAL-80 répondue). (1) `evaluer-electrique` cite la règle retenue dans `temperatures.detail`. Où : appel sur Casablanca et Fès, tensions relevées. Piège : comparer avant/après ; décision à lire dans `docs/audits/decisions.yml`.
- ACAL1333 — Dernier verdict rangé et servi à la liste. (1) La carte du calepinage 5 lit « ⚠ 3 points à régler » sans que la liste lance un contrôle. (2) Compte de requêtes inchangé (`docs/query-budgets.yml`). Où : `GET calepinages/`, `points_a_regler`.
- ACAL1309 — Valeurs de la liste lues du rangé. (1) kWc, P50 enregistré, ville, dernier verdict, effectifs par état sont servis ; une valeur non rangée sort `null`. (2) Aucun recalcul. Où : liste sur 6 calepinages comparée au détail de chacun.
- ACAL934 — État du dossier électrique à trois valeurs. (1) Un calepinage de 8 modules sans module ni onduleur désignés rend « à compléter » avec le même nombre de points dans `verdict_publiable`, `verdict_de_conception`, etc. Où : `POST evaluer-electrique/`, calepinage 1 de REV-F1 (`etat` = `a_completer`).
- ACAL594 — Variante par module. (1) Cocher deux modules du stock crée deux variantes nommées par module, l'une valide telle quelle, l'autre « à re-poser ». Où : `POST variantes-par-module/` puis `GET variantes/`. Piège : lecture du stock seulement ; produit du stock requis.
- ACAL871 — Registre des explications. (1) `GET calepinages/explications/` sert les entrées de l'exemple. (2) Une phrase qui cite un chemin inexistant fait échouer le test. Où : API et test serveur.
- ACAL730 — Heure légale du soleil. (1) `GET calepinages/<pk>/soleil-legal/?date=` : décalage 60 le 2026-02-11, 0 le 2026-03-20 (Ramadan). (2) Un site sans fuseau est refusé en nommant le champ. Où : API. Piège : valeurs lues de `zoneinfo`.

### P41
Montages : onglet Batterie, étape Résultats, 1440 × 900 ; calepinages avec batterie du stock (Deye ou Dyness), 1997, 2041 ; niveau essentiel et expert ; stratégies autoconso, backup, Secours, Décalage horaire ; météo pluriannuelle ; lecture du catalogue seulement.

- ACAL1911 — Fenêtres hors stratégie ignorées avec avertissement. (1) Des fenêtres saisies en « autoconso » ou « backup » laissent la batterie simulée (tuile, heures sans import) et publient l'avertissement. Où : calepinage 2041, Batterie.
- ACAL1604 — Heures à l'année moyenne. (1) « Heures sans import réseau » ne dépasse plus 8 760 h ; heures défaillantes et écrêtées annuelles. Où : calepinage 1997, météo pluriannuelle.
- ACAL970 — Tableau « Par pan » et champs. (1) Colonnes séparées et « — » avant simulation. (2) Batterie : plus de liste grise ni de case native. Où : onglets Production et Batterie, thème clair.
- ACAL875 — « ? » de la famille ÉNERGIE. (1) Les grandeurs de la batterie et de l'économie (capacité utile, autonomie, etc.) portent une explication. Où : « ? » de la capacité utile et des jours d'autonomie.
- ACAL788 — Appareils à tenir pendant une coupure. (1) Deux appareils et 4 h enregistrés affichent « Réserve déduite : X kWh » lue de `batterie.total.reserve_secours`. Où : Résultats > Batterie, niveau essentiel, stratégie « Secours », relancer.
- ACAL447 — État de charge d'une semaine. (1) La courbe se trace depuis `batterie_soc_pct` servi (semaine du 8 au 14). (2) Sans batterie dispatchée ou série au jour, un état nomme le motif. Où : Batterie, semaine de mars.
- ACAL792 — Réglages propres à la stratégie. (1) « charger de 10 h à 14 h jusqu'à 80 % » s'enregistre (Décalage horaire). (2) Un recouvrement est refusé sous la fenêtre fautive. Où : mode expert, relancer, lire l'état de charge visé.

### P42
Montages : lead avec ou sans facture ; « Devis automatique » depuis la fiche lead puis « Concevoir la toiture » ; génération de devis (écrit un devis) ; calepinages 12, 1742 ; REV-COUTURE (toit + champ au sol) ; lien public d'un devis ; planche A3.

- ACAL1006 — Marque « rapide » puis « complet ». (1) L'adoption d'un devis automatique jamais dessiné rend `etat_conception: rapide` au détail. (2) Un enregistrement par une personne le passe `complet`. Où : fiche du calepinage.
- ACAL1008 — Refus des sorties d'un calepinage rapide. (1) Planche A3 refusée, annexe « paramètres du site » omise, rendement de pose jamais servi au devis : « conception rapide non vérifiée ». (2) Acceptée après « J'ai vérifié le toit ». Où : planche d'un calepinage rapide. Piège : vérifier qu'aucun prix d'achat ne sort.
- ACAL1196 — Vue 3D publique d'un brouillon rapide. (1) Le lien public du brouillon reçoit `roof_layout: null` (pas de vue 3D). (2) Un devis déjà envoyé garde sa vue à l'octet. (3) Après dessin et enregistrement, la vue revient. Où : lien public du devis (`ventes/public_views.py`, pas le site `apps/web`). Piège : un devis envoyé ne doit pas changer.
- ACAL1004 — `origine_conception: rapide` sur le devis automatique. (1) Le devis porte la marque ; `valider` ne la reproche pas ; lignes inchangées. Où : étude du devis relue.
- ACAL912 — Production du devis. (1) Le devis toit + champ n'a plus la production du toit seul pour la puissance totale. (2) Le PDF `/proposal` garde sa production. Où : générer, lire `etude_params` (REV-COUTURE, T1-F1-030). Piège : chiffre client ; comparer au PDF.
- ACAL922 — Confirmation avant devis non dimensionné. (1) Sans facture ni taille souhaitée : 409 avec kWc et TTC, sans créer de devis. (2) Avec `confirmer_taille: true` : 201. Où : « Générer le devis », T1-S1-007.
- ACAL861 — Avertissement avant le devis. (1) Contrôle orange « le toit est rempli : N kWc » par la même condition que ACAL922. Où : lead sans facture, panneau.
- ACAL925 — Cible hydratée après « Effacer ». (1) Un lead à 4 panneaux de cible garde 4 après Effacer et un nouveau tracé ; générer donne 4. Où : REV-COUTURE, T1-S1-024.
- ACAL968 — Case par surface chiffrée. (1) Toutes cochées à l'ouverture ; seules les cochées sont composées. (2) Le champ seul coché donne 176 modules, resynchro comprise. Où : décocher « Zone 1 », générer, resynchroniser.
- ACAL916 — Surface à sa puissance. (1) Zone 42 × 710 W et champ 176 × 550 Wc donnent deux modèles 42 × 710 et 176 × 550, même sans `modules[]`. Où : champ à 550 Wc, générer.

### P43
Montages : mode Expert, 1440 × 900, calepinage 1 puis rechargement ; thème clair ; ACAL1427 aussi en sombre ; calepinage à ratio élevé ; catalogue lu seulement.

- ACAL1406 — Objets d'environnement relus. (1) Poteau, arbre, haie posés, enregistrés, rechargés : trois lignes avec leurs valeurs. (2) L'accès solaire du pan est inchangé. Où : Expert.
- ACAL1405 — Date de la photo et hauteur relues. (1) Date, source, hauteur (6 m) et provenance (« mesurée au télémètre ») réapparaissent dans leurs champs. Où : Expert après rechargement.
- ACAL1404 — « Pan existant » rouvert. (1) Un document `existant: true` se rouvre avec toit dessiné, dimensions, compteur de pans, liste des pans, case décochable. Où : Guidé puis Expert, vs `Main.dc.html`.
- ACAL1430 — Un nom par pan. (1) Après « 2 pans », la liste, le message de verrou et le document disent « Zone 1 » et « Zone 2 ». Où : Expert, verrouiller puis supprimer ; montage 2 pans.
- ACAL1427 — Croquis de principe lisible. (1) Les cinq libellés sont à 12 px au moins, à la largeur du panneau latéral d'« Avancé ». Où : onglet Schéma d'un calepinage à fiche incomplète, clair et sombre.
- ACAL737 — Histogramme d'écrêtage. (1) Barres, ligne de la borne et phrase « x % de l'énergie des panneaux est perdue : l'onduleur plafonne à y kW ». Où : Électrique, carte « Panneaux pour l'onduleur », niveau expert, ratio élevé.
- ACAL707 — « Mois par mois » en tableau complet. (1) En expert : 12 lignes à cinq colonnes (irradiation horizontale, du plan, température, production, PR) ; `null` s'affiche « non calculée ». (2) En guidé : tableau simple. Où : onglet Production.
- ACAL600 — « Comparer d'autres modules ». (1) Cocher deux modules du stock puis valider ouvre la comparaison avec les deux variantes et la ligne « Module ». (2) Une variante de cotes différentes dit « à re-poser ». Où : étape Panneaux, expert. Piège : lecture du stock ; crée des variantes de calepinage, pas d'écriture catalogue.

### P44
Montages : routes API de simulation et d'enregistrement sur un calepinage de démo ou hors réseau, sans écran ; batterie du stock lue ; société neuve pour ACAL699 ; calepinage simulé avec courbe de charge pour ACAL761 et ACAL752.

- ACAL796 — Coupures de réseau déclarées. (1) Un corps conforme (`batterie.coupures`) est accepté (200). (2) `heure_debut` 24 refusé (400) sous `batterie.coupures.heure_debut`.
- ACAL790 — Seuils de protection hors réseau. (1) Veille sous l'arrêt : 400 sous `hors_reseau.seuils.veille_pct` (`POST entree-electrique/`). (2) Un corps conforme est accepté et publié au schéma.
- ACAL802 — Banque dimensionnée sur le mois de plus forte consommation. (1) `hors_reseau.banque_mois_charge` rend capacité, jours d'autonomie et défaillance, ou la raison de son absence. Où : `GET resultat/` d'un calepinage hors réseau avec batterie du stock.
- ACAL800 — Groupe électrogène d'appoint. (1) Un corps conforme (`hors_reseau.groupe`) est accepté. (2) Un démarrage au-dessus de l'arrêt : 400 sous `hors_reseau.groupe.soc_demarrage_pct`.
- ACAL702 — `cascade.plages`. (1) Une perte hors bande est « inhabituel » ; une étape sans bande n'a aucune pastille. Où : `GET resultat/`, `cascade.plages.etapes`. Piège : revue de données sans écran.
- ACAL699 — `cascade.a_renseigner`. (1) Pour chaque étape omise : clé ou champ, libellé, phrase « où lire la valeur » sans chiffre, compte « étapes comptées sur étapes à compter ». Où : calepinage de société neuve (salissure, vieillissement/LID, mismatch). Piège : société neuve, sans réglages.
- ACAL752 — `p_dc_kw` dans la série. (1) La série d'une simulation réelle porte `p_dc_kw` ≥ `p_ac_kw` sur chaque heure de production. Où : `GET export-csv/?quoi=horaire&colonnes=…,p_dc_kw`.
- ACAL761 — Schéma « où va l'énergie ». (1) `GET …/diagramme-energie.svg/` : chaque flux a la largeur de sa valeur servie ; un flux omis reste visible et nommé. (2) Proportionnel aux kWh de l'onglet Production. Où : calepinage simulé avec courbe de charge.

### P45
Montages : étape Résultats guidée et onglet Production, 1440 × 900 ; calepinage 1 (même état que la maquette) ; calepinage lié à un devis ; lead REV-COUTURE ; deux variantes à réglages différents ; planche contre `maquettes/Resultats.dc.html`.

- ACAL1304 — Écran « Résultats » plein largeur. (1) Ni carte ni panneau droit : note sur les valeurs publiées, « Année basse … · Dans 25 ans … », bouton or « Préparer les documents → ». (2) « Simulation à jour · HH:MM » du bandeau n'apparaît qu'à bon escient. Où : Résultats guidé.
- ACAL1303 — « Mois par mois » et « Du soleil au réseau ». (1) Douze paires de barres lisent les valeurs servies. (2) Six barres aux noms en clair (« Poussière », « Chaleur », « Câbles et onduleur »), « Voir les N étapes », aucune clé technique.
- ACAL1302 — Rangée de quatre tuiles. (1) « Production la première année », « De la consommation », « Pertes au total », « Écart avec PVGIS » lisent leur valeur servie. (2) « Année basse … · Dans 25 ans … » seulement si `plages` est servi.
- ACAL995 — Ligne « Le devis annonce : N kWh/an ». (1) Sous le résultat de la simulation, lue du bloc `chiffrage`, avec l'écart en % à l'étude. (2) Seulement quand le devis n'imprime pas la pose réelle (« standard ville » ou périmé). Où : onglet Production d'un calepinage lié. Piège : la ligne ne doit pas apparaître à calepinage frais.
- ACAL994 — Production et économie servies par `chiffrage`. (1) À l'ouverture et après « Enregistrer », la carte et le Total montrent la valeur du serveur. (2) Non servi ou hors ligne : valeur marquée « estimation ». Où : atelier ouvert, lead REV-COUTURE.
- ACAL993 — Bloc `chiffrage` du `design-context`. (1) kWc, production année 1, économie année 1 et option, chacun `{valeur, unite, source, etat}`, calculés à l'ouverture et à l'enregistrement, pas à chaque geste. Où : réponse réseau à l'ouverture, REV-COUTURE.
- ACAL980 — « Ce qui est supposé ». (1) `GET resultat/` publie `suppose[]` (longueur de chaîne de dossier, allée par défaut). (2) La Production les affiche en mots simples. Où : calepinage à fiche incomplète.
- ACAL884 — Comparatif de variantes. (1) Sous le tableau : « mêmes hypothèses de pertes et de météo » ou la liste de ce qui diffère. Où : deux variantes à réglages différents.
- ACAL876 — « ? » famille TOIT et cartes. (1) Les cartes « Recommandation » et « Total » et la coupe des rangées portent leur « ? » (couverture, pas, etc.). Où : carte Recommandation, onglet Coupe des rangées.
- ACAL873 — « ? » famille PRODUCTION. (1) Chaque tuile de `ResultatHeros` et chaque étape de la cascade a sa phrase. (2) Le « ? » du P90 dit « neuf années sur dix » et la valeur servie. Où : onglet Production.

### P46
Montages : onglet Production et atelier, 1440 × 900 ; lead sans facture (REV-S1) ; toit à un seul pan ; module 710 W ; charge à venir (voiture) ; calepinage à ratio élevé ; capture 375 px non requise.

- ACAL853 — Même production sur deux cartes. (1) « Recommandation » et « Total — toutes les zones » lisent un seul nombre. Où : toit fermé d'un seul pan (T1-S1-005).
- ACAL852 — Facture inconnue. (1) Plus de « 0 MAD – 0 MAD/an » ni « ≈ 0 % de la facture » : « facture inconnue — saisissez-la ». Où : lead sans facture, toit fermé.
- ACAL851 — Puissance du module réellement posé. (1) Les cartes disent « 8 × 710 W » (jamais « 720 W » en dur) et le même kWc que l'onglet Production. Où : choisir « Panneau Jinko 710W » sur le pan. Piège : module du stock, lecture seule.
- ACAL781 — « charges ajoutées : X kWh/an ». (1) La ligne et son détail par charge sous la courbe journalière ; disparaît sans charge. Où : onglet Production, après ACAL780 et simulation.
- ACAL780 — Charges à venir. (1) Une voiture (30 km/jour, 16 kWh/100 km, fenêtre 22-24 h) survit à l'enregistrement et au rechargement. (2) Le calcul la sert. Où : atelier, `consumption.charges[]`.
- ACAL774 — Refus de simulation cliquable. (1) La ligne « module » ouvre l'onglet Matériel électrique. Où : calepinage aux réglages remplis mais sans module, « Lancer la simulation ».
- ACAL755 — Pas « jour » de l'export. (1) `?pas=jour` : une ligne par jour (moyenne des puissances, somme des énergies). (2) Le fichier dit « Pas de temps ». Où : onglet Séries, menu « Pas : heure / jour », calepinage simulé.
- ACAL738 — P_DC dans la journée type. (1) Avec `p_dc_kw` : trois repères (panneaux, livré, borne) ; sans : deux et la phrase du manque. Où : journée type de juin, calepinage à ratio élevé.
- ACAL813 — « Optimiser pour le mois de ». (1) Juillet affiche « X° pour juillet, Y° pour l'année » et l'écart d'énergie du mois en kWh. Où : onglet Optimiser d'un champ au sol.

### P47
Montages : atelier Panneaux / 3D, 1440 × 900 ; lead REV-S1 (épingle seule) ; REV-S2 calepinage 12 ; REV-COUTURE ; limite de modules injectée basse pour ACAL891.

- ACAL972 — Épingle masquée une fois le toit fermé. (1) Le marqueur n'est plus visible après la fermeture du contour en vue 3D inclinée ; « Effacer » le ramène.
- ACAL956 — Cadrage à la fermeture. (1) `go3DView` pose le zoom de `zoomToFitRing` ; le toit entier est dans le cadre à 58°. Où : contour rectangulaire, « Terminer le tracé » (T1-F1-003).
- ACAL938 — Lien « Aller aux réglages de lestage ». (1) Ouvre `/calepinage/reglages#<ancre du premier manquant>`, champ en vue. (2) « Saisir le lestage » dans « Sources des paramètres ». Où : Masse et lestage, calepinage 12 de REV-S2. Piège : navigation seule.
- ACAL918 — Surface du contour tracé calculée par le moteur. (1) La liste ne dit plus « — (plan du moteur non reçu) ». (2) L'onglet Terrain relit la même surface et ses modules. Où : tracer la parcelle, Champ au sol, Enregistrer, recharger.
- ACAL891 — Refus au-delà de la limite. (1) « Au-delà de N modules l'atelier n'est plus fluide » et rien n'est posé. Où : « Remplir » avec limite basse injectée. Piège : limite à injecter ; sinon à part.
- ACAL869 — « Personnaliser la disposition » réduit. (1) Cinq boutons visibles dans `#rp9-layout-panel` (Remplir, Sélectionner, Effacer la sélection, Annuler, Rétablir). (2) « Réglages avancés » déplie le reste. Où : atelier guidé. Piège : reprise non faite d'ACAL1728 (P1).
- ACAL864 — Pan vide dit avant le devis. (1) Contrôle orange « le pan B n'a aucun panneau » avec le motif lu de `mesures_du_document`. Où : calepinage à deux pans, un pan laissé vide.

### P48
Montages : pompage (calepinage 80, lead 156), hors-ligne sans objet ; compte administrateur auteur ; Réglages › Allées ; atelier ERP, 1440 × 900 ; site à Ramadan.

- ACAL1267 — Phrases du pompage cohérentes. (1) « aucune pompe à courbe CHIFFRÉE ne délivre… » quand des pompes à courbe conviennent sans prix ; les deux phrases ne se contredisent plus. Où : calepinage 80 du lead 156, avertissements.
- ACAL821 — Plusieurs pompes sur un variateur. (1) Quatre pompes de 1,1 kW sur le variateur de 5,5 kW sont conformes à tour de rôle et à 4,4 kW ensemble. (2) Six pompes ensemble « dépassent ». Où : onglet Pompage.
- ACAL893 — « Défaut de la société » hors de l'atelier. (1) Plus aucun bouton qui écrit un réglage de société dans l'atelier. (2) Réglages › Allées porte « Enregistrer le défaut de la société ». Où : atelier puis `reglages/ReglagesAllees.jsx`. Piège : constater, ne pas cliquer le bouton d'écriture (réglages société).
- ACAL872 — Composant « ? » unique `Pourquoi`. (1) Le « ? » d'un chiffre de Production donne la phrase avec la valeur servie, au clavier aussi. (2) Une clé absente du registre fait échouer le test. Où : onglet Production.
- ACAL946 — Auteur et approbation. (1) L'auteur voit « La conception doit être approuvée par un autre relecteur », pas de « Approuver », aucune bulle. (2) Un refus ne s'affiche qu'une fois. Où : administrateur auteur du calepinage 12 de REV-COUTURE (T1-S2-012).
- ACAL949 — Molette sans erreur. (1) Un cran de molette sans Alt au centre de la carte ne lève ni exception ni toast ; Alt + molette tourne le fond calé. Où : calepinage 1 (T1-F1-001), `pageerror` surveillé.
- ACAL719 — Heure légale à côté de l'heure solaire. (1) « 12 h solaire = 13 h 45 heure légale » pour la date choisie ; un site sans fuseau dit pourquoi. Où : barre du soleil, date autour du Ramadan ; onglet Course du soleil (légende du repère).

## À part

| id | raison |
|---|---|
| ACAL1280 | garde sans écran propre (« n/a — garde ») : se juge par les écrans qui emploient les pièces, rien à rejouer |
| ACAL1173 | preuve sur une copie anonymisée de la production (`qa_import_anonymise`), pas sur la pile de revue |
| ACAL404 | revue de données : une seconde lane relit 100 % des URL publiées, pas de pile ni d'écran |
| ACAL1315 | campagne permanente de 13 maquettes rejouée par l'orchestrateur avec verdict d'un relecteur neuf par paire, pas un rejeu d'un lot |
| ACAL1311 | « Tout saisir à la main » et « Remplir les N réglages vides » écrivent les réglages société de la pile (page `/calepinage/reglages/demarrage-rapide`) |
| ACAL1202 | autre surface : générateur de devis agricole (`generator/PanneauAgricole.jsx`), exige un devis agricole lié et une simulation périmée |
