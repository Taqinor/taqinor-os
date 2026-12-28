# Écritures directes sur un lead qui ne montent pas sa version (L5F-282)

`Lead.save()` ajoute 1 à `lock_version`, y compris avec `update_fields` (la colonne y est ajoutée ; seul
`update_fields=[]`, qui n'écrit rien, ne la monte pas : `core/champs_plateforme.py`, `VerrouOptimisteMixin.save`).
Un `QuerySet.update()` ne passe pas par `save()` : une fiche ouverte avant lui garde une version encore valable, et son
enregistrement écrase la valeur nouvelle sans refus.

Périmètre lu : tout `backend/django_core` (`.update(`, écritures par relation, `bulk_update`, `bulk_create`, SQL brut).
Les migrations de données sont hors périmètre. Les modules de test aussi. Les chemins sont relatifs à
`backend/django_core/` ; les lignes sont celles d'après la correction.

## Règle de décision

- **A** : la fiche montre le champ ET `LeadSerializer` accepte de l'écrire. La version doit monter.
- **B** : champ technique ou en lecture seule, ligne que personne n'a encore pu lire, ou écriture que la version ne
  ferait que transformer en refus à tort. Rien ne change.

## Inventaire

| Fichier | Ligne | Ce qui est écrit | Qui le déclenche | Dans `apps/crm`, hors cadence ? | Décision |
|---|---|---|---|---|---|
| `apps/crm/dispatch.py` | 484 | `owner` | `PATCH crm/equipes/<id>/` qui change le responsable d'une équipe : ses leads en attente passent au nouveau | oui | **A, corrigé** : une fiche lue avant remettait un autre responsable en silence |
| `apps/crm/referentiels_views.py` | 197 | `motif_perte` | `PATCH crm/motifs-perte/<id>/` (renommage par un admin) | oui | **A, corrigé** : l'ancien libellé revenait sur la fiche |
| `apps/crm/referentiels_views.py` | 217 | `tags` | `PATCH crm/tags/<id>/` (renommage par un admin) | oui | **A, corrigé** : même raison ; `tags` est un seul texte, donc tout le champ était remplacé |
| `apps/crm/tasks.py` | 316 | `relance_date` | tâche de fond quotidienne `crm.reancrer_relances_demo`, sociétés de démonstration seulement | oui | **A, corrigé** : l'ancienne date revenait |
| `apps/crm/cadence_visite.py` | 556-558 | `visite_prevue_le` | planifier la visite de la fiche d'exemple (`visites/services.py`, `_planifier_a_blanc`) | non (cadence, lecture seule ici) | **A, à corriger par la session cadence** (voir plus bas) |
| `apps/crm/cadence_visite.py` | 565-567 | `visite_effectuee` | terminer la visite de la fiche d'exemple (`visites/services.py`, `terminer_a_blanc`) | non (cadence, lecture seule ici) | **A, à corriger par la session cadence** |
| `apps/crm/exemple_prise_en_main.py` | 146 | `ville`, `facture_hiver`, `type_installation`, seulement s'ils sont vides | toute requête de l'employé sur SA fiche d'exemple (`get_object`), y compris son propre PATCH | oui | **B** : l'écriture a lieu avant le contrôle de version du même PATCH. Monter la version refuserait l'enregistrement de l'employé qui vient de vider un de ces champs. Elle ne remplace aucune valeur saisie |
| `apps/crm/exemple_prise_en_main.py` | 187 | `telephone`, `whatsapp` | enregistrement du numéro du compte de l'employé (signal, `receivers.py`) | oui | **B** : sur une fiche d'exemple ces champs sont figés ; un PATCH qui les change est déjà refusé en 409 (`refuser_champs_figes`), aucun écrasement possible |
| `apps/crm/clients_identite.py` | 83 | `tiers` | rattachement du tiers quand le client du lead est trouvé ou créé | oui | **B** : lecture seule dans `LeadSerializer` |
| `apps/crm/leads_meta.py` | 634 | `whatsapp_opt_in`, `consent_timestamp` | arrivée d'un lead Meta | oui | **B** : lecture seule |
| `apps/crm/leads_meta.py` | 874 | `date_creation` | création d'un lead Meta | oui | **B** : lecture seule |
| `core/merge.py` | 67 | `client` | fusion de deux clients (`clients_identite.py:852`) | non (`core`) | **B** : lecture seule |
| `core/recherche_fts.py` | 98 | `search_vector` | indexation de la recherche | non (`core`) | **B** : jamais servi. Monter la version ici invaliderait des fiches ouvertes sans raison |
| `core/tenant_import.py` | 252 | liens différés | import d'une société : lignes créées dans la même opération | non (`core`) | **B** : personne ne les a encore lues |
| `authentication/anonymise.py` | 1076, 1090, 1104 | dates automatiques, liens différés, `phone_normalise`, `email_normalise` | commande `qa_import_anonymise` (développement) | non | **B** : lignes créées dans la même opération |
| `authentication/management/commands/seed_demo_company.py` | 293 | `date_creation` | commande de données de démonstration | non | **B** : lecture seule |
| `testkit/file_suivi.py` | 114 | `date_creation` | outil de test | non | **B** : outil de test, lecture seule |
| `apps/crm/parcours_suivi_outils.py` | 604, 801, 809, 1157, 1162, 1167, 1171 | `type_installation` et champs de chiffrage | outil de parcours de test | oui | **B** : outil de test |
| suppression d'un enregistrement lié (`SET_NULL`) | - | `owner`, `structure_produit`, `entite` (écrivables) ; `client`, `tiers`, `archived_by`, `updated_by`, `deleted_by` | Django, à la suppression de la cible | - | **B** : renvoyer l'identifiant supprimé est refusé par la validation (cible inconnue) ; lu dans le code, sans test |

Total : 6 lignes A (4 corrigées, 2 pour la session cadence) et 13 lignes B.

Relus et écartés : `core/bulk_edit.py:140` est générique et aucune cible n'est enregistrée hors des tests ;
`apps/crm/leads_fusion.py` réécrit le lien des enfants vers le lead, pas le lead ; `bulk_create` ne sert qu'à créer des
leads ; aucun `bulk_update` et aucun SQL brut n'écrit la table des leads.

## Correction appliquée

`lock_version=F('lock_version') + 1` dans le MÊME `update()` : une requête, atomique. Aucun des quatre chemins
n'enregistre ensuite l'instance lue avant (une note système ou « modification » ne déclenche pas d'écriture du lead).

## À faire par la session cadence

`apps/crm/cadence_visite.py`, `dater_visite_exemple` et `noter_visite_exemple_faite` : ajouter
`lock_version=F('lock_version') + 1` à l'`update()`, puis `lead.refresh_from_db(fields=['lock_version'])`, car
l'instance reçue continue de servir. Le PATCH de la date de visite passe par la première fonction après son
propre enregistrement ; `LeadViewSet.perform_update` relit la fiche ensuite, sa réponse portera donc la bonne version.
À vérifier : l'écran doit relire la fiche après avoir planifié ou terminé la visite, comme sur un vrai lead.

## Une version déjà servie peut être réécrite (point 5) : REPRODUIT, non corrigé

`VerrouOptimisteMixin.save()` calcule `self.lock_version + 1` depuis la copie en mémoire. Deux copies lues à la version
v écrivent toutes deux v+1. Un écran qui a lu v+1 entre les deux enregistre ensuite sans refus par-dessus la seconde
écriture. Preuve : `apps/crm/tests.py`,
`TestLeadVersionDepassee.test_deux_copies_perimees_ecrivent_la_meme_version` (test vert qui fige le défaut : v+1 au
lieu de v+2). Le PATCH de la fiche avec version n'est pas touché, il repart de la version en base sous verrou ; les
services, tâches et signaux qui gardent une copie le sont.

Correction proposée, dans `core` :

1. dans `save()`, poser `self.lock_version = F('lock_version') + 1` au lieu du calcul en mémoire ;
2. après `super().save()`, relire la seule colonne `lock_version` pour que l'instance porte un entier ;
3. si `super().save()` échoue, remettre l'ancienne valeur en mémoire, puis attendre v+2 dans ce test.

Risques : une requête de plus par enregistrement, donc les budgets de requêtes figés bougent ; les récepteurs
`post_save` s'exécutent avant la relecture et verraient une expression au lieu d'un entier ; tous les modèles à verrou
sont concernés, pas seulement le lead. Cela rend l'écrasement détectable, mais n'empêche pas un `save()` complet depuis
une copie ancienne de réécrire d'autres champs.
