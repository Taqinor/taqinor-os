# Tri des tâches : module Paramètres

Sources : synthèse (PAR-R), constats de l'étape 0 (PP), inventaire, plans ouverts (`docs/plans/`, `docs/ERROR_PLAN.md`).
Classes : celles de `.claude/skills/go-deep/L5.md` § 3. Seules B, C et D vont à des agents.
Notre lecture : la grille n'a pas de classe « à construire ». Une exigence retenue et non tenue est classée D.
Aucune ligne en A : nous n'avons lu aucun test nommé qui prouve une ligne.
`PLAN_AUDIT_PARAMETRES.md` n'a plus de ligne ouverte. Les plans ont été cherchés par mots-clés.
Abréviations : `pages/` = `frontend/src/pages/parametres/` ; `apps/` = `backend/django_core/apps/`.

## Tableau

| id | travail | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| TP-01 | Une page « Mon compte » s'ouvre par l'avatar pour tous les rôles (mot de passe, double vérification, appareils, notifications) | PP-01, R14 | un technicien change son mot de passe sans accès à Paramètres | `frontend/src/router/index.jsx`, `components/layout/Header.jsx`, `pages/SecuriteCompteSection.jsx` | M | D | 1 |
| TP-02 | Au téléphone, toucher une section montre son contenu | PP-02, R32 | à 390 px, le premier réglage est visible après le toucher | `pages/ParametresEntreprise.jsx`, `pages/SettingsSidebar.jsx` | M | D | 1 |
| TP-03 | Le menu du compte ne propose plus Paramètres ni Utilisateurs à qui reçoit un refus | PP-10 | commercial et technicien ne voient pas ces entrées | `components/layout/Header.jsx` | S | D | 1 |
| TP-04 | Les champs de mot de passe vides paraissent vides | PP-22 | aucun point affiché avant la saisie | `pages/SecuriteCompteSection.jsx` | S | D | 1 |
| TP-05 | Les appareils connectés se lisent en clair | PP-15 | « Téléphone Android, Chrome » au lieu de la chaîne technique | `pages/SecuriteCompteSection.jsx` | S | D | 1 |
| TP-06 | Changer un niveau de relance des impayés laisse une ligne au journal | PP-06 | la ligne montre qui, quand, avant, après | `apps/facturation/recouvrement.py`, `apps/parametres/models_audit.py` | S | D | 2 |
| TP-07 | Un test prouve que chaque écriture de réglage laisse une trace au journal | R20, PP-06 | le test échoue pour un réglage sans trace | `apps/parametres/` (tests) | M | C | 2 |
| TP-08 | Fermer ou recharger la page avec une saisie non enregistrée avertit | PP-17, R10 | l'avertissement paraît sur chaque page à bouton | `pages/ParametresEntreprise.jsx` | S | D | 2 |
| TP-09 | Messages dit « Chargement impossible » avec « Réessayer » au lieu de tourner sans fin | R11 | réseau coupé : message et bouton | `pages/MessagesSection.jsx` | S | D | 2 |
| TP-10 | Un échec de lecture ne se tait plus dans la page principale (10 blocs vides) | R11 | aucun échec avalé sans message | `pages/ParametresEntreprise.jsx` | M | D | 2 |
| TP-11 | Référentiels, Réalisations, Statuts et Alertes KPI n'affichent « Aucun élément » qu'après une lecture réussie | R11 | réseau coupé sur chacun : message d'échec | `pages/ReferentielsSection.jsx` et sections voisines | M | B | 2 |
| TP-12 | Référentiels envoie au bon endroit pour la TVA par défaut (décision D-APAR-1 gardée) | PP-08 | la phrase mène au champ réel | `pages/ReferentielsSection.jsx` | S | D | 2 |
| TP-13 | Les aperçus WhatsApp montrent des valeurs, jamais des accolades | PP-03, R21 | aucun `{` à l'aperçu | `pages/MessagesSection.jsx` | S | D | 2 |
| TP-14 | La console des licences ne plante plus sur une fonction manquante | ERR125 | les deux vues répondent ; un test les appelle | `apps/adminops/views_facturation_licence.py`, `authentication/views_console.py`, `apps/parametres/feature_flags.py` | S | D | 2 |
| TP-15 | Les cadences se lisent en entier et l'onglet n'est plus coupé | PP-12 | aucune valeur tronquée | `pages/CadenceRelanceEditor.jsx` | S | D | 2 |
| TP-16 | Un test prouve que sans le droit de modifier, Modèles de documents, Tarification, Référentiels et Réalisations refusent l'écriture | inventaire | 403 sur les quatre | `apps/parametres/` (tests) | M | C | 2 |
| TP-17 | Un seul menu, 5 à 10 familles aux noms de travail, deux niveaux au plus (forme : question 1) | R01, R02, PP-15 | une seule zone de menu ; plus de famille « Avancé » | `pages/SettingsSidebar.jsx`, `pages/ParametresEntreprise.jsx` | L | D | 3 |
| TP-18 | La recherche trouve toutes les sections avec les mots de l'équipe et ouvre le champ | R05, PP-05 | les 8 mots en échec trouvent ; « relance » donne deux réponses | `pages/ParametresEntreprise.jsx` | M | D | 3 |
| TP-19 | Chaque section a son adresse, Retour marche, les anciens liens tiennent | R06, PP-16 | copier l'adresse rouvre la même section | `frontend/src/router/index.jsx`, `pages/ParametresEntreprise.jsx` | M | D | 3 |
| TP-20 | Les liens « Activer », « Ouvrir Applications », « Équipes » et celui des Utilisateurs mènent à leur section | inventaire, R06 | aucun des quatre n'arrive sur Société | `frontend/src/pages/home/AppNotInstalled.jsx`, `HomeMenu.jsx`, `MaterielChantiers.jsx`, `UsersManagement.jsx` | S | B | 3 |
| TP-21 | Cliquer une section au bureau montre le haut de sa page | PP-04 | le titre est visible après le clic | `pages/ParametresEntreprise.jsx` | S | D | 3 |
| TP-22 | Le sous-titre sur les PDF ne paraît que sur les sections concernées | PP-20 | absent de Mon compte et des autres | `pages/ParametresEntreprise.jsx` | S | D | 3 |
| TP-23 | Le champ de recherche a un texte d'aide entier et une seule croix | PP-21 | vu au bureau et au téléphone | `pages/ParametresEntreprise.jsx` | S | D | 3 |
| TP-24 | Aucun code interne (PA1 à PA6) à l'écran | PP-23, R29 | aucun code visible | `apps/parametres/serializers_company.py`, `pages/ParcoursAutomatiquesSection.jsx` | S | D | 3 |
| TP-25 | Les pages de consultation sont réunies sous « État du système » | R04 | une entrée, aucun bouton d'enregistrement dedans | `pages/SettingsSidebar.jsx` | M | D | 3 |
| TP-26 | La valeur actuelle d'un réglage se voit sans l'ouvrir, avec un libellé court | R29 | visible dans les résultats et les listes | `pages/` | M | D | 3 |
| TP-27 | Ce qui va ensemble se voit ensemble (cadences et heures d'appel ; identité et documents) | R35 | les deux paires sont sur une même page | `pages/CadenceRelanceEditor.jsx`, `pages/SocieteSection.jsx` | M | D | 3 |
| TP-28 | « Il reste à régler » liste les manques et ouvre le bon champ | R27 | sans ICE, la ligne paraît puis disparaît une fois remplie | `pages/`, `apps/parametres/selectors.py` | M | D | 3 |
| TP-29 | Depuis un devis, une relance ou un chantier, « Régler » ouvre la section exacte pour qui en a le droit | R07 | la validité du devis s'ouvre en un clic | écrans Ventes et Chantiers (à coordonner) | M | D | 3 |
| TP-30 | La page de refus nomme le droit manquant, à qui le demander et offre Retour | R13 | vu avec un rôle limité | page de refus (à localiser) | S | B | 3 |
| TP-31 | « Module d'accueil » ne propose que les applications permises | PP-18 | un technicien ne voit pas Paramètres dans la liste | préférences du compte (à localiser) | S | D | 3 |
| TP-32 | La productible et le tarif se modifient à un seul endroit | R03, inventaire | un seul écran les écrit | `pages/`, Tarification | M | B | 3 |
| TP-33 | Chaque modèle de message se modifie à un seul endroit (au moins 6 lieux) | R03, inventaire | un seul écran par texte | `pages/MessagesSection.jsx` et écrans voisins | L | B | 5 |
| TP-34 | Les équipes se règlent à un seul endroit (3 lieux) | R03, inventaire | un seul écran écrit | à localiser | M | B | 3 |
| TP-35 | Les listes de contrôle se règlent à un seul endroit (2 lieux) | R03, inventaire | un seul écran écrit | à localiser | M | B | 3 |
| TP-36 | Le mode démo a un seul interrupteur (2 lieux) | R03, inventaire | un seul écran écrit | à localiser | S | B | 3 |
| TP-37 | Les exports partent d'un seul endroit (5 lieux) | R03, inventaire | un seul écran, des liens ailleurs | `pages/DonneesSection.jsx` | M | B | 3 |
| TP-38 | Chaque page a une seule façon d'enregistrer (forme : questions 2 et 3) | R08, PP-14 | deux champs changés, un clic enregistre tout ; plus d'annonce de boutons absents | `pages/SectionEnregistrement.jsx` et sections | L | D | 4 |
| TP-39 | Après l'enregistrement « Enregistré » paraît près du bouton ; en échec la saisie reste | R09 | réseau coupé : saisie intacte, erreur au champ | `pages/SectionEnregistrement.jsx`, `pages/CadenceRelanceEditor.jsx` | M | D | 4 |
| TP-40 | Une phrase de portée est à côté du bouton | R19 | chaque section à bouton en porte une vraie | `pages/` | M | D | 4 |
| TP-41 | Des tests prouvent la portée annoncée (documents et messages déjà partis inchangés) | R19 | un test par phrase affichée | `apps/parametres/` (tests), tests Ventes | M | C | 4 |
| TP-42 | En lecture seule une phrase le dit et aucun bouton d'enregistrement n'est proposé | R12 | vu avec un rôle lecture | `pages/` | M | B | 4 |
| TP-43 | Les gestes à risque sont en bas, à part, avec le nom de l'acte | R26 | vu sur Données et Avancé | `pages/DonneesSection.jsx`, `pages/AvanceSection.jsx` | S | B | 4 |
| TP-44 | Un import montre ce qui sera créé, changé ou refusé avant d'écrire | R25 | fichier à deux erreurs : listées, rien d'écrit | `pages/DonneesSection.jsx`, import de données | M | B | 4 |
| TP-45 | Une page « Journal des changements » lisible, filtrable par famille, personne, période | R20, PP-07 | une entrée de menu ; avant et après en mots de l'équipe | `pages/SettingsAuditFeed.jsx`, `apps/parametres/` | M | D | 5 |
| TP-46 | Chaque section dit qui l'a changée en dernier et quand, avec l'historique | R20 | ligne vraie, ou absente si aucune trace | `apps/parametres/selectors.py`, `pages/` | M | D | 5 |
| TP-47 | Une page liste tous les envois automatiques au client : déclencheur, canal, destinataire, interrupteur, aperçu | R23 | autant de lignes que d'envois dans le code | nouvelle section, `apps/parametres/selectors.py` | L | D | 6 |
| TP-48 | Un test prouve que la liste est complète et que couper un envoi l'arrête | R23 | mutant : un envoi non déclaré fait échouer | `apps/parametres/` (tests) | M | C | 6 |
| TP-49 | Le rappel avant échéance a un écran (délai et arrêt) ; aucun n'existe aujourd'hui | code lu : `apps/ventes/scheduled.py`, `models_company.py` | le délai se change à l'écran ; 0 coupe | section Envois | S | D | 6 |
| TP-50 | Le rappel de rendez-vous de la veille peut être coupé | R23 | coupé : aucun envoi à 07:45 | `apps/installations/tasks.py` | S | D | 6 |
| TP-51 | La confirmation d'acceptation du devis peut être coupée (question 4) | R23 | réglage lu par le serveur | `apps/ventes/domain/cycle_vie.py` | S | H | 6 |
| TP-52 | Les messages de livraison peuvent être coupés | R23 | coupé : aucun envoi | `apps/installations/views/livraison.py` | S | D | 6 |
| TP-53 | La relance des factures impayées a un interrupteur pour la société | R23 | coupé : aucun envoi, les choix par client gardés | `apps/ventes/scheduled.py` | M | D | 6 |
| TP-54 | L'avis d'étape de chantier a un réglage société en plus du choix du client | R23 | coupé : aucun envoi | `apps/installations/services.py` | S | D | 6 |
| TP-55 | Les règles d'automatisme qui envoient un e-mail au client figurent sur la page | R23 | une règle active paraît comme ligne | `apps/automation/actions.py` | M | D | 6 |
| TP-56 | « M'envoyer un essai » envoie à soi le message marqué comme essai | R22 | rien ne part au client | `apps/parametres/`, service d'envoi | M | D | 6 |
| TP-57 | Les e-mails ont un aperçu rempli comme le client le verra | R21 | l'aperçu change avant l'enregistrement | section Envois | M | D | 6 |
| TP-58 | Un texte modifié est signalé ; « Remettre le texte d'origine » existe aussi pour les e-mails | R24 | la marque paraît puis disparaît après remise à l'origine | `pages/MessagesSection.jsx`, `apps/parametres/` | S | D | 6 |
| TP-59 | La page dit si l'envoi des e-mails marche vraiment | R23, code lu | un e-mail réel reçu en production | production | S | I | 6 |
| TP-60 | Des textes arabes sont validés par une personne qui lit l'arabe | R23, R34 | relecture faite | `apps/parametres/models_email.py` | M | I | 6 |
| TP-61 | Les écrans au téléphone ne sont plus abîmés (interrupteurs, colonne Push, champs, titres) | PP-13, R32 | à 390 px rien n'est coupé | `pages/NotificationsPreferences.jsx`, `pages/ReferentielsSection.jsx`, CSS | M | D | 7 |
| TP-62 | À 320 px le premier réglage est visible et rien ne déborde | R32 | vu sur chaque famille | `pages/` | S | B | 7 |
| TP-63 | En arabe, téléphones, e-mails, RIB et ICE restent lisibles de gauche à droite | R34 | numéro +212 juste dans un modèle arabe | modèles et écrans | S | B | 7 |
| TP-64 | Sur grand écran une colonne limitée, groupes courts, menu discret | R30 | vu à 1920 px | `pages/`, CSS | S | B | 7 |
| TP-65 | Les grands tableaux gardent titres et première colonne visibles | R31 | vu sur les tarifs | tableaux de réglages | S | B | 7 |
| TP-66 | « Push sur cet appareil » dit l'état réel et comment l'activer | PP-09 | vu sur un vrai téléphone avec permission refusée | `pages/NotificationsPreferences.jsx` | S | I | 7 |
| TP-67 | Les parties jamais remplies sont retirées, montrées selon l'application, ou gardées (question 5) | synthèse, usage en production | décision appliquée | `pages/SettingsSidebar.jsx` | M | H | 3 |
| TP-68 | Une famille interdite est cachée ou expliquée (question 6) | synthèse | décision appliquée | `pages/SettingsSidebar.jsx` | S | H | 3 |
| TP-69 | Au téléphone on change aussi, ou non, les petits réglages (question 7) | synthèse, R42 | décision appliquée | `pages/` | S | H | 7 |
| TP-70 | Un changement de RIB prévient, ou non, par e-mail (question 8) | synthèse | décision appliquée | `apps/parametres/` | S | H | 5 |
| TP-71 | NTCPQ12, écran de configurateur sous Paramètres | `PLAN_CRM_VENTES.md` | module CPQ restauré | module parqué | M | H | hors lots |
| TP-72 | NTCPQ23, écran de configurateur sous Paramètres | `PLAN_CRM_VENTES.md` | module CPQ restauré | module parqué | M | H | hors lots |
| TP-73 | NTCPQ27, écran de configurateur sous Paramètres | `PLAN_CRM_VENTES.md` | module CPQ restauré | module parqué | M | H | hors lots |

## Lots, dans l'ordre

1. **Les deux bloquants** (TP-01 à 05) : mot de passe pour tous, téléphone utilisable.
2. **Ne rien perdre, ne rien cacher** (TP-06 à 16) : petites réparations, indépendantes de la refonte.
3. **Menu, recherche, adresses** (TP-17 à 32, 34 à 37, 67, 68). Commence après la question 1.
4. **Une seule façon d'enregistrer** (TP-38 à 44). Commence après les questions 2 et 3.
5. **Journal lisible** (TP-45, 46, 70). Après TP-06 et 07, sinon la « dernière modification » serait fausse.
6. **Ce que vos clients reçoivent** (TP-33, 47 à 60).
7. **Téléphone et finitions** (TP-61 à 66, 69).

## Rejeté

| id | quoi | pourquoi |
|---|---|---|
| R36 | Annuler depuis le journal | aucun journal lu ne le fait pour des réglages |
| R37 | Bac à sable, copie entre sociétés, héritage par agence | conçu pour de grandes organisations |
| R38 | Favoris dans les réglages | deuxième menu, la recherche suffit |
| R39 | Mode simple et avancé | deux écrans à tenir |
| R40 | Enregistrement automatique partout | déconseillé pour l'argent et la sécurité |
| R41 | Confirmation à chaque enregistrement | fait cliquer sans lire |
| R42 | Tous les réglages pensés pour le téléphone | pas fait ailleurs, demande très mince |
| R43 | Éditeur libre de documents ou modèles Word | l'aperçu et quelques options répondent au besoin |

## À transmettre (sans tâche ici)

- **Rôles et connexion** : PAR-R15, R16, R17, R18, R28, R33, constats PP-11 et PP-19, tâche T5 (ajouter un membre).
- **SAV** : l'interrupteur du suivi de dépannage vit dans la page de réglages SAV (`SavParametresPage.jsx`). La page
  Envois doit le lire ; qui l'écrit est à convenir.
- **Chantiers** : l'objet par défaut du rappel de rendez-vous contient un tiret long.
- **Site public** : les réponses automatiques d'`apps/web` n'ont pas été vérifiées ; à contrôler avant TP-47.
- **Autres plans ouverts qui citent des paramètres sans être un travail de ce module** : ADNV36 (Devis), APDF117
  (moteur PDF), ATCH63 (Tâches).
- **`docs/PLAN.md`** (hors des sources demandées) : des saisies humaines passent par Paramètres (CADM5, CADM6, CIQM14,
  CIQM15, AGRM6, AGRM10, AGRM11, AGRM21, AGRM25). Elles restent à Reda.

## Décisions à demander

Non redemandées : D-APAR-1 (TVA par défaut), D-APAR-2 (seuil de remise), décision du 12/11 sur le push à la déconnexion.

| n° | question | options | conseillé et raison | maquette |
|---|---|---|---|---|
| 1 | Quelle forme pour le menu ? | A. à gauche, toujours visible. B. accueil en cartes | A : le plus proche d'aujourd'hui, le plus cité | Accueil |
| 2 | Quand paraît le bouton Enregistrer ? | A. toujours. B. au premier changement | B : on voit qu'il reste à enregistrer | Section |
| 3 | Quand signaler une erreur de saisie ? | A. en quittant le champ. B. à l'enregistrement | B (notre choix) : va avec la barre unique ; les sources se contredisent | aucune |
| 4 | Quels messages ne peuvent pas être coupés ? | A. le code de signature seul. B. aussi la confirmation d'acceptation | A : sans le code on ne signe pas ; le reste est un choix de la société | Envois |
| 5 | Les parties jamais remplies en production ? | A. retirer du menu, garder les données. B. montrer si l'application est active. C. garder | B : rien n'est perdu, et zéro ligne peut vouloir dire « introuvable » | Accueil (menu) |
| 6 | Une famille interdite ? | A. cachée. B. visible avec une phrase | A : menu plus court ; la page de refus reste claire | aucune |
| 7 | Que change-t-on au téléphone ? | A. deux gestes urgents. B. aussi les petits réglages | B : la maquette le montre et le coût est faible | Section au téléphone |
| 8 | Prévenir quand le RIB ou les droits changent ? | A. e-mail au fondateur. B. journal seul | A pour le RIB : il touche l'argent reçu | Journal |
