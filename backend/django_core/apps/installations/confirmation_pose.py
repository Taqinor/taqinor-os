"""ACHT1902 (D-CHL5-3, D-CHL5-16) — confirmation de la date de pose par le
client. UNE source, lue par la page publique (``pose.confirmation_client``),
par les routes du bureau (``views/confirmation_pose.py``) et, à brancher par
leurs lots, par « Prêt à poser ? », la prochaine action et le planning.
Contrat : ``contract_samples/chantier_confirmation_date_pose.json``.

RÈGLES
* Une réponse vaut pour UNE date de pose (règle unique ``date_de_pose``).
  TOUTE modification de cette date invalide la réponse, même un retour à
  l'ancienne date : ``perimer`` la marque (``perimee_le``, rien n'est effacé) à
  chaque enregistrement d'un chantier ou d'une intervention (signaux posés
  dans ``models_suivi_client``), et une réponse périmée ne se relit plus.
* Rien à confirmer (``sans_objet``) : pas de date de pose, date passée, pose
  commencée (statut « en cours » et au-delà, une pose déjà partie, ou un jour
  de pose déjà passé) ou chantier annulé.
* « Autre date » ne change JAMAIS le planning : UNE tâche vivante par
  chantier pour le responsable (une nouvelle proposition la met à jour), close
  quand la date est confirmée.
* Aucun envoi vers l'extérieur, aucun texte libre du client.
"""
import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from core.dates import aujourd_hui_local

from .date_de_pose import date_de_pose, poses_par_chantier
from .models import Installation, Intervention, ReponseDatePose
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


def chantiers_lisibles(request):
    """Portée des lectures greffées à UNE fiche (confirmation, photos pour le
    client) : celle de la fiche. En LECTURE, le technicien affecté à une
    intervention non annulée du chantier le lit aussi (200 réduit, sans droit
    d'écrire) au lieu d'un 404 à chaque ouverture ; l'écriture garde la portée
    stricte (``selectors.chantiers_visibles``)."""
    from rest_framework.permissions import SAFE_METHODS

    from .selectors import chantiers_visibles, scoper_chantiers_du_technicien
    user = request.user
    if request.method in SAFE_METHODS:
        return scoper_chantiers_du_technicien(
            Installation.objects.filter(company=user.company), user)
    return chantiers_visibles(user)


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
    if poses is None:
        poses = poses_par_chantier([installation]).get(installation.pk, [])
    if _pose_commencee(poses, jour):
        return None
    debut = date_de_pose(installation, jour, poses)
    return debut if debut is not None and debut >= jour else None


_AVANT_DEPART = (Intervention.Statut.A_PREPARER, Intervention.Statut.PRETE)


def _pose_commencee(poses, jour):
    """Une pose déjà partie (au-delà de « Prête ») ou un jour de pose déjà
    passé : au 2e jour d'une pose, plus rien n'est à confirmer."""
    return any(p.statut not in _AVANT_DEPART or p.date_prevue < jour for p in poses)


def perimer(installation):
    """Marque périmée toute réponse vivante dont la date n'est plus LA date de
    pose du chantier. Appelée après chaque enregistrement d'un chantier ou
    d'une intervention : un retour à l'ancienne date ne la fait pas revivre.
    Une requête quand aucune réponse n'est vivante (le cas courant)."""
    vivantes = list(ReponseDatePose.objects.filter(
        installation_id=installation.pk, perimee_le__isnull=True))
    if not vivantes:
        return 0
    poses = poses_par_chantier([installation]).get(installation.pk, [])
    actuelle = date_de_pose(installation, aujourd_hui_local(), poses)
    perimees = [r.pk for r in vivantes if r.date_pose != actuelle]
    if perimees:
        ReponseDatePose.objects.filter(pk__in=perimees).update(perimee_le=timezone.now())
    return len(perimees)


def perimer_apres_ecriture(instance):
    """Récepteur des signaux : ``instance`` = un chantier ou une intervention.
    Ne casse jamais l'écriture qui l'a déclenché."""
    try:
        installation = instance if isinstance(instance, Installation) else instance.installation
        if installation is not None and installation.pk:
            perimer(installation)
    except Exception:  # l'enregistrement du planning ne dépend pas de cette marque
        logger.exception('ACHT1902 : réponses à la date de pose non périmées (%r)', instance)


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
                           date_pose=date, perimee_le__isnull=True).first())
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
                    .filter(installation_id__in=list(dates), perimee_le__isnull=True,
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


def _taches_ouvertes(installation):
    """Les tâches « autre date » encore ouvertes du chantier (toutes dates de
    pose confondues), la plus récente d'abord."""
    from apps.records.models import Activity
    return Activity.objects.filter(
        company_id=installation.company_id, done=False,
        pk__in=ReponseDatePose.objects.filter(
            installation=installation, tache__isnull=False).values('tache_id')).order_by('-id')


def _clore_taches(installation, sauf=None):
    """Clôt les tâches « autre date » ouvertes du chantier (``sauf`` gardée)."""
    taches = _taches_ouvertes(installation)
    if sauf is not None:
        taches = taches.exclude(pk=sauf.pk)
    return taches.update(done=True, done_at=timezone.now())


def _note_tache(date, date_proposee):
    return (f'Date annoncée : {date:%d/%m/%Y}. Date proposée par le client : '
            f'{date_proposee:%d/%m/%Y}. Le planning n\'a pas été modifié : '
            'rappelez le client puis replanifiez la pose si vous êtes d\'accord.')


def _tache_autre_date(installation, date, date_proposee):
    """LA tâche vivante du responsable (``records.Activity``, visible dans
    « Mes activités »), échéance le jour même : la tâche ouverte du chantier
    est mise à jour, sinon une tâche est créée ; ``None`` si elle n'a pas pu
    l'être (la réponse du client est gardée quand même)."""
    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Activity

    from .livraison_client_notify import assigne_tache_chantier
    try:
        with transaction.atomic():
            tache = _taches_ouvertes(installation).first()
            if tache is not None:
                tache.note, tache.due_date = _note_tache(date, date_proposee), timezone.localdate()
                tache.save(update_fields=['note', 'due_date'])
                _clore_taches(installation, sauf=tache)
                return tache
            tache = Activity.objects.create(
                company=installation.company,
                content_type=ContentType.objects.get_for_model(Installation),
                object_id=installation.pk,
                summary=RESUME_TACHE, note=_note_tache(date, date_proposee),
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
        if (ligne is not None and ligne.perimee_le is None and ligne.reponse == voulue
                and ligne.date_proposee == date_proposee):
            return ligne  # rejeu : rien de plus
        if ligne is None:
            ligne = ReponseDatePose(company_id=installation.company_id,
                                    installation=installation, date_pose=date)
        ligne.reponse, ligne.canal = voulue, canal
        ligne.par, ligne.date_proposee = par, date_proposee
        ligne.repondu_le, ligne.perimee_le = timezone.now(), None
        if date_proposee:
            ligne.tache = _tache_autre_date(installation, date, date_proposee)
        else:
            _clore_taches(installation)  # date confirmée : plus rien à rappeler
            ligne.tache = None
        ligne.save()
        _noter_au_fil(installation, date, date_proposee, canal, par)
        return ligne


def _noter_au_fil(installation, date, date_proposee, canal, par):
    """Rejeu G1 — la réponse du client laisse une ligne lisible au fil du
    chantier (journal d'activité) ; une réponse rejouée n'en écrit pas."""
    from .activity import log_note
    from .prochaine_action import _jour
    par_telephone = canal == ReponseDatePose.Canal.TELEPHONE
    if date_proposee:
        texte = f'Le client propose le {_jour(date_proposee)} au lieu du {_jour(date)}.'
    elif par_telephone:
        texte = f'Le client a confirmé la pose du {_jour(date)} par téléphone.'
    else:
        texte = f'Le client a confirmé la pose du {_jour(date)}.'
    log_note(installation, par if par_telephone else None, texte)


#: Corps admis de la réponse du client à sa date de pose, et rien d'autre.
CLES_REPONSE = frozenset({'reponse', 'date', 'date_proposee'})


def _lire_reponse(corps):
    """``(date, date_proposee)`` validées, ou ``(None, {champ: message})``."""
    from rest_framework.exceptions import ValidationError

    from core.champs_stricts import date_ou_400
    if not isinstance(corps, dict) or set(corps) - CLES_REPONSE:
        return None, {'detail': 'Seuls reponse, date et date_proposee sont acceptés.'}
    reponse = corps.get('reponse')
    if not isinstance(reponse, str) or reponse not in ('confirmer', 'autre_date'):
        return None, {'reponse': 'Réponse attendue : confirmer ou autre_date.'}
    try:
        date = date_ou_400(corps.get('date'), 'date')
        proposee = date_ou_400(corps.get('date_proposee'), 'date_proposee')
    except ValidationError as exc:
        return None, exc.detail
    if date is None:
        return None, {'date': 'La date de pose lue est obligatoire.'}
    if reponse == 'confirmer' and proposee is not None:
        return None, {'date_proposee': 'Aucune date à proposer avec « confirmer ».'}
    if reponse == 'autre_date':
        message = ('Indiquez la date que vous proposez.' if proposee is None
                   else date_proposee_valide(proposee, date))
        if message:
            return None, {'date_proposee': message}
    return (date, proposee), None


def repondre(installation, corps, canal):
    """La réponse du client, lue et écrite de la même façon depuis son lien de
    suivi et depuis son espace : ``(corps de la réponse, code)``."""
    lu, erreur = _lire_reponse(corps)
    if erreur is not None:
        return erreur, 400
    try:
        enregistrer_reponse(installation, lu[0], canal=canal, date_proposee=lu[1])
    except DatePoseChangee as exc:
        return {'detail': str(exc)}, 409
    return {'confirmation_client': confirmation_client(installation)}, 200
