"""Rejeu C1 — LA date de pose d'un chantier : une règle, un module.

RÈGLE (seule source, lue partout) : la date de pose du chantier est celle de
l'intervention de POSE non annulée et datée la plus proche du jour métier, à
savoir la première à partir d'aujourd'hui (aujourd'hui compris), à défaut la
plus récente déjà passée ; sans intervention de pose datée, c'est
``Installation.date_pose_prevue``. Égalité de date : la plus petite clé.

ESTAMPILLE : le passage à « Planifié » écrit le jour du clic dans
``date_pose_prevue`` vide (comportement gelé, K10). Ce n'est pas une pose
fixée : ``custom_data[CLE_ESTAMPILLE]`` retient cette date, et tant que le champ
la porte encore ``date_saisie`` rend ``None``. Toute autre date est une saisie.

Lue par : l'en-tête (``equipe_pose``), la frise, « Prêt à poser ? » et la
prochaine action, la synthèse et « Aujourd'hui », le Matériel, le planning
(« À placer »), la carte de la liste, le suivi client et la page publique.

Fenêtre « 7 prochains jours » (rejeu C9) : du jour métier au jour + 7, les
DEUX bornes comprises ; UNE règle pour le bandeau et la liste
(``dans_les_7_jours``)."""
from datetime import timedelta

from core.dates import aujourd_hui_local

FENETRE_JOURS = 7

# Clé interne de ``custom_data`` (jamais écrivable par le PATCH).
CLE_ESTAMPILLE = 'date_pose_estampillee'


def saisie_ou_rien(date_pose_prevue, custom_data):
    """``date_pose_prevue``, ou ``None`` si ce n'est que l'estampille."""
    if date_pose_prevue is None:
        return None
    marque = custom_data.get(CLE_ESTAMPILLE) if isinstance(custom_data, dict) else None
    return None if marque == str(date_pose_prevue) else date_pose_prevue


def date_saisie(installation):
    """``date_pose_prevue`` fixée par quelqu'un, jamais l'estampille."""
    return saisie_ou_rien(installation.date_pose_prevue,
                          getattr(installation, 'custom_data', None))


def est_estampillee():
    """« ``date_pose_prevue`` n'est que l'estampille », en condition SQL : la
    traduction de ``saisie_ou_rien`` (textes comparés : aucune conversion d'une
    valeur JSON en date)."""
    from django.db.models import Q, TextField
    from django.db.models.fields.json import KeyTextTransform
    from django.db.models.functions import Cast
    from django.db.models.lookups import Exact
    # Les deux « non nul » : sans eux, ``exclude`` écarterait aussi un chantier
    # sans ``custom_data`` (NON NULL = NULL en SQL).
    return Q(custom_data__isnull=False, date_pose_prevue__isnull=False,
             custom_data__has_key=CLE_ESTAMPILLE) & Q(Exact(
                 Cast(KeyTextTransform(CLE_ESTAMPILLE, 'custom_data'), TextField()),
                 Cast('date_pose_prevue', TextField())))


def date_saisie_sql():
    from django.db.models import Case, DateField, F, Value, When
    return Case(When(est_estampillee(), then=Value(None, output_field=DateField())),
                default=F('date_pose_prevue'), output_field=DateField())


def marquer_estampille(installation):
    installation.custom_data = {**(installation.custom_data or {}),
                                CLE_ESTAMPILLE: str(installation.date_pose_prevue)}


def date_fixee(custom_data):
    """``custom_data`` sans la marque : quelqu'un vient de fixer la date,
    fût-ce celle du clic."""
    return {k: v for k, v in (custom_data or {}).items() if k != CLE_ESTAMPILLE} or None


def regler_patch(champs, ancien):
    """PATCH du chantier (``champs`` validés, modifiés sur place) : les clés
    internes de ``custom_data`` viennent de la base ; une date envoyée devient
    une saisie ; une date vide renvoyée par un formulaire qui n'a jamais reçu
    l'estampille (servie vide) ne l'efface pas."""
    from .jalon_reception import CLE_RECEPTION_DEFAITE
    internes = (CLE_RECEPTION_DEFAITE, CLE_ESTAMPILLE)
    garde = ancien.custom_data or {}
    if 'custom_data' in champs:
        envoye = champs['custom_data'] or {}
        champs['custom_data'] = {
            **{k: v for k, v in envoye.items() if k not in internes},
            **{k: garde[k] for k in internes if k in garde}}
    if 'date_pose_prevue' not in champs:
        return
    if champs['date_pose_prevue'] is not None:
        if CLE_ESTAMPILLE in garde:
            champs['custom_data'] = date_fixee(champs.get('custom_data', garde))
    elif ancien.date_pose_prevue is not None and date_saisie(ancien) is None:
        champs.pop('date_pose_prevue')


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


def _poses_du_chantier(installation):
    """Les interventions de pose non annulées et datées du chantier : le
    préchargement ``interventions`` s'il existe (aucune requête), sinon une
    requête ; aucune pour un chantier pas encore enregistré."""
    cache = getattr(installation, '_prefetched_objects_cache', {}) or {}
    if 'interventions' in cache:
        return [i for i in installation.interventions.all()
                if _est_pose(i) and i.date_prevue is not None]
    if installation.pk is None:
        return []
    from .models import Intervention
    return list(Intervention.objects.filter(
        installation=installation, company_id=installation.company_id,
        type_intervention=Intervention.Type.POSE, annulee=False,
        date_prevue__isnull=False).select_related('equipe_ref', 'technicien'))


def intervention_de_pose(installation, jour=None):
    """L'intervention de pose retenue par la règle, ou ``None``."""
    return _choisir(_poses_du_chantier(installation), jour or aujourd_hui_local())


def date_de_pose(installation, jour=None, poses=None):
    """La date de pose du chantier (règle du module), ou ``None`` ; ``poses``
    (``poses_par_chantier`` d'une liste) évite la requête par ligne."""
    poses = _poses_du_chantier(installation) if poses is None else poses
    pose = _choisir(poses, jour or aujourd_hui_local())
    return pose.date_prevue if pose is not None else date_saisie(installation)


def fin_de_pose(installation, debut, poses=None):
    """Rejeu R6 / NEUF-6 — la fin de pose : la plus tardive de la fin prévue
    (``date_pose_fin_prevue``) et du DERNIER jour de pose planifié (``poses`` :
    interventions de pose actives datées, lues s'il le faut), sans retenir
    une date qui précède la date de pose ``debut`` (une pose replanifiée plus
    tard rend l'ancienne fin caduque). ``None`` sans aucune des deux. Lue par
    l'en-tête (``equipe_pose``), la frise (« Installé prévu ») et le suivi
    client ; le retard lit ``fin_retenue``."""
    poses = _poses_du_chantier(installation) if poses is None else poses
    dates = [installation.date_pose_fin_prevue] + [i.date_prevue for i in poses]
    return max((d for d in dates if d and (debut is None or d >= debut)), default=None)


def fin_retenue(installation, jour, poses=None):
    """D-CHL5-6 — LA date dont le dépassement fait le retard : la fin de pose
    prévue saisie (``date_pose_fin_prevue``), qu'il reste ou non une journée de
    pose à venir ; à défaut le dernier jour de pose planifié ; à défaut la
    date de pose saisie. Une fin saisie qui précède la date de pose saisie est
    incohérente (un report l'efface, ``planification_pose``) : ignorée. Lue par
    ``retard_chantier`` ; ``fin_retenue_sql`` en est la traduction à
    l'identique. La réponse ne dépend plus de ``jour`` (signature gardée)."""
    fin, debut = installation.date_pose_fin_prevue, date_saisie(installation)
    if fin is not None and (debut is None or fin >= debut):
        return fin
    poses = _poses_du_chantier(installation) if poses is None else poses
    return max((i.date_prevue for i in poses if i.date_prevue), default=debut)


def fin_retenue_sql():
    """``fin_retenue`` en expression SQL, par chantier, mot pour mot : la fin
    prévue saisie si elle ne précède pas la date de pose saisie, à défaut le
    dernier jour de pose planifié, à défaut la date de pose saisie."""
    from django.db.models import Case, DateField, F, Max, OuterRef, Q, Subquery, When
    from django.db.models.functions import Coalesce
    from .models import Intervention
    derniere = Subquery(
        Intervention.objects.filter(
            installation=OuterRef('pk'), company_id=OuterRef('company_id'),
            type_intervention=Intervention.Type.POSE, annulee=False,
            date_prevue__isnull=False)
        .values('installation').annotate(d=Max('date_prevue')).values('d')[:1])
    sans_debut = Q(date_pose_prevue__isnull=True) | est_estampillee()
    return Case(
        When(Q(date_pose_fin_prevue__isnull=False)
             & (sans_debut | Q(date_pose_fin_prevue__gte=F('date_pose_prevue'))),
             then=F('date_pose_fin_prevue')),
        default=Coalesce(derniere, date_saisie_sql()), output_field=DateField())


def poses_par_chantier(installations):
    """``{pk: [interventions de pose actives datées]}`` pour une liste de
    chantiers, en UNE requête (équipe et technicien chargés)."""
    from .models import Intervention
    installations = list(installations)
    par_chantier = {inst.pk: [] for inst in installations}
    if not installations:
        return par_chantier
    for it in (Intervention.objects
               .filter(company_id__in={i.company_id for i in installations},
                       installation_id__in=list(par_chantier),
                       type_intervention=Intervention.Type.POSE, annulee=False,
                       date_prevue__isnull=False)
               .select_related('equipe_ref', 'technicien')):
        par_chantier[it.installation_id].append(it)
    return par_chantier


def poses_retenues(installations, jour=None, par=None):
    """``{pk: intervention de pose retenue | None}`` pour une liste de
    chantiers, en UNE requête (``par`` : ``poses_par_chantier`` déjà lu)."""
    installations = list(installations)
    par = poses_par_chantier(installations) if par is None else par
    jour = jour or aujourd_hui_local()
    return {inst.pk: _choisir(par.get(inst.pk, []), jour) for inst in installations}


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
    return pose.date_prevue if pose is not None else date_saisie(installation)


def dates_de_pose(installations, jour=None):
    """``{pk: date|None}`` pour une liste de chantiers, en UNE requête."""
    installations = list(installations)
    poses = poses_retenues(installations, jour)
    return {inst.pk: date_retenue(inst, poses[inst.pk]) for inst in installations}


#: Le lien de suivi du client reste servi ce nombre de jours APRÈS son jour de
#: référence (XFSM7 — durée inchangée).
GRACE_LIEN_CLIENT = timedelta(days=1)


def lien_de_suivi_expire(intervention, jour=None):
    """PC5-01 — le lien de suivi d'une intervention DATÉE est-il éteint ?
    Tant que le chantier n'est pas réceptionné : jamais (une pose de
    plusieurs jours ne perd pas le lien de son premier jour). Ensuite, la
    grâce (``GRACE_LIEN_CLIENT``) se compte depuis le DERNIER de ces jours :
    la date de l'intervention, le dernier jour de pose planifié du chantier,
    sa réception. La coupure à la main (jeton retiré) et l'annulation sont
    jugées par l'appelant, comme avant."""
    from .models import Installation
    jour = jour or aujourd_hui_local()
    chantier = intervention.installation
    recu = Installation.canonical_statut(chantier.statut) in (
        Installation.Statut.RECEPTIONNE, Installation.Statut.CLOTURE)
    if not recu:
        return False
    jours = [intervention.date_prevue, chantier.date_reception,
             *(p.date_prevue for p in _poses_du_chantier(chantier))]
    return jour > max(j for j in jours if j) + GRACE_LIEN_CLIENT
