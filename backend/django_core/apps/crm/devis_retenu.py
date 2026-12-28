"""L5F-284 — LE devis retenu d'un lead, source unique côté CRM.

Module SANS aucun import : ``models_clients`` le lit, et tout import ici
entrerait dans le contrat de découplage des modèles (``lint-imports``).
"""


def devis_retenu(rows):
    """L5F-284 — LE devis retenu d'un lead, source unique côté CRM.

    ``rows`` : les devis DÉJÀ CHARGÉS d'un seul lead, du plus récent au plus
    ancien. Rend le devis ACCEPTÉ le plus récent ; sans accepté, le plus récent
    ni refusé ni remplacé (``is_active``) ; ``None`` sinon. Un accepté révisé
    (``is_active`` faux, V2 pas encore acceptée) reste retenu. Aucune requête,
    jamais de somme.
    """
    accepte = next((d for d in rows if d.statut == 'accepte'), None)
    if accepte is not None:
        return accepte
    return next(
        (d for d in rows if d.statut != 'refuse' and d.is_active), None)


def devis_du_plus_recent(devis):
    """Les devis donnés, du plus récent au plus ancien (tri en mémoire)."""
    return sorted(
        devis,
        key=lambda d: (d.date_creation is not None, d.date_creation),
        reverse=True,
    )


def devis_retenu_du_lead(lead, devis=None):
    """``devis_retenu`` sur les devis du lead, bornés à SA société. ``devis`` :
    une liste déjà chargée ; sinon la relation ``lead.devis`` (cache du
    préchargement compris)."""
    if devis is None:
        devis = lead.devis.all()
    return devis_retenu(devis_du_plus_recent(
        d for d in devis if d.company_id == lead.company_id))
