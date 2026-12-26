"""Copilote vague 2 (CHTA5, D-W2-CHT-1) — « planifie la pose » en UN geste
confirmé : date de pose (et de fin) du CHANTIER, PUIS l'intervention de pose
(créée, ou la pose ouverte déplacée) et son technicien. Sans elle, une
date de pose ne met rien dans la journée de personne : « Ma journée » ne lit
que les interventions.

Route : ``POST chantiers/{id}/planifier-pose/`` (contrat
``contract_samples/chantier_planifier_pose.json``) ; le glisser de l'agenda
passe par :func:`deplacer_pose_par_l_agenda`, les jours d'une pose de plusieurs
jours par :func:`deplacer_jours`. Règles :

* le STATUT du chantier ne change JAMAIS ici (son seul écrivain reste
  ``services.changer_statut_chantier`` ; la date est posée d'abord, le
  passage à « Planifié » reste un geste de l'écran) ;
* le technicien donné est celui de l'INTERVENTION, jamais le responsable du
  chantier, qui ne change que par le geste « changer le responsable »
  (D-CHL5-55) ;
* la garde d'acompte de l'écran (YSERV1 / ACSV12 : une pose DATÉE pour la
  première fois sur un chantier dont l'acompte exigé n'est pas encaissé) est
  appliquée telle quelle, SANS passe-outre : aucun motif n'entre ici ;
* refus nommés (:class:`PoseRefusee`) : chantier annulé, clôturé ou déjà posé,
  date passée, fin avant début, technicien inconnu, pose déjà commencée ;
* tout est atomique, la ligne du chantier verrouillée ; les notifications
  partent après le commit (``on_commit`` des notifieurs existants).
"""
import copy

from django.db import transaction

from core import audit_registry
from core.dates import aujourd_hui_local

from . import activity, intervention_activity
from .date_de_pose import _choisir, date_de_pose, date_fixee, date_saisie

MOTIF_ASSISTANT = "Planifiée par l'assistant"
MOTIF_AGENDA = 'Agenda — glisser-déposer'
MOTIF_PLANNING = 'Planning'
#: « L'équipe n'est pas donnée » (``None`` donné = sans équipe).
EQUIPE_NON_DITE = object()


class PoseRefusee(Exception):
    """Refus nommé : ``statut_http`` (400 ou 409), ``champ``, ``code``,
    ``detail`` (phrase française qui dit quoi faire)."""

    def __init__(self, statut_http, champ, code, detail, gel=False):
        super().__init__(detail)
        self.statut_http, self.champ, self.code, self.detail = (
            statut_http, champ, code, detail)
        #: Refus d'un GEL PAR STATUT : jamais une impasse pour le Directeur.
        self.gel = gel

    def corps(self, request=None):
        """Le corps servi ; un gel est marqué pour un Directeur (l'écran lui
        propose « Passer outre », comme sur la fiche)."""
        motif = {'detail': self.detail, 'field': self.champ, 'code': self.code}
        if self.gel:
            from core import passe_outre
            motif = passe_outre.marquer(motif, request)
        return motif


def peut_assigner(user):
    """``technicien_assign`` comme ``HasPermissionOrLegacy`` le lit (rôle fin ;
    compte hérité sans rôle : responsable)."""
    if getattr(user, 'is_superuser', False):
        return True
    if getattr(user, 'role', None):
        return user.has_erp_permission('technicien_assign')
    return bool(getattr(user, 'is_responsable', False))


def _gel_de_statut(inst):
    """``(code, phrase)`` du gel par statut qui ferme la planification, ou
    ``None``."""
    from .models import Installation
    canon = Installation.canonical_statut(inst.statut)
    if inst.annule:
        return 'chantier_annule', 'Ce chantier est annulé : sa pose ne se planifie plus.'
    if canon == Installation.Statut.CLOTURE:
        return 'chantier_cloture', 'Ce chantier est clôturé : sa pose ne se planifie plus.'
    if canon in (Installation.Statut.INSTALLE, Installation.Statut.RECEPTIONNE):
        return 'chantier_deja_pose', 'Ce chantier est déjà posé : rien à planifier.'
    return None


def _verifier_chantier(inst, date_pose, date_fin, aujourdhui, user=None):
    gel = _gel_de_statut(inst)
    if gel is not None:
        # Le directeur peut tout (03/12/2026) : un gel par statut reste la
        # règle de l'équipe, jamais une impasse pour lui — même passe-outre
        # (en-tête), même trace au journal, même motif que sur la fiche.
        from core import passe_outre

        from .garde_acompte import motif_passe_outre
        if not passe_outre.accorde(user=user):
            raise PoseRefusee(409, 'chantier', gel[0], gel[1], gel=True)
        passe_outre.tracer(
            inst, f'Pose planifiée au {date_pose:%d/%m/%Y} malgré le gel ({gel[1]})',
            user=user, motif=motif_passe_outre(),
            changes=[{'field': 'date_pose_prevue',
                      'old': str(inst.date_pose_prevue or ''), 'new': str(date_pose)}])
    if date_pose < aujourdhui:
        raise PoseRefusee(409, 'date_pose_prevue', 'date_passee',
                          "date_pose_prevue : la date est passée ; choisissez "
                          "aujourd'hui ou plus tard.")
    if date_fin is not None and date_fin < date_pose:
        raise PoseRefusee(409, 'date_pose_fin_prevue', 'fin_avant_debut',
                          'date_pose_fin_prevue : la fin précède le début de la pose.')


def _technicien(company_id, technicien_id):
    if technicien_id is None:
        return None
    from django.contrib.auth import get_user_model
    tech = (get_user_model().objects
            .filter(pk=technicien_id, company_id=company_id, is_active=True).first())
    if tech is None:
        raise PoseRefusee(409, 'technicien', 'technicien_inconnu',
                          "technicien : compte inconnu, inactif ou d'une autre société.")
    return tech


def _poses_actives(inst):
    """Les poses non annulées du chantier, verrouillées, la plus tôt datée
    d'abord (sans date : à la fin)."""
    from django.db.models import F

    from .models import Intervention
    return list(Intervention.objects.select_for_update()
                .filter(company_id=inst.company_id, installation_id=inst.pk,
                        type_intervention=Intervention.Type.POSE, annulee=False)
                .order_by(F('date_prevue').asc(nulls_last=True), 'pk'))


def _est_ouverte(pose):
    return pose.statut in (pose.Statut.A_PREPARER, pose.Statut.PRETE)


def _pose_commencee():
    return PoseRefusee(409, 'intervention_pose', 'pose_commencee',
                       "La pose de ce chantier a déjà commencé : elle se "
                       "replanifie depuis l'intervention, à l'écran.")


def jours_a_ecrire(poses, jours):
    """ACHT1935 — ``[(pose, date)]``, le premier jour en tête, pour les couples
    ``(id, date)`` demandés ; un jour introuvable ou commencé refuse le TOUT."""
    demandes = {pk for pk, _ in jours}
    if len(demandes) < len(jours):
        raise PoseRefusee(409, 'jours', 'jour_en_double',
                          'Un même jour de pose est donné deux fois : '
                          "rien n'a été déplacé.")
    par_id = {p.pk: p for p in poses}
    if any(pk not in par_id for pk, _ in jours):
        raise PoseRefusee(409, 'jours', 'jour_introuvable',
                          "Un des jours n'est plus une journée de pose de ce chantier : "
                          "rien n'a été déplacé. Rechargez le planning.")
    if not all(_est_ouverte(par_id[pk]) for pk, _ in jours):
        raise _pose_commencee()
    # Une pose sans date n'est pas encore un jour : le planning ne l'envoie pas.
    oublies = [p for p in poses if _est_ouverte(p) and p.date_prevue and p.pk not in demandes]
    if oublies:
        dits = ', '.join(activity._jour_dit(p.date_prevue) for p in oublies)
        raise PoseRefusee(409, 'jours', 'jours_manquants',
                          "Cette pose a d'autres jours, absents de la demande "
                          f"({dits}) : rien n'a été déplacé. Rechargez le planning.")
    return sorted(((par_id[pk], jour) for pk, jour in jours), key=lambda x: x[1])


def jalons_a_ecrire(interventions, jalons):
    """ACHT1935 — ``[(intervention, date)]`` des jalons qui suivent la pose
    (raccordement, mise en service…), dans l'ordre demandé. Un jalon donné deux
    fois, annulé, absent du chantier ou qui est une journée de pose refuse le
    TOUT ; l'avancement ne refuse rien, comme sur la fiche."""
    if len({pk for pk, _ in jalons}) < len(jalons):
        raise PoseRefusee(409, 'jalons', 'jalon_en_double',
                          "Un même rendez-vous est donné deux fois : rien n'a été déplacé.")
    par_id = {i.pk: i for i in interventions
              if not i.annulee and i.type_intervention != i.Type.POSE}
    if any(pk not in par_id for pk, _ in jalons):
        raise PoseRefusee(409, 'jalons', 'jalon_introuvable',
                          "Un des rendez-vous qui suivent la pose n'est plus sur ce chantier : "
                          "rien n'a été déplacé. Rechargez le planning.")
    return [(par_id[pk], jour) for pk, jour in jalons]


def _deplacer_jalons(inst, user, jalons):
    """Chaque jalon par le service unique ``replanifier`` (compteur,
    confirmation remise à zéro, gardes, fil), dans la transaction de l'appelant."""
    from .models import Intervention
    from .services import replanifier
    if not jalons:
        return
    lues = Intervention.objects.select_for_update().filter(
        company_id=inst.company_id, installation_id=inst.pk, pk__in=[pk for pk, _ in jalons])
    for jalon, jour in jalons_a_ecrire(lues, jalons):
        avant = copy.copy(jalon)
        replanifier(jalon, jour, MOTIF_PLANNING, user)
        intervention_activity.log_changes(avant, jalon, user)


def _pose_ouverte(poses):
    """Parmi ``poses`` (:func:`_poses_actives`), la pose ouverte (à préparer /
    prête) la plus tôt datée, ou ``None`` s'il n'y a aucune pose ; 409 si les poses existantes ont toutes
    commencé (elles se replanifient à l'écran, jamais par l'assistant)."""
    ouvertes = [p for p in poses if _est_ouverte(p)]
    if ouvertes:
        return ouvertes[0]
    if poses:
        raise _pose_commencee()
    return None


def _pose_de_l_agenda(poses, date_pose, jour):
    """La pose que l'agenda AFFICHE (règle ``date_de_pose``) : c'est elle qu'on
    glisse. Sans pose datée : la pose ouverte à dater, ou ``None``. 409 si elle
    a commencé, ou si une AUTRE journée de pose tombe avant ``date_pose`` :
    l'agenda montrerait celle-là, pas la date choisie."""
    affichee = _choisir(poses, jour)
    if affichee is None:
        return _pose_ouverte(poses)
    if not _est_ouverte(affichee):
        raise _pose_commencee()
    autre = _choisir([p for p in poses if p.pk != affichee.pk], jour)
    if autre is not None and jour <= autre.date_prevue < date_pose:
        raise PoseRefusee(
            409, 'intervention_pose', 'autre_journee_de_pose',
            'Ce chantier a une autre journée de pose le '
            f'{activity._jour_dit(autre.date_prevue)}, avant la date choisie : '
            "déplacez d'abord cette intervention.")
    return affichee


def _garde_acompte(inst, pose, user):
    """YSERV1 / ACSV12 — une pose datée POUR LA PREMIÈRE FOIS (créée, ou pose
    ouverte sans date) : refus si l'acompte exigé n'est pas encaissé, que le
    Directeur passe outre."""
    if pose is not None and pose.date_prevue is not None:
        return
    from .services import verifier_gate_acompte_planification
    raison = verifier_gate_acompte_planification(inst)
    if not raison:
        return
    from core import passe_outre

    from . import garde_acompte
    if not passe_outre.accorde(user=user):
        raise PoseRefusee(409, 'date_prevue', 'acompte_non_encaisse',
                          f"{raison} Encaissez-le, ou un responsable passe outre "
                          "depuis la fiche du chantier.", gel=True)
    # Une pose ouverte sans date est rejugée, et tracée, par ``replanifier``.
    if pose is None:
        garde_acompte.tracer(inst, user=user)


def garder_premiere_date(inst, champs, request, motif):
    """PATCH du chantier : la première date de pose saisie sur la fiche passe la
    garde commune d'acompte (motif du bureau, ou Directeur)."""
    jour = champs.get('date_pose_prevue')
    if jour and date_de_pose(inst) is None:
        from . import garde_acompte
        from .models import Intervention
        garde_acompte.garder(inst, Intervention.Type.POSE, jour, request, motif)


def effacer_fin_caduque(inst, ancienne, date_pose, user):
    """D-CHL5-6, D-CHL5-52 — LA règle : une pose REPORTÉE (``ancienne`` →
    ``date_pose``, plus tôt ou plus tard) rend caduque la fin de pose saisie ;
    elle est effacée, et le fil du chantier garde la date retirée. La même date
    redonnée, ou une première date (``ancienne`` à ``None``), n'est pas un
    report : seule une fin déjà passée ce jour-là tombe. L'appelant n'appelle
    pas si le report porte sa propre fin. Pose l'attribut sans l'enregistrer
    (l'appelant enregistre) ; ``True`` si une fin a été effacée."""
    fin = inst.date_pose_fin_prevue
    reportee = ancienne is not None and ancienne != date_pose
    if fin is None or (not reportee and fin >= date_pose):
        return False
    inst.date_pose_fin_prevue = None
    activity.log_note(
        inst, user,
        f'Fin de pose prévue le {activity._jour_dit(fin)} effacée : la pose est '
        f'déplacée au {activity._jour_dit(date_pose)}.')
    return True


def effacer_fin_au_patch(inst, ancien, champs, user):
    """D-CHL5-52 — la fiche ou le calendrier (PATCH, ``champs`` validés) viennent
    d'écrire ``date_pose_prevue`` : un report sans nouvelle fin efface
    l'ancienne. Vider la date, ou la fixer pour la première fois, ne reporte
    rien."""
    avant = date_saisie(ancien)
    if ('date_pose_prevue' not in champs or 'date_pose_fin_prevue' in champs
            or None in (avant, inst.date_pose_prevue) or inst.date_pose_prevue == avant):
        return
    if effacer_fin_caduque(inst, avant, inst.date_pose_prevue, user):
        inst.save(update_fields=['date_pose_fin_prevue'])


def date_du_chantier_suivie(saisie, avant, apres, jour):
    """La nouvelle ``date_pose_prevue`` d'un chantier dont une pose vient d'être
    déplacée, ou ``None`` si elle reste. ``avant`` / ``apres`` : dates de ses
    poses actives. Elle suit quand elle ÉTAIT le premier jour de pose, ou la
    date de pose retenue au jour ``jour`` (règle ``date_de_pose`` : une reprise
    après une journée faite). Une date choisie à part des poses, l'estampille
    (``saisie`` à ``None``) et le déplacement d'une journée suivante n'y
    touchent pas ; un déplacement défait la ramène."""
    def retenue(dates):
        return min((d for d in dates if d >= jour), default=max(dates))
    if saisie is None:
        return None
    for lire in (min, retenue):
        if saisie == lire(avant):
            return lire(apres) if lire(apres) != saisie else None
    return None


def deplacement_a_suivre(intervention, champs):
    """À lire AVANT l'enregistrement, ``None`` si celui-ci ne déplace pas une
    pose active de façon à toucher son chantier ; sinon ``{'ancienne',
    'nouvelle', 'efface_fin', 'suit'}``. Une pose créée, ou datée pour la première
    fois, ne déplace rien. ``efface_fin`` : tout report, sauf si l'appelant a déjà
    écrit la nouvelle fin (``_fin_deja_ecrite``). Une journée AJOUTÉE après la fin
    peut encore glisser : tant qu'une autre pose du chantier reste avant la fin,
    la fin saisie tient (Kasbah)."""
    if intervention._state.adding or (champs is not None and 'date_prevue' not in champs):
        return None
    modele = type(intervention)
    nouvelle = modele._meta.get_field('date_prevue').to_python(intervention.date_prevue)
    if nouvelle is None:
        return None
    poses = modele.objects.filter(
        company_id=intervention.company_id, type_intervention=modele.Type.POSE,
        annulee=False, date_prevue__isnull=False)
    avant = (poses.filter(pk=intervention.pk).exclude(date_prevue=nouvelle)
             .values('date_prevue', 'installation_id', 'installation__date_pose_prevue',
                     'installation__date_pose_fin_prevue').first())
    if avant is None:
        return None
    ancienne, debut, fin = (avant['date_prevue'], avant['installation__date_pose_prevue'],
                            avant['installation__date_pose_fin_prevue'])
    efface_fin = (
        fin is not None and not getattr(intervention, '_fin_deja_ecrite', False)
        and not (ancienne > fin and poses.filter(
            installation_id=avant['installation_id'],
            date_prevue__lte=fin).exclude(pk=intervention.pk).exists()))
    # La pose quitte la date du chantier, ou passe avant : tranché sous verrou.
    suit = debut is not None and (ancienne == debut or nouvelle < debut)
    if not (efface_fin or suit):
        return None
    return {'ancienne': ancienne, 'nouvelle': nouvelle, 'efface_fin': efface_fin, 'suit': suit}


def suivre_deplacement(intervention, deplacement):
    """La pose vient d'être déplacée (:func:`deplacement_a_suivre`) : la date
    de pose du chantier suit (:func:`date_du_chantier_suivie`), comme depuis le
    planning et l'agenda, et sa fin caduque est effacée. Un chantier annulé ou
    déjà posé garde sa date. L'auteur est celui de la requête (aucun hors
    requête)."""
    from .models import Installation
    user = getattr(audit_registry.current_request(), 'user', None)
    if not getattr(user, 'is_authenticated', False):
        user = None
    ancienne, nouvelle = deplacement['ancienne'], deplacement['nouvelle']
    with transaction.atomic():
        inst = Installation.objects.select_for_update().filter(
            pk=intervention.installation_id, company_id=intervention.company_id).first()
        if inst is None:
            return
        avant, champs = copy.copy(inst), []
        if deplacement['efface_fin'] and effacer_fin_caduque(
                inst, ancienne, nouvelle, user):
            champs.append('date_pose_fin_prevue')
        if deplacement['suit'] and _gel_de_statut(inst) is None:
            modele = type(intervention)
            autres = list(modele.objects.filter(
                company_id=inst.company_id, installation_id=inst.pk,
                type_intervention=modele.Type.POSE, annulee=False, date_prevue__isnull=False,
            ).exclude(pk=intervention.pk).values_list('date_prevue', flat=True))
            suivie = date_du_chantier_suivie(
                date_saisie(inst), [ancienne, *autres], [nouvelle, *autres],
                aujourd_hui_local())
            if suivie is not None:
                inst.date_pose_prevue = suivie
                champs.append('date_pose_prevue')
        if champs:
            inst.save(update_fields=champs)
        if 'date_pose_prevue' in champs:
            activity.log_changes(avant, inst, user)
    # L'exemplaire tenu par l'intervention ne réécrira pas les anciennes dates.
    tenu = intervention._state.fields_cache.get('installation')
    if tenu is not None:
        for champ in champs:
            setattr(tenu, champ, getattr(inst, champ))


def _ecrire_chantier(inst, user, date_pose, date_fin):
    """Date(s) du chantier, tracées au chatter. Sans nouvelle fin, un report
    efface l'ancienne (:func:`effacer_fin_caduque`)."""
    avant = copy.copy(inst)
    inst.date_pose_prevue = date_pose
    if date_fin is not None:
        inst.date_pose_fin_prevue = date_fin
    else:
        effacer_fin_caduque(inst, date_saisie(avant), date_pose, user)
    inst.custom_data = date_fixee(inst.custom_data)
    inst.save(update_fields=['date_pose_prevue', 'date_pose_fin_prevue', 'custom_data'])
    activity.log_changes(avant, inst, user)


def _ecrire_pose(inst, user, pose, date_pose, tech, *, motif=MOTIF_PLANNING,
                 trace_chantier=False, equipe_dite=EQUIPE_NON_DITE, fin_ecrite=False):
    """Déplace la pose ouverte (service unique ``replanifier`` : compteur de
    reports, confirmation du rendez-vous remise à zéro, trace) ou crée la pose
    (même effets que la création à l'écran). Le technicien affecté est
    notifié. ``trace_chantier`` : seulement si :func:`_ecrire_chantier` n'a pas
    déjà dit ce déplacement au fil. ``fin_ecrite`` : ce report porte sa propre
    fin de pose, déjà sur le chantier."""
    from . import garde_absence
    from .models import Intervention
    from .services import _notifier_intervention_assignee, replanifier
    # Tour 3 du Planning (G3) — la pose confiée à quelqu'un va sur SON équipe
    # (quand il n'en a qu'une), plus sur une ligne personnelle ; la garde
    # d'absence juge cette cible (G1), jamais l'équipe quittée (G2).
    equipe = garde_absence.equipe_du_technicien(inst.company, tech)
    if pose is not None:
        ancien, ancienne_equipe = pose.technicien_id, pose.equipe_ref_id
        if tech is not None and tech.pk != ancien:
            pose.equipe_ref = equipe
        if equipe_dite is not EQUIPE_NON_DITE:
            pose.equipe_ref = equipe_dite
        pose._fin_deja_ecrite = fin_ecrite
        replanifier(pose, date_pose, motif, user,
                    technicien_id=tech.pk if tech is not None else None,
                    trace_chantier=trace_chantier)
        if pose.equipe_ref_id != ancienne_equipe:
            pose.save(update_fields=['equipe_ref'])
        if tech is not None and tech.pk != ancien:
            _notifier_intervention_assignee(pose, user)
        return pose
    installateur = None if tech is not None else inst.technicien_responsable
    franchi = garde_absence.garder_pose(
        inst.company, Intervention.Type.POSE, equipe, date_pose,
        personnes=[p for p in (tech, installateur) if p is not None])
    pose = Intervention.objects.create(
        company_id=inst.company_id, installation=inst,
        type_intervention=Intervention.Type.POSE, date_prevue=date_pose,
        technicien=tech, equipe_ref=equipe, created_by=user)
    garde_absence.tracer(pose, franchi)
    if tech is not None:
        _notifier_intervention_assignee(pose, user)
    elif inst.technicien_responsable_id:
        pose.equipe.add(inst.technicien_responsable_id)
    intervention_activity.log_creation(pose, user)
    activity.log_intervention_ajoutee(
        pose, user, f' ({motif.lower()})' if motif == MOTIF_ASSISTANT else '')
    return pose


def planifier_pose(inst, user, *, date_pose, date_fin=None, technicien_id=None,
                   creer_intervention=True, aujourdhui=None, motif=MOTIF_PLANNING):
    """Planifie la pose de ``inst`` (déjà lu dans la portée de ``user``) ;
    rend le chantier relu. Lève :class:`PoseRefusee` sans rien écrire.

    Technicien de la pose : celui donné ; sinon, pour une pose CRÉÉE, le
    technicien du chantier si ``user`` a le droit d'affecter
    (``technicien_assign``) — sinon personne, l'installateur entre dans
    l'équipe (comme à l'écran)."""
    from .models import Installation
    aujourdhui = aujourdhui or aujourd_hui_local()
    with transaction.atomic():
        inst = Installation.objects.select_for_update().get(pk=inst.pk)
        _verifier_chantier(inst, date_pose, date_fin, aujourdhui, user)
        tech = _technicien(inst.company_id, technicien_id)
        if tech is not None and not creer_intervention:
            raise PoseRefusee(
                409, 'technicien', 'technicien_sans_intervention',
                "technicien : il s'affecte à l'intervention de pose ; planifiez "
                'la pose avec son intervention, ou sans technicien.')
        pose = _pose_ouverte(_poses_actives(inst)) if creer_intervention else None
        if creer_intervention or date_de_pose(inst) is None:
            _garde_acompte(inst, pose, user)
        _ecrire_chantier(inst, user, date_pose, date_fin)
        if creer_intervention:
            if pose is None and tech is None and peut_assigner(user):
                tech = inst.technicien_responsable
            _ecrire_pose(inst, user, pose, date_pose, tech,
                         motif=motif, fin_ecrite=date_fin is not None)
    return inst


def deplacer_pose_par_l_agenda(inst, user, date_pose, aujourdhui=None):
    """Glisser de l'évènement « pose » (``inst`` déjà lu dans la portée de
    ``user``) ; rend le chantier relu, ou lève sans rien écrire.

    * une pose : celle que l'agenda affiche est REPORTÉE par ``replanifier``
      (compteur ``rdv_reschedule_count``, confirmation remise à zéro, trace),
      et la date du chantier suit ;
    * aucune pose : la date saisie seule bouge, aucune intervention n'est créée.

    Refus : :class:`PoseRefusee`, et le 409 ``date_prevue`` des gardes
    d'acompte (première date) et d'absence de ``replanifier``, que le Directeur
    passe outre."""
    from .models import Installation
    aujourdhui = aujourdhui or aujourd_hui_local()
    with transaction.atomic():
        inst = Installation.objects.select_for_update().get(pk=inst.pk)
        _verifier_chantier(inst, date_pose, None, aujourdhui, user)
        pose = _pose_de_l_agenda(_poses_actives(inst), date_pose, aujourdhui)
        # Date du chantier déjà différente de celle de la pose : le diff du
        # chantier ne dirait pas d'où part la pose, le fil le dit en plus.
        divergent = (pose is not None and pose.date_prevue is not None
                     and inst.date_pose_prevue != pose.date_prevue)
        _ecrire_chantier(inst, user, date_pose, None)
        if pose is not None:
            _ecrire_pose(inst, user, pose, date_pose, None, motif=MOTIF_AGENDA,
                         trace_chantier=divergent)
    return inst


def deplacer_jours(inst, user, jours, *, technicien_id=None, equipe_id=EQUIPE_NON_DITE,
                   jalons=(), aujourdhui=None):
    """ACHT1935 — déplace ENSEMBLE les jours d'une pose (``jours`` : couples
    ``(id d'intervention, date)``), la date du chantier et les ``jalons`` qui
    suivent la pose (mêmes couples) : une seule transaction, donc un refus
    (:class:`PoseRefusee`, ou le 409 ``date_prevue`` des gardes de
    ``replanifier``) ne laisse rien déplacé."""
    from . import garde_absence
    from .models import Equipe, Installation
    with transaction.atomic():
        inst = Installation.objects.select_for_update().get(pk=inst.pk)
        a_ecrire = jours_a_ecrire(_poses_actives(inst), jours)
        debut, fin = a_ecrire[0][1], a_ecrire[-1][1]
        fin = fin if len(a_ecrire) > 1 else None
        _verifier_chantier(inst, debut, fin, aujourdhui or aujourd_hui_local(), user)
        tech, equipe = _technicien(inst.company_id, technicien_id), equipe_id
        if equipe_id not in (None, EQUIPE_NON_DITE):
            equipe = Equipe.objects.filter(pk=equipe_id, company_id=inst.company_id).first()
            if equipe is None:
                raise PoseRefusee(409, 'equipe', 'equipe_inconnue', 'equipe : équipe inconnue.')
        for pose, _ in a_ecrire:
            _garde_acompte(inst, pose, user)
        _ecrire_chantier(inst, user, debut, fin)
        for pose, jour in a_ecrire:
            avant = copy.copy(pose)
            _ecrire_pose(inst, user, pose, jour, tech, motif=MOTIF_PLANNING,
                         equipe_dite=equipe, fin_ecrite=fin is not None)
            if (jour, pose.technicien_id) == (avant.date_prevue, avant.technicien_id) and (
                    pose.equipe_ref_id != avant.equipe_ref_id):
                # Seule l'équipe change : ``replanifier`` n'a rien eu à juger.
                garde_absence.tracer(pose, garde_absence.garder_pose(
                    inst.company, pose.type_intervention, pose.equipe_ref, jour))
            intervention_activity.log_changes(avant, pose, user)
        _deplacer_jalons(inst, user, jalons)
    return inst
