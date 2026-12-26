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


def depassements(company, demandes, emplacement=None, installation=None):
    """Les articles demandés au-delà de ce qui est libre, forme du 409.

    ``demandes`` : ``{produit (verrouillé): quantité}``. Libre pour CE geste =
    disponible + ce qui est déjà promis à CE chantier ; jamais plus que ce que
    le lieu de départ contient. Liste vide : rien ne dépasse."""
    from .lieux import quantite_du_lieu
    from .quantites import quantites
    from .services import _own_reservation_map
    propres = _own_reservation_map(installation) if installation is not None else {}
    lignes = []
    for produit, demande in demandes.items():
        mots = quantites(produit)
        au_lieu = quantite_du_lieu(produit, emplacement.pk) if emplacement is not None else mots.en_stock
        libre = max(mots.disponible + propres.get(produit.pk, 0), 0)
        if demande <= min(libre, au_lieu):
            continue
        promis_a = _promis_aux_autres(company, produit, installation)
        lignes.append({
            'produit_id': produit.pk, 'nom': produit.nom, 'demande': demande, 'au_lieu': au_lieu,
            'disponible': libre, 'promis_a': promis_a,
            'message': _phrase(demande, au_lieu, libre, emplacement, promis_a)})
    return lignes


def _phrase(demande, au_lieu, libre, emplacement, promis_a):
    """La phrase de l'écran (A2 Mouvements) : le lieu d'abord, puis les promesses."""
    if demande > au_lieu:
        lieu = f'« {emplacement.nom} »' if emplacement is not None else 'Le stock'
        return f'{lieu} en compte {au_lieu}.'
    reste = {0: 'Il n’en reste aucun de libre', 1: 'Il n’en reste qu’un de libre'}.get(
        libre, f'Il n’en reste que {libre} de libres')
    noms = [p['nom'] for p in promis_a]
    if not noms:
        return f'{reste}.'
    suite = noms[0] if len(noms) == 1 else f'{", ".join(noms[:-1])} et {noms[-1]}'
    return f'{reste} : les autres sont promis à {suite}.'


def _promis_aux_autres(company, produit, installation):
    """Les autres chantiers qui attendent cet article, la pose la plus proche d'abord."""
    from .selectors_promis import promis_a
    return [{cle: p[cle] for cle in ('installation_id', 'nom', 'quantite', 'date_pose')}
            for p in promis_a(company, produit) if p['installation_id'] != getattr(installation, 'pk', None)]
