"""L'histoire d'un compte, lue sur la fiche de la personne : qui l'a invitée, a
changé son rôle, fini son accès, l'a débloquée ou a changé son mot de passe.

Les lignes sont celles de ``journal_comptes`` (« Paramètres > Journal »), filtrées
sur la personne, avec le même droit de lecture. Jamais un mot de passe, un jeton
ni un code : ils n'y sont pas écrits."""
from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import permissions, serializers
from rest_framework.response import Response

from .corps_requetes import ID_COMPTE
from .views_gestes_compte import GesteCompteViewSet

PAR_PAGE = 50
AUTOMATIQUE = 'Automatique'


class _Page(serializers.Serializer):
    debut = serializers.IntegerField(min_value=0, max_value=2147483647, default=0)


class VoitLeJournal(permissions.BasePermission):
    message = "Vous n'avez pas le droit de lire le journal des changements."

    def has_permission(self, request, view):
        return bool(request.user.is_authenticated and request.user.can_view_activity_log)


def lignes_du_compte(cible, company):
    """Les lignes du journal qui parlent de ``cible``, la plus récente d'abord.

    Une ligne nomme la personne par son identifiant. Un identifiant changé se
    suit en arrière, et rien d'avant l'arrivée du compte n'est rendu : le même
    identifiant a pu appartenir à quelqu'un d'autre."""
    from apps.parametres.models import SettingsAuditLog
    journal = SettingsAuditLog.objects.filter(
        company=company, section='utilisateurs', timestamp__gte=cible.date_joined)
    filtre, nom, fin = Q(pk__in=[]), cible.username, None
    while nom:
        sien = Q(field=f'user:{nom}'[:100]) | Q(field__startswith=f'user:{nom}:'[:100])
        avant = Q() if fin is None else Q(timestamp__lt=fin)
        renomme = journal.filter(avant, field=f'user:{nom}:identifiant').order_by('-timestamp').first()
        depuis = Q() if renomme is None else Q(timestamp__gte=renomme.timestamp)
        filtre |= sien & avant & depuis
        nom, fin = (None, None) if renomme is None else (renomme.old_value, renomme.timestamp)
    return journal.filter(filtre).select_related('user').order_by('-timestamp', '-id')


def _en_clair(lignes, request):
    from apps.parametres.serializers import SettingsAuditLogSerializer
    return [{
        'id': ligne['id'], 'quand': ligne['timestamp'], 'qui': ligne['qui'] or AUTOMATIQUE,
        'geste': ligne['field_label'], 'avant': ligne['avant'], 'apres': ligne['apres'],
        'note': ligne['note'],
    } for ligne in SettingsAuditLogSerializer(lignes, many=True, context={'request': request}).data]


class JournalCompteViewSet(GesteCompteViewSet):
    def get_permissions(self):
        return [*super().get_permissions(), VoitLeJournal()]

    @extend_schema(
        parameters=[*ID_COMPTE, OpenApiParameter(
            'debut', {'type': 'integer', 'minimum': 0, 'maximum': 2147483647},
            description=f'Décalage ; {PAR_PAGE} lignes par page.')],
        responses=inline_serializer('JournalDuCompte', {
            'total': serializers.IntegerField(),
            'suite': serializers.IntegerField(allow_null=True),
            'lignes': inline_serializer('JournalDuCompteLigne', {
                'id': serializers.IntegerField(), 'quand': serializers.DateTimeField(),
                'qui': serializers.CharField(), 'geste': serializers.CharField(),
                'avant': serializers.CharField(), 'apres': serializers.CharField(),
                'note': serializers.CharField()}, many=True)}))
    def lire(self, request, pk=None):
        page = _Page(data=request.query_params)
        page.is_valid(raise_exception=True)
        debut = page.validated_data['debut']
        lignes = lignes_du_compte(self.get_object(), request.user.company)
        total, fin = lignes.count(), debut + PAR_PAGE
        return Response({'total': total, 'suite': fin if fin < total else None,
                         'lignes': _en_clair(lignes[debut:fin], request)})

    @extend_schema(parameters=ID_COMPTE, responses={(200, 'text/csv'): OpenApiTypes.STR})
    def exporter(self, request, pk=None):
        from apps.audit.models import AuditLog
        from apps.audit.recorder import record
        from apps.records.xlsx import EcrivainCsvNeutralise
        cible = self.get_object()
        reponse = HttpResponse('\ufeff', content_type='text/csv; charset=utf-8')
        reponse['Content-Disposition'] = f'attachment; filename="historique-compte-{cible.pk}.csv"'
        ecrivain = EcrivainCsvNeutralise(reponse, delimiter=';')  # s'ouvre en colonnes dans Excel en français
        ecrivain.writerow(['Date', 'Qui', 'Changement', 'Avant', 'Après'])
        for ligne in _en_clair(lignes_du_compte(cible, request.user.company), request):
            quand = timezone.localtime(serializers.DateTimeField().to_internal_value(ligne['quand']))
            ecrivain.writerow([quand.strftime('%d/%m/%Y %H:%M'), ligne['qui'], ligne['geste'],
                               ligne['avant'], ligne['apres'] or ligne['note']])
        record(AuditLog.Action.EXPORT, instance=cible,
               detail=f"Export de l'historique du compte {cible.username}")
        return reponse
