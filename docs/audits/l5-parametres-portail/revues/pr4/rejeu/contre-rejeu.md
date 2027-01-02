# Contre-rejeu à l'écran de la PR 1836 (commit d046f8445), 02/01/2027
Écran 127.0.0.1:5261, API 127.0.0.1:8051. Captures dans `captures/contre/`. Compte : rev_directeur.

## 1. F6 demande de signature simple : OK
- `/ged/approbation` > Signatures > « Nouvelle demande » > document essai-l5-cr4.pdf, nom, e-mail > « Créer la demande » : le corps envoie `"document":14` (nombre), POST ged/demandes-signature/ 201, ligne « En attente » après rechargement, menu de ligne > « Annuler la demande » 200, statut « Annulée ». Rejoué à 1280 et 390 (390/390, pas de débordement). pc-f6-creee, pc-f6-liste, tel-f6-creee, tel-f6-annulee.
- Circuit multi-signataires : creer-multi/ 201, « Terminer » puis ligne présente, annulation 200. f6-multi-creee, f6-multi-liste.
- **N1 (à corriger)** : l'écran de succès dit « Le signataire a reçu ce lien par email ». Dans cette pile l'e-mail n'est pas opérationnel (le même serveur répond « e-mail non opérationnel : identifiants non envoyés » pour l'accès portail) et le code n'envoie alors rien (`ged/services.py`, `_envoyer_lien_signature` rend False, AMSG81), mais la phrase est fixe (`ApprobationPage.jsx:599`). Le bureau croit le client prévenu et n'envoie pas le lien : la signature n'arrive jamais. La phrase devient visible parce que F6 est réparé. pc-f6-creee, tel-f6-creee. Attendu : « Le courriel n'est pas parti, envoyez ce lien vous-même » comme à l'invitation.

## 2. F7 liste vide : OK
- Fenêtre « Demander une signature » sans document : « Aucun document pour le moment. Ajoutez-en un, puis revenez ici. » + « Ajouter un document » qui mène à /ged. Dossier vide : « Ce dossier ne contient aucun document. Téléversez-en un pour démarrer. » + « Téléverser un document ». À classer : « Rien à classer ». f6-sans-doc, f7-ged, f7-dossier-vide, f7-a-classer.

## 3. F2 « Ouvrir un accès » : OK (avec N2)
- Avant de confirmer : GET comptes-portail/ (second onglet) 4 lignes, aucune pour Villa Tazi, aucun POST. « Annuler » : toujours 4, aucune ligne après rechargement, aucun POST donc aucun courriel. f2-confirmation, f2-annule.
- Confirmer (Omar Chraibi 1280, Youssef Berrada 390) : POST comptes-portail/ 201 + provisionner-acces/ 200, UNE ligne « Ouvert », fenêtre « Accès portail créé, e-mail non opérationnel : identifiants non envoyés ». f2-t6000, tel-f2-t14000.
- **N2 (à corriger)** : après « Ouvrir l'accès », rien ne montre que ça travaille (bouton toujours actif, pas d'attente). À 390 px, le premier POST a pris 9,3 s (lenteur de la pile probable) : écran inchangé tout ce temps (tel-f2-t1500, tel-f2-t6000). Une fois, la page rechargée environ 11 s après la confirmation (Villa Tazi) a laissé une ligne « Pas encore ouvert » sans accès (f2-liste). Attendu : bouton occupé jusqu'à la réponse. Reprise possible par « Ouvrir l'accès » sur la ligne.

## 4. F4 mot de passe posé à la main : OK
- Utilisateurs > Clients et partenaires > chraibi > Modifier > nouveau mot de passe > Enregistrer : toast « Mot de passe changé. Il n'a pas été envoyé : donnez-le vous-même à la personne. » ; fenêtre fermée, mot de passe absent de l'écran ; réouverture : champs vides. Le client connecté (390) lit « Le mot de passe que vous avez reçu est temporaire », plus de « par email ». f4-apres, f4-reouverture, tel-f4-client.

## 5. F3 rôle d'équipe sur un compte portail : OK
- Écran : la fiche s'intitule « Accès client », aucune liste de rôles, « Aucun rôle de l'équipe ne se donne ici ; pour un collègue, créez un autre compte. » f4-fiche-avant.
- Direct : PATCH users/6184/ {"role": Directeur} 400 et {"role": Commercial} 400, « Ce compte est celui d'un client, d'un fournisseur ou d'un partenaire : il ne reçoit pas un rôle de l'équipe. Invitez la personne comme collègue. ». role_id, roles, role_legacy, is_superuser, portail_client : 200 mais ignorés (relecture : rôle Portail client, is_superuser false, lien client inchangé).
- Liste Utilisateurs : onglets « Équipe (22) » / « Clients et partenaires (5) ».

- Paramètres « Équipe & rôles », onglet par défaut « Organisation » : aucun compte portail listé. Les sous-onglets Organigramme, Fonctions et Départements n'ont pas été ouverts. pc-param-equipe.

## 6. Non-régression : OK
- Connexion et déconnexion : les 5 rôles à 1280 (logout 200, puis /taches/aujourdhui renvoie à /login) ; commercial et technicien aussi à 390 (« Ouvrir le menu » > Déconnexion). Les 401 en console après déconnexion viennent des appels de session qui suivent.
- Cloche : s'ouvre pour les 5 rôles (pc-cloche-rev_*). À 390, feuille ouverte, « Reporter » > « Prochain jour ouvré » 200 avec « Annuler » (rouvrir/ 200), un toucher sur la bande au-dessus ferme la feuille. tel-n2-menu, tel-n4-fermee.
- Tâches « Aujourd'hui » à 390 : créer 201, « Fait » 200, « Annuler » 200, compteur revenu, 390/390. tel-t5-fait, tel-t6-annule.
- Documents à 390 : téléversement 201, fichier listé, 390/390. tel-upload-choisi, tel-apres-upload.
- « Votre dossier » ?langue=ar : droite à gauche, 390/390, lien « Français ». tel-ar.

## 7. Virement annoncé, côté bureau : OK
- /portail/administration > « Paiements de facture » > « Virements annoncés » : client, FAC-202701-0001, 20 580,00 MAD, reste dû, date du virement, reçu « Non joint », « À vérifier en banque » ; 1280 et 390. Le lien de facture (1280) ouvre /ventes/factures?facture=105, ligne en évidence, bouton « Encaisser ». Le Directeur a aussi la tâche « Virement annoncé par le client : à vérifier en banque ». pc-virement-bureau, tel-virement-bureau, pc-virement-facture.
- Non essayé : l'encaissement lui-même, « Rapprocher » sur la ligne « Initié » de « Paiements en ligne », le lien de facture à 390.
- Observation : la ligne de la facture ne signale pas elle-même l'annonce.

## Détail
- **N3 (détail)** : /ged/approbation > Signatures à 390 px, le bouton « Nouvelle demande » est coupé au bord droit. tel-f6-liste. Attendu : les deux boutons à la ligne.

## État laissé dans la base
- Comptes portail Omar Chraibi et Youssef Berrada : créés par ce contre-rejeu, accès « Fermé » (mot de passe posé à la main sur le compte d'Omar Chraibi). Une ligne « Pas encore ouvert » reste pour Villa Tazi.
- 5 demandes de signature, toutes annulées. essai-l5-cr4.pdf mis à la corbeille. Tâches « essai-l5 contre tel » et « essai-l5 tache pr4 » (restée du premier rejeu) supprimées. Lien de dossier El Amrani fermé. Report de notification annulé ; cloches ouvertes.
