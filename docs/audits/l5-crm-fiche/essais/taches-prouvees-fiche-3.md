# L5 CRM, PR « fiche du lead » : verdict tâche par tâche (troisième vérificateur)

Branche `origin/l5-crm-fiche/fiche`, tête `d11f74faf6b2081126eb471e3d8c6b84069f825b`, relue le 02/01/2027.
Méthode : lecture du code de la branche (`git show`, `git grep`, `git diff`), en lecture seule. Deux exécutions seulement : la règle serveur de la puissance du devis (défaut 1) et `scan_crm()` (L5F-191).
**Aucune suite de tests n'a été relancée et aucun écran n'a été ouvert.** « PROUVÉE PAR LE CODE » veut dire : la clause est dans le code et le test existe. Les tests cités ont été lus, pas exécutés.

Abréviations : `W/` = `frontend/src/features/crm/workspace/` ; `L/` = `frontend/src/pages/crm/leads/` ; `R/` = `frontend/src/features/crm/relances/` ; `crm/` = `backend/django_core/apps/crm/` ; `ventes/` = `backend/django_core/apps/ventes/` ; `e2e` = `frontend/e2e/fiche-forme.spec.js`.

## Comptes

| Verdict | Nombre | Tâches |
|---|---|---|
| PROUVÉE PAR LE CODE | 16 | 140, 207, 208, 209, 216, 218, 224, 238, 242, 268, 287, 191, 115, 047, 076, 143 |
| ATTEND L'ÉCRAN | 6 | 228, 235, 243, 245, 246, 285 |
| EN PARTIE | 8 | 211, 229, 233, 244, 260, 269, 284, 270 |
| PAS FAITE | 2 | 210, 234 |

## Tableau

| Tâche | Verdict | Preuve | Clause manquante ou réserve |
|---|---|---|---|
| L5F-140 | PROUVÉE PAR LE CODE | `W/draftCore.js:261` (reprises 2, 5, 15, 30, 60 s) ; `W/useLeadDraft.erreur400.test.jsx:543-617` (espacement, un seul message, saisie gardée, retour seul à l'état enregistré, fermeture qui demande) ; `W/useUnMessageDePanne.js` ; `W/LeadWorkspace.etatEnregistrement.test.jsx:85` | Coupure réelle du réseau dans un navigateur : pas vue |
| L5F-207 | PROUVÉE PAR LE CODE | Garde dans `W/IdentityRail.test.jsx` ; les autres occurrences sont dans la page de démonstration `toiture-3d-pro-11`, sans rapport | |
| L5F-208 | PROUVÉE PAR LE CODE | Zéro occurrence restante | Suite verte : non relancée |
| L5F-209 | PROUVÉE PAR LE CODE | Zéro occurrence restante ; `W/draftCore.test.mjs:63` | |
| L5F-210 | **PAS FAITE** | `W/TimelineTab.jsx:36` `CANAL_OPTIONS` toujours écrit en dur, utilisé l. 481 | La liste des canaux ne vient pas de la source demandée, aucun test |
| L5F-211 | EN PARTIE | `SEGMENTS_PRO` défini une fois, `R/appelGuidance.js:42`, repris par `W/reglesSections.js:6,29` | Deux copies littérales restent : `R/PanneauScriptAppel.jsx:167` et `R/visiteGuidance.js:156`. Le rapport de l'auteur (l. 315) place la définition en `draftCore.js:247` : inexact |
| L5F-216 | PROUVÉE PAR LE CODE | `W/LeadWorkspace.uneSeulePlace.test.jsx:40-92` (un responsable, une relance, aucune date ISO) ; `W/BandeauFiche.jsx:83` ; `W/PanneauAction.jsx:172,252` ; `W/PanneauAction.test.jsx:46` | Contrôle écran à faire. Deux « (s) » restent dans `PlanActiviteDialog.jsx` |
| L5F-218 | PROUVÉE PAR LE CODE | `frontend/src/features/crm/fileLeads.js` ; `LeadDetailPage.test.jsx:138-166` ; `W/LeadWorkspace.assemblage.test.jsx:105-110` (« 2 sur 3 ») ; `W/useLeadDraft.enregistrement.test.jsx:179` (enregistre avant de changer) | |
| L5F-224 | PROUVÉE PAR LE CODE | e2e `:162,186` ; `W/TimelineTab.jsx:55-69` ; `W/TimelineTab.fil.test.jsx:216-252` ; `styles/lead/104-fiche-fil.css:469-472` | `W/ApercuFil.jsx:25` (« Dernier appel » au téléphone) écrit le texte sans `nombresIsoles` : un nombre à espaces dans une note arabe peut encore s'inverser |
| L5F-228 | ATTEND L'ÉCRAN | `W/useAspectVide.js` ; `106-fiche-table.css:11-13,96-97` ; `W/CorpsFiche.jsx:239`, `W/CorpsFiche.test.jsx:322-365` ; e2e `:450-469` | Clause écran : aspect des vides, libellé à gauche ou au-dessus selon la largeur |
| L5F-229 | EN PARTIE | Deux puissances nommées, « Montant du devis », « calcul en cours » présents | La puissance d'un devis signé à deux options peut être celle de l'option refusée (défaut 1). Onglet Devis non comparé dans le relevé de l'auteur |
| L5F-233 | EN PARTIE | `docs/audits/l5-crm-fiche/lots/ANALYSE-APPEL-GUIDE.md` | Réponse de la session « suivi » : « pas encore reçue » (dernière ligne de la page) |
| L5F-234 | **PAS FAITE** | `CallLogPopover.jsx::submit` fait jusqu'à trois écritures | L'auteur le confirme |
| L5F-238 | PROUVÉE PAR LE CODE | `W/BandeauChampsFaux.jsx`, `W/jumpToField.js`, `W/LeadWorkspaceFieldErrorChip.test.jsx:118,148` | Rendu à 2400 px : à voir à l'écran |
| L5F-242 | PROUVÉE PAR LE CODE | e2e `:646-658,1072-1076` (aucune cible sous 44 px, groupes ouverts) ; `107-fiche-telephone.css:233-237` | Essai vert selon l'auteur, non relancé |
| L5F-243 | ATTEND L'ÉCRAN | e2e `:806-810` ; aucune taille ni graisse en dur dans les feuilles `101` à `107` (grep) | Typographie des fenêtres Perdu, Signé et envoi de devis : non relevée, l'auteur le dit |
| L5F-244 | EN PARTIE | Contraste 4,5:1 et contour : e2e `:450-467,906-945` | « Pas plus de couleur vive que la maquette » n'est pas tenu au téléphone : 2,9 % en clair et 3,1 % en sombre contre 2,47 % (chiffres de l'auteur). L'essai passe parce qu'il masque « Appeler » (et le panneau d'action en sombre) |
| L5F-245 | ATTEND L'ÉCRAN | `LeadDetailPage.test.jsx:167` ; `29-workspace-lw.css:993` (mouvement réduit) | Film d'ouverture, absence de saut |
| L5F-246 | ATTEND L'ÉCRAN | Script `docs/audits/l5-crm-fiche/essais/ouverture-fiche-requetes.js` | Temps et nombre de requêtes non remesurés sur la fiche finie |
| L5F-260 | EN PARTIE | `W/ChiffresDossier.jsx` ; `W/ChiffresDossier.test.jsx:30-200` (ni `prix_achat` ni marge, l. 148) | La puissance affichée d'un lead signé (défaut 1). Rien ne dit qu'une facture est bimestrielle : le montant est écrit « MAD / mois » |
| L5F-268 | PROUVÉE PAR LE CODE | `frontend/src/features/crm/lienSuivi.js`, `lienSuivi.test.mjs` ; `W/PanneauAction.test.jsx:255-294` ; `LeadDetailPage.test.jsx:112-137` | |
| L5F-269 | EN PARTIE | `ColonneSuivi.jsx:286-288` vers `FicheACote.jsx:57` ; ordre `lienSuivi.test.mjs:43-48` ; flèches `W/LeadWorkspace.test.jsx:344` | Le test demandé « trois étapes, 2 sur 3 » par le suivi n'existe pas (le `data-file` de `RelancesDuJourWidget.file.test.jsx:50` n'est jamais vérifié ; « 2 sur 3 » n'est testé que par la liste). Pas de test de la réponse absente ou en échec |
| L5F-284 | EN PARTIE | `crm/devis_retenu.py::devis_retenu` ; `tests_lead_devis_versions.py:188-259` ; `tests_refine.py:325` ; `reporting/pipeline.py:129-130` ; `features/crm/stages.js:230` lit `retenu` | « Un seul endroit porte la règle » : `ventes/selectors_calepinage.py:106` a la sienne (accepté, sinon le plus récent même refusé ou remplacé) |
| L5F-285 | ATTEND L'ÉCRAN | e2e `:697` (la carte « La fiche » ne bouge plus) | Non remesuré sur la tête finale. Le panneau d'un lead signé passe encore de 310 à 346 px à 390 de large (auteur) |
| L5F-287 | PROUVÉE PAR LE CODE | « Chargement du journal… » dans `W/TimelineTab.jsx`, `W/TimelineTab.fil.test.jsx` ; cause de la recherche `LeadsPage.jsx:172-175` | Arrêt au téléphone non reproduit, écrit dans `RAPPORT-FICHE-ECRAN.md` |
| L5F-191 | PROUVÉE PAR LE CODE | `scripts/check_tests_source_regex.py:171` `CRM_ALLOWLIST = {}` ; `scan_crm()` exécuté : `[]` ; les 4 anciens fichiers n'existent plus | Sabotage rouge : parole de l'auteur. Remplacement des 2 essais StockList supprimés avec `VX95ForgivenessKanbanArchive.test.mjs` : non vérifié |
| L5F-235 | ATTEND L'ÉCRAN | `W/MessagePrepare.jsx`, `W/MessagePrepare.test.jsx:47` ; absent pour « ne plus contacter » : `W/LeadWorkspace.assemblage.test.jsx:80-98` | Contrôle écran du message et de la ligne du journal |
| L5F-115 | PROUVÉE PAR LE CODE | `features/crm/stages.test.mjs:693` (total servi repris tel quel) | Contrôle sur l'ERP de test : pas trouvé |
| L5F-047 | PROUVÉE PAR LE CODE | `crm/report_touche.py::reporter_depuis_la_fiche` ; `crm/fiche_ecritures.py:515,660,777` ; `tests_alea_patch_atomique.py:87` ; `tests_acrm_touche_atomique.py:67,82,92` | Tests serveur non relancés |
| L5F-076 | PROUVÉE PAR LE CODE | `crm/leads_selectors.py:346-391` ; `crm/leads_views.py:604-614` ; `tests_mry19_premier_contact.py:343-368` ; `pages/crm/KpiRelancesPanel.jsx:25` | Tests serveur non relancés |
| L5F-143 | PROUVÉE PAR LE CODE (relevé écrit) | `lots/RAPPORT-LOT-3-LISTE.md:85-96` : 1,18 à 1,37 s, sous 3 s, requête la plus lente nommée | Mesures non rejouées |
| L5F-270 | EN PARTIE | Lignes de menu déjà présentes : `module.config.jsx:135,143`, `routes.meta.js:51-52` ; aucun changement dans la PR | Texte exact attendu de la session suivi : introuvable dans les documents |

## Les 8 défauts

| N° | Corrigé ? | Preuve |
|---|---|---|
| 1. Puissance d'un lead signé = devis accepté | **NON, en partie seulement : BLOQUANT** | Le devis accepté est bien choisi, mais pas son **option**. Détail ci-dessous |
| 2. « Ne plus contacter » demande confirmation | Oui | `W/useOppositionContact.js`, branché `W/useActionsFiche.js:139`, `W/LeadWorkspace.jsx:649`, `W/SectionPipeline.jsx:443` ; `W/LeadWorkspace.opposition.test.jsx:43-63` |
| 3. `lock_version` dans les deux fenêtres d'appel | Oui | `CallLogPopover.jsx` (l. 163-171 environ), test `CallLogPopover.test.jsx:416-428` ; `R/PanneauScriptAppel.jsx` (l. 236-247 environ), test `:142-152`. Réserve : la version est relue juste avant d'écrire, un changement fait par un collègue depuis l'ouverture n'est donc pas signalé |
| 4. Note arabe « 18:30 » dans le bon sens | Oui | `W/TimelineTab.jsx:55-69`, e2e `:186` |
| 5. La première erreur reste quand une deuxième arrive | Oui | `W/LeadWorkspace.jsx:166` (`cumul: true`), `hooks/useServerFieldErrors.js:38-41`, `W/LeadWorkspaceFieldErrorChip.test.jsx:148` |
| 6. Signé vers Froid : refusé partout, non proposé | **Serveur oui, écran NON sur la fiche** | Serveur : `crm/fiche_ecritures.py::lead_valider_etape` (`REFUS_FROID_FICHE_SIGNEE`), `crm/fiche_bulk.py::apply_bulk_action`, `crm/fiche_api_publique.py:130-132`, `crm/fiche_funnel.py::parquer_lead` ; `tests_sortie_signe_desaccepte.py:334,371,418`. Écran : `W/StageControl.jsx::MenuEtapes` et la feuille du téléphone ne désactivent que l'étape en cours (`disabled={ici}`), donc « Froid… » reste actif sur un lead signé ; la fenêtre ouverte dit ensuite que c'est refusé. Rien n'est écrit. Import Odoo (`odoo_sync.py`) non vérifié |
| 7. Aucune clé d'étape brute dans un message | Oui à l'écran | `features/crm/bulk.js::sautsLisibles`, `L/useActionsMasse.js:27`. Le serveur envoie encore `str(lead)` = « Nom [CLÉ] » (`crm/fiche_bulk.py:395,474`), nettoyé à l'affichage |
| 8. Jamais de prix d'achat ni de marge pour un commercial | Oui, rien trouvé | Aucun champ dans les réponses CRM lues ; `marge_snapshot` protégé par `_peut_voir_marge` (`ventes/serializers.py:516-521,1136-1154,1440`) ; `W/IdentityRail.test.jsx:641`, `W/ChiffresDossier.test.jsx:148` |

### Défaut 1, détail
- `ventes/domain/scenario.py:180`, `_lignes_du_kwc` : `option = AVEC_BATTERIE` pour un devis à deux options ; seul le cas C&I passe par `option_effective`. `option_acceptee` n'est pas regardée.
- Chemin jusqu'à l'écran : `ventes/selectors_calepinage.py::_devis_servi`, puis `conception.devis.kwc`, puis `W/ChiffresDossier.jsx::puissanceDe` (l. 40-44) et la pastille (`W/lectureConception.js`, `kwcVendu` : « vendus » ou « conçus · devis accepté … kWc »). `conception.kwc`, lui, vient du calepinage et n'est pas en cause.
- Exécuté sur la vraie règle, avec des lignes factices : devis accepté « sans batterie », 22 panneaux dans l'option sans, 26 dans l'option avec. La règle retient **26** panneaux (14,3 kWc) ; le filtre de l'option acceptée en donne **22** (12,1 kWc).
- Effet : l'équipe lit « Puissance, sans batterie » avec la puissance de l'option que le client a refusée. Cela ne se voit que si les deux options n'ont pas le même nombre de panneaux.
- Aucun test serveur ne couvre ce cas : celui de `tests_perf_n1_leads.py` (vers l. 701) fixe la puissance par un simulacre.
- Cette règle existait avant la PR (`scenario.py` n'a pas changé depuis la base commune avec `main`, `3ce938e915`) ; c'est la PR qui la met sous un libellé faux.
- Piste : quand `option_acceptee` est posée, prendre `option_effective(devis)`, avec un test à deux nombres de panneaux différents.

## À corriger avant fusion
1. **BLOQUANT** : puissance de l'option acceptée (défaut 1 ; touche L5F-229 et L5F-260).
2. Menu d'étape de la fiche : ne plus proposer « Froid… » sur un lead signé (`W/StageControl.jsx`, ordinateur et téléphone), avec un test.
3. L5F-284 : `ventes/selectors_calepinage.py:106` doit suivre la règle unique du devis retenu.
4. L5F-269 : ajouter le test « trois étapes, 2 sur 3 » par le suivi, et celui de la réponse absente ou en échec.
5. L5F-211 : remplacer les deux copies littérales des segments.
6. L5F-210 et L5F-234 : à faire, ou à sortir de la liste des tâches fermées par la PR. L5F-233 et L5F-270 attendent la session suivi : ne pas les cocher.
7. L5F-244 : couleur vive au téléphone au-dessus de la maquette, à corriger ou à faire trancher.

## Non couvert
- Aucune suite relancée, aucun écran ouvert. D'après l'auteur : Playwright 98 verts, 3 rouges, 2 sautés ; suite serveur CRM non lancée sur cette tête.
- Conflits de fusion avec `main` : non vérifiés.
- Signé vers Froid par l'import Odoo : non vérifié.

## OPTIONNEL (hors verdict)
- `frontend/src/api/crmApi.js:48` `checkDevisAuto` appelle une route retirée ; aucun appelant.
- Le mot « Froid » est écrit en dur dans les phrases de refus au lieu de venir de `STAGE_LABELS`.
- `W/ApercuFil.jsx:25` : passer le texte par `nombresIsoles`, comme le fil.
