"""Ce qui sonne chez le Directeur, et son résumé du jour (D-PP-7).

« Ce qui l'attend (approbations, mentions, passations) sonne ; le reste arrive
dans un résumé par jour à 7 h 30. » Une notification qui ne l'attend pas est
créée MASQUÉE (``au_resume`` + ``programmee_pour``) : ni cloche, ni push, ni
e-mail. Le récapitulatif quotidien compte ces lignes puis les range, lues,
dans son historique.
"""
from collections import Counter

from django.utils import timezone

from .types_evenements import EventType

#: Ce qui l'ATTEND. La sécurité reste ici : elle n'attend pas le lendemain.
SONNE_CHEZ_LE_DIRECTEUR = frozenset({
    # Approbations
    EventType.APPROVAL_REQUESTED, EventType.APPROVAL_REMINDER,
    EventType.APPROVAL_ESCALATED, EventType.DA_SOUMISE_STALE,
    EventType.IMPERSONATION_REQUESTED, EventType.VISITE_TERRAIN_A_VALIDER,
    # Mentions et demandes qui lui sont adressées
    EventType.CHAT_MENTION, EventType.DEVIS_SUPERIOR_CONTACT_REQUESTED,
    # Passations
    EventType.LEAD_ASSIGNED, EventType.SAV_TICKET_ASSIGNE,
    EventType.INTERVENTION_ASSIGNEE, EventType.CHANTIER_ASSIGNE,
    EventType.VISITE_TERRAIN_ASSIGNEE,
    # Ses propres outils, et le résumé lui-même
    EventType.SNOOZE_REVEIL, EventType.EXPORT_REVERSIBILITE_PRET,
    EventType.APPOINTMENT_REMINDER, EventType.DIGEST,
    EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_BILAN_SOIR,
    EventType.TACHES_RELANCE, EventType.TACHES_RAPPEL,
    # Sécurité, dont les deux alertes de visiteurs (D-PP-17)
    EventType.SECURITY_ALERT, EventType.SECURITY_CHANGE,
    EventType.VISITEUR_CONCURRENT_SUSPECTE,
    EventType.VISITEUR_APPAREIL_PARTAGE,
})


def a_un_resume(user):
    """Le résumé concerne le RÔLE Directeur. Un compte sans rôle fin garde ses
    notifications ; un Directeur qui a coupé le récapitulatif aussi (sinon ses
    lignes masquées ne lui arriveraient jamais)."""
    from core.passe_outre import est_directeur

    from .services import resolve_prefs
    return bool(user.role_id and est_directeur(user)
                and resolve_prefs(user, EventType.DIGEST).get('in_app'))


def va_au_resume(user, event_type, company, reason=''):
    """Vrai si cette notification attend le résumé de 7 h 30. Une règle de
    routage posée pour ce type est un choix explicite : elle sonne."""
    from .models import NotificationReason
    from .services import regle_de_routage_active
    return (event_type not in SONNE_CHEZ_LE_DIRECTEUR
            and reason != NotificationReason.ASSIGNE
            and a_un_resume(user)
            and not regle_de_routage_active(company, event_type))


def deja_parti_sans_cloche(user, objet):
    """Cloche coupée : aucune ligne ne dit que le récapitulatif ``objet`` est
    parti. Une tâche rejouée le renverrait."""
    from .services import resolve_prefs
    from .silence import deja_fait
    return not resolve_prefs(user, EventType.DIGEST)['in_app'] \
        and deja_fait(f'recapitulatif:{user.pk}:{objet}')


def en_attente(user, company):
    from .models import Notification
    return Notification.objects.filter(
        recipient=user, company=company, au_resume=True,
        programmee_pour__isnull=False)


def nouvelles(user, company):
    """NT-48 — (à faire, à lire) : le non-lu arrivé depuis son dernier
    récapitulatif, sept jours au plus. Ce qui attend depuis plus longtemps
    est resté dans la cloche, ce n'est plus une nouvelle."""
    import datetime

    from .models import Notification
    from .severity import ACTION_EVENT_TYPES
    siennes = Notification.objects.filter(recipient=user, company=company)
    dernier = siennes.filter(event_type=EventType.DIGEST).order_by(
        '-created_at').values_list('created_at', flat=True).first()
    depuis = timezone.now() - datetime.timedelta(days=7)
    types = list(siennes.filter(
        created_at__gt=max(depuis, dernier or depuis), read=False,
        terminee_le__isnull=True, programmee_pour__isnull=True,
    ).exclude(event_type=EventType.DIGEST)
        .values_list('event_type', flat=True))
    faire = sum(1 for t in types if t in ACTION_EVENT_TYPES)
    return faire, len(types) - faire


def destinataires_en_attente(company):
    """Les comptes actifs qui ont des lignes masquées : leur résumé part même
    si une règle de routage réserve le récapitulatif à quelqu'un d'autre."""
    from django.contrib.auth import get_user_model
    from .selectors import sans_acces_termine
    return list(sans_acces_termine(get_user_model().objects.filter(
        is_active=True, notifications__company=company,
        notifications__au_resume=True,
        notifications__programmee_pour__isnull=False).distinct()))


def lignes_du_resume(attente):
    """« 3 × Devis ouvert par le client », du plus fréquent au moins."""
    libelles = dict(EventType.choices)
    comptes = Counter(attente.values_list('event_type', flat=True))
    return [f'• {nombre} × {libelles.get(cle, cle)}'
            for cle, nombre in comptes.most_common()]


def ranger(company, pks):
    """Les lignes annoncées rejoignent l'historique, lues."""
    from .models import Notification
    Notification.objects.filter(company=company, pk__in=pks).update(
        programmee_pour=None, read=True, read_at=timezone.now())
