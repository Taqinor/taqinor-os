# L5 Paramètres et Portail — pourquoi chaque fichier de test neuf

Une ligne par tâche livrée qui a créé un fichier de test (garde AMET84). Une ligne cochée porte sur la partie livrée et son test ; les restes connus sont dits sur la ligne, le détail est dans `rapports/`.

## Portail client

- [x] PT-01 — PT-01 à PT-04, coquille des portails. Nouveau fichier car : aucun module ne testait la coquille commune `PortalClientLayout` : `frontend/src/features/portail/PortalLayout.test.jsx`.
- [x] PT-05 — PT-05 et PT-06, message d'ouverture d'un accès. Nouveau fichier car : l'adresse portée par l'e-mail et le renvoi quand il ne part pas n'avaient pas de module : `backend/django_core/apps/portail/tests/test_pt_acces_client.py`.
- [x] PT-13 — page de suivi du client. Nouveau fichier car : `tests_suivi_client.py` fait déjà 1903 lignes : `backend/django_core/apps/installations/tests_suivi_client_lien.py`.

## Mon compte et appareils

- [x] TP-01 — Mon compte renvoie à « Mes appareils ». Nouveau fichier car : la page `MonCompte` n'avait aucun module de test : `frontend/src/pages/parametres/MonCompte.test.jsx`.
- [x] TP-04 — mots de passe vides. Nouveau fichier car : la section n'avait aucun module de test : `frontend/src/pages/parametres/SecuriteCompteSection.test.jsx`.
- [x] TP-05 — Mon compte renvoie à « Mes appareils » au lieu d'une seconde liste ; pas de fichier de test neuf (essai dans `SecuriteCompteSection.test.jsx`).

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
- [x] TP-48-completude — un envoi non déclaré fait échouer un test et chaque interrupteur a son essai de coupure. Nouveau fichier car : ce garde lit tout le programme en marche, à part du test de la route : `backend/django_core/apps/parametres/tests_envois_clients_complets.py`.
- [x] TP-49 — délai du rappel avant la date limite. Nouveau fichier car : le réglage est joué jusqu'à la tâche planifiée, aucun module ne le couvrait : `backend/django_core/apps/parametres/tests_rappel_avant_echeance.py`.
- [x] TP-56 — « M'envoyer un essai ». Nouveau fichier car : route d'envoi neuve, `tests_email.py` couvre les modèles enregistrés : `backend/django_core/apps/parametres/tests_essai_email.py`.
- [x] TP-57 — aperçu d'un e-mail pendant la saisie. Nouveau fichier car : route d'aperçu et composant neufs : `backend/django_core/apps/parametres/tests_apercu_emails.py`, `frontend/src/pages/parametres/EmailApercu.test.jsx`.
- [x] TP-38 — « Enregistrer » au premier changement. Nouveau fichier car : la règle vaut pour tous les onglets, aucun module de `ParametresEntreprise` ne la portait : `frontend/src/pages/parametres/ParametresEntreprise.boutonAuChangement.test.jsx`.
- [x] TP-67 — TP-67 et TP-68, sections cachées selon le module et le rôle. Nouveau fichier car : `SettingsSidebar.test.mjs` lit la source, ce test monte la page avec chaque rôle : `frontend/src/pages/parametres/ParametresEntreprise.ongletsVisibles.test.jsx`.
- [x] TP-D43 — D-PP-43, le Directeur prévenu d'un RIB ou de droits changés. Nouveau fichier car : `apps/parametres/alertes.py` est neuf : `backend/django_core/apps/parametres/tests_alertes_directeur.py`.
- [x] TP-D47 — D-PP-47, accolade seule refusée et texte à lien envoyé. Nouveau fichier car : la même règle vaut pour trois routes d'écriture, et l'e-mail au lien réel n'avait pas de module : `backend/django_core/apps/parametres/tests_accolade_messages.py`, `backend/django_core/apps/ventes/tests/test_email_lien_client.py`.
- [x] TP-C12 — une seule notification pour une même panne. Nouveau fichier car : les modules d'`axios` lisent la source ou un autre sujet, celui-ci empile de vraies notifications : `frontend/src/api/axiosToastsEmpiles.test.jsx`.
- [x] S-8 — deux personnes sur « Messages & relances », et M-8 — quitter la page avec une saisie. Nouveau fichier car : module neuf `ecrituresConcurrentes.js`, aucun test ne montait deux écritures croisées : `frontend/src/pages/parametres/ecrituresConcurrentes.test.jsx`.
- [x] TP-D41 — D-PP-41, qui voit et change quoi, rôle par rôle. Nouveau fichier car : aucun module ne jouait toutes les sections avec les cinq rôles, au serveur et à l'écran : `backend/django_core/apps/parametres/tests_acces_par_role.py`, `frontend/src/pages/parametres/accesParRole.test.jsx`.
- [x] TP-41 — chaque réglage change ce qu'il annonce, ou est déclaré sans effet. Nouveau fichier car : les lecteurs sont dans dix modules, le réglage est ici, un fichier par famille : `backend/django_core/apps/parametres/tests_effets_devis.py`, `backend/django_core/apps/parametres/tests_effets_tarifs_documents.py`, `backend/django_core/apps/parametres/tests_effets_suivi.py`, `backend/django_core/apps/parametres/tests_effets_operations.py`, `backend/django_core/apps/parametres/tests_effets_societe.py`, `backend/django_core/apps/parametres/tests_effets_couverture.py`.
- [x] TP-30 — la page de refus dit à qui s'adresser et propose le retour. Nouveau fichier car : seul le routeur était testé, pas la page : `frontend/src/ui/Forbidden.test.jsx`.
