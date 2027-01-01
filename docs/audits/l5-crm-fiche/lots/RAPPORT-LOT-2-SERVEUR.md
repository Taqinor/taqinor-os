# Rapport du lot 2, serveur (branche `l5-crm-fiche/lot-2-serveur`)

État au 01/01/2027. Parti de `main` 3586b18780. Aucune PR, aucune migration, rien écrit dans `frontend/`.

## À trancher avant la suite : des empreintes de gel à bouger

Dix tâches changent un corps figé ou ajoutent une route figée. Rien n'est régénéré. Accord demandé, symbole par symbole :

| Tâche | Gel | Ce qui bougerait |
|---|---|---|
| L5F-033 | `ast__serializers.py.json` | `SiteProfileSerializer`, `AppointmentSerializer`, `PointContactSerializer`, `SavedViewSerializer` |
| L5F-034 | aucun (déplacement) | attend 033 |
| L5F-046 | `ast__views.py.json` | `_annoter_prochaine_touche` retirée, `get_queryset` |
| L5F-058 | `ast__views.py.json` | `_chantier_map`, `export_xlsx` |
| L5F-068 | `ast__views.py.json` | `log_interaction` |
| L5F-069 | routes figées (`routes__LeadViewSet.json`, `_URL_A_PLAT`) | une route de plus, ou `log_interaction` si on passe par elle |
| L5F-070 | `ast__views.py.json` | `epingler`, `desepingler` |
| L5F-071 | `services_split_ast.json` | `apply_bulk_action` (déjà refusé au lot 1) |
| L5F-073 | `ast__views.py.json` | la description de `bulk` (elle compte dans l'empreinte) |
| L5F-295 | `services_split_ast.json` | `desaccepter_devis_du_lead` |

Proposition : oui pour tout sauf 071, où je n'écris que le test qui compare les deux chemins (la tâche reste ouverte).
Les empreintes seraient changées une par une, jamais par `UPDATE_GOLDEN`. Les captures HTTP ne bougeraient pas.

L5F-068 demande aussi de montrer le corps à la campagne suivi avant de coder. Proposition : `log-interaction` accepte en plus
`stage` (clé d'étape) et `relance_date` (date), facultatifs ; sans eux, rien ne change.

## Fait

| Tâche | Quoi | Preuve |
|---|---|---|
| L5F-299 | `leads/compteurs` sert **`perdus_ou_opposes`** : fiches perdues ou « ne plus contacter », chacune une fois, parmi celles de `total`. Y ajouter `archives` quand `?archived=` n'est pas envoyé. Même requête d'agrégats. | `tests_yopsb13_lead_query_budget` rouge avant, vert après ; exemple de contrat et `docs/api-contracts.md` à jour |
| Détail du score | `score_reasons` somme au score affiché. Lignes ajoutées : les six signaux de comportement, « Score limité entre 0 et 100 », « Évolution depuis le dernier calcul du score ». Aucun point changé. | `tests_scoring` : sept profils et quatre scores enregistrés ; budget de requêtes de la fiche inchangé |
| L5F-059 | Les deux lectures de `Facture` passent par `facturation.selectors.factures_ouvertes_du_client`. | `test_credit_warning`, `test_afac_retard_exigible` verts |
| L5F-060 | `crm.selectors.rang_etape`, lu par `recouvrement.py`. Contrat d'import « CRM vers `ventes.models` », 160 modules nommés. | 23 contrats tenus ; un import interdit écrit exprès le rend rouge ; un module neuf oublié rougit `test_importlinter_crm_vues` |
| L5F-074 | `models_*.py` et `*_views.py` du CRM comptent dans l'empreinte de la carte ; la carte dit où vit chaque module. | `test_codemap_fingerprint` ; `--check` vert |
| L5F-289 | Reportée au plan transverse (`L5F289`), avec les clauses que la garde des plans exige. | `docs/plans/PLAN_AUDIT_TRANSVERSE.md` |
| Demande 2 du suivi | `_lignes_deja_annulees` reconnaît aussi « : étape « X » ( ». | `tests_mry19_premier_contact` rouge avant, vert après |

Précisions :
- **Écran, détail du score** : des lignes peuvent être négatives (`bornage`, `evolution`, `ajustement`). `IdentityRail.jsx` les
  affiche bien ; `scoreTooltip.js` écrit `+` devant chaque nombre : une fiche à moins de trois lignes positives montrerait
  « +-4 ». À corriger côté écran.
- **L5F-060, deux exceptions nommées** : `liste_views` et `masse_export_views`, que L5F-058 retire. Les « deux raccourcis vers
  la comptabilité » n'existent plus : aucun module du CRM n'importe `apps.compta`. Rien à déclarer.
- **L5F-060, le tri se trompait** : `recouvrement.py` lisait bien le rang d'étape, par le nom privé `_rang_funnel`.
- **L5F-074, conséquence** : toute modification d'une vue du CRM demande maintenant
  `python scripts/codemap_fingerprint.py --write`, et deux branches qui en touchent une se croisent sur cette ligne.

## Fusion de `main` (4f1bf4691a) et gel changé, à dire au suivi

- Fusion sans conflit. Contrat et schéma régénérés par leurs scripts : aucun écart. Seule l'empreinte de la carte change.
- `_FAMILLE_PAR_PARENT` reçoit `'ligne': 'etape'`. **Un seul gel change** :
  `apps/crm/golden/scission_crm_http/POST_relance-etapes_sauter.json`, un seul champ
  (`corps.file.lignes_ajoutees[0].ligne.id`) : `objet:ligne?#1` devient `etape#5`. Commit à part.
- L'accord demandé en tête de ce rapport n'est pas encore reçu : les dix tâches du tableau restent en attente.

## L5F-295 : défaut confirmé, correction prête, pas poussée

V1 acceptée, révisée, V2 signée, puis sortie de « Signé » : la V2 repasse « envoyé », la V1 reste « accepté » et le lead la
retient. Test écrit : rouge sur `main`. Correction essayée en local (la V1 remplacée suit la V2) : test vert, seul le gel de
`desaccepter_devis_du_lead` rougit. Si la V1 porte une facture, la sortie serait refusée (409) comme pour tout devis facturé.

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

- Tests des modules touchés : 888 joués, 16 rouges. Les mêmes 16 sont rouges sur `main` ici (pièces PDF, pas de stockage
  MinIO dans cet environnement) ; la CI les juge.
- Gardes `stage-names` : deux rouges propres à cette machine (`test_nightly_qa_scripts` : PowerShell absent ;
  `test_ci_guards` : tests Node de la feuille de style « non jugés » ici). Aucun fichier de ces gardes n'est touché.
