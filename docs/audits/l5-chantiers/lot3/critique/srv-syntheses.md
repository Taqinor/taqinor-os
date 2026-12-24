# Critique adverse du lot 3, surface srv-syntheses

Commit lu : `caa1c4979e`. Lecture seule. Aucun test Django lancé (interdit par le brief) : un défaut de test est établi en lisant le test face au code. Exécuté par moi : un script sans base (`django.setup`, `cible_equipe()`, SQL de `ressource_indisponible`, conversion de fuseau).
Chemins relatifs à `backend/django_core/apps/installations/` sauf mention.

## Verdict par tâche

| Tâche | Verdict | Ce qui manque |
|---|---|---|
| ACHT1511 position du site | ok | nombres ou `null` les deux, clôturé exclu |
| ACHT1512 phrase d'état | partiel | S4 (carte et fiche divergent), B2 (réserve retirée comptée) |
| ACHT1513 `sorties_du_jour` | partiel | S3 (technicien affecté hors portée), S5 (Aujourd'hui n'utilise pas la lecture) |
| ACHT1527 charge, conflit, légende | ok pour les chiffres et les noms | remède faux si une équipe est absente (B1) |
| ACHT1900 indisponibilité d'équipe | partiel, avec régression | B1, S6 |
| ACHT1901 météo | partiel | S1, S2, M1 |
| ACHT1904 client sans nouvelle | partiel | S7, M2 |

## Bloquants

### B1. Une équipe déclarée absente est encore proposée pour poser ; deux tests du dépôt contredisent le code
- Code : `views/equipe.py:200-212` (`indisponibilites`). Depuis la migration 0144, `planning_semaine.cible_equipe()` rend `True` : la saisie écrit UNE ligne `equipe=X`, `technicien=NULL`.
- Les deux lecteurs qui empêchent de proposer un absent ne lisent que `technicien_id` : `selectors.py:1333` `ressource_indisponible` et `planification_lot.py:42` `contexte_planification`.
- Preuve exécutée : `cible_equipe True`, puis le SQL de `ressource_indisponible` : `WHERE company_id = 1 AND technicien_id = 42 AND date_debut <= ... AND date_fin >= ...`. Aucune condition sur `equipe_id`.
- Scénario : le responsable saisit « Équipe Karim, au garage, du 21 au 23 ». Le Planning hachure l'équipe, mais « suggérer un créneau », le remède d'un conflit (`_remede` → `suggerer_creneau`), la replanification en lot et l'assistant des visites (`apps/visites/assistant.py:469`) proposent un poseur de cette équipe le 21.
- C'est une régression du pli : avant 0144, la même saisie écrivait une absence par membre, que ces lecteurs respectaient.
- Tests (`tests_fg302_indispo.py`, classe `TestIndisponibiliteEquipeRoutes`), écrits pour l'ancienne forme, attendus rouges en CI :
  - `test_un_geste_pose_l_absence_de_chaque_membre_sans_doublon` attend 2 `ids`, `technicien_id` des membres et `ressource_indisponible(...)` vrai. Le code rend 1 id, `technicien_id` nul, faux.
  - `test_refus_nommes` attend 400 pour une équipe sans membre. La branche `if cible_equipe()` passe avant ce refus : 201.
- À faire : ajouter la cible équipe aux deux lecteurs, puis aligner les tests sans retirer l'assertion `ressource_indisponible`.

### B2. Une réserve retirée reste comptée ouverte, et peut bloquer la remise au client
- `views/commissioning.py:439-443` marque `retiree_le` et laisse `statut='ouverte'`. `models_field.py:486-488` promet : « elle ne compte plus parmi les ouvertes ».
- `grep retiree_le` sur `apps/` : aucun lecteur ne l'écarte. Comptent encore une réserve retirée : `carte_chantier.py:361` (`_faits_de_la_page`, ma surface), `services.py:2767` `reserves_ouvertes`, `services.py:2994`, `serializers.py:461`, `views/intervention.py:79`.
- Scénario 1 : réserve saisie par erreur puis retirée sur un chantier Réceptionné. La carte dit toujours « 1 réserve ouverte », jamais « chantier à clôturer ».
- Scénario 2 : la réserve retirée était bloquante. `raison_reserves_bloquantes` la cite encore et `_gate_check_pack` refuse la remise. Elle n'est plus ouverte pour l'utilisateur, mais elle bloque.
- Tâche : ACHT1528 / D-CHL5-29. Le rapport srv-terrain l.21 laisse ce branchement « aux lots » ; aucun ne l'a fait.

## Sérieux

### S1. La météo « bureau seul » est servie au Technicien
- `synthese_chantiers.py::aujourdhui` rend `meteo_a_risque` sans regarder le profil ; `planning_semaine.py:459` rend `meteo` à tous. Les deux routes n'ont que `LectureDuModule` (`views/chantier_synthese.py`, `views/chantier_fiche.py:80-91`).
- `frontend/src/features/installations/module.config.jsx:119,127` ouvre Planification et Aujourd'hui au rôle `normal` avec `installation_voir`, et `PlanificationPage.jsx:1464` affiche « Météo sur les sites ».
- Décision D-CHL5-2 : « bureau seulement, rien au client ». Côté client c'est tenu (aucune occurrence de météo dans `public_views.py`, `suivi_client.py`, `confirmation_pose.py`, `views/photos_client.py`).
- La météo de « Ma journée » (`views_meteo.py`) existait avant et n'est pas ce défaut.

### S2. Le risque météo n'est presque jamais alimenté
- `weather.memoriser_previsions` n'a aucun appelant. Le cache ne se remplit que par `tasks.py::meteo_planning_j3` : type POSE et J+3 exact, et par « Ma journée ».
- Scénario : pluie annoncée demain sur un raccordement électrique. Jamais lu, donc rien. Un travail à J+5 : rien. Une pose datée sans intervention : rien.
- L'exemple du constat (« l'électricité du Riad Fassi est à revoir ») ne peut pas se produire par le balayage. Les tests passent parce qu'ils écrivent eux-mêmes le cache.

### S3. « Aucune équipe ne sort demain » reste possible pour un technicien affecté
- Au commit rejoué `8b5af2567`, `_a_charger` ne lisait que les listes de chargement préparées. Ce cas-là est corrigé par `sorties_du_jour`. Une pose datée de demain n'est pas écartée par son statut (`interventions_actives` : seulement `annulee=False`).
- Reste la portée. `sorties_du_jour` filtre sur les chantiers de `get_queryset()`, soit `technicien_responsable` ou `created_by` (`selectors.py:3653`). « Ma journée » filtre sur `Intervention.technicien` (`journee_terrain.py:194` `demain`). `materiel` n'est pas dans `_LECTURES_D_UNE_FICHE` ni dans `_GESTES_DU_TECHNICIEN_AFFECTE` (`views/installation.py:103-108`).
- Scénario : intervention de pose demain affectée à Omar, chantier dont le responsable est Karim. Ma journée : « Demain, Usine, jour 3 ». Matériel : « Aucune équipe ne sort demain. »
- Le test `test_acht1513_technicien_lit_la_sortie_de_demain` pose `technicien_responsable = tech` : il ne voit pas ce cas. À confirmer sur le banc : qui est le responsable d'Usine Atlas Plast.

### S4. La carte et la fiche ne disent pas la même chose
`carte_chantier.py:279` `etape_utile` et `prochaine_action.py::_prochaine` restent deux règles (le rapport du lot le dit). Fini quand : « la carte, la fiche et Aujourd'hui disent la même phrase ».
- Dossier 82-21 manquant, acompte reçu. Fiche : faire avancer le dossier réseau. Carte : « Acompte reçu, date de pose à fixer ».
- Articles manquants sans acompte. Fiche : demander l'acompte. Carte : articles manquants.
- Réceptionné, solde facturé mais impayé. `chantiers_a_facturer` ne liste que ce qui n'est pas facturé : la carte dit « Réceptionné, chantier à clôturer » en `tout_va_bien`, alors qu'il reste à encaisser. C'est le constat d'origine de la tâche (« un Réceptionné avec un solde dû ne dit pas tout va bien »). Le test remplace `chantiers_a_facturer` par un faux et ne couvre pas ce cas.

### S5. Aujourd'hui oublie les poses datées sans intervention
`synthese_chantiers.py::_meteo_a_risque` et `::_sept_jours` ne reçoivent que des interventions ; le Planning et Matériel ajoutent `datees`. Une pose datée jeudi sans intervention est au Planning et dans Matériel, absente des 7 jours et de la météo d'Aujourd'hui.

### S6. Le retrait d'une indisponibilité efface la ligne en base
`views/equipe.py:233` `lignes.delete()` : ni qui, ni quand, ni pourquoi. Règle du brief : « rien n'est supprimé en base (retrait marqué) ». Le filtre `Q(technicien__in=membres)` permet aussi d'effacer l'absence personnelle d'un membre.

### S7. « Donner des nouvelles » ne fait pas disparaître la ligne
- Aujourd'hui : `GesteNouvelles` (`AujourdhuiChantiers.jsx:114`) appelle `lien-whatsapp`, une lecture qui n'écrit rien (`views/assistant.py:179`, `whatsapp_client.py:13`). Fiche : un simple lien `wa.me` (`FicheChantier.jsx:39-49`).
- `dernieres_nouvelles` ne compte, comme message, que le CRM et l'avis de livraison. L'écran promet : « Une ligne disparaît dès qu'elle est réglée » (`AujourdhuiChantiers.jsx:175`).
- Scénario : le bureau écrit au client aujourd'hui, la ligne « sans nouvelle depuis 9 jours » reste, puis 10. D-CHL5-5 compte un « message au client ». Un chantier sans lead ne peut jamais enregistrer cette nouvelle.

## Mineurs
- **M1.** `planning_semaine.py:158` `meteo_des_travaux` ne filtre ni les jours passés ni les interventions terminées. Prévision gardée 4 jours : le jeudi, le Planning dit encore « pose à revoir » pour une pose finie lundi.
- **M2.** Frontière : `synthese_chantiers.py:260-261` lit `crm.LeadActivity` et `visites.VisiteTerrain` par `apps.get_model`. import-linter ne voit que les imports statiques, il l'accepte. C'est un contournement réel, car la tâche demande une lecture par `apps/crm/selectors.py`. Pas une fuite : les deux requêtes filtrent `company`.

## Pistes de la mission vérifiées
- **Heure 08:12 / 09:12 : faux côté serveur.** Le Maroc est à GMT+0 depuis le 20/09/2026. 08:12Z donne `2026-12-24 08:12+00:00` avec `tzdata==2026.6` (exécuté). Aujourd'hui convertit (`_sur_le_terrain`, `localtime`), déjà au commit rejoué. La mauvaise heure est 09:12, sur Sur le toit : `frontend/src/features/installations/InterventionFieldExecution.jsx:937` `heureDe` utilise le fuseau du navigateur au lieu de `heureMaroc` (`lib/dateLocale.js`). Défaut mineur du front, hors de ma surface.
- **Routes d'indisponibilité** : ok. Société filtrée et posée par le serveur, autre société 404 (équipe et retrait), Technicien 403 en écriture, dates inversées 400.
- **« Sans nouvelle »** : ok pour la société (toutes les requêtes filtrent `company`), le fuseau et le plancher ; `date_realisee`, `arrivee_site_le` et `notifie_transit_le` sont bien des dates-heures.
- **Montants** : ok. `a_encaisser` exige `ventes_voir`, le montant `voit_montants_vente` ; les phrases des cartes n'ont aucun montant.
- **Vent** : ok, strictement supérieur à 40 (rafales). Lecture du cache sans réseau.
- **Confirmation par le client au Planning** : faux défaut. Le serveur sert `a_confirmer_par_client: None` et `confirmee`, mais l'écran lit `confirmations-date-pose/` à part (`PlanificationPage.jsx:1349-1401`).
- **Tests gelés** : `test_gel_l5_chantiers.py` et `test_regime.py` absents du diff contre `origin/main`.
- **Tests affaiblis** : aucun trouvé dans les six fichiers de ma surface ; `indisponibilites` passe de `null` à `[]` comme le contrat.
- **Requêtes** : `dernieres_nouvelles` et `lire_indisponibilites` sont en lot. Une requête par équipe dans `_equipes_sorties` pour un profil borné (`e.membres.filter(...).exists()`) (présente aussi sur `origin/main`, l.257 : déjà-présent, pas introduite par le lot). Le test de constance ne mesure que `dernieres_nouvelles`, pas la route.

## OPTIONNEL
- `planning_semaine.py:140` : `au` = 31/12/9999 est accepté, puis `jusquau + 1 jour` lève `OverflowError` (vérifié en Python sur la date seule) : le Planning et Aujourd'hui de la société tomberaient en 500. Borner `au`.
- GET `indisponibilites` : fenêtre sans maximum.
- « Pluie annoncée » commence à 5 mm : 3 mm annoncés ne signalent rien. Seuil à faire confirmer par Reda.
- `_remede` relance `suggerer_creneau` par conflit : requêtes proportionnelles aux conflits.
- `peut_saisir_indisponibilite` ne teste pas le code d'écriture du module : drapeau vrai et POST 403 possibles pour un rôle fin. À confirmer.

## Pas couvert
Aucun test joué, ni import-linter, ni banc. Non lus en détail : contrats `chantiers_*.json` clé par clé, `compute_chantier_readiness` (requêtes par chantier), chantier sans devis (« Acompte attendu »), écrans hors des extraits cités.
