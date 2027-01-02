"""PT-24 — ``GET|POST|DELETE portail/clients/<id>/lien-dossier/`` : le bureau
relit, ouvre ou ferme le lien « Votre dossier ». La page montre des montants :
réservé aux responsables et au Directeur, comme les autres partages (D-PP-20)."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier, IsResponsableOrAdmin,
)

from . import lien_dossier

_LIEN = inline_serializer('LienDossierClient', {
    'url': serializers.CharField(allow_null=True),
    'message': serializers.CharField(allow_null=True),
    'expire_le': serializers.DateTimeField(allow_null=True)})


_LIEN_ENVOYE = inline_serializer('LienEnvoye', {
    'type': serializers.ChoiceField(choices=('suivi', 'dossier')),
    'id': serializers.IntegerField(),
    'client': serializers.IntegerField(),
    'client_nom': serializers.CharField(),
    'chantier': serializers.IntegerField(allow_null=True),
    'objet': serializers.CharField(allow_null=True),
    'lieu': serializers.CharField(allow_null=True),
    'ouvert': serializers.BooleanField(),
    'annule': serializers.BooleanField(),
    'expire_le': serializers.DateTimeField(allow_null=True),
    'premiere_ouverture': serializers.DateTimeField(allow_null=True),
    'derniere_ouverture': serializers.DateTimeField(allow_null=True),
    'demande_le': serializers.DateField(allow_null=True),
    'coupe': inline_serializer('LienCoupe', {
        'id': serializers.IntegerField(),
        'par': serializers.CharField(allow_null=True),
        'le': serializers.DateTimeField()}, allow_null=True)}, many=True)


def _clients_visibles(user):
    from apps.crm.selectors import client_base_qs
    from core.scoping import scope_client_queryset
    return scope_client_queryset(client_base_qs(user.company), user)


def _clients_joignables(user):
    """À qui un lien s'envoie encore. Un client anonymisé garde son virement à vérifier, et son lien se coupe."""
    return _clients_visibles(user).filter(is_anonymized=False)


class LienDossierClientView(APIView):
    permission_classes = [IsAdminOrResponsableTier, IsResponsableOrAdmin, HasPermissionOrLegacy('ventes_voir')]
    permission_module = 'ventes'

    @staticmethod
    def _client(request, client_id):
        clients = _clients_visibles if request.method == 'DELETE' else _clients_joignables
        client = clients(request.user).filter(pk=client_id).first()
        if client is None:
            raise NotFound('Client introuvable.')
        return client

    @staticmethod
    def _servi(request, lien):
        from apps.ventes.services import public_url

        from .courriels import en_arabe, message_lien_dossier, nom_du_client
        if not lien:
            return {'url': None, 'message': None, 'expire_le': None}
        url = public_url(f'/dossier/{lien.token}', request)
        return {'url': url, 'expire_le': lien.expire_le,
                'message': message_lien_dossier(nom_du_client(lien.company, lien.client_id), url,
                                                en_arabe(lien.company, lien.client_id))}

    @extend_schema(responses=_LIEN)
    def get(self, request, client_id):
        client = self._client(request, client_id)
        return Response(self._servi(request, lien_dossier.lien_ouvert(client.company, client.pk)))

    @extend_schema(request=None, responses={201: _LIEN})
    def post(self, request, client_id):
        from apps.audit.models import AuditLog

        from .views_client import _auditer_portail
        client = self._client(request, client_id)
        lien = lien_dossier.ouvrir(client.company, client, request.user)
        _auditer_portail(AuditLog.Action.CREATE, request, instance=lien,
                         detail=f'Lien « Votre dossier » ouvert pour le client #{client.pk}')
        return Response(self._servi(request, lien), status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses={204: None})
    def delete(self, request, client_id):
        client = self._client(request, client_id)
        lien_dossier.fermer(client.company, client.pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


_AVEC_LA_COMMERCIALE = [
    IsAdminOrResponsableTier | HasPermissionOrLegacy('ventes_modifier'),
    IsResponsableOrAdmin, HasPermissionOrLegacy('ventes_voir')]


class LiensEnvoyesView(APIView):
    """PT-44 — ``GET portail/liens-envoyes/`` : par client, les liens qu'il a reçus,
    ouverts par lui ou non, et ceux dont il demande un nouveau (contrat
    ``contract_samples/liens_envoyes.json``). L'adresse n'y figure jamais (AUD141) :
    elle se copie par le geste de chaque lien.

    Question M (fondateur, 02/01/2027) — la commerciale lit aussi ceux de SES clients,
    sans le lien « Votre dossier », qui montre des montants (D-PP-20). Question S — elle envoie et
    copie leur lien de suivi ; elle ne coupe jamais."""
    permission_classes = _AVEC_LA_COMMERCIALE
    permission_module = 'ventes'

    @extend_schema(responses=_LIEN_ENVOYE)
    def get(self, request):
        from apps.installations.liens_envoyes import liens_de_suivi
        clients = _clients_joignables(request.user)
        lignes = liens_de_suivi(request.user.company, clients)
        if IsAdminOrResponsableTier().has_permission(request, self):
            lignes += lien_dossier.liens_de_dossier(request.user.company, clients)
        # Ce qui attend un geste d'abord, puis par client.
        return Response(sorted(lignes, key=lambda x: (
            x['demande_le'] is None, x['client_nom'].casefold(), x['client'], x['type'])))


_LIEN_A_REMETTRE = inline_serializer('LienSuiviARemettre', {
    'url': serializers.CharField(),
    'message': serializers.CharField(),
    'wa_url': serializers.CharField(allow_null=True),
    'motif': serializers.CharField(allow_null=True)})
_REFUS_LIEN = inline_serializer('LienSuiviRefuse', {'detail': serializers.CharField()})


class RemiseLienRequete(serializers.Serializer):
    #: Vrai : la personne copie le lien ou part l'envoyer, la demande du client est close.
    remis = serializers.BooleanField(required=False, default=False)
    #: Question V — le numéro de la coupure que la personne a lue (``coupe.id`` de la liste).
    coupure = serializers.IntegerField(required=False, allow_null=True, default=None)


class CouperLienSuiviView(APIView):
    """PT-44, BUR-3 — ``POST|DELETE portail/liens-envoyes/suivi/<intervention>/`` : le lien
    et son message prêt (contrat ``lien_suivi_a_remettre.json``), ou sa coupure."""
    permission_module = 'ventes'

    def get_permissions(self):
        classes = _AVEC_LA_COMMERCIALE if self.request.method == 'POST' else LienDossierClientView.permission_classes
        return [classe() for classe in classes]

    @extend_schema(request=RemiseLienRequete, responses={200: _LIEN_A_REMETTRE, 409: _REFUS_LIEN})
    def post(self, request, intervention_id):
        from apps.installations.liens_envoyes import a_remettre
        corps = RemiseLienRequete(data=request.data)
        corps.is_valid(raise_exception=True)
        lien = a_remettre(request.user.company, _clients_joignables(request.user),
                          intervention_id, request.user, request, **corps.validated_data)
        if lien is None:
            raise NotFound('Lien de suivi introuvable.')
        return Response(lien)

    @extend_schema(request=None, responses={204: None})
    def delete(self, request, intervention_id):
        from apps.installations.liens_envoyes import couper
        if couper(request.user.company, _clients_visibles(request.user),
                  intervention_id, request.user) is None:
            raise NotFound('Aucun lien de suivi à couper.')
        return Response(status=status.HTTP_204_NO_CONTENT)


_VIREMENT_ANNONCE = inline_serializer('VirementAnnonceBureau', {
    'id': serializers.IntegerField(),
    'facture': serializers.IntegerField(),
    'facture_reference': serializers.CharField(),
    'client_nom': serializers.CharField(),
    'date_virement': serializers.DateField(),
    'montant': serializers.DecimalField(max_digits=14, decimal_places=2),
    'reste_du': serializers.DecimalField(max_digits=14, decimal_places=2),
    'recu_joint': serializers.BooleanField(),
    'recu': serializers.CharField(allow_null=True),
    'annonce_le': serializers.DateTimeField(),
    'a_verifier': serializers.BooleanField(),
    'corrections': serializers.ListField(child=serializers.CharField())}, many=True)


class VirementsAnnoncesView(APIView):
    """BUR-5 — ``GET portail/virements-annonces/`` : ce que les clients disent avoir viré
    (contrat ``virements_annonces.json``). Lecture seule : le règlement s'enregistre
    sur la facture."""
    permission_classes = LienDossierClientView.permission_classes
    permission_module = 'ventes'

    @extend_schema(responses=_VIREMENT_ANNONCE)
    def get(self, request):
        from .avis_virement import pour_le_bureau
        return Response(pour_le_bureau(request.user.company, _clients_visibles(request.user)))


_GESTE_CLIENT = inline_serializer('GesteClientBureau', {
    'quand': serializers.DateTimeField(),
    'geste': serializers.ChoiceField(choices=(
        'lien_ouvert', 'document_ouvert', 'document_depose', 'virement_annonce',
        'devis_refuse', 'devis_a_modifier', 'panne_signalee', 'message_sav')),
    'client': serializers.IntegerField(),
    'client_nom': serializers.CharField(),
    'objet': serializers.CharField(),
    'lien': serializers.CharField()}, many=True)


class ActiviteClientsView(APIView):
    """ACT-1 — ``GET portail/activite-clients/`` : ce que les clients ont fait par leurs
    liens depuis 90 jours (contrat ``activite_clients.json``). Lecture seule."""
    permission_classes = LienDossierClientView.permission_classes
    permission_module = 'ventes'

    @extend_schema(responses=_GESTE_CLIENT)
    def get(self, request):
        from .activite import du_bureau
        sav = HasPermissionOrLegacy('sav_voir')().has_permission(request, self)
        return Response(du_bureau(request.user.company, _clients_visibles(request.user), sav=sav))


_A_TRAITER = inline_serializer('PortailATraiter', {
    'virements': serializers.ListField(child=serializers.DictField(), allow_null=True),
    'liens': serializers.ListField(child=serializers.DictField(), allow_null=True),
    'pannes': serializers.ListField(child=serializers.DictField(), allow_null=True),
    'invites': serializers.ListField(child=serializers.DictField(), allow_null=True)})


class ATraiterView(APIView):
    """MATIN-1 — ``GET portail/a-traiter/`` : ce qui attend le bureau (contrat ``a_traiter.json``).
    Chaque partie suit le droit de l'écran où elle vit ; lecture seule. La commerciale y lit les
    demandes de lien de suivi de SES clients et, sans pouvoir les traiter, leurs problèmes signalés
    (question U, fondateur, 02/01/2027) : jamais un virement, ni une invitation (BUR-1, BUR-6)."""
    permission_classes = [IsAdminOrResponsableTier | HasPermissionOrLegacy('ventes_modifier')]

    @extend_schema(responses=_A_TRAITER)
    def get(self, request):
        from .a_traiter import du_bureau
        from .views import ComptePortailClientViewSet, DemandeTicketPortailViewSet

        def ouvre(ecran):
            vue = ecran()
            return all(p().has_permission(request, vue) for p in ecran.permission_classes)
        responsable = IsAdminOrResponsableTier().has_permission(request, self)
        liens = ouvre(LiensEnvoyesView)
        return Response(du_bureau(
            request.user, _clients_visibles(request.user), dossier=responsable,
            virements=ouvre(VirementsAnnoncesView), liens=liens, pannes_lues=liens and not responsable,
            tickets=responsable and HasPermissionOrLegacy('sav_voir')().has_permission(request, self),
            demandes=ouvre(DemandeTicketPortailViewSet), invites=ouvre(ComptePortailClientViewSet)))
