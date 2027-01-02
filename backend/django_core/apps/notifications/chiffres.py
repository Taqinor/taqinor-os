"""Ce que les notifications font vraiment : reçues, traitées, coupées."""
import datetime

from django.db.models import Count, F, Min, Q, Sum
from django.utils import timezone

from .models import Notification, NotificationPreference
from .reglages import FAMILLES, OBLIGATOIRES
from .severity import ACTION_EVENT_TYPES


def _depuis(jours):
    return timezone.now() - datetime.timedelta(days=jours)


def recues_par_type(user, jours=7):
    """NT-47 — ``{type: nombre}`` de ce qui est arrivé à ``user`` ; une ligne
    qui en regroupe plusieurs les compte toutes."""
    return dict(
        Notification.objects.filter(
            recipient=user, created_at__gte=_depuis(jours),
            programmee_pour__isnull=True)
        .order_by().values_list('event_type').annotate(Sum('occurrences')))


#: NT-55 — en dessous, trop peu reçues pour conclure qu'elles ne servent pas.
ASSEZ_RECUES = 5


def jamais_ouvertes(user, jours=30):
    """NT-55 — les types que ``user`` reçoit depuis plus de ``jours`` jours
    sans en avoir ouvert un seul dans ce délai. Une ligne classée d'office à
    la mise en ligne ne dit rien de lui."""
    depuis = Q(created_at__gte=_depuis(jours))
    types = (
        Notification.objects.filter(
            Q(terminee_le__isnull=True) | ~Q(terminee_le=F('created_at')),
            recipient=user, programmee_pour__isnull=True)
        .order_by().values('event_type').annotate(
            premiere=Min('created_at'),
            recues=Sum('occurrences', filter=depuis),
            ouvertes=Count('pk', filter=Q(read_at__gte=_depuis(jours)))))
    return {t['event_type'] for t in types
            if t['premiere'] < _depuis(jours) and not t['ouvertes']
            and (t['recues'] or 0) >= ASSEZ_RECUES}


def par_type(company, jours=30):
    """NT-44 — par type proposé aux comptes internes : son domaine, le volume,
    la part suivie d'un geste et la part des personnes qui l'ont coupé.

    Une ligne classée d'office à la mise en ligne (``terminee_le`` égal à
    ``created_at``) n'est ni suivie ni oubliée : elle n'entre pas dans la part.

    « Suivie d'un geste » ne se dit que d'un « à faire » ; « coupé » compte les
    personnes qui ont éteint elles-mêmes appareils et e-mail, parmi les comptes
    actifs qui peuvent recevoir ce type. Sans base de calcul : ``None``."""
    from .module_map import event_types_masques
    from .reglages import types_reglables
    from .selectors import utilisateurs_internes_actifs
    comptes = list(utilisateurs_internes_actifs(company).select_related('role'))
    peuvent = {}
    for user in comptes:
        for type_ in types_reglables(user):
            peuvent[type_] = peuvent.get(type_, 0) + 1
    coupees = dict(
        NotificationPreference.objects.filter(
            user__in=comptes, push=False, email=False)
        .order_by().values_list('event_type').annotate(Count('pk')))
    recues = {
        ligne['event_type']: ligne
        for ligne in Notification.objects.filter(
            company=company, recipient__in=comptes,
            created_at__gte=_depuis(jours))
        .order_by().values('event_type').annotate(
            volume=Sum('occurrences'),
            lignes=Count('pk', filter=~Q(terminee_le=F('created_at'))
                         | Q(terminee_le__isnull=True)),
            suivies=Count('pk', filter=Q(terminee_le__gt=F('created_at'))))}
    masques = event_types_masques(company)
    return [{
        'event_type': type_.value, 'event_label': type_.label,
        'domaine': domaine,
        'volume': (recues.get(type_) or {}).get('volume', 0),
        'suivies': _part(recues.get(type_), 'suivies')
        if type_ in ACTION_EVENT_TYPES else None,
        'coupees': None if type_ in OBLIGATOIRES or not peuvent.get(type_)
        else round(100 * min(coupees.get(type_, 0), peuvent[type_])
                   / peuvent[type_]),
    } for domaine, types in FAMILLES.items() for type_ in types
        if type_ not in masques]


def _part(ligne, cle):
    return round(100 * ligne[cle] / ligne['lignes']) if ligne and ligne['lignes'] else None
