"""VT12 — la porte CRM vers la texture de toit d'un lead.

VTA3 — le ViewSet de la visite technique terrain et ses actions ont déménagé
dans ``apps.visites.views`` (app autonome : le commercial terrain n'a pas
l'accès CRM). Ce module ne garde QUE l'endpoint qui vit légitimement côté CRM :
``GET /api/django/crm/leads/<pk>/photo-toit/``, monté sur le LEAD et lu par des
écrans qui ne connaissent rien au module visite.

Il appelle ``apps.visites.selectors.texture_toit_pour_lead`` en import
PARESSEUX — frontière M3 : une lecture cross-app passe par le ``selectors.py``
de l'app cible, jamais par ses modèles.
"""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from authentication.permissions import HasPermissionOrLegacy


@extend_schema(responses=inline_serializer(
    name='LeadPhotoToit',
    fields={
        'visite_id': serializers.IntegerField(allow_null=True),
        'url': serializers.CharField(allow_null=True),
        'texture_calage': serializers.JSONField(allow_null=True),
    }))
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('crm_voir')])
def lead_photo_toit(request, lead_id):
    """VT12 — ``GET /api/django/crm/leads/<pk>/photo-toit/``.

    La porte par laquelle l'atelier 3D/calepinage et la carte de la fiche lead
    lisent le toit réaliste SANS connaître le module visite : ils demandent la
    texture d'un LEAD, le serveur choisit la dernière visite VALIDÉE.

    Sans visite validée ou sans image, la réponse porte les MÊMES clés à
    ``null`` (``{"visite_id": null, "url": null, "texture_calage": null}``) :
    une seule forme à consommer côté écran. ENF11 (nocturne 41958593088,
    « use after free ») : un lead SUPPRIMÉ (corbeille), inexistant ou d'une
    autre société répond le MÊME 404 — servir la texture d'un lead supprimé
    disait qu'il existait encore ; un seul 404 pour les trois cas ne laisse
    toujours rien deviner de l'existence d'un lead voisin.

    Permission : ``crm_voir`` — la lecture CRM ordinaire, celle que portent
    déjà le commercial ET l'atelier ; exiger ``visites_voir`` fermerait la
    porte aux écrans qui ne font que peindre le toit.
    """
    from apps.visites import selectors  # noqa: PLC0415 — frontière M3 (D-ENF22)

    from .portee_selectors import leads_visibles  # noqa: PLC0415 — import différé (D-ENF22)
    from .services import lead_ouvrable  # noqa: PLC0415 — import différé

    # ALEC39 — dans la PORTÉE du rôle, comme la fiche du lead (même 404).
    lead = leads_visibles(request.user, request.user.company).filter(pk=lead_id).first()
    if lead is None:
        # N-06 — la fiche d'exemple n'a pas de visite : vide, pas « introuvable ».
        if lead_ouvrable(request.user, lead_id, lecture=True):
            return Response(
                {'visite_id': None, 'url': None, 'texture_calage': None})
        raise NotFound('Lead introuvable.')
    return Response(selectors.texture_toit_pour_lead(lead))
