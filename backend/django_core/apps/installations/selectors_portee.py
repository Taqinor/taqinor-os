"""« MES chantiers », « MES interventions » d'un compte BORNÉ — UNE source, en
LECTURE : liste et accueil des chantiers, fiche, recherche globale, documents,
Planning, Matériel, Ma journée. Ce que l'un montre, l'autre l'ouvre.

Deux entrées : ``interventions_du_compte`` et ``chantiers_du_compte``. Portée
« tout » → inchangée ; le lecteur « état seulement » n'est jamais élargi. Une
intervention ANNULÉE n'ouvre rien : ni le Planning, ni Ma journée, ni la
check-list (rejeu C7) ne la comptent. Les ÉCRITURES gardent
``selectors.scoper_chantiers`` (et C7, ``chantiers_du_technicien_affecte``) ;
seuls les GESTES DE TERRAIN d'une intervention suivent la lecture
(``interventions_de_terrain``) : qui voit l'arrêt dans sa journée le fait."""
from django.db.models import Exists, OuterRef, Q

# Actions d'``InterventionViewSet`` qui lisent UNE intervention ou leur liste.
LECTURES_D_INTERVENTION = frozenset({
    'list', 'retrieve', 'calendrier', 'historique', 'preparation', 'photos', 'photo_qa',
    'serials', 'serials_attendus', 'consommation', 'memos', 'crew_time', 'fiche',
    'reserves', 'reverifications', 'safety', 'compte_rendu', 'code', 'tool_return'})
# Ses gestes de terrain. Toute action absente des deux listes reste au bureau
# (``scoper_interventions``) : une action neuve ne s'élargit jamais seule.
GESTES_DE_TERRAIN = frozenset({
    'depart_depot', 'checkin', 'retour', 'ajouter_photo', 'supprimer_photo', 'annoter_photo',
    'ajouter_serial', 'modifier_serial', 'supprimer_serial', 'cocher_materiel',
    'cocher_outil', 'confirmer_charge', 'cocher_safety', 'signer_safety', 'signer_client',
    'renseigner_fiche', 'noter'})


def equipes_du_compte(user):
    """Les équipes canoniques de SA société dont ``user`` est membre ou chef."""
    from .models import Equipe
    return Equipe.objects.filter(company_id=user.company_id).filter(
        Q(membres=user) | Q(chef=user))


def _q_de_son_equipe(user):
    """LA clause « membre de l'équipe » : l'équipe canonique de l'intervention
    (``equipe_ref``) ou, sans elle, son équipe ponctuelle (``equipe``). Seul
    endroit où elle est écrite : ``return Q(pk__in=())`` la retire partout.
    Sous-requêtes, jamais de jointure : aucune ligne en double."""
    from .models import Intervention
    ponctuelles = Intervention.objects.filter(
        company_id=user.company_id, equipe_ref__isnull=True, equipe=user)
    return (Q(equipe_ref__in=equipes_du_compte(user).values('pk'))
            | Q(pk__in=ponctuelles.values('pk')))


def _portee_inchangee(user):
    """Le compte voit tout, ou ne lit que l'état : jamais élargi."""
    from core.scoping import visible_user_ids

    from .permissions import lit_seulement_l_etat
    return visible_user_ids(user) is None or lit_seulement_l_etat(user)


def interventions_du_compte(qs, user):
    """Les interventions de ``qs`` (déjà borné à la société) qui concernent
    ``user`` : ``selectors.scoper_interventions`` (technicien / créateur) OU
    celles de son équipe. L'appelant écarte les annulées."""
    from .models import Intervention
    from .selectors import scoper_interventions
    if _portee_inchangee(user):
        return scoper_interventions(qs, user)
    portee = scoper_interventions(
        Intervention.objects.filter(company_id=user.company_id), user)
    return qs.filter(Q(pk__in=portee.order_by().values('pk')) | _q_de_son_equipe(user))


def interventions_de_terrain(qs, user):
    """Les interventions de ``qs`` que ``user`` ouvre et où il fait les gestes
    de terrain, en ligne ET par la synchro : ``interventions_du_compte``, sauf
    que l'équipe n'ouvre jamais une intervention annulée (le technicien désigné
    garde sa portée d'origine)."""
    from .selectors import scoper_interventions
    if _portee_inchangee(user):
        return scoper_interventions(qs, user)
    portee = scoper_interventions(qs.model.objects.filter(company_id=user.company_id), user)
    return qs.filter(Q(pk__in=portee.order_by().values('pk'))
                     | (_q_de_son_equipe(user) & Q(annulee=False)))


def interventions_de_l_action(qs, request, action):
    """La portée d'``InterventionViewSet`` : lecture ou geste de terrain →
    ``interventions_de_terrain`` ; bureau → ``scoper_interventions``. Un PATCH
    n'est un geste de terrain que s'il porte le SEUL ``statut``, vers un statut
    autre que « Validée » : date, équipe et technicien restent au bureau."""
    from .selectors import scoper_interventions
    terrain = action in GESTES_DE_TERRAIN or (
        action in LECTURES_D_INTERVENTION and request.method in ('GET', 'HEAD'))
    if action == 'partial_update':
        statuts = qs.model.Statut
        corps = request.data if hasattr(request.data, 'keys') else {}
        terrain = set(corps) == {'statut'} and corps.get('statut') in [
            s for s in statuts.values if s != statuts.VALIDEE]
    return (interventions_de_terrain if terrain else scoper_interventions)(qs, request.user)


def borner_conflits(data, user):
    """Réduit ``data`` (``selectors.conflits_affectation``) à ce que ``user`` lit : un conflit
    entre interventions hors de sa portée disparaît ; dans un conflit qui le
    concerne, l'intervention qu'il n'ouvre pas compte (``count``) sans être
    nommée. Portée entière : inchangé."""
    from core.scoping import visible_user_ids

    from .models import Intervention
    if visible_user_ids(user) is None:
        return
    ids = {iv['id'] for c in data['conflits'] for iv in c['interventions']}
    lues = set(interventions_du_compte(Intervention.objects.filter(
        company_id=user.company_id, pk__in=ids), user).values_list('pk', flat=True))
    conflits = [{**c, 'interventions': [iv for iv in c['interventions'] if iv['id'] in lues]}
                for c in data['conflits']]
    conflits = [c for c in conflits if c['interventions']]
    genres = [c['type'] for c in conflits]
    data.update({'conflits': conflits, 'totaux': {
        'nb_conflits': len(conflits), 'nb_techniciens': genres.count('technicien'),
        'nb_camionnettes': genres.count('camionnette')}})


def interventions_de_la_personne(qs, user):
    """Ma journée : ce que ``user`` fait LUI-MÊME, technicien désigné ou membre
    de l'équipe. Plus étroit que ``interventions_du_compte`` : ni la journée de
    ses collègues, ni celle de toute la société pour un Directeur."""
    from .permissions import lit_seulement_l_etat
    if lit_seulement_l_etat(user):
        return qs.filter(technicien=user)
    return qs.filter(Q(technicien=user) | _q_de_son_equipe(user))


def chantiers_du_compte(qs, user):
    """Les chantiers de ``qs`` (déjà borné à la société) que ``user`` LIT :
    ``selectors.scoper_chantiers`` (responsable / créateur) OU ceux qui portent
    une intervention non annulée de ``interventions_du_compte``."""
    from .models import Intervention
    from .selectors import scoper_chantiers
    portee = scoper_chantiers(qs, user)
    if _portee_inchangee(user):
        return portee
    siennes = interventions_du_compte(Intervention.objects.filter(
        installation=OuterRef('pk'), company_id=user.company_id, annulee=False), user)
    return qs.filter(Q(pk__in=portee.order_by().values('pk')) | Q(Exists(siennes)))


def mes_chantiers(qs, user):
    """« Mes chantiers » (ACHT1916) : dans ``qs`` (déjà borné à la portée du
    compte, jamais élargi ici), ceux dont ``user`` est le responsable OU où il
    sort lui-même (``interventions_de_la_personne``, intervention non annulée).
    Sans jointure : un chantier paraît une fois."""
    from .models import Intervention
    siennes = interventions_de_la_personne(Intervention.objects.filter(
        installation=OuterRef('pk'), company_id=user.company_id, annulee=False), user)
    return qs.filter(Q(technicien_responsable=user) | Q(Exists(siennes)))


def scoper_chantiers_lus(qs, user):
    """Nom lu par la fiche et la recherche globale : ``chantiers_du_compte``."""
    return chantiers_du_compte(qs, user)


def chantiers_lus(user):
    """Les chantiers de sa société que ``user`` ouvre en lecture."""
    from .models import Installation
    return chantiers_du_compte(Installation.objects.filter(company_id=user.company_id), user)


def chantiers_du_technicien_affecte(qs, user):
    """Rejeu C7 — seule ÉCRITURE ouverte au technicien affecté (cocher la
    check-list, en ligne et par la synchro terrain) : ``scoper_chantiers`` PLUS
    les chantiers où ``user`` est le ``technicien`` d'une intervention non
    annulée de SA société. Plus étroit que la lecture : ni équipe, ni collègues.
    Portée « tout » → inchangé."""
    from core.scoping import visible_user_ids

    from .models import Intervention
    from .selectors import scoper_chantiers
    portee = scoper_chantiers(qs, user)
    if visible_user_ids(user) is None:
        return portee
    affecte = Intervention.objects.filter(
        installation=OuterRef('pk'), technicien=user,
        company_id=user.company_id, annulee=False)
    return qs.filter(Q(pk__in=portee.values('pk')) | Q(Exists(affecte)))
