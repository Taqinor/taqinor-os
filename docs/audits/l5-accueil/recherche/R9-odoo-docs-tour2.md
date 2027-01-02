# R9 (tour 2) — Odoo : écran d'arrivée, activités, approbations

Lecture : 01/01/2027. Pages `github.com` seulement (WebFetch). Documentation : dépôt `odoo/documentation`, branche 18.0 sauf mention,
préfixe `D` = `https://github.com/odoo/documentation/blob/18.0/content/applications/`. Issues : `I` = `https://github.com/odoo/odoo/issues/`,
`UX` = `https://github.com/OCA/server-ux/issues/` (module communautaire de validation par paliers), `W` = `https://github.com/OCA/web/issues/`
(module communautaire `web_responsive`). OCA n'est pas l'éditeur : ce sont des voix complémentaires sur Odoo.

Réserve : les citations sont rendues par l'outil de lecture (petit modèle qui extrait la page) ; la contre-vérification doit les revoir sur la page.

## Points

| id | type | affirmation | citation | adresse | date page | lecture | auteur / langue / fil |
|---|---|---|---|---|---|---|---|
| R9-01 | E | Une activité est une tâche de suivi attachée à un enregistrement. | "Activities are follow-up tasks tied to a record in an Odoo database." | D essentials/activities.rst | non datée | page lue | |
| R9-02 | E | Une icône d'horloge dans l'en-tête ouvre la liste de toutes les activités, rangées par application. | "To view a consolidated list of activities, organized by application, click the [clock] in the header menu" | idem | non datée | page lue | |
| R9-03 | E | Chaque rubrique compte les activités en retard, du jour et à venir. | "Each sub-section lists the number of scheduled activities that are Late, due Today, and scheduled in the Future." | idem | non datée | page lue | |
| R9-04 | E | Code couleur : vert = à venir, orange = aujourd'hui, rouge = en retard. | "activities that appear orange are due today" ; "activities appearing red are overdue" | idem | non datée | page lue | |
| R9-05 | E | Une activité terminée peut en proposer ou en déclencher une autre. | "It is possible to have another activity either suggested or triggered." | idem | non datée | page lue | |
| R9-06 | E | « À faire » (To-do) est un outil de tâches personnelles, distinct des activités. | "The To Do activity is not a to-do task." | D productivity/to_do.rst | non datée | page lue | |
| R9-07 | E | Les to-dos assignés s'affichent sur le tableau de bord de l'application. | "Your assigned to-dos are displayed on the app dashboard." | idem | non datée | page lue | |
| R9-08 | E | Le seul repère lu sur l'accueil est un raccourci « Odoo Home Page » (Alt+H) ; la page ne décrit pas le menu d'accueil. | "Odoo Home Page" | D essentials/keyboard_shortcuts.rst | non datée | page lue | |
| R9-09 | E | L'application Approvals propose neuf catégories préconfigurées, en cartes avec un bouton de nouvelle demande. | "There are nine preconfigured approval categories available to make requests for:" ; "click the New Request button on the approval type card" | D hr/approvals.rst | non datée | page lue | |
| R9-10 | E | Une vue « à examiner » ne montre que les demandes soumises dont on est approbateur. | "Only submitted requests that the user is assigned as an approver for appear in the Approvals to Review dashboard." | idem | non datée | page lue | |
| R9-11 | E | Un approbateur peut être marqué obligatoire. | "To indicate a user must approve the request, click the checkbox in the Required column." | idem | non datée | page lue | |
| R9-12 | E | Le refus se fait depuis la fiche de la demande ; le statut passe à Refused. | "To deny the request, click the Refuse button on the individual approval request form" | idem | non datée | page lue | |
| R9-13 | E | Une demande peut revenir à l'état soumis par un bouton Withdraw. | "can return to the Submitted stage by clicking the Withdraw button." | idem | non datée | page lue | |
| R9-14 | E | Règles d'approbation Studio : elles se posent sur un bouton ; une activité est créée pour chaque approbateur désigné. | "An activity is created for all users set as Approvers when their approval is requested." | D studio/approval_rules.rst | non datée | page lue | |
| R9-15 | E | Un non-autorisé qui clique reçoit un message d'erreur. | "If an unauthorized user clicks the button, an error message is displayed" | idem | non datée | page lue | |
| R9-16 | E | Chaque étape est visible par un avatar à côté du bouton. | "a user avatar icon is displayed next to the button's label for each approval step." | idem | non datée | page lue | |
| R9-17 | E | Délégation : un approbateur peut déléguer ses droits à un ou plusieurs utilisateurs (règles Studio). | "Delegate their approval rights to one or several users for all records by:" | idem | non datée | page lue | |
| R9-18 | E | Une décision peut être révoquée par son auteur. | "A user who approves/rejects an action can revoke their decision" | idem | non datée | page lue | |
| R9-19 | E | Une option empêche une même personne d'approuver deux étapes. | "so that a user who approves a step cannot approve another step for the same record." | idem | non datée | page lue | |
| R9-20 | E | Les approbations sont tracées dans le fil de l'enregistrement ; avertissement optionnel par note interne. | "Approvals are tracked in the record's chatter." | idem | non datée | page lue | |
| R9-21 | E | Notes de frais : seuls les droits « Team Approver » ou plus permettent d'approuver. | "a user must have at least Team Approver rights for the Expenses app." | D finance/expenses/approve_expenses.rst | non datée | page lue | |
| R9-22 | E | Notes de frais : trois actions sur la fiche : approuver, refuser, remettre en brouillon. | "several options are presented: Approve, Refuse, and Reset to draft." | idem | non datée | page lue | |
| R9-23 | E | Notes de frais : le refus demande une brève explication. | "Enter a brief explanation for the refusal on the Reason line, then click Refuse." | idem | non datée | page lue | |
| R9-24 | E | Notes de frais : approbation à l'unité ou en lot. | "Expense reports can be approved in two ways: individually or in bulk." | idem | non datée | page lue | |
| R9-25 | E | Congés : la section de gestion n'est visible que de ceux qui peuvent approuver. | "Only users who can approve allocation and time off requests see the Management section in the Time Off application." | D hr/time_off/management.rst | non datée | page lue | |
| R9-26 | E | Congés : approuver et refuser se font en fin de ligne, dans la liste. | "To approve a time off request, click the Approve button at the end of the line." | idem | non datée | page lue | |
| R9-27 | E | Congés : une ou deux validations selon le type. | "Requests either need one or two approvals, if any, depending on how the specific type of time off is configured." | idem | non datée | page lue | |
| R9-28 | E | Achats : le tableau de bord des demandes de prix a des boutons To Send, Waiting, Late (aucune étape d'approbation décrite dans les pages achats lues). | "RFQs or POs where the Order Deadline has passed." | D inventory_and_mrp/purchase/manage_deals/rfq.rst | non datée | page lue | |
| R9-29 | U | Le bouton Approuver apparaît en liste pour une demande que l'utilisateur ne peut pas approuver, et elle figure dans « Waiting for me ». | "records which are not able to be approved are visible in filter \"Waiting for me\"" | I161043 | 09/04/2024 | page lue | Bartii, anglais |
| R9-30 | U | Un responsable ne peut pas refuser : erreur d'accès à un champ. | "Managers cannot refuse overtime allocation requests due to field-level access error" | I234496 | 05/11/2025 | page lue | michaelkarrer81, anglais |
| R9-31 | U | Après un refus, les approbateurs enregistrés sur la demande sont faux. | "Then the leave first_approver_id and second_approver_id are wrong." | I202218 | 18/03/2025 | page lue | dsauvage, anglais |
| R9-32 | U | Approuver une note de frais lève une erreur de droits quand le responsable et l'approbateur diffèrent. | "It raises an access error about the \"Team Approver\" record rule" | I240316 | 16/12/2025 | page lue | CarmenMiranda, anglais |
| R9-33 | U | Double validation d'achat jugée inopérante ; cause trouvée par l'auteur : un Purchase Manager approuve directement. | "it will be not going for two step validation" | I19657 | 22/09/2017 | page lue | Amit-Parik, anglais |
| R9-34 | U | Le contournement d'ordre des paliers ne marche pas : le dirigeant ouvre la pièce et n'a pas de bouton Valider. | "The CEO opens the bill while tier 1 is still pending and simply has no Validate button." | UX1319 | 30/07/2026 | page lue | llabusch93, anglais |
| R9-35 | U | Après un rejet, les autres validations restent « en attente » sans fin. | "If there are several pending reviews and one is rejected, the rest of the reviews should be automatically canceled." | UX1245 | 02/03/2026 | page lue | victoralmau, anglais |
| R9-36 | U | Le compteur d'attente dépasse la liste qu'il ouvre (pièces annulées comptées). | "In some cases, the pending review counter reports a higher value than in reality." | UX728 | 10/10/2023 | page lue | OpenCode, anglais |
| R9-37 | U | La liste des validations en attente montre des documents pas encore validables (titre lu dans la liste de résultats). | "List of pending validation reviews showing documents not available to be validated yet" | https://github.com/OCA/server-ux/issues?q=is%3Aissue+base_tier_validation+notification (#410) | fermée 26/06/2022 | page lue (titre) | brenoalef, anglais |
| R9-38 | U | Tableau de bord Ventes : le nombre d'activités du jour ne correspond pas à ce que le clic affiche. | "Record should be there or It should show Correct number in Dashboard" | I23205 | 20/02/2018 | page lue | sswapnesh, anglais |
| R9-39 | U | Demande d'un menu d'accueil dans l'édition Community comme dans Enterprise (titre ; corps vide). Réponse d'un contributeur : modules tiers ; fermé « not planned ». | "There should be a Home menu UI/UX in CE like EE" | I92392 | 30/05/2022 | page lue | herawais, anglais |
| R9-40 | U | À la connexion, on veut la grille d'applications plutôt que la messagerie. | "Display the menu when logging in instead of the communications module." | W1435 | 12/11/2019 | page lue | mileo, anglais |
| R9-41 | U | Même fil, appui : présumer la messagerie est pire que de demander quoi ouvrir. | "assuming the user wants discuss after login is worse than asking him what app to open" | W1435 | 20/04/2020 | page lue | yajo, anglais |
| R9-42 | U | La grille d'icônes aide la formation des nouveaux. | "web_responsive is a must-have." | W2984 | 26/11/2024 | page lue | PaulGoubert, anglais |
| R9-43 | U | Demande d'une page d'applications disponible tôt dans les nouvelles versions. | "could be good to have a `main app page` earlier in the migration process." | W2984 | 08/11/2024 | page lue | bealdav, anglais |
| R9-44 | U | Réserve : un mainteneur n'est pas sûr de préférer démarrer sur le menu d'applications. | "I'm not totally sure I prefer to start in the apps menu though..." | W1435 | 19/04/2020 | page lue | pedrobaeza, anglais |
| R9-45 | U | Après (dés)installation d'un module, le renvoi vers la grille est vécu comme une régression ; Odoo répond que c'est voulu. | "This seems more like a regression." | I25555 | 02/07/2018 | page lue | gustavovalverde, anglais |
| R9-46 | E | Odoo (auteur de l'ouverture) voulait de « vrais tableaux de bord de responsable » ; 13 pouces levés ; résultat annoncé : la vue dashboard de v12 Enterprise. | "We would like to introduce real manager dashboards in Odoo" | I21671 | 15/12/2017 | page lue | fgi-odoo, anglais |
| R9-48 | U | L'étoile « to-do » de la messagerie ne crée pas de to-do : libellé trompeur ; Odoo répond que c'est renommé depuis. | "changing the language around it to match the actual behavior would decrease confusion." | I241820 | 01/01/2026 | page lue | robertkuyper, anglais |
| R9-49 | U | « Mes activités », vue calendrier : ouvrir certaines activités lève une erreur. | "trigger a JavaScript exception instead of opening the record." | I235418 | 13/11/2025 | page lue | jupetern, anglais |
| R9-50 | U | Demande d'aide : envoyer un e-mail quand un congé est demandé, approuvé ou refusé. | "Unable to send email notifications accordingly" | I16036 | 24/03/2017 | page lue | chowderpally, anglais |
| R9-51 | U | La recherche dans le menu d'accueil était inutilisable en japonais (corrigé). | "This makes the menu search function unusable in Japanese." | I19592 | 20/09/2017 | page lue | yostashiro, anglais |

## Thèmes d'utilisateurs (auteurs distincts)

| Thème (problème derrière la demande) | Auteurs distincts | Fils | Période | Poids |
|---|---|---|---|---|
| « Je ne peux pas me fier aux boutons de décision » (bouton présent ou absent à tort, erreur à la décision, trace fausse, règle de palier incomprise) | 6 : Bartii, michaelkarrer81, dsauvage, CarmenMiranda, Amit-Parik, llabusch93 | 6 | 2017-2026 | thème |
| « Ce qui est annoncé en attente n'est pas ce que j'ai à faire » (compteur, file, éléments non actionnables) | 5 : Bartii, victoralmau, OpenCode, brenoalef, sswapnesh | 5 | 2018-2026 | thème |
| « Je veux arriver sur un point d'entrée clair » (grille d'applications) | 5 : herawais, mileo, yajo, PaulGoubert, bealdav (contre ou réservé : pedrobaeza) | 3 | 2019-2024 | thème, public surtout intégrateurs/développeurs |
| Tableaux de bord de responsable plus utiles | fmdl, Yenthe666, blaggacao, steync027 et d'autres sur un seul fil | 1 (I21671) | 2017-2019 | un seul fil, prudence |
| Libellés/notions (to-do vs activité) | 1 | 1 | 2026 | anecdote |
| Notifications d'approbation | 1 | 1 | 2017 | anecdote |
| Recherche du menu (japonais) | 1 | 1 | 2017 | anecdote |

La plupart de ces fils sont des rapports de bogue écrits par des développeurs ou intégrateurs, en anglais seulement. Aucune voix française ni arabe.

## Ce que disent les sources

1. L'unité de « quoi faire » d'Odoo est l'activité datée, attachée à un enregistrement (R9-01).
2. La liste consolidée est derrière une horloge d'en-tête, par application, avec retard / aujourd'hui / à venir et trois couleurs (R9-02, 03, 04).
3. Les to-dos personnels sont un second objet, distinct de l'activité ; la confusion existe (R9-06, 07, 48).
4. Il n'y a pas un seul mécanisme d'approbation : application Approvals, règles Studio sur boutons, et des écrans propres aux frais et aux congés (R9-09, 14, 21, 25).
5. Approvals a une vue « à examiner » limitée aux demandes dont on est approbateur (R9-10) ; les congés se traitent en ligne dans la liste (R9-26).
6. Studio prévient l'approbateur par une activité : la file d'attente rejoint donc la liste d'activités (R9-14, 02). Ce rapprochement est une déduction de ma part.
7. Refus : bouton dédié partout ; motif demandé explicitement dans les frais (R9-23) ; les pages Approvals, Studio et congés lues n'en parlent pas (R9-12).
8. Délégation décrite pour les règles Studio seulement (R9-17), pas dans la page Approvals ni congés lues.
9. L'approbation en lot est documentée pour les frais (R9-24), pas dans les autres pages lues.
10. Retirer / révoquer une décision est prévu (R9-13, 18).
11. Les pages lues sur les approbations ne mentionnent pas le mobile (pages R9-09 à 27).
12. Les défauts rapportés portent sur la cohérence : bouton visible alors que l'action échouera, compteur ou file qui ne correspond pas (R9-29 à 38).
13. La documentation utilisateur lue ne décrit pas le menu d'accueil (R9-08).

## À garder / à éviter

**Odoo (éditeur)**
- À garder : trois tranches retard/aujourd'hui/à venir (problème : trier l'urgence) ; vue limitée à ce que je dois décider (ne pas chercher dans tout) ; motif au refus (le demandeur sait pourquoi) ; délégation avec date de fin (absence) ; décision en ligne et en lot (volume) ; retrait d'une décision (erreur).
- À éviter : plusieurs surfaces d'approbation au comportement différent (liste et fiche montrent des boutons différents, R9-29) ; bouton cliquable par un non-autorisé qui ne répond que par une erreur (R9-15) ; deux notions voisines aux noms proches (R9-06, 48).

**OCA base_tier_validation**
- À éviter : compteur qui inclut des pièces annulées (R9-36) ; validations restant « en attente » après un rejet (R9-35) ; règle de contournement sans bouton visible pour le dirigeant (R9-34).

## Contre-argument

- Contre « arriver sur la grille d'applications » : un mainteneur OCA doute (R9-44) et un utilisateur vit le renvoi forcé vers la grille comme une régression (R9-45).
- Contre « les approbations Odoo sont peu fiables » : les fils sont des bogues isolés, plusieurs sur des cas particuliers, et R9-33 venait d'un comportement voulu (droits de manager). Aucune source lue ne mesure la satisfaction.

## Zones minces (non établi)

- Ce que l'on voit à l'ouverture d'Odoo (menu d'accueil, pastilles, tableau de bord) : non trouvé dans les pages 18.0 lues. Les branches 17.0 et master n'ont pas été lues (sauf la liste du dossier `essentials` de master, identique). À établir : code `web_enterprise` (privé) ou captures de la doc « getting started ».
- Approbation des commandes d'achat (montant minimal, état « To Approve ») : absente de `rfq.rst` et `manage.rst` 18.0. Un résultat de recherche la signale dans des docs odoo.com anciennes (extrait seul, hôte non lisible) ; non retenue.
- Approbations sur mobile, vue mobile de l'approbateur : rien lu.
- Plaintes sur le motif de refus, la délégation ou la notification de l'approbateur : les requêtes `is:issue approver notification` (odoo/odoo) et `is:issue comment reject reason` (server-ux) rendent 0 ; cela ne prouve pas l'absence du problème.
- `is:issue activity overdue systray` : 0 résultat. La recherche `approval` rend 77 issues ; seule la première page (25 titres) a été vue, et les issues nommant l'application Approvals (#294564, #293512, 2026) n'ont pas été ouvertes.
- Forum officiel odoo.com (là où s'expriment les utilisateurs finaux) : hôte non accessible depuis cette session.

## Sources qui ont refusé

Aucune page `github.com` n'a refusé. Les hôtes autres que `github.com` n'ont pas été essayés (règle du tour 2).

## Compte

- Recherches : 2 / 8. Appels d'outils : environ 70 / 80.
- Pages lues : environ 65 (docs, listes de dossiers, résultats de recherche d'issues, fils).
- Points : 50 — E 29 (R9-01 à 28, R9-46), U 21, T 0, P 0 (le numéro R9-47 est inutilisé).
- Langues : anglais seulement.
