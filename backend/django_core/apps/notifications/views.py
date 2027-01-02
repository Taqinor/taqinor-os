"""N75 — API des notifications, strictement par utilisateur.

TenantMixin scope déjà par société ; on RESTREINT en plus au destinataire
courant pour que personne ne voie les notifications d'autrui. La société ET le
destinataire/utilisateur sont posés côté serveur, jamais lus du corps.
"""
import re as _re

from django.db import transaction
from django.db.models import Case, Func, Q, TextField, Value, When
from django.db.models.functions import Concat
from django.utils import timezone

from drf_spectacular.extensions import OpenApiSerializerExtension
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, OpenApiResponse, extend_schema, extend_schema_view,
    inline_serializer,
)
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import (
    authentication_classes, action, api_view, parser_classes,
    permission_classes,
)
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from authentication.mixins import TenantMixin
from core.conflit_etat import ConflitEtat
from core.champs_stricts import MOTIF_NON_BLANC_SANS_NUL, BooleenStrict, ChaineStricte, entier_ou_400
from core.parametres_requete import choix_ou_400
from core.recherche_fts import ACCENTS, SANS_ACCENTS, sans_accents
from core.viewsets import CompanyScopedModelViewSet
from apps.parametres.views_common import SettingsAuditedMixin, societe_exigee  # ASOC82
from authentication.permissions import (
    IsAdminOrResponsableTier, IsAdminRole, IsAnyRole,
)

from .conservation import RETENTION, terminees_visibles
from .defauts_role import defauts_de
from .models import (
    Annonce,
    Holiday,
    MessageAccueil,
    Notification,
    NotificationPreference,
    NotificationRoutingRule,
    PushSubscription,
    WhatsAppTemplate,
    WorkingHoursConfig,
)
from .gestes import CHOIX_REPORT, choix_de_report, reporter, rouvrir, terminer
from .severity import ACTION_EVENT_TYPES, EN_TETE
from .suivi import noter_ouverture
from .types_evenements import EventType
from .serializers import (
    AnnonceSerializer, EncoreDuesSerializer, HolidaySerializer,
    LectureSerializer,
    MessageAccueilSerializer,
    NotificationPreferenceSerializer, NotificationRoutingRuleSerializer,
    NotificationSerializer, WhatsAppTemplateSerializer,
    WorkingHoursConfigSerializer,
)
from .reglages import regler
from .silence import MOTIF_ADRESSE_PUSH, adresse_push
from .services import (
    acknowledge_annonce, annonce_compliance_report, annonce_recipients,
    annonces_adressees, appareil_connu, cibles_d_annonce, classer_annonce, lecteurs_attendus,
    _is_email_configured, merged_preferences,
    publish_annonce, resolve_vapid_keys, EVENEMENTS_ROUTABLES_CHOIX, set_template_approval_status,
    submit_template_for_approval,
)

import logging

logger = logging.getLogger(__name__)


def _q(nom, type_, description, **kw):
    """ENF8 — paramètre de requête optionnel lu par la vue."""
    return OpenApiParameter(
        nom, type_, OpenApiParameter.QUERY, required=False,
        description=description, **kw)


_DETAIL = inline_serializer('NotificationsDetail', {
    'detail': serializers.CharField(),
})
_OK_UPDATED = inline_serializer('NotificationsToutLu', {
    'updated': serializers.IntegerField(),
    'ids': serializers.ListField(child=serializers.IntegerField()),
})
_UNREAD_COUNT = inline_serializer('NotificationsNonLues', {
    'unread': serializers.IntegerField(),
    'actions': serializers.IntegerField(),
    'infos': serializers.IntegerField(),
    'non_vues': serializers.IntegerField(),
    'a_faire': serializers.IntegerField(),
})
_PREFERENCE_LIGNE = inline_serializer('PreferenceEffective', many=True, fields={
    'event_type': serializers.CharField(),
    'event_label': serializers.CharField(),
    'in_app': serializers.BooleanField(),
    'whatsapp': serializers.BooleanField(),
    'email': serializers.BooleanField(),
    'push': serializers.BooleanField(),
    'routable': serializers.BooleanField(),
    'famille': serializers.CharField(),
    'push_conseille': serializers.BooleanField(),
    'email_conseille': serializers.BooleanField(),
    'obligatoire': serializers.BooleanField(),
    'personnel': serializers.BooleanField(),
    'du_role': serializers.BooleanField(),
    'recues_7_jours': serializers.IntegerField(),
    'jamais_ouverte': serializers.BooleanField(),
})
_PREFERENCE_REQUEST = inline_serializer('PreferenceEcriture', {
    'in_app': BooleenStrict(required=False),
    'whatsapp': BooleenStrict(required=False),
    'email': BooleenStrict(required=False),
    'push': BooleenStrict(required=False),
})


class _ReglageSerializer(serializers.Serializer):
    event_type = serializers.ChoiceField(choices=EventType.values)
    in_app = BooleenStrict(required=False)
    email = BooleenStrict(required=False)
    push = BooleenStrict(required=False)
    defaut = BooleenStrict(required=False)


class _ReglagesSerializer(serializers.Serializer):
    reglages = _ReglageSerializer(many=True, max_length=200)


_PREFERENCE_ID = OpenApiParameter(
    'id', OpenApiTypes.STR, OpenApiParameter.PATH,
    enum=list(EventType.values), description="Clé du type d'événement.")
_BOOL_01 = ['0', '1', 'true', 'false']


# Corps d'écriture d'une règle de routage : seuls les événements ROUTABLES
# (APAR21) sont acceptés ; le schéma de la réponse garde l'énumération complète
# (d'anciennes règles peuvent viser un événement devenu non routable).
class RegleRoutageEcritureSerializer(serializers.Serializer):
    event_type = serializers.ChoiceField(choices=EVENEMENTS_ROUTABLES_CHOIX)
    target_role = serializers.ChoiceField(
        choices=[r for r, _ in NotificationRoutingRule.ROLE_CHOICES],
        required=False, allow_null=True,
        help_text='Rôle ciblé — ou ``target_user`` : au moins un des deux.')
    target_user = serializers.IntegerField(
        required=False, allow_null=True,
        help_text='Utilisateur ciblé — ou ``target_role``.')
    target_company_role = serializers.IntegerField(
        required=False, allow_null=True)
    enabled = serializers.BooleanField(required=False)


class _RegleRoutageCiblePubliee(OpenApiSerializerExtension):
    """ERR-ENF11-FUZZ-NOTIFICATIONS — « cibler soit un rôle, soit un
    utilisateur » (``NotificationRoutingRuleSerializer.validate``) PUBLIÉ au
    corps de création / remplacement : ``{event_type}`` seul passait pour
    conforme et répondait 400. Le PATCH (partiel) n'exige aucune cible.
    Aucune énumération dans les branches (le post-traitement des enums ne
    renomme rien)."""
    target_class = RegleRoutageEcritureSerializer

    def map_serializer(self, auto_schema, direction):
        schema = auto_schema._map_serializer(
            self.target, direction, bypass_extensions=True)
        if direction != 'request':
            return schema
        # Un rôle de la société exclut niveau d'accès et personne (« un seul
        # destinataire ») — création, remplacement et PATCH.
        schema = {**schema, 'not': {
            'required': ['target_company_role'],
            'properties': {'target_company_role': {'type': 'integer'}},
            'anyOf': [
                {'required': ['target_role'],
                 'properties': {'target_role': {'type': 'string', 'minLength': 1}}},
                {'required': ['target_user'],
                 'properties': {'target_user': {'type': 'integer'}}},
            ]}}
        if auto_schema.method == 'PATCH':
            return schema
        return {**schema, 'anyOf': [
            {'properties': {'target_role': {'type': 'string'}},
             'required': ['target_role']},
            {'properties': {'target_user': {'type': 'integer'}},
             'required': ['target_user']},
            {'properties': {'target_company_role': {'type': 'integer'}},
             'required': ['target_company_role']},
        ]}


_REGLE_ROUTAGE_ECRITURE = RegleRoutageEcritureSerializer
_UNREAD_VALEURS = ['1', 'true', 'True']
# Le cloche de l'écran envoie ``unread=0`` pour « toutes » : valeurs « non »
# publiées au schéma, sans filtre (au lieu d'un 400 qui casserait l'écran).
_UNREAD_ENUM = [*_UNREAD_VALEURS, '0', 'false', 'False']
#: Le lien d'UN objet (`?lead=12`, `/visites/12`) : la cloche en fait une ligne.
_LIEN_D_UN_OBJET = _re.compile(r'[=/][^=/?&]*[0-9]')


def nombre_de_lignes(cles_et_liens):
    """SEM-13 — ce que la personne voit : deux notifications de la même
    fiche tiennent en une ligne (`regrouperParFiche`), donc comptent pour une."""
    return len({
        lien if _LIEN_D_UN_OBJET.search(lien or '') else pk
        for pk, lien in cles_et_liens})


# NT-19 — les deux vues de la cloche.
_VUES = ['a_faire', 'info', 'reportees', 'terminees']
_REPORT = inline_serializer('NotificationReport', {
    'report': serializers.ChoiceField(choices=CHOIX_REPORT)})
_REPORTEE = inline_serializer('NotificationReportee', {
    'retour': serializers.DateTimeField()})
_CHOIX_REPORT = inline_serializer('NotificationChoixReport', many=True, fields={
    'report': serializers.ChoiceField(choices=CHOIX_REPORT),
    'libelle': serializers.CharField(),
    'quand': serializers.DateTimeField()})


class _RechercheSansAccents(SearchFilter):
    """NT-34 — « fes » trouve « Fès » : un client ou un numéro."""

    def get_search_terms(self, request):
        return [sans_accents(t) for t in super().get_search_terms(request)]


_TEXTE_CHERCHE = Func(
    Concat('objet', Value(' '), 'phrase', Value(' '), 'title', Value(' '),
           'body', output_field=TextField()),
    Value(ACCENTS), Value(SANS_ACCENTS), function='translate',
    output_field=TextField())


@extend_schema_view(
    list=extend_schema(parameters=[_q(
        'unread', OpenApiTypes.STR, 'Ne garder que les non lues '
        '(``0`` / ``false`` : toutes).', enum=_UNREAD_ENUM),
        _q('vue', OpenApiTypes.STR, 'Une seule vue de la cloche : ce qui '
           'attend un geste, les informations, ce que la personne a reporté '
           '(``programmee_pour`` : le retour), ou ce qui est terminé.',
           enum=_VUES),
        _q('avant', OpenApiTypes.INT, 'La suite de la liste : les lignes plus '
           'anciennes que cette notification.')]),
)
class NotificationViewSet(TenantMixin, viewsets.ReadOnlyModelViewSet):
    """Mes notifications in-app : liste (filtre `unread`), détail, comptage,
    marquage lu / tout lu. Aucune création via l'API (les notifications naissent
    du moteur côté serveur). Lecture/gestion : tout rôle, ses notifications."""
    queryset = Notification.objects.select_related('auteur')
    serializer_class = NotificationSerializer
    permission_classes = [IsAnyRole]
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    filter_backends = [_RechercheSansAccents, OrderingFilter]
    search_fields = ['cherche']
    ordering_fields = ['created_at']

    def get_queryset(self):
        # Scope société (TenantMixin) PUIS destinataire courant : un utilisateur
        # ne voit jamais que ses propres notifications.
        qs = super().get_queryset().filter(recipient=self.request.user)
        # N1 — une notification DIFFÉRÉE (émise hors de la fenêtre de travail
        # de la société) n'existe pas encore pour son destinataire : ni liste,
        # ni compteur, ni « tout marquer comme lu ». Elle apparaît quand le
        # balayage `notifications.livrer_differees` remet ce champ à NULL.
        vue = choix_ou_400(self.request, 'vue', _VUES)
        reportee = Q(programmee_pour__isnull=False, reportee_le__isnull=False)
        if self.action == 'list' and vue == 'reportees':
            qs = qs.filter(reportee)
        elif self.action in ('rouvrir', 'retrieve'):
            qs = qs.filter(reportee | Q(programmee_pour__isnull=True))
        else:
            qs = qs.filter(programmee_pour__isnull=True)
        # Énumération publiée : toute autre valeur -> 400 (lue comme « non »).
        unread = choix_ou_400(self.request, 'unread', _UNREAD_ENUM)
        if unread in ('1', 'true', 'True'):
            qs = qs.filter(read=False)
        if vue in ('a_faire', 'info'):
            a_faire = Q(event_type__in=ACTION_EVENT_TYPES)
            qs = qs.filter(a_faire if vue == 'a_faire' else ~a_faire)
        # ASUP43 — le badge (`unread_count`) et « tout marquer lu » portent sur ce
        # que la LISTE montre : jamais les non-lues archivées par la purge.
        if self.action in (
                'list', 'unread_count', 'mark_all_read', 'marquer_vues'):
            # VX209(c) — `list()` renvoyait TOUT sans borne (croissance sans
            # fin). NT-50 — bornée à la durée de la purge quotidienne, sauf un
            # « à faire » sans suite, qui reste jusqu'à ce qu'il soit fait.
            # Les autres actions (detail, read/unread, read-all) restent SUR
            # LA QUERYSET COMPLÈTE : un lien profond envoyé par email vers une
            # notification plus ancienne doit continuer de fonctionner.
            maintenant = timezone.now()
            if vue == 'terminees':  # NT-20
                gardees = terminees_visibles(maintenant)
            else:
                gardees = Q(terminee_le__isnull=True) & (
                    Q(created_at__gte=maintenant - RETENTION)
                    | Q(event_type__in=ACTION_EVENT_TYPES))
            qs = qs.filter(gardees, archived=False)
        if self.action == 'list':
            qs = self._suite(qs, vue).alias(cherche=_TEXTE_CHERCHE)
        return qs

    def _suite(self, qs, vue):
        """NT-34 — la suite se demande depuis la dernière ligne lue : terminer
        des lignes entre-temps n'en saute aucune (un numéro de page, si).
        L1 — dans « À faire », les clients à rappeler passent d'abord."""
        en_tete = Q(event_type__in=EN_TETE)
        if vue == 'a_faire':
            qs = qs.order_by(Case(When(en_tete, then=0), default=1),
                             '-created_at', '-id')
        avant = entier_ou_400(
            self.request.query_params.get('avant'), 'avant', maxi=2147483647)
        if avant is None:
            return qs
        repere = Notification.objects.filter(
            pk=avant, recipient=self.request.user).first()
        if repere is None:
            return qs.none()
        apres = Q(created_at__lt=repere.created_at) | Q(
            created_at=repere.created_at, pk__lt=repere.pk)
        if vue != 'a_faire':
            return qs.filter(apres)
        if repere.event_type in EN_TETE:
            return qs.filter(~en_tete | apres)
        return qs.filter(~en_tete, apres)

    @extend_schema(responses=_UNREAD_COUNT)
    @action(detail=False, methods=['get'], url_path='unread-count',
            permission_classes=[IsAnyRole])
    def unread_count(self, request):
        from . import severity as severity_module
        ouvertes = self.get_queryset()
        qs = ouvertes.filter(read=False)
        count = qs.count()
        # VX208(b) — deux compteurs distincts : ACTIONS (rouge, badge cloche)
        # vs INFOS (point gris) — un `DIGEST` (ou tout event non-action) ne
        # doit JAMAIS gonfler le badge d'actions. Additif : `unread` reste le
        # total inchangé pour les consommateurs existants.
        a_traiter = [reste for et, *reste in qs.values_list(
            'event_type', 'vue_le', 'pk', 'link')
            if severity_module.is_action(et)]
        actions = len(a_traiter)
        return Response({
            'unread': count, 'actions': actions, 'infos': count - actions,
            # NT-13 — la pastille : les « à faire » non lus et jamais vus, en
            # lignes : « 13 » ne s'ouvre pas sur neuf cartes.
            'non_vues': nombre_de_lignes(
                (pk, lien) for vue, pk, lien in a_traiter if vue is None),
            # NT-19 — toute la vue « À faire », lues comprises : une ligne lue
            # attend toujours son geste.
            'a_faire': nombre_de_lignes(ouvertes.filter(
                event_type__in=ACTION_EVENT_TYPES).values_list('pk', 'link')),
        })

    @extend_schema(request=EncoreDuesSerializer, responses=EncoreDuesSerializer)
    @action(detail=False, methods=['post'], url_path='encore-dues',
            permission_classes=[IsAnyRole])
    def encore_dues(self, request):
        """NT-22 — parmi les notifications affichées par CET appareil, celles
        qui attendent encore : l'appareil retire les autres."""
        entree = EncoreDuesSerializer(data=request.data)
        entree.is_valid(raise_exception=True)
        return Response({'ids': list(self.get_queryset().filter(
            pk__in=entree.validated_data['ids'], read=False,
            terminee_le__isnull=True).values_list('pk', flat=True))})

    @extend_schema(request=None, responses=_OK_UPDATED)
    @action(detail=False, methods=['post'], url_path='vues',
            permission_classes=[IsAnyRole])
    def marquer_vues(self, request):
        """NT-13 — la cloche vient d'être ouverte : la pastille se vide."""
        ids = list(self.get_queryset().filter(
            vue_le__isnull=True).values_list('id', flat=True))
        updated = Notification.objects.filter(
            id__in=ids, recipient=request.user).update(vue_le=timezone.now())
        return Response({'updated': updated, 'ids': ids})

    @extend_schema(request=LectureSerializer, responses=NotificationSerializer)
    @action(detail=True, methods=['post'], url_path='read',
            permission_classes=[IsAnyRole])
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        corps = LectureSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        if corps.validated_data.get('par'):
            noter_ouverture(notif, corps.validated_data['par'])
        if not notif.read:
            notif.read = True
            notif.read_at = timezone.now()
            notif.save(update_fields=['read', 'read_at'])
        return Response(self.get_serializer(notif).data)

    @extend_schema(request=None, responses=NotificationSerializer)
    @action(detail=True, methods=['post'], url_path='unread',
            permission_classes=[IsAnyRole])
    def mark_unread(self, request, pk=None):
        notif = self.get_object()
        if notif.read:
            notif.read = False
            notif.read_at = None
            notif.save(update_fields=['read', 'read_at'])
        return Response(self.get_serializer(notif).data)

    @extend_schema(request=None, responses=NotificationSerializer)
    @action(detail=True, methods=['post'], url_path='terminer',
            permission_classes=[IsAnyRole])
    def terminer(self, request, pk=None):
        """NT-20 — fait : la ligne quitte la cloche (sans être supprimée)."""
        notif = self.get_object()
        terminer(self.get_queryset().filter(pk=notif.pk))
        notif.refresh_from_db()
        return Response(self.get_serializer(notif).data)

    @extend_schema(request=None, responses=NotificationSerializer)
    @action(detail=True, methods=['post'], url_path='rouvrir',
            permission_classes=[IsAnyRole])
    def rouvrir(self, request, pk=None):
        """NT-20 — annule « Terminé » ou « Reporter »."""
        notif = self.get_object()
        rouvrir(notif)
        return Response(self.get_serializer(notif).data)

    @extend_schema(request=None, responses=_CHOIX_REPORT)
    @action(detail=False, methods=['get'], url_path='choix-de-report',
            pagination_class=None, filter_backends=[],
            permission_classes=[IsAnyRole])
    def choix_de_report(self, request):
        """NT-20 — les reports offerts maintenant, avec leur heure."""
        return Response([
            {'report': c, 'libelle': libelle, 'quand': quand}
            for c, libelle, quand in choix_de_report(request.user.company)])

    @extend_schema(request=_REPORT, responses=_REPORTEE)
    @action(detail=True, methods=['post'], url_path='reporter',
            permission_classes=[IsAnyRole])
    def reporter(self, request, pk=None):
        """NT-20 — la ligne disparaît et revient, comme neuve, à l'heure dite."""
        notif = self.get_object()
        corps = type(_REPORT)(data=request.data)
        corps.is_valid(raise_exception=True)
        retour = reporter(notif, corps.validated_data['report'])
        if retour is None:
            # L'heure qu'il est s'y oppose, pas le corps : 409.
            raise ConflitEtat(
                {'report': ["Ce report n'est plus possible aujourd'hui."]})
        return Response({'retour': retour})

    @extend_schema(request=None, responses=_OK_UPDATED)
    @action(detail=False, methods=['post'], url_path='read-all',
            permission_classes=[IsAnyRole])
    def mark_all_read(self, request):
        # VX208(c) — capture les ids AVANT la mise à jour : un « Annuler »
        # exact restaure PRÉCISÉMENT ces notifications (pas « toutes les non
        # lues au moment du clic », qui pourrait en inclure de nouvelles
        # arrivées entre-temps). `read-all` cesse d'être irréversible.
        ids = list(
            self.get_queryset().filter(read=False).values_list('id', flat=True))
        now = timezone.now()
        updated = self.get_queryset().filter(id__in=ids).update(
            read=True, read_at=now)
        return Response({'updated': updated, 'ids': ids})


@extend_schema_view(
    list=extend_schema(responses=_PREFERENCE_LIGNE),
    update=extend_schema(
        parameters=[_PREFERENCE_ID], request=_PREFERENCE_REQUEST,
        responses=NotificationPreferenceSerializer),
    partial_update=extend_schema(
        parameters=[_PREFERENCE_ID], request=_PREFERENCE_REQUEST,
        responses=NotificationPreferenceSerializer),
)
class NotificationPreferenceViewSet(TenantMixin, viewsets.ViewSet):
    """Préférences de canaux par événement, propres à l'utilisateur courant.

    GET liste les préférences EFFECTIVES de tous les événements (défauts +
    lignes stockées). PUT/PATCH met à jour celle d'un événement (upsert). On ne
    fabrique pas de viewset CRUD complet : l'UI manipule une grille événement ×
    canaux."""
    permission_classes = [IsAnyRole]
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    serializer_class = NotificationPreferenceSerializer

    def list(self, request):
        return Response(merged_preferences(request.user))

    def update(self, request, pk=None):
        """Upsert d'une préférence pour `pk` = clé d'événement."""
        return self._upsert(request, pk)

    def partial_update(self, request, pk=None):
        return self._upsert(request, pk)

    def _upsert(self, request, event_type):
        if event_type not in EventType.values:
            return Response(
                {'detail': "Type d'événement inconnu."},
                status=status.HTTP_400_BAD_REQUEST)
        # CI #997 fuzz : vrais booléens JSON seuls (``{}`` était lu « vrai »).
        corps = type(_PREFERENCE_REQUEST)(data=request.data)
        corps.is_valid(raise_exception=True)
        pref, _ = NotificationPreference.objects.get_or_create(
            user=request.user, event_type=event_type,
            # Les canaux que la personne n'a pas touchés gardent leur défaut.
            defaults={'company': request.user.company,
                      **defauts_de(request.user, event_type)})
        # Société toujours alignée côté serveur sur celle de l'utilisateur.
        if pref.company_id != request.user.company_id:
            pref.company = request.user.company
        for field, valeur in corps.validated_data.items():
            pref.__dict__[field] = valeur
        pref.save()
        return Response(NotificationPreferenceSerializer(pref).data)

    @extend_schema(request=_ReglagesSerializer, responses=_PREFERENCE_LIGNE)
    @action(detail=False, methods=['post'],
            permission_classes=[IsAnyRole])
    def lot(self, request):
        """NT-30 — plusieurs réglages en un geste ; rend la liste à jour."""
        corps = _ReglagesSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        regler(request.user, corps.validated_data['reglages'])
        return Response(merged_preferences(request.user))


@extend_schema_view(list=extend_schema(parameters=[
    _q('event_type', OpenApiTypes.STR, "Type d'événement."),
    _q('enabled', OpenApiTypes.STR, 'Règles actives ou non.',
       enum=_BOOL_01)]),
    create=extend_schema(
        request=_REGLE_ROUTAGE_ECRITURE,
        responses={201: NotificationRoutingRuleSerializer}),
    update=extend_schema(request=_REGLE_ROUTAGE_ECRITURE),
    partial_update=extend_schema(request=_REGLE_ROUTAGE_ECRITURE))
class NotificationRoutingRuleViewSet(SettingsAuditedMixin, TenantMixin,
                                     viewsets.ModelViewSet):
    """FG4 — CRUD des règles de routage de notifications (admin uniquement).

    Lecture : palier de l'écran Paramètres (admin/responsable). Écriture : admin
    seulement (créer, modifier, supprimer les règles).
    Tout est scopé à la société (TenantMixin). company est posée côté serveur."""
    audit_section, audit_libelle = 'notifications', 'Règle de routage'  # ASOC82
    queryset = NotificationRoutingRule.objects.all()
    serializer_class = NotificationRoutingRuleSerializer
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    READ_ACTIONS = ['list', 'retrieve']

    def get_permissions(self):
        if self.action in self.READ_ACTIONS:
            return [IsAdminOrResponsableTier()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset().select_related(
            'target_user', 'target_company_role')
        event_type = self.request.query_params.get('event_type')
        if event_type:
            qs = qs.filter(event_type=event_type)
        enabled = choix_ou_400(self.request, 'enabled', _BOOL_01)
        if enabled in _BOOL_01:
            qs = qs.filter(enabled=enabled in ('1', 'true'))
        return qs


# ─────────────────────────────────────────────────────────────────────────────
# N92 — Web push (PWA). Endpoints d'opt-in par appareil. company + user sont
# TOUJOURS posés côté serveur (jamais lus du corps). La clé publique VAPID est
# publique par nature (exposée au navigateur) ; les autres routes exigent un
# utilisateur authentifié.

@extend_schema_view(
    list=extend_schema(responses=WorkingHoursConfigSerializer),
    update=extend_schema(
        parameters=[OpenApiParameter(
            'id', OpenApiTypes.STR, OpenApiParameter.PATH)],
        request=WorkingHoursConfigSerializer,
        responses=WorkingHoursConfigSerializer),
    partial_update=extend_schema(
        parameters=[OpenApiParameter(
            'id', OpenApiTypes.STR, OpenApiParameter.PATH)],
        request=WorkingHoursConfigSerializer,
        responses=WorkingHoursConfigSerializer),
)
class WorkingHoursConfigViewSet(SettingsAuditedMixin, mixins.UpdateModelMixin,
                                viewsets.ViewSet):
    """FG5 — Config des jours ouvrés : GET (lecture) + PUT/PATCH (upsert).

    Singleton par société : GET renvoie la config effective (défauts si absente).
    PUT/PATCH crée ou met à jour la ligne de la société courante.
    Lecture : tout rôle. Écriture : admin seulement. company posée côté serveur.
    Pas de TenantMixin (ViewSet sans queryset) : scoping manuel via request.user.company."""
    permission_classes = [IsAnyRole]
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    serializer_class = WorkingHoursConfigSerializer
    audit_section, audit_libelle = 'notifications', 'Jours ouvrés'  # ASOC82

    def _get_or_default_data(self, company):
        cfg = WorkingHoursConfig.objects.filter(company=company).first()
        if cfg is not None:
            return WorkingHoursConfigSerializer(cfg).data
        return {
            'id': None,
            'working_days': WorkingHoursConfig.DEFAULT_WORKING_DAYS,
            'hours_per_day': '8.00',
            'updated_at': None,
        }

    def list(self, request):
        return Response(self._get_or_default_data(request.user.company))

    def update(self, request, pk=None):
        return self._upsert(request)

    def partial_update(self, request, pk=None):
        return self._upsert(request)

    def _upsert(self, request):
        if not IsAdminRole().has_permission(request, self):
            return Response(
                {'detail': 'Réservé aux administrateurs.'},
                status=status.HTTP_403_FORBIDDEN)
        company = societe_exigee(request)
        cfg, _ = WorkingHoursConfig.objects.get_or_create(
            company=company,
            defaults={'working_days': WorkingHoursConfig.DEFAULT_WORKING_DAYS})
        serializer = WorkingHoursConfigSerializer(
            cfg, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)  # ASOC82 — SettingsAuditLog
        return Response(serializer.data)


@extend_schema_view(list=extend_schema(parameters=[
    _q('year', OpenApiTypes.INT, 'Année : fériés de cette année ou récurrents.')]))
class HolidayViewSet(SettingsAuditedMixin, TenantMixin, viewsets.ModelViewSet):
    """FG5 — CRUD des jours fériés, scopé à la société courante.

    Lecture : tout rôle. Écriture/Suppression : admin seulement.
    company posée côté serveur dans perform_create.
    Filtre optionnel : ?year=2025 pour n'obtenir que les fériés actifs en 2025
    (date.year == 2025 OU recurrent_annuel)."""
    audit_section, audit_libelle = 'notifications', 'Jour férié'  # TP-07
    queryset = Holiday.objects.all()
    serializer_class = HolidaySerializer
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    READ_ACTIONS = ['list', 'retrieve']

    def get_permissions(self):
        if self.action in self.READ_ACTIONS:
            return [IsAnyRole()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        # ``year`` est un entier au schéma : illisible -> 400 (ignoré avant).
        brut = self.request.query_params.get('year')
        if brut is not None and not brut.strip():
            # ``?year=`` vide : le schéma publie un entier (ENF11).
            raise serializers.ValidationError({'year': ['Entier attendu.']})
        yr = entier_ou_400(brut, 'year')
        if yr is not None:
            # ERR-ENF11-FUZZ-NOTIFICATIONS — une année hors 1..9999 (ex.
            # 10**20) faisait lever OverflowError (500) : traitée comme un
            # paramètre illisible, c'est-à-dire ignorée.
            if 1 <= yr <= 9999:
                from django.db.models import Q
                qs = qs.filter(Q(date__year=yr) | Q(recurrent_annuel=True))
        return qs


class _DecisionGabaritSerializer(serializers.Serializer):
    """Corps de ``decision`` : statut valide, motif = vraie chaîne (un nombre
    ou un booléen était accepté puis stocké tel quel)."""
    statut_approbation = serializers.ChoiceField(
        choices=list(WhatsAppTemplate.StatutApprobation.values))
    motif_rejet = ChaineStricte(required=False, allow_blank=True)


@extend_schema_view(list=extend_schema(parameters=[
    _q('statut_approbation', OpenApiTypes.STR, "Statut d'approbation.",
       enum=list(WhatsAppTemplate.StatutApprobation.values)),
    _q('groupe', OpenApiTypes.STR, 'Groupe de gabarits.')]))
class WhatsAppTemplateViewSet(SettingsAuditedMixin, TenantMixin,
                              viewsets.ModelViewSet):
    """XMKT25 — Registre des gabarits BSP + cycle d'approbation Meta.

    Lecture : tout rôle (pour la sélection dans une campagne). Écriture
    (créer/soumettre/décider) : admin seulement. company posée côté serveur.
    Une campagne ne peut choisir qu'un gabarit `statut_approbation=approuve`
    (appliqué côté service `approved_templates_for`, pas ici — ce viewset gère
    le registre lui-même)."""
    audit_section, audit_libelle = 'notifications', 'Gabarit WhatsApp'  # TP-07
    queryset = WhatsAppTemplate.objects.all()
    serializer_class = WhatsAppTemplateSerializer
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    READ_ACTIONS = ['list', 'retrieve']

    def get_permissions(self):
        if self.action in self.READ_ACTIONS:
            return [IsAnyRole()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        statut = choix_ou_400(
            self.request, 'statut_approbation',
            list(WhatsAppTemplate.StatutApprobation.values))
        if statut:
            qs = qs.filter(statut_approbation=statut)
        groupe = self.request.query_params.get('groupe')
        if groupe:
            qs = qs.filter(groupe=groupe)
        return qs

    def _tracer_statut(self, tpl, avant):
        if tpl.statut_approbation != avant:
            self._journaliser(
                tpl.pk, 'modifié', nom=f' « {tpl.name} »',
                old=f'statut_approbation={avant}',
                new=f'statut_approbation={tpl.statut_approbation}')

    @extend_schema(request=None, responses=WhatsAppTemplateSerializer)
    @action(detail=True, methods=['post'], url_path='submit')
    def submit(self, request, pk=None):
        """Soumet le gabarit à l'approbation Meta (gated, no-op sans jeton)."""
        tpl = self.get_object()
        avant = tpl.statut_approbation
        submit_template_for_approval(tpl, user=request.user)
        tpl.refresh_from_db()
        self._tracer_statut(tpl, avant)
        return Response(self.get_serializer(tpl).data)

    @extend_schema(
        request=_DecisionGabaritSerializer,
        responses={200: WhatsAppTemplateSerializer, 400: _DETAIL})
    @action(detail=True, methods=['post'], url_path='decision')
    def decision(self, request, pk=None):
        """Saisie manuelle du statut d'approbation (retour Meta Business Manager).

        Corps : { statut_approbation: 'approuve'|'rejete', motif_rejet? }."""
        tpl = self.get_object()
        avant = tpl.statut_approbation
        corps = _DecisionGabaritSerializer(data=request.data)
        if not corps.is_valid():
            return Response(
                {'detail': "Statut d'approbation invalide."},
                status=status.HTTP_400_BAD_REQUEST)
        set_template_approval_status(
            tpl, corps.validated_data['statut_approbation'],
            motif_rejet=corps.validated_data.get('motif_rejet', ''))
        tpl.refresh_from_db()
        self._tracer_statut(tpl, avant)
        return Response(self.get_serializer(tpl).data)


_LIGNE_LECTURE = {
    'user_id': serializers.IntegerField(),
    'username': serializers.CharField(),
    'nom': serializers.CharField(),
}
_CONFORMITE = inline_serializer('AnnonceConformite', {
    'lus': inline_serializer('AnnonceConformiteLu', {
        **_LIGNE_LECTURE, 'date_lecture': serializers.DateTimeField(),
    }, many=True),
    'manquants': inline_serializer(
        'AnnonceConformiteManquant', _LIGNE_LECTURE, many=True),
    'total_cibles': serializers.IntegerField(),
})


# Actions ouvertes à tout rôle (module-level : la garde check_action_permission_override
# lit les constantes de module pour voir que accuser_lecture n'atteint pas le repli admin).
_ANNONCE_ANY_ROLE_ACTIONS = ['list', 'retrieve', 'accuser_lecture']


@extend_schema_view(list=extend_schema(parameters=[
    _q('active', OpenApiTypes.STR, 'Publiées et non expirées seulement.',
       enum=['1', 'true', 'True']),
    _q('epinglee', OpenApiTypes.STR, 'Annonces épinglées ou non.',
       enum=_BOOL_01)]))
class AnnonceViewSet(TenantMixin, viewsets.ModelViewSet):
    """XKB5 — Annonces internes ciblées et programmées.

    Lecture : tout rôle (dashboard + écran annonces). Écriture (créer/publier/
    modifier/supprimer) : admin seulement. company + auteur posés côté serveur.
    `?active=1` restreint aux annonces publiées et non expirées (pour le
    bandeau/carte du dashboard)."""
    queryset = Annonce.objects.select_related('auteur').prefetch_related(
        'cible_roles', 'cible_personnes')
    serializer_class = AnnonceSerializer
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    READ_ACTIONS = ['list', 'retrieve']
    # accuser_lecture : « J'ai lu et compris » est ouvert à tout rôle
    # destinataire — seules création/édition/publication/conformité restent
    # réservées à l'admin (voir docstrings des actions ci-dessous).

    def get_permissions(self):
        if self.action in _ANNONCE_ANY_ROLE_ACTIONS:
            return [IsAnyRole()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        active = choix_ou_400(self.request, 'active', _UNREAD_VALEURS)
        # NT-52 — on ne lit que ce qui nous est adressé ; l'administrateur
        # garde la liste entière dans les paramètres (sans ``active``).
        if active or not self.request.user.is_admin_role:
            qs = annonces_adressees(qs, self.request.user)
        if active:
            now = timezone.now()
            from django.db.models import Q
            qs = qs.filter(publiee=True).filter(
                Q(date_expiration__isnull=True) | Q(date_expiration__gt=now))
        epinglee = choix_ou_400(self.request, 'epinglee', _BOOL_01)
        if epinglee in _BOOL_01:
            qs = qs.filter(epinglee=epinglee in ('1', 'true'))
        # Une lecture seulement : après une écriture, les comptes sont relus.
        if self.action in self.READ_ACTIONS:
            qs = qs.prefetch_related('lectures')
        return qs

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company, auteur=self.request.user)

    def perform_update(self, serializer):
        """Seul un brouillon se corrige : une annonce publiée se remplace."""
        with transaction.atomic():
            # La ligne est verrouillée : le balayage ne publie pas entre le
            # contrôle et l'écriture.
            if Annonce.objects.select_for_update().filter(
                    pk=serializer.instance.pk).values_list(
                        'publiee', flat=True).first():
                raise ConflitEtat(
                    'Une annonce publiée ne se corrige pas : écrivez-en une '
                    'nouvelle.')
            super().perform_update(serializer)

    def perform_destroy(self, instance):
        classer_annonce(instance)
        super().perform_destroy(instance)

    @extend_schema(request=None, responses=AnnonceSerializer)
    @action(detail=True, methods=['post'], url_path='publier')
    def publier(self, request, pk=None):
        """Publie immédiatement l'annonce (idempotent si déjà publiée)."""
        annonce = self.get_object()
        if not annonce.publiee and annonce.is_expiree():
            raise ConflitEtat(
                'Le dernier jour est passé : corrigez-le avant de publier.')
        if not annonce.publiee and not annonce_recipients(annonce).exists():
            return Response({'detail': (
                'Personne ne correspond à cette cible : rien n’a été publié.')},
                status=status.HTTP_409_CONFLICT)
        publish_annonce(annonce)
        annonce.refresh_from_db()
        return Response(self.get_serializer(annonce).data)

    @extend_schema(responses=inline_serializer('CiblesAnnonce', {
        'roles': inline_serializer('CibleRole', many=True, fields={
            'id': serializers.IntegerField(), 'nom': serializers.CharField(),
            'nombre': serializers.IntegerField()}),
        'personnes': inline_serializer('CiblePersonne', many=True, fields={
            'id': serializers.IntegerField(),
            'nom': serializers.CharField()})}))
    @action(detail=False, methods=['get'], url_path='cibles',
            pagination_class=None, filter_backends=[])
    def cibles(self, request):
        """NT-53 — les rôles et les personnes qui recevraient l'annonce."""
        return Response(cibles_d_annonce(request.user.company))

    @extend_schema(responses=inline_serializer(
        'AnnonceNombreDestinataires', {'nombre': serializers.IntegerField()}))
    @action(detail=True, methods=['get'], url_path='nombre-destinataires',
            permission_classes=[IsAdminRole])
    def nombre_destinataires(self, request, pk=None):
        """Combien de personnes la publication préviendrait : sans l'auteur,
        le même compte que « Ont lu » et « N'ont pas lu »."""
        return Response({'nombre': len(lecteurs_attendus(self.get_object()))})

    # ── XKB6 — Accusé de lecture obligatoire + rapport de conformité ────────

    @extend_schema(request=None, responses=inline_serializer(
        'AnnonceAccuseLecture', {'lu': serializers.BooleanField()}))
    @action(detail=True, methods=['post'], url_path='accuser-lecture',
            permission_classes=[IsAnyRole])
    def accuser_lecture(self, request, pk=None):
        """« J'ai lu et compris » — tout rôle destinataire peut confirmer."""
        annonce = self.get_object()
        acknowledge_annonce(annonce, request.user)
        return Response({'lu': True})

    @extend_schema(responses=_CONFORMITE)
    @action(detail=True, methods=['get'], url_path='conformite')
    def conformite(self, request, pk=None):
        """Rapport de conformité : qui a confirmé, quand, qui manque (admin)."""
        annonce = self.get_object()
        return Response(annonce_compliance_report(annonce))


@extend_schema_view(create=extend_schema(responses={
    201: MessageAccueilSerializer, 400: OpenApiTypes.OBJECT}))
class MessageAccueilViewSet(CompanyScopedModelViewSet):
    """MSGACC1 — message d'accueil posé par un responsable/admin pour UN
    employé, affiché en plein écran à sa PREMIÈRE ouverture de l'ERP à partir
    de ``visible_a_partir_de``. CE N'EST PAS UNE NOTIFICATION (voir la
    docstring du modèle) : aucun canal, aucun EventType.

    - ``a-lire`` (tout rôle) : mes messages dus et non lus (destinataire =
      moi), le plus ancien d'abord — c'est le SEUL endpoint que consomme la
      modale d'accueil.
    - ``lu`` (tout rôle, réservé au DESTINATAIRE) : idempotent.
    - Création : réservée au palier Responsable/Admin
      (``IsAdminOrResponsableTier``) ; ``company``/``auteur`` posés côté
      serveur.
    - ``list`` (écran de gestion) : mes messages envoyés, ou ceux de toute la
      société pour un Responsable/Admin.
    - Suppression : auteur ou Responsable/Admin, UNIQUEMENT si non lu.
    Aucune mise à jour (PUT/PATCH) : un message d'accueil s'envoie ou se
    supprime, il ne se corrige pas après coup."""
    queryset = MessageAccueil.objects.select_related('destinataire', 'auteur')
    serializer_class = MessageAccueilSerializer
    http_method_names = ['get', 'post', 'delete', 'head', 'options']
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    ANY_ROLE_ACTIONS = ['list', 'retrieve', 'a_lire', 'lu']

    def get_permissions(self):
        # Patron d'or (check_action_permission_override) : branchements
        # explicites par action, puis TOUJOURS le repli ``super()`` — jamais
        # une liste par défaut qui rendrait morte une permission déclarée.
        if self.action in self.ANY_ROLE_ACTIONS:
            return [IsAnyRole()]
        if self.action in ('create', 'destroy'):
            return [IsAdminOrResponsableTier()]
        return super().get_permissions()

    def _est_admin_ou_responsable(self, request):
        return IsAdminOrResponsableTier().has_permission(request, self)

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == 'a_lire':
            now = timezone.now()
            return qs.filter(
                destinataire=self.request.user,
                visible_a_partir_de__lte=now,
                lu_le__isnull=True,
            )
        if self.action == 'lu':
            # Réservé au destinataire : jamais l'auteur ni un admin ne
            # peuvent poser `lu_le` à la place de l'intéressé. ENF49
            # (api-fuzz-full 42128456456, jqs8zO) : le message que l'appelant
            # VOIT (auteur, ou Responsable/Admin) répondait 404 « introuvable »
            # juste après sa création → visible ici, refusé en 403 dans
            # ``lu`` ; un collègue qui ne le voit pas garde le 404.
            from django.db.models import Q
            if self._est_admin_ou_responsable(self.request):
                return qs
            return qs.filter(Q(destinataire=self.request.user)
                             | Q(auteur=self.request.user))
        if self._est_admin_ou_responsable(self.request):
            # Écran de gestion — un Responsable/Admin voit toute la société.
            return qs
        return qs.filter(auteur=self.request.user)

    def perform_create(self, serializer):
        serializer.save(
            company=self.request.user.company, auteur=self.request.user)

    @extend_schema(responses=inline_serializer('MessagesAccueilALire', {
        'messages': inline_serializer('MessageAccueilALire', {
            'id': serializers.IntegerField(),
            'auteur_nom': serializers.CharField(allow_null=True),
            'visible_a_partir_de': serializers.DateTimeField(),
            'corps': serializers.CharField(),
        }, many=True),
    }))
    @action(detail=False, methods=['get'], url_path='a-lire')
    def a_lire(self, request):
        messages = [
            {
                'id': m.id,
                'auteur_nom': m.auteur.username if m.auteur_id else None,
                'visible_a_partir_de': m.visible_a_partir_de,
                'corps': m.corps,
            }
            for m in self.get_queryset().order_by('visible_a_partir_de', 'id')
        ]
        return Response({'messages': messages})

    @extend_schema(request=None, responses={
        200: MessageAccueilSerializer,
        403: OpenApiResponse(
            description="Message visible mais réservé à son destinataire."),
    })
    @action(detail=True, methods=['post'], url_path='lu')
    def lu(self, request, pk=None):
        message = self.get_object()
        if message.destinataire_id != request.user.id:
            return Response(
                {'detail': 'Seul le destinataire peut marquer ce message lu.'},
                status=status.HTTP_403_FORBIDDEN)
        if message.lu_le is None:
            message.lu_le = timezone.now()
            message.save(update_fields=['lu_le'])
        return Response(self.get_serializer(message).data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        est_admin = self._est_admin_ou_responsable(request)
        if instance.auteur_id != request.user.id and not est_admin:
            return Response(
                {'detail': "Réservé à l'auteur ou à un responsable/admin."},
                status=status.HTTP_403_FORBIDDEN)
        if instance.lu_le is not None:
            # ENF11 : refus d'ÉTAT (message déjà lu) -> 409, jamais un 400.
            raise ConflitEtat(
                'Ce message a déjà été lu — suppression impossible.')
        return super().destroy(request, *args, **kwargs)


# ─────────────────────────────────────────────────────────────────────────────
# FG5 — Endpoint de vérification des helpers de calendrier.

@extend_schema(
    # ERR-ENF11-FUZZ-NOTIFICATIONS — ``?date=`` vide vaut « aujourd'hui » (la
    # vue le lit ainsi) : le schéma publie « date ou vide », pas ``date`` seul.
    parameters=[_q('date', {'anyOf': [
        {'type': 'string', 'format': 'date'},
        {'type': 'string', 'maxLength': 0}]},
        "Date AAAA-MM-JJ, ou vide (défaut : aujourd'hui).")],
    responses=inline_serializer('CalendrierOuvre', {
        'date': serializers.DateField(),
        'is_jour_ouvre': serializers.BooleanField(),
        'prochain_jour_ouvre': serializers.DateField(),
    }))
@api_view(['GET'])
@permission_classes([IsAnyRole])
def calendar_check(request):
    """FG5 — Diagnostic rapide : renvoie is_jour_ouvre pour la date demandée.

    Query param : ?date=2025-01-01 (défaut : aujourd'hui).
    Utile pour les tests d'intégration et le débogage de la config."""
    from datetime import date as _date
    from .calendar_utils import is_jour_ouvre, prochain_jour_ouvre
    date_str = request.query_params.get('date', '')
    try:
        # ``fromisoformat`` lit aussi « 20250101 » ou « 2025-W01-1 » : le schéma
        # (``format: date``) n'accepte que AAAA-MM-JJ.
        if date_str and not _re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', date_str):
            raise ValueError(date_str)
        d = _date.fromisoformat(date_str) if date_str else _date.today()
    except ValueError:
        return Response({'detail': 'Format de date invalide. Utilisez YYYY-MM-DD.'},
                        status=status.HTTP_400_BAD_REQUEST)
    company = request.user.company
    ouvre = is_jour_ouvre(d, company)
    next_ouvre = prochain_jour_ouvre(d, company)
    return Response({
        'date': d.isoformat(),
        'is_jour_ouvre': ouvre,
        'prochain_jour_ouvre': next_ouvre.isoformat(),
    })


# ─────────────────────────────────────────────────────────────────────────────

@extend_schema(responses={
    200: inline_serializer('CleVapid', {'public_key': serializers.CharField()}),
    403: _DETAIL,  # politique réseau de la société (middleware)
})
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
def vapid_public_key(request):
    """Clé publique VAPID pour l'abonnement côté navigateur.

    Publique par nature. Chaîne vide tant que rien n'est configuré → le front
    sait alors que le push n'est pas disponible (NO-OP). Avec l'auto-génération
    (N109), renvoie la clé publique du singleton VAPID si aucune clé d'env."""
    return Response({'public_key': resolve_vapid_keys()[0]})


#: ENF11 (nocturne 15/10) — non blanc ET sans caractère nul : DRF refuse le nul
#: dans tout texte, le motif publié (et appliqué par RegexField) le dit aussi.
_NON_VIDE = MOTIF_NON_BLANC_SANS_NUL


class RegexField(ChaineStricte, serializers.RegexField):
    """``RegexField`` qui refuse les non-chaînes (400, pas de coercition)."""


class _PushKeysSerializer(serializers.Serializer):
    p256dh = RegexField(_NON_VIDE, max_length=255)
    auth = RegexField(_NON_VIDE, max_length=255)


class _PushSubscribeSerializer(serializers.Serializer):
    """Corps de ``push/subscribe/`` (format PushManager). ``keys`` peut être
    remplacé par ``p256dh``/``auth`` à plat (compat. historique). Un corps qui
    n'est pas un objet, ou des champs non-chaînes, répondent 400 (ils
    levaient AttributeError → 500)."""
    endpoint = RegexField(_NON_VIDE, max_length=1000)
    keys = _PushKeysSerializer(required=False)
    p256dh = RegexField(_NON_VIDE, required=False, max_length=255)
    auth = RegexField(_NON_VIDE, required=False, max_length=255)

    def validate(self, attrs):
        keys = attrs.get('keys') or {}
        p256dh = keys.get('p256dh') or attrs.get('p256dh')
        auth = keys.get('auth') or attrs.get('auth')
        if not p256dh or not auth:
            raise serializers.ValidationError('Abonnement push incomplet.')
        return {'endpoint': attrs['endpoint'], 'p256dh': p256dh, 'auth': auth}


class _EtatCanauxSerializer(serializers.Serializer):
    endpoint = serializers.CharField(
        required=False, allow_blank=True, max_length=1000)


class _PushUnsubscribeSerializer(serializers.Serializer):
    endpoint = RegexField(_NON_VIDE, max_length=1000)


_PUSH_SUBSCRIBE = inline_serializer('PushSubscribeRequest', {
    'endpoint': RegexField(MOTIF_ADRESSE_PUSH, max_length=1000),
    'keys': inline_serializer('PushSubscribeKeys', {
        'p256dh': RegexField(_NON_VIDE, max_length=255),
        'auth': RegexField(_NON_VIDE, max_length=255),
    }),
})


@extend_schema(request=_PUSH_SUBSCRIBE, responses={
    201: inline_serializer('PushSubscribed', {'id': serializers.IntegerField()}),
    400: _DETAIL,
})
@api_view(['POST'])
@permission_classes([IsAnyRole])
@parser_classes([JSONParser])  # ENF8 (D2) — aucun upload
def push_subscribe(request):
    """Enregistre (upsert) l'abonnement push de l'appareil courant.

    Corps attendu : { endpoint, keys: { p256dh, auth } } (format PushManager).
    company + user sont FORCÉS sur l'utilisateur courant. Idempotent par
    endpoint : un ré-abonnement met simplement à jour les clés."""
    corps = _PushSubscribeSerializer(data=request.data)
    if not corps.is_valid():
        return Response(
            {'detail': 'Abonnement push incomplet.'},
            status=status.HTTP_400_BAD_REQUEST)
    endpoint = corps.validated_data['endpoint'].strip()
    if not adresse_push(endpoint):
        return Response(
            {'detail': 'Adresse de notification refusée.'},
            status=status.HTTP_400_BAD_REQUEST)
    p256dh = corps.validated_data['p256dh'].strip()
    auth = corps.validated_data['auth'].strip()
    sub, _created = PushSubscription.objects.update_or_create(
        endpoint=endpoint,
        defaults={
            'company': request.user.company,
            'user': request.user,
            'p256dh': p256dh,
            'auth': auth,
        })
    return Response({'id': sub.id}, status=status.HTTP_201_CREATED)


@extend_schema(responses=inline_serializer('AttentionSummary', {
    'approbations': serializers.IntegerField(),
}))
@api_view(['GET'])
@permission_classes([IsAnyRole])
def attention_summary(request):
    """VX207 — décompte canonique UNIQUE des approbations décidables pour l'utilisateur courant.

    Lu par ``useApprobationsCount`` (badge de la barre, en-tête « Ma file », cloche) : le nombre de
    lignes décidables de la boîte (``reporting.approbations_droits``, jamais recompté ici).
    ASUP64 (D-ASUP-7 = retirer) — ``actions_dues``/``en_retard``/``aujourdhui``/``mentions_non_lues``
    retirés : aucun lecteur ; « Ma file » (``records.views.ActivityViewSet.ma_file``) compte déjà les paniers
    d'à-faire à l'écran."""
    nb_approbations = 0
    company = request.user.company if request.user.company_id else None
    if company is not None:
        try:
            from apps.reporting import approbations_droits
            nb_approbations = approbations_droits.compter_a_decider(request.user)
        except Exception:  # pragma: no cover - défensif, jamais de 500
            logger.warning("attention summary : échec ignoré, comportement dégradé", exc_info=True)
    return Response({'approbations': nb_approbations})


@extend_schema(responses=inline_serializer(
    'ApprobationADecider', many=True, fields={
        'source': serializers.CharField(),
        'id': serializers.IntegerField(),
        'libelle': serializers.CharField(),
        'demandeur': serializers.CharField(),
        'montant': serializers.DecimalField(
            max_digits=14, decimal_places=2, allow_null=True)}))
@api_view(['GET'])
@permission_classes([IsAnyRole])
def approbations_a_moi(request):
    """NT-21 — les approbations que l'utilisateur courant peut décider, avec
    de quoi les décider depuis la cloche."""
    from .droits import mes_approbations
    return Response(mes_approbations(request.user))


@extend_schema(
    request=_EtatCanauxSerializer,
    responses=inline_serializer('EtatCanaux', {
        'push_configure': serializers.BooleanField(),
        'appareil_connu': serializers.BooleanField(),
        'email_configure': serializers.BooleanField(),
        'adresse': serializers.CharField(allow_blank=True),
    }))
@api_view(['POST'])
@permission_classes([IsAnyRole])
@parser_classes([JSONParser])
def etat_canaux(request):
    """NT-29 — ce que le serveur sait de chaque canal : un appareil que le
    service de push a rejeté a été oublié ici, sans que le navigateur le sache.

    En POST : l'adresse de l'appareil ne doit pas finir dans un journal."""
    corps = _EtatCanauxSerializer(data=request.data)
    corps.is_valid(raise_exception=True)
    endpoint = (corps.validated_data.get('endpoint') or '').strip()
    return Response({
        'push_configure': bool(resolve_vapid_keys()[0]),
        'appareil_connu': appareil_connu(request.user, endpoint),
        'email_configure': _is_email_configured(),
        'adresse': request.user.email or '',
    })


@extend_schema(
    request=inline_serializer('PushUnsubscribeRequest', {
        'endpoint': RegexField(_NON_VIDE, max_length=1000),
    }),
    responses={200: inline_serializer(
        'PushUnsubscribed', {'deleted': serializers.IntegerField()}),
        400: _DETAIL})
@api_view(['POST'])
@permission_classes([IsAnyRole])
@parser_classes([JSONParser])  # ENF8 (D2) — aucun upload
def push_unsubscribe(request):
    """Supprime l'abonnement push de l'appareil courant (par endpoint).

    Borné à l'utilisateur courant : on ne supprime jamais l'abonnement d'autrui."""
    corps = _PushUnsubscribeSerializer(data=request.data)
    if not corps.is_valid():
        return Response(
            {'detail': 'Endpoint manquant.'},
            status=status.HTTP_400_BAD_REQUEST)
    endpoint = corps.validated_data['endpoint'].strip()
    deleted, _ = PushSubscription.objects.filter(
        user=request.user, endpoint=endpoint).delete()
    return Response({'deleted': deleted})
