# Rapport du lot 2, serveur (branche `l5-crm-fiche/lot-2-serveur`)

État au 01/01/2027. Parti de `main` 3586b18780. Aucune PR, aucune migration, rien écrit dans `frontend/`.

## L5F-068 : livrée, après accord de l'orchestrateur

La condition 3 a été tranchée ainsi : 068 n'ajoute aucune fermeture d'étape ; les effets d'aujourd'hui restent tels quels.

`POST leads/<id>/log-interaction/` accepte en plus, facultatifs : `stage`, `parc_raison`, `relance_date`. Tout est dans une seule
transaction : un refus n'écrit rien, pas même l'échange.

| Condition du suivi | Ce qui est fait | Tests (`tests_mry10_journal_rappel.py`, `InteractionEtapeEtRelanceTests`) |
|---|---|---|
| 1. Même chemin que la fiche | `LeadSerializer` puis `perform_update`. Froid sans raison valable : 400 sous `parc_raison` (la fiche répond 409). Recul, fiche perdue, sortie de « Signé » bloquée : 409, comme la fiche. « Perdu » : 400 qui renvoie au geste « Perdu » de la fiche | `test_etape_par_le_chemin_de_la_fiche_plan_et_historique`, `test_froid_*`, `test_perdu_n_est_pas_une_etape`, `test_recul_et_lead_perdu_refuses_comme_la_fiche`, `test_fiche_signee_garde_ses_protections` |
| 2. Relance | Une étape ouverte : 400 sous `relance_date`, vers « Reporter », même pour vider la date. Sans étape ouverte : libre | `test_relance_refusee_quand_une_etape_est_ouverte`, `test_relance_libre_sans_suivi_actif` |
| 3. Rien ne change sans ces champs | Le tableau ci-dessous est figé par un test. Il est vert aussi sur l'ancien code de la vue | `test_effets_du_resultat_inchanges_et_068_n_en_ajoute_aucun`, `test_sans_les_deux_champs_aucun_effet_nouveau` |

Effets actuels de `log-interaction`, mesurés avant 068 sur un lead Contacté avec deux étapes ouvertes. Ils viennent des
récepteurs de `receivers.py` et du moteur du suivi, que je n'ai pas touchés :

| Résultat envoyé | Appel | E-mail ou WhatsApp |
|---|---|---|
| aucun, `non_joint`, `rappel` sans date | plan inchangé | plan inchangé |
| `joint`, `interesse` | deux étapes annulées, `infos_devis` posée | deux étapes annulées, `appel_apres_reponse` posée |
| `refuse` | deux étapes annulées, `decider_suite` posée | pareil |
| `visite_acceptee` | deux étapes annulées, `planifier` posée | pareil |

À savoir :
- Sans plan ouvert, `joint` pose lui-même une étape ; une `relance_date` du même envoi la déplace alors, comme la fiche.
- Seule différence sans les deux champs : un corps qui contient `perdu: true` était ignoré en silence, il est maintenant refusé.
  Aucun appelant de `frontend/src` ne l'envoie.

## Reste ouvert

- **L5F-069 : il lui faut l'appel de l'écran.** La garde « aucune route servie sans appelant » est rouge tant que `frontend/src`
  n'appelle pas `POST leads/<id>/discussion-ouverte/` avec `{modele: <id>}`. La session écran l'ajoute dans sa refusion.
- **L5F-071 reste ouverte**, comme convenu. Écarts trouvés par le test, plus bas.

## Empreintes bougées, avec l'accord de l'orchestrateur

Une par une, jamais par `UPDATE_GOLDEN`. Aucune capture HTTP n'a changé.

| Tâche | Gel | Symboles |
|---|---|---|
| L5F-295 | `services_split_ast.json` | `desaccepter_devis_du_lead` |
| L5F-033 | `ast__serializers.py.json` | `SiteProfileSerializer`, `AppointmentSerializer`, `PointContactSerializer`, `SavedViewSerializer` |
| L5F-033 | `serialiseur__SiteProfileSerializer.json`, `serialiseur__AppointmentSerializer.json`, `serialiseur__PointContactSerializer.json` | **trois fichiers absents de ma demande** : la classe du champ `client` ou `lead` devient `CompanyScopedPrimaryKeyRelatedField` |
| L5F-046 | `ast__views.py.json` | `_annoter_prochaine_touche` retirée, `get_queryset` |
| L5F-058 | `ast__views.py.json` | `_chantier_map`, `export_xlsx` |
| L5F-070 | `ast__views.py.json` | `epingler`, `desepingler` |
| L5F-073 | `ast__views.py.json` | `bulk` (description seule) |
| L5F-068 | `ast__views.py.json` | `log_interaction` |
| L5F-069 | `routes__LeadViewSet.json`, `permissions__LeadViewSet.json`, `_URL_A_PLAT` | lignes de `discussion_ouverte` ajoutées, 358 routes deviennent 360 ; aucune ligne existante ne bouge |

## L5F-295 : chaque transition, avant et après

Cas : V1 acceptée, révisée en V2, V2 signée, puis le lead sort de « Signé ».

| Devis | Avant | Maintenant |
|---|---|---|
| V2 | `accepte` → `envoye` | pareil |
| V1, remplacée par V2 | restait `accepte`, et le lead la retenait | **`accepte` → `envoye`**, toujours inactive et remplacée par V2 |
| Variante refusée d'office par la signature de la V1, un autre jour que celle de la V2 | restait `refuse` | **`refuse` → `envoye`, de nouveau active** : effet de l'annulation de l'acceptation de la V1, inséparable |
| La même, quand les deux signatures sont du même jour | `refuse` → `envoye` | pareil |
| Variante refusée par le client | `refuse` | pareil |

Aucun rappel n'est créé. Une seconde note d'annulation est écrite, pour la V1. Si la V1 porte une facture, la sortie est refusée
(409), comme pour tout devis facturé.

## Fait

| Tâche | Quoi | Preuve |
|---|---|---|
| L5F-299 | `leads/compteurs` sert **`perdus_ou_opposes`** : fiches perdues ou « ne plus contacter », chacune une fois, parmi celles de `total`. Y ajouter `archives` quand `?archived=` n'est pas envoyé. Même requête d'agrégats. | `tests_yopsb13_lead_query_budget` rouge avant, vert après ; exemple de contrat et `docs/api-contracts.md` à jour |
| Détail du score | `score_reasons` somme au score affiché. Lignes ajoutées : les six signaux de comportement, « Score limité entre 0 et 100 », « Évolution depuis le dernier calcul du score ». Aucun point changé. | `tests_scoring` : sept profils et quatre scores enregistrés ; budget de requêtes de la fiche inchangé |
| L5F-059 | Les deux lectures de `Facture` passent par `facturation.selectors.factures_ouvertes_du_client`. | `test_credit_warning`, `test_afac_retard_exigible` verts |
| L5F-060 | `crm.selectors.rang_etape`, lu par `recouvrement.py`. Contrat d'import « CRM vers `ventes.models` », 160 modules nommés. | 23 contrats tenus ; un import interdit écrit exprès le rend rouge ; un module neuf oublié rougit `test_importlinter_crm_vues` |
| L5F-074 | `models_*.py` et `*_views.py` du CRM comptent dans l'empreinte de la carte ; la carte dit où vit chaque module. | `test_codemap_fingerprint` ; `--check` vert |
| L5F-289 | Reportée au plan transverse (`L5F289`), avec les clauses que la garde des plans exige. | `docs/plans/PLAN_AUDIT_TRANSVERSE.md` |
| L5F-295 | Sortir de « Signé » défait aussi l'acceptation des versions remplacées. | deux tests de `tests_sortie_signe_desaccepte` rouges sur `main`, verts après |
| L5F-033 | Le contrôle de société des quatre sérialiseurs passe par le mixin commun ; quatre lignes de dette retirées de `fk_scoping_allow.txt`. | les onze réponses figées de `tests_l5f033_portee_validateurs` inchangées |
| L5F-034 | Les quatre sérialiseurs rangés dans `serializers_referentiels.py` et `serializers_journal.py`. Déplacement pur. | schéma et contrat identiques |
| L5F-046 | La liste lit la prochaine étape par le sélecteur du suivi ; la copie locale est supprimée. Seule différence : à date égale, l'ordre est départagé par l'identifiant. | `tests_cockpit_file`, budgets de requêtes |
| L5F-058 | Les vues du lead ne lisent plus `Devis` en direct ; le contrat d'import n'a plus d'exception. | `test_importlinter_crm_vues` ; 23 contrats tenus |
| L5F-069 | Un message préparé qui ouvre WhatsApp écrit une ligne « Discussion ouverte », avec le nom du modèle. Refusé pour un lead « ne plus contacter », perdu ou archivé. | `tests_cad111_message_visite_trace.py`, `DiscussionOuverteTests` |
| L5F-070 | `epingler` et `desepingler` partagent leur corps. Le premier contact avait déjà une seule pose ; un test l'impose. | `test_chatter_pin`, `tests_mry19_premier_contact` |
| L5F-073 | La description de l'action en masse cite `fiche_bulk.apply_bulk_action`. Les deux ordres de repli de la consommation sont écrits dans un test. | `tests_ciq405_entrees_ci` |
| Test de L5F-071 | « Perdu » puis « rouvert », par la fiche et en masse, comparés champ par champ. | `tests_bulk` |
| Demande 2 du suivi | `_lignes_deja_annulees` reconnaît aussi « : étape « X » ( ». | `tests_mry19_premier_contact` rouge avant, vert après |

Précisions :
- **Écran, détail du score** : des lignes peuvent être négatives (`bornage`, `evolution`, `ajustement`). `IdentityRail.jsx` les
  affiche bien ; `scoreTooltip.js` écrit `+` devant chaque nombre : une fiche à moins de trois lignes positives montrerait
  « +-4 ». À corriger côté écran.
- **L5F-060** : les deux exceptions nommées (`liste_views`, `masse_export_views`) ont disparu avec L5F-058. Les « deux
  raccourcis vers la comptabilité » n'existent plus : aucun module du CRM n'importe `apps.compta`.
- **L5F-060, le tri se trompait** : `recouvrement.py` lisait bien le rang d'étape, par le nom privé `_rang_funnel`.
- **L5F-074, conséquence** : toute modification d'une vue du CRM demande maintenant
  `python scripts/codemap_fingerprint.py --write`, et deux branches qui en touchent une se croisent sur cette ligne.

- **L5F-033** : le mixin commun seul laissait un super-utilisateur sans société créer une ligne (400 devenait 201).
  `_LeadDeLaSocieteMixin` garde le refus d'avant.
- **L5F-046** : un commentaire de `cadence_selectors.py` (fichier du suivi) cite encore l'ancien nom. Je n'y ai pas touché.
- **L5F-071, écarts de l'action en masse** : elle n'écrit ni l'auteur ni la date de modification, ni les champs saisis à la
  main, ni le score. Et la fiche rouverte garde son motif de perte, alors que l'action en masse l'efface. Les relances, elles,
  finissent identiques.
- **L5F-073, l'ordre est le même, avec un écart à décider** : un relevé de moins de 12 mois est annoncé comme LA source par le
  devis automatique, alors que le moteur reçoit aussi le kWh saisi et choisit. Un cas réel : à inscrire comme tâche. L'autre
  écart (facture sans contrat basse tension) est voulu (ALEA47). Les deux sont dans le test.

## Fusion de `main` (4f1bf4691a) et gel changé, à dire au suivi

- Fusion sans conflit. Contrat et schéma régénérés par leurs scripts : aucun écart. Seule l'empreinte de la carte change.
- `_FAMILLE_PAR_PARENT` reçoit `'ligne': 'etape'`. **Un seul gel change** :
  `apps/crm/golden/scission_crm_http/POST_relance-etapes_sauter.json`, un seul champ
  (`corps.file.lignes_ajoutees[0].ligne.id`) : `objet:ligne?#1` devient `etape#5`. Commit à part.

## Demandes du suivi

- **Demande 1, six phrases « touche » → « étape » : pas faite.** `MOTIF_BULK_CADENCE_ACTIVE` et `ReportToucheEchoue` sont
  figés. Les deux libellés du copilote sont recopiés dans `useCarte.js`, `assistant_reponse.json`, `manuel.md` et
  `capacites.yml`. À faire en une fois avec la session écran.
- **Libellés des raisons du Froid.** Le libellé vit dans `Lead.ParcRaison` (`apps/crm/models.py:299`) ; l'écran en tient deux
  copies (`features/crm/raisonsFroid.js`, `features/crm/workspace/BadgeParcage.jsx`). Le journal enregistre le texte du jour :
  les anciennes lignes garderont l'ancien libellé.

| Valeur stockée (inchangée) | Relu aujourd'hui | Maquette |
|---|---|---|
| `achete_ailleurs` | Acheté ailleurs | Déjà équipé |
| `pas_maintenant_sans_date` | Pas maintenant (sans date) | Projet repoussé |
| `trop_cher` | Trop cher | Trop cher pour lui |

  Proposition : changer ces trois libellés dans le modèle et les deux copies de l'écran. Il faut une migration (choix
  seulement, aucune donnée) et le gel `modele__Lead.json`. À trancher d'abord : « Déjà équipé » et « Acheté ailleurs » ne
  disent pas la même chose ; qui a acheté chez un concurrent n'était pas forcément équipé avant.

## Contrôles

- Suites entières `apps.crm` et `apps.installations` : 10 165 tests, 21 rouges en parallèle. Rejoués seuls : 15 restent rouges,
  les mêmes 15 sur `main` ici (pièces jointes et PDF, pas de stockage MinIO) ; les 6 autres, des tests de concurrence,
  passent. La CI juge.
- Schéma, contrat et empreinte de la carte régénérés par leurs scripts ; `lint-imports` : 23 contrats tenus, aucun rompu.
- Gardes `stage-names` : deux rouges propres à cette machine (`test_nightly_qa_scripts` : PowerShell absent ;
  `test_ci_guards` : tests Node de la feuille de style « non jugés » ici). Aucun fichier de ces gardes n'est touché.
  Deux de plus tant que l'écran n'appelle pas L5F-069 : la garde des routes sans appelant et son propre test.
- Après la fusion de `main` (6376250dd2) et L5F-068 : 389 tests des modules touchés, verts.
