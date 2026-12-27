# L5 CRM partie 2 — le suivi commercial : brief commun des agents

Campagne ouverte le 27/12/2026. Dossier de campagne : `docs/audits/l5-crm-suivi/`.

## Périmètre
Les relances, le script d'appel, le passage d'étape, le contrôle du suivi (cockpit) et le cockpit de l'équipe.
Écrans : `/crm/relances`, `/crm/cockpit`, `/crm/cockpit-equipe`, et les blocs de suivi affichés dans la fiche du lead.

- Serveur (`backend/django_core/apps/crm/`) : `cadence_*.py`, `models_cadence.py` (lecture), `serializers_cadence.py`,
  `receivers_cadence.py`, `suite_touche.py`, `panneau_appel.py`, `controle_suivi.py`, `cockpit_equipe.py`,
  `cockpit_oracle_outils.py`, `mesure_cadence.py`, `liste_froide.py`, `delegation.py`, `signaux.py`, `fiche_funnel.py`,
  `parcours_suivi_outils.py`, `parcours/`, leurs `contract_samples/` et leurs tests ; réglages dans
  `apps/parametres/models_relance.py`, `models_messages.py`.
- Écran (`frontend/src/`) : `features/crm/relances/`, `pages/crm/RelancesSuiviPage.jsx`, `RelancesEquipePanel.jsx`,
  `RelancesDuJourWidget.jsx`, `ControleSuiviPanel.jsx`, `controleSuiviTexte.js`, `CrmCockpit.jsx`, `CockpitEquipePage.jsx`,
  `ListeFroideCard.jsx`, `KpiRelancesPanel.jsx`, `PlacementAnciensLeadsCard.jsx`.

## Hors périmètre (une autre session y travaille : lecture seule, jamais d'écriture)
`apps/crm/models.py`, les migrations du CRM, les écrans de la fiche du lead et de la liste, les fichiers partagés par tout
le CRM (`views.py`, `serializers.py`, `urls.py`, `services.py`, `selectors.py`, `receivers.py`, `tasks.py`), `webhooks.py`
et l'entrée des leads. Les visites ont déjà eu leur L5.

## Décisions déjà prises — ne pas les rouvrir
- Même écran du cockpit pour tous les rôles ; la file en tête ; pas de note unique de discipline.
- Le retard se compte en jours ouvrés ; une étape reportée est listée dès le premier report, le niveau ne bouge qu'à deux.
- Une seule table du parcours (`features/crm/relances/parcours_suivi.json`) nourrit l'écran, la garde de test et le guide PDF.
- Les quatre décisions du 30/09 sur la dernière touche, le rappel convenu, le réveil refusé et la deuxième affaire.
- Détail : `docs/claude-memory/suivi-commercial-table-parcours.md`, `cockpit-controle-suivi.md`, `cadence-v4-decisions.md`,
  `cadence-clarte-1711.md`, `visite-dabord-1212.md`.

## Règles du dépôt à connaître
Étapes du pipeline depuis `STAGES.py` seulement ; entre apps on passe par `services.py` / `selectors.py` ; tout est filtré
par société ; aucun prénom en dur ; une erreur désigne le champ fautif ; une liste ne se vide jamais sur un rafraîchissement
en échec ; aucun raccourci clavier destructif. Dépôt PUBLIC : aucun nom de client, aucun numéro, aucun secret dans un fichier.

## Preuve
« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Chaque affirmation sur le code cite `fichier::symbole`. Chaque affirmation de recherche cite son adresse, lue directement.
Un site qui bloque les lecteurs automatiques n'est jamais contourné : on le note « non lu » et on passe à une autre source.
