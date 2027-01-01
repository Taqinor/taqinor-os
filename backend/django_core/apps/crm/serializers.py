"""Noms affichés d'un lead et de son responsable, et ré-exports lus par
d'autres fichiers ; les sérialiseurs vivent dans ``serializers_*.py``."""
# Ré-exports : lus par des fichiers d'une autre campagne (webhooks.py,
# cadence_selectors.py, cadence_messages.py) et par les tests d'autres
# applications (records, core).
from .serializers_lead import LeadSerializer  # noqa: F401
from .serializers_communs import pii_masquee_pour  # noqa: F401


def nom_affichable_lead(lead) -> str:
    """Le nom affiché d'un lead dans la file (« Nom Prénom ») — ``lead_nom``
    de ``RelanceEtapeSerializer``, partagé avec le bloc « Contrôle du suivi »
    (``controle_suivi.py``) : une seule règle, jamais deux qui divergent."""
    if lead is None:
        return ''
    return f'{lead.nom} {lead.prenom or ""}'.strip()


def nom_affichable_responsable(user) -> str | None:
    """Le nom affiché du RESPONSABLE d'un lead — ``lead_owner_nom`` de
    ``RelanceEtapeSerializer`` (prénom + nom, login en dernier recours),
    ``None`` sans responsable. Partagé avec ``controle_suivi.py`` : aucun
    prénom en dur."""
    from core.user_display import nom_affiche
    return nom_affiche(user)
