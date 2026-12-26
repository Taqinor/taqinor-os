"""Laisser passer, puis vérifier (L5 Stock, D10 et D12).

Une sortie, un chargement ou un retour qui dépasse n'est pas bloqué : le
premier envoi répond ``Depassement`` (409, ``code=depassement``, rien n'est
écrit), le second, confirmé, passe et ouvre un ``PointAVerifier``.
"""
from rest_framework import status
from rest_framework.exceptions import APIException


class Depassement(APIException):
    """409 — le geste dépasse ce qui est libre ; à renvoyer confirmé.

    ``lignes`` : la forme ``exemple_409_depassement`` de
    ``contract_samples/gestes_stock.json``."""

    status_code = status.HTTP_409_CONFLICT
    default_code = 'depassement'

    def __init__(self, lignes):
        n = len(lignes)
        sujet = '1 article dépasse' if n == 1 else f'{n} articles dépassent'
        super().__init__(f'{sujet} ce qui est libre.', code='depassement')
        self.detail = {'detail': f'{sujet} ce qui est libre.', 'code': 'depassement', 'lignes': lignes}


def inscrire_point(*, company, type, message, produit, quantite, user, emplacement=None,
                   installation=None, ligne_geste=None, mouvement=None, reception=None):
    """Ouvre une ligne « à vérifier ». À appeler dans la transaction du geste."""
    from .models import PointAVerifier
    return PointAVerifier.objects.create(
        company=company, type=type, message=message[:300], produit=produit, quantite=quantite,
        created_by=user, emplacement=emplacement, installation=installation,
        ligne_geste=ligne_geste, mouvement=mouvement, reception=reception)
