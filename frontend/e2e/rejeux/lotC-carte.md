# Lot C (production, consommation, résultats) — carte des rejeux, acceptation ACAL1673

Tous les scripts : taille `bureau` (1440 × 900), compte de revue de la copie de revue (celui du plan, ligne 1912 ;
identifiant et mot de passe donnés au lancement par `COMPTE` et `MOT_DE_PASSE`, jamais écrits ici). Commande type, depuis `frontend/` :

```bash
BASE_FRONT=… COMPTE=… MOT_DE_PASSE=… SORTIE=../rejeux-sortie ETAT_METEO=pluriannuel node e2e/rejeux/<script>.mjs
```

`lotC-outils.mjs` n'est pas un script : c'est la petite boîte à outils commune (lecture de PDF et de CSV, lecture de l'état de la météo,
dossier facultatif). Le PDF est lu avec `pdftotext` (paquet `poppler-utils`) s'il est installé ; sinon les preuves qui lisent un texte de PDF sont NON_PROUVE.

## Scripts, dans l'ordre de lancement conseillé

| # | script | compte / taille | dossiers (variable, défaut) | durée estimée | écritures |
|---|---|---|---|---|---|
| 1 | `lotC-resultats-bureau.mjs` | compte de revue, bureau | `CALEPINAGE_RACCORDEMENT` 1983 ; `CALEPINAGE_THERMIQUE` 1978 | ≈ 2 min | aucune |
| 2 | `lotC-consommation-bureau.mjs` | compte de revue, bureau | `CALEPINAGE_BATTERIE` 1997 ; `CALEPINAGE_VOITURE` (sans défaut, facultatif) ; `CALEPINAGE_HORS_RESEAU` (sans défaut, facultatif) | ≈ 1 min 30 | aucune |
| 3 | `lotC-panneaux-documents-bureau.mjs` | compte de revue, bureau | `CALEPINAGE_FACTURE_A` 1988 ; `CALEPINAGE_FACTURE_B` 1898 ; `CALEPINAGE_SERIES` 1898 ; `CALEPINAGE_OMBRAGE` 1936 | ≈ 3 min | aucune |
| 4 | `lotC-toit-expert-bureau.mjs` | compte de revue, bureau | `CALEPINAGE_TOIT_PLAT` 1986 ; `CALEPINAGE_FACTURES` 1997 | ≈ 2 min | OUI : saisit les factures de janvier à avril sur 1997 (listé en brouillon) ; à lancer EN DERNIER |

Une passe complète : ≈ 8 min 30. Elle se joue DEUX FOIS (pluriannuel, puis année type) : ≈ 17 min, plus la bascule.
Formes de dossier à fournir quand il n'y a pas de défaut :
- `CALEPINAGE_VOITURE` : un calepinage simulé dont la courbe de base est 33,4 kWh/j et qui porte une voiture électrique (30 km/j, 16 kWh/100 km), soit « Charges ajoutées ≈ 1 752 kWh/an ». Sans lui, les trois preuves de ACAL1603 sont NON_PROUVE.
- `CALEPINAGE_HORS_RESEAU` : un calepinage simulé en hors réseau, 2 jours d'autonomie. Sans lui, la preuve hors réseau de ACAL1604 est NON_PROUVE.

## Gestes manuels entre deux lancers (l'orchestrateur, jamais un script)

1. Premier lancer : régler la société en « pluriannuel » 2014-2023 (Réglages de la société), vérifier à la main, puis lancer les scripts 1 à 4 avec `ETAT_METEO=pluriannuel`.
2. Entre les deux lancers : repasser la société en « année type » À LA MAIN (aucun script n'écrit ce réglage : le socle coupe toute écriture vers les réglages de société).
3. Second lancer : `ETAT_METEO=annee_type`, mêmes scripts (le 4 est inutile à rejouer : il ne dépend pas de la météo).
4. Chaque script ouvre sur une preuve « ACAL1673 » qui LIT l'état servi (`meteo.mode`, fenêtre, années, et les réglages de société en GET) et l'écrit dans `texte_lu` : PASS si
   l'état lu est celui de `ETAT_METEO`, FAIL sinon (lancer perdu : refaire la bascule), NON_PROUVE si la variable manque.
5. Après le script 4 : remettre à la main les factures de 1997 à l'état d'avant (lignes « brouillons » de la fin du relevé).

## Tâches cochées du lot (16)

| tâche | script | clause rejouée | dossier (défaut ou forme) | statut |
|---|---|---|---|---|
| ACAL1602 | 1 `lotC-resultats-bureau` | P50 des seuls modules raccordés (≈ 10 419 kWh), alerte « 4 panneaux … aucun onduleur », chiffre de tête, cascade, ratio DC/AC sur 9 modules ; tuile d'écrêtage à la capture | 1983 | automatisée (la tuile d'écrêtage : capture à juger, repère incertain `acal737-phrase`) |
| ACAL1603 | 2 `lotC-consommation-bureau` | total = courbe + voiture, somme des 12 mois, « Charges ajoutées » à l'écran, rapport d'étude | forme : calepinage simulé, courbe 33,4 kWh/j + voiture 30 km/j (`CALEPINAGE_VOITURE`) | automatisée (rapport d'étude : si `pdftotext` est installé) |
| ACAL1604 | 2 `lotC-consommation-bureau` | « Heures sans import réseau » ≤ 8 760 à l'écran et servi, heures écrêtées, hors réseau (heures défaillantes, mensuelles) | 1997 ; forme hors réseau 2 jours d'autonomie (`CALEPINAGE_HORS_RESEAU`) | automatisée (tuile : repère incertain, parent du libellé) |
| ACAL1605 | 1 `lotC-resultats-bureau` | `energie_ecretee_kwh` ≈ `perte_kwh` de l'étape écrêtage (API seule) | 1983 | automatisée |
| ACAL1607 | 1 `lotC-resultats-bureau` | étape thermique appliquée (fiche/société, perte non nulle), « Chaleur des panneaux » et « forfaitaire conservé » absents de l'écran | 1978 | automatisée |
| ACAL1609 | — | ajout d'une voiture dans « Affiner ma consommation », enregistré puis simulé | 1988 | non automatisable : écrit la consommation d'un dossier de revue, lance une simulation, et le calculateur de voiture (`#rp9-appl-ev`, `#rp9-ev-*`) n'a pas de repère confirmé ; à jouer à la main puis relire `courbe24` |
| ACAL1610 | 4 `lotC-toit-expert-bureau` | factures 520 / 480 / 450 saisies, enregistrées, page rechargée, grille rouverte, 4e mois | 1997 | automatisée (écrit ; repères `[data-cons-mois-*]` lus dans le code de l'outil, page d'accueil de l'outil incertaine) |
| ACAL1613 | 3 `lotC-panneaux-documents-bureau` | « ≈ N % de la consommation » sur les deux cartes ; « le devis annonce N % (méthode du devis) » ; capture à côté de `Panneaux.dc.html` | 1988 et 1898 (devis DEV-202611-0002) | automatisée (phrase du devis : NON_PROUVE si l'écart ≤ 1 point, à juger) |
| ACAL1614 | 3 `lotC-panneaux-documents-bureau` | aide de la carte « Série horaire (CSV) » ; ligne « Pas de temps : jour » du CSV en pluriannuel, absente en année type | 1898 | automatisée (`pas=horaire` : valeur de la liste « Pas » de l'écran) |
| ACAL1615 | 3 `lotC-panneaux-documents-bureau` | `rapport_ombrage.disponible`, bouton « Rapport d'ombrage » actif, PDF servi (GET) ; capture à côté de `Documents.dc.html` | 1936 | automatisée |
| ACAL1616 | 3 `lotC-panneaux-documents-bureau` | PDF « Pertes expliquées en 5 postes » : motifs internes, pourcentages à une décimale, une page | 1898 | automatisée (si `pdftotext` est installé ; majuscules et causes courtes : à juger) |
| ACAL1618 | 4 `lotC-toit-expert-bureau` | 12 000 puis Tab : ≥ 10 panneaux et orientation dite ; 5 000 : 5 panneaux ; capture de la phrase et de la pose | 1986 (toit plat 12 × 8 m) | automatisée (repères `#rp9-cible-kwh`, `#rp9-need-*` ; la pose qui bascule : à juger sur la capture) |
| ACAL1619 | 1 `lotC-resultats-bureau` | compte annoncé = lignes listées (+ « et N autres » / « Voir les étapes »), ligne chaleur → Réglages simulation, « Démarrage rapide » ; capture à côté de `ResultatsIncomplet.dc.html` | 1983 (toit affleurant, profil de départ appliqué) | automatisée (« Démarrage rapide » : capture à juger ; le compteur `acal1833-compteur` est supposé annoncer le total) |
| ACAL1620 | — | « Accès solaire 99,2 % » sur 2216 et 2217 | — | écartée (rejouée deux fois : 2026-12-19-916141c3f.md, passages 15 et 16) |
| ACAL1621 | 3 `lotC-panneaux-documents-bureau` | « Joindre la carte de chaleur » : modules teintés, légende 0-100 % | 1936 | capture à juger (l'état du bouton est lu ; le dépôt de l'image est un geste d'écriture avec l'outil 3D ouvert, laissé à la main) |
| ACAL1622 | — | job de simulation tué deux fois : échec dit « interrompu par le serveur (mémoire) », bouton « Relancer » | — | non automatisable : demande de tuer le processus de calcul (aucune action sur la pile n'est permise à un rejeu) ; relire seulement un job déjà en échec reste possible à la main via `/api/django/calepinage/moteur/resultat/<job>/` |

Totaux : 16 cochées ; 1 écartée ; 12 automatisées ; 1 capture à juger ; 2 non automatisables.
