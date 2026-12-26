"""Les écritures que la route acceptera de CE compte sur CET objet, servies aux
écrans sous la clé ``ecritures`` (``{action: bool}``) : un bouton dont la valeur
est fausse n'est pas affiché. Chaque valeur est le jugement de la route
elle-même (``permissions.les_objets_ouverts`` : ses gardes, sa portée, sa garde
d'objet) ; faux ⇔ elle répond 403 ou 404. L'état (409) reste dit par la route."""
from functools import lru_cache

from django.db.models import prefetch_related_objects
from django.urls import resolve, reverse

from core.scoping import portee_memorisee

from .permissions import garde_d_objet_passee, la_route_accepte, les_objets_ouverts

_POST = {}
_PATCH = {'methode': 'PATCH'}
_GET = {'methode': 'GET'}  # une lecture qui crée ou envoie un lien

#: clé servie → (action de ``InstallationViewSet``, façon de l'appeler).
DU_CHANTIER = {
    **{action: (action, _POST) for action in (
        'noter', 'cocher_checklist', 'checklist_photo', 'recette',
        'recette_pompage', 'reserves', 'lever_reserve', 'pack_remise',
        'planifier_pose')},
    'lien_whatsapp': ('lien_whatsapp', _GET),
    'modifier': ('partial_update', _PATCH),
}

#: clé servie → (action de ``InterventionViewSet``, façon de l'appeler).
DE_L_INTERVENTION = {
    **{action: (action, _POST) for action in (
        'noter', 'cocher_materiel', 'cocher_outil', 'confirmer_charge',
        'commander_manques', 'depart_depot', 'checkin', 'retour',
        'ajouter_photo', 'ajouter_serial', 'modifier_serial', 'cocher_safety',
        'signer_safety', 'signer_client', 'renseigner_fiche', 'ajouter_memo',
        'modifier_memo', 'supprimer_memo', 'ajouter_ligne_consommation',
        'modifier_ligne_consommation', 'valider_consommation',
        'ajouter_reserve', 'resoudre_reserve', 'cocher_tool_return',
        'confirmer_tool_return', 'couper_lien_rapport')},
    **{action: (action, _GET) for action in ('lien_client', 'lien_rapport')},
    'statut': ('partial_update', {**_PATCH, 'corps': {'statut': 'en_route'}}),
    'valider': ('partial_update', {**_PATCH, 'corps': {'statut': 'validee'}}),
    'redater': ('partial_update', {**_PATCH, 'corps': {'date_prevue': None}}),
}


@lru_cache(maxsize=None)
def _vue_de_la_route(nom):
    """La vue que l'adresse ``nom`` sert réellement, lue dans les routes : ce
    module, lu par les sérialiseurs, n'importe aucune vue."""
    return resolve(reverse(nom, args=[1])).func.cls


def _ecritures(vue, table, user, objets):
    """``{pk: {clé: bool}}`` ; une requête par portée DISTINCTE, quel que soit
    le nombre d'objets et d'actions."""
    out = {o.pk: {} for o in objets}
    lues = {}
    with portee_memorisee():
        for cle, (action, facon) in table.items():
            ouverts = les_objets_ouverts(vue, action, user, out, lues=lues, **facon)
            for o in objets:
                out[o.pk][cle] = o.pk in ouverts and garde_d_objet_passee(
                    vue, action, user, o, **facon)
    return out


def ecritures_du_chantier(installation, user):
    """Détail d'un chantier : ``DU_CHANTIER``, plus ``joindre`` (déposer un
    fichier : la route des pièces jointes et sa cible)."""
    vue = _vue_de_la_route('installation-detail')
    return {**_ecritures(vue, DU_CHANTIER, user, [installation])[installation.pk],
            'joindre': _peut_joindre(installation, user)}


def _peut_joindre(installation, user):
    from apps.records.serializers import resolve_target
    if not la_route_accepte(_vue_de_la_route('attachment-detail'), 'create', user):
        return False
    try:
        resolve_target('installations.installation', installation.pk,
                       user.company, user=user, ecriture=True)
    except ValueError:
        return False
    return True


def ecritures_des_interventions(interventions, user):
    """``{pk: {clé: bool}}`` : ``DE_L_INTERVENTION``, plus deux écritures du
    CHANTIER offertes depuis l'intervention (``chantier_noter``,
    ``chantier_cocher_checklist``) et ``position`` : la notice GPS n'arrête pas
    le départ ni l'arrivée de ce compte (``refus_sans_accord_geoloc``)."""
    from .field_services import refus_sans_accord_geoloc
    from .models import Installation
    interventions = list(interventions)
    if not interventions:
        return {}
    # Lus par la garde d'objet de ``noter`` : jamais une équipe par ligne.
    prefetch_related_objects(interventions, 'equipe', 'equipe_ref__membres')
    out = _ecritures(
        _vue_de_la_route('intervention-detail'), DE_L_INTERVENTION, user, interventions)
    du_chantier = _ecritures(
        _vue_de_la_route('installation-detail'), {c: DU_CHANTIER[c] for c in ('noter', 'cocher_checklist')}, user,
        [Installation(pk=pk, company_id=user.company_id)
         for pk in {iv.installation_id for iv in interventions} if pk is not None])
    position = refus_sans_accord_geoloc(user) is None
    for iv in interventions:
        droits = du_chantier.get(iv.installation_id, {})
        out[iv.pk].update(
            position=position, chantier_noter=droits.get('noter', False),
            chantier_cocher_checklist=droits.get('cocher_checklist', False))
    return out
