from django.urls import path, include
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, inline_serializer,
)
from rest_framework import serializers as drf_serializers
from rest_framework.routers import DefaultRouter
from rest_framework.decorators import api_view, permission_classes

from authentication.permissions import IsResponsableOrAdmin, LectureDuModule
from apps.roles.permissions import DroitDeLaGrille  # ASEC50 / D-ASEC-50

from .views import (
    EquipementViewSet, TicketViewSet,
    SavSlaSettingsViewSet, MaintenanceChecklistTemplateViewSet,
    WarrantyClaimViewSet, KbArticleViewSet, AlarmeOnduleurViewSet,
    CauseDefaillanceViewSet, RemedeDefaillanceViewSet, ReponseTypeViewSet,
    CompatibilitePieceViewSet, CategorieTicketViewSet,
    EquipeMaintenanceViewSet, CategorieEquipementViewSet,
    WorksheetMaintenanceModeleViewSet, ProblemeViewSet,
    sav_parts_forecast, sav_pareto_pannes, sav_fiabilite_insight,
    sav_resume_par_equipe, sav_file_action, sav_file_attente,
    sav_fcr_insight, sav_performance_agent_insight,
)
from .public_views import portail_creer_ticket, whatsapp_inbound_webhook
from . import dossier_fabricant, jours_travailles, resolution_alarme
from .views_assistant import (
    parc_client, ticket_fiche, ticket_resoudre, ticket_transition,
    tickets_a_traiter,
)
from .views_couverture import (
    couverture_de_l_equipement, couverture_du_ticket,
    decider_couverture_de_l_equipement, decider_couverture_du_ticket,
    deux_garanties_de_l_equipement, saisir_la_garantie_fabricant,
)
from .maintenance import ContratMaintenanceViewSet
from .garde_appareil import (
    etat_garde, prendre_appareil, recu_garde, rendre_appareil)
from .reglage_distance import regler_a_distance, regles_a_distance
from .messages_client import message_client, message_client_envoye
from .query_params import DATE_OU_VIDE, EXPORT_XLSX, LIMITE, ou_vide

router = DefaultRouter()
router.register(r'equipements', EquipementViewSet)
router.register(r'tickets', TicketViewSet)
router.register(r'contrats-maintenance', ContratMaintenanceViewSet)
router.register(r'sla-settings', SavSlaSettingsViewSet)
router.register(r'checklist-templates', MaintenanceChecklistTemplateViewSet)
router.register(r'warranty-claims', WarrantyClaimViewSet)
router.register(r'kb-articles', KbArticleViewSet)
router.register(r'alarmes-onduleur', AlarmeOnduleurViewSet)
router.register(r'causes-defaillance', CauseDefaillanceViewSet)
router.register(r'remedes-defaillance', RemedeDefaillanceViewSet)
router.register(r'reponses-type', ReponseTypeViewSet)
router.register(r'compatibilites-piece', CompatibilitePieceViewSet)
router.register(r'categories-ticket', CategorieTicketViewSet)
router.register(r'equipes-maintenance', EquipeMaintenanceViewSet)
router.register(r'categories-equipement', CategorieEquipementViewSet)
router.register(r'worksheet-modeles', WorksheetMaintenanceModeleViewSet)
# NTSRV16 — Gestion Problème (problème ↔ incidents).
router.register(r'problemes', ProblemeViewSet)


@extend_schema(
    parameters=[OpenApiParameter(
        'months', ou_vide({'type': 'integer', 'minimum': 1, 'maximum': 1200}),
        required=False, description='Fenêtre en mois (défaut 12).')],
    responses=inline_serializer('SavPartsForecastLigne', {
        'produit': drf_serializers.IntegerField(),
        'nom': drf_serializers.CharField(),
        'marque': drf_serializers.CharField(allow_blank=True),
        'sku': drf_serializers.CharField(allow_blank=True),
        'total_consomme': drf_serializers.FloatField(),
        'mois_fenetre': drf_serializers.IntegerField(),
        'consommation_mensuelle_moy': drf_serializers.FloatField(),
        'qte_suggere_reappro': drf_serializers.FloatField(),
    }, many=True))
@api_view(['GET'])
@permission_classes([LectureDuModule])  # ADRG72
def parts_forecast_view(request):
    """FG89 — Prévision de pièces SAV (interne, pas de prix achat)."""
    return sav_parts_forecast(request)


@extend_schema(
    parameters=[
        OpenApiParameter('group_by', {
            'type': 'string', 'enum': ['produit', 'fournisseur', '']},
            required=False),
        OpenApiParameter('date_debut', DATE_OU_VIDE, required=False),
        OpenApiParameter('date_fin', DATE_OU_VIDE, required=False),
    ],
    responses=inline_serializer('SavParetoPannes', {
        'group_by': drf_serializers.CharField(),
        'results': drf_serializers.ListField(
            child=drf_serializers.DictField()),
    }))
@api_view(['GET'])
@permission_classes([LectureDuModule])  # ADRG72
def pareto_pannes_view(request):
    """XSAV14 — Pareto des pannes par modèle de produit / fournisseur."""
    return sav_pareto_pannes(request)


@extend_schema(
    parameters=[OpenApiParameter('limit', LIMITE, required=False)],
    responses=inline_serializer('SavFiabiliteParc', {
        'results': drf_serializers.ListField(
            child=drf_serializers.DictField()),
        'couts_inclus': drf_serializers.BooleanField(),
    }))
@api_view(['GET'])
@permission_classes([LectureDuModule])  # ADRG72
def fiabilite_insight_view(request):
    """XSAV15 — MTBF/MTTR/coût cumulé, vue d'ensemble du parc."""
    return sav_fiabilite_insight(request)


@extend_schema(responses=inline_serializer('SavResumeParEquipe', {
    'results': drf_serializers.ListField(child=drf_serializers.DictField()),
}))
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin])
def resume_par_equipe_view(request):
    """ZMFG4 — Tableau de bord SAV groupé par équipe. Responsable/admin."""
    return sav_resume_par_equipe(request)


@extend_schema(responses=inline_serializer('SavFileAction', {}))
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin])
def file_action_view(request):
    """ZSAV6 — File d'action suivante par ticket. Responsable/admin."""
    return sav_file_action(request)


@extend_schema(parameters=[
    OpenApiParameter('date_debut', DATE_OU_VIDE, required=False),
    OpenApiParameter('date_fin', DATE_OU_VIDE, required=False),
    OpenApiParameter('export', EXPORT_XLSX, required=False,
                     description="'xlsx' : export tableur de la liste."),
], responses={
    (200, 'application/json'): inline_serializer('SavFcrInsight', {
        'date_debut': drf_serializers.DateField(allow_null=True),
        'date_fin': drf_serializers.DateField(allow_null=True),
        'nb_tickets_periode': drf_serializers.IntegerField(),
        'nb_clotures': drf_serializers.IntegerField(),
        'nb_non_clotures_exclus': drf_serializers.IntegerField(),
        'nb_fcr': drf_serializers.IntegerField(),
        'taux_fcr': drf_serializers.FloatField(allow_null=True),
        'echanges_max': drf_serializers.IntegerField(),
        'exclusions': inline_serializer('SavFcrExclusions', {
            'reouverture': drf_serializers.IntegerField(),
            'echanges_multiples': drf_serializers.IntegerField(),
        }),
        'tickets': inline_serializer('SavFcrTicket', {
            'ticket_id': drf_serializers.IntegerField(),
            'reference': drf_serializers.CharField(),
            'fcr': drf_serializers.BooleanField(),
            'motif': drf_serializers.CharField(),
            'reopen_count': drf_serializers.IntegerField(),
            'nb_echanges_client': drf_serializers.IntegerField(),
        }, many=True),
        }),
    (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin,
                     DroitDeLaGrille('sav_export', export=('xlsx',))])
def fcr_insight_view(request):
    """NTSRV24 — Taux de résolution au premier contact. Responsable/admin.

    Servi sous `sav/insights/` (comme `sav-pannes`, `sav-fiabilite`,
    `sav-resume-equipe`, `sav-parts-forecast` déjà en place) et non sous
    `reporting/insights/` : `apps/reporting` appartient à une autre lane, et
    la famille `sav/insights/*` existe déjà ici — un seul registre, jamais
    deux endroits où chercher un insight SAV."""
    return sav_fcr_insight(request)


@extend_schema(parameters=[
    OpenApiParameter('date_debut', DATE_OU_VIDE, required=False),
    OpenApiParameter('date_fin', DATE_OU_VIDE, required=False),
    OpenApiParameter('export', EXPORT_XLSX, required=False,
                     description="'xlsx' : export tableur de la liste."),
], responses={
    (200, 'application/json'): inline_serializer('SavPerformanceAgentInsight', {
        'date_debut': drf_serializers.DateField(allow_null=True),
        'date_fin': drf_serializers.DateField(allow_null=True),
        'nb_tickets_traites': drf_serializers.IntegerField(),
        'agents': inline_serializer('SavPerformanceAgentLigne', {
            'agent_id': drf_serializers.IntegerField(allow_null=True),
            'agent_nom': drf_serializers.CharField(),
            'nb_tickets_traites': drf_serializers.IntegerField(),
            'delai_resolution_moyen_jours': drf_serializers.FloatField(
                allow_null=True),
            'csat_moyen': drf_serializers.FloatField(allow_null=True),
            'nb_csat': drf_serializers.IntegerField(),
            'nb_tickets_avec_sla': drf_serializers.IntegerField(),
            'taux_respect_sla': drf_serializers.FloatField(allow_null=True),
        }, many=True),
        }),
    (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin,
                     DroitDeLaGrille('sav_export', export=('xlsx',))])
def performance_agent_view(request):
    """NTSRV27 — Charge et performance par agent. Responsable/admin
    UNIQUEMENT : ces chiffres ne sont jamais un classement public/gamifié
    (même palier d'accès que le journal d'activité). Servi sous
    `sav/insights/` pour la même raison que `sav-fcr` ci-dessus."""
    return sav_performance_agent_insight(request)


@extend_schema(responses=inline_serializer('SavFileAttenteReponse', {
    'results': inline_serializer('SavFileAttenteEquipe', {
        'equipe_id': drf_serializers.IntegerField(),
        'equipe_nom': drf_serializers.CharField(),
        'capacite': drf_serializers.IntegerField(allow_null=True),
        'charge': drf_serializers.IntegerField(),
        'file_attente': drf_serializers.JSONField(),
        'debordement': drf_serializers.JSONField(),
    }, many=True),
}))
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin])
def file_attente_view(request):
    """NTSRV8 — File d'attente par équipe + proposition de débordement.
    LECTURE PURE (aucune réaffectation). Responsable/admin."""
    return sav_file_attente(request)


urlpatterns = [
    # ZSAV6 — DOIT précéder `include(router.urls)` : sinon le routeur
    # capturerait `file-action` comme un `pk` de détail sur `tickets/<pk>/`.
    path('tickets/file-action/', file_action_view,
         name='sav-file-action'),
    # NTSRV2 — Formulaire portail client → ticket (PUBLIC, résolu par le jeton
    # du compte portail ; AllowAny + throttle déclarés sur la vue elle-même).
    path('portail/tickets/', portail_creer_ticket,
         name='sav-portail-creer-ticket'),
    # NTSRV3 — Webhook WhatsApp entrant (canal SAV). GATED : 404 tant que
    # WHATSAPP_BUSINESS_API_KEY n'est pas configurée.
    path('webhooks/whatsapp-inbound/', whatsapp_inbound_webhook,
         name='sav-whatsapp-inbound'),
    # NTSRV8 — File d'attente par équipe (+ proposition de débordement).
    path('file-attente/', file_attente_view, name='sav-file-attente'),
    # headless: lecture servie à l'assistant (relais FastAPI), aucun écran ERP
    path('assistant/parc/', parc_client, name='sav-assistant-parc'),
    # headless: lecture servie à l'assistant (relais FastAPI), aucun écran ERP
    path('assistant/tickets/', tickets_a_traiter, name='sav-assistant-tickets'),
    # headless: lecture servie à l'assistant (relais FastAPI), aucun écran ERP
    path('assistant/tickets/<int:pk>/fiche/', ticket_fiche,
         name='sav-assistant-ticket-fiche'),
    # headless: geste servi à l'assistant (relais FastAPI), aucun écran ERP
    path('assistant/tickets/<int:pk>/transition/', ticket_transition,
         name='sav-assistant-ticket-transition'),
    # headless: geste servi à l'assistant (relais FastAPI), aucun écran ERP
    path('assistant/tickets/<int:pk>/resoudre/', ticket_resoudre,
         name='sav-assistant-ticket-resoudre'),
    # D3 — « Garantie : qui paie ? ».
    path('tickets/<int:pk>/couverture/', couverture_du_ticket,
         name='sav-ticket-couverture'),
    path('equipements/<int:pk>/couverture/', couverture_de_l_equipement,
         name='sav-equipement-couverture'),
    path('tickets/<int:pk>/couverture/decider/', decider_couverture_du_ticket,
         name='sav-ticket-couverture-decider'),
    path('equipements/<int:pk>/couverture/decider/',
         decider_couverture_de_l_equipement,
         name='sav-equipement-couverture-decider'),
    # D17 — garantie envers le client et garantie du fabricant.
    path('equipements/<int:pk>/deux-garanties/',
         deux_garanties_de_l_equipement,
         name='sav-equipement-deux-garanties'),
    path('equipements/<int:pk>/garantie-fabricant/',
         saisir_la_garantie_fabricant,
         name='sav-equipement-garantie-fabricant'),
    path('tickets/<int:pk>/garde-appareil/', etat_garde,
         name='sav-garde-appareil'),
    path('tickets/<int:pk>/garde-appareil/prendre/', prendre_appareil,
         name='sav-garde-prendre'),
    path('tickets/<int:pk>/garde-appareil/rendre/', rendre_appareil,
         name='sav-garde-rendre'),
    path('tickets/<int:pk>/garde-appareil/<int:numero>/recu/<str:sens>/',
         recu_garde, name='sav-garde-recu'),
    path('tickets/regles-a-distance/', regles_a_distance,
         name='sav-regles-a-distance'),
    path('tickets/<int:pk>/regler-a-distance/', regler_a_distance,
         name='sav-regler-a-distance'),
    # D1 / D18 — brouillons de messages au client et leur trace.
    path('tickets/<int:pk>/message-client/', message_client,
         name='sav-message-client'),
    path('tickets/<int:pk>/message-client/envoye/', message_client_envoye,
         name='sav-message-client-envoye'),
    # XS-F10 / D4 — retour au fabricant et délais par marque.
    path('alarmes-onduleur/<int:pk>/resoudre/', resolution_alarme.resoudre_alarme),
    path('tickets/<int:pk>/alarmes-ouvertes/', resolution_alarme.alarmes_ouvertes),
    path('jour-travaille/', jours_travailles.jour_travaille),
    path('dossiers-fabricant/', dossier_fabricant.dossiers),
    path('marques-du-parc/', dossier_fabricant.marques_du_parc),
    path('warranty-claims/<int:pk>/etape/', dossier_fabricant.noter_etape),
    path('warranty-claims/<int:pk>/pieces/', dossier_fabricant.cocher_pieces),
    path('warranty-claims/<int:pk>/relance/', dossier_fabricant.poser_relance),
    path('', include(router.urls)),
    path('insights/sav-parts-forecast/', parts_forecast_view,
         name='sav-parts-forecast'),
    path('insights/sav-pannes/', pareto_pannes_view,
         name='sav-pareto-pannes'),
    path('insights/sav-fiabilite/', fiabilite_insight_view,
         name='sav-fiabilite'),
    path('insights/sav-resume-equipe/', resume_par_equipe_view,
         name='sav-resume-equipe'),
    # NTSRV24 — résolution au premier contact (JSON + ?export=xlsx).
    path('insights/sav-fcr/', fcr_insight_view, name='sav-fcr'),
    # NTSRV27 — charge et performance par agent (JSON + ?export=xlsx).
    path('insights/sav-performance-agent/', performance_agent_view,
         name='sav-performance-agent'),
]
