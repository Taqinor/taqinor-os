"""ARC28 — Manifeste plateforme du module « Visites terrain » (VTA1).

Déclare ce que cette app expose aux 7 surfaces transverses.
``core.platform.collect_platform_manifests`` le collecte GÉNÉRIQUEMENT (aucun
import de ``core`` vers l'app) ; un module désactivé pour une société
disparaît alors de TOUTES les surfaces d'un coup.

RÈGLE D'HONNÊTETÉ (ARC41) : ``core/platform_coverage.py`` fait rougir la CI sur
toute surface DÉCLARÉE et non câblée. Le move VTA ne CRÉE aucune surface
transverse : il déplace du code existant. Les 7 surfaces restent donc vides,
chacune avec sa raison :

* ``searchable_models`` (AVIS8, 05/12/2026) : ``visites.visiteterrain`` — la
  visite se retrouve dans la recherche globale par le nom, la société ou la
  ville de son lead (spec ``_spec_visite`` de ``apps/reporting/search.py``,
  bornée par ``selectors.visites_visibles``) ; AVISP1 y ajoute le commercial
  terrain, la date prévue saisie en clair et — avec ``client_pii_voir`` —
  l'adresse du lead. ``record_targets`` reste VIDE :
  le chatter d'une visite n'existe pas — elle écrit ses moments dans le
  chatter du LEAD (``crm.LeadActivity``), journal commun de tout ce qui arrive
  à un lead ; ouvrir ici un second historique serait exactement la dette des
  13 chatters hand-rollés. La dérive « cherchable sans chatter » qui en
  résulte est donc ASSUMÉE et gelée dans
  ``core.platform_coverage.BASELINE_DRIFT``.
* ``customfield_models`` reste VIDE : aucun modèle de cette app ne porte de
  champ ``custom_data``. Le déclarer donnerait un écran de champs
  personnalisés qui accepte la saisie et la jette en silence.
* ``import_specs`` reste VIDE : une visite se saisit sur le terrain, elle ne
  s'importe pas d'un fichier.
* ``agent_actions_module`` (copilote vague 2) : ``apps.visites.agent_actions``,
  les actions ``visites.*`` de l'assistant (agenda, fiche, charge d'équipe,
  déplacer, annuler, valider). Le module décrit des routes EXISTANTES du viewset
  des visites ; il ne crée aucune surface et ne contourne aucune garde.
* ``automation_state_fields`` reste VIDE. ``VisiteTerrain.statut`` ne change
  que par les transitions dédiées (``terminer``/``valider``/``renvoyer``) —
  l'ouvrir aux automatisations temporelles contournerait ce point de passage
  et ferait donner un feu vert par une horloge, alors que le feu vert est
  précisément la décision d'un humain.
* ``kpi_providers`` (AVIS8) : ``apps.visites.selectors.kpi_visites`` — trois
  tuiles du hub KPI fédéré (visites à venir, en attente du feu vert, validées
  sur 30 jours). Aucun prix, aucun montant.
"""
from __future__ import annotations

PLATFORM = {
    # Clé ``ModuleToggle`` — alignée sur ``VisitesConfig.module_manifest``.
    'module': 'visites',

    'searchable_models': ['visites.visiteterrain'],  # AVIS8
    'record_targets': [],
    'customfield_models': [],
    'import_specs': [],
    'agent_actions_module': 'apps.visites.agent_actions',
    'automation_state_fields': [],
    'kpi_providers': ['apps.visites.selectors.kpi_visites'],  # AVIS8
}
