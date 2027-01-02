# L5 Paramètres et Portail — pourquoi chaque fichier de test neuf

Une ligne par tâche livrée qui a créé un fichier de test (garde AMET84). Une ligne cochée porte sur la partie livrée et son test ; les restes connus sont dits sur la ligne, le détail est dans `rapports/`.

## Portail client

- [x] PT-01 — PT-01 à PT-04, coquille des portails. Nouveau fichier car : aucun module ne testait la coquille commune `PortalClientLayout` : `frontend/src/features/portail/PortalLayout.test.jsx`.
- [x] PT-05 — PT-05 et PT-06, message d'ouverture d'un accès. Nouveau fichier car : l'adresse portée par l'e-mail et le renvoi quand il ne part pas n'avaient pas de module : `backend/django_core/apps/portail/tests/test_pt_acces_client.py`.
- [x] PT-13 — page de suivi du client. Nouveau fichier car : `tests_suivi_client.py` fait déjà 1903 lignes : `backend/django_core/apps/installations/tests_suivi_client_lien.py`.

## Mon compte et appareils

- [x] TP-01 — Mon compte renvoie à « Mes appareils ». Nouveau fichier car : la page `MonCompte` n'avait aucun module de test : `frontend/src/pages/parametres/MonCompte.test.jsx`.
- [x] TP-04 — mots de passe vides. Nouveau fichier car : la section n'avait aucun module de test : `frontend/src/pages/parametres/SecuriteCompteSection.test.jsx`.
- [x] TP-05 — appareils en clair. Nouveau fichier car : `lireAppareil` est une fonction neuve, testée sans monter d'écran : `frontend/src/pages/parametres/lireAppareil.test.js`.

## Page Paramètres

- [x] TP-02 — liste des sections au téléphone. Nouveau fichier car : `SettingsSidebar.test.mjs` lit la source sans DOM, ce test monte le composant : `frontend/src/pages/parametres/SettingsSidebar.mobile.test.jsx`.
- [x] TP-08 — avertir à la fermeture. Nouveau fichier car : le comportement traverse douze écrans et n'appartient au module d'aucun : `frontend/src/pages/parametres/fermeture.test.jsx`.
- [x] TP-10 — lecture ratée dite près de son bloc. Nouveau fichier car : un sujet par fichier sur le harnais partagé, aucun module de `ParametresEntreprise` ne couvrait la panne de lecture : `frontend/src/pages/parametres/ParametresEntreprise.echecLecture.test.jsx`.
- [x] TP-11 — liste vide après lecture réussie. Nouveau fichier car : la section Statuts n'avait aucun module de test : `frontend/src/pages/parametres/StatutsSection.test.jsx`.
- [x] TP-12 — taux de TVA, lien vers le champ. Nouveau fichier car : aucun module de `ParametresEntreprise` ne couvrait ce renvoi : `frontend/src/pages/parametres/ParametresEntreprise.tvaDefaut.test.jsx`.
- [x] TP-15 — cadences sans valeur coupée. Nouveau fichier car : les modules de `CadenceRelanceEditor` sont tous propres à un autre sujet, aucun ne porte la mise en page : `frontend/src/pages/parametres/CadenceRelanceEditor.largeur.test.jsx`.
- [x] TP-18 — recherche des réglages. Nouveau fichier car : aucun module ne montait la recherche sur toutes les sections : `frontend/src/pages/parametres/ParametresEntreprise.recherche.test.jsx`.
- [x] TP-25 — « État du système ». Nouveau fichier car : sujet neuf, sans module : `frontend/src/pages/parametres/ParametresEntreprise.etatSysteme.test.jsx`.
- [x] TP-26 — la recherche montre chemin et valeur (reste les valeurs des listes). Nouveau fichier car : sujet distinct des mots de la recherche, sur le même harnais : `frontend/src/pages/parametres/ParametresEntreprise.valeurs.test.jsx`.
- [x] TP-27 — ce qui va ensemble se voit ensemble. Nouveau fichier car : aucun module ne couvrait ce regroupement : `frontend/src/pages/parametres/ParametresEntreprise.ensemble.test.jsx`.
- [x] TP-28 — « Il reste à régler ». Nouveau fichier car : route de lecture et composant neufs : `backend/django_core/apps/parametres/tests_reste_a_regler.py`, `frontend/src/pages/parametres/ResteARegler.test.jsx`.
- [x] TP-40-phrases — la portée d'un réglage dite à côté du bouton, pour les sections dont la portée est établie (les autres restent sans phrase). Nouveau fichier car : composant neuf `PhrasePortee` : `frontend/src/pages/parametres/PhrasePortee.test.jsx`.
- [x] TP-42 — lecture seule sans le droit d'écrire. Nouveau fichier car : la section Clients n'avait aucun module de test : `frontend/src/pages/parametres/ClientsSection.test.jsx`.

## Journal, import et messages

- [x] TP-07 — chaque écriture de réglage laisse une trace. Nouveau fichier car : ce garde rejoue toutes les routes d'écriture, il n'est le test d'aucune en particulier : `backend/django_core/apps/parametres/tests_journal_reglages.py`.
- [x] TP-13 — aperçu des messages sans accolade. Nouveau fichier car : `MessagesSection` n'avait aucun module qui la monte : `frontend/src/pages/parametres/MessagesSection.apercu.test.jsx`.
- [x] TP-44 — aperçu avant import. Nouveau fichier car : `ExportSauvegarde` n'avait aucun module de test : `frontend/src/pages/parametres/ExportSauvegarde.test.jsx`.
- [x] TP-45 — journal des changements. Nouveau fichier car : page neuve : `frontend/src/pages/parametres/JournalChangementsPage.test.jsx`.
- [x] TP-46 — dernière modification. Nouveau fichier car : composant neuf : `frontend/src/pages/parametres/DerniereModification.test.jsx`.
- [x] TP-58 — « Remettre le texte d'origine ». Nouveau fichier car : aucun module de `ParametresEntreprise` ne couvrait les messages WhatsApp : `frontend/src/pages/parametres/ParametresEntreprise.texteOrigine.test.jsx`.
- [x] TP-63 — téléphones et RIB en arabe. Nouveau fichier car : le sens de lecture des numéros n'avait pas de module : `backend/django_core/apps/parametres/tests_arabe_sens_lecture.py`.

## E-mails et envois aux clients

- [x] TP-47 — page des envois automatiques. Nouveau fichier car : route et section neuves : `backend/django_core/apps/parametres/tests_envois_clients.py`, `frontend/src/pages/parametres/EnvoisClientsSection.test.jsx`.
- [x] TP-48-completude — un envoi non déclaré fait échouer un test (la moitié « couper l'envoi l'arrête » reste à faire). Nouveau fichier car : ce garde lit tout le programme en marche, à part du test de la route : `backend/django_core/apps/parametres/tests_envois_clients_complets.py`.
- [x] TP-49 — délai du rappel avant la date limite. Nouveau fichier car : le réglage est joué jusqu'à la tâche planifiée, aucun module ne le couvrait : `backend/django_core/apps/parametres/tests_rappel_avant_echeance.py`.
- [x] TP-56 — « M'envoyer un essai ». Nouveau fichier car : route d'envoi neuve, `tests_email.py` couvre les modèles enregistrés : `backend/django_core/apps/parametres/tests_essai_email.py`.
- [x] TP-57 — aperçu d'un e-mail pendant la saisie. Nouveau fichier car : route d'aperçu et composant neufs : `backend/django_core/apps/parametres/tests_apercu_emails.py`, `frontend/src/pages/parametres/EmailApercu.test.jsx`.

## Rôles et connexion

- [x] TR-41 — chaque droit a un nom et un domaine. Nouveau fichier car : la liste des noms est un module neuf, comparé au registre du serveur sans monter d'écran : `frontend/src/pages/admin/droitsParDomaine.test.js`.
- [x] TR-59 — un refus nomme le droit (et TR-62, « Mes droits »). Nouveau fichier car : la page de refus n'avait aucun module qui la monte, `index.vx131Forbidden.test.mjs` ne lit que son texte source : `frontend/src/features/auth/AccesRefuse.test.jsx`.
- [x] TR-65 — « Mes appareils ». Nouveau fichier car : page neuve, sans module de test : `frontend/src/features/auth/MesAppareilsPage.test.jsx`.
- [x] TR-preuves — qui obtient quoi sur chaque route, et ce qui ferme chaque jeton. Nouveau fichier car : la même table de routes est rejouée par chaque sorte d'appelant, à travers quatre applications ; aucun module existant ne les couvre ensemble : `backend/django_core/authentication/tests_matrice_acces.py`.
- [x] TR-portail — ce qu'un compte client, fournisseur ou partenaire atteint au bureau, et ce qui reste de sa séance quand le bureau ferme son accès. Nouveau fichier car : les trois sortes de compte y rejouent la table des routes de l'équipe, à travers cinq applications : `backend/django_core/authentication/tests_portail_connexion.py`.
- [x] TR-journal — chaque geste de sécurité laisse une ligne : qui, sur qui, quand, jamais un secret. Nouveau fichier car : les gestes viennent de cinq endroits (fiche, portail, Mes appareils, annuaire, commandes du serveur) et se lisent dans un seul journal : `backend/django_core/authentication/tests_journal_gestes.py`.
