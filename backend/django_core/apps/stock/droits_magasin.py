"""Qui a le droit de quoi au magasin (L5 Stock, D4, D5, D12, D13).

* ``stock_magasin`` : tout le magasin (charger, rendre, sortir, déplacer, régler) ;
* le technicien : charger et rendre SON chantier seulement
  (portée : ``installations.selectors_portee``).
"""
from core.permissions import _user_has_or_legacy

GERER_LE_MAGASIN = 'stock_magasin'
REFUS_HORS_DE_SON_CHANTIER = 'Ce chantier n’est pas le vôtre : demandez au magasinier ou au bureau.'


def gere_le_magasin(user):
    """Droit entier sur le magasin (compte hérité sans rôle fin : inchangé)."""
    return _user_has_or_legacy(user, GERER_LE_MAGASIN)
