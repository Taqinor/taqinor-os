# Lot 92, cloud B (écran)

Fidélité aux maquettes et suites (P1 à P8).

Mesures prises sur ma pile, au calepinage d'essai simulé (12 panneaux), par le banc `calepinage-maquettes.spec.js` et une sonde de boîtes.

## P1 — ACAL1835, tablette 1180 × 820 (`Tablette.dc.html`)

Corrigé, avec la mesure maquette / écran avant / écran après :

| Écart | Maquette | Avant | Après |
|---|---|---|---|
| Légende | 238 × 60 | 238 × 56 | 238 × 60 |
| Mots de la légende | Ombragé, Plein soleil | accès solaire 93 %, plein soleil 100 % | Ombragé, Plein soleil (accès chiffrés en info-bulle) |
| Légende vide pendant le calcul des teintes | non | vide jusqu'à la teinte | rampe et mots dès que la pose est lue |
| Barre du soleil | 402 × 60, x 350 | 392 × 56 | 400 × 60, x 350 |
| Bouton « Lire la journée » | 48 × 48 | 44 × 44 | 48 × 48 |
| Bornes « 5 h / 19 h » sur la barre | absentes | présentes | absentes à la tablette |
| Zoom | 48 × 98, x 748 | 46 × 89, x 742 | 48 × 97, x 748 |
| Bande des chiffres | 451 × 62 | 511 × 62 | 475 × 62 |
| Guidé / Expert | dans le bandeau | dans « Plus » | dans le bandeau |
| « Le plus de panneaux » | chiffres, puis la mention | mention, puis chiffres | chiffres, puis la mention |
| Pastille d'état sur la carte | absente | 320 × 83 | 320 × 42 |

Écarts restants :

| Écart | Maquette | Écran | Pourquoi |
|---|---|---|---|
| Rampe d'ensoleillement | sept teintes, #00224e à #fee838 | #1f3b73 à #f59e0b | **à corriger avec cloud A**, voir « Pour cloud A » |
| Bande des chiffres | 451 px | 475 px | le « ? » qui dit d'où viennent les chiffres (44 px) |
| Quatrième chiffre | De la facture | De la consommation | D-ACAL-204 |
| Troisième chiffre | Production · estimation | Production · 1re année | D-ACAL-213, dossier simulé |
| Mention de la carte « Le plus de panneaux » | dépasse la consommation | ≈ 53 % de la consommation | part servie ; aucun champ ne dit le dépassement |
| « Montrer au client », « Relevé » | absents | dans « Plus » | D-ACAL-271 |
| Choix recommandé coché | 12 panneaux | 6 conseillés pour 12 posés | donnée du dossier |
| Pastille d'état | absente | 320 × 42 | seulement quand l'imagerie manque (ici et sur l'ERP d'essai) |

Commandes visibles : 21 pour 22 à la maquette (le banc en lit 26, il compte 5 entrées du menu « Plus » fermé). Avec un avis d'ombre
et ses deux boutons : 23, le curseur d'heure étant compté ici et pas à la maquette (D-ACAL-285 suit le compte mesuré).

Le banc ne trouve plus aucun libellé manquant sur « Tablette ». Trois libellés sont passés dans les absences acceptées, avec leur raison.

- **Tests** : `EtapePanneaux.test.jsx` (« ACAL2088 — légende chiffrée », cas tablette), `constructeur.test.js` (« R26-4 »),
  `BarreProjet.test.jsx` (« tablette (P89-9) »).
- **Geste** : tablette 1180 × 820, ouvrir l'étape Panneaux d'un dossier posé ; la rampe et ses mots sont là avant les couleurs.

## P2 — ACAL1834, étape Documents 1440 × 900 (`Documents.dc.html`)

Corrigé :

| Écart | Maquette | Avant | Après |
|---|---|---|---|
| Aperçu | 320 × 626 | 320 × 357 | 320 × 626 : les deux pages couchées du plan, l'une sous l'autre |
| Encadré bleu | finit à y 884 | finissait à y 595 | finit à y 884, texte de la maquette |
| Vignettes des cartes | 66 × 89 | 42 × 57 | 66 × 89 |
| Cartes | 146 et 142 px | 133 à 185 px | 136 px, 179 pour « Rapport d'étude » |
| « Régler : … » en plus sous la pastille | absent | présent | la pastille est le bouton |
| Contrôles bons | listés | tous repliés | listés dans la place libre : 8 lignes à l'écran avec un seul point à régler, bouton du devis toujours visible |
| Carte de gauche | finit à y 884 | y 884 (B74) | y 884 |
| Pastille « ! » du rail | présente avec « 1 à régler » | texte seul | présente avec le texte |
| Retour | flèche seule, titre à x 97 | « ‹ Calepinages », titre à x 142 | flèche seule, titre à x 95 |

Écarts restants :

| Écart | Maquette | Écran | Pourquoi |
|---|---|---|---|
| Nombre de points à régler | 1 | 7 | donnée du dossier d'essai ; avec sept points, la liste dépasse le cadre de 7 px et défile |
| « Rapport d'étude » | 142 px | 179 px | l'avis sur le facteur CO₂ non réglé, trois lignes et son lien |
| « Le devis portera : … » | absent | 3 à 4 lignes | dit au commercial ce que le devis va contenir ; resserré d'une ligne. **Question au fondateur : le garder ?** |
| « Voir les autres (Expert) » | absent | en tête | seul chemin vers les autres documents depuis le mode Guidé |
| « Montrer au client » | absent | bandeau | D-ACAL-271 |
| Page du plan | debout | deux pages couchées | le serveur produit le plan en paysage |

Le banc ne trouve plus de libellé manquant sur « Documents » : 18 sont passés dans les absences acceptées, chacun avec sa raison.

- **Changement voulu** : un test du 21/12 interdisait la phrase « prépare ce devis » dans l'encadré, sans décision du fondateur ; la
  phrase de la maquette est rétablie et ce test ajusté. La flèche seule vaut pour toutes les étapes à partir de 1280 px, comme les
  écrans v2.
- **Tests** : `PretAEnvoyer.test.jsx` (« lot 91 (P2) »), `PanneauDocuments.test.jsx` (« ACAL1726 : la pièce PDF choisie »),
  `themeAtelier.test.mjs` (« lot 40 »).
- **Geste** : 1440 × 900, étape Documents, un dossier avec un point à régler, puis un dossier avec plusieurs points.

## Pour cloud A

- **Rampe v2.** `LANGAGE.md` fixe sept teintes à pas égaux : `[0,34,78] [42,63,109] [87,93,109] [125,124,120] [165,156,116] [210,192,96]
  [254,232,56]` aux accès 0, 1/6, 2/6, 3/6, 4/6, 5/6, 1. `RAMPE_ATELIER` (écran) est tenue par le contrat
  `contract_samples/legende_acces_solaire.json` (`stops_atelier`) et par `rapport_ombrage.py`, tous deux côté serveur : changer l'écran
  seul mettrait la CI au rouge. Il faut les trois fichiers dans le même commit.

