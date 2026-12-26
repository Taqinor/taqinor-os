from django.db import transaction
from django.http import HttpResponse
from drf_spectacular.utils import extend_schema, extend_schema_view, inline_serializer
from rest_framework.parsers import JSONParser
from rest_framework import filters, serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response
from ..openapi_helpers import BINARY, ID_OU_VIDE, LISTE, P, PDF, STR, choix_ou_vide, corps
from ..corps_achats import ReceptionCrossDockCorps, valider_corps
from ..utils.params import etiquette_options_ou_400
from core.viewsets import CompanyScopedModelViewSet
from apps.ventes.utils.references import create_with_reference
from ..erreurs_achats import ConflitEtat, statut_refus_metier
from ..models import Produit, ReceptionFournisseur
from ..serializers import FactureFournisseurSerializer
from ..trop_recu import ReceptionAvecTropRecuSerializer, cloturer_annulation
from ..abimes_reception import (
    clore_a_l_annulation, lignes_inchangees, refuser_facture_sans_bon)
from .abimes_reception import PhotosReceptionActionsMixin
from authentication.permissions import (
    LectureDuModule,
    IsAdminRole,
    IsResponsableOrAdmin,
    HasPermissionOrLegacy,
)

#: ``?code=`` du scan GS1 : AI 01 + GTIN, puis tout sauf le caractère nul (refusé
#: partout en requête — le motif ouvert ``^01[0-9]{14}`` le publiait conforme).
MOTIF_CODE_GS1 = r'^01[0-9]{14}[^\u0000]*$'

READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']

# NOTE: ce module fait partie du découpage de l'ancien views.py monolithe
# (un module par ressource). Comportement et symboles inchangés : le
# package __init__ ré-exporte toutes les vues publiques.


from .qualite_reception import ControleReceptionActionsMixin  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
from .catch_weight import PeseeLigneActionsMixin  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
from .document_fige import DocumentFigeMixin  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)


@extend_schema_view(list=extend_schema(parameters=[
    P('bon_commande', ID_OU_VIDE), P('statut', choix_ou_vide(ReceptionFournisseur.Statut.values))]))
class ReceptionFournisseurViewSet(DocumentFigeMixin,
                                  ControleReceptionActionsMixin,
                                  PeseeLigneActionsMixin,
                                  PhotosReceptionActionsMixin,
                                  CompanyScopedModelViewSet):
    """G5 — Réceptions fournisseur (goods-in / entrée de marchandises).

    Numérotation sans trou (préfixe REC). La confirmation incrémente le stock
    via MouvementStock (ENTREE) pour chaque ligne reçue, avance les quantités
    reçues du BCF et son statut, et reste IDEMPOTENTE (une réception confirmée
    ne re-crée jamais de mouvement). Usage INTERNE."""
    queryset = ReceptionFournisseur.objects.select_related(
        'bon_commande', 'bon_commande__fournisseur', 'recu_par', 'created_by',
    ).select_related('detail').prefetch_related(
        'lignes__produit', 'lignes__abimes__regle_par', 'points_a_verifier').all()
    serializer_class = ReceptionAvecTropRecuSerializer
    # ASTK25 — confirmée (stock entré, BCF avancé) ou annulée : figée.
    messages_document_fige = {
        ReceptionFournisseur.Statut.CONFIRME:
            'Réception confirmée : non modifiable.',
        ReceptionFournisseur.Statut.ANNULE:
            'Réception annulée : non modifiable.',
    }
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        'reference', 'bon_commande__reference',
        'bon_commande__fournisseur__nom', 'note',
    ]
    ordering_fields = ['date_creation', 'date_reception', 'statut', 'reference']
    ordering = ['-date_creation']

    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in READ_ACTIONS + [
                'scan_gs1', 'etiquettes', 'suggestions_rangement',
                'proposer_cross_dock',
                # NTWMS34 — l'état de l'échantillonnage est une LECTURE.
                'echantillonnage', 'fichier_photo',
                # NTWMS37 — consulter les relevés à unité variable : LECTURE.
                'pesees']:
            # NTWMS2 — les suggestions de rangement sont une LECTURE (elles
            # n'écrivent rien) : même garde que les autres lectures. Ce
            # `get_permissions` prime sur le `permission_classes` de l'@action,
            # d'où ce cas explicite — sinon repli IsAdminRole.
            return [LectureDuModule()]
        elif self.action in WRITE_ACTIONS + [
                'confirmer', 'annuler', 'affecter_cross_dock', 'photos',
                # NTWMS34 — la saisie du verdict qualité est une ÉCRITURE.
                'controle_qualite',
                # NTWMS37 — la saisie d'un relevé réel est une ÉCRITURE.
                'pesee_ligne',
                # AUD226 — le rapprochement des écarts de pesée pose un
                # ajustement de stock : ÉCRITURE (ce get_permissions prime sur
                # le permission_classes de l'@action, d'où ce cas explicite).
                'rapprocher_pesees']:
            # ASTK18 (D-ASTK-3) — « réceptionner » : créer/confirmer/annuler
            # une réception, contrôle qualité, pesée, cross-dock exigent le
            # code fin ``achats_receptionner`` (Administrateur + Technicien
            # responsable ; repli légacy responsable/admin sans rôle fin).
            return [HasPermissionOrLegacy('achats_receptionner')()]
        elif self.action == 'facturer':
            # « facturer » déclarait IsResponsableOrAdmin sur son décorateur
            # mais ce get_permissions l'écrasait vers IsAdminRole (le repli
            # par défaut) — bug préexistant attrapé par le test P2P YTEST6.
            # ASTK19 (D-ASTK-3) — facturer une réception = « payer ».
            return [HasPermissionOrLegacy('achats_payer')()]
        elif self.action == 'destroy':
            return [IsAdminRole()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        from ..utils.params import id_requete_ou_400, statut_requete_ou_400
        bon_id = id_requete_ou_400(self.request, 'bon_commande')
        if bon_id is not None:
            qs = qs.filter(bon_commande_id=bon_id)
        statut = statut_requete_ou_400(
            self.request, ReceptionFournisseur.Statut.values)
        if statut:
            qs = qs.filter(statut=statut)
        return qs

    def perform_create(self, serializer):
        company = self.request.user.company

        def _save(ref):
            return serializer.save(
                reference=ref, company=company,
                created_by=self.request.user,
            )
        create_with_reference(ReceptionFournisseur, 'REC', company, _save)

    def perform_update(self, serializer):
        """ENF11 (nocturne 15/10) — ``lignes`` est un sérialiseur imbriqué que
        ``ModelSerializer.update`` refuse (AssertionError → 500). Les lignes
        d'une réception sont rattachées aux lignes du BCF et plafonnées au reste
        dû À SA CRÉATION : les remplacer ensuite contournerait ce plafond.
        Refus d'état (409) : annuler la réception et la recréer."""
        lignes = serializer.validated_data.get('lignes')
        if lignes is not None and not lignes_inchangees(serializer.instance, lignes):
            raise ConflitEtat(
                "Les lignes d'une réception se saisissent à sa création : "
                'annulez-la et recréez-la pour les changer.')
        super().perform_update(serializer)

    @extend_schema(parameters=[P('code', STR, True,
                                 'Code GS1-128 / DataMatrix (AI 01 + GTIN 14 chiffres en tête)',
                                 pattern=MOTIF_CODE_GS1)],
                   responses=corps('ReceptionScanGs1Reponse', produit_id=serializers.IntegerField(),
                                   produit_nom=serializers.CharField(),
                                   numeros_serie=serializers.ListField(child=serializers.CharField(), allow_null=True),
                                   numero_lot=serializers.CharField(allow_null=True),
                                   date_peremption=serializers.CharField(allow_null=True)))
    @action(detail=False, methods=['get'], url_path='scan-gs1')
    def scan_gs1(self, request):
        """XSTK4 — décompose un code GS1-128/DataMatrix (query param
        ``code``) et résout le produit via le GTIN (= `Produit.code_barres`,
        XSTK3), scopé société. Renvoie ``{produit_id, numeros_serie,
        numero_lot, date_peremption}`` prêt à préremplir la ligne de
        réception (``LigneReceptionFournisseur``). GTIN inconnu → 404
        propre ; code sans AI '01' reconnu → 400 (code illisible)."""
        from ..gs1 import parse_gs1

        code = (request.query_params.get('code') or '').strip()
        if not code:
            return Response(
                {'detail': 'Code illisible.'},
                status=status.HTTP_400_BAD_REQUEST)

        parsed = parse_gs1(code)
        gtin = parsed.get('gtin')
        if not gtin:
            return Response(
                {'detail': 'Code illisible.'},
                status=status.HTTP_400_BAD_REQUEST)

        produit = Produit.objects.filter(
            company=request.user.company, code_barres=gtin).first()
        if produit is None:
            return Response(
                {'detail': 'Produit introuvable pour ce GTIN.'},
                status=status.HTTP_404_NOT_FOUND)

        serie = parsed.get('serie')
        return Response({
            'produit_id': produit.id,
            'produit_nom': produit.nom,
            'numeros_serie': [serie] if serie else None,
            'numero_lot': parsed.get('lot'),
            'date_peremption': (
                parsed['date_peremption'].isoformat()
                if parsed.get('date_peremption') else None),
        })

    @extend_schema(parameters=[P('symbology', STR, False, 'Symbologie', ['qr', 'code128'], vide=True),
                               P('sortie', STR, False, 'html pour la version HTML', ['html', 'pdf'], vide=True)],
                   responses={PDF: BINARY, (200, 'text/html'): STR})
    @action(detail=True, methods=['get'], url_path='etiquettes')
    def etiquettes(self, request, pk=None):
        """ZSTK6 — planche d'étiquettes lot/série depuis les lignes de CETTE
        réception : une étiquette PAR série reçue (`numeros_serie`, jeton
        `SERIE:<produit>:<valeur>`) + une PAR lot renseigné (`numero_lot`,
        jeton `LOT:<produit>:<valeur>`). Réutilise le moteur N20
        (`labels.render_labels_html`) — jamais de prix affiché.

        Paramètres : ``symbology`` (qr défaut | code128), ``sortie`` (pdf
        défaut | html)."""
        from .. import labels
        from apps.ventes.utils.pdf import _html_to_pdf

        reception = self.get_object()
        symbology, sortie = etiquette_options_ou_400(request)

        items = []
        for ligne in reception.lignes.select_related('produit').all():
            if ligne.produit_id is None:
                continue
            nom = ligne.produit.nom
            for serie in (ligne.numeros_serie or []):
                if not serie:
                    continue
                items.append({
                    'token': labels.serie_token(ligne.produit_id, serie),
                    'titre': nom,
                    'sous_titre': f'N° série {serie}',
                })
            if ligne.numero_lot:
                items.append({
                    'token': labels.lot_token(
                        ligne.produit_id, ligne.numero_lot),
                    'titre': nom,
                    'sous_titre': f'Lot {ligne.numero_lot}',
                })
        if not items:
            return Response(
                {'detail': 'Aucun n° de série/lot sur cette réception.'},
                status=status.HTTP_404_NOT_FOUND)

        html = labels.render_labels_html(items, symbology=symbology)
        if sortie == 'html':
            return HttpResponse(html, content_type='text/html; charset=utf-8')
        pdf_bytes = _html_to_pdf(html)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = (
            f'inline; filename="etiquettes-{reception.reference}.pdf"')
        return response

    @extend_schema(responses=LISTE)
    @action(detail=True, methods=['get'], url_path='suggestions-rangement')  # headless: D-ENF15-STOCK-22
    def suggestions_rangement(self, request, pk=None):
        """NTWMS2 — casier SUGGÉRÉ pour chaque ligne, à afficher AVANT la
        validation de la réception (modifiable par le magasinier).

        Réutilise la règle de rangement existante
        (`installations.selectors.suggerer_bin_putaway`, FG320/ZSTK9) : règle
        active → casier déjà affecté au produit → premier casier libre par
        ordre de parcours. LECTURE SEULE : n'écrit ni casier ni mouvement."""
        from ..services import suggestions_rangement_reception
        reception = self.get_object()
        return Response(suggestions_rangement_reception(reception))

    @extend_schema(responses={
        200: inline_serializer('StockReceptionCrossDockPropositions', {
            'reception': serializers.IntegerField(),
            'entierement_cross_dockee': serializers.BooleanField(),
            'lignes': serializers.ListField(child=serializers.DictField()),
        }),
    })
    @action(detail=True, methods=['get'], url_path='proposer-cross-dock')  # headless: D-ENF15-STOCK-22
    def proposer_cross_dock(self, request, pk=None):
        """NTWMS15 — vagues en attente qui MATCHENT les lignes reçues.

        Pour chaque ligne : le produit, la quantité reçue et les lignes de
        vague non servies qui l'attendent. LECTURE SEULE — c'est le magasinier
        qui décide ensuite de router (``affecter-cross-dock``)."""
        from ..services import proposer_cross_dock, reception_est_cross_dock
        reception = self.get_object()
        return Response({
            'reception': reception.id,
            'entierement_cross_dockee': reception_est_cross_dock(reception),
            'lignes': proposer_cross_dock(reception),
        })

    @extend_schema(request=ReceptionCrossDockCorps, responses={
        200: inline_serializer('StockReceptionCrossDockAffectation', {
            'unite_logistique': serializers.IntegerField(allow_null=True),
            'sscc': serializers.CharField(),
            'lignes_affectees': serializers.ListField(
                child=serializers.IntegerField()),
            'lignes_ignorees': serializers.ListField(
                child=serializers.IntegerField()),
            # AUD221 — un colis par vague servie + ce que les vagues
            # n'attendaient pas (à ranger normalement, NTWMS2).
            'unites_logistiques': serializers.ListField(
                child=serializers.IntegerField()),
            'reliquats': serializers.ListField(
                child=inline_serializer('StockReceptionCrossDockReliquat', {
                    'ligne_id': serializers.IntegerField(),
                    'quantite': serializers.IntegerField(),
                })),
            'reception_entierement_cross_dockee': serializers.BooleanField(),
        }),
        # ``detail`` (refus du service) ou l'erreur de validation du corps (champs à la racine).
        400: inline_serializer('StockReceptionCrossDockErreur', {
            'detail': serializers.CharField(required=False),
        }),
    })
    @action(detail=True, methods=['post'], url_path='affecter-cross-dock')  # headless: D-ENF15-STOCK-22
    def affecter_cross_dock(self, request, pk=None):
        """NTWMS15 — route les lignes reçues vers un colis d'EXPÉDITION.

        Corps optionnel ``{lignes: [id…], unite_logistique: id}``. La
        marchandise ne passe JAMAIS par un casier de stockage : le rangement
        guidé (NTWMS2) est explicitement sauté pour les lignes routées."""
        from ..models_wms import UniteLogistique
        from ..services import affecter_reception_cross_dock
        reception = self.get_object()
        saisie = valider_corps(ReceptionCrossDockCorps, request)
        unite = None
        if saisie.get('unite_logistique'):
            unite = UniteLogistique.objects.filter(
                id=saisie['unite_logistique'],
                company=request.user.company).first()
            if unite is None:
                return Response(
                    {'detail': 'Unité logistique introuvable dans cette '
                               'société.'},
                    status=status.HTTP_404_NOT_FOUND)
        try:
            resultat = affecter_reception_cross_dock(
                reception=reception, user=request.user,
                lignes=saisie.get('lignes'), unite=unite)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=statut_refus_metier(exc))
        return Response(resultat)

    @extend_schema(request=None, responses=ReceptionAvecTropRecuSerializer)
    @action(detail=True, methods=['post'], url_path='confirmer')
    def confirmer(self, request, pk=None):
        """Confirme la réception : incrémente le stock (ENTREE) pour chaque
        ligne reçue et avance le statut du BCF. Idempotent : une réception déjà
        confirmée ne re-crée jamais de mouvement."""
        from ..services import (
            bcf_refuse_reception, confirm_reception_fournisseur,
        )
        reception = self.get_object()
        # ASTK22 — jamais de réception confirmée sur un BCF brouillon (la
        # confirmation le faisait passer « envoyé » sans approbation).
        motif = bcf_refuse_reception(reception.bon_commande)
        if motif:
            return Response({'detail': motif},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            confirm_reception_fournisseur(reception, request.user)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=statut_refus_metier(exc))
        # La réponse dit la quantité entrée et le trop-reçu sans relecture.
        reception._prefetched_objects_cache = {}
        return Response(self.get_serializer(reception).data)

    @extend_schema(request=None, responses=ReceptionAvecTropRecuSerializer)
    @action(detail=True, methods=['post'], url_path='annuler')
    def annuler(self, request, pk=None):
        """YSTCK6 — une réception CONFIRMÉE est annulée par CONTRE-PASSATION
        (mouvement de reversal référencé à l'original, jamais un blocage) via
        `annuler_reception_confirmee`. Une réception encore en brouillon
        garde le chemin historique (simple passage à ANNULE, rien à
        contre-passer). AAPV11 — l'écran envoie `statut_vu` : une annulation
        émise depuis une vue « brouillon » prend le chemin brouillon (relu
        sous verrou ⇒ 409 si confirmée), jamais la contre-passation."""
        from ..services import annuler_reception_confirmee
        reception = self.get_object()
        statut_vu = request.data.get('statut_vu') if hasattr(request.data, 'get') else None
        if (reception.statut == ReceptionFournisseur.Statut.CONFIRME
                and statut_vu != ReceptionFournisseur.Statut.BROUILLON):
            try:
                with transaction.atomic():
                    annuler_reception_confirmee(reception, request.user)
                    cloturer_annulation(reception, request.user)
            except ValueError as exc:  # AAPV12 — EtatIncompatible : 409
                return Response({'detail': str(exc)},
                                status=statut_refus_metier(exc))
            return Response(self.get_serializer(self.get_object()).data)
        from ..services import annuler_reception_brouillon
        try:  # AAPV11 — relu sous verrou
            annuler_reception_brouillon(reception)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=statut_refus_metier(exc))
        clore_a_l_annulation(reception, request.user)  # ASTK291
        return Response(self.get_serializer(self.get_object()).data)

    @extend_schema(request=None, responses={201: FactureFournisseurSerializer})
    @action(detail=True, methods=['post'], url_path='facturer',
            permission_classes=[IsResponsableOrAdmin])
    def facturer(self, request, pk=None):
        """FG56 — Crée une FactureFournisseur à partir de cette réception
        confirmée. Calcule HT/TVA/TTC depuis les lignes BCF. INTERNE."""
        from ..services import facturer_reception
        reception = self.get_object()
        try:
            refuser_facture_sans_bon(reception)
            facture = facturer_reception(
                company=request.user.company,
                user=request.user,
                reception=reception)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=statut_refus_metier(exc))
        return Response(
            FactureFournisseurSerializer(
                facture, context={'request': request}).data,
            status=status.HTTP_201_CREATED)
