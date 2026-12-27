# Comprendre 01 — le moteur du suivi commercial côté serveur, tel qu'il est (27/12/2026)

Base : code produit de `main` au commit `11dee73e6c` (les commits suivants de la branche ne touchent que des documents).
Méthode : lecture du code, analyse AST des symboles sans appelant, grep. **Aucune suite de tests n'a été exécutée** : ce qui
est dit des tests vient de leur texte. Sauf mention, les fichiers sont dans `backend/django_core/apps/crm/`, et les numéros
de ligne sont ceux de ce commit. Ce document décrit ; il ne propose pas de découpage.

Vocabulaire du code : une *touche* ou *étape* = une ligne `models_cadence.py::RelanceEtape` ; une *cadence* = un plan
(`contact`, `apres_devis`, `reveil`, `generique`, `deuxieme_affaire`) ; le *gabarit* = les barreaux réglables par société
(`apps/parametres/models_relance.py::CadenceRelanceEtape`) ; le *filet* = l'étape posée pour qu'un lead actif ne reste
jamais sans suite ; la *clé* = `RelanceEtape.cle`, qui dit quel geste du moteur c'est (vide pour un barreau ordinaire).

---

## 1. Vie d'une relance

### 1.1 Le modèle
- `RelanceEtape` porte : lead, cadence, ordre, `due_date` / `due_at`, canal, libellé, `template_cle`, devis,
  `cadence_depart` (l'ancre), statut (`a_faire`, `fait`, `sautee`, `annulee`), note, `outcome`, `traite_par`, `traite_le`,
  `cle`, `due_initial_at`, `nb_reports`, `rappel_convenu_le`.
- **Elle ne porte pas de responsable.** Le responsable d'une relance est toujours `lead.owner` au moment où on lit
  (`controle_suivi.py::etape_en_retard` lit `etape.lead.owner_id`). Réattribuer un lead déplace donc aussi ses retards.
- `annulee` est réservé au moteur ; un humain fait `fait` ou `sautee` (`cadence_touche.py::marquer_etape_relance` refuse
  tout autre statut).
- Une contrainte de base (`crm_relance_une_ouverte_par_barreau`) interdit deux barreaux ouverts identiques pour `contact`,
  `apres_devis` et `reveil`, quand la clé est vide. Elle **ne couvre pas** `deuxieme_affaire` ni `generique`.

### 1.2 Principe : une seule cadence, une seule touche à la fois
- Le plan n'est pas écrit en entier : la touche suivante naît quand la précédente est close
  (`cadence_plan.py::materialiser_touche_suivante`, appelée par `cadence_touche.py` 283 et `cadence_filet.py` 329 et 362).
- Une cadence plus prioritaire remplace l'autre (`cadence_plan.py::_PRIORITE_CADENCE` : réveil 0, générique 1, contact 2,
  deuxième affaire 2, après devis 3). Sinon `CadenceActiveConflit`, ou `CadenceRemplacementAConfirmer` si l'humain doit confirmer.

### 1.3 Tout ce qui fait naître une étape
| Déclencheur | Chemin | Ce qui naît |
|---|---|---|
| Création d'un lead (écran, site, Meta, API publique, import Odoo) | `leads_creation.py` 76, `leads_intake.py` 366/568/646, `leads_meta.py` 909/1017, `fiche_api_publique.py` 63, `webhooks.py` 2461, commande `import_odoo_leads` 602 → `cadence_plan.py::demarrer_cadence_contact` | 1re touche `contact`, si `_garde_cadence_contact` ne refuse pas (lead absent, miroir, déjà contacté, inactif, sans numéro, deuxième affaire, doublon, déjà en place) |
| Numéro ajouté après coup | `serializers.py` 1388 → `cadence_plan.py::reprendre_cadence_si_numero_ajoute` | idem |
| Devis envoyé | signal `devis_sent` → `receivers_cadence.py::_planifier_apres_devis_on_devis_sent` | plan `apres_devis` |
| Devis accepté | `cadence_filet.py::poser_chaine_apres_acceptation` | signature J+2, acompte J+7 |
| Devis refusé | `receivers.py::_marquer_lead_perdu_on_devis_refused` et `receivers_cadence.py::_arreter_apres_devis_on_devis_refused` | rien : arrêt, puis filet si le lead reste actif |
| Avenant de devis | `receivers_cadence.py::poser_tache_avenant` | une tâche |
| Visite planifiée / terminée / validée | `receivers_cadence.py::_suivi_on_visite_planifiee`, `_suivi_on_visite_terminee`, `_retour_lead_on_visite_validee` → `cadence_visite.py::appliquer_visite_planifiee`, `appliquer_retour_visite` | confirmation la veille, débrief après ; le plan en cours est décalé |
| Signal client (proposition rouverte, questionnaire, demande de rappel, demande de visite) | `cadence_signaux.py::poser_touche_signal`, `_poser_touche_rappel_demande`, `noter_demande_visite_client`, `poser_etape_preparer_devis` | touche `generique`, ou avance de la touche déjà ouverte |
| Réponse à une étape | `cadence_reponses.py::repondre_*` (dictionnaire `REPONSES_TOUCHE` 423), routées par `cadence_views.py::_repondre` 897 | l'étape propre à la réponse, veille, réveil daté, perdu… |
| Fin du gabarit | `cadence_plan.py::cloturer_cadence` 1236 (appelant unique : `cadence_touche.py` 342) | lead mis au Froid puis réveil ; pour un professionnel, « Appel trimestriel » à 91 jours |
| Plus aucune étape ouverte | `cadence_filet.py::assurer_prochaine_etape_apres_succes` 130 | le filet (voir 1.4) |
| Réattribution d'un lead | `cadence_reponses.py::reattribuer_lead` 290 | touche de passation (ordre 93) |
| Tâche planifiée d'été | `cadence_reveil_saison.py::poser_reveils_saisonniers` | un réveil saisonnier |
| Prise dans la liste froide | `liste_froide.py::prendre_dossiers` 263 → `_poser_appel` 229 | un appel, cadence `reveil`, ordre 99 |
| Gestes manuels | `cadence_views.py::initialiser_relance` 1639, `recontact` 1822, `placement_cadences` 1835 ; modification groupée (`fiche_bulk.py`) ; commandes `demarrer_cadences_existantes`, `placer_anciens_leads`, `assurer_prochaines_etapes` | selon le geste |

Les écritures réelles de `RelanceEtape` sont à **onze endroits** : `cadence_plan.py` 872, 1151, 1218 ; `cadence_filet.py`
274, 544, 1294 ; `cadence_signaux.py` 433, 931 ; `cadence_reponses.py` 201 ; `cadence_reveil_saison.py` 190 ;
`liste_froide.py` 243. Il n'y a pas de fabrique unique.

### 1.4 Le filet
`assurer_prochaine_etape_apres_succes` ne fait rien si le lead est perdu, archivé, « ne plus contacter », Signé, au Froid, ou
s'il a déjà une étape ouverte. Sinon il essaie, dans l'ordre : reprendre le suivi d'une proposition envoyée, le palier « sans
réponse » suivant, les pièces à recevoir, « décider la suite », les informations manquantes au devis, l'étape devis.

### 1.5 Dater
- Calcul des échéances depuis l'ancre : `cadence_plan.py::calculer_echeances_cadence` 305 (pur). Fenêtres d'appel, jours
  ouvrés et fuseau Casablanca : `horaires.py`.
- `cadence_temps.py` corrige : jamais née en retard (`echeance_jamais_echue`), un geste par jour (`un_geste_par_jour`),
  canal adapté au lead et au numéro (`adapter_canal_au_lead`, `adapter_canal_au_numero`).
- Combien de réveils un lead peut recevoir : `cadence_plan.py::nombre_reveils_permis` 256 — aucun pour un professionnel, tous
  s'il a un historique client, un seul si la facture déclarée atteint `REVEIL_PILOTE_FACTURE_MIN_MAD`, sinon aucun.

### 1.6 Reporter
- **La règle est écrite une fois** : `cadence_plan.py::deplacer_echeance_etape` 1509. Report humain : `due_initial_at` ne
  bouge pas et `nb_reports` + 1. Déplacement par le moteur : l'origine se décale du même écart, rien n'est compté.
- Le geste « reporter » : `cadence_plan.py::reporter_prochaine_touche` 1557 déplace la touche, les suivantes et l'ancre.
  Appelé par le cockpit (`cadence_views.py` 777, 843, 867, 1429) **et** par la fiche (`views.py` 621, 1379).

### 1.7 Clore, sauter, arrêter, annuler
- `cadence_touche.py::marquer_etape_relance` 116 : relit le statut sous verrou, écrit la ligne d'historique, fait naître la
  suite, clôt la cadence au besoin, puis appelle le filet. `suite=False` laisse la réponse décider.
- `cadence_plan.py::arreter_cadence` 1699 passe les touches ouvertes à `annulee`. Une vingtaine d'appelants, dont l'arrêt au
  Signé (tout) et au Froid (tout sauf les réveils) : `receivers_cadence.py::_arreter_cadence_on_stage_change`.
- `cadence_touche.py::annuler_touche_relance` 517 : possible 24 heures ; défait ce qui a été écrit dans la fenêtre de la
  clôture (touches nées supprimées, touches annulées rouvertes, étape du lead ramenée).
- Après chaque geste, `cadence_plan.py::_recaler_file` 1814 recopie la prochaine échéance dans `Lead.relance_date` et dans
  une activité « Relance » (`sync_relance_activity`). **Il y a donc trois porteurs d'une même date** : la touche, le lead,
  l'activité.

### 1.8 Qui la voit
- Portée : `portee_selectors.py::leads_visibles` 97 = société + portée du rôle sur `owner` + périmètre d'entités. Portée du
  rôle (`core/scoping.py::record_scope_for`) : administrateur, superutilisateur ou compte sans rôle fin = tout ; sinon
  « sous-arbre », « équipe » ou « soi » selon la permission ; **aucune de ces trois permissions = tout**.
- `cadence_views.py::RelanceEtapeViewSet.get_queryset` 304 applique cette portée à toutes les actions.
- Droits, `get_permissions` 274 : `controle` ouvert à tout rôle ; `list`, `message`, `suivi`, `journal`,
  `cadences_echues`, `chaine_commerciale` exigent `crm_voir` ; tout le reste (fait, sauter, annuler, whatsapp, reporter,
  langue, pièce reçue, appel composé) exige responsable ou administrateur (`IsResponsableOrAdmin`).
- Cockpit d'équipe : `dispatch.peut_regler` (`cockpit_equipe.py::cockpit` 356).

---

## 2. Comment le retard se compte

**La règle est à un seul endroit** : `controle_suivi.py::_jours_comptes` 216. C'est le nombre de jours, après l'échéance et
jusqu'à aujourd'hui, qui sont ouvrés pour la société, sans absence déclarée du responsable ni fermeture de la société. En
retard = au moins un jour. Une étape due vendredi n'est donc pas en retard dimanche ; elle l'est lundi. Elle se compte sur
l'échéance **actuelle** : un report efface le retard, mais `nb_reports` et `due_initial_at` gardent la trace.

Deux portes publiques :
- `etape_en_retard` 295 : étape par étape, avec les absences du responsable ;
- `seuil_retard` 266 : une date pour les filtres SQL, avec les fermetures mais **sans les absences personnelles** (limite
  écrite dans sa docstring).

Une garde de CI, `scripts/check_retard_unique.py`, refuse toute nouvelle comparaison d'échéance hors de ce fichier et tient
une liste d'exceptions nommées.

**Conséquence visible quand un responsable est absent.** Ces lectures n'ont que le seuil, donc comptent en retard ce que les
autres excusent :
| Lecture | Moyen | Absences du responsable |
|---|---|---|
| `controle_suivi`, `cockpit_equipe._relances_en_retard`, champ `overdue` de `RelanceEtapeSerializer` | `etape_en_retard` | oui |
| `cadence_selectors.py::relance_etapes_dues` (`scope=overdue`) 620, `relances_du_jour` 570, `relance_etapes_periode` 758 | `seuil_retard` | non |
| `delegation.py::apercu_delegation` | `seuil_retard` | non |
| `serializers.py::get_touche_en_retard` 1486 (badge de la liste des leads) | `seuil_retard` | non |
| `cadence_selectors.py::chaine_commerciale` 349 | **les deux dans la même réponse** : `joints_sans_devis` par le seuil, `devis_a_preparer` par `etape_en_retard` | mélangé |

Le filtre « en retard » et la pastille d'une même ligne peuvent donc se contredire pendant un congé.

Autres unités voisines, volontaires ou non :
- `cadences_echues_a_clore` 1421 sert `jours_de_retard` en **jours calendaires** (`today - due_date`).
- « Fait à temps » : `cadence_selectors.py::_a_lheure` 231 et `_a_lheure_ou_excusee` 256 (fait au plus tard le jour dû, ou
  touche née en retard, ou absence).
- Premier contact : `cockpit_equipe` compte en minutes **ouvrées** (`minutes_ouvrees_entre`) face à l'objectif ;
  `controle_suivi` utilise `minutes_jours_ouvres_entre` face à `lead_sla_hours`. Deux horloges pour un même mot.

Seuils du contrôle (constantes en tête de `controle_suivi.py`) : alerte à 2 jours, tâche en attente 2 jours, reports
signalés à partir de 2, veille échue 2 jours, périodes 7, 14 ou 30 jours.

---

## 3. Le script d'appel côté serveur

- Route : `GET /crm/leads/<id>/panneau-appel/` → `cadence_views.py::panneau_appel` 2000 → `panneau_appel.py::panneau_appel`
  973. Contrat : `contract_samples/panneau_appel.json`. Lecture pure.
- Il sert : segment et segment suggéré, la touche en cours, le script, les champs à poser, les valeurs déjà connues, les
  équipements, la fenêtre d'appel du jour, le profil de consommation supposé, l'état de la visite.
- **D'où viennent les textes :**
  - le script : `cadence_messages.py::message_pour_etape`, donc les gabarits de `parametres.models_messages.MessageTemplate`,
    réglables par société, avec variantes de segment et de langue ;
  - les questions : écrites en Python dans `panneau_appel.py` (`ETAPES_AGRICOLES`, `ETAPES_PRO`, `QUESTIONS_PRO`,
    `QUESTIONS_ETE`) ou reprises du texte d'aide des champs de `Lead`. **Elles ne sont pas réglables** ;
  - les équipements et le profil : `apps.ventes.courbes_journalieres` (789, 926).
- La touche servie est choisie par `panneau_appel.py::_touche_en_cours` 825, recopie du tri de
  `cadence_plan.py::_prochaine_touche_a_faire`.
- Enregistrer la réponse d'appel ne passe pas par ce module : ce sont `fait`, `reporter`… de `RelanceEtapeViewSet`, plus la
  fiche pour les champs.
- La table du parcours, `parcours_suivi.json`, est côté écran. **Le serveur ne la lit pas à l'exécution** : son double est
  `suite_touche.py` (`type_etape` 295, `REPONSES_PAR_TYPE`, `cles_de_reponse` 572, `promesses_touche` 1144), et ce sont les
  tests qui tiennent les deux ensemble.

---

## 4. Passages d'étape du pipeline déclenchés par le suivi

| De → vers | Condition | Où |
|---|---|---|
| Nouveau → Contacté | activité humaine dont l'issue est joint, intéressé ou visite acceptée | `receivers.py::_avancer_stage_on_contact_activity` 486 → `fiche_funnel.py::avancer_stage_new_vers_contacted` |
| Devis envoyé → Relance | même condition | `receivers.py` 494 → `avancer_stage_sur_reponse_devis` |
| … → Devis envoyé | touche « envoyer le devis » faite, sans issue | `cadence_touche.py` 260 → `avancer_stage_devis_envoye_sur_touche` |
| … → Devis envoyé / Signé | signaux devis envoyé, devis accepté | `receivers.py` 270 et 134 → `avancer_stage_pour_devis` |
| Froid → Contacté | issue joint, intéressé ou visite acceptée sur un lead froid | `receivers_cadence.py::_arreter_cadence_on_outcome` 301 |
| Froid → Contacté | rappel convenu | `cadence_reponses.py::repondre_rappel_convenu` 1486 |
| Froid → Contacté | recontact enregistré | `cadence_reponses.py::enregistrer_recontact` 1647 → `reprendre_lead` |
| … → Froid | fin de cadence | `cadence_plan.py::cloturer_cadence` 1285 → `fiche_funnel.py::parquer_lead`, si l'étape ne dépasse pas le plafond de la cadence (`cadence_reperes.py::_CLOTURE_PLAFOND` : Contacté pour contact et deuxième affaire, Relance pour après devis) |
| … → Froid | réveils finis sans réponse | `cadence_filet.py::cloturer_reveils_sans_reponse` 424 |
| … → Froid | troisième « plus tard » | `cadence_reponses.py::repondre_plus_tard` 899-901 |
| … → Froid | deux appels sans réponse, liste froide | `liste_froide.py::noter_deux_appels_sans_reponse` 373 |
| … → Froid | placement d'un ancien lead dormant | `cadence_placement.py::_placer_dormant` 616, **sans `parquer_lead`** : aucune raison de parcage écrite |
| retour arrière | annulation d'une touche dans les 24 h | `cadence_touche.py::_defaire_avance_funnel` 505 |

Autres portes hors moteur : `fiche_bulk.py` 533/535, `serializers.py` 1385, `fiche_api_publique.py` 166,
`leads_fusion.py` 344, `leads_intake.py` 67, `odoo_sync.py` 565, `apps/ventes/domain/recouvrement.py` 1093/1127.

`parquer_lead` peut **refuser** (`ParcRefuse`, « manque au parcage » : cinq appels ou tous les barreaux d'appel du gabarit).
La fin de cadence pose alors un appel de plus.

**Clés d'étape écrites en dur** au lieu de venir de `stages.py` (grep des six clés entre apostrophes dans les fichiers du suivi, plus
`receivers.py`, `tasks.py`, `views.py`, `leads_views.py`, `services.py`, `selectors.py`, `serializers.py`) :
- `fiche_funnel.py` 29 (`QUOTE_SENT`), 30 (`SIGNED`), 43 (`COLD`), 62 (`CONTACTED`), 369 (`SIGNED`), 482 (`COLD`) ;
- `leads_views.py` 627 (`stage='NEW'`), hors de notre périmètre.
Tous les autres fichiers du suivi sont propres. La garde `scripts/check_stages.py` tolère ces fichiers par un plafond qui ne
peut que baisser ; elle n'en compte que 2 dans `fiche_funnel.py` (je n'ai pas vérifié sa façon de compter).

L'écriture elle-même est répétée : `appliquer_stage_lead` 82 est le chemin commun, mais `avancer_stage_new_vers_contacted`,
`avancer_stage_sur_reponse_devis`, `avancer_stage_devis_envoye_sur_touche`, `avancer_stage_pour_devis` et
`avancer_stage_lead_vers` réécrivent chacune la même séquence (étape, enregistrement, signal, historique).

---

## 5. Tâches planifiées (`erp_agentique/celery.py`, corps dans `tasks.py`)

| Tâche | Fréquence | Ce qu'elle écrit |
|---|---|---|
| `crm.notifier_relances_dues` | 08:30 chaque jour, la commande saute les jours non ouvrés | une notification par responsable et par jour ; rien sur les touches |
| `crm.traiter_chaine_acceptation` | 08:45 | annule ou recale la chaîne signature/acompte ; alertes direction ; alertes du matin (brouillons de plus de 48 h, visites sans retour, acompte non émis) |
| `crm.poser_reveils_saisonniers` | 09:00, de juin à septembre | des touches de réveil, plafonnées par passage |
| `crm.bilan_hebdo_relances` | lundi 07:00 | un bilan envoyé |
| `crm.escalader_premier_contact` | toutes les 5 min | alertes de premier contact |
| `crm.escalader_rappels_demandes` | toutes les 30 min | alertes de rappels demandés |
| `crm.recycler_leads_non_travailles` | chaque heure | alerte le responsable, puis retire le responsable d'un lead resté non travaillé (retour `escalated`, `deassigned`) |
| `crm.attribuer_leads_echus` | chaque minute | attribution (`dispatch.py`) |
| `crm.recalculer_scores_obsoletes` | 04:10 | scores |
| `crm.appointment_reminders` | toutes les 15 min | rappels de rendez-vous |
| `crm.reancrer_relances_demo` | 05:30 | `Lead.relance_date` des sociétés de démonstration seulement |
| `crm.snapshot_forecast_hebdo` | lundi 05:00 | prévision (hors suivi) |

**Aucune des tâches ci-dessus ne clôt une étape parce qu'elle est en retard**, et aucune n'envoie un message de relance au client :
les touches restent un geste humain (le destinataire de `crm.appointment_reminders` n'a pas été vérifié). Une étape oubliée reste ouverte
jusqu'à un geste humain ou un événement. `cadences_echues_a_clore` ne fait que lister.

---

## 6. Carte des modules

M = règle métier, L = lecture, É = écriture, V = vue HTTP, S = sérialisation, T = texte. « Mélange » = au moins trois natures,
ou une nature qui n'a rien à faire là. Les importeurs sont ceux du code de production.

| Fichier | Lignes | Responsabilité | Nature | Importé par |
|---|---|---|---|---|
| `cadence_plan.py` | 1 997 | initialiser, dater, faire naître, reporter, arrêter, clore | M É T **mélange** | 30 fichiers environ, dont `leads_*`, `fiche_*`, `delegation`, `liste_froide` |
| `cadence_views.py` | 2 010 | routes du suivi, modèles de message, actions du lead | V + M **mélange** (routage métier de « rappel » 770-852 et de l'issue obligatoire 719 dans `_marquer`) | `urls`, `views`, `visites_views`, `assistant_touches` |
| `cadence_reponses.py` | 1 983 | une fonction par réponse, passation, veille, perdu, locataire | M É T | `cadence_views`, `cadence_filet`, `fiche_*`, `dispatch`, `delegation`… |
| `cadence_selectors.py` | 1 693 | files, chaîne commerciale, journal, réactivation, indicateurs | L + M | façade `selectors`, `cadence_views`, `liste_froide`, `fiche_bulk`… |
| `cadence_messages.py` | 1 642 | rendre un message, langue, frein, playbooks, financement, locataire | T M É **mélange** (écrit sur le lead, amorce les playbooks) | 24 fichiers |
| `cadence_filet.py` | 1 298 | le filet, la visite à planifier, la chaîne après acceptation, les alertes du matin | M É + notifications + tâche planifiée **mélange** | 14 fichiers |
| `suite_touche.py` | 1 261 | type d'étape, réponses permises, promesses affichées | M T | `cadence_selectors`, `cadence_views`, `controle_suivi`, `mesure_cadence`, `serializers_cadence`, `cadence_reponses`, `assistant_touches` |
| `controle_suivi.py` | 1 129 | la règle du retard et le bloc « Contrôle du suivi » | M L **deux rôles** | `cadence_selectors`, `cockpit_equipe`, `delegation`, `mesure_cadence`, `serializers`, `views_assistant`… |
| `mesure_cadence.py` | 1 046 | mesures, réactivation | L + une écriture (`enregistrer_geste_appareil`) **mélange** | `cadence_views`, `cadence_selectors`, `fiche_bulk`, une commande |
| `panneau_appel.py` | 993 | panneau d'appel et questions | L T | `cadence_views`, `assistant_touches` |
| `cadence_signaux.py` | 945 | signaux du client | M É + notifications | `cadence_visite`, `questionnaire`, `intake_photo`, `devis_chatter`, `ventes.domain.demande_visite` |
| `fiche_funnel.py` | 938 | étapes, parcage, étiquettes, playbooks, équipe | M É **mélange** | 17 fichiers et plus |
| `cadence_visite.py` | 925 | suspendre et reprendre autour d'une visite | M É | `apps/visites/services`, `receivers`, `receivers_cadence`, `visites_*` |
| `cadence_placement.py` | 889 | placer les anciens leads | M É | `cadence_views`, une commande |
| `cadence_touche.py` | 742 | clore, annuler, rouvrir une touche | M É | `cadence_reponses`, `cadence_views`, `cadence_visite`, `fiche_*`… |
| `receivers_cadence.py` | 658 | corps des récepteurs du suivi | M É | `receivers`, `services` |
| `cadence_reperes.py` | 654 | ordres, libellés, plafonds, reconnaissances | T M + deux écritures | 20 fichiers |
| `serializers_cadence.py` | 568 | touche et modèle de message | S + L + M **mélange** (requêtes et règles dans les champs) | `cadence_views`, `assistant_touches` |
| `cadence_temps.py` | 559 | dates et canaux | M | 13 fichiers |
| `models_cadence.py` | 450 | modèles du suivi | modèle | `models` (ré-export), `mesure_cadence`… |
| `cockpit_equipe.py` | 414 | cockpit d'équipe | L + V (reçoit `request`) | `clients_views`, `dispatch_views` |
| `liste_froide.py` | 389 | vivier et prise de dossiers | M L É | `leads_views`, `cadence_touche` |
| `cadence_reveil_saison.py` | 268 | réveils d'été | M É | `cadence_plan`, `cadence_selectors`, `fiche_selectors` |
| `cadence_config.py` | 218 | clés moteur et leur reconnaissance | M | 17 fichiers |
| `signaux.py` | 218 | signaux de comportement et dernière interaction | L | `leads_views`, `leads_score`, `scoring`, `views`, `cadence_views` |
| `delegation.py` | 154 | confier des dossiers | M L É | `leads_views` |
| `cadence_absence.py` | 79 | absences et fermetures | L | `controle_suivi`, `mesure_cadence` |
| `experiences_cadence.py` | 51 | repères datés | V S | `urls` |
| `parcours_suivi_outils.py` | 1 195 | **outil de test** (importe `django.test`) | test | tests, `cockpit_oracle_outils` |
| `cockpit_oracle_outils.py` | 510 | **outil de test** : recalcul indépendant du cockpit | test | tests |

Pièges de nommage : `parcage.py` n'a **rien** à voir avec le parcage des leads (qui est dans `fiche_funnel.py`) ; deux classes
s'appellent `MessageTemplate` (`crm/models_cadence.py` et `parametres/models_messages.py`), et ce sont deux tables différentes ;
`suite_touche.py::promesses_*` ne calcule pas les effets, il les redit.

Le graphe d'import interne tient par des imports au milieu des fonctions : `cadence_plan` ↔ `cadence_filet` ↔
`cadence_reponses` ↔ `cadence_touche` ↔ `cadence_visite` se connaissent mutuellement.

---

## 7. Code mort et doublons

### 7.1 Prouvé mort : aucune référence, ni production ni test (9 symboles)
Commande : recherche ripgrep de ces noms sur `backend/django_core/**/*.py`, puis `grep -rnE` sur `backend/parked`, `backend/fastapi_ia` et
`scripts`. Seule la ligne de définition ressort.
1. `cadence_config.py::_palier_actif` 216
2. `cadence_messages.py::CAD124_PAS_D_AXE_SEGMENT` 1258
3. `cadence_plan.py::_OUTCOMES_SANS_MATERIALISATION` 964 (sa docstring dit « gardé pour les écrans et les tests » : aucun ne le lit)
4. `cadence_reperes.py::_LIBELLES_DEBRIEF` 407
5. `cadence_reponses.py::FILET_TEMPLATE_CLES` 110
6. `cadence_signaux.py::CONSENT_SOURCE_OPPOSITION_LEVEE_CLIENT` 792
7. `cadence_signaux.py::NOTE_OPPOSITION_LEVEE_CLIENT` 794
8. `panneau_appel.py::PHASES_PRO` 238
9. `cadence_selectors.py::_serie_jours_sans_retard` 519 : jamais appelée ; citée seulement par la façade `selectors.py` et par
   les exceptions de `check_retard_unique.py`

### 7.2 Prouvé mort à l'intérieur d'un symbole vivant (3)
10. `mesure_cadence.py::_issues_par_touche`, tout le repli 94-123, et `_colonne_issue_disponible` 70 : la colonne `outcome`
    existe toujours, donc `source_issue` vaut toujours « colonne » (trois tests branchent encore dessus).
11. `suite_touche.py::_codes_a_cote_du_plan`, paramètre `visite` : reçu par deux appels, jamais lu.
12. `fiche_funnel.py` 369-374 : `if stage_cible == 'SIGNED': pass`.

### 7.3 Lu par des tests seulement (18)
`cadence_messages.py::_verifier_gabarit_assignable` ; `cadence_reperes.py` : `_FILET_JOINT_LIBELLE_ANCIEN`,
`FILET_APPEL_LIBELLE`, `FILET_REFUS_LIBELLE`, `FILET_RAPPEL_LIBELLE`, `FILET_MESSAGE_CRENEAU_LIBELLE`,
`FILET_DERNIER_APPEL_LIBELLE`, `_LIBELLES_FILET`, `VISITE_FILET_LIBELLE`, `VISITE_CONFIRMATION_LIBELLE` ;
`cadence_reponses.py::_palier_sans_reponse` ; `cadence_visite.py::MENTION_DEVIS_APRES_VISITE` ;
`fiche_funnel.py::avancer_stage_sur_ouverture_devis` (**gardée exprès**, sa docstring cite la décision du 07/09) ;
`mesure_cadence.py::lot_reactivation` et `releve_reactivation` ; `panneau_appel.py::CHAMPS_ORAUX_PRO` ;
`suite_touche.py::promesses_journal` (contrat avec l'écran) ; `cadence_selectors.py::JOURNAL_TYPES` (contrat du journal).

Cas à part : `_verifier_gabarit_assignable` n'est pas un reste, c'est **une garde jamais branchée**. Sa docstring dit que
l'écran des réglages « doit l'appeler avant `save()` » ; aucun fichier de `parametres` ne le fait.

### 7.4 Doublons prouvés (14)
| # | Ce qui est écrit plusieurs fois | Où |
|---|---|---|
| D1 | tri « prochaine touche » (`due_at` nuls en dernier, `due_date`, `ordre`) | `cadence_plan.py` 1810, `panneau_appel.py` 835, `cadence_selectors.py` 413 et 1145, `cadence_signaux.py` 300, `cadence_visite.py` 78, `cadence_placement.py` 528, `views.py` 384 |
| D2 | « joint », deux définitions **différentes** : avec visite acceptée (`cadence_plan.py::ISSUES_CLIENT_JOINT`) ou sans (`mesure_cadence.py::ISSUES_JOINT`, `signaux.py::ISSUES_JOINT`, littéraux dans `cadence_selectors.py` 102, `receivers_cadence.py` 278, `suite_touche.py` 640 et 783) | voir colonne 2 |
| D3 | passer un lead perdu | `cadence_reponses.py::marquer_lead_perdu` 1706 et, recopié, `clore_locataire_sans_proprietaire` 1974-1982 |
| D4 | annuler une étape moteur | `cadence_reperes.py::annuler_etapes_moteur_ouvertes`, puis 4 mises à jour à la main dans `cadence_visite.py` (384, 424, 860, 876) |
| D5 | reconnaître une étape de filet | `cadence_plan.py::est_etape_de_filet` (Python) et `cadence_reperes.py::_q_filet` (SQL) |
| D6 | tâche ou barreau, jumeaux Python et SQL | `suite_touche.py::est_tache` / `q_tache` |
| D7 | classer une touche | `suite_touche.py::type_etape` 295 et `nature_touche` 466 |
| D8 | « ce lead a-t-il répondu » | `cadence_filet.py::_client_a_deja_repondu` et `suite_touche.py::LecteurParcage` (version par lot) |
| D9 | barreaux d'appel du gabarit | `fiche_funnel.py::appels_du_gabarit_contact` 631 et `suite_touche.py::ordres_de_la_cadence` 512 (proches, pas identiques) |
| D10 | l'issue d'une touche close | colonne `outcome`, et appariement à deux minutes avec l'historique (`cadence_selectors.py::journal_relance`) |
| D11 | la phrase « mise en attente… après la visite » | `cadence_visite.py` 255 et 260 |
| D12 | « Le client a demandé une visite » | `cadence_signaux.py::LIBELLE_DEMANDE_VISITE_CLIENT` 669 et `panneau_appel.py::_DEBUT_DEMANDE_VISITE` 935, reliés par rien |
| D13 | éligibilité au réveil d'été | `cadence_reveil_saison.py::_motif_de_refus` (Python) et le filtre de `poser_reveils_saisonniers` (SQL) |
| D14 | `_pct` | définitions propres dans `cadence_selectors.py` 224 et `mesure_cadence.py` 126 (plus un relais dans `controle_suivi.py` et un homonyme différent dans `cockpit_equipe.py`) |

`cadence_plan.py::_TAG_DECISION_A_PLUSIEURS` et `cadence_reponses.py::TAG_DECISION_A_PLUSIEURS` ne diffèrent que par la
casse : l'un sert à lire, l'autre à écrire. Fragile, mais pas une règle double.

### 7.5 Soupçonné, non prouvé
- `fiche_funnel.py::creer_relance_lead` 870 : aucun appelant dans `django_core`, **mais** `backend/parked/compta/services.py`
  9517 l'appelle. À ne pas retirer sans décider du sort du code rangé.
- `fiche_funnel.py::ajuster_score_lead` 853 : dans `django_core`, seulement la façade et un test, **mais** le même code rangé l'appelle
  (`backend/parked/compta/services.py` 9515).
- Expériences de cadence : la route, le modèle et trois fonctions de `crmApi.js` (370-372) existent, aucun écran ne les
  appelle. `mesure_cadence.py` 773 lit la table : elle n'est remplissable que par l'API ou l'administration.
- Alias minces : `cadence_reponses.py::marquer_lead_perdu_junk`, `cadence_plan.py::poser_reveils_saisonniers`,
  `cadence_selectors.py::mesure_cadence`.

---

## 8. Dépendances vers le hors-périmètre

### 8.1 Ce que le suivi importe
- `models.py` : `Lead`, `LeadActivity`, `Appointment`, `RelanceEtape` (ré-exporté depuis `models_cadence.py` à la ligne 3052).
- `selectors.py` : fonctions privées `_pct`, `_mediane`, `_a_lheure_ou_excusee` (par `controle_suivi.py` 192, 236, 738).
  Elles viennent de `cadence_selectors.py` ; passer par la façade n'apporte rien.
- `tasks.py` : le plafond `REVEILS_SAISONNIERS_LIMITE_PAR_PASSAGE`, lu par `cadence_plan.py` (sens inversé).
- `services.py` : aucun import au niveau module dans les fichiers du suivi (grep vide). Les en-têtes de `cadence_visite.py`
  et de `cadence_reponses.py` affirment le contraire : périmés.
- Privés d'autres modules : `leads_selectors._objectif_premier_contact`, `clients_selectors._lignes_pipeline_ouvertes`,
  `_prefetch_devis`, `dispatch._destinataires_direction`, `_choix_equipe`, `_deja_decide`.

### 8.2 Code de suivi encore chez les autres — DEMANDES à la session « fiche »
| Fichier | Ce qu'il contient |
|---|---|
| `views.py` 337-405 | `_annoter_prochaine_touche` : le tri « prochaine touche » en SQL (D1) |
| `views.py` 491-626 et 1351-1382 | report de la touche depuis la fiche et depuis le journal d'appel, écrit deux fois autour de `reporter_prochaine_touche` |
| `views.py` 641, 652 | rappel de subvention, décision à plusieurs |
| `serializers.py` 688-692, 1360-1388, 1486-1505 | champs de la prochaine touche, reprise de cadence quand un numéro arrive, badge de retard |
| `leads_views.py` 579-706 | routes liste froide, délégation, indicateur de premier contact, `stage='NEW'` en dur |
| `receivers.py` 120-270, 371-515, 764-854 | branchement des récepteurs, avances d'étape, lead perdu sur devis refusé |
| `tasks.py` 131-324 | enveloppes des tâches planifiées du suivi |
| `urls.py` 12-13, 66-74, 122, 155, 215, 236 | routes |
| `models.py` 877-887 | `parc_etat`, `parc_raison`, `parc_jusqu_au`, `relance_date` sur `Lead` |
| `services.py`, `selectors.py` | façades : ré-exports, dont des noms morts (`_serie_jours_sans_retard`, `creer_relance_lead`) |

---

## 9. Frontières, société, prénoms

**Imports entre apps hors `services.py` / `selectors.py`** (vus, liste du grep) :
- `apps.parametres.models_relance`, `models_messages`, `models` : 9 fichiers du suivi au moins, 25 sites environ (`cadence_plan`,
  `cadence_messages`, `cadence_config`, `cadence_reperes`, `cadence_reponses`, `cadence_visite`, `cadence_views`,
  `suite_touche`, `mesure_cadence`, `fiche_funnel`, `serializers_cadence`…). C'est la vraie dépendance du moteur.
- `apps.records.models` : `cadence_plan.py` 104 ; `cadence_views.py` 1316, 1624 (sérialiseur), 108, 1317 (stockage).
- `apps.audit.models` : `cadence_views.py` 1212.
- `apps.ventes.utils.*` : `cadence_temps`, `cadence_messages`, `fiche_funnel`, `liste_froide` ; `apps.ventes.courbes_journalieres` :
  `panneau_appel` ; `apps.ventes.selectors_assistant` : `receivers_cadence.py` 559.
- `apps.notifications.calendar_utils` et `types_evenements`, `authentication.models` : fondations.

**Requêtes sans filtre de société explicite.** Je n'ai trouvé **aucune fuite**. Les requêtes sans `company` partent d'un lead
déjà borné (`lead.relance_etapes…`), ou d'identifiants lus dans une requête bornée. Deux dépendent de l'appelant :
`cadence_selectors.py::devis_a_cadence_active` 1157 (par identifiant de devis, rend un booléen) et
`cadence_reperes.py` 599 (par `lead_id`). Recherche automatique sur les sept lignes qui suivent chaque appel : ce n'est pas une
preuve exhaustive.

**Prénoms en dur** : aucun dans une chaîne servie, le grep ne sort que des commentaires et des docstrings.
`cadence_touche.py::annuler_touche_relance` et `cadence_messages.py` 207 rappellent la règle. Le rôle `'Commercial'` est en dur
dans `mesure_cadence.py` 1003, dans une fonction que seuls les tests appellent.

**Garde de contact.** `scripts/check_garde_contact.py` 54-74 tient une liste « À CORRIGER (session crm) » : sept poses d'étape
sans vérification « ne plus contacter » au moment de la pose, dont `initialiser_plan_relance`, `poser_touche_signal`,
`_poser_etape_visite`, `_poser_touche_rappel_demande` et `_poser_etape_passation`. Dette déjà connue, encore ouverte.

---

## 10. Filets existants

### 10.1 Le plus contraignant : les empreintes de corps
`tests_services_split_golden.py` compare **l'empreinte AST du corps** de 665 noms à `golden/services_split_ast.json`, et leur
module d'arrivée. 429 de ces noms sont dans le suivi : `cadence_reponses` 82, `cadence_messages` 63, `cadence_reperes` 61,
`cadence_plan` 50, `cadence_placement` 38, `cadence_visite` 37, `fiche_funnel` 33, `cadence_signaux` 28, `cadence_filet` 24,
`cadence_touche` 13. **Déplacer un de ces noms, en changer une ligne ou le supprimer fait échouer ce test**, même pour les morts
de 7.1 (2 à 7 y figurent). `test_la_table_couvre_553_noms` fixe aussi le total à 665. Une restructuration doit donc prévoir la
mise à jour de ce fichier dans chaque lot.
De même `tests_scission_golden.py::test_empreintes_ast` pour ce qui venait de `models`, `receivers`, `selectors`,
`serializers` et `views`, avec les routes, permissions, champs et façades.

### 10.2 Ce qui fige le comportement
| Zone | Tests |
|---|---|
| Table du parcours ↔ serveur | `tests_parcours_suivi.py` (791 l.) avec `parcours_suivi_outils.py` |
| Promesse affichée ↔ effet réel | `tests_cad17_parite_promesse_effet.py` (1 397 l.) |
| Cockpit | `tests_cockpit_controle.py` (1 670), `tests_cockpit_scenario.py` avec l'oracle, `_file`, `_gardes`, `_traces`, `_mesure_barreaux`, `_touche_servie`, `_echeance_traitee` |
| Retard | `tests_alea_retard_unique.py`, garde `check_retard_unique.py` |
| Placement, visite | `tests_mry30_suivi_placement.py` (1 784), `tests_visite_cadence.py` (1 190), `tests_visite_jamais_froid.py` |
| Réponses de touche | famille `tests_suivi_e1` à `e26`, `tests_cad*` |
| Annulation, journal | `tests_rlc1_annuler_touche.py`, `tests_rlc2_journal_relance.py` |
| Réponses HTTP | `golden/scission_crm_http/` : `relance-etapes`, `suivi`, `controle`, `panneau-appel`, `mesure-cadence` |
| Formes | `contract_samples/*.json` (25 environ pour le suivi) |

Gardes de CI attachées à un **chemin de fichier** du suivi, à suivre lors d'un déplacement : `check_retard_unique.py`,
`check_garde_contact.py`, `check_stages.py`, `check_actions_atomiques.py`, `check_version_en_vigueur.py`,
`check_services_appeles.py`, `ci_guards.py`, et les listes `palier_seul_dette.txt`, `liste_page1_non_paginees.txt`,
`read_modify_write_allow.txt`.

### 10.3 Ce que rien ne fige, ou presque
Constat par recherche de noms dans les tests, sans mesure de couverture :
- la **contradiction de 2** (filtre par seuil, pastille par absences) dans une même réponse ;
- l'égalité des huit copies du tri « prochaine touche » ;
- le libellé partagé entre `cadence_signaux.py` et `panneau_appel.py` (D12) ;
- `nombre_reveils_permis` n'est nommée par aucun test ; je n'ai pas vérifié si elle est exercée indirectement ;
- peu de tests nommés pour `delegation.py` (deux fichiers), `liste_froide.py` (deux), `cockpit_equipe.py` (deux),
  la fermeture d'une chaîne d'acceptation (deux) ;
- les préfixes de texte de l'historique qui servent de clé de lecture (voir 11, question 4).

---

## 11. Questions et surprises

1. **Le même retard peut dire oui et non** pendant un congé, selon l'écran et parfois dans une seule réponse (2). Est-ce voulu ?
2. **« Joint » a deux sens** (D2) : une visite acceptée fait avancer l'étape du lead, mais ne compte pas comme « joint » dans les
   mesures. Les taux de joints affichés sont donc plus bas que la réalité du pipeline.
3. Deux horloges pour « premier contact » (2) : quel chiffre fait foi ?
4. **Le texte sert de donnée.** Une touche signal se reconnaît à son libellé, une visite close à un préfixe d'historique
   (`cadence_reperes.py::est_cloture_d_etape_visite`), les événements du journal à `_JOURNAL_PREFIXES`, les cadences
   arrêtées « joint » à `note__icontains='joint'` (`kpi_cadences` 154), une pièce reçue à `body__icontains`
   (`cadence_filet.py` 723). Corriger une phrase peut changer un comptage ou une règle.
5. Après annulation d'une touche, `outcome` **n'est pas remis à vide** (`cadence_touche.py`, `update_fields` = statut, note,
   auteur, date). Une touche rouverte garde l'ancienne issue. Je n'ai pas trouvé d'écran qui l'affiche à tort.
6. `cadence_filet.py::retirer_chaine_apres_acceptation` 1019 annule sans écrire `traite_le`, contrairement aux autres
   annulations : ces touches n'ont pas de date de fin, et ne peuvent pas être rouvertes par l'annulation à 24 h.
7. Un ancien lead placé « dormant » va au Froid **sans raison de parcage** (4). Voulu ?
8. La garde du gabarit « avis Google » n'est branchée nulle part (7.3). À brancher ou à retirer ?
9. Reporter depuis la fiche et depuis le cockpit prend deux chemins d'entrée ; la date vit à trois endroits (1.7).
   `relances_du_jour` lit `Lead.relance_date`, le cockpit lit les touches : les deux files peuvent-elles diverger ?
10. `/crm/leads/relances/` n'est plus appelée que par l'accueil mobile (`AFaireAujourdhui`, `CommercialHome`,
    `EquipeCommercialeHome`). La commerciale au téléphone voit donc une autre file que celle du cockpit.
11. Toute la sémantique de « rappel » (issue obligatoire, quelle fonction appeler) est dans la vue `_marquer`, pas dans le
    moteur. L'assistant (`assistant_touches.py`) et la modification groupée passent-ils par les mêmes règles ? Non vérifié.
12. La contrainte d'unicité ne protège ni la deuxième affaire ni les touches génériques (1.1).
13. Les décorateurs `permission_classes` des actions de lecture disent « tout rôle » mais `get_permissions` décide : le
    code affiché ment au lecteur.
14. `suite_touche.py` redit à la main les effets du moteur pour les annoncer. Deux sources tenues par les seuls tests.
15. Rien ne traite une étape restée ouverte des semaines (5). Est-ce la politique voulue pour les fiches des autres comptes ?
16. Les questions du script d'appel ne sont pas réglables, alors que les messages le sont (3).
17. Docstrings périmées repérées : `cadence_reveil_saison.py` (« crochet planifié qui n'existe pas encore » : il existe),
    `receivers.py::_avancer_stage_on_contact_activity` (une simple note ferait avancer : non, il faut une issue),
    `cadence_visite.py` et `cadence_reponses.py` (import de `.services`).

## Ce que ce rapport ne couvre pas
- Aucun test exécuté, aucune mesure de couverture ; `assistant_touches.py`, `views_assistant.py`, `dispatch.py`, `visites_*.py`,
  `leads_fusion.py` et `fiche_bulk.py` n'ont été lus que par leurs appels au suivi.
- `parametres/models_relance.py` et `models_messages.py` ont été survolés.
- Les commandes de gestion n'ont pas été lues en entier, sauf `notifier_relances_dues`.
