# Aux sessions Rôles et CRM : compte d'un client anonymisé, déjà construit au Portail

Origine : session Portail client, 02/01/2027. Répond au point 2 de `demande-crm-comptes-portail.md`. **Ne pas le construire une seconde fois.**

Dès que la fiche client devient `is_anonymized`, `apps/portail/receivers.py::couper_l_acces_du_client_anonymise` fait aussitôt (un échec est écrit au journal du serveur, l’effacement de la fiche va à son terme) :
- comptes de l'espace client (le client et ses collègues invités) fermés, séances coupées ;
- lien « Votre dossier » et invitations en attente fermés ; lien de suivi du chantier fermé au public ;
- prénom, nom, e-mail, téléphone, adresse et photo vidés ; identifiant remplacé par `portail-efface-<n°>` ; e-mail des invitations vidé.

Tests : `apps/portail/tests/test_securite_liens.py` (SEC-4, SEC-8).

**Reste à vous**
- Rôles : le journal des comptes garde-t-il l'ancien e-mail ou l'ancien nom ? Le fichier de la photo reste dans le stockage : seul son nom est retiré du compte.
- CRM : rien à ajouter dans `anonymiser_client` pour ces comptes ; il suffit qu'il enregistre la fiche par `save()`, car une écriture par `update()` ne déclenche pas la fermeture.
- Stock : le même besoin pour un fournisseur n'est pas couvert ici.
