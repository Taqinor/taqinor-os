"""Modèles de message du CRM : ``MessageTemplateViewSet`` et son aide de rendu,
sortis de ``cadence_views.py`` à corps inchangés (déplacement pur).

Nom imposé ``*_views.py`` : ``core/action_permission_scan.py`` ne lit que ces
fichiers. Ce module n'importe ni ``views.py`` ni ``cadence_views.py``.
"""
import logging

from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters, serializers
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from core.viewsets import CompanyScopedModelViewSet
from .models import MessageTemplate
from .serializers_cadence import MessageTemplateSerializer
from . import schema_docs as sd
from .params_requete import verifier_corps_texte
from authentication.permissions import IsAnyRole, IsAdminRole, LectureDuModule

logger = logging.getLogger(__name__)


def _rendre_modele_message(tmpl, *, request=None, lead=None, prenom='',
                           ville='', lien=''):
    """Rend un ``MessageTemplate`` pour l'aperçu ``render`` (le brouillon de
    suivi de l'assistant suit la règle MRY13 des touches depuis ACVI110).
    ``lead`` résout ``{lien_rdv}`` (best-effort) ; sans lead, le placeholder
    disparaît et rien n'est créé."""
    lien_rdv = ''
    if lead is not None and '{lien_rdv}' in (tmpl.corps or ''):
        from .visites_rdv import public_booking_url
        try:
            lien_rdv = public_booking_url(lead, request=request)
        except Exception:  # noqa: BLE001 — jamais bloquer l'aperçu (D-ENF22-BLE001)
            logger.warning('%s : échec ignoré (dégradé)', 'render_template', exc_info=True)
            lien_rdv = ''
    return tmpl.render(prenom=prenom, ville=ville, lien=lien, lien_rdv=lien_rdv)


@extend_schema_view(list=extend_schema(parameters=[sd.P_ARCHIVED_FLAG]))
class MessageTemplateViewSet(CompanyScopedModelViewSet):
    """Modèles de messages CRM (WhatsApp/SMS). Lecture tout rôle, écriture admin.

    La société est toujours posée côté serveur (TenantMixin). Un modèle archivé
    reste accessible en détail mais n'apparaît plus dans la liste par défaut
    (?archived=true pour les voir).
    """
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    queryset = MessageTemplate.objects.all()
    serializer_class = MessageTemplateSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['nom', 'corps']
    ordering_fields = ['nom', 'date_creation']
    ordering = ['nom']

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == 'list':
            archived = self.request.query_params.get('archived')
            if archived not in ('1', 'true'):
                qs = qs.filter(archived=False)
        return qs

    def get_permissions(self):
        if self.action in ['list', 'retrieve', 'render_template']:
            return [LectureDuModule()]
        return [IsAdminRole()]

    def perform_create(self, serializer):
        serializer.save(
            company=self.request.user.company,
            created_by=self.request.user,
        )

    @extend_schema(request=sd.corps('CrmMessageRenderRequest', lead_id=serializers.IntegerField(required=False),
                                    lien=serializers.CharField(required=False),
                                    prenom=serializers.CharField(required=False),
                                    ville=serializers.CharField(required=False)), responses=sd.OBJ)
    @action(detail=True, methods=['post'], url_path='render',
            permission_classes=[IsAnyRole])
    def render_template(self, request, pk=None):
        """Applique les variables {prenom}/{ville}/{lien}/{lien_rdv} et
        retourne le texte.

        Corps : {prenom, ville, lien, lead_id} (tous optionnels). XSAL17 —
        ``lead_id`` (scopé société) résout {lien_rdv} en un lien de
        réservation réel ; sans lead_id (ou template sans le placeholder),
        aucun BookingLink n'est créé (no-op — le placeholder disparaît
        simplement s'il est présent sans lead_id fourni).
        """
        tmpl = self.get_object()
        verifier_corps_texte(request, ('prenom', 'ville', 'lien'))  # ENF11 : non objet / non texte = 400
        prenom = request.data.get('prenom', '')
        ville = request.data.get('ville', '')
        lien = request.data.get('lien', '')
        lead_id = request.data.get('lead_id')
        lead = None
        if lead_id:
            # ACRM8 — le lead est résolu dans la PORTÉE : un lead hors
            # portée (ou inexistant) → 400, aucun lien de réservation créé.
            from .selectors import leads_en_portee
            lead = (leads_en_portee(request.user).filter(pk=lead_id).first()
                    if str(lead_id).isdigit() else None)
            if lead is None:
                # LEVÉ, pas renvoyé : le contrat reste la forme du 200.
                raise DRFValidationError({'lead': ['Lead introuvable.']})
        return Response({'texte': _rendre_modele_message(
            tmpl, request=request, lead=lead, prenom=prenom, ville=ville,
            lien=lien)})
