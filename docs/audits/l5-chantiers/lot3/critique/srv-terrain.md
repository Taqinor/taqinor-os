# Critique adverse, lot 3, `srv-terrain` (terrain et page du client)

Commit lu : `caa1c4979e`. Méthode : lecture statique du code et du diff contre `origin/main`. **Aucun test, aucune commande Django, aucune base lancés** : les scénarios ci-dessous sont déduits du code, pas rejoués. Le rapport du constructeur (`rapports/srv-terrain.md`) dit lui-même que ses tests avec base ne sont pas lancés.
Les chemins sont relatifs à `backend/django_core/apps/installations/` sauf mention contraire.

## Constats

### 1. BLOQUANT : une réserve retirée reste ouverte partout, y compris chez le client (migration 0145, ACHT1528)
- **Où** : `services.py:2767::reserves_ouvertes`, `services.py:2990::recette_a_reserve_ouverte`, `carte_chantier.py:360`, `serializers.py:453::get_reserves_ouvertes`, `views/intervention.py:79`, `intervention_pdf.py:202::_reserves_payload`.
- **Fait** : `views/commissioning.py:439-443::RetirerReserveView` écrit `retiree_le`, `retiree_par`, `motif_retrait` et ne change pas `statut`. Tous les lecteurs ci-dessus filtrent `statut=OUVERTE`, ou rien du tout pour `_reserves_payload`. Preuve : `grep -rn retiree_le` hors tests et migrations ne sort que `models_field.py`, `selectors_recette.py` et `views/commissioning.py`.
- **Attendu** : `models_field.py:486-493` dit d'une réserve retirée qu'elle « ne compte plus parmi les ouvertes » ; décision du 24/12 (ACHT1528).
- **Scénario A** : le bureau retire une réserve BLOQUANTE saisie par erreur. `raison_reserves_bloquantes` la cite toujours : remise refusée (`services.py:2749`), passage à Réceptionné refusé en C&I (`services.py:5915`). Même effet sur la réception définitive, bloquante ou non (`services.py:2929`).
- **Scénario B** : la réserve est posée sur une intervention dont le compte rendu est public. Le client lit toujours sa description et son statut ouvert, sans mention du retrait, sur `/intervention-rapport/<jeton>` (`selectors.py:2594`, `InterventionRapportPublicPage.jsx:117-126`) et dans le PDF.
- Le rapport du lot le dit « à brancher par leurs lots » : au commit lu, aucun lot ne l'a branché.

### 2. SÉRIEUX : le bureau peut rendre publiques plus de trois photos (ACHT1903)
- **Où** : `photos_client.py::relire`. Aucun contrôle de `MAX`, aucun verrou ; seul `choisir` compte.
- **Attendu** : D-CHL5-4, « trois au plus, sont publiques ».
- **Scénario** : photos A, B, C choisies ; le bureau accepte A et B, retire C. Le technicien choisit D (1 en attente + 2 acceptées = 3, accepté). Le bureau accepte D, puis C. L'écran offre bien « Accepter » sur une photo retirée (`PhotosDuClient.jsx:105`). Résultat : 4 photos acceptées, 4 servies par `nouvelles_du_chantier` et `photo_publique`. Répétable.
- Aucun test de `tests_suivi_client.py` ne passe par ce chemin.

### 3. SÉRIEUX : une confirmation effacée par un changement de date revient seule (ACHT1902)
- **Où** : `confirmation_pose.py::confirmation_date_pose` (lecture par `date_pose`), contrainte unique (installation, date_pose) de 0142.
- **Attendu** : « changer la date efface la confirmation ».
- **Scénario** : le client confirme le 10 ; le bureau déplace au 12, puis revient au 10. La fiche, le planning et la page publique redisent « Le client a confirmé », sans nouvel accord. Admis au rapport (« Limites dites »). À corriger, ou à faire trancher par Reda.

### 4. SÉRIEUX : une pose de plusieurs jours redevient « à confirmer » chaque jour (ACHT1902)
- **Où** : `confirmation_pose.py::date_a_confirmer` + `date_de_pose.py::_choisir`, qui rend la première pose à partir d'aujourd'hui.
- **Scénario** : poses les 10, 11 et 12, client ayant confirmé le 10, étape du chantier non avancée à la main. Le 11, la date retenue est le 11, sans réponse : `a_confirmer`. La carte du planning dit « Client à confirmer » (`PlanificationPage.jsx:1398-1405`), la fiche perd sa coche ; la page publique redemande une confirmation tant que l'équipe n'est ni en route ni sur place.
- Je n'ai trouvé aucun passage automatique à « en cours » à l'arrivée sur site (`grep Installation.Statut.EN_COURS`). Reste **à confirmer** en rejeu.
- **Attendu** : la confirmation porte sur la date de pose annoncée, donc le début ; une pose commencée est `sans_objet` selon l'en-tête du module.

### 5. SÉRIEUX : un technicien d'un autre chantier peut noter (ACHT1906)
- **Où** : `views/intervention.py:661::noter`. Seules gardes : `IsResponsableOrAdmin` et `get_object()`, borné par la portée.
- **Fait** : le rôle Technicien a la portée d'équipe (`roles/permissions_registre.py:1275`, `SCOPE_TEAM`), et `core/scoping.py::peer_user_ids` ouvre les interventions de tous les pairs du même superviseur.
- **Scénario** : Karim et Hamza ont le même superviseur ; Karim poste sur `noter` de l'intervention de Hamza : 201.
- **Attendu** : « l'autre ne note pas ». La règle existe déjà pour les photos (`views/photos_client.py:70`, `membre_de_l_intervention`).
- **Test absent** : le lot ajoute trois tests dans `tests_lien_whatsapp.py`, aucun pour le technicien d'un autre chantier. Les fichiers cités par la tâche (`tests_zfsm2_lien_rapport.py`, `tests_acht79_balai_permissions.py`) ne sont pas modifiés.

### 6. SÉRIEUX : tâches « autre date » en double, jamais fermées (ACHT1902)
- **Où** : `confirmation_pose.py::enregistrer_reponse`. Le rejeu n'est comparé qu'à la DERNIÈRE réponse ; la ligne est écrasée et `tache` remplacée ou vidée.
- **Attendu** : « une seule par date proposée » (en-tête du module et contrat).
- **Scénario A** : le client propose le 15, puis le 16, puis le 15 : trois tâches, dont deux pour le 15. Le débit public permet 10 réponses par minute.
- **Scénario B** : le client propose le 15 puis confirme la date prévue. La tâche « Le client propose une autre date de pose » reste ouverte chez le responsable, qui rappelle pour rien ; la proposition du 15 n'est plus lisible que dans la note de la tâche.

### 7. MINEUR : le numéro d'un client opposé reste servi au technicien hors de Ma journée (ACHT1516)
- **Où** : `serializers.py:338-341::InterventionSerializer`, affiché par `InterventionFieldExecution.jsx:476-486` avec un lien d'appel.
- **Fait** : l'arrêt de Ma journée et « Sur le toit » masquent bien le numéro ; `GET interventions/<id>/` et la liste le servent toujours. L'en-tête de fiche (`entete_chantier.py::client_site`) ne regarde que `can_view_client_pii`.
- L'emplacement de la tâche se limite à `journee_terrain.py` et la fuite existait avant le lot. Mais la phrase de sortie dit « aucun numéro au technicien » : à trancher.

### 8. MINEUR : « jour N sur M » faux quand la date du chantier est restée en arrière (ACHT1518)
- **Où** : `selectors_lot.py:137::jours_de_pose_par_chantier` ajoute `date_pose_prevue` si elle précède la première pose.
- **Scénario A** : premier jour (le 10) annulé, poses réelles les 11 et 12, `date_pose_prevue` restée au 10 : le premier jour réel dit « jour 2 sur 3 ».
- **Scénario B** : l'intervention ANNULÉE du 10, ouverte par sa fiche, dit « jour 1 sur 3 » : `jour_sur_total` ne regarde pas `annulee`.
- Règle antérieure au lot ; le lot l'expose sur la fiche de l'intervention. Aucun test sur ces deux bornes.

### 9. MINEUR : le nom de famille de l'employé reste dans la réponse publique
- **Où** : `public_views.py`, clé `technicien_nom` = `suivi_client.nom_public` (prénom ET nom). La page ne l'affiche plus quand `suivi_client` est servi, mais la réponse JSON le porte. Le reste du suivi ne donne que des prénoms. Déjà présent sur `main`.

## Verdict par tâche

| Tâche | Verdict | Ce qui manque |
|---|---|---|
| 1515 | ok | `null` avec raison écrite, permis par la tâche. Aucune donnée ne porte cette heure : la ligne de la maquette n'apparaîtra jamais sans une saisie à décider. |
| 1516 | partiel | Ma journée ok ; constat 7. |
| 1517 | ok | Panneaux distincts saisis ce jour, sinon `null` ; nettoyage par photo du créneau. |
| 1518 | partiel | Même source partout ; bornes, constat 8. |
| 1519 | ok | Arrivée jamais passée, date d'étape non croissante omise, aucun identifiant. Voir 9. |
| 1520 | ok | Garanties et nouvelles réelles seulement. |
| 1902 | partiel | Constats 3, 4, 6. La fiche et le planning lisent la confirmation côté écran ; le serveur (`pret_a_poser`, `prochaine_action`) l'ignore, « Confirmer la date avec le client » n'existe que dans le texte du contrat `chantier_confirmation_date_pose.json`, dans aucun code. |
| 1903 | partiel | Constat 2. Photo non relue jamais publique : ok. |
| 1906 | partiel | 403 du lien ok ; constat 5 et test manquant. |
| 1907 | ok | Même 404 neutre pour jeton inconnu, expiré, intervention ou chantier annulé ; rien à construire. |
| Migrations 0142 à 0145 | ok | Additives, réversibles, `company` non nul sur les deux modèles neufs, contraintes uniques, aucune valeur par défaut qui réécrit des lignes. Lecteurs de 0145 : constat 1. |

Compte : 6 ok, 5 partiels, 0 non-fait.

## Cherché et non trouvé
Prix ou montant dans la réponse publique ; donnée d'un autre chantier ou d'une autre société ; `company` lue du corps ; texte libre du client ; date proposée passée acceptée ; envoi automatique ; photo lisible avant relecture ; horodatage de confirmation sans fuseau.

## Non couvert
- Aucun test exécuté, aucun écran ouvert, migrations non jouées.
- Affirmations du rapport non revérifiées : `makemigrations --check`, `lint-imports`, gardes, instantané OpenAPI.
- `views/equipe.py` et la cible « équipe » (0144) : lus en partie ; planning et Aujourd'hui non vérifiés avec elle.
- Position GPS dans les métadonnées des photos servies au client : non vérifiée.

## OPTIONNEL
- Le débit public est compté par (adresse, jeton) : il ne freine pas l'essai de jetons différents. Jetons aléatoires longs, risque faible.
- Le jeton d'une photo n'expire pas ; `photo_publique` la sert encore si l'intervention est annulée, alors que la page ne la liste plus.
- `relire` sans verrou peut croiser un `choisir` qui supprime la ligne.
- La limite de 8 nouvelles peut évincer des étapes quand il y a beaucoup de photos.
- `chantier_suivi_client.json` garde un ancien texte (« TOUJOURS null ») contraire au nouveau contrat.
