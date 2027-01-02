# Portail client, lots 1 à 7 : rapport (01/01/2027, complété le 02/01/2027)

Branche : `claude/exciting-rubin-yvd6un`, sur `origin/main` f719622de6. Aucune PR, rien en ligne. Aucune dépendance. Migrations : voir « Après les réponses ».

## Questions au fondateur
I à S : **toutes répondues le 02/01/2027** et construites (sections « Réponses I à O » et « Réponses P, Q, S »). Aucune question ouverte.

| Tâche | État | SHA | Preuve |
|---|---|---|---|
| PT-15 et lien refait par le bureau | fait | a761489487 | 3 tests `test_pt15_*` (`installations/tests_suivi_client_lien.py`) ; ancienne règle remise : 1 rouge |
| PT-01 | fait | 515b8cdb54 | `PortalLayout.test.jsx` ; 11 pages mesurées à 360 x 800 |
| PT-02 | fait | 76cae1d0f6 | même fichier ; 11 pages à 390 px en arabe |
| PT-03 | fait | f63a61d6b0 | même fichier ; 11 pages à 1440 x 900, FR et AR |
| PT-04 | fait | 85efad3f5c | même fichier ; avertissements : 5 avant, 0 après, la page le dit une fois |
| PT-20, bureau puis client | fait | a227a41223, 6045a621c4 | `ComptesPortailAdmin.test.jsx`, `PortailClientEquipe.test.jsx` |
| PT-21 | fait | ae0a094075 | `ComptesPortailAdmin.test.jsx` |
| PT-22 | fait | eda04e00e3 | `PortailClientContrats.test.jsx` |
| PT-18, lien de **suivi** | fait | 27d07f89fb | 3 tests `test_pt18_*`, 2 tests « PT-18 » (`InterventionPublicPages.test.jsx`) |
| PT-18, lien de **paiement** | non fait | | `/payer` reste à Ventes/Facturation |
| PT-05, 06, 09 | fait | c9c891a055, 161bb84f4f, 9efedb650d | `portail/tests/test_pt_acces_client.py`, tests des écrans |
| PT-07, 08 | fait | e091a76bc4, d5dad4fd23 | `ComptesPortailAdmin.test.jsx`, `PortailMotDePasse.test.jsx` |
| PT-13 | fait | 0fbc9c55f5, 8154ebd902 | 2 tests `test_pt13_*` (`tests_suivi_client_lien.py`), `SuiviClient.test.jsx` |
| PT-14 | fait | fb5b3f6523 | `test_pt14_*`, `SuiviClient.test.jsx` |
| PT-17 | fait | 6288f2b0c9 | `SuiviClient.test.jsx` ; rejoué au navigateur (360 et 1440 px) |
| PT-26 | fait | bec1c9e31c | `test_pt26_*` (`test_ntprt11_mes_factures.py`), `PortailClientFactures.test.jsx` |
| PT-31 | fait | 5d78d8da43 | `test_adoc_devis_deux_options.py`, `PortailClientDevisOptions.test.jsx` |
| PT-32 | fait | 91705988d1 | `PortailClientAccueil.test.jsx` |
| PT-28 | réparation (suite plus bas) | 6f22dda389 | les 4 cartes s'ouvrent ; le bloc « À faire » : question D |
| PT-37 | fait | dfd799b1a6 | `PortailClientMesDonnees.test.jsx` ; rejoué au navigateur |
| PT-36 | fait | 00b04672c5 | `DemandesTicketPortailAdmin.test.jsx` |
| PT-23, PT-24 (`/payer`), PT-34 | non fait | | Facturation, Facturation, Ventes (signature) |
| PT-24 (espace), PT-30, PT-33, PT-35 | fait ensuite | plus bas | pages par lien (D-PP-24) |

## Après les réponses du fondateur (D-PP-21 à D-PP-28)

| Réponse | Tâche | État | SHA | Ce que la personne voit |
|---|---|---|---|---|
| A, D-PP-21 | PT-10 | fait | e223e5a9f2 | La page de connexion dit de contacter le bureau, qui renvoie l'accès (PT-06) |
| B, D-PP-22 | PT-11 | fait | 862aa16fa2 | « Mes chantiers » montre la page de suivi ; l'ancien écran disparaît |
| C, D-PP-23 | PT-12 | fait | 282f1cbd5c | « Prochaine nouvelle le … » si une personne a saisi la date ; elle est rappelée ce jour-là |
| F, D-PP-26 | PT-25 | fait | 3261598d9a, 21cd3b777c | « J'ai effectué le virement » : date, montant, reçu facultatif ; aucun paiement créé, la facture reste due |
| D, D-PP-24 | PT-35 | fait | 7652b03207, 07d233970a | Panne avec photo depuis le lien de suivi, suivi de la demande, réponse du client et du bureau |
| D | PT-24 (espace) | fait | c933d74008 | « Votre dossier » (`/dossier/<jeton>`) : factures, paiements reçus, reste à payer, coordonnées bancaires, PDF |
| D | PT-28 | fait | 1510f2a9f6 | « À faire de votre côté » : devis à signer, facture à régler, ou « Rien pour le moment » |
| D | PT-30 | fait | 27bfcb14d1 | « Vos documents » : devis signé, reçus, documents partagés, durées de garantie saisies |
| D | PT-33 | fait | 2ab940b05f | « Demander une modification » ou « Refuser », avec la raison ; le devis ne change pas de statut |
| E, D-PP-25 | PT-29 | rien à construire | | La barre défile |
| G, D-PP-27 | PT-39, 51 | fait | a99fea3568 | Plus de « Nous revenons vers vous rapidement » (espace client et espace partenaire, même phrase) |
| H, D-PP-28 | PT-41, 42 | construit, **caché** | 16e57c0b25 | Page de suivi, lien mort, panne, suivi de la demande et « Votre dossier » en arabe |
| I | PT-13 | inchangé | | Phrase neutre |

### À faire au bureau de la campagne
- **Arabe à relire** : toutes les phrases sont dans `arabe-a-relire-portail.md` (même dossier), avec une colonne pour corriger. Écrites par Claude, relues par personne. Aucun client ne voit le bouton tant que `ARABE_RELU` vaut `false` (`features/lien/langueLien.js`) ; pour relire à l'écran, ajouter `?langue=ar` à un lien.
- **Migrations**, additives : `portail/0012` (avis de virement) et `portail/0013` (lien « Votre dossier »).
- **Garde rouge, à trancher au pliage** : `check_forme_code.py` refuse la ligne ajoutée à `scripts/tenant_view_allowlist.txt` (`ticket_public_repondre`). C'est une page à jeton : le ticket vient du jeton et tout ce qui est écrit prend la société de ce ticket. Je n'ai pas contourné la garde ; la ligne demande votre accord.

### Choix faits, à connaître
- **« Votre dossier » est un lien séparé** du lien de suivi, parce qu'il montre des montants : D-CHL5-47 reste vraie pour le suivi, qui ne mène pas à « Votre dossier ». Ouvert 30 jours (D-PP-12), un seul lien ouvert par client, créé, prolongé ou fermé depuis la fiche client par un responsable ou le Directeur (D-PP-20). Le bureau envoie le lien lui-même.
- Un devis signé s'ouvre depuis ce lien même si sa page de devis demande un code de lecture. La réponse à un devis protégé par code se donne, elle, sur la page du devis.
- « Lire et signer » n'apparaît que si un lien de devis est déjà ouvert : aucun n'est créé. « Visite d'abord » est respecté.
- **Photos** : les anciennes routes de photos de l'espace client sont retirées, elles servaient des photos non relues par le bureau.
- **Panne** : le lien de suivi se ferme après le dossier complet (D-PP-9). Plus tard, le client passe par l'étiquette de l'équipement, son espace ou un lien renvoyé.
- **Ajouts dans des fichiers de Ventes** : lecture des factures et règlements (`selectors_portail.py`), réponse du client (`services.py`, `domain/declin_client.py`, `activity.py`). `/payer`, la page du devis et la signature ne changent pas.

### Vérifié le 02/01/2027
- Django : `apps.portail` 557 tests OK ; `apps.sav` et page de suivi 1 308 tests OK. `vitest` (portail, liens, chantiers, SAV, fiche client, routeur) : 4 470 verts. `node --test "src/**/*.test.mjs"` : 4 584 verts, 0 échec, 3 sautés.
- `backend-lint-fast` : 59 gardes OK. Contrats d'API, schéma, `lint-imports`, migrations, `eslint` : OK. `check_forme_code.py` : le seul constat ci-dessus.
- Navigateur, serveur simulé : « Votre dossier » en français et les pages par lien en arabe, à 360 et 1440 px, sans débordement ; aucun mot français hors noms, références et textes saisis.

### Non vérifié
- Toute la suite Django, les tests de bout en bout et l'ERP complet avec de vraies données.

### Vu hors du lot, non touché
- « Nous vous recontactons très vite » sur la page du devis : Ventes.
- Restent en français : compte rendu d'intervention, page de l'étiquette d'équipement, `/payer`, page du devis, nom d'un document partagé (écrit par le bureau), bouton « Choisir un fichier » (langue du téléphone).

## La vie d'un client, jouée au navigateur (02/01/2027)

Vrai serveur, vraie base d'essai, cliente inventée (Nadia Alaoui), à 390 et 1440 px. Joué : accès reçu et première connexion ; suivi avant, en route, pendant et après la pose ; autre date proposée ; panne avec photo, puis réponse ; lien mort, nouveau lien demandé, refait par le bureau et rouvert ; facture et devis signé lus en PDF ; virement annoncé avec date, montant et reçu ; modification de devis demandée. Puis en arabe, au téléphone : date proposée puis gardée, panne avec photo et réponse, virement avec reçu, modification de devis, lien mort et nouveau lien demandé ; tout passe et les réponses s'affichent en arabe. À 1440 px, l'arabe a été lu, sans rejouer les gestes. Aucun débordement, aucune erreur de page. Captures : `captures-vie-client/`.

| N° | Constat | État | SHA |
|---|---|---|---|
| VC-1 | Après l'assemblage avec `l5-pp/pr3-lots`, annoncer un virement répondait une erreur 500 : la fonction de notification avait changé de forme | corrigé | b453ae689b |
| VC-2 | Une panne neuve prévenait deux fois le bureau (« ticket ouvert » et « le client a répondu ») | corrigé | f28d6733af |
| VC-3 | La même panne signalée de nouveau dans les 24 h, après clôture, rendait le ticket clos : la page disait « enregistrée » et personne n'était prévenu. Elle ouvre maintenant un nouveau ticket | corrigé | 2ffe046215 |
| VC-4 | Virement annoncé : « À faire » demandait encore de régler la facture, et « Payer par virement » restait proposé, au risque d'un double paiement (capture 2, première colonne) | corrigé | a11108c94d |
| VC-5 | Un devis sans lien ouvert proposait de le refuser sans dire comment le lire. La page dit « Pour le lire, demandez-nous son lien. » | corrigé | a11108c94d |
| VC-6 | En arabe : message écrit en français avec son point du mauvais côté, « (Photo jointe) » non traduit, jour séparé de son mois, virgule latine (capture 2, dernière colonne) | corrigé | f28d6733af |
| VC-7 | Portail à onglets : titre, texte et première carte se touchaient (capture 3). Même coquille pour les portails fournisseur et partenaire | corrigé | c7ed2b369c |
| VC-8 | L'accueil du portail à onglets dit « Tickets SAV ouverts : 0 » alors que la panne signalée par lien est ouverte : il ne compte que les demandes faites dans le portail | question J | |

Les trois ajouts du bureau ont été regardés sur l'ERP : lien « Votre dossier » (fiche client), lecture par le client (note de ticket), « Prochaine nouvelle » (fiche chantier). Rien à corriger.

### Demandes précises aux propriétaires
- **Facturation, écran Factures** : la notification mène à la bonne ligne, mais rien n'y dit qu'un virement est annoncé. Montrer sur la ligne « Virement annoncé : 9 072,00 MAD le 31/12/2026 » et le reçu. Données : `AvisVirementPortail` ; le reçu est déjà une pièce jointe de la facture.
- **Facturation, PDF de facture** : pour une seule ligne, le RIB passe seul en page 2 ; les montants s'écrivent « 9072.00 MAD » au lieu de « 9 072,00 MAD » ; une barre « | » reste devant le RIB en bas de page.
- **Stock** : l'e-mail d'accès du portail fournisseur (`stock/services.py`) n'a pas été repris par PT-05.
- **Bureau de la campagne** : l'ordre des types de tâches est corrigé (`d7cb12304e`, fusionné ici).

### Nouvelle question
| | Tâche | Question | Options | Conseillé |
|---|---|---|---|---|
| J | VC-8 | Le portail à onglets doit-il montrer les pannes signalées par lien ? | 1. oui, dans le compteur et l'onglet SAV ; 2. non, retirer le compteur ; 3. laisser | **1** : sinon le client lit « 0 » alors que sa panne est ouverte. Petit ajout, mais D-PP-1 dit de ne plus développer ce portail |

### Vérifié, et limites
- Après corrections : Django `apps.portail`, `apps.sav` et lien de suivi 1 866 tests OK ; `vitest` (portail, liens, SAV, chantiers, fiche client, routeur) 4 590 verts. VC-2 à VC-6 rejoués sur le vrai serveur.
- Base d'essai créée sans rejouer les migrations. Aucun e-mail n'est parti : le message d'accès a été intercepté, puis son mot de passe a servi à la première connexion.
- Navigateur : Chromium seulement, ni Safari ni vrai téléphone.

## Trois autres clients, tous les liens, et les tâches restantes (02/01/2027, suite)

### 1. Trois profils joués au navigateur
Société à deux chantiers et deux contacts (Atlas Textile) ; client dont le chantier est annulé ; client dont le bureau a retiré l'accès.

| N° | Constat | État | SHA |
|---|---|---|---|
| VC-9 | Un lien contenant un caractère nul (`%00`) rend une erreur 500 sur presque toutes les adresses publiques. Rien ne fuit | demande au bureau | |
| VC-10 | Accès retiré par le bureau : le lien « Votre dossier », avec ses montants, restait ouvert. Il se ferme avec l'accès. Un client anonymisé n'a plus de dossier non plus | corrigé | 673e4ab3d1 |
| VC-11 | Deux chantiers : deux pages de suivi identiques. Chacune dit son lieu (« · Tanger »), comme les garanties du dossier (capture 5) | corrigé | 673e4ab3d1 |
| VC-12 | La page d'un ticket au lien mort ne disait pas quoi faire (capture 6) | corrigé | 903dda21dc |
| VC-13 | Trop de visites en une minute étaient annoncées comme un lien mort. La page parle maintenant d'un souci passager | corrigé | 903dda21dc |
| VC-14 | « Régénérer le jeton » promettait de couper d'anciens liens, mais plus aucune page ne lit ce jeton. Bouton retiré | corrigé | 0f9ff9f199 |
| VC-15 | Pour ouvrir un accès, la liste ne montrait que le nom de famille : deux « Chraibi » semblables, donc un risque d'ouvrir le mauvais dossier. Prénom et e-mail (ou téléphone) ajoutés | corrigé | 0f9ff9f199 |
| VC-16 | Pose planifiée et « Donner des nouvelles » : le message prêt ne contient pas le lien de suivi | demande à Chantiers | |

- **Contact sans montants** : la page de suivi n'en porte aucun, et les messages du chantier vont au contact sur place avec ce seul lien. Dans le portail à onglets, un membre invité en « lecture » voit au contraire toutes les factures et les devis : question K.
- **Chantier annulé** : page neutre, et « Demander un nouveau lien » crée une tâche « chantier annulé, appelez le client ». Le dossier demande toujours de régler la facture : question L.
- **Accès retiré** : connexion et dossier fermés, lien de suivi ouvert (D-PP-9, aucun montant).

### 2. Chaque page par lien avec un mauvais jeton
Jeton inconnu ou mal formé : même refus neutre partout (404, sauf VC-9), sans nom ni montant. Ci-dessous, lien **mort** (expiré, annulé, fermé ou déjà utilisé) comparé à lien **inconnu**.

| Page | Lien mort | Différent d'inconnu ? |
|---|---|---|
| Suivi, « Votre dossier », compte rendu, invitation, pré-visite | 404 | non |
| Espace fournisseur, dépôt d'un tiers, document partagé, questionnaire | 404 | non |
| Proposition (données), acte signé | 404 | non (acte : lu dans le code) |
| `/payer`, expiré | 200, **référence** à l'écran, **montant** dans la réponse | **oui, fuite** |
| `/payer`, réglé | 200, **référence et nom complet du client** | **oui, fuite** |
| `/rdv` | « a expiré », « créneau déjà réservé » | oui, sans donnée |
| GED : partage, dépôt, signature, signataire | 410 au lieu de 404 | oui, sans donnée |
| Tableau de bord partagé, discussion, équipement retiré | 410 | oui (lu dans le code) |
| Salle de vente | éteinte par réglage, 404 | 410 si allumée (lu dans le code) |

Autre société : par un lien d'une société, les factures, devis et documents d'une autre société ou d'un autre client rendent 404, en lecture comme en écriture. Un jeton de suivi n'ouvre pas le dossier, ni l'inverse. Le bureau d'une société ne lit ni ne coupe les liens d'une autre.

### 3. Tâches B, C, D restantes

| Tâche | État | SHA | Ce qui a changé |
|---|---|---|---|
| PT-38 | fait | 903dda21dc | Après une coupure, « Réessayer » et le texte saisi reste |
| PT-40 | fait | be995e446d, 318f899272 | Nom, adresse et téléphone de la société sur les pages de suivi, dossier, compte rendu et ticket ; rien de vide. `/payer` : à Facturation |
| PT-44 | fait | ea75ddd904 | Nouvel onglet « Liens envoyés » (capture 4) : demandes de nouveau lien en tête, renvoi en deux touches, copier, couper |
| PT-45 | fait, sauf paiement | ea75ddd904 | Première et dernière ouverture du suivi et du dossier. L'heure seulement, ni adresse ni appareil |
| PT-46 | vu, en partie | | Messages prêts avec lien : devis, rappel de pose, compte rendu, réception, facture. Sans lien : VC-16 |
| PT-47 | fait | 0f9ff9f199 | « Ouvert » veut dire que le client peut se connecter ; sinon « Pas encore ouvert » |
| PT-48 | fait | 0f9ff9f199 | La page d'administration parle en phrases simples |
| PT-52 | vu, en partie | | Suivi et dossier (factures comprises) s'ouvrent sans connexion. Proposition non prouvée : son document ne se fabriquait pas dans ma base d'essai |

Choix faits :
- Aucune alerte à la première ouverture : l'heure se lit dans l'onglet. Une ouverture faite par l'équipe compte aussi, et l'écran le dit.
- « Votre dossier » se copie mais ne s'envoie pas depuis l'onglet : le numéro du chantier peut être celui du contact sur place, qui ne doit pas voir les montants.
- Un lien de suivi fermé n'apparaît que si son client en redemande un. Une demande reste en tête tant que sa tâche, sur le chantier, n'est pas close.
- Après une coupure par le bureau, « Demander un nouveau lien » ne prévient personne : le porteur peut être la mauvaise personne.

**Migrations**, additives : `installations/0155` (une table) et `portail/0014` (deux colonnes vides).

### Demandes précises aux propriétaires
- **GED, à corriger en premier** : un lien de signature annulé ou expiré, jamais signé, affiche « Merci ! Votre signature a bien été enregistrée. » (`PublicSignaturePage.jsx`, tout 410 est pris pour « fait » ; capture 6, à gauche). C'est faux.
- **Facturation** : `/payer` expiré ou réglé doit rendre une page neutre, sans référence, nom ni montant ; y ajouter l'adresse et le téléphone de la société ; noter son ouverture (PT-45). Dire sur chaque facture de quel chantier il s'agit.
- **SAV** : `/e/<jeton mort>` montre tout le formulaire de panne ; le client écrit pour rien.
- **GED, CRM (`/rdv`, salle de vente), Facturation** : leurs pages de lien mort ne disent pas quoi faire. Phrase proposée : « Répondez au message qui vous l'a transmis pour en recevoir un nouveau. »
- **Chantiers** : VC-16, ajouter le lien de suivi aux deux messages (`PlanificationPage.jsx`, `messagePose` ; `MaterielChantiers.jsx` et `AujourdhuiChantiers.jsx`), comme le fait déjà `useRappelPose.jsx`.
- **Bureau de la campagne** : VC-9, une garde commune qui rend 404 pour un caractère nul dans une adresse. `check_forme_code.py` : le constat `ticket_public_repondre` attend toujours votre accord.

### Nouvelles questions
| | Question | Options | Conseillé |
|---|---|---|---|
| K | Un contact du client qui ne doit pas voir les montants : que lui donne-t-on ? | 1. seulement le lien de suivi ; 2. un rôle « sans montants » dans le portail à onglets | **1** : il existe déjà, et D-PP-1 dit de ne plus développer ce portail |
| L | Chantier annulé, facture non réglée : que voit le client ? | 1. la facture reste due jusqu'à l'avoir, et le bureau est prévenu à l'annulation ; 2. elle disparaît tout de suite | **1** : seule une décision du bureau change ce qui est dû |
| M | Qui voit « Liens envoyés » ? | 1. responsables et Directeur (fait) ; 2. aussi la commerciale, pour ses clients | **2**, sans les liens « Votre dossier », réservés par D-PP-20 |

### Vérifié, et limites
- Django, après fusion de `l5-pp/pr3-lots` : `apps.portail`, `apps.sav`, `apps.notifications`, suivi et compte rendu, 2 612 tests, 1 rouge propre à ma base sans migrations (`test_makemigrations_notifications_sans_changement`). `apps.parametres` : 1 289 tests, 3 erreurs de même origine (`PlanLicence` absent, semé par une migration).
- Écrans, suite entière, avant cette fusion : `vitest` 20 686 verts, 1 rouge dans le calepinage (`ReleveVisite.test.jsx`), non touché ici et vert relancé seul. `node --test` : 4 595 verts.
- `backend-lint-fast` : 59 gardes OK. Trois formes de réponse vides laissées par mes envois précédents (`check_openapi_shapes.py`) sont corrigées.
- Joué sur le vrai serveur d'essai : envoyer, copier, couper, puis rouvrir le lien coupé (rien ne s'ouvre). Aucun message n'est parti.
- Base d'essai créée sans rejouer les migrations : leur SQL a été relu, pas exécuté. Chromium seulement, ni Safari ni vrai téléphone.

## Liens morts, accessibilité, réseau lent (02/01/2027, soir)

`origin/main` est fusionné (PR 1832 comprise). Trois sujets, chacun avec ses tests.

### 1. Liens morts
**VC-9 corrigé** : une adresse de l'API contenant un caractère nul rend le même 404 qu'une adresse inconnue, sur toute l'API. Aucune autre page de ce lot ne s'écarte du refus neutre ; les autres écarts du tableau sont chez leurs propriétaires.

### 2. Accessibilité : chaque page par lien et le portail à onglets
Contrôle automatique (axe, règles WCAG AA) en clair, en sombre et, pour les pages par lien, en arabe ; puis clavier seul, texte doublé et contraste mesuré sur l'image.

| | Constat | État |
|---|---|---|
| A11Y-1 | Suivi, ticket, compte rendu, invitation : pas de zone « contenu principal », et pas de titre de niveau 1 sur le ticket ni sur certains liens morts | Corrigé |
| A11Y-2 | Ouvrir, envoyer ou annuler un formulaire renvoyait le clavier en haut de la page | Corrigé : le clavier va au premier champ, à la réponse, ou revient au bouton |
| A11Y-3 | Plusieurs boutons portaient le même nom (« Voir le devis (PDF) », « J'ai effectué le virement », « Voir le suivi », « Télécharger ») ; le commentaire de satisfaction n'en avait pas | Corrigé : chacun nomme son devis, sa facture, son chantier ou son document |
| A11Y-4 | Portail à onglets : listes de devis, factures, chantiers, documents et demandes mal formées, donc non annoncées comme listes | Corrigé |
| A11Y-5 | Le pied « WhatsApp / Appeler » pouvait cacher le champ atteint au clavier ; il fallait passer les 11 onglets avant le contenu | Corrigé : marge de défilement, et lien « Aller au contenu » |
| A11Y-6 | Page de suivi et compte rendu : le texte ignorait la taille choisie dans le navigateur ; à 200 %, des boutons et montants sortaient de leur carte (suivi, dossier, portail) | Corrigé. À taille normale, la page de suivi est identique au pixel près (390 et 360 px) |
| A11Y-7 | En arabe, six noms lus par le lecteur d'écran restaient en français | Corrigé, à relire avec le reste |
| A11Y-8 | « étape 3 sur 7 » trop pâle : 4,2 en clair et 3,6 en sombre, pour 4,5 demandé ; étoiles de satisfaction presque invisibles | Corrigé |
| A11Y-9 | Page du ticket : le texte touchait le bord du téléphone | Corrigé |
| A11Y-10 | En arabe, l'adresse de la société restait à gauche | Corrigé |

Après correction, axe ne signale plus rien sur ces pages. Captures : `captures-vie-client/7-…` (200 %) et `8-…` (arabe).

### 3. Réseau lent ou coupé au téléphone
Chaque geste joué sur le serveur d'essai : réseau coupé, réponse perdue après l'enregistrement, page rechargée, photo de 3,5 Mo à 60 Ko/s.

| | Avant | Après |
|---|---|---|
| RES-1 | La page rechargée perdait tout le texte saisi | Panne, réponse, virement, réponse au devis, date et demande SAV du portail : le texte revient |
| RES-2 | Une réponse au ticket renvoyée s'écrivait deux fois | Une seule fois ; une photo ajoutée au second envoi est gardée |
| RES-3 | Un virement annoncé puis renvoyé était refusé | La même annonce est reconnue ; un autre montant ou une autre date reste refusé |
| RES-4 | Une réponse au devis renvoyée était refusée | Reconnue, une seule note |
| RES-5 | Une photo de 3,5 Mo ne partait jamais (arrêt à 20 s) ; le message disait « pas parti » sans le savoir | Photo réduite, partie en 8 à 9 s, deux minutes accordées ; le message dit qu'on ne sait pas et que renvoyer est sans risque |
| RES-6 | Portail à onglets : demande SAV, justificatif et demande sur contrat renvoyés comptaient deux fois | Une seule fois dans l'heure. Deux photos différentes du même nom restent deux documents |

### Limites
- Une photo choisie n'est pas gardée si la page se recharge : le navigateur ne le permet pas ; le texte, si.
- Un client qui **modifie** son texte avant de renvoyer une panne fait une nouvelle demande (trois au plus par 24 h).
- RES-6 : seule la demande SAV a été rejouée au navigateur ; justificatif et contrat sont tenus par les tests.
- Ni vrai lecteur d'écran, ni Safari, ni vrai téléphone : Chromium seulement. Le portail à onglets en arabe n'a pas été contrôlé.
- Une phrase (« Aucune réponse… ») et six noms arabes de plus à relire.
- Signature du devis, `/payer` et salle de vente : hors de ce lot, non contrôlés ici.

### Vérifié
- Django `apps.portail`, `apps.sav`, `core` : 5 575 tests, 7 rouges. Un venait de RES-3 (`test_pt24_lien_dossier` attendait l'ancien refus) : test mis à jour, puis `apps.portail` et VC-9 relancés, 570 verts. Les 6 autres, tous dans `core`, sont rouges aussi ici sur `origin/main` sans mon travail.
- Écrans, suite entière : `vitest` 20 703 verts ; `node --test src/api` : 180 verts.
- `backend-lint-fast` : 59 gardes OK ; `check_openapi_schema.py` et `check_openapi_shapes.py` OK.
- Contraste remesuré après correction : aucun texte actif sous le seuil, en clair et en sombre (suivi et ticket).

Questions J à M : toujours en attente du fondateur. Aucune nouvelle.

## Le bureau par rôle, les messages au client, le rejeu du bureau de campagne (02/01/2027, nuit)

**Migration `portail/0015` : juste, rien à corriger.** `makemigrations --check` : aucun changement. Jouée sur une copie de la base d'essai (3 annonces de virement, 9 liens de dossier) : appliquée, lignes gardées, dates remplies. Les migrations plus anciennes étaient marquées comme jouées ; toute la chaîne depuis une base vide n'a pas été rejouée ici.

### 1. Ce que chaque rôle voit et peut faire
Écran « Portail client, Administration », puis la panne du client dans le SAV, à 1440 et 390 px. Tests : `test_bur_roles.py` (serveur), `PortailAdminPage.test.jsx`, `ComptesPortailAdmin.test.jsx`, `PaiementsFacturePortailAdmin.test.jsx`, `LiensEnvoyesAdmin.test.jsx` (écran).

| | Directeur | Responsable | Commercial responsable | Commercial | Test serveur |
|---|---|---|---|---|---|
| Ouvrir l'écran | oui, 7 onglets | oui, 7 | oui, 6 (sans les jalons) | non, `/403` | `test_bur1_ce_que_chaque_role_lit` |
| Ouvrir ou rouvrir un accès, renvoyer les identifiants, copier l'adresse | oui | non, bouton gris et raison dite | non, pareil | non | `test_bur1_le_responsable_ferme_un_acces_seul_le_directeur_le_rouvre` |
| Fermer un accès | oui | oui | oui | non | le même, et `test_reactivation_par_le_commercial_refusee` |
| Liens envoyés : envoyer, copier, couper | oui | oui | oui | non | `test_bur3_le_commercial_responsable_remet_le_lien` |
| Virements annoncés : lire | oui | oui | oui | non | `test_bur5_le_bureau_lit_les_virements_annonces` |
| « Rapprocher » un paiement | oui | non (pas le droit « Encaisser »), dit à l'écran | non, pareil | non | `test_bur4_enregistrer_un_reglement_demande_le_droit_d_encaisser` |
| Panne signalée par le lien : lire et traiter | oui | oui | oui | non : « Ticket introuvable » | `test_bur6_la_panne_signalee_par_le_lien_selon_le_role` |

| N° | Ce qui n'allait pas | Maintenant |
|---|---|---|
| BUR-1 | L'écran était fermé au Commercial, mais par l'adresse du serveur il lisait comptes, liens et paiements, ajoutait un client et **fermait l'accès d'un client**. Un Technicien lisait les jalons et traitait les demandes | Tout est refusé (403) |
| BUR-2 | Des onglets échouaient toujours : jalons pour le Commercial responsable, 7 pour l'Admin RH. Des boutons actifs étaient refusés par le serveur | Seuls les onglets permis ; boutons gris, raison écrite |
| BUR-3 | « Envoyer » et « Copier » un lien de suivi échouaient pour le Commercial responsable | Ils marchent ; client opposé au contact ou chantier annulé : refus expliqué |
| BUR-4 | « Rapprocher » était montré à un Responsable qui n'a pas le droit d'encaisser | Bouton retiré, raison écrite |
| BUR-5 | L'onglet promettait les paiements annoncés, mais les virements n'y étaient pas | Liste « Virements annoncés » : montant, reste dû, date, reçu, lien vers la facture |
| BUR-6 | Panne par lien : rien à corriger | Un test la tient désormais |

Deux anciens tests disaient qu'un Commercial peut fermer un accès ou atteindre la route : mis à jour, l'écran lui étant fermé. Capture 10.

### 2. Ce que le client reçoit
Cas rendu : Nadia Alaoui, chantier CHT-202701-0002, client réglé en français puis en arabe. 2 e-mails d'accès, 5 étapes de chantier, 3 messages SAV et 2 de livraison (e-mail et WhatsApp), le lien de suivi. Aucun message n'est parti. Tests : `test_txt_messages_client.py`. Capture 9.

| N° | Trouvé | Corrigé |
|---|---|---|
| TXT-1 | « Étape franchie » : le lien « Régler ou arrêter cet envoi » menait le client aux réglages de l'ERP, qui lui sont fermés | Lien retiré ; bouton « Ouvrir votre espace client » |
| TXT-2 | « Bonjour, » sans nom ; objet « Pose atteint » | « Bonjour Nadia, » ; « étape « Pose » franchie » |
| TXT-3 | « Bonjour », deux espaces, puis le nom, dans tous les e-mails à modèle | Un seul espace ; sans nom : « Bonjour, » |
| TXT-4 | Le mot de passe provisoire arrivait sans nom de client | Le client est nommé |
| TXT-5 | L'invitation d'un collègue ne disait pas de quel client est l'espace | « l'espace client de Nadia Alaoui chez … » |

- **Liens** : les adresses sont complètes et leurs pages existent. Une réserve : livraison, plus bas.
- **Montants** : aucun de ces messages n'en porte. **Dates** : une seule, la fin de l'invitation, avec son année.
- **Arabe : aucun texte arabe n'existe pour ces messages.** Un client réglé en arabe les reçoit en français. Les e-mails se saisissent en arabe dans les Paramètres (testé) ; pour WhatsApp, l'écran ne propose que le français et la darija, et la darija ne sert pas à ces envois ; les deux e-mails d'accès et les étapes sont en français seulement. Voir question N.

### 3. Rejeu de la demande 1836
| N° | Corrigé | Preuve |
|---|---|---|
| F2 | « Ouvrir un accès » demande d'abord. Annuler : aucune ligne, aucun e-mail. Client sans e-mail : dit avant toute écriture | Test « F2 » ; rejoué au navigateur : annulé, page rechargée, aucune ligne, aucune écriture envoyée |
| F4 | La page du client dit « Le mot de passe que vous avez reçu est temporaire ». Le bureau lit « Il n'a pas été envoyé : donnez-le vous-même ». Le mot de passe n'est jamais affiché | Tests « F4 » (page du client, Équipe) ; pas rejoué au navigateur |

Captures demandées : **11**, la page de suivi en arabe (390 px, de droite à gauche, rien ne dépasse ; les trois photos cassées viennent de mon stockage d'essai) ; **12**, l'arrivée d'un virement au bureau : la liste, la cloche (rangé sous « Factures impayées »), puis la facture en surbrillance.

F4 touche deux fichiers de la session Rôles : `FichePersonne.jsx` et `UsersManagement.jsx` (une phrase). TXT-1 touche `notifications/services.py`, TXT-3 `parametres/models_email.py`.

### Demandes précises aux propriétaires
- **Notifications, rouge sur la branche commune** : `tests_notif_liens_wir176` échoue, car `/mon-compte` (avis « rôle changé » et « double vérification retirée ») n'a pas de règle dans la table des écrans. À y ajouter.
- **Bureau de la campagne** : `check_forme_code.py` a 2 constats sur la branche commune : `sav/services.py` a grossi de 5 lignes ; une entrée ajoutée pour `taches/services/rappels.py::_resonner`.
- **Chantiers** : la livraison renvoie vers l'espace à mot de passe ; un client sans compte y est arrêté. Mettre le lien de suivi si l'accès n'est pas ouvert (`portail.selectors.acces_portail_client` le dit).
- **Chantiers** : messages WhatsApp préparés à l'écran sans le nom du client, et la date de pose sans son année (`useRappelPose.jsx`, `PlanificationPage.jsx`, `MaterielChantiers.jsx`, `AujourdhuiChantiers.jsx`, `PhotosDuClient.jsx`, `FinDeJournee.jsx`). `whatsapp_client._bonjour` donne déjà la bonne salutation.
- **Chantiers** : une photo introuvable laisse une image cassée sur la page du client ; la cacher.
- **SAV** : « Votre intervention est planifiée » ne dit pas quel jour. Ajouter la date avec son année.

### Nouvelle question
| | Question | Options | Conseillé |
|---|---|---|---|
| N | Un client réglé en arabe doit-il recevoir ses messages en arabe ? | 1. oui, courts, relus avec les pages arabes puis allumés ensemble ; 2. non, seules les pages sont en arabe | **1** : sinon un message français ouvre une page arabe |

Questions J à M : toujours en attente. **Tâches décidées de mon lot : il n'en reste pas.** PT-46 et PT-52 restent « en partie » : le reste est aux Chantiers et aux Ventes.

### Vérifié, et limites
- Django `apps.portail`, `authentication`, `apps.notifications`, à la fin : 1 952 tests, 3 rouges, aucun de mes fichiers : `/mon-compte` (ci-dessus), `test_ntdmo22_demo_kit` (le kit de démo ne cite plus `/ventes/devis/nouveau`), et `test_makemigrations_notifications_sans_changement`, propre à ma base sans migrations.
- Avant F2 et F4, 7 565 tests avec `apps.sav`, `apps.parametres` et `core` : mes ruptures corrigées ; le reste est connu ici, sans service de stockage ni migrations. Les 29 modules qui lisent les modèles d'e-mail : 360 tests, 4 rouges faute de stockage de fichiers (`tests_revue_chantier_reception`).
- Écrans, suite entière : `vitest` 20 983 verts, 3 rouges hors de mes fichiers : `AnnoncesPage.test.jsx` (`/outillage` fermé à qui a `installations_voir`) et 2 dans `ParametresChantier.acht77.test.jsx` (`useNavigate` sans routeur). À corriger par leurs sessions. Ils restent rouges relancés seuls. La suite tournait pendant F2 et F4 : leurs fichiers ont été relancés ensuite, verts.
- `backend-lint-fast` : 59 gardes OK ; `check_openapi_schema.py` et `check_openapi_shapes.py` OK.
- Chromium seulement. Aucun e-mail réel envoyé.

## Maquettes, cinq clients réels, virement suivi jusqu'au bout (02/01/2027, fin)

### 1. Un virement annoncé : qui sait, où, quel geste, ce que voit le client
1. **Le client** annonce 1 000 MAD sur « Votre dossier ». Sa facture dit « Virement en vérification » et reste due.
2. **Prévenus** : les responsables et le Directeur, et une tâche sur la facture pour son auteur. Chez un responsable, la cloche attend l'ouverture suivante (annoncé un samedi : lundi 8 h 30). Chez le Directeur, l'annonce va dans le résumé de 7 h 30 (D-PP-7).
3. **Où** : l'onglet « Paiements de facture », en tête « À vérifier en banque », tout de suite ; puis la cloche (capture 15 : j'ai avancé l'heure de livraison à la main pour la voir).
4. **Le geste** : un appui ouvre Ventes sur la bonne facture, encadrée ; « Encaisser ».
5. **Après** : la ligne passe à « Traité » ; le client lit « Reste à payer 29 000,00 MAD » et « Reçu le 02/01/2027 (virement) 1 000,00 MAD » (capture 16). Règlement enregistré par l'appel de l'écran, pas en remplissant la fenêtre « Encaisser ».

Page de suivi en arabe : capture 11, déjà livrée.

### 2. Écrans contre maquettes (390 px, puis 1440 px)
| N° | Écran | Écart | Suite |
|---|---|---|---|
| 1 | Votre dossier | Lien mort sans issue | **MAQ-1** : « Demander un nouveau lien » ; le bureau est prévenu, « Copier » en donne un neuf |
| 2 | Votre dossier, devis, documents | Ancien habillage | **MAQ-2** : page crème, carte « À faire », boutons de 48 px, barre de contact |
| 3 | Payer | Rien à copier | **MAQ-3** : « Copier » pour le bénéficiaire, le RIB, le montant, la référence |
| 4 | Liens envoyés | Ni filtre ni compte | **MAQ-4** : Tous, Nouveau lien demandé, Pas encore ouverts, chacun avec son nombre |
| 5 | Liens envoyés | Un client par ligne et message sur le côté | Gardé : une ligne par lien, car on coupe UN lien ; le message s'ouvre par « Envoyer » |
| 6 | Papiers | Trois onglets | Gardé sur une page : D-PP-1, le portail à onglets n'évolue pas |
| 7 | Partout | « MAD » au lieu de « DH » | Gardé : format commun de l'ERP |
| 8 | Suivi | Bouton de langue absent | Caché jusqu'à la relecture (D-PP-28) |
| 9 | Connexion, suivi, lien de suivi mort | Aucun à corriger | |
| 10 | Réponse au devis, signaler une panne | Pas de maquette | Comparés au reste : même habillage, rien ne dépasse, aucune cible sous 44 px au téléphone (capture 13) |

### 3. Cinq clients joués au navigateur, et leurs tests (`test_cas_clients_reels.py`)
| Cas | Résultat |
|---|---|
| CAS-1 Deux installations | **Corrigé** : les factures et devis signés ne disaient pas pour quel chantier. Ils disent « Chantier Tanger ». Une facture sans devis rattaché, un reçu et un document partagé ne le disent pas. Chaque suivi reste à son chantier |
| CAS-2 Aucune facture | « Aucune facture pour le moment » ; devis, garantie et suivi présents |
| CAS-3 Chantier clos | Le suivi s'éteint après la grâce, le dossier garde papiers et garanties. Tant que le dossier 82-21 n'est pas fini, le suivi reste à l'étape 6 sur 7 : voulu (D-PP-9) |
| CAS-4 Lien expiré | Page, PDF, document et virement refusés ; demande, puis lien neuf du bureau ouvert par le client |
| CAS-5 Deuxième téléphone | Même dossier. Un second avis différent est refusé en clair ; un seul est gardé |
| PT-52 | Proposition, suivi et dossier répondent sans identifiant |

### Demandes précises aux propriétaires
- **Notifications**, `traitees.py:133` `facture_reglee` : ajouter `E.PORTAIL_DEMANDE_CLIENT` à l'ensemble classé. Preuve : règlement enregistré, et la cloche garde « virement annoncé » à faire. Ce signal ne part que pour une facture soldée : prévoir aussi le règlement partiel.
- **Notifications**, `traitees.py:23` `_CLES` : même manque pour « nouveau lien demandé », qui n'a pas de clé de dossier.
- **Facturation**, `PagePaiementPublic.jsx` (`/payer/…`) : il manque le titulaire, les boutons « Copier », le PDF et « J'ai effectué le virement ». Modèle : `features/portail/dossier/CommentPayer.jsx`.
- **SAV**, `TicketSuiviPage.jsx` (`/suivi/…`) : ancien habillage bleuté ; reprendre les classes `chantiers-v2 ch-suivi`.
- **Chantiers**, `InterventionSuiviPublicPage.jsx:121` : copie locale de `LienMort` ; utiliser `features/lien/LienMort.jsx`.

Noté : une modification hors de mes dossiers devient une demande ici. Aucune ce tour-ci. Aucune nouvelle question ; J à N attendent. Tâches décidées de mon lot : aucune restante.

### Vérifié, et limites
- Django `apps.portail` et `apps.notifications` : 1 288 tests, 1 rouge, `test_makemigrations_notifications_sans_changement`, rouge sur mon poste seulement et sans rapport avec ces commits. Ventes et Facturation : pas de suite rejouée, aucun de leurs fichiers touché.
- `vitest` portail, liens et pages client des chantiers : 291 verts. `backend-lint-fast`, schéma et formes de l'API : OK.
- Chromium seulement. Aucun vrai message envoyé. L'arabe attend sa relecture (trois mots ajoutés à la liste).

## Parcours au téléphone, réseau lent, activité vue du bureau, accès N2 (02/01/2027, dernier tour)

### 1. N2 (contre-rejeu) : « Ouvrir l'accès », corrigé
- Cause : deux demandes se suivaient (la ligne, puis l'accès) ; recharger entre les deux laissait « Pas encore ouvert ». L'écran ne montrait rien pendant l'attente.
- Maintenant : UNE demande fait tout (`POST portail/comptes-portail/ouvrir-acces/`), sous verrou. Le bouton dit « En cours… » et se grise, une phrase nomme le client, la liste est relue même si la réponse se perd.
- Tests : deux demandes en parallèle, avec et sans ligne déjà là, donnent un compte, une ligne, un e-mail ; sans le verrou, le test est rouge. Au navigateur (390 px, réponse retenue 6 s) : trois appuis de plus, une seule demande ; page rechargée pendant l'attente, un accès « Ouvert » (capture 19).

### 2. Virement annoncé, jusqu'à l'argent
- **Notification dans `/notifications`** : la ligne existe (capture 20). Elle ne se voit pas tout de suite dans deux cas voulus : hors des heures de travail, elle attend l'ouverture (annoncé samedi : lundi 8 h 30, j'ai avancé l'heure à la main) ; chez le Directeur, elle attend le résumé de 7 h 30 (D-PP-7), la tâche étant là aussitôt. Un appui mène à la facture, encadrée. Rien à demander à Notifications pour l'affichage.
- **Encaisser** par la fenêtre de l'écran : facture « Payée », annonce « Traité », client « Reste à payer 0,00 MAD » (capture 20).
- **Rapprocher** la ligne « Initié » : confirmation, paiement « Payé », un seul règlement de 4 800 MAD, facture « Payée » (capture 21).
- **VIR-1, corrigé** : la tâche « à vérifier en banque » restait ouverte après l'encaissement. Elle se coche quand la facture est soldée. Règlement partiel : elle reste ouverte, comme la facture.
- Vu : un responsable sans le droit d'encaisser reçoit l'annonce et arrive sur la facture, sans bouton « Encaisser ».

### 3. Le parcours entier au téléphone, français puis arabe (captures 17 et 18)
Une cliente neuve, 390 px, pages réelles du site et de l'ERP : proposition, visite, signature, suivi, acompte, virement, solde, panne, tout payé. La visite, la signature, le virement et la panne sont vraiment envoyés ; les étapes du bureau sont posées par script. Rien ne dépasse, l'arabe se lit de droite à gauche, chiffres 0-9, dates JJ/MM/AAAA, montants « 15 000,00 MAD ».

Corrigé :
- **PAR-1** « Votre dossier » disait « rien à faire » alors que la visite reste à demander : bouton « Demander votre visite gratuite », puis le jour prévu.
- **PAR-2** une facture à payer disait « Émise » : « À régler » ; montant prérempli avec une virgule.
- **PAR-3** une référence ne se coupe plus en deux lignes.

Ce qu'un client ne comprend pas seul :
| Où | Ce qui bloque | À qui |
|---|---|---|
| Proposition | « Et après ? Visite technique sous 48–72 h » encore annoncé une fois la visite faite, et même après signature | Ventes, `apps/web/src/pages/proposition/[...token].astro` |
| Proposition signée | « Demander une modification » toujours offert | Ventes, même page |
| Proposition en arabe | Restes en français (« Installation solaire », pied de page, bandeau des cookies), « 10 / 5 ans » inversé, montant à l'opposé de son titre | Ventes, même page |
| Proposition, visite | Créneaux choisis perdus si la page se recharge ; réponse perdue : « n'a pas abouti » alors que la demande est arrivée (une seule fois) | Ventes, même page |
| Suivi | Deux pages différentes pour un même chantier : celle du site (ouverte par le devis signé) et celle de l'ERP. Elles disent la même étape, pas avec le même habillage ni les mêmes étapes | question O |
| « Votre dossier » | Aucun lien vers le suivi : avec ce seul lien, on ne peut pas signaler une panne | question O |
| Page du ticket | Mot « ticket », pas de barre de contact ; hors ligne : « Un souci de notre côté » | SAV, `TicketSuiviPage.jsx` |
| Suivi, chantier clos sans PV signé | Reste à « Réception avec vous » | règle voulue, `suivi_client.py:243` |
| Choix d'un fichier, date | Langue du téléphone, pas de la page | rien à faire |

### 4. Réseau lent et réseau coupé
Application construite comme en production, 50 Ko/s, 400 ms.
| Page | Réseau lent | Aucune réponse | Coupure pendant un envoi, puis renvoi |
|---|---|---|---|
| Votre dossier | blanche 36 s, puis complète | **corrigé (RES-7)** : « Votre lien reste valable », « Réessayer » | virement, modification du devis : 1 seul enregistré |
| Suivi du chantier | idem | dit, « Réessayer » | panne : 1 seule |
| Ticket | idem | dit, mais « de notre côté » | réponse : 1 seule (tour précédent) |
| Lien mort | idem | **corrigé (RES-7)** : dit que le serveur ne répond pas | nouveau lien : 1 seule demande |
| Connexion | idem | dit, identifiant gardé | sans objet |
| Espace à onglets (7 écrans joués) | non mesuré | **corrigé (RES-8)** : bouton « Réessayer », 10 écrans | rien rejoué |
| Proposition (site) | non mesurée | message, voir plus haut | visite, signature : 1 seule, compté en base |

**36 secondes de page blanche : cause trouvée.** Toutes les pages téléchargent le module 3D des toitures (696 Ko), car un petit outil commun de Vite est rangé dans son paquet.
- **Demande au propriétaire de `frontend/vite.config.js`** : dans `manualChunks`, après `if (id.startsWith(RB_PREFIX)) return 'roof-tool'`, ajouter `if (id.includes('vite/preload-helper') || /[\\/]lib[\\/]pluriel/.test(id)) return 'demarrage'`. Essayé sur une copie jetable : 1 623 → 928 Ko, 37,6 → 23,4 s.
- **Demande, `components/ShellGlobal.jsx:36`** : l'application hors ligne s'installe aussi chez le client qui ouvre un simple lien, 856 fichiers, environ 6 Mo de son forfait. La réserver aux écrans de l'équipe.
- **Demande, `frontend/index.html`** : afficher « Chargement… » avant le premier script.

### 5. Ce que le bureau voit de l'activité d'un client
**ACT-1** : un seul endroit, l'onglet « Activité des clients » (Portail client, Administration). Page ouverte, document ouvert, virement annoncé, panne signalée, réponse au devis, document déposé ; filtres, recherche, lien vers la fiche, 90 jours (capture 22, événements réels). Rien à cocher : ce qui attend un geste reste dans Notifications, sans doublon.

Limites :
- une page ne garde que sa dernière ouverture, celles de l'équipe comptent aussi ;
- « nouveau lien demandé » reste dans « Liens envoyés » ;
- **demande à Chantiers** : noter l'ouverture d'un document depuis la page de suivi ; **demande à Ventes** : noter l'ouverture du PDF depuis la proposition. Ni l'une ni l'autre ne laisse de trace aujourd'hui ;
- les téléchargements faits dans l'espace à onglets sont au journal d'audit, pas ici.

### 6. Question nouvelle
**O. Une seule page de suivi pour le client ?** 1. oui : le devis signé ouvre le suivi de l'ERP, et « Votre dossier » y mène ; 2. garder les deux. Conseillé : **1**, c'est là que le client signale une panne.

J à N attendent toujours. Tâches décidées de mon lot : aucune restante (le reste de PT-46 est à Chantiers).

### Vérifié, et limites
- Django `apps.portail` : 600 tests OK. `core` : 6 rouges, les mêmes sans ma modification (pas de Redis sur ce poste, générateurs d'application). Schéma de l'API et `backend-lint-fast` : OK après N2.
- Chromium seulement, aucun vrai message envoyé, aucun téléphone réel. L'arabe attend sa relecture (huit phrases ajoutées).

## Profondeur : ce que le client ne comprenait pas, accessibilité, poids, sécurité (02/01/2027)

Quatre commits : `d748354d23` (SEC), `7c7de7249d` (PAR-4, PAR-5), `9bbbd66aef` (A11Y-11 à 14), `a2f131b9bb` (POI-1).

### 1. « Ce qu'un client ne comprenait pas seul »
| Constat du parcours | Suite |
|---|---|
| « Votre dossier » ne menait ni au suivi ni à l'endroit où signaler une panne | **corrigé, PAR-4** : bloc « Votre installation », une ligne par chantier (lieu dit s'il y en a plusieurs) ; « Suivre votre chantier », puis « Suivre ou signaler une panne » une fois l'installation en service. Seul un lien déjà remis et encore ouvert est servi : aucun n'est créé, un lien coupé ne revient pas. Capture 23 |
| Virement annoncé : l'étiquette « À régler » contredisait « Virement en vérification » | **corrigé, PAR-5** (capture 23) |
| Devis : « Et après ? » encore annoncé après la signature, « Demander une modification » après la signature, restes de français en arabe, créneaux perdus, faux « n'a pas abouti » | page de la proposition : **demandes à Ventes** ci-dessous |
| Deux pages de suivi | question O |
| Page de la panne | **demande à SAV** |
| Suivi arrêté à « Réception avec vous » sans PV signé | voulu (`suivi_client.py`) |
| Dates et « Choisir un fichier » dans la langue du téléphone | rien à faire : c'est le navigateur |

PAR-4 suit D-CHL5-47 : le dossier mène au suivi, jamais l'inverse. Il appelle `suivi_client._jeton_servi`, que `whatsapp_client.py` appelle déjà ; **demande à Chantiers** : lui donner un nom public.

### 2. Accessibilité
Contrôlé au navigateur : dossier (lecture, paiement, virement, devis), lien mort et demande envoyée, invitation ouverte et morte, connexion, 13 pages à onglets ; clair, sombre, arabe (pages par lien et invitation), doigt, texte à 200 %, clavier seul. Après correction : axe sans constat, aucune cible sous 44 px, aucun texte coupé à 200 %.

| Règle | Avant | Maintenant | Test (`accessibilite.test.jsx`) |
|---|---|---|---|
| 44 px au doigt (A11Y-11) | champs et boutons de 40 px (onglets, invitation, connexion au compte), « Voir le devis (PDF) » 32 px, fichier 23 px, téléphone de la société plus petit sur tablette | 44 px ou plus partout | `A11Y-11` |
| Clavier après un geste (A11Y-12) | retour en haut de page après : inviter, révoquer, déposer, envoyer une demande, ouvrir un suivi ou une preuve, signer un devis | le clavier va à la réponse, au contenu ouvert ou à la carte du devis signé | trois tests `A11Y-12` |
| Contraste | « c'est envoyé » en vert clair, sous 4,5:1 sur fond blanc | vert foncé de la charte | `A11Y-12`, premier |
| Noms au lecteur d'écran (A11Y-13) | « Accepter », « Payer », « Refuser », « Révoquer » répétés sans dire quoi | chaque bouton est décrit par sa référence, son chantier ou l'e-mail ; l'équipe, les contrats et les livraisons sont de vraies listes | deux tests `A11Y-13` |
| Texte à 200 % (A11Y-14) | « J'ai effectué le virement » et les références sortaient de la carte ; le RIB tenait sur quatre lignes (capture 24) | tout passe à la ligne, « Copier » va sous sa valeur | `A11Y-14` |

En arabe, les noms lus à l'écran sont en arabe ; restent en lettres latines les noms propres, références, montants et « WhatsApp ».

### 3. Poids et vitesse (version de production, 50 Ko/s, 400 ms, sans cache)
| Page | Avant ce tour | Maintenant | Avec la demande à `vite.config.js` |
|---|---|---|---|
| Votre dossier | 1 625 Ko, 119 fichiers, texte à 36,9 s | 1 618 Ko, 119 fichiers | 923 Ko, 119 fichiers, **23,0 s** |
| Lien mort | 1 624 Ko, 119, 36,9 s | 1 617 Ko, 119 | 921 Ko, 119, 23,0 s |
| Invitation | 1 608 Ko, 113 | 1 608 Ko, 113 | 913 Ko, 113 |
| Suivi | 1 628 Ko, 119 | 1 620 Ko, 119 | 925 Ko, 119 |

- **Fait, POI-1** : les phrases arabes (7 Ko) ne se téléchargent que pour qui les demande ; en attendant, ou si elles n'arrivent pas, la page est en français (`PageBilingue.test.jsx`).
- **Ma part est petite** : la page « Votre dossier » pèse 6 Ko. Le reste est le socle de l'ERP, chargé avant toute page : outil de toiture 696 Ko, feuille de style 211 Ko, tableaux, icônes, journal des problèmes.
- **Images** : aucune au premier chargement hors le logo de la société (borné à 160 x 32). Les vignettes du suivi passent déjà par un aperçu réduit ; les photos ne se chargent qu'en approchant ou à l'appui.

### 4. Sécurité : chaque route publique de mon module
Règles communes aux routes « dossier » : jeton de 256 bits tiré au hasard, 30 jours (D-PP-12), un seul ouvert par client. Lien coupé, expiré, client effacé ou société fermée : 404 partout. Plafond par adresse, compté avant même de regarder le jeton. Réponse jamais gardée ni indexée. Tests communs, tous dans `test_securite_liens.py` :
**[durée, coupure]** `test_coupe_expire_anonymise_ou_societe_fermee_tout_se_ferme` ; **[plafond]** `test_chaque_route_a_son_plafond_meme_pour_un_jeton_devine` ; **[réponse]** `test_aucune_reponse_n_est_gardee_ni_indexee` ; **[journal]** `test_le_jeton_ne_s_ecrit_dans_aucun_journal`.

| Route (`/api/django/public/portail/…`) | Ce que le jeton ouvre | Durée, et après la coupure | Plafond | Ce qui est noté |
|---|---|---|---|---|
| `dossier/<jeton>/` | nom, à faire, chantiers, devis, factures, documents, garanties de CE client : `test_le_client_lit_ses_factures_et_annonce_son_virement`, `test_par4_le_dossier_mene_au_suivi_deja_remis_et_a_lui_seul` | [durée, coupure] ; `test_un_lien_ferme_ou_expire_n_ouvre_plus_rien` | 60/min [plafond] | première et dernière ouverture : `test_lien_document_virement_et_reponse_au_devis` |
| `…/factures/<id>/pdf/` | le PDF d'une facture du client, jamais d'un autre : `test_le_client_lit_ses_factures_et_annonce_son_virement` | [durée, coupure] | 10/min [plafond] | document ouvert : même test que ci-dessus |
| `…/factures/<id>/virement-effectue/` | un avis au bureau, jamais un paiement : `test_avis_avec_recu_tache_du_bureau_et_facture_toujours_due` | [durée, coupure] | 10/min [plafond] ; un avis à la fois : `test_un_seul_avis_a_la_fois_puis_le_bureau_traite` | date, montant, reçu, tâche du bureau |
| `…/devis/<id>/reponse/` | une demande ou un refus, sans changer le statut : `test_modification_puis_refus_notes_et_annonces_sans_changer_le_statut` | [durée, coupure] | 10/min [plafond] | la réponse, au devis et à l'activité du client |
| `…/documents/<type>/<id>/` | un document du client : `test_chaque_fichier_s_ouvre_et_jamais_celui_d_un_autre_client` | [durée, coupure] | 20/min [plafond] | document ouvert |
| `…/nouveau-lien/` | rien : même réponse, dossier connu ou non (`test_la_reponse_ne_dit_jamais_si_le_dossier_existe`) | fait pour un lien mort ; client effacé : `test_un_client_anonymise_ne_cree_rien` | 10/min [plafond] ; une tâche à la fois : `test_un_lien_expire_redemande_puis_refait` | une tâche au bureau |
| `invitations/verifier/` | société, langue : ni e-mail ni rôle | 7 jours ; coupure : `InvitationCoupeeTests` (4 tests) | 60/h [plafond] | rien |
| `invitations/accepter/` | un compte du même client, une seule fois : `test_accepter_cree_un_2e_compte_lie_au_meme_client`, `test_deux_envois_a_la_fois_un_seul_compte` | idem ; `test_accepter_invitation_expiree_echoue`, `test_accepter_invitation_revoquee_echoue` | 20/h [plafond] | compte créé, invitation acceptée |
| `theme/` | pas de jeton : la marque du domaine, rien d'autre (`test_la_charge_utile_ne_porte_que_la_marque`) | société fermée : `test_le_domaine_d_une_societe_fermee_ne_mene_a_rien` | 60/min [plafond] | rien |
| `portail/fournisseurs/candidature/` | pas de jeton : un fournisseur en attente (`test_le_corps_ne_peut_pas_s_auto_valider`) | société fermée : même test que `theme/` | 10/h : `test_onzieme_candidature_de_l_heure_refusee` (neuf) | la candidature, en attente |

`test_chaque_route_publique_est_dans_le_tableau` rougit si une route publique s'ajoute sans passer par ces contrôles.

Trous trouvés et fermés (rouges avant, verts après) :
- **SEC-1** : l'accès du client coupé, son invitation restait ouverte et créait un compte ;
- **SEC-2** : le jeton d'invitation était dans l'adresse envoyée au serveur, donc dans ses journaux ; il est maintenant après « # ». Les liens déjà partis marchent encore ;
- **SEC-3** : deux envois simultanés de la même invitation : le second reçoit maintenant la réponse « lien plus valable » (il n'y a jamais eu deux comptes) ;
- **SEC-4** : client effacé à sa demande, son compte du portail restait actif ;
- **SEC-5** : la demande d'un nouveau lien répondait sans interdire la mise en mémoire ; une société fermée montrait encore sa marque.

À savoir : le jeton est en clair en base (le bureau doit pouvoir recopier le lien), comme celui du suivi ; l'e-mail d'un collaborateur reste sur son compte fermé après l'effacement du client.

### 5. Demandes précises aux propriétaires
- **Serveur (nginx, Caddy), la plus importante** : le jeton de « Votre dossier » s'écrit **en clair** dans les journaux d'accès. Dans `frontend/nginx.conf` (lignes 13 et 18), `backend/nginx/nginx.conf` (lignes 113 et 126) et les deux lignes `regexp` de `backend/caddy/Caddyfile`, ajouter `dossier` au groupe `(?:intervention-rapport|intervention|photo-client)`. Mesuré en rejouant les deux motifs nginx : `/intervention/…` est masqué ; `/dossier/…` et `/api/django/public/portail/dossier/…` ne le sont pas. Même constat pour `/suivi/`, `/acte/`, `/payer/`, `/pre-visite/`, `/proposition/`, `/rdv/` et `/e/`, chez leurs propriétaires. Gardes : `scripts/tests/test_nginx_cache_control.py`, `test_caddyfile_adep103_relais.py`.
- **`frontend/vite.config.js`** : la ligne déjà proposée au tour précédent (`manualChunks`, chunk `demarrage`). Remesurée : 1 618 → 923 Ko, 36,9 → 23,0 s, pour **toutes** les pages de l'ERP.
- **Socle (`components/ShellGlobal.jsx`, `main.jsx`)** : une page ouverte par lien charge 119 fichiers, presque tous du socle, et installe en plus l'application hors ligne (890 fichiers). Ne pas monter `PwaPrompts` sur ces pages.
- **Ventes, `apps/web/src/pages/proposition/[...token].astro`** : après la signature, retirer « Demander une modification » et mettre « Et après ? » au passé ; traduire les restes de français ; rendre le créneau perdu ; ne plus dire « n'a pas abouti » quand la signature est passée.
- **SAV, `TicketSuiviPage.jsx`** : le titre de l'onglet du navigateur est « Votre espace en ligne » ; dire « Votre demande ».
- **Chantiers, `suivi_client.py`** : nom public pour `_jeton_servi` (PAR-4).

### 6. Vérifié, et limites
- Django `apps.portail` : 612 tests OK, plus le nouveau. `vitest` (portail, liens, pages publiques, SAV, routeur) : 661 verts. Les 59 gardes de `backend-lint-fast`, la forme du code, le schéma de l'API, les formes de réponse et le budget de la version de production : OK.
- **Tâches décidées de mon lot : il n'en reste pas.**
- Chromium seulement, ni vrai lecteur d'écran ni vrai téléphone : les noms et le focus sont lus dans le navigateur, pas entendus. L'espace à onglets reste en français (D-PP-28). Trois phrases arabes ajoutées à la liste de relecture.

## Poids du lien client, réseau lent, messages (02/01/2027, second tour)

Mesures : version de production servie compressée, téléphone de 390 px, sans cache. « Lent » = 50 Ko/s, 400 ms ; « moyen » = 200 Ko/s, 150 ms ; processeur ralenti 4 fois.

### 1. Ce qui pesait 1,6 Mo, et ce qui reste
| Part (Ko compressés) | Avant | Maintenant | Ce que c'était |
|---|---|---|---|
| Outil 3D des toitures | 696 | 0 | un petit outil de Vite, rangé dans son paquet |
| Styles | 216 | environ 30 | ceux de toute l'application |
| Entrée, routes, environ 90 petits fichiers | environ 400 | environ 90 | menus, magasins de données, écrans de l'équipe |
| React | 93 | 93 | nécessaire |
| Composants et icônes | 84 | 21 | tous, au lieu de ceux de la page |
| Polices | 122 | 122 | nécessaires |
| **Total « Votre dossier »** | **1 618 Ko, 119 fichiers** | **356 Ko, 32 fichiers** | objectif : moins de 400 |

Code et styles seuls, par page : de 206 à 228 Ko. **Plafond 250 Ko** dans `npm run check:bundle` : il suit les imports réels, page par page, et refuse l'outil 3D, les graphiques ou le lecteur PDF. L'ancien contrôle ne lisait que les balises de préchargement : il n'a jamais vu les 696 Ko.

Comment : une seconde page HTML, `frontend/client.html`, pour les dix adresses du client. L'application garde ses propres routes : sans la règle nginx, tout marche comme avant. L'équipe y gagne aussi : connexion 1 609 → 916 Ko, 36,4 → 22,5 s en réseau lent.

Contrôle visuel : 108 vues (10 pages et leurs liens morts, clair et sombre, 360 et 1440 px, français et arabe) comparées élément par élément à l'ancienne version : identiques, sauf l'invitation, changée exprès (plus bas).

### 2. Réseau lent
| Page | Premier texte, lent | Page lisible et premier geste, lent | Premier texte, moyen | Premier geste, moyen |
|---|---|---|---|---|
| Votre dossier | 35,5 → **0,6 s** | 37,4 → **7,9 s** | 9,9 → 0,3 s | 10,8 → 2,6 s |
| Suivi | 35,5 → 0,6 s | 37,4 → 7,9 s | 9,9 → 0,3 s | 10,8 → 2,6 s |
| SAV | 35,5 → 0,6 s | 36,8 → 7,8 s | 9,9 → 0,3 s | 10,8 → 2,6 s |
| Invitation | 35,5 → 0,6 s | 36,4 → 6,9 s | 9,9 → 0,3 s | 10,3 → 2,5 s |

« Premier texte » : « Chargement de votre page… », écrit dans la page elle-même.
**Sauts** : l'invitation sautait de 155 px quand le formulaire arrivait ; elle est ancrée en haut. Reste 3 px sur le titre de deux pages quand la police arrive (0,0002, invisible). Ailleurs : zéro.

### 3. Ce que le client reçoit
Cas rendu : Nadia Alaoui, chantier CHT-202701-0002. Rien n'est parti. Chaque lien a été ouvert sur téléphone, avec et sans séance : tous mènent à la bonne page, aucune ne déborde.

| Message | Client nommé | Geste | Le lien ouvre | État |
|---|---|---|---|---|
| E-mail, identifiants | oui | Se connecter | la connexion, puis l'espace | **MSG-2** : « espace client », plus « portail » |
| E-mail, invitation d'un collègue | oui (le titulaire) | Choisir son mot de passe | la page d'invitation | **MSG-3** : deux liens côte à côte ; l'adresse pour revenir passe en dernier. « invité·e » retiré |
| WhatsApp, « Votre dossier » | **non → oui** | Ouvrir le dossier | le dossier | **MSG-1** : le lien partait seul, sans un mot. Le bureau copie maintenant un message |
| WhatsApp, suivi du chantier | oui | Ouvrir le suivi | le suivi | bon |
| E-mail, étape franchie (5) | oui | Ouvrir l'espace | la connexion, puis « Mes chantiers » | bon |
| E-mail, mot de passe oublié | **non** : « Bonjour nadia.alaoui@… » | Choisir un mot de passe | la bonne page | demande plus bas |
| E-mail et WhatsApp, SAV (3) | oui | Voir le suivi | le suivi SAV | « ticket SAV SAV-202701-0003 » : demande plus bas |
| E-mail et WhatsApp, livraison (2) | oui | Voir la livraison | la connexion, puis « Mes livraisons » | un client sans compte est arrêté : demande déjà faite |

Aucun numéro interne, aucun nom de code, aucun champ vide. **Arabe** : un client réglé en arabe reçoit le même texte en français ; aucun texte arabe n'existe, et je n'en ai pas écrit : c'est la question N, toujours ouverte.

### 4. Fichiers touchés hors de mes dossiers
Le découpage demandé ne pouvait pas se faire sans eux : `frontend/vite.config.js`, `frontend/nginx.conf`, `frontend/client.html` et `src/client.jsx` (neufs), `scripts/check_bundle_budget.mjs`, `scripts/tests/test_nginx_cache_control.py`. Et une seule ligne d'import, sans effet à l'écran, dans `TicketSuiviPage.jsx`, `EquipementSignalerPage.jsx` (SAV), `ActePublicPage.jsx`, `SignaturePad.jsx` (Chantiers), `PublicBookingPage.jsx` (CRM) : elles importaient toute la bibliothèque d'écrans, environ 110 Ko de trop chacune.

Les demandes des tours précédents sur `vite.config.js`, « Chargement… » et l'application hors ligne sont **réglées pour ces dix pages**. L'onglet et l'aperçu WhatsApp de « Votre dossier » ne disent plus « ERP Agentique ».

### 5. Demandes aux propriétaires
- **Serveur, toujours la plus importante** : masquer le jeton de « Votre dossier » dans les journaux d'accès (détail au tour précédent).
- **Rôles, `authentication/lien_mot_de_passe.py`, `envoyer_lien`** : `user.get_full_name() or user.username` écrit « Bonjour nadia.alaoui@example.invalid ». Pour un compte du portail, prendre `apps.portail.courriels.nom_du_client(user.company, user.portail_client_id)`, sinon « Bonjour, ». Nommer aussi la société. La page ouverte a encore pour onglet « TAQINOR — ERP Agentique ».
- **SAV, modèles `ticket_recu`, `ticket_planifie`, `ticket_resolu`** : « votre ticket SAV SAV-202701-0003 » se répète ; écrire « votre demande SAV-202701-0003 ».

### 6. Vérifié, et limites
Portail : 616 tests. Écrans du client et des modules voisins : 3 643 tests avant les messages, 246 rejoués après. Routage joué sur un vrai nginx 1.24 (16 adresses), pas dans l'image de production. Vitesse mesurée sur un réseau simulé, pas sur un vrai téléphone en 3G. Aucune question nouvelle.

## `client.html` : comment il est servi, et ce qui ne change pas (02/01/2027)

Chaîne rejouée avec les fichiers du dépôt : Caddy 2.11.9 → nginx dorsal → nginx du front → version construite (nginx 1.24 ici, 1.27 en production). Seuls les hôtes, les ports et les chemins ont été remplacés.

### a. Qui répond `client.html`
| Étape | Preuve |
|---|---|
| Vite construit deux pages | `frontend/vite.config.js:349` |
| L'image du front emporte les pages **et** leurs règles, ensemble | `frontend/Dockerfile.prod:45-46` |
| **La règle** : nginx du front | `frontend/nginx.conf:67-69` (suivi, compte rendu) et `:100-102` (dossier, SAV, panne, paiement, acte, pré-visite, rendez-vous, invitation) |
| Tout le reste : `index.html`, comme avant | `frontend/nginx.conf:108` et `:119` |
| Liste des dix adresses | `frontend/src/features/lien/entree/adresses.js`, comparée à nginx par `scripts/tests/test_nginx_cache_control.py` |

Ni Django, ni redirection : l'adresse ne change pas.

### b. Serveur de production : rien à modifier
- Caddy est un conteneur qui lit le fichier du dépôt (`docker-compose.prod.yml:70`). Il envoie tout à nginx, sans regarder l'adresse (`backend/caddy/Caddyfile:48`, `:63`). Inchangé.
- Le nginx dorsal envoie ces adresses au front (`backend/nginx/nginx.conf:681`, `:690`). Inchangé.
- Le déploiement habituel reconstruit déjà le front quand `frontend/` change (`scripts/auto-deploy.sh:184`).
- Limite : le serveur réel n'a pas été lu d'ici ; la preuve porte sur les fichiers du dépôt.

### c. Liens déjà envoyés
Aucune adresse ne change. Joués : même lien avant puis après le déploiement, ancien nom de serveur, ancienne invitation « ?token= », paramètres ajoutés par Facebook, barre finale. Tous s'ouvrent. L'application garde aussi ses routes (`src/router/index.jsx:509`, `:539`) : sans la règle nginx, le lien s'ouvrirait comme avant.

**Défaut trouvé et corrigé.** Un lien abîmé, avec un morceau en trop (`/intervention/jeton/reste`), se rechargeait sans fin. Il dit maintenant « Ce lien est incomplet ».

### d. Application hors ligne
`src/sw.js:57` : le réseau d'abord, la coquille gardée seulement s'il manque. Joué sur un téléphone qui avait l'ancienne version installée : après le déploiement, le lien reçoit la page neuve du premier coup. Hors ligne : même message qu'avant. `client.html` n'installe rien.

### e. Passer d'un monde à l'autre
| Qui | Ouvre | Arrive |
|---|---|---|
| Bureau, connecté | un lien client | la page du client ; puis l'application, toujours connecté |
| Client, sans séance | une adresse du bureau | la connexion |
| Client, après l'invitation | « Se connecter » | la connexion |

### f. Essai sur la version construite
`frontend/e2e/lien-client.spec.js` : 8 essais, tous verts. `vite preview` n'a pas de nginx : jusqu'ici les essais ouvraient donc l'ancienne page. `vite.config.js:116` y applique maintenant la même liste, en développement aussi. Autres tests : `AppliClient.test.jsx`, `serviceWorker.test.js`.

### Demandes
- **Bureau, `.github/workflows/ci.yml:2508`** : ajouter `lien-client.spec.js` après `health.spec.js`. Sans cela, l'essai ne tourne que la nuit, pas sur la demande de fusion. Environ 8 secondes.
- **Chantiers, `e2e/installations-suivi-client-tailles.spec.js:105`** : 9 essais rouges. Causes et ligne à changer : section suivante, partie 2.

Tâches décidées restantes dans mon lot : aucune. Aucune question nouvelle.

## Relecture adverse, neuf contrôles, parcours, poids (02/01/2027, dernier tour)

### 1. Relecture par un agent neuf : ce qui était vrai, et réparé
Sept défauts, chacun rejoué par une requête ; aucun ne donnait les données d'un autre client. Base des requêtes : `/api/django/`.

| | Requête qui le montre | Avant | Maintenant | Test |
|---|---|---|---|---|
| SEC-6 | `GET public/installations/intervention/<jeton>/`, puis `date-de-pose/`, `panne/`, `intervention-rapport/<jeton>/` et `pdf/`, société suspendue ou client effacé | 200, date écrite, ticket créé (201) | 404 partout, photos et demande de nouveau lien comprises | `SuiviFermeTests` |
| SEC-7 | 150 faux jetons depuis une même adresse IP | 150 fois 404, aucun frein | 120 liens morts par minute, puis 429. Les liens qui s'ouvrent ne comptent pas : 125 ouvertures par 5 clients d'un même réseau passent | `test_changer_de_jeton_…` |
| SEC-8 | effacement légal (loi 09-08) d'un client | e-mails du client et de ses collègues gardés dans les comptes et les invitations | remplacés par « portail-efface-N » ou vidés ; la trace (qui, quand, quel rôle) reste | `test_efface_ses_adresses_…` |
| SEC-9 | inviter un collègue dont l'e-mail sert déjà d'identifiant ailleurs | son identifiant devient `…-2`, dit nulle part : il ne peut pas se connecter | la page écrit « Votre identifiant : … » (rejoué au navigateur, FR et AR) | `test_l_identifiant_cree_…` |
| SEC-10 | 200 `POST portail/mon-equipe/` ou `mes-demandes-sav/` de suite | 200 fois 201 | 20 invitations et 30 demandes par heure et par compte, puis 429 | `test_plafonds` |
| SEC-11 | nombre, liste, caractère nul, e-mail faux, date `2026-02-30`, client `²` | erreur 500, ou « pas un email » accepté | 400 qui nomme le champ | `SaisiesDuClientTests` |
| FIC-1 | télécharger un document au nom arabe | nom illisible, sans extension | nom et extension gardés (fonction de la GED) | `test_un_nom_arabe_…` |

Tests dans `portail/tests/test_securite_liens.py`, sauf FIC-1 (`test_adoc_mes_documents_version.py`). Chacun a été joué rouge sur l'ancien code.

**Ce qui a tenu**
- Client 1 contre client 2, société A contre société B : numéros dans l'adresse, la requête ou le corps.
- Accès coupé, société suspendue, lien « Votre dossier » après effacement, adresse IP forgée, rôle forgé dans une invitation, deux acceptations en même temps.
- Dépôts HTML, SVG, faux PDF, trop lourds. Ni prix d'achat, ni marge, ni note interne dans les réponses.
- Un compte client sur les 3 103 routes de l'ERP, en lecture, création, modification et suppression : rien hors de ses routes et de ses propres réglages.
- Temps de réponse d'un lien mort connu contre un lien inventé : 4,13 contre 4,05 ms (dossier), 7,26 contre 6,37 ms (suivi). L'écart du suivi ne sert qu'à qui a déjà le jeton entier.

**Contact invité « en lecture »** : il voit **tout, montants compris** (devis, factures, export complet). Il ne peut rien écrire, sauf sa langue. C'est conforme à la promesse écrite (« seulement consulter »), qui ne parle pas des montants : c'est la question K.

### 2. Les neuf contrôles rouges : aucun défaut visible
Capture : `captures-parcours-0201/9-neuf-controles.jpg`.

| Écran | Carte, hauteur visible | Hauteur reçue | Verdict |
|---|---|---|---|
| 320 x 568 | 164 | 164 | rien ne dépasse |
| 360 et 375 de large | 120 attendu | 140 | le halo décoratif dépasse de 20 px, caché |
| 390 à 430 de large | 124 attendu | 140 | le halo décoratif dépasse de 16 px, caché |

- **Cause 1, à moi, réparée** : le halo faisait 140 px de haut. Il suit maintenant la carte (`70-suivi-client.css`, `SuiviClient.jsx`). Les neuf captures avant et après sont identiques au pixel près : un client ne voyait rien.
- **Cause 2, au test** : il pose l'heure d'arrivée à l'ancienne place. La page la lit dans `suivi_client.prochain_passage` depuis PC5-02. « entre … » attendu, « L'équipe de Hamza s'occupe de votre pose. » reçu.
- Avec la ligne corrigée : 22 verts sur 22. Sans elle : encore 9 rouges, tous sur cette ligne.
- **Rejoué le 02/01/2027 sur la version construite, après la fusion de `pr5-lots`** : 9 rouges, 12 verts. La capture montre les neuf tailles, avec la réponse de l'essai puis avec celle du serveur.

| Mesure, aux neuf tailles | Attendu | Reçu |
|---|---|---|
| Plus grand dépassement d'un bloc (page confirmée, formulaire ouvert, équipe en route) | 0 px | 0 px |
| Largeur de la page | celle de l'écran | 320, 360, 375, 390, 412, 430 : celle de l'écran |
| « entre 9 h et 10 h », réponse du serveur | 1 ligne | 1 ligne, 106 px |
| « entre 9 h et 10 h », réponse de l'essai | 1 ligne | la phrase n'existe pas : `Cannot read properties of undefined (reading 'firstChild')` |

**Un client ne voit aucun défaut.** Il ne reste que la ligne de l'essai à changer.

**Demande à Chantiers**, dans `frontend/e2e/installations-suivi-client-tailles.spec.js`, remplacer `const sansFenetre = suivi(null)` par :
```js
const sansFenetre = { ...suivi(null), prochain_passage: { ...CONTRAT.exemple.prochain_passage, date_prevue: '2099-12-28', fenetre_debut: '09:00:00', fenetre_fin: '10:00:00', en_route: true } }
```

### 3. Le parcours du client sur la version construite, 390 px, français puis arabe
21 écrans. Aucune erreur, aucun débordement, aucun bouton de moins de 44 px sur mes pages. Captures à côté des maquettes : `captures-parcours-0201/1` à `8`.

**Réparé**
1. Photo illisible : un carré cassé. Elle disparaît, et sa ligne avec la dernière.
2. Quatrième photo perdue sous la date : les vignettes ont leur rangée.
3. Date de pose : dorée en français, blanche en arabe. Dorée partout.
4. Page d'invitation : ancien style. Même style que les autres (l'ancienne est en dernière colonne de la planche 8).
5. RIB en un bloc de 24 chiffres : groupé 3, 3, 16, 2, copié sans espaces.

**Différences gardées**

6. Bouton de langue caché en français (D-PP-28) ; en arabe, sur sa propre ligne.
7. Deux boutons de date côte à côte au lieu d'empilés, sans la ligne « À faire de votre côté ».
8. « Devis accepté » au lieu de « Devis signé ».
9. Étape « Pose » sans ses jours prévus : la date est déjà dans le titre.
10. « Prochaine nouvelle » seulement si le bureau a écrit une date.
11. Pas de « Répond sous un jour ouvré » (D-PP-27).
12. « MAD » au lieu de « DH ».
13. Payer s'ouvre dans « Votre dossier », pas sur une page à part.
14. Trois onglets non construits (D-PP-1).

**Ancien style, pages des autres modules (planche 8)** : voir Demandes.

### 4. Poids de l'application du bureau
| | Avant l'entrée client | Maintenant |
|---|---|---|
| Scripts de la page de connexion | 1 269 Ko | 575 Ko |
| Scripts de l'accueil | 1 371 Ko | 678 Ko |
| Styles | 212 Ko | 212 Ko |
| Tous les morceaux, compressés | 5 043 Ko (839) | 5 053 Ko (840) |

- Aucun morceau orphelin. Les écrans client existent une fois sur le disque, partagés ; l'entrée client n'ajoute que 2,2 Ko.
- Retiré : trois fonctions mortes de `portalScope.js`.
- Gardé : les routes client de l'application du bureau. Elles servent hors ligne, sur l'ERP d'essai (`scripts/erp-essai/serveur/nginx.conf`) et de secours.

### Fichiers touchés hors de mes dossiers
`installations/public_views.py`, `demande_lien.py`, `photos_client.py` ; `features/installations/client/SuiviClient.jsx` ; `styles/chantiers/70-suivi-client.css`.

### Demandes
- **Chantiers** : la ligne du test, partie 2.
- **SAV** : `/e/<jeton>` sans marge et bouton de 40 px ; `/suivi` à l'ancien style.
- **CRM** : `/rdv`, mêmes défauts que `/e`. **Facturation** : `/payer`, ancien style. **Visites** : `/pre-visite`, ancien style.
- Toujours ouvertes, sections précédentes : jeton du dossier masqué dans les journaux de Caddy et nginx ; formule de l'e-mail de nouveau mot de passe ; libellés du SAV.

### Sortie réelle
- Django : `apps.portail` 626 verts ; `apps.installations` 3 613 tests, 10 rouges, **les mêmes 10 avant mes changements** (9 sans stockage de documents, 1 sans migrations, sur ma machine) ; effacement légal, 183 tests d'autres modules, verts.
- Front : `features/portail` 175 verts. Schéma de l'API à jour, 23 frontières entre modules tenues.

### Questions nouvelles
| | Question | Options | Conseillé |
|---|---|---|---|
| P | Le client annonce un virement plus grand que la facture (99 999 999 pour 1 200) : accepté, puis il ne peut plus corriger. Que faire ? | 1. lui laisser corriger son annonce tant que le bureau ne l'a pas vérifiée ; 2. refuser au-dessus du reste dû ; 3. laisser | **1** : un virement peut payer plusieurs factures, le refuser serait faux |
| Q | Un collègue invité par quelqu'un dont le compte est ensuite désactivé, seul : l'invitation reste valable. Normal ? | 1. oui, le client la voit et peut la retirer ; 2. non, elle se ferme | **1** |
| R | La page d'invitation montre déjà son arabe, jamais relu (avant la règle D-PP-28). | 1. cacher le bouton jusqu'à la relecture ; 2. laisser | **1**, par cohérence |

**R, réponse du fondateur (02/01/2027) : laisser le bouton visible.** Aucun code à changer ; la relecture de cette page reste à faire.

## Réponses I à O, et la demande de Rôles (02/01/2027)
| | Décision | Ce qui est vrai maintenant | SHA | Essai |
|---|---|---|---|---|
| I | phrase neutre | rien à construire | | |
| J | pannes du lien dans le portail à onglets | comptées au tableau de bord tant qu'elles sont ouvertes, listées dans l'onglet SAV avec leur suivi ; jamais deux fois la même ; un compte en lecture seule n'a pas l'adresse où l'on répond ; clôturée : « Lire le suivi », sans « répondre » | efb03a12b7, 209749ff07 | `test_j_pannes_par_lien.py` (3), `PortailClientSav.test.jsx` |
| K | pas de rôle « sans montants » | l'écran « Comptes d'accès » dit que l'espace montre les montants, et que le lien de suivi suffit aux autres, avant et pendant l'ouverture d'un accès | 32a10fbff7 | `ComptesPortailAdmin.test.jsx` |
| L | la facture reste due jusqu'à l'avoir | déjà vrai, tenu par un test ; l'alerte au bureau : **pas construite**, demandée à Ventes | 30f05647d5 | `test_l_…` |
| M | la commerciale lit ses liens | page `/portail/liens-envoyes`, ses clients seulement, sans « Votre dossier », sans geste (le serveur refuse aussi) | 6942b7347c | `test_m_…`, `LiensEnvoyesAdmin.test.jsx` |
| N | messages en arabe, éteints | identifiants, invitation, « Votre dossier », lien de suivi ; un test refuse d'allumer les messages sans les pages. Phrases ajoutées à la liste à relire | 598550005a | `test_n_…` (2) |
| O | une seule page de suivi | la page se trouve depuis un devis ; **le devis signé n'y mène pas encore** : reste à Ventes et au Site | 30f05647d5 | `test_o_…` |
| Anonymisation | compte fermé, nom et e-mail effacés | existait ici ; la photo est maintenant vidée aussi | 4bb239a5a6 | `test_securite_liens.py`, rouge sur l'ancien code |

**Demande de Rôles faite** (`demandes-peut-se-connecter/portail.md`), SHA 4bb239a5a6 : la tâche d'un virement annoncé ne va plus à une personne dont le dernier jour d'accès est passé ; le renvoi d'identifiants est refusé, avec la raison, pour un client dans ce cas ; après trop d'essais, l'écran du mot de passe dit combien de temps attendre. Les trois essais sont rouges sur l'ancien code.

### Demandes écrites
- `demande-ventes-chantier-annule-facture.md` (L), `demande-ventes-web-suivi-unique.md` (O), `demande-chantiers-messages-arabes.md` (N), `demande-roles-crm-client-anonymise.md` (ne pas construire deux fois).

### Fichiers touchés hors de mes dossiers
`apps/sav/signalement_client.py` et `apps/installations/suivi_client.py` (une fonction de lecture ajoutée dans chacun) ; `apps/installations/liens_envoyes.py` (`a_remettre` prendra le message arabe quand il sera allumé) ; `docs/CODEMAP.md` et `docs/openapi-schema.yml`.

### Sortie réelle
- Django : `apps.portail`, liens et suivi des chantiers, panne par lien : 792 tests, verts. 23 frontières entre modules tenues.
- Front : portail, pages par lien et routeur, 348 verts.
- Navigateur, base locale : commerciale et client, à 1440 et 390 px ; aucun débordement, aucun refus du serveur. Technicien : page « pas ouverte à votre rôle ».
- `ci_guards.py backend-lint-fast` : 3 rouges trouvés (lignes trop longues, une adresse de panne sans nom de site), corrigés et rejoués un par un.
- Schéma de l'API régénéré (il manquait la forme des pannes par lien).
- `check_test_determinism` est rouge pour `frontend/e2e/taches-agenda.spec.js:71`, fichier du module Tâches, pas le mien.

### Non vérifié
- La suite entière de `apps.installations` n'a pas été rejouée après ce tour, seulement ses tests de liens et de suivi.
- Les messages arabes : aucune personne arabophone ne les a lus.
- Les relances automatiques d'une facture dont le chantier est annulé.

## Lots 1 à 7 : choix faits, à connaître
- **« Dossier complet »** : chantier clôturé ET dossier 82-21 ni « à déposer » ni « déposé » (ignoré si le régime est « non concerné »). Le lien se ferme un jour après la dernière date utile. Conséquence : un chantier réceptionné jamais clôturé garde son lien ouvert.
- **Lien refait** : si l'ancien est mort, « Générer le lien de suivi » donne un jeton neuf, ouvert **30 jours** (mon choix : `DUREE_LIEN_REFAIT`) ; l'ancien reste mort. Le jour est écrit dans le jeton, donc pas de colonne. Chantier annulé : refus expliqué.
- Inchangé : une intervention autre qu'une pose et sans date perd son lien quand elle est terminée ; le bureau peut le refaire.
- **Portail à onglets** : au téléphone la barre d'onglets défile et montre l'onglet ouvert ; au doigt 48 px, action principale 56 px. Même coquille, donc aussi les portails fournisseur et partenaire (non mesurés).
- PT-22 : seule la résiliation est confirmée, pas le renouvellement.
- **PT-06** : le mot de passe provisoire n'est jamais montré au bureau ; seuls l'adresse et l'identifiant se donnent à la main. « Renvoyer les identifiants » en crée un nouveau, envoyé à l'e-mail actuel du client.
- **PT-13** : une seule cause est dite, l'équipe notée absente ce jour-là (sans le motif) ; sinon « La pose n'a pas pu commencer à cette date. ». Chaque matin à 7 h 50, une tâche au responsable du chantier et une notification, une fois par date, pour les dates passées depuis 7 jours au plus.
- **PT-14** : rien n'est dit au client pour un dossier refusé (le bureau appelle) ni avant la pose. « Complément demandé » est dit.
- **PT-26** : « Payer » n'écrit plus rien tant que le paiement par carte n'est pas branché. Les lignes « Virement, Initié » déjà créées en production restent.
- **PT-31** : ajout d'un total par option dans `ventes/selectors_portail.py` (fichier de Ventes, lu par le seul portail), pris à `option_totaux`, sans nouveau calcul.
- **PT-37** : « ouvrir » un devis ou une facture veut dire amener sa carte à l'écran, mise en évidence : l'espace n'a pas de page par document.

## Sortie réelle
- Django : `apps.portail` 549 tests OK ; 9 modules de chantier, suivi et tâches planifiées 313 tests OK.
- `vitest` portail, suivi, fiche chantier et routeur : 646 verts. `node --test` : 4584 verts, 0 échec.
- `ci_guards.py backend-lint-fast` : 59 gardes OK. `makemigrations --check` : aucune migration.
- `check_forme_code.py`, `check_openapi_schema.py`, `check_api_shapes.py`, `lint-imports`, `eslint`, `flake8` : OK.
- Mesures au navigateur, serveur simulé avec les exemples de contrat : 44 pages, aucun élément hors écran.

## Non vérifié
- Ni l'ERP complet, ni les tests de bout en bout, ni toute la suite Django. Base de test créée sans rejouer les migrations.
- `ci_guards.py stage-names` (premier envoi) : 2 tests `TestControleBranche` rouges ici, rouges aussi sur `origin/main`.

## Vu hors du lot, non touché
- Textes arabes de la page d'invitation (PT-09) : pas relus par une personne arabophone ; les refus de mot de passe du serveur restent en français.
- En arabe, 7 onglets sur 11 et le contenu restent en français (PP-E0-18).

## Questions au fondateur (A à H : répondues le 01/01/2027)
Déjà tranchées, pas à reposer : durée du lien (D-PP-9), virement seul avec « J'ai effectué le virement » (D-PP-2).

| | Tâche | Question | Options | Conseillé |
|---|---|---|---|---|
| A | PT-10 | Un client qui ne peut plus entrer : comment s'en sort-il seul ? | 1. lien envoyé à son e-mail depuis la page de connexion ; 2. code par téléphone ; 3. le bureau renvoie l'accès (possible depuis PT-06) | **3 maintenant** : D-PP-1 mise sur les liens, et aucun envoi de code n'est prouvé |
| B | PT-11 | « Mes chantiers » et le lien de suivi peuvent se contredire : quelle page fait foi ? | 1. « Mes chantiers » montre la page de suivi ; 2. laisser les deux | **1** : une seule vérité, et l'ancien écran disparaît |
| C | PT-12 | Affiche-t-on « Prochaine nouvelle le … » ? | 1. oui, si une personne a saisi la date, et elle est rappelée ce jour-là ; 2. non | **1** : compatible avec D-CHL5-24 (pas de promesse) seulement à cette condition |
| D | PT-24 (espace), 28, 30, 33, 35 | Ces ajouts au portail à onglets : PDF de facture, « À faire », documents rangés, refuser ou faire modifier un devis, photo et réponse sur une panne. Que fait-on ? | 1. rien (D-PP-1) ; 2. les construire en pages par lien ; 3. les construire dans les onglets | **2**, en commençant par la panne avec photo : c'est D-PP-1 appliquée |
| E | PT-29 | Réduire les 11 onglets à 3 à 5 destinations au téléphone ? | 1. non, la barre défile et montre l'onglet ouvert ; 2. oui | **1** : suit D-PP-1 |
| F | PT-25 | Le principe est décidé (D-PP-2). Que remplit le client ? | 1. rien, un appui ; 2. date et montant ; 3. date, montant et photo du reçu facultative | **3** ; la facture reste due jusqu'à la confirmation du bureau. À construire avec Facturation |
| G | PT-39, 51 | Quel délai de réponse afficher, et qui le tient ? | 1. aucun délai ; 2. « un jour ouvré » | **1 tant que personne ne s'engage à le tenir**, puis 2 |
| H | PT-41, 42 | Jusqu'où va l'arabe ? | 1. les pages par lien seulement ; 2. aussi tout l'espace à onglets | **1**, relu par une personne arabophone avant la mise en ligne |
| I | PT-13 | Le bureau peut-il choisir la raison d'une date dépassée (météo, matériel, client absent) ? | 1. non, la phrase neutre suffit ; 2. oui, liste courte (un champ de plus en base) | **1** pour commencer |

## Réponses P, Q, S et revue de la demande ouverte (02/01/2027)

| | SHA | Ce que la personne voit | Preuve |
|---|---|---|---|
| S | 254934d3db | La commerciale envoie et copie le lien de suivi de ses clients. Couper, le lien d'un autre client et « Votre dossier » lui restent refusés par le serveur | `test_m_…` (`test_bur_roles.py`), `LiensEnvoyesAdmin.test.jsx` ; rejoué à 1440 px |
| P | c2cb9577d9 | « Corriger mon annonce » : date, montant, reçu. Le même avis et la même tâche, qui garde ce que le client avait dit ; le bureau est prévenu une fois. Dès que le bureau a vérifié : refusé, et dit | `test_p_…` (`test_pt25_virement_effectue.py`), `VirementEffectue.test.jsx` ; rejoué à 390 px |
| Q | 2ddcbdcc79 | Rien ne change : l'invitation vaut encore, le client la voit et la retire | 2 tests `test_q_…` (`test_securite_liens.py`) |
| C3 | d0c59d8579 | Un jour prévu passé n'est redit sur aucune étape, ni dans l'espace à onglets. Après la pose, l'étape en cours dit « La nouvelle date est à fixer avec vous. » ; une étape à venir ou « Matériel commandé » reste sans date | `test_c3_…` : 7 étapes, date figée au 02/01/2027 ; `SuiviClient.test.jsx` |
| D1 | 70d08f20fd | « Inviter un collègue » : e-mail marqué obligatoire. C'est le seul champ e-mail obligatoire non marqué de mes écrans ; si la revue visait une autre page, la nommer | `PortailClientEquipe.test.jsx` |
| Lien abîmé | 5d928509eb | « Ce lien est incomplet » partout. Sous nginx, seul `/intervention` le faisait déjà ; les sept autres familles de liens finissaient sur la connexion | vrai nginx 1.24 et `vite preview`, mêmes réponses sur 11 liens et 5 adresses du bureau |
| Signature (Documents) | patch | Prêt, pas allumé : il faut trois imports dans les fichiers de Documents | `reponse-documents-page-signature.md` |

- **Hors de mes dossiers** : `installations/suivi_client.py`, `jours_reels.py` et leurs tests (C3, date servie par ces deux seuls endroits), `SuiviClient.jsx`, `frontend/nginx.conf` et son essai (demandés).
- **Arabe à relire** : cinq phrases neuves ou changées, dans la liste.
- **Pas vérifié** : nginx dans son image Docker (essai fait avec nginx 1.24 installé, appel à Django coupé).

## Matin du responsable, arabe à relire, partage et dépôt (02/01/2027)

### 1. Le matin du responsable (`5afbfb5f2e`, capture 10)

| | Avant | Après |
|---|---|---|
| Virements annoncés | 3 clics, sans dire qu'un client avait corrigé son annonce, ni montrer son reçu | 2 clics, « À traiter » ; 3e clic : la facture |
| Invitations non acceptées | visibles nulle part | 2 clics |
| Demandes de lien | « Votre dossier » seulement ; celles du suivi de chantier ne se fermaient jamais | 2 clics ; envoyer le lien ferme la demande |
| Pannes signalées | dans le SAV | 2 clics ; 3e clic : le ticket |

Même compte à 1440 et à 390 px, débordement 0, reçus ouverts depuis la liste.
**Demande à Ventes** : à 390 px, l'en-tête de `/ventes/factures?facture=…` est serré et « Historique » est coupé.

### 2. Arabe à relire

`arabe-a-relire-portail.md` : 375 phrases, rangées par page, 98 captures, colonne de correction vide. Il remplace l'ancienne liste.
Chaque phrase des pages a été jouée au navigateur, en français puis en arabe, sauf trois cas rares et les menus partenaire et
fournisseur, marqués « sans capture ». Trois phrases que plus aucune page n'affiche ont été retirées d'`arabe.js`.

**Lead « Darija »** (`e38c00d742`) : ce client lit le français et reçoit ses messages en français ; il garde le bouton. Documents fait pareil chez lui (`9511c8a2ca`).

### 3. Partage et dépôt par l'entrée légère (`d505cbe228`, capture 11)

| | Avant | Après | Plafond |
|---|---|---|---|
| Partage, fichiers chargés | 117 | 23 (222 Ko) | 250 Ko |
| Dépôt, fichiers chargés | 119 | 26 (226 Ko) | 250 Ko |

« Avant » : mesuré le même jour, liste d'adresses pas encore lue par le serveur d'essai. Joué avec de vrais liens, version construite :
télécharger, mot de passe faux puis bon, deux documents en ZIP, lien mort, lien abîmé (390 et 1440 px) ; déposer deux PDF, refus d'un
`.exe` (390 px). Débordement 0.

### 4. Les autres demandes

- `origin/l5-pp/pr5-lots` : déjà dans la branche, rien à fusionner.
- Les 9 contrôles rouges `installations-suivi-client-tailles` : le test cherche l'heure à son ancienne place ; aucun défaut visible. Demande à
  Chantiers plus haut (« Les neuf contrôles rouges »).

### Fichiers touchés hors de mes dossiers
`installations/liens_envoyes.py` et `sav/signalement_client.py` (exceptions du bureau) ; `frontend/nginx.conf` et son essai ;
`frontend/vite.config.js` (une icône de l'entrée légère) ; `InterventionPublicPages.test.jsx` (un refus du serveur y était joué comme une
coupure de réseau). La branche de Documents a été fusionnée : ses fichiers sont les siens.

### Demandes à Documents (`reponse-documents-partage-depot-darija.md`)
Le nombre de fichiers encore acceptés ne baisse pas après un dépôt ; deux gardes de la CI sont rouges sur sa route `aucune_fiche`.

### Question T : répondue par le fondateur (02/01/2027)
- **T.** Le **devis PDF** d'un client venu d'un lead « Darija » **reste en arabe** (règle du CRM gardée). Seuls les pages et les messages sont en
  français, avec le bouton. La différence est voulue : ne pas « unifier » les deux.

### Pas vérifié
nginx dans son image Docker ; partage et dépôt sur un vrai téléphone ; l'arabe lui-même, que personne n'a relu.

### Sortie réelle
- Serveur : portail et suivi de chantier, 0 échec ; Documents, 1 493 essais avec un stockage de fichiers, 1 échec dû à mon poste (le lecteur
  de codes-barres, absent des dépendances, y était installé et le test attend son absence).
- Écrans : 1 431 verts, puis 308 après la seconde fusion (liens et Documents). `check_bundle_budget` et l'essai nginx verts.
- `ci_guards backend-lint-fast` : 57 gardes vertes sur 59 ; les deux rouges sont la route de Documents ci-dessus.

## Relecture neuve, et « À traiter » selon la personne (02/01/2027)

### Ce que la relecture a trouvé
Un relecteur neuf a rejoué chaque route neuve : tous les rôles livrés, comptes clients, partenaires, fournisseurs, sans compte, une autre
société, le client d'un autre. **Aucune lecture ni aucun geste au-delà du droit de la personne.** Six défauts, chacun réparé avec un essai qui
échouait avant :

| Défaut | Maintenant |
|---|---|
| Facture réglée ou annulée pendant que le client envoie son reçu : un virement restait « à vérifier » pour toujours | l'annonce est refusée, et le dit ; aucune tâche |
| Correction au moment même où le bureau vérifie : erreur du serveur | refus clair, « déjà vérifié » |
| « À traiter » disait « rien » au Technicien responsable alors qu'une panne lui était confiée | les mêmes fiches que ses écrans SAV et Demandes |
| Client anonymisé : ses liens restaient proposés à l'envoi, vers une page fermée | ils ne le sont plus ; son virement à vérifier reste, et son lien se coupe encore |
| Rôle sur mesure en lecture seule : « À traiter » lui montrait plus que ses écrans (trouvé au second passage ; aucun rôle livré concerné) | chaque partie suit la règle exacte de l'écran où elle vit |
| Journaux d'accès : le masquage des adresses ne couvrait que les liens de chantier | toutes les adresses de client dans `frontend/nginx.conf`, joué sur un vrai nginx 1.24 |

**Demande à Déploiement** : la même règle dans ses deux fichiers, patch prêt (`demande-deploy-journaux-liens-client.md`).
**Laissé tel quel** : un reçu corrigé de même nom et de même taille passe pour un renvoi du premier ; un envoi refusé laisse son fichier au stockage.

### « À traiter » à 390 et 1440 px (capture 12)

| | Responsable | Commerciale |
|---|---|---|
| Où | Portail client, Administration | « Mes clients » (ancien « Liens envoyés »), deux onglets |
| Virements, invitations, pannes | tous ceux de ses clients visibles | absents : ces écrans lui sont fermés par vos règles |
| Liens redemandés | suivi et « Votre dossier » | le lien de suivi de ses clients seulement |
| Essai au navigateur | les demandes de sa société ; celle d'un chantier d'une autre société n'y est pas | 1 lue, celle de sa cliente ; les autres absentes de la réponse du serveur aussi |

Au téléphone : boutons et onglets passés de 32 à 44 px, débordement 0.

### Question nouvelle
- **U.** La commerciale n'est pas prévenue, sur cet écran, qu'un de **ses** clients a signalé une panne ou annoncé un virement. La règle actuelle lui
  ferme ces fiches. Ma recommandation : lui montrer la panne en lecture (qui, quand, à qui c'est confié), sans les montants des virements.

### Fichiers touchés hors de mes dossiers
`sav/signalement_client.py` (exception du bureau), `frontend/nginx.conf` et son essai. `origin/l5-pp/pr5-lots` est fusionné.

### Sortie réelle
756 essais serveur (portail, suivi de chantier) et 183 écrans du portail verts ; essais nginx et Caddy verts.

Dernier passage du relecteur, sur les réparations : rien de neuf. 406 comptes (rôles livrés, rôles sur mesure, comptes hérités) : chaque partie
d'« À traiter » est fermée exactement quand son écran l'est. Les captures datent d'avant ce dernier commit, qui ne change aucun écran.

### Question V
Une commerciale peut redonner à son client un lien de suivi que le Directeur a coupé (une nouvelle adresse ; l'ancienne reste morte).
Est-ce voulu ? Recommandation : oui, et l'écran lui dit d'abord qui l'a coupé.

### Pas vérifié
Les journaux du serveur : tant que Déploiement n'a pas appliqué son patch, seul le conteneur du front est couvert.

## Tour D (02/01/2027)

**U, construite.** « À traiter » de la commerciale montre les problèmes signalés par SES clients et où ils en sont. Ni montant, ni nom de
la personne à qui c'est confié, ni lien à ouvrir, ni geste.
**V, construite.** Un lien coupé reste dans « Liens envoyés » avec qui et quand. « Envoyer » et « Copier » le disent et demandent de confirmer ;
le serveur refuse aussi tant que la dernière coupure n'a pas été lue. La règle vaut pour tous, responsables compris. Les liens coupés avant ce lot
n'étaient pas marqués : ils ne reviennent pas dans la liste.

### Ce que j'ai changé dans le SAV, et pourquoi ce n'était pas une demande
Une seule fonction, `pannes_ouvertes_du_bureau` de `sav/signalement_client.py`, écrite par ce lot (MATIN-1) et lue par « À traiter » seulement. Elle
prenait une société et des clients ; elle prend la personne, et applique la règle de lecture de l'écran SAV (`scope_queryset` sur le technicien et le
créateur). Aucun modèle, aucune route, aucun écran SAV touché. **Cela pouvait être une demande** : je l'ai corrigée moi-même parce que la fonction
venait de ce lot. Je n'y touche plus ; la question U est construite sans elle.

### Une question pour le fondateur
| | Question | Recommandation | En attendant |
|---|---|---|---|
| W | « Votre dossier » montre un devis sans lien ouvert avec « demandez-nous son lien » à côté de « Refuser », sans montant. Donner à lire le devis directement ? | Oui : c'est la page de ce client, et elle ouvre déjà ses factures | Rien n'est changé : la page a été décidée sans montant de devis (D-PP-24) |

### Le parcours d'un client tout neuf, à 390 px : où il hésite
Joué sur l'application construite : invitation, première connexion, devis, virement annoncé puis corrigé, documents, panne, lien coupé puis renvoyé.
Aucun débordement ni erreur de la page.

| Écran | Ce qui arrêtait le client | Fait |
|---|---|---|
| Lien coupé | « Demander un nouveau lien » répondait que le bureau était prévenu ; il ne l'était pas | La demande arrive au bureau. La réponse reste la même que pour un lien inconnu |
| Espace client, partenaire, fournisseur | Un appui sur « AR » donnait une page à moitié arabe, et elle le restait | Bouton caché tant que l'arabe n'est pas relu ; un compte resté sur « AR » revient en français |
| Factures | Aucune facture à ouvrir | « Voir la facture (PDF) » |
| Devis | Aucun moyen de demander un changement | « Demander une modification » et « Refuser », comme dans « Votre dossier » |
| Documents | Le fichier envoyé ne se revoyait nulle part | « Ce que vous nous avez envoyé » |
| Accueil | « Aucun jalon à venir » alors que la pose était annoncée | Même annonce que « Mes chantiers » |
| Service après-vente | Un collègue en lecture seule écrivait, puis était refusé | Une phrase à la place du formulaire |
| Mon équipe | Un e-mail non parti s'affichait en vert, sans renvoi ; les droits n'étaient pas expliqués | Message d'erreur, « Renvoyer l'invitation », une phrase par droit |
| Formulaires par lien | Le message rouge restait après correction | Il disparaît à la saisie |
| Consommation | « 28765.4 », « 2 alertes » sans explication | Nombres français ; ce que veut dire une alerte et quoi faire |
| Connexion, mot de passe oublié | « Contactez-nous » sans numéro | Demande : `demandes-revue-ecrans-0201.md` |

### Les écrans les plus faibles du bureau, des partenaires et des fournisseurs
- **Relevé du partenaire : le total comptait les commissions annulées** (124 750 MAD au lieu de 87 250 dans l'essai), à l'écran et dans le PDF. Corrigé ;
  les devis y sont nommés par leur référence.
- Demandes de ticket : le texte du client ne se lisait nulle part et le refus sortait du téléphone. Corrigé, montants masqués à qui n'y a pas droit.
- Liens envoyés, Activité, Comptes : chercher un client par son nom ne trouvait rien. Corrigé. Paiements et Acceptations nomment le client.
- Comptes : un responsable voyait des boutons que le serveur lui refuse. Ils ne sont plus proposés.
- Un fournisseur ne peut plus promettre une date passée depuis son espace. Par son lien public, c'est une demande au Stock.

### Rejeu en direct
Les 13 points corrigés tiennent à 390 px, sans débordement. Ce rejeu a montré la suite, corrigée aussi : un envoi en panne affichait « [object Object] » ;
un collègue en lecture seule avait encore « Payer » et le formulaire de dépôt ; un devis refusé comptait parmi les devis en attente et promettait une
visite ; le PDF du relevé écrivait « 2027-01-02 » et « 80000.00 ». Un vrai dépôt de fichier a été joué ensuite : le fichier se relit aussitôt.
Captures : `captures-parcours-0201/13-commerciale-lien-coupe.jpg` et `14-espace-client-apres-revue.jpg`.
Non joué : un vrai e-mail et un vrai téléphone. Le bouton d'arabe de la page d'invitation reste visible, comme décidé (question R).

### Relectures
Deux relecteurs neufs. Le premier a trouvé six défauts dans U et V, le second quatre dans la suite ; tous ceux de mes fichiers sont corrigés avec un test.
Restent hors de mes fichiers : la route du chantier qui refait un lien coupé sans le dire (`demande-chantiers-lien-coupe.md`), la liste des techniciens qui
propose des comptes de clients (`demande-sav-technicien-comptes-clients.md`), l'aperçu WhatsApp trop large au téléphone
(`demande-apercu-whatsapp-telephone.md`) et les cinq points de `demandes-revue-ecrans-0201.md`.
Une demande de dépannage prise en charge sans ticket reste « Prise en charge » chez la commerciale : aucun geste du bureau ne la clôt aujourd'hui.

## Tour E (02/01/2027) : W, lire son devis depuis « Votre dossier »
Réponse du fondateur, reçue par le bureau : oui. Un devis envoyé sans lien ouvert montre « Lire le devis » et ouvre le document officiel.
- **Un seul document** : le moteur `/proposal`, ou l'exemplaire signé d'un devis accepté. Lire ne change aucun statut, ne crée aucun lien.
- **Refusés** : devis d'un autre client, brouillon, client anonymisé, lien de dossier coupé ou expiré. Un test par règle.
- **Protections gardées** : si le lien du devis demande un code, retire le PDF ou a été coupé par le bureau, la page redit
  « Pour le lire, demandez-nous son lien. ». Son filigrane et ses sections retirées suivent le document.
- **Éteint jusqu'à Ventes** : la fonction manquante est écrite et testée dans `demande-ventes-lire-le-devis.patch`, non appliquée ici.
- **Rejeu en direct, correctif appliqué** : trois devis ouverts depuis la page à 390 px, trois pages chacun, ni prix d'achat ni marge,
  statuts inchangés. Un relecteur neuf : rien de bloquant ; corrigé, sans lien ouvert c'est le dernier lien créé qui décide. Deux choix laissés
  à Ventes sont dans la demande (filigrane sans lien, ouverture non comptée). Capture : `captures-parcours-0201/15-lire-le-devis.jpg` (page entière, puis le PDF).
