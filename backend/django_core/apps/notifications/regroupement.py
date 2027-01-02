"""NT-24 — ce qui se répète tient en UNE ligne, qui se met à jour.

Le client ouvre cinq fois son devis en une heure : une ligne qui compte
« ×5 » avec la dernière heure, et un seul push. Une ligne encore retenue par la
nuit absorbe toutes les répétitions de la nuit.

NT-28 — ce qui se retouche n'envoie qu'une fois, à la fin : la ligne est tout
de suite dans la cloche, l'envoi hors de l'application attend une minute sans
nouvelle retouche, puis relit le dossier. Une ligne classée ou vue entre-temps
n'envoie rien.
"""
from __future__ import annotations

import datetime
import logging

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from authentication.selectors import peut_se_connecter
from core.audit_registry import current_request

from .envois import DEJA_SONNE
from .gabarit import PHRASE_MAX, confie
from .heures import SONNENT_A_L_OUVERTURE
from .models import Notification
from .silence import passe_par_la_file
from .traitees import classer, classer_lien
from .types_evenements import EventType

logger = logging.getLogger(__name__)

FENETRE = datetime.timedelta(hours=1)
#: Les types dont chaque émission répète la précédente du même dossier.
REPETITIFS = frozenset({EventType.DEVIS_OPENED})
#: Les types qu'une correction dans la minute remplace.
RETOUCHES = frozenset({
    EventType.LEAD_ASSIGNED, EventType.SAV_TICKET_OPENED,
    EventType.SAV_TICKET_ASSIGNE,
})
ATTENTE = datetime.timedelta(minutes=1)
#: Deux e-mails du même type à moins de cela : le second n'apprend rien.
RAFALE = datetime.timedelta(minutes=5)
#: Ce que deux écrans disent du même geste, sous le même titre : la première
#: ligne suffit.
MEME_FAIT = frozenset({EventType.DA_DECIDEE})
#: Les rappels quotidiens : celui du jour prend la place du précédent, sinon
#: « À faire » garde une ligne périmée par jour.
RAPPELS_DU_JOUR = frozenset({
    EventType.ANNONCE_READ_REMINDER, EventType.RELANCE_DUE,
    # SEM-24 — trois « Message de 15 h » en trois jours, tous ouverts.
    EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_RELANCE,
    EventType.TACHES_BILAN_SOIR,
})
#: SEM-11 — le même prospect sans premier contact, à 5 puis à 30 minutes, puis
#: chaque jour : la dernière alerte remplace les précédentes.
SANS_CONTACT = frozenset({
    EventType.PREMIER_CONTACT_DEPASSE, EventType.LEAD_NON_CONTACTE,
})
#: SEM-23 — « Non ouverte depuis 24 h » puis « Ouverte mais non signée,
#: appelez » sur le même devis : la dernière dit où il en est.
#: SEM-26 — de même une intervention confiée, puis déplacée, puis annulée.
SE_REMPLACENT = (
    SANS_CONTACT, frozenset({EventType.DEVIS_NUDGE_DUE}),
    frozenset({EventType.INTERVENTION_ASSIGNEE,
               EventType.INTERVENTION_REPLANIFIEE,
               EventType.INTERVENTION_ANNULEE}))
#: D'autres messages passent par le type « lead assigné » (activité confiée,
#: score franchi) : seul celui-ci se retouche et se relit.
TITRE_LEAD_ASSIGNE = 'Nouveau lead assigné'
#: F5 — ce que le rappel quotidien écrit un jour sans relance.
RIEN_A_RELANCER = "Aucune relance due aujourd'hui"
AU_RECAPITULATIF = 'compté dans le récapitulatif du matin'
#: SEM-06 — le second message d'une même passation : ses relances héritées.
TITRE_HERITAGE = 'Dossier repris — relances héritées'


def _meme_arrivee(ligne, event_type):
    """Les lignes ouvertes du même prospect, chez la même personne, sous
    l'autre type, nées avec elle."""
    return Notification.objects.filter(
        recipient=ligne['recipient'], dossier=ligne['dossier'],
        event_type=event_type, terminee_le__isnull=True,
        created_at__gte=timezone.now() - ATTENTE)


def _deja_confie(ligne):
    """SEM-18 — chez le Directeur, la demande d'un prospect qu'on vient de lui
    confier se lit tout de suite dans la cloche, en entier ; la passation a
    sonné, et le résumé du lendemain ne la compte pas."""
    from .resume_directeur import a_un_resume
    from .services import ecrire_sans_sonner
    if ligne['event_type'] != EventType.LEAD_NEW or not ligne['dossier'] \
            or not a_un_resume(ligne['recipient']):
        return None
    if not _meme_arrivee(ligne, EventType.LEAD_ASSIGNED).filter(
            title=TITRE_LEAD_ASSIGNE).exists():
        return None
    return ecrire_sans_sonner(ligne)


def attend_l_ouverture(ligne, user):
    """F8 — la ligne est dans la cloche ; son envoi attend les heures de
    travail (celles de la personne, si elle a choisi les siennes). Une ligne
    qu'elle a reportée sonne à l'heure qu'elle a demandée."""
    from .services import _report_hors_fenetre
    return ligne is not None and ligne.reportee_le is None \
        and ligne.event_type in SONNENT_A_L_OUVERTURE \
        and _report_hors_fenetre(
            ligne.event_type, ligne.company, True, user) is not None


def rien_a_relancer(ligne):
    """F5 — « Aucune relance due aujourd'hui » : rien à faire, rien à envoyer.
    Le même message part s'il signale des prospects que personne ne suit."""
    return ligne['event_type'] == EventType.RELANCE_DUE \
        and ligne['title'] == RIEN_A_RELANCER \
        and 'sans responsable' not in ligne['body']


def _sans_sonner(ligne):
    """La ligne d'un rappel du jour qui n'a pas à sonner, ou ``None``."""
    from .envois import RIEN_A_FAIRE
    from .resume_directeur import deja_au_resume
    from .services import ecrire_sans_sonner
    if rien_a_relancer(ligne):
        return ecrire_sans_sonner(
            {**ligne, 'terminee_le': timezone.now()}, RIEN_A_FAIRE)
    if deja_au_resume(ligne):
        return ecrire_sans_sonner(ligne, AU_RECAPITULATIF)
    return None


def _a_deja_attendu(ligne):
    """F3 — « attend depuis 5 min » a déjà prévenu cette personne pour ce
    prospect : « Lead non contacté » garde sa ligne, sans sonner. De même quand
    la sonnerie de l'arrivée attend encore l'ouverture (F8) : elle suffit."""
    from .envois import PARTI
    if not ligne.dossier:
        return False
    siennes = Notification.objects.filter(
        recipient=ligne.recipient_id, dossier=ligne.dossier)
    return siennes.filter(
        Q(envois__push__etat=PARTI) | Q(envois__email__etat=PARTI),
        event_type=EventType.PREMIER_CONTACT_DEPASSE).exists() or any(
        _va_sonner(arrivee) for arrivee in siennes.filter(
            # Cloche coupée, l'arrivée n'est qu'une ligne masquée, due à
            # l'ouverture ; reportée, elle ne prévient pas aujourd'hui.
            Q(envois={}, programmee_pour__isnull=True) | Q(
                envois__isnull=True, reportee_le__isnull=True, au_resume=False,
                programmee_pour__lte=timezone.now()),
            event_type__in=SONNENT_A_L_OUVERTURE, read=False,
            vue_le__isnull=True, terminee_le__isnull=True, archived=False))


def _va_sonner(ligne):
    from .envois import empechement
    from .services import resolve_prefs
    prefs = resolve_prefs(ligne.recipient, ligne.event_type)
    return any(prefs.get(canal) and not empechement(ligne.recipient, canal)
               for canal in ('push', 'email')
               if canal == 'push' or not ligne.sans_email)


def alerte_deja_sonnee(arrivee, resultats, maintenant):
    """F8 — cloche coupée pour les arrivées, et l'arrivée vient de sonner : le
    « Lead non contacté » du même prospect, dû lui aussi à l'ouverture, prend
    sa place dans la cloche sans sonner."""
    from .envois import PARTI, noter
    if arrivee.event_type not in SONNENT_A_L_OUVERTURE or not arrivee.dossier \
            or PARTI not in {etat for etat, _motif in resultats.values()}:
        return
    from .services import resolve_prefs
    alertes = Notification.objects.filter(
        recipient=arrivee.recipient_id, dossier=arrivee.dossier,
        event_type=EventType.LEAD_NON_CONTACTE, au_resume=False,
        reportee_le__isnull=True, programmee_pour__lte=maintenant)
    if not resolve_prefs(
            arrivee.recipient, EventType.LEAD_NON_CONTACTE).get('in_app'):
        alertes.delete()  # ligne masquée : elle n'existait que pour sonner
        return
    for alerte in alertes:
        if Notification.objects.filter(
                pk=alerte.pk, programmee_pour__isnull=False).update(
                    programmee_pour=None, created_at=maintenant, envois={}):
            noter(alerte, push=(PARTI, DEJA_SONNE), email=(PARTI, DEJA_SONNE))


def deja_sonne(ligne, canal='push'):
    """SEM-18 — un prospect arrivé et confié à la même personne dans le même
    geste ne sonne qu'une fois : l'alerte de la demande suffit."""
    from .services import resolve_prefs
    if ligne is not None and ligne.event_type == EventType.LEAD_NON_CONTACTE:
        return _a_deja_attendu(ligne)
    if canal != 'push' or ligne is None \
            or ligne.event_type != EventType.LEAD_ASSIGNED \
            or ligne.title != TITRE_LEAD_ASSIGNE or not ligne.dossier:
        return False
    return Notification.objects.filter(
        # Pas encore envoyée, la demande n'a pas de motif : elle sonnera.
        Q(envois__push__motif__isnull=True)
        | ~Q(envois__push__motif=DEJA_SONNE),
        recipient=ligne.recipient_id, dossier=ligne.dossier,
        event_type=EventType.LEAD_NEW, au_resume=False,
        terminee_le__isnull=True,
        created_at__range=(ligne.created_at - ATTENTE,
                           ligne.created_at + ATTENTE),
    ).exists() and resolve_prefs(
        ligne.recipient, EventType.LEAD_NEW)['push']


def email_de_trop(ligne, resultats):
    """F2 — pas d'e-mail « attend depuis 5 min » quand le téléphone a reçu
    l'alerte ; il part si le push a raté ou si aucun appareil n'est activé.
    SEM-21 — « Lead non contacté » : un e-mail par rafale, pas cinq."""
    from . import envois
    if ligne is None or resultats.get('push', ('',))[0] != envois.PARTI \
            or ligne.event_type not in SANS_CONTACT:
        return False
    if ligne.event_type == EventType.PREMIER_CONTACT_DEPASSE:
        return True
    return Notification.objects.filter(
        recipient=ligne.recipient_id, event_type=ligne.event_type,
        created_at__gte=ligne.created_at - RAFALE,
        envois__email__etat=envois.PARTI, envois__email__motif='',
    ).exclude(pk=ligne.pk).exists()


def est_retouche(event_type, title, dossier):
    return bool(dossier) and event_type in RETOUCHES and (
        event_type != EventType.LEAD_ASSIGNED or title == TITRE_LEAD_ASSIGNE)


def _lot_de(ligne):
    """Les prospects confiés à cette personne par la requête en cours."""
    requete = current_request()
    if requete is None or ligne['event_type'] != EventType.LEAD_ASSIGNED \
            or not ligne['dossier'].startswith('lead:'):
        return None
    lots = vars(requete).setdefault('_notif_prospects_confies', {})
    lot = lots.setdefault(ligne['recipient'].pk, {
        'dossiers': set(), 'emises': [], 'ligne': None,
        'debut': timezone.now()})
    if ligne['title'] == TITRE_LEAD_ASSIGNE:
        lot['dossiers'].add(ligne['dossier'])
    return lot if ligne['dossier'] in lot['dossiers'] else None


def _heritage(ligne):
    """SEM-06 — un prospect confié avec ses relances : la ligne qui le confie
    dit aussi les relances, sans seconde ligne ni second envoi."""
    garde = Notification.objects.filter(
        recipient=ligne['recipient'], event_type=ligne['event_type'],
        dossier=ligne['dossier'], title=TITRE_LEAD_ASSIGNE,
        terminee_le__isnull=True).order_by('-pk').first()
    if garde is not None:
        garde.phrase = f"{garde.phrase} {ligne['body']}".strip()[:PHRASE_MAX]
        garde.save(update_fields=['phrase'])
    return garde


def en_masse(ligne):
    """NT-49 — un seul geste qui confie plusieurs prospects à une personne
    tient en UNE ligne, qui les compte. Rend cette ligne, sinon ``None``."""
    lot = _lot_de(ligne)
    if lot is None:
        return None
    if len(lot['dossiers']) < 2:
        return _heritage(ligne) if ligne['title'] == TITRE_HERITAGE else None
    if lot['ligne'] is None:
        emises = Notification.objects.filter(
            recipient=ligne['recipient'], event_type=ligne['event_type'],
            dossier__in=lot['dossiers'], created_at__gte=lot['debut'])
        garde = emises.filter(title=TITRE_LEAD_ASSIGNE).order_by('pk').first()
        if garde is None:
            return None
        lot['ligne'] = garde
        emises.exclude(pk=garde.pk).delete()
        for autre in lot['emises']:
            autre.absorbee = autre.pk is None or autre.pk != garde.pk
    garde = lot['ligne']
    nombre = f"{len(lot['dossiers'])} prospects"
    if garde.objet != nombre:
        garde.objet = garde.body = nombre
        garde.phrase = confie('ces prospects', garde.auteur)
        garde.dossier, garde.link = '', '/crm/leads'
        garde.save(update_fields=[
            'objet', 'body', 'phrase', 'dossier', 'link'])
    return garde


def emise(instance, ligne):
    """Retient une ligne qui vient d'être écrite : si le geste en confie
    d'autres, son envoi, encore en attente, n'a plus lieu d'être."""
    lot = _lot_de(ligne) if instance is not None else None
    if lot is not None:
        lot['emises'].append(instance)


def regrouper(ligne, maintenant=None):
    """Met à jour la ligne déjà reçue dont ``ligne`` (les colonnes d'une
    notification à écrire) est la répétition, et la rend ; sinon ``None``."""
    if ligne['event_type'] in RAPPELS_DU_JOUR and not ligne['dossier']:
        # Le premier rappel remplace aussi l'annonce elle-même.
        classer_lien(ligne['recipient'], {
            ligne['event_type'], EventType.ANNONCE_PUBLISHED}, ligne['link'])
        return _sans_sonner(ligne)
    for types in SE_REMPLACENT:
        if ligne['event_type'] in types and ligne['dossier']:
            classer(ligne['company'], [ligne['dossier']], types,
                    ligne['recipient'].pk)
            return None
    deja_recue = _deja_confie(ligne)
    if deja_recue is not None:
        return deja_recue
    if ligne['event_type'] in MEME_FAIT:
        return Notification.objects.filter(
            recipient=ligne['recipient'], event_type=ligne['event_type'],
            title=ligne['title'],
            created_at__gte=timezone.now() - ATTENTE).first()
    retouche = est_retouche(
        ligne['event_type'], ligne['title'], ligne['dossier'])
    if not ligne['dossier'] or not (
            retouche or ligne['event_type'] in REPETITIFS):
        return None
    maintenant = maintenant or timezone.now()
    with transaction.atomic():
        deja = Notification.objects.select_for_update().filter(
            recipient=ligne['recipient'], company=ligne['company'],
            event_type=ligne['event_type'], dossier=ligne['dossier'],
            terminee_le__isnull=True,
            # « ouvert » puis « rouvert » : la même proposition. Sur un dossier
            # plus large (un prospect), un autre message n'est pas une répétition.
            **({} if ligne['dossier'].startswith('devis:')
               else {'title': ligne['title']}),
        ).order_by('-created_at', '-id').first()
        if deja is None:
            return None
        premiere = deja.premiere_le or deja.created_at
        depuis, fenetre = (deja.created_at, ATTENTE) if retouche \
            else (premiere, FENETRE)
        if deja.programmee_pour is None and maintenant - depuis > fenetre:
            return None
        for champ in ('title', 'body', 'link', 'objet', 'phrase'):
            setattr(deja, champ, ligne[champ])
        deja.auteur_id = ligne['auteur_id']
        if not retouche:
            deja.occurrences += 1
            deja.premiere_le = premiere
        if deja.programmee_pour is None:
            deja.retenue_le = None
            if retouche:  # son envoi, d'après la retouche, est de nouveau dû
                deja.envois, deja.reportee_le = {}, None
        deja.created_at = maintenant
        deja.read, deja.read_at, deja.vue_le = False, None, None
        deja.save()
        return deja


def attendre(ligne, prefs=None):
    """True si l'envoi hors de l'application de ``ligne`` est pris en charge
    ici : il partira une minute après la dernière retouche, ou à son tour si le
    geste prévient beaucoup de monde par les canaux ``prefs``."""
    if ligne is None:
        return False
    from . import groupe
    retouche = groupe.cle(ligne) or est_retouche(
        ligne.event_type, ligne.title, ligne.dossier)
    if not retouche and not (
            prefs and (prefs.get('push') or prefs.get('email'))
            and passe_par_la_file()):
        return False
    if ligne.programmee_pour is None:
        pk, touchee = ligne.pk, ligne.created_at.isoformat()
        attente = ATTENTE.total_seconds() if retouche else 0
        transaction.on_commit(lambda: _planifier(pk, touchee, attente))
    return True


def attendre_ensemble(ligne):
    """F4, F7 — une ligne qui vient d'être livrée attend celles qui la suivent ;
    faux si son type part seul."""
    from . import groupe
    if not groupe.cle(ligne):
        return False
    livree = Notification.objects.only('created_at').get(pk=ligne.pk)
    transaction.on_commit(lambda: _planifier(
        livree.pk, livree.created_at.isoformat(), ATTENTE.total_seconds()))
    return True


def _planifier(pk, touchee, attente):
    from .sweeps import envoyer_apres_retouches
    try:
        envoyer_apres_retouches.apply_async(
            (pk, touchee), countdown=attente, retry=False)
    except Exception:  # noqa: BLE001 — sans file d'attente, l'envoi part (D-ENF22-BLE001)
        logger.warning('NT-28 : attente impossible, envoi immédiat (%s)', pk,
                       exc_info=True)
        envoyer(pk, touchee)


def _relire(ligne):
    """Le dossier a pu changer pendant l'attente ; False s'il a disparu."""
    # NT-49 — une ligne qui compte plusieurs prospects n'a pas de dossier.
    if ligne.event_type != EventType.LEAD_ASSIGNED or not ligne.dossier:
        return True
    from apps.crm.models import Lead

    from .signals import textes_du_lead
    cle = ligne.dossier.partition(':')[2]
    lead = Lead.objects.filter(company=ligne.company_id, pk=cle).first() \
        if cle.isdigit() else None
    if lead is None:
        return False
    for champ, valeur in textes_du_lead(lead).items():
        setattr(ligne, champ, valeur)
    ligne.save(update_fields=['body', 'objet'])
    return True


def envoyer(pk, touchee):
    """L'envoi attendu de la ligne ``pk``, sauf si elle a été retouchée depuis
    ``touchee``, lue ou classée. Rend True s'il est parti."""
    from . import groupe
    from .droits import compte_dans, peut_voir
    from .services import _diffuser_hors_app, resolve_prefs
    ligne = Notification.objects.select_related('recipient', 'company').filter(
        pk=pk, read=False, vue_le__isnull=True, terminee_le__isnull=True,
        programmee_pour__isnull=True).first()
    if ligne is None or ligne.created_at.isoformat() != touchee:
        return False
    if not peut_se_connecter(ligne.recipient) or not _relire(ligne):
        return False
    user = compte_dans(ligne.recipient, ligne.company)
    if not peut_voir(user, ligne.event_type, ligne.link):
        return False
    prefs = resolve_prefs(user, ligne.event_type)
    ensemble = [
        autre for autre in groupe.du_groupe(ligne, user)
        if autre.pk == ligne.pk or _relire(autre)] if groupe.cle(ligne) else []
    if len(groupe.par_dossier(ensemble)) > 1:
        # La dernière arrivée envoie pour toutes.
        return ensemble[-1].pk == ligne.pk and groupe.envoyer(
            ensemble, user, prefs)
    _diffuser_hors_app(
        user, ligne.company, ligne.event_type, ligne.title,
        ligne.body, ligne.link or None, prefs, instance=ligne,
        skip_email=ligne.sans_email)
    return True
