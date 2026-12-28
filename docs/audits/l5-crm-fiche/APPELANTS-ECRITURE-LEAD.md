# Qui écrit un lead, et avec quelle version (L5F-279)

« La version » est `lock_version` renvoyé dans le corps. Sans elle, le serveur accepte l'écriture comme avant (aucun
refus possible) et `Lead.save()` monte la version. Avec une version dépassée : 409 `conflit_version`, rien n'est écrit,
et le lot ajoute `champs_changes`.

**Constat : aucun appelant du dépôt n'envoie `lock_version` sur un lead.** Recherche de `lock_version|lockVersion` dans
`frontend/src/features/crm`, `pages/crm`, `providers`, `pages/ventes/generator` et `api/crmApi.js` (hors tests) : aucun
résultat. Le 409 ne concerne donc aujourd'hui aucun écran en service.

Les chemins serveur sont relatifs à `backend/django_core/apps/`, les chemins écran à `frontend/src/`.

## PATCH de `crm/leads/<id>/` (passe par `crm/views.py:342`, `perform_update`)

| Appelant | fichier:ligne | Envoie la version ? | Effet du lot |
|---|---|---|---|
| Fiche : brouillon et étape | `features/crm/workspace/useLeadDraft.js:189` | non | aucun |
| Fiche : type d'installation | `features/crm/workspace/IdentityRail.jsx:288` | non | aucun |
| Fiche : envoi de devis (date de relance) | `features/crm/workspace/useEnvoiDevis.js:101` | non | aucun |
| Script d'appel | `features/crm/relances/PanneauScriptAppel.jsx:517` | non | aucun |
| Journal d'appel (rappel) | `features/crm/CallLogPopover.jsx:162` | non | aucun |
| Palette de commandes (étape, annulation) | `providers/CommandPalette.jsx:113`, `:116` | non | aucun |
| Liste et kanban : responsable, champ en place, perdu, étape, annulation | `pages/crm/leads/LeadsPage.jsx:732`, `:775`, `:797`, `:837`, `:873` (via `features/crm/store/crmSlice.js:160`) | non | aucun |
| Générateur de devis (type d'installation) | `pages/ventes/generator/hooks/useApercuEtude.js:128` | non | aucun |
| Relais commun de ces appels | `api/crmApi.js:40` | transmet le corps reçu | aucun |
| Assistant `crm.lead.update` | `crm/agent_actions.py:87` | non (entrées : `id`, `relance_date`) | aucun |
| Assistant `crm.lead.qualifier` | `crm/agent_actions.py:548` | non (absente des entrées) | aucun |
| Assistant `crm.lead.changer_etape` | `crm/agent_actions.py:570` | non | aucun |
| Assistant `crm.lead.perdu` | `crm/agent_actions.py:853` | non | aucun |
| Assistant `crm.lead.reaffecter` | `crm/agent_actions.py:933` | non | aucun |
| Assistant `crm.lead.etiqueter` | `crm/agent_actions.py:965` | non | aucun |

L'assistant envoie ces corps par `backend/fastapi_ia/app/services/action_tools.py:205`. `apps/agent` n'écrit pas de
lead lui-même (il lit par `crm.selectors`) et `crm/views_assistant.py` ne contient ni `save()` ni `update()`.

## Écritures serveur sans corps HTTP de la fiche

Elles ne passent pas par le contrôle de version. Elles montent la version par `save()`.

| Appelant | fichier:ligne | Envoie la version ? | Effet du lot |
|---|---|---|---|
| Actions en masse | `crm/masse_export_views.py:28`, puis `crm/fiche_bulk.py:379` (`save` de `:488` à `:632`) | non | aucun |
| Webhook (lead existant) | `crm/webhooks.py:2287` (et `:1949`, `client_ref`) | non | aucun |
| API publique, PATCH unitaire | `publicapi/public_write_views.py:159`, puis `crm/fiche_api_publique.py:77` (`save` à `:156`) | non | aucun |
| API publique, import en masse | `publicapi/bulk.py:310`, même service | non | aucun |
| Cadence : relance, réponses, signaux, visite, messages | `crm/cadence_plan.py:1632`, `:1831` ; `cadence_placement.py:587` ; `cadence_reponses.py:317`, `:1728`, `:1873`, `:1979` ; `cadence_signaux.py:610` ; `cadence_visite.py:549` ; `cadence_messages.py:578`, `:594` | non | aucun |

Les écritures directes par `QuerySet.update()`, qui ne passent pas par `save()`, sont inventoriées dans
`ECRITURES-SANS-VERSION.md` (L5F-282).

Limite de ce relevé : il couvre l'écran, le webhook, l'assistant, les actions de masse, la cadence et l'API publique.
Les autres écritures internes du serveur (signaux, tâches, pages publiques) ne sont pas listées ici.
