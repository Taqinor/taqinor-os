# Une semaine chargée, comptée pour trois personnes

Du lundi 4 au dimanche 10 janvier 2027, base d'essai, vraies routes et vraies tâches planifiées, horloge avancée de 5 en 5 minutes. Jouée deux fois avec les mêmes gestes : avant les retouches, puis sur le code fbabc5c2ce4. Chaque jour travaillé : 6 prospects du site (dont 2 le soir), 2 prospects confiés à la commerciale, 3 devis envoyés, 3 ouverts, 2 interventions, 1 ticket, 1 demande d'achat, 3 échanges avec citation, les tâches personnelles.

Volumes choisis par cette session, pas mesurés en production. Le technicien ne part pas pour toutes ses interventions, la commerciale n'appelle pas tout le monde : c'est voulu, pour voir ce qui s'accumule.

## Ce que chacun reçoit, par jour (lun. mar. mer. jeu. ven. sam. dim.)
| | Yassine, Directeur | Salma, commerciale | Youssef, technicien |
|---|---|---|---|
| Lignes dans la cloche | avant 14 13 14 13 14 1 1, après 20 19 20 19 20 2 2 (voir SEM-18) | 17 26 25 22 16 1 0 | 6 9 6 9 7 0 0 |
| Envois au téléphone | 14 13 20 19 20 1 1 | 14 12 22 17 12 1 0 | 6 8 6 8 7 0 0 |
| Sonneries réelles (même minute, même sujet = une) | 13 13 13 13 14 1 1 | 12 12 13 11 10 1 0 | 5 7 5 7 6 0 0 |
| E-mails, avant | 0 | 7 5 **9** 5 5 0 0 | 0 |
| E-mails, après | 0 | 7 5 **6** 5 5 0 0 | 0 |
| Comptées dans le résumé de 7 h 30, avant | **24 16 17 22 16 3 2** | pas de résumé | pas de résumé |
| Comptées dans le résumé de 7 h 30, après | **18 10 11 16 10 2 1** | | |
| Cartes encore ouvertes le mercredi à 18 h 30 | 52 → **44** | 30 → 30 | 17 → **14** |
| Cartes encore ouvertes le samedi | 94 → **76** | 47 → 47 | 31 → **25** |

Une carte réunit les lignes du même dossier : c'est ce que la personne voit. Les alertes de connexion, causées par les navigateurs de l'essai, ne sont pas comptées.

Captures, avant à gauche et après à droite, le mercredi à 18 h 35 : `captures-semaine/trois-dir-bureau.jpg`, `trois-dir-tel.jpg`, `trois-com-…`, `trois-tec-…`. Aucun défilement horizontal, aucune réponse en erreur.

## Ce qui a été coupé ou réuni
Règle commune : rien de ce qui attend un geste ne disparaît avant que le geste soit fait ou que sa date soit passée.

| N° | Ce qu'une personne appelait du bruit | Règle | Commit, test (`tests_signals` sauf mention) |
|---|---|---|---|
| SEM-18 | un prospect arrivé et confié dans le même geste : deux lignes, deux sonneries, et recompté le lendemain | une seule sonnerie ; sans push de la demande, la passation sonne. Chez le Directeur, la demande se lit tout de suite, dans la même carte, avec l'historique de ses visites du site, au lieu d'être recomptée le lendemain : plus de lignes reçues, pas plus de cartes ni de sonneries | a4077f80db3, fbabc5c2ce4 `test_un_prospect_arrive_et_confie…`, `test_sans_push_de_l_arrivee…` |
| SEM-19 | deux lignes sur la même fiche, l'une avec un ancien lien | un ancien lien nomme aussi son dossier | a4077f80db3 `test_un_ancien_lien_nomme_aussi_son_dossier` |
| SEM-20 | plusieurs alertes du même dossier dans la minute | une sonnerie, qui compte et ouvre le dossier | 2a51936204b `serviceWorker.test.js` |
| SEM-21 | quatre prospects qui attendent ensemble : quatre e-mails | un e-mail en 5 minutes si le téléphone a sonné ; les lignes restent toutes | 2a51936204b `test_des_prospects_qui_attendent…`, `test_sans_telephone_chaque_email_part` |
| SEM-22 | « Nouveau lead assigné » deux jours après | « Rappel : … » | 2a51936204b `test_le_push_d_un_rappel…` |
| SEM-23 | deux relances ouvertes du même devis | la dernière remplace la précédente | 54b11ec59af `test_un_devis_a_relancer…` |
| SEM-24 | un « Message de 15 h », un plan et un bilan par jour, tous ouverts | celui du jour remplace celui de la veille | f85a1195912 `test_les_messages_de_taches_du_jour…` |
| SEM-25 | « Une tâche à 11 h » et « Rappel visite » d'hier | terminés le lendemain ; la tâche reste dans Tâches, et « Visite réservée » par un client reste à traiter | f85a1195912 `test_un_rappel_dont_l_heure_est_passee…` |
| SEM-26 | l'intervention déjà commencée, la visite déjà rendue | terminées au départ, à l'annulation, au rendu ; une intervention déplacée n'a qu'une ligne, avec la nouvelle date. Le rejeu a montré que « Départ dépôt » ne change pas le statut : pris en compte | 45079658b55, 21d570caf12 `test_une_intervention_partie_ou_annulee…`, `test_une_visite_suit_son_etat` |
| SEM-27 | un récapitulatif par matin, tous ouverts | celui du jour remplace celui de la veille ; l'hebdomadaire reste | 24a870ea892 `tests_n1_report_heures_ouvrees` `test_le_recapitulatif_du_jour_remplace…` |

Chaque test a été lancé sur le code d'avant (rouge), puis sur le nouveau (vert).

**Un défaut de ce tour, trouvé et corrigé** : la première version de SEM-18 supprimait la ligne de la demande chez le Directeur, et avec elle « A visité le site 2 fois ». Trois tests du CRM (`TestAccrocheWebhookLead`) l'ont montré ; verts depuis fbabc5c2ce4. Une branche assemblée entre a4077f80db3 et ce correctif porte ce défaut.

## Gardé, et pourquoi
- **Un prospect sonne le soir et le week-end** : décision du 04/10/2026.
- **Les rappels de 8 h 30** : jusqu'à six envois au Directeur, une seule sonnerie sur son téléphone.
- **« Attend depuis 5 min » par e-mail en plus du téléphone** : décision antérieure. C'est le plus gros poste de Salma ; le réunir par personne se fait dans le CRM (demande CRM-3).
- **La liste de Salma ne baisse pas** : ses lignes sont des prospects sans appel et des devis sans réponse. Elles partent quand elle agit.
- **Une fausse alerte reste** : envoyer un devis ne compte pas comme premier contact, et l'alerte part 5 minutes après (CRM-2).

## Correction d'un rapport précédent
La première semaine disait qu'aucun e-mail ne partait vers l'équipe. C'était une clé mal nommée dans l'essai : il en part, comptés ci-dessus.

## Question au fondateur, toujours ouverte
Le lundi à 7 h 30, le résumé du jour et celui de la semaine portent les mêmes chiffres. Garder seulement celui de la semaine ce jour-là ? (recommandé)
