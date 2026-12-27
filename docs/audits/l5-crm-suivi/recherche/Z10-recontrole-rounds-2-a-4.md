# Z10 — Recontrôle, page rouverte, de Z3, Z6, Z7 et Z8 (rounds 2 à 4)

Lu le 27/12/2026 par un contrôleur neuf, qui n'a écrit aucun de ces rapports. Aucun code modifié, aucun commit.

## Comment lire ce fichier

- **CONFIRMÉE** : la page dit bien cela. **EN PARTIE** : une part est vraie, une part est fausse, trop large ou incomplète.
  **DÉFORMÉE** : la page dit autre chose, ou le rapport en tire trop. Aucun constat n'est tombé en « INTROUVABLE » ni « NON LISIBLE ».
- **[T]** texte intégral téléchargé et relu sans résumé. **[L]** page rendue par l'outil de lecture, interrogé message par message.
  **[C]** vérifié dans le code du dépôt.
- **Écart 1, assumé** (comme Z1 et Z5) : la règle de droit d'auteur de ma session limite à UNE courte citation. Elle est gardée pour
  Z8-15, la correction la plus lourde. Ailleurs, la colonne donne la rubrique et ce que la page dit, reformulé.
- **Écart 2, une faute de ma part** : le plafond était de 70 lectures de page, j'en ai fait **79**. Les pages partaient par lots et
  j'ai compté trop tard. J'ai arrêté toute lecture dès que je l'ai vu. Recherches web : 1 sur 15.
- Un verdict porte sur ce que dit la PAGE. Aucun produit n'a été ouvert. Toutes les lectures sont du 27/12/2026 ; la date entre
  parenthèses est celle de la page, quand elle l'affiche.
- « EX-nn » renvoie aux exigences de `SYNTHESE.md` que le constat soutient.

Bases d'adresses : HS = knowledge.hubspot.com · FH = community.hubspot.com/t · GH = help.gohighlevel.com/support/solutions/articles ·
GI = ideas.gohighlevel.com · PD = support.pipedrive.com/en/article · RI = respond.io/help · KM = support.kommo.com/docs ·
WA = support.wati.io/en/articles · SF = help.sleekflow.io/en_US · CB = carbondesignsystem.com · NN = nngroup.com/articles ·
CL = help.close.com/feature-guide

---

## 1. Z3 — petites équipes, hors horaires

| N° | Ce qu'il affirme | Verdict | Ce que la page dit, et la précision | Adresse |
|---|---|---|---|---|
| Z3-1 | Accusé immédiat, plage nommée, moyen de dire l'urgence, ces demandes en tête le lendemain (EX-08) | CONFIRMÉE [T] | Rubriques « Make after-hours leads your first priority… » et « Set realistic expectations… ». La page ajoute : garder la trace de ce qui a été annoncé au client, pour que l'appelant le voie. Éditeur ; aucune mesure | everycatch.com/learn/articles/what-to-do-when-a-lead-enquires-outside-business-hours |
| Z3-2 | 12 sur 45 puis 22 sur 52 ; 35 % puis 58 % ; récits rapportés | CONFIRMÉE [T] | Chiffres exacts. Le premier cas change DEUX choses à la fois, le message du soir et le rappel prioritaire : on ne sait pas laquelle a compté. Les « 30 à 50 % » d'everycatch sont bien sans source | pipelineon.com/blog/speed-to-lead-after-hours/ (30/03/2026) |
| Z3-3 | Le message d'absence part seulement si le client écrit | CONFIRMÉE [T] | Le déclencheur est l'ouverture d'une conversation PAR le contact. La phrase sur les formulaires publicitaires reste une déduction | respond.io/ar/help/convert-leads/create-automated-welcome-and-away-messages (17/11/2026) |
| Z3-4 | Hors fenêtre, l'action attend le créneau suivant ; « ne plus jamais poser une échéance à 18 h » (EX-07) | EN PARTIE [T] | Le mécanisme est exact. Mais « Time Window » ne vise que les ENVOIS AUTOMATIQUES (e-mail, SMS, appel lancé par le logiciel), pas la tâche d'une personne. Le bon précédent pour une tâche est Apollo, voir la ligne suivante | GH/48001239875 |
| Z3-4 bis (ajout) | Précédent pour une échéance humaine | CONFIRMÉE [T] | Apollo, « Due date and adherence » : une étape à délai en jours qui tombe le week-end passe au lundi ; une tâche posée à une heure précise GARDE son heure. Aucune page lue ne déplace une tâche à cause de l'heure du soir | docs.apollo.io/reference/tasks |
| Z3-5 | Le rappel pèse moins que la file, mais à attente égale on préfère la file | CONFIRMÉE [T et L] | Résumé conforme. Banque américaine. Une plage courte améliore le service d'après une simulation des auteurs, pas d'après un essai | scholarsarchive.byu.edu/facpub/8350 |
| Z3-9 | Citation d'un élagueur contre la relance | CONFIRMÉE [T] | Page 1 sur 9. Un autre membre lui répond aussitôt l'inverse. **Le décompte « 60 messages, 32 pseudonymes, 12 pour, 8 contre » n'a pas été refait** | arbtalk.co.uk/forums/topic/96431-chasing-up-quotes/ |
| Z3-10 (HubSpot) | Arrêt sur e-mail, réunion, désinscription, rebond, automatisation ; ni appel ni WhatsApp | CONFIRMÉE [T] | Rubrique « Automatic unenrollment ». Un automatisme maison, à l'abonnement le plus cher, peut retirer un contact sur un autre critère | HS/sequences/unenroll-from-sequence |
| Z3-10 (GoHighLevel) | L'arrêt vaut pour les réponses aux envois du flux | CONFIRMÉE [T] | La page nomme SMS, e-mail et appel, pas WhatsApp. Un appel passé à la main ne compte pas (dernière question de la FAQ). Un répondeur peut être pris pour une réponse | GH/155000006910 |
| Z3-11 (WhatsApp) | Réponse non comptée en 01/2024, livrée en 03/2024, défaut proche en 10/2025 | CONFIRMÉE [T] | 19 votes, état « complete », puis plainte d'octobre 2025 sur deux WhatsApp de suite | GI/automations/p/contact-reply-for-whatsapp-workflow |
| Z3-11 (reprise par un humain) | 03/2026, 21 votes, 1 auteur | CONFIRMÉE [T] | Une réponse signale une application gratuite qui ajoute ce déclencheur : le manque est comblable là-bas | highlevel.canny.io/automations/p/workflow-trigger-for-manual-outbound-messages-user-sent-message |
| Z3-12 | L'attente sans date bloque la fiche (2 auteurs) | EN PARTIE [T] | L'idée a 1 vote. Le second auteur se présente comme quelqu'un qui répare ces flux : une seule plainte réelle. L'exigence « toute attente porte une date » tient par nos 25 fiches, pas par cette source | GI/automations/p/leads-getting-stuck-in-automations |
| Z3-13 (HubSpot) | Android propose de consigner un appel passé hors application ; entrant seulement si le contact existe | EN PARTIE [T] | La même limite vaut pour les appels SORTANTS : seulement avec un contact déjà en base. Il faut donner accès au journal d'appels et aux appels du téléphone | HS/calling/manage-caller-id-manual-contact-syncs-and-call-logs-in-the-hubspot-mobile-app |

**Compte Z3 : 10 CONFIRMÉE · 3 EN PARTIE.** (13 lignes, dont un ajout.)

---

## 2. Z6 — WhatsApp, « Annuler », états

| N° | Ce qu'il affirme | Verdict | Ce que la page dit, et la précision | Adresse |
|---|---|---|---|---|
| Z6-1 | « Il nous attend » est calculé ; « nous l'attendons » est posé à la main ou par une règle | CONFIRMÉE [T] | Wati, « Pending » : posé à la main. Chez Kommo, « Waiting for client » est une vue que l'équipe se fabrique, pas une vue livrée | WA/11463004 ; KM/manage-client-messages-in-kommo.md |
| Z6-2 | « Répondu » ne veut pas dire la même chose partout | CONFIRMÉE [T] | SleekFlow, « Unreplied conversations ». Deux précisions : une réaction emoji du client REMET la conversation dans « Unreplied », sans la rouvrir ; et le compteur « non lu », lui, ne tient pas les envois automatiques pour une réponse | SF/inbox/managing-conversations-in-inbox |
| Z6-3 (respond.io) | Délai de 7 jours, maximum et défaut ; branche facultative | CONFIRMÉE [T] | « Add Timeout Branch ». Sans la branche, le flux s'arrête à l'échéance | RI/workflows/step-ask-a-question |
| Z6-3 (SleekFlow) | 5 minutes ; la branche sans réponse se termine sans rien | EN PARTIE [T] | La page se contredit : l'introduction annonce un message de clôture si le client se tait, le détail dit que la branche s'arrête. C'est une relance de discussion en direct, pas de devis | SF/configure-follow-up-with-inactive-customers-flow-template |
| Z6-3 (Wati) | Relance avant la fin des 24 h, pas si « Solved » | CONFIRMÉE [T] | Fonction « legacy », l'éditeur renvoie vers ses règles | WA/11463189 |
| Z6-4 | Kommo annule un message programmé si le client répond | CONFIRMÉE [T] | Seulement si la réponse arrive **dans le même canal** ; offre Advanced, sur ordinateur | KM/chat-inbox-overview |
| Z6-5 | Report levé à la réponse, ou gardé, au choix (EX-18) | CONFIRMÉE [T] | Help Scout : « If no reply » est le défaut. Missive : une case à cocher. Les deux lisent la réponse du client ; chez nous il faut que quelqu'un la note | docs.helpscout.com/article/1572-snooze (05/12/2026) ; missiveapp.com/docs/core-features/conversations/snoozing |
| Z6-6 | Kommo demande un résultat pour terminer une tâche | CONFIRMÉE [T] | L'exemple porte un texte de résultat ; l'écran n'a pas été vu | developers.kommo.com/reference/edit-task |
| Z6-7 | La fin du report est écrite sous le nom | CONFIRMÉE [T] | « Snooze reminder subtext » ; l'heure exacte au survol. Le nombre de gestes reste déduit | RI/inbox/managing-contacts-in-inbox |
| Z6-9 | Todoist : une récurrente terminée ne se décoche plus une fois le message parti | CONFIRMÉE [T] | « Uncomplete a task with a recurring date ». Une tâche simple, elle, se retrouve et se recoche | todoist.com/help/todoist/features/introduction-to-tasks-080OAXric |
| Z6, Q2 (Gmail) | 5, 10, 20 ou 30 s, en bas à gauche | CONFIRMÉE [T] | « Send cancellation period » | support.google.com/mail/answer/2819488 |
| Z6-10 (Carbon) | Avec une action, le message reste jusqu'à fermeture (EX-39) | CONFIRMÉE [T] | « Actionable, Dismissal ». **Mais ce type de message prend le focus du clavier**, et la page prévoit surtout un bouton qui mène ailleurs, pas un « Annuler » | CB/components/notification/usage/ |
| Z6-10 (Angular) | Pas de durée si le message porte une action | CONFIRMÉE [T] | Rubrique « Accessibility » : la raison donnée est le lecteur d'écran. Elle demande aussi un AUTRE chemin vers la même action et **ne déplace pas le focus**. L'exemple de code de la même page met pourtant 3 secondes avec « Undo » | github.com/angular/components, snack-bar.md |
| Z6-10 (WCAG) | La règle de délai vaut si le message est le seul moyen | CONFIRMÉE [T] | L'exemple porte sur l'annonce d'un e-mail, pas sur « Annuler », mais la phrase vise aussi « la même fonction » | w3.org/WAI/WCAG22/Understanding/timing-adjustable.html |
| Z6-11 | En série, un message remplace le précédent | CONFIRMÉE [T] | Android : même le message sans limite part quand un autre arrive. Angular dit pareil : un seul à la fois | github.com/material-components/material-components-android, Snackbar.md |
| Z6, Q2 (NN/g) | Critique le message qui part vite ; « Annuler » visible | CONFIRMÉE [T] | **Oubli important** : la page recommande plusieurs annulations successives quand la personne enchaîne vite les gestes, car défaire le dernier ne suffit souvent pas. C'est notre cas | NN/user-control-and-freedom/ |
| Z6, Q3 (vides) | Réussite, filtre sans résultat, erreur : trois états | CONFIRMÉE [T] | Carbon « User action empty states » ; Shopify : un vide et un filtre sans résultat demandent des mots différents | CB/patterns/empty-states-pattern/ ; shopify.dev, « empty state » |
| Z6-13 | Ne jamais dire « rien » pendant le chargement | CONFIRMÉE [T] | La page montre le cas exact : « aucun élément », puis la liste arrive. « Ni après un échec » reste une déduction | NN/empty-state-interface-design/ |
| Z6-12 | L'échec appartient à la ligne : la garder, garder la saisie, « Réessayer » (EX-40) | EN PARTIE [T] | Vrai : message près de la cause et saisie conservée (NN/g) ; données et erreur ensemble (SWR). Mais chez TanStack, l'élément raté **disparaît par défaut** ; le garder avec « Retry » est un choix à coder. Carbon ne parle pas de « Réessayer ». Bonne idée, assemblée par nous | NN/error-message-guidelines/ ; tanstack.com …/optimistic-updates ; swr.vercel.app/docs/error-handling ; CB/components/inline-loading/usage/ |
| Z6-14 (chiffres) | 88 %, 47 %, 55 % ; 23 à 29 répondants par vague ; 5 % et 19 % de Biemer | CONFIRMÉE [T, PDF] | Tous les chiffres y sont, y compris le « dossier gardé vivant », rapporté d'une autre étude | ojs.ub.uni-konstanz.de/srm/article/view/6794/6525 (2017) |
| Z6-14 (conclusion) | « Une personne ne note pas spontanément l'essai qui n'a rien donné » | **DÉFORMÉE [T, PDF]** | La question portait sur un cas précis : passer devant un logement, juger que personne n'est là et **ne pas frapper**. Aucun essai n'a eu lieu. Ce n'est pas un appel composé qui sonne dans le vide. Il s'agit de plus d'une intention déclarée, pas d'une mesure | même PDF, §5.2 et §6 |
| Z6, Q4 (réponse imposée) | Plus de résistance, d'abandon, réponses libres plus courtes | CONFIRMÉE [T] | Résumé seul ; vaut pour des internautes libres de partir | bib.bund.de (2022) |
| Z6-15 | Trois tons ; l'erreur « jamais négatif ni joueur » | EN PARTIE [T] | Atlassian : célébration pour « tout est fait », neutre pour l'absence de résultat, exact. Mais la page **admet une image à ton humoristique** ; « pas de ton joueur sur une erreur » vient de Primer (Z5, R7-26), pas d'elle | atlassian.design/components/empty-state/usage |
| Z6-16 | Close : message de félicitation quand il ne reste rien | CONFIRMÉE [T] | Texte de remplacement de la dernière image ; l'image n'a pas été vue. Même constat que Z1 (R1-30) | CL/tasks |
| Z6-17 | En bas chez Gmail et Todoist, en haut à droite chez Carbon | CONFIRMÉE [T] | — | pages ci-dessus |
| Z6-18 | État d'une ligne : petit indicateur et libellé qui change | CONFIRMÉE [T] | Quatre états ; « réussi » tient 1,5 s. **Carbon déconseille d'en lancer plusieurs à la fois** : à prévoir pour une personne qui clique vite | CB/components/inline-loading/usage/ |

**Compte Z6 : 22 CONFIRMÉE · 3 EN PARTIE · 1 DÉFORMÉE.** (26 lignes.)

---

## 3. Z7 — le script d'appel

| N° | Ce qu'il affirme | Verdict | Ce que la page dit, et la précision | Adresse |
|---|---|---|---|---|
| Z7-1 | L'usage de notre script n'est pas mesuré ; « 23 » compte autre chose (EX-30) | CONFIRMÉE [C] | `appel_compose` (ligne 1230) compte le clic qui lance l'appel. Les autres compteurs sont « fait », WhatsApp et « reporter » (lignes 1087, 1221, 1413) ; aucun ne porte sur l'ouverture du panneau. **À ajouter** : HubSpot, lui, compte les ouvertures et les usages de chaque script par personne (« Analyze », « User Data ») | backend/django_core/apps/crm/cadence_views.py ; HS/playbooks/use-playbooks |
| Z7-2 | Le script est à côté de la fiche ou dans le volet d'appel | CONFIRMÉE [T] | HubSpot : volet droit. Aircall : volet « Live Assist ». JustCall : onglet « Script/Checklist » du volet d'aide | HS/playbooks/use-playbooks (30/09/2026) ; support.aircall.io …/26501169012253 ; help.justcall.io …/5302895 |
| Z7-3 | GoHighLevel met le script sur le téléphone pendant l'appel | CONFIRMÉE [T] | Icône « Script » sur l'écran d'appel de son application | GI/changelog/prepped-for-every-call-scripts-at-your-fingertips |
| Z7-4 | Trois formes ; aucune branche documentée | EN PARTIE [T] | Les trois formes sont exactes. Mais Aircall dit que son IA **adapte le guide en direct** au fil de la conversation : ce n'est pas un script à branches, ce n'est pas non plus une liste fixe | support.aircall.io …/26501169012253, « Agent controls » |
| Z7-5 | Close : issues, champs et modèle de note, sans texte à lire | CONFIRMÉE [T] | — | CL/playbooks/using-playbooks-on-calls |
| Z7-6 | HubSpot : brouillon gardé, fiche mise à jour à l'enregistrement (EX-49) | CONFIRMÉE [T] | Les deux y sont. En plus : on peut rattacher le script à un appel noté depuis moins de six heures, pour ne pas créer de doublon | HS/playbooks/use-playbooks |
| Z7-6 (noCRM) | Cases à cocher ; « enregistré seul » et « en un clic » | CONFIRMÉE [T] | Page de vente. Les réponses partent à la FIN de l'appel. L'ancienne adresse redirige vers un générateur de scripts gratuit | nocrm.io/en/solutions/free-sales-script-generator |
| Z7-7 | L'issue se note au même endroit que le script (EX-48) | CONFIRMÉE [T] | HubSpot : issue, type d'appel et tâche de suite dans le script. Close : l'issue dépend du guide choisi | mêmes pages |
| Z7-8 | Outreach : le texte du répondeur est dans la tâche | CONFIRMÉE [T] | Champ « Task Note », affiché à l'exécution ; dépôt automatique en option | support.outreach.io …/159000426251 |
| Z7-10 | Une trame, pas un texte à réciter | CONFIRMÉE [T] | OpenClassrooms : s'en inspirer, ne pas réciter, l'avoir sous les yeux et facile à lire. Les deux articles d'éditeurs n'ont pas été rouverts | openclassrooms.com …/6633876 |
| Z7-12 | 11 à 14 questions, 519 000 appels, corrélation | CONFIRMÉE [T] | Réunions en visioconférence, pas un premier appel | gong.io/blog/deal-closing-discovery-call |
| Z7-13 | Une question à la fois d'abord ; grouper pour des agents rapides (EX-50) | CONFIRMÉE [T] | « Asking multiple questions on a page » : c'est l'essai avec les utilisateurs qui le dit, pour des agents qui répètent et changent vite de tâche | design-system.service.gov.uk/patterns/question-pages/ |
| Z7-15, ligne 1 | **6 auteurs : lu, cela s'entend** ; « thème établi » | EN PARTIE [T et L] | **Recompté : 3 auteurs le disent clairement** (1 sur Warrior Forum, 2 sur BiggerPockets). Les 3 autres sont voisins : l'un trouve les scripts longs et ennuyeux, l'un conseille seulement de ne pas sonner robot, l'un parle d'usure par RÉPÉTITION. Le seuil de trois est tout juste atteint. Deux autres auteurs soutiennent qu'un script bien travaillé ne s'entend pas | warriorforum.com …/410648 et …/954121 ; biggerpockets.com …/111139 et …/1161161 |
| Z7-15, ligne 2 | 5 auteurs : utile comme trame | CONFIRMÉE [T et L] | Au moins cinq auteurs retrouvés | mêmes fils |
| Z7-15, ligne 3 | 3 auteurs : le mot à mot donne des résultats réguliers | CONFIRMÉE [T] | Trois retrouvés ; un quatrième défend la prévisibilité en nombre | warriorforum.com, les deux fils |
| Z7-15, ligne 4 | 2 auteurs : indispensable au débutant ; « anecdote » | EN PARTIE [T] | **Sous-compté : 4 auteurs** dans le premier fil, dont l'opposante la plus vive aux scripts, qui les admet pour former quelqu'un. Le thème passe au-dessus du seuil | warriorforum.com …/410648 |
| Z7-15, ligne 5 | 2 auteurs : il s'use | CONFIRMÉE [L] | Les deux seuls messages du fil de 12/2023 | biggerpockets.com …/1161161 |
| Z7-15, ligne 6 | 2 auteurs : les feuilles gênent pendant l'appel | EN PARTIE [T] | Un seul le dit ; l'autre critique la dépendance à une feuille punaisée, pas la gêne de la manipuler | warriorforum.com |
| Z7-21 | Dire la raison : 2,1 fois, 90 380 appels | CONFIRMÉE [T] | Appels à froid. La même page place deux autres ouvertures plus haut (3,4 fois ; 10 % contre 1,5 %) | gong.io/blog/cold-call-opening-lines |
| Étude 2013 sur les scripts de service | Sans effet sur un service standard ; le très scripté est le moins bien noté en sur mesure | CONFIRMÉE [T, résumé] | Expérience en vidéo ; qualité perçue, pas une vente | api.openalex.org, doi 10.1111/j.1937-5956.2012.01382.x |

**Compte Z7 : 16 CONFIRMÉE · 4 EN PARTIE.** (20 lignes.)

---

## 4. Z8 — passage d'étape et contrôle

| N° | Ce qu'il affirme | Verdict | Ce que la page dit, et la précision | Adresse |
|---|---|---|---|---|
| Z8-1 | HubSpot avance seul, sur une preuve de contact (EX-19) | CONFIRMÉE [T] | Deux passages, présents d'office et **non modifiables**, dans le pipeline par défaut seulement. L'envoi d'un message suffit pour « Attempting » : la preuve est un geste du vendeur, puis une réponse du client. L'absence de mise en perdu automatique tient sur les pages rouvertes (HubSpot, Pipedrive, Close, Attio) | HS/object-settings/set-up-lead-pipeline-automation (24/11/2026) |
| Z8-2 | Un recul à la main désarme l'automatisme (EX-22) | CONFIRMÉE [T] | Vrai pour un retour à une étape PRÉCÉDENTE. Rien n'est dit d'un saut en avant fait à la main | même page, « Please note » |
| Z8-3 | GoHighLevel : jamais en arrière par défaut | CONFIRMÉE [T] | Interrupteur pour l'autoriser | GH/155000004753 |
| Z8-4 (HubSpot) | Les règles ne s'appliquent PAS aux workflows ni à l'API | EN PARTIE [T] | La page se contredit : elle dit d'abord que les règles valent aussi par intégration et API quand un utilisateur est identifié, puis range l'API et les workflows parmi les contournements. Sauter vers « perdu » reste permis | HS/object-settings/set-up-pipeline-rules (24/11/2026) |
| Z8-4 (Pipedrive) | Champs exigés contournés par automatisations, import, masse, API (EX-20) | CONFIRMÉE [T] | La note de la page le dit en toutes lettres | PD/required-fields |
| Z8-5 (Close) | « À regarder » signalé, « perdu en un clic » proposé, refusable | CONFIRMÉE [T] | **Oubli utile** : ces affaires arrivent aussi en rappel quotidien dans la boîte du vendeur, donc dans sa file | CL/opportunities.md |
| Z8-5 et Z8-13 (Attio) | Durée dans l'étape, cible, compteur rouge | CONFIRMÉE [T] | Compteur dans le coin de la carte ; option à activer étape par étape | attio.com/help …/create-and-manage-kanban-views |
| Z8-7 (Pipedrive) | Un motif est demandé au moment de la perte | CONFIRMÉE [T] | Texte libre par défaut ; rien ne dit qu'il est obligatoire | PD/lost-reasons |
| Z8-7 et A3 (Zoho) | Bouton de passage, champs obligatoires par défaut, « Deal Lost » commun, passage automatique après un délai | CONFIRMÉE [L] | L'exemple du passage automatique AVANCE l'affaire ; il ne la clôt pas | help.zoho.com …/process-management/blueprint/articles/design-a-blueprint |
| Z8-8 | Aucune page ne montre un message ni un « Annuler » après un passage automatique | CONFIRMÉE [T] | Vrai sur HubSpot, Pipedrive (automatisations) et GoHighLevel, rouvertes. C'est une absence dans des aides, pas une preuve sur l'écran | trois pages ci-dessus ; PD/workflow-automation |
| Z8-10 | Le champ manquant bloque le changement d'étape | CONFIRMÉE [T] | — | PD/required-fields |
| Z8-14 (Attio) | Confettis réglables par étape | CONFIRMÉE [T] | La partie Salesforce n'a pas été rouverte | attio.com |
| **18 auteurs HubSpot** | 18 auteurs distincts sur 20 messages, 06/2018 à 11/2022, sans réponse officielle | CONFIRMÉE [L] | Recompté : 18. **Le fil a une seconde page** : 7 messages, 6 auteurs nouveaux, jusqu'au 06/12/2024. Total **24 auteurs sur 27 messages**, toujours « Idea Submitted ». Une dizaine décrit le défaut, les autres soutiennent la demande | FH/past-due-activities-still-count-as-next-activity-date/9127 |
| Z8-15 | Chez HubSpot, le retard vide la « prochaine activité » ; Pipedrive sépare les deux | EN PARTIE [T et L] | **Ce n'est plus vrai partout.** Pour les prospects, l'aide actuelle (17/08/2026) écrit : « This means a past due incomplete task can set the value. » Pour les contacts (21/09/2026), l'aide parle de la prochaine activité à venir, sans rien dire du retard. Chez Pipedrive, retards et affaires sans suite après un contact sont deux cartes du MÊME onglet « Overlooked » | HS/properties/hubspots-default-lead-properties ; …/hubspots-default-contact-properties ; PD/pulse-feed |
| Z8-16 | Vues toutes faites « sans activité » (EX-52) | EN PARTIE [T] | HubSpot « No Activity Scheduled » : exact, mais dans l'ancien espace, remplacé par défaut depuis le 27/04/2026. Pipedrive « Deals without activities » ne montre que les affaires **nouvelles** ; celles qui ont perdu leur suite sont dans « Deals without follow-up activity » | HS/prospecting/create-and-manage-deals-in-the-sales-workspace ; PD/pulse-feed |
| 19 auteurs, rapport des retards | 19 auteurs sur la première page, « Delivered » | CONFIRMÉE [L] | Recompté : 19, dont un de l'éditeur. Il existe une page suivante, non lue | FH/overdue-tasks-adding-filter-by-due-date/13919 |
| GoHighLevel, « prochaine action / en retard » | 26 votes, 11/2024 | CONFIRMÉE [T] | Votes et date exacts. Auteurs non recomptés. L'idée décrit bien notre besoin : ne revoir l'affaire qu'à son échéance | GI/opportunities/p/next-action-date-overdue-in-opportunities |
| Ravid et coll. | Stress 0,19 (21 études, 3 467) ; transparence 0,24 ; contrôle laissé 0,26 ; sans but, pas de gain | CONFIRMÉE [T, PDF] | Le 0,24 porte sur les attitudes en général, le 0,26 sur la justice perçue (7 études). La page ajoute : plus le suivi est intrusif, plus les attitudes baissent | microsoft.com …/NFW-Ravid-et-al.pdf |

**Compte Z8 : 15 CONFIRMÉE · 3 EN PARTIE.** (18 lignes.)

---

## 5. Comptes

| Verdict | Z3 | Z6 | Z7 | Z8 | Total |
|---|---|---|---|---|---|
| CONFIRMÉE | 10 | 22 | 16 | 15 | **63** |
| EN PARTIE | 3 | 3 | 4 | 3 | **13** |
| DÉFORMÉE | 0 | 1 | 0 | 0 | **1** |
| INTROUVABLE | 0 | 0 | 0 | 0 | **0** |
| NON LISIBLE | 0 | 0 | 0 | 0 | **0** |
| Total | 13 | 26 | 20 | 18 | **77** |

Les quatre rapports ont lu juste dans l'ensemble. Leurs erreurs vont dans le même sens que celles vues par Z1 et Z5 : un cas étroit
(un envoi automatique, un logement où l'on ne frappe pas, une plainte de 2018) écrit comme une règle générale ou actuelle.

## 6. À retirer

1. **Z6-14 comme preuve.** L'étude ne dit rien d'un appel passé et resté sans réponse. « Pas de réponse en un geste » tient par nos
   chiffres de production et nos gestes comptés, pas par les 88 %.
2. **« Chez HubSpot, une tâche en retard disparaît » au présent** (Z8-15). À dater : plainte de 2018 à 2024 ; l'éditeur a depuis
   écrit l'inverse pour les prospects.
3. **Z3-4 comme modèle d'une échéance humaine.** GoHighLevel retarde des envois de machine.
4. **« Aucun ton joueur sur une erreur » attribué à Atlassian** (Z6-15) : la source est Primer.
5. **Z7-15, ligne 6** (papiers) : un seul auteur.
6. **Z3-12 comme voix d'utilisateurs** : une seule plainte réelle.

## 7. À réécrire (version juste)

1. **Heure des étapes (Z3-4, EX-07).** « Une étape calculée par nos délais tombe toujours dans les heures travaillées. Une heure
   convenue avec le client est gardée telle quelle, même à 18 h 30. » Précédent : Apollo pour le week-end et l'heure gardée ; la
   part « soir » est notre décision, tirée de nos 342 échéances à 18 h.
2. **« Annuler » (Z6-10, Z6-11, EX-39).** « Le bandeau reste jusqu'à ce qu'on le ferme ou qu'un autre geste arrive. Il est annoncé aux
   lecteurs d'écran sans prendre le focus. Une liste "Fait aujourd'hui" défait chaque geste, pas seulement le dernier. » Trois
   sources s'accordent sur le second chemin (Angular, WCAG, Carbon) et NN/g demande plusieurs annulations de suite.
3. **Échec d'enregistrement (Z6-12, EX-40).** « La ligne reste, avec réponse, note et date, et "Réessayer". » À présenter comme NOTRE
   choix, appuyé sur deux principes (message près de la cause, saisie gardée). Prévoir plusieurs lignes en attente à la fois : le
   composant de Carbon n'est pas fait pour cela.
4. **« Pas de réponse » (Z6-14).** « Une étude voisine montre que des enquêteurs déclarent ne pas noter un passage où ils n'ont pas
   frappé. Elle ne dit rien des appels composés. »
5. **Prochaine action et retard (Z8-15).** « Vingt-quatre auteurs, de 2018 à 2024, se plaignent qu'une tâche en retard vide la
   prochaine activité ; pour les prospects, HubSpot garde aujourd'hui la tâche en retard. Donc : le retard RESTE la prochaine action,
   et "sans suite" est compté à part. » L'exigence en sort renforcée.
6. **Vues « sans activité » (Z8-16).** Chez Pipedrive, « en retard » et « sans suite après un contact » sont deux cartes d'un même
   onglet, et les nouvelles sans tâche sont ailleurs. Des comptes séparés, oui ; des écrans séparés, non.
7. **Règles contournées par la machine (Z8-4).** S'appuyer sur Pipedrive seul ; HubSpot se contredit.
8. **Voix sur les scripts (Z7-15).** « Lu, cela s'entend » : 3 auteurs clairs et 3 voisins. « Utile au débutant » : 4 auteurs. Le
   panneau complet pour une nouvelle recrue est donc aussi fondé que la forme courte pour l'habituée.
9. **Forme du script (Z7-4).** « Aucun script à branches écrit d'avance ; un éditeur adapte le guide par IA. »
10. **Journal d'appels Android (Z3-13).** Limité aux contacts déjà en base, pour les sortants aussi.
11. **Kommo (Z6-4).** Annulation seulement si la réponse arrive dans le même canal.
12. **Passage d'étape HubSpot (Z8-1).** Ajouter « présent d'office, non modifiable, pipeline par défaut seulement ».

## 8. Contradictions entre rapports

1. **Z8-1 contre Z1 (R1-22).** Z1 écrit que l'avance d'étape de HubSpot est une automatisation à activer. La page dit que les deux
   passages « tentative » et « joint » sont là d'office et non modifiables ; d'autres automatismes de la même page, eux, s'activent.
   Z8 a raison sur ces deux-là.
2. **Z3-4 contre Z1 (R1-20).** Z1 avait déjà le bon précédent (Apollo) et sa limite : une tâche datée à l'heure garde son heure. Z3
   ne le reprend pas et écrit « ne plus jamais ».
3. **Z6-10 contre Z5 (R6-10).** L'auteur cité par Z5 déconseille en général un « Annuler » dans un message éphémère. Carbon et
   Angular l'admettent s'il ne s'efface pas seul. Gmail et Todoist l'effacent en quelques secondes. Point commun à tous les
   conseils : le même geste doit exister ailleurs.
4. **Carbon contre Angular, sur le focus** (vu par aucun des rapports). Carbon donne le focus au message porteur d'une action,
   Angular le lui refuse pour ne pas couper le travail. Avec l'enchaînement au clavier voulu par R6-13, il faut suivre Angular.
5. **Z6-14 contre Z7 et nos chiffres.** Z6 suppose que l'essai vain ne se note pas ; la production compte 675 « non joints »
   notés (`SYNTHESE.md`, EX-34). Le problème chez nous est le coût du geste, pas son absence prouvée.
6. **Z8-5 contre Z8-22.** Z8 veut un contrôle qui se replie à zéro ; Close, qu'il cite, pousse aussi chaque affaire immobile dans la
   file du vendeur. À trancher : signaler seulement au contrôle, ou aussi dans la file.
7. **Z7-10 contre Z7-15.** Pour « trame plutôt que récitation », les conseils sont nets, les voix le sont moins (3 contre, 3 pour le mot
   à mot, 4 pour le débutant).

## 9. Ce qui n'a pas été contrôlé

- **Z3** : décompte des 60 messages Arbtalk (pages 2 à 6), Z3-6 (prise de rendez-vous), Z3-7, Z3-8, Z3-14 à Z3-16, la partie Zoho de
  Z3-13, les guides français (Effy, RescuePro, Petite Entreprise), Obat, le fil HubSpot 160674.
- **Z6** : Linear, Apple, Z6-8 (déjà vu par Z1, R5-3), les seuils de chargement (déjà vus par Z5, R6-21), la revue JAMIA, la durée
  de l'attente chez Superhuman.
- **Z7** : Z7-14 (27 % à 87 % : la page a déjà refusé la relecture à Z7), les articles Aircall et Close sur la forme, Aircall sur
  mobile, Salesloft, les points à dire d'Outreach, Z7-16 à Z7-20 (absences, extraits ou déductions).
- **Z8** : le fil sur les reports « pour paraître à jour » (Z8-17, 1 auteur), les deux fils Zoho (Z8-11), Salesforce Path, le forum
  généraliste, Google SRE, la fiche NC State (Z8-18), le fil 142926 ; Z8-6 déjà confirmé par Z1 (R1-19).
- Les gestes comptés d'après une aide (Z6, tableau Q1) restent des déductions : aucun écran n'a été vu.
- La seconde page du fil 13919 et l'état réel de HubSpot dans un compte.

**Refus** : aucun site n'a refusé la lecture. Une première adresse Zoho a rendu une page vide ; elle redirigeait vers l'adresse
actuelle, lue ensuite.

**Texte adressé aux robots, non suivi** : les documentations d'Apollo et de Close portent une ligne destinée aux agents IA
(index `llms.txt`, ajouter `.md`). C'est un mode d'emploi, sans demande d'action ; je ne l'ai pas utilisé. Les pages Close en `.md`
étaient citées ainsi par les rapports.

## 10. Thèmes nouveaux rencontrés en chemin : 4

Vérifié par recherche de mots dans R1 à R7 et Z1 à Z8.

1. **Le bandeau « Annuler » ne doit pas voler le focus** (Angular contre Carbon). Facilité.
2. **Rattacher le script à un appel déjà noté**, dans les six heures, pour ne pas créer de doublon (HubSpot). Utile quand l'appel
   part du téléphone et que le script s'ouvre après. Fonctionnalités.
3. **Mesurer les ouvertures du script par personne** : HubSpot le livre ; un précédent pour EX-30. Fonctionnalités.
4. **Montrer à l'appelant ce qui a été annoncé au client** et quand (everycatch) : si l'accusé du samedi dit « lundi entre 9 h et 10 h »,
   la ligne du lundi doit le rappeler. Fonctionnalités.

Aucun thème nouveau sur la beauté.
