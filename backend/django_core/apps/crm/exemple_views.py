"""PEM21 — la couche VUE de la fiche d'exemple de la prise en main : la route
``fiche-exemple`` et ce que ``LeadViewSet`` et ``RelanceEtapeViewSet`` font de
plus pour elle.

Module séparé parce que ``views.py`` et ``cadence_views.py`` sont des
fichiers-murs (≥ 2 000 lignes, garde C20). Nom en ``*_views.py`` :
``core/action_permission_scan.py`` ne lit que ces fichiers-là. Il n'importe
JAMAIS ``views.py`` ni ``cadence_views.py`` (ce sont eux qui l'importent).
"""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import HasPermissionOrLegacy
from authentication.scoping import scope_queryset
from core.conflit_etat import ConflitEtat
from core.exemple_ouverture import lead_ouvert

from . import lead_devis_payload
from .activity import creer_activite
from .cadence_reperes import CHAMP_WHATSAPP_OUVERT
from .exemple_prise_en_main import OuvreMonExemple
from .models import Lead, LeadActivity, RelanceEtape


def _leads_avec_jointures():
    """Les leads et tout ce que lit leur fiche (voir ``LeadViewSet.queryset``)."""
    return Lead.objects.select_related(
        'owner', 'client', 'updated_by', 'archived_by').prefetch_related(
        *lead_devis_payload.prefetch_devis_liste_leads()).all()


class ExempleDuLead(OuvreMonExemple):
    """La fiche d'exemple vue par ``LeadViewSet``."""

    GESTES_EXEMPLE = frozenset({
        'update', 'partial_update', 'noter', 'log_interaction', 'epingler', 'desepingler',
        'whatsapp_ouvert', 'planifier_visite'})

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=['post'], url_path='whatsapp-ouvert',
            permission_classes=[HasPermissionOrLegacy('crm_modifier')])
    def whatsapp_ouvert(self, request, pk=None):
        """Le bouton WhatsApp de SA fiche d'exemple note qu'il a été ouvert.

        Une fois la touche d'appel fermée, c'est le seul chemin qui reste vers
        WhatsApp : sans cette ligne, le geste ne se cochait que dans un ordre.
        Rien n'est envoyé. Un vrai lead est refusé (409) : noter une ouverture
        y changerait le suivi des tentatives de contact."""
        lead = self.get_object()
        if not lead.exemple:
            raise ConflitEtat('Ce geste ne concerne que la fiche d’exemple.')
        creer_activite(
            company=lead.company, lead=lead, user=request.user,
            kind=LeadActivity.Kind.WHATSAPP, field=CHAMP_WHATSAPP_OUVERT,
            body='WhatsApp ouvert depuis la fiche d’exemple : '
                 'aucun message envoyé.')
        return Response(status=status.HTTP_204_NO_CONTENT)

    def portee_des_leads(self, socle):
        """Les leads de la requête : SA fiche d'exemple quand elle est ouverte,
        sinon ``socle()`` (la base société) réduite à la portée."""
        if lead_ouvert():
            # PEM21 — SA fiche d'exemple, déjà vérifiée par ``ouvrir_exemple``.
            # La jointure est refaite : celle de la classe exclut l'exemple.
            return _leads_avec_jointures().filter(
                pk=lead_ouvert(), company=self.request.user.company)
        # Portée de visibilité (Feature F) : un rôle restreint ne voit que
        # ses leads (responsable). 'all' → inchangé. Un utilisateur voit
        # toujours ses propres leads (son id est inclus dans la portée).
        return scope_queryset(socle(), self.request.user, ['owner'])


class ExempleDansLeSuivi(OuvreMonExemple):
    """La fiche d'exemple vue par ``RelanceEtapeViewSet``, qui fournit
    ``get_queryset``."""

    #: PEM21 — les gestes permis sur la fiche d'exemple (toute autre = 409).
    GESTES_EXEMPLE = frozenset({'fait', 'sauter', 'annuler', 'reporter', 'whatsapp', 'appel_compose', 'langue'})

    def lead_de_la_route(self):
        """PEM21 — l'URL porte une étape : le lead est le sien."""
        return RelanceEtape.objects.filter(
            pk=self.kwargs.get('pk'), company=self.request.user.company,
        ).values_list('lead_id', flat=True).first()

    def _etapes_du_lead(self, lead_id):
        # APRF21 — ``traite_par`` chargé (``traite_par_nom`` par touche).
        return (self.get_queryset().filter(lead_id=lead_id)
                .select_related('lead', 'lead__owner', 'lead__client',  # ERR-PERF-CRM-N1
                                'lead__company', 'devis', 'traite_par')
                .defer('devis__etude_params').order_by('cadence', 'ordre', 'due_date', 'pk'))  # ACVI77

    def touches_listees(self, lead_id, owner):
        """``(lignes d'exemple sérialisées, queryset)`` de ``list`` : la frise
        d'un lead (``lead_id``), sinon la file."""
        if lead_id is not None:
            qs = self._etapes_du_lead(lead_id)
            if not qs.exists() and self.ouvrir_exemple(lead_id):
                qs = self._etapes_du_lead(lead_id)
            return [], qs
        from .selectors import relance_etapes_dues
        request = self.request
        scope = request.query_params.get('scope', 'today')
        qs = relance_etapes_dues(
            request.user.company, request.user, scope=scope, owner=owner)
        # PEM21 — la fiche d'exemple ouvre la file de SON employé ; ni
        # ``count`` ni ``file`` ne la comptent.
        exemples = self.get_serializer(relance_etapes_dues(
            request.user.company, request.user, scope=scope, owner=owner,
            exemple=True), many=True).data
        return exemples, qs

    def journal_du_lead(self, lead_id):
        """``journal_relance`` de ce lead, SA fiche d'exemple comprise."""
        from .selectors import journal_relance
        user = self.request.user
        journal = journal_relance(user.company, user, lead_id)
        if journal is None and self.ouvrir_exemple(lead_id):
            journal = journal_relance(user.company, user, lead_id)
        return journal


# ── La fiche d'exemple : la lire, la créer, la retirer ─────────────────────
_FICHE_EXEMPLE = inline_serializer('CrmFicheExemple', {
    'fiche': inline_serializer('CrmFicheExempleDetail', {
        'lead': serializers.IntegerField(),
        'client': serializers.IntegerField(allow_null=True),
        'etape': serializers.IntegerField(allow_null=True),
        'nom': serializers.CharField(),
        'telephone': serializers.CharField(allow_null=True),
        'avis': serializers.CharField(allow_null=True),
    }, allow_null=True)})


@extend_schema(methods=['GET'], responses=_FICHE_EXEMPLE)
@extend_schema(methods=['POST'], request=None,
               responses={200: _FICHE_EXEMPLE, 201: _FICHE_EXEMPLE})
@extend_schema(methods=['DELETE'], responses={204: None})
@api_view(['GET', 'POST', 'DELETE'])
@permission_classes([DroitDeLaGrille('crm_voir')])
def fiche_exemple(request):
    """La fiche d'exemple de l'utilisateur : la lire, la créer à sa demande
    (une seule à la fois), la retirer. 404 sans prise en main accordée."""
    from .services import accord_exemple, creer_exemple, exemple_de, resume_exemple, retirer_exemple

    accord = accord_exemple(request.user)
    if request.method == 'DELETE':
        # Une fiche restée après la fin de l'accord se retire aussi.
        if not retirer_exemple(request.user) and not accord:
            raise NotFound()
        return Response(status=status.HTTP_204_NO_CONTENT)
    if not accord:
        raise NotFound()
    if request.method == 'GET':
        return Response({'fiche': resume_exemple(exemple_de(request.user))})
    lead, cree = creer_exemple(request.user)
    return Response({'fiche': resume_exemple(lead)}, status=(
        status.HTTP_201_CREATED if cree else status.HTTP_200_OK))
