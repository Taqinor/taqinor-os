# V2. Contre-vérification des constats de la lane I3

Lecture du code de la branche `l5-sav/campagne` (b3a78276b6). Aucun fichier produit modifié.
**Ce qui a été exécuté** : les fonctions pures de `ticketsLogique.js` sous Node, et le calcul des paliers de rôle.
**Ce qui ne l'a pas été** : aucun test vitest (`frontend/node_modules` absent), aucun test Django (pas de base), aucun écran ouvert.
Chemins : S = `backend/django_core/apps/`, F = `frontend/src/`. Les tailles sont des ordres de grandeur.

| N° | Verdict | Classe | Test existant à compléter | Taille |
|---|---|---|---|---|
| XS-S6 saisies non enregistrées à la clôture | **CONFIRMÉ**, et un peu plus grave | CI | `F/pages/sav/TicketsPage.asav54.test.jsx` | 10 à 15 l. |
| XS-S3 pas de filtre « en retard » | **CONFIRMÉ** sur `/sav` | ÉCRAN | `F/features/sav/ticketStatuses.test.mjs`, `F/pages/sav/TicketsPage.test.jsx` | 40 à 80 l. |
| XS-S5 18 clics pour clôturer | **PARTIEL** : compte exact, phrase trompeuse | ÉCRAN | `F/components/sav/TicketClotureWizard.test.jsx` | 100 à 200 l. |
| XS-S11 lot sans date ni technicien absent | Date **CONFIRMÉ** ; technicien **PARTIEL** | ÉCRAN | `S/sav/tests_zsav10.py`, `F/pages/sav/TicketsPage.test.jsx` | 30 à 50 l. écran, 25 à 40 l. serveur |
| XS-F16 deux tickets pour la même panne | Doublon **CONFIRMÉ** ; refus de fusion **déjà corrigé** | ÉCRAN | `F/features/uxviews/quickcreate/TicketQuickCreateModal.test.jsx` | 25 à 40 l. |
| XS-S10 chiffres du cockpit vers page refusée | **CONFIRMÉ** | CI | `F/pages/sav/SavCockpitPage.test.jsx` | environ 10 l. |
| XS-F7 lien et « en retard » | **PARTIEL** : notifications déjà corrigées, « Ma file » encore fausse | CI | `S/records/tests_vx214_kinds_execution.py` | 10 l. |

**À savoir avant de coder.** La garde `scripts/forme_code/fichier_mur.py` (seuil : 2 000 lignes) bloque aussi
`F/pages/sav/TicketsPage.jsx` (2 131 lignes) et `S/sav/selectors.py` (2 119), pas seulement `views.py` et `services.py`.
Une ligne nette en plus y est refusée, sauf budget écrit dans une tâche cochée. S6, S3, S11 et F7 sont concernés :
mettre le code neuf dans `ticketsLogique.js`, `useChampsFiche.js`, `ticketStatuses.js` ou un module voisin.

## XS-S6 : CONFIRMÉ (CI)
- **Chemin.** `F/pages/sav/TicketsPage.jsx:506-514` : si le statut choisi est Résolu ou Clôturé et que cause et remède ne sont
  pas tous deux remplis, `save()` ouvre l'assistant puis sort. L'envoi des champs (l. 524) n'est jamais atteint.
- L'assistant n'envoie que cause, remède et canal (`F/components/sav/TicketClotureWizard.jsx:119-130`). « Clôture rapide »
  (l. 105-110) n'envoie que le changement de statut.
- À la fin, l'écran dit « Ticket mis à jour » (`TicketsPage.jsx:1450-1456`) sans renvoyer la fiche.
- **Saisies concernées** : type, priorité, description, garantie, équipement, technicien, instructions, et la cause ou le
  remède choisi seul (`ticketsLogique.js:151-165`).
- **Nuance.** La saisie reste affichée (`champsRelus`, l. 170) et la fiche reste marquée « modifiée ». Un second « Mettre à
  jour » l'envoie. Elle est perdue si l'on croit le message et que l'on quitte malgré l'avertissement de sortie.
- **Plus grave, exécuté sous Node.** Fiche : priorité urgente, cause 12 seule. Assistant : cause 11, remède 21. Après relecture, le
  second « Mettre à jour » enverrait `{ priorite: 'urgente', cause: 12 }` : il écrase la cause choisie dans l'assistant.
  Origine : l'assistant part de la cause du serveur (l. 54-56), pas de celle de la fiche.
- **Correctif.** Enregistrer les champs changés avant d'ouvrir l'assistant, seulement s'il y en a, et lui passer la cause et le
  remède de la fiche. Le test existant attend « résoudre » puis « champs » quand rien d'autre n'a changé : garder cet ordre.

## XS-S3 : CONFIRMÉ (ÉCRAN)
- Les filtres de `/sav` sont : texte, statut, type, priorité, technicien, garantie, ouverts ou tous, annulés, urgent sous garantie
  (`F/features/sav/ticketStatuses.js:91-101`). Ni retard, ni attente client. Les vues enregistrées reprennent ces filtres, donc pas le retard.
- Les compteurs en tête sont par statut (`TicketsPage.jsx:1653`). La colonne SLA se trie, mais ne se filtre pas (l. 1864-1886).
- **Ce qui existe ailleurs.** `/sav/action-requise` : à répondre, à planifier, à relancer, à clôturer. « À relancer » veut dire
  « moitié du délai passée », pas « en retard » (`S/sav/selectors.py:1199-1257`). Le rapport SLA a un nombre de retards par
  équipe, non cliquable. Ces deux pages sont réservées aux responsables et administrateurs.
- **Source du retard côté serveur.** Une seule définition : `S/sav/selectors.py:1155 ticket_en_retard_sla`. Le ticket servi porte
  `sla_breach`, rafraîchi à l'écriture et par un balayage planifié. Le filtre doit lire ce champ.
- **Ne pas s'appuyer sur la colonne.** L'étiquette d'échéance et le tri recalculent le retard en jours dans le navigateur
  (`ticketsLogique.js:112-141`). Exécuté : un ticket dû aujourd'hui, déjà en retard pour le serveur (délai en heures), sort
  `depasse: false` et clé de tri 0. Il porte à la fois « SLA dépassé » et « à résoudre aujourd'hui », et n'est pas en tête du tri.

## XS-S5 : PARTIEL (ÉCRAN)
- **Recompte.** Ouvrir 1, photo 1, pièce 3, compte rendu 2, statut 2, « Mettre à jour » 1, cause 2, remède 2, « Suivant » 1,
  « Résoudre » 1, générer puis copier le lien 2. Total **18**. Le compte est exact pour ce scénario complet.
  Règles d'I3 : une liste vaut 2 clics, le choix du fichier dans le système n'est pas compté.
- **Ce qui est faux** : « clôturer demande 18 clics ». Le minimum obligatoire est **5** (ouvrir 1, statut 2, « Mettre à jour » 1,
  « Clôture rapide » 1). Avec cause et remède : **10**.
- **Ce qui manque au compte.** Le parcours s'arrête à « Résolu ». « Clôturé » n'est permis que depuis « Résolu »
  (`S/sav/machine_etats.py::_transitions`) : 3 clics de plus. Partir de « Nouveau » en ajoute encore 3 (passer « En cours »).
- Les sections de la fiche sont ouvertes par défaut (`F/pages/sav/SavCommun.jsx:24`) : rien à ajouter pour les déplier.
- Phrase proposée : « Clôturer avec photo, pièce, compte rendu et message demande 18 clics répartis dans la fiche ; 5 au minimum ».

## XS-S11 : date CONFIRMÉ, technicien PARTIEL (ÉCRAN)
- **Date.** Les actions de lot sont technicien, priorité, annuler et copier (`TicketsPage.jsx:2094-2116`), plus statut et note.
  Le serveur n'accepte que technicien, priorité, statut, annuler (`S/sav/views.py:1474-1481`). La date se pose ticket par ticket (l. 1458).
- **Technicien.** La liste vient des tickets chargés (`TicketsPage.jsx:1638-1646`). Ce n'est pas « la page » : l'écran charge tous les
  tickets visibles, clos compris. Il manque seulement celui qui n'a encore aucun ticket visible, par exemple un nouveau.
- À l'inverse, un technicien parti reste proposé s'il a d'anciens tickets. Le serveur accepte tout compte de la société (l. 1562-1569).
- **Piège.** `/crm/assignable-users/` semble prêt à l'emploi, mais sa garde exige un droit du module CRM
  (`S/crm/referentiels_views.py:347`, `authentication/permissions.py:155-161`). Calculé : le rôle « Technicien responsable » n'en a
  aucun, alors qu'il a le droit de réassigner un ticket. Il faut une liste servie par le SAV.

## XS-F16 : doublon CONFIRMÉ (ÉCRAN), refus déjà corrigé
- `TicketQuickCreateModal.jsx:33-50` contrôle le client et la description, puis crée. Aucune lecture des tickets ouverts du client.
- Même absence aux trois autres portes : `F/pages/sav/EquipementsPage.jsx:192`, `F/pages/sav/TicketCalendarView.jsx:138`,
  `F/pages/installations/InstallationDetail.jsx:628`.
- `similaires` ne répond pas au besoin : tickets résolus seulement, et après création (`S/sav/views.py:1614-1630`).
- **Déjà là.** La liste des tickets accepte `?client=` et rend par défaut les ouverts non annulés (`S/sav/views.py:1031-1046`) :
  aucun serveur à écrire. Elle respecte la portée : un ticket hors de la portée de l'utilisateur ne sera pas signalé.
- **Refus de fusion** : déjà corrigé par `d21c1bbdb0`, il cite la référence de la facture. À retirer de la liste.

## XS-S10 : CONFIRMÉ (CI)
- Les quatre chiffres mènent à `/sav/action-requise` sans regarder le rôle (`F/pages/sav/SavCockpitPage.jsx`, `stats`), et le raccourci
  « Rapport SLA SAV » est toujours affiché. Le cockpit est ouvert à tous (`F/features/sav/module.config.jsx:106, 123`), ces deux
  pages non (l. 129, 131). La garde d'écran renvoie vers `/403` (`F/router/index.jsx::roleLoader`).
- **Qui est touché.** Le rôle « Technicien » : palier d'écran « normal » (calculé), mais le serveur lui sert bien les chiffres car il a
  `sav_gerer` (`S/sav/urls.py:119-124`). Il voit donc les nombres et se fait refuser au clic.
- **Deuxième cas, non dit par I3.** Un compte en lecture seule est refusé aussi par le serveur : le cockpit lui affiche une erreur
  à la place des chiffres.
- « Contrats » et « Garanties fournisseur » sont réservés dans le menu (l. 109-110), mais leurs routes sont ouvertes (l. 126-127) :
  pas de page refusée ici.
- **Correctif.** Pour un rôle normal, chiffres sans lien (ou vers `/sav`) et raccourcis réservés masqués. Le test n'a pas de
  magasin de session : utiliser `F/pages/sav/__tests__/permissionsMock.js`.

## XS-F7 : PARTIEL (CI)
- **Déjà corrigé** : les notifications SAV, par `b6a7a9ba76`. Elles passent par `LIEN_TICKET = '/sav?id={}'`.
- **Encore faux : « Ma file »**, `S/sav/selectors.py::affectations_pour`.
  - l. 1464 : le lien est `/sav`, donc la liste et pas le ticket. L'écran suit ce lien tel quel (`F/pages/activities/MesActivitesPage.jsx:512-513`).
  - l. 1451-1457 : l'échéance affichée est la date d'ouverture. Un ticket ouvert hier sort « En retard », quel que soit son délai.
  - l. 1445-1447 : les tickets annulés ne sont pas écartés (`annule` est un drapeau à part du statut).
- **Même lien `/sav`** pour une activité ou une mention posée sur un ticket : `S/records/views.py:863` et `:901`, `S/records/services.py:341`.
- **Correctif.** Lien `LIEN_TICKET`, échéance `sla_due_at_effectif()`, retard `ticket_en_retard_sla()`, filtre `annule=False`. Sans
  échéance : ni date, ni « En retard ». Aucun test actuel ne vérifie ce lien ni ce retard.
- **Test rouge.** Ticket ouvert hier, échéance dans 5 jours : attendu « pas en retard », lien `/sav?id=<n°>` ; ticket annulé absent.

## Optionnel (hors des sept constats)
- `cloturerSansFacture` (`TicketsPage.jsx:552-572`) n'envoie pas non plus les champs. Si le refus « non facturé » vient de
  l'assistant, c'est le même défaut que S6 : à couvrir par le même correctif.
