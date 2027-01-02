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
- **La liste de Salma ne baisse pas** : ses lignes sont des prospects sans appel et des devis sans réponse. Elles partent quand elle agit.
- **Une fausse alerte reste** : envoyer un devis ne compte pas comme premier contact, et l'alerte part 5 minutes après (CRM-2).

## Correction d'un rapport précédent
La première semaine disait qu'aucun e-mail ne partait vers l'équipe. C'était une clé mal nommée dans l'essai : il en part, comptés ci-dessus.

## Coupes décidées par le fondateur le 02/01/2027 : F1 à F8, toutes construites
Comptées du lundi au vendredi dans la semaine rejouée. « Envoi » : un push sur le téléphone. Aucune ne retire une ligne qui attend un geste.

| N° | Proposition | Gagné par personne et par jour | Avis |
|---|---|---|---|
| F1 | Le lundi, le Directeur ne reçoit que le résumé de la semaine (celui du jour porte les mêmes chiffres) | Directeur : 1 ligne et 1 envoi, le lundi | **Oui** |
| F2 | Pas d'e-mail « attend depuis 5 min » quand le téléphone a reçu l'alerte ; il reste si l'envoi a raté ou sans appareil | Commerciale : 6, 4, 5, 4, 4 e-mails, sur 7, 5, 6, 5, 5 | **Oui** ; revient sur une décision antérieure |
| F3 | « Lead non contacté » ne sonne plus si « attend depuis 5 min » a déjà sonné pour le même prospect ; la ligne reste | Commerciale : jusqu'à 0, 2, 1, 5, 1 envois | **Oui** |
| F4 | Les devis à relancer du matin en un seul envoi, « 3 devis à relancer » ; les lignes restent séparées | Commerciale : 0, 0, 1, 2, 2 envois | **Oui** |
| F5 | « Aucune relance due aujourd'hui » n'est plus envoyé : il n'y a rien à faire | Commerciale : 1 ligne, 1 envoi et 1 e-mail les jours sans relance (le lundi ici) | **Oui** |
| F6 | Le plan du matin de Tâches rejoint le résumé de 7 h 30 | Directeur : 0, 1, 1, 1, 1 envoi | Oui, si Tâches garde son plan à l'écran |
| F7 | Les six rappels « Nouveau lead assigné » de 8 h 30 en un seul envoi | Directeur : 5 envois les mercredi, jeudi, vendredi ; 0 sonnerie de moins, le téléphone les réunit déjà | Sans urgence |
| F8 | Un prospect du soir ou du week-end attend l'ouverture | Directeur : 2 sonneries les jours travaillés, 1 le week-end | **Non** : décision du 04/10/2026, un prospect rappelé vite signe mieux |

Technicien : rien à couper. Ses 6 à 8 envois par jour sont des interventions, des tickets et des réponses qui le concernent.
Les recommandations du tableau datent d'avant sa réponse ; il a tout pris, F8 compris.

| n° | Ce qui est construit | Preuve |
|---|---|---|
| F1 | Le lundi, seul celui de la semaine part ; il porte aussi le « nouveau depuis » et ferme celui du vendredi | `test_le_lundi_un_seul_recapitulatif` |
| F2 | Le téléphone a reçu l'alerte : pas d'e-mail. Envoi raté ou aucun appareil : l'e-mail part | `test_le_telephone_a_recu_l_alerte_pas_d_email`, `test_sans_telephone_chaque_email_part` |
| F3 | La ligne « Lead non contacté » arrive sans sonner si l'alerte de 5 min a sonné ; un prospect jamais annoncé sonne | `test_lead_non_contacte_ne_sonne_pas_une_seconde_fois` |
| F4 | « 3 devis à relancer », un push et un e-mail qui nomme les clients ; raté, il se reprend en un seul envoi, avec les devis encore ouverts | `test_les_devis_a_relancer_du_matin_en_un_seul_envoi`, `test_un_envoi_groupe_rate_se_reprend_en_un_seul_envoi` |
| F5 | Ni sonnerie ni e-mail, ligne classée ; le message part s'il signale des prospects que personne ne suit | `test_aucune_relance_due_n_est_plus_envoye` |
| F6 | « Tâches : 3 prévues aujourd'hui. » dans le récapitulatif ; le message de 8 h 30 garde sa ligne et ne sonne plus. Sans récapitulatif ce jour-là, il sonne | `test_le_plan_du_matin_rejoint_le_recapitulatif`, `test_un_plan_que_le_recapitulatif_n_a_pas_dit_sonne` |
| F7 | « Rappel : 6 prospects confiés », un envoi, six lignes | `test_les_rappels_du_matin_sonnent_une_fois` |
| F8 | La ligne est dans la cloche tout de suite ; push et e-mail attendent l'ouverture, et ne partent pas si elle a été vue entre-temps | `test_un_prospect_du_soir_se_lit_et_sonne_a_l_ouverture`, `test_un_prospect_lu_dans_le_week_end_ne_sonne_plus`, `test_un_prospect_d_avant_un_long_pont_sonne_a_la_reouverture` |

## F8 : ce qui change pour un prospect du vendredi soir

Le calendrier par défaut est du lundi au vendredi, de 8 h 30 à **20 h**. C'est celui qui s'applique, lu en production par le bureau le 02/01/2027 : aucune ligne de jours de travail, et pour les deux sociétés messages dès 8 h 30, appels de 9 h à 20 h, pause du vendredi de 11 h 30 à 15 h.

**Le lundi, ça sonne à 8 h 30, pas à 9 h.** Une notification est un message à l'équipe : elle suit l'ouverture des messages (`message_heure_debut`), pas celle des appels (décision du 25/09/2026). Chacun lit le prospect avant les premiers appels de 9 h. Pour la même raison, la pause du vendredi ne retient rien : un prospect de vendredi 12 h sonne à 12 h. Une personne qui a choisi ses propres heures est prévenue à leur début.

| Le prospect arrive | Avant | Maintenant |
|---|---|---|
| Vendredi 19 h | Sonne à 19 h | **Sonne à 19 h** : la journée n'est pas finie. Il n'attendrait que si la société ferme à 19 h ou avant |
| Vendredi 20 h 15 | Sonne à 20 h 15 | Dans la cloche à 20 h 15, sans bruit ; sonne lundi à 8 h 30 (le balayage passe toutes les cinq minutes) |
| Samedi ou dimanche | Sonne tout de suite | Dans la cloche tout de suite ; sonne lundi à 8 h 30 |
| Même chose, lundi férié | Sonne tout de suite | Sonne mardi à 8 h 30 |

Chaque prospect du week-end sonne encore séparément à l'ouverture. Un client qui demande qu'on le rappelle sonne toujours tout de suite, jour et nuit.
Un prospect qui attend depuis le vendredi soir a donc attendu environ 60 heures au moment où le téléphone sonne.

## Le lundi matin de la commerciale, à 390 px, après un week-end de prospects retenus
Rejoué sur la base d'essai, du vendredi 8 janvier 15 h au lundi 11 à 10 h, le lundi compté comme ouvré (il est férié en vrai). Quatre prospects confiés (vendredi 21 h 40, samedi 12 h 10 et 16 h 40, dimanche 17 h), un client qui demande un rappel (dimanche 19 h), un devis rouvert, une facture en retard.

| Heure | Le téléphone | La cloche, de haut en bas |
|---|---|---|
| Week-end | sonne une fois : la demande de rappel, dimanche 19 h | chaque prospect y est dès son arrivée |
| 8 h 20 (`lundi-8h20-tel.png`) | rien | **le client à rappeler en premier**, puis les quatre prospects, nom, ville, « Yassine vous confie ce prospect » |
| 8 h 30 | 6 envois : 4 prospects, relances, facture | |
| 8 h 35 | 4 envois : « sans premier contact », un par prospect | |
| 8 h 45 (`lundi-8h45-tel.png`) | | quatre cartes rouges « attend depuis 5 min », les relances, la facture, et **le client à rappeler en septième** |

Corrigé ici : « Lead non contacté », écrit pendant le week-end, sonnait en plus de l'arrivée (3 envois de trop à 8 h 30 : 9 → 6), `test_lundi_le_prospect_du_week_end_ne_sonne_pas_deux_fois` ; la carte rouge cachait le nom entier et la ville, elle dit maintenant « Aussi : Nouveau lead assigné — Ghita Chraibi, Tanger » (`NotificationBell.test.jsx`). Aucun défilement horizontal. Le texte et l'heure des cartes rouges sont à CRM (CRM-3, CRM-6).

**À décider, rien n'est construit.**
- **L1.** Un client qui demande un rappel reste en tête de « À faire » tant que sa ligne est ouverte. Avis : oui.
- **L2.** À l'ouverture, les prospects retenus font un seul envoi, « 4 prospects confiés », les lignes restant séparées, comme F4 et F7. Avis : oui, 3 envois de moins ce lundi-là.

## Relecture neuve de K1, K2 et F1 à F8
Personne ne peut toucher la ligne d'un autre, ni dans sa société ni dans une autre ; aucun « à faire » ouvert ne se perd ; demande de rappel et alerte de sécurité sonnent le week-end. Une approbation attend l'ouverture, comme avant F8. Neuf défauts trouvés, corrigés ; chaque test est rouge sans la correction (le premier couvre deux défauts, le dernier aussi).

| Défaut | Test |
|---|---|
| Rouvrir une information de plus de 60 jours la faisait disparaître ; une information reportée pouvait être archivée avant son retour | `test_une_vieille_information_rouverte_ou_reportee_reste` |
| Envoi groupé raté : seule la première ligne se reprenait, et si elle était traitée les autres ne sonnaient jamais | `test_un_envoi_groupe_rate_se_reprend_en_un_seul_envoi` |
| Après une fermeture de plus de 4 jours, un envoi raté ne se reprenait pas | `test_apres_un_long_pont_un_envoi_rate_se_reprend` |
| Après plus de 15 jours, un prospect ne sonnait jamais (60 jours maintenant) | `test_un_prospect_d_avant_trois_semaines_de_conges_sonne` |
| Arrivé à 8 h 20, il sonnait à 8 h 35 | `test_arrive_juste_avant_l_ouverture_il_sonne_a_l_ouverture` |
| Récapitulatif coupé : le plan du matin ne sonnait plus non plus | `test_le_plan_sonne_si_le_recapitulatif_ne_sonne_plus` |
| Avec des heures personnelles, un prospect reporté sonnait plus tard que demandé, et le premier d'un groupe jamais | `test_des_prospects_reportes_sonnent_a_l_heure_demandee` |

## Deuxième relecture, puis le téléphone (02/01/2027)
Un relecteur neuf a cherché ce que le tour précédent avait cassé : huit défauts, tous reproduits par une sonde, puis corrigés (adaefedc0af).

| Défaut | Maintenant | Test |
|---|---|---|
| Deux rappels et un prospect neuf ratés ensemble : plus rien ne sonnait, ou un mauvais nombre | deux envois justes | `test_un_prospect_neuf_rate_n_entre_pas…` |
| Un prospect du soir reporté perdait son e-mail et sa reprise | l'e-mail part au retour, une fois | `test_un_prospect_du_soir_reporte…` |
| Un rappel sonnait la nuit ou un férié si la ligne avait été reportée avant | il attend l'ouverture | `test_un_rappel_ne_sonne_pas_la_nuit…` |
| « Lead non contacté » muet alors que l'arrivée ne sonnerait pas | il sonne | `test_lead_non_contacte_sonne_si…` |
| Cloche coupée pour les arrivées : deux sonneries le lundi | une seule | même test |
| Un envoi groupé raté perdait son e-mail si une ligne avait été reportée | l'e-mail part | `test_un_groupe_rate_garde_l_email…` |
| « Publier » attendait les envois de qui a coupé la cloche | ils partent après, en 5 min au plus | `test_publier_n_attend_pas_non_plus…` |
| Une information rouverte la veille de ses 60 jours partait la nuit | elle reste 60 jours | `test_une_vieille_information_rouverte…` |

**Au téléphone** (f5439bb1bcc, d6afb18815c, aff062c3e29), chaque point vu par de vraies tapes à 390 px avant correction : deux tapes rapides publiaient ou supprimaient une annonce, et terminaient deux cartes ; la bulle dit maintenant laquelle. Une panne affichait « Aucune règle ». La page du Directeur commence par les annonces et les réglages, le journal des envois est en bas et montre cinq lignes ; un canal resté muet exprès n'y est plus dit « Envoyée ». La pastille compte les lignes qu'on voit. Trois alertes aux noms voisins disent quand elles partent. Une lecture obligatoire passe en tête des annonces.

**Troisième relecture, second rejeu au téléphone** (ce859077f02, 0f0754207da, 94b6f9815ff, 327df20f877). Sept défauts côté serveur et cloche, un test par règle : une double tape sur « Terminé » pouvait toucher « Approuver » qui remontait dessous ; l'alerte « Lead non contacté » muette quand l'arrivée partait au résumé ; un e-mail en double au retour d'un report ; une écriture ratée qui pouvait défaire le geste de l'émetteur ; une ligne « en attente » pour qui a tout coupé ; deux sonneries le lundi quand les deux cloches sont coupées ; le suivi qui annonçait un canal de moins que l'envoi. À l'écran : une double tape sur un réglage de rôle faisait mentir « Annuler », ou le touchait (cinq cas rejoués, cinq justes) ; la fenêtre de confirmation disparaissait sans un mot (huit cas sur huit restent maintenant ouverts) ; les listes de personnes se relisent après une panne ; cinq annonces avant « Voir les autres annonces ». Limite connue : une seconde tape plus d'une demi-seconde après la première confirme.
