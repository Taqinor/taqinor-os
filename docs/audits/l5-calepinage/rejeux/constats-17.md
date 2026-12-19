# Constats du rejeu 17 (pile locale, code e6900644e, 19/12/2026)

Correction du 19/12 : ACAL1500 / 1517 / 1805 ne sont PAS des défauts. Depuis ACAL2012, un lead commercial reçoit la taille de sa propre conception (moteur C&I) : test_design_context.py::test_acal1500_lead_commercial_cible_de_sa_conception_calculee. Leurs textes sont à amender.
ACAL1410 : `?lead=` dans l'adresse n'a jamais existé dans CalepinageNouveau.jsx, erreur du script.

```
CONSTATS 17 - rejeu des acceptations du calepinage (pile locale, e6900644e), 19/12/2026
Captures : rejeu41/acc-p1/captures et acc-p2/captures. « VU » = capture regardée.

== TRI DES FAIL DE LECTURE (passage 1) ==
[DEFAUT moyen] ACAL1500 / 1517 / 1805 - dossier 1933 (lead COMMERCIAL 3656, aucun lead « industriel » n'a de calepinage), 1440x900. Attendu : refus « Lead commercial/industriel : la taille se décide par l'étude C&I ». VU : « Couvrir la facture · Recommandé · 14 panneaux 10,01 kWc · Factures du lead » à côté des 72 posés ; API cible-factures : panneaux 14, refus vide. Même refus absent à l'étape Toit (pilule « Besoin d'après la facture ≈ 10,01 kWc »).
[DEFAUT bas] ACAL1822 - 2156 Résultats 1440x900, réponses retardées : carte bleu nuit y 88 (squelette) puis y 238 : saut de 150 px (max 24). VU. Cause visible : pavé « Option sans batterie non proposée… » + phrase d'écart, absents du squelette.
[DEFAUT bas] ACAL1958 - 2156 Résultats 1440x900 : « Préparer les documents » 330x104 au lieu de 340x52, étiré par la phrase voisine. VU.
[DEFAUT bas] ACAL1832 - 2156 1440x900 : « Mois par mois » 760x300 au lieu de 760x448 ; « Du soleil au réseau » coupé par le pied à « Autres pertes ». VU.
[DEFAUT bas] ACAL1725 - 2291 Documents 1440x900 : liste des contrôles 928 px dans 796, défilement interne ; « Ombrage proche chiffré » coupé au milieu du bouton. Les groupes sont repliés avec leur compte. VU.
[DEFAUT bas] ACAL1825 - Liste 1440x900 : cartes 365x305 au lieu de 435x334 (la barre latérale de l'ERP prend 240 px). VU. ACAL1826 : bouton du pied 235 au lieu de 264 parce que son texte est « Aucun réglage à remplir » : donnée absente.
[script faux] ACAL1825/1826/1823 : jeton --cal-papier / --cal-surface lu hors portée, ou champs transparents dans leur boîte blanche. Fond vu papier (245,244,240), champs vus blancs. VU.
[script faux] ACAL1801 alpha 0,86 : la définition demande des pièces flottantes AVEC flou sur la carte. VU net.
[script faux] ACAL1802 : sombre, l'état actif et l'action portent la même couleur dans les jetons servis ; 82 px = ligne « 2 à régler » dans la tuile. VU.
[script faux] ACAL1948 : 2291 Pertes, « Entrée : Modèle de reflet Fresnel ; indice du verre 1,526 ; revêtement antireflet : non ; table des facteurs par angle servie ». VU : tâche tenue.
[script faux] ACAL1614 : le CSV de 2012 porte « Pas de temps;jour (série agrégée au jour, fenêtre 2014-2023)… » (le script cherche « : »). Lu par l'API.
[script faux] ACAL1743 : 2018, la ligne ne commence plus par la clé brute mais par « le cheminement des câbles — » (minuscule en tête de phrase, détail).
[script faux] ACAL1812 : 2004, aucun refus provoqué ; « Relevé enregistré. Longueur et largeur reprises du toit dessiné : non envoyées comme mesures. » en vue. VU. ATTENTION : le script écrit malgré SANS_ECRITURE=1 (relevé 77 créé sur 2004).
[script faux] ACAL1925, ACAL1907, ACAL1978 (« Retour à l'atelier » et « Envoyer le lien » présents). VU.
[écart dit] ACAL1613 : 2012, « Couvrir la facture ≈ 46 % » mais « Le plus de panneaux : part non calculée… la simulation porte sur plusieurs années » avec le geste. La société est en pluriannuel. VU.
[donnée absente] 1405, 1447, 1432, 1433, 1513, 1514, 1602 (textes produits justes : « 1 panneau n'est raccordé à aucun onduleur… Production comptée sur 14 des 15 »), 1537, 1540, 1934, 1507, 1615, 1724, 1739.

== VUS EN PASSANT (hors tâche) ==
[DEFAUT moyen] 1974, Expert > Production, thème clair 1440x900 : 11 liens « Ce qui manque encore » en jaune clair sur blanc, presque illisibles. VU (lotO1-carte-bureau-001).
[DEFAUT bas] 1974, même écran : « simulation périmée… depuis le calcul du 18/12/2026 » suivi de « Production non calculée. Aucune valeur de production n'a encore été calculée. » VU.
[DEFAUT bas] 2063, 2291, Expert, thème clair : boussole « N / S » bleu nuit sur gris foncé, illisible. VU.
[DEFAUT bas] 1980, 2063, Expert : la pastille « Chaîne 1 » est recouverte par la cote « 12,0 m ». VU.
[DEFAUT bas] 2004, 2030, thème clair : cote de l'obstacle « 1,3 × 1,3 m » en blanc cerné de noir, empâtée. VU.

== Suite (échantillon des PASS et FAIL des PDF) ==
Échantillon PASS A, B, C, D, O, E regardé sur planches e0..e4 : aucun PASS démenti. Réserve : les PASS « PDF par API » (lotD-pdf) ont pour capture la page /apps ; relus sur le PDF lui-même (rapport-2012, rapport-2291, plan-pose-2291 rendus).
ACAL1711 / ACAL1722 (1979) : donnée absente, le système de fixation de la copie n'a aucun composant d'échafaudage ; l'encart « Fixation de ce pan » est rempli, sans « illisible ».
ACAL1712 (2004) : script faux (2,27 / 0,11 m sont les cotes d'un autre dossier) ; lu N 0,50 S 1,29 E 3,58 O 0,50. 2291 : N 0,00 S 0,32 E 1,74 O 0,00, les panneaux touchent bien N et O : PASS.
ACAL1744 (2012, 2291) : script faux, « mois le plus défavorable » n'existe que hors réseau (aucun dossier) ; origine lue « profil de la facture », « layout » absent.
ACAL1701 (2012, 2291) : donnée absente, aucune borne haute dans ces rapports (pertes toutes comptées) ; 1 625,7 et 1 646,3 kWh/kWc imprimés sans réserve.
ACAL1965 (1941) : donnée absente (champ au sol et ombrière séparés, pas d'ombrière sur un pan). ACAL1983 (2291) : donnée absente (fiche complète).

===== TRI DES SCRIPTS D'ECRITURE ET DES SONDES (captures regardees : planche g1.png) =====
ACAL1610 (2030) : NON PROUVE. La capture dit encore « Enregistré le 18/12 à 21:40 » : le clic Enregistrer du script n'est pas parti, la grille vide ne prouve rien contre le produit. Sur 2041, ACAL1909 relit 120 / 130 / 140 apres rechargement et le serveur a 3 mois.
ACAL1909 (2041) : trois mois relus = prouve ; quatrieme mois NON PROUVE (bouton Enregistrer absent a un moment, dossier deja ecrit).
ACAL1618 (1986) : ecart BAS. Lu « 14 panneaux donnent 12 715 kWh/an (estimation). » ; l'orientation manque dans la phrase (le titre de la carte dit « Plein sud 25° · portrait »).
ACAL1521 (1970) : donnee absente (pose non centree). Ctrl+Z rend bien « Gauche ».
ACAL1522, 1520, 1523 (1968) : donnee absente, carte « 1 · Localisez le toit », aucun toit trace.
ACAL1552 (1970) : NON PROUVE, « Remplir » jamais clique, rien enregistre (dossier date du 25/11).
ACAL1527 (2004 ou equivalent, « Pilote toit B ») : script faux pour la boite (elle nomme Zone 2) ; effet du report sur les modules NON PROUVE (comptes lus sur le texte).
ACAL1913 (2040) : donnee absente, dossier sans facture, « 0,0 kWh » avant.
ACAL1424 (1934) : script faux. Lu sous Motif « Un refus d'approbation exige un motif : dites ce qui est à reprendre. »
ACAL1972 (2019, 2015) : carte « Devis créé » non vue, bouton « Génération du devis… » encore affiche 30 s apres le clic ; devis bien crees au serveur (DEV-202612-0085, 0086).
ACAL1410 et suite (trace-neuf) : creation non aboutie. La capture sonde18-006 montre un refus clair : « Lead : aucun lead n'est sélectionné. Corriger le champ « Lead » ». Le parametre ?lead= de l'adresse n'a pas rempli le champ : script ou produit, voir la ligne PARAMETRE ci-dessous.
ACAL1550, 1737, 1437 : prouves deux fois par sonde. ACAL1728 (« ? » au clavier) : A VERIFIER, sondes invalides (« ? » caches).
ACAL1500 de sonde17 et ACAL1728 des sondes : invalides (mauvais onglet), exclus de la table.
PARAMETRE de l'adresse nouveau calepinage (lecture seule du depot) :

===== TABLE : tache | script | clause | P1 | P2 | capture P1 | verdict =====
ACAL1405 | lotA-toit-1931-bureau | date de photo 2026-06-21, source « page du fournisseur », hauteur 6 m « mesurée au télémèt | FAIL | FAIL | acc-p1/captures/lotA-toit-1931-bureau-006-ACAL1405.png | donnee absente
ACAL1409 | lotA-toit-1931-bureau | objets du site relus : une ligne « nom · dimensions · hauteur » par obstacle (lecture du d | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-toit-1931-bureau-002-ACAL1409.png | NON PROUVE
ACAL1410 | sonde18-bureau | lead 3745 : « Créer le calepinage » | FAIL | FAIL | acc-p1/bis/captures/sonde18-bureau-006-ACAL1410.png | NON PROUVE
ACAL1413 | lotA-devis-champ-sol-bureau | GET détail du calepinage après DEV-202611-0004 : `surfaces_chiffrables[].chiffree` relevé | FAIL | FAIL | acc-p1/captures/lotA-devis-champ-sol-bureau-001-ACAL1413.png | donnee absente
ACAL1414 | lotA-devis-champ-sol-bureau | Guidé, étape Documents rouverte après le devis du seul champ au sol : une case cochée, « = | FAIL | FAIL | acc-p1/captures/lotA-devis-champ-sol-bureau-002-ACAL1414.png | donnee absente
ACAL1416 | lotA-villa-nador-bureau | Effacer puis nouveau tracé 300 x 220 px : le bloc module reste « Panneau Jinko 710W », la  | PASS | PASS | acc-p1/captures/lotA-villa-nador-bureau-001-ACAL1416.png | PROUVE x2
ACAL1418 | lotA-production-approbation-bureau | trois chiffres de production sur le même écran : carte Recommandation, Total « Production  | PASS | PASS | acc-p1/captures/lotA-production-approbation-bureau-001-ACAL1418.png | PROUVE x2
ACAL1419 | lotA-devis-champ-sol-bureau | calepinage issu de « Devis automatique » puis « Concevoir en 3D » : `etat_conception` rapi | FAIL | FAIL | acc-p1/captures/lotA-devis-champ-sol-bureau-004-ACAL1419.png | FAIL, voir tri
ACAL1421 | lotA-toit-1931-bureau | ligne « Image : fournisseur, résolution » sous la barre d'adresse (Expert) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-toit-1931-bureau-007-ACAL1421.png | NON PROUVE
ACAL1424 | lotA-production-approbation-bureau | « Refuser » sans motif : un seul message « Dites pourquoi vous refusez » sous le champ Mot | FAIL | FAIL | acc-p1/captures/lotA-production-approbation-bureau-002-ACAL1424.png | script faux
ACAL1424 | sonde18-bureau | 1934 : « Refuser » sans motif | FAIL | FAIL | acc-p1/bis/captures/sonde18-bureau-005-ACAL1424.png | script faux
ACAL1425 | lotA-devis-champ-sol-bureau | contour enregistré en champ au sol : l'onglet Terrain reconnaît la surface | PASS | PASS | acc-p1/captures/lotA-devis-champ-sol-bureau-003-ACAL1425.png | PROUVE x2
ACAL1427 | lotA-schema-gabarits-bureau | fiche incomplète, onglet Schéma dans le panneau latéral d'Avancé : cinq étages lisibles à  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-schema-gabarits-bureau-003-ACAL1427.png | NON PROUVE
ACAL1427 | lotA-schema-gabarits-bureau | même écran en thème sombre, à côté de Schema.dc.html | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-schema-gabarits-bureau-004-ACAL1427.png | NON PROUVE
ACAL1432 | lotA-schema-gabarits-bureau | pan actif tracé : « Poser une zone depuis ce gabarit » pose la bande de 1,2 m le long de l | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-schema-gabarits-bureau-002-ACAL1432.png | donnee absente
ACAL1433 | lotA-schema-gabarits-bureau | Expert : « Gabarit de votre société » ne parle que de la souche (0,9 x 0,6) ; la bande 1,2 | FAIL | FAIL | acc-p1/captures/lotA-schema-gabarits-bureau-001-ACAL1433.png | donnee absente
ACAL1435 | lotA-toit-1931-bureau | Expert : « ? » ouvre l'aide, « Ctrl + D Dupliquer l'obstacle sélectionné », Échap ferme | PASS | PASS | acc-p1/captures/lotA-toit-1931-bureau-005-ACAL1435.png | PROUVE x2
ACAL1435 | lotA-toit-1931-bureau | Guidé : « ? » ouvre l'aide, « Ctrl + D Dupliquer l'obstacle sélectionné », Échap ferme | PASS | PASS | acc-p1/captures/lotA-toit-1931-bureau-003-ACAL1435.png | PROUVE x2
ACAL1436 | lotA-toit-1931-bureau | champ « Heure solaire de l'image » : « 10,5 » + Tab donne « 10 h 30 » ; « abc » refusé | PASS | PASS | acc-p1/captures/lotA-toit-1931-bureau-010-ACAL1436.png | PROUVE x2
ACAL1437 | lotA-devis-champ-sol-bureau | Expert, « Générer le devis » de la barre : la demande part ou un message dit pourquoi | PASS | PASS | acc-p1/captures/lotA-devis-champ-sol-bureau-005-ACAL1437.png | PROUVE x2
ACAL1437 | sonde18-bureau | 1941 Expert : « Générer le devis » de la barre part ou dit pourquoi | PASS | PASS | acc-p1/bis/captures/sonde18-bureau-004-ACAL1437.png | PROUVE x2
ACAL1438 | lotA-toit-1931-bureau | Guidé : pas d'« Exporter la 3D (glTF) » ni « Vidéo 10 s » ; clic Expert : ils apparaissent | PASS | PASS | acc-p1/captures/lotA-toit-1931-bureau-004-ACAL1438.png | PROUVE x2
ACAL1440 | lotA-devis-champ-sol-bureau | devis d'un champ au sol non composable : le serveur répond 409 et l'écran le dit en frança | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-devis-champ-sol-bureau-006-ACAL1440.png | donnee absente
ACAL1442 | lotA-toit-1931-bureau | deux pans Expert 1440x900 : boutons >= 44 px, sans chevauchement dans #rp9-areas-window | FAIL | FAIL | acc-p1/captures/lotA-toit-1931-bureau-009-ACAL1442.png | FAIL, voir tri
ACAL1442 | lotA-toit-1931-bureau | deux pans Expert 1440x900 en thème sombre : étiquettes et boutons lisibles | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-toit-1931-bureau-015-ACAL1442.png | NON PROUVE
ACAL1443 | lotA-toit-1931-bureau | champs « Date de la photo » : bordure, fond, 44 px de haut | PASS | PASS | acc-p1/captures/lotA-toit-1931-bureau-008-ACAL1443.png | PROUVE x2
ACAL1443 | lotA-toit-1931-bureau | onglet Plan importé : sélecteur de fichier « Choisir un fichier » lisible | PASS | PASS | acc-p1/captures/lotA-toit-1931-bureau-011-ACAL1443.png | PROUVE x2
ACAL1444 | lotA-toit-1931-bureau | Course du soleil : diagramme >= 200 px de haut, étiquettes >= 12 px, axe gradué 0/30/60/90 | PASS | PASS | acc-p1/captures/lotA-toit-1931-bureau-012-ACAL1444.png | PROUVE x2
ACAL1445 | lotA-toit-1931-bureau | étape Toit 1440x900 clair : carte pente (pastille de fond, boussole) à côté de Main.dc.htm | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-toit-1931-bureau-001-ACAL1445.png | NON PROUVE
ACAL1445 | lotA-toit-1931-bureau | étape Toit 1440x900 sombre à côté de ToitSombre.dc.html | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-toit-1931-bureau-016-ACAL1445.png | NON PROUVE
ACAL1446 | lotA-toit-1931-bureau | onglet Détection du toit : case d'un obstacle proposé, zone cliquable >= 44 x 44 (détectio | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotA-toit-1931-bureau-014-ACAL1446.png | NON PROUVE
ACAL1447 | lotA-toit-1931-bureau | hauteur du bâtiment « 6 m (mesurée au télémètre) », jamais « supposée » quand elle est sai | FAIL | FAIL | acc-p1/captures/lotA-toit-1931-bureau-013-ACAL1447.png | donnee absente
ACAL1500 | lotB-panneaux-guide-bureau | GET cible-factures/ d'un lead industriel : cible_factures null et refus « étude C&I » | FAIL | FAIL | acc-p1/captures/lotB-panneaux-guide-bureau-001-ACAL1500.png | DEFAUT
ACAL1500 | lotB-panneaux-guide-bureau | GET cible-factures/ d'un lead résidentiel : clé refus vide | PASS | PASS | acc-p1/captures/lotB-panneaux-guide-bureau-002-ACAL1500.png | PROUVE x2
ACAL1502 | lotB-panneaux-guide-bureau | Toit étroit : carte Recommandé « 1 panneau · 0,71 kWc » avec « sur 6 nécessaires », jamais | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-panneaux-guide-bureau-006-ACAL1502.png | donnee absente
ACAL1506 | lotB-electrique-lecture-bureau | « Régler » du point Chutes? de tension des câbles ouvre l'onglet cheminement-cables | PASS | PASS | acc-p1/captures/lotB-electrique-lecture-bureau-002-ACAL1506.png | PROUVE x2
ACAL1506 | lotB-electrique-lecture-bureau | « Régler » du point Dossier électrique ouvre l'onglet verdict-electrique | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-lecture-bureau-001-ACAL1506.png | NON PROUVE
ACAL1506 | lotB-electrique-lecture-bureau | « Régler » du point Terre et protections ouvre l'onglet decisions-electriques | PASS | PASS | acc-p1/captures/lotB-electrique-lecture-bureau-003-ACAL1506.png | PROUVE x2
ACAL1507 | lotB-panneaux-guide-bureau | GET schema-unifilaire.pdf/ : un PDF est servi, au format A3 | FAIL | FAIL | acc-p1/captures/lotB-panneaux-guide-bureau-003-ACAL1507.png | donnee absente
ACAL1509 | lotB-electrique-dossiers-bureau | « Les équiper » : phrase « 6 modules ombrés pourraient recevoir un optimiseur », bloquants | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-dossiers-bureau-012-ACAL1509.png | donnee absente
ACAL1510 | lotB-panneaux-guide-bureau | 4 pans : « Le plus de panneaux » = un nombre ou « Aucun module : cause », console propre | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-panneaux-guide-bureau-005-ACAL1510.png | donnee absente
ACAL1511 | lotB-expert-toit-documents-bureau | Champ au sol 30 × 22 m : « 93,72 kWc » et « 56,3 % » lisibles, les cinq chiffres sans chev | PASS | PASS | acc-p1/captures/lotB-expert-toit-documents-bureau-004-ACAL1511.png | PROUVE x2
ACAL1512 | lotB-electrique-dossiers-bureau | GET raccordement/ : régime jugé avec 1 phase, source « saisie — phases (Saisies électrique | FAIL | FAIL | acc-p1/captures/lotB-electrique-dossiers-bureau-001-ACAL1512.png | donnee absente
ACAL1512 | lotB-electrique-dossiers-bureau | Onglet Raccordement réseau : plus de « Le nombre de phases du branchement n'est pas saisi  | FAIL | FAIL | acc-p1/captures/lotB-electrique-dossiers-bureau-002-ACAL1512.png | donnee absente
ACAL1513 | lotB-expert-toit-documents-bureau | Tableau Site : « 124,96 kWc » et « 139,36 kWc » lisibles, sans défilement horizontal | FAIL | FAIL | acc-p1/captures/lotB-expert-toit-documents-bureau-001-ACAL1513.png | donnee absente
ACAL1514 | lotB-panneaux-guide-bureau | Après clic sur « Couvrir la facture » : la carte garde « ≈ 63 % de la consommation » | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-panneaux-guide-bureau-009-ACAL1514.png | donnee absente
ACAL1514 | lotB-panneaux-guide-bureau | Plein toit : « Le plus de panneaux » = « 20 panneaux · 14,20 kWc » à l'ouverture | FAIL | FAIL | acc-p1/captures/lotB-panneaux-guide-bureau-007-ACAL1514.png | donnee absente
ACAL1514 | lotB-panneaux-guide-bureau | … et après rechargement de la page | FAIL | FAIL | acc-p1/captures/lotB-panneaux-guide-bureau-008-ACAL1514.png | donnee absente
ACAL1517 | lotB-panneaux-guide-bureau | Lead industriel : « La taille se décide par l'étude C&I de l'écran devis. », sans lien « R | FAIL | FAIL | acc-p1/captures/lotB-panneaux-guide-bureau-004-ACAL1517.png | DEFAUT
ACAL1520 | lotB-expert-pose-bureau | Bandeau de « Déplacer les panneaux » et pastille lisent « 3,55 kWc » pour 5 panneaux | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-002-ACAL1520.png | donnee absente
ACAL1521 | lotB-expert-pose-bureau | Alignement « Droite » puis Ctrl+Z : la liste revient ; à la réouverture d'une pose centrée | FAIL | FAIL | acc-p1/bis/captures/lotB-expert-pose-bureau-004-ACAL1521.png | donnee absente
ACAL1522 | lotB-expert-pose-bureau | Groupe « Structure et pose » (châssis, coupures, portée) visible SANS activer « Déplacer l | FAIL | FAIL | acc-p1/bis/captures/lotB-expert-pose-bureau-001-ACAL1522.png | donnee absente
ACAL1523 | lotB-expert-pose-bureau | Châssis 2 / 10 / 0,03 : la note dit « N châssis de 2 × 10 posés » (non enregistré) | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-003-ACAL1523.png | donnee absente
ACAL1523 | lotB-expert-pose-bureau | Châssis 2 × 10 enregistré sur 1968, rechargé : la note dit « N châssis de 2 × 10 posés » | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-014-ACAL1523.png | donnee absente
ACAL1524 | lotB-expert-pose-bureau | « Déplacer les panneaux » grisé (contraste ≥ 3:1), motif écrit sous lui | PASS | PASS | acc-p1/bis/captures/lotB-expert-pose-bureau-005-ACAL1524.png | PROUVE x2
ACAL1525 | lotB-expert-pose-bureau | « Comparer les poses » dans 320 px : kWh/an et % du besoin sans défilement horizontal ; «  | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-006-ACAL1525.png | donnee absente
ACAL1526 | lotB-expert-pose-bureau | Seuil 98 % : la note sous « Panneaux nécessaires » dit « 3 posés / 6 cible — 4 emplacement | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-007-ACAL1526.png | donnee absente
ACAL1527 | lotB-expert-pose-bureau | « Appliquer ces réglages à… » sur Zone 1 → 2 pans : boîte nommant Zone 2 / Zone 3 ; Ctrl+Z | FAIL | FAIL | acc-p1/bis/captures/lotB-expert-pose-bureau-010-ACAL1527.png | script faux
ACAL1528 | lotB-expert-pose-bureau | Ctrl+clic sur 2 panneaux, Ctrl+C, Ctrl+V : une seule note « Collé — 2 panneaux », 6 → 8 pa | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-011-ACAL1528.png | donnee absente
ACAL1530 | lotB-expert-pose-bureau | Seuil 98 % : « Personnaliser la disposition » reste présent, ou une phrase dit pourquoi | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-008-ACAL1530.png | donnee absente
ACAL1531 | lotB-expert-toit-documents-bureau | Calepinage sans devis, rail à 300 mm : alerte « Rail à 300 mm du bord, hors de la zone de  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-expert-toit-documents-bureau-003-ACAL1531.png | NON PROUVE
ACAL1533 | lotB-expert-pose-bureau | Clic sur « Portrait : N panneaux » : le nombre annoncé est le nombre posé, la ligne est ma | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-009-ACAL1533.png | donnee absente
ACAL1534 | lotB-expert-toit-documents-bureau | Carte « Plan de lestage / PDF » : « Aperçu » et « Télécharger », mention de source en une  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-expert-toit-documents-bureau-002-ACAL1534.png | NON PROUVE
ACAL1535 | lotB-electrique-dossiers-bureau | Import d'un plan valide : le résumé dit « À compléter » (ou « Bloquant : 1 »), pas « Verdi | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-dossiers-bureau-007-ACAL1535.png | donnee absente
ACAL1536 | lotB-electrique-lecture-bureau | « Raccorder automatiquement » sans module : phrase « Choisissez d'abord le module de ce to | FAIL | FAIL | acc-p1/captures/lotB-electrique-lecture-bureau-015-ACAL1536.png | donnee absente
ACAL1536 | sonde17-bureau | 1969 sans module : « Raccorder automatiquement » dit de choisir le module | FAIL | FAIL | acc-p1/captures/sonde17-bureau-003-ACAL1536.png | donnee absente
ACAL1537 | lotB-electrique-lecture-bureau | Compatibilité du matériel : « Imp 17,6 A > courant d'entrée admissible 13,5 A : ce panneau | FAIL | FAIL | acc-p1/captures/lotB-electrique-lecture-bureau-004-ACAL1537.png | donnee absente
ACAL1538 | lotB-electrique-lecture-bureau | Ratio 1,42 / 0,71 : un seul verdict « Non jugé : aucune fourchette réglée », aucun « dans  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-lecture-bureau-010-ACAL1538.png | NON PROUVE
ACAL1539 | lotB-electrique-lecture-bureau | Dossier 1934 : rail, pastille et ligne « Dossier électrique » au même compte | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-lecture-bureau-012-ACAL1539.png | NON PROUVE
ACAL1539 | lotB-electrique-lecture-bureau | Dossier 1975 : rail, pastille et ligne « Dossier électrique » au même compte | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-lecture-bureau-013-ACAL1539.png | NON PROUVE
ACAL1539 | lotB-electrique-lecture-bureau | Dossier 1977 : rail, pastille et ligne « Dossier électrique » au même compte | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-lecture-bureau-014-ACAL1539.png | NON PROUVE
ACAL1540 | lotB-electrique-lecture-bureau | Affectation des chaînes (« Modifier une chaîne ») : la phrase « Aucune norme électrique… o | FAIL | FAIL | acc-p1/captures/lotB-electrique-lecture-bureau-005-ACAL1540.png | donnee absente
ACAL1540 | lotB-electrique-lecture-bureau | Cheminement & câbles : la même phrase une seule fois | FAIL | FAIL | acc-p1/captures/lotB-electrique-lecture-bureau-006-ACAL1540.png | donnee absente
ACAL1540 | lotB-electrique-lecture-bureau | Contrôle rapide d'une chaîne : la même phrase une seule fois | FAIL | FAIL | acc-p1/captures/lotB-electrique-lecture-bureau-007-ACAL1540.png | donnee absente
ACAL1541 | lotB-electrique-dossiers-bureau | Bouton « Choisir un fichier » : hauteur ≥ 44 px, aucun texte anglais du navigateur | PASS | PASS | acc-p1/captures/lotB-electrique-dossiers-bureau-005-ACAL1541.png | PROUVE x2
ACAL1542 | lotB-electrique-dossiers-bureau | Import de plan-fautif.csv : « Ligne 6 » et « corrigez le fichier » | FAIL | FAIL | acc-p1/captures/lotB-electrique-dossiers-bureau-006-ACAL1542.png | donnee absente
ACAL1544 | lotB-electrique-lecture-bureau | Tension par temps froid : « 4,18 °C » et « 18,59 A » | PASS | PASS | acc-p1/captures/lotB-electrique-lecture-bureau-011-ACAL1544.png | PROUVE x2
ACAL1545 | lotB-electrique-lecture-bureau | POST controle-chaine/ (22 modules, −5 °C) : « Voc à froid 1 142,3 V pour 1 100 V » et « 70 | FAIL | FAIL | acc-p1/captures/lotB-electrique-lecture-bureau-009-ACAL1545.png | FAIL, voir tri
ACAL1546 | lotB-electrique-lecture-bureau | Contrôle rapide 22 modules à −5 °C : un seul bloc rouge « Trop haut : 1 142 V — … (1 100 V | PASS | PASS | acc-p1/captures/lotB-electrique-lecture-bureau-008-ACAL1546.png | PROUVE x2
ACAL1547 | lotB-electrique-dossiers-bureau | Pan 1 « Aller-retour » + point de collecte « Module n° 14 » : relu après rechargement | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-dossiers-bureau-013-ACAL1547.png | donnee absente
ACAL1548 | lotB-electrique-dossiers-bureau | Gabarit d'essai : « Vérifié le 19/10/2025 » visible | FAIL | FAIL | acc-p1/captures/lotB-electrique-dossiers-bureau-004-ACAL1548.png | donnee absente
ACAL1549 | lotB-electrique-dossiers-bureau | Proposition « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) » + bou | FAIL | FAIL | acc-p1/captures/lotB-electrique-dossiers-bureau-003-ACAL1549.png | donnee absente
ACAL1550 | lotB-electrique-dossiers-bureau | Liste « Non renseigné / Oui / Non » : choisir « Oui », enregistrer, recharger → « Oui » re | FAIL | FAIL | acc-p1/captures/lotB-electrique-dossiers-bureau-010-ACAL1550.png | prouve par sonde
ACAL1550 | sonde18-bureau | 1992 : arrêt rapide « Oui » enregistré, relu après rechargement | PASS | PASS | acc-p1/bis/captures/sonde18-bureau-003-ACAL1550.png | PROUVE x2
ACAL1551 | lotB-electrique-dossiers-bureau | Schéma : bloc « Coupure d'urgence DC (arrêt rapide) » légendé « décision société » | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-dossiers-bureau-011-ACAL1551.png | donnee absente
ACAL1552 | lotB-expert-pose-bureau | Enregistrer 42 panneaux, recharger : 42 dessinés, ou « Disposition recalculée à l'ouvertur | FAIL | FAIL | acc-p1/bis/captures/lotB-expert-pose-bureau-013-ACAL1552.png | NON PROUVE
ACAL1552 | lotB-expert-pose-bureau | « Remplir » sur 1970 : compteur 42 (état local, non enregistré) | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotB-expert-pose-bureau-012-ACAL1552.png | NON PROUVE
ACAL1553 | lotB-electrique-dossiers-bureau | Tension par temps froid, calepinage Casablanca | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-dossiers-bureau-008-ACAL1553.png | donnee absente
ACAL1553 | lotB-electrique-dossiers-bureau | Tension par temps froid, calepinage Fès | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotB-electrique-dossiers-bureau-009-ACAL1553.png | donnee absente
ACAL1602 | lotC-resultats-bureau | P50 de tête = modules raccordés seuls (≈ 10 419 kWh, pas 13 053) ; hors_chaine servi | FAIL | FAIL | acc-p1/captures/lotC-resultats-bureau-002-ACAL1602.png | donnee absente
ACAL1602 | lotC-resultats-bureau | alerte « 4 panneaux ne sont raccordés à aucun onduleur » + « Production comptée sur 9 des  | FAIL | FAIL | acc-p1/captures/lotC-resultats-bureau-003-ACAL1602.png | donnee absente
ACAL1602 | lotC-resultats-bureau | la cascade finit sur le p50 des 9 modules (kwh_apres de la dernière étape ≈ p50, ±3 %) | PASS | PASS | acc-p1/captures/lotC-resultats-bureau-005-ACAL1602.png | PROUVE x2
ACAL1602 | lotC-resultats-bureau | le chiffre de tête de l’écran = le p50 servi | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-resultats-bureau-004-ACAL1602.png | donnee absente
ACAL1602 | lotC-resultats-bureau | ratio DC/AC calculé sur les 9 modules (9 × 710 W / 5 kW ≈ 1,28) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-resultats-bureau-007-ACAL1602.png | donnee absente
ACAL1602 | lotC-resultats-bureau | tuile / histogramme d’écrêtage lus à l’écran (repère incertain) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-resultats-bureau-006-ACAL1602.png | donnee absente
ACAL1603 | lotC-consommation-bureau | consommation.total_kwh ≈ 12 197,68 + 1 752 ; charge[0] ≈ 1 752 ; somme du profil mensuel = | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-consommation-bureau-002-ACAL1603.png | donnee absente
ACAL1603 | lotC-consommation-bureau | onglet Production : « Charges ajoutées : 1 752 kWh/an » = la valeur servie | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-consommation-bureau-003-ACAL1603.png | donnee absente
ACAL1603 | lotC-consommation-bureau | rapport d’étude : « Consommation et hypothèses » imprime les mêmes chiffres | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-consommation-bureau-004-ACAL1603.png | donnee absente
ACAL1604 | lotC-consommation-bureau | API : heures sans import (batterie, autoconsommation) et heures écrêtées ≤ 8 760 | PASS | PASS | acc-p1/captures/lotC-consommation-bureau-006-ACAL1604.png | PROUVE x2
ACAL1604 | lotC-consommation-bureau | Batterie : « Heures sans import réseau » ≤ 8 760 à l’écran | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-consommation-bureau-005-ACAL1604.png | donnee absente
ACAL1604 | lotC-consommation-bureau | hors réseau : heures_defaillantes annuelles ≤ 8 760 et heures mensuelles ≤ 744 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-consommation-bureau-007-ACAL1604.png | donnee absente
ACAL1605 | lotC-resultats-bureau | écrêtage : entree.distribution.energie_ecretee_kwh ≈ perte_kwh de l’étape (pas ×10) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-resultats-bureau-008-ACAL1605.png | NON PROUVE
ACAL1607 | lotC-resultats-bureau | plus de « poste forfaitaire conservé » à l’écran | PASS | PASS | acc-p1/captures/lotC-resultats-bureau-011-ACAL1607.png | PROUVE x2
ACAL1607 | lotC-resultats-bureau | « Chaleur des panneaux » ne figure plus dans « Pour un résultat complet » | PASS | PASS | acc-p1/captures/lotC-resultats-bureau-010-ACAL1607.png | PROUVE x2
ACAL1607 | lotC-resultats-bureau | étape thermique appliquée, provenance fiche/société, perte non nulle, sans « absent de la  | PASS | PASS | acc-p1/captures/lotC-resultats-bureau-009-ACAL1607.png | PROUVE x2
ACAL1610 | lotC-toit-expert-bureau | page rechargée, grille rouverte : trois mois et unité relus, barres revenues | FAIL | FAIL | acc-p1/bis/captures/lotC-toit-expert-bureau-003-ACAL1610.png | NON PROUVE
ACAL1610 | lotC-toit-expert-bureau | un 4e mois s’ajoute aux trois sans les effacer (après rechargement) | FAIL | FAIL | acc-p1/bis/captures/lotC-toit-expert-bureau-004-ACAL1610.png | NON PROUVE
ACAL1613 | lotC-panneaux-documents-bureau | 2012 : chaque carte porte « ≈ N % de la consommation » (capture à côté de Panneaux.dc.html | FAIL | FAIL | acc-p1/captures/lotC-panneaux-documents-bureau-002-ACAL1613.png | ecart dit
ACAL1613 | lotC-panneaux-documents-bureau | 2012 : « le devis annonce N % (méthode du devis) » sur la carte recommandée si l’écart dép | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-panneaux-documents-bureau-003-ACAL1613.png | ecart dit
ACAL1613 | lotC-panneaux-documents-bureau | 2291 : chaque carte porte « ≈ N % de la consommation » (capture à côté de Panneaux.dc.html | PASS | PASS | acc-p1/captures/lotC-panneaux-documents-bureau-004-ACAL1613.png | PROUVE x2
ACAL1613 | lotC-panneaux-documents-bureau | 2291 : « le devis annonce N % (méthode du devis) » sur la carte recommandée si l’écart dép | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-panneaux-documents-bureau-005-ACAL1613.png | ecart dit
ACAL1614 | lotC-panneaux-documents-bureau | CSV horaire : ligne « Pas de temps : jour » en pluriannuel, absente en année type | FAIL | FAIL | acc-p1/captures/lotC-panneaux-documents-bureau-007-ACAL1614.png | script faux
ACAL1614 | lotC-panneaux-documents-bureau | carte « Série horaire (CSV) » : aide « au pas du jour en météo pluriannuelle » | PASS | PASS | acc-p1/captures/lotC-panneaux-documents-bureau-006-ACAL1614.png | PROUVE x2
ACAL1615 | lotC-panneaux-documents-bureau | documents/ : rapport_ombrage.disponible = true ; bouton « Rapport d’ombrage » actif ; PDF  | FAIL | FAIL | acc-p1/captures/lotC-panneaux-documents-bureau-009-ACAL1615.png | donnee absente
ACAL1616 | lotC-panneaux-documents-bureau | PDF pertes en 5 postes : aucun motif interne, pourcentages à une décimale, une page | PASS | PASS | acc-p1/captures/lotC-panneaux-documents-bureau-008-ACAL1616.png | PROUVE x2
ACAL1618 | lotC-toit-expert-bureau | 12 000 kWh/an tapés puis Tab : maximum ≥ 10 panneaux, orientation dite dans la phrase | FAIL | FAIL | acc-p1/bis/captures/lotC-toit-expert-bureau-001-ACAL1618.png | ecart bas
ACAL1618 | lotC-toit-expert-bureau | 5 000 kWh/an tapés puis Tab : 5 panneaux | PASS | PASS | acc-p1/bis/captures/lotC-toit-expert-bureau-002-ACAL1618.png | PROUVE x2
ACAL1619 | lotC-resultats-bureau | la ligne « Chaleur des panneaux » ouvre les Réglages simulation (ligne des coefficients pa | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-resultats-bureau-014-ACAL1619.png | NON PROUVE
ACAL1619 | lotC-resultats-bureau | le nombre annoncé = lignes listées (+ « et N autres » avec « Voir les étapes ») | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-resultats-bureau-012-ACAL1619.png | NON PROUVE
ACAL1619 | lotC-resultats-bureau | « Démarrage rapide » : phrase du décompte lue (à comparer à la page Démarrage rapide) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-resultats-bureau-013-ACAL1619.png | NON PROUVE
ACAL1621 | lotC-panneaux-documents-bureau | « Joindre la carte de chaleur » : état du bouton lu, clic non rejoué (dépose une image) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotC-panneaux-documents-bureau-010-ACAL1621.png | NON PROUVE
ACAL1673 | lotC-consommation-bureau | état de la météo de la société lu sur 2028 (jamais changé par le script) | PASS | PASS | acc-p1/captures/lotC-consommation-bureau-001-ACAL1673.png | PROUVE x2
ACAL1673 | lotC-panneaux-documents-bureau | état de la météo de la société lu sur 2291 (jamais changé par le script) | PASS | PASS | acc-p1/captures/lotC-panneaux-documents-bureau-001-ACAL1673.png | PROUVE x2
ACAL1673 | lotC-resultats-bureau | état de la météo de la société lu sur 2291 (jamais changé par le script) | PASS | PASS | acc-p1/captures/lotC-resultats-bureau-001-ACAL1673.png | PROUVE x2
ACAL1700 | lotD-pdf-api-bureau | champ au sol de 50 modules de 720 W, catalogue à 710 W : POST generer-devis refusé en 409  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-pdf-api-bureau-013-ACAL1700.png | NON PROUVE
ACAL1701 | lotD-pdf-api-bureau | rapport d'étude 2012 : « Productible spécifique » en borne haute, jamais un nombre nu, pol | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-pdf-api-bureau-001-ACAL1701.png | donnee absente
ACAL1702 | lotD-documents-etape-bureau | Documents 2030 sans simulation : carte du rapport grisée avec un motif (ou rapport servi,  | PASS | PASS | acc-p1/captures/lotD-documents-etape-bureau-002-ACAL1702.png | PROUVE x2
ACAL1702 | lotD-pdf-api-bureau | rapport 2030 sans simulation : jamais « Production non simulée » en page 3 (sinon la carte | PASS | PASS | acc-p1/captures/lotD-pdf-api-bureau-002-ACAL1702.png | PROUVE x2
ACAL1703 | lotD-documents-etape-bureau | Documents 2291 : « Régler » de « Matériel électrique désigné » ouvre l'onglet materiel-ele | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-documents-etape-bureau-006-ACAL1703.png | NON PROUVE
ACAL1703 | lotD-documents-etape-bureau | Documents 2291 : « Régler » de « Obstacles dans leur pan » ouvre le Toit (objets du site) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-documents-etape-bureau-005-ACAL1703.png | NON PROUVE
ACAL1703 | lotD-documents-etape-bureau | Documents 2291 : « Régler » de « ligne des pertes » ouvre les réglages de calepinage à la  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-documents-etape-bureau-007-ACAL1703.png | NON PROUVE
ACAL1704 | lotD-atelier-1899-bureau | Documents 2291 : « Matériel électrique désigné » dit « Fiche incomplète : tension au point | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-atelier-1899-bureau-001-ACAL1704.png | NON PROUVE
ACAL1704 | lotD-atelier-1899-bureau | Documents 2291 : « Puissance des panneaux face à l'onduleur » dit « Non calculé : fiche du | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-atelier-1899-bureau-002-ACAL1704.png | NON PROUVE
ACAL1707 | lotD-ecritures-bureau | Toit 1980 : « 2 pans » puis « Enregistrer », Panneaux rouvert garde ses panneaux (jamais 1 | NON_PROUVE | FAIL | acc-p1/bis/captures/lotD-ecritures-bureau-002-ACAL1707.png | donnee absente
ACAL1708 | lotD-reglages-liste-bureau | Société au premier jour, Résultats à 4 panneaux : « Voir les valeurs » mène à /calepinage/ | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-reglages-liste-bureau-007-ACAL1708.png | donnee absente
ACAL1710 | lotD-ecritures-bureau | Expert 1980 : « Créer les variantes et comparer » ne sert aucun rendement (annualKwh, kwh, | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotD-ecritures-bureau-003-ACAL1710.png | donnee absente
ACAL1711 | lotD-pdf-api-bureau | plan de pose 1979 : 200 et composant « Marge d'échafaudage en hauteur » | FAIL | FAIL | acc-p1/captures/lotD-pdf-api-bureau-004-ACAL1711.png | donnee absente
ACAL1712 | lotD-pdf-api-bureau | plan de pose 2004 : cotes aux rives S ~ 2,27 m et E ~ 0,11 m, jamais « -0,00 » | FAIL | FAIL | acc-p1/captures/lotD-pdf-api-bureau-008-ACAL1712.png | script faux
ACAL1712 | lotD-pdf-api-bureau | plan de pose 2291 : mêmes cotes, jamais « -0,00 » | PASS | PASS | acc-p1/captures/lotD-pdf-api-bureau-009-ACAL1712.png | PROUVE x2
ACAL1714 | lotD-ecritures-bureau | Expert 1974 : deux modules cochés, variantes créées, rail « Documents » : le panneau Docum | PASS | PASS | acc-p1/bis/captures/lotD-ecritures-bureau-004-ACAL1714.png | PROUVE x2
ACAL1715 | lotD-ecritures-bureau | Société en mode météo pluriannuel, calepinage 2026 : Production sans « la chaîne ne peut p | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotD-ecritures-bureau-005-ACAL1715.png | donnee absente
ACAL1716 | lotD-pdf-api-bureau | rapport 2030 sans simulation : pages 3 et 15 sans clés techniques ni liste de pertes | PASS | PASS | acc-p1/captures/lotD-pdf-api-bureau-003-ACAL1716.png | PROUVE x2
ACAL1717 | lotD-pdf-api-bureau | plans 2004 (titre complet) et 1979, plan de câblage : x max de chaque mot <= largeur de la | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-pdf-api-bureau-007-ACAL1717.png | NON PROUVE
ACAL1718 | lotD-pdf-api-bureau | plan de pose 1979, page ombrière : poteaux P1 à P12, mots >= 9 pt | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-pdf-api-bureau-005-ACAL1718.png | NON PROUVE
ACAL1722 | lotD-pdf-api-bureau | plan de pose 1979, encart « Fixation de ce pan » sans « illisible sur le document » | FAIL | FAIL | acc-p1/captures/lotD-pdf-api-bureau-006-ACAL1722.png | donnee absente
ACAL1723 | lotD-documents-etape-bureau | Documents 2291 : carte « schéma » : Aperçu puis Télécharger servent le schéma unifilaire P | PASS | PASS | acc-p1/captures/lotD-documents-etape-bureau-004-ACAL1723.png | PROUVE x2
ACAL1723 | lotD-pdf-api-bureau | schéma unifilaire 2291 : réponse HTTP du PDF (rien n'est envoyé) | PASS | PASS | acc-p1/captures/lotD-pdf-api-bureau-010-ACAL1723.png | PROUVE x2
ACAL1724 | lotD-documents-etape-bureau | Documents 2012 : carte de la note de calcul « Conception enregistrée — il manque le calcul | FAIL | FAIL | acc-p1/captures/lotD-documents-etape-bureau-003-ACAL1724.png | donnee absente
ACAL1725 | lotD-documents-etape-bureau | Documents 2291 à 1440x900 : groupes visibles, aucun défilement interne, groupes à 0 point  | FAIL | FAIL | acc-p1/captures/lotD-documents-etape-bureau-001-ACAL1725.png | DEFAUT
ACAL1727 | lotD-atelier-1899-bureau | Clic sur « Préparer les documents » : l'étape Documents s'ouvre avec « Étape 5 sur 5 — Les | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-atelier-1899-bureau-005-ACAL1727.png | NON PROUVE
ACAL1727 | lotD-atelier-1899-bureau | Résultats 2291 : « Étape 4 sur 5 » + « Les résultats », bouton doré « Préparer les documen | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-atelier-1899-bureau-004-ACAL1727.png | NON PROUVE
ACAL1728 | lotD-atelier-1899-bureau | Panneaux guidé 2291 : un « ? » par chiffre, Entrée comme Espace l'ouvre | FAIL | FAIL | acc-p1/captures/lotD-atelier-1899-bureau-006-ACAL1728.png | a verifier
ACAL1728 | lotD-atelier-1899-bureau | Panneaux guidé 2291 : « Personnaliser la disposition » ouvre l'alignement des rangées avec | FAIL | FAIL | acc-p1/captures/lotD-atelier-1899-bureau-007-ACAL1728.png | script faux
ACAL1729 | lotD-atelier-1899-bureau | Documents 2291 : Tab jusqu'au « ? » de « Pentes et faces confirmées », Entrée l'ouvre (ari | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-atelier-1899-bureau-003-ACAL1729.png | NON PROUVE
ACAL1730 | lotD-atelier-1899-bureau | En-tête expert 2291 : le titre est le nom du lead (jamais « Calepinage 2291 — … »), 16 px  | PASS | PASS | acc-p1/captures/lotD-atelier-1899-bureau-009-ACAL1730.png | PROUVE x2
ACAL1730 | lotD-atelier-1899-bureau | En-tête guidé 2291 : le titre est le nom du lead (jamais « Calepinage 2291 — … »), 16 px g | PASS | PASS | acc-p1/captures/lotD-atelier-1899-bureau-008-ACAL1730.png | PROUVE x2
ACAL1731 | lotD-atelier-1899-bureau | Quitté au Toit, la réouverture de /calepinage/2291 (sans paramètre) retombe sur Toit | PASS | PASS | acc-p1/captures/lotD-atelier-1899-bureau-014-ACAL1731.png | PROUVE x2
ACAL1735 | lotD-ecritures-bureau | Toit 1980 (deux pans à 22°) : « Confirmer » puis « Prêt à envoyer ? » sans « la pente (22° | PASS | PASS | acc-p1/bis/captures/lotD-ecritures-bureau-001-ACAL1735.png | PROUVE x2
ACAL1736 | lotD-reglages-liste-bureau | Réglages de simulation : la ligne « arrêts / Uc / Uv » est une table lisible, source « Sai | PASS | PASS | acc-p1/captures/lotD-reglages-liste-bureau-001-ACAL1736.png | PROUVE x2
ACAL1737 | lotD-atelier-1899-bureau | Calepinage 2291, phrase « Réglages simulation › Site & imagerie » et clic vers #site | FAIL | FAIL | acc-p1/captures/lotD-atelier-1899-bureau-011-ACAL1737.png | FAIL, voir tri
ACAL1737 | sonde17-bureau | 2291 : le lien « Réglages simulation › Site & imagerie » mène à la section #site | PASS | PASS | acc-p1/captures/sonde17-bureau-001-ACAL1737.png | PROUVE x2
ACAL1738 | lotD-ecritures-bureau | Documents 1939 (lead sans facture) : le cadre « Confirmer et générer » dit la phrase une s | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotD-ecritures-bureau-006-ACAL1738.png | donnee absente
ACAL1739 | lotD-atelier-1899-bureau | Avancé 2291, panneau Inclinaison : un seul chiffre (22°), pas de « Recommandé 29° » | FAIL | FAIL | acc-p1/captures/lotD-atelier-1899-bureau-012-ACAL1739.png | donnee absente
ACAL1740 | lotD-atelier-1899-bureau | Expert 2291, onglet « Fiches équipements » : « Fiches incomplètes » en français, sans noct | PASS | PASS | acc-p1/captures/lotD-atelier-1899-bureau-013-ACAL1740.png | PROUVE x2
ACAL1741 | lotD-expert-bureau | Production 2018, détails statistiques : le « ? » du P90 dit « Cette valeur n'est pas publi | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-expert-bureau-002-ACAL1741.png | NON PROUVE
ACAL1742 | lotD-expert-bureau | Économie 2012 : le « ? » de l'horizon dit « 25 ans » | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-expert-bureau-004-ACAL1742.png | NON PROUVE
ACAL1743 | lotD-expert-bureau | Cheminement & câbles 2018 : « Ce que le serveur n'a pas pu calculer » commence par « Chemi | FAIL | FAIL | acc-p1/captures/lotD-expert-bureau-003-ACAL1743.png | script faux
ACAL1744 | lotD-pdf-api-bureau | rapport d'étude 2012 : mois en lettres, origine lisible, sans « layout » | FAIL | FAIL | acc-p1/captures/lotD-pdf-api-bureau-011-ACAL1744.png | script faux
ACAL1744 | lotD-pdf-api-bureau | rapport d'étude 2291 : mois en lettres, origine lisible, sans « layout » | FAIL | FAIL | acc-p1/captures/lotD-pdf-api-bureau-012-ACAL1744.png | script faux
ACAL1745 | lotD-telephone | Téléphone 2004 : bannière GPS du lead, boutons « Recentrer… » et « En savoir plus » sans c | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-telephone-001-ACAL1745.png | donnee absente
ACAL1746 | lotD-expert-bureau | Expert 1974, étape Panneaux : quatre cartes chiffrées sur deux lignes de deux, libellés en | PASS | PASS | acc-p1/captures/lotD-expert-bureau-001-ACAL1746.png | PROUVE x2
ACAL1747 | lotD-reglages-liste-bureau | Liste en chargement, thème clair : axe `color-contrast` sans violation sur `main` | PASS | PASS | acc-p1/captures/lotD-reglages-liste-bureau-005-ACAL1747.png | PROUVE x2
ACAL1749 | lotD-reglages-liste-bureau | Liste : la carte du dossier 2079 ne dit jamais « 0,00 kWc » | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotD-reglages-liste-bureau-004-ACAL1749.png | NON PROUVE
ACAL1749 | lotD-reglages-liste-bureau | Panneaux 2079 (148 panneaux, modules[] vide) : jamais « 0,00 kWc » | PASS | PASS | acc-p1/captures/lotD-reglages-liste-bureau-003-ACAL1749.png | PROUVE x2
ACAL1750 | lotD-reglages-liste-bureau | GET calepinages/ : `client_apercu` = { id, nom } sans clé `ville` | PASS | PASS | acc-p1/captures/lotD-reglages-liste-bureau-002-ACAL1750.png | PROUVE x2
ACAL1800 | lotE-atelier-bureau | jetons --cal-* en thème clair (papier #f5f4f0, actif #0c1335, action #e2b54a) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-004-ACAL1800.png | PROUVE x2
ACAL1800 | lotE-atelier-themes | jetons --cal-* en thème sombre (lecture, à comparer à la table des jetons sombres) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-themes-019-ACAL1800.png | NON PROUVE
ACAL1801 | lotE-atelier-bureau | bandeau flottant 16,16 1408×56 rayon 16 (Toit) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-005-ACAL1801.png | PROUVE x2
ACAL1801 | lotE-atelier-bureau | carte #rp9-map plein cadre 1440×900 (Toit) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-008-ACAL1801.png | PROUVE x2
ACAL1801 | lotE-atelier-bureau | fond papier --cal-papier derrière Documents | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-044-ACAL1801.png | PROUVE x2
ACAL1801 | lotE-atelier-bureau | fond papier --cal-papier derrière Résultats | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-032-ACAL1801.png | PROUVE x2
ACAL1801 | lotE-atelier-bureau | panneau 1040,88 384×796 rayon 20 (Panneaux) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-018-ACAL1801.png | PROUVE x2
ACAL1801 | lotE-atelier-bureau | panneau 1040,88 384×796 rayon 20 (Toit) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-007-ACAL1801.png | PROUVE x2
ACAL1801 | lotE-atelier-bureau | panneau 1040,88 384×796 rayon 20 (Électrique) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-024-ACAL1801.png | PROUVE x2
ACAL1801 | lotE-atelier-bureau | pièces flottantes opaques (bandeau et rail, alpha 1) | FAIL | FAIL | acc-p1/captures/lotE-atelier-bureau-009-ACAL1801.png | script faux
ACAL1801 | lotE-atelier-bureau | rail flottant 76 px de large (Toit) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-006-ACAL1801.png | PROUVE x2
ACAL1802 | lotE-atelier-bureau | tuile active du rail 60×64 rayon 14, fond bleu nuit #0c1335 (Toit) | FAIL | FAIL | acc-p1/captures/lotE-atelier-bureau-010-ACAL1802.png | script faux
ACAL1802 | lotE-atelier-bureau | un seul aplat or --cal-action à l'écran (Panneaux) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-019-ACAL1802.png | PROUVE x2
ACAL1802 | lotE-atelier-bureau | un seul aplat or --cal-action à l'écran (Toit) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-012-ACAL1802.png | PROUVE x2
ACAL1802 | lotE-atelier-bureau | « Générer le devis » bleu nuit 140×40 rayon 11 (Toit) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-011-ACAL1802.png | PROUVE x2
ACAL1802 | lotE-atelier-themes | sombre : tuile active du rail et « Générer le devis » (mesures lues) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-themes-021-ACAL1802.png | NON PROUVE
ACAL1802 | lotE-atelier-themes | sombre : un seul aplat --cal-action à l'écran | FAIL | FAIL | acc-p1/captures/lotE-atelier-themes-020-ACAL1802.png | script faux
ACAL1803 | lotE-atelier-bureau | bouton de pied 340×52 rayon 14, 15 px / 700, ombre dorée (Toit) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-014-ACAL1803.png | PROUVE x2
ACAL1803 | lotE-atelier-bureau | en-tête du panneau lu seulement par lecteur d'écran sur Résultats | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-033-ACAL1803.png | PROUVE x2
ACAL1803 | lotE-atelier-bureau | progression en 5 traits, « Étape 1 sur 5 » 12 px, titre 24 px Archivo (Toit) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-013-ACAL1803.png | PROUVE x2
ACAL1803 | lotE-atelier-bureau | « Étape 2 sur 5 », bouton de pied 340×52 (Panneaux) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-020-ACAL1803.png | PROUVE x2
ACAL1803 | lotE-atelier-bureau | « Étape 3 sur 5 » (Électrique) | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-025-ACAL1803.png | PROUVE x2
ACAL1805 | lotE-cible-estimee | cible estimée (calepinage 2042) : la bande « acal-cible-estimee » est absente | PASS | PASS | acc-p1/captures/lotE-cible-estimee-001-ACAL1805.png | PROUVE x2
ACAL1805 | lotE-cible-estimee | cible estimée (calepinage 2042) : la pilule dit « Besoin d'après la facture ≈ … kWc » | PASS | PASS | acc-p1/captures/lotE-cible-estimee-002-ACAL1805.png | PROUVE x2
ACAL1805 | lotE-cible-estimee | refus industriel (calepinage 1933) : la phrase du refus ne se lit qu'une fois | FAIL | FAIL | acc-p1/captures/lotE-cible-estimee-003-ACAL1805.png | DEFAUT
ACAL1805 | lotE-cible-estimee | refus industriel (calepinage 1933) : « Ouvrir la fiche du lead » une seule fois | FAIL | FAIL | acc-p1/captures/lotE-cible-estimee-004-ACAL1805.png | DEFAUT
ACAL1811 | lotE-telephone | « Voir en 3D » mène à la vue client, « Retour au relevé » revient au relevé | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-008-ACAL1811.png | PROUVE x2
ACAL1812 | lotE-telephone | la pente tapée reste lue « 22° · saisie à la main » | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-015-ACAL1812.png | PROUVE x2
ACAL1812 | lotE-telephone | le refus s'affiche au-dessus du pied, en entier, et le champ fautif prend le focus | FAIL | FAIL | acc-p1/ecr/captures/lotE-telephone-014-ACAL1812.png | script faux
ACAL1814 | lotE-telephone | orientation 160° tapée, « Terminer » sans précision, relue « Sud-sud-est · saisie à la mai | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-016-ACAL1814.png | PROUVE x2
ACAL1816 | lotE-telephone | Horizon lointain : 10 visées, « Enregistrer le profil », l'en-tête dit « Enregistré à hh:m | NON_PROUVE | NON_PROUVE | acc-p1/ecr/captures/lotE-telephone-017-ACAL1816.png | NON PROUVE
ACAL1816 | lotE-telephone | après rechargement, aucun brouillon n'est proposé | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-018-ACAL1816.png | PROUVE x2
ACAL1817 | lotE-tablette | aucune moitié de l'écran n'est vide : les deux colonnes couvrent la largeur | PASS | PASS | acc-p1/captures/lotE-tablette-005-ACAL1817.png | PROUVE x2
ACAL1817 | lotE-tablette | la barre du bas (Voir en 3D / Terminer) couvre toute la largeur | PASS | PASS | acc-p1/captures/lotE-tablette-006-ACAL1817.png | PROUVE x2
ACAL1817 | lotE-tablette | à 1180×820 la carte du toit est à gauche et les mesures à droite, côte à côte | PASS | PASS | acc-p1/captures/lotE-tablette-004-ACAL1817.png | PROUVE x2
ACAL1817 | lotE-telephone | 390 px inchangé : colonne unique, barre du pied sur toute la largeur | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-007-ACAL1817.png | PROUVE x2
ACAL1818 | lotE-telephone | vue client : la zone de toucher du curseur d'heure fait au moins 44 px de haut | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-012-ACAL1818.png | PROUVE x2
ACAL1818 | lotE-telephone | étape Panneaux : la zone de toucher du curseur d'heure fait au moins 44 px de haut | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-013-ACAL1818.png | PROUVE x2
ACAL1819 | lotE-telephone | liste : bouton « + » 44×44, recherche et « Filtres » sur une rangée | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-002-ACAL1819.png | PROUVE x2
ACAL1819 | lotE-telephone | liste : les puces d'état sont derrière « Filtres » (repliées au départ) | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-003-ACAL1819.png | PROUVE x2
ACAL1819 | lotE-telephone | liste à 390×664 : le nom de la première carte passe sous le pli, carte haute ≤ 300 px | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-001-ACAL1819.png | PROUVE x2
ACAL1821 | lotE-atelier-bureau | carte d'accès solaire : note et bornes | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-bureau-045-ACAL1821.png | NON PROUVE
ACAL1822 | lotE-resultats-lent | la carte bleu nuit bouge d'au plus 24 px entre le squelette et le résultat | FAIL | FAIL | acc-p1/captures/lotE-resultats-lent-003-ACAL1822.png | DEFAUT
ACAL1822 | lotE-resultats-lent | squelette de Résultats : deux blocs, role="status" | PASS | PASS | acc-p1/captures/lotE-resultats-lent-002-ACAL1822.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | clair · Course du soleil : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-004-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | clair · Horizon lointain : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-005-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | clair · Pente : champs actifs sur --cal-surface, aucun bg-black/30 | FAIL | FAIL | acc-p1/captures/lotE-atelier-themes-006-ACAL1823.png | script faux
ACAL1823 | lotE-atelier-themes | clair · Pertes : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-002-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | clair · Pose réelle : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-003-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | clair · Relevé terrain : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-001-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | clair · Réglages › Allées : champs actifs sur --cal-surface, aucun bg-black/30 | FAIL | FAIL | acc-p1/captures/lotE-atelier-themes-007-ACAL1823.png | script faux
ACAL1823 | lotE-atelier-themes | sombre · Course du soleil : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-011-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | sombre · Horizon lointain : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-012-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | sombre · Pente : champs actifs sur --cal-surface, aucun bg-black/30 | FAIL | FAIL | acc-p1/captures/lotE-atelier-themes-013-ACAL1823.png | script faux
ACAL1823 | lotE-atelier-themes | sombre · Pertes : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-009-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | sombre · Pose réelle : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-010-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | sombre · Relevé terrain : champs actifs sur --cal-surface, aucun bg-black/30 | PASS | PASS | acc-p1/captures/lotE-atelier-themes-008-ACAL1823.png | PROUVE x2
ACAL1823 | lotE-atelier-themes | sombre · Réglages › Allées : champs actifs sur --cal-surface, aucun bg-black/30 | FAIL | FAIL | acc-p1/captures/lotE-atelier-themes-014-ACAL1823.png | script faux
ACAL1825 | lotE-liste-reglages-client | clair · aucune indication « Ctrl K » ; états servis conservés | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-005-ACAL1825.png | PROUVE x2
ACAL1825 | lotE-liste-reglages-client | clair · carte de calepinage 435×334 rayon 20 | FAIL | FAIL | acc-p1/captures/lotE-liste-reglages-client-002-ACAL1825.png | script faux
ACAL1825 | lotE-liste-reglages-client | clair · fond de la page = --cal-papier | FAIL | FAIL | acc-p1/captures/lotE-liste-reglages-client-001-ACAL1825.png | script faux
ACAL1825 | lotE-liste-reglages-client | clair · puces de filtre d'état d'au moins 44 px de haut | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-004-ACAL1825.png | PROUVE x2
ACAL1825 | lotE-liste-reglages-client | clair · « Nouveau calepinage » 190×46 rayon 13, poids 700 | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-003-ACAL1825.png | PROUVE x2
ACAL1825 | lotE-liste-reglages-client | sombre · aucune indication « Ctrl K » ; états servis conservés | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-028-ACAL1825.png | PROUVE x2
ACAL1825 | lotE-liste-reglages-client | sombre · carte de calepinage 435×334 rayon 20 | FAIL | FAIL | acc-p1/captures/lotE-liste-reglages-client-025-ACAL1825.png | script faux
ACAL1825 | lotE-liste-reglages-client | sombre · fond de la page = --cal-papier | FAIL | FAIL | acc-p1/captures/lotE-liste-reglages-client-024-ACAL1825.png | script faux
ACAL1825 | lotE-liste-reglages-client | sombre · puces de filtre d'état d'au moins 44 px de haut | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-027-ACAL1825.png | PROUVE x2
ACAL1825 | lotE-liste-reglages-client | sombre · « Nouveau calepinage » 190×46 rayon 13, poids 700 | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-026-ACAL1825.png | PROUVE x2
ACAL1826 | lotE-liste-reglages-client | barre du pied 1408×76 rayon 20 | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-013-ACAL1826.png | PROUVE x2
ACAL1826 | lotE-liste-reglages-client | bouton « Remplir… » 264×52 rayon 14, poids 700 | FAIL | FAIL | acc-p1/captures/lotE-liste-reglages-client-014-ACAL1826.png | script faux
ACAL1826 | lotE-liste-reglages-client | carte du tableau 1408×579 rayon 22 | FAIL | FAIL | acc-p1/captures/lotE-liste-reglages-client-012-ACAL1826.png | script faux
ACAL1826 | lotE-liste-reglages-client | en-tête 1408×56 rayon 16 et fil « Réglages / Calepinage / Démarrage rapide » | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-015-ACAL1826.png | PROUVE x2
ACAL1826 | lotE-liste-reglages-client | pas de barre latérale de l'ERP (240 px) et fond papier | FAIL | FAIL | acc-p1/captures/lotE-liste-reglages-client-017-ACAL1826.png | script faux
ACAL1826 | lotE-liste-reglages-client | pastille « valeur publiée, non mesurée » à l'écran | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-016-ACAL1826.png | PROUVE x2
ACAL1832 | lotE-atelier-bureau | carte héros 500×212 rayon 22, chiffre 58 px Archivo 700 | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-034-ACAL1832.png | PROUVE x2
ACAL1832 | lotE-atelier-bureau | douze mini-barres mensuelles dans le héros | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-035-ACAL1832.png | PROUVE x2
ACAL1832 | lotE-atelier-bureau | trois autres cartes de même hauteur, rayon 22 | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-036-ACAL1832.png | PROUVE x2
ACAL1832 | lotE-atelier-bureau | « Mois par mois » 760×448 | FAIL | FAIL | acc-p1/captures/lotE-atelier-bureau-037-ACAL1832.png | DEFAUT
ACAL1840 | lotE-liste-reglages-client | tuile de production nommée par la nature du chiffre (texte lu) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-liste-reglages-client-023-ACAL1840.png | NON PROUVE
ACAL1840 | lotE-liste-reglages-client | vue client du calepinage 2004 : jamais deux chiffres de production différents | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-022-ACAL1840.png | PROUVE x2
ACAL1841 | lotE-atelier-bureau | planche Documents : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-043-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-atelier-bureau | planche Documents : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-bureau-042-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-atelier-bureau | planche Electrique : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-023-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-atelier-bureau | planche Electrique : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-bureau-022-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-atelier-bureau | planche Main : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-003-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-atelier-bureau | planche Main : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-bureau-002-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-atelier-bureau | planche Panneaux : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-017-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-atelier-bureau | planche Panneaux : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-bureau-016-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-atelier-bureau | planche Resultats : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-031-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-atelier-bureau | planche Resultats : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-bureau-030-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-atelier-bureau | planche ResultatsIncomplet : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-040-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-atelier-bureau | planche ResultatsIncomplet : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-bureau-039-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-atelier-bureau | planche Schema : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-atelier-bureau-028-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-atelier-bureau | planche Schema : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-bureau-027-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-atelier-themes | planche ToitSombre : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-atelier-themes-017-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-atelier-themes | planche ToitSombre : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-atelier-themes-016-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-atelier-themes | planche ToitSombre : thème sombre réellement appliqué | PASS | PASS | acc-p1/captures/lotE-atelier-themes-018-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-liste-reglages-client | planche DemarrageRapide : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-011-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-liste-reglages-client | planche DemarrageRapide : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-liste-reglages-client-010-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-liste-reglages-client | planche Liste : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-008-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-liste-reglages-client | planche Liste : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-liste-reglages-client-007-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-liste-reglages-client | planche Presentation : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-liste-reglages-client-020-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-liste-reglages-client | planche Presentation : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-liste-reglages-client-019-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-tablette | planche Tablette : aucun débordement horizontal | PASS | PASS | acc-p1/captures/lotE-tablette-003-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-tablette | planche Tablette : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotE-tablette-002-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-telephone | planche Telephone : aucun débordement horizontal | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-006-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-telephone | planche Telephone : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/ecr/captures/lotE-telephone-005-ACAL1841.png | NON PROUVE
ACAL1841 | lotE-telephone | planche TelephoneClient : aucun débordement horizontal | PASS | PASS | acc-p1/ecr/captures/lotE-telephone-011-ACAL1841.png | PROUVE x2
ACAL1841 | lotE-telephone | planche TelephoneClient : fidélité à la maquette v2 | NON_PROUVE | NON_PROUVE | acc-p1/ecr/captures/lotE-telephone-010-ACAL1841.png | NON PROUVE
ACAL1900 | lotO1-ecritures-bureau | enregistrer sans aucun geste laisse l'empreinte du document identique | PASS | PASS | acc-p1/bis/captures/lotO1-ecritures-bureau-001-ACAL1900.png | PROUVE x2
ACAL1900 | lotO1-toit-lecture-bureau | après rechargement, le compteur de panneaux (16, cible 5) est le même en tête et dans la n | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-toit-lecture-bureau-001-ACAL1900.png | NON PROUVE
ACAL1900 | lotO1-toit-lecture-bureau | jumeau à 27 panneaux : même nombre en tête et dans la note | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-toit-lecture-bureau-003-ACAL1900.png | NON PROUVE
ACAL1900 | lotO1-toit-lecture-bureau | jumeau à 60 panneaux : même nombre en tête et dans la note | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-toit-lecture-bureau-002-ACAL1900.png | NON PROUVE
ACAL1901 | lotO1-toit-gestes-bureau | coin glissé de 78 px : 70 -> 91 m², Annuler relit 70, Rétablir relit 91 | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotO1-toit-gestes-bureau-005-ACAL1901.png | NON PROUVE
ACAL1902 | lotO1-toit-gestes-bureau | toit de 10 x 7 m : moins de modules à 2 m qu'à 0,8 m, et « Comparer les poses » donne les  | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotO1-toit-gestes-bureau-004-ACAL1902.png | NON PROUVE
ACAL1902 | lotO1-toit-gestes-bureau | toit de 3 x 1,5 m, retraits à 2 m : « Aucun module : le retrait de rive … ne laisse que 0, | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotO1-toit-gestes-bureau-003-ACAL1902.png | NON PROUVE
ACAL1907 | lotO1-carte-bureau | 1974, thème clair : pile de zoom sous le bandeau, panneau plein couvre la carte, « Localis | FAIL | FAIL | acc-p1/captures/lotO1-carte-bureau-001-ACAL1907.png | script faux
ACAL1907 | lotO1-carte-bureau | 1974, thème sombre : pile de zoom sous le bandeau, panneau plein couvre la carte, « Locali | PASS | PASS | acc-p1/captures/lotO1-carte-bureau-004-ACAL1907.png | PROUVE x2
ACAL1907 | lotO1-carte-bureau | 1997, thème clair : pile de zoom sous le bandeau, panneau plein couvre la carte, « Localis | FAIL | FAIL | acc-p1/captures/lotO1-carte-bureau-002-ACAL1907.png | script faux
ACAL1907 | lotO1-carte-bureau | 1997, thème sombre : pile de zoom sous le bandeau, panneau plein couvre la carte, « Locali | PASS | PASS | acc-p1/captures/lotO1-carte-bureau-005-ACAL1907.png | PROUVE x2
ACAL1907 | lotO1-carte-bureau | 2043, thème clair : pile de zoom sous le bandeau, panneau plein couvre la carte, « Localis | FAIL | FAIL | acc-p1/captures/lotO1-carte-bureau-003-ACAL1907.png | script faux
ACAL1907 | lotO1-carte-bureau | 2043, thème sombre : pile de zoom sous le bandeau, panneau plein couvre la carte, « Locali | PASS | PASS | acc-p1/captures/lotO1-carte-bureau-006-ACAL1907.png | PROUVE x2
ACAL1908 | lotO1-demarrage-rapide-bureau | défilement forcé à 99999 relu à 0 sur le conteneur de la page | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-demarrage-rapide-bureau-002-ACAL1908.png | NON PROUVE
ACAL1909 | lotO1-ecritures-bureau | trois mois enregistrés se relisent dans « Mes factures » au rechargement ; un quatrième do | FAIL | FAIL | acc-p1/bis/captures/lotO1-ecritures-bureau-002-ACAL1909.png | NON PROUVE
ACAL1910 | lotO1-resultats-lecture-bureau | onglet Pertes simulé : le module est nommé Canadian, jamais Jinko | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-010-ACAL1910.png | NON PROUVE
ACAL1911 | lotO1-resultats-lecture-bureau | stratégie autoconsommation ou secours avec fenêtres : avertissement « fenêtres … ignorées  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-013-ACAL1911.png | donnee absente
ACAL1912 | lotO1-resultats-lecture-bureau | 4 panneaux non raccordés à un onduleur : phrase servie visible et première des avertisseme | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-001-ACAL1912.png | NON PROUVE
ACAL1913 | lotO1-resultats-gestes-bureau | 900 MAD/mois : ≈ 18,2 kWh/j avant et après l'ajout d'une voiture | FAIL | FAIL | acc-p1/bis/captures/lotO1-resultats-gestes-bureau-001-ACAL1913.png | donnee absente
ACAL1914 | lotO1-resultats-lecture-bureau | 2039 : la carte Production cite la simulation (14 620 kWh) et non l'estimation (10 224) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-006-ACAL1914.png | NON PROUVE
ACAL1914 | lotO1-resultats-lecture-bureau | 2040 : la carte Production cite la simulation (5 906 kWh), pas l'estimation seule (4 542) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-005-ACAL1914.png | NON PROUVE
ACAL1915 | lotO1-resultats-lecture-bureau | 2040 lié à un devis : l'écart au devis (ou son motif) est servi et dit sur l'écran | PASS | PASS | acc-p1/captures/lotO1-resultats-lecture-bureau-007-ACAL1915.png | PROUVE x2
ACAL1916 | lotO1-toit-gestes-bureau | « Voir » sur l'autre pan : l'en-tête reste « Enregistré » et aucun PUT brouillon/ ne part | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotO1-toit-gestes-bureau-001-ACAL1916.png | NON PROUVE
ACAL1918 | lotO1-toit-lecture-bureau | Comparer les poses : aucune ligne en double | PASS | PASS | acc-p1/captures/lotO1-toit-lecture-bureau-004-ACAL1918.png | PROUVE x2
ACAL1919 | lotO1-toit-lecture-bureau | la ligne « Recommandé » porte le nombre de panneaux posé | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-toit-lecture-bureau-005-ACAL1919.png | NON PROUVE
ACAL1920 | lotO1-toit-lecture-bureau | calepinage rouvert : la barre d'état ne dit pas « pan existant … » | PASS | PASS | acc-p1/captures/lotO1-toit-lecture-bureau-006-ACAL1920.png | PROUVE x2
ACAL1922 | lotO1-toit-gestes-bureau | clic « Confirmer » : « Toit plat · confirmé » et boutons masqués | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotO1-toit-gestes-bureau-002-ACAL1922.png | NON PROUVE
ACAL1924 | lotO1-toit-lecture-bureau | outil Sélection sur le toit : quatre cotes lisibles | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-toit-lecture-bureau-007-ACAL1924.png | NON PROUVE
ACAL1925 | lotO1-toit-lecture-bureau | thème clair : étiquette au-dessus du champ « Module du pan » | FAIL | FAIL | acc-p1/captures/lotO1-toit-lecture-bureau-008-ACAL1925.png | script faux
ACAL1925 | lotO1-toit-lecture-bureau | thème sombre : étiquette au-dessus du champ « Module du pan » | FAIL | FAIL | acc-p1/captures/lotO1-toit-lecture-bureau-009-ACAL1925.png | script faux
ACAL1926 | lotO1-toit-gestes-bureau | « Effacer » confirmé : un repère d'épingle reste et la carte dit « 1 · Localisez le toit » | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotO1-toit-gestes-bureau-006-ACAL1926.png | NON PROUVE
ACAL1927 | lotO1-ecritures-bureau | POST layout/ : mois 13, unité inconnue, valeur négative -> 400 avec le champ nommé, docume | PASS | PASS | acc-p1/bis/captures/lotO1-ecritures-bureau-003-ACAL1927.png | PROUVE x2
ACAL1929 | lotO1-resultats-lecture-bureau | export horaire : « Pertes passées à PVGIS (%) ; 4,200 » puis les postes ou « non publiés : | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-008-ACAL1929.png | NON PROUVE
ACAL1930 | lotO1-resultats-lecture-bureau | 1440 x 900 : pas de « Le devis annonce » avant « Générer le devis » (conditionnel ou rien) | PASS | PASS | acc-p1/captures/lotO1-resultats-lecture-bureau-015-ACAL1930.png | PROUVE x2
ACAL1930 | lotO1-resultats-lecture-bureau | 390 x 844 : pas de « Le devis annonce » avant « Générer le devis » (conditionnel ou rien) | PASS | PASS | acc-p1/captures/lotO1-resultats-lecture-bureau-016-ACAL1930.png | PROUVE x2
ACAL1931 | lotO1-resultats-lecture-bureau | Documents : cinq cartes, les indisponibles disent leur motif | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-014-ACAL1931.png | NON PROUVE
ACAL1932 | lotO1-resultats-lecture-bureau | hors réseau : « le groupe ne démarre jamais : seuil de démarrage sous la veille » à côté d | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-012-ACAL1932.png | donnee absente
ACAL1933 | lotO1-resultats-lecture-bureau | tuile « Écart avec PVGIS » : pas « à pertes système égales », dit « sans la chaleur des pa | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-009-ACAL1933.png | NON PROUVE
ACAL1934 | lotO1-demarrage-rapide-bureau | Démarrage rapide : le compte annonce 3 réglages vides sur 4 | FAIL | FAIL | acc-p1/captures/lotO1-demarrage-rapide-bureau-001-ACAL1934.png | donnee absente
ACAL1934 | lotO1-resultats-lecture-bureau | « Pour un résultat complet » : ligne « Chaleur des panneaux » nomme l'absence de ligne « s | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-002-ACAL1934.png | donnee absente
ACAL1936 | lotO1-electrique-bureau | « Régler » de « Chutes de tension » : la section arrive dans la partie visible | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-electrique-bureau-003-ACAL1936.png | NON PROUVE
ACAL1936 | lotO1-electrique-bureau | « Régler » de « Dossier électrique » : la section arrive dans la partie visible | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-electrique-bureau-002-ACAL1936.png | NON PROUVE
ACAL1936 | lotO1-electrique-bureau | « Régler » de « Terre et protections » : la section arrive dans la partie visible | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-electrique-bureau-004-ACAL1936.png | NON PROUVE
ACAL1937 | lotO1-electrique-bureau | même nombre de points (4) au rail, à la pastille, sur la ligne du dossier et au Verdict ;  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-electrique-bureau-001-ACAL1937.png | NON PROUVE
ACAL1938 | lotO1-electrique-bureau | Cheminement & câbles : « Ce que le serveur n'a pas pu calculer » dit « le cheminement des  | PASS | PASS | acc-p1/captures/lotO1-electrique-bureau-005-ACAL1938.png | PROUVE x2
ACAL1939 | lotO1-resultats-lecture-bureau | « Voir les étapes » du compte « N pertes » : le détail tient dans la fenêtre 1440 x 900 | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-004-ACAL1939.png | NON PROUVE
ACAL1940 | lotO1-resultats-lecture-bureau | sans onduleur : « Réglage de la puissance de l'onduleur — aucun onduleur désigné » avec «  | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-resultats-lecture-bureau-003-ACAL1940.png | NON PROUVE
ACAL1942 | lotO1-carte-bureau | Expert > Pertes : un seul aplat doré, « Recalculer » n'est pas doré | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-carte-bureau-008-ACAL1942.png | NON PROUVE
ACAL1942 | lotO1-carte-bureau | Toit sans contour : un seul aplat doré, « Localiser » n'est pas doré | PASS | PASS | acc-p1/captures/lotO1-carte-bureau-007-ACAL1942.png | PROUVE x2
ACAL1944 | lotO1-electrique-bureau | sur une machine à GPU : « Chaîne 1 » et la pastille « Onduleur » sont lisibles sur la cart | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-electrique-bureau-006-ACAL1944.png | NON PROUVE
ACAL1945 | lotO1-toit-lecture-bureau | étape Panneaux : les panneaux sont dessinés | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-toit-lecture-bureau-011-ACAL1945.png | NON PROUVE
ACAL1945 | lotO1-toit-lecture-bureau | étape Toit (Guidé) : aucun panneau rendu | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO1-toit-lecture-bureau-010-ACAL1945.png | NON PROUVE
ACAL1946 | lotO1-resultats-gestes-bureau | lead lié : « Générer le devis » donne « Devis DEV-… créé », une question de taille ou un r | NON_PROUVE | NON_PROUVE | acc-p1/bis/captures/lotO1-resultats-gestes-bureau-002-ACAL1946.png | NON PROUVE
ACAL1948 | lotO1-resultats-lecture-bureau | ligne « Reflet sur la vitre » dépliée : « Entrée » en phrase (modèle, table IAM) | FAIL | FAIL | acc-p1/captures/lotO1-resultats-lecture-bureau-011-ACAL1948.png | script faux
ACAL1953 | lotO2-lead1742 | journal de longueur de chaîne : aucun écart contre le 16 des appels d'offres | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-lead1742-001-ACAL1953.png | donnee absente
ACAL1954 | lotO2-lead1742 | un seul verdict de ratio : Électrique et « Prêt à envoyer ? » disent la même chose | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-lead1742-002-ACAL1954.png | NON PROUVE
ACAL1956 | lotO2-lead1742 | Résultats lié à un devis envoyé : « Production retenue par le devis : N kWh par an » | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-lead1742-003-ACAL1956.png | NON PROUVE
ACAL1958 | lotO2-resultats-pied | bouton de pied « Préparer les documents » 340 × 52 à l'état avant simulation (calepinage 2 | PASS | PASS | acc-p1/captures/lotO2-resultats-pied-002-ACAL1958.png | PROUVE x2
ACAL1958 | lotO2-resultats-pied | bouton de pied « Préparer les documents » 340 × 52 à l'état complet (calepinage 2156) | FAIL | FAIL | acc-p1/captures/lotO2-resultats-pied-003-ACAL1958.png | DEFAUT
ACAL1958 | lotO2-resultats-pied | bouton de pied « Préparer les documents » 340 × 52 à l'état incomplet (calepinage 2043) | PASS | PASS | acc-p1/captures/lotO2-resultats-pied-001-ACAL1958.png | PROUVE x2
ACAL1959 | lotO2-lecture-2041-2039 | la cascade lit la fiche du module posé (valeur de LID relue) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-lecture-2041-2039-002-ACAL1959.png | donnee absente
ACAL1960 | lotO2-lecture-2041-2039 | heures écrêtées et heures hors réseau comptées par an en météo pluriannuelle | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-lecture-2041-2039-001-ACAL1960.png | donnee absente
ACAL1961 | lotO2-lecture-cas-forme | aucun poste principal quand la chaîne produit plus que PVGIS (écart positif hors tolérance | PASS | PASS | acc-p1/captures/lotO2-lecture-cas-forme-001-ACAL1961.png | PROUVE x2
ACAL1962 | lotO2-lecture-cas-forme | aucune courbe de base de 24 zéros écrite au document | PASS | PASS | acc-p1/captures/lotO2-lecture-cas-forme-002-ACAL1962.png | PROUVE x2
ACAL1964 | lotO2-toit-documents | le tableau par pan tient dans le panneau, sans défilement horizontal, à 1440 × 900 | PASS | PASS | acc-p1/captures/lotO2-toit-documents-001-ACAL1964.png | PROUVE x2
ACAL1965 | lotO2-toit-documents | une ombrière tracée sur un pan : une seule surface (« 1 surface ») | FAIL | FAIL | acc-p1/captures/lotO2-toit-documents-005-ACAL1965.png | donnee absente
ACAL1966 | lotO2-toit-documents | pan sans anneau posable : « aucun anneau posable » avec la largeur réelle, jamais « 0,00 m | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-toit-documents-002-ACAL1966.png | NON PROUVE
ACAL1970 | lotO2-toit-documents | un pan en pente tourné au nord sans module dit « pan orienté au nord » | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-toit-documents-003-ACAL1970.png | NON PROUVE
ACAL1971 | lotO2-toit-documents | « Régler » sur un contrôle d'obstacle ouvre l'étape Toit avec l'obstacle sélectionné | PASS | PASS | acc-p1/captures/lotO2-toit-documents-007-ACAL1971.png | PROUVE x2
ACAL1972 | lotO2-geste-devis-2047 | la carte « Devis DEV-… créé — Voir le devis » apparaît avec une boîte non nulle après le c | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-geste-devis-2047-001-ACAL1972.png | NON PROUVE
ACAL1973 | lotO2-toit-documents | la question d'arrêt rapide affichée est celle servie par l'évaluation (protections.questio | PASS | PASS | acc-p1/captures/lotO2-toit-documents-004-ACAL1973.png | PROUVE x2
ACAL1976 | lotO2-atelier-2030 | un toast ne recouvre pas le bouton d'étape (clair) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-atelier-2030-001-ACAL1976.png | NON PROUVE
ACAL1976 | lotO2-atelier-2030 | un toast ne recouvre pas le bouton d'étape (sombre) | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-atelier-2030-005-ACAL1976.png | NON PROUVE
ACAL1977 | lotO2-atelier-2030 | fond de carte nuit (jeton --cal-carte-fond) sur Toit, Panneaux et Électrique, thème sombre | PASS | PASS | acc-p1/captures/lotO2-atelier-2030-006-ACAL1977.png | PROUVE x2
ACAL1978 | lotO2-atelier-2030 | « Montrer au client » à 1440 × 900 : vue grand écran et « Retour à l'atelier » | FAIL | FAIL | acc-p1/captures/lotO2-atelier-2030-004-ACAL1978.png | script faux
ACAL1979 | lotO2-atelier-2030-tablette | panneau flottant à droite (344 × 712 environ), légende et soleil au bas de la carte | PASS | PASS | acc-p1/captures/lotO2-atelier-2030-tablette-001-ACAL1979.png | PROUVE x2
ACAL1980 | lotO2-atelier-2030 | panneau Électrique : « le module … ne figure plus dans le catalogue de la société » | FAIL | FAIL | acc-p1/captures/lotO2-atelier-2030-003-ACAL1980.png | donnee absente
ACAL1980 | sonde17-bureau | 2030 Électrique chargé : module hors catalogue dit | FAIL | FAIL | acc-p1/captures/sonde17-bureau-004-ACAL1980.png | donnee absente
ACAL1981 | lotO2-atelier-2030 | panneaux non teintés : pas de légende bleu → jaune | NON_PROUVE | NON_PROUVE | acc-p1/captures/lotO2-atelier-2030-002-ACAL1981.png | NON PROUVE
ACAL1983 | lotO2-toit-documents | le contrôle « Fiche incomplète » porte le bouton « Compléter la fiche du module » | FAIL | FAIL | acc-p1/captures/lotO2-toit-documents-006-ACAL1983.png | donnee absente

===== COMPTE PAR LOT (hors sondes, hors ecartees) =====
Lot A : 24 taches jouees ; 9 prouvees x2 (1416 1418 1425 1435 1436 1437 1438 1443 1444) ; 0 en partie () ; 15 sans preuve (1405 1409 1413 1414 1419 1421 1424 1427 1432 1433 1440 1442 1445 1446 1447)
Lot B : 42 taches jouees ; 5 prouvees x2 (1511 1524 1541 1544 1546) ; 2 en partie (1500 1506) ; 35 sans preuve (1502 1507 1509 1510 1512 1513 1514 1517 1520 1521 1522 1523 1525 1526 1527 1528 1530 1531 1533 1534 1535 1536 1537 1538 1539 1540 1542 1545 1547 1548 1549 1550 1551 1552 1553)
Lot C : 14 taches jouees ; 3 prouvees x2 (1607 1616 1673) ; 5 en partie (1602 1604 1613 1614 1618) ; 6 sans preuve (1603 1605 1610 1615 1619 1621)
Lot D : 39 taches jouees ; 12 prouvees x2 (1702 1714 1716 1723 1730 1731 1735 1736 1740 1746 1747 1750) ; 2 en partie (1712 1749) ; 25 sans preuve (1700 1701 1703 1704 1707 1708 1710 1711 1715 1717 1718 1722 1724 1725 1727 1728 1729 1737 1738 1739 1741 1742 1743 1744 1745)
Lot E : 20 taches jouees ; 6 prouvees x2 (1803 1811 1814 1817 1818 1819) ; 13 en partie (1800 1801 1802 1805 1812 1816 1822 1823 1825 1826 1832 1840 1841) ; 1 sans preuve (1821)
Lot O : 59 taches jouees ; 13 prouvees x2 (1915 1918 1920 1927 1930 1938 1961 1962 1964 1971 1973 1977 1979) ; 4 en partie (1900 1907 1942 1958) ; 42 sans preuve (1901 1902 1908 1909 1910 1911 1912 1913 1914 1916 1919 1922 1924 1925 1926 1929 1931 1932 1933 1934 1936 1937 1939 1940 1944 1945 1946 1948 1953 1954 1956 1959 1960 1965 1966 1970 1972 1976 1978 1980 1981 1983)
```
