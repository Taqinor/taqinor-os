"""N79 — API CRUD des rapports sauvegardés (SavedReport).

Multi-tenant strict via `TenantMixin` : le queryset est borné à la société de
l'utilisateur, `company` est FORCÉE côté serveur (jamais lue du corps), `owner`
est posé sur l'utilisateur courant. Aucun prix d'achat / marge n'apparaît ici
(rien que des métadonnées de rapport).
"""
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from authentication.mixins import TenantMixin
from authentication.permissions import HasPermissionOrLegacy, IsResponsableOrAdmin
from core.champs_stricts import ChampsStrictsEntiersMixin
from core.conflit_etat import ConflitEtat
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
from core.parseurs import ObjetJSON

from .envois_periodes import (
    definitions_visibles_q, periode_pour, prochain_envoi, rythme_du_cron,
)
from .models import (
    EnvoiRapport, RapportAbonnement, RapportDefinition, SavedReport,
)
from .rapport_abonnements import destinataires_emails
from .scheduled_reports import (
    _casablanca_now, _is_email_configured, adresses_sans_compte,
    destinataires_du_canal, diffuser, partager_destinataires, partager_numeros,
)
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_field, extend_schema_view,
    inline_serializer,
)
from rest_framework.parsers import JSONParser


def _whatsapp_configure():
    from apps.notifications.services import whatsapp_bsp_actif
    return whatsapp_bsp_actif()


def _peut_modifier(user, rapport):
    """R1 — LA règle des gestes sur un envoi (modifier, supprimer, lancer) :
    la personne qui l'a créé, ou un administrateur."""
    return rapport.owner_id == user.pk or bool(user.is_admin_role)


class EnvoiRapportSerializer(serializers.ModelSerializer):
    """NTDATA40 — une tentative de diffusion, en LECTURE seule."""

    canal_label = serializers.CharField(
        source='get_canal_display', read_only=True)
    statut_label = serializers.CharField(
        source='get_statut_display', read_only=True)
    rapport_nom = serializers.CharField(
        source='saved_report.name', read_only=True)

    class Meta:
        model = EnvoiRapport
        fields = [
            'id', 'saved_report', 'rapport_nom', 'canal', 'canal_label',
            'destinataires', 'statut', 'statut_label', 'erreur', 'envoye_le',
            'periode_du', 'periode_au',
        ]
        read_only_fields = fields


class AncienEnvoi(serializers.Serializer):
    id = serializers.IntegerField()
    titre = serializers.CharField()
    rythme = serializers.CharField()
    destinataires = serializers.ListField(child=serializers.CharField())
    dernier_statut = serializers.CharField(allow_blank=True)
    derniere_execution_le = serializers.DateTimeField(allow_null=True)


class ApercuEnvoiParams(serializers.Serializer):
    """D16 — réglages d'un envoi pas encore enregistré."""

    ERREUR = {'invalid_choice': 'Valeur inconnue.',
              'invalid': 'Nombre entier attendu.'}

    target_kind = serializers.ChoiceField(
        choices=SavedReport.TargetKind.choices, error_messages=ERREUR)
    schedule = serializers.ChoiceField(
        choices=SavedReport.Schedule.choices, error_messages=ERREUR)
    cible_id = serializers.IntegerField(required=False, error_messages=ERREUR)
    heure_envoi = serializers.IntegerField(
        required=False, min_value=0, max_value=23, error_messages={
            **ERREUR, 'min_value': 'Heure entre 0 et 23.',
            'max_value': 'Heure entre 0 et 23.'})
    jour_du_mois = serializers.IntegerField(
        required=False, default=1, min_value=1, max_value=28, error_messages={
            **ERREUR, 'min_value': 'Jour entre 1 et 28.',
            'max_value': 'Jour entre 1 et 28.'})


class SavedReportSerializer(ChampsStrictsEntiersMixin,
                            serializers.ModelSerializer):
    target_kind_label = serializers.CharField(
        source='get_target_kind_display', read_only=True)
    schedule_label = serializers.CharField(
        source='get_schedule_display', read_only=True)
    # ERR-ENF11-FUZZ-REPORTING — OBJET JSON non nul (``null`` était conforme
    # au schéma ``{}`` publié puis refusé par le champ de modèle : 400).
    definition = ObjetJSON(required=False)
    prochain_envoi = serializers.SerializerMethodField()
    periode_prochaine = serializers.SerializerMethodField()
    dernier_envoi = serializers.SerializerMethodField()
    email_configure = serializers.SerializerMethodField()
    peut_modifier = serializers.SerializerMethodField()
    peut_envoyer = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_prochain_envoi(self, obj):
        moment = prochain_envoi(obj, _casablanca_now())
        return moment.isoformat() if moment else None

    @extend_schema_field(inline_serializer('SavedReportPeriode', {
        'du': serializers.DateField(allow_null=True),
        'au': serializers.DateField()}, allow_null=True))
    def get_periode_prochaine(self, obj):
        moment = prochain_envoi(obj, _casablanca_now())
        if moment is None:
            return None
        periode = periode_pour(obj, moment.date())
        return {'du': periode.du, 'au': periode.au}

    @extend_schema_field(inline_serializer('SavedReportDernierEnvoi', {
        'statut': serializers.CharField(),
        'statut_label': serializers.CharField(),
        'envoye_le': serializers.DateTimeField(),
        'periode_du': serializers.DateField(allow_null=True),
        'periode_au': serializers.DateField(allow_null=True),
        'erreur': serializers.CharField(allow_blank=True),
        'destinataires': serializers.CharField(allow_blank=True)},
        allow_null=True))
    def get_dernier_envoi(self, obj):
        user = getattr(self.context.get('request'), 'user', None)
        if obj.pk is None or user is None or not _peut_modifier(user, obj):
            return None
        envois = list(EnvoiRapport.objects.filter(
            company_id=obj.company_id, saved_report=obj)[:20])
        if not envois:
            return None
        # Un envoi écrit une ligne par destinataire : l'échec prime.
        jour = envois[0].envoye_le.date()
        dernier = next((e for e in envois if e.statut == 'echec'
                        and e.envoye_le.date() == jour), envois[0])
        return EnvoiRapportSerializer(dernier).data

    @extend_schema_field(serializers.BooleanField())
    def get_email_configure(self, obj):
        return _is_email_configured()

    @extend_schema_field(serializers.BooleanField())
    def get_peut_modifier(self, obj):
        user = getattr(self.context.get('request'), 'user', None)
        return user is not None and _peut_modifier(user, obj)

    @extend_schema_field(serializers.BooleanField())
    def get_peut_envoyer(self, obj):
        requete = self.context.get('request')
        return self.get_peut_modifier(obj) and bool(
            HasPermissionOrLegacy('reporting_export')().has_permission(
                requete, self.context.get('view')))

    class Meta:
        model = SavedReport
        # company + owner posés côté serveur — jamais lus du corps.
        fields = [
            'id', 'name', 'definition', 'target_kind', 'target_kind_label',
            # NTDATA37 — identifiant du dashboard / de la requête visée.
            'cible_id',
            'schedule', 'schedule_label', 'heure_envoi', 'jour_du_mois',
            'canal', 'recipients', 'destinataires_whatsapp', 'pinned',
            'last_sent_at', 'created_at', 'updated_at',
            # D16 — ce que l'écran annonce.
            'prochain_envoi', 'periode_prochaine', 'dernier_envoi',
            'email_configure',
            # R1 — les gestes que le serveur accepte de CE compte.
            'peut_modifier', 'peut_envoyer',
        ]
        read_only_fields = [
            'id', 'target_kind_label', 'schedule_label', 'last_sent_at',
            'created_at', 'updated_at',
        ]

    def validate(self, attrs):
        """NTDATA37 — la règle du modèle, rendue au CHAMP fautif.

        La CIBLE est cherchée DANS LA SOCIÉTÉ de l'appelant : le corps de
        requête ne peut pas faire pointer un abonnement vers le tableau de
        bord du tenant voisin (il partirait par email chaque semaine).
        """
        instance = getattr(self, 'instance', None)
        kind = attrs.get('target_kind',
                         getattr(instance, 'target_kind', None)
                         or SavedReport.TargetKind.SALES)
        cible = attrs.get('cible_id', getattr(instance, 'cible_id', None))
        if kind in SavedReport.KINDS_AVEC_CIBLE:
            if cible is None:
                message = ('Choisissez le %s à envoyer.'
                           % dict(SavedReport.TargetKind.choices)[
                               kind].lower())
                # ERR-ENF11-FUZZ-REPORTING — modification PARTIELLE : la règle
                # se lit sur la fiche enregistrée (type + cible), le schéma d'un
                # PATCH ne peut pas l'exprimer -> refus d'état 409. Création et
                # remplacement (règle publiée, ``CIBLE_SI_REQUISE``) : 400.
                if self.partial and instance is not None:
                    raise ConflitEtat(message)
                raise serializers.ValidationError({'cible_id': message})
            requete = self.context.get('request')
            company = getattr(getattr(requete, 'user', None), 'company', None)
            if company is not None:
                sonde = SavedReport(company=company, target_kind=kind,
                                    cible_id=cible)
                cible_obj = sonde.resoudre_cible()
                if cible_obj is not None:
                    # ADRG124 — cible que l'acteur VOIT (la sienne, partagée, sans
                    # propriétaire : même règle que les listes Dashboard/SavedQuery).
                    from core.dashboard_partage import dashboards_visibles_q
                    visibles = (definitions_visibles_q
                                if kind == SavedReport.TargetKind.RAPPORT
                                else dashboards_visibles_q)
                    if not type(cible_obj).objects.filter(
                            visibles(requete.user), pk=cible_obj.pk).exists():
                        cible_obj = None
                if cible_obj is None:
                    # ERR-ENF11-FUZZ-REPORTING : id bien formé sans ligne de
                    # la société = ressource introuvable, 404 (même corps).
                    # ENF51 (règle d'ENF46) : sur une MISE À JOUR le rapport
                    # existe, c'est la cible désignée qui manque -> 409, même
                    # corps ``{cible_id: [...]}``.
                    from rest_framework.exceptions import NotFound
                    from core.champs_stricts import _id_corps_inconnu_409
                    erreurs = {'cible_id': ["Cette cible n'existe pas dans "
                                            'votre société.']}
                    if instance is not None:
                        raise _id_corps_inconnu_409(erreurs)
                    raise NotFound(erreurs)
                from core import data_explorer
                if kind in (SavedReport.TargetKind.QUERY,
                            SavedReport.TargetKind.RAPPORT):
                    # ADRG123 — programmer l'envoi d'une requête = l'exporter :
                    # code ``*_export`` du module du jeu (403 sinon) ; ADRG147 —
                    # à CHAQUE écriture, PATCH partiel compris.
                    data_explorer.exiger_export_dataset(cible_obj.dataset, requete.user)
                elif kind == SavedReport.TargetKind.DASHBOARD:
                    # ADRG146 — programmer un tableau de bord = exporter le jeu de
                    # CHAQUE widget, à chaque écriture (jeu inconnu : rendu en erreur).
                    from .scheduled_reports import jeu_du_widget
                    for widget in (cible_obj.layout or {}).get('widgets') or []:
                        jeu = jeu_du_widget(widget, company) if isinstance(widget, dict) else None
                        if jeu:  # ADRG157 — widget de métrique : le jeu de sa définition
                            try:
                                data_explorer.exiger_export_dataset(jeu, requete.user)
                            except data_explorer.DatasetInconnu:
                                pass
        from .scheduled_reports import JEU_DU_GENRE, MODULE_DU_GENRE, lecture_du_genre_refusee
        if lecture_du_genre_refusee(kind, getattr(self.context.get('request'), 'user', None)):
            raise PermissionDenied(  # ADRG159
                f'Accès réservé aux rôles du module {MODULE_DU_GENRE[kind]}.')
        if kind in JEU_DU_GENRE:  # ADRG158 / D-ADRG-15 — à chaque écriture, PATCH compris
            from core.data_explorer import exiger_export_dataset
            exiger_export_dataset(JEU_DU_GENRE[kind], getattr(self.context.get('request'), 'user', None))
        self._refuser_adresses_sans_compte(attrs, instance)  # après les droits
        return attrs

    def _refuser_adresses_sans_compte(self, attrs, instance):
        """Un destinataire (adresse ou numéro) est un compte interne actif de la
        société. Une liste inchangée ne bloque pas le reste : l'envoi, lui,
        contrôle toujours."""
        company = getattr(getattr(self.context.get('request'), 'user', None),
                          'company', None)
        erreurs = {}
        for champ, partager, ou in (
                ('recipients', partager_destinataires, 'à cette adresse'),
                ('destinataires_whatsapp', partager_numeros, 'avec ce numéro')):
            saisie = attrs.get(champ)
            if not saisie or saisie == getattr(instance, champ, None):
                continue
            refuses = adresses_sans_compte(
                company, SavedReport._split_destinataires(saisie), partager)
            if refuses:
                erreurs[champ] = [f'Aucun compte actif de votre société {ou} : '
                                  + ', '.join(refuses) + '.']
        if not erreurs:
            return
        # ENF51 — requête conforme au schéma, c'est le compte qui manque :
        # 404 à la création, 409 sur un envoi existant, corps au champ.
        from rest_framework.exceptions import NotFound
        from core.champs_stricts import _id_corps_inconnu_409
        raise _id_corps_inconnu_409(erreurs) if instance else NotFound(erreurs)


#: ERR-ENF11-FUZZ-REPORTING — un abonnement « dashboard »/« query » désigne sa
#: cible (``SavedReportSerializer.validate``) ; création et remplacement.
CIBLE_SI_REQUISE = {EXTENSION_CORPS_RESSERRE: {'anyOf': [
    {'properties': {'target_kind': {'enum': [
        k for k, _ in SavedReport.TargetKind.choices
        if k not in SavedReport.KINDS_AVEC_CIBLE]}}},
    {'required': ['target_kind', 'cible_id'], 'properties': {
        'target_kind': {'enum': list(SavedReport.KINDS_AVEC_CIBLE)},
        'cible_id': {'type': 'integer'}}},
]}}


@extend_schema_view(create=extend_schema(extensions=CIBLE_SI_REQUISE),
                    update=extend_schema(extensions=CIBLE_SI_REQUISE))
class SavedReportViewSet(TenantMixin, viewsets.ModelViewSet):
    """CRUD des rapports sauvegardés, bornés à la société de l'utilisateur.

    Gestion réservée aux responsables/admins (mêmes rapports qu'ils consultent).
    `company` est forcée par `TenantMixin.perform_create/update` ; `owner` est
    fixé sur l'utilisateur courant à la création."""
    serializer_class = SavedReportSerializer
    parser_classes = [JSONParser]
    permission_classes = [IsResponsableOrAdmin]
    queryset = SavedReport.objects.all()

    def perform_create(self, serializer):
        # company forcée par TenantMixin ; owner = utilisateur courant.
        # AANA27 — un appelant SANS société (superuser) ne peut pas créer un
        # rapport planifié : rendu sans société = données de toutes les
        # sociétés. Refus 400, au champ.
        if self.request.user.company is None:
            raise serializers.ValidationError({
                'company': "Un rapport planifié doit appartenir à une "
                           "société : votre compte n'en a pas."})
        serializer.save(company=self.request.user.company,
                        owner=self.request.user)

    def perform_update(self, serializer):
        """Un rapport part avec les droits de son propriétaire : lui seul, ou un
        administrateur, change ce qui part et à qui. Épingler reste ouvert."""
        rapport, demandes = serializer.instance, serializer.validated_data
        change = [c for c, v in demandes.items()
                  if c != 'pinned' and getattr(rapport, c, None) != v]
        if change and not _peut_modifier(self.request.user, rapport):
            raise PermissionDenied(
                'Seuls la personne qui a créé ce rapport et un '
                'administrateur peuvent le modifier.')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        """R1 — supprimer efface aussi l'historique : même règle que modifier."""
        if not _peut_modifier(self.request.user, instance):
            raise PermissionDenied(
                'Seuls la personne qui a créé ce rapport et un '
                'administrateur peuvent le supprimer.')
        super().perform_destroy(instance)

    @extend_schema(request=None, responses=inline_serializer(
        'SavedReportPartageCoupe', {'partage_revoque_le': serializers.DateTimeField()}))
    @action(detail=True, methods=['post'], url_path='couper-partage',
            permission_classes=[IsResponsableOrAdmin, HasPermissionOrLegacy('reporting_export')])  # ADRG79
    def couper_partage(self, request, pk=None):
        """APUB41 — coupe le lien public du rapport (``resolve_report_token`` rend
        alors 404). Idempotent : la première date reste ; aucune route ne la
        remet à nul, un ancien jeton ne revit donc jamais."""
        rapport = self.get_object()
        if rapport.partage_revoque_le is None:
            rapport.partage_revoque_le = timezone.now()
            rapport.save(update_fields=['partage_revoque_le'])
        return Response({'partage_revoque_le': rapport.partage_revoque_le})

    @extend_schema(request=None, responses=inline_serializer(
        'SavedReportEnvoiImmediat', {
            'envois': EnvoiRapportSerializer(many=True)}))
    @action(detail=True, methods=['post'], url_path='envoyer-maintenant',
            permission_classes=[IsResponsableOrAdmin, HasPermissionOrLegacy('reporting_export')])
    def envoyer_maintenant(self, request, pk=None):
        """D16 — envoie tout de suite, avec les mêmes droits que la cadence et
        sans la décaler. Réservé au propriétaire ou à un administrateur."""
        rapport = self.get_object()
        if not _peut_modifier(request.user, rapport):
            raise PermissionDenied(
                'Seuls la personne qui a programmé cet envoi et un '
                'administrateur peuvent le lancer.')
        if not cache.add(f'reporting:envoi-maintenant:{rapport.pk}', 1, 30):
            raise ConflitEtat('Cet envoi vient déjà d\'être lancé : '
                              'patientez 30 secondes.')
        debut = EnvoiRapport.objects.filter(saved_report=rapport).order_by(
            '-id').values_list('id', flat=True).first() or 0
        diffuser(rapport, _casablanca_now(), destinataires_du_canal(rapport),
                 manuel=True)
        lignes = EnvoiRapport.objects.filter(
            company_id=rapport.company_id, saved_report=rapport,
            id__gt=debut).order_by('id')
        return Response(
            {'envois': EnvoiRapportSerializer(lignes, many=True).data})

    @extend_schema(parameters=[ApercuEnvoiParams], responses=inline_serializer(
        'SavedReportApercu', {
            'prochain_envoi': serializers.DateTimeField(allow_null=True),
            'periode_du': serializers.DateField(allow_null=True),
            'periode_au': serializers.DateField(allow_null=True),
            'email_configure': serializers.BooleanField(),
            'whatsapp_configure': serializers.BooleanField()}))
    @action(detail=False, methods=['get'], url_path='apercu')
    def apercu(self, request):
        """D16 — « le premier envoi partira le … et couvrira du … au … »."""
        params = ApercuEnvoiParams(data=request.query_params)
        params.is_valid(raise_exception=True)
        rapport = SavedReport(company=request.user.company,
                              **params.validated_data)
        moment = prochain_envoi(rapport, _casablanca_now())
        periode = periode_pour(rapport, moment.date()) if moment else None
        return Response({
            'prochain_envoi': moment.isoformat() if moment else None,
            'periode_du': periode.du if periode else None,
            'periode_au': periode.au if periode else None,
            'email_configure': _is_email_configured(),
            'whatsapp_configure': _whatsapp_configure()})

    @extend_schema(request=None, responses=inline_serializer(
        'SavedReportDestinataire', {
            'id': serializers.IntegerField(),
            'nom': serializers.CharField(),
            'email': serializers.EmailField(allow_blank=True),
            'telephone': serializers.CharField(allow_blank=True)}, many=True))
    @action(detail=False, methods=['get'], url_path='destinataires', pagination_class=None)
    def destinataires(self, request):
        """D16 — collègues internes qui ont une adresse ou un numéro."""
        collegues = get_user_model().objects.filter(
            company=request.user.company, is_active=True,
            portee='interne').order_by('first_name', 'email')
        return Response([{
            'id': u.pk, 'nom': u.get_full_name().strip() or u.email or u.username,
            'email': u.email, 'telephone': u.phone_number or '',
        } for u in collegues if u.email or u.phone_number] if request.user.company else [])

    @extend_schema(request=None, responses=AncienEnvoi(many=True))
    @action(detail=False, methods=['get'], url_path='anciens', pagination_class=None)
    def anciens(self, request):
        """D16 — anciens abonnements : toujours envoyés, en lecture seule. Comme
        l'historique : ceux de la personne, tous pour un administrateur."""
        visibles = RapportDefinition.objects.filter(
            definitions_visibles_q(request.user),
            company=request.user.company)
        if not request.user.is_admin_role:
            visibles = visibles.filter(owner=request.user)
        abonnements = RapportAbonnement.objects.filter(
            company=request.user.company, actif=True,
            rapport_def__in=visibles).select_related('rapport_def')
        return Response([{
            'id': a.pk, 'titre': a.rapport_def.titre,
            'rythme': rythme_du_cron(a.cron),
            'destinataires': destinataires_emails(a),
            'dernier_statut': a.dernier_statut or '',
            'derniere_execution_le': a.derniere_execution_le,
        } for a in abonnements.order_by('pk')])


@extend_schema_view(list=extend_schema(parameters=[
    OpenApiParameter('saved_report', OpenApiTypes.INT, required=False),
    OpenApiParameter('statut', OpenApiTypes.STR, required=False)]))
class EnvoiRapportViewSet(TenantMixin, viewsets.ReadOnlyModelViewSet):
    """NTDATA40 — historique de diffusion des rapports (lecture seule).

    Un journal se consulte, il ne se corrige pas : aucune écriture exposée.
    Multi-tenant strict via ``TenantMixin`` (borné à la société de
    l'utilisateur). Filtrable par ``?saved_report=<id>`` et ``?statut=``
    (ex. ``?statut=echec`` pour ne voir que ce qui n'est pas parti).

    Liste et détail suivent la règle des gestes (``_peut_modifier``) : les envois
    que la personne a créés, tous pour un administrateur."""

    serializer_class = EnvoiRapportSerializer
    permission_classes = [IsResponsableOrAdmin]
    queryset = EnvoiRapport.objects.select_related('saved_report').all()

    def get_queryset(self):
        qs = super().get_queryset()
        if not self.request.user.is_admin_role:
            qs = qs.filter(saved_report__owner=self.request.user)
        rapport = self.request.query_params.get('saved_report')
        if rapport:
            qs = qs.filter(saved_report_id=rapport)
        statut = self.request.query_params.get('statut')
        if statut:
            qs = qs.filter(statut=statut)
        return qs
