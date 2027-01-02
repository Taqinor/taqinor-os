"""Vues du module Portail client (``apps.portail``).

SOLMVP16 — le corps de ces ViewSets vivait encore, par ré-export transitoire
ODX12, dans le module compta (adossés à ``_ComptaBaseViewSet`` = ``TenantMixin``
+ ``ModelViewSet``, avec le scoping ``request.user.company`` et l'assignation
forcée de ``company`` en ``perform_create``) ; il est désormais relogé ICI,
sur une base locale équivalente (``_PortailBaseViewSet``). Les mécanismes
d'authentification portail (tokens/comptes clients) sont conservés À
L'IDENTIQUE — aucun élargissement d'accès.

NTPRT2 — ``ComptePortailClientViewSet`` ajoute l'action d'administration
``provisionner-acces`` (création du vrai compte utilisateur portail) par
rapport au CRUD de base.
"""

import logging

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_view, inline_serializer,
)
from rest_framework import filters, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import (
    MethodNotAllowed, PermissionDenied, ValidationError,
)
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response

from authentication.mixins import TenantMixin
from core.champs_stricts import MOTIF_NON_BLANC_SANS_NUL, non_blanc
from core.texte_libre import EcritureSansMentionMixin
from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier, IsAdminRole, IsResponsableOrAdmin,
)

from . import services
from .models import (
    AcceptationDevisPortail,
    ComptePortailClient,
    DemandeTicketPortail,
    DocumentClientPortail,
    JalonChantierPortail,
    PaiementFacturePortail,
)
from .serializers import (
    AcceptationDevisPortailSerializer,
    ComptePortailClientSerializer,
    DemandeTicketPortailSerializer,
    DocumentClientPortailSerializer,
    JalonChantierPortailSerializer,
    PaiementFacturePortailSerializer,
)

#: AUD141 — journal des RÉVÉLATIONS et rotations de jeton portail (qui, quand,
#: sur quel compte). Le jeton lui-même n'est JAMAIS journalisé.
# Route front vivante de l'espace client (frontend/src/router/index.jsx).
LIEN_ESPACE_CLIENT = '/portail/client'

logger = logging.getLogger('portail.acces')


class _PortailBaseViewSet(TenantMixin, viewsets.ModelViewSet):
    """Base : société scopée + accès Administrateur/Responsable uniquement.

    BUR-1 — ``IsResponsableOrAdmin`` laisse passer tout rôle qui écrit dans le module
    (Commercial, Technicien) ; le palier de l'écran est donc exigé ici aussi."""
    permission_classes = [IsAdminOrResponsableTier, IsResponsableOrAdmin]
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload par défaut


_OBJ = OpenApiTypes.OBJECT
_OUVRIR_ACCES = inline_serializer('PortailOuvrirAccesRequest', {
    'client': serializers.IntegerField(min_value=1, max_value=2**63 - 1)})
_TICKET_ID = inline_serializer('PortailTicketIdRequest', {
    'ticket_id': serializers.IntegerField(),
})
_TICKET_ID_OPT = inline_serializer('PortailTicketIdOptionnelRequest', {
    'ticket_id': serializers.IntegerField(required=False, allow_null=True),
})
_MOTIF_REFUS = inline_serializer('PortailRefusDemandeRequest', {
    'motif': serializers.RegexField(MOTIF_NON_BLANC_SANS_NUL),
})
_RAPPROCHER = inline_serializer('PortailRapprocherRequest', {
    'reference': serializers.CharField(required=False, allow_blank=True, allow_null=True),
})


class ComptePortailClientViewSet(_PortailBaseViewSet):
    """Comptes d'accès au portail self-service client (FG228) + provisionnement
    d'un VRAI compte utilisateur (NTPRT2). Le token est généré côté serveur ;
    le compte se lie au client par id (résolu via le service crm) et ne
    duplique aucune donnée métier (DC32)."""
    queryset = ComptePortailClient.objects.prefetch_related('client')
    serializer_class = ComptePortailClientSerializer
    permission_module = 'crm'  # AARG8 — écritures bornées au module (ASEC11)
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_creation']
    #: ADOC115 — DELETE → 405 : supprimer le compte emportait en CASCADE les
    #: invitations de l'équipe, et un ex-membre sans invitation devenait
    #: « admin » (``est_admin_portail_client``). On révoque, on ne supprime pas.
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    def get_queryset(self):
        return services.avec_identifiant(super().get_queryset())  # PT-06

    def perform_create(self, serializer):
        # DC32 — le client est lié PAR FK ; on vérifie qu'il est bien dans la
        # société de l'utilisateur (jamais un client d'un autre tenant).
        client = serializer.validated_data.get('client')
        company = self.request.user.company
        if client is not None and getattr(
                client, 'company_id', None) != getattr(company, 'id', None):
            raise ValidationError(
                {'client': 'Client inconnu pour cette société.'})
        if client is None:
            raise ValidationError(
                {'client': 'Le client est requis pour ouvrir un accès portail.'})
        # AUDV03 / FG228 (DRAFT165-29) — le provisionnement passe par le
        # SERVICE, pas par un `serializer.save()` nu.
        #
        # Avant : chaque POST créait un compte de plus (ou heurtait la
        # contrainte d'unicité). `services.provisionner_compte_portail` est
        # idempotent par (société, client) : il renvoie le compte existant. Le
        # token reste généré côté serveur, à l'intérieur du service.
        #
        # AUD148(c) — re-provisionner NE RÉACTIVE JAMAIS un compte révoqué
        # (`actif=False`) : le service le renvoie TEL QUEL. Rouvrir un accès
        # révoqué reste une action admin explicite
        # (`apps.portail.services.reactiver_acces_client`), jamais un effet de
        # bord d'un POST de provisionnement.
        serializer.instance = services.provisionner_compte_portail(
            company, client_id=client.id)

    def perform_update(self, serializer):
        """AUD138 — La bascule « Actif » RÉVOQUE (ou rouvre) vraiment l'accès.

        L'écran ERP PATCHe ``actif`` et annonce que la révocation « empêche la
        prochaine connexion ». Jusqu'ici ce drapeau n'était lu que par le
        chemin magic-link tokenisé : le compte utilisateur JWT (mécanisme
        PRIMAIRE depuis NTPRT2) continuait d'accéder à tout. Le PATCH est donc
        routé vers l'action serveur UNIQUE
        ``services.revoquer_acces_client`` / ``reactiver_acces_client``, qui
        ferme (ou rouvre) les DEUX portes dans la même transaction.
        """
        avant = bool(getattr(serializer.instance, 'actif', True))
        # ADRG97 — rouvrir un accès révoqué est une action ADMIN (comme la
        # création, le provisionnement et le lien) ; révoquer reste au palier.
        if (not avant and serializer.validated_data.get('actif')
                and not getattr(self.request.user, 'is_admin_role', False)):
            raise PermissionDenied(
                "Réactivation réservée à l'administrateur.")
        # ``super()`` = ``TenantMixin.perform_update`` : la société reste forcée
        # côté serveur (jamais lue du corps) — on ajoute un effet, on n'en
        # retire aucun.
        super().perform_update(serializer)
        compte = serializer.instance
        apres = bool(compte.actif)
        if apres == avant:
            return
        if apres:
            services.reactiver_acces_client(compte.company, compte.client_id)
        else:
            services.revoquer_acces_client(compte.company, compte.client_id)

    @extend_schema(request=None, responses=_OBJ)
    @action(
        detail=True,
        methods=['post'],
        url_path='provisionner-acces',
        permission_classes=[IsAdminRole],
    )
    def provisionner_acces(self, request, pk=None):
        """NTPRT2 — Ouvre au client un vrai compte utilisateur portail.

        RÉSERVÉ À L'ADMINISTRATEUR INTERNE (``IsAdminRole``), plus strict que
        la garde de classe ``IsResponsableOrAdmin`` : ouvrir un accès externe
        à des données client est une action d'administration, pas une action
        de Responsable. La garde par action est honorée nativement par DRF
        (ce ViewSet ne surcharge PAS ``get_permissions``) — un compte portail
        externe ne peut de toute façon pas l'atteindre (``is_admin_role`` est
        faux pour les rôles ``portail_*``).

        Le mot de passe temporaire n'est JAMAIS renvoyé ici : il part par
        email au client (cf. ``services.provisionner_compte_portail_client``).
        """
        return self._ouvrir(request, self.get_object().client_id)

    @extend_schema(request=_OUVRIR_ACCES, responses={200: _OBJ, 404: _OBJ, 409: _OBJ})
    @action(detail=False, methods=['post'], url_path='ouvrir-acces', permission_classes=[IsAdminRole])
    def ouvrir_acces(self, request):
        """N2 — ``{client}`` : la ligne ET l'accès, en UNE demande. Une page rechargée
        pendant l'attente laisse un accès entier ou rien ; refaite, la demande rend le même
        accès (``cree`` faux) sans second e-mail."""
        client_id = str(request.data.get('client') or '')
        if not (client_id.isascii() and client_id.isdigit()):
            raise ValidationError({'client': 'Choisissez un client.'})
        return self._ouvrir(request, int(client_id))

    def _ouvrir(self, request, client_id):
        try:
            user, cree, envoye = services.provisionner_compte_portail_client(
                request.user.company, client_id, avec_envoi=True,
                adresse=services.adresse_portail(request=request))
        except services.ProvisionnementSansEmail as exc:
            # ADOC123 — refus NOMMÉ : aucun compte créé, aucun e-mail.
            return Response({'detail': str(exc)}, status=409)  # ENF11 : la fiche s'oppose
        if user is None:
            return Response(
                {'detail': 'Client inconnu pour cette société.'}, status=404)
        return Response({
            'utilisateur_id': user.id,
            'compte_id': self.get_queryset().get(client_id=client_id).pk,
            'username': user.username,
            'email': user.email,
            'actif': user.is_active,
            'cree': cree,
            'email_envoye': envoye,
            'adresse': services.adresse_portail(request=request),  # PT-06
            'detail': services.phrase_du_provisionnement(cree, envoye),
        })

    @extend_schema(request=None, responses={200: _OBJ, 409: _OBJ})
    @action(
        detail=True,
        methods=['post'],
        url_path='renvoyer-identifiants',
        permission_classes=[IsAdminRole],
    )
    def renvoyer_identifiants(self, request, pk=None):
        """PT-06 — Renvoie un mot de passe temporaire NEUF par e-mail, sous la
        garde de ``provisionner-acces`` ; jamais rendu ici. E-mail non parti :
        ``email_envoye`` faux et rien n'a changé pour le client."""
        compte = self.get_object()
        try:
            user, envoye = services.renvoyer_identifiants_portail_client(
                request.user.company, compte.client_id,
                adresse=services.adresse_portail(request=request))
        except services.RenvoiImpossible as exc:
            return Response({'detail': str(exc)}, status=409)
        return Response({
            'username': user.username, 'email': user.email, 'email_envoye': envoye,
            'detail': (f'Nouveaux identifiants envoyés à {user.email}.' if envoye else
                       "L'e-mail n'est pas parti : rien n'a changé pour ce client."),
        })

    # ── AUD141 — le jeton d'accès quitte le payload de liste ────────────────
    #
    # ``token_acces`` authentifie À LUI SEUL le relevé de compte, son PDF, la
    # contestation de facture et les vues publiques contrats. Il était affiché
    # en clair dans une colonne de l'écran ERP et publié dans son export CSV :
    # un export envoyé par email ou déposé sur un partage donnait un accès
    # permanent aux relevés financiers de tous les clients de la société.
    # ``ComptePortailClientSerializer`` ne rend donc plus qu'un aperçu
    # (4 derniers caractères) ; le lien complet ne s'obtient que par ces deux
    # actions, réservées à l'ADMINISTRATEUR et journalisées.

    @extend_schema(request=None, responses=_OBJ)
    @action(
        detail=True,
        methods=['post'],
        url_path='lien-acces',
        permission_classes=[IsAdminRole],
    )
    def lien_acces(self, request, pk=None):
        """AUD141 — Révèle le lien d'accès tokenisé, UNE demande à la fois.

        POST (jamais GET) : une révélation est un ACTE, pas une lecture — elle
        ne doit ni s'appeler en préchargement, ni finir dans un historique de
        navigateur ou un log d'accès HTTP. Réservée à l'administrateur, et
        journalisée (qui, quand, quel compte — jamais le jeton lui-même).
        """
        from apps.ventes.services import public_url
        compte = self.get_object()
        logger.info(
            'AUD141 lien-acces revele — compte=%s client=%s societe=%s par=%s',
            compte.id, compte.client_id, compte.company_id, request.user.id)
        return Response({
            'token_acces': compte.token_acces,
            # ERR-QAH-PORTAIL-LIEN-ACCES-404 — `/portail-contrats/<jeton>`
            # (module contrats parqué) renvoyait 404 : le lien pointe vers
            # l'espace client VIVANT (`/portail/client`, route du routeur).
            'lien': public_url(LIEN_ESPACE_CLIENT, request),  # AMSG69
            'detail': ("Lien d'accès révélé — cette demande est journalisée."),
        })

    @extend_schema(request=None, responses=_OBJ)
    @action(
        detail=True,
        methods=['post'],
        url_path='regenerer-jeton',
        permission_classes=[IsAdminRole],
    )
    def regenerer_jeton(self, request, pk=None):
        """AUD141 — Fait tourner le jeton : l'ancien lien cesse de fonctionner.

        Le geste de reprise quand un export ou un email a fui. Renvoie
        l'aperçu du NOUVEAU jeton, jamais le jeton entier — le lien complet se
        redemande explicitement par ``lien-acces``.
        """
        import secrets

        compte = self.get_object()
        compte.token_acces = secrets.token_urlsafe(32)
        compte.save(update_fields=['token_acces'])
        logger.info(
            'AUD141 jeton regenere — compte=%s client=%s societe=%s par=%s',
            compte.id, compte.client_id, compte.company_id, request.user.id)
        return Response({
            'token_apercu': self.get_serializer(compte).data.get(
                'token_apercu'),
            'detail': ("Jeton régénéré — l'ancien lien ne fonctionne plus."),
        })


class AcceptationDevisPortailViewSet(_PortailBaseViewSet):
    """Acceptations / e-signatures de devis depuis le portail (FG229).

    AUD140 — LECTURE SEULE côté ERP. Cette ligne EST la preuve d'acceptation
    électronique (signataire, IP, horodatage — loi 53-05) : son propre modèle
    justifie le ``PROTECT`` sur ``devis`` par cet argument. La création reste
    le chemin PORTAIL authentifié
    (``apps.portail.views_client.MesDevisPortailViewSet.accepter``, qui signe
    au nom du CLIENT connecté).
    """
    queryset = AcceptationDevisPortail.objects.prefetch_related('devis__client')
    serializer_class = AcceptationDevisPortailSerializer
    permission_module = 'ventes'  # AARG8
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_creation', 'signe_le']
    #: AUD140 — POST/PUT/PATCH/DELETE répondent 405 (aucune action d'écriture
    #: ne subsiste sur cette ressource : on peut fermer le verbe entier).
    http_method_names = ['get', 'head', 'options']


@extend_schema_view(list=extend_schema(parameters=[OpenApiParameter(
    'statut', OpenApiTypes.STR, OpenApiParameter.QUERY, required=False,
    # api-fuzz full 24/10 — ``''`` (aucun filtre, AUD146) est publié : il
    # était accepté hors énumération.
    enum=[''] + list(PaiementFacturePortail.Statut.values),
    description='Ne garder que les paiements de ce statut (vide = tous).')]))
class PaiementFacturePortailViewSet(_PortailBaseViewSet):
    """Intentions de paiement en ligne d'une facture depuis le portail (FG230).

    AUD140 — LECTURE SEULE côté ERP, à l'exception de ``rapprocher`` (le SEUL
    workflow serveur : il confirme la réception d'un virement). La création
    reste le chemin PORTAIL authentifié
    (``apps.portail.views_client.MesFacturesPortailViewSet.payer``), qui appelle
    ``services.initier_paiement_facture``.
    """
    queryset = PaiementFacturePortail.objects.prefetch_related('facture__client')
    serializer_class = PaiementFacturePortailSerializer
    permission_module = 'ventes'  # AARG8
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_creation', 'paye_le']
    # ENF6 — lecture + action « rapprocher » : ni PUT/PATCH/DELETE ; le POST
    # de collection répond 405 (exclu du schéma).
    http_method_names = ['get', 'post', 'head', 'options']

    @property
    def allowed_methods(self):
        # CI #997 fuzz (« Invalid Allow header ») : sur la liste, POST (= ``create``,
        # 405, exclu du schéma) n'est pas annoncé ; il reste servi pour
        # l'action de détail ``rapprocher``.
        methodes = super().allowed_methods
        if (self.action_map or {}).get('post') == 'create':
            return [m for m in methodes if m != 'POST']
        return methodes

    def get_queryset(self):
        """AUD146 — Honore `?statut=` : la file « À rapprocher » était fausse.

        Une valeur inconnue est REFUSÉE (400) plutôt qu'ignorée : rendre la
        liste entière sur un filtre incompris est exactement le défaut.
        """
        qs = super().get_queryset()
        # api-fuzz full 24/10 — le schéma publie UNE valeur de l'énumération,
        # vide comprise (= aucun filtre, AUD146) : répétée ou entourée de
        # blancs (lue « nettoyée » en silence) = 400, comme une inconnue.
        valeurs = self.request.query_params.getlist('statut')
        if not valeurs or valeurs == ['']:
            return qs
        statut = valeurs[0]
        if (len(valeurs) > 1
                or statut not in PaiementFacturePortail.Statut.values):
            raise ValidationError({'statut': 'Statut de paiement inconnu.'})
        return qs.filter(statut=statut)

    def _refus_lecture_seule(self, request):
        raise MethodNotAllowed(
            request.method,
            detail=("Une intention de paiement portail ne se crée, ne se "
                    "modifie et ne se supprime pas depuis l'ERP : elle est "
                    "posée par le client depuis son portail. Seule l'action "
                    "« rapprocher » est disponible."))

    @extend_schema(exclude=True)
    def create(self, request, *args, **kwargs):
        self._refus_lecture_seule(request)

    def update(self, request, *args, **kwargs):
        self._refus_lecture_seule(request)

    def partial_update(self, request, *args, **kwargs):
        self._refus_lecture_seule(request)

    def destroy(self, request, *args, **kwargs):
        self._refus_lecture_seule(request)

    @extend_schema(request=_RAPPROCHER, responses=PaiementFacturePortailSerializer)
    # AARG8 (D-ASEC-VER-1) — crée un Paiement : exige en plus `encaisser`.
    @action(detail=True, methods=['post'], permission_classes=[
        IsAdminOrResponsableTier, IsResponsableOrAdmin, HasPermissionOrLegacy('encaisser')])
    def rapprocher(self, request, pk=None):
        from apps.ventes.services import AcompteAvantDelaiLegal

        paiement = self.get_object()
        reference = request.data.get('reference') or None
        try:
            paiement = services.rapprocher_paiement_facture(
                paiement, reference=reference, user=request.user)
        except AcompteAvantDelaiLegal as exc:
            # ADOC143 — refus loi 31-08 NOMMÉ (le message dit la date) : le
            # paiement reste INITIÉ, re-rapprochable après le délai.
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        except ValueError as exc:
            # ADOC197 — FactureNonEncaissable (AFAC9 : ValueError portant
            # `motif`, jamais importée ici — contrat vente-lue-par-la-facade) :
            # 400 nommé, paiement resté INITIÉ ; toute autre erreur remonte.
            if not hasattr(exc, 'motif'):
                raise
            return Response({'detail': exc.motif},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(paiement).data)


class DocumentClientPortailViewSet(_PortailBaseViewSet):
    """Documents (factures ONEE…) téléversés par le client depuis le portail
    (FG231). La société est posée côté serveur ; ``marquer_traite`` signale
    qu'un document a été intégré à l'étude."""
    queryset = DocumentClientPortail.objects.prefetch_related('client', 'lead')
    serializer_class = DocumentClientPortailSerializer
    permission_module = 'crm'  # AARG8
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_depot']
    # CI #997 fuzz (2) : un document se DÉPOSE avec son fichier — formulaire
    # seul. En JSON le champ ``fichier`` (publié ``uri``) ne peut pas porter de
    # fichier : tout corps « conforme » y était refusé 400. ``marquer_traite``
    # (sans corps) garde le JSON, seul appel de l'écran.
    parser_classes = [MultiPartParser]

    @extend_schema(request=None, responses=DocumentClientPortailSerializer)
    @action(detail=True, methods=['post'], parser_classes=[JSONParser])
    def marquer_traite(self, request, pk=None):
        doc = self.get_object()
        if not doc.traite:
            doc.traite = True
            doc.save(update_fields=['traite'])
        return Response(self.get_serializer(doc).data)


class JalonChantierPortailViewSet(_PortailBaseViewSet):
    """Jalons d'avancement de chantier exposés au client (FG232). La société est
    posée côté serveur ; ``marquer_atteint`` avance un jalon (côté interne). Le
    client lit la timeline en lecture-seule côté portail.

    ADOC129 (D-ADOC-3) — la timeline client a UNE source : les jalons
    synchronisés du chantier (``services.upsert_jalon_chantier``, CHT11). Plus
    aucune création manuelle (POST → 405 : une saisie manuelle doublait la
    phase synchronisée) ; la correction (PATCH libellé/date/atteint,
    ``marquer_non_atteint``) est tracée ancien→nouveau au Journal (modèle
    suivi par ``apps.audit``) ; la suppression est réservée aux jalons HÉRITÉS
    sans clé de phase (409 pour un jalon issu du chantier).
    """
    queryset = JalonChantierPortail.objects.prefetch_related('chantier__client')
    serializer_class = JalonChantierPortailSerializer
    permission_module = 'installations'  # AARG8
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['ordre', 'date_jalon', 'chantier_id']
    http_method_names = ['get', 'patch', 'delete', 'post', 'head', 'options']

    @property
    def allowed_methods(self):
        # ENF11 (api-fuzz « Invalid Allow header ») — sur la route de liste,
        # POST (= `create`, 405 ADOC129, exclu du schéma) n'est pas annoncé
        # dans `Allow` ; `post` reste servi pour les actions marquer_atteint /
        # marquer_non_atteint (routes de détail).
        methodes = super().allowed_methods
        if (self.action_map or {}).get('post') == 'create':
            return [m for m in methodes if m != 'POST']
        return methodes

    @extend_schema(exclude=True)
    def create(self, request, *args, **kwargs):
        raise MethodNotAllowed(
            request.method,
            detail=("Les jalons portail viennent du chantier (synchronisés) : "
                    "ils ne se créent pas à la main. Corrigez le jalon "
                    "existant."))

    def destroy(self, request, *args, **kwargs):
        jalon = self.get_object()
        if jalon.cle_phase:
            return Response(
                {'detail': 'jalon issu du chantier : corrigez-le'},
                status=status.HTTP_409_CONFLICT)
        return super().destroy(request, *args, **kwargs)

    # Garde explicite PAR action (même garde que la classe) : une @action
    # neuve ne doit pas monter la dette du scanner YRBAC4.
    @extend_schema(request=None, responses=JalonChantierPortailSerializer)
    @action(detail=True, methods=['post'],
            permission_classes=[IsAdminOrResponsableTier, IsResponsableOrAdmin])
    def marquer_non_atteint(self, request, pk=None):
        """ADOC129 — correction tracée d'un jalon marqué atteint à tort."""
        jalon = self.get_object()
        if jalon.atteint:
            jalon.atteint = False
            jalon.save(update_fields=['atteint'])
        return Response(self.get_serializer(jalon).data)

    @extend_schema(request=None, responses=JalonChantierPortailSerializer)
    @action(detail=True, methods=['post'])
    def marquer_atteint(self, request, pk=None):
        """Atteint, sans date inventée : le jour du clic n'est pas celui du
        chantier. Vide, l'écran dit « à renseigner » (« Corriger » la saisit)."""
        jalon = self.get_object()
        if not jalon.atteint:
            jalon.atteint = True
            jalon.save(update_fields=['atteint'])
        return Response(self.get_serializer(jalon).data)


class DemandeTicketPortailViewSet(EcritureSansMentionMixin, _PortailBaseViewSet):
    """Demandes de ticket SAV ouvertes par le client depuis le portail (FG233).
    La société est posée côté serveur ; ``prendre_en_charge`` avance la demande
    et référence le ticket SAV créé (par id — le vrai ticket vit dans l'app sav,
    créé via son service, jamais importée ici)."""
    queryset = DemandeTicketPortail.objects.prefetch_related('client', 'chantier__client', 'ticket')
    serializer_class = DemandeTicketPortailSerializer
    permission_module = 'sav'  # AARG8
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_creation']

    #: ADOC118 — refus UNIQUE (octet-identique) pour tout ticket qui n'est pas
    #: un ticket de CE client dans CETTE société : un id d'une autre société
    #: ne doit pas se distinguer d'un id inexistant (aucune énumération).
    TICKET_INCONNU = 'Ticket inconnu pour ce client.'

    def _resoudre_ticket(self, demande, brut):
        """ADOC118 — résolution commune à ``prendre_en_charge`` et
        ``lier-ticket`` : le ticket doit exister dans la société de la demande
        (``apps.sav.selectors.ticket_scoped``, lecture cross-app) ET appartenir
        au même client. Renvoie le ticket, ou ``None`` (→ 404 identique)."""
        from apps.sav.selectors import ticket_scoped

        try:
            ticket_id = int(str(brut).strip())
        except (TypeError, ValueError):
            return None
        if ticket_id <= 0 or not demande.client_id:
            return None
        ticket = ticket_scoped(demande.company, ticket_id)
        if ticket is None or ticket.client_id != demande.client_id:
            return None
        return ticket

    def _refus_ticket(self):
        # ENF11 (api-fuzz « rejected schema-compliant request ») — un entier
        # conforme au schéma qui ne désigne aucun ticket de ce client est un
        # id INCONNU : 404, corps identique pour tous les cas (jamais 400).
        return Response({'detail': self.TICKET_INCONNU},
                        status=status.HTTP_404_NOT_FOUND)

    @extend_schema(request=_TICKET_ID_OPT, responses=DemandeTicketPortailSerializer)
    @action(detail=True, methods=['post'])
    def prendre_en_charge(self, request, pk=None):
        demande = self.get_object()
        brut = request.data.get('ticket_id')
        ticket = None
        if brut not in (None, ''):
            ticket = self._resoudre_ticket(demande, brut)
            if ticket is None:
                return self._refus_ticket()
        if demande.statut == DemandeTicketPortail.Statut.SOUMISE:
            demande.statut = DemandeTicketPortail.Statut.PRISE_EN_CHARGE
            if ticket is not None:
                demande.ticket_id = ticket.id
            demande.save(update_fields=['statut', 'ticket_id'])
        return Response(self.get_serializer(demande).data)

    @extend_schema(request=_TICKET_ID, responses=DemandeTicketPortailSerializer)
    @action(detail=True, methods=['post'], url_path='lier-ticket',
            permission_classes=[IsAdminOrResponsableTier, IsResponsableOrAdmin])
    def lier_ticket(self, request, pk=None):
        """ADOC118 — corrige le ticket SAV lié tant que la demande n'est ni
        résolue ni refusée (409 sinon) ; même borne que la prise en charge."""
        demande = self.get_object()
        if demande.statut in (DemandeTicketPortail.Statut.RESOLUE,
                              DemandeTicketPortail.Statut.REFUSEE):
            return Response(
                {'detail': "Demande close : le ticket lié n'est plus modifiable."},
                status=status.HTTP_409_CONFLICT)
        ticket = self._resoudre_ticket(demande, request.data.get('ticket_id'))
        if ticket is None:
            return self._refus_ticket()
        demande.ticket_id = ticket.id
        demande.save(update_fields=['ticket_id'])
        return Response(self.get_serializer(demande).data)

    @extend_schema(request=_MOTIF_REFUS, responses=DemandeTicketPortailSerializer)
    @action(detail=True, methods=['post'], permission_classes=[IsAdminOrResponsableTier, IsResponsableOrAdmin])
    def refuser(self, request, pk=None):
        """ASOC98 — refus motivé (le client lit « Refusée » et le motif) ;
        même borne 409 que ``lier-ticket`` sur une demande close."""
        demande = self.get_object()
        if demande.statut in (DemandeTicketPortail.Statut.RESOLUE,
                              DemandeTicketPortail.Statut.REFUSEE):
            return Response({'detail': 'Demande close : refus impossible.'},
                            status=status.HTTP_409_CONFLICT)
        motif = request.data.get('motif')
        if not isinstance(motif, str) or '\x00' in motif or not non_blanc(motif):
            raise ValidationError({'motif': 'Motif obligatoire.'})
        demande.statut = DemandeTicketPortail.Statut.REFUSEE
        demande.motif_refus = motif.strip()
        demande.save(update_fields=['statut', 'motif_refus'])
        return Response(self.get_serializer(demande).data)
