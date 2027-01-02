# Notifications : demandes à Chantiers, Achats de chantier et Outillage

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T13 | `services.py:4910` | « Intervention replanifiée — #44 », date absente | Le client et le chantier à la place du numéro ; ne rien envoyer sans nouvelle date |
| T14 | `services.py:6534, 6447` | « Pose atteint », « tranche non encore facturée » | « Pose terminée », « La tranche Solde est à facturer. » |
| T15 | `services.py:7445` | « réquisition » (l'écran dit « demande d'achat ») | « demande d'achat » |
| T32 | `tests_acht75_notification_calibration.py:97` | Ce test donne la calibration à un compte sans rôle. Depuis que l'outillage exige « installation_voir » (ce207fc65f6), ce compte ne reçoit plus rien et le test échoue | Donner au compte d'essai un rôle avec « installation_voir » |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| A-06 | moyenne | pose déplacée du mercredi au jeudi : le technicien n'en est pas averti | prévenir le technicien quand la date ou l’heure de sa pose change |
| A-07 | faible | « Intervention assignée — #2 … Prévue le 2027-01-06 » : numéro interne et date brute | le client et la référence du chantier, la date en JJ/MM/AAAA |
| A-08 | moyenne | le chantier né d'un devis accepté prend le commercial comme technicien responsable | ne pas inscrire un commercial comme technicien ; laisser « à désigner » |
| A-09 | faible | la décision d'achat est annoncée par la vue et non par `decider_demande_achat` : une autre porte d'entrée l'oublierait | émettre depuis `decider_demande_achat` |
| A-14 | à vérifier | le Magasinier reçoit un refus (403) en créant une demande d'achat : voulu ? | dire si le Magasinier doit pouvoir demander un achat |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.

## Accès à date de fin (ajouté le 02/01/2027, critique de la pull request 1836)
Un compte dont la date « Accès jusqu'au » est passée reste `is_active`. `notify` ne lui envoie plus rien hors de l'application, mais le module qui l'a choisi ne prévient personne d'autre. **Demandé** : lire `authentication.selectors.peut_se_connecter(compte)` à la place d'`is_active`, et prendre le repli déjà prévu quand il rend faux.

| N° | Gravité | Où |
|---|---|---|
| CHA-F1 | moyenne | `services.py:4870, 4910, 6360`, `gps_tracking_service.py:271`, `livraison_client_notify.py:46`, `demande_lien.py:85` : intervention, livraison ou demande de lien confiée à une personne partie |
