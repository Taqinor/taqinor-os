# Cochage à l'aveugle A : ACHT1500 à ACHT1512

HEAD `efd8759f37`. Jugement porté sur le code et les tests, sans ouvrir aucun rapport de session ni verdict.
Chemins courts : `inst/` = `backend/django_core/apps/installations/` ; `front/` = `frontend/src/`.

Ce qui a été exécuté : `npx vitest run src/features/installations src/pages/installations/views/KanbanView.vx192.test.jsx` (737 tests : 736 verts, 1 rouge, voir plus bas).
Tous les tests du serveur cités sont **lus, non exécutés** (ils demandent une base).
Les « Preuves en direct » des tâches n'ont pas été rejouées (pas de pile).

Comptes : 6 TENUES, 5 PARTIELLES, 0 NON TENUE, 0 INVÉRIFIABLE SANS L'ÉCRAN.

| Tâche | Verdict | Preuve | Clause manquante |
|---|---|---|---|
| ACHT1500 | PARTIELLE | `inst/regles_etape.py::_sauter` (chaque étape par `changer_statut_chantier`, une transaction, une ligne au journal, une note), `::changer_ou_sauter`. Tests `inst/tests_acht_machine_etats.py` : `test_acht1500_directeur_sans_entete_meme_refus_marque`, `…equipe_avec_entete_refus_non_marque`, `…directeur_saute_avec_les_effets_de_chaque_etape` (sortie de stock 10, dates, jalons, 1 ligne), `…saut_arrete_par_l_acompte_rien_ecrit`. Écran : `front/pages/installations/views/KanbanView.vx192.test.jsx:329-360`, vert. | « passe-outre **motivé** » et « ligne de journal (saut, auteur, **motif**) » : aucun motif n'est demandé ni écrit (`core/passe_outre.py::tracer` ne reçoit que le geste, l'auteur et les valeurs ; aucun « motif » dans `front/lib/passeOutre.js`). D-CHL5-21 ne parle pas de motif : à construire, ou à retirer du texte de la tâche. |
| ACHT1501 | TENUE | `backend/django_core/apps/crm/selectors.py::suivi_du_lead`, `inst/entete_chantier.py::client_site`, `inst/suivi_client.py::_salutation`. Tests `inst/tests_prochaine_action.py:1007`, `inst/tests_suivi_client.py:313` et `:379`. | |
| ACHT1502 | PARTIELLE | `inst/entete_chantier.py::conseiller_du_chantier` ; test `inst/tests_prochaine_action.py:966-1005` (null, puis le nom, puis le téléphone). | « l'auteur du devis n'est plus lu comme conseiller » : `inst/suivi_client.py::_conseiller` retombe encore sur `devis.created_by`, et `inst/tests_suivi_client.py:149` et `:197-200` le figent. Sans commercial sur le lead, la fiche ne nomme personne et la page du client nomme l'auteur du devis : ce n'est pas « le même conseiller ». |
| ACHT1503 | TENUE | `inst/nom_client.py::nom_personne`, repris par les champs `*_nom` de personnes de `inst/serializers.py`. Tests `inst/tests_fil_chantier.py` (vers 120, 151, 165, 195). | |
| ACHT1505 | TENUE | `inst/fil_chantier.py::_sorties_par_la_vente`. Test `test_acht1505_sorties_par_la_vente_regroupees_par_jour_et_par_cause` (6 lignes deviennent 1, le journal garde les siennes). | |
| ACHT1507 | PARTIELLE | Serveur : `inst/selectors_recette.py::reception_du_chantier`. Tests `inst/tests_argent_chantier.py:401` et `:421`, `inst/tests_prochaine_action.py:710` et `:863`. | « absentes, “à renseigner” » : `front/features/installations/reception/ReceptionChantier.jsx:200-201` retire en silence la date ou l'équipe absente ; `ReceptionChantier.test.jsx:660` fige cette omission. |
| ACHT1508 | TENUE | `inst/selectors_recette.py::signature_de_reception`. Tests `inst/tests_argent_chantier.py:430` (image exacte, signataire, 403 du Commercial) et `:452` ; autre société 404 par `LecturesGreffeesParRoleTests`. Écran : `ReceptionChantier.jsx:589-591`, test vert. Public : `apps/documents/contrats/selectors.py::etat_public` ne sert aucune image. | (Aucun test ne dit que les routes publiques n'ont pas l'image : lu dans le code.) |
| ACHT1509 | PARTIELLE | Serveur : `inst/selectors_recette.py::ligne_reserve`, `_piece`, `_memo`. Tests `inst/tests_argent_chantier.py:468`, `:492`, `:509`. | Le mémo n'est pas consultable : `ReceptionChantier.jsx:470` n'utilise jamais `memo.url` (aucun lecteur audio). Sans transcription, l'écran dit « Note dictée, sans texte pour le moment » et la note ne peut être ni lue ni écoutée. Point mineur : « aucun emplacement vide » n'est pas tenu à la lettre, une réserve sans photo montre la case « Photo » (l.463-468) à qui peut remplir ; c'est le bouton d'ajout. |
| ACHT1510 | TENUE | `inst/argent_chantier.py`, `inst/entete_chantier.py::frise` et `::client_site`. Tests : les sept `test_acht1510_*` de `inst/tests_argent_chantier.py` (valeurs exactes et cas null), `inst/tests_prochaine_action.py:799`, `:824`, `:922`, `:966`. Écran : `ArgentChantier`, `ClientChantier`, tests verts. | |
| ACHT1511 | TENUE | `inst/carte_chantier.py::position_du_site`, `inst/synthese_chantiers.py::_position`. Tests `inst/tests_synthese_chantiers.py:998` et `:1018`. Écran : `KanbanView.vx192.test.jsx:194-203`, vert. | |
| ACHT1512 | PARTIELLE | Le Given/Then est tenu : `inst/carte_chantier.py::etape_utile` est la seule décision. Tests `inst/tests_carte_chantier.py:404`, `:425`, `:442` ; `inst/tests_prochaine_action.py:386` (`etat_fiche == etat_carte`). | « la carte, la fiche et Aujourd'hui disent la **même phrase** » : (a) `etat_fiche` est servi mais aucun fichier de `frontend/src` ne le lit ; la fiche montre `prochaine_action.libelle`, par exemple « Commander le matériel manquant » quand la carte dit « Acompte reçu, matériel à commander ». (b) `inst/synthese_chantiers.py::_a_regler` ne partage que la phrase de réception ; il dit « N articles manquent. » et `_ligne_argent` « À encaisser : … » avec leurs propres mots. |

## Test rouge à HEAD, hors des onze tâches (ACHT1402)

`front/features/installations/ecrans/AujourdhuiChantiers.test.jsx`, « conflit déjà dit par la ligne du matériel : pas répété, et jamais “rien d'autre” ».
Rouge à chaque passage (3 relances seules : 1 échec, 72 réussites) ; une ligne « Équipe Hamza » de trop est reçue.

Cause : `cbf67a9e07` a retiré « et l'Équipe Hamza est déjà prise lundi » de l'exemple `chantiers_aujourdhui.json`. Le test lit cet exemple, et `AujourdhuiChantiers.jsx::lignesARegler` (`dejaDit`) cherche encore « déjà prise » dans la ligne de manque.
Le serveur donne maintenant au conflit sa propre ligne (`synthese_chantiers.py::_conflits_a_venir`) : le test et la branche `dejaDit` sont restés sur l'ancienne règle.
