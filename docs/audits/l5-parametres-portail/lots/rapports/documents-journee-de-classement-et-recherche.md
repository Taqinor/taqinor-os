# Documents : une journée de classement, et la recherche

Joué le 02/01/2027 sur la société d'essai (4 700 documents inventés), en Commercial responsable à 1440 et en Directeur à
390. Captures : `captures-documents-maquettes/depot-30-fichiers-*.png`.

## Trente fichiers déposés d'un coup, réseau coupé au milieu

| Fichiers | Ce qui arrive |
|---|---|
| 8 photos de téléphone, une capture, une image WhatsApp, « Photo toiture Bennani » | envoyées |
| une photo très lourde | allégée, puis envoyée |
| 6 factures numérisées, 2 factures, une CIN, un contrat | envoyées |
| un PDF au nom arabe | envoyé, nom intact |
| 2 doublons, sous un autre nom | « Déjà là : … », au choix relier l'existant ou envoyer quand même |
| une photo HEIC | refusée sur ordinateur, avec quoi faire ; sur iPhone, la conversion n'est pas prouvée ici |
| une vidéo de 25 Mo, un tableur | « Type de fichier non autorisé », avec le nom |
| un PDF de 11 Mo, un PDF vide | refusés, avec le nom et la raison |

Coupure après 8 envois : les 8 restent acquis, les autres disent « Pas parti : plus de réseau ». Réseau rendu, « Tout
réessayer » finit en quelques secondes. Compte final aux deux largeurs : 23 envoyés, 2 doublons, 5 refusés, soit 30. En
base, 23 fichiers pour 23 contenus différents : rien de perdu, rien en double.

Corrigé (CHE-2) :

1. « Fichier trop volumineux » ne disait pas quel fichier.
2. Un fichier vide partait au serveur, qui répondait « File : Format non supporté ».
3. Fenêtre fermée pendant l'envoi : un doublon non renvoyé ne se disait nulle part. Un message le nomme.

## « À classer »

Les 23 fichiers y arrivent tous. « Photo toiture Bennani » propose le client Bennani et son devis.

Corrigé (CLS-1) : les 20 fichiers montrés, facture Lydec comprise, proposaient « client Bennani », parce qu'un seul
document du dossier commun lui était lié. Un dossier ne propose une fiche que si un quart de ses documents y tient. Et
« FAC » dans un nom ne propose plus n'importe quelle facture.

Un nom comme `Scan_0003.pdf` ne dit rien à l'ERP : sans lecture du contenu, la personne choisit la fiche.

## Recherche : ce qu'on tape, ce qu'on trouve

| Demande | Avant | Après |
|---|---|---|
| bennani ; Bennani Salma ; salma bennani | 14 ; 13 ; 13 | pareil |
| Bénnani | **0** | 14 |
| facture lydec ; lydec facture ; FACTURE LYDEC ; factures lydec ; facture de lydec ; "facture lydec" | 1 | 1 |
| lydec decembre | **0** | 1 |
| décembre 2026 | 1 | 1 |
| facture électricité | 941 | 941 |
| facture electricite | **0** | 941 |
| DEV-202701-0007 ; dev 202701 0007 ; 202701-0007 | 1 | 1 |
| FAC-FOURN-2291 ; 2291 | 1 ; 2 | pareil |
| 02/01/2027 ; janvier 2027 | **0** | ce qui a été déposé ce jour, ce mois |
| 2027-01-02 | 1 (par le nom) | ce qui a été déposé ce jour |
| IMG_4821 ; photo toiture ; contrat signe fassi | 1 | 1 |
| photo toit | 942 | 942 |
| الكهرباء | 1 | 1 |
| bennani, facture | **0** | 1 |
| photo bennani ; photos bennani | non joué | 3 |
| facture bennani ; facture de Bennani ; devis bennani | non joué | 1 |
| maintenence (faute de frappe) | 0 | 0 |
| DEV2027010007 (sans tirets) | 0 | 1 (02/01, CHE-3) |
| un numéro de téléphone | 0 | 13, par la fiche du client (02/01, CHE-3) |
| penalite (mot écrit dans un PDF) | 0 | 0 |

Corrigé (CHE-1) : accents ignorés, y compris ceux d'un fichier venu d'un Mac ; pluriels ; « de », « la » et virgules ;
jour ou mois ; « photo », « facture », « devis », « chantier » lus aussi sur la nature de la pièce. Une virgule seule
ne ramène pas toute la bibliothèque. La même lecture des accents sert à trouver les fiches de « À classer ».

Le prix : la recherche passe de 0,16-0,43 s à 0,34-0,65 s de temps serveur avec 4 700 documents. Le nombre de lectures
reste fixe (`test_listes_rapides.py`).

## Questions au fondateur

1. Le texte écrit dans les PDF n'est pas cherché : rien ne le lit aujourd'hui. Le lire sans service payant est possible
   pour les PDF nés d'un ordinateur, pas pour les numérisés. Le faire ? Conseil : oui, pour les nouveaux dépôts d'abord.
2. Plusieurs fichiers déposés ensemble gardent leur nom (« Scan_0003 ») ; le nom parlant n'est proposé que pour un
   fichier seul. Le proposer aussi pour un lot ? Conseil : oui, avec le nom du dossier.

## Tâches décidées

Inchangé : restent DT-34, DT-58 et DT-59 (vrais téléphones), DT-60 (décision du fondateur), ADOC170 (bureau).
