# Portail client, lots 1 à 7 : rapport (01/01/2027)

Branche : `claude/exciting-rubin-yvd6un`, sur `origin/main` f719622de6. Aucune PR, rien en ligne. Aucune migration, aucune dépendance.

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
| PT-28 | réparation seule | 6f22dda389 | les 4 cartes s'ouvrent ; le bloc « À faire » : question D |
| PT-37 | fait | dfd799b1a6 | `PortailClientMesDonnees.test.jsx` ; rejoué au navigateur |
| PT-36 | fait | 00b04672c5 | `DemandesTicketPortailAdmin.test.jsx` |
| PT-23, PT-24 (`/payer`), PT-34 | non fait | | Facturation, Facturation, Ventes (signature) |
| PT-24 (espace), PT-30, PT-33, PT-35 | non fait | | ajouts dans le portail à onglets, écartés par D-PP-1 et D-PP-10 : question D |

## Choix faits, à connaître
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
- L'e-mail d'accès du portail **fournisseur** (`stock/services.py`) n'a pas été repris par PT-05.
- Textes arabes de la page d'invitation (PT-09) : pas relus par une personne arabophone ; les refus de mot de passe du serveur restent en français.
- Portail à onglets : titre, texte et première carte se touchent (l'espacement de la coquille n'atteint pas le contenu des pages).
- En arabe, 7 onglets sur 11 et le contenu restent en français (PP-E0-18).

## Questions au fondateur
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
