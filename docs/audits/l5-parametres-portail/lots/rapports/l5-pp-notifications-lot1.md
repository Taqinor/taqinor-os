# Notifications, lots 1 et 2 — rapport (01/01/2027)

Branche `l5-pp/notifications-lot1`, base `origin/main` 0bf8ae9939e. Aucune pull request, rien sur un serveur.

| Tâche | État | SHA | Preuve |
|---|---|---|---|
| NT-01 ticket SAV confié | fait | 50622b38dad | `tests_signals.TicketConfieTests` |
| NT-02 tâche confiée | pas fait : CHEVAUCHEMENTS la donne à Tâches (TT-66) | | |
| NT-03 « @collègue » dans une note de lead | fait | c8c2de52922 | `CitationNoteLeadTests`, `ContextRail.test.jsx` |
| NT-04 jamais son propre geste | fait | 7e659f5c475 | `SonPropreGesteTests` |
| NT-05 devis accepté : les personnes du dossier | fait | b2f82b3a36d | `DevisAccepteTests` |
| NT-06 personnes liées par défaut + D-PP-7 | fait | 1865842e381, c1a3bf639db | `DestinatairesLiesTests`, `ResumeDuDirecteurTests` |
| NT-07 droit de voir, compte d'approbations à soi | fait | 0414cffd492 | `DroitDeVoirTests` |
| NT-08 aucun lien mort | fait | 6c1062efdda, 388b1e4cd72 | `LiensVersUnEcranTests`, `ClientList.test.jsx` |
| NT-09 une destination, ou quoi faire | fait | fbee8a9909b | `LienServiTests`, `NotificationBell.test.jsx` |
| NT-10 portail : le bon onglet | fait (l'onglet, pas la ligne) | 0e166e4d1c6 | `test_aud525…`, `DemandesTicketPortailAdmin.test.jsx` |

cba9d638b1f adapte les tests de cinq autres modules aux nouvelles règles (rôles d'essai sans droit de lecture, auteur seul destinataire).
**D-PP-7.** Chez le Directeur, approbations, mentions, passations et alertes de sécurité sonnent ; le reste attend le résumé de 7 h 30. Une règle de routage, ou le résumé coupé, fait sonner à nouveau. Le résumé ne part pas les jours non ouvrés : les lignes attendent le suivant.
**Base.** Deux migrations additives : 0080 (un type) et 0081 (`Notification.au_resume`, faux par défaut).
## Contrôles
- Django : 8 714 tests (notifications, CRM, portail, comptes, administration), 12 rouges, les 12 mêmes sur `main` ici (pas de stockage de fichiers, base d'essai sans migrations).
- 262 fichiers de test des autres modules qui parlent de notifications : 88 rouges, dont 69 aussi sur `main` ; les 19 dus au lot sont corrigés et rejoués.
- vitest `crm/workspace` : 1 023 sur 1 023 ; cloche, portail, clients : 275, un rouge corrigé et rejoué. eslint et flake8 propres.
- `backend-lint-fast` : 59 gardes sur 59. `stage-names` : 7 rouges au premier passage, 5 corrigés ; restent `test_ci_guards` (1, rouge aussi sur `main`) et `test_nightly_qa_scripts` (pas de PowerShell ici).
- import-linter 23 sur 23, `makemigrations --check` vide, OpenAPI `--strict` sans avertissement, forme du code OK.
## Pas lancé
Suites complètes des autres modules, vitest hors des dossiers touchés, parcours sur un vrai écran, contrôle du proxy (Docker).
## Hors des fichiers du lot
- CRM : `leads_socle`, `leads_notifications`, `cadence_signaux`, `visites`, `clients_pilotage`, `collegues` (destinataires). Stock : le lien de deux envois.
- SAV, installations et API émettent encore d'anciennes adresses : corrigées à l'affichage, émetteurs intacts.
- GED : deux alertes de sécurité n'ont pas de lien ; l'émetteur doit le poser.
- Le badge compte ce que la personne peut décider ; la page Approbations montre toujours tout.
## Questions au fondateur
1. Stock bas ne va plus qu'au Directeur, donc dans son résumé. Qui d'autre doit le recevoir (une règle de routage suffit) ?
2. Les alertes « concurrent suspect » et « appareil partagé » sont aussi dans son résumé. Doivent-elles sonner ?
3. Un compte limité n'a aucune page pour voir ses sessions : l'alerte lui dit quoi faire, sans lien. Faut-il cette page ?
