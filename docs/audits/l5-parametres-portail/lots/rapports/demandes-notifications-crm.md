# Notifications : demandes à CRM

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T1 | `webhooks.py:2717` | « ⚠ Lead site web non mappé… Un payload du site web (#9) n'a pas pu être converti en lead (ValueError) » | « Une demande du site n'a pas pu être lue. Ouvrez-la pour créer le prospect. » |
| T2 | `leads_score.py:203` | « Lead MQL : X… a franchi le seuil MQL (score 90) » | « X est prêt à être appelé : son intérêt est élevé. » |
| T3 | `management/commands/recycler_leads_non_travailles.py:141` | « dépasse le SLA de première prise de contact » | « attend un premier contact depuis plus longtemps que prévu » |
| T4 | `cadence_filet.py:1156, 1185` | « Acompte non reçu à J+14 », sous le type « Devis accepté » | « Acompte attendu depuis 14 jours » ; un type à part, pour pouvoir le régler sans toucher aux devis acceptés |
| T5 | `cadence_signaux.py:831`, `management/commands/escalader_rappels_demandes.py:108` | « ☎ … a demandé un RAPPEL téléphonique (pas une réponse WhatsApp) », « Rappel non actionné » | Sans signe ni majuscules : « X demande qu'on l'appelle », « X attend toujours votre appel » |
| T6 | `visites.py:839, 850, 951, 963` | « 🔴 », « (fiche #416) », « Signal FAIBLE : au Maroc une IP… » | Le nom du prospect sans numéro de fiche ; « même connexion Internet » à la place d'« adresse IP » |
| T7 | `visites_rdv.py:605` | « via le lien de réservation (RDV #1) » | Retirer « (RDV #1) » |
| T8 | `cadence_reponses.py:226, 1688`, `management/commands/bilan_hebdo_relances.py:117` | « relances héritées » ; des tirets seuls quand une valeur manque | « relances reprises » ; « pas encore mesuré » |
| T27 | `tests_crx27_notifications_dediees.py:52` | Le test fige le libellé « Lead non contacté (SLA) » : c'est le seul libellé laissé avec « SLA » | Accepter « Lead pas encore contacté », que ce module posera alors |
| T30 | `receivers.py:890` | « Intérêt signalé — salle de vente « … » (#6) » | Retirer le numéro |
| T31 | `management/commands/escalader_premier_contact.py:278` | « attend depuis 120 min ouvrées » | « attend depuis 2 h de travail » |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| A-02 | moyenne | « attend depuis 6180 min ouvrées », « dépasse le SLA », « 6 relance(s) », « 5 minute(s) ouvrée(s) » : ni un langage de commercial, ni une durée lisible | « attend depuis 2 h », « 6 relances », « 5 minutes de travail » |
| A-03 | moyenne | « Aucune relance due aujourd'hui » part comme une alerte, et attend dans « À faire » | ne rien envoyer quand il n’y a rien à faire |
| A-04 | moyenne | le Directeur reçoit la ligne groupée « 4 prospects attendent » et une ligne par prospect | une seule des deux |
| A-05 | moyenne | un prospect retiré affiche « introuvable : il a peut-être été supprimé » (`avant-com-tel-prospect-retire.png`) | dire « ce prospect ne vous est plus confié » |
| CRM-1 | moyenne | `dispatch.py:614` : les responsables prévenus de la file « À prendre » sont choisis par l’ancien champ `role_legacy` : un Directeur dont ce champ a vieilli n’est pas prévenu | choisir par `core.passe_outre.est_directeur` ou par le droit du rôle |
| CRM-2 | grave | `receivers.py:446` : envoyer un devis n’horodate pas le premier contact : un prospect à qui la commerciale vient d’envoyer son devis déclenche « attend depuis 5 min » cinq minutes après (semaine d’essai, mardi 10:20 puis 10:25, sur la cloche, le téléphone et l’e-mail) | compter l’envoi d’un devis (e-mail ou WhatsApp) comme une tentative, comme un message écrit |
| CRM-3 | moyenne | `management/commands/escalader_premier_contact.py:276` : quatre prospects confiés ensemble donnent quatre alertes à la même minute chez la commerciale, quand le Directeur en reçoit une seule | une ligne « 4 prospects attendent » pour elle aussi ; la cloche, le téléphone et l’e-mail les regroupent déjà de leur côté |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.

## Accès à date de fin (ajouté le 02/01/2027, critique de la pull request 1836)
Un compte dont la date « Accès jusqu'au » est passée reste `is_active`. `notify` ne lui envoie plus rien hors de l'application, mais le module qui l'a choisi ne prévient personne d'autre. **Demandé** : lire `authentication.selectors.peut_se_connecter(compte)` à la place d'`is_active`, et prendre le repli déjà prévu quand il rend faux.

| N° | Gravité | Où |
|---|---|---|
| CRM-4 | grave | `leads_socle.py:76, 79` `personnes_liees_au_lead` : la demande d'un client arrive à un commercial parti, et à personne d'autre |
| CRM-5 | moyenne | `receivers.py:884` (sans repli), `cadence_filet.py:1199`, `visites_rdv.py:670`, `visites.py:735`, `dispatch.py:110, 121, 140, 339, 386, 614, 686` (un prospect peut encore lui être confié) |
