# Cochage à l'aveugle D : dix tâches jugées sur le code

SHA de tête au début : `2763d62d610bdcbaf510163e4d2ccbe8a602419c`. À la fin : le même.

Lu : le texte de chaque tâche, le code, ses tests. Non lus : les rapports de session, les autres `cochage-aveugle-*.md`, les verdicts.

**Exécuté** : `npx vitest run` sur 9 fichiers (KanbanView.vx192, ConfirmProvider.alternative, SuiviClient, ReceptionChantier, FinDeJournee, PlanificationPage, AujourdhuiChantiers, MaJourneePage, FicheChantier) : 569 tests passés, 0 échec. Les tournures de carte ont été rejouées en `node`.
**Lu seulement** : tous les tests Django cités (ils demandent une base). Aucun rejeu sur un écran réel.

Chemins abrégés : `inst/` = `backend/django_core/apps/installations/`, `front/` = `frontend/src/`.

| Tâche | Verdict |
|---|---|
| ACHT1500 | TENUE |
| ACHT1502 | TENUE |
| ACHT1507 | TENUE |
| ACHT1509 | TENUE |
| ACHT1512 | PARTIELLE (mots affichés ; le serveur est bon) |
| ACHT1516 | TENUE |
| ACHT1517 | TENUE |
| ACHT1519 | TENUE |
| ACHT1527 | TENUE |
| ACHT1904 | PARTIELLE |

## PARTIELLES

### ACHT1904
Phrase non atteinte : « est signalé sur Aujourd'hui **et sur sa carte** ».

- `front/pages/installations/views/KanbanView.jsx::EtatCarte` (l.457-468) : `relance` exige `niveau !== 'a_regler'`. Un chantier en retard, ou à qui il manque du matériel, dont le client est sans nouvelle, ne le dit ni sur sa carte ni sur sa ligne de liste. Aujourd'hui a bien ses deux lignes.
- Le serveur sert pourtant le fait sur la carte : `inst/carte_chantier.py` (l.758-813, `sans_nouvelle_jours`), et `tests_carte_chantier.py` l.816 (`test_retard_et_client_sans_nouvelle_dits_ensemble`) l'exige. Aucun fichier de l'écran ne lit `sans_nouvelle_jours` (grep).
- Le test `KanbanView.vx192.test.jsx` (« la ligne à régler reste seule », cas « retard servi » et « état à régler ») FIGE l'omission : il échouerait si la carte respectait la clause.
- Atteint : le seuil de 7 jours révolus (`inst/synthese_chantiers.py` l.74, 498, 564) et la ligne « Donner des nouvelles » (l.1089-1098). `tests_synthese_chantiers.py` l.1627-1652 le prouve : 8 et 7 jours donnent un signal, 6 non, un chantier clos ou annulé non.
- Pour la tenir : afficher la ligne aussi quand l'état est « à régler », ou faire trancher l'exception et l'écrire dans la tâche.

### ACHT1512
Phrase non atteinte : « la carte, la fiche et Aujourd'hui **disent la même phrase** pour un même chantier ».

- Côté serveur, c'est tenu. Source unique `inst/carte_chantier.py::phrase_du_fait` (l.334) et `etape_utile`, relue par `synthese_chantiers.py::_a_regler` et `etat_de_la_fiche`. `tests_carte_chantier.py` l.427, 454, 498 compare les phrases servies aux trois lecteurs, et `tests_prochaine_action.py` l.386 fixe neuf cas pour la carte et la fiche. Ces tests échoueraient sans le correctif.
- À l'écran, la carte et la fiche passent par `KanbanView.jsx::TOURNURES_DE_CARTE` (l.431 ; `FicheChantier.jsx` l.185 passe `carte`), alors qu'Aujourd'hui affiche `detail` tel quel (`AujourdhuiChantiers.jsx` l.447). Rejoué :
  - Aujourd'hui « Installé depuis 9 jours, réception pas encore faite. » ; carte et fiche « Réception à faire, posé il y a 9 jours » ;
  - Aujourd'hui « 1 article manque pour la pose du 28 déc. » ; carte et fiche « 1 article manque pour le 28 déc. ».
- Le fait et les chiffres sont identiques, et la carte garde la phrase entière au survol. C'est un écart de mots, pas une information fausse. `KanbanView.vx192.test.jsx` l.516 fige la tournure courte.
- Les deux exemples du « Then » sont atteints : « Acompte reçu, matériel à commander », et un Réceptionné avec un solde dû ne dit plus « tout va bien ».
- Si la forme abrégée de la carte est un choix assumé, la tâche est TENUE : il faut alors l'écrire dans la clause.
- Choix documenté, non compté contre : une ligne d'Aujourd'hui dit SON fait, la carte dit le plus urgent (test l.481).

## TENUES

### ACHT1500
- Code : `inst/regles_etape.py::_sauter` et `changer_ou_sauter` font passer chaque étape par `services.changer_statut_chantier`, dans une seule transaction, avec la trace `passe_outre.tracer`. Le 409 des autres profils est inchangé (`services.py::raison_machine_etats`). Écran : `InstallationsPage.jsx` l.409, 813, 839.
- Tests : `tests_acht_machine_etats.py` l.849 (dates, sortie de stock, jalons, une ligne de journal ; 409 sans le correctif), l.841 (profil sans la marque : refusé, rien d'écrit). `KanbanView.vx192.test.jsx` l.329-366, exécuté.
- Remarque : un recul de plusieurs étapes passe aussi, alors que le texte met « le saut en arrière » hors périmètre.

### ACHT1502
- Code : `apps/crm/selectors.py::suivi_du_lead` (l.295, filtré par société), lu par `inst/entete_chantier.py::client_site` (l.370-383) et `inst/suivi_client.py::_conseiller`.
- Tests : `tests_suivi_client.py` l.407, lead réel, sans puis avec téléphone, page personnelle et publique. Le test l.184 est simulé : seul, il ne prouverait que le branchement.
- Réserves : « servent » est atteint, mais la fiche n'AFFICHE pas `suivi_par_telephone` (aucun fichier de l'écran ne le lit). `CustomUser.phone_number` ne distingue pas un numéro professionnel d'un numéro personnel.

### ACHT1507
- Code : `inst/selectors_recette.py::reception_du_chantier` appelle les mêmes fonctions de date et d'équipe que `entete_chantier.py::equipe_pose` (l.341-360). Écran : `ReceptionChantier.jsx` l.208-213, « à renseigner » sans donnée.
- Tests : `tests_argent_chantier.py` l.401 (date de l'intervention et non la date prévue ; jamais l'identifiant), l.421 ; `ReceptionChantier.test.jsx` l.728 et 782, exécutés.
- Remarque : aucun test ne compare directement la Réception à la fiche ; l'égalité tient par la source commune.

### ACHT1509
- Code : `inst/selectors_recette.py::ligne_reserve`, `_piece`, `_memo` ; `ReceptionChantier.jsx` l.487-500 (photo, transcription, lecteur audio).
- Tests : `tests_argent_chantier.py::test_acht1509_photo_et_memo_d_une_reserve` (adresse, nom et transcription exacts) ; `ReceptionChantier.test.jsx` l.728-780, exécuté : la photo et l'audio sont rendus, une réserve sans pièce n'en montre aucune.
- Remarque : sans photo, un bouton « Ajouter une photo » paraît pour qui peut la remplir. C'est un geste, pas un cadre vide.

### ACHT1516
- Code : `inst/journee_terrain.py::contact_site`, `telephone_servi_au_terrain`, `masquer_contact_refuse` ; règle lue par `apps/crm/portee_selectors.py::peut_contacter`. Appliquée aussi à la fiche (`entete_chantier.py` l.375, `serializers.py` l.780) et au compte rendu imprimé.
- Tests : `tests_journee_terrain.py` l.129 (le numéro est absent de tout l'arrêt servi, pas seulement d'une clé), l.137 (liste et détail des interventions, en-tête, fiche, impression ; le bureau garde le numéro).
- Non vérifié : un numéro écrit à la main dans une note ou une adresse.

### ACHT1517
- Code : `inst/journee_terrain.py::_series` (l.72) et l.238-241 ; `FinDeJournee.jsx` l.523 et 551.
- Tests : `tests_journee_terrain.py` l.302 (vaut 2 : doublon, onduleur, série sans produit et série d'un autre jour écartés), l.325 (photo de CE chantier seulement) ; `FinDeJournee.test.jsx` l.513-562, exécuté.
- Remarque : « ce jour » veut dire « cet arrêt » ; la date de saisie du numéro n'est pas lue.

### ACHT1519
- Code : `inst/suivi_client.py` (`_etapes`, `arrivee_a_venir`, `nom_public`), racine publique de `inst/public_views.py` (l.118-130) ; `SuiviClient.jsx::ligneFenetre`, `datePassee`.
- Tests : `tests_suivi_client.py`, `test_jamais_une_arrivee_prevue_dans_le_passe`, `test_chronologie_des_etapes_croissante_ou_date_omise`, `test_technicien_nomme_au_client_jamais_un_compte` (quatre formes de compte, absentes de tout le corps de la réponse). `SuiviClient.test.jsx` exécuté.

### ACHT1527
- Code : `inst/planning_semaine.py`, charge l.695-713, `_conflits_de_personnes`, `_nommer_les_remedes`, `LEGENDE` l.43.
- Tests : `tests_planning_semaine.py` l.297 (2 jours, personne nommée, identifiant absent), l.335 ; `PlanificationPage.test.jsx` l.263, exécuté.
- Repli contrôlé : `PlanificationPage.jsx` l.1584 retombe sur `technicien_nom`, qui peut être un identifiant, si `nom_personne` est vide. Le serveur ne le laisse pas vide pour une personne de la société (libellé neutre dans `nom_client.py` l.19) : inatteignable aujourd'hui.
- Remarque : sans prénom ni nom, `nom_personne` rend l'adresse courriel.

## Textes de tâche qui contredisent la règle « un chiffre sans donnée dit "à renseigner" »

- **ACHT1517**, la vraie contradiction : « sans donnée, `null` et la ligne est omise » et « omet ce qui manque ». L'écran suit la règle de la campagne : le nombre de panneaux dit « à renseigner ». Seule la ligne « Chantier nettoyé » est omise, quand la clé n'est pas servie. Corriger le texte, pas le code.
- **ACHT1502** : « sans téléphone, la clé vaut `null` ». C'est la clé servie ; l'écran montre le téléphone de la société.
- **ACHT1509** : « le serveur sert `null` ». C'est la clé servie ; aucun `null` à l'écran.
- ACHT1507 dit déjà « à renseigner » : conforme.

## Facultatif (hors verdicts)

- ACHT1509 : les tests sont dans `tests_argent_chantier.py`, pas dans le fichier annoncé par la tâche.
- ACHT1904 : les visites sont lues par `django_apps.get_model('visites', 'VisiteTerrain')`, sans passer par un sélecteur de l'autre application.
