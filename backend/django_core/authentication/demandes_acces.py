"""POST /api/django/auth/demander-acces/ — « Demander l'accès » depuis un refus
(TR-60, décidé le 02/01/2027).

Une ligne dans la cloche de chaque administrateur, jamais un droit donné. Une
seule demande par personne et par page tant qu'elle est ouverte : elle se ferme
quand un administrateur la termine, ou quand le rôle de la personne change."""
import re
from hashlib import sha256

from django.db import transaction
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from core.conflit_etat import ConflitEtat

from .cookie_auth import refuser_societe_suspendue
from .journal_comptes import nom_de, tracer
from .models import CustomUser
from .permissions import IsAuthenticatedInterne
from .throttles import DemandeAccesThrottle

#: La page de l'application, sans paramètre : rien d'autre ne part aux administrateurs.
PAGE = re.compile(r'/[a-z0-9/_-]{0,119}', re.ASCII)

#: Les pages d'administration n'ont pas de module à elles : leur nom à l'écran.
PAGES_ADMIN = {
    '/admin/users': 'Utilisateurs', '/admin/roles': 'Rôles',
    '/admin/securite-identite': 'Sécurité & Identité', '/admin/gouvernance-acces': 'Gouvernance des accès'}


class DemandeAccesSerializer(serializers.Serializer):
    page = serializers.RegexField(rf'^{PAGE.pattern}$')
    droit = serializers.RegexField(r'^[a-z0-9_:.-]*$', max_length=80, required=False, allow_blank=True)


REPONSE = inline_serializer('DemandeAccesReponse', {
    'deja': serializers.BooleanField(), 'detail': serializers.CharField()})


def _prefixe(user):
    return f'acces:{user.pk}:'


def _lignes(user):
    from django.apps import apps
    return apps.get_model('notifications', 'Notification').objects.filter(
        company=user.company, archived=False, dossier__startswith=_prefixe(user))


def _ouverte(lignes):
    """La dernière demande attend-elle encore ? Un administrateur qui la termine
    la ferme pour tous."""
    derniere = lignes.filter(terminee_le__isnull=True).order_by('-created_at').first()
    return derniere is not None and not lignes.filter(
        terminee_le__gte=derniere.created_at).exists()


def _nom_de_la_page(page, droit):
    from apps.roles.permissions_registre import PERMISSION_MODULE
    from core.modules import collect_manifests
    if page in PAGES_ADMIN:
        return PAGES_ADMIN[page]
    cle = PERMISSION_MODULE.get(droit) or page.strip('/').split('/')[0]
    return (collect_manifests().get(cle) or {}).get('label') or page


def fermer_demandes(user):
    """Le rôle de ``user`` vient de changer : ses demandes ont leur réponse."""
    from apps.notifications.traitees import terminer
    terminer(_lignes(user).filter(terminee_le__isnull=True))


def demander(user, page, droit=''):
    """``True`` si la demande est neuve, ``False`` si elle attendait déjà."""
    from apps.notifications.services import notify_many
    from apps.notifications.types_evenements import EventType
    dossier = _prefixe(user) + sha256(page.encode()).hexdigest()[:16]
    with transaction.atomic():
        # Deux appuis au même instant n'écrivent qu'une demande.
        CustomUser.objects.select_for_update(of=('self',)).get(pk=user.pk)
        lignes = _lignes(user).filter(dossier=dossier)
        if _ouverte(lignes):
            return False
        nom = _nom_de_la_page(page, droit)
        prevenus = notify_many(
            CustomUser.admins_actifs_qs(user.company).exclude(pk=user.pk),
            EventType.APPROVAL_REQUESTED, f"{nom_de(user)} demande l'accès à {nom}",
            body=f'Page demandée : {nom} ({page}). Rien ne change tant que son rôle reste le même.',
            link=f'/admin/users?compte={user.pk}', company=user.company, dossier=dossier)
        if not prevenus:
            raise ConflitEtat({'detail': (
                "Aucun administrateur n'a pu être prévenu : demandez-lui directement.")})
        tracer(user, user, 'Accès demandé', nom, champ='acces_demande')
    return True


class DemanderAccesView(APIView):
    permission_classes = [IsAuthenticatedInterne]
    throttle_classes = [DemandeAccesThrottle]

    @extend_schema(request=DemandeAccesSerializer, responses={200: REPONSE})
    def post(self, request):
        refuser_societe_suspendue(request.user)  # /auth/ est exempté ailleurs
        corps = DemandeAccesSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        droit = corps.validated_data.get('droit', '')
        if request.user.company_id is None:
            raise ConflitEtat({'detail': "Votre compte n'est rattaché à aucune société."})
        if droit and request.user.has_erp_permission(droit):
            raise ConflitEtat({'detail': 'Votre rôle ouvre déjà cette page : rechargez-la.'})
        neuve = demander(request.user, corps.validated_data['page'], droit)
        return Response({'deja': not neuve, 'detail': (
            'Demande envoyée aux administrateurs. Ils la reçoivent pendant les heures de travail.' if neuve
            else "Votre demande attend déjà la réponse d'un administrateur.")})
