# Contrat des accroches du suivi commercial (relances, script d'appel, contrôle, cockpits)

> **FIGÉ après coup, sur l'état RÉEL du code.** Ce relevé liste les accroches
> que les tests (`*.test.jsx|mjs`) et les e2e (`frontend/e2e/**`) du suivi
> LISENT aujourd'hui : `data-testid`, identifiants, attributs, classes,
> adresses, plus les clés de stockage et les événements du code. Périmètre :
> `features/crm/relances/` et les écrans du suivi de `pages/crm/`. Une accroche
> posée dans le code mais lue par personne n'y figure pas.
>
> Gardé vert par `e2eHooks.test.mjs` (même dossier) : chaque ligne doit encore
> se trouver, au moins « Fois » fois, dans le fichier qu'elle nomme (chemins
> depuis `frontend/src/`). `x-*` désigne un `data-testid` dynamique
> (gabarit commençant par `x-`).

## Règle de non-invention

Une accroche ajoutée, renommée ou retirée se change **ici** (la ligne) **et**
dans `ALL_HOOKS` de `e2eHooks.test.mjs`, **dans le même commit**, avec les
tests et e2e qui la lisent — jamais en douce dans un composant. Une accroche
qui change seulement de fichier (rangement) ne corrige que la colonne
« Fichier » de sa ligne : `ALL_HOOKS` ne connaît que les noms.

## DelegationDialog.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `bouton-deleguer-dossiers` | `features/crm/relances/DelegationDialog.jsx` | 1 | `pages/RelancesDuJourWidget.test.jsx` |
| `delegation-apercu` | `features/crm/relances/DelegationDialog.jsx` | 1 | `pages/RelancesDuJourWidget.test.jsx` |
| `delegation-dialog` | `features/crm/relances/DelegationDialog.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |

## PanneauProposerVisite.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `panneau-proposer-visite` | `features/crm/relances/PanneauProposerVisite.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx`, `relances/RelanceEtapeRow.visiteAcceptee.test.jsx` |

## PanneauScriptAppel.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `a-noter` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `aucune-question` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `bandeau-profil-suppose` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `consigne-24h-*` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `consigne-contrat-inconnu` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `consigne-hmt-inconnue` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `consigne-issue` | `features/crm/relances/IssuesAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `consigne-question-*` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `creneau-propose` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `erreur-question-*` | `features/crm/relances/QuestionsAppel.jsx` | 2 | `relances/PanneauScriptAppel.test.jsx` |
| `fenetre-du-jour` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `fenetre-plage` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `fermeture-aucun-mois` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `garde-fou-segment` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `groupe-appel-visible` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `jour-non-appelable` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `ligne-visite-client` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `e2e/acceptation/visite-dabord.spec.js` |
| `mention-d7` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `non-compte` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `non-compte-equipement-*` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `non-compte-futures-charges` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `non-compte-tranche-onee` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `objection-*` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `objections-appel` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `panneau-script-appel` | `features/crm/relances/PanneauScriptAppel.jsx` | 2 | `e2e/agricole-lead-point-eau.spec.js`, `e2e/lead-pro-capture.spec.js`, `pages/RelancesDuJourWidget.suivi_blocage.test.jsx` (+1) |
| `periode-*` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `question-appel-*` | `features/crm/relances/QuestionsAppel.jsx` | 2 | `e2e/suivi-commercial.spec.js`, `relances/PanneauScriptAppel.test.jsx` |
| `questions-appel` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `ramadan-pas-de-soir` | `features/crm/relances/PanneauScriptAppel.jsx` | 2 | `relances/PanneauScriptAppel.test.jsx` |
| `score-recalcule` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `script-accroche` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `sous-question-*` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `texte-touche` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `e2e/suivi-commercial.spec.js`, `relances/PanneauScriptAppel.test.jsx`, `relances/RelanceEtapeRow.canaux.test.jsx` |
| `texte-touche-contenu` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx`, `relances/RelanceEtapeRow.cad176.test.jsx`, `relances/RelanceEtapeRow.canaux.test.jsx` (+1) |
| `unite-*` | `features/crm/relances/QuestionsAppel.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx` |
| `visite-avant-devis-pro` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `e2e/lead-pro-capture.spec.js`, `relances/PanneauScriptAppel.test.jsx` |
| `visite-point-eau` | `features/crm/relances/PanneauScriptAppel.jsx` | 1 | `e2e/agricole-lead-point-eau.spec.js`, `relances/PanneauScriptAppel.test.jsx` |

## PlanifierVisiteModal.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `creneaux-client` | `features/crm/relances/PlanifierVisiteModal.jsx` | 1 | `relances/PlanifierVisiteModal.test.jsx` |

## RelanceEtapeRow.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `aide-frein-principal` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `avertissement-reponse` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `badge-famille` | `features/crm/relances/EnteteEtape.jsx` | 1 | `relances/RelanceEtapeRow.cockpit_controle.test.jsx` |
| `badge-langue` | `features/crm/relances/EnteteEtape.jsx` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `badge-reportee` | `features/crm/relances/EnteteEtape.jsx` | 1 | `relances/RelanceEtapeRow.cockpit_controle.test.jsx` |
| `badge-tache` | `features/crm/relances/EnteteEtape.jsx` | 1 | `relances/RelanceEtapeRow.cockpit_controle.test.jsx` |
| `canal-adapte` | `features/crm/relances/EnteteEtape.jsx` | 1 | `relances/RelanceEtapeRow.ciq507.test.jsx` |
| `confirmation-reponse` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `confirmer-sans-ouverture` | `features/crm/relances/PanneauFait.jsx` | 1 | `e2e/prise-en-main-parcours.spec.js`, `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.rlc3.test.jsx` (+1) |
| `erreur-frein-principal` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `erreur-langue` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `erreur-motif-perte` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.refus_geste.test.jsx` |
| `erreur-motif-refus` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.refus_geste.test.jsx` |
| `erreur-perdu-junk` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.refus_geste.test.jsx` |
| `erreur-outcome` | `features/crm/relances/PanneauFait.jsx` | 1 | `pages/RelancesDuJourWidget.suivi_blocage.test.jsx`, `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.refus_geste.test.jsx` (+1) |
| `erreur-outcome` | `features/crm/relances/PanneauReporter.jsx` | 2 | `pages/RelancesDuJourWidget.suivi_blocage.test.jsx`, `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.refus_geste.test.jsx` (+1) |
| `erreur-piece-recue` | `features/crm/relances/PanneauPiece.jsx` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `erreur-raison-attente` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.ciq509.test.jsx` |
| `erreur-rappel-le` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `erreur-report-date` | `features/crm/relances/PanneauReporter.jsx` | 1 | `pages/RelancesDuJourWidget.suivi_blocage.test.jsx`, `relances/RelanceEtapeRow.refus_geste.test.jsx`, `relances/RelanceEtapeRow.test.jsx` |
| `frein-principal` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `glissement-plan` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `glissement-plan` | `features/crm/relances/PanneauReporter.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `motif-perte` | `features/crm/relances/PanneauFait.jsx` | 1 | `e2e/acceptation/aerr2.spec.js` |
| `motif-perte-aucun` | `features/crm/relances/PanneauFait.jsx` | 1 | `e2e/acceptation/aerr2.spec.js`, `relances/RelanceEtapeRow.motifs_chargement.test.jsx` |
| `motif-perte-illisibles` | `features/crm/relances/PanneauFait.jsx` | 1 | `e2e/acceptation/aerr2.spec.js`, `relances/RelanceEtapeRow.motifs_chargement.test.jsx` |
| `ne-parle-que-darija` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `ouvrir-messagerie` | `features/crm/relances/TexteDeTouche.jsx` | 1 | `e2e/suivi-commercial.spec.js`, `relances/RelanceEtapeRow.ciq507.test.jsx` |
| `panneau-piece-recue` | `features/crm/relances/PanneauPiece.jsx` | 1 | `relances/parcours.test.jsx` |
| `preference-contact` | `features/crm/relances/EnteteEtape.jsx` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `proposition-perdu-junk` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `raison-appeler` | `features/crm/relances/BarreGestes.jsx` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `raison-attente` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.ciq509.test.jsx` |
| `raison-confirmer` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `raison-whatsapp` | `features/crm/relances/BarreGestes.jsx` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `rappel-message-ouvert` | `features/crm/relances/PanneauFait.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.rlc3.test.jsx` |
| `relance-etape-row` | `features/crm/relances/RelanceEtapeRow.jsx` | 1 | `e2e/acceptation/aerr2.spec.js`, `pages/CrmCockpit.test.jsx`, `pages/RelancesDuJourWidget.file.test.jsx` (+5) |
| `reponse-en-avance` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx`, `relances/RelanceEtapeRow.test.jsx` |
| `sous-reponses-*` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx`, `relances/parcours.test.jsx` |
| `suite-piece-recue` | `features/crm/relances/PanneauPiece.jsx` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `suite-reponse` | `features/crm/relances/PanneauFait.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx`, `relances/suite.test.jsx` |
| `suite-sauter` | `features/crm/relances/PanneauReporter.jsx` | 1 | `pages/RelancesDuJourWidget.suivi_blocage.test.jsx`, `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.refus_geste.test.jsx` (+1) |
| `texte-touche` | `features/crm/relances/TexteDeTouche.jsx` | 1 | `e2e/suivi-commercial.spec.js`, `relances/PanneauScriptAppel.test.jsx`, `relances/RelanceEtapeRow.canaux.test.jsx` |
| `texte-touche-contenu` | `features/crm/relances/TexteDeTouche.jsx` | 1 | `relances/PanneauScriptAppel.test.jsx`, `relances/RelanceEtapeRow.cad176.test.jsx`, `relances/RelanceEtapeRow.canaux.test.jsx` (+1) |
| `texte-touche-destinataire` | `features/crm/relances/TexteDeTouche.jsx` | 1 | `relances/RelanceEtapeRow.cad176.test.jsx` |
| `texte-touche-objet` | `features/crm/relances/TexteDeTouche.jsx` | 1 | `e2e/suivi-commercial.spec.js`, `relances/RelanceEtapeRow.ciq507.test.jsx` |
| `texte-touche-pdf` | `features/crm/relances/TexteDeTouche.jsx` | 1 | `relances/RelanceEtapeRow.ciq507.test.jsx` |
| `touche-en-avance` | `features/crm/relances/BarreGestes.jsx` | 1 | `pages/RelancesDuJourWidget.test.jsx`, `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.test.jsx` |
| `veille-proposee` | `features/crm/relances/PanneauReporter.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `visite-infos` | `features/crm/relances/EnteteEtape.jsx` | 1 | `relances/RelanceEtapeRow.visite_infos.test.jsx` |

## ToucheMessageDialog.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `crochets-a-completer` | `features/crm/relances/ToucheMessageDialog.jsx` | 1 | `relances/ToucheMessageDialog.test.jsx` |
| `enregistrer-langue-client` | `features/crm/relances/ToucheMessageDialog.jsx` | 1 | `relances/ToucheMessageDialog.test.jsx` |
| `preuve-manquante` | `features/crm/relances/ToucheMessageDialog.jsx` | 1 | `relances/ToucheMessageDialog.test.jsx` |
| `repli-langue` | `features/crm/relances/ToucheMessageDialog.jsx` | 1 | `relances/ToucheMessageDialog.test.jsx` |
| `script-vocal` | `features/crm/relances/ToucheMessageDialog.jsx` | 1 | `relances/ToucheMessageDialog.test.jsx` |
| `touche-appel-dialogue` | `features/crm/relances/ToucheMessageDialog.jsx` | 1 | `relances/ToucheMessageDialog.test.jsx` |

## CockpitEquipePage.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `cockpit-periode` | `pages/crm/CockpitEquipePage.jsx` | 1 | `e2e/acceptation/aerr2.spec.js` |
| `cockpit-total-objectifs` | `features/crm/relances/equipe/TableauxEquipe.jsx` | 1 | `pages/parametres/EquipeTerrainSection.test.jsx` |

## ControleSuiviPanel.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `controle-aide-*` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-bascule-detail` | `pages/crm/ControleSuiviPanel.jsx` | 1 | `e2e/acceptation/aana8.spec.js`, `e2e/acceptation/aerr8.spec.js` |
| `controle-comment-lire` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-commercial-actif` | `pages/crm/ControleSuiviPanel.jsx` | 1 | `e2e/acceptation/aerr8.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-comparaison` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `e2e/acceptation/aerr8.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-detail` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-detail-corps` | `pages/crm/ControleSuiviPanel.jsx` | 1 | `e2e/acceptation/aerr8.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-erreur-autre` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-erreur-jours` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-erreur-owner` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-erreur-segment` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-exception-*` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `e2e/acceptation/cadv2.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-exception-ligne` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `e2e/acceptation/cadv2.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-exceptions` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-frise` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx`, `pages/CrmCockpit.test.jsx` |
| `controle-jour-*` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-jour-annulees` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-jour-ligne` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-jour-liste` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-lecture-*` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-legende` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-ligne-etiquette` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-panne` | `pages/crm/ControleSuiviPanel.jsx` | 1 | `e2e/acceptation/aerr8.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-pas-a-jour` | `pages/crm/ControleSuiviPanel.jsx` | 1 | `e2e/acceptation/aerr2.spec.js`, `e2e/acceptation/aerr8.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-phrase-periode` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-premier-contact` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-reste-*` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-resultats` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `e2e/acceptation/aana8.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-segment-actif` | `pages/crm/ControleSuiviPanel.jsx` | 1 | `e2e/suivi-agricole.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-selecteurs` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `e2e/acceptation/aana8.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-seuils` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-squelette` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-squelette-detail` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-suivi-panel` | `pages/crm/ControleSuiviPanel.jsx` | 1 | `e2e/acceptation/aerr8.spec.js`, `e2e/suivi-agricole.spec.js`, `pages/ControleSuiviPanel.test.jsx` (+1) |
| `controle-total-*` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `e2e/acceptation/cadv2.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `controle-type-*` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `controle-verdict` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `e2e/acceptation/aerr2.spec.js`, `e2e/acceptation/aerr8.spec.js`, `pages/ControleSuiviPanel.test.jsx` (+1) |

## CrmCockpit.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `chaine-commerciale-panel` | `pages/crm/CrmCockpit.jsx` | 1 | `pages/CrmCockpit.test.jsx` |
| `chaine-total-*` | `pages/crm/CrmCockpit.jsx` | 1 | `pages/CrmCockpit.test.jsx` |
| `chaine-tuile-*` | `pages/crm/CrmCockpit.jsx` | 1 | `pages/CrmCockpit.test.jsx` |
| `cockpit-controle-suivi` | `pages/crm/CrmCockpit.jsx` | 1 | `pages/CrmCockpit.test.jsx` |
| `cockpit-file` | `pages/crm/CrmCockpit.jsx` | 1 | `pages/CrmCockpit.test.jsx` |
| `crm-cockpit-stats` | `pages/crm/CrmCockpit.jsx` | 1 | `pages/CrmCockpit.test.jsx` |

## KpiRelancesPanel.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `kpi-relances-panel` | `pages/crm/KpiRelancesPanel.jsx` | 1 | `pages/CrmCockpit.test.jsx` |

## ListeFroideCard.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `liste-froide-card` | `pages/crm/ListeFroideCard.jsx` | 1 | `pages/CrmCockpit.test.jsx` |
| `liste-froide-ouverts` | `pages/crm/ListeFroideCard.jsx` | 1 | `pages/PlacementAnciensLeadsCard.test.jsx` |
| `liste-froide-succes` | `pages/crm/ListeFroideCard.jsx` | 1 | `pages/PlacementAnciensLeadsCard.test.jsx` |
| `liste-froide-vivier` | `pages/crm/ListeFroideCard.jsx` | 1 | `pages/PlacementAnciensLeadsCard.test.jsx` |

## PlacementAnciensLeadsCard.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `placement-anciens-leads-card` | `pages/crm/PlacementAnciensLeadsCard.jsx` | 1 | `pages/CrmCockpit.test.jsx`, `pages/PlacementAnciensLeadsCard.test.jsx` |

## RelancesDuJourWidget.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `ordre-file` | `features/crm/relances/BandeauNouveautes.jsx` | 1 | `pages/RelancesDuJourWidget.file.test.jsx` |
| `rappels-manuels` | `features/crm/relances/RappelsManuels.jsx` | 1 | aucun (zone nommée) |
| `bandeau-geste` | `features/crm/relances/BandeauAnnuler.jsx` | 1 | `pages/RelancesDuJourWidget.file.test.jsx` |
| `echec-ligne` | `features/crm/relances/LigneSuivi.jsx` | 1 | `pages/RelancesDuJourWidget.file.test.jsx`, `pages/RelancesDuJourWidget.test.jsx`, `pages/RelancesDuJourWidget.suivi_blocage.test.jsx`, `pages/RelancesSuiviPage.test.jsx` |
| `cad50-arreter-motif` | `features/crm/relances/ArretCadenceChamps.jsx` | 1 | `pages/RelancesDuJourWidget.file.test.jsx`, `pages/RelancesSuiviPage.test.jsx` |
| `cad99-cadences-echues` | `pages/crm/RelancesDuJourWidget.jsx` | 1 | `pages/RelancesDuJourWidget.cad99.test.jsx`, `pages/RelancesDuJourWidget.file.test.jsx` |
| `file-filtre-vide` | `pages/crm/RelancesDuJourWidget.jsx` | 1 | `pages/RelancesDuJourWidget.file.test.jsx` |
| `file-pas-a-jour` | `pages/crm/RelancesDuJourWidget.jsx` | 1 | `e2e/acceptation/aerr2.spec.js`, `pages/RelancesDuJourWidget.test.jsx` |
| `file-progression` | `pages/crm/RelancesDuJourWidget.jsx` | 1 | `pages/RelancesDuJourWidget.file.test.jsx` |
| `file-vide` | `pages/crm/RelancesDuJourWidget.jsx` | 1 | `pages/RelancesDuJourWidget.file.test.jsx` |
| `relances-du-jour-widget` | `pages/crm/RelancesDuJourWidget.jsx` | 1 | `e2e/acceptation/aerr2.spec.js`, `e2e/acceptation/cadv2.spec.js`, `pages/RelancesDuJourWidget.file.test.jsx` |

## RelancesEquipePanel.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `equipe-barres` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `equipe-legende-commercial` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `equipe-legende-jours` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `equipe-ligne-*` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `equipe-tuile-a-temps` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `equipe-tuile-attente` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `equipe-tuile-reportees` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `equipe-tuile-retard` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `equipe-tuiles` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `equipe-vide` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `relances-equipe-panel` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |

## RelancesSuiviPage.jsx

| Accroche | Fichier | Fois | Lu par |
|---|---|---|---|
| `aide-incoherents` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `mesure-attentes-par-raison` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `mesure-cadence-panel` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `mesure-delais-signature` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `mesure-gestes-appareil` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `mesure-joints-par-creneau` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `mesure-par-segment` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx`, `pages/RelancesSuiviPage.test.jsx` |
| `mesure-segment-*` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `mesure-taux-joint` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `mesure-touches-converties` | `features/crm/relances/MesureCadence.jsx` | 1 | `pages/RelancesSuiviPage.cad100.test.jsx` |
| `suivi-pas-a-jour` | `pages/crm/RelancesSuiviPage.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |

## Identifiants

| Accroche | Fragment attendu | Fichier | Fois | Lu par |
|---|---|---|---|---|
| `pv-date-prevue` | `id="pv-date-prevue"` | `features/crm/relances/PlanifierVisiteModal.jsx` | 1 | `e2e/agricole-lead-point-eau.spec.js`, `e2e/helpers.js`, `relances/PlanifierVisiteModal.test.jsx` |
| `liste-froide-nombre-aide` | `id="liste-froide-nombre-aide"` | `pages/crm/ListeFroideCard.jsx` | 1 | `pages/PlacementAnciensLeadsCard.test.jsx` |
| `liste-froide-motif` | `id="liste-froide-motif"` | `pages/crm/ListeFroideCard.jsx` | 1 | `pages/PlacementAnciensLeadsCard.test.jsx` |
| `suivi-liste` | `id="suivi-liste"` | `pages/crm/RelancesSuiviPage.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |

## Attributs

| Accroche | Fragment attendu | Fichier | Fois | Lu par |
|---|---|---|---|---|
| `geste-* (data-aide)` | `` `geste-${cle}` `` | `features/crm/relances/RelanceEtapeRow.jsx` | 1 | `relances/RelanceEtapeRow.test.jsx` |
| `geste-noter-appel` | `data-aide={ancre('noter-appel')}` | `features/crm/relances/BarreGestes.jsx` | 1 | `e2e/prise-en-main-parcours.spec.js`, `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.test.jsx` |
| `geste-envoyer-whatsapp` | `ancre('envoyer-whatsapp')` | `features/crm/relances/BarreGestes.jsx` | 1 | `e2e/prise-en-main-parcours.spec.js`, `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.test.jsx` |
| `geste-envoyer-whatsapp` | `ancre('envoyer-whatsapp')` | `features/crm/relances/RelanceEtapeRow.jsx` | 1 | `e2e/prise-en-main-parcours.spec.js`, `pages/RelancesSuiviPage.test.jsx`, `relances/RelanceEtapeRow.test.jsx` |
| `geste-fixer-rappel` | `data-aide={ancre('fixer-rappel')}` | `features/crm/relances/BarreGestes.jsx` | 1 | `e2e/prise-en-main-parcours.spec.js`, `relances/RelanceEtapeRow.test.jsx` |
| `geste-planifier-visite` | `'geste-planifier-visite'` | `features/crm/relances/PlanifierVisiteModal.jsx` | 1 | `relances/PlanifierVisiteModal.test.jsx` |
| `data-niveau` | `data-niveau={` | `features/crm/relances/controle/BandeauControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `data-etat` | `data-etat={` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `data-serie` | `data-serie={` | `pages/crm/RelancesEquipePanel.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |

## Classes

| Accroche | Fragment attendu | Fichier | Fois | Lu par |
|---|---|---|---|---|
| `border-dashed` | `'border-dashed'` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `ring-2` | `'ring-2 ` | `features/crm/relances/controle/ListesControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `is-invalid` | `is-invalid` | `features/crm/relances/PanneauFait.jsx` | 5 | `relances/RelanceEtapeRow.test.jsx` |
| `overflow-x-auto` | `"overflow-x-auto"` | `features/crm/relances/MesureCadence.jsx` | 2 | `pages/RelancesSuiviPage.test.jsx` |
| `md:grid-cols-2` | `md:grid-cols-2` | `pages/crm/CrmCockpit.jsx` | 1 | `pages/CrmCockpit.test.jsx` |

## Clés de stockage

| Accroche | Fragment attendu | Fichier | Fois | Lu par |
|---|---|---|---|---|
| `taqinor.relance.appel` | `taqinor.relance.appel` | `features/crm/relances/appelPasse.js` | 1 | `relances/LigneSuivi.test.jsx` |
| `taqinor.relance.brouillon.<id> (session)` | `` `taqinor.relance.brouillon.${id}` `` | `features/crm/relances/brouillonTouche.js` | 1 | `relances/RelanceEtapeRow.canaux.test.jsx` |
| `crm.cockpit.controle.detail (local)` | `'crm.cockpit.controle.detail'` | `pages/crm/ControleSuiviPanel.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `crm.priseEnMainFermee.<compte> (session)` | `` `crm.priseEnMainFermee.${compte}` `` | `pages/crm/RelancesSuiviPage.jsx` | 1 | aucun test (clé de stockage du code) |

## Événements

| Accroche | Fragment attendu | Fichier | Fois | Lu par |
|---|---|---|---|---|
| `relances:montrer-exemple (nom)` | `'relances:montrer-exemple'` | `features/onboarding/priseEnMain/commun.js` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `relances:montrer-exemple (écoute)` | `addEventListener(MONTRER_EXEMPLE` | `pages/crm/RelancesSuiviPage.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `priseEnMain:copie` | `'priseEnMain:copie'` | `features/onboarding/priseEnMain/copieLocale.js` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `taqinor:auth-logout` | `'taqinor:auth-logout'` | `providers/session-bridge.js` | 1 | `pages/RelancesSuiviPage.test.jsx` |

## Adresses et paramètres d’URL

| Accroche | Fragment attendu | Fichier | Fois | Lu par |
|---|---|---|---|---|
| `/crm/relances` | `path: '/crm/relances'` | `features/crm/module.config.jsx` | 1 | `e2e/mobile.spec.js`, `e2e/prise-en-main-parcours.spec.js`, `pages/ControleSuiviPanel.test.jsx` |
| `/crm/cockpit` | `path: '/crm/cockpit',` | `features/crm/module.config.jsx` | 1 | `e2e/mobile.spec.js`, `e2e/suivi-agricole.spec.js`, `pages/CrmCockpit.test.jsx` |
| `/crm/cockpit-equipe` | `path: '/crm/cockpit-equipe'` | `features/crm/module.config.jsx` | 1 | `e2e/acceptation/aerr2.spec.js` |
| `?statut=` | `searchParams.getAll('statut')` | `pages/crm/RelancesSuiviPage.jsx` | 1 | `pages/RelancesSuiviPage.test.jsx` |
| `/crm/relances (lien du contrôle)` | `to="/crm/relances"` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `/crm/leads?lead= (contrôle)` | `` `/crm/leads?lead=${leadId}` `` | `features/crm/relances/controle/DetailControle.jsx` | 1 | `pages/ControleSuiviPanel.test.jsx` |
| `/crm/leads?lead= (cockpit)` | `` `/crm/leads?lead=${lead.id}` `` | `pages/crm/CrmCockpit.jsx` | 2 | `pages/CrmCockpit.test.jsx` |
| `/crm/leads?lead= (file du jour)` | `` `/crm/leads?lead=${ligne.lead_id}` `` | `pages/crm/RelancesDuJourWidget.jsx` | 1 | `pages/RelancesDuJourWidget.cad99.test.jsx` |
| `/ventes/devis/nouveau?lead=` | `` `/ventes/devis/nouveau?lead=${ `` | `features/crm/relances/BarreGestes.jsx` | 2 | `relances/RelanceEtapeRow.devis_actionnable.test.jsx` |
| `/ventes/devis?devis=` | `` `/ventes/devis?devis=${etape.devis}` `` | `features/crm/relances/PanneauFait.jsx` | 2 | `relances/RelanceEtapeRow.test.jsx` |
| `/visites/<id>` | `` `/visites/${etape.visite_id}` `` | `features/crm/relances/EnteteEtape.jsx` | 2 | `relances/RelanceEtapeRow.visite_infos.test.jsx` |
| `/parametres` | `LIEN_CATALOGUE_REALISATIONS = '/parametres'` | `features/crm/relances/ToucheMessageDialog.jsx` | 1 | `relances/ToucheMessageDialog.test.jsx` |

## Où sont passés les gestes de l'ancienne file (L5S-185)

Comparé au code d'avant la refonte (`f32fa7305d`, `RelancesDuJourWidget.jsx` et `RelanceEtapeRow.jsx`), relu par un
agent neuf le 01/01/2027. « Ouverte » : visible après avoir déplié la ligne. « … » : texte à l'écran.

| Ancien geste, filtre ou lien | Où il est maintenant | État |
|---|---|---|
| « Maintenant », « Demain », « 7 jours » | les mêmes, sous la file (la maquette ne les met pas en tête) | déplacé (L5S-286) |
| Phrase d'aide de la période | nulle part dans le cockpit ; aucun geste perdu | retirée, décidé : aucune exigence ne la cite |
| « Voir le suivi », « Déléguer mes fiches » | sous la file | déplacé (L5S-286) |
| « n traitées aujourd'hui », jauge | « Fait aujourd'hui », bandeau | déplacé (L5S-147) |
| « n cadences échues à clore », seuil en jours | « n suivis en retard à clore », même seuil | renommé (L5S-239) |
| Liste « Faite / Sautée » avec « Annuler » | « Dernier geste » et « Fait aujourd'hui » | déplacé (L5S-146, L5S-147) |
| « Pas à jour », « Réessayer », « Voir demain » | les mêmes | là |
| Filtres « Tout », « Appels », « Messages », « Tâches » | les mêmes, plus « E-mails » | là (L5S-135) |
| « Arrêter la cadence », motif obligatoire | « ⋯ », « Arrêter le suivi » | renommé (L5S-139, L5S-239) |
| Aperçu WhatsApp, langue, envoi | le même | là |
| Nom du lead, qui ouvre la fiche | « Ouvrir la fiche », ouverte | déplacé (L5S-140) |
| Responsable, canal, priorité, langue, famille, « Junk », score | ouverte | déplacé (L5S-140) |
| « Reportée n fois » | ouverte | déplacé (L5S-140) |
| « En retard · heure » | « n j », ou « En retard, prévue … » | remplacé (L5S-138, L5S-292) |
| « Visite prévue le … », « Ouvrir le retour » | ouverte | déplacé |
| « Joint par écrit uniquement » | ouverte ; au téléphone « Appeler » ouvre alors la ligne au lieu de composer | rétabli (L5S-185) |
| « Proposer la visite », « Planifier la visite » | ouverte | déplacé |
| « Script d'appel », « Composer le numéro », « Saisir l'issue de l'appel » | ouverte ; « Appeler » y mène | déplacé |
| Texte de l'e-mail, « Copier » | ouverte | déplacé |
| « Appeler », « WhatsApp », « E-mail » | la ligne montre celui de l'étape, les autres ouverte | là (L5S-139) |
| « Reporter », « Décaler », « Mettre en veille » | les mêmes, avec des jours à toucher | là (L5S-150, L5S-151) |
| Veille de plus d'un mois : « le suivi est arrêté et un réveil est daté » | « Dernier geste » | rétabli (L5S-185) |
| « Pièce reçue », « Créer le devis » | ouverte | déplacé |
| « Sauter », avec sa note | « ⋯ » ou ouverte | là |
| « Fait » et toutes ses réponses | « Pas joint », « Sans réponse », « Il a répondu » sur la ligne ; « Fait » ouverte | déplacé (L5S-139 à 144) |
| « Marquer le devis accepté », motifs, note, « Rappeler le » | panneau « Fait » | là |
| Panneau « Pièce » : facture, adresse, localisation, fichier | le même | là |

### Les filtres de l'ancienne page `/crm/relances`

Comparé à `RelancesSuiviPage.jsx` au même code d'avant (`f32fa7305d`). L'adresse `?statut=` garde son effet.

| Ancien filtre | Où il est maintenant | État |
|---|---|---|
| « Aujourd'hui + retard », « Demain », « 7 prochains jours » | les mêmes onglets, en tête de file | là |
| « 7 derniers jours » | le même onglet | là |
| Cases « À faire », « En retard », « Faites », « Sautées », avec leurs comptes | menu « Afficher » | déplacé |
| « Annulées (moteur) » | « Annulées automatiquement », menu « Afficher » | renommé (L5S-239) |
| « Tout afficher » | bas du menu « Afficher », dès qu'une case est cochée | déplacé |
| « Responsable » : « Moi », « Toute l'équipe », une personne | la même liste, en tête de file ; sous la file au téléphone | là |
| « Déléguer » | à côté de « Responsable » | là |

## Où est passé l'ancien bloc d'équipe (L5S-168)

L'ancien bloc « Vue d'équipe » (`RelancesEquipePanel.jsx`, même code d'avant) était sur `/crm/relances`. Il est maintenant sur
`/crm/cockpit-equipe` ; depuis l'ancienne adresse, la pièce « Équipe » y mène par « Ouvrir ».

| Ancien geste ou nombre | Où il est sur `/crm/cockpit-equipe` | État |
|---|---|---|
| Choix « 7 jours », « 14 jours », « 30 jours » | tête de la « Vue d'équipe » | là |
| « En retard maintenant » | tuile de la « Vue d'équipe », et colonne « En retard » d'« Aujourd'hui » | là |
| « À temps », et la période précédente | tuile de la « Vue d'équipe » ; sous le seuil de cas, le compte au lieu du pourcentage | là (L5S-164) |
| « Reportées », sur les étapes jugées | tuile de la « Vue d'équipe » | là |
| « Tâches en attente » | tuile de la « Vue d'équipe » | là |
| « Par commercial » : une barre par personne, à temps, en retard, aujourd'hui | la même barre, même ordre servi | là |
| Toucher un nom : la file de cette personne seule | le même nom ouvre ses retards sur la page ; la file d'une personne se choisit par « Responsable » sur `/crm/relances` | remplacé (L5S-170) |
| « Jour par jour » et son tableau équivalent | bas de la « Vue d'équipe » | là |
