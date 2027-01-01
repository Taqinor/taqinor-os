"""Rangement S13 (L5F-043) — action en masse et export .xlsx des leads.

Mixin hérité par ``views.LeadViewSet`` (URL, noms de route et droits
inchangés) ; les droits effectifs restent posés par son ``get_permissions``.
La portée de visibilité vient du viewset (``self._leads_en_portee`` /
``self.get_queryset``).
"""
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response

from authentication.permissions import IsAnyRole, IsResponsableOrAdmin

from . import schema_docs as sd
from .fiche_bulk import BULK_ACTIONS  # SPL3 (main) : déplacé de services ; ENF6 l'expose au schéma
from .params_requete import corps_objet


class LeadMasseExportMixin:
    """Actions sur une sélection de leads : en masse et export."""

    @extend_schema(request=sd.corps('CrmBulkLeadsRequest',
                                    action=serializers.ChoiceField(choices=sorted(BULK_ACTIONS)),
                                    ids=sd.ids_requis()),
                   responses=sd.OBJ,
                   extensions=sd.corps_bulk(BULK_ACTIONS))
    @action(detail=False, methods=['post'], url_path='bulk',
            permission_classes=[IsResponsableOrAdmin])
    def bulk(self, request):
        """Actions EN MASSE sur une sélection de leads (liste + kanban).

        Corps : {ids: [...], action: 'reassign'|'add_tag'|'remove_tag'|
        'set_stage'|'set_relance'|'clear_relance'|'set_perdu'|'unset_perdu'|
        'archive'|'unarchive'|'delete', + paramètres de l'action}. La société et
        l'acteur viennent du serveur ; la règle métier (funnel, garde-fous,
        Historique « en masse ») vit dans services.apply_bulk_action."""
        from .fiche_bulk import (
            BULK_ACTIONS, BULK_ADMIN_ONLY, ReferenceInconnue, apply_bulk_action,
            habiller_refus_du_froid)
        op = corps_objet(request).get('action')
        ids = request.data.get('ids') or []
        # ENF11 (api-fuzz) — `action: {}` (non hachable) levait TypeError (500).
        if not isinstance(op, str) or op not in BULK_ACTIONS:
            return Response({'detail': 'Action en masse inconnue.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if not isinstance(ids, list) or not ids:
            return Response({'detail': 'Sélectionnez au moins un lead.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if op in BULK_ADMIN_ONLY and not request.user.is_admin_role:
            return Response(
                {'detail': "Action réservée à l'administrateur."},
                status=status.HTTP_403_FORBIDDEN)
        try:
            # ALEA27 — la sélection est bornée par la portée du viewset : un
            # id hors portée (lead d'un collègue hors équipe) est ignoré.
            result = apply_bulk_action(
                company=request.user.company, user=request.user,
                lead_ids=ids, op=op, params=request.data,
                queryset=self._leads_en_portee())
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_404_NOT_FOUND if isinstance(
                                exc, ReferenceInconnue) else status.HTTP_400_BAD_REQUEST)
        # L5F-308 — clé ``erreurs`` par champ, seulement s'il y en a.
        erreurs = habiller_refus_du_froid(
            request.user.company, request.data, result)
        if erreurs:
            result['erreurs'] = erreurs
        return Response(result)

    @extend_schema(request=sd.corps('CrmLeadsExportRequest', ids=sd.ids_requis()), responses=sd.EXPORT_XLSX)
    @action(detail=False, methods=['post'], url_path='export-xlsx',
            permission_classes=[IsAnyRole])
    def export_xlsx(self, request):
        """Exporte une sélection de leads en .xlsx (société courante).

        Corps : {ids: [...]} — la sélection. Vide → 400 (l'UI exporte une
        sélection). Borné à la société de l'utilisateur."""
        from .exports import export_leads_xlsx
        from .fiche_bulk import coerce_id_list
        raw_ids = corps_objet(request).get('ids') or []
        if not isinstance(raw_ids, list) or not raw_ids:
            return Response({'detail': 'Sélectionnez au moins un lead.'},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            ids = coerce_id_list(raw_ids)
        except ValueError:
            return Response({'detail': 'Identifiant de lead invalide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        # CRX16 — l'export passe par ``self.get_queryset()`` (parité
        # ClientViewSet.export_xlsx) : la PORTÉE DE VISIBILITÉ du rôle
        # s'applique enfin. Le filtre société brut d'origine exportait tous
        # les leads de la société, y compris ceux qu'un rôle restreint ne peut
        # même pas ouvrir dans la liste.
        from django.db.models import Prefetch
        from apps.ventes.models import Devis
        leads = (
            self.get_queryset()
            .filter(id__in=ids)
            # On remplace les prefetch de la LISTE par un prefetch ORDONNÉ :
            # ``lead_row`` a besoin du DERNIER devis. Un prefetch nu ne suffit
            # pas — ``lead.devis.order_by(...).first()`` re-requête et ignore
            # le cache (1 requête PAR LIGNE, plus 1 par devis pour ses lignes
            # via ``total_ttc``). Le tri vit donc DANS le prefetch, exposé sous
            # ``devis_ordonnes`` (lu par ``exports.lead_row``) : O(1) requêtes
            # quelle que soit la taille de la sélection.
            .prefetch_related(None)
            .select_related('owner')
            .prefetch_related(Prefetch(
                'devis',
                queryset=Devis.objects.order_by(
                    '-date_creation').prefetch_related('lignes'),
                to_attr='devis_ordonnes'))
            .order_by('id'))
        from apps.audit.recorder import record
        from apps.audit.models import AuditLog
        record(AuditLog.Action.EXPORT,
               detail=f'Export leads (.xlsx) — {len(ids)} ligne(s)')
        # ACRM4 — sans ``client_pii_voir`` : export sans colonnes PII.
        from .serializers_communs import pii_masquee_pour
        return export_leads_xlsx(
            leads, masquer_pii=pii_masquee_pour(request.user))
