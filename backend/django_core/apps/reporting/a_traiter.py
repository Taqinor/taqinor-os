"""L5 accueil — la bande « À traiter » : ``GET reporting/a-traiter/``.

Personnelle : chaque ``n`` est la longueur de la liste que ``lien`` ouvre pour
CE compte, lue par le sélecteur qui sert déjà cette liste, avec les paramètres
de l'écran par défaut. Une famille à 0, sans droit ou au module éteint n'est
pas servie ; une famille en panne va dans ``non_charge``, les autres
restent. Lecture seule : la société et le compte viennent de la requête.
"""
import datetime
import logging

from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import HasPermissionOrLegacy, IsAnyRole
from core.dates import aujourd_hui_local
from core.feature_flags import module_actif

logger = logging.getLogger(__name__)

VISITES_CLOSES = ('terminee', 'validee', 'annulee')


def _famille(n, en_retard, precision):
    """La ligne d'une famille, ``None`` quand rien n'attend. ``en_retard`` :
    combien des ``n`` sont en retard (l'écran écrit « dont 2 en retard »)."""
    if not n:
        return None
    return {'n': n, 'en_retard': en_retard, 'precision': precision}


def _de_l_equipe(ligne, user):
    """``equipe`` : les relances suivent la portée du rôle dans le CRM ; qui
    voit plus que les siennes lit le chiffre de l'équipe, et l'écran le dit
    (réponse de Reda du 02/01/2027)."""
    return ligne and {**ligne, 'equipe': user.record_scope() != 'self'}


def _nom(prenom, nom):
    return ' '.join(p.strip() for p in (prenom, nom) if p and p.strip())


def _approbations(request):
    from .approbations import resume_a_decider

    # Le droit est dans le compte lui-même : 0 pour qui ne décide rien.
    return _famille(*resume_a_decider(request.user))


def _relances_retard(request):
    """``/crm/relances?statut=en_retard`` : la fenêtre du « Suivi »."""
    from apps.crm.selectors import (
        STATUT_EN_RETARD, SUIVI_JOURS_MAX, relance_etapes_periode,
    )

    user = request.user
    today = aujourd_hui_local()
    etapes, resume = relance_etapes_periode(
        user.company, user,
        date_debut=today - datetime.timedelta(days=SUIVI_JOURS_MAX),
        date_fin=today, statut=STATUT_EN_RETARD, today=today)
    n = resume['en_retard']
    if not n:
        return None
    premiere = etapes.first()
    nom = _nom(premiere.lead.prenom, premiere.lead.nom)
    return _de_l_equipe(_famille(n, n, (
        f'La plus ancienne : {nom}, prévue le {premiere.due_date:%d/%m}.'
        if nom else None)), user)


def _relances_jour(request):
    """``/crm/leads?relance=aujourdhui`` : les leads à relancer ce jour, sans
    les perdus ni les opposés, que la liste masque par défaut."""
    from apps.crm.selectors import relances_du_jour

    user = request.user
    leads = relances_du_jour(user.company, user, scope='today').filter(
        perdu=False, ne_plus_contacter=False)
    n = leads.count()
    if not n:
        return None
    premier = leads.values('prenom', 'nom').first()
    nom = _nom(premier['prenom'], premier['nom'])
    return _de_l_equipe(
        _famille(n, 0, f'Dont {nom}.' if nom else None), user)


def _visites(request):
    """``/visites`` : SES visites du jour et en retard, non closes (la règle
    de la pastille de l'accueil)."""
    from apps.visites.selectors import ma_journee_du_commercial

    user = request.user
    journee = ma_journee_du_commercial(
        user.company, user, aujourdhui=timezone.localdate())
    ouvertes = [v for v in journee['visites']
                if v['statut'] not in VISITES_CLOSES]
    if not ouvertes:
        return None
    # Le sélecteur range les retards d'abord, le plus ancien en tête.
    premiere = ouvertes[0]
    en_retard = sum(v['date_prevue'] < journee['date'] for v in ouvertes)
    nom = premiere['lead_nom']
    precision = None
    if nom and en_retard:
        quand = datetime.date.fromisoformat(premiere['date_prevue'])
        precision = f'La plus ancienne : {nom}, prévue le {quand:%d/%m}.'
    elif nom:
        heure = premiere['heure_debut']
        precision = (f'La prochaine : {heure}, {nom}.' if heure
                     else f'La prochaine : {nom}.')
    return _famille(len(ouvertes), en_retard, precision)


def _taches(request):
    """``/taches/aujourdhui`` : les éléments ouverts gardés (la pastille, sans
    son plafond d'affichage)."""
    from apps.taches.selectors.journee import gardes_ouverts, lire_journee

    jour = timezone.localdate()
    journee = lire_journee(request.user, jour)
    cles = gardes_ouverts(journee)
    if not cles:
        return None
    en_retard = sum(
        (echeance := journee.items[cle].echeance) is not None
        and echeance < jour for cle in cles)
    titre = getattr(journee.objets[cles[0]], 'titre', None)
    return _famille(len(cles), en_retard,
                    f'La prochaine : {titre}.' if titre else None)


def _droit(classe):
    return lambda request: classe().has_permission(request, None)


#: ``(cle, module, droit, lecture, lien)``, dans l'ordre du contrat. Les droits
#: sont ceux de la vue qui sert déjà chaque liste.
FAMILLES = (
    ('approbations', None, None, _approbations, '/approbations'),
    ('relances_retard', 'crm', _droit(DroitDeLaGrille('crm_voir')),
     _relances_retard, '/crm/relances?statut=en_retard'),
    ('relances_jour', 'crm', _droit(DroitDeLaGrille('crm_voir')),
     _relances_jour, '/crm/leads?relance=aujourdhui'),
    ('visites', 'visites', _droit(HasPermissionOrLegacy('visites_voir')),
     _visites, '/visites'),
    ('taches', 'taches',
     lambda request: request.user.has_erp_permission('taches_voir'),
     _taches, '/taches/aujourdhui'),
)


_LIGNE = inline_serializer('ReportingATraiterLigne', {
    'cle': drf_serializers.ChoiceField(choices=[f[0] for f in FAMILLES]),
    'n': drf_serializers.IntegerField(),
    'en_retard': drf_serializers.IntegerField(allow_null=True),
    'precision': drf_serializers.CharField(allow_null=True),
    'equipe': drf_serializers.BooleanField(required=False),
    'lien': drf_serializers.CharField(),
}, many=True)


@extend_schema(responses={200: inline_serializer('ReportingATraiterReponse', {
    'lignes': _LIGNE,
    'non_charge': drf_serializers.ListField(
        child=drf_serializers.CharField()),
})})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def a_traiter(request):
    """``GET reporting/a-traiter/`` — ``{lignes, non_charge}``."""
    lignes, non_charge = [], []
    company = request.user.company
    for cle, module, droit, lecture, lien in (FAMILLES if company else ()):
        try:
            # Point de sauvegarde : une source en erreur SQL n'empoisonne pas
            # la transaction des suivantes.
            with transaction.atomic():
                if module and not (
                        module_actif(company, module) and droit(request)):
                    continue
                ligne = lecture(request)
        except Exception:  # noqa: BLE001 — une panne ne vide pas la bande
            logger.warning('a-traiter : famille %s non chargée', cle,
                           exc_info=True)
            non_charge.append(cle)
            continue
        if ligne:
            lignes.append({'cle': cle, **ligne, 'lien': lien})
    return Response({'lignes': lignes, 'non_charge': non_charge})
