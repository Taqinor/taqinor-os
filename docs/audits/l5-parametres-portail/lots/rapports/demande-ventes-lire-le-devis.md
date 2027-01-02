# Demande à Ventes : rendre le devis envoyé, pour « Votre dossier » (D-PP-24, question W)

**Décision du fondateur (02/01/2027)** : sur « Votre dossier », le client lit son devis directement.

**Ce qui manque.** `apps/ventes/selectors_portail.py` sait rendre un devis signé (`pdf_devis_signe`), pas un devis envoyé.

**À faire** : appliquer `demande-ventes-lire-le-devis.patch` (même dossier), un seul fichier produit et son test.
1. `devis_du_dossier_client` : une clé de plus par devis, `pdf` (vrai si le document peut se lire).
2. `pdf_devis_du_client(company, client_id, devis_id)` : `(octets, nom)` ou `None`. Le moteur `/proposal` et lui seul, rien d'enregistré, aucun statut écrit.
3. Le rendu de `pdf_devis_signe` est sorti tel quel dans `_rendre_devis`, pour ne pas l'écrire deux fois.

**Règle à garder.** Le dernier lien du devis (l'ouvert, sinon le dernier créé) commande : code de lecture, PDF retiré ou lien coupé
par le bureau : pas de lecture ici. Son filigrane et ses sections retirées suivent le document. Sans lien : le format du dernier rendu.

**Côté portail, c'est prêt et éteint.** La page et la route `documents/devis/<id>/` lisent la clé `pdf` ; tant que Ventes ne la sert pas,
rien ne change pour le client. Aucune autre livraison n'est à faire après le correctif.

**Deux choix laissés à Ventes.**
- Devis envoyé sans aucun lien (PDF partagé) : servi sans filigrane, comme le PDF que le client a déjà. `schema_electrique_de_la_page`
  applique, lui, le niveau « standard » dans ce cas ; pour s'aligner, ajouter `watermark=True, kit_agrege=True`.
- Lire le devis ici se note dans l'activité du client, pas comme une ouverture du devis : une relance « pas encore ouvert » peut encore partir.

**À regarder aussi** : la route existante du devis signé sert l'exemplaire même quand le lien du devis retire le PDF.

**Preuve** : avec le correctif, les tests de Ventes ci-joints et ceux du portail sont verts ; relu par un relecteur neuf avec le vrai moteur.
