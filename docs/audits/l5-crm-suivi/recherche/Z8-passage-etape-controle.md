# Z8 — Passage d'étape déclenché par le suivi, et contrôle du suivi pour une très petite équipe (round 4)

Lane web du 27/12/2026 (date du poste). Fichier écrit au fil de l'eau. Les pages sont lues par l'outil de lecture du poste,
qui répond à une question sur la page et cite des phrases : « page lue » veut dire cela. « Extrait seulement » = vu dans un
moteur de recherche, ne fonde rien.

## Ce qui a été lu

Toutes lues le 27/12/2026 (date du poste). Les adresses sont aussi citées à l'endroit où elles servent.

| Adresse | Sert à établir |
|---|---|
| knowledge.hubspot.com/object-settings/set-up-lead-pipeline-automation · /set-up-pipeline-rules | étapes automatiques, retour manuel, règles contournées |
| knowledge.hubspot.com/prospecting/create-and-manage-deals-in-the-sales-workspace | vues « sans activité » |
| support.pipedrive.com/en/article/ required-fields · the-rotting-feature · lost-reasons · workflow-automation · pipeline-view · pulse-feed | champs exigés, pourrissement, motif, oublis |
| help.zoho.com : Design Blueprint, FAQ Blueprint (introduction seule), deux fils de la communauté (message d'ouverture seul) | passages, retour en arrière |
| trailhead.salesforce.com (module Path et Kanban) | Path |
| help.close.com/feature-guide/opportunities.md | affaires « à regarder » |
| attio.com/help/reference/managing-your-data/views/create-and-manage-kanban-views | durée dans l'étape |
| help.gohighlevel.com (action « Update Opportunity ») · ideas.gohighlevel.com (une idée) | pas de recul ; demande de « prochaine action » |
| community.hubspot.com/t/ : 64487, 142926, 9127, 19765, 13919 | voix d'utilisateurs |
| tigerdroppings.com (un fil) | voix sur le flicage |
| sre.google/sre-book/monitoring-distributed-systems/ | alerte actionnable |
| erm.ncsu.edu (résumé d'un article HBR) | métriques qui remplacent le but |
| microsoft.com/…/NFW-Ravid-et-al.pdf | surveillance électronique |

**Non lus** : support.opensolar.com (403) · community.hubspot.com/t5/…/1260318 (403, non retentée) · doaj.org (403) ·
apa.org (page revenue vide) · scidok.sulb.uni-saarland.de (connexion coupée) · gwern.net, perceptualedge.com,
axiomworkspace.com, futuremanlabs.com (nom de domaine introuvable depuis l'outil). Aucun contournement.

**Texte adressé aux robots** : un résultat de recherche de help.close.com portait la mention « For clean Markdown of any
page, append .md to the page URL. ». C'est un mode d'emploi pour lecteurs automatiques, pas une page lue ; signalé. La page
Close lue l'a été à son adresse en `.md`, forme déjà utilisée par R1.

**Budgets** : 25 recherches web sur 25 ; 37 lectures tentées sur 60, dont 28 avec un contenu exploitable.

## Sujet A — produits pas à pas (le passage d'étape)

Lecture du 27/12/2026. « Date » = date affichée par la page, quand il y en a une.

### A1. HubSpot (lu à fond)
1. **Prospect (« lead »)** : l'étape avance seule. Un appel, un e-mail ou un WhatsApp consigné mène à « Attempting » ; une
   réponse, un rendez-vous terminé ou un appel noté « Connected » mène à « Connected ». Aucune confirmation décrite.
2. **Retour à la main** : possible, et l'automatisme ne repasse plus : « it won't automatically be updated in the future ».
3. **Affaire (« deal »)** : des règles peuvent interdire de reculer ou de sauter une étape. Elles ne s'appliquent PAS aux
   workflows ni à l'API : la page les liste comme moyens de contourner. Les super-administrateurs passent aussi.
4. **Édition en masse** : interdite sur l'étape quand des règles sont actives.
   Sources : [automatisation des étapes de prospect](https://knowledge.hubspot.com/object-settings/set-up-lead-pipeline-automation)
   (24/11/2026, page lue) ; [règles de pipeline](https://knowledge.hubspot.com/object-settings/set-up-pipeline-rules)
   (24/11/2026, page lue).

### A2. Pipedrive (lu à fond)
1. **Champs exigés** : « users won't be able to move a deal to a new pipeline stage » tant que le champ manque. Réservé aux
   offres Premium et plus. Ne bloque PAS les automatisations, l'import, la modification en masse ni l'API.
   [Champs exigés](https://support.pipedrive.com/en/article/required-fields) (sans date, page lue).
2. **Perte** : marquer perdu ouvre une demande de motif (« You'll see a prompt asking for a reason. ») ; liste fixe ou texte
   libre ; la page ne dit pas que le motif est obligatoire. [Motifs de perte](https://support.pipedrive.com/en/article/lost-reasons)
   (sans date ; captures nommées 2022, page lue).
3. **Affaire qui pourrit** : la tuile devient rouge après N jours sans mise à jour, N réglé par étape. Une note, un e-mail
   reçu, une activité faite remettent le compteur à zéro. La page ne décrit aucune sortie automatique en perdu.
   [Rotting](https://support.pipedrive.com/en/article/the-rotting-feature) (sans date, page lue).
4. **Historique** : la fiche a un journal des changements (étape, valeur…) ; l'historique des automatisations n'est gardé que
   15 jours (**extrait seulement**, deux pages du support). La page automatisations lue ne parle ni de prévenir l'utilisateur
   ni d'annuler une action. [Automatisations](https://support.pipedrive.com/en/article/workflow-automation) (page lue).

### A3. Zoho CRM Blueprint (lu à fond)
1. Chaque passage permis est un **bouton sur la fiche**, qui ouvre une fenêtre avec les champs à remplir (obligatoires par
   défaut). Des critères décident quand le bouton apparaît ; des personnes désignées peuvent seules l'exécuter.
2. **Passage commun** : utilisable depuis tous les états ; l'exemple de l'éditeur est « Deal Lost ».
3. **Passage automatique** : si le passage attendu n'est pas fait dans un délai, le système déplace la fiche seul.
4. Le champ d'étape ne se change que par le Blueprint, l'API, un workflow ou une fonction : pas à la main.
   [Concevoir un Blueprint](https://help.zoho.com/portal/en/kb/crm/automate-business-processes/blueprint/articles/design-a-blueprint)
   (sans date, page lue).
5. **Retour en arrière** : deux messages d'utilisateurs lus (deux auteurs, deux fils) : l'un veut annuler un passage fait trop
   vite ([fil](https://help.zoho.com/portal/en/community/topic/can-i-undo-blueprint-transitions)) ; l'autre se plaint que les
   boucles sont refusées alors qu'il faut souvent revenir ([fil](https://help.zoho.com/portal/en/community/topic/blueprint-must-allow-loops)).
   Dates non affichées, réponses non affichées. **Anecdote** (moins de 3 auteurs).

### A4. Salesforce Path (survol)
Le vendeur clique une étape et confirme, ou « Mark Status as Complete » ; il peut revenir en arrière de la même façon. Au
plus cinq champs mis en avant par étape et 1 000 signes de conseil. Une animation de fête est réglable. La page lue ne décrit
aucun passage automatique ni alerte d'affaire immobile.
[Module Trailhead](https://trailhead.salesforce.com/content/learn/modules/leads_opportunities_lightning_experience/visualize-success-with-path-and-kanban) (sans date, page lue).

### A5. Survols
- **Close** : affaires signalées « à regarder » quand la date prévue est passée ou quand l'affaire « has stalled » (restée plus
  longtemps que prévu dans l'étape) ; filtre « Needs attention » ; suggestion « passer en perdu en un clic » qu'on peut
  écarter. Elle propose, elle ne fait pas. [Opportunities](https://help.close.com/feature-guide/opportunities.md) (page lue).
- **Attio** : durée dans l'étape, cible par étape, compteur rouge au-delà ; glisser-déposer ; confettis réglables par étape.
  [Vues kanban](https://attio.com/help/reference/managing-your-data/views/create-and-manage-kanban-views) (page lue). Historique
  d'un champ avec l'auteur du changement, offres Pro et plus (**extrait seulement**).
- **GoHighLevel** (action de workflow) : « By default, opportunities can only move forward or remain in the same stage » ; le
  recul automatique est une case à cocher. [Aide](https://help.gohighlevel.com/support/solutions/articles/155000004753-workflow-action-update-opportunity) (sans date, page lue).
- **Outils solaires** : la FAQ OpenSolar dirait que les étapes se changent à la main (**extrait seulement** ; la page a répondu
  403 à la lecture). Aurora : des jalons (« Sold » remplace l'ancien « Sold ») (**extrait seulement**). Enerflo : rien trouvé
  sur un passage déclenché par l'envoi d'une offre. **Aucun comportement solaire vérifié.**

## Sujet A — constats

### FONCTIONNALITÉS
- **Z8-1. Quand l'étape avance seule, c'est sur une preuve de contact, pas sur une absence de réponse.** HubSpot n'avance le
  prospect que sur un envoi, une réponse, un rendez-vous ou un appel joint (A1). Aucune page lue chez HubSpot, Pipedrive, Close,
  Salesforce ou Attio ne décrit une mise en perdu ou en dormant automatique faute de réponse. Zoho la permet (délai dépassé),
  mais il faut la configurer. Documenté, sur les seules pages lues. *TAQINOR : notre « dernier réveil sans réponse → Froid » est
  plus agressif que ce que ces pages montrent par défaut ; il doit au moins se voir et s'annuler.*
- **Z8-2. Un recul fait à la main désarme l'automatisme.** HubSpot ne repasse plus après un retour manuel (A1). *Problème
  résolu : la machine qui réécrit sans fin la correction de l'humain.*
- **Z8-3. L'automatisme peut avoir une règle « jamais en arrière ».** GoHighLevel la met par défaut (A5).
- **Z8-4. Les gardes d'étape valent pour l'humain, pas pour la machine.** Chez HubSpot et Pipedrive, champs exigés et règles ne
  s'appliquent pas aux automatisations ni à l'API (A1, A2). *TAQINOR : si on exige un motif à « Froid », les cinq chemins du
  moteur vers « Froid » (et les écritures hors moteur) doivent l'écrire eux aussi ; le placement d'un ancien dormant n'écrit
  aujourd'hui aucune raison (01-moteur-serveur §4).*
- **Z8-5. « Immobile » est un signal, pas un changement d'étape.** Pipedrive (tuile rouge), Attio (compteur rouge), Close (« à
  regarder ») signalent sans déplacer. Documenté.
- **Z8-6. Ce signal d'immobilité se remet à zéro avec peu.** Chez Pipedrive une note ou un e-mail reçu suffit (A2). *Une
  affaire peut paraître vivante sans qu'aucune suite soit prévue : compter « sans prochaine action », pas « sans activité ».*
- **Z8-7. La perte demande un motif, dans la fenêtre même du geste** (Pipedrive, A2 ; Zoho peut l'exiger dans son passage
  commun « Deal Lost », A3).

### FACILITÉ D'USAGE
- **Z8-8. Aucune page lue ne montre une confirmation ou un message à l'utilisateur quand la machine change une étape.** Ni
  « passé à X parce que… », ni « annuler ». C'est une absence sur les pages lues (HubSpot, Pipedrive, GoHighLevel, Zoho), pas
  la preuve que rien n'existe à l'écran. *TAQINOR : c'est un écart à combler, sans modèle à copier.*
- **Z8-9. La trace existe dans un journal qu'il faut aller ouvrir** (historique de la fiche chez Pipedrive, historique du champ
  avec auteur chez Attio : **extraits seulement**).
- **Z8-10. Exiger des champs au changement d'étape bloque le geste** (Pipedrive, Zoho). Utile pour une donnée qui sert ensuite ;
  coûteux s'il faut le faire dans la file d'appels. Déduction.
- **Z8-11. Le retour en arrière verrouillé est pénible quand le processus boucle.** Deux auteurs chez Zoho : **anecdote**.
- **Z8-12. Les voix sur les étapes qui bougent seules sont introuvables en nombre.** Cherché (cinq requêtes) : un fil
  HubSpot lisible parle d'un automatisme qui ne bouge PAS les affaires
  ([fil](https://community.hubspot.com/t/automatic-deal-stage-progression/142926), 25/11/2025, page lue, 1 auteur plaignant) ;
  un fil titré sur des étapes changées toutes seules a répondu 403 (**extrait seulement**). Aucune exigence ne peut se fonder
  sur ces voix.

### BEAUTÉ
- **Z8-13. L'immobilité se montre par UNE couleur sur la carte** (rouge de tuile chez Pipedrive, compteur rouge dans le coin
  chez Attio). Attio écrit la durée ; la couleur ne porte pas seule l'information. Documenté.
- **Z8-14. La fête est réservée au gain** : confettis réglables chez Salesforce et Attio, sur l'étape choisie. Aucune page lue ne
  dit que cela change quelque chose au travail. Goût.

### À garder / à éviter (sujet A)
| À garder | Problème résolu |
|---|---|
| Avancer seul sur une preuve (envoi fait, client joint) | ne pas tenir le pipeline à la main |
| Recul manuel qui désarme l'automatisme pour cette fiche | la machine qui écrase la correction |
| Automatisme qui n'avance jamais en arrière | une vieille issue qui rétrograde une affaire |
| Immobilité signalée, seuil par étape | l'affaire oubliée |
| Motif demandé dans le geste de perte, en liste courte | ne jamais savoir pourquoi on perd |

| À éviter | Pourquoi |
|---|---|
| Règles que seuls les humains subissent | les chiffres du pipeline se remplissent par la porte de service |
| Étape verrouillée sans retour (Blueprint sans passage de retour) | erreur de clic irréversible pour 1 à 3 personnes sans administrateur |
| « Activité récente » comme preuve qu'une affaire avance | une note la remet à zéro |
| Sortie en perdu / dormant silencieuse | la fiche disparaît sans que personne l'ait décidé |

### Contre-argument (sujet A)
**Demander une confirmation avant chaque passage automatique ferait plus de mal que le silence.** Chez nous une personne
traite environ 31 étapes par jour travaillé (03-production §1) : une fenêtre de plus par issue serait cliquée sans être lue
(NN/g sur les confirmations trop fréquentes, déjà relevé en R7-6, non relu ici). HubSpot, qui sert des équipes bien plus
grandes, avance les prospects sans rien demander (A1). La bonne réponse est probablement : avancer sans demander, le DIRE après,
et permettre d'annuler ; ne confirmer que la sortie vers « Froid » quand elle n'est pas le choix explicite de l'utilisateur.

## Sujet B — le contrôle du suivi pour une très petite équipe

### Produits et sources pas à pas
- **HubSpot, espace de vente** : deux vues toutes faites pour les affaires, « No Activity Scheduled » (aucune prochaine
  activité) et « Stale Close Date » (date de clôture passée) ; chaque affaire porte un compte de risques cliquable. La page lue
  est écrite pour le vendeur et dit porter sur l'ancienne version de l'espace.
  [Page](https://knowledge.hubspot.com/prospecting/create-and-manage-deals-in-the-sales-workspace) (page lue, date non relevée).
- **Pipedrive, fil « Pulse »** : trois onglets, dont « Overlooked deals » (pas de suivi après le dernier contact, activités en
  retard) et « Opportunities » avec la carte « Deals without activities » (affaires à soi sans aucune tâche prévue). Fondé sur
  les affaires ASSIGNÉES à celui qui regarde ; la page ne dit rien d'une vue pour le responsable.
  [Pulse feed](https://support.pipedrive.com/en/article/pulse-feed) (sans date, page lue).
- **HubSpot, forum d'idées** : « Next activity date » se vide quand la tâche est en retard, et des utilisateurs demandent que
  le retard reste visible comme prochaine activité. **18 auteurs distincts** sur la première page du fil (20 messages),
  anglais, 06/2018 à 11/2022, statut « Idea Submitted », aucune réponse officielle affichée.
  [Fil](https://community.hubspot.com/t/past-due-activities-still-count-as-next-activity-date/9127) (page lue). État actuel du
  produit : non vérifié.
- **HubSpot, rapport des retards** : fil demandant un rapport « Overdue Tasks » identique au tableau des tâches ; 19 auteurs sur
  la première page (dont au moins un de HubSpot), 2019-2020, statut « Delivered ».
  [Fil](https://community.hubspot.com/t/overdue-tasks-adding-filter-by-due-date/13919) (page lue).
- **HubSpot, soupçon de report pour paraître à jour** : un auteur demande à voir qui a changé une date ou modifié en masse les
  échéances « to make it appear they are all caught up ». **Anecdote** (1 auteur sur 4 du fil), 31/03/2020.
  [Fil](https://community.hubspot.com/t/tasks-reporting-on-user-behavior/19765) (page lue).
- **GoHighLevel, idée « prochaine action / en retard »** : 3 auteurs, 26 votes, 11/2024 : faire remonter les affaires quand elles
  sont dues. [Idée](https://ideas.gohighlevel.com/opportunities/p/next-action-date-overdue-in-opportunities) (page lue).
- **Forum généraliste** : sur le suivi d'activité comme flicage, 3 auteurs contre, 2 pour (l'un dans les deux camps) ; aucun
  ne parle d'une équipe d'une à trois personnes.
  [Fil](https://www.tigerdroppings.com/rant/o-t-lounge/customer-relationship-management-crm-software/117123176/page-2/) (date non
  relevée, page lue). Poids faible.
- **Google SRE (autre métier, analogie)** : une alerte doit demander un geste (« Every page should be actionable. ») ; trop
  d'alertes finissent ignorées ; ce qui n'est pas urgent va sur un tableau.
  [Chapitre](https://sre.google/sre-book/monitoring-distributed-systems/) (page lue).
- **Métriques qui remplacent le but** (« surrogation ») : « mentally replace strategy with metrics ». Conseils repris : faire
  participer ceux qui exécutent, ne pas lier la paie, plusieurs mesures.
  [Résumé NC State](https://erm.ncsu.edu/resource-center/preventing-metrics-from-replacing-your-strategy/) (24/01/2020, page
  lue) d'un article de Harris et Tayler, HBR 2019 (**article non lu**).
- **Surveillance électronique, méta-analyse** (Ravid et al., version de travail hébergée par Microsoft, texte extrait du PDF
  dans cette session) : effet sur le stress rc = 0,19 (21 études, 3 467 personnes) quel que soit le réglage ; sans but annoncé,
  pas de gain de performance ; plus de transparence va avec de meilleures attitudes (rc = 0,24) ; plus de contrôle laissé à la
  personne suivie va avec un sentiment de justice plus fort (rc = 0,26).
  [PDF](https://www.microsoft.com/en-us/research/uploads/prod/2020/07/NFW-Ravid-et-al.pdf) (page lue). Déjà relevée en R4-16 :
  ici **confirmation**, avec en plus le chiffre sur le contrôle laissé à la personne. La version publiée (2023) n'a pas été lue.

## Sujet B — constats

### FONCTIONNALITÉS
- **Z8-15. « Sans prochaine action » et « en retard » doivent être deux listes, et le retard ne doit jamais vider la
  prochaine action.** Chez HubSpot, selon 18 auteurs, une tâche en retard disparaissait de « prochaine activité » (B ci-dessus).
  Pipedrive sépare « Overlooked » et « Deals without activities ». *TAQINOR : chaque fiche ouverte doit tomber dans exactement
  une case : à jour, en retard, attente datée, sans suite. Les 25 fiches sorties de tout plan sont la quatrième case.*
- **Z8-16. « Ce qui est tombé entre les mailles » se montre par une vue toute faite, sans filtre à construire** (HubSpot « No
  Activity Scheduled », Pipedrive « Deals without activities »). Documenté. Les deux vues lues partent des affaires de celui
  qui regarde : **les fiches sans responsable n'ont pas de chez-soi** (déduction). Chez nous, 82 des 191 fiches sans étape
  n'ont pas de responsable, pour l'essentiel des restes d'un import d'essai (03-production §5 et correction).
- **Z8-17. Un retard remis à zéro par un report s'embellit.** Notre règle compte sur l'échéance actuelle et garde
  `nb_reports` et `due_initial_at` (01-moteur-serveur §2). Un auteur HubSpot demande exactement cette trace (**anecdote**). En
  production, le report est rare (4 %) et le plus souvent convenu avec le client : le risque est aujourd'hui faible.
- **Z8-18. Un tableau de retard peut être à zéro sans que rien n'avance.** Déjà trouvé (R1-24, Z1 §7). Ce qui s'ajoute : la
  métrique prend la place du but même sans prime (surrogation, **source secondaire**). Chez nous les portes pour « blanchir »
  sont : reporter, sauter, fermer sans issue (100 appels en 90 jours), cocher en rafale (30 % sous une minute, mais compatible
  avec des envois en série, 03-production), laisser le moteur parquer en Froid.

### FACILITÉ D'USAGE
- **Z8-19. Une ligne du contrôle = un geste possible.** Analogie SRE et R6-35 : un chiffre sans geste n'a pas sa place. Pour
  une fiche sans suite : poser une suite, clore avec motif, attribuer. Déduction.
- **Z8-20. Une liste vide vaut mieux qu'un graphique vert.** Les sources lues montrent des listes et des compteurs cliquables,
  pas des courbes, pour les oublis (HubSpot, Pipedrive). Pour une à trois personnes, une courbe de retard par semaine a trop
  peu de points pour se lire. Déduction, **aucune étude trouvée** sur liste contre graphique à cette taille.
- **Z8-21. Même page ou deux : aucune source lue ne tranche.** Les vues d'oubli lues sont personnelles (Pipedrive Pulse,
  HubSpot). Proposition : une seule page, un seul calcul, le filtre par défaut change (moi / tous). Déduction.

### BEAUTÉ
- **Z8-22. Le contrôle doit pouvoir se réduire à une ligne quand tout va bien** (analogie « tableau, pas alarme » ; prolonge
  R7-41 et R7-52). Goût.
- **Z8-23. Des noms de cases qui disent le geste** (« Sans suite », « En retard », « Sans responsable ») plutôt que « SLA » ou
  « hygiène ». Goût ; aucune source lue ne compare des libellés.

### À garder / à éviter (sujet B)
| À garder | Problème résolu |
|---|---|
| Liste toute faite « sans prochaine action » | la fiche qui sort de tout plan sans bruit |
| Retard et absence de suite comptés à part | un retard qui masque ou remplace un oubli |
| Trace du report (échéance d'origine, nombre) | le retard effacé |
| Chiffre qui ouvre sa liste, liste qui permet d'agir | le constat sans suite |

| À éviter | Pourquoi |
|---|---|
| « 0 retard » en vert comme seule bonne nouvelle | on peut l'obtenir sans joindre personne |
| Note unique ou classement | effet non mesuré à cette taille (R6-36) ; invite à soigner le chiffre |
| Alerte qui ne demande rien | finit ignorée |
| Vue limitée à « mes affaires » pour le chef | les fiches sans responsable ou d'un autre compte n'apparaissent à personne |

### Contre-arguments (sujet B)
1. **Dans une équipe où une personne fait 90 % des gestes, le contrôle risque surtout de la surveiller.** La surveillance
   ajoute du stress quel que soit le réglage (Ravid), et 88 % des étapes faites le sont déjà le jour même : il y a peu à
   corriger chez la personne principale. L'écran ne se justifie que s'il montre ce qui n'est à personne : 49 étapes en retard, toutes hors de son compte,
   31 fiches jamais appelées chez B, 25 fiches récentes sans suite. S'il ouvre sur « retard par personne », il vise à côté.
2. **Un écran n'est peut-être pas le bon remède.** Avec un à deux comptes actifs par semaine, la bonne réponse aux fiches des
   autres est de les réattribuer ou de les clore une fois, puis d'empêcher la fuite par règle (un plan ne finit jamais sans
   suite ni clôture). Après cela, une ligne hebdomadaire « 0 fiche sans suite » remplace le tableau.
3. **Le contrôle par le chef n'a pas de preuve nette dans un sens** (R4 : une étude montre moins de suivi, une autre plus de
   ventes avec primes ; aucune ne porte sur une équipe de cette taille).

## Ce qui se contredit
- **Surveillance et performance** : la version de travail lue trouve un petit effet positif sur la tâche ; la version publiée
  n'en trouverait aucun (R4-16, extrait).
- **Étape protégée** : HubSpot et Pipedrive annoncent des interdictions et des champs exigés, puis en dispensent les
  automatisations et l'API.
- **Pipedrive** : le pourrissement compte les mises à jour, le fil « Pulse » compte les activités prévues ; une même affaire
  peut être « fraîche » et « sans activité » (déduction des deux pages).

## Dix idées pour TAQINOR

| n° | Idée (constats) | Exigence observable | Fini quand |
|---|---|---|---|
| 1 | Dire qu'une étape a changé, et pourquoi (Z8-8, Z8-9) | Après une réponse qui déplace la fiche, un message donne l'ancienne étape, la nouvelle et la cause, avec « Annuler » | pour chaque passage automatique déclenché par un geste à l'écran, le message apparaît et « Annuler » rend l'étape précédente |
| 2 | Jamais de Froid muet (Z8-1, Z8-4, Z8-7) | Tout chemin du moteur vers « Froid » écrit un motif et une date de retour éventuelle | un test par chemin (cinq) vérifie un motif non vide, placement d'un dormant compris |
| 3 | Liste « Sorties vers Froid, 7 derniers jours » (Z8-1) | Le contrôle liste les fiches parquées par le moteur, avec « Reprendre » | une fiche parquée par le dernier réveil y figure avec sa cause |
| 4 | La main gagne (Z8-2, Z8-3) | Un passage automatique ne recule jamais une fiche et ne défait pas un changement manuel récent | un test : étape changée à la main, puis événement ancien rejoué, l'étape ne bouge pas (comportement actuel à vérifier) |
| 5 | Quatre cases, une par fiche (Z8-15) | Chaque fiche ouverte est « à jour », « en retard », « attente datée » ou « sans suite » | la somme des quatre égale le nombre de fiches ouvertes, hors opposés et imports d'essai |
| 6 | « Sans suite » en tête du contrôle (Z8-16, Z8-19) | Première section : fiches sans suite, sans responsable comprises, avec « Poser une suite », « Clore », « Attribuer » | les fiches récentes sans étape de la copie d'essai y sont toutes, et chacune se traite sans quitter la liste |
| 7 | Retard honnête (Z8-17) | Une étape reportée deux fois ou plus, hors date convenue avec le client, montre son échéance d'origine | reporter une étape en retard la laisse visible avec la première date |
| 8 | « Ça tourne en rond » (Z8-6, Z8-18) | Section : fiches avec N étapes faites et aucun contact réel depuis M jours (N et M réglables) | une fiche à cinq appels sans réponse y apparaît même avec zéro retard |
| 9 | Exceptions d'abord, repliées à zéro (Z8-20, Z8-22) | Le contrôle est une liste de sections avec compte ; une section vide tient en une ligne ; aucun chiffre sans liste | aucune donnée de démonstration ne laisse un nombre non cliquable |
| 10 | Même page, but dit (Z8-21, surveillance) | Le commercial voit les mêmes chiffres sur lui que le fondateur ; une phrase dit à quoi sert l'écran ; un retard peut porter sa raison | pour une même personne, les deux rôles lisent des comptes identiques (test) |

Non vérifié avant de construire : lesquels de ces comportements existent déjà chez nous (idées 1, 3, 4, 8). Le code n'a pas
été relu au-delà des documents de `comprendre/`.

## Non vérifié
- Aucun produit essayé : tout vient des aides, de forums et d'un PDF.
- Passage d'étape dans un outil solaire : rien lu (OpenSolar 403 ; Aurora et Enerflo en extraits).
- Message ou « annuler » affiché après un passage automatique : non trouvé sur les pages lues ; cela ne prouve pas l'absence.
- HubSpot : règles des « deals » automatiques (devis envoyé, etc.) non lues ; état actuel de « Next activity date » non lu.
- monday, Salesforce hors Trailhead, alertes des cartes Salesforce : non lus.
- Liste contre graphiques, une page contre deux, effet d'un contrôle sur une à trois personnes : aucune étude trouvée.
- Guide de Stephen Few : non relu ici (déjà dans R6-34 ; nouvel essai en échec).
- Les dates « non relevée » ou « sans date » sont des pages lues sans date fournie par l'outil de lecture.

## Zones encore minces
1. Que voit-on à l'écran, chez HubSpot ou Pipedrive, juste après un passage automatique ? (essai réel ou capture)
2. Un outil solaire fait-il avancer l'étape à l'envoi ou à la signature du devis ?
3. Chez nous : un passage automatique peut-il défaire un changement manuel ? (lecture du code)
4. Chez nous : « Annuler » rend-il l'étape dans tous les chemins, et après 24 h ?
5. Des voix de responsables de 1 à 3 commerciaux sur leur rituel du matin (R3 n'en a que dans l'automobile).
6. Combien des 25 fiches sorties de plan auraient été évitées par une règle « pas de fin sans suite » ?

## Thèmes nouveaux : 7

Vérifié par recherche de mots dans les autres fichiers de `recherche/` (hors BRIEF et ce fichier), le 27/12.

| Thème | Recherche faite | Résultat |
|---|---|---|
| 1. L'automatisme respecte la correction manuelle et ne recule pas | « en arrière », « rétrograd », « désarm », « réécrit » | rien sur les étapes |
| 2. Champs et règles d'étape contournés par la machine | « champ obligatoire / exigé », « required field » | seulement Z6, sur la qualité de saisie |
| 3. Étape changée sans l'utilisateur : le dire et l'annuler | « changement d'étape », « étape changé », « tout seul » | rien (Z6 traite l'annulation d'un geste, R1-22 l'annonce avant validation : voisins) |
| 4. Mise en dormant automatique faute de réponse, comparée aux produits | « dormant », « mise en froid » | seulement les « affaires dormantes » affichées (R1) |
| 5. Étape verrouillée sans retour | « retour en arrière », « boucle » | rien sur les étapes |
| 6. Le retard qui efface la « prochaine activité » | « Next activity date », « past due » | rien |
| 7. La métrique qui remplace le but (Goodhart, surrogation) | « Goodhart », « surrogation », « manipul », « gonfl » | rien sur ce sujet |

**Déjà connus, confirmés seulement** : motif de perte (R2, R4, Z3) ; pourrissement (R1-19, R7-5) ; liste d'exceptions et
chiffre qui ouvre sa liste (R1-25, R6-35, R6-36) ; rituel du matin (R3-6, R5-9) ; « zéro retard » trompeur (R1-24, Z1 §7) ;
surveillance et stress (R4-16).
