# Contre-vérification B2 — reste de R3 (agent neuf, 01/01/2027)

Portée : onze points de `R3-boites-approbation.md` non rouverts par le premier vérificateur, plus la recherche d'un
correctif sur la page du point R3-50. Pages lues avec `WebFetch` ; les deux PDF ont été lus dans la copie
enregistrée par `WebFetch` (aucun autre accès réseau). Aucune commande git, aucune recherche web.

## Verdicts

| id | catégorie | verdict | ce que la page dit | écart éventuel |
|---|---|---|---|---|
| R3-04 | constat principal (8) | CONFIRME | "In My Inbox, substitution rules can be created for planned or unplanned absences." (p. 15) ; tableau Substitutes / Task Group / Start Date / End Date (p. 16 et 20) ; document daté du 2 février 2017 (p. 2). | Aucun. |
| R3-14 | constat principal (1) | CONFIRME | "If your administrator has enabled email approval response, you can approve or reject approval requests by responding to the email notification." Six mots admis en 1re ligne, commentaire en 2e ligne. "Last updated: July 1, 2015". | Aucun. « Fonction ancienne » est une lecture de la date. |
| R3-28 | constat principal (1) | CONFIRME | "Spendesk allows managers to approve or deny purchase requests directly in Slack" ; "Approvals completed in Slack are recorded in Spendesk for compliance and reconciliation". Rien sur un motif au refus. | Aucun (page de l'éditeur, non datée). |
| R3-30 | constat principal (6) | CONFIRME | "Hold: Temporarily delay approval of the individual expense if more information is needed." Page non datée. | Aucun. Détail absent du point : "Select Hold and enter a reason" (la mise en attente demande un motif). |
| R3-53 | chiffre / constat principal (2) | CONFIRME | Fig. 1 (p. 6) : tuile « My Inbox » avec compteur 5. Fig. 2 (p. 7) : lignes titre, demandeur, priorité ; détail « Created on 24.01.2017 » avec icônes notes, pièces jointes, liens, historique ; boutons Approve, Reject, Claim, Forward, Suspend, Open Task. | Aucun. À noter : le détail de la capture demande de joindre une pièce expliquant le motif en cas de refus ; le point n'en parle pas. |
| R3-55 | constat principal (4) | PARTIEL | Titre et symptôme : "Mass action and approval not available in My Inbox" ; "Mass approval/rejection is not available in My Inbox Fiori application." « massAction=false » et « Scenario config-Enable Quick approve indicator('X' enabled) » figurent dans les mots-clés. Le reste demande une connexion. | Tient : le bouton de masse peut manquer. Les deux réglages sont nommés seulement dans les mots-clés ; la cause et le lien « selon la configuration » ne sont écrits dans aucun passage visible (déduction). |
| R3-57 | échantillon (cité au « À éviter ») | CONFIRME | "Only submitted requests that the user is assigned as an approver for appear in the Approvals to Review dashboard" ; "All approvals awaiting action by the user appear alphabetically in a default list view." Aucun motif mentionné au refus. | Aucun. La page ne dit pas sur quel champ porte l'ordre alphabétique. |
| R3-61 | constat principal (11) | CONFIRME | "An email approval request can only be processed once. If another user has responded to the approval request before you do, you'll get an error." ; "Approvers must have the “API Enabled” system permission". | Aucun. |
| R3-63 | constat principal (1, 11) | CONFIRME | "After the approval is made, the email body automatically updates [...] It updates to ensure that you don't approve or reject multiple times." Page à jour au 27/10/2026. | Aucun. |
| R3-66 | constat principal (10) | CONFIRME | "You can send a follow-up notification from the Sent list in the Approvals hub" ; "Notifications are sent to any recipients who have yet to respond." Page non datée. | Aucun. « Par le demandeur » se déduit de la liste « Sent » (pas écrit mot pour mot). |
| R3-77 | chiffre / voix d'utilisateur (anecdote) | CONFIRME | Ashley Cave, 03/12/2025 : "There is a need to upload existing files (tens of thousands) that are already approved into the document library as a one-off import" ; "There is no method to approve in bulk files added to a document library using the new Approvals that go via Teams." | Aucun. Un seul auteur : anecdote, comme le dit R3. |

## R3-50 : correctif signalé par la page

Oui. La page PMC5387195 porte : "This article has been corrected. See BMC Med Inform Decis Mak. 2019 Nov 18;19:227."
La notice (https://pmc.ncbi.nlm.nih.gov/articles/PMC6859609/, doi 10.1186/s12911-019-0971-0) a été lue : **2019**,
objet = **affiliation d'un auteur** (l'article disait à tort que Dr Ancker était rattachée à la Tehran University of
Medical Sciences). La notice ne mentionne aucun changement de résultat ni du chiffre de 30 % (elle ne dit pas non
plus explicitement que les résultats sont inchangés). R3 ne mentionne pas ce correctif ; une ligne « correctif 2019,
affiliation seulement » suffit. La page de l'article redit bien "dropped by 30% for each additional reminder received
per encounter", 112 soignants, 10/04/2017.

## Comptes

R3 (onze points) : CONFIRME 10 ; PARTIEL 1 ; FAUX 0 ; ILLISIBLE 0 ; SANS-SOURCE 0.

## Constats principaux touchés

- R3-55 (constat 4, « le lot est cadré : [...] activable par configuration », et le « À éviter : fonctions qui
  disparaissent selon la configuration »). Ce qui reste : SAP publie un article sur l'absence des actions de masse
  dans My Inbox, indexé avec « massAction=false » et « Quick approve ». L'explication par la configuration est une
  déduction à partir de mots-clés, pas un texte lu.

## Sources refusées

Aucune. Article SAP 3130484 : aperçu public seulement (texte complet réservé aux comptes connectés, non contourné).

## Textes adressés aux agents

Aucun remarqué dans les pages lues.

## Points non vérifiés

Aucun des onze. PDF SAP : pages 1 à 10 et 15 à 20 lues sur 27 (le reste n'était pas nécessaire aux points R3-04 et
R3-53).
