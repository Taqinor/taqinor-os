"""NTP2P7 — Onboarding fournisseur : dossier + pièces légales.

Le dossier (``DossierOnboardingFournisseur``) et ses pièces
(``DocumentFournisseur``) sont exposés en CRUD scopé société ; le FICHIER lui
même transite par MinIO via ``apps.records.storage`` (aucun ``FileField``,
clé préfixée par la société) et n'est servi que par l'action ``telecharger``.

Le ``Fournisseur.statut`` n'est jamais touché ici : c'est le flag société
``AchatsParametres.onboarding_fournisseur_obligatoire`` qui décide si un
dossier non VALIDÉ bloque la création d'un bon de commande (garde posée dans
``views/bon_commande_fournisseur.py``).
"""
from django.utils import timezone
from drf_spectacular.utils import OpenApiResponse, extend_schema, extend_schema_field, extend_schema_view
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response

from authentication.permissions import LectureDuModule, IsResponsableOrAdmin
from core.permissions import REFUS_ECRIRE_RIB

from ..permissions import PeutSupprimerStock  # ADRG36 (règle ADRG44)
from apps.roles.permissions import DroitDeLaGrille  # ADRG36
from core.champs_stricts import IdInconnu404Mixin
from core.serializers import ChampsTexteBooleenStricts, CompanyScopedRelationsMixin
from ..openapi_helpers import BINARY, ID_OU_VIDE, OBJET, P, choix_ou_vide, corps
from core.viewsets import CompanyScopedModelViewSet

from .. import selectors
from ..models import DocumentFournisseur, DossierOnboardingFournisseur
from ..permissions import (
    PeutLireCoordonneesFournisseur, PeutValiderDossierFournisseur, PieceFournisseurMasqueeMixin,
    lit_la_piece_fournisseur)
from ..utils.params import (
    UniciteEn409Mixin, corps_objet, id_requete_ou_400, statut_requete_ou_400)
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE


class DocumentFournisseurSerializer(PieceFournisseurMasqueeMixin, IdInconnu404Mixin, CompanyScopedRelationsMixin,
                                    ChampsTexteBooleenStricts, serializers.ModelSerializer):
    type_document_display = serializers.CharField(
        source='get_type_document_display', read_only=True, default=None)
    est_valide = serializers.SerializerMethodField()

    class Meta:
        model = DocumentFournisseur
        fields = [
            'id', 'dossier', 'type_document', 'type_document_display',
            'filename', 'mime', 'taille', 'reference', 'date_emission',
            'date_expiration', 'note', 'est_valide', 'date_creation',
        ]
        # `file_key` n'est JAMAIS sérialisé : la clé de stockage reste
        # serveur, le fichier se récupère par l'action `telecharger`.
        read_only_fields = ['filename', 'mime', 'taille', 'date_creation']

    @extend_schema_field(serializers.BooleanField())
    def get_est_valide(self, obj):
        return obj.est_valide()


class DossierOnboardingFournisseurSerializer(UniciteEn409Mixin,
                                             CompanyScopedRelationsMixin,
                                             ChampsTexteBooleenStricts,
                                             serializers.ModelSerializer):
    fournisseur_nom = serializers.CharField(
        source='fournisseur.nom', read_only=True, default=None)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None)
    documents = DocumentFournisseurSerializer(many=True, read_only=True)
    progression = serializers.SerializerMethodField()

    class Meta:
        model = DossierOnboardingFournisseur
        fields = [
            'id', 'fournisseur', 'fournisseur_nom', 'statut', 'statut_display',
            'motif_rejet', 'valide_par', 'date_decision', 'note', 'documents',
            'progression', 'date_creation',
        ]
        # Le statut n'avance QUE par les actions (jamais écrit librement).
        read_only_fields = [
            'statut', 'motif_rejet', 'valide_par', 'date_decision',
            'date_creation',
        ]

    @extend_schema_field(serializers.JSONField())
    def get_progression(self, obj):
        return selectors.progression_onboarding(obj)


@extend_schema_view(list=extend_schema(parameters=[
    P('fournisseur', ID_OU_VIDE), P('statut', choix_ou_vide(DossierOnboardingFournisseur.Statut.values))]))
class DossierOnboardingFournisseurViewSet(CompanyScopedModelViewSet):
    """NTP2P7 — dossiers d'entrée en relation fournisseur.

    Lecture tout rôle, écriture responsable/admin. Société posée serveur ;
    le fournisseur est validé tenant. Filtres : ``?fournisseur=``, ``?statut=``.
    """
    queryset = DossierOnboardingFournisseur.objects.select_related(
        'fournisseur', 'valide_par').prefetch_related('documents').all()
    serializer_class = DossierOnboardingFournisseurSerializer

    parser_classes = [JSONParser]

    def get_permissions(self):
        # NTP2P36 — `valider-dossier` exige EN PLUS le code fin
        # `valider_dossier_fournisseur` (ce viewset a son propre
        # `get_permissions` branché sur `self.action` : un `permission_classes=`
        # posé sur le décorateur `@action` serait écrasé par ce branchement,
        # d'où la garde DEDANS plutôt que sur `@action`).
        if self.action == 'valider_dossier':
            return [IsResponsableOrAdmin(), PeutValiderDossierFournisseur()]
        if self.action in ('list', 'retrieve'):
            return [LectureDuModule()]
        if self.action == 'destroy':  # ADRG36 — suppression : règle stock (ADRG44)
            return [PeutSupprimerStock()]
        return [IsResponsableOrAdmin(), DroitDeLaGrille('stock_modifier')()]  # ADRG36

    def get_queryset(self):
        qs = super().get_queryset()
        fournisseur = id_requete_ou_400(self.request, 'fournisseur')
        if fournisseur is not None:
            qs = qs.filter(fournisseur_id=fournisseur)
        statut = statut_requete_ou_400(
            self.request, DossierOnboardingFournisseur.Statut.values)
        if statut:
            qs = qs.filter(statut=statut)
        return qs

    # ASTK7 — l'ancien ``_check_tenant`` manuscrit est remplacé par le borne
    # du champ ``fournisseur`` (CompanyScopedRelationsMixin) : un id d'une
    # autre société répond « objet inexistant » avant toute écriture.

    @extend_schema(request=corps('DossierValiderCorps', valider=serializers.BooleanField(),
                                 motif_rejet=serializers.CharField(required=False, allow_blank=True)),
                   responses=DossierOnboardingFournisseurSerializer,
                   # Un REJET (``valider: false``) exige un motif non blanc.
                   extensions={EXTENSION_CORPS_RESSERRE: {'oneOf': [
                       {'properties': {'valider': {'enum': [True]}}},
                       {'required': ['motif_rejet'], 'properties': {
                           'valider': {'enum': [False]},
                           'motif_rejet': {'type': 'string', 'pattern': r'\S'}}},
                   ]}})
    @action(detail=True, methods=['post'], url_path='valider-dossier')
    def valider_dossier(self, request, pk=None):
        """NTP2P7 — valide (ou rejette) le dossier.

        Corps : ``{"valider": true|false, "motif_rejet": "…"}``. Une
        validation exige que TOUTES les pièces requises soient présentes et
        non expirées (409 explicite sinon).

        ASTK190 (C-ASTK-043) — ``valider`` est OBLIGATOIRE et parsé
        strictement (``parse_bool_strict``, le helper de
        decider-candidature) : un corps vide répondait 200 « valide »
        (défaut ``True``) et la chaîne ``"false"`` VALIDAIT (``bool("false")``
        vaut ``True``). Un rejet exige un motif ; un dossier déjà décidé
        (validé ou rejeté) ne se re-décide pas (409)."""
        from .fournisseur import parse_bool_strict

        dossier = self.get_object()
        # api-fuzz : un corps JSON non objet (``[]``) levait AttributeError (500).
        donnees = corps_objet(request)
        valider = parse_bool_strict(donnees.get('valider'))
        if valider is None:
            return Response(
                {'valider': ['Paramètre requis (true/false).']},
                status=status.HTTP_400_BAD_REQUEST)
        motif_rejet = (donnees.get('motif_rejet') or '')
        motif_rejet = motif_rejet.strip() if isinstance(motif_rejet, str) \
            else ''
        if not valider and not motif_rejet:
            return Response(
                {'motif_rejet': ['Le motif du rejet est obligatoire.']},
                status=status.HTTP_400_BAD_REQUEST)
        decides = (DossierOnboardingFournisseur.Statut.VALIDE,
                   DossierOnboardingFournisseur.Statut.REJETE)
        if dossier.statut in decides:
            return Response(
                {'detail': 'Ce dossier est déjà décidé '
                           f'({dossier.get_statut_display().lower()}) : il '
                           'ne peut pas être re-décidé.'},
                status=status.HTTP_409_CONFLICT)
        if valider:
            detail = selectors.progression_onboarding(dossier)
            if not detail['complet']:
                # ENF11 (api-fuzz) — pièces enregistrées manquantes/expirées :
                # refus d'ÉTAT du dossier (corps conforme) : 409, pas 400.
                return Response(
                    {'detail': 'Dossier incomplet : pièces manquantes ou '
                               'expirées — '
                               f'{", ".join(detail["manquants"]) or "aucune"} '
                               f'({detail["progression_pct"]}%).',
                     'progression': detail},
                    status=status.HTTP_409_CONFLICT)
            dossier.statut = DossierOnboardingFournisseur.Statut.VALIDE
            dossier.motif_rejet = ''
        else:
            dossier.statut = DossierOnboardingFournisseur.Statut.REJETE
            dossier.motif_rejet = motif_rejet
        dossier.valide_par = request.user
        dossier.date_decision = timezone.now()
        dossier.save(update_fields=['statut', 'motif_rejet', 'valide_par',
                                    'date_decision', 'updated_at'])
        return Response(self.get_serializer(dossier).data)

    @extend_schema(responses=OBJET)
    @action(detail=True, methods=['get'])
    def progression(self, request, pk=None):
        """NTP2P29 — avancement du wizard (pièces reçues / requises)."""
        return Response(
            selectors.progression_onboarding(self.get_object()))


@extend_schema_view(list=extend_schema(parameters=[
    P('dossier', ID_OU_VIDE), P('type_document', choix_ou_vide(DocumentFournisseur.Type.values))]))
class DocumentFournisseurViewSet(CompanyScopedModelViewSet):
    """NTP2P7 — pièces légales d'un dossier d'onboarding.

    Le fichier se téléverse par ``POST .../{id}/televerser/`` (multipart) et se
    récupère par ``GET .../{id}/telecharger/`` — jamais par une URL publique.
    """
    queryset = DocumentFournisseur.objects.select_related('dossier').all()
    serializer_class = DocumentFournisseurSerializer
    # CI #997 fuzz — le schéma publie du JSON ; un corps formulaire lisait ``''``
    # comme null (date_expiration=) hors schéma. Seul `televerser` lit du multipart.
    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in ('list', 'retrieve', 'telecharger'):
            return [LectureDuModule()]
        if self.action == 'destroy':  # ADRG36 — suppression : règle stock (ADRG44)
            return [PeutSupprimerStock()]
        return [IsResponsableOrAdmin(), DroitDeLaGrille('stock_modifier')()]  # ADRG36

    def get_queryset(self):
        qs = super().get_queryset()
        dossier = id_requete_ou_400(self.request, 'dossier')
        if dossier is not None:
            qs = qs.filter(dossier_id=dossier)
        type_document = statut_requete_ou_400(
            self.request, DocumentFournisseur.Type.values, 'type_document')
        if type_document:
            qs = qs.filter(type_document=type_document)
        return qs

    def perform_create(self, serializer):
        # ASTK7 — ``dossier`` est borné société par le champ scopé (l'ancien
        # ``_check_tenant`` manuscrit couvrait le même id).
        serializer.save(company=self.request.user.company,
                        televerse_par=self.request.user)

    @extend_schema(request={'multipart/form-data': corps('DocumentFournisseurTeleverserCorps',
                                                         file=serializers.FileField())},
                   responses=DocumentFournisseurSerializer)
    @action(detail=True, methods=['post'], parser_classes=[MultiPartParser])
    def televerser(self, request, pk=None):
        """NTP2P7 — attache le fichier de la pièce (MinIO, clé par société).

        Le dossier passe automatiquement à ``documents_recus`` dès la première
        pièce reçue (jamais à ``valide`` — la validation reste un acte humain).
        """
        from apps.records.storage import store_attachment

        document = self.get_object()
        if not lit_la_piece_fournisseur(request.user, document):  # RIB certifié
            self.permission_denied(request, message=REFUS_ECRIRE_RIB)
        fichier = request.FILES.get('file') or request.FILES.get('fichier')
        if fichier is None:
            return Response({'detail': 'Aucun fichier fourni.'},
                            status=status.HTTP_400_BAD_REQUEST)
        infos, erreur = store_attachment(
            fichier, company=request.user.company)
        if erreur:
            # ENF11 (api-fuzz) — format lu dans les octets / taille : règles
            # que le schéma (« un fichier ») ne porte pas -> 409, pas 400.
            return Response({'detail': erreur},
                            status=status.HTTP_409_CONFLICT)
        document.file_key = infos['file_key']
        document.filename = infos['filename']
        document.mime = infos['mime']
        document.taille = infos['size']
        document.televerse_par = request.user
        document.save(update_fields=['file_key', 'filename', 'mime', 'taille',
                                     'televerse_par', 'updated_at'])
        dossier = document.dossier
        if dossier.statut == DossierOnboardingFournisseur.Statut.EN_ATTENTE:
            dossier.statut = (
                DossierOnboardingFournisseur.Statut.DOCUMENTS_RECUS)
            dossier.save(update_fields=['statut', 'updated_at'])
        return Response(self.get_serializer(document).data)

    @extend_schema(responses={(200, 'application/octet-stream'): BINARY,
                              409: OpenApiResponse(description='Aucun fichier attaché.')})
    @action(detail=True, methods=['get'])
    def telecharger(self, request, pk=None):
        """NTP2P7 — sert le fichier depuis MinIO (même origine, scopé société)."""
        from django.http import HttpResponse

        from apps.records.storage import fetch_attachment

        document = self.get_object()
        if not lit_la_piece_fournisseur(request.user, document):
            self.permission_denied(request, message=PeutLireCoordonneesFournisseur.message)
        if not document.file_key:
            return Response({'detail': 'Aucun fichier attaché.'},  # ENF11 : état du document
                            status=status.HTTP_409_CONFLICT)
        contenu = fetch_attachment(document.file_key)
        reponse = HttpResponse(
            contenu, content_type=document.mime or 'application/octet-stream')
        reponse['Content-Disposition'] = (
            f'attachment; filename="{document.filename or "document"}"')
        return reponse
