# Les canaux, de l'émission à la réception

Chaque type × chaque canal × chaque moment est joué par `tests_n1_report_heures_ouvrees.ChaqueTypeChaqueCanalTests` (les
types de l'énumération, pas un échantillon) : à chaque fois un envoi par canal, ni plus tôt, ni deux fois, ni jamais.
Les tests sans module cité sont dans `apps/notifications/`. « CTCC » : cette classe. « RAE » :
`tests_apar19_canaux_honnetes.RepriseApresEchecTests`. Les serveurs d'envoi sont remplacés par des doubles : aucun vrai push
ni e-mail n'est parti.

## Quand ça part

| Moment | Cloche | Push | E-mail | WhatsApp | Test |
|---|---|---|---|---|---|
| Heures de travail | Tout de suite | Tout de suite | Tout de suite, si choisi | Jamais envoyé | CTCC `test_aux_heures_de_travail_tout_part_une_fois` |
| La nuit | À l'ouverture (ou à l'heure choisie par la personne) | Idem | Idem | Jamais envoyé | CTCC `test_la_nuit_tout_attend_l_ouverture` ; heures de la personne : `test_deux_personnes_deux_heures_de_remise` |
| Dimanche, jour férié | À l'ouverture du jour travaillé suivant | Idem | Idem | Jamais envoyé | CTCC `test_un_jour_non_travaille_tout_attend_le_suivant` ; férié : `test_un_jour_ferie_est_saute` |
| À toute heure : rappel demandé par un client, rappel d'une tâche (les prospects attendent l'ouverture depuis F8) | Tout de suite | Tout de suite | Tout de suite, si choisi | Jamais envoyé | CTCC (les deux tests ci-dessus) |
| À toute heure : changement de sécurité | Tout de suite | Tout de suite | Tout de suite, même coupé | — | RAE `test_un_changement_de_securite_rate_repart_meme_la_nuit` ; `tests_ntsec30_security_change` |
| À toute heure : connexion depuis un nouvel appareil, accès d'urgence, anomalie d'identité | Tout de suite | Tout de suite | Si choisi | — | `ReportHorsFenetreTests.test_une_alerte_de_securite_part_a_toute_heure` |
| Directeur : ce qui l'attend | Tout de suite (la nuit : à l'ouverture) | Idem | Idem | Jamais envoyé | CTCC `test_chez_le_directeur_le_reste_tient_dans_un_resume` |
| Directeur : le reste | Rangé, lu, après le résumé de 7 h 30 | Un seul, celui du résumé | Un seul, celui du résumé | — | Même test ; `ResumeDuDirecteurTests` |
| Prospect ou ticket confié, retouché dans la minute | Tout de suite, à jour | Une minute après la dernière retouche | Idem | — | `RetouchesTests` ; RAE `test_une_retouche_apres_l_envoi_part_aussi` |
| Canal coupé par la personne | Rien, sauf sécurité, mention, approbation | Idem | Rien | Rien | CTCC `test_canaux_coupes_rien_ne_sort_sauf_ce_qui_ne_se_coupe_pas` |

WhatsApp : aucun transport n'existe côté serveur. Le journal écrit « non envoyé : canal non configuré », jamais « envoyé »
(`test_whatsapp_jamais_envoye_sans_transport`, `test_journal_honnete`).

**Code de signature (D-PP-39).** Il part à toute heure, tous les envois coupables coupés : CTCC
`test_le_code_de_signature_part_a_toute_heure_tout_coupe`. Il n'a pas d'interrupteur :
`parametres.tests_envois_clients_complets.InterrupteursProuvesTests.test_seuls_les_codes_et_liens_demandes_restent_sans_arret`.
Sans canal, le client voit un refus et non « Code envoyé », et aucun code ne reste valable :
`ventes.tests.test_adev20_otp_sans_canal.test_otp_signature_409_sans_canal`. Il n'est pas repris plus tard : il ne vaut que dix
minutes, le client en redemande un.

## Quand un canal échoue

| Panne | Ce qui se passe | Test |
|---|---|---|
| Push ou e-mail refusé, un autre canal est passé | Rien de plus : la personne est prévenue. Le journal garde « échec » | RAE `test_un_canal_parti_suffit` |
| « À faire », aucun canal passé, pas vu après 15 min | Push, sinon e-mail, sauf celui que la personne a coupé | `EtatParCanalTests.test_un_a_faire_non_vu_part_par_e_mail_une_seule_fois`, `test_vu_deja_parti_ou_coupe_rien_ne_part_en_double` |
| Information, ou compte du portail | Le canal qui a échoué est retenté, jamais un autre | RAE `test_une_panne_qui_passe_livre_une_seule_fois`, `test_un_compte_du_portail_est_repris_par_le_canal_rate` |
| La panne dure | Reprises à 15 min, puis 1 h, puis 4 h, dans les heures de la personne ; ensuite, abandon. Une ligne au journal par essai | RAE `test_une_information_est_reprise_trois_fois_puis_abandonnee` |
| Cloche coupée pour ce type | Une ligne masquée garde les reprises (1 h, 4 h), puis disparaît | RAE `test_cloche_coupee_la_reprise_reste_invisible`, `test_cloche_coupee_la_reprise_s_arrete` |
| Serveur arrêté ou file perdue avant l'envoi | L'envoi dû est rattrapé après 15 min ; l'original, s'il arrive ensuite, ne part pas | RAE `test_un_envoi_jamais_parti_est_rattrape_sans_doublon` |
| Serveur arrêté pendant l'envoi | Le message a pu partir : il n'est pas renvoyé, la ligne reste dans la cloche avec « envoi interrompu » | RAE `test_un_envoi_interrompu_ne_repart_pas` |
| Service d'envoi muet | 10 secondes au plus par appareil ou e-mail, puis échec et reprise | RAE `test_un_service_muet_est_abandonne_apres_dix_secondes` |
| Appareil désinscrit | Son abonnement est retiré ; sans autre appareil, aucune reprise | RAE `test_un_appareil_desinscrit_est_retire_et_ne_se_reprend_pas` |

**Avant ce passage** : une information ou un e-mail de sécurité raté n'était jamais retenté ; l'e-mail de sécurité raté ne
laissait aucune trace ; un envoi perdu entre l'écriture et le départ ne repartait pas ; cloche coupée, une nuit interrompue
pouvait faire apparaître la ligne.

**Limites connues.** Deux appareils dont un seul a reçu : compté comme parti. Cloche coupée et serveur arrêté pendant
l'envoi : il ne reste que le journal du serveur.

## Volume et deux sociétés

| Cas | Mesure | Test (`tests.VolumeEtDeuxSocietesTests`) |
|---|---|---|
| 500 non lues | Liste (50 par page) et compteur : 4 requêtes chacun, autant qu'avec 5 lignes ; environ 30 ms et 12 ms ici, avec chaque rôle fourni. Aucun N+1 | `test_le_nombre_de_requetes_ne_depend_pas_du_nombre_de_lignes` |
| 50 fois le même devis | Une ligne « ×50 », un push | `test_cinquante_fois_le_meme_dossier_une_ligne_un_push` |
| 50 prospects différents, 50 gestes | 50 lignes, 50 push | `test_cinquante_dossiers_differents_restent_cinquante` |
| Une personne, deux sociétés | Chaque cloche ne montre et ne compte que la sienne. **Corrigé** : son rôle dans la société du message décide, et non celui de sa société d'attache (elle recevait dans l'une ce que seul son rôle dans l'autre permet) | `test_une_personne_de_deux_societes`, rouge sans le correctif |

Ses réglages et ses heures valent pour ses deux sociétés. Un push de l'autre société ouvre l'application sur la société
affichée : à savoir, pas traité ici. Les listes de destinataires (direction, magasin) ne prennent que les comptes dont c'est la
société d'attache.

## Réglages à 390 px et au lecteur d'écran

Écran réel, 390 × 844, clair et sombre, avec un Directeur, un Admin Ventes et un Technicien, toutes les familles ouvertes :
100 à 138 commandes, toutes nommées, aucun nom d'interrupteur ou de bouton en double, cibles d'au moins 44 px, aucun débord,
0 erreur axe. Un interrupteur se bascule au clavier, garde le focus, et le geste est annoncé.

Noms corrigés : « Couper / Activer » dit quoi et où, « Annuler » dit quel geste, « Remettre dans la cloche » dit quel type,
« Fermer » dit quoi, la seconde heure s'appelle « Me prévenir jusqu'à ». Tests : `NotificationsPreferences.whatsapp.test.jsx`,
« Lu par un lecteur d'écran ». Les colonnes « par e-mail » sont prouvées par ce test : la base d'essai n'a pas d'e-mail branché.

## Preuve de remise : où le bureau regarde

Un seul endroit : Paramètres, Notifications, carte « Suivi des envois » (Directeur et administrateur). Filtres « Toutes »,
« Ratées », « En attente ». Chaque ligne dit le type, la personne et l'heure, **jamais le texte** : il peut citer un client ou
un message privé. Tests : `tests_apar19_canaux_honnetes.SuiviDesEnvoisTests`, et « Suivi des envois » dans
`NotificationsAdminSection.test.jsx`.

| État | Cloche | Téléphone | E-mail | Test |
|---|---|---|---|---|
| En attente | heures calmes ou report, avec l'heure de retour | pareil | pareil | `test_en_attente_la_nuit` |
| Dans le résumé | « Attend le résumé », puis « Comptée dans le résumé » | « Non envoyée, compté dans le résumé » | pareil | `test_comptee_dans_le_resume_du_directeur` |
| Envoyée | « Reçue, pas encore vue », puis « Vue » dès que la cloche est ouverte | acceptée par le service d'envoi | acceptée par le service d'envoi | `test_partie_puis_vue_puis_ouverte_dans_la_cloche` |
| Ouverte | ligne touchée | l'alerte du téléphone a été touchée | le bouton de l'e-mail a été suivi | `test_ouverte_depuis_le_telephone_ou_l_e_mail` |
| Ratée | sans objet | refusée, avec l'heure du prochain essai | pareil | `test_ratee_dit_sa_reprise_puis_son_abandon` |
| Non envoyée | sans objet | « aucun appareil activé », « coupé dans les réglages » | « aucune adresse », « coupé » | `test_non_envoyee_dit_pourquoi` |
| Terminée | oui | | | `test_partie_puis_vue…` |
| Non suivie | | envoyée avant ce suivi | pareil | `test_d_avant_le_suivi` |

**Ce qui est retenté.** Un envoi raté, ou un « à faire » pas encore vu : 15 min après, puis 1 h, puis 4 h, trois essais au
plus, aux heures de la personne ; sur le téléphone, sinon par e-mail. Plus rien dès qu'elle l'a vu. WhatsApp ne part jamais
tout seul.

**Comment « Ouverte » est su.** Le lien du push et le bouton de l'e-mail portent le numéro de la notification
(`?notif=12.email`). L'application la marque lue, note le canal et nettoie l'adresse. Avant, ouvrir depuis le téléphone ou un
e-mail laissait la ligne « non lue ». Un push qui réunit plusieurs dossiers ouvre la liste et ne marque rien.

**Ce que personne ne peut affirmer.** « Envoyée » ne prouve pas que le téléphone l'a montrée, ni que l'e-mail n'est pas dans
les indésirables. Un e-mail lu sans toucher le bouton reste « Envoyée » : aucune image espion n'est ajoutée.

Captures : `captures-suivi/suivi-1440.jpg`, `suivi-390.jpg`.

## Le texte dans la cloche

La ligne montre le nom du dossier, puis la phrase ; sans phrase, le titre et le texte de l'e-mail. Trois lignes au plus dans la
cloche, six dans la liste « Confort », une dans « Compact » ; au-delà, des points de suspension. Avant, une ligne avec un nom
de dossier mais sans phrase perdait son texte. Test : « la ligne montre aussi le texte servi, jamais le titre seul »
(`NotificationBell.test.jsx`). Captures : `captures-suivi/cloche-1440.jpg`, `cloche-390.jpg`.
