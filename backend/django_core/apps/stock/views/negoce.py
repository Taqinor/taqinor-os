"""Groupe NTDST — vues NÉGOCE : consignation, paramètres, RFA.

GARDE MODULAIRE (NTDST31). Quand ``ParametresNegoce.consignation_activee``
est faux, les endpoints correspondants renvoient un **403 explicite** — pas
seulement une entrée de menu cachée côté UI. Un admin est refusé comme les
autres : c'est une fonctionnalité DÉSACTIVÉE, pas un droit manquant.
"""
from drf_spectacular.utils import (
    extend_schema, extend_schema_field, extend_schema_view, inline_serializer,
)
from rest_framework.parsers import JSONParser
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from rest_framework.decorators import api_view, parser_classes, permission_classes

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminRole, IsAnyRole, LectureDuModule, IsResponsableOrAdmin,
)
from core.champs_stricts import MOTIF_SANS_NUL
from core.serializers import ChampsTexteBooleenStricts, CompanyScopedRelationsMixin
from ..chantiers_tus import ChantiersDesAutresTus
from ..permissions import MasqueMontantsAchatMixin, PeutVoirPrixAchat, cache_prix_vente, retirer_cles
from apps.roles.permissions import DroitDeLaGrille, droits_de_la_grille  # ASEC92
from ..droits_magasin import PeutSortirDuStock
from ..openapi_helpers import BOOL, ID_OU_VIDE, INT, P, STR, choix_ou_vide, corps
from core.viewsets import CompanyScopedModelViewSet
from ..erreurs_achats import ConflitEtat, EtatIncompatible, statut_refus_metier
from ..utils.params import (
    booleen_requete_ou_400, corps_objet, date_ou_400, entier_ou_400, id_requete_ou_400, statut_requete_ou_400,
    texte_sans_nul_ou_400, types_corps_ou_400, valeur_unique_ou_400,
)

from ..models import (
    AccordRFAFournisseur, DeclarationConsommation, DepotConsignation,
)

READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']


class DeclarationConsommationSerializer(CompanyScopedRelationsMixin,
                                        serializers.ModelSerializer):
    """Déclaration de consommation. ``facture_id`` / ``facture_reference``
    sont servis AUSSI dans la liste des dépôts (ERR-ASTK221) : sinon, après
    rechargement, une déclaration facturée perdait sa référence et son lien."""
    facture_id = serializers.SerializerMethodField()
    facture_reference = serializers.SerializerMethodField()
    document_reference = serializers.SerializerMethodField()

    class Meta:
        model = DeclarationConsommation
        fields = ['id', 'depot', 'quantite', 'date_declaration', 'statut',
                  'document_reference', 'facture_id', 'facture_reference',
                  'note', 'created_at']
        read_only_fields = ['statut', 'created_at']

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_facture_id(self, obj):
        return obj.facture_id

    @extend_schema_field(serializers.CharField())
    def get_document_reference(self, obj):
        # ASTK256 — n° COURANT de la facture liée (jamais « BROUILLON-<id> »
        # figé après émission), repli sur la référence persistée.
        return obj.numero_courant()

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_facture_reference(self, obj):
        if obj.statut == DeclarationConsommation.Statut.FACTUREE:
            return obj.numero_courant() or None
        return None


class DeclarationFactureeSerializer(DeclarationConsommationSerializer):
    """ASTK198 — réponse de ``declarer-consommation`` : la déclaration plus
    la facture BROUILLON créée (contrat ``negoce_consignation_rfa.json``
    ``exemple_nouveau_astk198``). Champs désormais portés par la base."""


class DepotConsignationSerializer(CompanyScopedRelationsMixin,
                                  ChampsTexteBooleenStricts, serializers.ModelSerializer):
    # api-fuzz-full 28/10 (ENF11) : textes stricts — ``adresse_site`` avec un
    # NUL était publié texte libre puis refusé 400 par PostgreSQL.
    quantite_restante = serializers.IntegerField(read_only=True)
    produit_nom = serializers.CharField(
        source='produit.nom', read_only=True, default='')
    declarations = DeclarationConsommationSerializer(
        many=True, read_only=True)

    class Meta:
        model = DepotConsignation
        fields = [
            'id', 'client', 'produit', 'produit_nom', 'quantite_deposee',
            'quantite_consommee_declaree', 'quantite_restante', 'date_depot',
            'adresse_site', 'statut', 'emplacement_source', 'note',
            'declarations', 'created_at',
        ]
        # Les quantités consommées et le statut évoluent UNIQUEMENT par les
        # services (jamais par un PATCH direct : ce serait le double décrément).
        read_only_fields = [
            'quantite_consommee_declaree', 'quantite_restante', 'statut',
            'created_at',
        ]

    #: ASTK30 — champs FIGÉS après création : ils décrivent la marchandise
    #: réellement sortie du stock (1 mouvement CONSIGNATION posé à la
    #: création). Les modifier par un PATCH désaccorderait le dépôt de son
    #: mouvement (50 en dépôt pour 10 sortis).
    CHAMPS_FIGES = (
        'quantite_deposee', 'produit', 'client', 'emplacement_source',
        'date_depot',
    )

    def validate(self, attrs):
        # ENF11 (nocturne 15/10) — un PUT qui renvoie les valeurs en place est
        # conforme et accepté ; une valeur DIFFÉRENTE se heurte à l'état (le
        # dépôt existe, son mouvement est posé) : 409, jamais un 400.
        if self.instance is not None:
            figes = [nom for nom in self.CHAMPS_FIGES
                     if nom in attrs and attrs[nom] != getattr(self.instance, nom)]
            if figes:
                raise ConflitEtat({
                    nom: ('Champ figé après la création du dépôt '
                          '(il décrit la marchandise réellement sortie).')
                    for nom in figes})
        return super().validate(attrs)


@extend_schema_view(list=extend_schema(parameters=[
    P('statut', choix_ou_vide(DepotConsignation.Statut.values)), P('client', ID_OU_VIDE)]))
class DepotConsignationViewSet(ChantiersDesAutresTus, CompanyScopedModelViewSet):
    """NTDST3 — dépôts de consignation chez les clients.

    La CRÉATION passe par le service (sortie de stock motivée, sans facture) ;
    la consommation par l'action dédiée. Aucune de ces deux quantités n'est
    modifiable par un PATCH.
    """
    queryset = DepotConsignation.objects.select_related(
        'produit', 'client').prefetch_related(
        'declarations__facture').all()
    serializer_class = DepotConsignationSerializer
    ordering = ['-date_depot', '-id']

    parser_classes = [JSONParser]

    def get_permissions(self):
        # `get_permissions` prime sur le `permission_classes` d'une @action :
        # chaque action est listée explicitement ici.
        if self.action in READ_ACTIONS + ['releve', 'releve_pdf']:
            return [LectureDuModule()]
        if self.action in WRITE_ACTIONS + ['declarer_consommation',
                                           'export_xlsx']:
            return [IsResponsableOrAdmin(), *droits_de_la_grille(
                self, export_xlsx=[DroitDeLaGrille('stock_export')],  # ASEC92
                # ADRG34 — déclarer = créer une facture brouillon : `ventes_creer`.
                declarer_consommation=[DroitDeLaGrille('ventes_creer')],
                # ADRG35 — poser/modifier un dépôt sort du stock : le magasin.
                **dict.fromkeys(WRITE_ACTIONS, [PeutSortirDuStock]))]
        return [IsAdminRole()]

    def get_queryset(self):
        # Filtrage MANUEL (aucun DjangoFilterBackend branché ici).
        qs = super().get_queryset()
        statut = statut_requete_ou_400(
            self.request, DepotConsignation.Statut.values)
        if statut:
            qs = qs.filter(statut=statut)
        client = id_requete_ou_400(self.request, 'client')
        if client is not None:
            qs = qs.filter(client_id=client)
        return qs

    def initial(self, request, *args, **kwargs):
        """NTDST31 — refuse TOUTE la ressource quand le module est éteint."""
        super().initial(request, *args, **kwargs)
        from ..services_consignation import consignation_activee
        company = getattr(request.user, 'company', None)
        if company is not None and not consignation_activee(company):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied(
                'Le module « consignation » est désactivé pour cette société '
                '(Paramètres → Négoce).')

    def perform_destroy(self, instance):
        """ASTK30 — un dépôt qui porte encore des unités chez le client ne
        disparaît jamais sans mouvement : aucune action de restitution
        (ENTREE tracée) n'existe encore, donc la suppression est REFUSÉE tant
        que ``quantite_restante`` > 0."""
        if instance.quantite_restante > 0:
            raise ConflitEtat({'detail': (
                f'{instance.quantite_restante} unité(s) sont encore en dépôt '
                'chez le client : la suppression effacerait leur trace. '
                'Déclarez leur consommation (ou leur restitution) avant.')})
        super().perform_destroy(instance)

    def create(self, request, *args, **kwargs):
        from ..services_consignation import creer_depot_consignation

        donnees = corps_objet(request)  # corps non objet -> 400 (ERR fuzz)
        # CI #997 fuzz — corps lu à la main : types déclarés exigés (``note: {}``
        # était enregistré vide, ``produit: {}`` faisait un 500 ORM).
        # CI #997 fuzz (3) — ``adresse_site`` au-delà du ``maxLength`` publié
        # (celui du modèle) était tronquée en silence (201) : 400.
        types_corps_ou_400(donnees, textes=('adresse_site', 'note', 'date_depot'),
                           entiers=('quantite_deposee',),
                           ids=('client', 'produit', 'emplacement_source'),
                           nuls=('emplacement_source',), longueurs={
                               'adresse_site': DepotConsignation._meta.get_field('adresse_site').max_length})
        date_ou_400(donnees.get('date_depot'), 'date_depot')
        try:
            depot = creer_depot_consignation(
                company=request.user.company, user=request.user,
                client_id=donnees.get('client'),
                produit_id=donnees.get('produit'),
                quantite=donnees.get('quantite_deposee'),
                date_depot=donnees.get('date_depot'),
                adresse_site=donnees.get('adresse_site') or '',
                emplacement_id=donnees.get('emplacement_source'),
                note=donnees.get('note') or '')
        except EtatIncompatible as exc:
            # CI #997 fuzz (2) — stock insuffisant : l'état s'oppose (409).
            return Response({'detail': str(exc)}, status=status.HTTP_409_CONFLICT)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(depot).data,
                        status=status.HTTP_201_CREATED)

    @extend_schema(request=corps('DeclarerConsommationCorps', quantite=serializers.IntegerField(min_value=1),
                                 date_declaration=serializers.DateField(),
                                 note=serializers.CharField(required=False, allow_blank=True)),
                   responses={201: DeclarationFactureeSerializer})
    @action(detail=True, methods=['post'], url_path='declarer-consommation',
            permission_classes=[IsResponsableOrAdmin])
    def declarer_consommation(self, request, pk=None):
        """NTDST3 — le client déclare ce qu'il a consommé ; ASTK198 : la
        déclaration est facturée (facture BROUILLON, ``facture_id`` /
        ``facture_reference`` dans la réponse).

        Ne retouche JAMAIS le stock : la marchandise est partie du dépôt à la
        mise en consignation. Refuse une quantité négative ou supérieure au
        restant."""
        from ..services_consignation import declarer_consommation

        depot = self.get_object()
        # ENF11 (nocturne 15/10) — corps lu selon le schéma PUBLIÉ (entier >= 1,
        # date requise) : forme refusée = 400 ; dépôt clos ou restant dépassé
        # = refus d'ÉTAT (409).
        donnees = corps_objet(request)
        quantite = donnees.get('quantite')
        if isinstance(quantite, bool) or not isinstance(quantite, int) or quantite < 1:
            raise serializers.ValidationError({'quantite': ['Entier positif attendu.']})
        date_declaration = date_ou_400(donnees.get('date_declaration'), 'date_declaration')
        if date_declaration is None:
            raise serializers.ValidationError({'date_declaration': ['Ce champ est obligatoire.']})
        types_corps_ou_400(donnees, textes=('note',))
        try:
            declaration = declarer_consommation(
                depot=depot, user=request.user, quantite=quantite,
                date_declaration=date_declaration,
                note=donnees.get('note') or '')
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=statut_refus_metier(exc))
        return Response(DeclarationFactureeSerializer(declaration).data,
                        status=status.HTTP_201_CREATED)

    @extend_schema(responses={
        200: inline_serializer('StockReleveConsignation', {
            'depot_id': serializers.IntegerField(),
            'client_id': serializers.IntegerField(),
            'produit_id': serializers.IntegerField(),
            'produit_nom': serializers.CharField(allow_blank=True),
            'date_depot': serializers.CharField(),
            'adresse_site': serializers.CharField(allow_blank=True),
            'statut': serializers.CharField(),
            'quantite_deposee': serializers.IntegerField(),
            'quantite_consommee': serializers.IntegerField(),
            'quantite_facturee': serializers.IntegerField(),
            'quantite_restante': serializers.IntegerField(),
            'declarations': serializers.ListField(
                child=serializers.DictField()),
        }),
    })
    @action(detail=True, methods=['get'], url_path='releve',
            permission_classes=[LectureDuModule])
    def releve(self, request, pk=None):
        """Relevé cumulé : déposé / consommé / facturé / restant."""
        from ..services_consignation import releve_consignation
        return Response(releve_consignation(self.get_object()))

    @extend_schema(responses={(200, 'application/pdf'): bytes})
    @action(detail=True, methods=['get'], url_path='releve-pdf',
            permission_classes=[LectureDuModule])
    def releve_pdf(self, request, pk=None):
        """NTDST24 — relevé imprimable remis AU CLIENT comme justificatif.

        Mouvements triés par date, solde restant en pied de tableau. Rendu par
        le WeasyPrint des documents internes — jamais le moteur de devis
        vendorisé (règle #4). En-tête white-label (profil de la société).
        """
        from django.http import HttpResponse

        from ..utils.pdf_consignation import generate_releve_consignation_pdf

        depot = self.get_object()
        pdf = generate_releve_consignation_pdf(depot)
        reponse = HttpResponse(pdf, content_type='application/pdf')
        reponse['Content-Disposition'] = (
            f'inline; filename="releve-consignation-{depot.id}.pdf"')
        return reponse

    @extend_schema(parameters=[P('statut', choix_ou_vide(DepotConsignation.Statut.values))], responses={
        (200, 'application/vnd.openxmlformats-officedocument.'
              'spreadsheetml.sheet'): bytes})
    @action(detail=False, methods=['get'], url_path='export-xlsx',
            permission_classes=[IsResponsableOrAdmin, DroitDeLaGrille('stock_export')])
    def export_xlsx(self, request):
        """NTDST41 — export XLSX de TOUS les dépôts (``?statut=actif``).

        Destiné au contrôle physique périodique multi-sites. Le total
        « restant » de l'export est exactement la somme des restants des
        dépôts exportés (ligne de total en fin de feuille).
        """
        from apps.records.xlsx import build_xlsx_response

        depots = self.filter_queryset(self.get_queryset())

        entetes = ['Client', 'Produit', 'SKU', 'Site', 'Déposé', 'Consommé',
                   'Restant', 'Dernière déclaration', 'Statut']
        lignes, total_restant = [], 0
        # APRF35 — la dernière déclaration de chaque dépôt est lue dans la
        # MÊME requête (sous-requête, même tri ``-date_declaration, -id``) :
        # avant, une requête par dépôt.
        from django.db.models import OuterRef, Subquery
        from ..models_consignation import DeclarationConsommation
        derniere_date = Subquery(
            DeclarationConsommation.objects.filter(depot=OuterRef('pk'))
            .order_by('-date_declaration', '-id')
            .values('date_declaration')[:1])
        for depot in depots.select_related('client', 'produit').annotate(
                derniere_declaration_date=derniere_date):
            derniere = depot.derniere_declaration_date
            total_restant += depot.quantite_restante
            # ASTK7 — défense en profondeur : un dépôt hérité qui pointe un
            # client d'une AUTRE société n'imprime jamais son nom.
            client_ok = getattr(depot.client, 'company_id', None) == (
                depot.company_id)
            lignes.append([
                (getattr(depot.client, 'nom', '') or '') if client_ok else '',
                getattr(depot.produit, 'nom', '') or '',
                getattr(depot.produit, 'sku', '') or '',
                depot.adresse_site,
                depot.quantite_deposee,
                depot.quantite_consommee_declaree,
                depot.quantite_restante,
                (derniere.isoformat() if derniere else ''),
                depot.get_statut_display(),
            ])
        lignes.append(['TOTAL', '', '', '', '', '', total_restant, '', ''])
        return build_xlsx_response(
            'consignations.xlsx', entetes, lignes,
            sheet_title='Consignations')


# ═══════════════════════════════════════════════════════════════════════════
# NTDST5 — Remises arrière (RFA) fournisseurs
# ═══════════════════════════════════════════════════════════════════════════

class AccordRFAFournisseurSerializer(MasqueMontantsAchatMixin,
                                     CompanyScopedRelationsMixin,
                                     ChampsTexteBooleenStricts, serializers.ModelSerializer):
    # ERR-STK-PRIX-ACHAT-SUITE — seuil de CA d'achat et montant fixe ; ALEC7 — le taux aussi.
    champs_montants_achat = ('seuil_ca_achat', 'taux_pct', 'montant_fixe')
    fournisseur_nom = serializers.CharField(
        source='fournisseur.nom', read_only=True, default='')
    avoir_deja_genere = serializers.BooleanField(read_only=True)
    avoir_id = serializers.SerializerMethodField()
    avoir_reference = serializers.SerializerMethodField()

    class Meta:
        model = AccordRFAFournisseur
        fields = [
            'id', 'fournisseur', 'fournisseur_nom', 'periode_debut',
            'periode_fin', 'seuil_ca_achat', 'taux_pct', 'montant_fixe',
            'statut', 'avoir_genere', 'avoir_id', 'avoir_reference',
            'avoir_deja_genere', 'note', 'created_at',
        ]
        # L'avoir est posé par l'action dédiée, JAMAIS par un PATCH : sinon la
        # garde d'idempotence se contourne en une requête.
        read_only_fields = ['avoir_genere', 'avoir_deja_genere', 'created_at']

    # ERR-ASTK222 — l'avoir généré reste lisible après rechargement.
    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_avoir_id(self, obj):
        return obj.avoir_genere_id

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_avoir_reference(self, obj):
        avoir = obj.avoir_genere
        return getattr(avoir, 'reference', None) if avoir is not None else None

    def validate(self, attrs):
        taux = attrs.get('taux_pct', getattr(self.instance, 'taux_pct', None))
        fixe = attrs.get('montant_fixe',
                         getattr(self.instance, 'montant_fixe', None))
        if taux is None and fixe is None:
            raise ConflitEtat(
                'Renseignez soit un taux (%), soit un montant fixe.')
        if taux is not None and fixe is not None:
            raise ConflitEtat(
                'Taux et montant fixe sont exclusifs : choisissez-en un.')
        debut = attrs.get('periode_debut',
                          getattr(self.instance, 'periode_debut', None))
        fin = attrs.get('periode_fin',
                        getattr(self.instance, 'periode_fin', None))
        if debut and fin and fin < debut:
            # Deux dates conformes au schéma dont l'ordre s'oppose : une règle
            # qu'il ne sait pas exprimer, donc 409 (état), plus 400.
            raise ConflitEtat('La fin de période doit suivre son début.')
        return attrs


@extend_schema_view(list=extend_schema(parameters=[P('fournisseur', ID_OU_VIDE), P('statut', STR)]))
class AccordRFAFournisseurViewSet(CompanyScopedModelViewSet):
    """NTDST5 — accords de remise arrière fournisseur.

    Montants d'ACHAT : lecture responsable/admin, jamais tout rôle.
    """
    queryset = AccordRFAFournisseur.objects.select_related(
        'fournisseur', 'avoir_genere').all()
    serializer_class = AccordRFAFournisseurSerializer
    ordering = ['-periode_debut', '-id']

    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action == 'generer_avoir':
            # ASTK19 (D-ASTK-3) — émettre l'avoir RFA = « payer ».
            return [HasPermissionOrLegacy('achats_payer')()]
        if self.action == 'calcul':
            # ERR-STK-PRIX-ACHAT-SUITE — CA d'achat et montant dû : prix_achat_voir.
            return [IsResponsableOrAdmin(), PeutVoirPrixAchat()]
        if self.action in WRITE_ACTIONS:  # ADRG32 — écrire un accord RFA = « commander »
            return [IsResponsableOrAdmin(), DroitDeLaGrille('achats_commander')()]
        if self.action in READ_ACTIONS:
            return [IsResponsableOrAdmin()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        fournisseur = id_requete_ou_400(self.request, 'fournisseur')
        if fournisseur:
            qs = qs.filter(fournisseur_id=fournisseur)
        statut = self.request.query_params.get('statut')
        if statut:
            qs = qs.filter(statut=statut)
        return qs

    @extend_schema(responses={
        200: inline_serializer('StockRfaCalcul', {
            'accord_id': serializers.IntegerField(),
            'fournisseur_id': serializers.IntegerField(),
            'periode_debut': serializers.CharField(),
            'periode_fin': serializers.CharField(),
            'ca_achat': serializers.CharField(),
            'seuil_ca_achat': serializers.CharField(),
            'seuil_atteint': serializers.BooleanField(),
            'progression_pct': serializers.CharField(),
            'montant_du': serializers.CharField(),
            'avoir_deja_genere': serializers.BooleanField(),
        }),
    })
    @action(detail=True, methods=['get'], url_path='calcul',
            permission_classes=[IsResponsableOrAdmin])
    def calcul(self, request, pk=None):
        """CA d'achat réceptionné, progression vers le seuil et montant dû."""
        from ..services_rfa import calculer_rfa_fournisseur
        return Response(calculer_rfa_fournisseur(self.get_object()))

    @extend_schema(request=None, responses={
        201: inline_serializer('StockRfaAvoirGenere', {
            'avoir_id': serializers.IntegerField(),
            'reference': serializers.CharField(),
            'montant_ttc': serializers.CharField(),
        }),
    })
    @action(detail=True, methods=['post'], url_path='generer-avoir',
            permission_classes=[IsResponsableOrAdmin])
    def generer_avoir(self, request, pk=None):
        """Matérialise la remise due en AVOIR fournisseur — UNE SEULE FOIS
        par accord (deuxième appel refusé)."""
        from ..services_rfa import generer_avoir_rfa

        accord = self.get_object()
        try:
            avoir = generer_avoir_rfa(accord, request.user)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        return Response({
            'avoir_id': avoir.id, 'reference': avoir.reference,
            'montant_ttc': str(avoir.montant_ttc),
        }, status=status.HTTP_201_CREATED)


# ═══════════════════════════════════════════════════════════════════════════
# NTDST10 — Disponibilité ATP / NTDST18 — Catalogue B2B temps réel
# ═══════════════════════════════════════════════════════════════════════════

ATP_SHAPE = {
    'produit': serializers.IntegerField(),
    'disponible_maintenant': serializers.IntegerField(),
    'quantite_reservee': serializers.IntegerField(),
    'disponible_le': serializers.CharField(allow_null=True),
    'quantite_a_cette_date': serializers.IntegerField(),
    'emplacement': serializers.IntegerField(allow_null=True),
}


class AtpProduitMixin:
    """NTDST10 — ``produits/{id}/atp/`` monté sur le viewset produit."""

    @extend_schema(responses={
        200: inline_serializer('StockProduitAtp', ATP_SHAPE)})
    @action(detail=True, methods=['get'], url_path='atp',
            permission_classes=[LectureDuModule])
    def atp(self, request, pk=None):
        """Disponibilité DATÉE : combien MAINTENANT, et à partir de QUAND.

        Un produit en rupture avec une commande fournisseur confirmée dans 5
        jours renvoie ``disponible_le`` = cette date. Lecture seule, aucun
        prix, aucun coût.
        """
        from ..selectors_negoce import atp_produit
        return Response(atp_produit(request.user.company, self.get_object()))


@extend_schema(parameters=[P('client', ID_OU_VIDE), P('categorie', ID_OU_VIDE), P('marque', STR), P('q', STR),
                           P('limite', INT, maxi=2147483647), P('offset', INT, maxi=2147483647)], responses={
    200: inline_serializer('StockCatalogueB2b', {
        'client': serializers.IntegerField(allow_null=True),
        'total': serializers.IntegerField(),
        'limite': serializers.IntegerField(),
        'offset': serializers.IntegerField(),
        'produits': serializers.ListField(child=serializers.DictField()),
    }),
})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def catalogue_b2b_view(request):
    """NTDST18 — catalogue produit résolu POUR UN CLIENT
    (``?client=&categorie=&marque=&q=&limite=&offset=``).

    Prix appliqué via les listes de prix du client (XSAL1/XSAL2), ATP
    (NTDST10), image produit. ``prix_achat`` n'y figure JAMAIS : cette donnée
    alimente le futur portail client (NTPRT).
    """
    # Lecture cross-app par le SELECTOR de `crm` — jamais un import de ses
    # modèles (frontière inter-apps).
    from apps.crm.selectors import get_company_client

    from ..selectors_negoce import catalogue_b2b

    company = request.user.company
    client = None
    # CI #997 fuzz — paramètres stricts (``?offset=null`` retombait sur 0).
    client_id = id_requete_ou_400(request, 'client')
    limite, offset = (entier_ou_400(valeur_unique_ou_400(request, nom), nom, defaut, maxi=2147483647)
                      for nom, defaut in (('limite', 50), ('offset', 0)))
    if client_id:
        client = get_company_client(company, client_id)
        if client is None:
            return Response({'detail': 'Client introuvable dans cette '
                                       'société.'},
                            status=status.HTTP_404_NOT_FOUND)
    donnees = catalogue_b2b(
        company, client,
        categorie=id_requete_ou_400(request, 'categorie'),
        marque=request.query_params.get('marque'),
        recherche=request.query_params.get('q') or '',
        limite=limite, offset=offset)
    if cache_prix_vente(request):  # D-ACAL-152 — `prix` = prix de VENTE appliqué
        retirer_cles(donnees['produits'], ('prix',))
    return Response(donnees)


# ═══════════════════════════════════════════════════════════════════════════
# NTDST30 — Paramètres négoce par société (singleton)
# ═══════════════════════════════════════════════════════════════════════════

class ParametresNegoceSerializer(CompanyScopedRelationsMixin,
                                 serializers.ModelSerializer):
    class Meta:
        from ..models import ParametresNegoce as _ParametresNegoce

        model = _ParametresNegoce
        # ASTK201 (C-ASTK-049) — seuls les réglages RÉELLEMENT lus sont
        # exposés : `consignation_activee` (services_consignation) et
        # `atp_horizon_jours` (selectors_negoce). Les cinq autres colonnes
        # restent en base (aucune migration destructive) mais ne sont plus
        # servies ; les écrire → 400 « Réglage non branché. ».
        fields = [
            'id', 'consignation_activee', 'atp_horizon_jours', 'updated_at',
        ]
        # `company` n'est JAMAIS acceptée du corps : le singleton est résolu
        # depuis `request.user.company`.
        read_only_fields = ['updated_at']

    REGLAGES_NON_BRANCHES = (
        'van_sales_active', 'seuil_alerte_rfa_pct', 'heures_tournee_defaut',
        'seuil_alerte_marge_pct', 'cout_rupture_jour_mad',
    )

    def validate(self, attrs):
        initial = getattr(self, 'initial_data', None) or {}
        erreurs = {
            champ: ['Réglage non branché.']
            for champ in self.REGLAGES_NON_BRANCHES if champ in initial
        }
        if erreurs:
            raise serializers.ValidationError(erreurs)
        return attrs


@extend_schema(request=None, responses={200: ParametresNegoceSerializer})
@api_view(['GET', 'PATCH'])
@parser_classes([JSONParser])
@permission_classes([IsResponsableOrAdmin])
def parametres_negoce_view(request):
    """NTDST30 — réglages négoce de LA société (singleton, créé à la demande).

    ASTK201 : seuls ``consignation_activee`` et ``atp_horizon_jours`` sont
    exposés — ce sont les deux réglages réellement lus. Aucune alerte RFA
    n'est branchée sur ce singleton.
    """
    from ..models import ParametresNegoce

    params = ParametresNegoce.get(request.user.company)
    if request.method == 'PATCH':
        # ADRG38 (D-ADRG-5) : modifier un réglage de toute la société exige
        # `parametres_modifier` (comptes hérités : leur palier, inchangé).
        if not HasPermissionOrLegacy('parametres_modifier')().has_permission(
                request, None):
            return Response(
                {'detail': "Vous n'avez pas la permission de modifier ces "
                           "paramètres."},
                status=status.HTTP_403_FORBIDDEN)
        serializer = ParametresNegoceSerializer(
            params, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        # `company` reste celle du singleton : jamais lue du corps.
        serializer.save(company=params.company)
        params.refresh_from_db()
    return Response(ParametresNegoceSerializer(params).data)


# ═══════════════════════════════════════════════════════════════════════════
# Copilote vague 2 (STK3) — niveaux de stock lus par l'assistant
# ═══════════════════════════════════════════════════════════════════════════

NIVEAUX_LIMITE_MAX = 25
NIVEAUX_Q_MAX = 100


class NiveauxStockAssistantView(APIView):
    """``GET stock/assistant/niveaux/`` (action ``stock.produit.niveau``,
    contrat ``assistant_niveaux.json``) : stock, réservé, disponible, en
    commande, quarantaine et seuil des produits de la société — des QUANTITÉS
    seulement, jamais un prix ni une valeur de stock, pour aucun compte.
    Garde de la liste produits (lecture du module Stock) ; portée = la sienne
    (société, entités du rôle, archivés exclus). Paramètre hors borne → 400
    qui le nomme."""

    permission_classes = [LectureDuModule]
    permission_module = 'stock'
    http_method_names = ['get', 'head', 'options']

    @extend_schema(parameters=[
        P('q', {'type': 'string', 'maxLength': 100, 'pattern': MOTIF_SANS_NUL},
          desc='Nom, marque ou référence cherchés (100 caractères au plus).'),
        P('categorie', ID_OU_VIDE),
        P('sous_seuil', BOOL, desc="Seulement les produits sous leur seuil d'alerte."),
        P('limite', INT, desc='Lignes rendues (10 par défaut).', mini=1, maxi=NIVEAUX_LIMITE_MAX),
    ], responses={200: inline_serializer('StockNiveauxAssistant', {
        'q': serializers.CharField(),
        'sous_seuil': serializers.BooleanField(),
        'total': serializers.IntegerField(),
        'limite': serializers.IntegerField(),
        'lignes': serializers.ListField(child=serializers.DictField()),
        'lien': serializers.CharField(),
    }), 400: inline_serializer('StockNiveauxAssistantErreur', {
        'detail': serializers.CharField(required=False)})})
    def get(self, request):
        from rest_framework.exceptions import ValidationError

        from ..selectors_assistant import LIEN_STOCK, niveaux_stock

        q = (texte_sans_nul_ou_400(valeur_unique_ou_400(request, 'q'), 'q') or '').strip()
        if len(q) > NIVEAUX_Q_MAX:
            raise ValidationError({'q': [f'Texte de {NIVEAUX_Q_MAX} caractères au plus.']})
        sous_seuil = bool(booleen_requete_ou_400(request, 'sous_seuil'))
        limite = entier_ou_400(valeur_unique_ou_400(request, 'limite'), 'limite', 10, 1, NIVEAUX_LIMITE_MAX)
        total, lignes = niveaux_stock(
            request.user, q=q, categorie=id_requete_ou_400(request, 'categorie'),
            sous_seuil=sous_seuil, limite=limite)
        return Response({'q': q, 'sous_seuil': sous_seuil, 'total': total, 'limite': limite,
                         'lignes': lignes, 'lien': LIEN_STOCK})
