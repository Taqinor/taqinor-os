"""NT-41 — un « à faire » laissé sans suite est rappelé, puis monte d'un niveau.

Seuls les types dont on sait reconnaître le geste attendu (``traitees.py``) et
que rien d'autre ne relance déjà sont suivis : les approbations, les factures
en retard, les délais du SAV et la cadence commerciale ont leurs propres
rappels. Le geste fait sur la fiche termine la ligne, donc la suite s'arrête ;
la lire ne l'arrête pas.

Délais : ceux des relances d'approbation de la société, en jours ouvrés
(``ApprovalReminderConfig``).
"""
import logging

from django.db.models import Q
from django.utils import timezone

from authentication.selectors import peut_se_connecter

from . import services
from .calendar_utils import ajouter_jours_ouvres
from .heures import fenetre_de
from .models import Notification, NotificationReason
from .regroupement import TITRE_LEAD_ASSIGNE
from .severity import ACTION_EVENT_TYPES
from .traitees import terminer
from .types_evenements import EventType as E

logger = logging.getLogger(__name__)

SUIVIS = frozenset({
    E.LEAD_ASSIGNED, E.DEVIS_REPLY, E.CLIENT_CONTACT_REQUEST,
    E.LEAD_CALLBACK_REQUESTED, E.SAV_TICKET_OPENED, E.SAV_TICKET_ASSIGNE,
})
RAPPELEE, MONTEE = 1, 2
#: Où mène le rappel quotidien des relances, sans prospect désigné.
COCKPIT = '/crm/cockpit'
#: SEM-25 — « Une tâche à 11 h », « Rappel visite » : l'heure est passée. La
#: tâche reste dans Tâches, la visite dans Visites. Une visite réservée par un
#: client porte le même type et reste, elle, à traiter : d'où le titre.
RAPPEL_VISITE = 'Rappel visite'


def _ouvertes(company):
    return Notification.objects.filter(
        Q(title=TITRE_LEAD_ASSIGNE) | ~Q(event_type=E.LEAD_ASSIGNED),
        company=company, event_type__in=SUIVIS, terminee_le__isnull=True,
        programmee_pour__isnull=True, archived=False,
        au_resume=False).exclude(dossier='')


def terminer_rappels_perimes(company, maintenant):
    """SEM-17 — « 1 relance à faire aujourd'hui » d'un jour passé : quand la
    relance est faite, aucun rappel neuf ne vient prendre sa place. Une ligne
    reportée par la personne reste à elle."""
    jour = timezone.localtime(maintenant).replace(
        hour=0, minute=0, second=0, microsecond=0)
    return terminer(Notification.objects.filter(
        Q(event_type=E.RELANCE_DUE, dossier='', link=COCKPIT)
        | Q(event_type=E.TACHES_RAPPEL)
        | Q(event_type=E.APPOINTMENT_REMINDER,
            title__startswith=RAPPEL_VISITE),
        company=company, created_at__lt=jour, terminee_le__isnull=True,
        programmee_pour__isnull=True))


def _deja_relancee(ligne):
    """Un autre « à faire » sur le même dossier est arrivé depuis."""
    return Notification.objects.filter(
        company=ligne.company_id, recipient=ligne.recipient_id,
        dossier=ligne.dossier, event_type__in=ACTION_EVENT_TYPES,
        created_at__gt=ligne.created_at).exists()


def _rappeler(ligne, maintenant):
    """La même ligne revient en haut, non lue, et sonne de nouveau."""
    fenetre = fenetre_de(ligne.recipient, ligne.company, maintenant)
    Notification.objects.filter(pk=ligne.pk).update(
        rappels=RAPPELEE, read=False, read_at=None, vue_le=None,
        retenue_le=None, reportee_le=None, envois=None,
        programmee_pour=fenetre.prochaine_ouverture)
    if fenetre.ouverte:
        services._livrer_differee(ligne.pk, maintenant)


def _au_dessus(ligne):
    """Le supérieur de la personne ; sans lui, qui répond de ce type."""
    from django.contrib.auth import get_user_model
    superieur = ligne.recipient.supervisor
    if peut_se_connecter(superieur):
        candidats = get_user_model().objects.filter(pk=superieur.pk)
    else:
        candidats = services.resolve_recipients(ligne.company, ligne.event_type)
    deja = Notification.objects.filter(
        company=ligne.company_id, dossier=ligne.dossier,
        event_type=ligne.event_type, terminee_le__isnull=True)
    return candidats.exclude(pk__in=deja.values('recipient'))


def _monter(ligne, absent=False):
    """``absent`` : la personne ne peut plus se connecter, la rappeler ne
    servirait à rien."""
    nom = ligne.recipient.get_full_name() or ligne.recipient.username
    services.notify_many(
        list(_au_dessus(ligne)), ligne.event_type, ligne.title,
        body=ligne.body, link=ligne.link, company=ligne.company,
        reason=NotificationReason.MANAGER, auteur=None,
        objet=ligne.objet or ligne.title, dossier=ligne.dossier,
        phrase=f"L'accès de {nom} est terminé." if absent
        else f'Sans suite chez {nom}, déjà rappelé.')
    Notification.objects.filter(pk=ligne.pk).update(rappels=MONTEE)


def relancer(company, maintenant=None):
    """Balayage quotidien ; rend le nombre de rappels et de montées."""
    maintenant = maintenant or timezone.now()
    jour = timezone.localtime(maintenant).date()
    terminer_rappels_perimes(company, maintenant)
    rappel, montee = services.approval_reminder_thresholds(company)
    faits = 0
    for ligne in _ouvertes(company).filter(rappels__lt=MONTEE).select_related(
            'recipient', 'recipient__supervisor', 'company'):
        rappelee = ligne.rappels == RAPPELEE
        du = ajouter_jours_ouvres(
            timezone.localtime(ligne.created_at).date(),
            max(montee - rappel, 1) if rappelee else rappel, company)
        if jour < du:
            continue
        try:
            absent = not peut_se_connecter(ligne.recipient)
            if rappelee or absent:
                _monter(ligne, absent)
            elif _deja_relancee(ligne):
                continue
            else:
                _rappeler(ligne, maintenant)
            faits += 1
        except Exception:  # noqa: BLE001 — une ligne n'arrête pas les autres (D-ENF22-BLE001)
            logger.warning('NT-41 : ligne %s non relancée', ligne.pk,
                           exc_info=True)
    return faits
