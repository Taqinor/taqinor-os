# R10 — Documentation Microsoft (dépôts sources sur github.com) : Role Center Business Central et approbations

Lane de recherche R10, tour 2. Axe : fonctions. Lecture : 01/01/2027. Outil : `WebFetch` et `WebSearch` seulement.

Avertissement sur les citations : `WebFetch` rend la page à travers un petit modèle qui répond à une question ; les
citations ci-dessous sont celles qu'il a rendues entre guillemets comme mot pour mot. Je n'ai pas vu le texte brut.
À re-vérifier avant qu'un point change un écran.

Le dépôt `MicrosoftDocs/power-automate-docs` a répondu 404 à toute lecture : la partie Power Automate / Teams est MINCE.

## Adresses (clé = page)
B = `https://github.com/MicrosoftDocs/dynamics365smb-docs/blob/main/business-central/` ;
D = `https://github.com/MicrosoftDocs/dynamics365smb-devitpro-pb/blob/main/dev-itpro/developer/`

| clé | adresse | date (ms.date) |
|---|---|---|
| RC | D + devenv-designing-role-centers.md | 21/06/2025 |
| CUE | D + devenv-cues-action-tiles.md | 03/07/2024 |
| HL | D + devenv-create-role-center-headline.md | 09/09/2024 |
| PRO | D + devenv-design-profiles.md | 05/11/2026 |
| STY | D + devenv-control-addin-style.md | 29/10/2026 |
| PERS | B + ui-personalization-user.md | 17/06/2026 |
| ROL | B + admin-users-profiles-roles.md | 17/06/2026 |
| SET | B + ui-change-basic-settings.md | 10/11/2026 |
| IND | B + admin-how-set-up-colored-indicator-on-cues.md | 10/11/2026 |
| SHOP | B + shopify/background.md | 05/10/2026 |
| APP | B + across-how-use-approval-workflows.md | 16/10/2025 |
| USR | B + across-how-to-set-up-approval-users.md | 17/06/2026 |
| WF | B + across-how-to-create-workflows.md | 26/10/2026 |
| USE | B + across-use-workflows.md | non relevée |
| NOTS | B + across-setting-up-workflow-notifications.md | 20/10/2025 |
| NOT | B + across-how-to-specify-when-and-how-to-receive-notifications.md | 16/10/2025 |
| ARC | B + across-how-to-view-archived-workflow-step-instances.md | 16/10/2025 |
| WALK | B + walkthrough-setting-up-and-using-a-purchase-approval-workflow.md | 17/03/2026 |
| SP | https://github.com/SharePoint/sp-dev-docs/blob/main/docs/business-apps/power-automate/guidance/migrate-from-classic-workflows-to-power-automate-flows.md | 12/05/2023 |
| GR | https://github.com/microsoftgraph/microsoft-graph-docs-contrib/blob/main/concepts/approvals-app-api.md | 10/07/2024 |
| TDE | https://github.com/MicrosoftDocs/OfficeDocs-SkypeForBusiness.de-de/blob/live/Teams/approval-admin.md (traduction allemande) | non datée (ms.lasthandoff 20/08/2022) |
| KIT | https://github.com/microsoft/powercat-business-approvals-kit | non datée |
| I202 | https://github.com/microsoft/powercat-business-approvals-kit/issues/202 | 06/02/2024 |
| ALR | https://github.com/StefanMaron/BusinessCentral.AL.Runner/issues/4688 | 25/09/2026 |

## Points — (a) Role Center

| id | type | affirmation | citation | page | lu |
|---|---|---|---|---|---|
| R10-01 | E | Le Role Center est la page d'accueil de l'utilisateur. | "The role center is the user's entry point and home page for" | RC | page lue |
| R10-02 | E | Des « headlines » qui défilent automatiquement. | "Displays a series of automatically changing headlines" | RC | page lue |
| R10-03 | E | Les « cues » montrent des données agrégées. | "Provide a visual representation of aggregated business data" | RC | page lue |
| R10-04 | E | Les actions portent les tâches les plus fréquentes. | "Provide the most important or frequently used tasks." | RC | page lue |
| R10-05 | E | Ordre conseillé : headlines, puis cues, puis le reste. | "placing Headlines first, followed by cues, and then the remaining parts." | RC | page lue |
| R10-06 | E | Garder ensemble les parties d'activité. | "Place them together before other parts to keep the activities content together." | RC | page lue |
| R10-07 | E | Masquer le contenu secondaire utile à quelques-uns seulement. | "Consider hiding any parts that represent secondary content that only some users in that role need." | RC | page lue |
| R10-08 | E | Trop de parties de sources différentes ralentissent la page. | "Role centers that have many parts that process data from different sources can degrade performance." | RC | page lue |
| R10-09 | E | Le mobile reprend la même définition et retire ce qu'il ne sait pas montrer. | "Mobile clients use the same role center definition, but adapt its presentation and omit unsupported content." | RC | page lue |
| R10-10 | E | Sur téléphone, le nombre de parties est plafonné (chiffre non donné). | "On phones, there's a limit on the number of parts in the content area that can be displayed." | RC | page lue |
| R10-11 | E | Sur tablette, le nombre de cues est plafonné (chiffre non donné). | "On tablets, there's a limit on the number of cues that can be displayed." | RC | page lue |
| R10-12 | E | Un cue affiche un chiffre métier, par exemple un nombre de factures ouvertes. | "A cue displays business data, such as the number of open sales invoices." | CUE | page lue |
| R10-13 | E | Un cue peut ouvrir les enregistrements, une page, ou lancer du code. | "You can configure a cue to drill down to records, open another page, or run code." | CUE | page lue |
| R10-14 | E | Format large pour les montants. | "The wide layout emphasizes cues with large values, such as monetary amounts." | CUE | page lue |
| R10-15 | E | Le format large est pris en charge sur le web de bureau. | "The wide cue layout is supported in the desktop web client." | CUE | page lue |
| R10-16 | E | Des tuiles d'action sont groupées sous un titre commun. | "Group action tiles under a common caption with a cuegroup control." | CUE | page lue |
| R10-17 | E | Une headline reste affichée 5 secondes puis passe à la suivante (exemple de la page). | "The headline will appear for 5 seconds, then the next headline will appear for 5 seconds, and so on." | HL | page lue |
| R10-18 | E | Une headline peut être cliquable. | "If a headline is interactive, users can select the headline to open the target defined in the headline." | HL | page lue |
| R10-19 | E | Les headlines n'existent pas hors du client web. | "they will not be shown on other client types." | HL | page lue |
| R10-20 | E | Le profil met un Role Center à disposition. | "A _profile_ makes a role center page and its associated pages and reports available to users in the client." | PRO | page lue |
| R10-21 | E | Plusieurs profils peuvent partager un Role Center. | "Different profiles can use the same role center page." | PRO | page lue |
| R10-22 | E | Un profil par défaut sert les utilisateurs sans rôle attribué. | "the profile that applies to users who aren't assigned a specific role." | ROL | page lue |
| R10-23 | E | L'administrateur personnalise les pages pour tout un profil. | "You can customize page layouts for a profile so that all users assigned the profile sees the customized pages." | ROL | page lue |
| R10-24 | E | Le rôle détermine l'écran d'arrivée. | "The role determines the home page, a starting screen that is designed for the needs of a specific role in an organization." | SET | page lue |
| R10-25 | E | L'utilisateur peut choisir lui-même un autre rôle disponible. | "You can select another available role to use a Role Center that fits your needs better." | SET | page lue |
| R10-26 | E | L'utilisateur personnalise aussi le Role Center. | "You can personalize all types of pages, including the role center page." | PERS | page lue |
| R10-27 | E | Il peut déplacer ou masquer champs, actions et parties entières. | "move or hide fields, columns, actions, and entire parts, and add new fields." | PERS | page lue |
| R10-28 | E | Il peut revenir à la page d'origine. | "Clears all personalization changes that you made to the page so it looks like it did originally." | PERS | page lue |
| R10-29 | E | Ces réglages suivent l'utilisateur d'un appareil à l'autre. | "The adjustments outlined in this article are applied universally across all your devices and browsers." | PERS | page lue |
| R10-30 | E | La couleur d'un cue est une barre sur le bord supérieur de la tuile. | "The indicator appears as a colored bar along the top border of the Cue tile." | IND | page lue |
| R10-31 | E | Deux seuils au plus définissent trois plages. | "you specify up to two threshold values that define three ranges of data values." | IND | page lue |
| R10-32 | E | Sens des couleurs : favorable vert, défavorable rouge, ambigu jaune, subordonné gris, « None » sans couleur. | "Favorable: Green. Unfavorable: Red. Ambiguous: Yellow. Subordinate: Gray." (assemblage de lignes de tableau) | IND | page lue |
| R10-33 | E | La couleur sert à signaler qu'une action est attendue. | "which can indicate favorable or unfavorable conditions to prompt the user to take action." | IND | page lue |
| R10-34 | E | Seuils réglables pour toute la société ou un seul utilisateur. | "You can set up the indicators to apply to all users in the company or an individual user only." | IND | page lue |
| R10-35 | E | Exemple livré (connecteur Shopify) : jaune de un à cinq, rouge à partir de cinq (bornes qui se chevauchent dans la phrase). | "By default, the cue displays in yellow if the count is between one and five, and in red if count is five or higher." | SHOP | page lue |
| R10-36 | E | Guide des compléments graphiques : ne pas porter le sens par la couleur seule (page sur les « control add-ins », pas sur les cues). | "Use text or another indicator alongside color so that the meaning remains clear." | STY | page lue |

## Points — (b) Approbations

| id | type | affirmation | citation | page | lu |
|---|---|---|---|---|---|
| R10-37 | E | Le demandeur lance la demande depuis la fiche de l'enregistrement. | "On the page that presents the record, choose the Send Approval Request action." | APP | page lue |
| R10-38 | E | L'enregistrement est bloqué jusqu'à l'accord de tous. | "remains locked for processing until all approvers approve the record." | APP | page lue |
| R10-39 | E | Une page unique « Requests to Approve », avec approbation groupée. | "You can process approval requests on the Requests to Approve page, including approving multiple requests at a time." | APP | page lue |
| R10-40 | E | Sélection d'une ou plusieurs lignes, puis Approuver, Refuser ou Déléguer. | "Choose the Approve, Reject, or Delegate actions." | APP | page lue |
| R10-41 | E | L'approbateur trouve ses demandes depuis son Role Center (zone Self Service). | "On the Role Center, in the Self Service area, choose Requests to Approve." | WALK | page lue |
| R10-42 | E | Délégation par l'approbateur et par l'administrateur des approbations. | "the approver and the approval administrator can delegate an approval request to a substitute approver." | APP | page lue |
| R10-43 | E | Le remplaçant est le remplaçant désigné, le supérieur direct ou l'administrateur. | "The substitute can either be a designated substitute, the direct approver, or the approval administrator" | APP | page lue |
| R10-44 | E | Un administrateur des approbations débloque le circuit. | "Specify the user who has permission to unblock approval workflow." | USR | page lue |
| R10-45 | E | Plafond de montant par approbateur. | "Specify the maximum sales amount in local currency (LCY) that the person selected in the User ID field can approve." | USR | page lue |
| R10-46 | E | Échéance en nombre de jours à partir de l'envoi. | "Specify the number of days the approver has to resolve the request." | WF | page lue |
| R10-47 | E | Délégation automatique au remplaçant, réglable. | "Specify if and when an approval request is automatically delegated to the substitute." | WF | page lue |
| R10-48 | E | Relance des retards par une action manuelle sur une page dédiée. | "The Send Overdue Approval Notifications action checks for all open approval requests currently overdue." | APP | page lue |
| R10-49 | E | Le source de cette page contient un commentaire caché disant que la page des retards n'existe pas dans l'application. | "No Overdue Approval Requests page exists in the app." | APP (`?plain=1`) | page lue |
| R10-50 | E | Plusieurs approbateurs : un seul accord ne suffit pas. | "Approval from just one approver will not move the workflow forward." | USE | page lue |
| R10-51 | E | Notifications par e-mail ou note interne. | "supports notifications in email or as internal notes." | NOTS | page lue |
| R10-52 | E | Les notifications passent par une file de tâches. | "All workflow notifications are sent through a job queue." | NOTS | page lue |
| R10-53 | E | Fréquence réglable par destinataire : immédiate, quotidienne (jours ouvrés ou tous), hebdomadaire. | "Select Weekday to receive notifications every day of the work week." | NOT | page lue |
| R10-54 | E | Les étapes de circuit terminées sont archivées sur une page. | "All completed workflow step instances are saved on the Archived Workflow Step Instances page." | ARC | page lue |
| R10-55 | E | Les flux Power Automate ont leur historique ailleurs. | "To view the history and status of workflows using Power Automate integration, choose the My flows action." | ARC | page lue |
| R10-56 | E | Power Automate : demandes envoyées et reçues dans un centre d'actions unique. | "You can create approvals in your workflow, and view sent and received requests in a unified Actions center." | SP | page lue |
| R10-57 | E | Les flux permettent de réassigner une approbation (ligne de tableau). | "Reassign approvals / Yes / Yes" | SP | page lue |
| R10-58 | E | Graph : on crée, consulte (envoyées ou reçues) et traite des éléments d'approbation. | "You can create new approval items, view sent or received approval items, and perform actions on these approval items." | GR | page lue |
| R10-59 | E | Graph : abonnements pour être notifié des réponses. | "you can send notifications for approval responses." | GR | page lue |
| R10-60 | E | Teams : l'utilisateur voit les approbations envoyées et reçues, pas celles des autres. | "Die Benutzer haben keinen Zugriff auf Genehmigungen, die von anderen erstellt wurden," | TDE | page lue |
| R10-61 | E | Teams : les propriétaires d'équipe créent des modèles de demande. | "Alle Teambesitzer können eine Genehmigungsvorlage für Teams erstellen, die sie besitzen." | TDE | page lue |
| R10-62 | E | Le « Business Approvals Kit » ajoute branches conditionnelles, délégation et dérogations d'administrateur. | "configure sophisticated approvals such as conditional branching, delegation, admin overrides and more" | KIT | page lue |
| R10-63 | U | Voix (marcelhuszar, anglais, fil I202) : des dirigeants ne régleront pas eux-mêmes leur absence et leur délégation. | "I won't believe that high execs ever want to open such things." | I202 (06/02/2024 ; un pouce levé sur son message du 04/03/2024) | page lue |
| R10-64 | U | Indice faible (dépôt d'un outil tiers, compte StefanMaron, rédigé par un agent automatique) : « Requests to Approve » a une action Comments, désactivée sans enregistrement cible. | "The action is disabled whenever the current record's `Record ID to Approve` does not resolve." | ALR | page lue |

## Ce que disent les sources
1. L'accueil est défini par rôle : le profil désigne le Role Center, un profil par défaut couvre les autres (R10-01, 20, 22, 24).
2. Trois étages : l'administrateur personnalise pour un profil, l'utilisateur personnalise sa page, et peut la remettre à zéro (R10-23, 26, 27, 28).
3. Ordre documenté : headlines, cues regroupés, reste ; contenu secondaire masqué (R10-05, 06, 07).
4. Un cue est un chiffre qui mène quelque part (liste, page ou action) (R10-12, 13).
5. La couleur d'un cue vient de seuils réglables (deux seuils, trois plages), pas d'une valeur figée (R10-31, 32, 34, 35).
6. Le téléphone reçoit moins : parties plafonnées, headlines absentes, format large documenté pour le bureau (R10-09, 10, 15, 19).
7. Les approbations ont une page unique avec sélection multiple et trois gestes : approuver, refuser, déléguer (R10-39, 40, 41).
8. L'absence se traite par un remplaçant désigné, avec repli (supérieur, administrateur) et délégation automatique réglable (R10-42, 43, 44, 47).
9. L'échéance se compte en jours depuis l'envoi ; la relance documentée est une action manuelle, et la doc se contredit sur l'existence de sa page (R10-46, 48, 49).
10. La fréquence des notifications est choisie par destinataire (R10-51, 53).
11. L'historique documenté est une archive technique des étapes, pas un « mes décisions passées » (R10-54, 55).
12. Power Automate / Teams : distinction envoyées / reçues et réassignation (R10-56, 57, 58, 60).

## Par produit
**Business Central, accueil.** À garder : accueil par rôle avec défaut (problème : chacun voit d'abord son travail) ;
chiffre cliquable (passer du constat à la liste) ; seuils réglables (« combien, c'est trop » dépend de la société) ;
texte en plus de la couleur (R10-36) ; remise à zéro (oser personnaliser). À éviter : headlines qui défilent comme
porteur d'une information (absentes hors web, R10-19 ; le jugement « à éviter » est le mien, aucune source lue ne le
dit) ; page chargée de parties de sources multiples (lenteur, R10-08).

**Business Central, approbations.** À garder : page unique et traitement groupé ; remplaçant avec repli ; échéance ;
fréquence de notification au choix ; blocage de l'enregistrement en attente (R10-38). À éviter : circuit qui demande
beaucoup de réglages avant usage (utilisateurs d'approbation, remplaçants, file de tâches, calendrier : jugement de ma
part à partir de R10-44, 45, 52, 53).

**Power Automate / Teams.** À garder : envoyées / reçues ; réassignation. À éviter : absence et délégation à régler à la
main dans une application à part (R10-63, UNE seule voix : anecdote).

## Contre-argument
- La documentation n'est pas une preuve d'usage ni même d'existence à l'écran : R10-49. Aucun chiffre d'usage trouvé.
- Aucune source lue ne mesure que l'accueil par cues fait gagner du temps. Aucune critique d'utilisateur des Role
  Centers n'a été cherchée (budget de recherche consacré à trouver les pages ; voir tour voix d'utilisateurs).
- La barre de couleur des cues : la phrase correspondante dans CUE est dans une section mise en commentaire ; IND, lue
  et plus récente, la documente.

## Zones minces (non établi)
- Commentaire ou motif au refus dans Business Central : absent de APP et WALK ; seul indice R10-64. À lire : la page
  objet « Approval Comments » / « Requests to Approve ».
- Contenu des colonnes de « Requests to Approve » (montant, demandeur, échéance) : non trouvé.
- Absence du bureau (« out of office ») dans Business Central : non mentionnée dans USR ; pas d'affirmation qu'elle n'existe pas.
- Approbations sur mobile, e-mail actionnable, Teams pour Business Central : non établi.
- Power Automate / Teams (liste de l'approbateur, commentaires, groupé, mobile, historique, relances, réassignation en
  détail) : fichiers repérés par recherche mais illisibles (404), donc aucun point. À relire depuis un autre réseau :
  `power-automate-docs/articles/` : modern-approvals.md, approvals-howto.md, mobile-approvals.md,
  teams/respond-to-approvals-in-teams.md, guidance/business-approvals-templates/setup-out-of-office-and-delegation.md.
- Accueil Dynamics 365 Sales : non étudié (priorité donnée à Business Central).
- Sens du chiffre d'un cue par-delà « données métier » (inclusion des retards, fraîcheur) : non trouvé.

## Sources qui ont refusé (message : « HTTP 404 Not Found » ; cause non établie)
- `https://github.com/MicrosoftDocs/power-automate-docs` (racine, `tree/main/articles`) et sous `blob/main/articles/` :
  modern-approvals.md (aussi `?plain=1` et branche `live`), mobile-approvals.md, sequential-modern-approvals.md,
  approvals-howto.md, get-started-approvals.md, teams/respond-to-approvals-in-teams.md, teams/native-approvals-in-teams.md,
  includes/approve-request-from-different-locations.md, guidance/business-approvals-templates/process-approval-requests.md
  et setup-out-of-office-and-delegation.md.
- `power-automate-docs.de-de` (live, modern-approvals.md).
- `OfficeDocs-SkypeForBusiness/blob/public/Teams/approval-admin.md` (la traduction allemande, elle, s'est lue).
- `dynamics-365-unified-operations-public/.../delegate-work-items.md` (adresse non confirmée par une recherche).
- Adresses que j'avais supposées et qui n'existent pas : `ui-change-role.md`, `admin-how-to-set-up-a-cue-indicator.md`.

## Compte
Recherches : 8 / 8. Appels d'outils : environ 72 sur 80. Pages distinctes lues : 30 (dont 2 listes de dossier, 3 issues
ou recherches d'issues). Points : E = 62, U = 2, T = 0, P = 0. Langues des sources : anglais, une page en allemand.
