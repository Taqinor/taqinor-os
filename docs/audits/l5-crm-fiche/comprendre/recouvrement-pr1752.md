# Recouvrement entre la PR brouillon #1752 (« Prise en main ») et le L5 CRM (fiche et liste)

Mesuré le 27/12/2026, lecture seule. `origin/main` = `c64ba02124`, tête de la PR = `8fbc9865b2`, base commune = `11dee73e6c`.
Commande : `git diff origin/main...origin/claude/gallant-mendel-qn8nn0` limité à `apps/crm`, `features/crm`, `pages/crm`.
`main` n’a aucun commit sur ces trois dossiers depuis la base commune.

**Total : 99 fichiers, +4016 / -296.** Verdicts : 4 collisions certaines, 20 probables, 75 sans risque.

État de la PR (`gh pr view 1752`) : brouillon, ouverte ; CI rouge sur `stage-names` (deux gardes : `check_ancres_taches.py`
et `check_test_placement.py`) et donc `ci-gate` ; les jobs de tests backend et vitest sont « skipped » sur cette tête.

## 1. Fichiers touchés et verdict par fichier

« Collision » = conflit attendu avec un déplacement de classes hors de `models.py` ou d’actions hors de `views.py`
(plans : `modele.md` (d), `api.md` (f)). Jugement sur lecture du diff et du plan : aucune fusion d’essai n’a été faite,
les branches L5 de code n’existant pas encore.

### Modèles et migrations — 3 fichiers, +66 / -2

| Fichier | Lignes | Verdict | Raison |
|---|---|---|---|
| `crm/models.py` | +24 / -1 | CERTAINE | imports, `LeadManager` inséré juste après les validateurs (cible du lot 1 de L5), corps de `Lead` et `Lead.save` |
| `crm/models_clients.py` | +18 / -1 | probable | ligne ajoutée dans le bloc `from .models import (...)` : se heurte à L5 si les défauts ou validateurs importés changent de module |
| `crm/migrations/0167_fiche_exemple.py` | +24 / -0 | sans risque | fichier neuf ; un déplacement pur ne crée pas de migration (toute migration L5 devra être 0168 ou plus) |

### Vues et sérialiseurs — 8 fichiers, +228 / -54

| Fichier | Lignes | Verdict | Raison |
|---|---|---|---|
| `crm/views.py` | +11 / -24 | CERTAINE | bloc d’imports, `_RepliIsAdminMixin` sorti, bases de `LeadViewSet`, `queryset`, `get_queryset`, `perform_update`, `noter`, `get_permissions` |
| `crm/urls.py` | +6 / -1 | probable | import de `.cadence_views` reformaté sous le bloc `.views` que L5 réécrirait en sortant des ViewSets |
| `crm/actions_crud.py` | +12 / -0 | probable | reçoit `_RepliIsAdminMixin` et un import : module que les nouveaux mixins de L5 importent aussi |
| `crm/cadence_views.py` | +18 / -27 | sans risque | cockpit des relances, hors des déplacements prévus (`self._serialiser_leads_en_lot` passe par `self`) |
| `crm/exemple_views.py` | +162 / -0 | sans risque | neuf (mixins `ExempleDuLead`, `ExempleDansLeSuivi`, route `fiche_exemple`) |
| `crm/serializers_cadence.py` | +4 / -0 | sans risque | un champ ; L5 découpe `serializers.py`, pas celui-ci |
| `crm/views_visite.py` | +5 / -0 | sans risque | hors `views.py` |
| `crm/visites_views.py` | +10 / -2 | sans risque | mixin déjà séparé |

### Services et sélecteurs — 23 fichiers, +566 / -54

| Fichier | Lignes | Verdict | Raison |
|---|---|---|---|
| `crm/services.py` | +8 / -0 | sans risque | façade : deux blocs de ré-export et `__all__` (petit conflit possible si L5 y ré-exporte un validateur devenu service) |
| `crm/exemple_prise_en_main.py` | +254 / -0 | sans risque | neuf |
| `crm/prise_en_main.py` | +123 / -0 | sans risque | neuf |
| `crm/receivers.py` | +12 / -2 | sans risque | nouveau récepteur en fin de fichier ; les modèles restent importés par la façade |
| `crm/portee_selectors.py` | +19 / -4 | sans risque | `leads_visibles(..., exemple=)` |
| `crm/cadence_selectors.py` | +17 / -7 | sans risque | exclusion de l’exemple |
| `crm/attribution_selectors.py` | +2 / -1 | sans risque | exclusion de l’exemple (lecture non faite ligne à ligne) |
| `crm/fiche_selectors.py` | +1 / -1 | sans risque | une ligne |
| `crm/fiche_funnel.py` | +3 / -2 | sans risque | petite retouche |
| `crm/panneau_appel.py` | +13 / -0 | sans risque | questions servies sans note de développeur |
| `crm/cadence_filet.py` | +6 / -5 | sans risque | module de cadence |
| `crm/cadence_messages.py` | +13 / -4 | sans risque | module de cadence |
| `crm/cadence_plan.py` | +7 / -7 | sans risque | `_lead_premier_argument` part vers `cadence_reperes` |
| `crm/cadence_reperes.py` | +20 / -3 | sans risque | repères « rappel » et « WhatsApp ouvert » |
| `crm/cadence_reponses.py` | +5 / -3 | sans risque | module de cadence |
| `crm/cadence_touche.py` | +24 / -2 | sans risque | module de cadence |
| `crm/cadence_visite.py` | +9 / -0 | sans risque | `dater_visite_exemple` |
| `crm/cockpit_equipe.py` | +2 / -1 | sans risque | une ligne |
| `crm/mesure_cadence.py` | +14 / -6 | sans risque | exclusion de l’exemple (lecture non faite ligne à ligne) |
| `crm/leads_consentement.py` | +7 / -2 | sans risque | module déjà séparé |
| `crm/leads_doublons.py` | +4 / -2 | sans risque | module déjà séparé |
| `crm/dsr_provider.py` | +1 / -1 | sans risque | une ligne |
| `crm/management/commands/notifier_relances_dues.py` | +2 / -1 | sans risque | une ligne |

### Goldens, contrats et tests backend — 32 fichiers, +2024 / -45

| Fichier | Lignes | Verdict | Raison |
|---|---|---|---|
| `crm/golden/scission_crm/ast__models.py.json` | +1 / -1 | sans risque | empreinte de `Lead` seule ; la garde cherche le symbole par nom dans tout `apps.crm.*` |
| `crm/golden/scission_crm/ast__views.py.json` | +3 / -3 | sans risque | `get_queryset`, `noter`, `perform_update` ; même mécanisme par nom |
| `crm/golden/scission_crm/modele__Client.json` | +11 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm/modele__Lead.json` | +11 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm/permissions__LeadViewSet.json` | +10 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm/recepteurs.json` | +1 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm/routes__LeadViewSet.json` | +16 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm/routes__vues_simples.json` | +6 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm/serialiseur__ClientSerializer.json` | +6 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm/serialiseur__LeadSerializer.json` | +6 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm/serialiseur__RelanceEtapeSerializer.json` | +6 / -0 | sans risque | surface inchangée par un déplacement pur |
| `crm/golden/scission_crm_http/GET_clients.json` | +1 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/GET_clients_detail.json` | +1 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/GET_leads.json` | +3 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/GET_leads_detail.json` | +1 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/GET_leads_panneau-appel.json` | +11 / -11 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/GET_relance-etapes.json` | +5 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/GET_relance-etapes_suivi.json` | +5 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/POST_relance-etapes_fait.json` | +1 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/POST_relance-etapes_reporter.json` | +1 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/scission_crm_http/POST_relance-etapes_sauter.json` | +1 / -0 | sans risque | réponses inchangées par un déplacement pur ; toute capture neuve de L5 faite avant la fusion sera à refaire |
| `crm/golden/services_split_ast.json` | +13 / -13 | sans risque | symboles de services, pas les classes ni les actions déplacées |
| `crm/golden/services_split_scenario.json` | +175 / -0 | sans risque | ajout de `"exemple": false` seulement |
| `crm/tests_scission_golden.py` | +3 / -1 | sans risque | compte des récepteurs 35 à 36 |
| `crm/parcours/PA1.json` | +7 / -1 | probable | 14e porte ; L5 doit aussi l’éditer si `perform_create` ou `perform_update` changent de fichier |
| `crm/test_parcours_pa1.py` | +4 / -4 | sans risque | 13 à 14 portes |
| `crm/tests_acrm_garde_portee_enfants.py` | +1 / -0 | sans risque | une ligne |
| `crm/tests_cad148_questions_appel.py` | +9 / -0 | sans risque | ajout de cas |
| `crm/tests_fiche_exemple.py` | +1442 / -0 | sans risque | neuf ; importe par la façade `apps.crm.models` |
| `crm/tests_prise_en_main_gestes.py` | +240 / -0 | sans risque | neuf ; idem |
| `crm/contract_samples/relance_etape_v2.json` | +21 / -10 | sans risque | champ `exemple` |
| `crm/contract_samples/relance_piece_recue.json` | +2 / -1 | sans risque | champ `exemple` |

### Écran fiche (verdict jugé contre les lots d’écran de L5 ; le serveur ne les touche pas) — 17 fichiers, +522 / -101

| Fichier | Lignes | Verdict | Raison |
|---|---|---|---|
| `features/crm/workspace/IdentityRail.jsx` | +100 / -70 | CERTAINE | menu « ⋯ » réindenté sous `!exemple`, WhatsApp réécrit, bouton calepinage conditionné |
| `features/crm/workspace/LeadWorkspace.jsx` | +23 / -8 | CERTAINE | palette, bandeau, barre-pouce, relais d’événements |
| `features/crm/workspace/IdentityRail.test.jsx` | +118 / -1 | probable | +118 lignes dans le test que la découpe devra toucher |
| `features/crm/workspace/LeadWorkspace.test.jsx` | +47 / -1 | probable | idem |
| `features/crm/workspace/LeadWorkspace.paletteActions.test.jsx` | +56 / -3 | probable | idem |
| `features/crm/workspace/ContextRail.jsx` | +8 / -1 | probable | écouteur d’onglet, props de `VisiteTab` |
| `features/crm/workspace/ContextRail.test.jsx` | +8 / -0 | probable | suit `ContextRail` |
| `features/crm/workspace/DevisTab.jsx` | +17 / -1 | probable | repères et bouton « Envoyer au client » |
| `features/crm/workspace/DevisTab.test.jsx` | +10 / -0 | probable | suit `DevisTab` |
| `features/crm/workspace/DevisTab.copieRefusee.test.jsx` | +19 / -0 | probable | suit `DevisTab` |
| `features/crm/workspace/VisiteTab.jsx` | +21 / -9 | probable | props `exemple` et `datePrevue` |
| `features/crm/workspace/VisiteTab.test.jsx` | +48 / -0 | probable | suit `VisiteTab` |
| `features/crm/workspace/sections/SectionPipeline.jsx` | +9 / -4 | probable | contrôles de cadence grisés sur l’exemple |
| `features/crm/workspace/sections/SectionPipeline.relance.test.jsx` | +10 / -0 | probable | suit la section |
| `features/crm/workspace/sections/SectionVisite.jsx` | +12 / -3 | probable | planification redirigée sur l’exemple |
| `features/crm/workspace/sections/SectionVisite.test.jsx` | +15 / -0 | probable | suit la section |
| `pages/crm/leads/LeadDevisPanel.jsx` | +1 / -0 | probable | une ligne (`geste=`), panneau de devis de la fiche ; rangé sous `pages/crm/leads` où des tests lisent le source |

### Écran liste — 0 fichier

Aucun fichier de la liste des leads n’est touché (le seul fichier sous `pages/crm/leads/` est `LeadDevisPanel.jsx`, un panneau de la fiche). `stages.js`, qui porte `filterLeads`, est classé ci-dessous.

### Autre (relances, suivi, utilitaires) — 16 fichiers, +610 / -40

| Fichier | Lignes | Verdict | Raison |
|---|---|---|---|
| `features/crm/relances/PlanifierVisiteModal.jsx` | +16 / -9 | sans risque | relances et suivi, hors fiche et liste |
| `features/crm/relances/PlanifierVisiteModal.test.jsx` | +12 / -0 | sans risque | relances et suivi, hors fiche et liste |
| `features/crm/relances/RelanceEtapeRow.jsx` | +32 / -9 | sans risque | relances et suivi, hors fiche et liste |
| `features/crm/relances/RelanceEtapeRow.test.jsx` | +22 / -0 | sans risque | relances et suivi, hors fiche et liste |
| `features/crm/relances/RelanceEtapeRow.refus_geste.test.jsx` | +26 / -0 | sans risque | relances et suivi, hors fiche et liste |
| `features/crm/relances/ToucheMessageDialog.jsx` | +4 / -1 | sans risque | relances et suivi, hors fiche et liste |
| `features/crm/relances/ToucheMessageDialog.test.jsx` | +18 / -0 | sans risque | relances et suivi, hors fiche et liste |
| `features/crm/relances/fusionSuivi.js` | +5 / -2 | sans risque | relances et suivi, hors fiche et liste |
| `pages/crm/ControleSuiviPanel.jsx` | +5 / -2 | sans risque | relances et suivi, hors fiche et liste |
| `pages/crm/ControleSuiviPanel.test.jsx` | +14 / -0 | sans risque | relances et suivi, hors fiche et liste |
| `pages/crm/RelancesDuJourWidget.jsx` | +9 / -3 | sans risque | relances et suivi, hors fiche et liste |
| `pages/crm/RelancesDuJourWidget.test.jsx` | +26 / -0 | sans risque | relances et suivi, hors fiche et liste |
| `pages/crm/RelancesSuiviPage.jsx` | +158 / -12 | sans risque | relances et suivi, hors fiche et liste |
| `pages/crm/RelancesSuiviPage.test.jsx` | +258 / -1 | sans risque | relances et suivi, hors fiche et liste |
| `features/crm/stages.js` | +2 / -1 | probable | `initials` seulement ; même fichier que `filterLeads` |
| `features/crm/stages.test.mjs` | +3 / -0 | sans risque | trois lignes de test |

## 2. Nature de chaque changement (lue dans le diff)

- `models.py` (+24 / -1) :
  - imports `SoftDeleteManager` et `core.exemple_ouverture.sans_exemple` ;
  - classe neuve `LeadManager` (un manager, pas un modèle) : `Lead.objects` exclut désormais les fiches d’exemple ;
  - champ neuf `Lead.exemple` (booléen, faux par défaut en base, non éditable) et `objects = LeadManager()` ;
  - `Lead.save` : pour un exemple, colonnes normalisées (téléphone, e-mail, WhatsApp) laissées vides.
  - 3053 à 3076 lignes.
- `models_clients.py` (+18 / -1) : manager neuf `ClientManager`, `Client.all_objects`, champ neuf `Client.exemple` ; `code_parrainage` écrit par `_base_manager`.
- Migration `0167_fiche_exemple` (dépend de `0166`) : deux `AddField` (`lead.exemple`, `client.exemple`). Aucun nouveau modèle, aucune donnée.
- `views.py` (+11 / -24, 2007 à 1994 lignes, donc sous le seuil de 2000) :
  - déplacement : `_RepliIsAdminMixin` vers `actions_crud.py` ;
  - déplacement : l’expression `queryset` vers `exemple_views._leads_avec_jointures` ;
  - `LeadViewSet` hérite en premier d’`ExempleDuLead` ;
  - `get_queryset` : portée déléguée à `portee_des_leads` ;
  - `perform_update` : garde `refuser_champs_figes` ; `noter` : garde `refuser_piece_exemple` ;
  - `get_permissions` : `whatsapp_ouvert` rejoint `epingler` / `desepingler` ;
  - imports `scope_queryset` et `lead_devis_payload` retirés.
  - La nouvelle action `whatsapp_ouvert` vit dans `exemple_views.ExempleDuLead`, pas dans `views.py`.
- `serializers.py` : **inchangé**. `LeadSerializer` et `ClientSerializer` exposent pourtant `exemple` en lecture seule (champ de modèle pris automatiquement, confirmé par les goldens).
- `serializers_cadence.py` (+4) : champ additif `exemple` (`source='lead.exemple'`, lecture seule) sur `RelanceEtapeSerializer`.
- `services.py` (+8) : ré-exports de façade (`exemple_prise_en_main`, `cadence_visite.dater_visite_exemple`) et `__all__`. Aucune logique.

## 3. Goldens re-capturés et pourquoi

`tests_services_split_golden.py` lui-même **n’est pas modifié**. Ses données le sont.

| Golden | Entrées | Commit | Raison dite par le message |
|---|---|---|---|
| `scission_crm/ast__models.py` | `Lead` | `89fc804f44` | PEM23 (devis d’essai) ; le message ne parle pas du golden |
| `scission_crm/ast__views.py` | `get_queryset`, `noter`, `perform_update` | `89fc804f44`, `33d526b129` | PEM23, puis sortie du code hors des fichiers de plus de 2000 lignes (C20) |
| `scission_crm/modele__{Lead,Client}` | champ `exemple` | `89fc804f44` | PEM23 |
| `scission_crm/serialiseur__{Lead,Client,RelanceEtape}Serializer` | champ `exemple` | `89fc804f44` | PEM23 |
| `scission_crm/routes__vues_simples` | route `fiche-exemple/` | `89fc804f44` | PEM23 |
| `scission_crm/permissions__LeadViewSet`, `routes__LeadViewSet` | action `whatsapp_ouvert` (POST, `crm_modifier`, 2 motifs) | `10cc62d9b7` | « l’action manquait au golden de scission » |
| `scission_crm/recepteurs` | `crm_exemple_suit_le_numero` | `3391869b51` | recapture à la main, récepteur ramené dans `receivers.py` |
| `scission_crm_http/` : 9 réponses clients, leads, relance-etapes | `"exemple": false` ajouté | `89fc804f44` | PEM23 |
| `scission_crm_http/GET_leads_panneau-appel` | 11 textes de `question` raccourcis | `cc3bcd28b0` | A4-04 : les notes de développeur ne s’affichent plus |
| `services_split_ast` | `_emit_stage_changed`, `sync_relance_activity` (sha256) | `89fc804f44` | PEM23 |
| `services_split_ast` | `_ecrire_registre_contact`, `enregistrer_consentement_lead`, `journaliser_message_visite_ouvert`, `journaliser_whatsapp_ouvert`, `marquer_etape_relance`, `repondre_attente_accord`, `repondre_plus_tard`, `repondre_rappel_convenu`, `reporter_prochaine_touche`, `tracer_levee_opposition_registre` (sha256) | `c79f845901` | dix corps changés par la prise en main |
| `services_split_ast` | `_lead_premier_argument` (cible `cadence_plan` à `cadence_reperes`) | `02fec934e1` | déplacement C20, corps inchangé |
| `services_split_scenario` | 175 lignes `"exemple": false` | `e673f02417` | colonne `Lead.exemple` (migration 0167) |

## 4. Verdict par fichier

Il figure dans la colonne « Verdict » des tableaux de la section 1 (fusionnés pour ne pas répéter les 99 lignes).

## 5. Ordre recommandé

1. #1752 fusionne d’abord (après ses deux gardes rouges et des tests réellement joués) : 99 fichiers CRM et un changement de comportement coûtent bien plus à rejouer qu’un rangement.
2. En attendant, L5 peut avancer sur `serializers.py` (non touché) ; éviter `models.py`, `views.py`, `urls.py`, `IdentityRail.jsx`, `LeadWorkspace.jsx`.
3. Après fusion, L5 repart du nouveau `main` : captures HTTP figées refaites (champ `exemple`), `noter` déplacé avec sa garde, `ExempleDuLead` en première base, `LeadManager` reste avec `Lead`.
4. Les tests d’écran qui figent la fiche se capturent après la fusion, menu « ⋯ » et barre-pouce compris ; prochaine migration crm : 0168.
5. Si L5 passait devant, la session #1752 devrait reporter à la main ses retouches dans les fichiers découpés et recalculer les empreintes des corps fusionnés.
