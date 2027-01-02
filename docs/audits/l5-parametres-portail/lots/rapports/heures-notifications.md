# Heures calmes, jours non travaillés, jours fériés : ce qui attend, et quand ça repart

Chaque règle est relue dans le code le 02/01/2027 et a son test. Classe `tests_n1_report_heures_ouvrees.ReportHorsFenetreTests`, sauf mention. **Rien n'est jamais supprimé pour une question d'heure : ce qui arrive hors des heures attend, puis part une fois.**

| Règle | Ce que la personne vit | Test |
|---|---|---|
| La nuit | rien ne sonne, rien ne s'affiche ; tout arrive à l'ouverture, avec « reçue pendant les heures calmes » | `test_emise_a_23h10…`, `test_une_notification_differee_est_invisible…`, `test_la_ligne_dit_recue…` |
| Jour non travaillé (samedi, dimanche, selon la société) | à l'ouverture du lundi | `test_emise_un_dimanche…` |
| Jour férié (fixes du Maroc remplis d'avance, mobiles saisis par la société) | à l'ouverture du jour travaillé suivant | `test_un_jour_ferie_est_saute` ; `tests_fg5_calendar` |
| Pont : vendredi soir, week-end, lundi férié | mardi à l'ouverture, une fois | **nouveau** `test_un_pont_attend…` |
| Aïd annoncé la veille au soir | **corrigé** : ce qui était prévu pour le matin du férié sonnait quand même ; l'heure est revérifiée au moment de livrer | **nouveau** `test_un_ferie_annonce_la_veille…` (rouge avant) |
| Serveur arrêté la journée, reparti à 23 h | **corrigé** : les lignes en retard partaient à 23 h ; elles attendent le matin | **nouveau** `test_un_balayage_en_retard…` (rouge avant) |
| Ramadan | 9 h à 15 h ; les heures habituelles reviennent le lendemain du dernier jour | `test_pendant_le_ramadan…`, **nouveau** `test_apres_le_ramadan…` |
| Ses propres heures (« Changer mes heures ») | elles réduisent celles de la société, jamais l'inverse ; elles tiennent après un férié | `test_deux_personnes…`, `test_des_heures_hors_du_ramadan…`, **nouveau** `test_ses_heures_apres_un_jour_ferie` |
| « Reporter » à une heure choisie | sonne à cette heure, même hors des heures de la société : c'est sa demande. Si ce jour est devenu férié depuis, à l'ouverture suivante (`test_reportee_a_un_jour_devenu_ferie…`) | **nouveau** `test_l_heure_choisie_par_la_personne…` |
| Ce qui sonne à toute heure : sécurité, client qui demande un rappel, rappel de tâche | tout de suite, même la nuit, même avec ses propres heures | `test_une_alerte_de_securite…`, `test_la_liste_des_exceptions…` |
| Nouveau prospect, prospect confié, le soir ou le week-end (F8, 02/01/2027, à la place du 04/10/2026) | dans la cloche tout de suite ; sonne à l'ouverture, une fois | `test_un_prospect_du_soir_se_lit_et_sonne_a_l_ouverture` et trois voisins |
| L'écran « Heures calmes » | **corrigé** : il disait « sauf une alerte de sécurité » ; il nomme maintenant ce qui sonne vraiment, selon le rôle | **nouveau** `test_l_ecran_dit_ce_qui_sonne…`, `NotificationsPreferences.whatsapp.test.jsx` |
| Une alerte très importante la nuit | attend aussi (décision du 25/09/2026) | `test_un_evenement_critique…` |
| Sujet traité pendant la nuit | la ligne ne part jamais | `tests_signals` `test_une_ligne_retenue_par_la_nuit_et_traitee…` |
| Le client ouvre cinq fois son devis la nuit | une seule ligne au matin | `tests_signals` `test_une_nuit_d_ouvertures…` |

## Le résumé du Directeur, le lendemain
| Règle | Test |
|---|---|
| 7 h 30, les jours travaillés seulement | `tests` `test_recap_et_balayage_muets…` |
| Après un pont, un seul résumé compte tous les jours d'absence ; ce qui l'attend sonne à l'ouverture ; il ne reste rien en attente | **nouveau** `test_le_lendemain_d_un_pont…` |
| Pendant le Ramadan, le résumé reste à 7 h 30 ; ce qui l'attend sonne à 9 h | **nouveau** `test_le_resume_garde_son_heure…` |
| Ce qui a déjà sonné n'y est pas compté une seconde fois | **nouveau** `tests_signals` `test_le_resume_du_directeur_ne_recompte_pas…` |

## « Ne pas déranger » et congés
- **« Ne pas déranger »** : aucun interrupteur de ce nom n'existe dans le produit, et aucune tâche décidée n'en demande un. Ce sont « Changer mes heures » et le choix des canaux par type qui jouent ce rôle. Rien n'a été inventé.
- **Congé déclaré** (`crm.PeriodeAbsence`) : il neutralise les mesures de suivi, et le module CRM écrit que le récapitulatif du matin « continue de partir ». Les notifications suivent donc leur cours pendant un congé. Inchangé.
