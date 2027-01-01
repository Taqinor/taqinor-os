# Portail client : tri des travaux

Classes (`.claude/skills/go-deep/L5.md` § 3) : A déjà prouvé par un test nommé ; B à voir à l’écran ; C test serveur à écrire ; D défaut réel ; E texte périmé ; F donnée manquante ; G tâche chapeau ; H attend une décision du fondateur ; I vraie personne, vrai téléphone ou production ; J service externe en panne. Seules B, C, D vont aux agents.

Ici, D veut dire : comportement demandé absent ou faux, vu à l’écran à l’étape 0 ou lu dans le code. Aucun test n’a été lancé pour ce tri. « R.. » = exigence POR-R.. de la synthèse ; « inv. » = incohérence de l’inventaire.

Chemins : `fp/` = `frontend/src/features/portail/` ; `fi/` = `frontend/src/features/installations/client/` ; `ap/`, `ai/`, `av/` = `backend/django_core/apps/` `portail/`, `installations/`, `ventes/`. « Page d’administration » : écran `/portail/administration`.

| id | Travail (phrase observable) | Source | Fait quand | Fichiers probables | Taille | Classe | Lot |
|---|---|---|---|---|---|---|---|
| PT-01 | Chaque page du portail tient sur un téléphone, tout est atteignable | PP-E0-01 ; R28 ; inv. adaptation | À 360 x 800, aucune page ne dépasse la largeur ; FR, AR, déconnexion et toute destination atteignables ; action principale d’environ 1 cm | fp/PortalLayout.jsx, fp/client/PortalClientLayout.jsx, styles | L | D | 1 |
| PT-02 | En arabe au téléphone, le contenu s’affiche | PP-E0-17 | À 390 px en AR, titre, chiffres et factures visibles (à refaire après PT-01, même cause) | fp/PortalLayout.jsx | S | D | 1 |
| PT-03 | Sur ordinateur la page est centrée et le dernier onglet entier | PP-E0-10 | À 1440 x 900, aucun onglet coupé, contenu centré | fp/PortalLayout.jsx | S | D | 1 |
| PT-04 | À la première connexion, un seul avertissement et le seul formulaire | PP-E0-09 | L’avertissement apparaît une fois, la navigation bloquée n’est pas proposée | fp/client/PortalClientLayout.jsx, fp/PortailMotDePasse.jsx | S | D | 1 |
| PT-05 | L’e-mail d’accès contient l’adresse de connexion | R05 ; inv. e-mail sans adresse | Test serveur : le message d’identifiants et celui d’invitation portent une adresse qui ouvre la connexion | ap/services.py | S | D | 2 |
| PT-06 | Après une création d’accès, l’écran dit si le message est parti et permet de renvoyer ou de transmettre à la main | PP-E0-02 ; inv. succès sans identifiant, invitation non envoyée | E-mail en échec : l’écran le dit, montre l’identifiant et propose de renvoyer ; test serveur | ap/services.py, ap/views.py, fp/module.config.jsx et page d’administration | M | D | 2 |
| PT-07 | La phrase copiée avec l’adresse ne prétend pas que le client a reçu ses identifiants | PP-E0-05 | Après « non envoyés », la phrase copiée ne parle d’aucun e-mail reçu | page d’administration (fp/) | S | D | 2 |
| PT-08 | La page de mot de passe est atteignable et demande le mot de passe actuel | PP-E0-21 ; inv. page orpheline | Un lien depuis l’espace l’ouvre ; le libellé ne dit « temporaire » qu’à la première connexion | fp/PortailMotDePasse.jsx, fp/client/PortalClientLayout.jsx | S | D | 2 |
| PT-09 | Un lien d’invitation mort le dit avant toute saisie, avec la marque et la langue | PP-E0-22 | Faux jeton : message immédiat, aucun champ | fp/PortailInvitationAccepter.jsx, ap/views_client.py | S | D | 2 |
| PT-10 | Un client qui ne peut plus entrer s’en sort seul | PP-E0-04 ; R05 ; inv. aucune récupération | Depuis la page de connexion, il obtient un nouvel accès sans rien se rappeler | page de connexion, authentication (à coordonner), ap/services.py | M | H | 2 |
| PT-11 | Une seule page de suivi : « Mes chantiers » montre la même chose que le lien reçu | PP-E0-15 | Même client : même étape et même date sur la page du lien et dans l’espace | fp/client/PortailClientChantiers.jsx, fi/SuiviClient.jsx | M | H | 3 |
| PT-12 | L’étape en cours dit qui agit, avant quand, et la date de la prochaine nouvelle si une personne l’a saisie | R08 | Date saisie : affichée ; non saisie : aucune ligne ; la personne est rappelée ce jour-là | ai/suivi_client.py, contrat chantier_suivi_client.json, fi/SuiviClient.jsx | M | H | 3 |
| PT-13 | Une date de pose dépassée est remplacée par la nouvelle, avec une raison simple, et le bureau est alerté | R09 | Date passée sans pose : la page ne la montre plus comme à venir, dit la raison, le bureau a une alerte ; test serveur | ai/suivi_client.py, contrat, fi/SuiviClient.jsx (Chantiers) | M | D | 3 |
| PT-14 | Le dossier administratif après la pose a sa ligne : déposé le, en attente de qui, accepté le | R10 | Chantier posé, dossier déposé : date et organisme visibles ; rien d’inventé si vide | ai/suivi_client.py, av/selectors.py (dossier réglementaire), contrat, fi/ | M | D | 3 |
| PT-15 | Le lien de suivi reste ouvert jusqu’au dossier complet | constat code ai/lien_suivi.py (coupé un jour après la réception) | Réception passée depuis 8 jours, dossier en attente : le lien s’ouvre ; test serveur | ai/lien_suivi.py, ai/tests_suivi_client.py | S | H | 3 |
| PT-16 | Chaque étape porte la date de sa dernière vraie évolution | R07 | Déjà prouvé : ai/tests_suivi_client.py (test_chronologie_des_etapes_croissante_ou_date_omise) | aucun ; un vérificateur confirme | S | A | 3 |
| PT-17 | Les photos datées du chantier s’ouvrent en grand et se ferment d’un geste | R23 ; inv. photos | À voir au téléphone : la photo s’ouvre (aujourd’hui dans un nouvel onglet) et le retour revient à la page | fi/SuiviClient.jsx | S | B | 3 |
| PT-18 | Un lien expiré propose « Demander un nouveau lien » et prévient la personne qui suit le dossier | R02 ; R33 ; D-CHL5-16 | Page neutre, sans marque ; un appui crée la demande ; aucun numéro saisi ; jeton inconnu : même réponse | frontend/src/pages/installations/InterventionSuiviPublicPage.jsx, ai/public_views.py, PagePaiementPublic.jsx, av/public_views.py | M | D | 4 |
| PT-19 | Un lien de suivi coupé n’affiche plus rien | R03 | Déjà prouvé : ai/tests_suivi_client.py (test_jeton_inconnu_revoque_expire_ou_chantier_annule_meme_reponse_neutre) | aucun ; un vérificateur confirme | S | A | 4 |
| PT-20 | « Révoquer » demande une confirmation, au bureau et chez le client | PP-E0-19 ; défaut synthèse | Un premier appui ne change rien ; la confirmation nomme la personne | page d’administration, fp/client/PortailClientEquipe.jsx | S | D | 4 |
| PT-21 | « Régénérer » le jeton demande confirmation et dit à quoi il sert | PP-E0-06 | Un premier appui ne change rien ; une phrase dit l’effet | page d’administration | S | D | 4 |
| PT-22 | La demande de résiliation d’un contrat demande une confirmation | défaut synthèse | Aucune demande envoyée sans second appui | fp/client/PortailClientContrats.jsx | S | D | 4 |
| PT-23 | La page de paiement montre titulaire, RIB, montant et référence, chacun avec « Copier » | R18 ; R31 | Chaque bouton copie la valeur exacte ; à 20 001 DH la page conseille le virement ordinaire, pas à 20 000 | frontend/src/pages/ventes/factureList/PagePaiementPublic.jsx, av/public_views.py (Facturation) | M | D | 5 |
| PT-24 | La facture se lit dans la page puis en PDF : total, déjà reçu, reste, reçu de paiement | R17 ; R13 ; PP-E0-14 | Facture payée en partie : reste juste, PDF téléchargé, depuis le lien et depuis l’espace | PagePaiementPublic.jsx, fp/client/PortailClientFactures.jsx, ap/views_client.py, av/public_views.py | M | D | 5 |
| PT-25 | « J’ai fait le virement » met la facture « En vérification », jamais « Payée » | R19 | Date, montant, photo du reçu ; le bureau les voit ; la facture reste due ; test serveur | ap/models.py (ajout), ap/views_client.py, av/public_views.py | L | H | 5 |
| PT-26 | « Payer » dans l’espace montre comment payer au lieu de créer une ligne « Virement, Initié » | PP-E0-13 ; inv. paiement non branché | Un appui ouvre les coordonnées ; aucune ligne créée sans déclaration | fp/client/PortailClientFactures.jsx, ap/views_client.py | S | D | 5 |
| PT-27 | Le RIB copié se colle sans caractère en trop dans les applications de banque | R18 (à tester sur appareil) | Essai sur deux applications de banque, sur un vrai téléphone | aucun | S | I | 5 |
| PT-28 | L’accueil commence par « À faire de votre côté », chaque ligne cliquable en entier | R24 ; PP-E0-16 ; inv. cartes | Devis à signer et facture due : deux lignes en tête, un appui chacune ; rien : la page le dit | fp/client/PortailClientAccueil.jsx | M | D | 6 |
| PT-29 | 3 à 5 destinations visibles au téléphone au lieu de 11 onglets | R25 | À 360 px, aucune destination cachée ni à faire défiler de côté | fp/client/PortalClientLayout.jsx | M | H | 6 |
| PT-30 | Devis signé, factures, garanties et attestations sont rangés ensemble avec des noms clairs | R22 | La garantie s’ouvre en deux appuis depuis l’accueil, sans partage manuel | fp/client/PortailClientDocuments.jsx, ap/views_client.py, sélecteurs ged/ventes/installations | L | D | 6 |
| PT-31 | La liste des devis montre les deux prix d’un devis à deux options | PP-E0-11 | Devis 60 700 / 68 600 : les deux montants avant tout appui | fp/client/PortailClientDevis.jsx | S | D | 6 |
| PT-32 | L’espace dit une seule chose sur la signature | PP-E0-12 | Accueil et Devis disent la même chose que ce que le bouton fait | fp/client/PortailClientAccueil.jsx, PortailClientDevis.jsx | S | D | 6 |
| PT-33 | Sur un devis de l’espace : « Demander une modification » et « Refuser », avec un mot | R12 | Le texte arrive au bureau sur le devis ; test serveur ; écriture par le service de Ventes | fp/client/PortailClientDevis.jsx, ap/views_client.py, av/services.py | M | D | 7 |
| PT-34 | Après signature dans l’espace : enregistré, référence, suite, contact, copie signée | R11 ; R14 | À voir : les cinq éléments à la fin, et le total et l’acompte juste au-dessus du bouton avant | fp/client/PortailClientDevis.jsx | M | B | 7 |
| PT-35 | Signaler une panne avec photo, suivre son état, répondre dans le fil | R21 | Le client ajoute une photo et répond sans ouvrir une seconde demande ; test serveur | ap/models.py (ajout), ap/views_client.py, fp/client/PortailClientSav.jsx, sav/services.py | L | D | 7 |
| PT-36 | « Prendre en charge » choisit le ticket dans une liste | PP-E0-20 ; défaut synthèse | Aucun numéro à taper | page d’administration, ap/views.py | S | D | 7 |
| PT-37 | La recherche ouvre l’élément trouvé, pas seulement la liste | inv. recherche | Toucher un résultat ouvre la facture ou le devis | fp/client/PortailClientRecherche.jsx | S | D | 7 |
| PT-38 | Toute erreur dit quoi faire et propose « Réessayer » sans perdre la saisie | R29 ; inv. erreurs | Réseau coupé pendant un envoi : texte gardé, bouton Réessayer ; y compris /payer | fp/client/*.jsx, PagePaiementPublic.jsx | M | D | 8 |
| PT-39 | Chaque page montre un nom, un moyen de joindre et un délai de réponse | R20 ; AGRM41 | Sur toute page, qui appeler en moins de dix secondes ; aucun délai non décidé | fp/client/PortalClientLayout.jsx, PagePaiementPublic.jsx, fi/PiedContact.jsx | M | H | 8 |
| PT-40 | Chaque page par lien porte nom, adresse, téléphone, et aucune information vide ou périmée | R30 | À voir sur chaque page avec un dossier incomplet | fi/SuiviClient.jsx, PagePaiementPublic.jsx | S | B | 8 |
| PT-41 | Les pages par lien (suivi, paiement, lien mort) sont entièrement en arabe, de droite à gauche | R26 ; R27 ; PP-E0-18 | Parcours sans français hors noms propres ; montants, téléphones, RIB en chiffres 0-9 dans le bon ordre | fi/SuiviClient.jsx, PagePaiementPublic.jsx, InterventionSuiviPublicPage.jsx, ai/suivi_client.py | L | H | 9 |
| PT-42 | L’espace client est en arabe dans son contenu, pas seulement son cadre | PP-E0-18 ; inv. 4 onglets sur 11 | Les mêmes pages, sans français hors noms propres | fp/langue.js, fp/client/*.jsx | L | H | 9 |
| PT-43 | Les textes arabes et les noms de mois sont relus par une personne arabophone | synthèse § à tester | Relecture notée avec la personne et la date | aucun | S | I | 9 |
| PT-44 | Un écran équipe liste par client les liens envoyés et permet de renvoyer, copier ou couper | R03 ; R06 ; R02 | Le bureau coupe : le lien rouvert ne montre rien ; renvoi en 2 touches ; les demandes de nouveau lien y figurent | av/selectors.py, ai/selectors.py, ap/selectors.py et views.py, page d’administration | L | D | 10 |
| PT-45 | L’ouverture d’un lien de suivi ou de paiement est enregistrée | constat code (aucun champ) | Première et dernière ouverture lisibles ; test serveur ; au plus une alerte, à la première | ai/models_suivi_client.py (ajout), ai/public_views.py, av/models_facturation.py (ajout) | M | D | 10 |
| PT-46 | À chaque étape franchie, un message prêt avec le bon lien est proposé à l’équipe | R06 | À voir : chaque étape (devis, commande, pose, réception, facture) offre son message en un appui ; rien ne part seul | ai/whatsapp_client.py, av/ (Ventes, Facturation) | M | B | 10 |
| PT-47 | « Créer un compte » ne crée plus une ligne « Actif » qui n’ouvre aucun accès | PP-E0-08 (partie portail) | Une ligne « Actif » implique qu’une connexion est possible, ou l’écran dit le contraire | ap/views.py, page d’administration | M | D | 10 |
| PT-48 | La page d’administration parle en phrases qui disent quoi faire | PP-E0-07 | Plus de « serveur », « jeton », « hérité » ni d’ordre 0/99 sans explication | fp/module.config.jsx et page d’administration | M | D | 10 |
| PT-49 | Cinq vrais clients disent qui envoie la page et comment le joindre, sur leur téléphone | R30 ; R28 ; synthèse § à tester | Essai noté : WhatsApp, collage du code, réseau lent, soleil, lecteur d’écran, rotation | aucun | M | I | 11 |
| PT-50 | ADOC170 : acceptation en direct du groupe ADOC, sondes du portail comprises | docs/plans/PLAN_AUDIT_DOCUMENTS.md:138, [BLOCKED] | Inchangé : ses tâches préalables sur main, puis rejeu sur la pile locale | backend/django_core/apps/portail/tests/acceptation/ | M | G | 11 |
| PT-51 | AGRM41 : décider l’engagement SAV affichable | docs/PLAN.md:1826 | Le fondateur a répondu ; rien n’est écrit avant | aucun | S | H | 11 |
| PT-52 | Le lien reçu ouvre directement la bonne page, sans identifiant ni mot de passe | R01 | Depuis un téléphone jamais connecté : proposition, suivi et facture s’ouvrent en un appui | aucun (à voir) | S | B | 8 |

**52 lignes.** A : 2, B : 5, C : 0, D : 31, E : 0, F : 0, G : 1, H : 10, I : 3, J : 0.

## Lots dans l’ordre

Au plus 5 tâches par voie. Les tâches H attendent la réponse ; les A, G, I ne partent pas en voie.

| Lot | Nom | Tâches pour agents (B, C, D) | En attente ou hors agents |
|---|---|---|---|
| 1 | Le téléphone tient | PT-01, PT-02, PT-03, PT-04 | aucune |
| 2 | Entrer dans l’espace | PT-05, PT-06, PT-07, PT-08, PT-09 | PT-10 (H) |
| 3 | Où en est mon projet | PT-13, PT-14, PT-17 | PT-11 (H), PT-12 (H), PT-15 (H), PT-16 (A) |
| 4 | Lien mort, coupure et confirmations | PT-18, PT-20, PT-21, PT-22 | PT-19 (A) |
| 5 | Payer | PT-23, PT-24, PT-26 | PT-25 (H), PT-27 (I) |
| 6 | Le petit espace durable | PT-28, PT-30, PT-31, PT-32 | PT-29 (H) |
| 7 | Devis et dépannage | PT-33, PT-34, PT-35, PT-36, PT-37 | aucune |
| 8 | Erreurs, contact, crédibilité | PT-38, PT-40, PT-52 | PT-39 (H) |
| 9 | Arabe | aucune | PT-41 (H), PT-42 (H), PT-43 (I) |
| 10 | Écran équipe et envois | PT-44, PT-45, PT-46, PT-47, PT-48 | aucune |
| 11 | Suivi hors agents | aucune | PT-49 (I), PT-50 (G), PT-51 (H) |

Ordre : le lot 1 d’abord (bloquant, utile quelle que soit la réponse à la question 1), puis 2, puis 4 et 5 (pages par lien), puis 3, 10, 6, 7, 8, 9. PT-13, PT-14 touchent des fichiers de Chantiers : une seule voie à la fois sur `ai/suivi_client.py` et son contrat.

## Rejeté, et pourquoi

| Idée | Pourquoi |
|---|---|
| Compte et mot de passe comme seule porte (R34) | Modèle actuel : 2 comptes, jamais connectés (`usage-prod.md`) |
| Application à installer (R35) | Plaintes d’applications en panne ; un lien suffit |
| Tout faire dans WhatsApp (R36) | Formulaires absents sur les appareils liés |
| Barre ou pourcentage qui avance seul (R37) | Faux, donc risqué |
| Messagerie libre ou robot (R38) | Les messages sans réponse fâchent ; montrer un contact réel |
| Production solaire comme raison de revenir, dont un graphique de consommation (R39 ; inv.) | Trop peu demandé. Notre choix pour le graphique |
| Parrainage en tête d’accueil (R40) | Pas pour l’instant |
| Une alerte à chaque ouverture (R41) | 12 078 alertes sur 12 105 non lues |
| Carte en direct du technicien (R42) | Aucun client lu ne la demande |
| « Ce n’est pas moi qui signe » (R43) | Un seul produit lu ; à revoir avec l’avocat |

## À transmettre (sans tâche ici)

- **Ventes** : page de proposition (R11 à R16 : demande de modification, récapitulatif, signature dessinée ou tapée, rotation) ; code de signature et loi 43-20 (R04, R32, R33) ; seconde page de suivi `apps/web/src/pages/suivi/[token].astro`, qu’aucun message trouvé n’envoie ; montant « AFFAIRE SIGNÉE » à 68 538,29 contre 68 600.
- **Chantiers** : `fi/` et `ai/` leur appartiennent ; PT-11 à PT-19, 40, 41, 46 à coordonner.
- **Facturation** : propriétaire de `/payer` et du lien de paiement (PT-23 à 26, 45).
- **SAV** : création du ticket derrière une demande du portail (PT-35, 36).
- **CRM** : la fiche client ne dit rien du portail (PP-E0-08).
- **Utilisateurs et rôles** : le compte client apparaît comme un employé avec des rôles internes (PP-E0-03, majeur).

## Décisions à demander au fondateur

Non redemandées : D-CHL5-47 (pas de papiers à montants sans compte), D-CHL5-16 (lien mort neutre), D-CHL5-24 (pas de promesse de message), messages WhatsApp prêts envoyés à la main.

| n° | Question | Options | Conseillé, et pourquoi | Maquette |
|---|---|---|---|---|
| 1 | Garder le portail à onglets, ou passer aux pages par lien plus un petit espace ? | A garder et réparer ; B pages par lien et petit espace | **B** : 265 liens de devis ouverts sur 642, 2 comptes jamais connectés | TelEtape, TelPapiers |
| 2 | Quelle page répond à « où en est mon projet » ? | A la page de suivi des chantiers, reprise dans l’espace ; B la page `apps/web/suivi` ; C les garder toutes | **A** : elle existe, elle est éprouvée, une seule vérité | TelEtape |
| 3 | Jusqu’à quand le lien de suivi reste-t-il ouvert ? | A un jour après la réception (aujourd’hui) ; B jusqu’au dossier complet ; C un an | **B** : aujourd’hui il meurt avant l’étape 7 | TelEtape, TelLienExpire |
| 4 | Affiche-t-on « Prochaine nouvelle le … » ? | A oui, si une personne a saisi la date et en reçoit le rappel ; B non | **A** : compatible avec D-CHL5-24 seulement si la date est tenue par quelqu’un | TelEtape |
| 5 | Comment le client entre-t-il dans son espace ? | A mot de passe avec récupération et adresse dans l’e-mail ; B code par téléphone | **A d’abord** : aucun canal d’envoi de code prouvé | TelPapiers |
| 6 | Quel paiement en ligne ? | A virement seul, RIB à copier et reçu déclaré ; B Fatourati (prix inconnu) ; C carte (non branchée) | **A** : sans coût ni passerelle | TelPayer |
| 7 | Jusqu’où va l’arabe ? | A tout ; B d’abord les pages par lien | **B** : ce que le client ouvre vraiment | TelEtapeArabe |
| 8 | Quel délai de réponse afficher, et qui tient les étapes à jour ? (lié à AGRM41) | A « un jour ouvré », la conseillère tient les étapes ; B aucun délai affiché | **B tant que le délai n’est pas tenu**, puis A. La maquette montre A | TelEtape, TelPayer |
| 9 | Qui voit l’écran des envois ? | A directeur et responsable (aujourd’hui) ; B aussi la commerciale, sur ses clients | **B** : c’est elle qui renvoie le lien | BureauEnvois |
