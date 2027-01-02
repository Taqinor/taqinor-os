# Portail client, lots 1 à 7 : rapport (01/01/2027, complété le 02/01/2027)

Branche : `claude/exciting-rubin-yvd6un`, sur `origin/main` f719622de6. Aucune PR, rien en ligne. Aucune dépendance. Migrations : voir « Après les réponses ».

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
- **Arabe à relire** : toutes les phrases sont dans `l5-pp-portail-arabe-a-relire.md` (même dossier), avec une colonne pour corriger. Écrites par Claude, relues par personne. Aucun client ne voit le bouton tant que `ARABE_RELU` vaut `false` (`features/lien/langueLien.js`) ; pour relire à l'écran, ajouter `?langue=ar` à un lien.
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
- **Bureau de la campagne** : `TypesTachesTests.test_quatre_types_en_fin_d_enum` (`apps/notifications/tests.py`) est rouge : il exige les quatre types de tâches en fin de liste, et `chantier_lien_demande` a été ajouté après eux. Le ranger avant, ou changer le test.

### Nouvelle question
| | Tâche | Question | Options | Conseillé |
|---|---|---|---|---|
| J | VC-8 | Le portail à onglets doit-il montrer les pannes signalées par lien ? | 1. oui, dans le compteur et l'onglet SAV ; 2. non, retirer le compteur ; 3. laisser | **1** : sinon le client lit « 0 » alors que sa panne est ouverte. Petit ajout, mais D-PP-1 dit de ne plus développer ce portail |

### Vérifié, et limites
- Après corrections : Django `apps.portail`, `apps.sav` et lien de suivi 1 866 tests OK ; `vitest` (portail, liens, SAV, chantiers, fiche client, routeur) 4 590 verts. VC-2 à VC-6 rejoués sur le vrai serveur.
- Base d'essai créée sans rejouer les migrations. Aucun e-mail n'est parti : le message d'accès a été intercepté, puis son mot de passe a servi à la première connexion.
- Navigateur : Chromium seulement, ni Safari ni vrai téléphone.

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
