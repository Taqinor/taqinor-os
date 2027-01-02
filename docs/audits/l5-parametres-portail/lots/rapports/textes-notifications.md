# Ce que la personne lit dans ses notifications

Chaque texte ci-dessous a été relevé à l'envoi pendant les tests de l'application (3 667 envois), puis relu. 96 types ont au moins un exemple. Deux types envoyés n'en ont pas : « Annonce à lire : rappel » (« À lire et à confirmer : » puis le titre de l'annonce) et « Fenêtre de maintenance annoncée » (« Fenêtre de maintenance » puis le délai, et la description écrite par l'administrateur). Les noms viennent des jeux d'essai ; leurs références y sont remplacées par des références au format réel.

## L'écriture de la maison, appliquée à tous les modules

| Le module écrit | La personne lit |
|---|---|
| 2026-07-10 | 10/07/2026 |
| 12 390 MAD ; 50000.0000 DH | 12 390 DH ; 50 000 DH |
| 26.96 % | 26,96 % |
| Nouvelle date : None | Nouvelle date : à préciser |
| 1 relance(s), 2 chantier(s) livré(s) | 1 relance, 2 chantiers livrés |

- Les mots d'une personne (message, annonce, réponse du client, tâche) et tout ce qui est entre « » ne changent jamais.
- Les quatre premières règles s'appliquent à l'enregistrement (`gabarit.au_format`). Le pluriel s'applique à la lecture, dans la cloche, l'e-mail et le téléphone (`gabarit.accorde`) : cinq tests d'autres modules relisent leur propre « (s) » en base, et ils ont raison de le retrouver.
- Tests : `TextesLusParUnePersonneTests` (`tests_vx212_pourquoi_je_recois_ca.py`), par famille d'envoi.

## Réécrit dans ce module

| Avant | Après |
|---|---|
| Approbation escaladée. « … reste en attente depuis 3+ jours ouvrés. » | Approbation sans réponse. « … attend une décision depuis au moins 3 jours ouvrés. » |
| Approbation décidée. « Votre demande a été rejetée. » | Demande refusée. « Votre demande « … » a été refusée. » |
| « L'étape « … » attend une décision (processus BPM). » | « L'étape « … » attend votre décision. » |
| Réquisition à approuver | Demande d'achat à approuver |
| « Une revue est demandée sur le document 12. » | « Votre avis est demandé sur le document « … ». » |
| Équipement « #12 » | Équipement « sans numéro de série » |
| « Un lead à fort potentiel (score 90) attend… 5 minute(s) ouvrée(s) (seuil : 2). Contactez-le vite. » | « Ce prospect très intéressé attend un premier contact depuis 5 minutes de travail (objectif : 2). Appelez-le maintenant. » |
| « … a dépassé son délai SLA » | « … a dépassé son délai » |
| « Le devis … a expiré automatiquement (date de validité dépassée). » | « Le devis … a expiré : sa date de validité est passée. » |
| ⏰ De retour : approbation en attente | De retour : une approbation attend votre décision |
| Lecture obligatoire en attente : … | À lire et à confirmer : … |

Facture réglée, bon de commande créé, ticket résolu, devis expiré et prospect très intéressé ont aussi reçu leur ligne de cloche : le client, puis une phrase courte.

## Types renommés (34)

| Avant | Après |
|---|---|
| Réponse email du client sur un devis | Réponse du client par e-mail |
| Lead chaud non contacté (escalade) | Lead chaud pas encore contacté |
| Rappel demandé non actionné (SLA) | Rappel demandé, pas encore fait |
| Lead Meta rattrapé par le pull (webhook muet) | Lead Meta arrivé en retard |
| Nouveau lead non touché (objectif dépassé) | Nouveau lead sans premier contact |
| Vous avez été mentionné | Votre nom est cité |
| Relance lecture obligatoire | Annonce à lire : rappel |
| Approbation escaladée | Approbation sans réponse depuis longtemps |
| Brouillon de relance BCF proposé | Relance fournisseur à envoyer |
| Retard planning projet | Projet en retard |
| Alerte géofencing véhicule | Véhicule hors de sa zone |
| Code défaut moteur critique (DTC) | Panne moteur signalée par un véhicule |
| Incident QHSE critique | Incident critique |
| Post social à publier (rappel) | Publication à faire sur les réseaux |
| Client promoteur — proposer le parrainage | Client très satisfait : proposer le parrainage |
| Rapport O&M envoyé au client | Rapport d'entretien envoyé au client |
| Divergence RIB paie ↔ RH | RIB différent entre la paie et la fiche |
| Run de paie prêt (validé) | Paie du mois prête |
| Demande d'achat en attente (SLA) | Demande d'achat en attente de décision |
| Tranche d'échéancier à facturer | Tranche à facturer |
| ⏰ De retour | Ligne reportée, de retour |
| Récapitulatif feedback produit | Récapitulatif des avis sur l'ERP |
| Feedback marqué important | Avis sur l'ERP marqué important |
| Idée reçue (bienvenue) | Idée reçue |
| Demande de session support | Demande d'accès de l'assistance |
| Prévisions de demande générées (mensuel) | Prévisions de demande du mois prêtes |
| Cycle S&OP ouvert automatiquement | Nouveau cycle de prévision ouvert |
| Écart de prévision important (MAPE) | Écart de prévision important |
| Appareil suivant plusieurs prospects (concurrent suspecté) | Concurrent possible |
| Visite technique validée (feu vert) | Visite technique validée |
| Webhook désactivé automatiquement | Connexion externe arrêtée |
| Taux d'erreur élevé sur une intégration | Connexion externe en erreur |
| Jalon de chantier atteint | Étape de chantier franchie |
| Dossier en retard (échéance dépassée) | Dossier en retard |

« Lead non contacté (SLA) » reste : un test du CRM fixe ce libellé (T27).


## Demandes aux autres modules

Ces phrases sont écrites dans les fichiers d'autres modules : rien n'y a été touché. Les dates, montants et « None » qu'elles contiennent sont déjà corrigés à l'envoi, les pluriels « (s) » à la lecture ; ce qui suit ne peut se corriger qu'à la source.

| N° | Module, endroit | Ce que la personne lit | Proposition |
|---|---|---|---|
| T1 | CRM `webhooks.py:2717` | « ⚠ Lead site web non mappé… Un payload du site web (#9) n'a pas pu être converti en lead (ValueError) » | « Une demande du site n'a pas pu être lue. Ouvrez-la pour créer le prospect. » |
| T2 | CRM `crm/leads_score.py:203` | « Lead MQL : X… a franchi le seuil MQL (score 90) » | « X est prêt à être appelé : son intérêt est élevé. » |
| T3 | CRM `recycler_leads_non_travailles.py:141` | « dépasse le SLA de première prise de contact » | « attend un premier contact depuis plus longtemps que prévu » |
| T4 | CRM `cadence_filet.py:1156, 1185` | « Acompte non reçu à J+14 », sous le type « Devis accepté » | « Acompte attendu depuis 14 jours » ; un type à part, pour pouvoir le régler sans toucher aux devis acceptés |
| T5 | CRM `cadence_signaux.py:831`, `escalader_rappels_demandes.py:108` | « ☎ … a demandé un RAPPEL téléphonique (pas une réponse WhatsApp) », « Rappel non actionné » | Sans signe ni majuscules : « X demande qu'on l'appelle », « X attend toujours votre appel » |
| T6 | CRM `visites.py:848, 985` | « 🔴 », « (fiche #416) », « Signal FAIBLE : au Maroc une IP… » | Le nom du prospect sans numéro de fiche ; « même connexion Internet » à la place d'« adresse IP » |
| T7 | CRM `visites_rdv.py:605` | « via le lien de réservation (RDV #1) » | Retirer « (RDV #1) » |
| T8 | CRM `cadence_reponses.py:226, 1688`, `bilan_hebdo_relances.py:117` | « relances héritées » ; des tirets seuls quand une valeur manque | « relances reprises » ; « pas encore mesuré » |
| T9 | Visites `services.py:88, 164`, CRM `receivers_cadence.py:635` | « Visite technique assignee », « Idrissi Salma [CONTACTED] », « Reserve  [NEW] », « feu vert » | Accents ; nom et prénom du prospect, jamais `str(lead)`, qui écrit la clé de l'étape |
| T10 | Publicité `alerts.py:153, 451`, `tasks.py:1031`, `digest.py:255` | « Stop-loss… insuffisantes pour c-active… jamais un skip muet », « Le pull de rattrapage… webhook… voir docs/crm/… », « SLA configuré dépassé », une adresse de page dans le titre | Le nom de la campagne, ce qui se passe, ce qu'il y a à décider ; le lien est déjà celui de la ligne |
| T11 | Stock `tasks.py:78-81, 314, 358` | « Sous le seuil effectif », « zones entrepôt en sur-capacité » | « Sous leur seuil : … », « Zones presque pleines : … » |
| T12 | Stock `services.py:6417, 8108`, `tasks.py:143` | « BCF annulé (BCF-…) », « a confirmé le BCF » ; le brouillon contient une adresse `/api/django/…` incomplète | « Bon de commande fournisseur annulé » ; une adresse complète |
| T13 | Chantiers `services.py:4910` | « Intervention replanifiée — #44 », date absente | Le client et le chantier à la place du numéro ; ne rien envoyer sans nouvelle date |
| T14 | Chantiers `services.py:6534, 6447` | « Pose atteint », « tranche non encore facturée » | « Pose terminée », « La tranche Solde est à facturer. » |
| T15 | Chantiers `services.py:7445` | « réquisition » (l'écran dit « demande d'achat ») | « demande d'achat » |
| T16 | SAV `tasks.py:301, 377, 460, 490` | « Escalade SLA (J+0 responsable) », « échéance SLA », « requiert une attention immédiate » | « Ticket en retard », « délai dépassé depuis le 01/01/2027 » |
| T17 | SAV `receivers.py:227`, `tasks.py:140` | « Le chantier #321 » ; « 1 ticket SAV préventif ont été créés (avance 10 j) » | Le client et la référence du chantier ; « 1 visite créée » |
| T18 | Ventes `recouvrement.py:867` | « (niveau 1) », deux adresses complètes dans le texte | « Aucune réponse depuis 2 jours. » ; le lien et le message WhatsApp restent sur la fiche |
| T19 | Ventes `coherence/notification.py:63` | « DOC_ACCEPTE_SANS_DATE… python manage.py audit_coherence --json » | La phrase française seule et le numéro du devis |
| T20 | Ventes `demande_visite.py:149`, `devis_envoi.py:783` | « (client : Tazi ) » ; l'identifiant de connexion du collègue | Le nom sans espace de trop ; son prénom |
| T21 | Supervision `report.py:289`, `services.py:670` | « Rapport O&M mensuel envoyé — système R-1 » | « Rapport d'entretien du mois envoyé à … » |
| T22 | GED `services.py:4041` | « expire dans 0 jour », « 0/0 signataire ont signé » | « expire aujourd'hui », « Personne n'a encore signé » |
| T23 | Identité `breakglass.py:143` | « Accès break-glass accordé à t3 par director » | « Accès d'urgence accordé à X par Y » |
| T24 | Activités `records/services.py:346, 244`, `views.py:899, 1144` | « ⏰ De retour : … » ; l'identifiant de connexion à la place du prénom | « De retour : … » ; `gabarit.prenom_de` |
| T25 | Écrans `uxviews/views.py:272`, Paramètres `scheduled.py:272` | « (écran crm.leads) », « statuts.devis.tres_chaud [ar] » | Le nom de l'écran ; le texte français à traduire |
| T26 | Sociétés `adminops/receivers.py:74` | « votre quota de 1 sièges » | « votre limite de 1 compte » |
| T27 | CRM `tests_crx27_notifications_dediees.py:52` | Le test fige le libellé « Lead non contacté (SLA) » : c'est le seul libellé laissé avec « SLA » | Accepter « Lead pas encore contacté », que ce module posera alors |
| T28 | Tous les envois sans `objet` ni `phrase` | La ligne de la cloche montre le titre et le début du texte de l'e-mail | Passer `objet=objet_de(fiche)` et une `phrase` courte à `notify` |
| T29 | Ventes, relances d'après-devis (type `devis_nudge_due`) | « Déclencheur d'engagement : not_opened_24h. » | Retirer cette phrase : le titre dit déjà « Proposition non ouverte depuis 24 h » |
| T30 | CRM `receivers.py:890` | « Intérêt signalé — salle de vente « … » (#6) » | Retirer le numéro |
| T31 | CRM `escalader_premier_contact.py:278` | « attend depuis 120 min ouvrées » | « attend depuis 2 h de travail » |
| T32 | Chantiers, outillage `tests_acht75_notification_calibration.py:97` | Ce test donne la calibration à un compte sans rôle. Depuis que l'outillage exige « installation_voir » (ce207fc65f6), ce compte ne reçoit plus rien et le test échoue | Donner au compte d'essai un rôle avec « installation_voir » |


## Tous les textes

« Ligne de la cloche » : le dossier, puis la phrase. Vide : la cloche montre le titre et le début du texte (T28). Ce qui reste à reprendre à la source est dans les demandes ci-dessus.

### Prospects et relances

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Nouveau lead assigné | Nouveau lead assigné | Prospect chaud | Prospect chaud : On vous confie ce prospect. |
| Nouveau lead assigné | Nouveau lead assigné | Essai | Essai : Sans suite chez nt-commercial, déjà rappelé. |
| Nouveau lead assigné | Dossier repris — relances héritées | 2 relances déjà programmées sur ce dossier. Appel de suivi — 19/09/2026 · Plus tard — 24/09/2026 |  |
| Nouveau lead assigné | act_resp vous a assigné une activité | Prospect |  |
| Compte à réactiver | Compte à réactiver : Dormant CRX27 | Dormant CRX27 n'a montré aucune activité depuis 120 jours. |  |
| Lead non contacté (SLA) | Lead non contacté : Prospect ancien | Prospect ancien dépasse le SLA de première prise de contact. |  |
| Nouveau lead site web | Nouveau lead : Lead lié | Un nouveau lead vient d'arriver : Lead lié. | كريم Lead lié, Fès : Nouvelle demande, canal : Téléphone. |
| Nouveau lead site web | ⚠ Lead site web non mappé — action requise | Un payload du site web (#172) n'a pas pu être converti en lead (ValueError). Rejouable depuis Payloads leads site web. |  |
| Nouveau lead site web | 🤝 Parrainage : Client Parrain recommande Filleul Test | Filleul Test est arrivé via le lien de parrainage de Client Parrain (code TQ-1492). |  |
| Lead chaud pas encore contacté | Lead chaud non contacté | Ce prospect très intéressé attend un premier contact depuis 75 minutes de travail (objectif : 30). Appelez-le maintenant. | Prospect chaud : Ce prospect très intéressé attend un premier contact depuis 75 minutes de travail (objectif : 30). Appelez-le maintenant. |
| Lead chaud pas encore contacté | Lead Meta sans premier contact | Lead Meta « MetaSla » sans premier contact depuis 300 min (SLA configuré dépassé). Répondre vite : <1 min ≈ ×4-5 de chances de conversion. |  |
| Client souhaite être contacté | Le client demande à être contacté — DEV-202701-0011 | Interne Test demande à être contacté au sujet du devis DEV-202701-0011. / Message : « Rappelez-moi » |  |
| Client souhaite être contacté | Virement déclaré — devis DEV-202701-0011 | Le client indique avoir effectué le virement de l'acompte. À vérifier sur le compte bancaire. |  |
| Client souhaite être contacté | Le client demande à être contacté — DEV-202701-0011 | Bennani demande à être contacté au sujet du devis DEV-202701-0011 (par WhatsApp). / Répondre maintenant : (lien) |  |
| Client souhaite être contacté | Le client décline la proposition — DEV-202701-0011 | Le client décline la proposition DEV-202701-0011 — motif : le prix. Aucun statut changé : à vous de relancer, réviser ou refuser. |  |
| Rappel téléphonique demandé | ☎ Rappeler Test — rappel demandé | Test a demandé un RAPPEL téléphonique (pas une réponse WhatsApp). / Numéro à rappeler : +212611223366 |  |
| Rappel demandé, pas encore fait | ☎ Rappel non actionné : Essai suivi 006 | Essai suivi 006 a demandé un rappel il y a plus de 12 h ouvrées (heures d'appel) sans être contacté. |  |
| Lead Meta arrivé en retard | Lead Meta rattrapé après 60 min — webhook à vérifier | Le pull de rattrapage a créé un lead que le webhook temps réel n'avait pas livré. Vérifier le Gestionnaire d'accès aux prospects de la Page (voir docs/crm/arrivee_leads.md). |  |
| Relances du jour à faire | 1 relance à faire aujourd'hui | À ouvrir en premier — Prospect mry17-meryem : Appel. Ouvrez le Cockpit CRM pour voir vos touches du jour et celles en retard. |  |
| Nouveau lead sans premier contact | Prospect attend depuis 30 min ouvrées | Ce lead n'a encore reçu aucune prise de contact. L'objectif de la société est de 5 minutes ouvrées. |  |
| Nouveau lead sans premier contact | Prospect attend depuis 120 min ouvrées | Aucune prise de contact n'a encore eu lieu. Le plus ancien attend depuis 120 minutes ouvrées. |  |
| Bilan hebdomadaire des relances | Bilan relances de la semaine | Leads joints sous 5 jours ouvrés : — / Cadences de contact menées à leur terme : 0 / Cadences arrêtées « joint » : 0 / Leads perdus avec un motif : — / Signatures : 0 / Devis envoyés : 0 / Tentatives moyennes avant class… |  |
| Nouvelle demande depuis un appareil déjà connu | 🔴 Nouvelle demande depuis un appareil déjà connu — Karim Autre | La demande de Karim Autre (fiche #2811) arrive depuis un appareil déjà utilisé pour 1 autre fiche : #2810 Amina Benali. / Possible doublon (le même client redemande) ou reconnaissance concurrente : à arbitrer avant de ch… | Karim Autre, Casablanca : Cette demande vient d’un appareil déjà utilisé pour 1 autre fiche. |
| Concurrent possible | 🔴 Un même appareil consulte plusieurs prospects | Le même appareil a ouvert les documents de 2 prospects différents en 30 jours : #2809 Lead lié, #2810 Lead lié. / Signal FORT (identifiant d’appareil). Un concurrent en reconnaissance se comporte exactement ainsi — à vér… | Lead lié, Lead lié : Le même appareil a ouvert les documents de 2 prospects en 30 jours. |

### Devis et signatures

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Devis accepté | Devis accepté | Le devis DEV-202701-0011 a été accepté. | Youssef Bennani : Le devis DEV-202701-0011 est accepté. |
| Devis accepté | Lien de parrainage prêt — DEV-202701-0011 | Le devis DEV-202701-0011 de Bennani est signé. / Lien « mon installation » à faire suivre au client : / (lien) / Envoyer en WhatsApp : (lien) |  |
| Devis accepté | Acompte non reçu à J+14 — Essai suivi 001 | Devis DEV-202701-0011 accepté le 30/06/2026, aucun acompte payé. |  |
| Devis accepté | Facture d'acompte à émettre — Essai suivi 001 | Devis DEV-202701-0011 accepté le 30/06/2026, facture d'acompte non émise. |  |
| Proposition ouverte par le client | Devis DEV-202701-0011 ouvert par le client | Lead lié vient d'ouvrir le devis DEV-202701-0011. | كريم Lead lié, Fès : Le client vient d'ouvrir le devis DEV-202701-0011. |
| Proposition ouverte par le client | Devis DEV-202701-0011 — le client relit une section | Le client relit la section « prix » de la proposition DEV-202701-0011 — un appel peut débloquer la décision. / Appeler / répondre maintenant : (lien) | Benali : Le client relit la section « prix » de la proposition DEV-202701-0011 — un appel peut débloquer la décision. |
| Proposition ouverte par le client | Devis DEV-202701-0011 ouvert par le client | Le client a ouvert le devis DEV-202701-0011. |  |
| Proposition ouverte par le client | Intérêt signalé — salle de vente « Salle ALEA3 » (#6) | Sara Alaoui a consulté la salle de vente plusieurs fois : bon moment pour le rappeler. |  |
| Réponse du client par e-mail | Réponse client — devis DEV-202701-0011 | Re: DEV-202701-0011 |  |
| Relance de devis à faire | Proposition non ouverte depuis 24 h — devis DEV-202701-0011 | Déclencheur d'engagement : not_opened_24h. Proposition : (lien) |  |
| Relance de devis à faire | Ouverte mais non signée depuis 48 h — appelez — devis DEV-202701-0011 | Déclencheur d'engagement : opened_not_signed_48h. Proposition : (lien) |  |
| Relance de devis à faire | Rouverte 3 fois — le client hésite, appelez — devis DEV-202701-0011 | Déclencheur d'engagement : reopened_3x. Proposition : (lien) |  |
| Relance de devis à faire | Relance à faire — devis DEV-202701-0011 (niveau 1) | Aucune réponse depuis 2 j. Proposition : (lien) |  |
| Avis du supérieur demandé sur un devis | Avis demandé — devis DEV-202701-0011 | qj28-seller demande votre avis sur le devis DEV-202701-0011 (client : Tazi ). |  |
| Devis expiré | Devis expiré | Le devis DEV-202701-0011 a expiré : sa date de validité est passée. Pensez à relancer le client. | QX12 Client : Devis DEV-202701-0011 expiré : client à relancer. |

### Chantiers et interventions

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Chantier à installer | Chantier à installer bientôt | Le chantier « CHT-202701-0005 » (client : ClientCH) est prévu dans 5 jours (07/01/2027). Statut : Signé. | ClientCH : Pose le 07/01/2027, CHT-202701-0005 (Signé). |
| Chantier à installer | Date de pose dépassée (01/01/2027) : fixer la nouvelle avec le client — CHT-202701-0005 | La pose n'est pas commencée et sa date est passée. Sur sa page de suivi, le client lit que la nouvelle date est à fixer avec lui : appelez-le, puis replanifiez la pose. Si elle a bien commencé, passez le chantier en « Po… |  |
| Incident critique | Rappel produit — Connecteur | 0 chantier livré, 0 unité encore en stock. Motif : Connecteur défectueux |  |
| Nouveau chantier assigné | Nouveau chantier assigné — CHT-202701-0005 | Le chantier « CHT-202701-0005 » (client : ClientChtAssigne) vous est assigné. |  |
| Intervention assignée | Intervention assignée — #218 | Chantier CHT-202701-0005. |  |
| Intervention replanifiée | Intervention replanifiée — #110 | Nouvelle date : à préciser. |  |
| Intervention annulée | Intervention annulée — chantier CHT-202701-0005 | Le chantier a été annulé, cette intervention ne sera pas réalisée. |  |
| Matériel du chantier confirmé | Matériel confirmé — chantier CHT-202701-0005 | Le bon de commande BC-202701-0003 est confirmé. |  |
| Dossier en retard | Dossier en retard | Le dossier « Litige Bennani » a dépassé son échéance du 01/01/2027. |  |
| Calibration d'outil proche | Calibration proche : Neuf (28/01/2027) | Prochaine calibration le 28/01/2027. |  |
| Nouveau lien de suivi demandé | Le client demande un nouveau lien de suivi — CHT-202701-0005 | Son lien ne s'ouvre plus : le chantier est annulé, et aucun lien ne peut être refait dessus. Appelez le client au numéro noté dans le dossier pour lui dire où il en est. |  |

### Facturation

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Facture en retard | Facture en retard | La facture « FAC-202701-0004-OV » (client : ClientOverdue) est en retard de 10 jours (échéance : 23/12/2026). | ClientOverdue : Facture FAC-202701-0004-OV en retard de 10 jours. |
| Facture en retard | Relance impossible : adresse e-mail du client à corriger | Facture FAC-202701-0004 |  |
| Facture intégralement réglée | Facture intégralement réglée | La facture FAC-202701-0004 est réglée en entier. | ClientFacWir176 : Facture FAC-202701-0004 réglée en entier. |
| Bon de commande créé | Bon de commande créé | Le bon de commande BC-202701-0003 est créé : le matériel est à préparer. | ClientBcWir176 : Bon de commande BC-202701-0003 : matériel à préparer. |
| Tranche à facturer | Facture Acompte à émettre — jalon Pose atteint | Chantier CHT-202701-0005 — tranche « Acompte » non encore facturée. |  |

### Service après-vente

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Garantie bientôt expirée | Garantie bientôt expirée | L'équipement « 412 » (n° série : —) voit sa garantie expirer dans 30 jours (01/02/2027). | Client J : Garantie de « 412 » : fin le 01/02/2027. |
| Visite de maintenance due | Visite de maintenance due | Une visite de maintenance est à faire aujourd'hui chez « ClientM » (contrat : Annuel). | ClientM : Visite de maintenance due le 30/11/2026. |
| Ticket SAV ouvert | Ticket SAV ouvert | Le ticket SAV « SAV-202701-0007 » (Client X) a été ouvert (priorité : Normale). | Client X : Ticket SAV-202701-0007 (priorité : Normale) ouvert, à confier à un technicien. |
| Ticket SAV proche de son délai | Ticket SAV en retard | Le ticket SAV « SAV-202701-0007 » (ClientSAV) a dépassé son délai (ouvert depuis 10 jours, priorité : Normale). | ClientSAV : Ticket SAV-202701-0007 en retard, ouvert le 23/12/2026. |
| Ticket SAV proche de son délai | SLA dépassé — SAV-202701-0007 | Le ticket SAV-202701-0007 a dépassé son délai SLA (08/10/2026). |  |
| Ticket SAV proche de son délai | Escalade SLA (J+0 responsable) — SAV-202701-0007 | Le ticket SAV-202701-0007 a atteint le palier J+0 responsable après son échéance SLA (02/01/2027). |  |
| Ticket SAV proche de son délai | Escalade SLA — SAV-202701-0007 | Le ticket SAV-202701-0007 a dépassé son échéance SLA (01/01/2027) et requiert une attention immédiate. |  |
| Activité SAV à échéance | Activité SAV à échéance | Appel « Rappeler le client WIR176 » sur le ticket « SAV-202701-0007 » : à faire pour le 01/01/2027. |  |
| Activité SAV à échéance | Proposer un contrat d'entretien | Le chantier #827 a été réceptionné sans contrat de maintenance actif. |  |
| Mise à jour sur un ticket suivi | Statut changé — SAV-202701-0007 | Nouveau statut : Résolu. |  |
| Visites préventives générées automatiquement | 1 visite préventive générée automatiquement | 1 ticket SAV préventif ont été créés automatiquement (avance 10 j). |  |
| Ticket SAV résolu | Ticket SAV résolu | Le ticket SAV-202701-0007 est résolu. | ClientWir176Sav : Ticket SAV-202701-0007 résolu. |
| Équipement SAV remplacé | Équipement SAV remplacé | Équipement SN-WIR176-1 remplacé (ticket SAV-202701-0007). |  |
| Rapport d'entretien envoyé au client | Rapport O&M mensuel envoyé — système R-1 | Rapport O&M mensuel du système R-1 envoyé à rep-cli@example.invalid. |  |
| Sous-performance détectée sur un système | Sous-performance — CHT-202701-0005 : 26,96 % de l’attendu | Production sous le seuil de la supervision : vérification à prévoir. |  |
| Demande ou document du client | AUD525-11 Alpha : nouvelle demande SAV | Onduleur muet |  |
| Demande du client sur son contrat de maintenance | Demande de résiliation | Portail Client 2 a demandé « demande de résiliation » sur son contrat de maintenance. Aucun statut n'a été modifié : la demande est à traiter en interne. |  |
| Ticket SAV confié | Ticket SAV-202701-0007 confié | Le ticket SAV-202701-0007 (Client NT) vous est confié (priorité : Normale). | Client NT : nt-auteur vous confie le ticket SAV-202701-0007. |

### Stock et achats

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Stock bas | Essai : un article sous son seuil | Ligne d'exemple du résumé. |  |
| Stock bas | 1 zone entrepôt en sur-capacité | Seuil de remplissage franchi : F (97 %). |  |
| Stock bas | 1 référence à réapprovisionner | Sous le seuil effectif : Panneau ZSTK1. | Panneau ZSTK1 : Stock : 1, seuil : 10. |
| Stock bas | 2 références à réapprovisionner | Sous le seuil effectif : Câble APAR72, Vis. | 2 articles sous leur seuil : Câble APAR72 (stock : 1, seuil : 10) ; Vis (stock : 1, seuil : 5) |
| Lot bientôt périmé | Lot bientôt périmé | Le lot « LOT-12 » de « Batterie VX209 » (3 restants) expire dans 10 jours (12/01/2027). |  |
| Lot bientôt périmé | 1 lot bientôt périmé | Péremption proche : Recu. |  |
| Document fournisseur bientôt expiré | Document fournisseur bientôt expiré (Fournisseur AUDV04) | Attestation de régularité fiscale (ARF) de Fournisseur AUDV04 expire le 07/01/2027. |  |
| Bon de commande fournisseur en retard | BCF en retard (BCF-202701-0002) | BCF-202701-0002 chez Fournisseur AUDV04 est en retard de livraison. |  |
| Bon de commande fournisseur annulé | BCF annulé (BCF-202701-0002) | BCF-202701-0002 chez Câbles du Nord a été annulé. |  |
| Relance fournisseur à envoyer | Brouillon de relance proposé (BCF-202701-0002) | Bonjour Fournisseur WIR26, / Relance concernant notre bon de commande BCF-202701-0002, toujours en attente de livraison. Vous pouvez le consulter ici : (lien) / Merci de nous indiquer une date de livraison. |  |
| Demande d'achat décidée | Demande d'achat approuvée — DA-202701-0006 | Votre demande « Câbles WIR176 » (DA-202701-0006) a été approuvée. | Demande d'achat DA-202701-0006 : « Câbles WIR176 » approuvée par wir176-da-appro. |
| Demande d'achat en attente de décision | Demande d'achat en attente d'approbation | La demande d'achat « DA-202701-0006 » (câbles WIR176) est soumise depuis 5 jours sans décision. | Demande d'achat DA-202701-0006 : « câbles WIR176 » attend une décision depuis 5 jours. |
| Nouvelle candidature fournisseur | Nouvelle candidature fournisseur | Structures Atlas a demandé un accès au portail fournisseur. |  |

### Messages et annonces

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Nouveau message | cal_api a noté sur votre calepinage | Vérifier la pente du pan Sud. |  |
| Nouveau message | À faire : Appeler et noter le résultat | Salma vous propose de faire ce geste. Toute l'équipe sait où en est le client. |  |
| Nouveau message | À valider : yasmine | yasmine a réglé ses gestes d'aujourd'hui et de la semaine. Dites si vous avez vu le travail fait. |  |
| Votre nom est cité | nt-auteur vous a cité — Lead NT | Peux-tu rappeler ce client, @nt-collegue. | Lead NT : nt-auteur vous cite : « Peux-tu rappeler ce client, @nt-collegue. » |
| Votre nom est cité | Nouvelle note | Un commentaire |  |
| Votre nom est cité | cmt_resp vous a mentionné | Regarde ça @cmt_admin |  |
| Récapitulatif | Récapitulatif quotidien : 2 à faire | Nouveau depuis votre dernier récapitulatif : 2 à faire. / Récapitulatif quotidien de votre activité : / • Chantiers à planifier : 1 / • Devis en attente d’acceptation : 1 / • Paiements en retard : 1 / • Maintenances dues… | Récapitulatif quotidien du 10/11 : Chantiers à planifier : 1, devis en attente d’acceptation : 1, paiements en retard : 1, maintenances dues : 1, sAV ouverts : 1 |
| Récapitulatif | Récapitulatif publicité quotidien | Récapitulatif publicité du 16/07/2026 : / - Dépense : 0 DH / - Conversations WhatsApp : 0 / - Leads : 0 / - Alertes actives : 0 |  |
| Récapitulatif | Contrôle d'intégrité : 1 anomalie détectée | Familles concernées : Devis acceptés sans chantier créé |  |
| Nouvelle annonce interne | Annonce due | Contenu |  |
| Nouvelle annonce interne | Annonce chômée |  |  |
| Nouveauté produit | Interne uniquement |  |  |

### Documents et approbations

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Approbation demandée | Approbation demandée | Action en attente |  |
| Approbation demandée | Approbation demandée | L'étape « Étape » attend votre décision. |  |
| Approbation demandée | Approbation demandée | Votre avis est demandé sur le document « Contrat WIR176 ». |  |
| Approbation demandée | Demande d'achat à approuver | La demande d'achat DA-202701-0006 attend votre approbation. / Montant estimé : 0 DH. / Objet : Onduleurs |  |
| Approbation décidée | Demande refusée | Votre demande a été refusée. |  |
| Approbation décidée | Demande approuvée | Votre demande d'avis sur « Contrat VX99 » a été approuvée. |  |
| Approbation décidée | Demande refusée | Votre demande d'avis sur « Contrat VX99 » a été refusée. Commentaire : Manque signature. |  |
| Approbation décidée | Confirmation fournisseur | Fournisseur Portail X22 a confirmé le BCF BCF-202701-0002 pour le 10/07/2026. |  |
| Relance d'approbation | Relance planifiée : Relance | Document « Contrat ». |  |
| Approbation sans réponse depuis longtemps | Approbation sans réponse | Action en attente attend une décision depuis au moins 6 jours ouvrés. |  |
| Approbation sans réponse depuis longtemps | Message approval_escalated |  |  |
| Approbation sans réponse depuis longtemps | Approbation sans réponse | Action en attente attend une décision depuis au moins 6 jours ouvrés. |  |
| Demande de signature bientôt expirée | Demande de signature « contrat.pdf » expire dans 0 jour | 0/0 signataire ont signé. |  |
| Favoris pointant vers des éléments supprimés | 2 favoris pointent vers des éléments supprimés | 2 de vos favoris pointent vers des éléments supprimés. Vous pouvez les retirer depuis votre liste de favoris. |  |
| Vue d'équipe modifiée | La vue « Équipe » a changé | Les filtres/colonnes de la vue d'équipe « Équipe » (écran crm.leads) ont été modifiés par uxv39-directeur. |  |
| Export de vos données prêt | Export des mouvements de stock prêt | 12 mouvements — fichier mouvements-stock.xlsx (lien valable 24 h). / (lien) |  |
| Travail de fond interrompu | Un travail de fond a été interrompu | Le traitement a été interrompu ; relancez-le. |  |

### 

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Étape de chantier franchie | Chantier CHT-202701-0005 — Pose atteint | Bonjour, / Votre chantier CHT-202701-0005 vient de franchir l'étape « Pose ». Suivez son avancement depuis votre espace client. |  |
| Mise à jour de votre ticket | Votre intervention SAV-202701-0007 est planifiée | Bonjour  Test Client, / Votre intervention (SAV-202701-0007) est planifiée. Suivi : (lien) / Cordialement, / L'équipe Sav Co XSAV4 |  |

### Tâches et rendez-vous

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Ligne reportée, de retour | De retour : une approbation attend votre décision |  |  |
| Ligne reportée, de retour | ⏰ De retour : X |  |  |
| Rappel de rendez-vous | Visite réservée — Reserve | Le client a réservé sa visite le 04/01/2027 à 07:27 via le lien de réservation (RDV #35). |  |
| Rappel de rendez-vous | Rappel visite — Ftour | Rendez-vous prévu le 14/10/2026 à 19:30 avec Ftour (RDV #37). |  |
| Tâches : plan du jour | Aujourd'hui | Plan du jour : choisis ton essentiel (objectif 5). |  |
| Tâches : bilan du soir | Bilan du soir | 0 sur 5, 1 à placer. |  |
| Tâches : relance | Message de 15 h | Point de 15 h : 0 sur 5. |  |
| Tâches : rappel | Rappel | C'est l'heure : 1 tâche à 15 h. |  |
| Tâches : rappel | Test des notifications | Les notifications de Tâches arrivent bien sur cet appareil. |  |

### Administration

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Alerte de sécurité | Nouvelle connexion depuis un appareil inconnu | Appareil inconnu. Si ce n'était pas vous, déconnectez cet appareil et prévenez tout de suite votre Directeur. |  |
| Alerte de sécurité | Archive légale altérée : « Contrat archivé » | Le contrôle d'intégrité nocturne a trouvé cette archive altérée. Consultez son dossier de preuve. |  |
| Alerte de sécurité | Accès break-glass accordé | Accès break-glass accordé à t3 par director. |  |
| Alerte de sécurité | Usage suspect des liens de signature publics | Une même adresse IP a ouvert des liens de signature de plusieurs sociétés différentes en quelques minutes. Vérifiez les demandes de signature en cours. |  |
| Changement de sécurité | Mot de passe modifié | Un nouveau mot de passe vient d'être choisi pour votre compte avec un lien reçu par courriel. Vos autres appareils sont déconnectés. Si ce n'est pas vous, prévenez tout de suite la personne qui gère votre entreprise. |  |
| Changement de sécurité | Mot de passe réinitialisé | Le mot de passe de votre compte a été réinitialisé par un administrateur ; choisissez-en un nouveau à la prochaine connexion. Si vous n'êtes pas à l'origine de cette demande, contactez immédiatement votre administrateur. |  |
| Changement de sécurité | Votre rôle a changé | Votre nouveau rôle est « Commercial responsable » (avant : « Commercial »). Ce que vous voyez et faites dans l'application a changé. Une question ? Parlez-en à votre Directeur. |  |
| Demande d'accès de l'assistance | Demande de session support | Le support de l'éditeur demande à assister « wir176-imp-cible » . / Motif : Diagnostic WIR176 / Sans votre autorisation explicite, aucune session ne sera ouverte. La demande expire le 02/01/2027 à 07:59. |  |
| Connexion externe arrêtée | Webhook désactivé automatiquement — Intégration cliente | 3 échecs consécutifs de livraison sur les 24 dernières heures. Les évènements ne sont plus envoyés vers cette adresse. Corrigez l’URL puis réactivez le webhook depuis Paramètres → API & Webhooks. |  |
| Seuil de quota atteint | Stockage documentaire atteint 85% du quota | Votre stockage documentaire atteint 85% du quota. |  |
| Fêtes mobiles à saisir | Fêtes mobiles 2027 à saisir | Fêtes de 2027 à saisir : Aïd al-Fitr, Aïd al-Adha, Nouvel An hégirien, Aïd al-Mawlid. Sans ces dates, l'ERP comptera ces jours comme travaillés. |  |
| Alerte du moteur de publicité | 🟠 Attention — Stop-loss — coût par lead au plafond : données insuffisantes pour c-active — vérification impossible (jamais un skip muet). Détails → /publicite/tableau-de-bord |  |  |
| Crédit pour délai dépassé recalculé | Crédit SLA recalculé — September 2026 | Crédit dû recalculé : 25 % (2500.00) sur une décision déjà prise (Refusé) ; décision et montant figé (500.00) inchangés. |  |
| Incohérence trouvée dans les données | Audit de cohérence : 1 nouvelle incohérence détectée | • 1 × DOC_ACCEPTE_SANS_DATE — Devis accepté sans date d'acceptation / Premières références : DEV-202701-0011 / Détail : python manage.py audit_coherence --json (lecture seule). |  |
| Rapport d'audit de sécurité expiré | Audit expiré — ISO | Dernier audit le 28/11/2025 (plus de 12 mois). |  |
| Administration : à traiter | Quota de sièges atteint | Vous avez atteint votre quota de 1 sièges — contactez-nous pour l'augmenter. |  |
| Paramètres : changement ou contrôle | 2 traductions manquantes cette semaine | statuts.devis.tres_chaud [ar] — 50 fois / statuts.devis.rare [ar] — 2 fois |  |

### Visites techniques

| Type | Titre | Texte | Ligne de la cloche |
|---|---|---|---|
| Visite technique validée | Visite technique validée | La visite du lead « Bennani Karim [NEW] » a reçu le feu vert du bureau d'études. |  |
| Visite technique à refaire | Visite technique à refaire | La visite du lead « Bennani  [NEW] » revient à refaire. Motif : Reprendre la photo, [montant réservé au bureau] de casse |  |
| Visite technique assignée | Visite technique assignee | La visite du 04/01/2027 chez « Reserve  [NEW] » vous est assignee. |  |
| Retour de visite technique | Retour de visite — Bennani Karim [NEW] | La visite technique est terminée. Suite : préparer et envoyer le devis pour le 16/09. |  |
| Retour de visite technique | Devis final à cocher — Karim | Visite faite chez Karim : le devis DEV-202701-0011 attend votre coche « Devis final ». |  |
| Visite technique à valider | Visite technique à valider | La visite chez « Idrissi Salma [CONTACTED] » est terminée : elle attend le feu vert du bureau d'études. |  |
