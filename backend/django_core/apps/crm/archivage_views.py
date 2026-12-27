"""Rangement S13 (L5F-041) — archiver, restaurer et supprimer un lead.

Mixin hérité par ``views.LeadViewSet`` (URL, noms de route et droits
inchangés) ; les droits effectifs restent posés par son ``get_permissions``.
"""
import logging

from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response

from authentication.permissions import IsResponsableOrAdmin

from . import schema_docs as sd
from .models import Lead
from .serializers_lead import LeadSerializer


class LeadArchivageMixin:
    """Archiver, restaurer, supprimer (réversible) : actions de la fiche lead."""

    @extend_schema(request=None, responses=LeadSerializer)
    @action(detail=True, methods=['post'], url_path='archiver',
            permission_classes=[IsResponsableOrAdmin])
    def archiver(self, request, pk=None):
        """Archive un lead (réversible). Le retire des vues par défaut."""
        from .fiche_bulk import archiver_lead
        lead = self.get_object()
        if not lead.is_archived:
            archiver_lead(lead, request.user)
        return Response(LeadSerializer(lead, context={'request': request}).data)

    @extend_schema(request=None, responses=LeadSerializer)
    @action(detail=True, methods=['post'], url_path='restaurer',
            permission_classes=[IsResponsableOrAdmin])
    def restaurer(self, request, pk=None):
        """Restaure un lead archivé (le ramène dans les vues par défaut)."""
        from .fiche_ecritures import restaurer_lead
        lead = self.get_object()
        if lead.is_archived:
            restaurer_lead(lead, request.user)
        return Response(LeadSerializer(lead, context={'request': request}).data)

    @extend_schema(responses={200: sd.corps('CrmLeadSupprime', corbeille_id=serializers.IntegerField(allow_null=True),
                                            id=serializers.IntegerField())})
    def destroy(self, request, *args, **kwargs):
        """Suppression RÉVERSIBLE (admin) — VX96 : soft-delete + undo 30 min.

        Le lead n'est plus détruit : ``soft_delete`` le masque des querysets par
        défaut (``Lead.objects``) et journalise une entrée de corbeille
        (``DeletionRecord``) restaurable pendant 30 min via ``/core/corbeille/``.
        Toujours bloqué si des devis sont liés (on n'orpheline jamais de pièces
        financières). L'événement est journalisé (qui/quand) côté serveur ; la
        réponse porte l'``corbeille_id`` pour l'undo-toast du front."""
        from .leads_fusion import raison_refus_suppression
        lead = self.get_object()
        # ACAL177 — UNE garde (devis liés + calepinage ouvert), partagée avec
        # l'opération en masse ``delete``.
        refus = raison_refus_suppression(lead)
        if refus is not None:
            return Response(refus, status=status.HTTP_409_CONFLICT)
        logging.getLogger('crm.audit').warning(
            'SOFT DELETE lead id=%s "%s" par user=%s (company=%s)',
            lead.id, lead, getattr(request.user, 'username', '?'),
            getattr(lead, 'company_id', None),
        )
        lead.soft_delete(request.user)
        # Entrée de corbeille tout juste créée (undo dans la fenêtre de 30 min).
        from django.contrib.contenttypes.models import ContentType
        from core.models import DeletionRecord
        ct = ContentType.objects.get_for_model(Lead)
        record = (DeletionRecord.objects
                  .filter(content_type=ct, object_id=lead.pk,
                          restored_at__isnull=True)
                  .order_by('-id').first())
        return Response(
            {'corbeille_id': getattr(record, 'id', None), 'id': lead.id},
            status=status.HTTP_200_OK,
        )
