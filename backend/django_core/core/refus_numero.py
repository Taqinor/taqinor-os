"""Un refus qui vise UN numéro de série dit aussi lequel, et de quel article :
``produit`` et ``numero`` à côté de ``detail``."""
from rest_framework.exceptions import ValidationError

from .conflit_etat import ConflitEtat


class NumeroPris(ConflitEtat):
    """409 — le numéro est posé, parti, à bord, déjà en stock."""

    def __init__(self, phrase, produit, numero):
        super().__init__(phrase)
        self.detail = {'detail': self.detail, 'produit': produit, 'numero': numero}


class NumeroRefuse(ValidationError):
    """400 sur le champ fautif ; ``error.fields`` ne porte que lui."""

    hors_champs = ('detail', 'produit', 'numero')

    def __init__(self, champ, phrase, produit, numero):
        super().__init__({champ: [phrase]})
        # Posé après coup : DRF changerait l'identifiant en texte.
        self.detail = {champ: self.detail[champ], 'detail': phrase, 'produit': produit, 'numero': numero}
