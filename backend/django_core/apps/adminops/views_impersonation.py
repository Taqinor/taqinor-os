"""NTADM22/NTADM32 — endpoints des sessions d'impersonation sous consentement.

Deux populations, deux gardes STRICTES :

* le **support éditeur** (`is_taqinor_support`, ou superuser) DEMANDE, DÉMARRE
  et TERMINE — il ne peut jamais consentir à sa propre demande ;
* l'**Administrateur du tenant cible** AUTORISE ou REFUSE — et lui seul.

Toute la journalisation part de la COUCHE VUE (jamais d'un service métier) :
`apps.audit.recorder.record` est appelé ici, comme le fait déjà
`authentication/views_console.py`. Le marquage systématique des lignes d'audit
écrites PENDANT une session vit dans `receivers.py`.
"""
from __future__ import annotations

import logging

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, inline_serializer,
)
from rest_framework import serializers as drf_serializers
from rest_framework import status
from rest_framework.parsers import JSONParser
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import impersonation_service
from .models import SessionImpersonation
from .serializers import SessionImpersonationSerializer

logger = logging.getLogger(__name__)


class IsTaqinorSupport(BasePermission):
    """Réservé au staff support de l'éditeur (NTADM22). Superuser = support."""
    message = "Réservé au staff support de l'éditeur."
    admet_support_sans_role = True  # REP-3

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        return bool(getattr(user, 'is_superuser', False)
                    or getattr(user, 'is_taqinor_support', False))


def _est_administrateur(user):
    """True si `user` peut CONSENTIR pour sa société (Administrateur)."""
    if not (user and user.is_authenticated):
        return False
    # APFS60 (D-APFS-2) — aucune branche superutilisateur : un compte rattaché
    # à SA société n'y consent qu'en Administrateur de celle-ci (``_charger``).
    # Le rôle porté fait foi : ``is_admin_role`` ne lit le palier hérité que
    # d'un compte sans rôle.
    return bool(getattr(user, 'is_admin_role', False))


def _journaliser(demande, user, action, detail):
    """Trace d'audit posée depuis la VUE (jamais depuis un service métier)."""
    try:
        from apps.audit.recorder import record
        record(action, instance=demande, company=demande.company, user=user,
               detail=detail)
    except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.debug('adminops: audit impersonation échoué', exc_info=True)


class ImpersonationDemandeSerializer(drf_serializers.Serializer):
    motif = drf_serializers.CharField()
    utilisateur_cible = drf_serializers.IntegerField()


class ImpersonationDemandeView(APIView):
    """POST — le support DEMANDE une session (NTADM32) ; GET — ses demandes.

    Le motif est obligatoire : sans lui, 400 et AUCUNE ligne créée."""

    permission_classes = [IsTaqinorSupport]
    serializer_class = SessionImpersonationSerializer
    parser_classes = [JSONParser]

    @extend_schema(responses=SessionImpersonationSerializer(many=True))
    def get(self, request):
        qs = SessionImpersonation.objects.filter(
            initiee_par=request.user).order_by('-created_at', '-id')
        return Response(SessionImpersonationSerializer(qs, many=True).data)

    @extend_schema(request=ImpersonationDemandeSerializer,
                   responses={201: SessionImpersonationSerializer})
    def post(self, request):
        from authentication.models import CustomUser

        motif = (request.data.get('motif') or '').strip()
        if not motif:
            return Response({'detail': 'Le motif est obligatoire.'},
                            status=status.HTTP_400_BAD_REQUEST)

        cible_id = request.data.get('utilisateur_cible')
        cible = CustomUser.objects.filter(pk=cible_id).first() if cible_id else None
        if cible is None:
            return Response({'detail': 'Utilisateur cible introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)

        try:
            demande = impersonation_service.demander_impersonation(
                utilisateur_cible=cible, initiee_par=request.user, motif=motif)
        except impersonation_service.ImpersonationRefusee as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)

        _journaliser(
            demande, request.user, 'create',
            f"Demande de session support sur « {cible} » — motif : {motif}")
        return Response(SessionImpersonationSerializer(demande).data,
                        status=status.HTTP_201_CREATED)


class ImpersonationCiblesView(APIView):
    """GET — sociétés + utilisateurs assistables (assistant NTADM32).

    Réservé au support. N'expose QUE l'identité minimale nécessaire pour
    choisir une cible (id / nom d'utilisateur / société) — jamais de donnée
    métier ni de coordonnées client."""

    permission_classes = [IsTaqinorSupport]

    @extend_schema(
        parameters=[OpenApiParameter('societe', OpenApiTypes.INT, required=False)],
        responses=inline_serializer('ImpersonationCibles', {
            'societes': drf_serializers.JSONField(),
            'utilisateurs': drf_serializers.JSONField(),
        }))
    def get(self, request):
        from authentication.models import Company, CustomUser

        societes = Company.objects.filter(actif=True).order_by('nom')
        societe_id = request.query_params.get('societe')
        utilisateurs = CustomUser.objects.filter(
            is_active=True, company__isnull=False)
        if societe_id:
            utilisateurs = utilisateurs.filter(company_id=societe_id)
        utilisateurs = utilisateurs.select_related('company').order_by(
            'company__nom', 'username')[:200]

        return Response({
            'societes': [
                {'id': c.pk, 'nom': c.nom, 'slug': c.slug} for c in societes
            ],
            'utilisateurs': [
                {
                    'id': u.pk,
                    'username': u.username,
                    'company': u.company_id,
                    'societe_nom': u.company.nom if u.company else '',
                }
                for u in utilisateurs
            ],
        })


class ImpersonationEnAttenteView(APIView):
    """GET — demandes visant MA société, à autoriser (Administrateur)."""

    permission_classes = [IsAuthenticated]
    serializer_class = SessionImpersonationSerializer

    @extend_schema(responses=SessionImpersonationSerializer(many=True))
    def get(self, request):
        if not _est_administrateur(request.user):
            return Response({'detail': "Réservé à l'Administrateur."},
                            status=status.HTTP_403_FORBIDDEN)
        qs = SessionImpersonation.objects.filter(
            company=request.user.company).order_by('-created_at', '-id')
        return Response(SessionImpersonationSerializer(qs, many=True).data)


class _ActionConsentementView(APIView):
    """Socle commun : seul un Administrateur DU TENANT CIBLE peut décider."""

    permission_classes = [IsAuthenticated]
    serializer_class = SessionImpersonationSerializer
    parser_classes = [JSONParser]

    def _charger(self, request, pk):
        demande = SessionImpersonation.objects.filter(pk=pk).first()
        if demande is None:
            return None, Response({'detail': 'Demande introuvable.'},
                                  status=status.HTTP_404_NOT_FOUND)
        if not _est_administrateur(request.user):
            return None, Response({'detail': "Réservé à l'Administrateur."},
                                  status=status.HTTP_403_FORBIDDEN)
        # Isolation stricte : un Administrateur ne décide QUE pour sa société.
        # APFS60 (D-APFS-2) — superutilisateur compris.
        if demande.company_id != getattr(request.user, 'company_id', None):
            return None, Response({'detail': 'Demande introuvable.'},
                                  status=status.HTTP_404_NOT_FOUND)
        return demande, None


class ImpersonationConsentirView(_ActionConsentementView):
    """POST — « Autoriser » : SEULE porte vers une session exploitable."""

    @extend_schema(request=None, responses=SessionImpersonationSerializer)
    def post(self, request, pk):
        demande, erreur = self._charger(request, pk)
        if erreur is not None:
            return erreur
        try:
            demande = impersonation_service.donner_consentement(
                demande, par=request.user)
        except impersonation_service.ImpersonationRefusee as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        _journaliser(
            demande, request.user, 'update',
            'Consentement DONNÉ à une session support '
            f'(motif : {demande.motif}).')
        return Response(SessionImpersonationSerializer(demande).data)


class ImpersonationRefuserView(_ActionConsentementView):
    """POST — « Refuser » : définitif, plus aucun consentement possible."""

    @extend_schema(request=None, responses=SessionImpersonationSerializer)
    def post(self, request, pk):
        demande, erreur = self._charger(request, pk)
        if erreur is not None:
            return erreur
        try:
            demande = impersonation_service.refuser(demande, par=request.user)
        except impersonation_service.ImpersonationRefusee as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        _journaliser(demande, request.user, 'update',
                     'Session support REFUSÉE par le tenant.')
        return Response(SessionImpersonationSerializer(demande).data)


class ImpersonationDemarrerView(APIView):
    """POST — le support ouvre la session et reçoit un jeton BORNÉ.

    Échoue tant que le consentement n'est pas donné : c'est le point où
    l'invariant « pas de consentement ⇒ pas de session » est vérifié."""

    permission_classes = [IsTaqinorSupport]
    serializer_class = SessionImpersonationSerializer

    @extend_schema(request=None, responses=inline_serializer(
        'ImpersonationDemarree', {
            'access': drf_serializers.CharField(),
            'session': SessionImpersonationSerializer(),
        }))
    def post(self, request, pk):
        demande = SessionImpersonation.objects.filter(pk=pk).first()
        if demande is None:
            return Response({'detail': 'Demande introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        if demande.initiee_par_id != request.user.pk \
                and not request.user.is_superuser:
            return Response({'detail': 'Demande introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        try:
            jeton = impersonation_service.emettre_jeton_impersonation(demande)
        except impersonation_service.ImpersonationRefusee as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_403_FORBIDDEN)
        _journaliser(demande, request.user, 'login',
                     'Session support DÉMARRÉE.')
        return Response({
            'access': jeton,
            'session': SessionImpersonationSerializer(demande).data,
        })


class ImpersonationTerminerView(APIView):
    """POST — clôt la session (support OU Administrateur du tenant cible)."""

    permission_classes = [IsAuthenticated]
    serializer_class = SessionImpersonationSerializer

    @extend_schema(request=None, responses=SessionImpersonationSerializer)
    def post(self, request, pk):
        demande = SessionImpersonation.objects.filter(pk=pk).first()
        if demande is None:
            return Response({'detail': 'Demande introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        autorise = (
            demande.initiee_par_id == request.user.pk
            or request.user.is_superuser
            or (_est_administrateur(request.user)
                and demande.company_id == getattr(
                    request.user, 'company_id', None))
        )
        if not autorise:
            return Response({'detail': 'Demande introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        demande = impersonation_service.terminer(demande)
        _journaliser(demande, request.user, 'logout',
                     'Session support TERMINÉE.')
        return Response(SessionImpersonationSerializer(demande).data)


class ImpersonationSessionActiveView(APIView):
    """GET — bandeau permanent : « Session support active — {nom} vous assiste ».

    Renvoie toujours 200 ; `active=False` pour une requête ordinaire."""

    permission_classes = [IsAuthenticated]
    serializer_class = SessionImpersonationSerializer

    @extend_schema(responses=inline_serializer('ImpersonationSessionActive', {
        'active': drf_serializers.BooleanField(),
        'id': drf_serializers.IntegerField(required=False),
        'support_nom': drf_serializers.CharField(required=False),
        'motif': drf_serializers.CharField(required=False),
        'expire_le': drf_serializers.DateTimeField(required=False),
        'message': drf_serializers.CharField(required=False),
    }))
    def get(self, request):
        session = impersonation_service.session_depuis_requete(request)
        if session is None:
            return Response({'active': False})
        support = session.initiee_par
        nom = (getattr(support, 'get_full_name', lambda: '')() or '').strip() \
            or getattr(support, 'username', '') or 'Support'
        return Response({
            'active': True,
            'id': session.pk,
            'support_nom': nom,
            'motif': session.motif,
            'expire_le': session.expire_le,
            'message': f'Session support active — {nom} vous assiste',
        })
