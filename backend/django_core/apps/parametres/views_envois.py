"""TP-47 — la page « Ce que vos clients reçoivent ».

GET lit le registre ``envois_clients`` pour la société de l'utilisateur ;
PATCH (TP-48) coupe ou remet UN envoi qui a son interrupteur ici."""
from django.db import transaction
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier,
)

from . import envois_clients as registre
from .models import CompanyProfile
from .models_audit import SettingsAuditLog
from .views_common import _audit_company, _profile


class EnvoiClientSerializer(serializers.Serializer):
    cle = serializers.CharField()
    titre = serializers.CharField()
    quand = serializers.CharField()
    destinataire = serializers.CharField()
    canal = serializers.CharField()
    etat = serializers.ChoiceField(choices=[
        registre.EN_MARCHE, registre.COUPE, registre.IMPOSSIBLE])
    raison = serializers.CharField(allow_blank=True)
    reglage = serializers.DictField(
        child=serializers.CharField(allow_blank=True))
    textes = serializers.ListField(
        child=serializers.DictField(
            child=serializers.CharField(allow_blank=True)))
    note = serializers.CharField(allow_blank=True)
    # Clés des modèles d'e-mail que cet envoi utilise, pour l'aperçu.
    gabarits = serializers.ListField(child=serializers.CharField())
    interrupteur = serializers.BooleanField()
    actif = serializers.BooleanField()


class InterrupteurEnvoiSerializer(serializers.Serializer):
    cle = serializers.ChoiceField(
        choices=sorted(registre.TITRES_COUPABLES), error_messages={
            'invalid_choice': 'Ce message ne se coupe pas ici.'})
    actif = serializers.BooleanField()

    # Ce PATCH bascule UN envoi : il n'a pas de forme partielle. drf-spectacular
    # pose ``partial=True`` sur tout corps de PATCH et publiait les deux champs
    # facultatifs alors que la vue les exige.
    partial = property(lambda self: False, lambda self, valeur: None)


class _ModifierPourEcrire(HasPermissionOrLegacy('parametres_modifier')):
    """Lire suit le palier ; couper un message demande le droit de modifier
    les réglages, comme ``update/``."""

    def has_permission(self, request, view):
        return (request.method == 'GET'
                or super().has_permission(request, view))


def _regler_interrupteur(request, cle, actif):
    """Un seul envoi change, sous verrou : deux personnes qui en coupent deux
    en même temps gardent les deux. Rien n'est journalisé sans changement."""
    with transaction.atomic():
        profil = CompanyProfile.objects.select_for_update().get(
            pk=_profile(request).pk)
        coupes = set(profil.envois_client_coupes or [])
        if (cle not in coupes) == actif:
            return
        profil.envois_client_coupes = sorted(
            coupes - {cle} if actif else coupes | {cle})
        profil.save(update_fields=['envois_client_coupes'])
        mots = {True: 'En marche', False: 'Coupé'}
        SettingsAuditLog.log_change(
            company=profil.company, user=request.user, section='profil',
            field='envois_client_coupes',
            field_label=f'Message au client « {registre.TITRES_COUPABLES[cle]} »',
            old=mots[not actif], new=mots[actif])


_REPONSE = inline_serializer('EnvoisClients', {
    'email_branche': serializers.BooleanField(),
    'rappel_avant_echeance_jours': serializers.IntegerField(),
    'envois': EnvoiClientSerializer(many=True)})


@extend_schema(methods=['GET'], responses=_REPONSE)
@extend_schema(methods=['PATCH'], request=InterrupteurEnvoiSerializer,
               responses=_REPONSE)
@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminOrResponsableTier, _ModifierPourEcrire])
def envois_clients(request):
    """Les envois automatiques aux clients de MA société, avec leur état."""
    if request.method == 'PATCH':
        corps = InterrupteurEnvoiSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        _regler_interrupteur(request, **corps.validated_data)
    company = _audit_company(request)
    return Response({
        'email_branche': registre.email_branche(),
        'rappel_avant_echeance_jours':
            registre.rappel_avant_echeance_jours(company),
        'envois': EnvoiClientSerializer(
            registre.lignes_envois(company), many=True).data,
    })
