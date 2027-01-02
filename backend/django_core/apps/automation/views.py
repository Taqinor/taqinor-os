"""API du moteur d'automatisations (N72 / N73).

- ``AutomationRuleViewSet`` : CRUD des règles + enable/disable (palier admin).
- ``AutomationRunViewSet`` : journal lecture seule des exécutions.
- ``AutomationApprovalViewSet`` : liste des approbations + approve/reject
  (palier propriétaire admin/responsable) ; approuver relance l'action différée.

Tout est scopé à la société (TenantMixin) ; la société et l'acteur sont posés
côté serveur, jamais lus du corps de requête.
"""
import json

from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_view, inline_serializer,
)
from rest_framework import filters, serializers as drf_serializers, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from authentication.mixins import TenantMixin
from authentication.permissions import (
    IsAdminOrResponsableTier, IsAdminRole, IsAnyRole,
)
from core import passe_outre
from core.champs_stricts import ChaineStricte, EntierStrict, entier_ou_400
from core.conflit_etat import ConflitEtat
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE

from . import engine, sa_demande, services
from .actions import ACTIONS_INDISPONIBLES, set_field_champs_autorises
from .models import (
    ActionType, ApprovalDelegation, ApprovalRequest, ApprovalRequestType,
    AutomationApproval, AutomationRule, AutomationRuleVersion, AutomationRun,
    IncomingWebhookTrigger, TriggerType, creer_version_automation_rule,
    record_state_change_targets, restaurer_version_automation_rule,
)
from .selectors import DECLENCHEURS_PARQUES
from .serializers import (
    CLES_CORPS_EMAIL, WEBHOOK_REGLE_INCOMPATIBLE, ApprovalDelegationSerializer,
    ApprovalRequestSerializer, ApprovalRequestTypeSerializer,
    AutomationApprovalSerializer, AutomationRuleSerializer,
    AutomationRuleVersionSerializer, AutomationRunSerializer,
    IncomingWebhookTriggerSerializer,
)
import logging

logger = logging.getLogger(__name__)

READ_ACTIONS = ['list', 'retrieve']

_ENABLED = OpenApiParameter(
    'enabled', OpenApiTypes.STR, required=False)
# ENF11 — ``?rule=abc`` (ou hors entier SQL) levait une erreur de base (500) :
# le filtre est un identifiant ≥ 1 lu par ``entier_ou_400`` (400 nommé).
_RULE = OpenApiParameter(
    'rule', {'type': 'integer', 'minimum': 1}, required=False)


def _rule_ou_400(params):
    """Filtre ``?rule=`` : absent → ``None`` ; présent, il doit être un
    entier ≥ 1 (un ``?rule=`` vide contredit le schéma : 400 aussi)."""
    if 'rule' in params and not params['rule'].strip():
        raise drf_serializers.ValidationError({'rule': ['Entier attendu.']})
    return entier_ou_400(
        params.get('rule'), 'rule', mini=1, maxi=2147483647)


_STATUS = OpenApiParameter('status', OpenApiTypes.STR, required=False)
_SANS_CORPS = extend_schema(request=None)


def _reponse_de_decision(vue, demande, demandeur_id, approuvee, decider):
    """Décide par les routes directes, sous la garde de la boîte : sur SA
    demande, le Directeur écrit pourquoi (H7)."""
    user = vue.request.user
    la_sienne = (demande.status == demande.Status.PENDING
                 and demandeur_id == user.pk
                 and passe_outre.est_directeur(user))
    try:
        if la_sienne:
            sa_demande.exiger_accord(vue.request, user)
        decider()
    except (services.DecisionInterdite, engine.SodViolation) as exc:
        return Response({'detail': str(exc)}, status=403)
    except (services.DecisionError, services.ApprovalError,
            sa_demande.MotifRequis) as exc:
        return Response({'detail': str(exc)}, status=400)
    if la_sienne:
        sa_demande.tracer_decision(demande, approuvee, vue.request, user)
    return Response(vue.get_serializer(demande).data)


class MotifDecisionSerializer(drf_serializers.Serializer):
    motif = drf_serializers.CharField(required=False, allow_blank=True)


class NoteDecisionSerializer(drf_serializers.Serializer):
    note = drf_serializers.CharField(required=False, allow_blank=True)


class DemandeInfoSerializer(drf_serializers.Serializer):
    motif = drf_serializers.CharField(required=False, allow_blank=True)


class ResoumettreSerializer(drf_serializers.Serializer):
    payload = drf_serializers.DictField(required=False)


class SimulerSerializer(drf_serializers.Serializer):
    target_model = ChaineStricte()  # motif publié : pas de caractère nul
    target_id = drf_serializers.IntegerField()
    context = drf_serializers.DictField(required=False)


class SoumettreDemandeSerializer(drf_serializers.Serializer):
    request_type = drf_serializers.IntegerField()
    payload = drf_serializers.DictField(required=False)
    file = drf_serializers.FileField(required=False)


class WebhookCreerSerializer(drf_serializers.Serializer):
    # ERR-ENF11-FUZZ-AUTOMATION — entier JSON réel >= 1 (``0`` n'est le numéro
    # d'aucune règle) et secret en chaîne STRICTE (``0`` était lu « 0 »).
    rule = EntierStrict(min_value=1, max_value=2147483647)
    hmac_secret = ChaineStricte(
        required=False, allow_blank=True, max_length=128)


#: ENF11 (api-fuzz « rejected schema-compliant request ») — une règle ne se crée
#: ni ne se change vers un déclencheur dont l'émetteur est parqué (APAR43) ni
#: vers une action sans fournisseur (APAR25) : le corps publié ne propose que
#: les valeurs réellement acceptées (les composants de réponse gardent tout).
REGLE_CORPS_RESSERRE = {
    'type': 'object',
    'properties': {
        'trigger_type': {'enum': sorted(
            v for v, _ in TriggerType.choices
            if v not in DECLENCHEURS_PARQUES)},
        'action_type': {'enum': sorted(
            v for v, _ in ActionType.choices
            if v not in ACTIONS_INDISPONIBLES)},
    }}
_CORPS_REGLE = extend_schema(
    extensions={EXTENSION_CORPS_RESSERRE: REGLE_CORPS_RESSERRE})


def _regles_conditionnelles_creation():
    """Règles de ``AutomationRuleSerializer.validate`` qui dépendent d'UN champ
    du corps (le schéma de composant, partagé, ne peut pas les porter) :

    * un déclencheur ``record_state_change`` exige un ``trigger_config`` dont le
      couple ``(model, field)`` figure au registre plateforme ;
    * une action ``set_field`` exige un ``action_config.field`` assignable.

    Publié sur la CRÉATION seulement : à la modification, le sérialiseur lit
    aussi l'état de la règle existante (un corps partiel reste valide)."""
    declencheur = {'required': ['trigger_type'], 'properties': {
        'trigger_type': {'enum': [TriggerType.RECORD_STATE_CHANGE.value]}}}
    couples = [
        {'required': ['trigger_config'], 'properties': {'trigger_config': {
            'type': 'object', 'required': ['model', 'field'],
            'properties': {'model': {'enum': [modele]},
                           'field': {'enum': [champ]}}}}}
        for modele, champs in sorted(record_state_change_targets().items())
        for champ in sorted(champs)]
    action = {'required': ['action_type'], 'properties': {
        'action_type': {'enum': [ActionType.SET_FIELD.value]}}}
    champ_assignable = {
        'required': ['action_config'], 'properties': {'action_config': {
            'type': 'object', 'required': ['field'],
            'properties': {'field': {
                'enum': sorted(set_field_champs_autorises())}}}}}
    # AMSG68 — un e-mail porte son corps (``serializers._valider_corps_email``).
    email = {'required': ['action_type'], 'properties': {
        'action_type': {'enum': [ActionType.SEND_EMAIL.value]}}}
    corps_email = {'required': ['action_config'], 'properties': {'action_config': {
        'type': 'object', 'anyOf': [
            {'required': [cle], 'properties': {cle: {'type': 'string', 'minLength': 1}}}
            for cle in CLES_CORPS_EMAIL]}}}
    return [{'anyOf': [{'not': declencheur}] + couples},
            {'anyOf': [{'not': action}, champ_assignable]},
            {'anyOf': [{'not': email}, corps_email]}]


REGLE_CORPS_CREATION = dict(
    REGLE_CORPS_RESSERRE, allOf=_regles_conditionnelles_creation())
_CORPS_REGLE_CREATION = extend_schema(
    extensions={EXTENSION_CORPS_RESSERRE: REGLE_CORPS_CREATION})


@extend_schema_view(
    list=extend_schema(parameters=[
        OpenApiParameter('trigger_type', OpenApiTypes.STR, required=False),
        _ENABLED]),
    create=_CORPS_REGLE_CREATION, update=_CORPS_REGLE,
    partial_update=_CORPS_REGLE)
class AutomationRuleViewSet(TenantMixin, viewsets.ModelViewSet):
    """Règles d'automatisation (N72). Lecture : palier de l'écran Paramètres ; écriture admin.
    Tout est opt-in : sans règle activée, aucun comportement ne change."""
    queryset = AutomationRule.objects.all()
    serializer_class = AutomationRuleSerializer
    parser_classes = [JSONParser]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['ordre', 'nom', 'date_creation']

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [IsAdminOrResponsableTier()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        trigger = params.get('trigger_type')
        if trigger:
            qs = qs.filter(trigger_type=trigger)
        enabled = params.get('enabled')
        if enabled in ('0', '1', 'true', 'false'):
            qs = qs.filter(enabled=enabled in ('1', 'true'))
        return qs

    def _audit_rule(self, field, label, old, new):
        """FG18 — journalise une écriture de règle d'automatisation au Journal
        d'audit des Paramètres (section='automatisations').
        Acteur + société côté serveur."""
        services.journaliser_config(  # APAR27 — service unique
            self.request.user, field, label, old=old, new=new)

    def _audit_plateforme(self, identifiant, libelle, old=None, new=None):
        """NTEXT36 — MÊME écriture, vue « plateforme » : le Journal des
        paramètres gagne une section transverse ``plateforme`` qui regroupe
        TOUS les changements de configuration no-code (objets, règles,
        rapports…). L'audit historique section='automatisations' ci-dessus
        est conservé tel quel — rien n'est déplacé ni réécrit."""
        from apps.customfields.audit_plateforme import journaliser_plateforme

        acteur = self.request.user
        with transaction.atomic():  # écriture « au mieux »
            journaliser_plateforme(
                company=getattr(acteur, 'company', None), user=acteur,
                cible='regle', identifiant=identifiant, libelle=libelle,
                old=old, new=new)

    @transaction.atomic
    def perform_create(self, serializer):
        # TenantMixin force la société côté serveur (jamais depuis la requête).
        super().perform_create(serializer)
        instance = serializer.instance
        self._audit_rule(
            field=f'rule:{instance.nom}', label='Règle créée', old=None,
            new=f'{instance.nom} '
                f'({"activée" if instance.enabled else "désactivée"})')
        self._audit_plateforme(
            instance.pk, "Règle d'automatisation créée",
            old=None, new=instance.nom)

    @transaction.atomic
    def perform_update(self, serializer):
        old_enabled = serializer.instance.enabled
        old_nom = serializer.instance.nom
        avant = services.etat_config(serializer.instance)
        # NTEXT30 — snapshot l'état COURANT (avant modif) sous le prochain
        # rang de version, pour que « restaurer » puisse y revenir plus
        # tard. Best-effort : ne bloque jamais l'écriture de la règle.
        with transaction.atomic():  # écriture « au mieux »
            creer_version_automation_rule(
                serializer.instance, auteur=self.request.user)
        super().perform_update(serializer)
        instance = serializer.instance
        if instance.enabled != old_enabled or instance.nom != old_nom:
            self._audit_rule(
                field=f'rule:{instance.nom}', label='Règle modifiée',
                old=f'{old_nom} '
                    f'({"activée" if old_enabled else "désactivée"})',
                new=f'{instance.nom} '
                    f'({"activée" if instance.enabled else "désactivée"})')
        services.journaliser_ecarts(
            self.request.user, 'Règle', instance.nom, avant,
            services.etat_config(instance))
        # NTEXT36 — le journal plateforme trace TOUTE modification (y compris
        # un changement d'action/de configuration, que le résumé
        # « nom + activée » ci-dessus ne rendait pas visible).
        self._audit_plateforme(
            instance.pk, "Règle d'automatisation modifiée",
            old=f'{old_nom} '
                f'({"activée" if old_enabled else "désactivée"})',
            new=f'{instance.nom} '
                f'({"activée" if instance.enabled else "désactivée"})')

    @transaction.atomic
    def perform_destroy(self, instance):
        nom = instance.nom
        identifiant = instance.pk
        super().perform_destroy(instance)
        self._audit_rule(
            field=f'rule:{nom}', label='Règle supprimée', old=nom, new=None)
        self._audit_plateforme(
            identifiant, "Règle d'automatisation supprimée", old=nom, new=None)

    @extend_schema(request=None, responses=AutomationRuleSerializer)
    @action(detail=True, methods=['post'], permission_classes=[IsAdminRole])
    @transaction.atomic
    def toggle(self, request, pk=None):
        """Bascule l'état activé/désactivé de la règle."""
        rule = self.get_object()
        old = rule.enabled
        rule.enabled = not rule.enabled
        rule.save(update_fields=['enabled', 'date_modification'])
        self._audit_rule(
            field=f'rule:{rule.nom}', label='Règle (bascule)',
            old='activée' if old else 'désactivée',
            new='activée' if rule.enabled else 'désactivée')
        self._audit_plateforme(
            rule.pk, "Règle d'automatisation (bascule)",
            old='activée' if old else 'désactivée',
            new='activée' if rule.enabled else 'désactivée')
        return Response(self.get_serializer(rule).data)

    @extend_schema(request=SimulerSerializer, responses=inline_serializer(
        'SimulationReponse', {
            'effets': drf_serializers.ListField(),
            'simulation': drf_serializers.BooleanField()}))
    @action(detail=True, methods=['post'], permission_classes=[IsAdminRole])
    def simuler(self, request, pk=None):
        """NTEXT31 — dry-run : ce que la règle FERAIT, sans aucun effet.

        Corps : ``{'target_model': 'crm.lead', 'target_id': 12}`` (+
        ``context`` optionnel). Rien n'est écrit ni envoyé : chaque action (ou
        étape) renvoie l'effet qu'elle produirait. Seule trace : une ligne
        ``AutomationRun`` de statut ``simulation``.
        """
        from .engine import _resolve_target
        from .simulation import simuler_regle

        rule = self.get_object()
        company = request.user.company
        # ENF11 — corps validé par SON schéma publié (``0`` est un identifiant
        # comme un autre : inconnu → 409, jamais « requis »). La règle existe,
        # seule la cible du corps manque : refus d'état, pas un 404 qui dirait
        # la règle introuvable.
        corps = SimulerSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        target_model = corps.validated_data['target_model'].strip()
        target_id = corps.validated_data['target_id']
        if not target_model:
            return Response(
                {'detail': '« target_model » et « target_id » sont requis.'},
                status=400)
        instance = (
            None if target_id < 1
            else _resolve_target(target_model, target_id, company))
        if instance is None:
            return Response(
                {'detail': f'Aucun enregistrement « {target_model} » '
                           f'd\'identifiant {target_id} dans cette société.'},
                status=409)
        contexte = request.data.get('context')
        effets = simuler_regle(
            rule, instance, company,
            context=contexte if isinstance(contexte, dict) else None,
            user=request.user)
        return Response({'effets': effets, 'simulation': True})


@extend_schema_view(list=extend_schema(parameters=[_RULE]))
class AutomationRuleVersionViewSet(viewsets.ReadOnlyModelViewSet):
    """NTEXT30 — historique des versions d'une règle. Lecture seule ; scopé
    société via ``rule__company`` (le modèle lui-même ne porte pas de FK
    ``company`` directe — une version n'existe que par sa règle, TenantMixin
    ne s'applique donc pas tel quel). ``?rule=<id>`` filtre sur une règle."""
    queryset = AutomationRuleVersion.objects.select_related(
        'rule', 'auteur').all()
    serializer_class = AutomationRuleVersionSerializer
    permission_classes = [IsAdminRole]
    parser_classes = [JSONParser]

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user.company_id:
            qs = qs.filter(rule__company=user.company)
        elif not user.is_superuser:
            qs = qs.none()
        rule = _rule_ou_400(self.request.query_params)
        if rule is not None:
            qs = qs.filter(rule_id=rule)
        return qs

    @extend_schema(request=None, responses=AutomationRuleSerializer)
    @action(detail=True, methods=['post'])
    @transaction.atomic
    def restaurer(self, request, pk=None):
        """NTEXT30 — recrée EXACTEMENT la config de CETTE version sur sa
        règle (nom/trigger/action/steps). Journalisée comme une modification
        de règle ordinaire (Journal des paramètres + plateforme)."""
        version_row = self.get_object()
        avant = services.etat_config(version_row.rule)
        # L'état remplacé entre dans l'historique : le retour se défait.
        creer_version_automation_rule(version_row.rule, auteur=request.user)
        rule = restaurer_version_automation_rule(version_row)
        services.journaliser_ecarts(
            request.user, 'Règle', rule.nom, avant, services.etat_config(rule))
        services.journaliser_config(  # APAR27
            request.user, f'regle:{rule.pk}',
            "Règle d'automatisation restaurée",
            old=f'version {version_row.version}', new=rule.nom)
        try:
            from apps.customfields.audit_plateforme import journaliser_plateforme
            with transaction.atomic():  # écriture « au mieux »
                journaliser_plateforme(
                    company=getattr(request.user, 'company', None),
                    user=request.user, cible='regle', identifiant=rule.pk,
                    libelle="Règle d'automatisation restaurée",
                    old=f'version {version_row.version}', new=rule.nom)
        except Exception:
            logger.warning(
                "views.AutomationRuleVersionViewSet.restaurer : erreur ignorée (mode dégradé)", exc_info=True)
        return Response(AutomationRuleSerializer(rule).data)


@extend_schema_view(list=extend_schema(parameters=[_RULE, _STATUS]))
class AutomationRunViewSet(TenantMixin, viewsets.ReadOnlyModelViewSet):
    """Journal des exécutions (N72). Lecture seule, palier de l'écran Paramètres, scopé société."""
    queryset = AutomationRun.objects.select_related('rule').all()
    serializer_class = AutomationRunSerializer
    permission_classes = [IsAdminOrResponsableTier]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['timestamp', 'status']

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        rule = _rule_ou_400(params)
        if rule is not None:
            qs = qs.filter(rule_id=rule)
        status = params.get('status')
        if status:
            qs = qs.filter(status=status)
        return qs

    def list(self, request, *args, **kwargs):
        """NTPLT38 — ``?archive=1`` : UNION journal vif + ``AutomationRunArchive``
        (lecture seule, même société, keyset NTPLT14, filtres rule/status
        conservés). Sans ``archive`` : liste inchangée."""
        from core.archive_union import archive_demandee, reponse_union_archive
        if not archive_demandee(request):
            return super().list(request, *args, **kwargs)
        from .models import AutomationRunArchive
        params = request.query_params
        live = self.get_queryset()
        froid = AutomationRunArchive.objects.all()
        rule = _rule_ou_400(params)
        if rule is not None:
            froid = froid.filter(rule_id=rule)
        if params.get('status'):
            froid = froid.filter(status=params['status'])
        rules = dict(AutomationRule.objects.filter(
            company=request.user.company).values_list('pk', 'nom'))

        def _vif(r):
            d = dict(AutomationRunSerializer(r).data)
            d['archive'] = False
            return d

        def _froid(r):
            return {
                'id': r.original_id, 'rule': r.rule_id,
                'rule_nom': rules.get(r.rule_id),
                'target_model': r.target_model, 'target_id': r.target_id,
                'status': r.status, 'status_display': r.status,
                'message': r.message, 'timestamp': r.timestamp,
                'archive': True,
            }

        return reponse_union_archive(
            request, live_qs=live, archive_qs=froid,
            company_id=request.user.company_id,
            live_ts='timestamp', archive_ts='timestamp',
            live_to_dict=_vif, archive_to_dict=_froid)


@extend_schema_view(list=extend_schema(parameters=[_STATUS]))
class AutomationApprovalViewSet(TenantMixin, viewsets.ReadOnlyModelViewSet):
    """Approbations (N73). Liste et approve/reject réservées au palier
    propriétaire (admin/responsable). Approuver relance l'action différée."""
    queryset = AutomationApproval.objects.select_related(
        'rule', 'requested_by', 'decided_by').all()
    serializer_class = AutomationApprovalSerializer
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_creation', 'status']

    def get_permissions(self):
        if self.action in ('list', 'retrieve', 'approve', 'reject'):
            return [IsAdminOrResponsableTier()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        status = self.request.query_params.get('status')
        if status:
            qs = qs.filter(status=status)
        return qs

    @extend_schema(request=MotifDecisionSerializer,
                   responses=AutomationApprovalSerializer)
    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Approuve une approbation en attente et relance l'action différée."""
        return self._decider(approve=True)

    def _decider(self, *, approve):
        """APAR17 — approve/reject passent par LE service de décision
        (verrou ``select_for_update``, palier + SOD YEVNT11/APAR46,
        ``run_approved`` après commit) : plus de copie divergente ici. H11 :
        le motif reçu est gardé avec la décision."""
        approval = self.get_object()
        motif = str(self.request.data.get('motif') or '')
        return _reponse_de_decision(
            self, approval, approval.requested_by_id, approve,
            lambda: services.decider_approval(
                approval, approve=approve, user=self.request.user,
                motif=motif or passe_outre.motif_ecrit(self.request)))

    @extend_schema(request=MotifDecisionSerializer,
                   responses=AutomationApprovalSerializer)
    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        """Rejette une approbation en attente : l'action n'est jamais lancée."""
        return self._decider(approve=False)


# ─────────────────────────────────────────────────────────────────────────────
# XKB2 — Types de demandes d'approbation ad-hoc + soumission/décision.

@extend_schema_view(list=extend_schema(parameters=[_ENABLED]))
class ApprovalRequestTypeViewSet(TenantMixin, viewsets.ModelViewSet):
    """CRUD des types de demande (admin) ; lecture tout rôle (pour le picker
    de soumission)."""
    queryset = ApprovalRequestType.objects.all()
    serializer_class = ApprovalRequestTypeSerializer
    parser_classes = [JSONParser]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['nom', 'date_creation']

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [IsAnyRole()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        enabled = self.request.query_params.get('enabled')
        if enabled in ('0', '1', 'true', 'false'):
            qs = qs.filter(enabled=enabled in ('1', 'true'))
        return qs

    # APAR27 — chaque écriture de configuration laisse une ligne d'audit.
    @transaction.atomic
    def perform_create(self, serializer):
        super().perform_create(serializer)
        services.journaliser_config(
            self.request.user, f'type_demande:{serializer.instance.pk}',
            "Type de demande d'approbation créé",
            new=serializer.instance.nom)

    @transaction.atomic
    def perform_update(self, serializer):
        ancien = serializer.instance.nom
        avant = services.etat_config(serializer.instance)
        super().perform_update(serializer)
        services.journaliser_ecarts(
            self.request.user, "Demande d'approbation",
            serializer.instance.nom, avant,
            services.etat_config(serializer.instance))
        services.journaliser_config(
            self.request.user, f'type_demande:{serializer.instance.pk}',
            "Type de demande d'approbation modifié",
            old=ancien, new=serializer.instance.nom)

    @transaction.atomic
    def perform_destroy(self, instance):
        pk, nom = instance.pk, instance.nom  # delete() remet pk à None
        super().perform_destroy(instance)
        services.journaliser_config(
            self.request.user, f'type_demande:{pk}',
            "Type de demande d'approbation supprimé", old=nom)


@extend_schema_view(list=extend_schema(parameters=[
    _STATUS, OpenApiParameter('mine', OpenApiTypes.STR, required=False)]))
class ApprovalRequestViewSet(TenantMixin, viewsets.ModelViewSet):
    """Demandes d'approbation ad-hoc (XKB2) : soumission par tout employé,
    décision réservée au palier propriétaire (admin/responsable), et
    alimente la même boîte que ``AutomationApprovalViewSet`` (XKB1).

    Un employé ne voit que ses propres demandes ; un approbateur (admin ou
    responsable) voit tout ce qui est scopé à sa société."""
    queryset = ApprovalRequest.objects.select_related(
        'request_type', 'demandeur', 'decided_by', 'decided_on_behalf_of').all()
    serializer_class = ApprovalRequestSerializer
    parser_classes = [JSONParser, MultiPartParser]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_creation', 'status']

    def get_permissions(self):
        if self.action in ('approve', 'reject', 'demande_info'):
            return [IsAdminOrResponsableTier()]
        return [IsAnyRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        req_status = params.get('status')
        if req_status:
            qs = qs.filter(status=req_status)
        mine_only = params.get('mine')
        if mine_only in ('1', 'true'):
            qs = qs.filter(demandeur=self.request.user)
        elif getattr(
                self.request.user, 'menu_tier', None) not in (
                    'admin', 'responsable'):
            # Palier limité : ne voit QUE ses propres demandes soumises, PLUS
            # celles de tout délégant pour qui il est suppléant actif (XKB3).
            qs = qs.filter(
                demandeur_id__in=services.visible_demandeur_ids_for(
                    self.request.user))
        # Une lecture seulement : après une décision, le compte est relu.
        if self.action in ('list', 'retrieve'):
            qs = qs.prefetch_related('decisions')
        return qs

    @transaction.atomic
    def perform_update(self, serializer):
        """Seul le demandeur change sa demande : celui qui décide la montait
        de 100 à 999 999 puis l'approuvait, sans trace."""
        instance = serializer.instance
        if instance.demandeur_id != self.request.user.pk:
            raise PermissionDenied(
                'Seule la personne qui a fait la demande peut la modifier. '
                'Vous pouvez lui demander un complément.')
        avant = instance.payload
        super().perform_update(serializer)
        if avant != serializer.instance.payload:
            services.journaliser_config(
                self.request.user, f'demande:{instance.pk}',
                f"Demande d'accord n° {instance.pk} modifiée",
                old=avant, new=serializer.instance.payload)

    @transaction.atomic
    def perform_destroy(self, instance):
        user = self.request.user
        if instance.demandeur_id != user.pk and not user.is_admin_role:
            raise PermissionDenied(
                'Seule la personne qui a fait la demande, ou le Directeur, '
                'peut la supprimer.')
        # APFS44 — même prédicat que le gel du PATCH (ASEC69) : une demande
        # décidée (ou à décision partielle) ne s'efface pas avec sa décision.
        if services.demande_figee(instance):
            raise ConflitEtat('Demande déjà décidée : suppression impossible.')
        services.journaliser_config(
            user, f'demande:{instance.pk}',
            f"Demande d'accord n° {instance.pk} supprimée", old=instance.payload)
        instance.delete()

    @extend_schema(request=SoumettreDemandeSerializer,
                   responses={201: ApprovalRequestSerializer})
    def create(self, request, *args, **kwargs):
        company = request.user.company
        if not hasattr(request.data, 'get'):  # corps JSON non objet (liste…)
            return Response(
                {'detail': 'Le corps doit être un objet.'},
                status=status.HTTP_400_BAD_REQUEST)
        # ENF11 — id illisible : 400 ; id bien formé mais inconnu : 404.
        try:
            type_id = int(request.data.get('request_type'))
        except (TypeError, ValueError):
            return Response(
                {'request_type': ['Entier attendu.']},
                status=status.HTTP_400_BAD_REQUEST)
        req_type = ApprovalRequestType.objects.filter(
            pk=type_id, company=company).first()
        if req_type is None:
            return Response(
                {'detail': 'Type de demande introuvable.'},
                status=status.HTTP_404_NOT_FOUND)
        if not req_type.enabled:  # refus d'ÉTAT : type désactivé
            return Response(
                {'detail': 'Ce type de demande est désactivé.'},
                status=status.HTTP_409_CONFLICT)

        payload = request.data.get('payload') or {}
        if hasattr(payload, 'dict'):  # QueryDict (multipart) -> dict
            payload = payload.dict()
        if isinstance(payload, str):  # envoi avec un fichier : objet en texte
            try:
                payload = json.loads(payload)
            except ValueError:
                payload = None
        if not isinstance(payload, dict):
            return Response(
                {'payload': ['Objet attendu.']},
                status=status.HTTP_400_BAD_REQUEST)
        file = request.FILES.get('file')
        try:
            # Un fichier refusé ne laisse pas une demande sans sa pièce.
            with transaction.atomic():
                req = services.submit_request(
                    request_type=req_type, demandeur=request.user,
                    company=company, payload=payload,
                    has_attachment=bool(file))
                if file:
                    services.attach_file(
                        req, file, user=request.user, company=company)
        except services.ApprovalError as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            self.get_serializer(req).data, status=status.HTTP_201_CREATED)

    def _decider(self, *, approve):
        req = self.get_object()
        note = self.request.data.get('note', '') or ''
        return _reponse_de_decision(
            self, req, req.demandeur_id, approve,
            lambda: services.decide_request(
                req, decider=self.request.user, approve=approve,
                note=note or passe_outre.motif_ecrit(self.request)))

    @extend_schema(request=NoteDecisionSerializer,
                   responses=ApprovalRequestSerializer)
    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        return self._decider(approve=True)

    @extend_schema(request=NoteDecisionSerializer,
                   responses=ApprovalRequestSerializer)
    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        return self._decider(approve=False)

    @extend_schema(request=DemandeInfoSerializer,
                   responses=ApprovalRequestSerializer)
    @action(detail=True, methods=['post'], url_path='demande-info')
    def demande_info(self, request, pk=None):
        """ZCTR8 — demande un complément d'information (motif obligatoire) :
        renvoie la demande à son émetteur SANS la rejeter."""
        req = self.get_object()
        try:
            services.request_more_info(
                req, user=request.user,
                motif=request.data.get('motif', '') or '')
        except services.DecisionInterdite as exc:
            return Response({'detail': str(exc)}, status=403)
        except services.ApprovalError as exc:
            return Response({'detail': str(exc)}, status=400)
        return Response(self.get_serializer(req).data)

    @extend_schema(request=ResoumettreSerializer,
                   responses=ApprovalRequestSerializer)
    @action(detail=True, methods=['post'])
    def resoumettre(self, request, pk=None):
        """ZCTR8 — le demandeur ré-ouvre un cycle après un complément
        d'information demandé (met à jour le payload le cas échéant)."""
        req = self.get_object()
        try:
            services.resoumettre(
                req, demandeur=request.user,
                payload=request.data.get('payload'))
        except services.ApprovalError as exc:
            return Response({'detail': str(exc)}, status=400)
        return Response(self.get_serializer(req).data)


def _peut_deleguer_pour(user, delegant_id):
    """L5 (H5) — une suppléance donne le pouvoir du délégant : la posent, la
    changent et la retirent lui-même ou un administrateur. Un responsable qui
    la posait pour un tiers faisait approuver sa propre demande par un
    complice."""
    return (delegant_id == user.pk
            or getattr(user, 'menu_tier', None) == 'admin')


class _DelegantOuAdmin(BasePermission):
    """Le suppléant et les autres ne font que lire une délégation."""

    message = 'Seul le délégant ou un administrateur peut la modifier.'

    def has_object_permission(self, request, view, obj):
        return _peut_deleguer_pour(request.user, obj.delegant_id)


class ApprovalDelegationViewSet(TenantMixin, viewsets.ModelViewSet):
    """Délégations d'approbation (XKB3). Un employé gère ses propres
    délégations (délégant = lui-même) ; un administrateur peut en créer
    pour un tiers."""
    queryset = ApprovalDelegation.objects.select_related(
        'delegant', 'suppleant').all()
    serializer_class = ApprovalDelegationSerializer
    parser_classes = [JSONParser]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_debut', 'date_fin']

    def get_permissions(self):
        if self.action in ('update', 'partial_update', 'destroy'):
            return [IsAnyRole(), _DelegantOuAdmin()]
        return [IsAnyRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if getattr(user, 'menu_tier', None) not in ('admin', 'responsable'):
            # Palier limité : ne gère que SES délégations (émises ou reçues).
            from django.db.models import Q
            qs = qs.filter(Q(delegant=user) | Q(suppleant=user))
        return qs

    def _exiger_absent(self, delegant_id):
        if not _peut_deleguer_pour(self.request.user, delegant_id):
            raise PermissionDenied(
                'Seule cette personne ou un administrateur peut choisir '
                'son suppléant.')

    def perform_create(self, serializer):
        user = self.request.user
        # Chacun délègue POUR LUI-MÊME ; seul un administrateur pose
        # `delegant` librement. Un tiers est refusé, jamais ramené à soi.
        delegant = serializer.validated_data.get('delegant') or user  # AERR153
        self._exiger_absent(delegant.pk)
        with transaction.atomic():
            ligne = serializer.save(company=user.company, delegant=delegant)
            services.journaliser_delegation(
                user, ligne, 'créé', new=services.resume_delegation(ligne))
        services.prevenir_suppleant_nomme(ligne, par=user)

    def perform_update(self, serializer):
        def nomination(d):
            return d.delegant_id, d.suppleant_id, d.date_debut, d.date_fin

        # La ligne ne se retourne pas vers un autre absent.
        self._exiger_absent(serializer.validated_data.get(
            'delegant', serializer.instance.delegant).pk)
        etat = nomination(serializer.instance)
        avant = services.resume_delegation(serializer.instance)
        with transaction.atomic():
            ligne = serializer.save()
            change = nomination(ligne) != etat
            if change:
                services.journaliser_delegation(
                    self.request.user, ligne, 'modifié',
                    old=avant, new=services.resume_delegation(ligne))
        if change:
            services.prevenir_suppleant_nomme(ligne, par=self.request.user)

    @transaction.atomic
    def perform_destroy(self, instance):
        services.journaliser_delegation(
            self.request.user, instance, 'supprimé',
            old=services.resume_delegation(instance))
        super().perform_destroy(instance)


# ─────────────────────────────────────────────────────────────────────────────
# XPLT4 — Webhook entrant générique par règle (gestion admin : créer,
# rotation, activer/désactiver). Le POST externe lui-même est traité par
# ``public_views.incoming_webhook`` (aucune session).

class IncomingWebhookTriggerViewSet(TenantMixin, viewsets.ModelViewSet):
    """Gestion (admin) des webhooks entrants tokenisés (XPLT4)."""
    queryset = IncomingWebhookTrigger.objects.select_related('rule').all()
    serializer_class = IncomingWebhookTriggerSerializer
    permission_classes = [IsAdminRole]
    parser_classes = [JSONParser]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['date_creation']

    @extend_schema(request=WebhookCreerSerializer,
                   responses={201: IncomingWebhookTriggerSerializer})
    @transaction.atomic
    def create(self, request, *args, **kwargs):
        company = request.user.company
        entree = WebhookCreerSerializer(data=request.data)
        entree.is_valid(raise_exception=True)
        rule_id = entree.validated_data['rule']
        rule = AutomationRule.objects.filter(
            pk=rule_id, company=company).first()
        if rule is None:
            return Response(
                {'detail': 'Règle introuvable.'}, status=404)
        # APAR9 — un webhook ne s'attache qu'à une règle WEBHOOK_INBOUND
        # (refus d'ÉTAT de la règle : 409, le corps était conforme).
        if rule.trigger_type != TriggerType.WEBHOOK_INBOUND:
            return Response(
                {'rule': [WEBHOOK_REGLE_INCOMPATIBLE]}, status=409)
        hmac_secret = entree.validated_data.get('hmac_secret', '') or ''
        existant = IncomingWebhookTrigger.objects.filter(rule=rule).first()
        if existant is not None:
            if hmac_secret:
                # APAR9 — plus d'abandon silencieux du secret fourni.
                return Response({'hmac_secret': [
                    'Cette règle a déjà un webhook : modifiez-le pour '
                    'changer son secret.']}, status=409)
            return Response(
                self.get_serializer(existant).data, status=201)
        trigger = IncomingWebhookTrigger.objects.create(
            rule=rule, company=company, hmac_secret=hmac_secret)
        services.journaliser_config(  # APAR27 — jeton/secret masqués
            request.user, f'webhook:{trigger.pk}', 'Webhook entrant créé',
            new=services.resume_webhook(trigger))
        return Response(  # ALEC38 — l'URL complète, une seule fois
            self._montrer_une_fois(trigger), status=201)

    def _montrer_une_fois(self, trigger):
        return self.get_serializer(
            trigger, context={**self.get_serializer_context(),
                              'montrer_secret': True}).data

    @transaction.atomic
    def perform_update(self, serializer):
        ancien = services.resume_webhook(serializer.instance)
        super().perform_update(serializer)
        services.journaliser_config(  # APAR27
            self.request.user, f'webhook:{serializer.instance.pk}',
            'Webhook entrant modifié', old=ancien,
            new=services.resume_webhook(serializer.instance))

    @transaction.atomic
    def perform_destroy(self, instance):
        pk, ancien = instance.pk, services.resume_webhook(instance)
        super().perform_destroy(instance)
        services.journaliser_config(  # APAR27
            self.request.user, f'webhook:{pk}', 'Webhook entrant supprimé',
            old=ancien)

    @extend_schema(request=None, responses=IncomingWebhookTriggerSerializer)
    @action(detail=True, methods=['post'])
    @transaction.atomic
    def rotate(self, request, pk=None):
        """Régénère le token : l'ancien devient immédiatement invalide."""
        trigger = self.get_object()
        ancien = services.masquer_secret(trigger.token)
        trigger.rotate_token()
        services.journaliser_config(  # APAR27 — jamais le jeton en clair
            request.user, f'webhook:{trigger.pk}',
            'Jeton du webhook entrant régénéré', old=ancien,
            new=services.masquer_secret(trigger.token))
        return Response(self._montrer_une_fois(trigger))  # ALEC38


# ─────────────────────────────────────────────────────────────────────────────
# FG3 — Bibliothèque de modèles d'automatisation (presets sans-code).
# GET uniquement ; lecture tout rôle ; pas de modification.

_VIEWS_AUTOMATION_TEMPLATES_REPONSE = inline_serializer('ViewsAutomationTemplatesReponse', {
    'id': drf_serializers.JSONField(allow_null=True),
    'nom': drf_serializers.JSONField(allow_null=True),
    'description': drf_serializers.JSONField(required=False, allow_null=True),
    'trigger_type': drf_serializers.JSONField(required=False, allow_null=True),
    'trigger_config': drf_serializers.JSONField(required=False, allow_null=True),
    'action_type': drf_serializers.JSONField(required=False, allow_null=True),
    'action_config': drf_serializers.JSONField(required=False, allow_null=True),
}, many=True)


@extend_schema(responses=_VIEWS_AUTOMATION_TEMPLATES_REPONSE)
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier])
def automation_templates(request):
    """Liste les modèles d'automatisation prédéfinis (presets pour le UI).

    Retourne une liste statique de presets. Le frontend peut s'en servir pour
    préremplir le formulaire de création de règle (« Créer depuis un modèle »).
    Aucune règle n'est créée ici : c'est une aide à la saisie, pas une action
    automatique. Lecture seule, palier de l'écran Paramètres."""
    from .templates import AUTOMATION_TEMPLATES
    return Response(AUTOMATION_TEMPLATES)


# ─────────────────────────────────────────────────────────────────────────────
# NTEXT33 — Catalogue de MODÈLES d'automatisation INSTALLABLES (distinct du
# préset ci-dessus qui ne fait que préremplir un formulaire) : installer un
# modèle MATÉRIALISE une VRAIE ``AutomationRule`` prête à activer.

@extend_schema(responses=inline_serializer('ModelesCatalogueReponse', {
    'modeles': drf_serializers.ListField(child=inline_serializer(
        'ModeleCatalogue', {
            'code': drf_serializers.CharField(),
            'nom': drf_serializers.CharField(),
            'description': drf_serializers.CharField(),
            'trigger_type': drf_serializers.CharField(),
            'trigger_config': drf_serializers.JSONField(),
            'requires_approval': drf_serializers.BooleanField(),
            'parametres_requis': drf_serializers.ListField(
                child=drf_serializers.CharField(), required=False),
            'deja_installe': drf_serializers.BooleanField(),
        })),
}))
@api_view(['GET'])
@permission_classes([IsAnyRole])
def modeles_catalogue(request):
    """NTEXT33 — liste les recettes installables + leur état d'installation
    pour la société du demandeur (``deja_installe`` évite un second appel)."""
    from .templates import CATALOGUE_MODELES

    company = request.user.company
    installes = set()
    if company is not None:
        installes = set(
            AutomationRule.objects.filter(
                company=company,
                nom__in=[m['nom'] for m in CATALOGUE_MODELES]
            ).values_list('nom', flat=True))
    return Response({
        'modeles': [
            {**{k: v for k, v in modele.items() if k != 'steps'},
             'deja_installe': modele['nom'] in installes}
            for modele in CATALOGUE_MODELES
        ],
    })


@extend_schema(
    # Corps LIBRE : les clés attendues dépendent de la recette (`code`) —
    # ce sont ses propres `parametres_requis`, voir templates.CATALOGUE_MODELES.
    request=None,
    responses=inline_serializer('InstallerModeleReponse', {
        'rule': AutomationRuleSerializer(),
        'cree': drf_serializers.BooleanField(),
    }))
@api_view(['POST'])
@permission_classes([IsAdminRole])
@transaction.atomic
def installer_modele_catalogue(request, code=None):
    """NTEXT33 — installe la recette ``code`` pour la société du demandeur
    (admin). Corps optionnel : les ``parametres_requis`` de la recette
    (ex. ``{"user_id": 12}`` pour une assignation)."""
    from .templates import ParametreManquant, installer_modele

    try:
        rule, cree = installer_modele(
            request.user.company, code,
            params=request.data if isinstance(request.data, dict) else {})
    except ParametreManquant as exc:
        return Response({'detail': str(exc)}, status=400)
    if rule is None:
        return Response(
            {'detail': f'Modèle « {code} » inconnu du catalogue.'},
            status=404)
    if cree:
        services.journaliser_config(  # APAR27
            request.user, f'regle:{rule.pk}',
            "Recette d'automatisation installée", new=f'{code} → {rule.nom}')
    return Response({
        'rule': AutomationRuleSerializer(rule).data,
        'cree': cree,
    }, status=201 if cree else 200)
