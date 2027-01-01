# I3 - Les 3 gestes principaux (comptés dans le code, aucune durée estimée)

## Règles de comptage
- Une liste déroulante = 2 clics. Un champ de texte pris à la souris = 1 clic. Le sélecteur de fichiers du système n'est pas compté.
- « Appels » = requêtes réseau visibles dans le code. « ≥ » = minimum.
- Racine des ancres : `frontend/src/`. `TP` = `pages/sav/TicketsPage.jsx`.

## Geste 1 - Appel « mon onduleur est en panne » : ouvrir un ticket (client existant)

| Étape | Écran, ancre | Champs | Clics | Dialogues | Clavier | Appels |
|---|---|---|---|---|---|---|
| Ouvrir `/sav` | `TP::TicketsPage` | 0 | 0 | 0 | non | liste des tickets |
| « Nouveau ticket » (droit `sav_gerer`) | `TP::TicketsPage` | 0 | 1 | 1 | non | 0 |
| Chercher et choisir le client (curseur déjà placé) | `features/uxviews/quickcreate/TicketQuickCreateModal.jsx::TicketQuickCreateModal` | 1 obligatoire | 1 | 0 | nom ou ICE | ≥1 recherche |
| Type (valeur par défaut) | idem | 1 facultatif | 0 (2 si changé) | 0 | non | 0 |
| Décrire la panne | idem | 1 obligatoire | 1 | 0 | texte | 0 |
| « Créer » | idem | 0 | 1 | 0 | non | 1 POST |

**TOTAL : 3 champs (2 obligatoires, 1 facultatif), 4 clics (6 si type changé), 1 dialogue, ≥2 appels (hors chargement de la liste).**

Après « Créer » : un message « Ticket créé. » et la fenêtre se ferme. Le ticket n'est pas ouvert.

Pour ajouter priorité et technicien : ouvrir la ligne (1), priorité (2), technicien (2), « Mettre à jour » (1), soit **+6 clics**, ≥9 lectures à l'ouverture de la fiche, puis 1 PATCH (`TP::save`).

**Ce qui coûte le plus**
1. Priorité et technicien ne sont pas dans la fenêtre : il faut retrouver le ticket et le rouvrir.
2. Aucun rappel des tickets déjà ouverts ni du matériel du client pendant la saisie.
3. Le type est proposé mais la priorité ne l'est pas, alors que l'appel est souvent urgent.

**Impossible sans quitter la page (ou pas du tout)**
- Créer un client qui n'existe pas : aucun bouton dans la fenêtre.
- Choisir le chantier ou l'onduleur : absents de la fenêtre. Dans la fiche, le chantier est en lecture seule et la liste d'équipements vient du chantier (`TP::TicketDetailCorps`). Un autre moyen de rattacher le chantier n'a pas été cherché côté serveur ni ailleurs.
- Chercher par numéro de téléphone : le champ annonce « Nom ou ICE » ; la recherche par téléphone côté serveur n'a pas été vérifiée.

## Geste 2 - Trier le jour : retard, technicien, date, statut (un ticket)

| Étape | Écran, ancre | Champs | Clics | Dialogues | Clavier | Appels |
|---|---|---|---|---|---|---|
| Repérer les retards : trier la colonne SLA (pas de filtre) | `TP::TicketsPage` | 0 | 1 à 2 | 0 | non | liste des tickets |
| Ouvrir le ticket | `TP::TicketDetailCorps` | 0 | 1 | 0 (1 tiroir sous 1280 px) | J/K, Entrée possibles | ≥9 lectures |
| Choisir le technicien | idem | 1 facultatif | 2 | 0 | non | 0 |
| Saisir la date prévue d'intervention | idem, section « Interventions » | 1 facultatif | 1 | 0 | date | 0 |
| « Ajouter une intervention » | `TP::addIntervention` | type et date déjà remplis | 1 | 0 | non | 1 POST + 2 relectures |
| Passer le statut à « Planifié » | idem | 1 facultatif | 2 | 0 | non | 0 |
| « Mettre à jour » (tout en bas de la fiche) | `TP::save` | 0 | 1 | 0 | non | 1 PATCH + 1 action de statut + relectures |

**TOTAL : 3 champs (0 obligatoire), 9 à 10 clics, 0 dialogue en grand écran, ≥3 écritures et ≥10 lectures.**

Variantes réelles :
- « Planifier une intervention en un clic » (`TP::TicketDetailCorps`) : 1 clic, passe un ticket nouveau en Planifié. Il reprend le technicien et la date de tournée du ticket (`apps/installations/services.py::creer_intervention_depuis_ticket`). Un ticket d'appel n'a pas de date de tournée : l'intervention naît sans date. Refusé sans chantier.
- Affectation en lot : cocher, puis « Assigner à … ». Seuls les techniciens déjà présents sur les tickets chargés sont proposés.
- Calendrier : glisser une carte change la date, mais seuls les tickets déjà datés y figurent (`pages/sav/ticketCalendarUtils.js::groupTicketsByDate`).

**Ce qui coûte le plus**
1. Pas de vue « en retard aujourd'hui » : il faut trier et lire les badges.
2. Une fiche très longue pour trois décisions, avec le bouton d'enregistrement tout en bas.
3. La date est saisie dans un autre objet (intervention), sans champ technicien, et elle ne remonte pas au calendrier SAV (qui lit `date_tournee`).

**Impossible sans quitter la page (ou pas du tout)**
- Donner une date de tournée à un ticket existant non daté : aucun champ dans la fiche ; seul le calendrier appelle `replanifierTicket`, et il ne montre pas ce ticket. La tournée des contrats ne vise que le préventif (`apps/sav/views.py::replanifier`, commentaire).
- Affecter et dater plusieurs tickets d'un coup.
- Voir la charge du technicien avant de l'affecter.

## Geste 3 - Clôturer après l'intervention (1 pièce, 1 photo, compte rendu, message)

Chemin réel : l'assistant ne s'ouvre qu'à « Mettre à jour », si le statut passe à Résolu/Clôturé et que cause ou remède manque (`TP::save`).

| Étape | Écran, ancre | Champs | Clics | Dialogues | Clavier | Appels |
|---|---|---|---|---|---|---|
| Ouvrir le ticket | `TP::TicketDetailCorps` | 0 | 1 | 0 | non | ≥9 lectures |
| Photo | `components/AttachmentsPanel.jsx::AttachmentsPanel` | 1 facultatif | 1 | sélecteur système | non | 1 envoi par fichier |
| Pièce : produit, quantité (1), puis « Ajouter la pièce » | `TP::TicketDetailCorps` | 1 obligatoire ; quantité et stock par défaut | 3 | 0 | non | 1 POST + relectures |
| Compte rendu, puis « Ajouter une intervention » | `TP::addIntervention` | 1 facultatif ; type et date remplis | 2 | 0 | texte | 1 POST + 2 relectures |
| Statut « Résolu » (si proposé), « Mettre à jour » | `TP::save` | 1 | 3 | 0 | non | 0 (rien n'est envoyé) |
| Assistant 1/2 : cause, remède, « Suivant » | `components/sav/TicketClotureWizard.jsx::TicketClotureWizard` | 2 obligatoires | 5 | 1 | non | 2 lectures |
| Assistant 2/2 : canal, case enquête, « Résoudre le ticket » | idem | 2 déjà remplis | 1 | 0 | non | 1 action de statut + 1 PATCH + 1 lien |
| Message au client : « Générer le lien de suivi », « Copier » | `pages/sav/TicketSuiviClientPanel.jsx::TicketSuiviClientPanel` | 0 | 2 | 0 | coller hors ERP | 1 lien |

**TOTAL : 6 champs à remplir (cause et remède obligatoires, produit obligatoire si on ajoute une pièce) + 5 déjà remplis, 18 clics, 1 dialogue, ≥5 écritures et ≥2 appels de lien, plus les lectures.**

Variantes réelles :
- Cause et remède remplis dans la fiche : pas d'assistant, donc ni canal ni question d'enquête.
- « Clôture rapide » dans l'assistant : change le statut sans cause ni remède.
- Si l'assistant s'ouvre, les autres champs modifiés de la fiche ne sont pas enregistrés à ce moment.

**Message au client, ce que fait le code**
- La case « Envoyer l'enquête de satisfaction au client » fait seulement demander le lien (`apps/sav/views.py::lien_client` crée un jeton et renvoie une adresse, sans envoi). La fenêtre se ferme ensuite : le lien obtenu n'est pas montré.
- À part cette case, le changement de statut peut notifier le client si le réglage société est activé (`apps/sav/notifications_client.py::notify_ticket_transition`, appelé par `apps/sav/services.py::appliquer_transition_ticket`) ; sans e-mail parti, un brouillon WhatsApp devient une tâche (`remettre_brouillon_whatsapp`). Le contenu du message (avec ou sans enquête) n'a pas été vérifié.

**Ce qui coûte le plus**
1. Tout est dispersé dans une longue fiche : photo, pièce, compte rendu ont chacun leur bouton, puis la résolution a le sien.
2. La cause et le remède arrivent à la toute fin, dans une fenêtre séparée.
3. Le message au client se fait à la main, hors de l'ERP, si la notification automatique n'est pas activée.

**Impossible sans quitter la page (ou pas du tout)**
- Envoyer le message WhatsApp ou e-mail au client depuis l'assistant.
- Ajouter photo, pièce ou compte rendu dans l'assistant.
- Faire signer le client : rien relevé dans la fiche ticket (la page Interventions, hors périmètre, n'a pas été lue).

## Non vérifié
- Aucun essai à l'écran. Les lectures réseau sont des minimums.
- Ajout manuel d'une intervention sur un ticket sans chantier : réponse serveur non vérifiée.
- Transitions proposées depuis chaque statut (`statuts_suivants`, servi par le serveur).
