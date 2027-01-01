# Notifications — synthèse de la recherche (L5, 01/01/2027)

Recherche web seulement : rien n'a été joué à l'écran, aucun code n'a été lu au-delà de `inventaire-notifications.md`
(lui-même tiré du code, non testé). Sept tours, trois lanes par tour (modèle sonnet), 981 points de donnée dans les 21
fichiers `notifications-T<n>-N-*.md` ; recontrôle par six agents neufs dans `notifications-recontrole.md`. Les numéros
`T<n>-F/S/V-xx` renvoient à ces fichiers. « Nous » = ce que dit l'inventaire et la mesure de production du 01/01/2027.

**Réserve générale.** Les citations ont été rendues par l'outil de lecture de page (un petit modèle lit la page et répond) :
elles sont fidèles au sens, pas garanties au caractère près. Le recontrôle dit lesquelles ont été retrouvées mot pour mot.
Avant d'afficher une citation à un tiers, la relire à la source.

## 1. La question de fond : qu'est-ce qui vaut d'être lu, et combien c'est trop ?

Mesuré chez nous : 12 105 notifications pour 9 personnes, 27 marquées lues ; six types font 75 % du volume (devis ouvert
3 067, visiteur concurrent suspecté 1 634, nouveau lead 1 575, lead assigné 1 386, résumé 815, stock bas 662).

Ce que la recherche établit :
1. **Aucun seuil « par personne et par jour » n'existe pour un outil de bureau.** Cherché aux sept tours ; les seuls
   chiffres viennent de métiers dont surveiller est le travail (salle de contrôle : moins d'une alarme par 10 minutes,
   T2-S-36 ; astreinte : 2 incidents par garde de 12 heures, T2-S-40) et ne se transposent pas. Un éditeur de CRM avance
   « moins de cinq par jour » pour un commercial, sans étude (T3-V-35) : ne fonde rien.
2. **Ce qui use, c'est la répétition et l'inutile, pas le nombre seul.** Chaque rappel de plus dans une même rencontre
   fait chuter l'acceptation de 30 % (cliniciens, T1-S-11) ; les notifications les plus mal reçues sont celles dont
   l'expéditeur n'est pas une personne (T5-S-03) ; un compteur toujours plein n'est plus regardé (T3-V-12 à 14).
3. **Vaut d'être lue** : une notification qui me vise (assigné, mentionné, rappel que j'ai demandé), qui appelle un geste,
   qui arrive une fois, avec assez de texte pour décider sans ouvrir. C'est ce que gardent ceux qui coupent tout le reste
   (environ 20 auteurs, T1-V-31 et suivants) et ce que les meilleurs outils mettent dans un onglet à part (T1-F-11).
4. **Moins, regroupé, mais pas zéro.** Trois lots par jour font mieux que le flux continu ; aucune notification du tout
   rend anxieux sans rien gagner (essai sur 237 personnes, T1-S-01, T1-S-02, T2-F-33 ; essai sur 205, T1-S-14). Limite : ce
   sont des téléphones personnels, pas un ERP ; et une étude de terrain sur l'e-mail ne retrouve pas la baisse de stress
   (T3-S-32).
5. **L'alerte qui manque pèse autant que l'alerte en trop.** Sur les forums d'ERP et de CRM, « le lead est arrivé et
   personne n'a été prévenu » revient autant que « trop de notifications » (T2-V-10 à 15, T4-V-01, T6-V-12 à 19 : trois
   rendez-vous ratés, des factures jamais parties). Réduire le volume sans pouvoir prouver que l'important arrive serait
   une régression.

Lecture pour nous (déduction de l'orchestrateur, non mesurée) : 27 lectures sur 12 105 ne prouve pas que rien n'est vu — on
peut voir sans marquer lu — mais la cloche ne sert plus de signal. Trois des six gros types sont des événements répétés
sur un même objet (« devis ouvert », « visiteur », « stock bas ») : la recherche dit de les fondre, pas de les envoyer un
par un. Le volume à viser se mesure après ce changement ; il ne se fixe pas d'avance.

## 2. Axe FONCTIONS

| | Ce que font les meilleurs | Ce que nous faisons (inventaire, non vu à l'écran) | Écart probable | Proposition |
|---|---|---|---|---|
| Qui reçoit | La personne liée à l'objet : assignée, mentionnée, abonnée (GitHub, Linear, Basecamp, Odoo). La diffusion « à un rôle » est le contre-exemple qui produit le bruit (T1-F-04, T1-F-20, T3-V-25, T6-V-27) | Règle par défaut : « responsables internes actifs » ; règles de routage par rôle pour 23 types | Les responsables reçoivent tout, ce qui explique trois personnes à 2 500-4 500 | N-08, N-09 |
| Événement répété | Une clé par objet et une fenêtre : la ligne se met à jour avec un compteur (PagerDuty, Opsgenie, Knock, Jira — T2-F-01, 02, 08, 14) | Un envoi par événement (non vérifié dans le code : à confirmer à l'étape 0) | « Devis ouvert » 3 067 fois | N-01, N-02 |
| Signal douteux | L'ouverture par un antivirus ou un robot est marquée et n'alerte pas (Mixmax, DocSend, HummingDeck — T4-F-22, 26, 27) | Inconnu | À vérifier sur « devis ouvert » et « visiteur concurrent suspecté » (1 634) | N-03 |
| État qui dure | Alerte au franchissement, silence jusqu'au réarmement ; l'état reste lisible dans une liste (Azure, ThingsBoard, Zabbix — T7-F-40, 42, T4-F-08) | « Stock bas » émis par deux tâches planifiées | 662 envois pour un état | N-05, N-06 |
| Urgence et rythme | Deux ou trois classes ; l'assignation et la mention partent tout de suite, le reste en lot (Jira, Linear, Slack — T2-F-14, T1-F-16) | Tous les types « app + push » par défaut, 12 avec e-mail | Pas de classe « pour information » | N-12, N-13, N-14 |
| Silence | Heures calmes par personne, rattrapage ensuite, percée pour l'urgent (Slack, Basecamp — T1-F-30, 34, 36) | Heures calmes et jours fériés existent (réglage société) | À vérifier : par personne ? rattrapage ? | N-15 |
| Suite si personne n'agit | Rappel, puis niveau au-dessus, en temps ouvré ; un acte arrête l'escalade (PagerDuty, Dynamics, LeadSquared — T2-F-19, T3-F-13, T4-F-31) | Escalades pour leads et approbations | Fait en partie ; l'arrêt sur un acte est à vérifier | N-17, N-18 |
| Preuve d'arrivée | Chaque envoi a un état et un motif de non-envoi ; un essai qui dit vrai (Knock, Customer.io, Mattermost — T2-F-43, T4-F-46, T6-F-21) | Non établi | La plainte la plus lourde des forums | N-19, N-20, N-21 |
| Gouvernance | Défauts posés par l'admin, socle court non désactivable, revue des types (HubSpot, Airbnb, hôpitaux — T1-F-50, T6-F-54, T5-F-32) | 124 types, 30 sans émetteur, tous désactivables sauf un | Catalogue sans propriétaire | N-22, N-23, N-24 |

Produits étudiés en profondeur : GitHub, Linear, Slack, Basecamp (tour 1) ; PagerDuty, Opsgenie, Knock, Jira (tour 2) ;
Business Central / Dynamics, Front (tour 3) ; Alertmanager, Zabbix, LeadSquared (tour 4) ; SolarEdge, Chrome / LinkedIn
(tour 5) ; Gmail / HEY, Zulip, ServiceNow (tour 6) ; Victron VRM, DocSend, Azure Monitor (tour 7). « À garder » et
« à éviter » : dans chaque fichier `-N-fonctions.md`.

**À éviter, vu chez les autres** : un plafond qui jette le surplus sans le dire (T2-F-11, 12) ; un filtre « déjà actif
ailleurs » qui supprime la seule alerte (T6-V-11, T5-V-07) ; trois endroits à visiter pour couper les e-mails (T1-F-43) ;
des réglages imposés sans le dire (T3-F-46) ; un résumé rédigé par une machine (Apple a retiré le sien, T5-F-10).

## 3. Axe FACILITÉ

| | Ce que font les meilleurs | Ce que nous faisons | Écart probable | Proposition |
|---|---|---|---|---|
| La boîte | Deux vues : ce qui m'attend / le reste ; chaque ligne sort de la vue (terminé, reporter) ; filtre non lus (Linear, GitHub — T1-S-41, 42, 44) | Cloche à quatre onglets par domaine, 20 derniers, lu / non lu, tout marquer lu avec annuler | Onglets par module, pas par attente ; rien pour sortir une ligne | N-12, N-40 |
| La pastille | Compte ce qui demande un geste ; se vide quand on a vu ; plafonnée ; absente à zéro (Apple, HMRC, Shopify — T2-S-16, 17, 20) | Non relu | Compteur probablement saturé | N-42, N-43 |
| Le motif | Chaque ligne dit pourquoi on la reçoit et mène au réglage (GitHub, GitLab, Business Central — T1-F-01, T2-S-28, T3-F-12) | Un test `vx212_pourquoi_je_recois_ca` existe : à voir à l'écran | Peut-être déjà fait | N-41 |
| Les réglages | Pas de grille : un état par canal, un niveau par catégorie, l'avancé replié ; enregistrement au geste (Linear, Slack, GitLab — T7-S-11 à 13, T2-S-27). HubSpot : page réduite à 25 % de sa longueur (T1-S-50) | Tableau de 124 lignes × App / E-mail / Push / WhatsApp grisé, sans règle pour petit écran | Le plus gros écart de facilité | N-48, N-49 |
| Le texte | Qui a fait quoi sur quel objet, l'essentiel dans les 30 premiers caractères, la valeur dedans (Android, Knock, EUI — T1-S-24, T3-S-05, 11) | Non relu | À juger à l'écran | N-45, N-46 |
| Agir sans ouvrir | Approuver / Refuser dans la ligne ou le push (Apple, ServiceNow — T1-S-20, T4-S-25) | Fait pour les approbations dans le push | À étendre à la ligne de la cloche | N-47 |
| Téléphone | Plein écran, actions visibles, pas seulement au balayage (Courier, NN/g — T2-S-12, 14, T1-S-37) | Feuille basse sous 768 px ; préférences sans règle petit écran | Préférences inutilisables au téléphone | N-50 |
| États et accès | Vide « à jour », squelette au premier chargement, erreur à part ; annonces polies ; jamais un toast comme seule trace (NN/g, Carbon, W3C — T1-S-33, 30, T3-S-51 à 54) | États présents sur la cloche ; pas d'état vide aux préférences | Partiel | N-51, N-52 |
| Clavier | J / K, E, H, U, Z (Gmail, Linear, GitHub — T6-S-01 à 03) | Non établi | Probable | N-53 |

Études chiffrées retenues : lots (n = 237, T1-S-01) ; coupure totale (n = 205, T1-S-14 ; n = 30, T5-S-08) ; répétition
(112 cliniciens, T1-S-11) ; pastille et clic (1 009 personnes, T1-S-16) ; permission push (environ 99 % des demandes sans
geste non acceptées, T3-S-21) ; livraison à une coupure (T3-S-27, T5-S-12) ; icône et couleur pour trouver dans une liste
(T6-S-33). Aucune étude trouvée sur : grille contre niveaux, « tout marquer lu », compteur et stress, anatomie d'une rangée.

## 4. Axe BEAUTÉ

La beauté n'a pu être regardée qu'au tour 7 : 14 écrans réellement VUS (Linear, GitHub, Slack, Basecamp, Figma, Front,
Attio, Gmail et les réglages de Linear et Slack — T7-S-01 à 13). Les six premiers tours ont lu des textes sans voir d'image.

| | Ce que font les meilleurs | Ce que nous faisons | Proposition |
|---|---|---|---|
| Rangée | Deux lignes : l'objet, puis « qui a fait quoi » ; avatar de l'auteur avec un petit badge du type ; âge à droite (T7-S-01, 02, 06 ; T2-S-04) | Non vu | N-60 |
| Calme | Fond neutre, filets et icônes atténués, une seule couleur pour le signal ; « Structure should be felt not seen » (Linear, T7-S-18 ; Slack, T7-S-22) | Non vu | N-61 |
| Non-lu | Un point et un titre un peu plus gras ; beaucoup de produits cumulent point, gras, fond et barre, ce que les guides déconseillent (T3-S-15, T7-S-28) | Non vu | N-62 |
| Typographie | Trois tailles (14 / 13 / 12), chiffres tabulaires (Vercel Geist, Inter — T7-S-29, 30) ; contraste 4,5:1 tenu sur les lignes lues (T7-S-31) | Non vu | N-63 |
| Densité | Deux densités au choix dans la même liste (Slack, T7-S-05) | Non vu | N-64 |

Mots d'ambiance proposés (tirés des textes de Linear, Slack, Basecamp et des principes de « calm technology », T5-S-36,
37) : **calme, net, dense sans être chargé, discret, fiable**. Écrans de référence nommés pour les juges : Linear Inbox
(liste et réglages), GitHub Notifications (motif sur la ligne), Slack Activity (deux densités, réglages en trois choix),
Basecamp « Hey! » (Nouveau / Précédent). Limites : la beauté rend un écran jugé plus facile (T7-S-36, 37) mais son effet
sur la performance réelle est petit, et une étude ne le retrouve pas (T5-S-35) ; le goût de Reda tranche.

## 5. Voix des utilisateurs

Comptes sur les pages lues ; un auteur = un pseudonyme par fil. Biais : les forums d'aide attirent les pannes et les
réglages ; les développeurs sont sur-représentés.

| Thème | Auteurs distincts (ordre de grandeur) | Fils | Langues | Sources |
|---|---|---|---|---|
| L'alerte attendue n'arrive pas, et personne ne le voit | plus de 50 sur sept tours | plus de 25 | en, fr | forums Odoo, Dolibarr, Zoho, HubSpot, Shopify, Victron, Square, Calendly, QuickBooks, tickets GitHub |
| On coupe tout, ou on ne garde que ce qui me vise | environ 35 | plus de 12 | en, fr | Hacker News, Slack, Teams, LinuxFr, billets de praticiens |
| Le bruit fait rater ou ne plus lire l'important | environ 25 | plus de 12 | en | Asana, HubSpot, monday, ClickUp, Workfront, Teams |
| Réglage trop grossier, ou impossible à poser pour l'équipe | environ 25 | plus de 12 | en, fr | HubSpot, Planner, Teams, Freshdesk, Plane, Mattermost |
| Trop d'e-mails automatiques de l'ERP | environ 15 | plus de 12 | en, fr | Odoo, Dolibarr, GLPI, Xero |
| Groupe WhatsApp de travail coupé, quitté, subi hors horaires | environ 30 | 5 | fr (dont Maroc), ar (presse) | Yabiladi, info.fr, presse |
| « Ouvert par le client » faux, répété ou en rafale | environ 10 | 5 | en | RevGenius, HubSpot, Odoo |
| Compteur saturé qu'on ne regarde plus | 3 | 2 | en | Frappe, ClickUp |
| Alertes pendant la préparation, ou pour un travail pas encore faisable | 6 | 3 | en | ClickUp, Planner, Workfront, Airtable |
| Son trop faible ou bip unique : commandes ratées | 6 | 3 | en | Square |
| Tout marquer lu par accident | environ 10 | 5 | en | Thunderbird, NewsBlur, Workfront, Pega, Wikimedia |

Anecdotes (moins de trois auteurs, ne fondent rien) : poste partagé, purge des anciennes notifications, désabonnement
depuis la messagerie qui coupe en silence (2 auteurs, même produit), liste qui bouge sous le doigt.

**Contre-arguments rendus par les lanes** : des vendeurs VEULENT l'alerte d'ouverture, même immédiate (T7-V-12, 13) ; un
administrateur veut que tous soient prévenus de tout (tour 3) ; une équipe est partie parce que les alertes n'arrivaient
pas, non parce qu'il y en avait trop (T3-V-33) ; un faible taux de réaction ne prouve pas l'inutilité : un quart des
alertes e-mail provoquent une réaction, et 17 personnes sur 18 veulent pourtant les retrouver (T2-S-35).

**Voix non atteintes** (sept tours, routes différentes à chaque fois) : technicien de terrain, commercial sur « nouveau
lead », équipe d'installateurs solaires, équipe de moins de dix personnes, employé marocain sur les alertes d'un outil de
travail, toute voix d'utilisateur en arabe (seulement de la presse et des guides d'éditeurs).

## 6. Tableau des exigences

Décision : **retenue** (fondée, à maquetter), **différenciante** (peu d'outils le font ; à décider avec la maquette),
**rejetée** (et pourquoi). « Preuve » = points lus ; les verdicts du recontrôle sont au § 7.

| id | axe | preuve | référence nommée | exigence observable | « fait quand » | décision |
|---|---|---|---|---|---|---|
| N-01 | F | T2-F-01, 02, 08, 13, 14 ; T1-S-17, 25, 36 ; T4-V-04, 05 ; T7-V-08, 14 | PagerDuty, Knock, Jira | Un même type d'événement sur un même objet dans une fenêtre donnée produit UNE ligne qui se met à jour (« ouvert 4 fois, dernière à 14 h 10 »), jamais N lignes ni N push | sur l'ERP d'essai, ouvrir cinq fois le même devis en une heure laisse une ligne et un push | retenue |
| N-02 | F | T1-F-45 ; T2-F-24, 25, 27 ; contre : T7-V-12, 13 | Qwilr, Pipedrive, Jobber | « Devis ouvert » alerte à la première ouverture ; les suivantes s'ajoutent à la ligne ; chacun choisit « première fois / chaque fois / jamais » | le réglage existe, son défaut est « première fois », et la ligne porte le nombre d'ouvertures | retenue (le défaut est une décision de Reda) |
| N-03 | F | T3-V-01 à 03 ; T4-F-19, 21, 22, 26, 27 ; T7-V-10 ; T4-V-08 | DocSend, Mixmax, HummingDeck | Une ouverture douteuse (dans les secondes qui suivent l'envoi, depuis un centre de données, par l'auteur ou un collègue connecté) est enregistrée avec une marque et n'alerte pas | une ouverture simulée 5 s après l'envoi n'envoie rien et s'affiche « à vérifier » dans l'historique du devis | retenue — vérifier d'abord en prod quelle part des 3 067 et des 1 634 est de ce genre |
| N-04 | F | T7-F-26 | DocSend | Un nouveau lecteur (lien transféré, autre appareil) est signalé à part d'une réouverture | la ligne dit « nouveau lecteur » | différenciante (un seul éditeur après recontrôle : à traiter comme une idée, pas comme un constat) |
| N-05 | F | T7-F-38, 40, 42 ; T4-F-08, 09 ; T4-V-37, 39 ; T3-F-01, 03 ; contre : T7-F-11, T4-V-38 | Azure Monitor, ThingsBoard, Zabbix | Un état qui dure (stock bas, facture en retard, dossier en retard) alerte au franchissement, puis se tait jusqu'au retour à la normale ; il reste visible dans une liste « à traiter » avec son ancienneté | un article resté sous le seuil dix jours a produit une alerte, et figure dans la liste | retenue |
| N-06 | F | T4-F-07, 12, 16 ; T7-F-07, 12 ; T2-F-04 | Prometheus, Nagios, Victron | Un signal instable n'alerte qu'après un délai de confirmation ; une oscillation donne un seul message | un seuil franchi puis refranchi en une minute n'envoie rien | retenue pour les types mesurés (stock, monitoring) |
| N-07 | F, S | T1-S-26 ; T3-S-04, 16 ; T2-S-23 ; T4-S-16 ; T5-F-05 ; T7-V-18 ; T4-F-10, 11 | Android, Windows, Zabbix | Une notification dont l'objet a été traité ou vu ailleurs disparaît de « à faire » sur tous les appareils ; une notification périmée est retirée | traiter le lead depuis sa fiche retire la ligne de la cloche et le push | retenue |
| N-08 | F | T1-F-04, 20, 53 ; T3-F-24 ; T4-F-35 ; T3-V-25 ; T4-V-41 ; T6-V-26, 27 ; T1-V-45 ; T7-V-16, 17 ; T5-V-14 | GitHub, Linear, Basecamp | Le destinataire par défaut est la personne liée à l'objet (propriétaire, assignée, mentionnée, abonnée). « Tous les responsables » n'est jamais un défaut ; une file commune ne prévient l'équipe que si l'objet est sans responsable | pour chacun des six gros types, la liste des destinataires d'un envoi d'essai ne contient que des personnes liées à l'objet | retenue — décision de Reda sur les types qu'il veut recevoir lui-même |
| N-09 | F | T1-F-14 ; T6-F-33, 36, 30 ; T2-V-08 | Linear, ClickUp | Personne n'est notifié de son propre geste | s'assigner un lead n'envoie rien à soi | retenue |
| N-10 | F | T3-F-26, 27 ; T4-F-50, 51, 53 ; T2-V-06 ; T4-F-52 | ClickUp, Box, Redmine | Une action en masse ou un import n'envoie pas une notification par ligne : rien, ou un seul résumé, au choix de l'auteur | réassigner 50 leads produit au plus une notification par destinataire | retenue |
| N-11 | F | T1-F-46 ; T3-V-05, 07 ; T4-V-29, 30 ; T2-F-14 | Jobber, Jira | Pendant qu'un objet est en cours de saisie, l'envoi attend la fin des retouches (délai court après la dernière modification) et porte l'état final | trois retouches en une minute donnent un envoi | retenue |
| N-12 | F, S | T1-S-35, 41 ; T1-F-11, 12 ; T3-S-38 ; T1-S-21 ; T6-F-56 ; T5-V-32 | Linear (Priority / Other), Attio | Deux classes visibles partout : « À faire » (on m'attend) et « Pour information ». Le produit classe chaque type par défaut ; la cloche s'ouvre sur « À faire » | chaque type du catalogue porte sa classe, et la cloche a ces deux vues à la place des onglets par module | retenue |
| N-13 | F | T2-F-14, 15 ; T1-F-16 ; T1-S-23 | Jira, Linear, Android | « À faire » part tout de suite (cloche et push) ; « Pour information » n'envoie jamais de push | aucun type « pour information » n'a le push par défaut | retenue |
| N-14 | F | T1-S-01 ; T2-F-33 ; T1-F-57 ; T3-F-08 ; T3-S-41 ; T5-S-12 ; contre : T3-S-32 | essai Fitz (n = 237), Asana, Discourse | « Pour information » arrive en lots à heures fixes ou dans un résumé ; rien n'est envoyé quand il n'y a rien | un jour sans nouveauté n'envoie aucun résumé | retenue (nombre et heures des lots : décision de Reda) |
| N-15 | F | T1-F-30, 34, 35, 36 ; T1-F-19 ; T3-F-31 ; T1-V-33 ; T6-V-04 ; T2-F-47 ; contre : T5-S-20 | Basecamp « Work Can Wait », Slack | Heures calmes par personne, défaut = heures ouvrées de la société ; hors plage les envois sont retenus puis remis au retour ; l'urgent passe et le dit | un envoi à 22 h apparaît le lendemain à l'ouverture, avec « reçu pendant vos heures calmes » | retenue — vérifier ce que l'existant fait déjà |
| N-16 | F | T1-F-17, 37, 54 ; T6-F-16, 20 ; contre : T6-V-11, T5-V-07 | Linear, Notion, Zulip | Pas de doublon entre canaux quand la personne a déjà vu ; mais ce filtre ne supprime jamais la seule alerte d'un « à faire » | un « à faire » non vu en cloche au bout du délai part en push ou en e-mail | retenue, avec le garde-fou |
| N-17 | F | T2-F-17, 18, 19 ; T3-F-09, 13, 14 ; T4-F-29 à 32 ; T6-F-22, 23 | PagerDuty, Dynamics, LeadSquared | Un « à faire » non traité est rappelé à son responsable, puis monte d'un niveau, délais comptés en temps ouvré ; un ACTE sur l'objet (pas la lecture) arrête la suite | un lead non touché donne un rappel puis une escalade, et plus rien après le premier appel noté | retenue (existe en partie : à aligner) |
| N-18 | F | T3-F-10, 15, 18 | Dynamics, Spendesk, Front | Une absence déclarée a un remplaçant et des dates ; le sort de ce qui attend déjà est dit (ce dernier point est une proposition de l'orchestrateur : la preuve qui le portait n'a pas tenu au recontrôle) | une approbation demandée à un absent arrive au remplaçant | différenciante (équipe de neuf : à décider) |
| N-19 | F | T2-F-42, 43, 44 ; T3-F-48, 49 ; T4-F-46 ; T6-F-21 ; T4-V-12, 14 ; T1-V-19 ; T6-V-12, 19 ; T5-V-06 | Knock, Customer.io, Sage Intacct | Chaque envoi garde un état par canal (parti, arrivé, échec, non envoyé et pourquoi) ; l'admin le lit ; un échec sur un « à faire » passe par un autre canal ; un bouton « m'envoyer un essai » dit vrai | le journal montre le motif d'un non-envoi, et l'essai affiche reçu ou échec | retenue |
| N-20 | F, S | T3-S-18, 19, 21, 23 ; T3-F-33, 35, 38, 39, 40 | web.dev, WebKit | Le push se demande après une invite maison, sur un geste, jamais à l'ouverture ; l'écran dit si le push marche sur CET appareil et détecte un abonnement perdu (iPhone) | un appareil dont l'abonnement a sauté affiche « push inactif, réactiver » | retenue |
| N-21 | F, S | T4-V-11, 15, 16 ; T7-V-01 ; T2-S-33 | Victron VRM, Slack | Un canal coupé (désabonnement par la messagerie, sourdine, permission retirée) se voit dans les réglages et se relève en un geste | après un désabonnement par e-mail, la page affiche l'état coupé | retenue |
| N-22 | F | T6-F-53, 54 ; T3-F-25, 45 ; T6-F-27 | Airbnb, Wise, Help Scout | Un socle court ne se désactive pas (sécurité du compte, approbation qui m'attend, mention) et est affiché comme tel | ces types n'ont pas d'interrupteur, avec une ligne d'explication | retenue (liste du socle : décision de Reda) |
| N-23 | F | T1-F-50 ; T3-V-19, 20, 22 ; T6-V-02 ; T3-F-46, 47 ; T6-F-28 ; T4-V-31 | HubSpot, Help Scout | L'admin pose les défauts par rôle ; la personne voit ce qui vient de l'admin ; ses choix d'avant sont gardés | changer le défaut d'un rôle ne modifie pas un choix personnel déjà fait | retenue |
| N-24 | F | T5-F-31, 32 ; T6-S-36, 37 ; T1-F-21 ; T2-F-36 | Wikimedia Echo, LinkedIn, hôpitaux | Le catalogue des types a, par type : émetteur, volume sur 30 jours, part suivie d'un geste, part coupée par les gens ; un type sans émetteur ou jamais suivi d'un geste passe en revue | la page admin montre ces quatre chiffres, et les 30 types sans émetteur ne sont plus proposés | retenue |
| N-25 | F | T5-F-01, 02, 13 ; T4-F-39 ; contre : T5-F-31 | Chrome, Gmail | L'outil PROPOSE de passer en résumé un type que la personne n'ouvre jamais ; rien n'est coupé sans son accord | après 30 jours sans ouverture d'un type, une proposition apparaît, refusable | différenciante |
| N-26 | F | T7-F-28, 31 | Victron, HoneyBook | Alerter sur une absence : devis envoyé jamais ouvert après un délai | un devis non ouvert après le délai choisi donne un « à faire » | différenciante (recoupe les cadences de relance : à arbitrer) |
| N-27 | F | T4-F-42, 44 ; T5-F-27 ; T6-F-51 | Google Agenda, Housecall Pro | Rappels d'un rendez-vous daté : un défaut par type, modifiable sur l'événement | un rendez-vous a ses rappels visibles et modifiables | retenue (à coordonner avec le lot Tâches et agenda) |
| N-28 | F | T2-F-38, 39 ; T7-F-15, 16, 18 ; T2-V-22, 29 ; T7-V-23 | politique WhatsApp, tarifs Meta | WhatsApp comme canal des notifications INTERNES | — | rejetée pour ce lot : accord préalable et modèles approuvés exigés, message utilitaire payant au Maroc depuis le 01/10/2026 (tarif chiffré vu chez un revendeur seulement), et les groupes de travail sont coupés ou subis. La colonne grisée disparaît des préférences. À confirmer par Reda |
| N-29 | F | T6-S-29, 32 ; T7-F-19 | Twilio | SMS interne | — | rejetée : expéditeur à préenregistrer au Maroc (une source fournisseur), 70 caractères dès qu'un accent manque à l'alphabet de base |
| N-30 | F | T6-F-37, 39 | ServiceNow, Jira SM | Notification dans la langue du destinataire | — | rejetée pour ce lot : l'équipe travaille en français |
| N-31 | F | T6-F-40, 41 ; T5-V-18 | Shopify | Nul ne reçoit une notification, ni une ligne de résumé, sur un objet qu'il n'a pas le droit de voir | un utilisateur sans le droit « factures » ne reçoit aucun envoi de facture | retenue (surface de sécurité) |
| N-32 | F | T1-F-07 ; T1-S-47 ; T6-F-43 ; T1-F-52 ; T5-V-12 | GitHub (3 mois), Teams (30 jours) | Les notifications « pour information » expirent après une durée dite ; un « à faire » non traité n'expire pas | une ligne « pour information » de plus de la durée choisie n'est plus dans la cloche | retenue (durée : décision de Reda) |
| N-33 | F | T5-F-10, 11 | Apple, Pixel | Tri ou résumé rédigé par une IA | — | rejetée : échec documenté, et des règles simples suffisent à neuf personnes |
| N-34 | F | T2-F-11, 12 | Courier, OneSignal | Plafond dur par personne qui jette le surplus | — | rejetée : peut perdre l'urgent |
| N-35 | F | T2-S-36, 40 ; T3-V-35 | — | Seuil chiffré « pas plus de N par jour » écrit comme règle | — | rejetée : aucune source ne le fonde ; le volume se mesure (N-24) |
| N-40 | S | T1-S-42, 44 ; T1-F-05, 18, 41 ; T3-S-28, 29 ; T4-S-18 | Linear, GitHub, Basecamp | Chaque ligne a « Terminé » et « Reporter » (plus tard aujourd'hui, demain, semaine prochaine) ; un filtre « Non lus » | une ligne reportée disparaît et revient à l'heure dite | retenue (un type `snooze_reveil` existe : à relier) |
| N-41 | S | T1-F-01 ; T2-S-28, 29, 51 ; T3-F-12 ; T4-S-45 | GitHub, GitLab, Business Central | Chaque ligne dit pourquoi on la reçoit (« vous êtes responsable de ce lead », « règle : responsables ») et mène en un geste au réglage de CE type | depuis une ligne, deux gestes suffisent pour couper son type | retenue (peut exister : à voir à l'écran) |
| N-42 | S | T1-S-18 ; T2-S-16, 17, 19, 20, 21 ; T3-V-12 à 14 ; T4-S-13 ; contre : T2-S-22 | Apple, HMRC, Shopify | La pastille ne compte que les « à faire » non vus ; elle se vide à l'ouverture du panneau ; plafonnée ; absente à zéro. Le non-lu reste marqué ligne par ligne | avec 0 « à faire » et 40 « pour information », la cloche n'a pas de pastille | retenue |
| N-43 | S | T6-S-06, 07, 08, 09, 12, 13 | Gmail (annuler), Wikimedia | Ouvrir le panneau ne marque rien « lu » ; « tout marquer lu » s'annule et n'est pas collé à un geste courant | l'annulation rend leur état aux lignes | retenue (l'annulation existe déjà selon l'inventaire) |
| N-44 | S | T1-S-25, 28, 52 ; T2-S-05 ; T1-F-40 ; T4-S-23 ; T7-S-07 | Basecamp, PatternFly, Android | La liste regroupe par objet avec un compteur, sous deux titres « Nouveau » et « Précédent » ; heure relative sous une heure, absolue ensuite | cinq événements d'un même devis tiennent en une ligne dépliable | retenue |
| N-45 | S | T1-S-24 ; T3-S-02, 05, 11, 12 ; T3-V-15, 16 ; T4-V-18 ; T5-V-11 ; T6-V-29 | Android, Knock, Elastic EUI | Gabarit de texte : qui + a fait quoi + sur quel objet ; l'essentiel dans les 30 premiers caractères ; la valeur mesurée dans le texte (« stock : 3, seuil : 10 ») ; un lot donne le nombre | les six gros types relus passent le gabarit | retenue |
| N-46 | S | T3-S-03, 10 ; T6-F-17 | Android, Intuit, Zulip | Un push sur écran verrouillé ne montre ni montant ni nom de client (le réglage existe déjà pour les Tâches) | le push d'un devis accepté ne montre pas le montant, écran verrouillé | retenue |
| N-47 | S | T1-S-20 ; T4-S-24, 25 ; T5-F-30 ; T7-S-04, 09 | Apple, ServiceNow, Figma | Un « à faire » se traite depuis la ligne ou le push (approuver, refuser avec motif, prendre, reporter) ; aucun bouton qui ne fait qu'ouvrir | une approbation se décide depuis la cloche | retenue |
| N-48 | S | T1-S-43, 49, 50 ; T2-S-27, 31, 34 ; T7-S-11, 12, 13 ; T1-F-24, 25 ; T5-S-30 ; T2-S-06 ; contre : T1-F-32 | Linear, Slack, GitLab, HubSpot | Les préférences ne sont plus une grille de 124 lignes : (1) par canal, une phrase d'état ; (2) par catégorie, un niveau « Tout / L'important / Rien » ; (3) le détail par type, replié, avec recherche. Enregistrement au geste | régler « ne plus recevoir le stock par push » prend trois gestes au plus, au téléphone comme au bureau | retenue — et comme peu de gens règlent (T1-F-32, source secondaire), les défauts portent l'essentiel |
| N-49 | S | T5-S-33 ; T4-F-39 ; T5-F-13 | réglages Android, Gmail | Les préférences s'ouvrent sur « ce que vous avez reçu cette semaine », par type, avec le nombre et l'interrupteur sur place | la page montre les types reçus, triés par volume | différenciante (appui mince, mais répond droit à notre mesure) |
| N-50 | S | T2-S-12, 14 ; T1-S-37, 38 ; T6-S-41 ; T4-S-14 | Courier, NN/g, WCAG 2.5.8 | Au téléphone : cloche et préférences en plein écran, cibles d'au moins 24 px (44 conseillé), actions visibles sans balayage, retour qui ferme | à 390 px de large, tout se fait sans défilement horizontal | retenue |
| N-51 | S | T1-S-30, 33, 34 ; T2-S-08, 09 ; T6-S-34 | NN/g, Carbon, eBay | États : vide « vous êtes à jour », squelette au premier chargement seulement, erreur à part avec « réessayer » — sur la cloche ET sur les préférences | les quatre états existent sur les deux écrans | retenue |
| N-52 | S | T1-S-39, 40 ; T3-S-45, 51 à 54 ; T4-S-01 ; T7-S-31 ; T6-S-33 | W3C, MDN, Primer | Annonce polie des nouveautés sans vol de focus ; aucun toast comme seule trace ; la couleur jamais seule (icône et libellé) ; contraste 4,5:1, lignes lues comprises | contrôle automatique d'accessibilité sans erreur sur les deux écrans | retenue |
| N-53 | S | T6-S-01, 02, 03 ; T1-F-22 | Gmail, Linear, GitHub | La cloche se traite au clavier : J / K, E terminé, H reporter, U lu / non lu, Z annuler | dix lignes traitées sans souris | retenue |
| N-54 | S | T6-S-10, 11, 15, 16 | Android (plainte), NN/g | Une nouveauté ne déplace pas la ligne sous le doigt : bandeau « 3 nouvelles » ; « voir plus » plutôt qu'un défilement sans fin | une arrivée pendant la lecture ne décale rien | retenue à bas coût (voix : anecdote) |
| N-55 | S | T4-V-21, 22, 23, 25 ; T4-S-29, 30 | Square (plainte), Android | Son réservé à l'urgent, au choix de la personne | seul le niveau urgent peut sonner | différenciante (les voix viennent de cuisines, pas de bureaux) |
| N-56 | S | T5-S-10 ; T2-F-22, 23 | étude Pielot 2014, Connecteam | L'heure de lecture d'une notification n'est pas montrée aux collègues ni au chef ; seules les annonces à lecture obligatoire ont un accusé | aucune vue ne montre « lu par X à 14 h » hors annonces | retenue — à rapprocher du cockpit de suivi, décision de Reda |
| N-57 | S | T6-S-25, 26 ; T2-S-28 ; T3-S-41 ; T3-F-08 | Postmark, GOV.UK, GitLab | E-mail : un sujet, une action, objet de 50 caractères au plus, le motif et le lien de réglage en pied ; un résumé ne part que s'il y a du non-lu | les e-mails des six gros types suivent le gabarit | retenue |
| N-58 | S | T5-S-23, 26, 27 | W3C, Apple | Valeurs insérées isolées (noms en arabe dans une phrase en français), alignement unique, chiffres 0-9 | un nom de client en arabe ne casse pas l'ordre de la phrase | retenue à bas coût |
| N-60 | B | T7-S-01, 02, 03, 06, 20 ; T2-S-01, 04 | Linear Inbox, GitHub | Rangée à deux lignes : l'objet, puis « qui a fait quoi » ; avatar de l'auteur avec un badge du type ; âge à droite | comparaison par paires avec Linear Inbox, dans les deux ordres | retenue |
| N-61 | B | T7-S-16, 17, 18, 22 ; T4-S-03, 04 ; T2-S-07 | Linear, Slack | Calme : fond neutre, filets atténués, une seule couleur d'accent pour le non-lu ; rouge et ambre réservés à l'alerte | aucune couleur vive hors non-lu et urgence | retenue |
| N-62 | B | T3-S-15 ; T7-S-28 ; T4-S-13 | Courier (guide) | Le non-lu a UNE marque : un point et un titre un peu plus gras | une seule différence visuelle entre lu et non-lu, lisible à 4,5:1 | retenue |
| N-63 | B | T7-S-29, 30 | Vercel Geist, Inter | Trois tailles de texte au plus dans la cloche et les préférences ; chiffres tabulaires | mesure des tailles rendues | retenue |
| N-64 | B | T7-S-05, 21 | Slack Activity | Deux densités au choix : aérée, ou compacte sur une ligne | le choix existe et tient après rechargement | différenciante |
| N-65 | B | T7-S-38 | étude de premières impressions | Disposition habituelle (liste, filtres à gauche ou en haut) plutôt qu'originale | — | retenue comme principe de maquette |

Décisions à poser à Reda UNE fois, avec la maquette : défaut de « devis ouvert » (N-02) ; ce qu'il veut recevoir lui-même
(N-08) ; nombre et heures des lots (N-14) ; socle non désactivable (N-22) ; durée de conservation (N-32) ; abandon de
WhatsApp interne (N-28) ; visibilité des lectures par le chef (N-56) ; absence et remplaçant (N-18).

## 7. Recontrôle

Détail ligne par ligne : `notifications-recontrole.md`. Six agents neufs ont rouvert les pages des 371 points cités dans
le tableau ci-dessus et d'un point sur cinq des autres (114).

| | Points | TENUE | TENUE-SENS | NON TENUE | ILLISIBLE |
|---|---|---|---|---|---|
| Total | 485 | 465 | 5 | 14 | 1 |

Ce que le recontrôle a changé dans ce fichier : cinq points retirés des preuves (T1-F-10 de N-13, T4-F-13 de N-15,
T3-F-16 de N-18, T4-V-03 de N-19, T7-F-09 de N-26) et un de N-04 (T7-F-27). Aucune exigence retenue ne perd toute sa
preuve. Deux sont affaiblies : **N-04** ne repose plus que sur un éditeur, et la clause « sort de ce qui attend déjà » de
**N-18** n'a plus de preuve. Les autres lignes non tenues portent sur un nombre, une attribution ou une portée, corrigés
dans le fichier de recontrôle. Aucune lane n'a été renvoyée.

Limite : la relecture passe par le même outil que la lecture (un petit modèle restitue la page) ; c'est une seconde
lecture indépendante, pas une comparaison au texte brut. Les PDF et les images ont été ouverts directement.

## 8. Journal tour par tour

Règle d'arrêt du brief : deux tours de suite à 5 % de thèmes neufs au plus sur les trois axes, ou le septième tour.
**Arrêt au septième tour, sur le plafond, PAS sur la règle des 5 %** : le tour 7 apportait encore 12 thèmes.
Le registre des thèmes (`notifications-themes-connus.md`) a été ouvert après le tour 3 ; les tours 1 à 3 ne sont donc pas
comptés en pourcentage. « Neufs » = jugement des lanes contre le registre, relu par l'orchestrateur.

| Tour | Cherché | Recherches | Pages lues | Points | Thèmes neufs (F / S-B / V) | Part du registre |
|---|---|---|---|---|---|---|
| 1 | Passe large : GitHub, Linear, Slack, Basecamp ; guides Apple, Android, Carbon, NN/g ; études sur lots et coupure ; forums Asana, HubSpot, Slack, Hacker News | 82 | 116 | 164 | fondation | — |
| 2 | Zoom : répétition et fenêtres (astreinte, infrastructures de notification), « devis ouvert », seuils d'autres métiers, pastille, niveaux de réglage ; forums Odoo, Dolibarr, Zoho, groupes WhatsApp (France, Maroc) | 100 | 112 | 146 | fondation | — |
| 3 | Ailleurs : stock, approbations, absence, push web ; texte, permission, toasts ; ClickUp, Planner, Workfront, Victron | 99 | 125 | 150 | 59 thèmes au registre après trois tours | — |
| 4 | Supervision (condition qui dure), fiabilité de « ouvert », routage de leads, systèmes Android / iOS ; priorité codée, son, mouvement ; Shopify, Square, Xero, WooCommerce | 109 | 116 | 147 | 5 / 7 / 5 = 17 | 22 % de 76 |
| 5 | Élagage automatique, IA, logiciels solaires et de chantier, droit à la déconnexion ; études de terrain, droite à gauche, réglages du téléphone ; tickets GitHub, études qualitatives, presse | 121 | 103 | 124 | 5 / 2 / 1 = 8 | 10 % de 84 |
| 6 | Tri des messageries, sourdines des chats, délais de service, langue, hors connexion ; clavier, annulation, e-mail et SMS ; Teams, Outlook, Calendly, QuickBooks | 116 | 109 | 134 | 3 / 7 / 0 = 10 | 11 % de 94 |
| 7 | Plateformes solaires, Maroc (SMS, WhatsApp, CNDP), « proposition consultée », stock au franchissement ; 14 écrans VUS, typographie, esthétique ; installateurs, vendeurs, presse arabe | 108 | 105 | 116 | 5 / 7 / 0 = 12 | 11 % de 106 |
| Total | | 735 | 786 | 981 | | |

À noter : la lane des voix n'apporte plus de thème neuf aux tours 6 et 7 (saturation sur cet axe, pour les voix que
l'outil peut lire). Une lane a dépassé son budget au tour 5 (49 recherches pour 40). Les nombres de pages sont ceux que les
lanes ont déclarés ; ils comprennent quelques pages ouvertes sans contenu utile.

## Non couvert

- **Notre propre usage (étape 0 de `L5.md` § 3 bis)** : aucun écran regardé, aucun rôle joué, aucun coût d'interaction
  compté. La colonne « ce que nous faisons » vient de l'inventaire tiré du code.
- **« 27 marquées lues » n'est pas un total depuis l'origine** (code lu le 01/01/2027, `notifications/sweeps.py`, purge
  quotidienne VX209) : une notification LUE de plus de 60 jours est SUPPRIMÉE, une non lue est gardée. Les 27 sont donc
  celles qui restent, au plus les 60 derniers jours si la purge tourne ; les comparer aux 12 105 sous-estime la lecture.
  De plus, ni le clic sur le push, ni « Ouvrir » dans l'aperçu de la cloche, ni le traitement de l'objet depuis sa fiche
  ne marquent lu. Mesure prête, pas encore lancée : `notifications-sonde.py` et `notifications-sonde-cloche.sh`.
- **Pourquoi 27 lectures** : pas mesuré si les gens voient sans marquer lu, ni quelle part de « devis ouvert » et de
  « visiteur concurrent suspecté » vient de robots ou de réouvertures. À lire en production avant N-01 à N-03.
- **Voix jamais atteintes** : techniciens de terrain, commerciaux sur « nouveau lead », installateurs solaires, équipes de
  moins de dix personnes, employés marocains sur un outil de travail, toute voix d'utilisateur en arabe.
- **Seuil de « trop »** : aucun chiffre pour un outil de bureau ; aucune étude sur grille contre niveaux, « tout marquer
  lu », compteur et stress, anatomie et densité d'une rangée.
- **Téléphone** : peu d'écrans vus (Gmail et réglages Slack) ; rien sur le balayage dans une boîte de notifications.
- **Beauté** : 14 écrans vus à un seul tour ; Notion, Todoist, Things, Stripe, Vercel, Shopify, Apple Mail non vus ; tailles
  réelles non mesurables sur des images d'éditeurs.
- **Maroc** : texte officiel de l'ANRT non lu ; tarif WhatsApp chiffré vu chez un revendeur seulement ; aucune loi sur la
  déconnexion trouvée (un article de presse de 2024 le dit) ; un jugement rapporté sur la valeur d'un envoi par WhatsApp
  n'a pas été vérifié.
- **Logiciels du métier** : alertes installateur d'Enphase, Huawei FusionSolar, Fronius, Growatt, Deye ; CRM solaires
  (OpenSolar, Aurora) : pages refusées ou vues en résumé.
- **Sources refusées** (jamais contournées ; liste complète dans chaque fichier de lane) : Reddit, G2, Capterra,
  TrustRadius, Quora, Google Play, Medium, Indie Hackers, communautés Jobber, Pipedrive, ServiceTitan, Atlassian, Procore,
  Zendesk, Apple, Samsung ; forums de métiers ContractorTalk, HVAC-Talk, Mike Holt, photovoltaikforum, forum-photovoltaique,
  DIY Solar ; Hsoub, alkhaleej, commentcamarche, Médias24 ; guides Material Design, SAP Fiori, Salesforce Lightning, DSFR,
  Adobe Spectrum ; PubMed.
- **Consignes trouvées dans des pages** : une page de documentation d'éditeur contenait des instructions adressées aux
  agents IA (créer un compte, installer un outil) ; elles ont été ignorées.
