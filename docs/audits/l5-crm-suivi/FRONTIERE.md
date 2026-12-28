# Frontière — les fichiers de la session « suivi commercial »

Écrit le 27/12/2026, avant tout code, sur `main` à 11dee73e6c. Deux sessions travaillent le CRM : « fiche et liste » (partie 1)
et celle-ci (partie 2). Règle : un fichier n'a qu'une session. Un fichier que les deux doivent modifier revient à la session
« fiche ». Les réservations (`scripts/plan_claims.py`) se prennent par plan ou par app entière, pas par fichier : cette
session ne réserve donc PAS `app:crm` (la session « fiche » doit pouvoir la tenir) ; cette liste tient lieu de réservation
fichier par fichier, et le plan de tâches du suivi sera réservé à part quand il existera.

## À moi — serveur (`backend/django_core/apps/crm/`)
- `cadence_absence.py` (79 lignes)
- `cadence_config.py` (218 lignes)
- `cadence_filet.py` (1298 lignes)
- `cadence_messages.py` (1642 lignes)
- `cadence_placement.py` (889 lignes)
- `cadence_plan.py` (1997 lignes)
- `cadence_reperes.py` (654 lignes)
- `cadence_reponses.py` (1983 lignes)
- `cadence_reveil_saison.py` (268 lignes)
- `cadence_selectors.py` (1693 lignes)
- `cadence_signaux.py` (945 lignes)
- `cadence_temps.py` (559 lignes)
- `cadence_touche.py` (742 lignes)
- `cadence_views.py` (2010 lignes)
- `cadence_visite.py` (925 lignes)
- `cockpit_equipe.py` (414 lignes)
- `cockpit_oracle_outils.py` (510 lignes)
- `controle_suivi.py` (1129 lignes)
- `delegation.py` (154 lignes)
- `liste_froide.py` (389 lignes)
- `mesure_cadence.py` (1046 lignes)
- `panneau_appel.py` (993 lignes)
- `parcours_suivi_outils.py` (1195 lignes)
- `receivers_cadence.py` (658 lignes)
- `serializers_cadence.py` (568 lignes)
- `suite_touche.py` (1261 lignes)
- dossier `parcours/` : PA1.json 

Contrats (`contract_samples/`) du suivi :
- `assistant_a_relancer.json`
- `cadences_echues.json`
- `chaine_commerciale.json`
- `cockpit_equipe.json`
- `controle_suivi.json`
- `experiences_cadence.json`
- `journal_relance.json`
- `kpi_cadences.json`
- `lead_relance_heure.json`
- `lead_relance_initialiser.json`
- `liste_froide.json`
- `mesure_cadence.json`
- `panneau_appel.json`
- `relance_etape_message.json`
- `relance_etape_v2.json`
- `relance_etapes_suivi.json`
- `relance_piece_recue.json`

## À moi — tests du serveur
- `tests_agr_mesure_segment.py`
- `tests_cad111_message_visite_trace.py`
- `tests_cad116_digest_matin.py`
- `tests_cad118_outcome_touche.py`
- `tests_cad119_date_odoo.py`
- `tests_cad11_numero_invalide.py`
- `tests_cad130_touche_par_signal.py`
- `tests_cad131_premier_contact_etabli.py`
- `tests_cad133_score_comportement.py`
- `tests_cad134_meta_timeline.py`
- `tests_cad135_signal_friction.py`
- `tests_cad136_signaux_client.py`
- `tests_cad175_segments.py`
- `tests_cad176_relance_email.py`
- `tests_cad178_gestes_appareil.py`
- `tests_cad17_parite_promesse_effet.py`
- `tests_cad51_relancer_confirmation.py`
- `tests_cad75_cadences_echues.py`
- `tests_cadx_cadence_unique.py`
- `tests_ciq_mesure_segment.py`
- `tests_cockpit_controle.py`
- `tests_cockpit_echeance_traitee.py`
- `tests_cockpit_file.py`
- `tests_cockpit_gardes.py`
- `tests_cockpit_mesure_barreaux.py`
- `tests_cockpit_scenario.py`
- `tests_cockpit_touche_servie.py`
- `tests_cockpit_traces.py`
- `tests_mry0_arrivee_leads.py`
- `tests_mry10_journal_rappel.py`
- `tests_mry11_fin_cadence.py`
- `tests_mry13_message_touche.py`
- `tests_mry17_notifications.py`
- `tests_mry19_premier_contact.py`
- `tests_mry20_tentatives.py`
- `tests_mry21_kpi_cadences.py`
- `tests_mry22_motif_obligatoire.py`
- `tests_mry23_reprise.py`
- `tests_mry2_seeds.py`
- `tests_mry30_suivi_placement.py`
- `tests_mry34_filet_joint.py`
- `tests_mry5_relance_v2.py`
- `tests_mry6_demarrage_auto.py`
- `tests_mry7_apres_devis.py`
- `tests_mry8_fenetres_appel.py`
- `tests_mry9_arrets.py`
- `tests_param_cadence_moteur.py`
- `tests_param_cadence_relance_etape.py`
- `tests_param_cadence_suites.py`
- `tests_parcours_suivi.py`
- `tests_relance_foundation.py`
- `tests_rlc1_annuler_touche.py`
- `tests_rlc2_journal_relance.py`
- `tests_rlc3_message_ouvert.py`
- `tests_suivi_e10_creneau_convenu.py`
- `tests_suivi_e11_rappel_convenu_sans_reponse.py`
- `tests_suivi_e12_planifier_sans_reponse.py`
- `tests_suivi_e13_devis_modifie_envoye.py`
- `tests_suivi_e14_table_reponses.py`
- `tests_suivi_e15_deuxieme_affaire.py`
- `tests_suivi_e16_joint_telephone.py`
- `tests_suivi_e17_dernier_reveil_rappel.py`
- `tests_suivi_e18_planifier_clot_la_touche.py`
- `tests_suivi_e19_parquer_au_froid.py`
- `tests_suivi_e1_visite_ne_bloque_plus.py`
- `tests_suivi_e20_veille_sans_reveil.py`
- `tests_suivi_e21_arret_annule_le_rdv.py`
- `tests_suivi_e22_derniere_touche_suivi.py`
- `tests_suivi_e23_derniere_touche_contact.py`
- `tests_suivi_e24_deuxieme_affaire_rappel.py`
- `tests_suivi_e25_derniere_touche_suivi_rappel_decision.py`
- `tests_suivi_e26_deuxieme_affaire_froid.py`
- `tests_suivi_e2_decider_la_suite.py`
- `tests_suivi_e3_rappel_sur_visite.py`
- `tests_suivi_e4_visite_abandonnee.py`
- `tests_suivi_e5_replanifier_visite.py`
- `tests_suivi_e6_suivi_sans_devis_erp.py`
- `tests_suivi_e7_sauter_devis.py`
- `tests_suivi_e8_touche_deja_traitee.py`
- `tests_suivi_e9_prochaine_touche_nommee.py`
- `tests_visite_cadence.py`
- `tests_visite_cadence_api.py`

## À moi — écran (`frontend/src/`)
- tout `features/crm/relances/` (40 fichiers, dont `parcours_suivi.json`, la table du parcours)
- `pages/crm/CockpitEquipePage.jsx`
- `pages/crm/CockpitEquipePage.test.jsx`
- `pages/crm/ControleSuiviPanel.jsx`
- `pages/crm/ControleSuiviPanel.test.jsx`
- `pages/crm/CrmCockpit.jsx`
- `pages/crm/CrmCockpit.test.jsx`
- `pages/crm/KpiRelancesPanel.jsx`
- `pages/crm/KpiRelancesPanel.mry21f.test.jsx`
- `pages/crm/ListeFroideCard.jsx`
- `pages/crm/PlacementAnciensLeadsCard.jsx`
- `pages/crm/PlacementAnciensLeadsCard.test.jsx`
- `pages/crm/RelancesDuJourWidget.cad50.test.jsx`
- `pages/crm/RelancesDuJourWidget.cad99.test.jsx`
- `pages/crm/RelancesDuJourWidget.file.test.jsx`
- `pages/crm/RelancesDuJourWidget.jsx`
- `pages/crm/RelancesDuJourWidget.suivi_blocage.test.jsx`
- `pages/crm/RelancesDuJourWidget.test.jsx`
- `pages/crm/RelancesEquipePanel.jsx`
- `pages/crm/RelancesSuiviPage.cad100.test.jsx`
- `pages/crm/RelancesSuiviPage.cad50.test.jsx`
- `pages/crm/RelancesSuiviPage.jsx`
- `pages/crm/RelancesSuiviPage.test.jsx`
- `pages/crm/ToucheMessageDialog.jsx`
- `pages/crm/ToucheMessageDialog.mry14.test.jsx`
- `pages/crm/controleSuiviTexte.js`
- `pages/crm/controleSuiviTexte.test.js`

## Pas à moi (lecture seule) — session « fiche et liste »
`apps/crm/models.py`, `models_cadence.py` (modèles), toutes les migrations du CRM, `views.py`, `leads_views.py`,
`serializers.py`, `urls.py`, `services.py`, `selectors.py`, `receivers.py`, `tasks.py`, `fiche_funnel.py`, `signaux.py`,
`frontend/src/features/crm/workspace/` (la fiche, dont `CadenceFrise.jsx` qui embarque ma ligne d'étape),
`features/crm/stages.js`, `crmSlice.js`, `api/` partagé, la liste des leads.
Pas à moi non plus : `webhooks.py`, `dispatch.py`, `dispatch_views.py` et toute l'entrée des leads ; `views_visite.py` et
les visites (L5 déjà fait) ; `assistant_touches.py` et `features/ia/cartes/CarteTouche.jsx` (copilote), `apps/parametres/`.

## À confirmer avec la session « fiche » (personne n'y touche avant accord)
- `tests_cad49_relance_en_masse.py`, `tests_cad105_sync_odoo_cadence.py`, `tests_cad106_fusion_relances.py`,
  `tests_cad136_signaux_client.py`, `tests_cad176_relance_email.py` : tests du suivi qui passent par des gestes de la fiche.
- `tests_services_split_golden.py` et son golden : il fige l'empreinte de 665 noms, dont 429 du suivi. Tout déplacement de
  mon côté oblige à le mettre à jour : fichier commun, donc à la session « fiche » sauf accord écrit pour que chaque
  session mette à jour SES lignes.
- `scripts/` : une dizaine de gardes citent des chemins de fichiers du suivi (liste dans `comprendre/01-moteur-serveur.md` §10).

## Demandes à la session « fiche » (rien n'est construit dessus avant sa fusion sur main)
Aucune n'est bloquante pour les premiers lots : la restructuration commence par les fichiers ci-dessus seulement.
| # | Quoi | Pourquoi | Pour quand |
|---|---|---|---|
| D1 | `views.py` : sortir `_annoter_prochaine_touche` (tri « prochaine touche ») vers un sélecteur du suivi | la même règle est écrite 8 fois ; une seule source | avant le lot qui unifie ce tri |
| D2 | `views.py` : le report de la touche écrit deux fois (fiche, journal d'appel) → un seul appel au service du suivi | doublon | même lot que D1 |
| D3 | `leads_views.py` : `stage='NEW'` en dur → `STAGES.py` ; routes liste froide et délégation à déplacer vers les vues du suivi | règle du dépôt ; rangement | quand elle touche ce fichier |
| D4 | `services.py` / `selectors.py` : retirer les ré-exports de noms morts du suivi une fois ces noms supprimés chez moi | façades | après mon lot « code mort » |
| D5 | `tasks.py` : le plafond `REVEILS_SAISONNIERS_LIMITE_PAR_PASSAGE` lu par `cadence_plan.py` (import à l'envers) → le déclarer côté suivi | sens des dépendances | sans urgence |
| D6 | `tests_services_split_golden.py` : convenir de qui met à jour le golden à chaque déplacement | sinon chaque lot des deux sessions se marche dessus | AVANT mon premier lot de déplacement |
| D7 | Me transmettre ses standards écrits (Django, DRF, React, Celery) pour que tout le CRM suive les mêmes | consigne de Reda | avant que j'écrive les miens |

## Réponse de la session « fiche » (27/12/2026 au soir) — accord
- Partage des fichiers accepté tel qu'écrit. Elle prévient AVANT tout lot qui change les props de `RelanceEtapeRow` dans
  `CadenceFrise.jsx`.
- **D6 réglé** : chaque session ne met à jour que les lignes des noms qu'elle déplace dans `tests_services_split_golden.py`,
  dans son propre lot, et prévient l'autre à la fusion. En cas de conflit, celle qui fusionne en second refait SES lignes
  par-dessus `main`, jamais « theirs » sur tout le fichier. Même règle pour `golden/scission_crm/` (un json par surface).
  Un pur déplacement ne re-capture jamais l'empreinte d'un nom qu'il ne déplace pas.
- **D7** : standards pas encore arrêtés. Brouillon : `origin/claude/loving-mclaren-fe7288`,
  `docs/audits/l5-crm-fiche/recherche/standards-code.md` ; version retenue à venir :
  `docs/audits/l5-crm-fiche/STANDARDS-CODE.md`. Il ne couvre pas Celery : à moi de lui proposer les règles des tâches
  planifiées. Choix déjà fermes chez elle : modules frères `models_<x>.py` + ré-export (pas de paquet `models/`) ; jamais
  de champ existant de `Lead` déplacé vers un mixin ; un test qui lit le code source n'est supprimé que dans le commit de
  son remplaçant de comportement ; jamais rangement et changement de comportement dans le même lot.
- D1 à D5 notés dans ses lots ; pour D1, D2, D5 je lui donne le nom exact du sélecteur ou service du suivi dès qu'il existe.
- Tests à cheval : elle garde `tests_cad49_relance_en_masse` et `tests_cad106_fusion_relances` ; à moi
  `tests_cad105_sync_odoo_cadence`, `tests_cad136_signaux_client`, `tests_cad176_relance_email`.
- Sa PR brouillon #1752 touche `models.py`, `views.py`, la fiche et ajoute la migration crm 0167.
- Elle prévoit la navigation fiche à fiche (précédent / suivant) côté fiche : je dois lui dire quel paramètre d'URL ma file
  passera en ouvrant une fiche. À décider avec la maquette.

## Ajout du 27/12 : « Ma file » (`/activites`), un troisième endroit où paraissent les relances

Trouvé par la lane Z12, vérifié par recherche dans le code : la page « Mes activités » porte une file de travail
commune à tous les modules, « Ma file » (`frontend/src/features/queue/`, `frontend/src/api/recordsApi.js`,
`MesActivitesPage.jsx`), avec les relances en retard, les devis qui expirent et les rappels. Elle n'est PAS dans mon
périmètre (écran commun à plusieurs modules) et elle était absente des fichiers de cette campagne.
Conséquence : la même relance peut se lire à trois endroits (cockpit, `/crm/relances`, « Ma file »), plus l'accueil
du téléphone. L'exigence « la même file partout » (EX-28) doit dire ce que « Ma file » montre des relances, sans que
j'y écrive : à lire avant la maquette, et à poser comme question si les deux listes se contredisent.

## Demandes nées de la recherche (27/12, synthèse version 4, section 9)

Rien n'est urgent : aucune tâche n'est écrite. La maquette peut montrer ces points ; les tâches ne les promettront
qu'après accord de la session qui possède les fichiers. Priorité : P1 = nécessaire au premier lot d'écran, P2 = plus
tard.

| N° | Quoi | Pourquoi | À qui | Priorité |
|---|---|---|---|---|
| D8 | `fiche_funnel.py` : rendre l'étape avant et après dans la réponse d'un geste qui fait changer d'étape | pour afficher « Passée de … à …, car … » (EX-19) | session fiche | P1 |
| D9 | `fiche_funnel.py` : ne plus défaire une étape choisie à la main ; écrire une raison à chaque passage au Froid ; rendre annulables les cas refusés aujourd'hui | EX-20, 22, 39 | session fiche | P2 |
| D10 | Modèles : marque « numéro à corriger » sur la fiche | EX-75 | session fiche | P2 |
| D11 | Modèles, si la construction le demande : remarque du responsable sur une étape, demande de décision, compteur d'ouverture du script | EX-26, 30, 77 | session fiche | P2 |
| D12 | `tasks.py` : message du matin les jours ouvrés (le corps serait chez moi, règle C-03) | EX-27 | session fiche | P2 |
| D13 | Changer le responsable de fiches choisies (aujourd'hui : tout ou rien) | EX-11 | session fiche | P1 |
| D14 | Contenu du panneau de la fiche ouvert à côté de la file, et paramètre d'adresse (voir ci-dessous) | EX-38 | session fiche | P1 |
| D15 | `dispatch_views.py` : réponse vide pour un Technicien sur la vue d'équipe | EX-78 | propriétaire de l'entrée des leads | P2 |
| D16 | `apps/ventes/domain/recouvrement.py` : raison écrite quand un devis expiré envoie au Froid | EX-20, 22 | propriétaire des ventes | P2 |
| D17 | `apps/parametres/` : heure des appels d'après devis ; questions du script réglables | EX-07, 29 | propriétaire des paramètres | après réponse du fondateur |
| D18 | « Ma file » (`frontend/src/features/queue/`) : lire les étapes, pas la date de relance de la fiche | EX-28 | propriétaire de « Ma file » | P2 |

**Paramètre d'adresse de la file vers la fiche (réponse due à la session fiche).** La file ouvrira la fiche à côté
avec `?lead=<id>&file=suivi&etape=<id de l'étape>` : `lead` existe déjà (`/crm/leads?lead=<id>`), `file=suivi` dit
d'où l'on vient pour que « précédent / suivant » suive l'ordre de la file et non celui de la liste, `etape` permet
de revenir sur la même ligne. Proposition à confirmer par elle.

## Réponses de la session « fiche » du 27/12 (après le cahier des tâches)

- Paramètre d'adresse `?lead=<id>&file=suivi&etape=<id>` : accepté. Elle a besoin d'une réponse qui donne l'ordre des
  fiches de ma file pour ses flèches précédent / suivant ; sans elle, pas de flèches. À moi de lui donner le nom.
- D8, D13, D14 : acceptées, après ses lots de gel ; D8 et D13 dans des lots à part. D9 à D12 : P2, aucune tâche ;
  D10 et D11 pas avant la fusion de la PR 1752.
- Demandes neuves 1 à 4 (`views_assistant.py`, `fiche_bulk.py`, `urls.py`, `signaux.py`) : acceptées, déclenchées par
  mes lots SS09, SS22, SS28, SS33, SS18. La prévenir à l'ouverture de chaque PR. « joint » attend le fondateur.
- `module.config.jsx` et `routes.meta.js` : communs. Chacun ses lignes, un commit à part, et prévenir l'autre.
- Sa maquette réserve en haut de la fiche une ligne « Prochaine action » (Fait, Reporter, Sauter, Script d'appel) :
  le dessin de ce bloc est à moi. Je lui dois sa hauteur et ses props quand ma maquette les fixe.
- Les deux maquettes sont en refonte pour la beauté : une seule feuille de style pour les deux (recherche
  `recherche/B1`, `B2`, puis le cahier de dessin).

## Jetons communs : accord du 27/12 (soir)

- Dans le code : `frontend/src/styles/lead/00-jetons-crm.css`, classe `.crm-jetons`, PR 1781 de la session fiche.
  Après sa fusion, toute modification passe par `main` et change ENSEMBLE ce fichier et
  `docs/audits/l5-crm-commun/jetons-maquette.css` (un test compare les deux).
- Ma PR de jetons (à ouvrir après la fusion de 1781, la session fiche la relit) ajoute : `--trait-lignes` (lignes
  d'une liste ; réutiliser `--filet-fort` si la valeur est proche), `--survol` (#faf9f6), `--panneau-filet`,
  `--panneau-tuile`, `--panneau-tuile-2`, `--ombre-nuit`, `--panneau-regler`, `--panneau-ok` (aligner sur `--wa-nuit`
  si même teinte), `--arabe`, `--voile`, `--geste-marque`, `--r-case`, `--c-38` et `--c-58` (exception NOMMÉE pour les
  grands chiffres du contrôle, jamais dans la fiche ni la liste), et le bloc du thème sombre (le mien fait foi).
- À ne pas doubler : `--alerte` = `--regler` si le sens est « en retard, à régler » (garder `--alerte` seulement pour
  une panne ou une erreur de saisie, avec un commentaire) ; `--actif` = `--nuit` s'il vaut #0c1335.
- Rayons communs : `--r-puce` 10, `--r-bouton` 11, `--r-tuile` 14, `--r-entete` 16, `--r-panneau` 20, `--r-carte` 22.
- Lot SE30 (coque) : à lancer à la fusion de 1781.

## 28/12 : noms et contrats du serveur du suivi après la fusion de la PR 1799 (L5S-016, L5S-028)

Envoyé à la session « fiche » le 28/12/2026. Chemins sous `backend/django_core/apps/crm/`.

- Liste froide et délégation de la fiche : `cadence_lead_views.py`, classe `LeadCadenceActionsMixin`.
  Sa tâche L5F-031 vise ce fichier.
- Plafond des réveils saisonniers : `cadence_config.py`, `REVEILS_SAISONNIERS_LIMITE_PAR_PASSAGE`.
  Sa tâche L5F-032 vise ce fichier.
- Report d'une relance depuis la fiche : `report_touche.py`,
  `reporter_depuis_la_fiche(lead, user, quand, *, annule='écriture annulée')`, refus = `ReportToucheRefuse`.
  Le 500 et `ReportToucheEchoue` restent du côté de la fiche.
- Aussi à sa disposition : `annoter_prochaine_touche` (L5S-026) et le retard le plus ancien par lead,
  `retard_max_par_lead`, dont le calcul vit dans `controle_suivi.py` (`etapes_echues_des_leads`, L5S-201).
- Demande ouverte chez elle : `apps/parametres/views_referentiels.py` (L5S-040), détail dans le corps de la PR 1799.
- Trois fonctions de `cadence_initialisation.py` sont devenues privées (tiret bas devant) : `_apercu_remplacement_cadence`,
  `_choix_devis_relance`, `_message_remplacement_cadence`. Personne hors du suivi ne les appelait.
