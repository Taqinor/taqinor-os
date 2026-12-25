# Page publique du client, tour 8 : PROCHE

Tête servie `af9c55eb5`, base neuve, jeudi 24/12/2026. 16 liens publics ouverts, 7 aperçus de fiche, tailles 390×844 (maquette), 360 et 1440.
Captures : `preuve-8/PageClient-*.png` (noms abrégés ci-dessous).

La mise en page est celle de la maquette (`cote-a-cote-390`). Deux choses empêchent FIDÈLE : une date de pose fausse
lue par le client (majeur, régression) et l'absence du devis signé et du reçu (moyen, décision de Reda).

## Ce qui sépare de FIDÈLE
| Id | Gravité | Constat | Preuve | Nature |
|---|---|---|---|---|
| PC8-01 (régression) | majeur | **Le client lit une fausse date de pose.** Chraibi (75) : « Pose · 24 déc. » et « 24 déc. La pose a commencé. » ; la fiche du même chantier dit « pose le mercredi 16 décembre » et « posé il y a 8 jours ». Même chose pour Agdal (74, date de pose réelle 21/12) et Al Manar (77, 29/11). Le tour 7 lisait 16 déc., 21 déc. et 29 nov. | `chraibi-390`, `fiche-75`, `fiche-75-apercu`, `agdal-390`, `almanar-390` | fermable par le code |
| PC4-05 | moyen | « Devis signé » et « Reçu de l'acompte » à télécharger n'existent pas : « Aucun document à consulter pour le moment. » | `cote-a-cote-390` | **demande une décision de Reda** (un lien sans compte peut-il donner des montants ?), puis code |
| PC5-05 | mineur | Avant chargement : page blanche, onglet « TAQINOR — ERP Agentique », description « L'ERP solaire de Taqinor : devis, CRM, stock et facturation. » Scripts retardés exprès de 4 s. | `avant-js-390`, titres lus par script | fermable par le code ; les développeurs attendaient une réponse de Reda pour `index.html` et `nginx.conf` |
| PC3-04 (reste) | mineur | La page du compte rendu n'a ni marque ni contact ; la réponse du serveur ne contient pas la société. Le PDF, lui, porte la marque et le téléphone de la société. | `rapport-390`, `rapport-1440` | fermable par le code |
| PC4-08 | mineur | Ligne « Garanties et notices : remises le jour de la réception » absente. | `cote-a-cote-390` | **demande une décision de Reda**, puis code |

### PC8-01, détail
- Gestes : ouvrir le lien de suivi de l'intervention 15 (Chraibi), puis la fiche `/chantiers?id=75`, puis « Ce que voit le client ».
- Attendu : 16 déc., comme la fiche.
- Ces chantiers n'ont aucune visite de pose enregistrée. Le journal montre le passage à « En cours » le 24/12 : c'est ce jour que le client lit.
- Cause probable, lue dans le code servi et non prouvée par un essai : `selectors_lot.debuts_reels_de_pose`, ajouté par `fbe24b2dbb`,
  se replie sur le jour du passage à « En cours » sans regarder la date de pose réelle saisie.
- Limite : c'est le semis qui passe les statuts le 24 et pose ensuite la date réelle. Dans la vraie vie, le cas est celui d'un bureau qui met un chantier à jour en retard.

## Sort des points du tour 7
| Point | Sort | Preuve |
|---|---|---|
| PC5-04 aperçu 75 et 77 sans la visite | RÉGLÉ | Aperçu et page publique disent le même texte : « Passage prévu samedi 26 décembre. » (75), « Passage prévu aujourd'hui. » (77). `fiche-75-apercu`, `fiche-77-apercu`, `chraibi-390`, `almanar-390` |
| PC7-01 premier jour de pose | RÉGLÉ | Kasbah : « Pose commencée dimanche 20 décembre. », jour de la seule visite faite (prévue le 19). `kasbah12-390`, 3 liens identiques |
| PC7-02 fin de pose | RÉGLÉ | Kasbah : « Fin de la pose prévue lundi 28 décembre. » ; Atlas : « samedi 26 décembre ». `kasbah12-390`, `atlas4-390` |
| PC5-05, PC3-04, PC4-05, PC4-08 | NON FAIT | voir ci-dessus |

Compte : 3 réglés, 4 non faits, 1 régression, aucun autre point nouveau.

## Tâche de fidélité ACHT1406 : TENUE À L'ÉCRAN pour la mise en page
Mêmes blocs, même ordre, mêmes mesures qu'au tour 7 à 2 px près. Réserves : PC4-05 (documents) et PC8-01 (date fausse sur les chantiers posés).

## Données internes : aucune fuite vue
- Consignes d'accès, nom et téléphone d'un contact sur site, note interne : valeurs repères posées un moment sur Atlas (73). Aucune sur la page de suivi,
  sa réponse réseau, la page du compte rendu ni son PDF. Client sans téléphone : le PDF n'imprime pas non plus celui du contact sur site (`rapport73-pdf-contact`).
- Prix : la page de suivi fait un seul appel, sans aucune clé de prix, coût, marge ou montant.
- Non exercé : un compte rendu avec du matériel consommé. Atlas n'en a pas.

## Contre-vérifications permanentes
- Date de pose, pas celle du changement de statut : **NON TENU** (PC8-01). Tenu sur Kasbah et Atlas.
- « Bonjour M. Bennani » et « Karim, suit votre dossier » : TENU aux trois tailles (`civilite-m-390`, `-360`, `-1440`).
- Prénom tiré d'un identifiant : aucun vu. Le cas d'un compte sans prénom n'a pas été refabriqué.
- Titre une fois chargée : « Suivi de votre installation · TAQINOR Démo ». Avant : PC5-05.
- Lien pendant une pose de plusieurs jours : TENU (3 liens Kasbah, 4 liens Atlas, tous ouverts).
- Chantier 81 : lisible dans l'aperçu (`fiche-81-apercu`). Il n'a aucune intervention, donc aucun lien public à ouvrir.
- « Votre devis est signé. » : TENU. Sans date de signature, rien d'inventé ; avec le 1er décembre posé exprès, « 1er déc. » (`signe-1er-dec-390`).

## À ne pas casser
- Riad Fassi : choix vide et même jour refusés avec un message clair ; hors ligne, la date tapée est gardée ; un double-clic n'envoie qu'une fois ;
  proposition puis confirmation relues après rechargement (`fassi-g4` à `g8`).
- Si le bureau déplace la pose pendant que le client répond, il est prévenu et rien n'est enregistré sur l'ancienne date.
- Page sans réseau et lien inconnu : textes clairs, sans marque sur le lien inconnu (D-CHL5-16).

## À vérifier
- Ce message de date changée écrit « 25/12/2026 » alors que la page dit « vendredi 25 décembre ». Lu par script, sans capture gardée.
- Destinations de WhatsApp et Appeler : non cliquées à ce tour.
- « Matériel commandé · 24 déc. » suit le jour du semis ; je ne peux pas dire si une vraie commande donnerait la bonne date.

## Changé dans la base
- Remis et relu : 73 (consignes, contact, note), téléphone du client Atlas, 75 (contact sur site, deux fois), 69 (lead, date de signature), lead 2400 (civilité, responsable).
- Fassi (intervention 8) : de nouveau 26/12 et « à confirmer ». Pour y revenir, date passée au 25 puis au 26 par moi. Restent des lignes au fil :
  proposition, confirmations, déplacements ; peut-être une tâche au bureau, non vérifié.
- Une autre session a déplacé cette même visite pendant mon premier essai (26, 25, 26). Mon essai a alors confirmé le 25 ; j'ai rejoué ensuite.
- Restent : liens de suivi des interventions 2 à 17, liens de compte rendu des interventions 3 et 15. La page d'Atlas montre donc un document de plus.
