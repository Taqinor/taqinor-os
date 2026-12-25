# Page publique du client, tour 12 : PROCHE

Pile `127.0.0.1:5261`, tête annoncée `85267443ff` (aucun écran ne l'affiche), jeudi 24/12/2026, 390×844 (maquette) ; 69 et 74 aussi à 360 et 1440.
9 liens publics ouverts : 68, 69, 70, 72, 73, 74, 75, 77, 80. Captures : `../preuve-12/PageClient-*.png` (noms abrégés sans ce préfixe), côte à côte `PageClient-cote-a-cote.png`.

Les dates lues par le client sont justes, et aucun prix n'est sur la page ni dans la réponse du serveur.
Deux points moyens empêchent FIDÈLE : la pastille « Vous êtes ici » coupée sur 74 (se corrige sans le fondateur) et les documents absents, PC4-05 (attend le fondateur).
La forme tient : sur 69 et 70, blocs, étapes et boutons sont à 2 px au plus de la maquette.

## Sort des écarts du tour 10
| Id | Sort | Ce que j'ai vu | Preuve |
|---|---|---|---|
| PC4-05 (moyen) | **TOUJOURS LÀ** | Ni « Devis signé » ni « Reçu de l'acompte » : « Aucun document à consulter pour le moment. » | `cote-a-cote` |
| PC5-05 | **TOUJOURS LÀ**, mineur | Avant le chargement (scripts retardés de 4 s) : page blanche, onglet « TAQINOR — ERP Agentique », description « devis, CRM, stock et facturation » | `avant-js-390` |
| PC3-04 | **TOUJOURS LÀ**, mineur | Page du compte rendu (72, 73) : ni nom de la société ni contact | `rapport3-390`, `rapport12-390` |
| PC4-08 | **TOUJOURS LÀ**, mineur | Ligne « Garanties et notices » absente | `cote-a-cote` |
| PC10-01 | **FERMÉ** | « Dernières nouvelles » est revenu avec les vraies dates : 72 (20 déc.), 73 (23 déc.), 74 (21 déc.), 75 (16 déc.), 77 (29 nov. et 14 déc.) | `p72` à `p77-390-entier` |
| PC8-01 | TENU | Voir les dates ci-dessous | |
| Dates du clic (relevé du tour 10) | **FERMÉ** | Plus aucun « 24 déc. » dû au clic sur « Matériel commandé » ou « Pose planifiée » | `p69`, `p70`, `p80-390-entier` |

## Dates lues par le client
| Chantier | Le client lit | Le bureau |
|---|---|---|
| 68 | pose prévue jeudi 24 décembre | fiche : pose le jeudi 24 décembre |
| 69 | pose prévue lundi 28 décembre, 8 h à 9 h ; étapes sans date | fiche : lundi 28 décembre |
| 70 | pose prévue samedi 26 décembre | passage de pose le 26 |
| 72 | commencée le 20, reprise le 27, fin le 28 | passages les 20, 27, 28 |
| 73 | commencée le 23, jour 2 sur 4, fin le 26 | passages du 23 au 26 |
| 74 | « Pose · 21 déc. », « Mise en service, prévue le 24 décembre » | pose réelle le 21, mise en service prévue le 24, non faite |
| 75 | « Pose · 16 déc. », passage prévu le 26 | pose réelle le 16, contrôle le 26 |
| 77 | « Pose · 29 nov. », réception le 14 décembre | pose réelle le 29/11, réception le 14/12 |
| 80 | pose prévue lundi 28 décembre ; « 22 déc. Votre matériel est commandé. » | fiche : 28 décembre ; bon de commande daté du 22/12 |

74 : l'étape pas encore faite dit bien « prévue le », jamais la date du clic.
La fiche a été relue à l'écran pour 68, 69, 74 et 80 ; pour les autres, la colonne vient des données servies au bureau.

## Nouveau
- **PC12-01, moyen** (la pastille coupée, déjà connue). 74 à 390 : « Mise en service, prévue le 24 décembre » passe sur deux lignes, la pastille se resserre à 83 px au lieu de 91, « Vous êtes ici » se plie en deux et ses deux lignes sont coupées, presque illisibles. Pareil à 360 (76 px). À 1440, tout va bien. Le client le voit pour toute étape en cours avec une date prévue, sur téléphone. Attendu : la pastille sur une ligne, entière. `p74-390`, `p74-360`, `p74-1440`.

## Liste exacte de ce qui sépare encore l'écran de la maquette
### Se corrige sans le fondateur
1. **PC12-01, moyen** : pastille coupée. **Absente du texte d'ACHT1981.**
2. PC5-05, mineur : page blanche et titre interne avant le chargement (ACHT1932).
3. PC3-04, mineur : compte rendu sans marque ni contact (ACHT1981).

### Attend une décision du fondateur
1. **PC4-05, moyen** : devis signé et reçu d'acompte à télécharger. Un lien sans compte peut-il montrer des montants ? (D-CHL5-47)
2. PC4-08, mineur : ligne « Garanties et notices : remises le jour de la réception » (D-CHL5-48).

### Vient des données semées, pas compté
« · 1er déc. » à côté de « Devis signé » (aucune date de signature dans la base), « reçu le 15 déc. », nouvelles avec photos, « M. », prénom de la conseillère. Le code peut-il montrer la date de réception du matériel ? Pas prouvé ici.
69 montre « Date confirmée avec vous par téléphone » à la place du bouton : normal. Le bouton doré est à la place exacte de la maquette sur 70.

### Écart gardé
« Nous vous écrivons à chaque étape » omis (D-CHL5-24).

## Aucun prix
Recherche de sommes (DH, MAD) et de champs de prix, coût, marge ou montant dans la page et dans les réponses du serveur, sur les 9 pages et les 2 comptes rendus : rien.

## À ne pas casser
- « prévue le » pour une étape à venir, vraie date pour une étape faite, rien quand on ne sait pas.
- Le client et la fiche du bureau disent la même date de pose.
- WhatsApp et Appeler toujours visibles en bas ; aucun débordement à 390 et 360 ; aucune erreur de console.

## Pas essayé
- Confirmer ou proposer une date : cela écrirait. WhatsApp, Appeler, PDF du compte rendu : pas cliqués. Client opposé, lien expiré, hors ligne : pas rejoués à ce tour.

## Données
En demandant leur lien, j'ai créé les liens de compte rendu des interventions 3 et 12. Les pages de 73 et 72 montrent donc maintenant « Compte rendu d'intervention · 23 déc. » et « · 20 déc. », absents avant (`p73-apres-cr-390`, `p72-apres-cr-390`). Les liens de suivi des 9 interventions ont pu être créés de la même façon. Je ne les ai pas retirés : rien ne se supprime.
