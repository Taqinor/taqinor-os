"""TR-23 à TR-25 — les routes de l'invitation d'une personne de l'équipe.

Mêmes gardes que la gestion d'un compte (``views.UserViewSet``, dont cette vue
hérite) : droit « Gérer les utilisateurs », rang de la cible, rôle pas plus
large que le sien, comptes de Directeur tenus par un Directeur."""
from django.db import transaction
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.response import Response

from core.conflit_etat import ConflitEtat
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE

from . import invitations
from .corps_requetes import ID_COMPTE
from .journal_comptes import tracer
from .lien_mot_de_passe import base_des_liens
from .models import CustomUser
from .serializers import UserSerializer
from .services import exiger_reinitialisation
from .views_gestes_compte import GesteCompteViewSet


class InvitationSerializer(UserSerializer):
    """Un rôle, et une adresse ou un identifiant (sans adresse, le lien se
    copie) ; le reste est facultatif."""
    password = None
    email = serializers.EmailField(max_length=254, required=False, allow_blank=True)

    class Meta(UserSerializer.Meta):
        fields = ('email', 'role', 'fonction', 'first_name', 'last_name',
                  'username', 'phone_number', 'supervisor')
        read_only_fields = ()
        extra_kwargs = {'username': {'required': False}}

    def validate_email(self, value):
        value = value.strip()
        if not value:
            return value
        societe = self.context['request'].user.company
        deja = CustomUser.objects.filter(
            company=societe, email__iexact=value).first()
        if deja is not None:
            raise ConflitEtat({'email': [
                f'Un compte existe déjà pour cette adresse : {deja.username}.']})
        return value

    def _exiger_mot_de_passe(self, attrs):
        """Aucun mot de passe : la personne choisit le sien avec son lien."""
        if not attrs.get('email') and not attrs.get('username'):
            raise serializers.ValidationError({'email': [
                "Donnez une adresse e-mail ou un nom d'utilisateur."]})
        self._exiger_fonction(attrs)
        if attrs.get('role') is None:
            raise serializers.ValidationError({'role': ['Choisissez un rôle.']})


_ENVOI = inline_serializer('InvitationReponse', {
    'compte': UserSerializer(),
    'courriel_parti': serializers.BooleanField(
        help_text="Faux : l'envoi de courriels n'est pas réglé ou a échoué ; "
                  'copier le lien.'),
})


#: ENF11 — règle de ``_exiger_mot_de_passe`` publiée au schéma : un rôle, et une
#: adresse ou un identifiant non vide.
_INVITER_CORPS = {EXTENSION_CORPS_RESSERRE: {
    'required': ['role'],
    'properties': {'role': {'type': 'integer'}},
    'anyOf': [
        {'required': [champ], 'properties': {champ: {'type': 'string', 'minLength': 1}}}
        for champ in ('email', 'username')]}}


class InvitationViewSet(GesteCompteViewSet):
    def _invite(self):
        """Le compte invité que l'acteur peut gérer ; 409 s'il a déjà servi."""
        cible = self.get_object()
        refus = self._refus_rang(cible)
        if refus is None:
            exiger_reinitialisation(self.request.user, cible)
            if not invitations.est_en_attente(cible):
                raise ConflitEtat({
                    'detail': "Cette personne n'a pas d'invitation en attente.",
                    'code': 'invitation_absente'})
            if not cible.is_active:
                raise ConflitEtat({
                    'detail': "Ce compte est désactivé : réactivez-le d'abord.",
                    'code': 'compte_inactif'})
        return cible, refus

    def _reponse(self, cible, parti, statut):
        compte = UserSerializer(cible, context={'request': self.request}).data
        return Response({'compte': compte, 'courriel_parti': parti},
                        status=statut)

    @extend_schema(request=InvitationSerializer, responses={201: _ENVOI},
                   extensions=_INVITER_CORPS)
    def inviter(self, request):
        from apps.identity.selectors import local_password_login_blocked
        demande = InvitationSerializer(
            data=request.data, context={'request': request})
        demande.is_valid(raise_exception=True)
        self._garde_role_plus_large(demande)
        with transaction.atomic():
            cible = demande.save(
                company=request.user.company,
                username=demande.validated_data.get('username')
                or invitations.identifiant_pour(demande.validated_data['email']))
            if local_password_login_blocked(cible):
                raise ConflitEtat({
                    'detail': "Votre entreprise se connecte par son annuaire : "
                              "créez la personne dans l'annuaire.",
                    'code': 'connexion_par_annuaire'})
        parti = invitations.envoyer(cible, base_des_liens(request), request.user)
        tracer(request.user, cible, 'Personne invitée',
               f'{cible.email or cible.username} (rôle {cible.role.nom})')
        return self._reponse(cible, parti, status.HTTP_201_CREATED)

    @extend_schema(request=None, parameters=ID_COMPTE, responses=_ENVOI)
    def renvoyer(self, request, pk=None):
        cible, refus = self._invite()
        if refus is not None:
            return refus
        parti = invitations.envoyer(cible, base_des_liens(request), request.user)
        tracer(request.user, cible, 'Invitation renvoyée', cible.email or cible.username)
        return self._reponse(cible, parti, status.HTTP_200_OK)

    @extend_schema(
        request=None, parameters=ID_COMPTE,
        responses=inline_serializer('InvitationLien', {
            'lien': serializers.CharField(),
            'expire_le': serializers.DateTimeField()}))
    def copier_lien(self, request, pk=None):
        cible, refus = self._invite()
        if refus is not None:
            return refus
        lien = invitations.nouveau_lien(cible, base_des_liens(request))
        tracer(request.user, cible, "Lien d'invitation copié", cible.email or cible.username)
        return Response({
            'lien': lien,
            'expire_le': invitations.invitation_en_attente(cible)['expire_le']})

    @extend_schema(parameters=ID_COMPTE, responses={204: None})
    def annuler(self, request, pk=None):
        """Retire le compte jamais ouvert (gardes de la suppression)."""
        cible, refus = self._invite()
        if refus is not None:
            return refus
        with transaction.atomic():
            cible.liens_mot_de_passe.all().delete()
            reponse = self.destroy(request, pk=pk)
            if reponse.status_code != status.HTTP_204_NO_CONTENT:
                transaction.set_rollback(True)
        return reponse
