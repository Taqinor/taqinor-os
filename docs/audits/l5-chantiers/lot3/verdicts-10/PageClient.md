# Page publique du client, tour 10 : PROCHE

Tête attendue `306cc47fd7` : le dossier servi porte ce numéro ; aucun écran ne l'affiche, donc non prouvé par l'écran. Base neuve, jeudi 24/12/2026.
16 liens publics ouverts, 15 fiches ouvertes avec leur aperçu (compte directeur), tailles 390×844 (maquette), 360 et 1440.
Captures : `preuve-10/PageClient-*.png` (noms abrégés ci-dessous).

Le majeur du tour 8 est corrigé : plus aucun client ne lit une fausse date de pose. Un seul point empêche encore FIDÈLE :
le devis signé et le reçu de l'acompte ne sont pas sur la page. Il attend une décision de Reda, pas du code.

## PC8-01 : RÉGLÉ. Date de pose lue par le client et date de la fiche du bureau
| Chantier | Le client lit | La fiche dit |
|---|---|---|
| 68 Omar Tazi | prévue jeudi 24 décembre | pose le jeudi 24 décembre |
| 69 Bennani | prévue lundi 28 décembre, 8 h à 9 h | lundi 28 décembre |
| 70 Fassi | prévue samedi 26 décembre | samedi 26 décembre |
| 72 Kasbah | commencée dimanche 20 décembre, reprise le 27, fin le 28 | pose depuis le 20 décembre |
| 73 Atlas | commencée mercredi 23 décembre, jour 2 sur 4, fin le 26 | depuis le 23 décembre, jour 2 sur 4 |
| 74 Agdal | Pose · 21 déc. | lundi 21 décembre |
| 75 Chraibi | Pose · 16 déc. | mercredi 16 décembre, posé il y a 8 jours |
| 76 Tazi | Pose · 4 déc. (aperçu de la fiche : aucune visite, donc aucun lien public) | vendredi 4 décembre |
| 77 Al Manar | Pose · 29 nov. | dimanche 29 novembre |
| 80 Lahcen | prévue lundi 28 décembre | lundi 28 décembre |
| 71, 78, 79, 81, 82 | « Date de votre pose : à fixer avec vous. » (71, 78, 79, 81, 82 : aperçu) | pas de date de pose |

Le 24 n'apparaît que sur le chantier 68. Ce n'est pas le jour du semis repris par erreur : une visite de pose y est bien prévue ce jour-là.
Preuves : `p69-i10-390` à `p80-i16-390`, `fiche-68` à `fiche-82`, `fiche-<n>-apercu`.

### Dates des autres étapes (relevé demandé, pas compté en régression)
- « Matériel commandé · 24 déc. » : lu sur 69 et 70 (pages publiques) et 71 (aperçu). « 24 déc. Votre matériel est commandé. » dans les nouvelles de 69, 70, 71, 80, 82.
  C'est le jour du clic. Pour 82, le journal date ce passage du 9 décembre.
- « 24 déc. Votre pose est planifiée. » : lu sur 69 et 70. Même origine.
- De 72 à 77, cette date est cachée, car elle tomberait après la pose.
- « Mise en service » et « Réception avec vous » : aucune date sur aucune page. Les réceptions saisies de 76 (12/12) et 77 (14/12) ne sont pas dites au client.

## Ce qui sépare de FIDÈLE
| Id | Gravité | Constat | Preuve | Nature |
|---|---|---|---|---|
| PC4-05 | moyen | « Devis signé » et « Reçu de l'acompte » à télécharger n'existent pas : « Aucun document à consulter pour le moment. » | `cote-a-cote-390` | **demande une décision de Reda** (un lien sans compte peut-il donner des montants ?), puis code |

## Mineurs, une ligne chacun
- PC5-05, NON FAIT : avant chargement (scripts retardés de 4 s), page blanche, onglet « TAQINOR — ERP Agentique », description « L'ERP solaire de Taqinor : devis, CRM, stock et facturation. » `avant-js-390`. Fermable par le code.
- PC3-04 (reste), NON FAIT : la page du compte rendu n'a ni marque ni contact ; la réponse du serveur ne contient pas la société. Le PDF, lui, les porte. `rapport73-390`, `rapport73-1440`, `rapport73-pdf`. Fermable par le code.
- PC4-08, NON FAIT : ligne « Garanties et notices : remises le jour de la réception » absente. `cote-a-cote-390`. Demande une décision de Reda.
- PC10-01, nouveau : passé la pose (72 à 77), le bloc « Dernières nouvelles » a disparu ; au tour 7, 75 et 77 y lisaient le début de la pose à la bonne date. La page reste juste. `p75-i15-390`, `p73-i4-390`. Fermable par le code.

Compte : 1 réglé (PC8-01), 4 non faits (PC4-05, PC5-05, PC3-04, PC4-08), 0 régression sur un point déjà réglé, 1 nouveau (mineur).
PC5-04, PC7-01 et PC7-02 restent réglés.

## Tâche de fidélité ACHT1406 : TENUE À L'ÉCRAN pour la mise en page
Côte à côte à 390 : mêmes blocs, même ordre, boutons et bandeau au même endroit. Réserve : PC4-05.
« Bonjour M. Bennani » et « Karim, suit votre dossier » : tenus à 390, 360 et 1440 (`civilite-m-390`, `-360`, `-1440`).

## Fuites : aucune vue
- Atlas (73) porte déjà des consignes avec « 12 000 en espèces », « 3 200 », « code 4521 », « 78k ». Rien sur la page de suivi, sa réponse, la page du compte rendu ni le PDF. `atlas3-avec-consignes-390`, `rapport73-390`.
- Kasbah (72), repères posés puis retirés : consigne, horaires, nom et téléphone d'un contact sur site, note avec un montant. Rien sur la page, la réponse, le compte rendu ni le PDF. `kasbah12-marqueurs-390`, `rapport72-marqueurs-390`.
- Aucune clé de prix, coût, marge ou montant dans les réponses de ces pages. Le PDF porte le téléphone du client lui-même et celui de la société.

## Client opposé
- 81 : aperçu lisible (`fiche-81-apercu`). Ce chantier n'a aucune visite, donc aucun lien public.
- J'ai donc rattaché un moment le chantier 69 au dossier opposé (2401) : son lien, déjà créé, s'ouvre et reste entièrement lisible. `oppose-page-publique-390`.

## À ne pas casser
- Fassi : choix vide et même jour refusés avec un message clair ; hors ligne, la date tapée reste ; un double-clic n'envoie qu'une fois ;
  proposition puis confirmation relues après rechargement (`fassi-g2` à `g8`).
- Tous les liens d'un même chantier disent la même chose, et l'aperçu de la fiche aussi.
- Page sans réseau et lien inconnu : textes clairs (`sans-reseau-390`, `inconnu-390`).
- Le compte rendu s'ouvre depuis « Vos documents » et son PDF se télécharge.

## À vérifier
- Le serveur rend un lien de compte rendu, avec message WhatsApp prêt, pour une visite pas encore faite (intervention 15, « prête »). Le client qui l'ouvre lit « Ce lien n'est plus valide » (`rapport75-390`). Je n'ai pas cherché si un écran du bureau propose ce lien.
- Un compte rendu avec du matériel consommé, des photos ou des réserves : aucun dans la base, non essayé.
- WhatsApp et Appeler : destinations lues (numéro de la société), non cliquées.

## Changé dans la base
- Remis et relu : 75 et 72 (consignes, horaires, contact, note), 69 (lead, date de signature), lead 2400 (civilité, responsable).
- Fassi, intervention 8 : de nouveau 26/12 et « à confirmer », en passant par le 25. Restent des lignes au fil ; peut-être une tâche ou une notification au bureau, non vérifié.
- Restent : liens de suivi des interventions 2 à 17, liens de compte rendu des interventions 3, 12 et 15. Les pages d'Atlas et de Kasbah montrent donc « Compte rendu d'intervention », absent avant ces liens.
