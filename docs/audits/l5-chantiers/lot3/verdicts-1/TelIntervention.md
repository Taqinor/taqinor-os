# TelIntervention (Sur le toit) — tour 1 : PROCHE (lot 2 : PROCHE)

URL `/ma-journee/sur-le-toit/4`, `rev_technicien`, 390×844, pile 3d90cf6e44, horloge figée au jeudi 24/12/2026 10:30 Africa/Casablanca. Captures `preuve-1/TelIntervention-*.png`.

## Ce que ce verdict suppose (à lire d'abord)
1. **Conditions GPS.** Statut réel de `rev_technicien` : `a_accepter`. L'écran est alors remplacé par « Conditions d'utilisation — géolocalisation » (`-reel-conditions-gps.png`, sans rien simuler). Je ne les ai pas acceptées : accord enregistré, hors de mes écritures permises. Pour voir l'écran, mon navigateur lisait le statut `accepte` ; rien n'est écrit en base. **Toutes les autres captures sont prises derrière cette simulation, y compris `-reel.png` et `-reel-entier.png`.**
2. **Étape 3.** La maquette montre « Pose et photos » ; l'état semé est l'étape 2 « Sécurité », 12 consignes non signées. Y arriver demande de les cocher et de les signer, ce qui m'était interdit. L'étape 3 est donc jugée avec la seule réponse `safety` changée en « signée » (`-SIMULE-etape3*.png`) ; photos, check-list, numéros et heures viennent du serveur réel.
3. **Pour lever les deux** : autoriser l'accord GPS et la signature des consignes pour `rev_technicien` sur l'intervention 4, puis reprendre la capture.

## Points demandés
| point | résultat | preuve |
|---|---|---|
| Heure d'arrivée | **bon** : « 08:12 » | `-reel`, `-SIMULE-etape3` ; détail : « 24/12/2026 08:12 » |
| Bouton « Caméra » | **bon** : x 199,6, largeur 94,3, finit à 293,9 sur 390 ; texte non coupé (92 = 92) ; page à 390 | `-geste-detail-Photos` |
| Aucun « Valider / Annuler / Émettre » | **non tenu** : « Valider la consommation » est offert dans le détail. Rien de tel sur l'écran principal ni dans les 11 autres onglets | défaut G1 |
| Aucun montant | **bon** : ni DH, ni MAD, ni € dans l'écran et les 12 onglets chargés | balayage du texte |

## Écarts
| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | Libellés des photos coupés : « Toiture avant p… », « Onduleur install… », « Vue d'ensemble … ». « Tableau électriq… » apparaît deux fois : (avant) et (après) ne se distinguent plus. Maquette : libellés courts, entiers | tuiles 110×62, étape 3 |
| 2 | a | « 96 / 222 » sans unité ; maquette « 96 / 216 panneaux ». Le total compte les 6 onduleurs, d'où l'omission voulue dans le code, mais rien ne dit ce que 222 compte | Numéros de série |
| 3 | a | Couleurs plus pâles : « suivante » rgb(138,106,18) au lieu de #5b4a12 ; titres des étapes 4 et 5 rgb(74,80,114) au lieu de #2e3456 | étape 3, étapes à venir |
| 4 | a | Icône « Scanner » : un cadre au lieu d'un code-barres. Ma journée montre bien le code-barres pour « Numéros de série » | bouton Scanner |
| 5 | a | « En cours » en Archivo au lieu de Hanken ; libellés de la check-list à x 86 au lieu de 84 | étape 3 |
| 6 | a/b | Sous-titre de Sécurité coupé (« EPI portés (casque, gants, chaussures, harnais si h… ») ; maquette « Harnais, ligne de vie, balisage ». Vient surtout de la longueur des consignes | étape 2 faite |
| 7 | b | « 0 sur 6 » photos : les 6 photos semées n'ont pas de créneau. Ma journée dit « 6 prises » pour le même chantier. **Vignettes de photos prises : non jugées** | Photos demandées |
| 8 | b | « Tout est envoyé » ; « Arrivée déclarée, sans position » ; « Coffret DC / Onduleur » ; 12 consignes au lieu de 3 | en-tête, étapes 1 à 3 |

Clé non servie (c) : aucune trouvée. Gardé par décision (d) : rien sur cet écran.
Le reste colle à la maquette à 1 px près environ : même ordre, tuiles 110×62, cases 48×48, Scanner 115,8×48, pied à 56 px, page de 844 px.

## Sort des écarts du lot 2
| écart | sort | mesure |
|---|---|---|
| 1 icônes bouclier écrasées | **réglé** | 12 icônes de 16×16, toutes à x 95 |
| 2 « Pose » sans jour | **réglé** | « Pose · jour 2 sur 4 » |
| 3 lien « Tout le détail de l'intervention » en plus | **réglé** | absent ; le détail s'ouvre par Arrivée ou Sécurité |
| 4 données, 12 consignes | inchangé (b) | page de 1458 px, étapes 3 à 5 sous le pli |

## Défauts de geste
| n° | gravité | gestes | constaté | attendu |
|---|---|---|---|---|
| G1 | haute | Arrivée > Consommation, bas de page | « Valider la consommation » (366×48, actif) offert au technicien. Le code annonce une sortie de stock définitive ; la route serveur est réservée à `IsResponsableOrAdmin`. **Clic non essayé** : le refus est lu dans le code, pas vu | pas de bouton pour ce profil |
| G2 | moyenne | cocher « Coffret DC », puis vouloir le décocher | L'étape cochée quitte aussitôt la liste (« les deux suivants »), 7/11, sans « Annuler ». Aucun moyen de décocher trouvé, ni ici ni dans les 12 onglets | pouvoir corriger une erreur de doigt |
| G3 | moyenne | Ma journée > Continuer > Arrivée > Retour du téléphone | Arrive sur Ma journée ; « Sur le toit » est sauté (`-geste-retour-telephone`) | revenir à « Sur le toit », comme le bouton de l'écran |
| G4 | moyenne | Scanner, ou onglet N° de série | 96 corbeilles rouges de 16 px de large sur 48, nommées par une simple infobulle ; liste de 8192 px. Suppression non essayée ; le code demande un motif | cible de 48 px, liste repliée |
| G5 | faible | onglets Préparation et Réserves | Cases étroites, 18×48 mesuré dans Réserves, même forme vue dans Préparation. L'écran principal a des 48×48 | mêmes cases partout |
| G6 | faible | onglet Trajet | « Check-in (arrivée) » reste le bouton doré alors que l'arrivée est faite à 08:12 | « Retour dépôt » en avant |
| G7 | faible | onglet Consommation | « Prévu : 216.00 », « 6.00 » : point et décimales pour des pièces ; « Installation et mise en service » y figure comme un article | « 216 » ; pas de service |
| G8 | faible | ouvrir Fiche ou Outils | Attente mal écrite : « Chargement la fiche… », « Chargement retour d'outillage… » | « Chargement de la fiche… » |

Appels : cochage 200, compteur à jour (6 puis 7 sur 11). Aucun 4xx/5xx ni erreur de console dus au produit ; ceux relevés viennent de mon blocage des écritures. Hors ligne : coche gardée, pastille « 1 à envoyer », message clair. « Prendre la photo suivante » et les tuiles ouvrent le choix de fichier ; note vocale ouvre sa feuille.

## État laissé
Coché « Coffret DC » (`l5_07`, chantier 73) deux fois, décoché deux fois. État final relu sur le serveur : l5_01 à l5_06 faits, l5_07 à l5_11 non faits, 6/11 comme au départ. Le décochage est passé par l'API avec la session du technicien, faute de geste à l'écran (G2) ; il peut rester des lignes au journal (non vérifié). Rien signé, envoyé, supprimé ni terminé.

Non essayé : prise réelle d'une photo, enregistrement d'un mémo, scan caméra, signature, clic sur « Valider la consommation ».
