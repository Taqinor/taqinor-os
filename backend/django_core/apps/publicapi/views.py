"""Vues de GESTION (écran Paramètres) — clés API & webhooks (N89).

Montées sous /api/django/publicapi/. Authentifiées par la session/JWT normaux
(auth DRF par défaut du projet), réservées au palier admin/responsable. La
société vient TOUJOURS de l'utilisateur connecté, jamais du corps de requête.
"""
from django.db.models import Q
from drf_spectacular.utils import (
    OpenApiParameter, OpenApiResponse, extend_schema, extend_schema_serializer, inline_serializer,
)
from rest_framework import serializers as drf_serializers, viewsets, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import HasPermissionOrLegacy, IsAdminOrResponsableTier
from core.conflit_etat import ConflitEtat
from core.api_usage import plan_pour_societe

from .constants import ENV_LIVE, ENV_TEST
from .models import ApiKey, SandboxTenant, Webhook, WebhookDelivery
from .serializers import (
    ApiKeySerializer, ApiKeyCreateSerializer, WebhookSerializer,
    WebhookDeliverySerializer, ApiUsagePlanSerializer, expiration_future,
    scope_catalogue,
)
from . import delivery as delivery_service
from rest_framework.parsers import JSONParser

from core.champs_stricts import ChaineStricte, EntierStrict
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE, MOTIF_NON_BLANC
from core.parseurs import PARSEURS_JSON


def _no_store(response):
    """ERR89 — Empêche toute mise en cache d'une réponse révélant un secret
    une seule fois (clé API / secret webhook). Proxies & navigateurs ne doivent
    jamais en garder une copie."""
    response['Cache-Control'] = 'no-store'
    response['Pragma'] = 'no-cache'
    return response


class PasDeCleEnAccesUrgence(BasePermission):
    """Une clé ou un abonnement créé pendant un accès d'urgence lui survivrait :
    lire, révoquer et supprimer restent possibles."""
    message = "Pendant un accès d'urgence, ni clé ni abonnement ne se crée ou ne se change."

    def has_permission(self, request, view):
        from apps.identity.selectors import permissions_avant_urgence
        return (request.method in (*SAFE_METHODS, 'DELETE')
                or getattr(view, 'action', None) == 'revoke'
                or permissions_avant_urgence(request.user) is None)


# APFS110 (D-APFS-1) — l'écran API & webhooks exige le code dédié EN PLUS du palier.
_GARDE_INTEGRATIONS = [
    IsAdminOrResponsableTier, HasPermissionOrLegacy('integrations_gerer'), PasDeCleEnAccesUrgence]


def portees_non_detenues(user, scopes=(), events=()):
    """APFS110 — refus par champ des portées / évènements dont l'acteur ne porte
    pas le code ERP : une clé n'ouvre jamais plus que ce que lit son émetteur."""
    from core.permissions import _user_has_or_legacy
    from .plafond import codes_evenement, codes_exiges, dossiers_limites, prefixe
    from .portees import PORTEES_TOUS_DOSSIERS, PREFIXES_TOUS_DOSSIERS
    limite = not user.is_superuser and dossiers_limites(
        set(getattr(user.role, 'permissions', None) or ()))
    erreurs = {}
    for champ, valeurs, codes_de, ouvre_tout, libelle in (
            ('scopes', scopes, codes_exiges,
             lambda v: v in PORTEES_TOUS_DOSSIERS, 'Portée non détenue'),
            ('events', events, codes_evenement,
             lambda v: prefixe(v) in PREFIXES_TOUS_DOSSIERS, 'Évènement non détenu')):
        refus = [f'{libelle} : {v}' for v in valeurs if limite and ouvre_tout(v) or any(
            not _user_has_or_legacy(user, c) for c in codes_de(v))]
        if refus:
            erreurs[champ] = refus
    return erreurs


class _CompanyScopedMixin:
    """Filtre toujours par la société de l'utilisateur connecté."""
    permission_classes = _GARDE_INTEGRATIONS

    def get_queryset(self):
        return super().get_queryset().filter(company=self.request.user.company)


_CATALOGUE_REPONSE = inline_serializer('PublicApiCatalogue', {
    'scopes': drf_serializers.ListField(
        child=drf_serializers.DictField(child=drf_serializers.CharField())),
    'events': drf_serializers.ListField(
        child=drf_serializers.DictField(child=drf_serializers.CharField()))})


class CatalogueView(APIView):
    """Catalogue des scopes & évènements pour peupler l'écran Paramètres."""
    permission_classes = _GARDE_INTEGRATIONS

    @extend_schema(responses=_CATALOGUE_REPONSE)
    def get(self, request):
        return Response(scope_catalogue())


_DOCS_REPONSE = inline_serializer('PublicApiReference', {
    'titre': drf_serializers.CharField(),
    'version': drf_serializers.CharField(),
    'base_url': drf_serializers.CharField(),
    'introduction': drf_serializers.CharField(),
    'authentification': drf_serializers.JSONField(),
    'scopes': drf_serializers.JSONField(),
    'parametres_communs': drf_serializers.JSONField(),
    'endpoints': drf_serializers.JSONField(),
    'sous_ressources': drf_serializers.JSONField(),
    'endpoints_ecriture': drf_serializers.JSONField(),
    'endpoints_bulk': drf_serializers.JSONField(),
    'endpoints_lecture_simple': drf_serializers.JSONField(),
    'webhooks': drf_serializers.JSONField()})


class DocsView(APIView):
    """FG105 — Référence STATIQUE (FR) de l'API publique.

    Endpoints, authentification, scopes, évènements et recette de vérification
    de signature HMAC. Aucune auto-génération (pas de Swagger/drf-spectacular) :
    la référence est construite à la main à partir de `constants.py`. Réservée
    au palier admin/responsable, comme le catalogue, car elle est consultée
    depuis l'écran Paramètres → API & Webhooks.
    """
    permission_classes = _GARDE_INTEGRATIONS

    @extend_schema(responses=_DOCS_REPONSE)
    def get(self, request):
        from .docs import public_api_reference
        return Response(public_api_reference())

    def finalize_response(self, request, response, *args, **kwargs):
        # NTI18N44 — `?lang=en` : mêmes clés, textes descriptifs en anglais
        # (le `get` reste la source FR lisible par la garde de forme).
        from .docs import reference_langue
        from .docs_i18n import langue_doc
        if (response.status_code == 200
                and langue_doc(request.query_params.get('lang')) == 'en'):
            response.data = reference_langue('en')
        return super().finalize_response(request, response, *args, **kwargs)


class ApiKeyCreeSerializer(ApiKeySerializer):
    """Clé créée : le secret en clair n'est servi QUE dans cette réponse."""
    key = drf_serializers.CharField()

    class Meta(ApiKeySerializer.Meta):
        fields = list(ApiKeySerializer.Meta.fields) + ['key']
        read_only_fields = fields


class ApiKeyRotationSerializer(ApiKeyCreeSerializer):
    ancienne_cle = ApiKeySerializer()

    class Meta(ApiKeyCreeSerializer.Meta):
        fields = list(ApiKeyCreeSerializer.Meta.fields) + ['ancienne_cle']
        read_only_fields = fields


class WebhookSecretSerializer(WebhookSerializer):
    """Webhook créé / secret régénéré : le secret n'est servi qu'ici."""
    secret = drf_serializers.CharField()

    class Meta(WebhookSerializer.Meta):
        fields = list(WebhookSerializer.Meta.fields) + ['secret']
        read_only_fields = fields


class ServiceAccountCreeSerializer(drf_serializers.ModelSerializer):
    token = drf_serializers.CharField()

    class Meta:
        from .models import ServiceAccount as _SA
        model = _SA
        fields = ['id', 'nom', 'scopes', 'prefix', 'actif', 'expire_le',
                  'last_used_at', 'created_at', 'token']
        read_only_fields = fields


class OcrToCrmSerializer(drf_serializers.Serializer):
    mode = drf_serializers.ChoiceField(choices=['lead', 'devis'], required=False)
    fields = drf_serializers.DictField(required=False)

    def validate_fields(self, value):
        # Le service CRM lit `fournisseur` / `client` comme du texte : un
        # autre type levait AttributeError (500) — 400 qui nomme la clé.
        for cle in ('fournisseur', 'client'):
            if not isinstance(value.get(cle) or '', str):
                raise drf_serializers.ValidationError(
                    f'« {cle} » : texte attendu.')
        # Le service lit `fournisseur or client` : un `fournisseur` blanc
        # masquerait un `client` valable (le schéma publié accepte ce corps).
        value = {c: v for c, v in value.items()
                 if not (c in ('fournisseur', 'client') and not (v or '').strip())}
        return value


class RotationCleSerializer(drf_serializers.Serializer):
    # ENF11 — bornes déclarées ET appliquées (un jour négatif ou démesuré
    # était accepté puis ramené à 1, ou levait OverflowError).
    grace_jours = EntierStrict(
        required=False, min_value=0, max_value=3650)


class ServiceAccountCreerSerializer(drf_serializers.Serializer):
    nom = ChaineStricte(max_length=120)
    scopes = drf_serializers.ListField(
        child=ChaineStricte(), required=False)
    expire_le = drf_serializers.DateTimeField(required=False, allow_null=True)

    def validate_expire_le(self, value):
        return expiration_future(value)


class SandboxEssaiSerializer(drf_serializers.Serializer):
    resource = drf_serializers.ChoiceField(choices=['leads'], required=False)


#: ENF11 (api-fuzz « rejected schema-compliant request ») — le service CRM crée
#: le lead depuis le nom du `fournisseur` OU, à défaut, du `client` : `fields`
#: doit porter l'un des deux, en texte non blanc (sinon 400 « aucun nom
#: exploitable »). Le corps publié le dit ; les composants de réponse ne bougent pas.
_NOM_OCR = {'type': 'string', 'pattern': MOTIF_NON_BLANC}
REGLE_CORPS_OCR = {
    'type': 'object',
    'required': ['fields'],
    'properties': {'fields': {'anyOf': [
        {'type': 'object', 'required': ['fournisseur'],
         'properties': {'fournisseur': _NOM_OCR}},
        {'type': 'object', 'required': ['client'],
         'properties': {'client': _NOM_OCR}},
    ]}},
}


_OCR_REPONSE = inline_serializer('OcrToCrmReponse', {
    'mode': drf_serializers.CharField(),
    'lead_id': drf_serializers.IntegerField(),
    'devis_id': drf_serializers.IntegerField(required=False),
    'devis_reference': drf_serializers.CharField(required=False)})


class OcrToCrmView(APIView):
    """FG106 — passerelle « Créer un lead / brouillon de devis depuis ce document ».

    Reçoit les champs structurés extraits par l'OCR et crée, côté CRM/ventes, un
    lead brouillon (mode ``lead``) ou un lead + un devis brouillon (mode
    ``devis``). L'ÉCRITURE cross-app passe TOUJOURS par les services.py des apps
    cibles (crm.services / ventes.services), via import paresseux local — jamais
    par leurs models/views. La société vient toujours de l'utilisateur connecté.
    Réservée au palier admin/responsable (même portée que la validation OCR).
    """
    permission_classes = _GARDE_INTEGRATIONS
    parser_classes = PARSEURS_JSON  # ENF11 — D2 : vue sans fichier = JSON seul

    @extend_schema(request=OcrToCrmSerializer,
                   extensions={EXTENSION_CORPS_RESSERRE: REGLE_CORPS_OCR},
                   responses={201: _OCR_REPONSE, 409: OpenApiResponse(
                       description="Les services CRM/ventes refusent le "
                                   "document : {\"detail\": …}.")})
    def post(self, request):
        # Imports paresseux locaux : pas d'import des models/views des apps cibles.
        from apps.crm.services import create_draft_lead_from_ocr
        from apps.ventes.services import create_draft_devis_from_ocr

        company = request.user.company
        corps = OcrToCrmSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        mode = corps.validated_data.get('mode', 'lead')
        fields = corps.validated_data.get('fields') or {}
        if not (fields.get('fournisseur') or fields.get('client')):
            # Corps contraire au schéma publié (REGLE_CORPS_OCR) : 400.
            raise ValidationError({'fields': 'Un « fournisseur » ou un '
                                   '« client » non vide est requis.'})

        try:
            lead = create_draft_lead_from_ocr(
                company=company, user=request.user, fields=fields)
            payload = {'mode': mode, 'lead_id': lead.id}
            if mode == 'devis':
                devis = create_draft_devis_from_ocr(
                    company=company, user=request.user, lead=lead, fields=fields)
                payload['devis_id'] = devis.id
                payload['devis_reference'] = devis.reference
        except ValueError as exc:
            # ENF11 : le corps est conforme au schéma ; c'est ce que les
            # services en font qui échoue — refus d'ÉTAT, 409 (jamais 400).
            raise ConflitEtat(str(exc))
        return Response(payload, status=status.HTTP_201_CREATED)


@extend_schema_serializer(component_name='PublicApiUsagePlanAvecUsage')
class _PlanAvecUsageSerializer(ApiUsagePlanSerializer):
    """GET du plan : le plan + l'usage consommé (NTAPI22), ajoutés par la vue."""
    usage_jour = drf_serializers.JSONField()
    usage_mois = drf_serializers.JSONField()

    class Meta(ApiUsagePlanSerializer.Meta):
        fields = list(ApiUsagePlanSerializer.Meta.fields) + [
            'usage_jour', 'usage_mois']
        read_only_fields = fields


_PLAN_AVEC_USAGE = _PlanAvecUsageSerializer


class ApiUsagePlanView(APIView):
    """NTAPI7 — plan d'API nommé (gratuit/pro/entreprise) de la société.

    ``GET`` renvoie (en le créant avec les défauts du palier gratuit s'il
    n'existe pas encore) le plan de LA société de l'utilisateur connecté.
    ``PATCH`` met à jour ses quotas/palier — la société est TOUJOURS forcée
    depuis ``request.user.company``, jamais lue du corps de requête (aucune
    fuite/écriture inter-société possible).

    ASEC44 — le plan (palier, quotas) est une donnée de la PLATEFORME :
    l'admin du tenant le LIT, seul un superuser plateforme le modifie
    (``PATCH`` → 403 sinon, rien n'est écrit)."""
    permission_classes = [IsAdminOrResponsableTier, HasPermissionOrLegacy('integrations_gerer')]
    parser_classes = PARSEURS_JSON

    @extend_schema(responses=_PLAN_AVEC_USAGE)
    def get(self, request):
        from core.api_usage import usage_jour, usage_mois
        plan = plan_pour_societe(request.user.company)
        data = ApiUsagePlanSerializer(plan).data
        # NTAPI22 — « quota consommé » affiché dans le portail développeur :
        # additif au contrat existant (le plan lui-même reste inchangé).
        data['usage_jour'] = usage_jour(request.user.company)
        data['usage_mois'] = usage_mois(request.user.company)
        return Response(data)

    @extend_schema(request=ApiUsagePlanSerializer,
                   responses=ApiUsagePlanSerializer)
    def patch(self, request):
        if not request.user.is_superuser:
            return Response(
                {'detail': "Le plan d'API est géré par la plateforme : "
                           'lecture seule pour la société.'},
                status=status.HTTP_403_FORBIDDEN)
        plan = plan_pour_societe(request.user.company)
        serializer = ApiUsagePlanSerializer(
            plan, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()  # `company` déjà posée sur `plan` — jamais du corps.
        return Response(serializer.data)


@extend_schema(
    summary=(
        "NTAPI39 — tableau de bord de monitoring des intégrations de la société."),
    parameters=[OpenApiParameter(
        name='jours',
        # ENF11 — bornes exprimées dans le schéma (1 à FENETRE_JOURS_MAX).
        type={'type': 'integer', 'minimum': 1, 'maximum': 90},
        location=OpenApiParameter.QUERY,
        required=False,
        description="Fenêtre d'analyse en jours (1 à 90, défaut 30).")],
    responses=inline_serializer('PublicApiMonitoring', {
        'fenetre_jours': drf_serializers.IntegerField(),
        'depuis': drf_serializers.CharField(),
        'appels': inline_serializer('PublicApiMonitoringAppels', {
            'total': drf_serializers.IntegerField(),
            'erreurs': drf_serializers.IntegerField(),
            'erreurs_4xx': drf_serializers.IntegerField(),
            'erreurs_5xx': drf_serializers.IntegerField(),
            'taux_erreur_pct': drf_serializers.FloatField(),
            'latence_moyenne_ms': drf_serializers.IntegerField(allow_null=True),
            'latence_p50_ms': drf_serializers.IntegerField(allow_null=True),
            'latence_p95_ms': drf_serializers.IntegerField(allow_null=True),
        }),
        'top_endpoints': inline_serializer('PublicApiMonitoringEndpoint', {
            'chemin': drf_serializers.CharField(),
            'appels': drf_serializers.IntegerField(),
            'erreurs': drf_serializers.IntegerField(),
            'taux_erreur_pct': drf_serializers.FloatField(),
            'latence_moyenne_ms': drf_serializers.IntegerField(allow_null=True),
        }, many=True),
        'webhooks': inline_serializer('PublicApiMonitoringWebhooks', {
            'livraisons_24h': drf_serializers.IntegerField(),
            'succes_24h': drf_serializers.IntegerField(),
            'echecs_24h': drf_serializers.IntegerField(),
            'echecs_definitifs_24h': drf_serializers.IntegerField(),
            'taux_echec_pct': drf_serializers.FloatField(),
            'webhooks_actifs': drf_serializers.IntegerField(),
            'webhooks_desactives': drf_serializers.IntegerField(),
        }),
        'jobs': inline_serializer('PublicApiMonitoringJobs', {
            'en_cours': drf_serializers.IntegerField(),
            'en_echec': drf_serializers.IntegerField(),
            'derniers': inline_serializer('PublicApiMonitoringJob', {
                'id': drf_serializers.IntegerField(),
                'type': drf_serializers.CharField(),
                'entite': drf_serializers.CharField(),
                'statut': drf_serializers.CharField(),
                'progression_pct': drf_serializers.IntegerField(),
                'traites': drf_serializers.IntegerField(),
                'erreurs': drf_serializers.IntegerField(),
                'created_at': drf_serializers.CharField(),
            }, many=True),
        }),
    }),
)
class MonitoringView(APIView):
    """NTAPI39 — ``GET /api/django/publicapi/monitoring/?jours=<n>``.

    Recoupe les trois journaux déjà tenus par l'app (appels NTAPI38, livraisons
    webhook, jobs bulk) en un seul objet : volume, taux d'erreur, latences
    p50/p95, top endpoints, santé des webhooks sur 24 h, jobs récents. La
    société vient TOUJOURS de l'utilisateur connecté, jamais d'un paramètre —
    un admin ne peut pas lire le monitoring d'une autre société. Réservé au
    palier admin/responsable, comme le reste de l'écran Paramètres → API.
    """
    permission_classes = _GARDE_INTEGRATIONS

    def get(self, request):
        from .monitoring import (
            FENETRE_JOURS_DEFAUT, FENETRE_JOURS_MAX, tableau_de_bord,
        )

        # api-fuzz full 24/10 — le schéma publie UN entier : répété
        # (``?jours=a&jours=``, lu sur sa dernière occurrence) ou vide (qui
        # retombait sur le défaut) = 400.
        valeurs = request.query_params.getlist('jours')
        if len(valeurs) > 1:
            raise ValidationError(
                {'jours': "Le paramètre « jours » ne doit figurer qu'une fois."})
        brut = valeurs[0] if valeurs else None
        if brut is None:
            jours = FENETRE_JOURS_DEFAUT
        else:
            try:
                jours = int(brut)
            except (TypeError, ValueError):
                raise ValidationError(
                    {'jours': 'Entier attendu pour « jours ».'})
            if jours < 1 or jours > FENETRE_JOURS_MAX:
                raise ValidationError({'jours': (
                    f'Fenêtre hors bornes (1 à {FENETRE_JOURS_MAX} jours).')})
        return Response(tableau_de_bord(request.user.company, jours=jours))


class ApiKeyViewSet(_CompanyScopedMixin, viewsets.ModelViewSet):
    """CRUD des clés API. La clé en clair n'est renvoyée qu'à la création.

    Une clé ne peut PAS être modifiée (pas de PUT/PATCH du secret) : on la
    révoque (désactive) ou on la supprime, et on en émet une nouvelle.
    """
    serializer_class = ApiKeySerializer
    parser_classes = [JSONParser]
    queryset = ApiKey.objects.select_related('created_by__role').all()
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        """AANA36 — les clés de la société ET celles de SON bac à sable.

        Une clé ``test`` est émise sur la société-jumelle (NTAPI26/27) : un
        filtre sur la seule société réelle la rendait introuvable (404) pour
        la lister, la révoquer, la tourner ou la supprimer — une clé de test
        fuitée restait active. Le bac à sable d'une AUTRE société n'est
        jamais atteint (sous-requête sur ``SandboxTenant.company``)."""
        company = getattr(self.request.user, 'company', None)
        if company is None:
            return self.queryset.none()
        bacs_a_sable = SandboxTenant.objects.filter(
            company=company).values('sandbox_company_id')
        return self.queryset.filter(
            Q(company=company) | Q(company_id__in=bacs_a_sable))

    @extend_schema(request=ApiKeyCreateSerializer,
                   responses={201: ApiKeyCreeSerializer})
    def create(self, request, *args, **kwargs):
        in_ser = ApiKeyCreateSerializer(data=request.data)
        in_ser.is_valid(raise_exception=True)
        if refus := portees_non_detenues(request.user, in_ser.validated_data['scopes']):
            raise ValidationError(refus)
        company = request.user.company
        environnement = in_ser.validated_data.get('environnement') or ENV_LIVE
        if environnement == ENV_TEST:
            # NTAPI26/27 — une clé « test » est émise DIRECTEMENT sur la
            # société-jumelle sandbox (jamais sur la société réelle) : le
            # scoping company_id habituel garantit alors, sans aucun code
            # spécial ailleurs, qu'elle ne peut jamais lire/écrire de données
            # réelles.
            from .services import get_or_create_sandbox
            company = get_or_create_sandbox(company).sandbox_company
        instance, raw_key = ApiKey.issue(
            company=company,
            label=in_ser.validated_data['label'],
            scopes=in_ser.validated_data['scopes'],
            created_by=request.user,
            environnement=environnement,
        )
        data = ApiKeySerializer(instance).data
        # La clé en clair n'est disponible QUE dans cette réponse de création.
        data['key'] = raw_key
        return _no_store(Response(data, status=status.HTTP_201_CREATED))

    @extend_schema(request=None, responses=ApiKeySerializer)
    @action(detail=True, methods=['post'])
    def revoke(self, request, pk=None):
        """Désactive une clé (révocation réversible, sans suppression)."""
        instance = self.get_object()
        instance.enabled = False
        instance.save(update_fields=['enabled'])
        return Response(ApiKeySerializer(instance).data)

    @extend_schema(request=RotationCleSerializer,
                   responses={201: ApiKeyRotationSerializer})
    @action(detail=True, methods=['post'],
            permission_classes=_GARDE_INTEGRATIONS)
    def rotate(self, request, pk=None):
        """NTAPI23 — rotation sans coupure : émet une nouvelle clé (mêmes
        scopes/environnement), garde l'ancienne valide jusqu'à `expire_le`
        (`grace_jours`, défaut 7). L'ancienne continue de fonctionner (avec
        l'en-tête `Deprecation`) jusqu'à l'échéance, puis seule la nouvelle."""
        instance = self.get_object()
        corps = RotationCleSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        if refus := portees_non_detenues(request.user, instance.scopes or []):
            raise ValidationError(refus)
        grace_jours = corps.validated_data.get('grace_jours', 7)
        new_instance, raw_key = instance.rotate(
            grace_jours=grace_jours, created_by=request.user)
        data = ApiKeySerializer(new_instance).data
        data['key'] = raw_key  # une seule fois, jamais re-stocké
        data['ancienne_cle'] = ApiKeySerializer(instance).data
        return _no_store(Response(data, status=status.HTTP_201_CREATED))


class WebhookViewSet(_CompanyScopedMixin, viewsets.ModelViewSet):
    """CRUD des webhooks. Le secret est généré côté serveur et renvoyé une
    seule fois (création/rotation)."""
    serializer_class = WebhookSerializer
    parser_classes = [JSONParser]
    queryset = Webhook.objects.all()

    def perform_create(self, serializer):
        serializer.save(
            company=self.request.user.company,
            created_by=self.request.user,
            secret=Webhook.generate_secret(),
        )

    def perform_update(self, serializer):
        # APUB52 — PATCH/PUT : même refus par évènement que `create`. REP-1 — et
        # dès que le geste change ce qui part, ou vers où. Couper reste permis.
        avant, apres = serializer.instance, serializer.validated_data
        if ('events' in apres or any(c in apres and apres[c] != getattr(avant, c)
                                     for c in ('target_url', 'filtres'))
                or (apres.get('enabled') and not avant.enabled)):
            self._exiger_evenements(apres.get('events', avant.events))
        serializer.save()

    def _exiger_evenements(self, events):
        if refus := portees_non_detenues(self.request.user, events=events or []):
            raise ValidationError(refus)

    def _sans_contenu_non_detenu(self, lignes):
        """REP-1 — l'historique d'un évènement que le lecteur n'a pas le droit de
        lire garde sa date et son résultat, jamais son contenu."""
        caches = {e for e in {ligne['event'] for ligne in lignes}
                  if portees_non_detenues(self.request.user, events=[e])}
        for ligne in lignes:
            if ligne['event'] in caches:
                ligne['payload'] = {}
        return lignes

    @extend_schema(request=WebhookSerializer,
                   responses={201: WebhookSecretSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self._exiger_evenements(serializer.validated_data.get('events'))
        self.perform_create(serializer)
        data = serializer.data
        # Le secret en clair n'est disponible QU'ICI, à la création.
        data['secret'] = serializer.instance.secret
        headers = self.get_success_headers(serializer.data)
        return _no_store(
            Response(data, status=status.HTTP_201_CREATED, headers=headers))

    @extend_schema(request=None, responses=WebhookSecretSerializer)
    @action(detail=True, methods=['post'])
    def rotate_secret(self, request, pk=None):
        """Régénère le secret du webhook ; renvoie le nouveau une seule fois."""
        instance = self.get_object()
        self._exiger_evenements(instance.events)
        instance.secret = Webhook.generate_secret()
        instance.save(update_fields=['secret'])
        data = WebhookSerializer(instance).data
        data['secret'] = instance.secret
        return _no_store(Response(data))

    @extend_schema(request=None, responses=WebhookSerializer)
    @action(detail=True, methods=['post'])
    def reactiver(self, request, pk=None):
        """NTAPI11 — réactivation MANUELLE d'un webhook auto-désactivé.

        Rien ne remet un endpoint mort en service tout seul : une remise
        automatique relancerait exactement la boucle d'échecs qu'on vient
        d'arrêter. Ce clic est l'unique chemin, et il efface la traçabilité de
        désactivation (raison + horodatage). Toujours scopé société via
        ``get_object()``."""
        instance = self.get_object()  # lève 404 si mauvaise société
        self._exiger_evenements(instance.events)
        from .webhook_health import reactiver_webhook
        reactiver_webhook(instance, user=request.user)
        return Response(WebhookSerializer(instance).data)

    @extend_schema(responses=WebhookDeliverySerializer(many=True))
    @action(detail=True, methods=['get'])
    def deliveries(self, request, pk=None):
        """Liste des 50 dernières livraisons de ce webhook (historique/diagnostic)."""
        instance = self.get_object()
        from core.archive_union import archive_demandee
        if archive_demandee(request):
            return self._deliveries_avec_archive(request, instance)
        qs = WebhookDelivery.objects.filter(
            webhook=instance, company=request.user.company
        ).order_by('-created_at')[:50]
        return Response(self._sans_contenu_non_detenu(
            WebhookDeliverySerializer(qs, many=True).data))

    def _deliveries_avec_archive(self, request, instance):
        """NTPLT38 — ``?archive=1`` : UNION livraisons vives +
        ``WebhookDeliveryArchive`` de CE webhook (lecture seule, même société,
        keyset NTPLT14). Pas de ``idempotency_key`` dans l'archive (null)."""
        from core.archive_union import reponse_union_archive
        from .models import WebhookDeliveryArchive

        def _vif(r):
            d = dict(WebhookDeliverySerializer(r).data)
            d['archive'] = False
            return self._sans_contenu_non_detenu([d])[0]

        def _froid(r):
            return self._sans_contenu_non_detenu([{
                'id': r.original_id, 'webhook': r.webhook_id,
                'event': r.event, 'payload': r.payload, 'status': r.status,
                'response_status': r.response_status, 'error': r.error,
                'created_at': r.created_at, 'idempotency_key': None,
                'archive': True,
            }])[0]

        return reponse_union_archive(
            request,
            live_qs=WebhookDelivery.objects.filter(
                webhook=instance, company=request.user.company),
            archive_qs=WebhookDeliveryArchive.objects.filter(
                webhook_id=instance.pk),
            company_id=request.user.company_id,
            live_ts='created_at', archive_ts='created_at',
            live_to_dict=_vif, archive_to_dict=_froid)

    @action(
        detail=True, methods=['post'],
        url_path=r'deliveries/(?P<delivery_id>[0-9]+)/replay',
    )
    @extend_schema(request=None, responses={201: WebhookDeliverySerializer})
    def delivery_replay(self, request, pk=None, delivery_id=None):
        """Rejoue une livraison existante en renvoyant le même payload.

        Crée un NOUVEL enregistrement WebhookDelivery — la livraison originale
        est conservée intacte. Toujours company-scoped : la livraison doit
        appartenir au même webhook ET à la même société que l'utilisateur
        connecté.
        """
        webhook = self.get_object()  # lève 404 si mauvaise société
        try:
            original = WebhookDelivery.objects.get(
                id=delivery_id,
                webhook=webhook,
                company=request.user.company,
            )
        except WebhookDelivery.DoesNotExist:
            return Response(
                {"detail": "Livraison introuvable."},
                status=status.HTTP_404_NOT_FOUND,
            )
        self._exiger_evenements([original.event])
        # Réutilise la fonction de livraison existante (signature HMAC incluse).
        delivery_service._deliver_one(webhook, original.event, original.payload)
        # Renvoie le dernier enregistrement créé pour ce webhook (la nouvelle tentative).
        new_delivery = (
            WebhookDelivery.objects.filter(webhook=webhook)
            .order_by('-created_at')
            .first()
        )
        return Response(
            WebhookDeliverySerializer(new_delivery).data,
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(request=None, responses={201: WebhookDeliverySerializer})
    @action(detail=True, methods=['post'], url_path='test')
    def test_ping(self, request, pk=None):
        """Envoie un évènement de test synthétique vers ce webhook.

        Crée une charge utile test (type « ping ») et la livre immédiatement.
        L'évènement n'est PAS dans la liste officielle — le label « test »
        identifie clairement les pings dans l'historique de livraison.
        Toujours company-scoped.
        """
        webhook = self.get_object()  # lève 404 si mauvaise société
        test_event = delivery_service.EVENEMENT_ESSAI
        test_payload = {
            'event': test_event,
            'webhook_id': webhook.id,
            'message': "Ceci est un ping de test depuis Taqinor.",
        }
        delivery_service._deliver_one(webhook, test_event, test_payload)
        new_delivery = (
            WebhookDelivery.objects.filter(webhook=webhook, event=test_event)
            .order_by('-created_at')
            .first()
        )
        return Response(
            WebhookDeliverySerializer(new_delivery).data,
            status=status.HTTP_201_CREATED,
        )


class ServiceAccountViewSet(viewsets.ModelViewSet):
    """NTSEC24 — comptes de service (identités machine), Directeur only.

    Le jeton en clair n'est renvoyé QU'À la création et à la rotation. La
    société est forcée côté serveur. Révocation = ``actif=False`` (ou DELETE)."""

    from authentication.permissions import IsAdminRole as _IsAdminRole
    permission_classes = [_IsAdminRole]
    parser_classes = [JSONParser]

    def get_serializer_class(self):
        from .serializers import ServiceAccountSerializer
        return ServiceAccountSerializer

    def get_queryset(self):
        from .models import ServiceAccount
        user = self.request.user
        qs = ServiceAccount.objects.all()
        if getattr(user, 'company_id', None):
            return qs.filter(company=user.company)
        return qs.none()

    @extend_schema(request=ServiceAccountCreerSerializer,
                   responses={201: ServiceAccountCreeSerializer})
    def create(self, request, *args, **kwargs):
        from .models import ServiceAccount
        entree = ServiceAccountCreerSerializer(data=request.data)
        entree.is_valid(raise_exception=True)
        nom = entree.validated_data['nom'].strip()
        if not nom:
            return Response(
                {'nom': ['Ce champ est requis.']},
                status=status.HTTP_400_BAD_REQUEST)
        scopes = entree.validated_data.get('scopes') or []
        expire_le = entree.validated_data.get('expire_le') or None
        instance, raw = ServiceAccount.issue(
            company=request.user.company, nom=nom, scopes=scopes,
            created_by=request.user, expire_le=expire_le)
        data = self.get_serializer(instance).data
        data['token'] = raw  # une seule fois, jamais re-stocké
        return _no_store(Response(data, status=status.HTTP_201_CREATED))

    def perform_update(self, serializer):
        # La société n'est jamais lue du corps ; on la force à l'existante.
        serializer.save(company=self.request.user.company)

    @extend_schema(request=None, responses=inline_serializer(
        'ServiceAccountRotation', {'token': drf_serializers.CharField()}))
    @action(detail=True, methods=['post'])
    def rotate(self, request, pk=None):
        """Rotation du jeton : invalide l'ancien, renvoie le nouveau (1 fois)."""
        instance = self.get_object()
        raw = instance.rotate()
        return _no_store(Response({'token': raw}))

    @extend_schema(request=None, responses=inline_serializer(
        'ServiceAccountRevocation', {'actif': drf_serializers.BooleanField()}))
    @action(detail=True, methods=['post'])
    def revoke(self, request, pk=None):
        """Révoque le compte de service (``actif=False``)."""
        instance = self.get_object()
        instance.actif = False
        instance.save(update_fields=['actif'])
        return Response({'actif': False})


class SandboxTryView(APIView):
    """NTAPI21 — « essayer » un endpoint depuis la console de docs interactive
    (``/parametres/api/docs``), authentifié par la SESSION admin (jamais une
    clé API brute exposée côté client) : exécute un appel de démonstration
    RÉEL contre le bac à sable NTAPI27 de la société courante (créé/seedé au
    besoin). Réservé au palier admin/responsable, comme le reste de l'écran
    Paramètres → API & Webhooks. Ne renvoie JAMAIS de donnée réelle."""
    permission_classes = _GARDE_INTEGRATIONS
    parser_classes = [JSONParser]

    _RESOURCES = ('leads',)

    @extend_schema(request=SandboxEssaiSerializer, responses=inline_serializer(
        'SandboxEssaiReponse', {
            'resource': drf_serializers.CharField(),
            'sandbox': drf_serializers.BooleanField(),
            'results': drf_serializers.ListField(
                child=drf_serializers.DictField())}))
    def post(self, request):
        # ENF11 — corps non objet / ressource de mauvais type : 400 (le
        # ``.strip()`` direct sur un dict ou un nombre répondait 500).
        entree = SandboxEssaiSerializer(data=request.data)
        entree.is_valid(raise_exception=True)
        resource = entree.validated_data.get('resource') or 'leads'

        from .services import get_or_create_sandbox
        from .public_serializers import PublicLeadSerializer
        from apps.crm.models import Lead

        tenant = get_or_create_sandbox(request.user.company)
        qs = Lead.objects.filter(
            company=tenant.sandbox_company).order_by('-date_creation')[:5]
        return Response({
            'resource': resource,
            'sandbox': True,
            'results': PublicLeadSerializer(qs, many=True).data,
        })
