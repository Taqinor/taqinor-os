from django.db import transaction
from django.db.models import ProtectedError, Count
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework.parsers import JSONParser
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework import serializers
from ..openapi_helpers import PTOKEN, BINARY, ID_OU_VIDE, INT, LISTE, OBJET, P, STR, XLSX, corps
from ..serializers import PortailFournisseurTokenSerializer
from core.viewsets import CompanyScopedModelViewSet
from ..models import (
    Fournisseur, BonCommandeFournisseur, RetourFournisseur, FactureFournisseur,
    CategorieFournisseur, ContactFournisseur,
)
from ..serializers import FournisseurSerializer, CategorieFournisseurSerializer, ContactFournisseurSerializer
from authentication.permissions import (
    LectureDuModule,
    IsAdminRole,
    IsResponsableOrAdmin,
    HasPermissionOrLegacy,
)
from ..permissions import (  # ADRG44
    PeutLireCoordonneesFournisseur, PeutSupprimerStock, lit_les_coordonnees_fournisseur)
from apps.roles.permissions import DroitDeLaGrille, droits_de_la_grille  # ASEC92
import logging

logger = logging.getLogger(__name__)

READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']

# ASTK190 — valeurs reconnues comme « vrai » par les décisions
# validation/rejet (decider-candidature, valider-dossier).
VALEURS_VRAIES = (True, 'true', 'True', '1', 1, 'on')


def parse_bool_strict(valeur):
    """ASTK190 — parse STRICT d'un paramètre de décision (true/false).

    ``None`` (paramètre ABSENT) → ``None`` : l'appelant répond 400, jamais un
    défaut silencieux (un corps vide validait un dossier d'onboarding).
    ``True``/``'true'``/``'1'``/``'on'`` → ``True`` ; toute autre valeur
    (``False``, ``'false'``, ``'0'``…) → ``False`` — jamais une validation par
    simple vérité Python (``bool('false')`` vaut ``True``). Helper UNIQUE de
    ``decider-candidature`` et ``valider-dossier``."""
    if valeur is None:
        return None
    return valeur in VALEURS_VRAIES


# NOTE: ce module fait partie du découpage de l'ancien views.py monolithe
# (un module par ressource). Comportement et symboles inchangés : le
# package __init__ ré-exporte toutes les vues publiques.


from .fournisseur_scm import ScmFournisseurActionsMixin  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
from ..utils.params import choix_ou_400, id_requete_ou_400, valeur_unique_ou_400  # noqa: E402 (D-ENF22)


@extend_schema_view(list=extend_schema(parameters=[P('categorie', ID_OU_VIDE, False, 'Catégorie fournisseur (id)'),
                                                   P('show_archived', STR, False, 'true pour inclure les archivés',
                                                     ['true', 'false'], vide=True)]))
class FournisseurViewSet(ScmFournisseurActionsMixin,
                         CompanyScopedModelViewSet):
    queryset = Fournisseur.objects.all()
    serializer_class = FournisseurSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['nom', 'email', 'contact_personne']
    ordering = ['nom']
    # YAPIC2 — whitelist explicite (jamais '__all__').
    ordering_fields = ['nom', 'type', 'statut', 'email']

    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        elif self.action in ('performance', 'otif'):
            # XPUR7 — rapport de performance fournisseur (OTD…) : lecture, ouvert
            # à tout rôle porteur du droit de lecture stock (get_permissions
            # prime sur le permission_classes de l'@action, d'où ce cas explicite).
            # NTSCM8 — `otif` est le même rapport, même garde.
            return [HasPermissionOrLegacy('stock_voir')()]
        elif self.action == 'delai_mesure':
            # NTSCM11 — délai mesuré vs annoncé : donnée de PILOTAGE achat
            # (elle arbitre le point de commande), réservée responsable/admin.
            return [IsResponsableOrAdmin()]
        elif self.action in ('portail_tokens', 'revoquer_portail_token'):
            # XPUR22 — gestion des jetons portail fournisseur : écriture Stock,
            # ouverte à tout rôle porteur du droit `stock_modifier` (get_permissions
            # prime sur le permission_classes de l'@action, d'où ce cas explicite).
            # ALEC12 (D-ASTK-2) — le jeton ouvre des montants d'achat : lire ou
            # créer exige aussi `prix_achat_voir` ; la révocation reste à `stock_modifier`.
            if self.action == 'portail_tokens':
                from ..permissions import PeutVoirPrixAchat
                return [HasPermissionOrLegacy('stock_modifier')(), PeutVoirPrixAchat()]
            return [HasPermissionOrLegacy('stock_modifier')()]
        elif self.action in ('onboarding', 'score_risque',
                             'export_conformite', 'documents_expirants'):
            # NTP2P7 — dossier d'entrée en relation : LECTURE (mêmes gardes
            # que `performance`/`vue_360` — get_permissions prime sur le
            # permission_classes de l'@action, d'où ce cas explicite).
            return [HasPermissionOrLegacy('stock_voir')(), *droits_de_la_grille(
                self, export_conformite=[DroitDeLaGrille('stock_export', export=('xlsx',))])]  # ASEC92
        elif self.action == 'vue_360':
            # XPUR25/WIR27 — agrégat fiche fournisseur 360 : lecture, ouverte à
            # tout rôle porteur du droit de lecture stock (même garde que
            # `performance` ci-dessus — get_permissions prime sur le
            # permission_classes de l'@action, d'où ce cas explicite).
            return [HasPermissionOrLegacy('stock_voir')()]
        elif self.action in ('provisionner_acces_portail',
                             'revoquer_acces_portail'):
            # NTPRT3 — ouvrir (ou fermer) un VRAI compte utilisateur au nom d'un
            # tiers externe est une décision d'ADMINISTRATION, pas une écriture
            # stock ordinaire : garde volontairement plus stricte que
            # `stock_modifier`, comme `decider_candidature` ci-dessous.
            # `get_permissions` prime sur le `permission_classes` de l'@action,
            # d'où ce cas explicite (les deux déclarent la même garde).
            return [IsAdminRole()]
        elif self.action == 'decider_candidature':
            # NTPRT25 — valider/rejeter une candidature d'auto-inscription au
            # portail fournisseur. RÉSERVÉ À L'ADMINISTRATEUR : faire entrer un
            # tiers externe dans le référentiel (donc dans les listes de
            # sourcing) est une décision d'administration, pas une écriture
            # stock ordinaire — lecture volontairement plus STRICTE que
            # `stock_modifier`. `get_permissions` prime sur le
            # `permission_classes` de l'@action, d'où ce cas explicite (les
            # deux déclarent la même garde).
            return [IsAdminRole()]
        elif self.action in WRITE_ACTIONS:
            return [HasPermissionOrLegacy('stock_modifier')()]
        elif self.action in ('destroy', 'force_delete'):
            return [PeutSupprimerStock() if self.action == 'destroy' else IsAdminRole()]  # ADRG44
        return [IsAdminRole()]

    def filter_queryset(self, queryset):
        """Chercher ou trier sur le courriel ou le contact les ferait deviner."""
        if not lit_les_coordonnees_fournisseur(self.request.user):
            self.search_fields = ['nom']
            self.ordering_fields = ['nom', 'type', 'statut']
        return super().filter_queryset(queryset)

    def get_queryset(self):
        # L699 — annote les compteurs (produits liés + BCF associés) en lecture
        # pour la fiche/liste fournisseur, sans N+1.
        qs = super().get_queryset()
        if self.action in READ_ACTIONS:
            qs = qs.annotate(
                nb_produits_annot=Count('produits', distinct=True),
                nb_bons_commande_annot=Count('bons_commande', distinct=True),
            )
        # XPUR5 — filtre liste par catégorie fournisseur.
        categorie_id = id_requete_ou_400(self.request, 'categorie')
        if categorie_id:
            qs = qs.filter(categorie_id=categorie_id)
        # Archivage — même patron que `ProduitViewSet` : les fournisseurs
        # archivés sortent des listes par défaut, restent consultables avec
        # `?show_archived=true`, et sont toujours visibles pour les actions
        # qui n'ont de sens que sur un archivé (ou l'atteignent : revoquer, ENF47).
        # ENF51 : la FICHE elle-même (lecture, modification) reste ouverte sur
        # un archivé — créé archivé ou archivé par PATCH, il répondait 404 à
        # son propre GET ; l'archivage masque des LISTES, il ne supprime pas.
        if choix_ou_400(valeur_unique_ou_400(self.request, 'show_archived'),
                        'show_archived', ('true', 'false')) == 'true':
            return qs
        if self.action in ('force_delete', 'unarchive', 'revoquer_acces_portail',
                           'retrieve', 'update', 'partial_update'):
            return qs
        return qs.filter(is_archived=False)

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)

    @extend_schema(responses={204: None, 200: corps(
        'FournisseurArchiveReponse', archived=serializers.BooleanField(),
        detail=serializers.CharField(),
        bloquants=serializers.ListField(child=serializers.CharField()))})
    def destroy(self, request, *args, **kwargs):
        """Supprime le fournisseur — ou l'ARCHIVE quand la suppression est
        refusée par une FK PROTECT.

        Le cas qui motive ce repli : `achats.PrixFournisseur.fournisseur` est
        PROTECT (prix d'achat NÉGOCIÉS, saisis à la main — donnée catalogue
        réelle). Sans ce repli, l'API renverrait une 500 ; avec lui, elle se
        comporte EXACTEMENT comme `ProduitViewSet.destroy` : rien n'est
        détruit, la fiche est archivée, tout l'historique est conservé.
        """
        fournisseur = self.get_object()
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError as exc:
            bloquants = sorted({
                obj._meta.verbose_name for obj in exc.protected_objects
            })
            fournisseur.is_archived = True
            fournisseur.save(update_fields=['is_archived'])
            return Response(
                {
                    'archived': True,
                    'detail': (
                        'Ce fournisseur a été archivé car des données réelles '
                        f'lui sont rattachées ({", ".join(bloquants)}). '
                        "L'historique et les prix d'achat sont conservés."
                    ),
                    'bloquants': bloquants,
                },
                status=status.HTTP_200_OK,
            )

    @extend_schema(request=None, responses=FournisseurSerializer)
    @action(detail=True, methods=['patch'], url_path='unarchive')
    def unarchive(self, request, *args, **kwargs):
        """Remet un fournisseur archivé en service (l'archivage est
        réversible : aucune donnée n'a été détruite)."""
        fournisseur = self.get_object()
        if not fournisseur.is_archived:
            return Response(
                {'detail': "Ce fournisseur n'est pas archivé."},
                status=status.HTTP_409_CONFLICT,
            )
        fournisseur.is_archived = False
        fournisseur.save(update_fields=['is_archived'])
        return Response(self.get_serializer(fournisseur).data)

    @extend_schema(request=None, responses={200: OBJET})  # DELETE servi 200 + detail (api-fuzz-full 24/10)
    @action(detail=True, methods=['delete'], url_path='force-delete')
    def force_delete(self, request, *args, **kwargs):
        """Suppression DÉFINITIVE d'un fournisseur déjà archivé (rôle Admin).

        Échappatoire explicite, jamais silencieuse : si des données réelles
        (prix d'achat négociés, bons de commande, factures…) le retiennent
        encore, on refuse en 409 en NOMMANT les bloquants — jamais de
        destruction en cascade d'un prix saisi à la main."""
        fournisseur = self.get_object()
        if not fournisseur.is_archived:
            return Response(
                {
                    'detail': (
                        'Seuls les fournisseurs archivés peuvent être '
                        'supprimés définitivement.'
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )
        try:
            with transaction.atomic():
                fournisseur.delete()
        except ProtectedError as exc:
            bloquants = sorted({
                obj._meta.verbose_name for obj in exc.protected_objects
            })
            return Response(
                {
                    'detail': (
                        'Suppression définitive refusée : ce fournisseur '
                        'porte encore des données réelles rattachées '
                        f'({", ".join(bloquants)}). Supprimez-les d\'abord '
                        'ou laissez le fournisseur archivé.'
                    ),
                    'bloquants': bloquants,
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(
            {'detail': 'Fournisseur supprimé définitivement.'},
            status=status.HTTP_200_OK,
        )

    def create(self, request, *args, **kwargs):
        # XPUR5 — doublon ICE (warning non bloquant) ajouté à la réponse.
        response = super().create(request, *args, **kwargs)
        self._attach_ice_warning(response, request)
        self._attach_avertissements(response, request)
        return response

    def update(self, request, *args, **kwargs):
        response = super().update(request, *args, **kwargs)
        self._attach_ice_warning(response, request)
        self._attach_avertissements(response, request)
        return response

    @staticmethod
    def _nom_normalise(nom):
        """ASTK95 — casse, espaces et accents neutralisés."""
        import unicodedata
        sans_accents = ''.join(
            c for c in unicodedata.normalize('NFKD', nom or '')
            if not unicodedata.combining(c))
        return ' '.join(sans_accents.lower().split())

    def _attach_avertissements(self, response, request):
        """ASTK95 (C-ASTK-026) — avertissements NON bloquants de la création /
        modification : `nom` = un autre fournisseur DE LA SOCIÉTÉ porte déjà
        ce nom normalisé ; `ice` = le doublon ICE (XPUR5). Jamais stockés."""
        if response.status_code not in (200, 201):
            return
        cible = self._nom_normalise(response.data.get('nom'))
        homonyme = None
        if cible:
            autres = (Fournisseur.objects
                      .filter(company=request.user.company)
                      .exclude(pk=response.data.get('id'))
                      .values_list('nom', flat=True))
            homonyme = next(
                (n for n in autres if self._nom_normalise(n) == cible), None)
        response.data['avertissements'] = {
            'nom': (f'Un fournisseur « {homonyme} » existe déjà.'
                    if homonyme else None),
            'ice': response.data.get('ice_duplicate_warning'),
        }

    def _attach_ice_warning(self, response, request):
        if response.status_code not in (200, 201):
            return
        try:
            from ..services import find_duplicate_ice
            ice = response.data.get('ice')
            if not ice:
                return
            dup = find_duplicate_ice(
                request.user.company, ice, exclude_id=response.data.get('id'))
            if dup is not None:
                response.data['ice_duplicate_warning'] = (
                    f"Attention : l'ICE {ice} est déjà utilisé par "
                    f'« {dup.nom} ».')
        except Exception:  # noqa: BLE001 — le warning ne casse jamais (D-ENF22-BLE001)
            logger.warning(
                "fournisseur.FournisseurViewSet._attach_ice_warning : erreur ignorée (mode dégradé)", exc_info=True)

    @extend_schema(request=corps('FournisseurDeciderCandidatureCorps', valider=serializers.BooleanField()),
                   responses=corps('FournisseurDeciderCandidatureReponse', id=serializers.IntegerField(),
                                   statut_validation=serializers.CharField()))
    @action(detail=True, methods=['post'], url_path='decider-candidature',
            permission_classes=[IsAdminRole])
    def decider_candidature(self, request, *args, **kwargs):
        """NTPRT25 — valide ou rejette une candidature d'auto-inscription.

        Corps : ``{"valider": true|false}`` — le paramètre est OBLIGATOIRE et
        n'a AUCUN défaut : un corps vide ne doit jamais faire entrer par
        accident un tiers externe dans le référentiel. Idempotent (un
        fournisseur qui n'est pas « en attente » n'est pas modifié) et sans
        effet sur ``statut`` (blocage commercial XPUR4, axe indépendant).
        """
        from ..services import decider_candidature_fournisseur
        fournisseur = self.get_object()
        # ENF11 : un VRAI booléen JSON, comme le schéma le déclare (« 1 »,
        # « on », « true » texte ne valident plus un tiers externe).
        valider = (request.data.get('valider')
                   if isinstance(request.data, dict) else None)
        if not isinstance(valider, bool):
            return Response(
                {'detail': 'Le champ « valider » (true/false) est requis.'},
                status=status.HTTP_400_BAD_REQUEST)
        decider_candidature_fournisseur(fournisseur, valider=valider)
        fournisseur.refresh_from_db(fields=['statut_validation'])
        return Response({
            'id': fournisseur.id,
            'statut_validation': fournisseur.statut_validation,
        })

    @extend_schema(request=None, responses={200: OBJET, 201: OBJET})
    @action(detail=True, methods=['post'], url_path='provisionner-acces',
            permission_classes=[IsAdminRole])
    def provisionner_acces_portail(self, request, *args, **kwargs):
        """NTPRT3 — ouvre le compte portail RÉEL de ce fournisseur.

        Idempotent : un deuxième appel renvoie le compte existant sans
        réinitialiser son mot de passe ni réactiver un accès révoqué
        (``cree: false``). Le mot de passe temporaire ne figure JAMAIS dans la
        réponse — il part par email au fournisseur.
        """
        from ..services import provisionner_compte_fournisseur
        fournisseur = self.get_object()
        user, cree, envoye = provisionner_compte_fournisseur(
            request.user.company, fournisseur.pk)
        if user is None:
            return Response(
                {'detail': "Ce fournisseur n'a pas pu être résolu."},
                status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {
                'fournisseur_id': fournisseur.pk,
                'utilisateur_id': user.pk,
                'username': user.username,
                'email': user.email or '',
                'cree': cree,
                # AMSG59 — « envoyés » seulement si l'e-mail est réellement parti.
                'email_envoye': envoye,
                'detail': (
                    ('Accès portail ouvert : les identifiants ont été envoyés '
                     'par email.' if envoye else
                     'Accès portail ouvert — e-mail non opérationnel : '
                     'identifiants non envoyés.') if cree else
                    'Ce fournisseur avait déjà un accès portail — rien n\'a '
                    'été modifié.'),
            },
            status=(status.HTTP_201_CREATED if cree else status.HTTP_200_OK))

    @extend_schema(request=None, responses=OBJET)
    @action(detail=True, methods=['post'], url_path='revoquer-acces',
            permission_classes=[IsAdminRole])
    def revoquer_acces_portail(self, request, *args, **kwargs):
        """NTPRT3 — ferme l'accès portail de ce fournisseur (rien n'est
        supprimé : la ligne reste, l'accès cesse immédiatement)."""
        from ..services import revoquer_acces_compte_fournisseur
        fournisseur = self.get_object()
        # ASTK179 — compte ET jetons à lien public coupés ensemble.
        compte, nb, jetons_revoques = revoquer_acces_compte_fournisseur(
            request.user.company, fournisseur.pk, avec_jetons=True)
        if compte is None and not jetons_revoques:  # ENF47 : refus d'état (ENF40)
            return Response(
                {'detail': "Ce fournisseur n'a aucun accès portail à "
                           'révoquer.'},
                status=status.HTTP_409_CONFLICT)
        return Response({
            'fournisseur_id': fournisseur.pk,
            'actif': compte.actif if compte is not None else False,
            'comptes_desactives': nb,
            'jetons_revoques': jetons_revoques,
            'detail': "L'accès portail de ce fournisseur est fermé.",
        })

    @extend_schema(responses=OBJET)
    @action(detail=True, methods=['get'], url_path='performance',
            permission_classes=[HasPermissionOrLegacy('stock_voir')])
    def performance(self, request, *args, **kwargs):
        """FG59 — Scorecard performance fournisseur : délai moyen, taux de
        remplissage, taux de retour, dépenses totales, OTD (XPUR7).
        Lecture Stock. INTERNE."""
        from ..services import supplier_performance
        fournisseur = self.get_object()
        donnees = supplier_performance(request.user.company, fournisseur)
        # ASTK13 (D-ASTK-2) — total des achats retiré sans `prix_achat_voir`.
        if not getattr(request.user, 'can_view_buy_prices', True):
            donnees.pop('total_achats_ht', None)
        return Response(donnees)

    @extend_schema(methods=['GET'], responses=PortailFournisseurTokenSerializer(many=True))
    @extend_schema(methods=['POST'], request=None, responses={201: PortailFournisseurTokenSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='portail-tokens',
            pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('stock_modifier')])
    def portail_tokens(self, request, *args, **kwargs):
        """XPUR22 — GET : liste les jetons portail de ce fournisseur (tous,
        y compris révoqués/expirés, pour audit). POST : génère un NOUVEAU
        jeton (l'URL publique est construite côté frontend depuis le
        token)."""
        from ..serializers import PortailFournisseurTokenSerializer
        fournisseur = self.get_object()
        if request.method.lower() == 'get':
            tokens = fournisseur.portail_tokens.order_by('-created_at')
            return Response(
                PortailFournisseurTokenSerializer(tokens, many=True).data)
        from ..services import generer_token_portail_fournisseur
        token_obj = generer_token_portail_fournisseur(
            request.user.company, fournisseur, request.user)
        return Response(
            PortailFournisseurTokenSerializer(token_obj).data,
            status=status.HTTP_201_CREATED)

    @extend_schema(parameters=[PTOKEN], request=None, responses=PortailFournisseurTokenSerializer)
    @action(detail=True, methods=['post'],
            url_path='portail-tokens/(?P<token_id>[^/.]+)/revoquer',
            permission_classes=[HasPermissionOrLegacy('stock_modifier')])
    def revoquer_portail_token(self, request, token_id=None, *args, **kwargs):
        """XPUR22 — révoque un jeton portail (le lien cesse immédiatement de
        fonctionner)."""
        from ..models import PortailFournisseurToken
        from ..serializers import PortailFournisseurTokenSerializer
        from ..services import revoquer_token_portail_fournisseur
        fournisseur = self.get_object()
        token_obj = PortailFournisseurToken.objects.filter(
            pk=token_id, fournisseur=fournisseur,
            company=request.user.company).first()
        if token_obj is None:
            return Response(
                {'detail': 'Jeton introuvable.'},
                status=status.HTTP_404_NOT_FOUND)
        revoquer_token_portail_fournisseur(token_obj)
        return Response(PortailFournisseurTokenSerializer(token_obj).data)

    @extend_schema(responses=OBJET)
    @action(detail=True, methods=['get'])
    def onboarding(self, request, *args, **kwargs):
        """NTP2P7 — dossier d'entrée en relation de CE fournisseur.

        Renvoie le dossier (avec ses pièces et sa progression) ou un enveloppe
        vide explicite quand aucun dossier n'existe encore — jamais un 404 :
        « pas encore de dossier » est un ÉTAT normal du parcours."""
        from .. import selectors as stock_selectors
        from .onboarding_fournisseur import (
            DossierOnboardingFournisseurSerializer,
        )

        fournisseur = self.get_object()
        dossier = stock_selectors.dossier_onboarding_fournisseur(
            request.user.company, fournisseur.pk)
        if dossier is None:
            return Response({
                'dossier': None,
                'obligatoire': stock_selectors.onboarding_fournisseur_obligatoire(
                    request.user.company),
                'progression': stock_selectors.progression_onboarding(None),
            })
        return Response({
            'dossier': DossierOnboardingFournisseurSerializer(
                dossier, context=self.get_serializer_context()).data,
            'obligatoire': stock_selectors.onboarding_fournisseur_obligatoire(
                request.user.company),
            'progression': stock_selectors.progression_onboarding(dossier),
        })

    @extend_schema(parameters=[
        P('debut', STR, False, 'Date AAAA-MM-JJ ; ignoré si illisible (période ouverte)'),
        P('fin', STR, False, 'Date AAAA-MM-JJ ; ignoré si illisible (période ouverte)'),
        P('export', STR, False, 'xlsx pour télécharger', ['xlsx'], vide=True)], responses={200: LISTE, XLSX: BINARY})
    @action(detail=False, methods=['get'], url_path='export-conformite')
    def export_conformite(self, request):
        """NTP2P19 — audit achats : conformité par fournisseur actif.

        Une ligne par fournisseur : statut d'onboarding (NTP2P7), score de
        risque (NTP2P8), documents expirés, dernier retard OTD, montant
        acheté sur la période. Filtrable par ``?debut=&fin=`` (dates ISO).

        Le paramètre d'export est ``?export=xlsx`` et NON ``?format=`` :
        ``format`` est RÉSERVÉ par la négociation de contenu DRF (un suffixe
        inconnu y répondrait 404). Sans ``export``, la réponse est du JSON.
        """
        from apps.records.xlsx import build_xlsx_response

        from .. import selectors as stock_selectors

        def _date(param):
            valeur = request.query_params.get(param)
            if not valeur:
                return None
            from datetime import date as _d
            try:
                return _d.fromisoformat(valeur)
            except ValueError:
                # NTP2P19 — date illisible IGNORÉE (l'export ne casse jamais),
                # tolérance déclarée dans l'OpenAPI ci-dessus.
                return None

        debut, fin = _date('debut'), _date('fin')
        lignes = stock_selectors.conformite_fournisseurs(
            request.user.company, debut=debut, fin=fin)
        # ASTK13 (D-ASTK-2) — montant acheté retiré (clé JSON ET colonne
        # xlsx) sans `prix_achat_voir`.
        voit_montants = getattr(request.user, 'can_view_buy_prices', True)
        if not voit_montants:
            for ligne in lignes:
                ligne.pop('montant_achete', None)
        if choix_ou_400(valeur_unique_ou_400(request, 'export'), 'export',
                        ('xlsx',)) != 'xlsx':
            return Response(lignes)

        entetes = [
            'Fournisseur', 'Statut onboarding', 'Score de risque',
            'Niveau de risque', 'Documents expirés', 'Documents manquants',
            'Dernier retard le', 'Retard (jours)',
        ]
        if voit_montants:
            entetes.append('Montant acheté (MAD HT)')
        corps = [
            [
                ligne['fournisseur'], ligne['statut_onboarding'],
                ligne['score_risque'], ligne['niveau_risque'],
                ligne['documents_expires'], ligne['documents_manquants'],
                ligne['dernier_retard_le'], ligne['dernier_retard_jours'],
            ] + ([ligne['montant_achete']] if voit_montants else [])
            for ligne in lignes
        ]
        return build_xlsx_response(
            'conformite-fournisseurs.xlsx', entetes, corps,
            sheet_title='Conformité fournisseurs')

    @extend_schema(parameters=[P('within', INT, False, 'Horizon en jours (défaut 30)',
                                 mini=0, maxi=36500, vide=True)], responses=LISTE)
    @action(detail=False, methods=['get'], url_path='documents-expirants')
    def documents_expirants(self, request):
        """NTP2P20 — pièces d'onboarding (NTP2P7) expirant dans
        ``?within=N`` jours (30 par défaut). Réutilise le pattern
        ``rh.selectors.echeances_rh`` (moteur d'alerte d'expiration unifié) :
        sélecteur pur, aucune mutation."""
        from .. import selectors as stock_selectors

        from ..utils.params import entier_ou_400
        within = entier_ou_400(
            valeur_unique_ou_400(request, 'within'), 'within', 30, 0, 36500)
        return Response(stock_selectors.documents_fournisseur_expirant(
            request.user.company, within_days=within))

    @extend_schema(responses=OBJET)
    @action(detail=True, methods=['get'], url_path='score-risque')
    def score_risque(self, request, *args, **kwargs):
        """NTP2P8 — score de risque 0-100 (100 = risque nul) + facteurs.

        Calcul PUR côté serveur (aucun service externe) : ponctualité OTD,
        documents légaux, retours, incidents qualité critiques ouverts
        (ASTK187), statut de blocage."""
        from .. import selectors as stock_selectors

        fournisseur = self.get_object()
        resultat = stock_selectors.score_risque_fournisseur(
            request.user.company, fournisseur.pk)
        if resultat is None:
            return Response({'detail': 'Fournisseur inconnu pour cette '
                                       'société.'},
                            status=status.HTTP_404_NOT_FOUND)
        return Response(resultat)

    @extend_schema(responses=OBJET)
    @action(detail=True, methods=['get'], url_path='vue-360')
    def vue_360(self, request, *args, **kwargs):
        """XPUR25/WIR27 — agrégat fiche fournisseur 360 : BCF ouverts/en
        retard, réceptions attendues, factures ouvertes/solde dû,
        retours/avoirs, score de performance (OTD), conformité (XPUR1),
        accords de prix actifs (paliers de prix XPUR14 en vigueur). Lecture
        seule, INTERNE (prix d'achat/soldes jamais client-facing).
        `FournisseurFiche360.jsx` consomme cet agrégat pour son résumé + son
        onglet « Accords de prix » (les 4 autres onglets utilisent leurs
        propres endpoints détaillés, déjà câblés ailleurs — WR4/XPUR1)."""
        from decimal import Decimal
        from django.db.models import Q
        from django.utils import timezone
        from ..models import AvoirFournisseur, PalierPrixFournisseur
        from ..services import fournisseur_conformite_manquante, otd_stats

        fournisseur = self.get_object()
        company = request.user.company
        today = timezone.now().date()

        bons = BonCommandeFournisseur.objects.filter(
            company=company, fournisseur=fournisseur)
        bcf_ouverts = bons.filter(statut__in=[
            BonCommandeFournisseur.Statut.BROUILLON,
            BonCommandeFournisseur.Statut.ENVOYE,
        ]).count()

        # Un seul passage sur les BCF ENVOYÉS : « réceptions attendues » = pas
        # encore entièrement reçus ; « en retard » = en plus, la date promise
        # (confirmée sinon prévue) est dépassée. Même logique que
        # `services.otd_stats`/`supplier_performance`, jamais dupliquée.
        receptions_attendues = 0
        bcf_en_retard = 0
        for bc in bons.filter(
                statut=BonCommandeFournisseur.Statut.ENVOYE).prefetch_related('lignes'):
            if bc.est_entierement_recu:
                continue
            receptions_attendues += 1
            ref_date = bc.date_confirmee_fournisseur or bc.date_livraison_prevue
            if ref_date and ref_date < today:
                bcf_en_retard += 1

        factures_ouvertes_qs = FactureFournisseur.objects.filter(
            company=company, fournisseur=fournisseur,
        ).exclude(statut=FactureFournisseur.Statut.PAYEE)
        factures_ouvertes = factures_ouvertes_qs.count()
        solde_total_du = sum(
            (f.solde_du for f in factures_ouvertes_qs), Decimal('0'))

        nb_retours = RetourFournisseur.objects.filter(
            company=company, fournisseur=fournisseur,
        ).exclude(statut=RetourFournisseur.Statut.ANNULE).count()
        nb_avoirs = AvoirFournisseur.objects.filter(
            company=company, fournisseur=fournisseur).count()

        problemes = fournisseur_conformite_manquante(fournisseur)

        # XPUR14 — paliers de prix EN VIGUEUR (fenêtre de validité du tarif
        # parent, `PrixFournisseur.est_en_vigueur`) : « accords de prix
        # actifs » de cette fiche.
        paliers = (PalierPrixFournisseur.objects
                   .filter(prix_fournisseur__company=company,
                           prix_fournisseur__fournisseur=fournisseur)
                   .filter(Q(prix_fournisseur__date_debut__isnull=True)
                           | Q(prix_fournisseur__date_debut__lte=today))
                   .filter(Q(prix_fournisseur__date_fin__isnull=True)
                           | Q(prix_fournisseur__date_fin__gte=today))
                   .select_related('prix_fournisseur'))
        accords_prix = [
            {
                'contrat_id': p.id,
                'produit_id': p.prix_fournisseur.produit_id,
                'prix_convenu': str(p.prix),
            }
            for p in paliers
        ]

        otd = otd_stats(company, fournisseur)

        # ASTK13 (D-ASTK-2) — prix convenus et solde dû retirés sans
        # `prix_achat_voir` (le reste de la fiche reste intact).
        voit_montants = getattr(request.user, 'can_view_buy_prices', True)
        if not voit_montants:
            for accord in accords_prix:
                accord.pop('prix_convenu', None)

        donnees = {
            'fournisseur_id': fournisseur.id,
            'bcf_ouverts': bcf_ouverts,
            'bcf_en_retard': bcf_en_retard,
            'receptions_attendues': receptions_attendues,
            'factures_ouvertes': factures_ouvertes,
            'solde_total_du': str(solde_total_du),
            'score_performance': otd['otd_a_lheure_pct'],
            'nb_retours_avoirs': nb_retours + nb_avoirs,
            'accords_prix_actifs': len(accords_prix),
            'accords_prix': accords_prix,
            'conformite_ok': not problemes,
            # ASTK188 — la LISTE des types requis non couverts (ARF, CNSS,
            # RC, assurance), plus un simple compte.
            'conformite_documents_manquants': [
                p['type_document'] for p in problemes],
        }
        if not voit_montants:
            donnees.pop('solde_total_du', None)
        return Response(donnees)


@extend_schema_view(list=extend_schema(parameters=[P('fournisseur', ID_OU_VIDE)]))
class ContactFournisseurViewSet(CompanyScopedModelViewSet):
    """XPUR5 — contacts secondaires d'un fournisseur (N par fournisseur)."""
    queryset = ContactFournisseur.objects.select_related('fournisseur').all()
    serializer_class = ContactFournisseurSerializer
    filter_backends = [filters.OrderingFilter]
    ordering = ['fournisseur_id', 'nom']
    # YAPIC2 — whitelist explicite (jamais '__all__').
    ordering_fields = ['fournisseur_id', 'nom', 'fonction']

    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule(), PeutLireCoordonneesFournisseur()]
        elif self.action == 'destroy':
            return [PeutSupprimerStock()]  # ADRG44
        return [HasPermissionOrLegacy('stock_modifier')()]

    def get_queryset(self):
        qs = super().get_queryset()
        fournisseur_id = id_requete_ou_400(self.request, 'fournisseur')
        if fournisseur_id:
            qs = qs.filter(fournisseur_id=fournisseur_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)


class CategorieFournisseurViewSet(CompanyScopedModelViewSet):
    """XPUR5 — référentiel léger de catégories fournisseur (type Marque)."""
    queryset = CategorieFournisseur.objects.all()
    serializer_class = CategorieFournisseurSerializer
    filter_backends = [filters.OrderingFilter]
    ordering = ['nom']
    # YAPIC2 — whitelist explicite (jamais '__all__').
    ordering_fields = ['nom', 'archived']
    # CI #997 fuzz — JSON seul (l'écran envoie du JSON) : un formulaire
    # multipart ne porte que des chaînes (« True ») que BooleenStrict refuse.
    parser_classes = [JSONParser]

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        elif self.action == 'destroy':
            return [PeutSupprimerStock()]  # ADRG44
        return [HasPermissionOrLegacy('stock_modifier')()]

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)
