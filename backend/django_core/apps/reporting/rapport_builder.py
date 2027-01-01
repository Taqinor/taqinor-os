"""NTEXT10 — API du report-builder : définitions de rapport croisé sauvegardées.

CRUD scopé société (``core.viewsets.CompanyScopedModelViewSet``) + un
``POST …/rapport-definitions/<id>/executer/`` qui REJOUE la définition :

  1. ``core.data_explorer.run_query(dataset, company, user, spec)`` — la portée
     société est portée par le ``queryset_provider`` du dataset (déjà scopé),
     jamais reconstruite ici ;
  2. si la définition porte un ``pivot_spec``, ``core.pivot.build_pivot`` croise
     le résultat plat (transformation PURE, sans accès base).

Aucune importation d'app métier : le lien au domaine est le NOM du dataset,
résolu par le noyau — même frontière que ``core.SavedQuery``.
"""
from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.roles.permissions import DroitDeLaGrille  # ASEC50
from core.champs_stricts import ChampsStrictsMixin
from core.conflit_etat import ConflitEtat
from core.permissions import ScopedPermission
from core.viewsets import CompanyScopedModelViewSet

from .export_fichier import (
    PARAM_SORTIE, export_xlsx, plafond_atteint, sortie_demandee,
)
from .models import RapportDefinition
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework.parsers import JSONParser

import logging

logger = logging.getLogger(__name__)


def _porte_un_interdit(valeur):
    """Vrai si une chaîne (clé OU valeur, à toute profondeur) du JSON porte
    un caractère que ``jsonb`` refuse : U+0000 ou un demi-substitut isolé."""
    if isinstance(valeur, str):
        return any(c == chr(0) or 0xD800 <= ord(c) <= 0xDFFF for c in valeur)
    if isinstance(valeur, dict):
        return any(_porte_un_interdit(k) or _porte_un_interdit(v)
                   for k, v in valeur.items())
    if isinstance(valeur, list):
        return any(_porte_un_interdit(v) for v in valeur)
    return False


def _objet_rangeable(valeur, nom):
    """api-fuzz full 24/10 (``POST rapport-definitions/``) — un caractère nul
    au fond de ``spec``/``pivot_spec`` faisait lever l'INSERT ``jsonb`` (500).
    Le schéma publie un objet LIBRE (clés et profondeur non bornées, OpenAPI
    3.0 sans ``propertyNames``) : refus inexprimable au schéma = 409."""
    if _porte_un_interdit(valeur):
        raise ConflitEtat(
            f'« {nom} » porte un caractère non enregistrable (caractère nul '
            'ou demi-substitut isolé).')
    return valeur


class RapportDefinitionSerializer(ChampsStrictsMixin, serializers.ModelSerializer):
    # ENF11 (api-fuzz) — `titre`/`dataset` stricts : un nombre JSON → 400.
    partage_label = serializers.CharField(
        source='get_partage_display', read_only=True)
    owner_username = serializers.CharField(
        source='owner.username', read_only=True, default='')
    # ENF11 (api-fuzz) — `spec`/`pivot_spec` sont des OBJETS (lus en dict par
    # `executer`) : un JSONField documentait « n'importe quoi » (null compris)
    # puis refusait null. Objet exigé, documenté et appliqué ; absent = {}.
    spec = serializers.DictField(required=False)
    pivot_spec = serializers.DictField(required=False)

    class Meta:
        model = RapportDefinition
        # company + owner sont posés CÔTÉ SERVEUR — jamais lus du corps.
        fields = [
            'id', 'titre', 'dataset', 'spec', 'pivot_spec', 'partage',
            'partage_label', 'owner_username', 'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'partage_label', 'owner_username', 'created_at',
            'updated_at',
        ]

    def validate_spec(self, value):
        return _objet_rangeable(value, 'spec')

    def validate_pivot_spec(self, value):
        return _objet_rangeable(value, 'pivot_spec')

    def validate_dataset(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le dataset est requis.')
        return value


class RapportDefinitionViewSet(CompanyScopedModelViewSet):
    """CRUD + exécution des définitions de rapport, bornés à la société.

    Visibilité : ses propres rapports + ceux partagés à la société (même
    modèle personnel/société que ``core.SavedQuery``). Le filtre société de
    ``CompanyScopedModelViewSet`` reste appliqué en premier — un rapport
    ``societe`` ne franchit JAMAIS la frontière du tenant.
    """
    serializer_class = RapportDefinitionSerializer
    parser_classes = [JSONParser]
    queryset = RapportDefinition.objects.all()

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        return qs.filter(
            Q(owner=user)
            | Q(partage=RapportDefinition.Partage.SOCIETE)
            | Q(owner__isnull=True)
        ).distinct()

    # NTEXT36 — audit plateforme. L'aide est importée PARESSEUSEMENT (dans la
    # méthode) pour ne pas créer d'arête d'import au chargement du module :
    # ce fichier reste sans dépendance d'app métier en tête de fichier.
    def _audit_plateforme(self, identifiant, libelle, old=None, new=None):
        from apps.customfields.audit_plateforme import journaliser_plateforme

        utilisateur = self.request.user
        journaliser_plateforme(
            company=getattr(utilisateur, 'company', None), user=utilisateur,
            cible='rapport', identifiant=identifiant,
            libelle=libelle, old=old, new=new)

    def perform_create(self, serializer):
        # company forcée côté serveur (socle) ; owner = utilisateur courant.
        serializer.save(company=self.request.user.company,
                        owner=self.request.user)
        self._audit_plateforme(
            serializer.instance.pk, 'Définition de rapport créée',
            old=None, new=serializer.instance.titre)

    def perform_update(self, serializer):
        avant = serializer.instance.titre
        super().perform_update(serializer)
        self._audit_plateforme(
            serializer.instance.pk, 'Définition de rapport modifiée',
            old=avant, new=serializer.instance.titre)

    def perform_destroy(self, instance):
        avant, identifiant = instance.titre, instance.pk
        super().perform_destroy(instance)
        self._audit_plateforme(
            identifiant, 'Définition de rapport supprimée',
            old=avant, new=None)

    def perform_content_negotiation(self, request, force=False):
        # NTEXT11 — ``export()`` réutilise ``?format=csv|xlsx`` pour choisir
        # le format du FICHIER exporté, mais DRF réserve CE MÊME nom de
        # paramètre pour choisir le RENDERER de la réponse
        # (``URL_FORMAT_OVERRIDE``). Sans court-circuit, la négociation de
        # contenu — qui tourne dans ``APIView.initial()``, AVANT d'atteindre
        # ``export()`` — échoue en ``Http404`` dès qu'aucun renderer « csv »/
        # « xlsx » n'est enregistré (seuls JSON/Browsable le sont ici).
        # ``export()`` répond TOUJOURS par un ``HttpResponse`` brut (jamais
        # un ``Response`` DRF) : le renderer négocié n'est donc jamais
        # utilisé pour cette action, on peut la court-circuiter sans risque.
        if self.action == 'export':
            from rest_framework.renderers import JSONRenderer
            return (JSONRenderer(), 'application/json')
        return super().perform_content_negotiation(request, force=force)

    @extend_schema(request=None, responses=inline_serializer('RapportExecution', {
        'rows': drf_serializers.ListField(child=drf_serializers.DictField()),
        'pivot': drf_serializers.JSONField(required=False),
    }))
    @action(detail=True, methods=['post'], url_path='executer')
    def executer(self, request, pk=None):
        """Rejoue la définition et renvoie ``{rows}`` (+ ``pivot`` si demandé)."""
        from core import data_explorer
        from core.formula import FormulaError
        from core.pivot import PivotSpec, build_pivot

        obj = self.get_object()
        try:
            rows = data_explorer.run_query(
                obj.dataset, request.user.company, request.user,
                obj.spec or {})
        except data_explorer.DatasetInconnu as exc:  # ENF11 : la définition existe
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        except (data_explorer.ChampNonAutorise, FormulaError) as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)

        pivot_spec = obj.pivot_spec or {}
        # Sans ``pivot_spec`` : résultat PLAT, la clé ``pivot`` reste ABSENTE
        # (comportement inchangé, affirmé par le test backend). Les deux formes
        # sont écrites en LITTÉRAL — une clé posée dynamiquement est invisible
        # à `scripts/check_api_shapes.py`, qui déclarait alors « le serveur ne
        # renvoie aucun champ pivot » à l'écran qui l'affiche pourtant.
        if not pivot_spec:
            return Response({'rows': rows})

        try:
            spec = PivotSpec(**pivot_spec)
        except (TypeError, ValueError) as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            pivot = build_pivot(rows, spec)
        except FormulaError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response({'rows': rows, 'pivot': pivot})

    @extend_schema(
        parameters=[OpenApiParameter('format', OpenApiTypes.STR, required=False,
                                     enum=['csv', 'xlsx']),
                    PARAM_SORTIE],
        responses={409: OpenApiResponse(description='Dataset stocké inconnu.'),
                   (200, 'text/csv'): OpenApiTypes.STR,
                   (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
    # ASEC50 / D-ASEC-4 — la garde du viewset (``ScopedPermission``) ET le
    # code ``reporting_export`` : décocher « Exporter » ferme l'export.
    @action(detail=True, methods=['get'], url_path='export',
            permission_classes=[ScopedPermission,
                                DroitDeLaGrille('reporting_export')])
    def export(self, request, pk=None):
        """NTEXT11 — export ``?format=csv|xlsx`` de la définition rejouée.

        RÉUTILISE l'infra d'export déjà en place pour les abonnements
        (``rapport_abonnements`` : mêmes aplatissements plat/croisé, même
        constructeur xlsx partagé ``apps.records.xlsx``) — aucun second moteur
        de rendu. Un rapport croisé sort avec ses totaux de ligne et de
        colonne ; un rapport plat avec ses en-têtes de champ.

        Le CSV est une sortie « données » : une ligne d'en-têtes, les lignes,
        et un plafond atteint se dit dans le NOM. L'Excel suit ``?sortie=``.

        GARDE PRIX D'ACHAT : toute colonne sous permission du dataset
        (``gated_fields``, AANA25) ou trahissant un prix d'achat / une marge
        est RETIRÉE du fichier (jamais d'export client-facing d'une donnée de
        marge, règle du repo), quelle que soit la définition.
        """
        import io

        from django.http import HttpResponse

        from core import data_explorer
        from core.formula import FormulaError

        from .rapport_abonnements import (
            _lignes_pivot, _lignes_plates, executer_definition,
        )

        sortie_demandee(request)  # sortie inconnue = 400, avant tout calcul
        obj = self.get_object()
        fmt = (request.query_params.get('format') or 'csv').strip().lower()
        if fmt not in ('csv', 'xlsx'):
            return Response(
                {'detail': "Format non supporté : utilisez « csv » ou "
                           "« xlsx »."},
                status=status.HTTP_400_BAD_REQUEST)
        try:
            # AANA25 — l'export s'exécute au nom du LECTEUR (sa portée, ses
            # permissions), jamais du propriétaire de la définition.
            data_explorer.exiger_export_dataset(obj.dataset, request.user)  # ADRG76
            rows, pivot = executer_definition(obj, lecteur=request.user)
        except data_explorer.DatasetInconnu as exc:  # ENF11 : la définition existe
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        except (data_explorer.ChampNonAutorise, FormulaError,
                TypeError, ValueError) as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)

        entetes, lignes = (_lignes_pivot(pivot) if pivot
                           else _lignes_plates(rows))
        entetes, lignes = _sans_colonnes_interdites(
            entetes, lignes, obj.dataset)

        limite = plafond_atteint(obj.spec, len(rows))
        base = obj.titre or obj.dataset or 'rapport'
        nom = ''.join(
            c for c in base if c.isalnum() or c in ('-', '_')) or 'rapport'

        if fmt == 'xlsx':
            try:
                return export_xlsx(
                    f'{nom}.xlsx', entetes, lignes, base[:31], request=request,
                    coupure=(limite, None) if limite else None)
            except Exception:  # pragma: no cover - dépend d'openpyxl
                logger.warning("export : échec ignoré, comportement dégradé", exc_info=True)
                return Response(
                    {'detail': "Export xlsx indisponible sur ce serveur : "
                               "réessayez au format csv."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE)

        tampon = io.StringIO()
        from apps.records.xlsx import EcrivainCsvNeutralise
        writer = EcrivainCsvNeutralise(tampon)
        if entetes:
            writer.writerow(entetes)
        writer.writerows(lignes)
        reponse = HttpResponse(
            tampon.getvalue().encode('utf-8-sig'),
            content_type='text/csv; charset=utf-8')
        coupe = f'_limite-{limite}' if limite else ''
        reponse['Content-Disposition'] = (
            f'attachment; filename="{nom}{coupe}.csv"')
        return reponse


#: AANA25 — la liste de noms ``COLONNES_INTERDITES`` est REMPLACÉE par une
#: DÉRIVATION : les colonnes interdites d'une sortie de rapport sont les
#: ``gated_fields`` déclarés par le dataset (``core.data_explorer``,
#: AUD801 : ``prix_achat``/``valeur_achat`` du stock, ``montant`` d'un bon de
#: commande fournisseur, ``cout`` d'un ticket SAV…). Un nouveau champ sous
#: permission déclaré par une app est donc filtré PARTOUT sans retoucher ce
#: fichier. Seuls restent écrits ici les deux invariants du dépôt (CLAUDE.md :
#: prix d'achat et marge ne figurent jamais dans une sortie client).
_INVARIANTS_INTERNES = ('prix_achat', 'marge')


def champs_gated(dataset=None):
    """AANA25 — noms des champs sous permission d'un dataset (``gated_fields``).

    ``dataset`` absent : l'UNION de tous les datasets enregistrés (rendu dont
    la source n'est pas connue). Dataset inconnu : ensemble vide (le moteur
    lèvera de toute façon ``DatasetInconnu`` à l'exécution)."""
    from core import data_explorer

    if dataset:
        try:
            definition = data_explorer.get_dataset(dataset)
        except data_explorer.DatasetInconnu:
            return set()
        return set((definition.get('gated_fields') or {}).keys())
    noms = set()
    for entree in data_explorer.list_datasets():
        noms |= champs_gated(entree['name'])
    return noms


def _racine(chemin):
    return str(chemin or '').split('__')[0]


def spec_sans_champs_gated(dataset, spec):
    """AANA25 — copie de ``spec`` d'où les champs sous permission du dataset
    sont retirés de TOUTES les positions (select, filtres, group_by, tris,
    agrégats) — même règle que le moteur pour un lecteur sans permission,
    appliquée ICI quel que soit l'acteur : une sortie de rapport (e-mail,
    lien public, fichier exporté) ne porte JAMAIS de prix d'achat."""
    spec = dict(spec or {})
    interdits = champs_gated(dataset)
    if not interdits:
        return spec
    if 'select' in spec:
        spec['select'] = [f for f in spec.get('select') or []
                          if _racine(f) not in interdits]
    if 'filters' in spec:
        spec['filters'] = {k: v for k, v in (spec.get('filters') or {}).items()
                           if _racine(k) not in interdits}
    if 'group_by' in spec:
        spec['group_by'] = [f for f in spec.get('group_by') or []
                            if _racine(f) not in interdits]
    if 'order_by' in spec:
        spec['order_by'] = [o for o in spec.get('order_by') or []
                            if _racine(str(o).lstrip('-')) not in interdits]
    if 'aggregates' in spec:
        spec['aggregates'] = [
            a for a in spec.get('aggregates') or []
            if _racine((a or {}).get('field') or '') not in interdits]
    return spec


def _colonne_interdite(colonne, interdits):
    nom = str(colonne).strip().lower().replace(' ', '_')
    if any(mot in nom for mot in _INVARIANTS_INTERNES):
        return True
    return any(nom == champ or nom.startswith(champ + '__')
               or nom.endswith('_' + champ) for champ in interdits)


def _sans_colonnes_interdites(entetes, lignes, dataset=None):
    """Retire des en-têtes ET des lignes toute colonne sous permission.

    AANA25 — la liste est DÉRIVÉE des ``gated_fields`` du ``dataset`` (union
    de tous les datasets s'il est inconnu), plus les invariants du dépôt."""
    if not entetes:
        return entetes, lignes
    interdits = champs_gated(dataset)
    gardes = [
        i for i, entete in enumerate(entetes)
        if not _colonne_interdite(entete, interdits)
    ]
    if len(gardes) == len(entetes):
        return entetes, lignes
    return (
        [entetes[i] for i in gardes],
        [[ligne[i] for i in gardes if i < len(ligne)] for ligne in lignes],
    )


def sans_cles_interdites(rows, dataset=None):
    """AANA25 — même filtre sur des lignes-dictionnaires (widgets, requêtes)."""
    interdits = champs_gated(dataset)
    return [{k: v for k, v in (row or {}).items()
             if not _colonne_interdite(k, interdits)} for row in rows or []]
