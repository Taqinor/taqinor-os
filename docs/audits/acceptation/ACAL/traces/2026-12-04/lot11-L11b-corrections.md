# Lot 11 — L11b (corrections du lot 11 rejouées) — pile de revue sur 21439813e

Compte `anon_admin`. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/lot11/L11b/`. Aucun montant, nom ni téléphone ici. Aucun devis envoyé.

## PARTIE 1 — devis déjà envoyés (PDF `/proposal`, complet et `pdf_mode=onepage`, texte `pdftotext -layout`, espaces normalisés)

| devis | type | copie de référence | une page | complet |
|---|---|---|---|---|
| 609 | résidentiel | `R11/env_609.pdf` (prise avant le lot, une page) | IDENTIQUE (0 ligne différente) | aucune copie d'avant-lot : NON comparé (200, 187 lignes de texte) ; |
| 640 | résidentiel | `R11/env_640.pdf` | IDENTIQUE (0) | idem ; en plus IDENTIQUE à la copie complète prise sur 89ca26be9 (`L11/env_640.pdf`, 0 ligne) |
| 642 | résidentiel | `R11/env_642.pdf` | IDENTIQUE (0) | NON comparé (200) |
| 662 | résidentiel | `R11/env_662.pdf` | IDENTIQUE (0) | NON comparé (200) |
| 591 | commerce | aucune copie d'avant-lot ; copie 89ca26be9 `L11/env_591*.pdf` | IDENTIQUE à 89ca26be9 (0) | IDENTIQUE à 89ca26be9 (0) |
| 535 | POMPAGE | aucune copie d'avant-lot ; copie 89ca26be9 `L11/env_535*.pdf` | IDENTIQUE à 89ca26be9 (0) | IDENTIQUE à 89ca26be9 (0) |

Les 609/642/662 une page sont aussi identiques aux copies 89ca26be9. Le PDF octet à octet diffère de 0 à 5 octets (métadonnées), le texte est identique.
Limite : il n'existe aucune copie de référence d'avant-lot au format complet ni pour 591/535 ; la comparaison n'est donc que contre 89ca26be9 pour ces trois. Aucun autre devis envoyé (74 en tout) n'a de copie de référence sur la pile.

## PARTIE 2 — corrections rejouées

Pompage cal 61 (lead agricole), résidentiels cal 67 et 78, cal neuve 99 (créée par ce rejeu). Scripts `j1.mjs` à `j6.mjs`, `pdfs.py`.

| ID | verdict | ce qui a été vu | parcours / preuve |
|---|---|---|---|
| C5 | TIENT | Électrique, « Prêt à envoyer ? » et Documents (cal 67 et 78) : « Rapport de puissance (kWc des panneaux ÷ kW de l'onduleur) : 1,43 pour 1,35 au plus (règle du devis) (jugé pour la pose : 30 panneaux — …) » ; cal 78 : « … : 4,29 pour 1,35 au plus (règle du devis) — la fiche de l'onduleur hybride ne publie pas sa puissance PV maximale … » | `j1.json`, `C5_elec_67.png`, `C5_docs_78.png` |
| C9 | TIENT | `plan-pose.pdf` cal 67 : ligne « Onduleur réseau Huawei 15kW Triphasé » (nom exact du produit du catalogue, marque une seule fois) ; cal 78 : « Onduleur hybride Deye 5kW Monophasé ». Avant : « Onduleur Huawei Onduleur réseau… » | `pp67.txt`, `pp78.txt`, `plan-pose_67.pdf` (texte relu, PDF non rendu en image : pas de pdftoppm) |
| C10 | TIENT | Cal 99 : pose de 6 raccordés enregistrée puis « Le plus de panneaux » : en-tête « 30 panneaux », carte de pose « Production et économie calculées pour la conception du lead : 4,29 kWc — votre pose en compte 21,45 kWc. 24 panneaux posés ne sont raccordés à aucune chaîne : la production ne compte que les 6 panneaux raccordés. » | `C10_6_max.png`, `j6.json`. Non répété dans le panneau d'étape à droite, seulement dans la carte du haut. L'étape Électrique de cal 98 (jamais raccordée) ne la porte pas, normal |
| N1 | TIENT | `rapport-etude.pdf` cal 61 (pompage) : 200, aucun « signez », aucun « onduleur » dans tout le texte | `r61.txt` |
| N2 | TIENT | Documents cal 61 : carte « Schéma électrique … Sans objet pour ce projet — Un pompage n'a pas de schéma d'onduleur : il n'y a ni schéma unifilaire ni plan de câblage à produire. » ; icône de téléchargement grisée, aucun bouton ; « Prêt à envoyer ? 8 contrôles sur 8 sont bons » | `N2_documents_61.png`, `j2.json` |
| N4 | TIENT | Cal 78 : rail « Électrique bloqué 4 à régler » = « Prêt à envoyer ? 4 points à régler » (Courant des panneaux, Terre et protections, Rapport de puissance, Chutes de tension : 4 réglages réels, aucune synthèse) ; Documents : 5 = ces 4 + « Résultats … Périmée ». Cal 67 : 3 = 3 (Terre, Rapport, Chutes) | `j1.json`, `C5_elec_78.png` |

Constats hors corrections (nouveaux) :
- N5 : Documents cal 61 (pompage sans simulation) : carte « Note de calcul » marquée « Sans objet pour ce projet » mais le texte dessous dit « la grandeur « source de l'irradiance » (production.base.source) est absente du résultat du moteur … relancez le calcul avant de demander la note » : nom de clé interne montré à l'utilisateur, et « Sans objet » contredit « relancez le calcul ». Capture `N2_documents_61.png` (texte coupé à l'écran, complet dans le DOM : `j2.json`).
- N6 : le nombre « à régler » du rail pour Résultats change à la première visite de l'étape (cal 78 et 67 : « 2 à régler » avant, « 1 à régler » après ; le Verdict en compte 1).

## Suite PARTIE 2 (scripts j7 à j13)

| ID | verdict | ce qui a été vu | parcours / preuve |
|---|---|---|---|
| ACAL1916 | TIENT (partiel) | Cal 84 (1 bouton « Voir ») : après « Voir » l'en-tête reste « Enregistré à 18:14 », aucune requête ; idem après clic sur l'étape Toit seule. Parcours combiné Voir puis Toit non rejoué en une seule séance | `j7/j8.json`, `ACAL1916_voir.png`, `ACAL1916_toit.png` |
| ACAL1552 | TIENT | Cal 84 : 2 clics « Enregistrer le calepinage » sans changement : `modifie_le` inchangé (17:17:07.224010), empreinte du plan inchangée ; 1er clic = PUT brouillon + POST layout, 2e = POST layout seul | `j9.json` |
| ACAL1815 | TIENT (réserve) | webkit iPhone 13 (390x664), cal 101, `?onglet=horizon&mode=expert` : panneau 308x1276 ; message après « Enregistrer le profil » à y 501-581, barre du bas dès y 600. Réserve : à la 1re visite la bannière iOS « Installer Taqinor OS » couvre la dernière ligne du message et la barre | `ACAL1815_apres_save.png`, `j10.json` |
| ACAL1235 | TIENT | Historique du lead 1268 : entrées automatiques « — automatique · date », icône document/étoile, aucun avatar « ? » (DOM et capture) | `ACAL1235_auto.png`, `j11.json` |
| C12 | NE TIENT PAS | Cal 84, étape Raccordement, 820 px : la barre d'actions du bas, centrée sur la carte, passe sous le rail de gauche (« Raccorder automatiquement » coupé à « automatiquement ») et sous le panneau de droite (« Placer l'onduleur » coupé) ; à 1180 px elle tient mais masque la légende en bas à gauche. Pas de défilement horizontal de la page | `C12b_820.png`, `C12b_1180.png`, `j12.json` |
| C11b | NON-JOUEE (partielle) | Cal 84 : le bouton « Remplir automatiquement » répond, résultat « Optimum prouvé (0) », 9 panneaux avant et après ; le toit visible n'a qu'un pan, l'effet sur 2 pans n'est donc pas démontré | `C11b_apres.png`, `j13.json` |
| C1, C2, ACAL1260/1259 | NON-JOUEE | Non rejoués faute de temps (devis C&I avec remises, rôle onduleur, générateur agricole en CV) | - |

Partie 1 (suite) : brouillons pompage 629, 632, 664 : complet IDENTIQUE aux copies d'avant-lot `R11/ag_*.pdf` (0 ligne) ; ils ne sont pas envoyés.
