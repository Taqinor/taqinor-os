"""Combien de temps une notification est gardée (fondateur, 02/01/2027).

- lue : supprimée 60 jours après son arrivée ;
- terminée par quelqu'un : 60 jours après le jour où elle est terminée (K1) ;
- jamais lue, ou classée d'office à la mise en ligne : archivée à 60 jours ;
- archivée : supprimée au bout de 24 mois (K2) ;
- « à faire » sans suite : gardée, quel que soit son âge (NT-50) ;
- reportée par la personne : gardée jusqu'à son retour.
"""
from datetime import timedelta

from dateutil.relativedelta import relativedelta
from django.db.models import F, Q
from django.utils import timezone

from .models import Notification
from .severity import ACTION_EVENT_TYPES

RETENTION = timedelta(days=60)
ARCHIVES_MOIS = 24
PAQUET = 1000

#: D-PP-33 — classée d'office : aucun geste ne produit cette égalité.
_CLASSEE = Q(terminee_le__isnull=False, terminee_le=F('created_at'))


def _passe(champ, limite):
    return Q(**{f'{champ}__isnull': True}) | Q(**{f'{champ}__lt': limite})


def terminees_visibles(maintenant):
    """K1 — ce que montre « Terminées » : 60 jours depuis le geste."""
    return Q(terminee_le__gte=maintenant - RETENTION)


def echues(company, maintenant=None):
    """``(à supprimer, à archiver, archives à supprimer)`` pour ``company``.

    Rien ne date l'archivage : il a lieu 60 jours après l'arrivée, ou le jour
    du classement d'office, qui a posé ``read_at`` et ``vue_le``. Une archive
    n'est donc échue que si toutes ses dates ont plus de 24 mois : elle peut
    partir plus tard, jamais plus tôt."""
    maintenant = maintenant or timezone.now()
    limite = maintenant - RETENTION
    siennes = Notification.objects.filter(company=company)
    vieilles = siennes.filter(archived=False).exclude(
        programmee_pour__isnull=False, reportee_le__isnull=False).filter(
        Q(terminee_le__lt=limite)
        | Q(terminee_le__isnull=True, created_at__lt=limite)
        & ~Q(event_type__in=ACTION_EVENT_TYPES))
    a_archiver = Q(read=False) | _CLASSEE
    deux_ans = maintenant - relativedelta(months=ARCHIVES_MOIS)
    archives = siennes.filter(
        _passe('read_at', deux_ans), _passe('vue_le', deux_ans),
        _passe('terminee_le', deux_ans),
        archived=True, created_at__lt=deux_ans - RETENTION)
    return (vieilles.filter(read=True).exclude(_CLASSEE),
            vieilles.filter(a_archiver), archives)


def nettoyer(company, maintenant=None):
    """Applique ``echues`` ; rend le nombre de lignes touchées. Les archives
    partent par paquets, chacun enregistré : un arrêt en route ne perd rien,
    la nuit suivante reprend."""
    lues, a_archiver, archives = echues(company, maintenant)
    touchees = lues.delete()[0] + a_archiver.update(archived=True)
    while cles := list(archives.order_by('pk').values_list(
            'pk', flat=True)[:PAQUET]):
        # Relue au moment d'effacer : une ligne rouverte entre-temps reste.
        supprimees = archives.filter(pk__in=cles).delete()[0]
        touchees += supprimees
        if not supprimees:
            break
    return touchees
