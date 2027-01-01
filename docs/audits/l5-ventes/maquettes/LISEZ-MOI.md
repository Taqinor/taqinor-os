# Maquettes du module Ventes (L5)

Dessins à juger. Aucun code du produit. Chaque page `.html` s'ouvre seule, sans connexion ; son image porte le même nom dans `captures/`.

- Ordinateur : 1440 de large. Téléphone : 390 de large, nom en `-telephone`.
- La bande gris-bleu du bas est une note de maquette, elle n'existera pas dans le logiciel.
- Clients, références, dates et montants sont **inventés**, et se recoupent d'un écran à l'autre. Aucun prix d'achat, aucune marge.
- Un nom en `Q4-a` veut dire « question 4, choix (a) » de `../SYNTHESE.md`, partie E.

## À regarder pour décider

Les choix 1, 2 et 3 sont déjà pris (D-VENTES-1 à 3, `docs/claude-memory/ventes-decisions-l5.md`). **Restent 4, 5 et 6.**

| Question | Ouvrir | Recommandé |
|---|---|---|
| **4.** Un client dit non : le motif est-il obligatoire ? | `Q4-a-b-Le-client-a-dit-non` (les deux choix côte à côte), puis les deux `-telephone` | (a) facultatif |
| **5.** L'équipe note un oui : que demande-t-on ? | `Q5-a-b-Le-client-a-dit-oui` (côte à côte), puis les deux `-telephone` | (a) comment, et une photo si on l'a |
| **6.** Comment s'ouvre un devis depuis la liste ? | `Q6-a-Devis-de-cote`, `Q6-b-Devis-pleine-page`, `Q6-c-Devis-sous-la-ligne` | (a) de côté |

Pour la question 6, le téléphone ne départage pas (a) et (b) : les deux y ouvrent la page entière. Le choix se fait à l'ordinateur.

## Maquette, lot, exigences, question

« + tél. » : la même page existe en `-telephone`.

| Maquette | Lot | Exigences montrées | Question |
|---|---|---|---|
| `Q1-a-A-faire` + tél. | 6 | V-F-01, V-F-02, V-F-09, V-F-10, V-F-11, V-E-19, V-B-02, V-B-06 | 1, prise : (a) |
| `A-faire-vide` + tél. | 6 | V-F-01, V-E-14 | |
| `A-faire-non-charge` + tél. | 6 | V-E-14 | |
| `A-faire-chargement` + tél. | 6 | V-E-14 | |
| `Q2-a-Devis-liste` + tél. | 7 (et 8) | V-F-03, V-F-04, V-F-11, V-F-12, V-E-08, V-E-10, V-E-17, V-B-01, V-B-03, V-B-04 | 2, prise : (a) |
| `Q2-a-Ranger-vieux-brouillons` + tél. | 7 | V-F-04, V-E-09, V-E-17 | 2, prise : (a) |
| `Devis-menu-d-une-ligne` + tél. | 8 | V-E-10 (menu), V-E-17 (le total suit l'onglet) | |
| `Q3-a-b-c-Menu-Ventes` (planche) | menu | aucune ligne de la synthèse, seulement la question | 3, prise : (a) |
| `Q3-a-Menu-Ventes-telephone` | menu | idem | 3, prise : (a) |
| `Q4-a-b-Le-client-a-dit-non` (planche) | 6 et 8 | V-F-10 | **4, à décider** |
| `Q4-a-…-telephone`, `Q4-b-…-telephone` | 6 et 8 | V-F-10 | **4, à décider** |
| `Q5-a-b-Le-client-a-dit-oui` (planche) | 4 et 8 | V-F-09 | **5, à décider** |
| `Q5-a-…-telephone`, `Q5-b-…-telephone` | 4 et 8 | V-F-09 | **5, à décider** |
| `Q6-a-Devis-de-cote` | 8 | V-B-07, V-B-10, V-F-11 | **6, à décider** |
| `Q6-b-Devis-pleine-page` | 8 | V-B-10, V-F-11 | **6, à décider** |
| `Q6-c-Devis-sous-la-ligne` + tél. | 8 | V-B-10, V-F-11 | **6, à décider** |
| `Q6-a-b-Devis-ouvert-telephone` | 8 | V-B-07 (pleine page au téléphone) | **6, à décider** |
| `Q6-a-Facture-de-cote` | 9 | V-F-02, V-F-05, V-B-07, V-B-10 | **6, à décider** |
| `Q6-a-b-Facture-ouverte-telephone` | 9 | V-F-05, V-B-07 | **6, à décider** |
| `Factures` + tél. | 9 | V-F-05, V-E-08, V-E-17, V-B-01, V-B-02, V-B-08 | |
| `Encaissements` + tél. | 9 | V-E-08, V-E-17, V-B-01, V-B-08 | |
| `Editeur-devis` + tél. | 5 | V-E-11, V-E-12, V-E-13, V-E-15 (repère et touches) | |

## Le menu « … » d'une ligne : où va chaque action

Dix entrées, dont quatre groupes. Rien ne disparaît.

| Entrée | Contient |
|---|---|
| Modifier, Voir le PDF, Envoyer par email, Le client a dit oui, Le client a dit non, Supprimer | l'action elle-même |
| Liens et PDF | copier le lien du client, partager, télécharger, proforma, bon de commande en PDF, ce que le client a lu, lien interne sans prévenir, couper le lien |
| Versions et variantes | réviser, variante, variante de gamme, historique |
| Étude et 3D | concevoir ou voir en 3D, ouvrir dans une nouvelle fenêtre, conception électrique, étude bancable |
| Commande et chantier | convertir en bon de commande, créer ou voir le chantier |

« Approuver la remise » et « Contacter mon supérieur » ne viennent que si la remise l'exige ; ils prennent alors la place de l'action visible de la ligne. Cette règle est une proposition, elle n'est pas dessinée.

## Ce que les maquettes ne montrent PAS

**Choix non dessinés**
- Question 1, (b) et (c). Question 2, (b) et (c). Ces choix sont déjà écartés.
- Question 3, (b) et (c) au téléphone.
- Question 4 (c) et question 5 (c) : une phrase sous la planche, pas d'écran.
- Question 6 pour une facture : seul (a) est dessiné à l'ordinateur.

**Écrans et états non dessinés**
- Le thème sombre (V-B-05). Tout est en clair.
- Les listes vides, sans résultat, en erreur ou en chargement. Ces états ne sont dessinés que pour « À faire » ; les listes reprendront le même modèle.
- Le panneau « Filtres » ouvert, le filtre « Rangés », la fenêtre « Noter un paiement ».
- Trois sous-menus sur quatre : seul « Liens et PDF » est ouvert.
- L'éditeur dans la fiche lead, et le chemin vers WhatsApp en 4 clics (V-E-18).
- Le choix d'un produit dans l'éditeur, et ses onglets Client, Options et Conditions.
- Relances, avoirs, bons de commande (lot 10) : ils reprennent le modèle des lots 7 et 9.
- Les lots 1, 2, 3 et 11, et le lot 4 hors accord : la synthèse ne leur demande pas de maquette.

**Ce qu'une image ne peut pas prouver** (à tester à la construction)
- Le nombre de clics, le passage au clavier, le filtre gardé après rechargement, le tri sur toutes les pages.
- Un seul appel de synthèse pour « À faire » (V-E-16), la saisie retrouvée après une coupure (V-E-12).
- Un total servi égal à la somme de toute la vue (V-E-17).

**Points à savoir**
- La question 3 cite quatre écrans peu servis. La maquette range aussi « Avoirs » et « Import relevé bancaire » sous « Plus » : c'est une proposition.
- Les taux de TVA de l'éditeur (10 % panneaux, 20 % le reste) sont ceux d'aujourd'hui. Ils attendent la réponse du comptable (F12).
- « Pas d'ouverture vue » est voulu : on n'affirme jamais que le client n'a pas lu (V-F-11).

## Refaire les images

`node capturer.cjs` refait tout, `node capturer.cjs Factures.html` une seule page. Il faut Playwright installé. L'outil mesure aussi chaque page : 3 tailles de texte au plus, espacements par pas de 4, zones à toucher de 48 au téléphone et 40 à l'ordinateur, contraste d'au moins 4,5, aucun débordement, un seul bouton doré. Au dernier passage, les 35 pages étaient bonnes. Les images du dossier ont ensuite été allégées (256 couleurs).
