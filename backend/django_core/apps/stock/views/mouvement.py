from django.db.models import Case, CharField, OuterRef, Q, Value, When
from django.db.models.functions import Replace
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework.parsers import JSONParser
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework import serializers
from ..openapi_helpers import BINARY, DATE_OU_VIDE, ID_OU_VIDE, LISTE, P, STR, XLSX, corps
from core.idempotency import IdempotentCreateMixin  # ACNC22
from core.viewsets import CompanyScopedModelViewSet
from core.champs_stricts import QUANTITE_MAX
from ..droits_gestes import chantier_tu
from ..droits_magasin import PeutSortirDuStock, gere_le_magasin
from ..erreurs_achats import ConflitEtat, debordement_compteur_en_409
from ..models import Produit, MouvementStock
from ..utils.params import choix_ou_400, date_ou_400, id_requete_ou_400
from ..serializers import MouvementStockSerializer
from ..serializers_sortie import MouvementSaisiReponse, MouvementSaisiSerializer
from authentication.permissions import LectureDuModule, IsAdminRole
from apps.roles.permissions import DroitDeLaGrille, droits_de_la_grille  # ASEC70
import logging

logger = logging.getLogger(__name__)

READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']

# NOTE: ce module fait partie du découpage de l'ancien views.py monolithe
# (un module par ressource). Comportement et symboles inchangés : le
# package __init__ ré-exporte toutes les vues publiques.


@extend_schema_view(list=extend_schema(parameters=[P('type_mouvement', STR, False, 'Type de mouvement'),
                                                   P('produit', ID_OU_VIDE, False, 'Produit (id)'),
                                                   P('date_min', DATE_OU_VIDE), P('date_max', DATE_OU_VIDE)]),
                    create=extend_schema(responses={201: MouvementSaisiReponse}))
class MouvementStockViewSet(IdempotentCreateMixin, CompanyScopedModelViewSet):  # ACNC22 — rejeu sans doublon
    # ARC4 — sweep : base transverse unique (TenantMixin + ModelViewSet, via
    # CompanyScopedModelViewSet). get_queryset AJOUTE le garde-fou
    # produit__company (belt-and-braces contre une référence produit
    # inter-société) par-dessus le scoping société de la base — comportement
    # inchangé.
    queryset = MouvementStock.objects.select_related(
        'produit', 'created_by'
    ).all()
    serializer_class = MouvementStockSerializer
    # ASTK28 — registre APPEND-ONLY par l'API comme par l'admin (AUD215) :
    # un mouvement posé ne se modifie ni ne se supprime (PUT/PATCH/DELETE →
    # 405) ; une erreur se corrige par un mouvement inverse. Même patron que
    # MouvementRebutViewSet (views/wms.py).
    http_method_names = ['get', 'post', 'head', 'options']
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['produit__nom', 'reference', 'note']
    ordering_fields = ['date', 'type_mouvement', 'quantite']
    ordering = ['-date']

    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in READ_ACTIONS + ['export_xlsx', 'agregation', 'telecharger_export']:
            return [LectureDuModule(), *droits_de_la_grille(
                self, export_xlsx=[DroitDeLaGrille('stock_export')],
                agregation=[DroitDeLaGrille('stock_export', export=('xlsx',))])]  # ASEC88
        elif self.action == 'create':
            return [PeutSortirDuStock()]
        else:
            return [IsAdminRole()]

    def get_serializer_class(self):
        return MouvementSaisiSerializer if self.action == 'create' else MouvementStockSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.company_id:
            # produit__company belt-and-braces guard against cross-tenant
            # produit references slipping in (company= is already applied by
            # the base — this narrows further, never re-widens).
            qs = qs.filter(produit__company=user.company)
        # FG60 — Filtres supplémentaires
        params = self.request.query_params
        type_mv = params.get('type_mouvement')
        if type_mv:
            qs = qs.filter(type_mouvement=type_mv)
        # CI #997 fuzz — bornes publiées « date OU vide » et lues strictement
        # (``abc`` faisait un 500 ORM) ; produit : id entier ou vide.
        produit_id = id_requete_ou_400(self.request, 'produit')
        if produit_id is not None:
            qs = qs.filter(produit_id=produit_id)
        date_min = date_ou_400(params.get('date_min'), 'date_min')
        if date_min:
            qs = qs.filter(date__date__gte=date_min)
        date_max = date_ou_400(params.get('date_max'), 'date_max')
        if date_max:
            qs = qs.filter(date__date__lte=date_max)
        if not gere_le_magasin(user) and user.company_id:
            # ASTK352 — le chantier d'un autre n'est pas nommé ; ses propres gestes restent entiers.
            citee = Replace(OuterRef('reference'), Value('RETOUR-'), Value(''))
            qs = qs.annotate(chantier_tu=Case(
                When(created_by=user, then=Value(None)),
                default=chantier_tu(
                    user.company, user, Q(reference=citee) | Q(pk=OuterRef('contexte__installation_id')), 'note'),
                output_field=CharField()))
        return qs

    @extend_schema(request=None, parameters=[P('type_mouvement', STR, False, 'Type de mouvement'),
                                             P('produit', ID_OU_VIDE, False, 'Produit (id)'),
                                             P('date_min', DATE_OU_VIDE), P('date_max', DATE_OU_VIDE)],
                   responses={XLSX: BINARY,
                              202: corps('MouvementsExportAsyncReponse', detail=serializers.CharField(),
                                         job_id=serializers.IntegerField(), statut=serializers.CharField(),
                                         status=serializers.CharField(), rows=serializers.IntegerField(),
                                         status_url=serializers.CharField())})
    @action(detail=False, methods=['post'], url_path='export-xlsx',
            permission_classes=[LectureDuModule, DroitDeLaGrille('stock_export')])
    def export_xlsx(self, request):
        """FG60 — Export Excel de la liste des mouvements de stock (INTERNE).
        Prix d'achat jamais inclus.

        APRF34 — au-delà du seuil NTPLT30 (``NTPLT30_EXPORT_ROW_THRESHOLD``,
        défaut 5 000) l'export part en tâche de fond par ``core.jobs.submit`` :
        réponse 202 ``{job_id, statut}`` (même forme que SCA41), livrable dans
        MinIO, notification « export prêt ». En dessous : synchrone, fichier
        inchangé. La tâche reçoit les ids DANS L'ORDRE de la liste filtrée →
        même contenu que l'export synchrone."""
        from apps.records.storage import should_async_export
        from ..services import export_mouvements_xlsx
        qs = self.filter_queryset(self.get_queryset())
        n_rows = qs.count()
        if not should_async_export(n_rows):
            return export_mouvements_xlsx(request.user.company, qs)

        from core.jobs import submit
        from ..services import MOUVEMENTS_EXPORT_JOB_KIND
        from ..tasks import export_mouvements_xlsx_task
        ids = list(qs.values_list('pk', flat=True))
        try:
            job = submit(
                MOUVEMENTS_EXPORT_JOB_KIND, export_mouvements_xlsx_task,
                company=request.user.company, user=request.user,
                mouvement_ids=ids)
        except Exception:  # noqa: BLE001 — broker down : job déjà en échec (D-ENF22-BLE001)
            logger.warning(
                "mouvement.MouvementStockViewSet.export_xlsx : erreur ignorée (mode dégradé)", exc_info=True)
            return Response(
                {'detail': "L'export n'a pas pu être lancé, réessayez."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response(
            {
                'detail': ('Export volumineux — préparation en arrière-plan. '
                           'Une notification vous préviendra quand le '
                           'fichier sera prêt.'),
                'job_id': job.pk,
                'statut': job.statut,
                'status': 'pending',
                'rows': n_rows,
                'status_url': f'/api/django/core/jobs-status/{job.pk}/',
            },
            status=status.HTTP_202_ACCEPTED)

    # headless: lien de notification d'export (tasks.py), ouvert en chargement complet (cookie)
    @extend_schema(request=None, responses={XLSX: BINARY, 404: None},
                   parameters=[OpenApiParameter('token', str, OpenApiParameter.PATH)])
    @action(detail=False, methods=['get'], permission_classes=[LectureDuModule],
            url_path=r'telecharger-export/(?P<token>[^/.]+)')
    def telecharger_export(self, request, token=None):
        """APRF43 — livre l'export asynchrone des mouvements (lien de la
        notification) via Django : jeton ``core.signed_download`` actif, non
        expiré, de la SOCIÉTÉ de l'utilisateur ; sinon 404 (jamais de fuite)."""
        from django.http import Http404, HttpResponse
        from core.models import SignedDownload
        from apps.records.storage import fetch_attachment
        from apps.records.xlsx import XLSX_CONTENT_TYPE
        lien = SignedDownload.objects.filter(
            token=token, company_id=request.user.company_id, actif=True).first()
        if lien is None or lien.expire or not lien.object_key.startswith(
                f'exports/{request.user.company_id}/'):
            raise Http404
        data, _err = fetch_attachment(lien.object_key)
        if data is None:
            raise Http404
        response = HttpResponse(data, content_type=XLSX_CONTENT_TYPE)
        response['Content-Disposition'] = 'attachment; filename="mouvements-stock.xlsx"'
        return response

    @extend_schema(parameters=[P('group_by', STR, False, 'Regroupement', ['produit', 'type', 'mois', 'emplacement']),
                               P('date_min', DATE_OU_VIDE), P('date_max', DATE_OU_VIDE),
                               P('export', STR, False, 'xlsx pour télécharger', ['xlsx'])],
                   responses={200: LISTE, XLSX: BINARY})
    @action(detail=False, methods=['get'], url_path='agregation',
            permission_classes=[LectureDuModule, DroitDeLaGrille('stock_export', export=('xlsx',))])
    def agregation(self, request):
        """ZSTK7 — « Reporting ▸ Moves History » : quantités entrées/sorties/
        nettes agrégées par produit/type/mois/emplacement sur une période.
        INTERNE. ``?export=xlsx`` télécharge le même agrégat (jamais
        ``?format=``, réservé au routage DRF)."""
        from ..selectors import mouvements_agreges

        group_by = request.query_params.get('group_by', 'produit')
        try:
            rows = mouvements_agreges(
                request.user.company, group_by=group_by,
                date_min=date_ou_400(request.query_params.get('date_min'), 'date_min'),
                date_max=date_ou_400(request.query_params.get('date_max'), 'date_max'))
        except ValueError as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if choix_ou_400(request.query_params.get('export'), 'export',
                        ('xlsx',)) == 'xlsx':
            from apps.records.xlsx import build_xlsx_response
            headers = ['Groupe', 'Entrées', 'Sorties', 'Rebuts',
                       'Ajustements', 'Net']
            xlsx_rows = [
                [r['libelle'], r['entrees'], r['sorties'], r['rebuts'],
                 r['ajustements'], r['net']]
                for r in rows]
            return build_xlsx_response(
                'mouvements-agregation.xlsx', headers, xlsx_rows,
                sheet_title='Agrégation mouvements')
        return Response(rows)

    #: ASTK34 — types qui ont leur PROPRE chemin (contrôles, emplacements,
    #: motif) et ne se posent donc jamais par cette route générique.
    TYPES_REFUSES = {
        MouvementStock.TypeMouvement.TRANSFERT: (
            'Un transfert se fait depuis les transferts de stock '
            '(source et destination), pas par un mouvement libre.'),
        MouvementStock.TypeMouvement.REBUT: (
            'Un rebut se déclare par la déclaration de rebut (motif '
            'obligatoire), pas par un mouvement libre.'),
    }

    def perform_create(self, serializer):
        """ASTK34 — tout mouvement saisi passe par ``record_stock_movement``
        (service unique : registre, ``quantite_stock``, alerte seuil XSTK23,
        événement ``mouvement_stock_enregistre`` du miroir comptable).

        Sémantique de ``quantite`` conservée côté écran : ENTREE/SORTIE = une
        quantité ; AJUSTEMENT = le NIVEAU visé, converti ici en écart signé
        (le mouvement porte ``quantite`` = |écart|, avant → après)."""
        from rest_framework.exceptions import ValidationError
        from ..services import record_stock_movement
        from ..services_sortie import SortieDuMagasin
        donnees = serializer.validated_data
        # ASTK5 — le produit d'une autre société est refusé dès la résolution
        # du champ (sérialiseur borné société : « objet inexistant »).
        produit = donnees['produit']
        user = self.request.user
        qte = donnees['quantite']
        type_mv = donnees['type_mouvement']
        if type_mv in self.TYPES_REFUSES:
            raise ValidationError(
                {'type_mouvement': self.TYPES_REFUSES[type_mv]})
        # ERR10 — la quantité d'une ENTREE/SORTIE doit être strictement
        # positive : on n'accepte ni 0, ni négatif (un négatif transformerait
        # silencieusement une SORTIE en augmentation de stock — corruption /
        # fraude).
        if type_mv in (
            MouvementStock.TypeMouvement.ENTREE,
            MouvementStock.TypeMouvement.SORTIE,
        ) and (qte is None or qte <= 0):
            raise ValidationError(
                {'quantite': 'La quantité doit être strictement positive.'})
        if (type_mv == MouvementStock.TypeMouvement.AJUSTEMENT
                and (qte is None or qte < 0)):
            raise ValidationError(
                {'quantite': 'Le niveau de stock visé ne peut pas être '
                             'négatif.'})
        # CI #997 fuzz (3) — plafond métier publié (``maximum``), vérifié
        # AVANT tout calcul : ``2147483646`` en entrée débordait au save (500).
        if qte is not None and qte > QUANTITE_MAX:
            raise ValidationError(
                {'quantite': f'Quantité au plus égale à {QUANTITE_MAX}.'})
        # ERR23 — section critique atomique + verrou de ligne produit pour que
        # des SORTIEs concurrentes ne perdent pas de mise à jour et ne
        # corrompent pas les colonnes d'audit quantite_avant/quantite_apres.
        # CI #997 fuzz (3) — un compteur (produit, casier) qui déborderait sa
        # colonne : 409 nommé (l'état s'oppose), jamais un 500.
        with debordement_compteur_en_409():
            from apps.installations.promesse_du_magasin import verrouiller_le_chantier
            verrouiller_le_chantier(donnees.get('installation'))  # avant l'article
            produit = (Produit.objects.select_for_update()
                       .get(pk=produit.pk))
            qte_avant = produit.quantite_stock
            if type_mv == MouvementStock.TypeMouvement.ENTREE:
                qte_apres = qte_avant + qte
                quantite = qte
            elif type_mv == MouvementStock.TypeMouvement.SORTIE:
                # ERR10, ASTK248 — jamais sous zéro, jamais la part en
                # quarantaine : c'est l'ÉTAT du stock qui s'oppose -> 409.
                sortie = SortieDuMagasin(produit, qte, donnees, user)
                qte_apres = qte_avant - qte
                quantite = qte
            else:
                # AJUSTEMENT — niveau visé → écart signé.
                qte_apres = qte
                quantite = abs(qte_apres - qte_avant)
                if quantite == 0:
                    raise ConflitEtat(
                        'Le niveau saisi est déjà le stock actuel '
                        f'({qte_avant}) : aucun ajustement à poser.')
            note = donnees.get('note')
            if type_mv == MouvementStock.TypeMouvement.SORTIE:
                # ERR-ASTK205 — SORTIE manuelle sans lot sur un produit suivi
                # par lot : permise, mais « Non affectée à un lot » au
                # registre (écart nommé, jamais muet).
                from ..services_wms import note_sortie_sans_lot
                note = note_sortie_sans_lot(produit.company, produit, note)
            mouvement = record_stock_movement(
                company=produit.company, produit=produit,
                type_mouvement=type_mv, quantite=quantite,
                quantite_avant=qte_avant, quantite_apres=qte_apres,
                reference=donnees.get('reference'),
                note=note, created_by=user,
                emplacement_source=donnees.get('emplacement_source'), bin_source=donnees.get('bin_source'),
                bin_destination=donnees.get('bin_destination'))
            unite = donnees.get('unite_logistique')
            if unite is not None:
                # Colonne descriptive du mouvement qui vient d'être posé (le
                # service ne la porte pas) : jamais une quantité.
                MouvementStock.objects.filter(pk=mouvement.pk).update(
                    unite_logistique=unite)
                mouvement.unite_logistique = unite
            if type_mv == MouvementStock.TypeMouvement.SORTIE:
                sortie.terminer(mouvement)
        serializer.instance = mouvement
