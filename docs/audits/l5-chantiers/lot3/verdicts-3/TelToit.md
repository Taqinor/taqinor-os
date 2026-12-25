# « Sur le toit » (maquette `TelIntervention`) — tour 3

**Verdict : PROCHE.**

La forme est là : en ligne, toutes les positions mesurées sont à 1 px environ de la maquette. Hors connexion, le défaut du tour précédent (« pas dans votre journée ») ne se reproduit plus, et rien n'est perdu.
Ce qui sépare de FIDÈLE : « Tout est envoyé » s'affiche pendant qu'une photo part encore, les vignettes sont cassées et illisibles hors connexion (et le restent après le retour du réseau), et quelques textes ne sont pas ceux de la maquette.

Pile : front 5261, serveur 8051, tête efd8759f37. Compte `rev_technicien`, 390×844, intervention 4 (Usine Atlas Plast, chantier 73), jeudi 24/12/2026.
Captures : `preuve-3/TelToit-*.png` ; l'état le plus proche de la maquette est `TelToit-reel.png` (et `TelToit-reel-entier.png`).

## Mesures (réel / maquette, px)

| Élément | Réel | Maquette | Écart |
|---|---|---|---|
| En-tête, hauteur | 64 | 64 | 0 |
| Pastille d'envoi, hauteur | 32 | 32 | 0 |
| Carte des étapes faites, y / h | 104 / 100 | 104 / 101 | 1 |
| Carte en cours, y / h | 212 / 410 | 213 / 410 | 1 |
| Vignettes, rangées 1 et 2, y ; hauteur | 282 et 350 ; 62 | 283 et 351 ; 62 | 1 |
| Cases de la check-list, y (48×48) | 450 et 502 | 451 et 503 | 1 |
| Bouton « Scanner », y / h | 562 / 48 | 563 / 48 | 1 |
| Carte à venir, y / h | 630 / 102 | 631 / 101 | 1 |
| Pied, y / h, en ligne | 740 / 104 | 740 / 104 | 0 |
| Pied, hauteur, hors connexion | environ 122 | 104 | **18** |
| Bouton doré, h / couleur | 56 / rgb(226,181,74) | 56 / #e2b54a | 0 |

## Écarts majeurs

**M1. « Tout est envoyé » est affiché alors qu'une photo est en train de partir.** Type c.
Gestes : réseau ralenti par l'outil du navigateur, « Prendre la photo suivante », choisir une photo. Pendant toute l'attente (plus de 20 s) la pastille dit « Tout est envoyé », le compteur reste à « 5 sur 6 », la case de la photo ne montre rien ; seul signe, le bouton doré pâlit. La photo n'apparaît qu'ensuite.
Preuves : `TelToit-33-envoi-lent.png`, `TelToit-35-envoi-en-cours.png` ; déjà vu sans ralentir, `TelToit-06-photo1-pendant.png`.
Attendu : « 1 à envoyer » dès la prise, comme hors connexion. Sur un toit avec un réseau faible, c'est le cas ordinaire, et le technicien range son téléphone sur une phrase fausse.

**M2. Hors connexion, les photos déjà prises deviennent « Image non affichée », écrit par-dessus leur nom ; elles le restent après le retour du réseau.** Type a.
Gestes : ouvrir par Ma journée puis « Continuer le chantier », couper le réseau, cocher ou scanner. Les deux textes se chevauchent, on ne lit ni l'un ni l'autre. Réseau revenu, les quatre vignettes sont toujours cassées 54 s plus tard ; seul un rechargement les ramène.
Preuves : `TelToit-22-coupe-coche.png`, `TelToit-23-coupe-photo-serie-coche.png`, `TelToit-26-reseau-revenu.png`, puis `TelToit-27-recharge.png` (correct).

## Écarts moyens

1. **Hors connexion le pied passe à deux lignes** (« Hors ligne : tout est gardé sur le téléphone. Note vocale au retour du réseau. ») et recouvre d'environ 18 px la ligne « Signature du client ». Type a. `TelToit-23`.
2. **La pastille « Tout est envoyé » garde le jaune et le nuage « à envoyer ».** L'œil lit « il reste des choses à envoyer ». Type a. `TelToit-reel.png`.
3. **Les noms de photo débordent la case de 62 px** : « Tableau électrique (après) » avec « suivante » fait quatre lignes collées aux bords ; sur une photo prise, trois lignes couvrent l'image. La maquette tient en un ou deux mots. Type a (les noms viennent du réglage). `TelToit-12`, `TelToit-22`.
4. **La feuille « Numéros de série » ne compte pas ce qui vient d'être relevé hors connexion** : l'écran dit 97 / 222, la feuille dit encore « 96/222 relevés, Onduleur 0/6 ». Type c. `TelToit-21-coupe-serie-gardee.png`.
5. **Les messages passagers couvrent la barre d'avancement et la ligne « Arrivée »** pendant quelques secondes après chaque geste. Type a. `TelToit-22`.

## Écarts de forme

- « 11 prises » ajouté devant « 5 sur 6 » : deux comptes côte à côte, absents de la maquette.
- Un « › » ajouté après « 7 / 11 » ; il dépasse l'alignement droit de la carte.
- « 97 / 222 appareils » au lieu de « 96 / 216 panneaux ».
- « Arrivée déclarée, sans position » au lieu de « Position enregistrée une fois, à l'arrivée » : donnée semée, ne compte pas.
- « 12 sur 12 », « EPI portés et 11 autres » au lieu de « 3 sur 3 », « Harnais, ligne de vie, balisage » : donnée, ne compte pas.
- Dans « Tout le détail », les libellés longs passent sous leur case alors que les courts restent à côté.

## Points à rejouer exprès

| Point | Résultat |
|---|---|
| Hors connexion, prendre une photo ne remplace plus l'écran | **OK**, deux parcours (ouverture directe, et par Ma journée) |
| Photo prise hors connexion : part au retour du réseau | **OK** : `ajouter-photo` 201, et toujours là après rechargement |
| Série saisie hors connexion : part au retour du réseau | **OK** : `installations/sync/` 200, 97 / 222 conservé |
| Case cochée hors connexion | **OK** : 7 / 11 conservé |
| « Tout est envoyé » seulement si c'est vrai | Vrai pour la file hors connexion ; **faux pendant un envoi en ligne** (M1) |
| Heures marocaines | **OK** : « Signé … le 24/12/2026 04:53 » et « données de 04:59 » sont justes, le Maroc étant à l'heure GMT toute l'année depuis le 20/09/2026 |
| Aucun montant | **OK** : aucun à l'écran ni dans les réponses lues. `/parametres/`, lu depuis Ma journée, porte des clés tarifaires, toutes vides (`null`) |

## À ne pas casser

- La mise en place au pixel, en ligne.
- L'ordre imposé : douze points de sécurité cochés, puis « Signer les consignes », puis la pose.
- L'écran gardé hors connexion, le compte « 3 à envoyer », le départ tout seul (6 s environ) et le compte exact après rechargement.
- La photo suivante proposée d'elle-même, l'ouverture en grand d'une vignette, le lien de l'étape 4 vers Fin de journée.

## À vérifier (non prouvé)

- Fermer l'écran pendant un envoi : après rechargement le compte est passé de 12 à 13, donc la photo est arrivée, mais je n'ai pas pu établir ce qui se passe si le serveur n'a pas tout reçu.
- Hors connexion, un écran jamais ouvert s'affiche blanc. Cette pile ne sert pas le fichier qui garde l'appli sur le téléphone (`/sw.js`) : limite de l'instrument, à revoir ailleurs.

## Non essayé

Un mémo vocal réel (pas de micro ici ; la feuille s'ouvre, `TelToit-32-micro.png`), la lecture d'un code-barres par la caméra, la signature du client (interdite).

## Données changées

Intervention 4 : conditions GPS acceptées, message d'accueil remis à plus tard, 12 points de sécurité cochés et signés, 7 photos ajoutées (n° 153, 154, 155, 156, 158, 160, 162), série « T3-TOIT-OND-01 » sur Onduleur réseau 10kW, point « Coffret DC » coché, relevés de position depuis Ma journée.

---

Ajouté ensuite, depuis « Fin de journée » : journée terminée, intervention 4 passée à « terminée » (voir `TelFin.md`, M3). L'écran dit alors « Journée terminée » et propose « Voir le bilan du jour » (`TelToit-51-terminee-par-hors-ligne.png`).

## Sort des points du tour 2 (lu après avoir écrit ce qui précède, puis rejoué)

| Tour 2 | Sort | Constat |
|---|---|---|
| E1 sous-titre Sécurité, 12 libellés coupés | RÉGLÉ | « EPI portés et 11 autres », sur une ligne |
| E2 « 12 prises » à côté de « 5 sur 6 » | NON FAIT | toujours deux comptes côte à côte |
| E3 « suivante » 13 px au-dessus du libellé, tuile remplie | PARTIEL | 12 px et sous le libellé ; « Tableau électrique (après) » fait toujours quatre lignes |
| E4 chevron, compteur reculé de 14 px | RÉGLÉ pour la position | compteur à x 331 comme la maquette ; le « › » reste, dans la marge |
| E5 couleurs de la pastille | RÉGLÉ | texte brun ; mais mêmes couleurs quand tout est parti (écart moyen 2) |
| E6 nuage ambre sur la tuile en attente | RÉGLÉ | vu, `TelToit-23` : cadre ambre, nuage, « à envoyer » |
| D1, D2, D3 | données | inchangées, ne comptent pas |
| **G1 photo hors connexion qui efface l'écran** | **RÉGLÉ** | rejoué sur deux parcours : l'écran reste, la photo part seule |
| G2 onglet « Fiche » vide | RÉGLÉ | « Aucune fiche à remplir pour ce type d'intervention. » `TelToit-42` |
| G3 photos montrées deux fois | RÉGLÉ | chaque photo sans nom une seule fois, sous « Hors créneau ». `TelToit-43` (entier) |
| G4 « 1 à envoyer » et « Tout est envoyé » ensemble | NON REVU | pas reproduit ; le défaut voisin est M1 |
| G5 position perdue hors connexion | RÉGLÉ | les photos de 04:56 et 04:59, prises réseau coupé, portent leur position |
| G6 consommation pré-remplie au prévu | PARTIEL | toujours 216 pour 97 relevés, mais l'écran l'explique et propose « Reprendre 97 ». `TelToit-44` |
| G7 « Prendre la photo suivante » avant la signature des consignes | NON FAIT | bouton doré actif à l'étape 2. `TelToit-02-ouvert.png` |
| G8 « Arrivée » ouvre le détail, gestes déjà faits proposés | PARTIEL | ouvre toujours le détail à 12 onglets ; « Départ » et « Check-in » portent maintenant « déjà noté ». `TelToit-41` |
| G9 signature du client offerte tous les jours | NON FAIT | jour 2 sur 4, cadre ouvert, alors que l'écran dit « Le dernier jour seulement ». `TelToit-45` (rien signé) |
| G10 dates coupées | RÉGLÉ | date et heure entières |

Aucune régression par rapport au tour 2. M1 (« Tout est envoyé » pendant l'envoi) et M2 (vignettes hors connexion) n'y étaient pas notés.
