# R20 — Logiciels pour installateurs et exploitants solaires : un cas de SAV du premier signe à la clôture (tour 2 bis)

Lu le 01/01/2027. Marques : **(page lue)**, **(page lue : nuancé)**, **(extrait seul)** (ne fonde rien).
Pages web : lues avec `WebFetch`, qui répond par le résumé d'un petit modèle ; les citations sont celles qu'il a rendues
mot pour mot. Les PDF marqués « PDF vu » ont été enregistrés par `WebFetch` puis lus page par page avec `Read`.
Toutes les sources sont des **éditeurs ou fabricants** (« intéressé ») : elles prouvent qu'une fonction existe, pas
qu'elle sert.

## Question
Comment les logiciels faits pour les installateurs et l'exploitation solaire décrivent-ils, dans leur documentation
officielle, un cas de SAV : ouverture, rattachement au système et à ses appareils, visites et entretien, saisie sur
place, vue du client, suivi de la garantie fabricant ?

**Étudiés en profondeur** : Coperniq (centre d'aide), SolarNexus (centre d'aide Solo), SolarEdge (notes techniques PDF).
Réserve : aucune page d'aide Coperniq lue ne dit « solaire » en toutes lettres ; elles parlent de raccordement au réseau
et de permis. SolarNexus parle de PV. **Survolés** : Fronius, Enphase, Solar-Log, 3E SynaptiQ.

## Nouveau par rapport aux tours précédents
Comparé aux seules trois sections de `R3` que la mission demandait de lire (pas aux autres fichiers).

**6 thèmes nouveaux** :
1. Types de travail distincts (tâche de bureau, ordre terrain, ordre de SAV) avec un cycle d'états terrain (P1, P2).
2. Tri à la réception : client déjà connu ? réparable à distance ? visite d'évaluation nécessaire ? (P14-P16).
3. Portail client et messages automatiques de visite (P9-P11).
4. Demande faite au portail, convertie en ordre de SAV (P9, P12).
5. Hors ligne sur le téléphone, avec des limites écrites (P7, P8).
6. Clôture bloquée tant que la liste de contrôle, les formulaires ou les sous-travaux restent ouverts, puis relecture
   (P4, P5).

Déjà connus de `R3`, seulement précisés : états d'un dossier fabricant (P23, P24), remboursement de main-d'œuvre (P26),
sourdine et fermeture d'alarme (P28), rapports au propriétaire (P30).

## Recherches faites
Mode « standard ». **Total : 18 (plafond 18).**

| n° | Requête exacte | Résultat |
|---|---|---|
| 1 | Huawei FusionSolar SmartPVMS user guide O&M task alarm convert to task "task management" support.huawei.com | menu vu, pas les étapes |
| 2 | Scoop Solar help center service ticket solar O&M workflow documentation | aucune doc officielle |
| 3 | Fronius Solar.web Solar.SOS service request case online installer manual status replacement | page d'aide trouvée |
| 4 | 3E SynaptiQ documentation ticketing alarm to ticket intervention help center | blog et centre d'aide |
| 5 | Enphase Installer Platform help "service request" OR "RMA" installer submit replacement device site activity "enphase.com" guide | pages trouvées |
| 6 | Enphase App system owner "activity" OR "service request" view status case my system maintenance homeowner support page replacement installer | rien de lu sur la vue client |
| 7 | FusionSolar SmartPVMS user manual "task management" defect ticket "convert to" alarm O&M on-site inspection app accept task closed support.huawei.com/enterprise/en/doc | rien de plus |
| 8 | Sungrow iSolarCloud user manual "work order" fault plan maintenance dispatch processing closed | PDF trop gros |
| 9 | Solar-Log WEB Enerest XL manual ticket system create ticket alarm technician service site documentation | fiche PDF |
| 10 | QOS Energy Qantum OR TrackSo solar "ticket" help documentation create intervention from alarm attach equipment technician mobile report solar O&M user guide | marketing seulement |
| 11 | solar installer software help center "service ticket" knowledge base solar project "work order" site visit customer portal documentation Sunbase OR Sunvoy OR Solarfy OR "Enerflo" help article | **SolarNexus** |
| 12 | SolarEdge monitoring platform installer "support case" OR "RMA" create from monitoring portal case status knowledge center guide site owner visibility | PDF des dossiers |
| 13 | help.gosolo.io SolarNexus milestones tasks calendar documents photos mobile service work order customer portal monitoring | pages de jalons |
| 14 | SolarEdge monitoring platform user guide installer alerts "assign" field technician "site visit" alert status closed knowledge-center pdf | PDF alertes et rapports |
| 15 | Fronius Solar.web manual service messages notification installer technician PV system "Solar.web Premium" alerts PDF manuals.fronius.com | manuel |
| 16 | Solar.SOS manual PDF "Solar.SOS" installer case "serial number" attach photos replacement return faulty device deadline days fronius | guide de retour |
| 17 | Coperniq help center documentation solar service work orders asset service plans maintenance ticket client portal | **Coperniq** |
| 18 | support.coperniq.io assets serial number warranty equipment service ticket article Coperniq "Assets" help | rien |

## Sources
Toutes en anglais. « rel. » = la page ne donne qu'une date relative au jour de lecture.

| n° | Site | URL exacte | Type | Date | Statut |
|---|---|---|---|---|---|
| S1 | Coperniq | https://support.coperniq.io/articles/2934880521-work-orders-assign-crews-manage-status-and-close-out-tasks | aide | rel. « 2 jours » | page lue |
| S2 | Coperniq | https://support.coperniq.io/articles/8274190808-field-order-work-orders | aide | rel. « 1 an » | page lue |
| S3 | Coperniq | https://support.coperniq.io/articles/4934154845-offline-mode-forms-time-tracking | aide | rel. « 1 mois » | page lue |
| S4 | Coperniq | https://support.coperniq.io/articles/1604571582-client-portal | aide | rel. « 12 mois » | page lue |
| S5 | Coperniq | https://support.coperniq.io/articles/3289473545-client-notification-settings | aide | rel. « 1 an » | page lue |
| S6 | Coperniq | https://support.coperniq.io/articles/5262077075-requests-sales-request-workflow-create-triage-convert-to-project | aide | absente | page lue |
| S7 | Coperniq | https://support.coperniq.io/articles/5985161617-clients-crm | aide | absente | page lue |
| S8 | Coperniq | https://support.coperniq.io/articles/5274984170-schedule-and-dispatch-3-0 | aide | absente | page lue |
| S9 | Coperniq | https://support.coperniq.io/articles/6528928031-how-to-use-work-order-due-dates-and-labels | aide | absente | page lue |
| S10 | Coperniq | https://support.coperniq.io/articles/5742383267-working-with-records-on-mobile (aussi …/7473109832 portail, …/5148353208 planning mobile, même dossier `articles/`) | aide | rel. | page lue |
| S11 | SolarNexus | https://help.gosolo.io/solarnexus/work-orders-quick-start | aide | 16/01/2026 | page lue |
| S12 | SolarNexus | https://help.gosolo.io/about-jobs-projects-and-work-orders | aide | 08/01/2025 | page lue |
| S13 | SolarNexus | https://help.gosolo.io/milestones-and-job-lifecycles | aide | 07/04/2025 | page lue |
| S14 | SolarNexus | https://help.gosolo.io/process-strategies-for-scheduling-appointments | aide | 09/12/2024 | page lue |
| S15 | SolarNexus | https://help.gosolo.io/solarnexus/administration-job-process-milestones | aide | absente | page lue |
| S16 | SolarNexus | https://help.gosolo.io/managing-with-workgroups | aide | 09/12/2024 | page lue |
| S17 | SolarNexus | https://help.gosolo.io/solarnexus/about-the-solarnexus-mobile-application | aide | 21/01/2026 | page lue |
| S18 | SolarEdge | https://knowledge-center.solaredge.com/sites/kc/files/se-alerts-in-monitoring-application-note.pdf | note technique | août 2023 (v1.4) | PDF vu, 8 p. |
| S19 | SolarEdge | https://knowledge-center.solaredge.com/sites/kc/files/se-check-support-cases-eng.pdf | guide | 30/03/2020 (métadonnée) | PDF vu, 4 p. |
| S20 | SolarEdge | https://knowledge-center.solaredge.com/sites/kc/files/se-warranty-reimbursement-01-2026-nam.pdf | règles, Amérique du Nord | janvier 2026 | PDF vu |
| S21 | SolarEdge | https://knowledge-center.solaredge.com/sites/kc/files/monitoring-platform-site-and-account-reports.pdf | note technique | déc. 2024 (v1.1) | PDF vu, 10 p. sur 12 |
| S22 | Fronius | https://www.fronius.com/en/help-center/solar-energy/apps-software/support-solar-sos | aide | absente | page lue |
| S23 | Fronius | https://fronius.com/~/downloads/Solar%20Energy/Quick%20Guides/SE_QG_UPS_Return_US.pdf | guide, USA | 09/2021 | PDF vu |
| S24 | Enphase | https://www.enphase.com/en-gb/blog/professionals/getting-started-rma-dashboard | blog officiel | 19/10/2022 | page lue |
| S25 | Enphase | https://enphase.com/sites/default/files/2021-05/RMA_Steps_WW_0.pdf | procédure, pays non certifiés | 01/01/2016 (ancienne) | PDF vu |
| S26 | Solar-Log | https://www.solar-log.com/fileadmin/user_upload/documents/Datenblaetter/en_GB/SolarLogWEBEnerest/SolarLog_Datasheet_Solar-Log_WEB_Enerest_XL_EN.pdf | fiche commerciale | 06/2019 | PDF vu |
| S27 | Solar-Log | https://solarlog.atlassian.net/wiki/spaces/SWN/pages/267887280129/App+Enerest+ToGo+by+Solar-Log | FAQ application | 10/04/2025 | page lue |
| S28 | 3E | https://www.3e.eu/resources/blogs/4-principles-to-implement-and-optimise-your-alarm-based-workflow-with-synatiq | blog | 24/11/2025 | page lue |

## Points de donnée
Tous **(page lue)** sauf mention. « Qui parle » : l'éditeur ou le fabricant de la source.

| n° | Axe | Sujet | Ce que dit la page | Citation (≤ 20 mots) | Source |
|---|---|---|---|---|---|
| P1 | F | Types de travail | Trois types : tâche (bureau), ordre de travail (chantier), ordre de SAV (dépannage, entretien) | pas de citation | S1 |
| P2 | F, S | États terrain | En file, affecté, planifié, dépêché, en route, pointé entrée, pointé sortie, relecture / corrections / terminé / annulé | pas de citation | S1 |
| P3 | F | Un responsable | Une personne ou une équipe ; des « collaborateurs » en plus, sans changer l'état | "Only one Assignee/Team can be assigned at a time." | S1 |
| P4 | F | Saisie terrain | Consignes, liste de contrôle, formulaires intégrés, visites multiples, pointage (manuel ou géorepérage), notes et images | pas de citation | S1, S2 |
| P5 | F | Clôture | « Terminé » bloqué si case non cochée ou travail lié ouvert ; option « envoyer en relecture » ; facture depuis l'ordre | pas de citation | S1 |
| P6 | F | Limite | Les notes sont internes ; l'ordre ne garde pas courriels, SMS ni appels | "Work Orders do not include email, SMS, or call logging." | S1 |
| P7 | S | Hors ligne : oui | Formulaires déjà ouverts en ligne, photos, fichiers, pointage ; envoi automatique au retour du réseau, 3 essais | "No user action is required." | S3 |
| P8 | S | Hors ligne : non | Ni envoi en relecture, ni nouvelle tâche, ni fiche jamais ouverte ; tâches gardées 24 h au plus | pas de citation | S3 |
| P9 | F | Portail client | Le client suit son dossier, dépose des documents, discute, soumet et suit des demandes. Prérequis : invitation | "They need to be invited first." | S4 |
| P10 | F | Messages de visite | Réglables : visite planifiée, technicien dépêché, rappel, en route, arrivé ; courriel et/ou SMS (WhatsApp : absent de la page) | "Email and/or SMS" | S5 |
| P11 | F | Vue client | Les messages d'ordres de travail sont activables un par un ; les éléments masqués au client ne sont pas listés | pas de citation | S4 |
| P12 | F | Réception | Une demande du portail crée une « opportunité », qu'on peut convertir en ordre de SAV. Pas de parcours SAV séparé décrit | "before it becomes a project or service work order" | S6 |
| P13 | F | Fiche client | Compte, sites, plans d'entretien, factures, documents, contacts, notes, échanges. Appareils et numéros de série : absents de la page | pas de citation | S7, S10 |
| P14 | S | Doublon client | Chercher d'abord le client existant ; ajouter l'ordre sous son affaire d'origine | "always first determine if the customer is one of your existing customers." | S11 |
| P15 | F, S | Distance ou terrain | Réparable à distance (supervision) : tâche sur l'affaire existante ; visite : nouvel ordre | pas de citation | S11 |
| P16 | F | Évaluation | Case « visite d'évaluation requise » qui change les étapes ; cause et solution saisies sur place ; devis signable en option | pas de citation | S11 |
| P17 | F | Modèle de dépannage | Processus « diagnostiquer et réparer » : remettre la supervision, remplacer un appareil, fuite, nettoyage | pas de citation | S11 |
| P18 | F | Ordre simplifié | L'ordre = projet sans vente ; rattaché au client, au site et à l'affaire d'origine | "Work orders are essentially 'simplified' projects without a formal sales process." | S12 |
| P19 | F | Fin de dossier | Un jalon de clôture met le dossier en lecture seule ; le décocher peut le rouvrir | "results in the project and its data becoming read only" | S13 |
| P20 | F | Planifier | Rendez-vous = tâche datée avec durée ; glisser-déposer ; disponibilités de plusieurs personnes côte à côte ; synchro d'agenda externe. Les événements en sous-tâche ne sortent pas dans les rapports | pas de citation | S14 |
| P21 | F | Suivi différé | Rendez-vous daté à partir d'un jalon précédent (ex. un mois après la fin) ; aucune récurrence d'entretien décrite | pas de citation | S15 |
| P22 | S | Avertissement de l'éditeur | Déconseille les sous-tâches complètes sans bonne raison | "SolarNexus strongly recommends avoiding use of full subtasks unless there is a good reason" | S15 |
| P23 | F | Dossier fabricant | Liste : n°, site, appareil (série), suivi colis, n° RMA, état ; filtre ouverts / fermés ; pièces jointes et commentaires ; fiche avec code d'erreur et gravité | "you may track your package through the delivery service using this tracking number" (p.3) | S19 |
| P24 | F, S | États fabricant | 12 états dont : adresse à confirmer, visite sur site requise, RMA approuvé en attente d'envoi, envoyé en attente du retour de la pièce, numéros de série manquants, clos sans réponse | "RMA shipped – awaiting return of faulty product" | S19 |
| P25 | S | Accès | Les dossiers se lisent sur le portail de support (site web, connexion installateur) ; le guide ne montre aucun lien depuis la supervision | pas de citation | S19 |
| P26 | F | Main-d'œuvre | Remboursée si : installateur certifié, essai de dépannage, RMA **avant** remplacement, système en supervision sous 90 jours, demande avec facture sous 90 jours après envoi de la pièce. Perte de production exclue. **Amérique du Nord, 2026** (montants en USD non repris) | "An RMA must be issued by SolarEdge in advance of replacement of the equipment." | S20 |
| P27 | S, B | Liste d'alarmes | Impact de 1 à 9, en chiffre **et** couleur ; type, appareil, date, état, n° de série ; « plus d'infos » avec conduite à tenir | "1 has the least impact, 9 has the most impact" (p.8) | S18 |
| P28 | F | Sortie d'alarme | Fermeture automatique si le problème est résolu ; fermeture manuelle ; sourdine jusqu'à une date. États : ouverte, ouverte muette, fermée, fermée muette | "If the issue is resolved, the alert closes automatically" (p.7) | S18 |
| P29 | F | Profils d'alerte | Jeux de règles affectés à des groupes de sites, par exemple selon le contrat ; destinataires par règle ; propriétaire coché **par défaut** (il faut aussi son autorisation) | "System owners receive notifications of alerts. This box is checked by default" (p.3) | S18 |
| P30 | F | Rapports | « État et alertes » par jour ou semaine ; mensuel comparé au mois précédent et au même mois de l'an passé ; envoi possible au propriétaire | "A report of all sites with open alerts to help you plan maintenance activities." (p.7) | S21 |
| P31 | F | Fronius, dossiers | Liste des dossiers de toute l'entreprise, messagerie, onglet livraison après signature d'un consentement ; réservé aux professionnels certifiés | "A case can no longer be edited once it has been processed by Fronius Technical Support." | S22 |
| P32 | F | Fronius, retour | Étiquette de retour obtenue avec n° de dossier **et** n° de série (USA) | "have your Fronius case number (CAS-xxxxxx-xxxxxx) and product serial number available" | S23 |
| P33 | F | Enphase, tableau | RMA de l'agence filtrables par site, date, état ; n° de colis après envoi ; valeurs des états absentes | "Monitor all RMA's and their status in a systematic way for your branch." | S24 |
| P34 | F | Enphase, ancien | Pays sans certification Enphase : dépanner d'abord ; preuve d'achat, modèle, série, description ; retour au distributeur aux frais du client ; 200 USD si rien trouvé et passerelle absente ou muette. Maroc concerné : **non vérifié** | "since many problems can be solved in the field" | S25 |
| P35 | F | Solar-Log | Journal et « ticketing » intégrés, responsable par entrée ; portail client personnalisable. Fiche commerciale de 2019 | "The integrated logbook and ticketing system reduce daily inspection of all customers' plants" | S26 |
| P36 | F | 3E | Colonne « nombre de tâches ouvertes » par appareil à côté de l'alarme, y compris celles d'une GMAO reliée. L'éditeur annonce « jusqu'à 70 % » de temps gagné : **intéressé**, sans échantillon ni méthode, ne fonde rien | "showing all open tasks per device" | S28 |
| P37 | S | Risque produit | SolarNexus a supprimé son application mobile, sans feuille de route pour la remplacer | "has been fully discontinued and removed from the app stores" | S17 |
| P38 | S | Retard | Échéance dépassée : le responsable est prévenu ; les retards se voient par une vue filtrée enregistrée | "Once a Due Date is breached, the Assignee of the Work Order will be notified." | S9 |
| P39 | S | Planning | Colonne « non planifiés » à glisser sur le calendrier, par personne ou équipe ; adresse exigée pour la carte | pas de citation | S8 |
| P40 | F | (extrait seul) | Coperniq : un plan d'entretien (fréquences) créerait les ordres et les factures. Page en 404 | — | recherche 17 |

## Ce qui revient
Compté sur les points « page lue ».

| Thème | Points | Éditeurs | Remarque |
|---|---|---|---|
| Dossier fabricant suivi par n° de dossier, n° de série et colis | P23-P26, P31-P34 | 3 (SolarEdge, Fronius, Enphase) | portail **du fabricant**, jamais le logiciel de l'installateur |
| L'intervention est un « ordre » à états, avec responsable et échéance | P1-P3, P18-P20, P38, P39 | 2 (Coperniq, SolarNexus) | |
| Liste de contrôle et formulaires sur l'ordre | P4, P5, P16, P22 | 2 | SolarNexus : à garder sobre |
| Dépanner à distance avant de se déplacer | P15, P26, P34 | 3 | |
| Alarme triée, puis fermée ou mise en sourdine | P27-P29, P36 | 2 (SolarEdge, 3E) | |
| Le client voit ou reçoit quelque chose | P9-P11, P29, P30, P35 | 3 | aucun ne montre au client un dossier de garantie (dans les pages lues) |

**La chaîne complète n'est décrite nulle part** dans les pages lues : alarme (supervision), intervention (logiciel
d'installateur) et garantie (portail fabricant) sont trois outils. Aucune page lue ne décrit leur raccord, sauf la
colonne de tâches de 3E (P36). C'est une absence dans ce que j'ai lu, pas une preuve qu'aucun produit le fait.

## À garder / à éviter (petit installateur solaire)
### Coperniq
**Garder**
- Un seul responsable, des aides à côté (P3). Problème : personne ne sait qui porte le dossier.
- Messages « planifiée », « en route », « arrivé » (P10). Problème : le client rappelle pour savoir. Canal à adapter :
  WhatsApp n'est pas dans la page.
- Clôture bloquée sur une liste courte (P5). Problème : revenir parce qu'une mesure ou une photo manque.
- Hors ligne pour formulaires, photos et pointage, avec envoi automatique (P7). Problème : pas de réseau sur un toit ou
  à la ferme. Prérequis écrit : avoir ouvert le dossier en ligne avant, 24 h au plus (P8).

**Éviter**
- Onze états terrain à tenir à la main (P2). Problème évité : des états jamais à jour. (Jugement de la lane.)
- Des notes sans les appels ni les messages du client sur l'ordre (P6).
- Un portail à invitation comme seule entrée (P9) : le client doit d'abord être invité.

### SolarNexus
**Garder**
- Chercher le client avant de créer, et rattacher le dépannage à l'affaire posée (P14, P18). Problème : doublons et
  historique perdu.
- Deux sorties à la réception : réglé à distance, ou visite (P15). Problème : déplacements inutiles.
- La case « visite d'évaluation d'abord » (P16). Problème : arriver sans savoir quoi apporter.

**Éviter**
- Les sous-tâches détaillées et les chaînes de jalons (P19, P22). Problème : charge de saisie.
- Des rendez-vous qui ne sortent pas dans les rapports (P20).
- Compter sur une application mobile d'éditeur sans plan de repli (P37).
- Rien lu sur l'entretien récurrent (P21), la garantie fabricant ou le portail client.

### SolarEdge
**Garder**
- Les états fabricant qui disent **qui doit agir** : adresse à confirmer, séries manquantes, pièce à renvoyer (P24).
  Problème : un dossier bloqué qu'on croit « en cours ».
- Une échéance « remboursement de main-d'œuvre » quand le fabricant en offre une (P26). Problème : argent jamais
  réclamé. Conditions et montants lus pour l'Amérique du Nord seulement.
- Impact chiffré et coloré, conduite à tenir, sourdine jusqu'à une date (P27, P28). Problème : le bruit.
- Liste hebdomadaire des sites en alerte pour préparer les tournées (P30).

**Éviter**
- Alerter le propriétaire par défaut (P29) : il appelle avant que le bureau ait trié. (Jugement de la lane.)
- Supposer que le dossier fabricant remonte seul dans l'ERP : prévoir sa saisie (P25).

### Survolés
- Fronius : garder n° de dossier **et** n° de série ensemble (P32) ; tout joindre avant traitement, car le dossier ne se
  modifie plus (P31).
- Enphase : garder la preuve d'achat sur la fiche appareil (P34, procédure de 2016 à revérifier).
- 3E : afficher « déjà N travaux ouverts sur cet appareil » avant d'en créer un (P36). Problème : doublons.

## Écrans de référence (beauté)
Vus dans les PDF (captures de l'éditeur, pas l'application réelle) :
- SolarEdge, liste d'alarmes : S18 p.6 et p.7 (pastille d'impact colorée et chiffrée, trois petits résumés au-dessus).
- SolarEdge, liste et fiche d'un dossier : S19 p.2 à p.4.
- Solar-Log, journal groupé par site avec responsable : S26 p.1.

## Contre-argument
- Contre « tout suivre dans un dossier avec étapes » : un éditeur déconseille lui-même le détail (P22), et une
  application terrain a été retirée (P37). Aucune des pages lues ne montre un installateur de quelques personnes qui
  utilise ces fonctions, ni un chiffre mesuré hors éditeur.
- Contre « raccorder garantie et intervention » : aucun des deux logiciels d'installateur lus ne décrit de dossier de
  garantie fabricant. Requêtes essayées : 17, 18 (Coperniq), 11, 13 (SolarNexus).

## Non couvert
- Huawei, Sungrow, Scoop, Sunbase, QOS : aucune documentation de parcours lue (voir plus bas).
- Numéros de série et garantie dans Coperniq et SolarNexus : non trouvés dans les pages lues.
- Rapport d'intervention remis au client : seule l'option « Download PDF » d'un ordre Coperniq est vue ; contenu inconnu.
- Vue du propriétaire chez Enphase et Fronius : non établie.
- Prix, langues (français, arabe), disponibilité au Maroc : non cherchés.

## Sources refusées
Aucune contournée. « Vide / 404 / trop gros » n'est pas un refus mais donne le même résultat : rien de lu.

| Site | Erreur |
|---|---|
| help.scoop.solar | nom non résolu (hors domaines autorisés de la session, ou inexistant) |
| support.sunbase.com | 503 |
| 3esynaptiq.kayako.com | 402 |
| photomate.zendesk.com (manuel Huawei) | 403 |
| solar.huawei.com (PDF) | 403 |
| support.huawei.com | page vide (2 adresses essayées) |
| qosenergy.com / www.qosenergy.com | 503 (2 adresses essayées) |
| info-support.sungrowpower.com | 2 PDF au-delà de 10 Mo |
| enphase.com/…/support/… | renvoie la page d'accueil ; PDF RMA EMEA en 404 |
| coperniq.io/whats-new/service-plans | 404 |
| help.gosolo.io (2 pages de liste), intercom.help (Lightreach), solar-log.com/manuals | 404 |

## Texte adressé aux agents
Aucun.
