"""Passe-outre du directeur (03/12/2026) — supprimer un client qui a des devis.

``apps.crm`` supprime le client ; ce module lui dit, pour la seule part
``ventes``, ce qui PART avec lui (ses devis dont rien ne dépend) et ce qui le
RETIENT (un devis qui a lui-même une dépendance : bon de commande, facture,
chantier, signature du client, autre version ou variante…, ou une version
archivée ou remplacée, gardée comme historique), puis supprime ces devis par
le MÊME chemin que la suppression d'un devis par le Directeur
(``views/devis.py::destroy`` : ``abandonner_revision(..., retrait=True)`` puis
suppression). Exposé par ``apps.ventes.services.suppression_client`` ; aucun
statut n'est écrit (règle #4).
"""


class ClientRetenu(Exception):
    """Relu sous verrou, un devis du client retient la suppression.
    ``retenus`` : libellés français (« le devis DEV-… (1 facture) »)."""

    def __init__(self, retenus):
        super().__init__('; '.join(retenus))
        self.retenus = list(retenus)


def _devis_du_client(client, verrou=False):
    from apps.ventes.models import Devis
    qs = Devis._base_manager.filter(
        company_id=client.company_id, client_id=client.pk).order_by('pk')
    if verrou:
        qs = qs.select_for_update(of=('self',))
    return list(qs)


def _examiner_devis(devis_liste):
    from .modifiabilite import dependances_suppression_devis
    partants, retenus, detaches = [], [], []
    for devis in devis_liste:
        if not devis.is_active:
            # Comme la suppression d'un devis : une version remplacée ou
            # archivée reste de l'histoire, pour tous.
            retenus.append(f'le devis {devis.reference} (version archivée ou '
                           'remplacée, gardée comme historique)')
            continue
        dependances = dependances_suppression_devis(devis)
        if dependances['bloquants']:
            retenus.append('le devis %s (%s)' % (
                devis.reference, ', '.join(dependances['bloquants'])))
            continue
        partants.append(devis.reference)
        detaches += [f'devis {devis.reference} : {d}'
                     for d in dependances['detaches']]
    return {'partants': partants, 'retenus': retenus, 'detaches': detaches}


def examiner_devis_du_client(client):
    """``{partants, retenus, detaches}`` des devis du client (lecture seule) :
    références des devis supprimables avec lui, libellés de ceux qui le
    retiennent, et ce qui se détache des partants."""
    return _examiner_devis(_devis_du_client(client))


def supprimer_devis_du_client(client, user):
    """Supprime tous les devis du client, DANS la transaction de l'appelant,
    relus sous verrou : si l'un d'eux retient désormais la suppression,
    ``ClientRetenu`` est levée avant toute suppression. Rend les références
    supprimées."""
    from django.db import transaction

    from .revision import abandonner_revision
    with transaction.atomic():
        devis_liste = _devis_du_client(client, verrou=True)
        examen = _examiner_devis(devis_liste)
        if examen['retenus']:
            raise ClientRetenu(examen['retenus'])
        for devis in devis_liste:
            abandonner_revision(devis, user, retrait=True)
            devis.delete()
    return examen['partants']
