# Lot C (production, consommation, résultats) — carte des rejeux, acceptation ACAL1673

Tous les scripts : taille `bureau` (1440 × 900), compte de revue de la copie de revue (celui du plan, ligne 1912 ;
identifiant et mot de passe donnés au lancement par `COMPTE` et `MOT_DE_PASSE`, jamais écrits ici). Commande type, depuis `frontend/` :

```bash
BASE_FRONT=… COMPTE=… MOT_DE_PASSE=… SORTIE=../rejeux-sortie ETAT_METEO=pluriannuel node e2e/rejeux/<script>.mjs
```

`lotC-outils.mjs` n'est pas un script : c'est la petite boîte à outils commune (lecture de PDF et de CSV, lecture de l'état de la météo). Le PDF est lu avec `pdftotext` (paquet `poppler-utils`) s'il est installé ; sinon les preuves qui lisent un texte de PDF sont NON_PROUVE.

## Scripts, dans l'ordre de lancement conseillé

| # | script | compte / taille | dossiers (variable, défaut) | durée estimée | écritures |
|---|---|---|---|---|---|
| 1 | `lotC-resultats-bureau.mjs` | compte de revue, bureau | clés `non_raccordes` (`CALEPINAGE_RACCORDEMENT`), `ecretage_non_nul` (`CALEPINAGE_ECRETAGE`), `resultat_incomplet` (`CALEPINAGE_INCOMPLET`) ; `CALEPINAGE_THERMIQUE` 1978 | ≈ 2 min | aucune |
| 2 | `lotC-consommation-bureau.mjs` | compte de revue, bureau | clés `batterie_secours` (`CALEPINAGE_BATTERIE`, défaut 1997), `voiture_electrique` (`CALEPINAGE_VOITURE`), `hors_reseau_2j` (`CALEPINAGE_HORS_RESEAU`) | ≈ 1 min 30 | aucune |
| 3 | `lotC-panneaux-documents-bureau.mjs` | compte de revue, bureau | `CALEPINAGE_FACTURE_A` 1988 ; `CALEPINAGE_FACTURE_B` 1898 ; `CALEPINAGE_SERIES` 1898 ; clé `acces_solaire` (`CALEPINAGE_OMBRAGE`, défaut 1936) | ≈ 3 min | aucune |
| 4 | `lotC-toit-expert-bureau.mjs` | compte de revue, bureau | `CALEPINAGE_TOIT_PLAT` 1986 ; `CALEPINAGE_FACTURES` 1997 | ≈ 2 min | OUI : saisit les factures de janvier à avril sur 1997 puis clique « Enregistrer le calepinage » (listé en brouillon ; non joué sous `SANS_ECRITURE=1`) ; à lancer EN DERNIER |

Une passe complète : ≈ 8 min 30. Elle se joue DEUX FOIS (pluriannuel, puis année type) : ≈ 17 min, plus la bascule.
Les dossiers sans défaut viennent de la fabrique (section « Dossiers à fabriquer » plus bas) ; sans eux, la preuve est NON_PROUVE avec le nom de la clé manquante.

## Gestes manuels entre deux lancers (l'orchestrateur, jamais un script)

1. Premier lancer : régler la société en « pluriannuel » 2014-2023 (Réglages de la société), vérifier à la main, puis lancer les scripts 1 à 4 avec `ETAT_METEO=pluriannuel`.
2. Entre les deux lancers : repasser la société en « année type » À LA MAIN (aucun script n'écrit ce réglage : le socle coupe toute écriture vers les réglages de société).
3. Second lancer : `ETAT_METEO=annee_type`, mêmes scripts (le 4 est inutile à rejouer : il ne dépend pas de la météo).
4. Chaque script ouvre sur une preuve « ACAL1673 » qui LIT l'état servi (`meteo.mode`, fenêtre, années, et les réglages de société en GET) et l'écrit dans `texte_lu` : PASS si
   l'état lu est celui de `ETAT_METEO`, FAIL sinon (lancer perdu : refaire la bascule), NON_PROUVE si la variable manque.
5. Après le script 4 : remettre à la main les factures de 1997 à l'état d'avant (lignes « brouillons » de la fin du relevé).

## Tâches cochées du lot (16), état après la reprise du relevé 17

Colonne « statut » : « automatisée » = le script prouve la clause (PASS ou FAIL franc) ; « DEFAUT du produit » = le script lit juste et la clause échoue, la preuve reste en échec ;
« test : … » = un navigateur ne peut pas la prouver, le test qui la tient est cité (ou `AUCUN TROUVÉ`).

| tâche | script | clause rejouée | dossier (clé de fabrique ou défaut) | statut |
|---|---|---|---|---|
| ACAL1602 | 1 `lotC-resultats-bureau` | production comptée sur les seuls modules raccordés : hors chaîne servi = reste de la chaîne, kWc compté = kWc posé × comptés / posés, alerte « raccordés à aucun onduleur » (phrase servie) + « Production comptée sur N des M panneaux posés », chiffre de tête, cascade, ratio DC/AC servi sur les modules comptés ; tuile d'écrêtage à la capture | `non_raccordes` | automatisée : plus aucun nombre du plan écrit en dur (4, 9, 13, 10 419, 710 W), tout se déduit du servi ; tuile d'écrêtage : capture à juger |
| ACAL1603 | 2 `lotC-consommation-bureau` | total = base 33,4 kWh/j + charge 30 km/j à 16 kWh/100 km, somme des 12 mois, « Charges ajoutées » à l'écran, rapport d'étude | `voiture_electrique` | automatisée (rapport d'étude : si `pdftotext` est installé) ; NON_PROUVE tant que la clé n'est pas fabriquée |
| ACAL1604 | 2 `lotC-consommation-bureau` | « Heures sans import réseau » ≤ 8 760 à l'écran (tuile du bloc `calx14-batterie-total`) et servi, heures écrêtées, hors réseau (heures défaillantes, mensuelles ≤ 744) | `batterie_secours` (défaut 1997) ; `hors_reseau_2j` | automatisée (la partie API était déjà prouvée deux fois) ; hors réseau NON_PROUVE tant que la clé n'est pas fabriquée |
| ACAL1605 | 1 `lotC-resultats-bureau` | `energie_ecretee_kwh` ≈ `perte_kwh` de l'étape écrêtage (API seule) | `ecretage_non_nul` (à défaut `non_raccordes`) | automatisée ; NON_PROUVE (dit pourquoi) si le dossier n'écrête pas |
| ACAL1607 | 1 `lotC-resultats-bureau` | étape thermique appliquée (fiche/société, perte non nulle), « Chaleur des panneaux » et « forfaitaire conservé » absents de l'écran | 1978 | automatisée (prouvée deux fois au relevé 17) |
| ACAL1609 | — | ajout d'une voiture dans « Affiner ma consommation », enregistré puis simulé | 1988 | non automatisable (écrit la consommation d'un dossier de revue, lance une simulation) ; test : `apps/web/src/scripts/roofPro11/prefill.roundtrip.test.ts::ACAL1609 — charge seule ⇒ pas de base nulle` (voiture seule : la base reste la courbe de la facture, jamais 24 zéros) ; l'enregistrement puis la simulation : test : AUCUN TROUVÉ |
| ACAL1610 | 4 `lotC-toit-expert-bureau` | factures 520 / 480 / 450 saisies, « Enregistrer le calepinage » CLIQUÉ (réponse du POST layout/ attendue, « Enregistré à HH:MM » lu et comparé à l'heure du navigateur), page rechargée, grille rouverte, 4e mois enregistré puis relu | 1997 | automatisée (écrit ; NON_PROUVE sous `SANS_ECRITURE=1`) ; le clic manquait au relevé 17 : la saisie ne postait que le calcul `consommation/proposer/` (lecture pure) |
| ACAL1613 | 3 `lotC-panneaux-documents-bureau` | « ≈ N % de la consommation » sur les deux cartes ; « le devis annonce N % (méthode du devis) » ; capture à côté de `Panneaux.dc.html` | 1988 et 1898 (devis DEV-202611-0002) | DEFAUT du produit au relevé 17 (« part non calculée » sur le dossier de 2012 pluriannuel) : preuve laissée telle quelle, elle doit rester en échec jusqu'à correction |
| ACAL1614 | 3 `lotC-panneaux-documents-bureau` | aide de la carte « Série horaire (CSV) » ; ligne « Pas de temps;jour (série agrégée au jour…) » du CSV en pluriannuel, absente en année type | 1898 | automatisée : le script cherchait « : », le CSV sépare par « ; » (`export_csv.py`) ; corrigé |
| ACAL1615 | 3 `lotC-panneaux-documents-bureau` | `rapport_ombrage.disponible`, bouton « Rapport d'ombrage » actif, PDF servi (GET) ; capture à côté de `Documents.dc.html` | `acces_solaire` (défaut 1936) | automatisée ; le dossier devait porter un accès solaire |
| ACAL1616 | 3 `lotC-panneaux-documents-bureau` | PDF « Pertes expliquées en 5 postes » : motifs internes, pourcentages à une décimale, une page | 1898 | automatisée (si `pdftotext` est installé ; majuscules et causes courtes : à juger) |
| ACAL1618 | 4 `lotC-toit-expert-bureau` | 12 000 puis Tab : ≥ 10 panneaux et orientation dite ; 5 000 : 5 panneaux ; capture de la phrase et de la pose | 1986 (toit plat 12 × 8 m) | automatisée ; le « ≥ 10 panneaux » au relevé 17 est un écart du produit (preuve laissée) ; attentes sur l'état réel du champ, plus de délai aveugle |
| ACAL1619 | 1 `lotC-resultats-bureau` | « N pertes ne sont pas encore comptées » (phrase du plafond) = lignes servies + « et K autres » avec « Voir les étapes » ; lignes à l'écran = champs servis ; ligne chaleur → Réglages simulation ; « Démarrage rapide » ; capture à côté de `ResultatsIncomplet.dc.html` | `resultat_incomplet` | automatisée ; « Démarrage rapide » : capture à juger ; la ligne « Chaleur des panneaux » dépend d'un réglage de SOCIÉTÉ vide : non fabricable par un dossier, NON_PROUVE si elle n'est pas listée |
| ACAL1620 | — | « Accès solaire 99,2 % » sur 2216 et 2217 | — | écartée (rejouée deux fois : 2026-12-19-916141c3f.md, passages 15 et 16) |
| ACAL1621 | 3 `lotC-panneaux-documents-bureau` | « Joindre la carte de chaleur » : modules teintés, légende 0-100 % | `acces_solaire` | capture à juger (l'état du bouton est lu ; le dépôt de l'image est un geste d'écriture avec l'outil 3D ouvert, laissé à la main) |
| ACAL1622 | — | job de simulation tué deux fois : échec dit « interrompu par le serveur (mémoire) », bouton « Relancer » | — | non automatisable (demande de tuer le processus de calcul) ; test : `backend/django_core/apps/calepinage/tests/test_calx5_simulation.py::LivraisonsBorneesTest::test_troisieme_livraison_d_un_job_deja_en_cours_echec_dit` (et `test_acal1622_le_calcul_json_et_la_relance_ont_la_meme_borne`) ; côté écran : test : `frontend/src/features/calepinage/production/PanneauProduction.test.jsx::ACAL1622 — job tué deux fois : le motif d’interruption du serveur est affiché tel quel avec « Réessayer » qui relance` |

Le bouton s'appelle « Réessayer » dans l'écran (test ci-dessus) ; la ligne de la carte parlait de « Relancer ».

Totaux : 16 cochées ; 1 écartée ; 12 automatisées dont 1 DEFAUT du produit déjà vu (ACAL1613) et 1 écart du produit (ACAL1618) ; 1 capture à juger ; 2 non automatisables (tests cités).

## Dossiers à fabriquer (clés demandées à `fabrique-dossiers.mjs`, propriété d'un autre lot)

Forme exacte attendue : un calepinage de la société de revue, créé à l'état simulé (résultat servi), sans écrire aucun réglage de société.

| clé | forme du dossier | sert à |
|---|---|---|
| `voiture_electrique` | calepinage simulé ; courbe de base 33,4 kWh/j ; une voiture électrique 30 km/j à 16 kWh/100 km (charge servie `consommation.charges[0].kwh_an` = 1 752) | ACAL1603 (3 preuves) |
| `hors_reseau_2j` | calepinage simulé en hors réseau, 2 jours d'autonomie (bloc servi `hors_reseau.heures_defaillantes` et `par_mois`) | ACAL1604 (hors réseau) |
| `batterie_secours` | calepinage simulé avec une batterie (type Dyness 10 kWh, mode Secours) ; défaut 1997 conservé tant que la clé n'existe pas | ACAL1604 (tuile à l'écran) |
| `ecretage_non_nul` | calepinage simulé, onduleur désigné et ratio DC/AC assez haut pour que l'étape `ecretage` ait `perte_kwh` > 0 (météo pluriannuelle de la société) ; à défaut, `non_raccordes` | ACAL1605 |
| `acces_solaire` | calepinage simulé avec un accès solaire saisi, de sorte que `documents/` serve `rapport_ombrage.disponible = true` ; défaut 1936 conservé | ACAL1615, ACAL1621 |
| `resultat_incomplet` | calepinage simulé dont le résultat est INCOMPLET : `cascade.a_renseigner.lignes` non vide (réglages de société ou fiche du panneau manquants), idéalement plus d'une étape rattachée à un même champ et des pertes à compter au-delà des lignes (pour « et K autres ») | ACAL1619 |
| `non_raccordes` (existe déjà) | simulé, panneaux posés dont au moins un dans aucune chaîne (`production.hors_chaine.modules` > 0) | ACAL1602 |

Non fabricable : la ligne « Chaleur des panneaux » de ACAL1619 (elle n'apparaît que si le réglage de société des coefficients de chaleur est vide ; un dossier ne peut pas
l'imposer et aucun script n'écrit un réglage de société).

## Non vérifié (aucune pile ici : tout vient de la lecture du code)

- Aucun script n'a été lancé : seuls `node --check` et `eslint` ont été passés.
- ACAL1610 : que la saisie dans la grille « Mes factures » fasse apparaître le bouton « Enregistrer le calepinage » (barre `cal-enregistrer-calepinage`) ; sinon la preuve dit « bouton absent » en échec. La requête attendue est `POST …/layout/` (ou `layout/section/`) ; le texte lu est « Enregistré à HH:MM ».
- ACAL1614 : que le CSV de l'année type n'ait aucune ligne « Pas de temps » (lu dans `export_csv.py`, pas sur un fichier réel).
- ACAL1602 : la présence de `pose.total_modules`, `pose.kwc`, `production.total.kwc` et `electrique.onduleurs[0]` dans le résultat servi par la pile (lus dans `EtapeResultats.jsx` et `chaines.py`) ; le libellé « Rapport DC/AC » n'est à l'écran que dans les cartes de configurations d'onduleur.
- ACAL1604 : que `?onglet=batterie` ouvre l'onglet Batterie de l'atelier guidé et que la tuile soit rendue avec le dossier 1997.
- ACAL1619 : la forme réelle de `cascade.a_renseigner` d'un dossier incomplet (compteur, plafond, « et K autres ») est lue dans `ResultatIncomplet.jsx` / `ResultatIncomplet.helpers.js`.
- Les clés de fabrique ci-dessus n'existent pas encore : tant qu'elles manquent, les preuves concernées restent NON_PROUVE (nom de la clé dit dans la note).
