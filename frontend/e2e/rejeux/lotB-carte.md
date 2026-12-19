# Lot B — pose des panneaux et électrique (acceptation ACAL1554)

Scripts de rejeu en direct, à lancer depuis `frontend/` (voir `README.md` du dossier) :
`BASE_FRONT=… COMPTE=… MOT_DE_PASSE=… SORTIE=../rejeux-sortie node e2e/rejeux/<script>.mjs`.
Compte : celui que la ligne ACAL1554 du plan nomme (`rev_pose`). Taille : bureau 1440 × 900 pour les cinq scripts
(le seul passage à 320 px est celui d'ACAL1525, et le script revient à 1440 × 900 ensuite).
Rien n'a été lancé contre une pile : les repères viennent du code, pas d'un passage en direct.

## Les cinq scripts (ordre de lancement recommandé)

| # | Script | Dossiers (variable : défaut) | Durée estimée | Preuves |
|---|---|---|---|---|
| 1 | `lotB-panneaux-guide-bureau.mjs` | `CALEPINAGE_INDUSTRIEL` : 1962 ; `CALEPINAGE_RESIDENTIEL` : 1969 ; `CALEPINAGE_PLEIN_TOIT` : 1959 ; sans défaut : `CALEPINAGE_TOIT_ETROIT`, `CALEPINAGE_TOIT_4PANS` | 3 min | 10 |
| 2 | `lotB-electrique-lecture-bureau.mjs` | `CALEPINAGE_ELEC` : 1969 ; `CALEPINAGE_ELEC_B` : 1975 ; `CALEPINAGE_ELEC_C` : 1977 ; sans défaut : `CALEPINAGE_SANS_MODULE` | 4 min | 16 |
| 3 | `lotB-expert-toit-documents-bureau.mjs` | `CALEPINAGE_TERRAIN` : 1960 ; `CALEPINAGE_INDUSTRIEL` : 1962 ; `CALEPINAGE_PLAT` : 1970 ; sans défaut : `CALEPINAGE_SANS_DEVIS` | 2 min | 4 |
| 4 | `lotB-electrique-dossiers-bureau.mjs` | `CALEPINAGE_ELEC_1992` : 1992 ; `CALEPINAGE_IMPORT` : 1977 ; `CALEPINAGE_DOSSIERS` : 1998 ; `CALEPINAGE_3_PANS` : 2003 ; `CALEPINAGE_OPTIMISEURS` : 2008 ; sans défaut : `CALEPINAGE_CASABLANCA`, `CALEPINAGE_FES`, `PLAN_VALIDE_CSV` | 4 min | 13 |
| 5 | `lotB-expert-pose-bureau.mjs` | `CALEPINAGE_POSE_5` : 1968 ; `CALEPINAGE_PLAT` : 1970 ; `CALEPINAGE_3_PANS` : 2003 ; sans défaut : `CALEPINAGE_PAN_EXISTANT`, `CALEPINAGE_TOIT_PLAT_10X7`, `CALEPINAGE_B_SEUIL98`, `CALEPINAGE_CHEMINEE` ; `ENREGISTRER_POSE=oui` pour les gestes qui enregistrent | 5 min | 14 |

Durée totale estimée : environ 18 minutes de navigation, plus les relances (sans l'attente de la pile).
`lotB-outils.mjs` n'est pas un script : ce sont les petits outils locaux des cinq (le socle `_commun.mjs` n'est pas modifié).
Une variable « sans défaut » absente donne une ligne NON_PROUVE qui nomme la variable et la FORME du dossier attendu, jamais un PASS.

Ordre : 1, 2, 3, 4, puis 5 avec `ENREGISTRER_POSE=oui` en tout dernier (les lectures de 1968 / 1970 d'abord, les écritures ensuite).
Les scripts 1 à 3 n'écrivent rien, sauf le clic « Couvrir la facture » (ACAL1514, dernier du script 1) et, si un dossier sans module est donné, « Raccorder automatiquement » (ACAL1536, dernier du script 2).

## Gestes à la main entre deux lancements

- Après le script 4 : il a écrit « arrêt rapide = Oui » sur 1992 (ACAL1550) puis remis la valeur d'origine ; relire la liste de 1992 (Décisions électriques) pour s'en assurer. Il a aussi enregistré un parcours « Aller-retour » / « Module n° 14 » sur le pan 1 de 2003 (ACAL1547), non remis : le défaire à la main si ce dossier doit rester neuf.
- Avant le script 4 : pour ACAL1535, déposer un CSV de plan VALIDE de 1977 (en-tête `module;chaine;mppt;onduleur`) et donner son chemin dans `PLAN_VALIDE_CSV`. Pour ACAL1553, donner deux calepinages identiques à la ville près dans `CALEPINAGE_CASABLANCA` et `CALEPINAGE_FES`.
- Script 5 avec `ENREGISTRER_POSE=oui` : écrit 42 panneaux dans 1970 puis les châssis 2 × 10 dans 1968. Après cela 1968 n'a plus ses 5 panneaux : un second passage de ACAL1520 sur ce dossier doit repartir d'une copie neuve.
- Aucun réglage de société n'est modifié ni attendu par ces scripts.

## Les 45 tâches

Statuts : « automatisée » (le script lit un texte et conclut PASS / FAIL), « capture à juger » (le script lit ce qu'il peut, une part reste à juger sur la capture), « écartée » (deux passages d'écran identiques déjà enregistrés), « non automatisable ».

| Tâche | Script | Clause rejouée | Dossier | Statut |
|---|---|---|---|---|
| ACAL1500 | 1 | `cible-factures/` : lead industriel => `cible_factures` null et refus ; lead résidentiel => refus vide | 1962 et 1969 | automatisée |
| ACAL1502 | 1 | toit étroit : texte de l'étape Panneaux | toit plat 3 × 1,5 m posé par le Guide (`CALEPINAGE_TOIT_ETROIT`) | automatisée |
| ACAL1506 | 2 | trois « Régler » du « Prêt à envoyer ? » ouvrent les onglets verdict, cheminement, décisions | 1969, 1975, 1977 | automatisée |
| ACAL1507 | 1 | `schema-unifilaire.pdf/` : `%PDF`, page A3 | 1962 | automatisée |
| ACAL1508 | — | — | — | écartée (rejouée deux fois : 2026-12-18-7aea1c53c) |
| ACAL1509 | 4 | « Les équiper » : phrase des 6 modules ombrés, `bloquants` d'`evaluer-electrique` identiques avant / après | 2008 | automatisée |
| ACAL1510 | 1 | toit à 4 pans | `CALEPINAGE_TOIT_4PANS` (toit 12 × 9 m, Tanger) | automatisée |
| ACAL1511 | 5 | champ au sol 30 × 22 m : « 93,72 kWc », « 56,3 % », cinq chiffres sans recouvrement | 1960 | automatisée |
| ACAL1512 | 4 | `raccordement/` : source « saisie — phases (Saisies électriques) » ; plus de « nombre de phases… pas saisi » | 1992 | automatisée |
| ACAL1513 | 5 | tableau Site : « 124,96 kWc » et « 139,36 kWc » sans défilement horizontal | 1962 | automatisée |
| ACAL1514 | 1 | plein toit : « Le plus de panneaux » = « 20 panneaux · 14,20 kWc » (ouverture, rechargement), clic « Couvrir la facture » | 1959 | automatisée |
| ACAL1517 | 1 | onglet Fiches : texte lu | 1962 | automatisée |
| ACAL1519 | — | — | — | écartée (rejouée deux fois : 2026-12-18-7e84c1b46) |
| ACAL1520 | 5 | bandeau et pastille : « 3,55 kWc » pour 5 panneaux | 1968 | automatisée |
| ACAL1521 | 5 | « Droite » puis Ctrl+Z ; « Centre » à la réouverture | 1970 | automatisée |
| ACAL1522 | 5 | groupe « Structure et pose » visible sans activer « Déplacer les panneaux » | 1968 | automatisée |
| ACAL1523 | 5 | châssis 2 / 10 / 0,03 : note « N châssis de 2 × 10 posés » ; relecture après enregistrement (`ENREGISTRER_POSE=oui`) | 1968 | automatisée |
| ACAL1524 | 5 | « Déplacer les panneaux » grisé, contraste >= 3:1, motif écrit | `CALEPINAGE_PAN_EXISTANT` (pan « existant » coché) | automatisée |
| ACAL1525 | 5 | « Comparer les poses » dans 320 px : colonnes sans défilement ; puces séparées et « — » sans cible à juger | `CALEPINAGE_TOIT_PLAT_10X7` (toit plat 10 × 7, lead 1 200 MAD/mois) | capture à juger |
| ACAL1526 | 5 | note « 3 posés / 6 cible — 4 emplacements écartés par le seuil d'accès solaire » | `CALEPINAGE_B_SEUIL98` (cheminée 1,1 m, seuil 98 % enregistré) | automatisée |
| ACAL1527 | 5 | « Appliquer ces réglages à… » : boîte nommant Zone 2 / Zone 3, Ctrl+Z ; modules des zones à juger | 2003 (trois pans) | capture à juger |
| ACAL1528 | 5 | Ctrl+clic sur 2 panneaux, Ctrl+C / Ctrl+V : « Collé — 2 panneaux », 6 => 8 ; collage dans un autre pan à la main | 2003 (trois pans) | capture à juger |
| ACAL1529 | — | glissé à la souris près de la rive (silhouette ambre, note) : geste de souris sans lecture DOM fiable | 4 pans d'essai | non automatisable : geste de glissé à faire à la main et à juger sur capture |
| ACAL1530 | 5 | seuil 98 % : « Déplacer les panneaux » présent, ou phrase du motif | `CALEPINAGE_B_SEUIL98` | automatisée |
| ACAL1531 | 3 | calepinage sans devis, rail à 300 mm : alerte « Rail à 300 mm du bord, hors de la zone de serrage… » | `CALEPINAGE_SANS_DEVIS` (sans devis, module Jinko 710 W) | automatisée |
| ACAL1533 | 5 | clic « Portrait : N panneaux » : N posés, ligne marquée | `CALEPINAGE_CHEMINEE` (pan avec cheminée) | automatisée |
| ACAL1534 | 3 | carte « Plan de lestage / PDF » : « Aperçu », « Télécharger », mention de source en une phrase | 1970 | automatisée |
| ACAL1535 | 4 | import d'un plan valide : « À compléter », pas « Verdict du serveur : Prêt » | 1977 + `PLAN_VALIDE_CSV` | automatisée |
| ACAL1536 | 2 | « Raccorder automatiquement » sur un dossier sans module désigné | `CALEPINAGE_SANS_MODULE` | automatisée |
| ACAL1537 | 2 | onglet Affectation : bulle de compatibilité | 1969 | automatisée |
| ACAL1538 | 2 | onglet Verdict électrique | 1969 | automatisée |
| ACAL1539 | 2 | rail, pastille et ligne « Dossier électrique » au même compte, trois dossiers | 1969, 1975, 1977 | automatisée |
| ACAL1540 | 2 | une seule occurrence du message, dans trois onglets | 1969 | automatisée |
| ACAL1541 | 4 | « Choisir un fichier » : hauteur >= 44 px, aucun texte anglais | 1977 | automatisée |
| ACAL1542 | 4 | import de `plan-fautif.csv` (écrit à l'exécution dans le dossier temporaire) : « Ligne 6 », « corrigez le fichier » | 1977 | automatisée |
| ACAL1544 | 2 | « Tension par temps froid » : 4,18 °C, 18,59 A | 1969 | automatisée |
| ACAL1545 | 2 | réponse de `controle-chaine/` : « Voc à froid 1 142,3 V pour 1 100 V », « 70 °C par défaut » | 1969 | automatisée |
| ACAL1546 | 2 | Contrôle rapide 22 modules à −5 °C : un seul bloc rouge, aucune température chaude exigée | 1969 | automatisée |
| ACAL1547 | 4 | pan 1 « Aller-retour » + « Module n° 14 », relu après rechargement (enregistre) | 2003 | automatisée |
| ACAL1548 | 4 | « Vérifié le 19/10/2025 » (gabarit avec fichier à confirmer sur capture) | 1998 | automatisée |
| ACAL1549 | 4 | « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) », bouton « Utiliser ces températures » (non cliqué) | 1992 | automatisée |
| ACAL1550 | 4 | liste « Non renseigné / Oui / Non » : « Oui » enregistré, relu après rechargement, valeur d'origine remise | 1992 | automatisée |
| ACAL1551 | 4 | schéma : « Coupure d'urgence DC (arrêt rapide) », « décision société » (suite de ACAL1550) | 1992 | automatisée |
| ACAL1552 | 5 | « Remplir » : 42 panneaux (local) ; enregistré puis rechargé (`ENREGISTRER_POSE=oui`, D-ACAL-75 : les deux issues admises) | 1970 | automatisée |
| ACAL1553 | 4 | tensions par temps froid de deux villes, relevé pour comparaison ; l'avant / après du code n'est pas rejouable | `CALEPINAGE_CASABLANCA` et `CALEPINAGE_FES` | capture à juger |

Décompte : 45 tâches cochées ; 2 écartées (ACAL1508, ACAL1519) ; 38 automatisées ; 4 « capture à juger » (ACAL1525, 1527, 1528, 1553) ; 1 non automatisable (ACAL1529).
Preuves : environ 57 lignes de journal au total (10 + 16 + 4 + 13 + 14, boucles sur plusieurs dossiers comprises, comptées sur le code sans passage en direct : à 1 près par script), quand tous les dossiers sans défaut sont donnés.

## Repères incertains (à contrôler à la première lecture du journal)

- ACAL1506 / 1538 / 1539 : l'écran qui porte la liste « Prêt à envoyer ? » (le script ouvre le Guide `?onglet=verdict-electrique`) et le rail / la pastille de ACAL1539.
- ACAL1520 : la pastille « 3,55 kWc » (`cal-sur-carte-resume`, sinon `cal-resume-kwc`) n'est peut-être pas dans la même vue que le bandeau.
- ACAL1521 : le Ctrl+Z est envoyé au clavier de la page après avoir retiré le focus de la liste ; « Centre » à la réouverture suppose une pose enregistrée centrée.
- ACAL1524 : la phrase du motif (`#rp9-layout-indispo`, sinon une phrase contenant « pan existant »).
- ACAL1527 / 1528 : les comptes de modules « Canadien / Jinko » lus sur le texte de la page ; la position de la souris au collage et le Ctrl+clic sur la grille `#rp9-layout-grid`.
- ACAL1531 : l'alerte est cherchée dans tout le texte de la page de l'onglet Fixation.
- ACAL1535 : le résumé lu est `cal234-verdict-etat`.
- ACAL1551 : le bloc du schéma est cherché dans le DOM, puis dans la réponse de `schema-unifilaire/` ; le « avant » de la réponse « Oui » dépend de ACAL1550 joué juste avant.
- ACAL1507 : le script relit le PDF par l'API (`%PDF`, MediaBox) sans le décoder davantage.

## Ce qui manque au socle commun

- `api()` ne fait que des GET : les POST de `controle-chaine/` et d'`evaluer-electrique/` sont lus par un espion de réponses local (`lotB-outils.mjs`), après un geste de l'écran.
- Pas d'aide pour déposer un fichier (le script utilise `setInputFiles` directement) ni pour lire le contenu d'un PDF / DXF.
- `dossier()` quitte le processus si la variable manque et qu'il n'y a pas de défaut : les dossiers facultatifs passent par `optionnel()` local.
- Pas d'aide pour un geste qui enregistre puis remet l'état d'avant (fait à la main dans le script 4).
