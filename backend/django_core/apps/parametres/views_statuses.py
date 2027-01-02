"""N58 — vues de la configuration des statuts métier (Paramètres → Statuts).

Couche d'AFFICHAGE uniquement : on surcharge le libellé / l'ordre / la
visibilité des statuts chantier, SAV et bon de commande, par société. Les clés
canoniques et la machine à états restent intactes dans leurs modèles sources.

  * Lecture (`list`, `retrieve`, `effective`) : tout rôle.
  * Écriture (`create`, `update`, `partial_update`, `destroy`, `bulk`) :
    Administrateur ou Responsable promu — jamais le palier limité.

`company` est filtrée et forcée côté serveur (TenantMixin) — jamais lue du
corps de la requête. L'entonnoir du lead (STAGES.py) n'est jamais touché.
"""
from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_view, inline_serializer,
)
from rest_framework import serializers
from rest_framework.parsers import JSONParser
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from authentication.mixins import TenantMixin
from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier, IsAnyRole,
)

from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
from core.parametres_requete import choix_ou_400

from .models import SettingsAuditLog
from .models_statuses import StatutConfig
from .serializers_statuses import StatutConfigSerializer
from .requetes_strictes import StatutsBulkRequestSerializer, valider_corps
from .statuses_defaults import (
    VALID_DOMAINES, default_keys, default_statuses,
)
from .views_common import SettingsAuditedMixin

READ_ACTIONS = ['list', 'retrieve', 'effective']

_DOMAINE_ENUM = sorted(VALID_DOMAINES)

_LIGNE_STATUT_CHAMPS = {
    'cle': serializers.CharField(),
    'libelle': serializers.CharField(),
    'ordre': serializers.IntegerField(),
    'actif': serializers.BooleanField(),
    'libelle_defaut': serializers.CharField(),
    'personnalise': serializers.BooleanField(),
}
_STATUTS_EFFECTIFS = inline_serializer('StatutsEffectifs', {
    'domaine': serializers.CharField(),
    'results': inline_serializer(
        'StatutEffectif', _LIGNE_STATUT_CHAMPS, many=True),
})


def effective_statuses(company, domaine):
    """Liste effective [{cle, libelle, ordre, actif, personnalise}] d'un domaine.

    Part des défauts canoniques (lus à la source) puis applique les surcharges
    ``StatutConfig`` enregistrées pour la société. Renvoie TOUJOURS la liste
    complète et ordonnée — même quand rien n'est enregistré (affichage
    byte-identique aux libellés codés en dur). `personnalise` indique si la
    ligne porte une surcharge.
    """
    overrides = {}
    if company is not None:
        overrides = {
            row.cle: row
            for row in StatutConfig.objects.filter(
                company=company, domaine=domaine)
        }
    rows = []
    for cle, libelle, ordre in default_statuses(domaine):
        ov = overrides.get(cle)
        rows.append({
            'cle': cle,
            'libelle': ov.libelle if ov else libelle,
            'ordre': ov.ordre if ov else ordre,
            'actif': ov.actif if ov else True,
            'libelle_defaut': libelle,
            'personnalise': ov is not None,
        })
    rows.sort(key=lambda r: (r['ordre'], r['cle']))
    return rows


def _nom_deja_pris(actuels, items):
    """Phrase de refus si un nom CHANGÉ est celui d'un autre statut.

    Un doublon ancien, que l'envoi ne touche pas, ne bloque rien.
    """
    avant = {r['cle']: (r['libelle'] or r['libelle_defaut']) for r in actuels}
    defauts = {r['cle']: r['libelle_defaut'] for r in actuels}
    apres = dict(avant)
    for item in items:
        cle = (item or {}).get('cle')
        if cle in apres and item.get('libelle') is not None:
            apres[cle] = str(item['libelle']).strip()[:120] or defauts[cle]
    noms = [nom.casefold() for nom in apres.values()]
    for cle, nom in apres.items():
        if (nom.casefold() != avant[cle].casefold()
                and noms.count(nom.casefold()) > 1):
            return (f'Le nom « {nom} » est déjà celui d’un autre statut. '
                    'Choisissez un nom différent.')
    return None


#: ENF11 (api-fuzz « rejected schema-compliant request ») — la clé d'un statut
#: n'existe que dans SON domaine (``StatutConfigSerializer.validate``) : le
#: corps publié de la création / du remplacement apparie chaque domaine à ses
#: seules clés canoniques.
CLE_DU_DOMAINE_CORPS = {
    'oneOf': [{
        'required': ['domaine', 'cle'],
        'properties': {
            'domaine': {'enum': [domaine]},
            'cle': {'enum': sorted(default_keys(domaine))},
        }} for domaine in _DOMAINE_ENUM]}
_CLE_DU_DOMAINE = extend_schema(
    extensions={EXTENSION_CORPS_RESSERRE: CLE_DU_DOMAINE_CORPS})
#: api-fuzz (vague 8) — PATCH : le couple n'est contraint que si ``domaine``
#: est envoyé (même source ``default_keys``) ; sans lui, la clé se juge contre
#: le domaine ENREGISTRÉ de la surcharge — refus d'état 409, pas une forme.
CLE_DU_DOMAINE_PATCH = {
    'oneOf': [{
        'required': ['domaine'],
        'properties': {
            'domaine': {'enum': [domaine]},
            'cle': {'enum': sorted(default_keys(domaine))},
        }} for domaine in _DOMAINE_ENUM] + [{'not': {'required': ['domaine']}}]}


@extend_schema_view(
    list=extend_schema(parameters=[OpenApiParameter(
        'domaine', OpenApiTypes.STR, OpenApiParameter.QUERY, required=False,
        enum=_DOMAINE_ENUM,
        description='Ne garder que les statuts de ce domaine.')]),
    create=_CLE_DU_DOMAINE, update=_CLE_DU_DOMAINE,
    partial_update=extend_schema(
        extensions={EXTENSION_CORPS_RESSERRE: CLE_DU_DOMAINE_PATCH}))
class StatutConfigViewSet(SettingsAuditedMixin, TenantMixin,
                          viewsets.ModelViewSet):
    """Surcharges d'affichage des statuts métier (N58).

    Filtrée par `?domaine=`. La création/màj force `company` côté serveur via
    TenantMixin. La clé canonique n'est jamais altérée (gardée au sérialiseur).
    """
    queryset = StatutConfig.objects.all()
    serializer_class = StatutConfigSerializer
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    # APAR28 — CRUD direct journalisé (le ``bulk`` garde son propre audit).
    audit_section = 'statuts'
    audit_libelle = 'Statut'

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [IsAnyRole()]
        # APAR5 — écriture des réglages société : palier ET droit
        # `parametres_modifier` (même couple qu'ASEC31) — Admin RH,
        # Technicien/Commercial responsable n'y écrivent plus.
        return [IsAdminOrResponsableTier(),
                HasPermissionOrLegacy('parametres_modifier')()]

    def get_queryset(self):
        qs = super().get_queryset()
        # ENF11 — domaine hors énumération publiée : 400 (liste vide en 200
        # avant, indiscernable d'un domaine sans surcharge).
        domaine = choix_ou_400(self.request, 'domaine', _DOMAINE_ENUM)
        if domaine:
            qs = qs.filter(domaine=domaine)
        return qs

    def _audit(self, field, label, old, new):
        company = self.request.user.company if (
            self.request.user.company_id) else None
        if old == new:
            return
        SettingsAuditLog.log_change(
            company=company, user=self.request.user, section='statuts',
            field=field, field_label=label, old=old, new=new)

    @extend_schema(
        parameters=[OpenApiParameter(
            'domaine', OpenApiTypes.STR, OpenApiParameter.QUERY,
            required=True, enum=_DOMAINE_ENUM)],
        responses=_STATUTS_EFFECTIFS)
    @action(detail=False, methods=['get'], pagination_class=None)
    def effective(self, request):
        """Liste effective (défauts fusionnés avec les surcharges) d'un domaine.

        `?domaine=chantier|sav|bon_commande` requis.
        """
        domaine = request.query_params.get('domaine')
        if domaine not in VALID_DOMAINES:
            return Response(
                {'detail': 'Paramètre ?domaine= requis (chantier|sav|'
                           'bon_commande).'},
                status=status.HTTP_400_BAD_REQUEST)
        company = request.user.company if request.user.company_id else None
        return Response({
            'domaine': domaine,
            'results': effective_statuses(company, domaine),
        })

    @extend_schema(request=StatutsBulkRequestSerializer,
                   responses=_STATUTS_EFFECTIFS)
    @action(detail=False, methods=['put'], pagination_class=None)
    @transaction.atomic
    def bulk(self, request):
        """Upsert en une fois des surcharges d'un domaine (libellé/ordre/actif).

        Corps : ``{"domaine": "...", "statuts": [{"cle", "libelle", "ordre",
        "actif"}, ...]}``. Seules les clés canoniques connues sont acceptées ;
        `company` est forcée côté serveur. Renvoie la liste effective à jour.
        """
        # ENF11 — corps validé contre le schéma publié (types stricts).
        domaine = valider_corps(StatutsBulkRequestSerializer, request)['domaine']
        company = request.user.company if request.user.company_id else None
        if company is None:
            return Response(
                {'detail': 'Société requise.'},
                status=status.HTTP_400_BAD_REQUEST)
        defauts = {cle: (libelle, ordre, True)
                   for cle, libelle, ordre in default_statuses(domaine)}
        items = request.data.get('statuts') or []
        if not isinstance(items, list):
            return Response(
                {'detail': 'Champ « statuts » : liste attendue.'},
                status=status.HTTP_400_BAD_REQUEST)
        refus = _nom_deja_pris(
            effective_statuses(company, domaine), items)
        if refus:
            return Response(
                {'statuts': [refus]}, status=status.HTTP_400_BAD_REQUEST)
        for item in items:
            cle = (item or {}).get('cle')
            if cle not in defauts:
                # On ignore silencieusement une clé inconnue plutôt que de
                # tout rejeter — robuste à un statut retiré côté source.
                continue
            obj, cree = StatutConfig.objects.get_or_create(
                company=company, domaine=domaine, cle=cle)
            # S-10 — une ligne neuve part du statut d'origine affiché jusque-là :
            # un statut que personne n'a touché n'entre pas au journal.
            before = defauts[cle] if cree else (
                obj.libelle, obj.ordre, obj.actif)
            if 'libelle' in item and item['libelle'] is not None:
                # Un nom vidé reprend le nom d'origine.
                obj.libelle = (str(item['libelle']).strip()[:120]
                               or defauts[cle][0])
            if 'ordre' in item and item['ordre'] is not None:
                try:
                    obj.ordre = max(0, int(item['ordre']))
                except (TypeError, ValueError):
                    pass
            if 'actif' in item:
                obj.actif = bool(item['actif'])
            obj.save()
            if (obj.libelle, obj.ordre, obj.actif) != before:
                self._audit(
                    f'{domaine}.{cle}',
                    f'Statut {domaine} « {cle} »',
                    f'{before[0]} (ordre {before[1]}, '
                    f'{"actif" if before[2] else "masqué"})',
                    f'{obj.libelle} (ordre {obj.ordre}, '
                    f'{"actif" if obj.actif else "masqué"})')
        return Response({
            'domaine': domaine,
            'results': effective_statuses(company, domaine),
        })
