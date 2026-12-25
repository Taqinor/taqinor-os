# Contre-vérification des correctifs « srv-syntheses »

Vérificateur neuf, lecture seule. Demande posée à la tête `3d90cf6e44`. Pendant la lecture, la branche a avancé à `5a43a8648e` et une fusion menée par un autre processus est en cours (`MERGE_HEAD caca9d1019`, conflits dans `AujourdhuiChantiers.jsx`, `MaterielChantiers.jsx`, `MaterielChantiers.test.jsx`, `InstallationsPage.jsx`, `63-tous-les-chantiers.css`). Je n'y ai pas touché. **Les numéros de ligne sont ceux de `5a43a8648e`** (`git show 5a43a8648e:<fichier>`).

`T/` = `backend/django_core/apps/installations/`.

Preuve : code lu, garde python exécutée, module météo exécuté sans base. **Aucun test Django n'a été lancé** (base de test interdite) : les tests cités sont lus, pas exécutés.

| Point | Verdict |
|---|---|
| 1. ACHT1900, équipe absente | NON TENU en entier (partiel) : lecteurs annoncés tenus, deux lecteurs oubliés |
| 2. S6, retrait marqué | TENU |
| 3. S1, météo réservée au bureau | NON TENU sur Ma journée (exposition antérieure au lot) ; TENU ailleurs |
| 4. S2, balayage météo | TENU |
| 5. S3, « Aucune équipe ne sort demain » | TENU sur le cas demandé |
| 6. S4, même phrase | TENU, avec une divergence nouvelle carte / fiche |
| 7. S5, poses datées | TENU |
| 7. S7, « Donner des nouvelles » | **NON TENU à l'écran** (serveur seul) |
| 8. FICHIER_MUR | TENU |
| 9. Tests | Comportementaux, trois réserves |

## 1. ACHT1900 : tous les lecteurs d'indisponibilité

Source commune : `T/indisponibilites.py:9` `indisponibilites_actives` (écarte les lignes retirées) et `:23` `absences_des_personnes` (absence de la personne OU de l'équipe dont elle est membre, bornée à la société).

| Lecteur | Absence d'équipe | Absence d'une personne |
|---|---|---|
| `T/selectors.py:1333` `ressource_indisponible` (l.1368) | oui | oui |
| `T/planification_lot.py:42` `contexte_planification`, donc `suggerer_creneau` et `suggerer_creneaux_lot` | oui | oui |
| `T/planning_semaine.py:425` `_remede` (passe par `suggerer_creneau`) | oui | oui |
| `backend/django_core/apps/visites/assistant.py:469` | oui | oui |
| `T/planning_semaine.py:76` `lire_indisponibilites` (lignes d'équipe) | oui | oui, dite sans hachurer l'équipe |
| `T/synthese_chantiers.py:599` `_absences_des_equipes` et `:432` `_causes_des_retards` | oui | oui |
| `T/selectors.py:1565` `_camionnette_indispo_jours` | sans objet (véhicules) | sans objet |
| **`T/selectors.py:966` `nivellement_charge`** | **NON** | **NON** |
| **Ligne « technicien seul », Planning (`planning_semaine.py:618`) et Aujourd'hui (`synthese_chantiers.py:578`)** | **NON** | **NON** |

- **Oubli A, `nivellement_charge` (FG301).** La boucle des destinataires (l.1103, `for dest_id, m in marge.items()`) ne regarde que la marge de charge. Le bloc « Nivellement proposé » (`frontend/src/pages/installations/PlanificationPage.jsx:708`, onglet Charge l.1886) peut donc proposer de donner une pose à une personne absente, ou dont l'équipe est déclarée absente. Le trou est antérieur au lot et la première critique ne le citait pas, mais il contredit « n'est plus proposée pour une pose ».
- **Oubli B, technicien sans équipe.** La ligne a `equipe_id` nul : `pleins.get(None, {})` est vide au Planning, et `_equipes_sorties` ne passe jamais cette ligne à « indisponible ». Son absence n'est pas dite. Le moteur de proposition, lui, la respecte.

## 2. S6 : le retrait marque la ligne. TENU

- `T/views/equipe.py:249` : `lignes.update(retiree_le=timezone.now(), retiree_par=request.user)`.
- Le grep de `.delete()` sur l'application ne donne aucun appel sur `IndisponibiliteRessource`.
- Les lecteurs du point 1 passent par `indisponibilites_actives()`. Seule exception : `T/services.py:7754` `sync_indisponibilite_maintenance`, qui lit `.objects` pour ses propres lignes de camionnette, que la route de retrait n'atteint pas. Sans effet aujourd'hui.
- Test : `tests_fg302_indispo.py:407`, la ligne reste en base avec son auteur et n'est plus lue.

## 3. S1 : météo à risque, par profil. NON TENU sur Ma journée

Règle, D-CHL5-2 (`DECISIONS-2312.md:25`) : « bureau seulement, rien au client ».

- **Aujourd'hui : tenu.** `T/synthese_chantiers.py:584` ; test `tests_synthese_chantiers.py:795` (Technicien : `[]`).
- **Planning : tenu.** `T/planning_semaine.py:195` et `:202` ; test `tests_planning_semaine.py:441` (Technicien : `None` alors qu'un risque est en cache).
- **Fiche, pages publiques : tenu.** Aucune clé météo dans la fiche, `suivi_client.py` ni `public_views.py` (grep).
- **Ma journée : non tenu.**
  - `T/serializers.py:373` sert `meteo_risque` à tout profil ; `frontend/src/pages/interventions/MaJourneePage.jsx:996` affiche « Météo à risque ».
  - `MaJourneePage.jsx:931` `MeteoTerrainCard` lit `T/views_meteo.py:98` (`IsAnyRole`), dont le texte l.79 est « Pluie prévue aujourd'hui (… mm) — pose à replanifier ? ».
  - Les deux existent déjà sur `origin/main` : ce n'est pas une régression. Aucun test ne vérifie Ma journée pour ce profil. **À trancher** : la décision vaut-elle pour cet écran, ou l'exception est-elle voulue pour la sécurité du poseur ?

## 4. S2 : appelant planifié. TENU

- `erp_agentique/celery.py:422` : tâche quotidienne à 06:30. `T/tasks.py:285` `_alimenter_previsions`, appelée l.337, fenêtre de 8 jours (aujourd'hui + 7), sites de pose ET de travail électrique (`_sites_exposes`, l.260).
- **Service muet, exécuté** (cache en mémoire, `requests.get` qui lève) : `panne -> 0`, `risques -> ([], 0)`. Rien n'est mis en cache, aucun risque n'est inventé, le balayage ne lève pas.

## 5. S3 : « Aucune équipe ne sort demain ». TENU sur le cas demandé

- `T/materiel_chantiers.py:178` `_portee_a_charger` élargit aux interventions du compte (`scoper_interventions`).
- Tests sur CE cas : `tests_materiel_chantiers.py:363` (responsable `chef-1513`, intervention affectée à `tech-1513`, rôle Technicien réel) et `:387` (il ne lit pas la sortie d'un autre).
- **Jumeau non couvert, lu dans le code et non exécuté.** Depuis G1, le Planning montre aussi ses poses au simple MEMBRE de l'équipe (`planning_semaine.py:250` `_miennes`, test `tests_planning_semaine.py:532`). `_portee_a_charger` ne connaît que `technicien` et `created_by`. Un équipier qui n'est pas `Intervention.technicien` voit donc sa pose au Planning et « Aucune équipe ne sort demain. » dans Matériel (`MaterielChantiers.jsx:367`).

## 6. S4, ACHT1512 : une seule fonction. TENU

- `T/carte_chantier.py:286` `etape_utile`, appelée par la carte (`etat_et_action`) et par la fiche (`T/prochaine_action.py:133`), sur les mêmes `faits_des_chantiers`.
- Réceptionné, facturé, impayé : « Solde à encaisser », niveau `a_surveiller`. Tests `tests_carte_chantier.py::test_receptionne_facture_impaye_dit_solde_a_encaisser` et `tests_prochaine_action.py::test_parite_carte_fiche_neuf_cas` (deux routes réelles).
- **Divergence nouvelle à `5a43a8648e` (ACHT1902).** Pose datée que le client n'a pas confirmée : la fiche dit « Confirmer la pose avec <client> » (`prochaine_action.py:101-124`), la carte dit « Pose prévue le … » au niveau `tout_va_bien`. Le test de parité inscrit cet écart comme attendu. La décision partagée ne connaît pas la confirmation : la liste dit « tout va bien » là où la fiche demande un geste.

## 7. S5 et S7

- **S5 : TENU.** `T/synthese_chantiers.py:523-524` lit `_dates_sans_intervention`, la même lecture que le Planning. Test `tests_synthese_chantiers.py:817`.
- **S7, serveur : tenu.** `noter_nouvelle_donnee` (`synthese_chantiers.py:421`), bureau seulement, autre société 404. Test `tests_synthese_chantiers.py:838`.
- **S7, écran : NON TENU, bloquant.** `git grep noterNouvelleDonnee 5a43a8648e -- frontend/src` ne rend qu'une ligne, la définition (`frontend/src/api/installationsApi.js:903`). Même résultat à `3d90cf6e44`, à `caca9d1019`, dans l'arbre en cours de fusion et sur les 40 branches les plus récentes.
  - `AujourdhuiChantiers.jsx:124-133` `GesteNouvelles` n'appelle que `getLienWhatsappChantier`.
  - Effet : l'utilisateur envoie son message, la ligne « sans nouvelle » reste, alors que l'écran promet « Une ligne disparaît dès qu'elle est réglée » (l.190).
  - Le constructeur le dit lui-même (`rapports/srv-syntheses.md:50`) : la correction est à finir côté écran, puis à tester depuis l'écran.

## 8. Garde de forme. TENU

`python scripts/check_forme_code.py --base origin/main` :

- À `3d90cf6e44` : plus de FICHIER_MUR, mais sortie 1 pour une autre raison, « ÉCHEC — 1 constat(s) C20 - [FACADE] …/views/intervention_liens.py::MESSAGE_INTERVENTION_AU_BUREAU : nouvelle façade ».
- À `5a43a8648` : « check_forme_code : OK — forme du code conforme (C20). » (433 fichiers, 2 symboles déplacés).

## 9. Les tests ajoutés

Comportementaux, pas tautologiques. Exemples :

- `tests_fg302_indispo.py:311` : le membre est proposé avant l'absence (`assertIn(self.membre.id, …)`), puis plus après (`assertEqual({t for t, _j in self._proposes()}, {self.libre.id})`).
- `test_acht1901_un_raccordement_a_j5_a_sa_prevision_en_cache` : lance le vrai balayage avec un faux client HTTP, puis relit le cache.

Réserves :

1. Le test du remède (`tests_planning_semaine.py:297`) simule `suggerer_creneau` : « le remède évite une équipe absente » n'est prouvé qu'indirectement.
2. Le test de panne réseau vérifie `sites_prevus == 0`, pas que le cache et l'écran restent vides.
3. Aucun test ne part de l'écran pour S7. C'est ce qui a laissé passer le manque.

## Non couvert

- Tests Django et vitest non lancés, CI non consultée, aucun écran ouvert dans un navigateur.
- Lignes arrivées avec `5a43a8648e` (conflits par personne, MAT-1, MAT-6) lues en diff seulement.
- Fusion en cours : seule l'absence d'appel S7 y a été cherchée.

## OPTIONNEL

- `skipUnless(RETRAIT_MARQUE…)` (`tests_fg302_indispo.py:72, 252, 407`) est toujours vrai depuis 0146 : il cacherait le test sans bruit si le champ disparaissait.
- Aujourd'hui ne distingue pas « pas de prévision » de « pas de risque » ; une prévision réelle reste lisible jusqu'à 4 jours (`T/weather.py:38`) sans que son âge soit dit.
- La clé `equipe` d'`IndisponibiliteRessource` est en CASCADE : supprimer une équipe effacerait ses absences.
