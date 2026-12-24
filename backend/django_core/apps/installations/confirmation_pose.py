"""ACHT1902 (D-CHL5-3, D-CHL5-16) — confirmation de la date de pose par le
client. UNE source, lue par la page publique (``pose.confirmation_client``),
par les routes du bureau (``views/confirmation_pose.py``) et, à brancher par
leurs lots, par « Prêt à poser ? », la prochaine action et le planning.
Contrat : ``contract_samples/chantier_confirmation_date_pose.json``.

RÈGLES
* Une réponse vaut pour UNE date de pose (règle unique ``date_de_pose``). La
  lecture est DÉRIVÉE : quand la date change, la réponse d'avant ne compte
  plus (elle reste en base, rien n'est effacé) ; aucun crochet sur le planning.
* Rien à confirmer (``sans_objet``) : pas de date de pose, date passée, pose
  commencée (statut « en cours » et au-delà) ou chantier annulé.
* « Autre date » ne change JAMAIS le planning : une tâche est créée pour le
  responsable du chantier ; une seule par date proposée.
* Aucun envoi vers l'extérieur, aucun texte libre du client.
"""
import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from core.dates import aujourd_hui_local

from .date_de_pose import date_de_pose, poses_par_chantier
from .models import Installation, ReponseDatePose
from .nom_client import nom_personne

logger = logging.getLogger(__name__)

SANS_OBJET = 'sans_objet'
A_CONFIRMER = 'a_confirmer'
CONFIRMEE = 'confirmee'
AUTRE_DATE_PROPOSEE = 'autre_date_proposee'

#: Qui a confirmé quand la réponse vient du lien de suivi.
LE_CLIENT = 'le client'
#: Borne de la date qu'un client peut proposer (jours après aujourd'hui).
JOURS_MAX_PROPOSITION = 180
RESUME_TACHE = 'Le client propose une autre date de pose'

MESSAGE_SANS_OBJET = "Il n'y a pas de date de pose à confirmer pour ce chantier."


class DatePoseChangee(Exception):
    """La date lue par l'appelant n'est plus la date de pose (ou plus rien
    n'est à confirmer) : rien n'est écrit. ``str()`` = le message à afficher."""


def date_a_confirmer(installation, jour=None, poses=None):
    """La date de pose que le client peut encore confirmer, ou ``None``
    (``sans_objet``)."""
    if installation.annule:
        return None
    ordre = [str(s) for s in Installation.STATUT_ORDER]
    canon = Installation.canonical_statut(installation.statut)
    if canon in ordre and ordre.index(canon) >= ordre.index(str(Installation.Statut.EN_COURS)):
        return None
    jour = jour or aujourd_hui_local()
    debut = date_de_pose(installation, jour, poses)
    return debut if debut is not None and debut >= jour else None


def _lecture(installation, date, reponse):
    """Forme du bureau sans ``peut_confirmer`` ; ``reponse`` = la ligne
    enregistrée pour ``date`` (ou ``None``)."""
    forme = {'installation': installation.pk, 'etat': SANS_OBJET, 'date': None,
             'confirmee_le': None, 'canal': None, 'par': None,
             'date_proposee': None, 'proposee_le': None, 'tache': None}
    if date is None:
        return forme
    forme.update(etat=A_CONFIRMER, date=date.isoformat())
    if reponse is None:
        return forme
    if reponse.reponse == ReponseDatePose.Reponse.CONFIRMEE:
        par = (LE_CLIENT if reponse.canal == ReponseDatePose.Canal.LIEN_CLIENT
               else nom_personne(reponse.par))
        forme.update(etat=CONFIRMEE, confirmee_le=reponse.repondu_le.isoformat(),
                     canal=reponse.canal, par=par)
    else:
        forme.update(etat=AUTRE_DATE_PROPOSEE,
                     date_proposee=reponse.date_proposee.isoformat(),
                     proposee_le=reponse.repondu_le.isoformat(),
                     tache=reponse.tache_id)
    return forme


def confirmation_date_pose(installation, peut_confirmer=False, jour=None):
    """Forme du bureau pour UN chantier (une requête de réponse)."""
    date = date_a_confirmer(installation, jour)
    reponse = None
    if date is not None:
        reponse = (ReponseDatePose.objects.select_related('par')
                   .filter(installation=installation, company_id=installation.company_id,
                           date_pose=date).first())
    forme = _lecture(installation, date, reponse)
    forme['peut_confirmer'] = bool(peut_confirmer) and date is not None
    return forme


def confirmations_date_pose(installations, peut_confirmer=False, jour=None):
    """Formes du bureau d'une LISTE de chantiers, ``sans_objet`` écartés : une
    requête pour les poses, une pour les réponses, quel que soit le nombre."""
    installations = list(installations)
    jour = jour or aujourd_hui_local()
    poses = poses_par_chantier(installations)
    dates = {}
    for inst in installations:
        date = date_a_confirmer(inst, jour, poses.get(inst.pk, []))
        if date is not None:
            dates[inst.pk] = date
    reponses = {}
    if dates:
        for rep in (ReponseDatePose.objects.select_related('par')
                    .filter(installation_id__in=list(dates),
                            company_id__in={i.company_id for i in installations})):
            if dates.get(rep.installation_id) == rep.date_pose:
                reponses[rep.installation_id] = rep
    formes = []
    for inst in installations:
        if inst.pk in dates:
            forme = _lecture(inst, dates[inst.pk], reponses.get(inst.pk))
            forme['peut_confirmer'] = bool(peut_confirmer)
            formes.append(forme)
    return formes


def confirmation_client(installation, jour=None):
    """Forme RÉDUITE servie au client (``pose.confirmation_client``) : aucune
    personne, aucune tâche ; ``None`` quand rien n'est à confirmer."""
    forme = confirmation_date_pose(installation, jour=jour)
    if forme['etat'] == SANS_OBJET:
        return None
    return {cle: forme[cle] for cle in
            ('etat', 'date', 'confirmee_le', 'canal', 'date_proposee')}


def date_proposee_valide(date_proposee, date, jour=None):
    """Message d'erreur d'une date proposée par le client, ou ``None`` si elle
    est recevable : après aujourd'hui, à ``JOURS_MAX_PROPOSITION`` jours au
    plus, différente de la date annoncée."""
    jour = jour or aujourd_hui_local()
    if date_proposee <= jour:
        return 'Proposez une date à venir.'
    if date_proposee > jour + timedelta(days=JOURS_MAX_PROPOSITION):
        return f'Proposez une date dans les {JOURS_MAX_PROPOSITION} prochains jours.'
    if date_proposee == date:
        return "C'est déjà la date prévue : confirmez-la, ou proposez une autre date."
    return None


def _tache_autre_date(installation, date, date_proposee):
    """La tâche du responsable (``records.Activity``, visible dans « Mes
    activités »), échéance le jour même ; ``None`` si elle n'a pas pu être
    créée (la réponse du client est gardée quand même)."""
    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Activity

    from .livraison_client_notify import assigne_tache_chantier
    try:
        with transaction.atomic():
            tache = Activity.objects.create(
                company=installation.company,
                content_type=ContentType.objects.get_for_model(Installation),
                object_id=installation.pk,
                summary=RESUME_TACHE,
                note=(f'Date annoncée : {date:%d/%m/%Y}. Date proposée par le client : '
                      f'{date_proposee:%d/%m/%Y}. Le planning n\'a pas été modifié : '
                      'rappelez le client puis replanifiez la pose si vous êtes d\'accord.'),
                due_date=timezone.localdate(), created_by=None)
            assigne_tache_chantier(tache, installation)
        return tache
    except Exception:  # la réponse du client ne se perd pas pour une tâche
        logger.exception('ACHT1902 : tâche « autre date » non créée (chantier %s)',
                         installation.pk)
        return None


def enregistrer_reponse(installation, date, *, canal, par=None, date_proposee=None):
    """Écrit la réponse à la date de pose ``date`` : confirmation
    (``date_proposee`` vide) ou autre date. ``DatePoseChangee`` si ``date``
    n'est plus la date à confirmer (rien n'est écrit). IDEMPOTENT : la même
    réponse rejouée ne crée ni ligne ni tâche de plus. Rend la ligne."""
    with transaction.atomic():
        # Verrou du chantier : deux réponses croisées s'écrivent l'une après l'autre.
        installation = Installation.objects.select_for_update().get(pk=installation.pk)
        attendue = date_a_confirmer(installation)
        if attendue is None:
            raise DatePoseChangee(MESSAGE_SANS_OBJET)
        if attendue != date:
            raise DatePoseChangee(
                f'La date de pose a changé : elle est maintenant le {attendue:%d/%m/%Y}. '
                'Rechargez la page.')
        voulue = (ReponseDatePose.Reponse.AUTRE_DATE if date_proposee
                  else ReponseDatePose.Reponse.CONFIRMEE)
        ligne = ReponseDatePose.objects.filter(
            installation=installation, date_pose=date).first()
        if (ligne is not None and ligne.reponse == voulue
                and ligne.date_proposee == date_proposee):
            return ligne  # rejeu : rien de plus
        if ligne is None:
            ligne = ReponseDatePose(company_id=installation.company_id,
                                    installation=installation, date_pose=date)
        ligne.reponse, ligne.canal = voulue, canal
        ligne.par, ligne.date_proposee = par, date_proposee
        ligne.repondu_le = timezone.now()
        ligne.tache = (_tache_autre_date(installation, date, date_proposee)
                       if date_proposee else None)
        ligne.save()
        return ligne
