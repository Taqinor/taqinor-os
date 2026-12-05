# L5 visites — état des lieux (tour 0, `origin/main@1a7cf659e`, 05/12/2026)

Propriétaire : unité `lead` de `docs/ownership.yml` → plan `docs/plans/PLAN_AUDIT_LEAD.md`.
Code : `apps/visites` (models 250 l., views 1 153, services 1 258, selectors 1 471, checklists 1 025 + 233 ;
10 migrations ; 33 fichiers de test ≈ 500 tests) ; front `pages/visites/*` (≈ 5 900 l. avec l'API) + `features/visites`.

## Ce qui est servi (promesses existantes)
| # | Promesse | Où | État |
|---|---|---|---|
| P1 | Planifier une visite depuis le lead ou l'écran Planifier | `crm/visites_views.py`, `PlanifierVisitePage`, `PlanifierVisiteModal` | servie (date SANS heure) |
| P2 | Ma journée du technicien, En route / Arrivé, itinéraire | `MaJourneePage`, actions `demarrer-route`/`arriver` | servie (pas de carte, pas de semaine) |
| P3 | Visite guidée : photos par emplacement, mesures, qualification, manquants, Terminer | `VisiteWizardPage`, gabarits toiture / ci / point_eau | servie |
| P4 | Hors ligne | `visitesOffline.js` : mesures + photos seulement | partielle (terminer, qualification, jalons, retour non mis en file) |
| P5 | Revue bureau d'études : valider / renvoyer avec motif | `VisiteBureauEtudesPage` | servie |
| P6 | Retour au lead (chatter, colonnes, cadence) | événements `visite_planifiee/terminee/validee` → `crm/receivers.py` | servie |
| P7 | Reprise dans le calepinage, photo de toit calée | `releve_pour_calepinage`, `RepriseVisite`, `CalageToitPage` | servie (reprise manuelle) |
| P8 | Révision du devis après visite | `revision_visite_ci` | partielle (C&I seulement) |
| P9 | Message au client | `MessageVisiteDialog` (wa.me, FR + darija) | partielle (copier-coller, aucun rappel, aucun « en route ») |
| P10 | Assistant : agenda, charge, résumé, replanifier, annuler, valider | `visites/agent_actions.py` | servie |

## Liens manquants (la demande de Reda : « bien connecté »)
1. **Trois copies d'un rendez-vous** : `VisiteTerrain`, `Appointment` (QJ20) et `Lead.visite_prevue_le/visite_effectuee/visite_notes` — synchronisation partielle.
2. **Calendrier** (`reporting/calendar.py`, `CalendarPage`) et **carte** (`reporting/geo.py`) ne lisent pas `VisiteTerrain`.
3. **Fiche client** (`ClientDetailPanel.jsx`) : aucune visite.
4. **Chantier** (`InstallationDetail.jsx`) : ni lien, ni photos, ni mesures de la visite ; seul CIQ630 lit le relevé C&I.
5. **Devis** : ne référence pas la visite ; pas de révision après visite hors C&I.
6. **Pas d'heure ni de durée** (`date_prevue` = DateField) → pas de créneau, pas de tournée, pas de conflit.
7. **Pas de signature client, pas de compte rendu au client**, pas de GPS à l'arrivée.
8. **Aucune surface plateforme** (`platform.py` vide : recherche globale, KPI, champs personnalisés).
9. Liste d'équipe très légère (`VisitesListPage` 98 l.) : ni filtres riches, ni carte, ni semaine, ni tableau de planification.
10. `visite_id` opaque côté calepinage (pas de FK) ; alias Celery `crm.assembler_photos_toit` à retirer.

## Écart avec les meilleurs (recherche.md §4)
Couverts : photos par emplacement qui bloquent (1), électrique/toit/structure (3-4), conditionnel + « non relevé »
(5), annotation partielle. Manquants : hors ligne complet (2), pré-remplissage visible depuis le lead et renvoi
automatique (6), « en route » / rappels (7), rapport + signature (8), tableau / carte / conflits (9), historique
client (10), avant / après (11), complétude chiffrée + demandes de complément (12).
