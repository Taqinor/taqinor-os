"""Rejeu C1 — LA date de pose d'un chantier : une règle, un module.

RÈGLE (seule source, lue partout) : la date de pose du chantier est celle de
l'intervention de POSE non annulée et datée la plus proche du jour métier, à
savoir la première à partir d'aujourd'hui (aujourd'hui compris), à défaut la
plus récente déjà passée ; sans intervention de pose datée, c'est
``Installation.date_pose_prevue``. Égalité de date : la plus petite clé.

Lue par : l'en-tête (``equipe_pose``), la frise, « Prêt à poser ? » et la
prochaine action, la synthèse et « Aujourd'hui », le Matériel, le planning
(« À placer »), la carte de la liste, le suivi client et la page publique.

Fenêtre « 7 prochains jours » (rejeu C9) : du jour métier au jour + 7, les
DEUX bornes comprises ; UNE règle pour le bandeau et la liste
(``dans_les_7_jours``)."""
from datetime import timedelta

from core.dates import aujourd_hui_local

FENETRE_JOURS = 7


def dans_les_7_jours(d, jour):
    return d is not None and jour <= d <= jour + timedelta(days=FENETRE_JOURS)


def _choisir(poses, jour):
    datees = [i for i in poses if i.date_prevue is not None]
    a_venir = [i for i in datees if i.date_prevue >= jour]
    if a_venir:
        return min(a_venir, key=lambda i: (i.date_prevue, i.pk))
    return max(datees, key=lambda i: (i.date_prevue, -i.pk), default=None)


def _est_pose(intervention):
    return intervention.type_intervention == 'pose' and not intervention.annulee


def intervention_de_pose(installation, jour=None):
    """L'intervention de pose retenue par la règle, ou ``None``. Lit le
    préchargement ``interventions`` s'il existe (aucune requête), sinon une
    requête."""
    jour = jour or aujourd_hui_local()
    cache = getattr(installation, '_prefetched_objects_cache', {}) or {}
    if 'interventions' in cache:
        poses = [i for i in installation.interventions.all() if _est_pose(i)]
    else:
        from .models import Intervention
        poses = list(Intervention.objects.filter(
            installation=installation, company_id=installation.company_id,
            type_intervention=Intervention.Type.POSE, annulee=False,
            date_prevue__isnull=False).select_related('equipe_ref', 'technicien'))
    return _choisir(poses, jour)


def date_de_pose(installation, jour=None):
    """La date de pose du chantier (règle du module), ou ``None``."""
    pose = intervention_de_pose(installation, jour)
    return pose.date_prevue if pose is not None else installation.date_pose_prevue


def fin_de_pose(installation, debut):
    """Rejeu R6 — la fin de pose prévue (``date_pose_fin_prevue``) n'est
    servie que si elle ne précède pas la date de pose retenue ``debut`` : une
    pose replanifiée plus tard rend l'ancienne fin caduque (``None``). Lue par
    l'en-tête (``equipe_pose``) et la frise (« Installé prévu »)."""
    fin = installation.date_pose_fin_prevue
    return fin if fin and (debut is None or fin >= debut) else None


def poses_retenues(installations, jour=None):
    """``{pk: intervention de pose retenue | None}`` pour une liste de
    chantiers, en UNE requête (équipe et technicien chargés)."""
    from .models import Intervention
    installations = list(installations)
    if not installations:
        return {}
    jour = jour or aujourd_hui_local()
    par_chantier = {}
    for it in (Intervention.objects
               .filter(company_id__in={i.company_id for i in installations},
                       installation_id__in=[i.pk for i in installations],
                       type_intervention=Intervention.Type.POSE, annulee=False,
                       date_prevue__isnull=False)
               .select_related('equipe_ref', 'technicien')):
        par_chantier.setdefault(it.installation_id, []).append(it)
    return {inst.pk: _choisir(par_chantier.get(inst.pk, []), jour) for inst in installations}


def equipe_de_pose(pose):
    """Rejeu R2 — L'équipe d'une pose : l'équipe de l'intervention retenue, à
    défaut son technicien (``nom_client.nom_personne``, jamais un
    identifiant) ; ``None`` sans pose ou sans personne. Le responsable du
    chantier (par défaut son créateur) n'est PAS une équipe de pose : même
    règle que les lignes du planning (``planning_semaine._cle_ligne``)."""
    if pose is None:
        return None
    if pose.equipe_ref_id:
        return pose.equipe_ref.nom
    if pose.technicien_id:
        from .nom_client import nom_personne
        return nom_personne(pose.technicien)
    return None


def date_retenue(installation, pose):
    """La règle du module appliquée à une pose déjà lue (``poses_retenues``)."""
    return pose.date_prevue if pose is not None else installation.date_pose_prevue


def dates_de_pose(installations, jour=None):
    """``{pk: date|None}`` pour une liste de chantiers, en UNE requête."""
    installations = list(installations)
    poses = poses_retenues(installations, jour)
    return {inst.pk: date_retenue(inst, poses[inst.pk]) for inst in installations}
