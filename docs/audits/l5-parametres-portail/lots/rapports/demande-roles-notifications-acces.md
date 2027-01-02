# Demande à la session Notifications, de Rôles et connexion

**1. TR-60 : un type propre à « Demander l'accès ».** Construit le 02/01/2027 avec `APPROVAL_REQUESTED` (« Approbation demandée »), faute de type à lui : `authentication/demandes_acces.py`, clé de dossier `acces:<compte>:<page>`, lien vers la fiche de la personne. Proposé : `ACCES_DEMANDE`, « Accès demandé », famille « approbations », in-app et push allumés, pas d'e-mail. Migration de choix à votre main ; ensuite une ligne change chez moi.

**2. Un compte sans rôle n'est plus un destinataire.** `destinataires.py::destinataires_par_defaut` retient encore, comme Directeur, un ancien compte « admin » sans rôle : depuis REP-3, il ne voit plus rien. Dans une société qui n'a que lui et un Administrateur, l'événement n'arrive qu'à lui. Remplacer `core.passe_outre.est_directeur` par `authentication.role_tiers.est_directeur_en_fonction` (même règle, moins ces comptes). Essai : une société avec un tel compte et un Administrateur, `DEVIS_ACCEPTED` arrive à l'Administrateur.

**3. La demande attend hors des heures de travail.** Elle suit la règle commune ; l'écran le dit. Si le type `ACCES_DEMANDE` doit passer tout de suite (une personne bloquée attend), c'est à vous de le classer.

**4. Une erreur non rattrapée dans la suite d'écrans.** Suite entière jouée le 02/01/2027 : `SuiviEnvois.jsx:104` lit `page.lignes.length` quand la réponse n'a pas de `lignes`, pendant `ParametresEntreprise.droitModifier.test.jsx` (« ?onglet=notifications… »). Vitest la compte comme une erreur, donc la CI peut rougir. Soit l'essai sert une vraie réponse, soit l'écran attend `page?.lignes`.
