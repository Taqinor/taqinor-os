"""API des activités planifiées et pièces jointes (génériques).

Tout est scopé société côté serveur. Lecture : tout rôle. Écriture d'activités
et ajout de pièces jointes : Responsable (Commerciale) ou Admin. Suppression de
pièce jointe et gestion des types d'activité : Admin.
"""
import logging
from collections.abc import Mapping
from datetime import timedelta

from django.db import models, transaction
from django.db.models import Q
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.http import content_disposition_header
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_view, inline_serializer,
)
from rest_framework import serializers as drf, status, viewsets
from rest_framework.decorators import (
    action, api_view, permission_classes,
)
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response

from authentication.permissions import (
    IsAdminRole, IsAnyRole, IsResponsableOrAdmin,
)
from core.champs_stricts import (
    MOTIF_SANS_NUL, ChaineStricte, EntierStrict, drapeau_ou_400)
from core.selectors import get_company_object
from core.texte_libre import EcritureSansMentionMixin, reserve, sans_montant

from .auteurs_textes import CHAMPS_ACTIVITE, CHAMPS_COMMENTAIRE, journaliser_retouches
from .corbeille_pieces import (
    RestaurationPieceMixin, exiger_retrait, retirer as mettre_a_la_corbeille,
)
from .portee_fiches import fiches_hors_portee
from .renommer_pieces import PieceDeposeeSerializer, RenommerPieceMixin
from .models import (
    Activity, ActivityType, Attachment, Comment, Follower, Tag, TaggedItem,
    ALLOWED_TARGETS,
)
from .openapi import (
    CibleModelField, CibleQuerySerializer, ParsersParActionMixin,
    SourceApprobationField, cible_corps_ou_400, cible_requete_ou_400, paginee,
)
from .selectors import document_reserve_au_bureau, nom_lu
from .serializers import (
    ActivitySerializer, ActivityTypeSerializer, AttachmentSerializer,
    ChatterActivitySerializer, CommentSerializer, FollowerSerializer,
    TaggedItemSerializer, TagSerializer, CibleIntrouvable,
    resolve_target,
)
from .services import (
    phrase_deja_faite, refuser_si_deplacee, refuser_si_faite,
    verrouiller_activite,
)
from .storage import delete_attachment, fetch_attachment, store_attachment
import re as _re

logger = logging.getLogger(__name__)

# Borne haute d'une clé primaire entière (PostgreSQL ``integer``).
_ID_MAX = 2147483647


# ── ENF7 — schéma OpenAPI exact (briques partagées) ─────────────────────────
def _S(nom, champs, **kw):
    return inline_serializer('Records' + nom, champs, **kw)


_MA_FILE_ITEM = _S('MaFileItem', {
    'kind': drf.CharField(),
    'title': drf.CharField(allow_null=True),
    'due': drf.CharField(allow_null=True, required=False),
    'link': drf.CharField(allow_null=True, required=False),
    'urgency': drf.CharField(),
    'effort_estime': drf.CharField(),
    'activity_id': drf.IntegerField(required=False),
    'source': drf.CharField(required=False),
    'source_id': drf.JSONField(required=False),
    'demandeur': drf.CharField(required=False, allow_null=True),
    'montant': drf.JSONField(required=False, allow_null=True),
    'detail': drf.CharField(required=False, allow_null=True),
    'notification_id': drf.IntegerField(required=False, allow_null=True),
}, many=True)

_MA_FILE = _S('MaFile', {
    'items': _MA_FILE_ITEM,
    'total': drf.IntegerField(),
    'resume': _S('MaFileResume', {
        'en_retard': drf.IntegerField(),
        'aujourdhui': drf.IntegerField(),
        'approbations': drf.IntegerField(),
        'approbations_en_retard': drf.IntegerField(),
    }),
})

_MINE = _S('ActivitesMine', {
    'en_retard': ActivitySerializer(many=True),
    'aujourdhui': ActivitySerializer(many=True),
    'a_venir': ActivitySerializer(many=True),
})

_FAITES = _S('ActivitesFaites', {'faites': ActivitySerializer(many=True)})

_ACTIVITE_CREATION = _S('ActiviteCreation', {
    # api-fuzz-full 24/10 — type facultatif : à-faire et relance d'appel sans type.
    'activity_type': drf.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=_ID_MAX),
    'summary': ChaineStricte(required=False, allow_blank=True, max_length=255),
    'note': ChaineStricte(required=False, allow_blank=True),
    'due_date': drf.DateField(required=False, allow_null=True),
    'assigned_to': drf.IntegerField(required=False, allow_null=True),
    'personnelle': drf.BooleanField(required=False),
    'model': CibleModelField(required=False),
    'id': drf.IntegerField(required=False),
})

_ACTIVITE_FAITE_CORPS = _S('ActiviteFaiteCorps', {
    'next': _S('ActiviteSuite', {
        'activity_type': drf.IntegerField(min_value=1, max_value=_ID_MAX),
        'summary': ChaineStricte(
            required=False, allow_blank=True, max_length=255),
        'note': ChaineStricte(required=False, allow_blank=True),
        'due_date': drf.DateField(required=False, allow_null=True),
    }, required=False, allow_null=True),
})

_ACTIVITE_FAITE = _S('ActiviteFaite', {
    'activity': ActivitySerializer(),
    'next': ActivitySerializer(allow_null=True),
    'chained': ActivitySerializer(allow_null=True),
    'suggestion': drf.DictField(allow_null=True),
    'message': drf.CharField(required=False),
})

_SNOOZE_CORPS = _S('ActiviteSnoozeCorps', {
    'snoozed_until': drf.DateField(required=False, allow_null=True),
    'snooze_trigger_event': drf.RegexField(
        r'^((client_reply|devis_signed|stock_arrive):[^\s\x00][^\x00]*)?$',
        required=False, allow_blank=True),
})

_SNOOZE_APPRO_CORPS = _S('SnoozeApprobationCorps', {
    'source': SourceApprobationField(),
    'id': EntierStrict(min_value=1, max_value=_ID_MAX),
    'snoozed_until': drf.DateField(required=False, allow_null=True),
})

_OK = _S('Ok', {'ok': drf.BooleanField()})

_NOTE_CORPS = _S('ChatterNoteCorps', {
    # ERR-ENF11-FUZZ-INSTALLATIONS : motif publié = non vide ET sans caractère
    # nul (le simple motif \S laissait passer le NUL, refusé 400 ensuite).
    'body': drf.RegexField(
        r'^[^\u0000]*\S[^\u0000]*$',
        help_text='Texte de la note (non vide, sans caractère nul).'),
})

_COMMENT_CREATION = _S('CommentaireCreation', {
    'model': CibleModelField(),
    'id': drf.IntegerField(),
    'body': ChaineStricte(),
    'resolved': drf.BooleanField(required=False),
})

_PIECE_JOINTE_CREATION = _S('PieceJointeCreation', {
    'model': CibleModelField(),
    'id': drf.IntegerField(),
    'file': drf.FileField(),
    'phase': drf.CharField(required=False, allow_blank=True),
})

_PHASE_CORPS = _S('PieceJointePhaseCorps', {
    'phase': drf.ChoiceField(
        choices=['', 'avant', 'pendant', 'apres'], required=False,
        allow_blank=True),
})

_TAGGED_CREATION = _S('TagAssocCreation', {
    'model': CibleModelField(),
    'id': drf.IntegerField(),
    'tag': drf.IntegerField(),
})

_FOLLOWER_CREATION = _S('AbonnementCreation', {
    'model': CibleModelField(),
    'id': drf.IntegerField(),
    'sous_type': ChaineStricte(
        required=False, allow_blank=True, max_length=40),
})

_COMPTE = _S('PiecesJointesCompte', {'count': drf.IntegerField()})

_PARAM_OUVERT = OpenApiParameter(
    'open', OpenApiTypes.STR, enum=['1'],
    description="``1`` : activités non faites seulement.")
_PARAM_PERSO = OpenApiParameter(
    'personnelle', OpenApiTypes.STR, enum=['1'],
    description="``1`` : mes à-faire personnels seulement (sans cible).")
_PARAM_MINE = OpenApiParameter(
    'mine', OpenApiTypes.STR, enum=['1'],
    description="``1`` : mes propres abonnements seulement.")
_PARAM_RESOLVED = OpenApiParameter(
    'resolved', OpenApiTypes.BOOL, description="Fils résolus ou non.")
_PARAM_Q = OpenApiParameter(
    'q', {'type': 'string', 'pattern': MOTIF_SANS_NUL},
    description="Recherche dans le nom du tag.")


# ── ARC8 — Chatter générique réutilisable (le « mail.thread » maison) ─────────
class ChatterViewSetMixin:
    """Donne à N'IMPORTE quel ``ModelViewSet`` un chatter générique adossé à
    ``records.Activity`` — deux actions ``chatter/historique`` (GET) et
    ``chatter/noter`` (POST), sur le patron de ``crm.LeadActivity``.

    - ``GET  <detail>/chatter/historique/`` : timeline (plus récent d'abord) des
      entrées de chatter générique de l'objet.
    - ``POST <detail>/chatter/noter/`` : ajoute une note manuelle (corps :
      ``body`` non vide). L'auteur ET la société sont TOUJOURS posés côté
      serveur (``request.user`` / société de l'objet) — jamais lus du corps.

    L'objet est borné à la société par le ``get_object()`` de la vue hôte (dont
    le queryset est déjà scopé société). Ces actions sont ADDITIVES : elles
    coexistent avec le journal maison éventuel de la vue (ex. l'action
    ``historique`` de ``ContratViewSet``), sur des URL distinctes."""

    @extend_schema(responses=ChatterActivitySerializer(many=True))
    @action(detail=True, methods=['get'], url_path='chatter/historique',
            permission_classes=[IsAnyRole], pagination_class=None)
    def chatter_historique(self, request, pk=None):
        from .services import chatter_qs
        target = self.get_object()
        qs = chatter_qs(target, company=_company(request))
        return Response(ChatterActivitySerializer(
            qs, many=True, context={'request': request}).data)

    @extend_schema(request=_NOTE_CORPS,
                   responses={201: ChatterActivitySerializer})
    @action(detail=True, methods=['post'], url_path='chatter/noter',
            permission_classes=[IsResponsableOrAdmin])
    def chatter_noter(self, request, pk=None):
        from .models import Activity
        from .services import log_activity
        target = self.get_object()
        _exiger_objet(request)
        body = (_texte_ou_400(request.data.get('body'), 'body') or '').strip()
        if not body:
            return Response({'body': 'Note vide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        act = log_activity(
            target, Activity.Kind.NOTE, user=request.user, body=body,
            company=_company(request))
        return Response(ChatterActivitySerializer(
            act, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)


# VX211 — [BACKEND léger] table STATIQUE (jamais du ML) de l'effort estimé
# par `kind` de « Ma file » — alimente le départage optionnel « Victoires
# rapides d'abord » côté frontend. Fermé, aligné sur les 6 `kind` actuels
# (`activite`, `approbation`, `mention`, `relance`, `lead_chaud`,
# `devis_expire`) ; un `kind` non listé retombe sur `'moyen'`.
_EFFORT_ESTIME_PAR_KIND = {
    'mention': 'faible',     # marquer lu / ouvrir — 1 clic
    'approbation': 'faible',  # décider — déjà 1 clic via /approbations
    'activite': 'moyen',
    'relance': 'moyen',
    'lead_chaud': 'eleve',    # premier contact à froid — plus long
    'devis_expire': 'eleve',  # relance devis + suivi
    # VX214 — kinds d'EXÉCUTION.
    'chantier_assigne': 'eleve',          # prise en main d'un chantier entier
    'intervention_du_jour': 'moyen',
    'da_approuvee_a_commander': 'faible',  # passer la commande — rapide
    'ticket_transfere': 'moyen',
}


def pieces_visibles(qs, user, garder=None):
    """ACVI6 — une liste sans cible n'expose pas les pièces des leads hors portée
    (ni, pour un rôle fin sans ``crm_voir``, celles d'aucun lead). ACVI105 —
    aussi les commentaires et activités ; ``garder`` (Q) : ce dont ``user`` est
    auteur ou assigné reste visible. APFS20 — ni celles d'une cible dont le
    module n'est pas dans le rôle, ni celles d'une fiche qu'il n'ouvre pas
    (``portee_fiches``, règle de ``resolve_target``)."""

    hors = fiches_hors_portee(user)
    if not getattr(user, 'is_admin_role', False):  # ALEC4 — cible non déclarée : comme ``resolve_target``
        declarees = models.Q()
        for app_label, model in ALLOWED_TARGETS:
            declarees |= models.Q(content_type__app_label=app_label, content_type__model=model)
        hors |= ~declarees
    return qs.exclude(hors & ~garder if garder is not None else hors)


def sans_sons_reserves(qs, user):
    """Pièces jointes sans le son des mémos réservés au bureau pour ``user``
    (règle de ``installations``) : lue une fois pour toute la liste."""
    from apps.installations.selectors_sons import cles_des_sons_reserves

    cles = cles_des_sons_reserves(user)
    return qs.exclude(file_key__in=cles) if cles else qs


def sans_pieces_retirees(qs):
    """Pièces jointes sans celles retirées de la fiche de leur chantier : elles
    sont à la corbeille (règle de ``installations``)."""
    from apps.installations.pieces_retirees import sans_pieces_retirees as regle
    return regle(qs)


def sans_cibles_archivees(qs):
    """ASUP45 — retire les à-faire dont le lead cible est archivé ou supprimé
    (Ma file, Calendrier, flux ICS) ; restaurer le lead les fait réapparaître."""
    from django.contrib.contenttypes.models import ContentType

    ct = ContentType.objects.get(app_label='crm', model='lead')
    vivants = ct.model_class().objects.filter(is_archived=False).values('pk')
    return qs.exclude(models.Q(content_type=ct) & ~models.Q(object_id__in=vivants))


def _company(request):
    return request.user.company if request.user.company_id else None


def _exiger_objet(request):
    """ERR-ENF11-FUZZ-RECORDS — un corps JSON qui n'est pas un objet (liste,
    chaîne, ``null``) faisait lever ``AttributeError`` sur ``.get`` (500) :
    400 explicite à la place."""
    if not isinstance(request.data, Mapping):
        raise drf.ValidationError({'detail': 'Objet JSON attendu.'})
    return request.data


def _corps_valide(schema, data):
    """Valide ``data`` contre un corps de schéma inline (400 sinon).

    ``inline_serializer`` renvoie une INSTANCE (pas une classe) : l'appeler
    levait ``TypeError`` (500) — on ré-instancie sa classe avec ``data``."""
    corps = type(schema)(data=data)
    corps.is_valid(raise_exception=True)
    return corps.validated_data


_CARACTERE_INTERDIT = _re.compile('[\x00\ud800-\udfff]')


def _texte_ou_400(valeur, nom):
    """Valeur optionnelle qui doit être une vraie chaîne (400 nommant le
    champ sinon) — ``.strip()`` sur un nombre/une liste levait un 500."""
    if valeur is not None and not isinstance(valeur, str):
        raise drf.ValidationError({nom: ['Chaîne attendue.']})
    # Un NUL (ou un demi-substitut isolé) ne se range pas en base : 500 à
    # l'INSERT (api-fuzz, abonnements ``sous_type``). Refus nommé, jamais un 500.
    if valeur and _CARACTERE_INTERDIT.search(valeur):
        raise drf.ValidationError({nom: [
            'Le caractère nul n\u2019est pas autorisé.']})
    return valeur


def _scoped(qs, user):
    if user.company_id:
        return qs.filter(company=user.company)
    if user.is_superuser:
        return qs
    return qs.none()


# ── Types d'activité ────────────────────────────────────────────────
class ActivityTypeViewSet(viewsets.ModelViewSet):
    # Type du paramètre de chemin `id` pour le schéma OpenAPI (ENF7) ; le
    # périmètre société reste appliqué par `get_queryset`.
    queryset = ActivityType.objects.all()
    serializer_class = ActivityTypeSerializer
    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAnyRole()]
        return [IsAdminRole()]

    def get_queryset(self):
        return _scoped(ActivityType.objects.all(), self.request.user)

    def perform_create(self, serializer):
        serializer.save(company=_company(self.request))


@extend_schema_view(
    list=extend_schema(parameters=[
        CibleQuerySerializer, _PARAM_PERSO, _PARAM_OUVERT]),
    create=extend_schema(
        request=_ACTIVITE_CREATION, responses={201: ActivitySerializer}),
)
# ── Activités ───────────────────────────────────────────────────────
class ActivityViewSet(EcritureSansMentionMixin, viewsets.ModelViewSet):
    # Type du paramètre de chemin `id` pour le schéma OpenAPI (ENF7) ; le
    # périmètre société reste appliqué par `get_queryset`.
    queryset = Activity.objects.all()
    serializer_class = ActivitySerializer
    parser_classes = [JSONParser]

    def get_permissions(self):
        # VX214 — `ma_file` est la file de travail PER-USER (scopée
        # `request.user` côté serveur, comme `mine`) : tout rôle authentifié
        # voit la SIENNE, y compris un technicien `normal` (chantiers/
        # interventions affectés). Sans ça la file d'exécution VX214 est 403.
        if self.action in ('list', 'retrieve', 'mine', 'ma_file', 'faites'):
            return [IsAnyRole()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = _scoped(
            Activity.objects.select_related(
                'activity_type', 'assigned_to', 'content_type'),
            self.request.user)
        # XKB4 — un à-faire personnel n'est JAMAIS visible d'un collègue,
        # même admin/superviseur : on l'exclut sauf pour son créateur.
        qs = qs.exclude(
            models.Q(personnelle=True) & ~models.Q(created_by=self.request.user))
        params = self.request.query_params
        model, oid = cible_requete_ou_400(self.request)
        # CI #956 (fuzz) — drapeaux déclarés ``enum=['1']`` : une autre valeur
        # (``personnelle=AAA``) est un 400, plus un « non » silencieux.
        personnelle = drapeau_ou_400(params.get('personnelle'), 'personnelle')
        ouvertes = drapeau_ou_400(params.get('open'), 'open')
        if model and oid:
            try:
                ct, _ = resolve_target(
                    model, oid, _company(self.request), user=self.request.user)
            except ValueError:
                return qs.none()
            qs = qs.filter(content_type=ct, object_id=oid)
        else:  # ACVI105 — sans cible : rien des leads hors portée, sauf le sien
            moi = self.request.user
            qs = pieces_visibles(qs, moi, models.Q(assigned_to=moi) | models.Q(created_by=moi))
            if personnelle:
                qs = qs.filter(personnelle=True, created_by=moi)
        if ouvertes:
            qs = qs.filter(done=False)
        return qs

    def create(self, request, *args, **kwargs):
        company = _company(request)
        # Le schéma déclare le corps OBLIGATOIRE : une requête SANS corps (ni
        # Content-Length) créait un à-faire vide. ``{}`` reste un corps valide.
        if int(request.META.get('CONTENT_LENGTH') or 0) == 0:
            raise drf.ValidationError({'detail': 'Corps JSON obligatoire.'})
        _exiger_objet(request)
        model, oid = cible_corps_ou_400(request.data)
        # XKB4 — à-faire personnel : pas de cible métier (model/id absents).
        if not model and not oid:
            ser = self.get_serializer(data=request.data)
            ser.is_valid(raise_exception=True)
            ser.save(
                company=company, content_type=None, object_id=None,
                personnelle=True,
                created_by=request.user,
                assigned_to=ser.validated_data.get('assigned_to') or request.user,
            )
            return Response(ser.data, status=status.HTTP_201_CREATED)
        if not model or not oid:
            # ENF7 — ``model`` et ``id`` vont ensemble : une moitié de cible
            # ne désigne aucun enregistrement.
            return Response({'detail': 'Cible introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        try:
            ct, _obj = resolve_target(
                model, oid, company, user=self.request.user, ecriture=True)
        except CibleIntrouvable as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        act = ser.save(
            company=company, content_type=ct,
            object_id=oid,
            created_by=request.user,
            assigned_to=ser.validated_data.get('assigned_to') or request.user,
        )
        _notify_reassignment(act, request.user)  # TT-66
        return Response(ser.data, status=status.HTTP_201_CREATED)

    @extend_schema(responses=_MINE)
    @action(detail=False, methods=['get'])
    def mine(self, request):
        """Cockpit « Mes activités » : ouvertes de l'utilisateur, bucketées."""
        from .serializers import activity_state
        qs = _scoped(Activity.objects.select_related(
            'activity_type', 'content_type'), request.user).filter(
            assigned_to=request.user, done=False)
        # VX85(a) — un item snoozé (`snoozed_until` dans le futur) est exclu
        # tant que non échu ; il revient de lui-même à l'heure dite, avec sa
        # `due_date` d'origine intacte (le snooze n'y touche jamais).
        qs = sans_cibles_archivees(qs.filter(  # ASUP59 — lead archivé/supprimé exclu
            models.Q(snoozed_until__isnull=True)
            | models.Q(snoozed_until__lte=timezone.now().date())))
        buckets = {'en_retard': [], 'aujourdhui': [], 'a_venir': []}
        for act in qs:
            # QX25be — passe le contexte requête pour résoudre target_phone.
            data = ActivitySerializer(act, context={'request': request}).data
            st = activity_state(act.due_date, act.done)
            if st == 'overdue':
                buckets['en_retard'].append(data)
            elif st == 'today':
                buckets['aujourdhui'].append(data)
            else:
                buckets['a_venir'].append(data)
        return Response(buckets)

    @extend_schema(responses=_FAITES)
    @action(detail=False, methods=['get'])
    def faites(self, request):
        """TT-50 — mes activités faites depuis lundi, les dernières d'abord."""
        aujourdhui = timezone.localdate()
        qs = sans_cibles_archivees(_scoped(Activity.objects.select_related(
            'activity_type', 'content_type', 'assigned_to'), request.user).filter(
            assigned_to=request.user, done=True, kind='',
            done_at__date__gte=aujourdhui - timedelta(days=aujourdhui.weekday())))
        ser = ActivitySerializer(qs.order_by('-done_at', '-id'), many=True,
                                 context={'request': request})
        return Response({'faites': ser.data})

    @extend_schema(request=None, responses=ActivitySerializer)
    @action(detail=True, methods=['post'])
    def rouvrir(self, request, pk=None):
        """TT-50 — « Annuler » après « Fait » (mêmes droits que « done »)."""
        from .services import rouvrir_activite
        act = rouvrir_activite(self.get_object())
        return Response(ActivitySerializer(act, context={'request': request}).data)

    @extend_schema(responses=_MA_FILE)
    @action(detail=False, methods=['get'], url_path='ma-file')
    def ma_file(self, request):
        """VX83 — « Ma file » : LA file de travail unique, cross-module.

        Une seule liste unifiée de tout ce qui attend l'utilisateur, agrégée à
        partir des sources DÉJÀ existantes (jamais un nouvel agrégateur, jamais
        une nouvelle app inbox — décision d'architecture VX83) :

          * les 3 buckets d'activités (``mine`` — en retard / aujourd'hui /
            à venir), y compris les à-faire personnels (XKB4) ;
          * les approbations décidables par l'utilisateur — via l'agrégateur
            existant ``reporting.approbations`` (jamais forké) ;
          * les mentions non lues (notifications ``chat_mention``) avec leur
            ``link`` — via ``notifications.selectors`` (jamais un import de ses
            models) ;
          * pour le rôle commercial : relances dues / leads chauds jamais
            contactés / devis proches d'expiration — via ``crm.selectors``.

        Chaque item porte ``{kind, title, due, link, urgency, montant?}`` ; la
        liste est renvoyée classée plus-urgent-d'abord, avec un total unique et
        un en-tête compté. Tout est scopé société + visibilité côté serveur.
        """
        from .serializers import activity_state
        company = _company(request)

        items = []

        # ── 1) Activités de l'utilisateur (les 3 buckets) ──────────────────
        # ERR-PERF-CRM-N1 — assigné, cible (GFK) et téléphone des cibles
        # chargés EN LOT : avant, 2 à 3 requêtes PAR activité.
        acts = sans_cibles_archivees(_scoped(Activity.objects.select_related(  # ASUP45
            'activity_type', 'content_type', 'assigned_to'),
            request.user).filter(assigned_to=request.user, done=False))
        # VX85(a) — même exclusion snooze que `mine` : une file cohérente.
        acts = list(acts.filter(
            models.Q(snoozed_until__isnull=True)
            | models.Q(snoozed_until__lte=timezone.now().date()))
            .prefetch_related('content_object'))
        contexte = {'request': request,
                    'target_phone_map': _telephones_cibles(acts, company)}
        nb_retard = nb_aujourdhui = 0
        for act in acts:
            data = ActivitySerializer(act, context=contexte).data
            st = activity_state(act.due_date, act.done)
            if st == 'overdue':
                urgency = 'overdue'
                nb_retard += 1
            elif st == 'today':
                urgency = 'today'
                nb_aujourdhui += 1
            else:
                urgency = 'upcoming'
            items.append({
                'kind': 'activite',
                'title': data.get('summary') or data.get('activity_type_nom')
                or 'Activité',
                'due': act.due_date,
                'link': _ma_file_activity_link(data),
                'urgency': urgency,
                'activity_id': act.id,
            })

        # ── 2) Approbations décidables par l'utilisateur ───────────────────
        nb_approbations = nb_approbations_retard = 0
        if company is not None:
            try:
                from apps.reporting import approbations as appro
                from apps.reporting import approbations_droits
                appro_items = [
                    appro._ligne(source, objet) for source, objet, droit
                    in approbations_droits.examiner(
                        approbations_droits.Decideur(request.user))
                    if droit.peut]
                appro._enrichir_urgence(appro_items, company)
                appro.masquer_achats(appro_items, request.user)
                # VX210(b) — masque les items SNOOZÉS depuis « Ma file »
                # (`SnoozedItem`, jamais retiré de l'inbox dédiée
                # `/approbations` elle-même — seule la FILE respecte le
                # snooze). Best-effort : une erreur ne masque rien.
                try:
                    from apps.notifications import selectors as notif_selectors
                    snoozed = notif_selectors.approbations_snoozees_actives(
                        request.user, company)
                except Exception:  # pragma: no cover - défensif
                    logger.warning("views.ActivityViewSet.ma_file : erreur ignorée (mode dégradé)", exc_info=True)
                    snoozed = set()
                for it in appro_items:
                    key = (it.get('source'), str(it.get('id')))
                    if key in snoozed:
                        continue
                    nb_approbations += 1
                    nb_approbations_retard += bool(it.get('en_retard'))
                    items.append({
                        'kind': 'approbation',
                        'title': it.get('libelle') or 'Approbation',
                        'due': it.get('cree_le'),
                        'link': '/approbations',
                        'urgency': 'overdue' if it.get('en_retard') else 'today',
                        'source': it.get('source'),
                        'source_id': it.get('id'),
                        'demandeur': it.get('demandeur'),
                        'montant': it.get('montant'),
                        # Un montant illisible (« 1.250 »), tel qu'écrit.
                        'detail': it.get('detail'),
                    })
            except Exception:  # pragma: no cover - défensif, jamais de 500
                logger.warning("views.ActivityViewSet.ma_file : erreur ignorée (mode dégradé)", exc_info=True)

        # ── 3) Mentions non lues (notifications chat_mention) ──────────────
        items.extend(_ma_file_mentions(request.user, company))

        # ── 4) File commerciale (relances / leads chauds / devis) ──────────
        if company is not None:
            try:
                from apps.crm.selectors import ma_file_commercial_items
                items.extend(ma_file_commercial_items(company, request.user))
            except Exception:  # pragma: no cover - défensif
                logger.warning("views.ActivityViewSet.ma_file : erreur ignorée (mode dégradé)", exc_info=True)
        items = _sans_relances_en_double(items, acts)

        # ── 5) VX214 — kinds d'EXÉCUTION (jamais une 2ᵉ boîte) ──────────────
        # Un chantier assigné, une intervention du jour, une DA approuvée à
        # commander, un ticket transféré n'apparaissaient dans AUCUNE boîte.
        # Reshape imposé (grand-verdict) : PAS de nouvel endpoint/écran — ces
        # kinds rejoignent le MÊME `ma-file/`, via une fonction lecture-seule
        # `selectors.affectations_pour(user)` par app cible (MÊME contrat
        # `{kind, title, due, link, urgency}` que le bloc 4 ci-dessus).
        if company is not None:
            try:
                from apps.installations.selectors import (
                    affectations_pour as installations_affectations_pour,
                )
                items.extend(installations_affectations_pour(request.user))
            except Exception:  # pragma: no cover - défensif
                logger.warning("views.ActivityViewSet.ma_file : erreur ignorée (mode dégradé)", exc_info=True)
            try:
                from apps.sav.selectors import (
                    affectations_pour as sav_affectations_pour,
                )
                items.extend(sav_affectations_pour(request.user))
            except Exception:  # pragma: no cover - défensif
                logger.warning("views.ActivityViewSet.ma_file : erreur ignorée (mode dégradé)", exc_info=True)

        # VX211 — [BACKEND léger] `effort_estime` DÉTERMINISTE par `kind`
        # (table statique, jamais du ML) : alimente un tri secondaire
        # OPTIONNEL côté frontend (« Victoires rapides d'abord »,
        # `frontend/src/features/queue/queueViews.js`) — un simple
        # DÉPARTAGE entre items d'urgence égale, jamais un remplacement du
        # tri d'urgence lui-même.
        for it in items:
            it['effort_estime'] = _EFFORT_ESTIME_PAR_KIND.get(
                it.get('kind'), 'moyen')

        # Classement plus-urgent-d'abord : en retard, puis aujourd'hui, puis
        # à venir ; à urgence égale, échéance la plus proche d'abord (les items
        # sans échéance en dernier de leur groupe). Tri stable.
        rang = {'overdue': 0, 'today': 1, 'upcoming': 2}

        def _due_key(due):
            if due is None:
                return (1, '')
            return (0, str(due))

        items.sort(key=lambda it: (
            rang.get(it.get('urgency'), 3), _due_key(it.get('due'))))

        return Response({
            'items': items,
            'total': len(items),
            'resume': {
                'en_retard': nb_retard,
                'aujourdhui': nb_aujourdhui,
                'approbations': nb_approbations,
                'approbations_en_retard': nb_approbations_retard,
            },
        })

    @extend_schema(request=_ACTIVITE_FAITE_CORPS, responses=_ACTIVITE_FAITE)
    @action(detail=True, methods=['post'], url_path='done',
            permission_classes=[IsResponsableOrAdmin])
    def marquer_fait(self, request, pk=None):
        act = self.get_object()
        _exiger_objet(request)
        # Corps typé selon le schéma (``next`` objet ou nul, dates valides) :
        # avant, une suite illisible était avalée et la clôture répondait 200.
        suite = _corps_valide(
            _ACTIVITE_FAITE_CORPS, request.data).get('next')
        chained = None
        suggestion = None
        # CONC — sous verrou : une seule première clôture, même à deux.
        with transaction.atomic():
            first_close = not verrouiller_activite(act).done
            # ASEC6 — AVANT toute écriture : l'enchaînement et la suite
            # demandée ne désignent qu'un type de la société de l'activité (400
            # sinon, rien n'est modifié ; id inexistant = 400).
            refus = _refus_types_hors_societe(act, suite, first_close)
            if refus is not None:
                return refus
            if not first_close and suite and suite.get('activity_type'):
                refuser_si_faite(act)  # jamais une seconde suite
            if first_close:
                act.done = True
                act.done_at = timezone.now()
                act.done_by = request.user
                act.save(update_fields=['done', 'done_at', 'done_by'])
        if first_close:
            _log_done_to_chatter(act, request.user)
            # ZSAL1 — enchaînement du type d'activité, UNIQUEMENT à la
            # PREMIÈRE clôture (re-clôturer une activité déjà faite ne
            # déclenche/ne suggère jamais une 2ᵉ fois — idempotence).
            chained, suggestion = _appliquer_enchainement(act, request.user)
        # Planifier la suite si demandé explicitement par le front.
        nxt = suite
        created = None
        if isinstance(nxt, dict) and nxt.get('activity_type'):
            try:
                created = Activity.objects.create(
                    company=act.company,
                    content_type=act.content_type, object_id=act.object_id,
                    activity_type_id=nxt['activity_type'],
                    summary=nxt.get('summary', ''),
                    note=nxt.get('note', ''),
                    due_date=nxt.get('due_date') or None,
                    assigned_to=act.assigned_to or request.user,
                    created_by=request.user)
                if not act.personnelle:
                    _notify_reassignment(created, request.user)  # TT-66
            except Exception:
                logger.warning("views.ActivityViewSet.marquer_fait : erreur ignorée (mode dégradé)", exc_info=True)
                created = None
        return Response({
            'activity': ActivitySerializer(act, context={'request': request}).data,
            'next': ActivitySerializer(
                created, context={'request': request}).data if created else None,
            'chained': ActivitySerializer(
                chained, context={'request': request}).data if chained else None,
            'suggestion': suggestion,
            **({} if first_close else {'message': phrase_deja_faite(act)}),
        })

    @extend_schema(request=_SNOOZE_CORPS, responses=ActivitySerializer)
    @action(detail=True, methods=['post'], url_path='snooze',
            permission_classes=[IsResponsableOrAdmin])
    def snooze(self, request, pk=None):
        """VX85(a) — « ⏰ Plus tard » : reporte NON DESTRUCTIVEMENT.

        Pose `snoozed_until` (l'activité disparaît de `mine`/`ma-file` jusqu'à
        cette date) sans jamais toucher `due_date` — le vrai changement
        d'échéance reste la mise à jour normale de `due_date` (bouton
        « Reporter »). Corps : `{"snoozed_until": "YYYY-MM-DD",
        "snooze_trigger_event": "client_reply:42"}` ; `snoozed_until`
        `null`/absent annule le snooze (l'item redevient visible
        immédiatement, y compris le déclencheur).

        VX210(c) — `snooze_trigger_event` optionnel (choix fermé, voir
        `services.valid_snooze_trigger_event`) : réveille l'item dès que cet
        événement métier survient, MÊME avant `snoozed_until` (le premier des
        deux gagne — cf. `services.reveiller_snoozes`)."""
        from .services import snooze_activity, valid_snooze_trigger_event
        act = self.get_object()
        _exiger_objet(request)
        trigger = (_texte_ou_400(
            request.data.get('snooze_trigger_event'),
            'snooze_trigger_event') or '').strip()
        if not valid_snooze_trigger_event(trigger):
            return Response({'snooze_trigger_event': 'Déclencheur invalide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        # ``snoozed_until`` : date ISO ou ``null`` — ``""``, ``0`` ou ``false``
        # annulaient le report en silence alors que le schéma les refuse.
        d = _corps_valide(_SNOOZE_CORPS, request.data).get('snoozed_until')
        with transaction.atomic():
            refuser_si_faite(verrouiller_activite(act))
            avant = act.snoozed_until
            snooze_activity(act, d, trigger)
        corps = ActivitySerializer(act, context={'request': request}).data
        # CONC — un report encore à venir remplacé par un autre est DIT.
        if d and avant and avant != d and avant > timezone.localdate():
            corps = {**corps,
                     'message': f'Remplace le report au {avant:%d/%m/%Y}.'}
        return Response(corps)

    @extend_schema(request=_SNOOZE_APPRO_CORPS, responses=_OK)
    @action(detail=False, methods=['post'], url_path='snooze-approbation',
            permission_classes=[IsResponsableOrAdmin])
    def snooze_approbation(self, request):
        """VX210(b) — snooze/réaffiche un item HÉTÉROGÈNE d'approbation
        (5 sources de `reporting.approbations`) depuis « Ma file », via la
        table générique `SnoozedItem` (patron `ApprovalReminderState` — jamais
        un import direct des modèles des 5 sources).

        Corps : `{"source": "installations", "id": 5,
        "snoozed_until": "YYYY-MM-DD"}` ; `snoozed_until` `null`/absent annule
        le snooze. Vérifie que l'item existe RÉELLEMENT parmi les items en
        attente de la société (jamais un `source`/`id` arbitraire)."""
        company = _company(request)
        if company is None:
            return Response({'detail': 'Accès refusé.'},
                            status=status.HTTP_403_FORBIDDEN)
        from apps.reporting import approbations as appro
        _exiger_objet(request)
        source = request.data.get('source')
        # ``source`` non hashable (liste/objet) levait TypeError au ``in`` (500).
        if not isinstance(source, str) or source not in appro._SOURCE_LOADERS:
            return Response({'detail': 'Source ou id invalide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        corps = _corps_valide(_SNOOZE_APPRO_CORPS, request.data)
        obj_id = corps['id']
        matches = [
            it for it in appro._SOURCE_LOADERS[source](company)
            if str(it.get('id')) == str(obj_id)]
        if not matches:
            return Response({'detail': 'Introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)

        # VX210(b) — écriture EXCLUSIVEMENT via `notifications.services`
        # (jamais un import direct de `SnoozedItem` ici, même convention que
        # `notify()` déjà utilisé ailleurs dans ce fichier).
        from apps.notifications.services import (
            snooze_approbation_item, unsnooze_approbation_item,
        )
        d = corps.get('snoozed_until')
        if d:
            snooze_approbation_item(company, request.user, source, obj_id, d)
        else:
            unsnooze_approbation_item(request.user, source, obj_id)
        return Response({'ok': True})

    def perform_update(self, serializer):
        # VX85(c) — détecte un changement d'`assigned_to` AVANT de sauver (le
        # travail ne doit jamais tomber entre deux personnes en silence) :
        # notifie le NOUVEAU propriétaire avec un `link` profond, une fois la
        # sauvegarde confirmée. Best-effort — n'échoue jamais la requête.
        # CONC — relue sous verrou : ni réouverture ni écrasement en silence.
        saisie = serializer.validated_data
        with transaction.atomic():
            instance = verrouiller_activite(serializer.instance)
            refuser_si_faite(instance)
            if 'echeance_attendue' in saisie:
                refuser_si_deplacee(instance, saisie.pop('echeance_attendue'))
            old_assigned_id = instance.assigned_to_id
            avant = {c: getattr(instance, c) for c in CHAMPS_ACTIVITE}
            act = serializer.save()
        journaliser_retouches(act, avant, self.request.user)
        new_assigned_id = act.assigned_to_id
        if new_assigned_id and new_assigned_id != old_assigned_id:
            _notify_reassignment(act, self.request.user)


def _notify_reassignment(act, actor):
    """VX85(c)/TT-66 — notifie l'`assigned_to` d'une activité réaffectée ou
    créée à l'écran pour un autre compte.

    Best-effort (jamais d'exception remontée) : company/link/notify passent
    tous par leurs conventions habituelles (jamais un import de modèle
    étranger, `link` dérivé de la MÊME table que `_ma_file_activity_link`)."""
    try:
        user = act.assigned_to
        if user is None or (actor is not None and user.id == actor.id):
            return
        from apps.notifications.types_evenements import EventType as ET
        from apps.notifications.services import notify
        link = _deep_link(act.content_type, act.object_id)
        actor_label = getattr(actor, 'username', '') or 'Quelqu\'un'
        fiche = (ActivitySerializer().get_target_label(act)
                 if act.content_type is not None else None)
        resume = sans_montant(
            act.summary or '', user=user, objet=act, champ='summary')
        notify(
            user, ET.LEAD_ASSIGNED,
            f'{actor_label} vous a assigné une activité',
            body=' — '.join(t for t in (fiche, resume) if t),
            link=link, company=act.company)
    except Exception:  # pragma: no cover - défensif, jamais de 500
        logger.warning("views._notify_reassignment : erreur ignorée (mode dégradé)", exc_info=True)


def _deep_link(content_type, object_id):
    """Lien profond vers l'enregistrement parent, à partir de son
    ``ContentType``/``object_id`` bruts — MÊME mapping que
    ``_ma_file_activity_link``/``targetLink`` (MesActivitesPage.jsx), pour que
    mentions/followers/réaffectation naviguent exactement comme « Ma file »."""
    if content_type is None or object_id is None:
        return None
    label = f'{content_type.app_label}.{content_type.model}'
    if label == 'crm.lead':
        return f'/crm/leads?lead={object_id}'
    if label == 'crm.client':
        return '/crm'
    if label == 'installations.installation':
        return '/chantiers'
    if label == 'sav.ticket':
        return '/sav'
    return None


def _telephones_cibles(acts, company):
    """ERR-PERF-CRM-N1 — ``target_phone`` de toutes les activités de la file
    en UNE lecture crm (``crm.selectors.telephones_cibles_activites``, jamais
    ses modèles). ``None`` (repli unitaire du sérialiseur) sans société ou si
    la lecture échoue — jamais une erreur de file."""
    if company is None:
        return None
    ids = {'lead': set(), 'client': set()}
    for act in acts:
        ct = act.content_type
        if ct is not None and ct.app_label == 'crm' and ct.model in ids:
            ids[ct.model].add(act.object_id)
    try:
        from apps.crm import selectors as crm_selectors
        return crm_selectors.telephones_cibles_activites(
            company, ids['lead'], ids['client'])
    except Exception:  # noqa: BLE001 — best-effort, repli unitaire (D-ENF22-BLE001)
        logger.warning("views._telephones_cibles : erreur ignorée (mode dégradé)", exc_info=True)
        return None


def _sans_relances_en_double(items, acts):
    """Règle TT-73 : un lead en ligne « relance » n'a pas en plus la ligne de
    son activité AUTOMATIQUE (même échéance). Une activité manuelle reste."""
    automatiques = {a.id for a in acts if a.auto_relance}
    relances = {it['link'] for it in items if it['kind'] == 'relance'}
    return [it for it in items
            if not (it.get('activity_id') in automatiques
                    and it['link'] in relances)]


def _ma_file_activity_link(data):
    """VX83 — lien profond vers l'enregistrement parent d'une activité, dérivé
    du ``target_model``/``object_id`` du serializer (miroir serveur du
    ``targetLink`` frontend). None pour un à-faire personnel (sans cible)."""
    model = data.get('target_model')
    oid = data.get('object_id')
    if model == 'crm.lead' and oid:
        return f'/crm/leads?lead={oid}'
    if model == 'crm.client':
        return '/crm'
    if model == 'installations.installation':
        return '/chantiers'
    if model == 'sav.ticket':
        return '/sav'
    return None


def _ma_file_mentions(user, company):
    """VX83 — mentions non lues de l'utilisateur (notifications
    ``chat_mention``), au format d'item de « Ma file » avec leur ``link``.

    Lecture cross-app EXCLUSIVEMENT via ``notifications.selectors`` (jamais un
    import de ``apps.notifications.models`` — convention selectors). Best-effort :
    aucune mention / app absente ⇒ liste vide, jamais une erreur qui casse la
    file."""
    if company is None:
        return []
    try:
        from apps.notifications import selectors as notif_selectors
        rows = notif_selectors.mentions_non_lues(user, company)
    except Exception:  # pragma: no cover - défensif
        logger.warning("views._ma_file_mentions : erreur ignorée (mode dégradé)", exc_info=True)
        return []
    out = []
    for n in rows:
        out.append({
            'kind': 'mention',
            'title': getattr(n, 'title', None) or 'Vous avez été mentionné',
            'due': getattr(n, 'created_at', None),
            'link': getattr(n, 'link', '') or None,
            'urgency': 'today',
            'notification_id': getattr(n, 'id', None),
        })
    return out


def _log_done_to_chatter(activity, user):
    """Écrit « Activité 'X' faite par … » dans l'Historique du parent.

    Best-effort par type de cible ; n'échoue jamais la requête.
    """
    ct = activity.content_type
    # ENF11 (nocturne 15/10) — une activité SANS type (champ nullable) faisait un
    # AttributeError (500) au « Fait » : libellé générique.
    # Un montant réservé à qui clôture ne se recopie pas dans une note à son nom.
    resume = '' if reserve(activity, 'summary', user) else activity.summary
    # Le type seul (« À faire ») ne disait pas LAQUELLE, trois lignes de suite.
    label = ' : '.join(t for t in (getattr(activity.activity_type, 'nom', ''), resume) if t) or 'Activité'
    actor = user.get_full_name() or user.username
    body = f"Activité « {label} » faite par {actor}"
    try:
        target = activity.content_object
        if target is None:
            return
        if (ct.app_label, ct.model) == ('crm', 'lead'):
            from apps.crm import activity as crm_activity
            crm_activity.log_note(target, user, body)
        elif (ct.app_label, ct.model) == ('installations', 'installation'):
            from apps.installations import activity as inst_activity
            if hasattr(inst_activity, 'log_note'):
                inst_activity.log_note(target, user, body)
        elif (ct.app_label, ct.model) == ('sav', 'ticket'):
            from apps.sav import activity as sav_activity
            if hasattr(sav_activity, 'log_note'):
                sav_activity.log_note(target, user, body)
    except Exception:
        logger.warning("views._log_done_to_chatter : erreur ignorée (mode dégradé)", exc_info=True)


def _refus_types_hors_societe(act, nxt, first_close):
    """ASEC6 — 400 si le type suivant de l'enchaînement (à la première
    clôture) ou ``next.activity_type`` n'appartient pas à la société de
    l'activité (ou n'existe pas). None sinon."""
    message = "Type d'activité introuvable."
    atype = act.activity_type
    if first_close and atype is not None and atype.type_suivant_id \
            and atype.mode_enchainement != ActivityType.ModeEnchainement.AUCUN \
            and atype.type_suivant.company_id != act.company_id:
        return Response({'activity_type': [message]},
                        status=status.HTTP_400_BAD_REQUEST)
    if isinstance(nxt, dict) and nxt.get('activity_type'):
        try:
            ok = ActivityType.objects.filter(
                pk=nxt['activity_type'], company_id=act.company_id).exists()
        except (TypeError, ValueError):
            ok = False
        if not ok:
            return Response({'next': {'activity_type': [message]}},
                            status=status.HTTP_400_BAD_REQUEST)
    return None


def _appliquer_enchainement(activity, user):
    """ZSAL1 — applique le `mode_enchainement` du type d'activité clôturée.

    Renvoie ``(activite_creee_ou_None, suggestion_dict_ou_None)`` :
    - ``mode_enchainement == 'aucun'`` (défaut) : rien ne change, renvoie
      ``(None, None)`` — comportement inchangé pour tous les types existants ;
    - ``'suggerer'`` : ne crée RIEN, renvoie juste la proposition au front ;
    - ``'declencher'`` : crée EXACTEMENT une activité de suivi (même cible,
      échéance = aujourd'hui + `delai_jours`, assignée au même utilisateur).
      Appelé une seule fois par la vue (à la PREMIÈRE clôture uniquement), ce
      qui garantit l'idempotence — re-clôturer n'en crée jamais une 2ᵉ.
    """
    atype = activity.activity_type
    # ENF11 (nocturne) : ``activity_type`` est NULLABLE — une activité sans type
    # n'a aucun enchaînement (avant : AttributeError sur None = 500 au « Fait »).
    if atype is None:
        return None, None
    type_suivant = atype.type_suivant
    if not type_suivant or atype.mode_enchainement == ActivityType.ModeEnchainement.AUCUN:
        return None, None

    if atype.mode_enchainement == ActivityType.ModeEnchainement.SUGGERER:
        return None, {
            'activity_type': type_suivant.id,
            'activity_type_nom': type_suivant.nom,
            'delai_jours': atype.delai_jours,
        }

    if atype.mode_enchainement == ActivityType.ModeEnchainement.DECLENCHER:
        echeance = timezone.now().date() + timedelta(days=atype.delai_jours)
        created = Activity.objects.create(
            company=activity.company,
            content_type=activity.content_type, object_id=activity.object_id,
            activity_type=type_suivant,
            summary=type_suivant.nom,
            personnelle=activity.personnelle,
            due_date=echeance,
            assigned_to=activity.assigned_to or user,
            created_by=user)
        return created, None

    return None, None


# ── Commentaires (FG7) ──────────────────────────────────────────────

# Les identifiants Django autorisent `-`, `.`, `_`, `+`, `@` : le motif de
# mention doit donc couvrir un username comme « prenom-nom » (sinon `\w+`
# s'arrête au tiret et la mention n'est jamais résolue → aucune notification).
_MENTION_RE = _re.compile(r'@([\w][\w.+-]*)')


def _parse_mentions(body):
    """Retourne la liste des noms d'utilisateur mentionnés dans `body`."""
    return list(set(_MENTION_RE.findall(body or '')))


def _notify_mentions(body, author, company, content_type=None, object_id=None):
    """Notifie les utilisateurs mentionnés via @username (best-effort).

    VX85(b) — passe désormais `link` (même mapping que
    `_ma_file_activity_link`/`targetLink`) : avant ce fix la mention n'était
    cliquable nulle part (absente de toute file), `content_type`/`object_id`
    sont optionnels pour ne rien casser des appelants sans cible connue.

    VX209(b) — émet `ET.CHAT_MENTION` (et non plus `LEAD_ASSIGNED`, qui
    faisait mentir le libellé ET couplait silencieusement la préférence
    « lead_assigned » : un utilisateur coupant les notifs d'assignation de
    lead perdait aussi ses mentions sans le savoir). `notifications.
    selectors.mentions_non_lues` (VX83, « Ma file ») filtre déjà sur
    `CHAT_MENTION` — cette émission était le chaînon manquant."""
    mentions = _parse_mentions(body)
    if not mentions:
        return
    try:
        from django.contrib.auth import get_user_model
        from apps.notifications.types_evenements import EventType as ET
        from apps.notifications.services import notify
        User = get_user_model()
        link = _deep_link(content_type, object_id)
        for username in mentions:
            try:
                user = User.objects.get(username=username, company=company)
                if user == author:
                    continue  # pas d'auto-notification
                notify(
                    user, ET.CHAT_MENTION,
                    f'{author.username} vous a mentionné',
                    # Masqué pour le DESTINATAIRE, avant la coupe (une devise
                    # tronquée ne serait plus reconnue).
                    body=sans_montant(body, user=user)[:200],
                    link=link,
                    company=company)
            except User.DoesNotExist:
                pass
    except Exception:  # pragma: no cover - défensif
        logger.warning("views._notify_mentions : erreur ignorée (mode dégradé)", exc_info=True)


@extend_schema_view(
    list=extend_schema(parameters=[CibleQuerySerializer, _PARAM_RESOLVED]),
    create=extend_schema(
        request=_COMMENT_CREATION, responses={201: CommentSerializer}),
)
class CommentViewSet(EcritureSansMentionMixin, viewsets.ModelViewSet):
    """FG7 — Commentaires génériques + @mentions.

    Lecture : tout rôle. Création/modification : propriétaire ou admin.
    Suppression : admin seulement. Scopé société (company posée côté serveur)."""
    # Type du paramètre de chemin `id` pour le schéma OpenAPI (ENF7) ; le
    # périmètre société reste appliqué par `get_queryset`.
    queryset = Comment.objects.all()
    serializer_class = CommentSerializer
    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAnyRole()]
        if self.action == 'destroy':
            return [IsAdminRole()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = _scoped(
            Comment.objects.select_related('author', 'content_type'),
            self.request.user)
        model, oid = cible_requete_ou_400(self.request)
        if model and oid:
            try:
                ct, _ = resolve_target(
                    model, oid, _company(self.request), user=self.request.user)
            except ValueError:
                return qs.none()
            qs = qs.filter(content_type=ct, object_id=oid)
        else:  # ACVI105 — sans cible : rien des leads hors portée, sauf ses commentaires
            qs = pieces_visibles(qs, self.request.user, models.Q(author=self.request.user))
        # XKB13 — ?resolved=true|false : masque/affiche les fils résolus
        # (le frontend masque les fils résolus par défaut).
        # Déclaré booléen au schéma : « true »/« false » seulement (autre valeur
        # = 400, elle était lue en silence comme « non »).
        resolved = self.request.query_params.get('resolved')
        if resolved is not None:
            if resolved not in ('true', 'false'):
                raise drf.ValidationError(
                    {'resolved': ['« true » ou « false » attendu.']})
            qs = qs.filter(resolved=resolved == 'true')
        return qs

    def create(self, request, *args, **kwargs):
        company = _company(request)
        _exiger_objet(request)
        model, oid = cible_corps_ou_400(request.data)
        try:
            ct, _obj = resolve_target(
                model, oid, company, user=self.request.user, ecriture=True)
        except CibleIntrouvable as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        comment = ser.save(
            company=company,
            content_type=ct,
            object_id=oid,
            author=request.user)
        # Notifie les @mentions (best-effort, jamais d'erreur remontée).
        # VX85(b) — content_type/object_id passés pour un lien cliquable.
        _notify_mentions(
            comment.body, request.user, company,
            content_type=ct, object_id=comment.object_id)
        # XKB34 — notifie les followers de la cible sur une nouvelle note de
        # chatter (best-effort, jamais l'auteur lui-même). VX85(b) — `link`
        # même mapping, la notification followers devient cliquable aussi.
        from .services import notify_followers
        notify_followers(
            content_type=ct, object_id=comment.object_id,
            title=f'{request.user.username} a ajouté une note',
            body=comment.body, limite=200, exclude_user=request.user,
            link=_deep_link(ct, comment.object_id))
        return Response(CommentSerializer(comment).data,
                        status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        avant = {c: getattr(serializer.instance, c) for c in CHAMPS_COMMENTAIRE}
        journaliser_retouches(serializer.save(), avant, self.request.user)


@extend_schema_view(
    list=extend_schema(parameters=[CibleQuerySerializer]),
    create=extend_schema(
        request={'multipart/form-data': _PIECE_JOINTE_CREATION},
        responses={201: PieceDeposeeSerializer}),
)
# ── Pièces jointes ──────────────────────────────────────────────────
class AttachmentViewSet(RestaurationPieceMixin, RenommerPieceMixin, ParsersParActionMixin, viewsets.ModelViewSet):
    # Type du paramètre de chemin `id` pour le schéma OpenAPI (ENF7) ; le
    # périmètre société reste appliqué par `get_queryset`.
    queryset = Attachment.objects.all()
    serializer_class = AttachmentSerializer
    # ENF7 (D2) — seul le dépôt de fichier est multipart ; le reste est JSON.
    parser_classes = [JSONParser]
    parsers_par_action = {'create': [MultiPartParser]}

    def get_permissions(self):
        # DT-29 — ``destroy`` et ``restaurer`` : la pièce dit qui peut (``exiger_retrait``).
        # DT-40 — ``create`` : qui voit la fiche y ajoute (``resolve_target``).
        # DT-56 — ``renommer`` : qui l'a ajoutée, ou un administrateur.
        if self.action in ('list', 'retrieve', 'create', 'download', 'destroy', 'restaurer', 'renommer'):
            return [IsAnyRole()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = _scoped(
            Attachment.objects.select_related('uploaded_by', 'content_type'),
            self.request.user)
        model, oid = cible_requete_ou_400(self.request)
        if model and oid:
            try:
                ct, _ = resolve_target(
                    model, oid, _company(self.request), user=self.request.user)
            except ValueError:
                return qs.none()
            qs = qs.filter(content_type=ct, object_id=oid)
        else:
            qs = pieces_visibles(qs, self.request.user)
        if self.action == 'list':
            qs = sans_sons_reserves(qs, self.request.user)
        return sans_pieces_retirees(qs)  # à la corbeille : introuvable ici

    def get_object(self):
        """Le son d'un mémo réservé au bureau pour ce compte : le 404 d'une
        pièce inexistante, mot pour mot, quel que soit le geste (fiche,
        téléchargement, phase, retouche, suppression)."""
        from apps.installations.selectors_sons import piece_est_un_son_reserve
        att = super().get_object()  # déjà borné à la société par get_queryset
        if piece_est_un_son_reserve(att.pk, self.request.user):
            get_object_or_404(Attachment.objects.none())
        return att

    def create(self, request, *args, **kwargs):
        company = _company(request)
        _exiger_objet(request)
        model, oid = cible_corps_ou_400(request.data)
        try:
            ct, _obj = resolve_target(model, oid, company, user=self.request.user)
        except CibleIntrouvable as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        file = request.FILES.get('file')
        if not file:
            return Response({'detail': 'Aucun fichier fourni.'},
                            status=status.HTTP_400_BAD_REQUEST)
        # SCA42 — clé préfixée par société pour les NOUVEAUX uploads
        # (attachments/{company_id}/…). Les anciens objets gardent leur clé.
        meta, err = store_attachment(file, company=company)
        if err:
            return Response({'detail': err},
                            status=status.HTTP_400_BAD_REQUEST)
        phase = (request.data.get('phase') or '').strip().lower()
        if phase not in ('', 'avant', 'pendant', 'apres'):
            phase = ''
        att = Attachment.objects.create(
            company=company, content_type=ct, object_id=oid,
            uploaded_by=request.user, phase=phase, **meta)
        return Response(PieceDeposeeSerializer(att, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)

    @extend_schema(request=_PHASE_CORPS, responses=AttachmentSerializer)
    @action(detail=True, methods=['patch'], url_path='phase',
            parser_classes=[JSONParser])
    def set_phase(self, request, pk=None):
        """N5/L5 — re-tague la phase (avant/pendant/après) d'une pièce jointe
        sans supprimer/ré-uploader le fichier. Scopé société par get_object."""
        att = self.get_object()  # déjà borné à la société par get_queryset
        _exiger_objet(request)
        # Le schéma déclare ``phase`` en chaîne (« » = effacer) : un ``null``
        # explicite était accepté (200, phase vidée) contre la déclaration.
        if 'phase' in request.data and request.data.get('phase') is None:
            return Response({'phase': 'Phase invalide (texte attendu).'},
                            status=status.HTTP_400_BAD_REQUEST)
        phase = (_texte_ou_400(request.data.get('phase'), 'phase')
                 or '').strip().lower()
        if phase not in ('', 'avant', 'pendant', 'apres'):
            return Response({'phase': 'Phase invalide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        att.phase = phase
        att.save(update_fields=['phase'])
        return Response(AttachmentSerializer(att, context={'request': request}).data)

    @extend_schema(responses={(200, '*/*'): OpenApiTypes.BINARY})
    @action(detail=True, methods=['get'], url_path='download')
    def download(self, request, pk=None):
        """B1 — relaie le fichier via Django (MÊME ORIGINE), authentifié par le
        cookie, au lieu d'une URL présignée pointant vers l'hôte interne MinIO
        (injoignable depuis le navigateur → icône fichier cassé). Sert en
        ligne (inline) pour que PDF et images s'ouvrent dans le navigateur.
        Le son d'un mémo réservé au bureau pour ce compte : le 404 d'une pièce
        inexistante."""
        att = self.get_object()  # borné à la société, son réservé déjà refusé
        # Même refus pour un document dont le NOM porte un montant réservé.
        if document_reserve_au_bureau(att, request.user):
            # Le refus même d'un numéro inconnu, mot pour mot.
            get_object_or_404(Attachment.objects.none())
        data, err = fetch_attachment(att.file_key)
        if err:
            return Response({'detail': err}, status=status.HTTP_404_NOT_FOUND)
        resp = HttpResponse(
            data, content_type=att.mime or 'application/octet-stream')
        nom = nom_lu(att, request.user)
        safe_name = (nom or 'fichier').replace('"', '')
        resp['Content-Disposition'] = content_disposition_header(False, safe_name)
        resp['X-Content-Type-Options'] = 'nosniff'
        return resp

    def perform_destroy(self, instance):
        """Sur un chantier ou l'une de ses interventions, rien n'est détruit :
        la pièce est retirée de la fiche et part à la corbeille, sauf refus
        d'un document signé (``installations.pieces_retirees``). Sur un lead
        ou un client, elle part à la corbeille commune."""
        exiger_retrait(instance, self.request.user)
        cible = instance.content_type
        if cible.app_label == 'installations' and cible.model in ('installation', 'intervention'):
            from apps.installations.pieces_retirees import retirer
            if retirer(instance, self.request.user) is not None:
                return
        if mettre_a_la_corbeille(instance, self.request.user):  # DT-08
            return
        delete_attachment(instance.file_key, liberee_par=(instance,))  # ADOC193
        instance.delete()


# ── Tags (FG9) ──────────────────────────────────────────────────────

@extend_schema_view(list=extend_schema(parameters=[_PARAM_Q]))
class TagViewSet(viewsets.ModelViewSet):
    """FG9 — Vocabulaire de tags de la société.

    Lecture : tout rôle. Création/modification : responsable ou admin.
    Suppression : admin seulement. company posée côté serveur."""
    # Type du paramètre de chemin `id` pour le schéma OpenAPI (ENF7) ; le
    # périmètre société reste appliqué par `get_queryset`.
    queryset = Tag.objects.all()
    serializer_class = TagSerializer
    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAnyRole()]
        if self.action == 'destroy':
            return [IsAdminRole()]
        return [IsResponsableOrAdmin()]

    def perform_create(self, serializer):
        serializer.save(company=_company(self.request))

    def get_queryset(self):
        qs = _scoped(Tag.objects.all(), self.request.user)
        q = self.request.query_params.get('q')
        if q and chr(0) in q:
            # Postgres refuse le caractère nul dans un littéral (500).
            raise drf.ValidationError({'q': ['Caractère nul interdit.']})
        if q:
            qs = qs.filter(nom__icontains=q)
        return qs


@extend_schema_view(
    list=extend_schema(parameters=[CibleQuerySerializer]),
    create=extend_schema(
        request=_TAGGED_CREATION,
        responses={200: TaggedItemSerializer, 201: TaggedItemSerializer}),
)
class TaggedItemViewSet(viewsets.ModelViewSet):
    """FG9 — Associations tag ↔ enregistrement.

    Lecture : tout rôle (filtrage par model+id). Création/suppression :
    responsable ou admin. company déduite du tag (jamais du corps)."""
    # Type du paramètre de chemin `id` pour le schéma OpenAPI (ENF7) ; le
    # périmètre société reste appliqué par `get_queryset`.
    queryset = TaggedItem.objects.all()
    serializer_class = TaggedItemSerializer
    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAnyRole()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        user = self.request.user
        # TaggedItem n'a pas de company directement → filtre par tag__company.
        if user.company_id:
            qs = TaggedItem.objects.select_related(
                'tag', 'content_type').filter(tag__company=user.company)
        elif user.is_superuser:
            qs = TaggedItem.objects.select_related('tag', 'content_type').all()
        else:
            return TaggedItem.objects.none()
        # L'étiquette d'une fiche fermée ne se lit ni ne se retire.
        qs = qs.exclude(fiches_hors_portee(user))
        model, oid = cible_requete_ou_400(self.request)
        if model and oid:
            try:
                ct, _ = resolve_target(
                    model, oid, _company(self.request), user=self.request.user)
            except ValueError:
                return qs.none()
            qs = qs.filter(content_type=ct, object_id=oid)
        return qs

    def create(self, request, *args, **kwargs):
        company = _company(request)
        _exiger_objet(request)
        model, oid = cible_corps_ou_400(request.data)
        try:
            ct, _obj = resolve_target(
                model, oid, company, user=self.request.user, ecriture=True)
        except CibleIntrouvable as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        tag_id = request.data.get('tag')
        if isinstance(tag_id, str) and tag_id.isascii() and tag_id.isdigit():
            tag_id = int(tag_id)
        if tag_id is not None and (
                isinstance(tag_id, bool) or not isinstance(tag_id, int)
                or tag_id > _ID_MAX):
            return Response({'detail': 'tag invalide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if not tag_id:
            return Response({'detail': 'tag requis.'},
                            status=status.HTTP_400_BAD_REQUEST)
        # YRBAC11 — helper canonique (company-scopé, 404 converti en 400 ici,
        # contrat de validation de ce champ inchangé).
        try:
            tag = get_company_object(Tag, tag_id, request.user)
        except Http404:
            return Response({'detail': 'Tag introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        item, created = TaggedItem.objects.get_or_create(
            tag=tag, content_type=ct, object_id=oid)
        code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
        return Response(TaggedItemSerializer(item).data, status=code)


@extend_schema_view(
    list=extend_schema(parameters=[CibleQuerySerializer, _PARAM_MINE]),
    create=extend_schema(
        request=_FOLLOWER_CREATION, responses={201: FollowerSerializer}),
)
# ── Followers (XKB34) ────────────────────────────────────────────────
class FollowerViewSet(viewsets.ModelViewSet):
    """XKB34 — S'abonner/se désabonner d'un enregistrement.

    Lecture : tout rôle (filtrage par model+id, ou `?mine=1` pour ses propres
    abonnements). Création : tout rôle (suivre est une action personnelle,
    jamais restreinte à un rôle). Suppression : seulement son propre abonnement.
    Company posée côté serveur, jamais lue du corps de requête."""
    # Type du paramètre de chemin `id` pour le schéma OpenAPI (ENF7) ; le
    # périmètre société reste appliqué par `get_queryset`.
    queryset = Follower.objects.all()
    serializer_class = FollowerSerializer
    parser_classes = [JSONParser]

    def get_permissions(self):
        return [IsAnyRole()]

    def get_queryset(self):
        qs = _scoped(
            Follower.objects.select_related('user', 'content_type'),
            self.request.user)
        # Qui suit une fiche fermée ne se lit pas ; ses propres suivis restent.
        qs = qs.filter(~fiches_hors_portee(self.request.user) | Q(user=self.request.user))
        model, oid = cible_requete_ou_400(self.request)
        if model and oid:
            try:
                ct, _ = resolve_target(
                    model, oid, _company(self.request), user=self.request.user)
            except ValueError:
                return qs.none()
            qs = qs.filter(content_type=ct, object_id=oid)
        if drapeau_ou_400(self.request.query_params.get('mine'), 'mine'):
            qs = qs.filter(user=self.request.user)
        return qs

    def create(self, request, *args, **kwargs):
        company = _company(request)
        _exiger_objet(request)
        model, oid = cible_corps_ou_400(request.data)
        try:
            ct, _obj = resolve_target(
                model, oid, company, user=self.request.user, ecriture=True)
        except CibleIntrouvable as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        sous_type = _texte_ou_400(request.data.get('sous_type'), 'sous_type') or ''
        if len(sous_type) > 40:
            return Response({'sous_type': 'Au plus 40 caractères.'},
                            status=status.HTTP_400_BAD_REQUEST)
        from .services import follow
        obj = follow(
            company=company, content_type=ct,
            object_id=oid, user=request.user,
            sous_type=sous_type)
        return Response(FollowerSerializer(obj).data,
                        status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        follower = self.get_object()
        if follower.user_id != request.user.id:
            return Response(
                {'detail': "Vous ne pouvez désabonner que vous-même."},
                status=status.HTTP_403_FORBIDDEN)
        follower.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(
    parameters=[
        OpenApiParameter('mime', OpenApiTypes.STR,
                         description='Type MIME exact.'),
        OpenApiParameter('mime_like', OpenApiTypes.STR,
                         description='Type MIME contenant ce texte.'),
        OpenApiParameter('phase', OpenApiTypes.STR,
                         description='avant / pendant / apres / vide.'),
        OpenApiParameter('model', OpenApiTypes.STR,
                         description='Modèle « app.modele » de la cible.'),
        OpenApiParameter('since', OpenApiTypes.STR,
                         description='Date ou date-heure ISO 8601.'),
        OpenApiParameter('page', OpenApiTypes.INT,
                         description='Numéro de page (50 par page).'),
    ],
    responses=paginee('RecordsPiecesJointesPage', AttachmentSerializer),
)
@api_view(['GET'])
@permission_classes([IsAnyRole])
def attachments_all(request):
    """FG10 — Centre de pièces jointes de la société.

    Retourne TOUTES les pièces jointes de la société (scopé TenantMixin),
    paginées, avec filtres optionnels :
      - mime      : filtre exact sur le type MIME (ex. 'application/pdf')
      - mime_like : filtre icontains sur le type MIME (ex. 'image' → tous les
                    types image/*)
      - phase     : 'avant' / 'pendant' / 'apres' / '' (sans phase)
      - model     : ex. 'crm.lead' (filtre sur content_type)
      - since     : date ISO 8601 (created_at >= since)

    Résultats triés du plus récent au plus ancien. Paginés à 50 par page."""
    from rest_framework.pagination import PageNumberPagination

    qs = _scoped(
        Attachment.objects.select_related('uploaded_by', 'content_type'),
        request.user
    ).order_by('-created_at', '-id')
    qs = pieces_visibles(qs, request.user)  # APFS21 — même filtre que la liste
    qs = sans_pieces_retirees(sans_sons_reserves(qs, request.user))

    p = request.query_params
    # Un octet NUL dans un filtre texte fait lever ValueError côté base (500) :
    # aucun type MIME / phase ne peut en contenir -> liste vide.
    if any('\x00' in (p.get(k) or '') for k in ('mime', 'mime_like', 'phase')):
        qs = qs.none()
    mime = p.get('mime')
    if mime:
        qs = qs.filter(mime=mime)
    mime_like = p.get('mime_like')
    if mime_like:
        qs = qs.filter(mime__icontains=mime_like)
    phase = p.get('phase')
    if phase is not None:
        qs = qs.filter(phase=phase)
    model = p.get('model')
    if model:
        # Import AVANT le ``try`` : le ``except`` nomme ``ContentType`` et un
        # ``model`` sans point (ValueError au split) le trouvait non lié (500).
        from django.contrib.contenttypes.models import ContentType
        try:
            app_label, model_name = str(model).lower().split('.', 1)
            ct = ContentType.objects.get(app_label=app_label, model=model_name)
            qs = qs.filter(content_type=ct)
        except (ValueError, ContentType.DoesNotExist):
            qs = qs.none()
    since = p.get('since')
    if since:
        try:
            from datetime import datetime as _dt, timezone as _tz
            from django.utils.dateparse import parse_datetime, parse_date
            dt = parse_datetime(since)
            if dt is None:
                d = parse_date(since)
                if d:
                    dt = _dt(d.year, d.month, d.day, tzinfo=_tz.utc)
            if dt:
                # Une date-heure aux bornes (an 1 + décalage) déborde à la
                # conversion UTC faite par le pilote -> OverflowError (500).
                dt.astimezone(_tz.utc)
                qs = qs.filter(created_at__gte=dt)
        except Exception:
            logger.warning("views.attachments_all : erreur ignorée (mode dégradé)", exc_info=True)

    paginator = PageNumberPagination()
    paginator.page_size = 50
    page = paginator.paginate_queryset(qs, request)
    ser = AttachmentSerializer(page, many=True, context={'request': request})
    return paginator.get_paginated_response(ser.data)


@extend_schema(parameters=[CibleQuerySerializer], responses=_COMPTE)
@api_view(['GET'])
@permission_classes([IsAnyRole])
def attachments_count(request):
    """Compteur de pièces jointes pour un enregistrement (badge trombone)."""
    model, oid = cible_requete_ou_400(request)
    if not (model and oid):
        return Response({'count': 0})
    try:
        ct, _ = resolve_target(model, oid, _company(request), user=request.user)
    except ValueError:
        return Response({'count': 0})
    n = sans_pieces_retirees(sans_sons_reserves(
        _scoped(Attachment.objects.all(), request.user), request.user,
    )).filter(content_type=ct, object_id=oid).count()
    return Response({'count': n})
