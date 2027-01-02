# Documents : suites du 02/01/2027, second lot

**En bref.** Le défaut de contrôle est réparé, le compteur du dépôt baisse, le certificat du fabricant a sa place côté Documents
(le SAV doit l'allumer), et la limite de la page de signature a été mesurée : elle gêne de vrais clients.

| Demande | État |
|---|---|
| Deux contrôles CI rouges sur « Ne concerne aucune fiche » | Réparés : le document se cherche dans la société de la personne, et le geste exige le droit « Classer et modifier les documents », comme le bouton à l'écran. Testé |
| « Fichiers encore acceptés » après un dépôt | Réparé et testé : le nombre baisse à la fin de chaque envoi ; un envoi raté relit le lien ; à 0 le choix se ferme ; un fichier en trop est écarté avant l'envoi, avec la raison |
| Garanties, étapes 1 et 2 | Part de Documents construite et testée ; demande au SAV : [demande-sav-garanties.md](demande-sav-garanties.md) |
| Sous-traitants | Proposition : [documents-proposition-sous-traitants.md](documents-proposition-sous-traitants.md) |
| Devis PDF des prospects « Darija » | Restent en arabe ; rien touché |
| Liens masqués dans les journaux | Fait côté Django et testé ; nginx et Caddy : [demande-nginx-liens-documents.md](demande-nginx-liens-documents.md) |
| Limite de 10 demandes par minute | À passer à **60, avec une réserve de 20** (même demande) |

## Ce que la mesure a montré

Sur un vrai nginx : avec la limite d'aujourd'hui, **un seul client qui envoie 20 photos n'en fait arriver que 11**, et sur cinq
personnes qui signent ensemble au même bureau, une seule finit. À 60 par minute, les 20 photos arrivent et dix personnes signent
ensemble. Ce n'est pas un choix pour le fondateur : la sécurité vient du jeton et des freins de Django, qui ne changent pas.

## Une découverte sur les sous-traitants

Ma proposition précédente disait « la table existe dans Chantiers, sans écran ni alerte ». C'est vrai de cette table, mais incomplet :
un sous-traitant est un fournisseur, et **la fiche du fournisseur a déjà** ses papiers, leurs dates et l'alerte 30 jours avant.

## Ce qui attend quelqu'un d'autre

- **SAV** : les cinq lignes de sa demande ; les deux premières dans la même livraison.
- **Propriétaire de nginx et Caddy** : le masquage et la limite.
- **Fondateur** : une question, à la fin de la proposition sur les sous-traitants.

# Troisième tour (02/01/2027)

**Question au fondateur, sans blocage.** Sous-traitants : je recommande de commencer par les étapes 1 à 3 de
[documents-proposition-sous-traitants.md](documents-proposition-sous-traitants.md), sur la fiche du fournisseur, qui a déjà ses papiers, leurs
dates et l'alerte à 30 jours. C'est le propriétaire du Stock qui les construirait.

| Sujet | Ce qui a changé |
|---|---|
| Modèles de documents | Une image incluse se reconnaît à ses octets ; aucune ressource extérieure n'est ouverte ; « R&D » s'imprime « R&D » ; une feuille de style très longue ne bloque plus le serveur |
| Dépôt par lien | « Réessayer » ne range plus le fichier deux fois, même quand les deux envois se croisent ; un lien rempli dit que tout est arrivé |
| Partage de plusieurs documents avec mot de passe | La personne voit la liste avant de télécharger |
| Volet des pièces d'une fiche | Renommer, partager plusieurs documents d'un coup, pièce demandée avec le fichier reçu ; la marque interne d'une photo de terrain ne se lit plus |
| Qui a accès à un document | Dit ce que chaque personne voit vraiment, compte fermé ou terminé compris |
| Pièces attendues | La liste suit les dossiers que la personne lit ; une relance n'est annoncée que si quelqu'un a été prévenu |
| Approbations | « Approuver » seulement quand le serveur l'accepte ; un modèle se crée à l'écran, avec ses champs entre crochets |
| Rangement automatique | Mots simples ; une règle existante se modifie |
| Numériser et téléverser | Photos protégées au départ, fichiers refusés nommés avec leur raison, rien hors de l'écran à 390 px |
| Accès à un document | Le premier droit posé ferme le document aux autres : l'écran le dit avant, avec leurs noms |
| Étiquettes, règles | « Étiquette » et « armoire » partout dans ces écrans ; une étiquette n'existe plus en double au même niveau ; cartes lisibles et boutons de 44 px |
| Générer un document | Chaque champ est exigé ; l'écran dit où le PDF est rangé et l'ouvre |
| Demander une pièce | À une personne de la société, que l'application prévient, ou à un contact externe |
| Accueil au téléphone | Les dossiers se voient à l'arrivée ; favoris et récents tiennent sur une ligne |
| Liste des documents | Badge « Ne pas modifier », « Annuler » après un rattachement, outils non branchés masqués, documents du même nom distingués par leur dossier |

Relectures : une adverse sur le nettoyage des modèles, une du code du tour, trois rejeux à l'écran ; tous leurs constats retenus sont corrigés.

## Hors de mes fichiers

- **`core`** : la seconde barrière des PDF, un paramètre facultatif : [demande-core-pdf-ressources.md](demande-core-pdf-ressources.md).
- **Interface commune** : le bandeau « Hors ligne » (`ui/OfflineState.jsx`) promet que « les changements seront synchronisés » ; sur une page
  publique de dépôt ou de signature, rien ne se synchronise. Et quand un lot entier est refusé, le message commun répète l'avis de l'écran.
- **Portail** : un de ses tests (`test_txt_messages_client.py`) lit le code source, ce que la garde refuse.
- **Comptes** : la liste `/users/` ne dit pas qu'un compte est un compte de portail ; il apparaît donc dans « Demander à ». Le serveur, lui, ne
  le compte jamais comme prévenu. Un champ `portee` dans cette liste suffirait à le masquer.
- **Pièces jointes communes** (`records/storage.py`) : un fichier vide est refusé comme « format non supporté » ; « fichier vide » serait juste.
- **Arabe** : 144 phrases à relire, dont 3 ajoutées après le premier envoi du fichier : [arabe-a-relire-documents.md](arabe-a-relire-documents.md).

## Pas construit, et pourquoi

- **Retirer une demande d'approbation** : le serveur n'a pas de statut pour cela ; un approbateur peut la rejeter.
- **Essais sur de vrais téléphones** (DT-58, DT-59) : pas possibles d'ici.
