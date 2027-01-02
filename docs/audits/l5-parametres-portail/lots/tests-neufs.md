# L5 Paramètres et Portail — pourquoi chaque fichier de test neuf

Une ligne par tâche livrée qui a créé un fichier de test (garde AMET84). Une ligne cochée porte sur la partie livrée et son test ; les restes connus sont dits sur la ligne, le détail est dans `rapports/`.

## Portail client

- [x] PT-01 — PT-01 à PT-04, coquille des portails. Nouveau fichier car : aucun module ne testait la coquille commune `PortalClientLayout` : `frontend/src/features/portail/PortalLayout.test.jsx`.
- [x] PT-05 — PT-05 et PT-06, message d'ouverture d'un accès. Nouveau fichier car : l'adresse portée par l'e-mail et le renvoi quand il ne part pas n'avaient pas de module : `backend/django_core/apps/portail/tests/test_pt_acces_client.py`.
- [x] PT-13 — page de suivi du client. Nouveau fichier car : `tests_suivi_client.py` fait déjà 1903 lignes : `backend/django_core/apps/installations/tests_suivi_client_lien.py`.
- [x] VC-11 — le client à plusieurs chantiers lit de quel chantier parle sa page. Nouveau fichier car : le module neuf `lieu_du_chantier.py` sert le suivi et « Votre dossier », et `tests_suivi_client.py` fait déjà 1903 lignes : `backend/django_core/apps/installations/tests_lieu_du_chantier.py`.
- [x] PT-12 — la prochaine nouvelle annoncée au client. Nouveau fichier car : route et composant neufs, et `tests_suivi_client.py` (1903 lignes) n'a plus la place : `backend/django_core/apps/installations/tests_prochaine_nouvelle.py`, `frontend/src/features/installations/fiche/ProchaineNouvelle.test.jsx`.
- [x] PT-24 — « Votre dossier », les factures lues par un lien sans compte. Nouveau fichier car : lien sans compte et page neufs, les modules du portail couvrent l'espace connecté : `backend/django_core/apps/portail/tests/test_pt24_lien_dossier.py`, `frontend/src/features/portail/dossier/DossierClientPage.test.jsx`.
- [x] PT-25 — « J'ai effectué le virement ». Nouveau fichier car : l'avis de virement a son modèle et son service neufs, à part du paiement en ligne de `test_paiement_portail.py` : `backend/django_core/apps/portail/tests/test_pt25_virement_effectue.py`.
- [x] PT-28 — « À faire de votre côté ». Nouveau fichier car : la liste croise devis et factures, sujet distinct de l'ouverture et de la fermeture du lien de `test_pt24_lien_dossier.py` : `backend/django_core/apps/portail/tests/test_pt28_a_faire.py`.
- [x] PT-30 — les documents du client rangés. Nouveau fichier car : le rangement et l'ouverture de chaque fichier montent la GED, qu'aucun module du lien de dossier ne prépare : `backend/django_core/apps/portail/tests/test_pt30_documents.py`.
- [x] PT-33 — demander une modification d'un devis, ou le refuser. Nouveau fichier car : écriture neuve du client sur un devis, `test_ntprt10_mes_devis.py` couvre l'espace connecté et non le lien : `backend/django_core/apps/portail/tests/test_pt33_reponse_devis.py`.
- [x] PT-35 — la panne signalée depuis le lien de suivi, et la note que le client lit. Nouveau fichier car : signalement, panneau et case à cocher neufs, aucun module du SAV ni du suivi ne les montait : `backend/django_core/apps/sav/tests_pt35_panne_client.py`, `frontend/src/features/installations/client/PanneClient.test.jsx`, `frontend/src/pages/sav/NoteTicket.test.jsx`.
- [x] PT-40 — qui envoie cette page. Nouveau fichier car : composant neuf `CoordonneesSociete` partagé par les pages par lien : `frontend/src/features/lien/CoordonneesSociete.test.jsx`.
- [x] PT-41 — PT-41 et PT-42, l'arabe des pages par lien. Nouveau fichier car : la traduction traverse le suivi et le dossier et n'appartient au module d'aucune des deux pages : `frontend/src/features/lien/PageBilingue.test.jsx`.
- [x] PT-44 — PT-44 et PT-45, l'écran « Liens envoyés ». Nouveau fichier car : écran et route neufs, qui réunissent les liens de suivi et de dossier : `backend/django_core/apps/portail/tests/test_pt44_liens_envoyes.py`, `frontend/src/features/portail/admin/LiensEnvoyesAdmin.test.jsx`.
- [x] RES-6 — une réponse perdue, renvoyée par le client, n'écrit qu'une fois. Nouveau fichier car : la même demande rejouée deux fois sur trois routes du portail à onglets n'avait pas de module : `backend/django_core/apps/portail/tests/test_res6_envoi_refait.py`.
- [x] BUR-1 — BUR-1 à BUR-6, le côté bureau du portail joué par rôle. Nouveau fichier car : un tableau des droits croise les huit listes et les gestes de l'écran, chaque module existant n'en couvre qu'une, et la page à onglets n'avait aucun test : `backend/django_core/apps/portail/tests/test_bur_roles.py`, `frontend/src/features/portail/admin/PortailAdminPage.test.jsx`.
- [x] TXT-1 — TXT-1 à TXT-5, les e-mails écrits au client du portail. Nouveau fichier car : les messages partent de quatre applications (portail, chantiers, SAV, notifications) et sont relus ensemble sur les mêmes défauts : `backend/django_core/apps/portail/tests/test_txt_messages_client.py`.
- [x] MAQ-1 — la demande d'un nouveau lien « Votre dossier ». Nouveau fichier car : le geste croise la page publique, la tâche, la notification et la liste du bureau ; aucun module existant ne couvre les quatre : `backend/django_core/apps/portail/tests/test_maq_demande_lien_dossier.py`.
- [x] CAS-1 — CAS-1 à CAS-5, cinq clients réels joués par leurs liens (deux installations, aucune facture, chantier clos, lien expiré, deuxième téléphone). Nouveau fichier car : chaque cas traverse le dossier, le suivi et les virements ; les modules existants n'en couvrent qu'un chacun : `backend/django_core/apps/portail/tests/test_cas_clients_reels.py`.
- [x] ACT-1 — ce que les clients font par leurs liens, lu en un seul endroit. Nouveau fichier car : aucun module ne réunit ouvertures, documents, virements, devis et pannes : `backend/django_core/apps/portail/tests/test_act_activite_clients.py`.
- [x] ACT-1 — l'écran « Activité des clients ». Nouveau fichier car : nouvel onglet, comme chaque onglet du bureau a le sien : `frontend/src/features/portail/admin/ActiviteClientsAdmin.test.jsx`.
- [x] VC-9 — un lien public qui contient un caractère nul rend 404. Nouveau fichier car : la règle vaut pour toutes les pages publiques de toutes les applications, aucun module d'une seule application ne peut la porter : `backend/django_core/core/tests/test_vc9_caractere_nul.py`.
- [x] A11Y-1 — A11Y-1 à A11Y-5, pages du client au clavier et au lecteur d'écran. Nouveau fichier car : les mêmes contrôles sont joués sur des pages de trois dossiers (suivi, dossier, virement), aucun module d'une page ne les rassemble : `frontend/src/features/lien/accessibilite.test.jsx`.
- [x] RES-1 — RES-1 à RES-5, réseau lent ou coupé sur les gestes du client. Nouveau fichier car : panne, virement et réponse au devis partagent la même règle (rien de perdu, rien d'envoyé deux fois), testée ensemble : `frontend/src/features/lien/envoi.test.jsx`.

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

## Rôles et connexion

- [x] TR-41 — chaque droit a un nom et un domaine. Nouveau fichier car : la liste des noms est un module neuf, comparé au registre du serveur sans monter d'écran : `frontend/src/pages/admin/droitsParDomaine.test.js`.
- [x] TR-59 — un refus nomme le droit (et TR-62, « Mes droits »). Nouveau fichier car : la page de refus n'avait aucun module qui la monte, `index.vx131Forbidden.test.mjs` ne lit que son texte source : `frontend/src/features/auth/AccesRefuse.test.jsx`.
- [x] TR-65 — « Mes appareils ». Nouveau fichier car : page neuve, sans module de test : `frontend/src/features/auth/MesAppareilsPage.test.jsx`.
- [x] TR-preuves — qui obtient quoi sur chaque route, et ce qui ferme chaque jeton. Nouveau fichier car : la même table de routes est rejouée par chaque sorte d'appelant, à travers quatre applications ; aucun module existant ne les couvre ensemble : `backend/django_core/authentication/tests_matrice_acces.py`.
- [x] TP-38 — « Enregistrer » au premier changement. Nouveau fichier car : la règle vaut pour tous les onglets, aucun module de `ParametresEntreprise` ne la portait : `frontend/src/pages/parametres/ParametresEntreprise.boutonAuChangement.test.jsx`.
- [x] TP-67 — TP-67 et TP-68, sections cachées selon le module et le rôle. Nouveau fichier car : `SettingsSidebar.test.mjs` lit la source, ce test monte la page avec chaque rôle : `frontend/src/pages/parametres/ParametresEntreprise.ongletsVisibles.test.jsx`.
- [x] TP-D43 — D-PP-43, le Directeur prévenu d'un RIB ou de droits changés. Nouveau fichier car : `apps/parametres/alertes.py` est neuf : `backend/django_core/apps/parametres/tests_alertes_directeur.py`.
- [x] TP-D47 — D-PP-47, accolade seule refusée et texte à lien envoyé. Nouveau fichier car : la même règle vaut pour trois routes d'écriture, et l'e-mail au lien réel n'avait pas de module : `backend/django_core/apps/parametres/tests_accolade_messages.py`, `backend/django_core/apps/ventes/tests/test_email_lien_client.py`.
- [x] TP-C12 — une seule notification pour une même panne. Nouveau fichier car : les modules d'`axios` lisent la source ou un autre sujet, celui-ci empile de vraies notifications : `frontend/src/api/axiosToastsEmpiles.test.jsx`.
- [x] S-8 — deux personnes sur « Messages & relances », et M-8 — quitter la page avec une saisie. Nouveau fichier car : module neuf `ecrituresConcurrentes.js`, aucun test ne montait deux écritures croisées : `frontend/src/pages/parametres/ecrituresConcurrentes.test.jsx`.
- [x] TP-D41 — D-PP-41, qui voit et change quoi, rôle par rôle. Nouveau fichier car : aucun module ne jouait toutes les sections avec les cinq rôles, au serveur et à l'écran : `backend/django_core/apps/parametres/tests_acces_par_role.py`, `frontend/src/pages/parametres/accesParRole.test.jsx`.
- [x] TP-41 — chaque réglage change ce qu'il annonce, ou est déclaré sans effet. Nouveau fichier car : les lecteurs sont dans dix modules, le réglage est ici, un fichier par famille : `backend/django_core/apps/parametres/tests_effets_devis.py`, `backend/django_core/apps/parametres/tests_effets_tarifs_documents.py`, `backend/django_core/apps/parametres/tests_effets_suivi.py`, `backend/django_core/apps/parametres/tests_effets_operations.py`, `backend/django_core/apps/parametres/tests_effets_societe.py`, `backend/django_core/apps/parametres/tests_effets_couverture.py`.
- [x] TP-D44 — D-PP-44, chaque réglage sensible se lit au journal, et l'export rend tout ce qu'il prend. Nouveau fichier car : un test par réglage, à travers six modules, par l'écran et par l'import : `backend/django_core/apps/parametres/tests_journal_sensible.py`.

## Tâches et agenda

- [x] TT-73 — un lead à relancer n'a qu'une ligne dans « Ma file ». Nouveau fichier car : la règle croise la relance du CRM et son activité, `tests.py` ne monte pas de cadence : `backend/django_core/apps/records/tests_ma_file_doublon.py`.
- [x] TT-50 — « Fait » s'annule et les activités faites se retrouvent. Nouveau fichier car : routes neuves (rouvrir, faites), sans module : `backend/django_core/apps/records/tests_tt50_faites.py`, `frontend/src/pages/activities/MesActivitesPage.gestes.test.jsx`.
- [x] TT-66 — un collègue est prévenu de l'activité qu'on lui confie. Nouveau fichier car : aucun module de `records` ne couvrait une notification à la création : `backend/django_core/apps/records/tests_tt66_prevenir.py`.
- [x] TT-74 — « Close par l'ERP ». Nouveau fichier car : règle neuve, jouée sur le vrai bus d'événements : `backend/django_core/apps/taches/tests/test_close_par_erp.py`.
- [x] TT-76 — appeler, écrire, se rendre sur place depuis la tâche. Nouveau fichier car : composant neuf : `frontend/src/features/taches/fiche/Joindre.test.jsx`.
- [x] TR-portail — ce qu'un compte client, fournisseur ou partenaire atteint au bureau, et ce qui reste de sa séance quand le bureau ferme son accès. Nouveau fichier car : les trois sortes de compte y rejouent la table des routes de l'équipe, à travers cinq applications : `backend/django_core/authentication/tests_portail_connexion.py`.
- [x] TR-journal — chaque geste de sécurité laisse une ligne : qui, sur qui, quand, jamais un secret. Nouveau fichier car : les gestes viennent de cinq endroits (fiche, portail, Mes appareils, annuaire, commandes du serveur) et se lisent dans un seul journal : `backend/django_core/authentication/tests_journal_gestes.py`.
- [x] DROITS-1 — qui peut quoi sur un fichier, rôle par rôle. Nouveau fichier car : tableau complet « geste × fiche × rôle » des documents, des pièces jointes et du portail, aucun module ne croisait les trois : `backend/django_core/apps/ged/tests/test_droits_des_documents.py`.
- [x] GROS-1 — photo de 25 Mo, HEIC, 200 pages, nom arabe, envoi coupé. Nouveau fichier car : les trois portes d'envoi (fiche, bibliothèque, lien de dépôt) jouées ensemble, aucun module ne les croisait : `backend/django_core/apps/ged/tests/test_fichiers_de_telephone.py`.
- [x] N2 — ouvrir l'accès une seule fois. Nouveau fichier car : deux demandes en parallèle demandent de vraies transactions (`TransactionTestCase`), que `test_pt_acces_client` n'a pas : `backend/django_core/apps/portail/tests/test_n2_ouvrir_acces_une_fois.py`.
- [x] SEC — ce qui ferme chaque route publique du portail, son plafond, ce qui s'écrit. Nouveau fichier car : tableau complet « route × cause de coupure » et garde « route neuve absente du tableau », aucun module ne croisait les routes : `backend/django_core/apps/portail/tests/test_securite_liens.py`.
- `frontend/src/features/lien/entree/AppliClient.test.jsx` (POI-2 : adresses, feuille de styles et sortie de l’entrée des liens client)
- `frontend/src/features/lien/entree/serviceWorker.test.js` (POI-2 : ancienne application hors ligne installée, le lien va d’abord au serveur)
- `frontend/e2e/lien-client.spec.js` (POI-2 : les liens client sur la version construite ; seul un navigateur voit quel HTML et quels morceaux arrivent)
- [x] SIG-1 — le circuit de signature de bout en bout, une fin par test (signée, refusée, échue, annulée, signée deux fois) et ce que le bureau récupère. Nouveau fichier car : les tests existants couvrent chacun une étape, aucun n'allait de la demande au fichier signé : `backend/django_core/apps/ged/tests/test_circuit_de_signature.py`.
- [x] N1 — le bureau lit si le courriel de signature est parti, et reprend le lien sinon. Nouveau fichier car : composant neuf partagé par la demande simple, le circuit et l'envoi en masse : `frontend/src/features/ged/advanced/LiensASigner.test.jsx`.
- [x] VIT-1 — chaque liste de Documents lit la base autant de fois pour 3 documents que pour 15, en Directeur et en Commercial, sous un plafond. Nouveau fichier car : `test_aprf36_documents_liste.py` ne couvre qu'une des huit listes : `backend/django_core/apps/ged/tests/test_listes_rapides.py`.
- [x] ACC-2 — une fenêtre de Documents fermée rend la main au bouton, ou au menu, qui l'a ouverte. Nouveau fichier car : composant neuf commun aux 16 fichiers qui ouvrent une fenêtre : `frontend/src/features/ged/ContenuFenetre.test.jsx`.
- [x] CHE-1 — la recherche de Documents comprend ce qu'on tape : accents, pluriels, dates, « photo bennani ». Nouveau fichier car : tableau de demandes propre au module neuf `mots_recherche.py` : `backend/django_core/apps/ged/tests/test_mots_de_recherche.py`.
- [x] CHE-2 — trente fichiers déposés d'un coup, réseau coupé : chacun arrive une fois ou dit pourquoi non. Nouveau fichier car : `hooks/useEnvois.js`, commun à cinq écrans, n'avait pas de test à lui : `frontend/src/hooks/useEnvois.test.jsx`.
- [x] TP-MAQ-ACCUEIL — l'accueil des Paramètres et sa recherche. Nouveau fichier car : écran neuf : `frontend/src/pages/parametres/AccueilReglages.test.jsx`. Exception C20 : BASELINE_GROSSIT scripts/liste_page1_non_paginees.txt car : le serveur rend ces trois lectures entières (action non paginée) ou bornées par la demande (trois derniers changements).
- [x] TP-FORM-PILOTE — les quatre règles d'un formulaire de réglage, sur la section modèle. Nouveau fichier car : aucun module ne couvrait `MonitoringSection` : `frontend/src/pages/parametres/MonitoringSection.test.jsx`.
- [x] TP-FORM-LIGNES — listes éditées ligne par ligne (niveaux de relance, noms). Nouveau fichier car : aucun module ne jouait un renommage sur la page réelle : `frontend/src/pages/parametres/ParametresEntreprise.lignes.test.jsx`.
- [x] TP-FORM-CONFLITS — à deux sur la même section, un essai par écran (documents, statuts, tarification, e-mails, traductions, modèles). Nouveau fichier car : la même règle se joue sur sept écrans : `frontend/src/pages/parametres/saisieReglages.test.jsx`.
- [x] TP-FORM-CADENCE — à deux sur un palier de cadence. Nouveau fichier car : les modules existants de la cadence simulent le dialogue de question : `frontend/src/pages/parametres/CadenceRelanceEditor.concurrence.test.jsx`.
- [x] TP-FORM-EQUIPES — à deux sur les réglages d'attribution d'une équipe. Nouveau fichier car : `EquipesCommercialesSection.test.mjs` lit la source : `frontend/src/pages/parametres/EquipesCommercialesSection.concurrence.test.jsx`.
- [x] TP-FORM-DIALOGUES — départements, équipes et fonctions : bouton au premier changement et question à deux. Nouveau fichier car : `EquipeTerrainSection.test.jsx` ne monte pas ces dialogues : `frontend/src/pages/parametres/EquipeSection.test.jsx`.
- [x] TP-FORM-ATTRIBUTION — règles d'attribution des leads, mêmes règles ligne par ligne. Nouveau fichier car : `EquipeTerrainSection.test.jsx` les monte par l'écran du CRM : `frontend/src/pages/parametres/ReglesAttributionEditor.test.jsx`.
- [x] TP-FORM-CREATIONS — un refus à la création se lit une fois, sous son champ (six créations). Nouveau fichier car : la même règle se joue sur six écrans : `frontend/src/pages/parametres/refusCreation.test.jsx`.
- [x] TP-RECH-MOTS — quarante recherches écrites comme une personne les tape. Nouveau fichier car : l'index des réglages a son propre module : `frontend/src/pages/parametres/rechercheReglages.test.js`.
- [x] TP-RECH-CHAMP — ouvrir un réglage met le curseur sur son champ. Nouveau fichier car : aucun module ne couvrait `viserChamp` : `frontend/src/pages/parametres/viserChamp.test.js`.
- [x] TP-LIMITES-ECRAN — la limite de chaque réglage se lit avant le refus, le refus sous le champ. Nouveau fichier car : la même règle se joue sur quatre familles : `frontend/src/pages/parametres/limites.test.jsx`.
- [x] TP-LIMITES-SERVEUR — chaque réglage chiffré refuse hors limite et dit laquelle. Nouveau fichier car : la table `bornes.py` est neuve : `backend/django_core/apps/parametres/tests_bornes_reglages.py`.
- [x] TP-ACCES-NOMS — chaque contrôle des réglages a un nom, unique dans son groupe. Nouveau fichier car : aucun test ne parcourait toutes les rubriques : `frontend/src/pages/parametres/accessibilite.test.jsx`.
- [x] TP-VITESSE — le nombre de requêtes d'une lecture de réglage ne suit pas le nombre de lignes. Nouveau fichier car : aucun test ne mesurait les lectures des trois applications ensemble : `backend/django_core/apps/parametres/tests_vitesse_reglages.py`.
- [x] DR-2 à DR-6 — ce que la personne ne lit pas n’existe pour elle dans aucune liste ni aucun corps de requête. Nouveau fichier car : règle commune à tout le module, `test_droits_des_documents.py` joue le tableau « geste × fiche » et rien d’autre : `backend/django_core/apps/ged/tests/test_limites_de_lecture.py`.
- [x] DR-7 — un modèle de document ne charge que ses images incluses. Nouveau fichier car : nouveau module `html_sans_ressource.py` : `backend/django_core/apps/ged/tests/test_html_sans_ressource.py`.
- [x] FR-1 — les mots écrits dans un PDF se retrouvent dans la recherche. Nouveau fichier car : nouveau module `texte_pdf.py`, aucun module ne lisait le contenu des fichiers : `backend/django_core/apps/ged/tests/test_texte_pdf.py`.
- [x] FR-5 — effacer une personne coupe ses liens de documents. Nouveau fichier car : nouveau module `effacement.py` : `backend/django_core/apps/ged/tests/test_effacement_liens.py`.
- [x] FR-4 — ce que Documents écrit dans la cloche, et où mène chaque ligne. Nouveau fichier car : nouveau module `avis.py` : `backend/django_core/apps/ged/tests/test_avis.py`.
- [x] FR-6 — « Ne concerne aucune fiche ». Nouveau fichier car : `test_droits_des_documents.py` joue le tableau « geste × fiche » et rien d'autre : `backend/django_core/apps/ged/tests/test_aucune_fiche.py`.
- [x] FR-7 — la langue du client sur un lien public. Nouveau fichier car : nouveau module `langue_client.py` : `backend/django_core/apps/ged/tests/test_langue_client.py`.
- [x] C2 — ce que pèse une page de document ouverte par un lien. Nouveau fichier car : il construit les pages (`node --test`), les autres tests les affichent : `frontend/src/pages/ged/poidsPagesPubliques.test.mjs`.
