"""Vues enregistrées personnelles (L5F-039, venues de ``views.py``)."""
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from core.viewsets import CompanyScopedModelViewSet
from authentication.permissions import LectureDuModule

from . import schema_docs as sd
from .models import SavedView
from .params_requete import (
    CORPS_REORDER_VUE, corps_objet, liste_ids, refus_page_reorder, texte_param)
from .serializers_referentiels import SavedViewSerializer


# ── LB48 — Vues enregistrées par compte ────────────────────────────────────

@extend_schema_view(list=extend_schema(parameters=[sd.param('page')]))
class SavedViewViewSet(CompanyScopedModelViewSet):
    """LB48 — vues enregistrées PERSONNELLES (filtres + disposition) pour une
    page donnée (ex. ``crm.leads``).

    Double scoping systématique : société (``TenantMixin``, hérité de
    ``CompanyScopedModelViewSet``) ET utilisateur — chaque utilisateur ne
    voit/modifie QUE ses propres vues, jamais celles d'un collègue même dans
    la même société (``get_queryset`` filtre en plus sur
    ``request.user``, donc un id d'une autre personne rend 404, pas 403).
    ``company``/``user`` sont toujours posés côté serveur dans
    ``perform_create`` — jamais lus du corps de requête.

    Routes :
      GET/POST         /crm/vues-enregistrees/?page=crm.leads
      GET/PATCH/DELETE  /crm/vues-enregistrees/{id}/
      POST              /crm/vues-enregistrees/reorder/
                         {"page": "crm.leads", "ids": [3, 1, 2]}
    """
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    queryset = SavedView.objects.all()
    serializer_class = SavedViewSerializer
    # Pagination COUPÉE : listes personnelles minuscules, et surtout le
    # paramètre de filtre `?page=crm.leads` entrerait en collision avec le
    # `?page=<n>` du paginateur DRF (→ 404 « Page non valide », attrapé au
    # rig). Sans paginateur, `page` redevient un filtre libre.
    pagination_class = None

    def get_permissions(self):
        return [LectureDuModule()]

    def get_queryset(self):
        qs = super().get_queryset().filter(user=self.request.user)
        page = texte_param(self.request, 'page')
        if page:
            qs = qs.filter(page=page)
        return qs

    def perform_create(self, serializer):
        serializer.save(
            company=self.request.user.company,
            user=self.request.user,
        )

    @extend_schema(request=CORPS_REORDER_VUE,
                   responses=SavedViewSerializer(many=True))
    @action(detail=False, methods=['post'])
    def reorder(self, request):
        """Réordonne en bloc les vues de l'utilisateur pour une page :
        ``{"page": "crm.leads", "ids": [3, 1, 2]}`` → ``rank`` = index dans la
        liste fournie. Les ids qui n'appartiennent pas à l'utilisateur actif
        pour cette page (autre page, autre utilisateur, id inconnu) sont
        silencieusement ignorés — jamais d'erreur pour un id étranger."""
        from django.db import transaction
        page = corps_objet(request).get('page')
        ids = liste_ids(request.data, 'ids')
        if (refus := refus_page_reorder(page)) is not None:
            return refus
        owned_by_id = {
            v.id: v for v in SavedView.objects.filter(
                company=request.user.company, user=request.user,
                page=page, id__in=ids)
        }
        with transaction.atomic():
            for index, view_id in enumerate(ids):
                view = owned_by_id.get(view_id)
                if view is None:
                    continue
                if view.rank != index:
                    view.rank = index
                    view.save(update_fields=['rank'])
        result = SavedView.objects.filter(
            company=request.user.company, user=request.user, page=page,
        ).order_by('rank', 'id')
        return Response(SavedViewSerializer(result, many=True).data)
