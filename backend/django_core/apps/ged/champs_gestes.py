"""Gestes que le serveur accepte, calculés avec SES règles : l'écran ne les recopie pas."""
from types import SimpleNamespace

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from authentication.permissions import IsResponsableOrAdmin

from . import services


@extend_schema_field(OpenApiTypes.BOOL)
class PeutDecider(serializers.ReadOnlyField):
    """Vrai si « approuver » / « rejeter » serait accepté pour la personne connectée."""

    def __init__(self, **kwargs):
        super().__init__(source='*', **kwargs)

    def to_representation(self, demande):
        user = getattr(self.context.get('request'), 'user', None)
        geste = SimpleNamespace(user=user, method='POST')  # le droit d'ÉCRITURE, même en lecture
        if not (user and demande.is_pending
                and IsResponsableOrAdmin().has_permission(geste, self.context.get('view'))):
            return False
        try:
            services._assert_peut_decider(demande, user)
        except PermissionError:
            return False
        return True


@extend_schema_field(OpenApiTypes.BOOL)
class RelancePossible(serializers.ReadOnlyField):
    """Vrai si une relance préviendrait quelqu'un."""

    def __init__(self, **kwargs):
        super().__init__(source='*', **kwargs)

    def to_representation(self, demande):
        return services.relance_possible(demande)
