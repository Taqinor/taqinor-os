# Rejeu à l'écran de la PR 1836 (02/01/2027)
Écran 127.0.0.1:5261, API 127.0.0.1:8051, code-courant = code-8082f5c7c. Tailles 1280x850 et 390x844. Captures dans `captures/`.
Comptes : rev_directeur, plus un compte d'essai `essai-l5-pr4` (invité pendant le rejeu). Aucun mot de passe `rev_*` changé.

## Priorité 1, connexion et comptes

### a. Désactiver / réactiver : PARTIEL (pas de perte, pas de fuite, pas de plantage)
- Désactiver (menu de la ligne, Équipe) : PATCH users/6182/ 200, « Le compte d'essai-l5-pr4 est désactivé. » ; réactiver : PATCH 200, reconnexion 200 (pc-a6-reactive, pc-a7-reconnecte).
- Personne connectée, clic suivant dans l'application, 1280 et 390 : fenêtre « Votre compte est fermé », 401 sur les lectures et sur token/refresh, « Aller à la page de connexion ». Aucun plantage (pc-a8, tel-a8). FONCTIONNE.
- Nouvelle connexion avec le BON mot de passe, compte désactivé : POST token/ 401 « Identifiant ou mot de passe incorrect. » (pc-a5-compte-ferme). Attendu par la consigne : une phrase « compte fermé ». La personne croit s'être trompée et va chercher un nouveau mot de passe. Le tri TR-13 demande la même réponse pour tous : choix apparemment voulu, à trancher (à corriger ou assumé).
- Détail : derrière la fenêtre, la page Leads affiche « Erreur : Compte desactive. » sans accents (floutée, pc-a8).

### b. Changer son mot de passe (Mon compte) : FONCTIONNE
- Joué sur le compte d'essai (pas sur rev_*). Mauvais mot actuel : 400, « Mot de passe actuel incorrect. ». Bon : 200, « Mot de passe mis à jour. », cette session reste (mes-appareils n'affiche plus qu'elle), l'autre (iPhone simulé) reçoit 401 et revient à /login. 1280 et 390 (pc-b2, pc-b3, pc-b4, tel-*).
- Détail : l'autre appareil retombe sur la page de connexion sans aucune phrase (« vous avez été déconnecté ») (tel-b4-B-ferme).

### c. Mes appareils : FONCTIONNE
- Liste (3 sessions, « Cet appareil »), « Déconnecter tous les autres appareils » + confirmation : fermer-les-autres 200, « 2 appareils sont déconnectés. Celui-ci reste ouvert. », les autres reçoivent 401 (pc-c1..c3, tel-c1..c3).
- Alerte « Nouvelle connexion » de la cloche : mène à /mes-appareils?alerte=<id>, « <appareil>, le … Était-ce vous ? ». « Ce n'était pas moi » : autres sessions fermées, arrivée sur Mon compte (pc-c5, pc-c6, tel-*). Alerte d'un appareil déjà fermé ou id inconnu : « Cet appareil est déjà déconnecté… » (pc-c7).

### e. Inviter une personne : FONCTIONNE
- POST users/inviter/ 201 ; « Le courriel n'est pas parti … Envoyez-lui ce lien vous-même » + Copier le lien ; acceptation en contexte privé (« Bienvenue », identifiant affiché), choisir/ 200, connexion 200 ; lien rouvert : « Ce lien a déjà servi » (e1..e7).
- À vérifier : le lien rendu pointe vers http://127.0.0.1:8051 (port de l'API), pas vers l'écran. Probablement le réglage de cette pile (aucune adresse d'écran dans chl5.env) ; à confirmer en production. Rejoué en remplaçant l'hôte par :5261.

### d. Mot de passe oublié : PARTIEL (fin du parcours NON VÉRIFIÉE)
- E-mail connu et inconnu, 1280 et 390 : même écran « Si un compte existe pour …, un lien vient de partir », POST 200 dans les deux cas, même délai de renvoi de 45 s (pc-d-connu, pc-d-inconnu, tel-d-*). Lien faux : « Ce lien ne marche pas » + « Demander un lien » (pc-d-lien-faux). FONCTIONNE.
- Suivre le lien reçu : NON VÉRIFIÉ. La pile écrit les courriels dans la console du conteneur (EMAIL_BACKEND console) et toute commande docker m'est interdite. La page « Choisissez votre mot de passe » elle-même a été jouée par l'invitation (même écran).

### f. Rôle réduit pendant la session : FONCTIONNE (avec F1)
- Responsable vers Lecture seule pendant que la personne est connectée (1280 et 390) : au clic suivant, 403, « Vos droits ont changé. Le menu montre maintenant ce que votre rôle permet. », POST crm/leads/ 403 « Vous n'avez pas la permission » (pc-f2-clic, pc-f3-creer).
- **F1 (à corriger)** : après rechargement, le rôle Lecture seule voit encore « + Nouveau lead » (en-tête, état vide, bouton flottant au téléphone) et « Importer » ; le formulaire s'ouvre, on le remplit, le refus ne tombe qu'à l'enregistrement. Attendu : boutons absents. La liste vide dit aussi « Créez votre premier lead » à quelqu'un qui ne peut pas créer (pc-f4-recharge, tel-f4-recharge).
- Détail : le menu de gauche affiche « VIEWER » (anglais) pour ce rôle (pc-f4-recharge).
- À vérifier : ce rôle voit 0 lead alors que la société en a (probable portée « mes leads » ; non prouvé).

### g. Couper l'accès portail d'un client : FONCTIONNE
- Client de test « Maison Sans Nouvelle » : « Ouvrir un accès » puis « Ouvrir l'accès » (provisionner-acces/ 200, « e-mail non opérationnel : identifiants non envoyés ») ; mot de passe posé par le Directeur dans Équipe (reinitialiser-mot-de-passe/ 200) ; client connecté (1280, 390). Interrupteur « Accès » : confirmation claire « se ferme immédiatement, y compris une session déjà ouverte », PATCH 200, « Fermé » ; session du client : 401 au clic suivant et retour /login ; nouvelle connexion 401 ; rouvrir : 200 (pc-g6..g9, tel-g6..g9).
- La connexion refusée dit « Identifiant ou mot de passe incorrect » (même remarque qu'en a).
- F2 (à corriger) : « Ouvrir un accès » (en haut) CRÉE la ligne (POST comptes-portail/ 201) avant la confirmation ; si on annule, une ligne « Pas encore ouvert » reste (g2-ouverture, g3-ouvert).
- F3 (détail) : dans Équipe, un compte Portail client s'ouvre sous « Employé — … » et sa liste de rôles propose Directeur et Administrateur (g4-modifier-client ; changement non tenté).
- F4 (détail) : après un mot de passe posé à la main par le Directeur, la page du client dit « Votre mot de passe a été transmis par email » (pc-g6-client).

## Priorité 2

### Paramètres — FONCTIONNE
rev_directeur, 1280 et 390 : aucun « Enregistrer » avant, un seul après la première frappe, aucun après l'avoir effacée (rien enregistré). rev_commercial : /parametres et /admin/users mènent à /403 « Cette page n'est pas ouverte à votre rôle ». Captures pc-p1, pc-p2, tel-p1, tel-p2 (mesures DOM, non relues à l'œil), pc-p3, tel-p3-commercial. Non vérifié : l'entrée de menu est-elle masquée au Commercial.

### Documents, joindre en lecture seule — FONCTIONNE
Compte d'essai en rôle « Utilisateur » (droits *_voir seulement), fiche client El Amrani Villa : POST records/attachments/ 201, « Envoi terminé : 1 sur 1 » (pc-q4-joint). Voulu d'après le code (DT-40 : qui voit la fiche y ajoute).
- F5 (à corriger) : ce même rôle « Utilisateur » voit « Nouveau client » et « Importer » sur la liste Clients (pc-q2b-clients) ; même famille que F1. Enregistrement non tenté.

### Documents, demande de signature — CASSÉ
- F6 (BLOQUANT, antérieur à la PR : commit 874ed839d9 déjà dans main) : /ged/approbation > Signatures > « Nouvelle demande » > choisir un document, nom, e-mail > « Créer la demande » : POST ged/demandes-signature/ 400, toast « Document : Un nombre entier valide est requis. » Aucune demande ne peut être créée par ce formulaire. L'écran envoie "document":"13" (texte), le serveur exige un entier. Rejoué 2 fois. Attendu : demande créée et lien affiché. Captures pc-s4-rempli, pc-s4-creee. Écran hors menu (D-PP-13).
- F7 (détail) : ce même choix « Document » sans document déposé ouvre une liste vide, sans phrase (pc-s3-docs du premier essai, GED vide).

### Notifications — FONCTIONNE
rev_directeur : « Reporter » > « Prochain jour ouvré » : POST reporter/ 200, toast avec « Annuler », ligne retrouvée sous « Reportées » (« retour lun. 8 h 30 »), « Annuler le report » rouvrir/ 200. 390 px : « Régler » mène à /parametres/notifications sur le type concerné, sans débordement (390/390). Captures pc-n2-menu, pc-n4-reportees, tel-n6-regler.
- Lenteur à noter (instrument, non comptée) : listes remplies après environ 7 s.

### Tâches — FONCTIONNE
Création 201, « marquée faite » (terminer/ 200) puis « Annuler » (gestes/annuler/ 200, compteur revenu), rappel « Le jour même » 00:05 refusé : rappels/ 409 « Ce moment est passé. » Tâche d'essai supprimée ensuite. Capture pc-t7-rappel. Non fait à 390 px.

### Documents, lien de signature annulé — FONCTIONNE
Demande créée par « Circuit multi-signataires » (creer-multi/ 201). Lien destinataire ouvert (document proposé), « Annuler la demande » annuler/ 200, lien rechargé : « Cette demande de signature a été annulée. Demandez un nouveau lien à la personne qui vous l'a envoyé. » (410). Captures pc-s7-avant, pc-s8-annulee, pc-s9-mort, tel-s9-mort.

### Portail — FONCTIONNE
390 px, sans login. Page de suivi (/intervention/…, liens.txt) : s'affiche, 7 étapes, sans débordement (tel-v1-suivi-fr). « Votre dossier » : lien créé sur la fiche (lien-dossier/ 201), page lue ; « J'ai effectué le virement » > « Prévenir le bureau » : virement-effectue/ 201, « Virement en vérification », reste dû affiché, conservé après rechargement ; « À faire » passe à « Rien pour le moment ». Arabe par ?langue=ar : rtl, sans débordement (tel-v10-annonce, tel-v11-ar). Aucun bouton arabe sur le dossier ni sur le suivi : voulu dans le code (ARABE_RELU = false) ; arabe du suivi non essayé. Arrivée de l'annonce côté bureau non vérifiée.
« Payer par virement » dit « Contactez-nous pour recevoir les coordonnées bancaires » (aucun RIB dans les réglages de cette base).

## À vérifier (non comptés)
- Suivi : « Mise en service, prévue le 28 décembre » montrée comme étape en cours le 02/01 (données de la base d'essai).
- Les liens copiés (invitation, signature, dossier, suivi) portent l'hôte 127.0.0.1:8051 (API) : probablement le réglage de l'instrument.

## État laissé
essai-l5-pr4 désactivé ; accès portail « Maison Sans Nouvelle » Fermé (compte créé par moi) ; liens « Votre dossier » fermés ; pièce jointe et document GED à la corbeille ; tâche supprimée ; report annulé. Restent : une demande de signature annulée (essai-l5-sig.pdf) et un virement annoncé sur FAC-202701-0001 (client d'essai essai-l5-etape0).

## Non essayé
Lien reçu par courriel de « Mot de passe oublié » (courriel en console, pas de docker) ; Tâches à 390 px ; Documents à 390 px.
