"""TR-27, TR-36, TR-37 et TR-68 — les gestes urgents sur le compte d'une autre personne.

Mêmes gardes que la gestion d'un compte (``views.UserViewSet``) : droit « Gérer
les utilisateurs », société, rang de la cible. Chaque geste est tracé."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.response import Response

from core.passe_outre import est_directeur

from .corps_requetes import ID_COMPTE
from .journal_comptes import tracer
from .lien_mot_de_passe import base_des_liens, envoyer_par_un_gerant
from .models import CustomUser
from .password_policy import debloquer
from .selectors import revoke_user_sessions
from .serializers import UserSerializer
from .services import (
    exiger_deconnexion, exiger_reinitialisation, retirer_double_verification,
)
from .views import IsAdminOrResponsableTier, PeutGererComptes, UserViewSet


class GesteCompteViewSet(UserViewSet):
    """Une écriture de compte hors du CRUD : les gardes, sans les routes."""

    def get_permissions(self):
        return [IsAdminOrResponsableTier(), PeutGererComptes()]

    def get_queryset(self):
        acteur = self.request.user
        if not acteur.company_id:
            return CustomUser.objects.none()
        return CustomUser.objects.filter(CustomUser.portee_membres(
            company=acteur.company, ecriture=True)).select_related(
                'role', 'company', 'fonction__departement')


class GestesUrgentsViewSet(GesteCompteViewSet):
    @extend_schema(request=None, parameters=ID_COMPTE, responses=UserSerializer)
    def debloquer(self, request, pk=None):
        """Décidé le 02/01/2027 — le compte d'un Directeur, même protégé ou
        dernier : un Administrateur le débloque, et rien d'autre."""
        cible = self.get_object()
        refus = None
        if not (request.user.is_admin_role and est_directeur(cible)):
            refus = self._refus_rang(cible)
        if refus is not None:
            return refus
        debloquer(cible)
        tracer(request.user, cible, 'Compte débloqué', 'débloqué', champ='verrou')
        return Response(UserSerializer(cible, context={'request': request}).data)

    @extend_schema(request=None, parameters=ID_COMPTE, responses=inline_serializer(
        'AppareilsFermes', {'fermes': serializers.IntegerField()}))
    def fermer_appareils(self, request, pk=None):
        cible = self.get_object()
        refus = self._refus_rang(cible)
        if refus is not None:
            return refus
        exiger_deconnexion(request.user, cible)
        fermes = revoke_user_sessions(cible)
        tracer(request.user, cible, 'Appareils fermés', str(fermes), champ='appareils')
        return Response({'fermes': fermes})

    @extend_schema(request=None, parameters=ID_COMPTE, responses=UserSerializer)
    def retirer_double_verification(self, request, pk=None):
        cible = self.get_object()
        refus = self._refus_rang(cible)
        if refus is not None:
            return refus
        if retirer_double_verification(request.user, cible):
            tracer(request.user, cible, 'Double vérification retirée', 'retirée',
                   champ='double_verification')
        return Response(UserSerializer(cible, context={'request': request}).data)

    @extend_schema(request=None, parameters=ID_COMPTE, responses=inline_serializer(
        'LienMotDePasseEnvoye', {'envoye_a': serializers.EmailField()}))
    def reinitialiser_mot_de_passe(self, request, pk=None):
        """TR-27 — un lien à l'adresse du compte ; un mot de passe tapé est refusé."""
        cible = self.get_object()
        refus = self._refus_rang(cible)
        if refus is not None:
            return refus
        exiger_reinitialisation(request.user, cible)
        if isinstance(request.data, dict) and 'password' in request.data:
            raise serializers.ValidationError({'password': [
                "On ne choisit pas le mot de passe d'un autre : envoyez-lui un lien."]})
        envoyer_par_un_gerant(request.user, cible, base_des_liens(request))
        tracer(request.user, cible, 'Lien de mot de passe envoyé', cible.email,
               champ='lien_mot_de_passe')
        return Response({'envoye_a': cible.email})
