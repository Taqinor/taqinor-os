"""SPL141 — ``convertir-bc``, ``generer-facture`` et ``proforma-pdf`` du
devis (flux devis → BC → facture, propriétaire facturation), déplacement
pur depuis ``views/devis.py`` : corps octet-identiques, routes inchangées.

Les imports function-locaux des corps (``from ..services import
reserver_stock_devis_facture…``, ``from ..utils.echeancier import
creer_facture_tranche``, ``from ..utils.pdf import generate_proforma_pdf``,
``from .. import activity``) restent dans les corps.
"""
from django.http import HttpResponse
from drf_spectacular.utils import extend_schema
from drf_spectacular.types import OpenApiTypes
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response
from . import openapi_docs as D
from ..models import Devis
from ..serializers import DevisSerializer
from ..serializers_facturation import BonCommandeSerializer, FactureListeSerializer, FactureSerializer
from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier, IsResponsableOrAdmin,
)
from ..utils.references import create_with_reference
from ..utils.corps import valider_corps
import logging

logger = logging.getLogger(__name__)

#: VNT31 — clés ``vente`` du contrat ``devis_facturer.json`` (sous-ensemble
#: de ``etat_vente``, contrat ``vente_etat.json``).
CLES_VENTE_FACTURER = ('prix_convenu_ttc', 'emis_ttc', 'brouillons_ttc',
                       'paye_ttc', 'reste_a_facturer_ttc',
                       'reste_a_payer_ttc')
#: Les champs du corps transmis tels quels à ``facturer_vente``.
CHAMPS_FACTURER_VENTE = ('nature', 'montant_ttc', 'pourcentage',
                         'cle_attendue', 'libelle', 'emettre', 'paiements',
                         'remplacer_brouillons', 'utiliser_avances',
                         'override_credit')


def _passe_outre(user):  # AARG14 — override au seul palier ADEV14
    from ..domain.cycle_vie import peut_passer_outre
    return peut_passer_outre(user)


def _texte(valeur):
    from decimal import Decimal
    return f'{Decimal(str(valeur)):.2f}'


def apercu_facturer(devis, user):
    """GET ``devis/<id>/facturer/`` : le plan (tranches émise / brouillon /
    à faire), la prochaine tranche, le brouillon à émettre avant elle,
    l'acompte proposé et la vente — lus sur ``plan_facturation`` /
    ``brouillon_a_emettre`` / ``etat_vente`` (aucun calcul ici)."""
    from ..domain.facturation_vente import brouillon_a_emettre
    from ..vente_facturation import etat_vente, plan_facturation
    plan = plan_facturation(devis)
    etat = etat_vente(devis, user)
    p = plan['prochaine']
    return {
        'plan': [{'cle': t['cle'], 'libelle': t['libelle'],
                  'unite': t['unite'], 'valeur': _texte(t['valeur']),
                  'montant_ttc': _texte(t['montant_ttc']),
                  'statut': t['statut'], 'nature': str(t['type'])}
                 for t in plan['tranches']],
        'prochaine': ({'cle': p['cle'], 'libelle': p['libelle'],
                       'montant_ttc': _texte(p['montant_ttc']),
                       'nature': str(p['type'])}
                      if p else None),
        'brouillon_a_emettre': brouillon_a_emettre(plan),
        'acompte_propose': etat['acompte_propose'],
        'vente': {cle: etat[cle] for cle in CLES_VENTE_FACTURER},
    }


def refus_avant_facturer(vue, request, devis, corps):
    """403 avant toute écriture : émettre / encaisser / utiliser les avances
    exigent le code d'encaissement (même garde que
    ``factures/<id>/enregistrer-paiement/``) ; avertissement de vente
    bloquant (ZSAL9, ``override_avertissement``)."""
    # ASEC96 (D-ASEC-VER6-1) — retirer un brouillon à référence LÉGALE émet
    # son avoir : `encaisser` (prédicat d'ASEC90, BC `creer-facture`).
    from core.numbering import est_reference_provisoire as provisoire
    from ..models import Facture
    from ..vente_facturation import factures_de_la_vente
    remplace_legal = bool(corps.get('remplacer_brouillons')) and any(
        f.statut == Facture.Statut.BROUILLON and not provisoire(f.reference)
        for f in factures_de_la_vente(devis))
    if corps.get('emettre') or corps.get('paiements') \
            or corps.get('utiliser_avances') or remplace_legal:
        if not HasPermissionOrLegacy('encaisser')().has_permission(
                request, vue):
            return Response(
                {'detail': ("Émettre ou encaisser une facture exige le "
                            "droit d'encaissement.")},
                status=status.HTTP_403_FORBIDDEN)
    from ..services import SaleWarningError, verifier_sale_warnings
    try:
        verifier_sale_warnings(
            devis, override=bool(corps.get('override_avertissement'))
            and _passe_outre(request.user),  # AARG14
            user=request.user, chatter_target=devis)
    except SaleWarningError as exc:
        return Response(
            {'detail': f'Avertissement de vente bloquant : {exc.motif}.',
             'code': 'sale_warning'}, status=status.HTTP_403_FORBIDDEN)
    return None


def _refus_forme_echeancier(tranches):
    """Message du premier écart du corps à ``D.EcheancierRequest`` (liste non
    vide de tranches de la forme publiée), ``None`` si conforme."""
    from ..domain.modifiabilite import _entree_stockee
    from ..utils.echeancier import EcheancierInvalide, forme_tranche_ecriture
    if not isinstance(tranches, list) or not tranches:
        return 'Indiquez les tranches de l’échéancier.'
    for rang, tranche in enumerate(tranches):
        cle = tranche.get('cle') if isinstance(tranche, dict) else None
        if cle is not None and (not isinstance(cle, str) or '\x00' in cle):
            return f'Tranche n°{rang + 1} : « cle » doit être un texte.'
        try:
            forme_tranche_ecriture(_entree_stockee(tranche), rang)
        except EcheancierInvalide as exc:
            return str(exc)
    return None


class DevisFacturationActionsMixin:
    """SPL141 — actions de facturation de ``DevisViewSet`` (mixin, aucune base)."""

    @extend_schema(request=None, responses={201: BonCommandeSerializer})
    @action(
        detail=True,
        methods=['post'],
        url_path='convertir-bc',
        permission_classes=[IsResponsableOrAdmin],
    )
    def convertir_en_bc(self, request, pk=None):
        devis = self.get_object()
        # CI #997 fuzz — sans corps : statut du devis et BC déjà créé sont des
        # refus d'ÉTAT (409), plus 400.
        if devis.statut != Devis.Statut.ACCEPTE:
            return Response(
                {'detail': (
                    'Le devis doit être au statut '
                    '« Accepté » pour être converti.'
                )},
                status=status.HTTP_409_CONFLICT,
            )
        # AMET6 (C-AMET-008) — LA porte unique `creer_bon_commande` (AMET5) :
        # contrôle « BC existant », numérotation et `bon_commande_cree`
        # (YEVNT6) partagés avec la création manuelle.
        from ..domain.facturation_ops import (
            BonCommandeExistant, creer_bon_commande)
        if devis.company_id is None:  # AARG31 — la société DU DEVIS (AUD117)
            return Response({'detail': 'Aucune société : impossible de créer un bon de commande.'},
                            status=status.HTTP_409_CONFLICT)
        try:
            bc = creer_bon_commande(devis, devis.company, request.user)
        except BonCommandeExistant as exc:
            return Response({'detail': exc.message},
                            status=status.HTTP_409_CONFLICT)
        serializer = BonCommandeSerializer(bc)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    # api-only: VNT86-94 (14/10/2026) — porte manuelle fermée : plus d'appelant
    # écran, le panneau de vente (VNT75/VNT79) sert la facturation ; gardé pour
    # intégrations/scripts.
    @extend_schema(request=D.GenererFactureRequest,
                   # VNT91 : les blocs de vente ne sont servis qu'au détail.
                   responses={201: FactureListeSerializer, 403: D.ErreurGarde})
    @action(
        detail=True,
        methods=['post'],
        url_path='generer-facture',
        permission_classes=[IsResponsableOrAdmin],
    )
    def generer_facture(self, request, pk=None):
        """Émet la PROCHAINE facture de tranche de la vente (acompte, puis
        matériel, puis solde) — VNT65 : enveloppe de « Facturer la vente »
        (``creer_facture_tranche`` → ``facturation_vente``), refus d'état en
        409 (CI #997 fuzz : corps valide, la vente s'y oppose — plus 400) ;
        la sortie de stock suit l'ÉMISSION (VNT21), jamais la création.
        Retrait programmé dès que le panneau de vente (VNT75/VNT79) la
        remplace."""
        from apps.facturation.views.facture_gardes import MOTIF_SANS_ENCAISSER, PeutEncaisser
        if not PeutEncaisser().has_permission(request, self):  # ASEC67
            return Response({'detail': MOTIF_SANS_ENCAISSER},
                            status=status.HTTP_403_FORBIDDEN)
        # ACNC12 (C-ACNC-010) — « Idempotency-Key » : la tranche déjà émise est
        # rendue, jamais la tranche SUIVANTE (2e numéro légal).
        from apps.facturation.views.facture_rectificatifs import rejeu_par_cle
        rejeu = rejeu_par_cle(self, request, 'generer_facture',
                              lambda: self.generer_facture(request, pk))
        if rejeu is not None:
            return rejeu
        devis = self.get_object()
        # ENF11 — corps validé par son sérialiseur déclaré : un corps non
        # objet (liste, scalaire) ou un drapeau mal typé → 400, jamais 500.
        corps = valider_corps(request, D.GenererFactureRequest)
        from ..utils.echeancier import creer_facture_tranche
        from ..services import (
            verifier_credit_hold, CreditHoldError,
            verifier_sale_warnings, SaleWarningError,
        )
        company = request.user.company
        # XFAC28 — blocage crédit dur (étend FG41). Flag OFF (défaut) → no-op.
        override = bool(corps.get('override_credit')) and _passe_outre(
            request.user)  # AARG14 — palier ADEV14, comme à l'acceptation
        # AARG15 — override autorisé : contrôlé ET journalisé à l'émission.
        if devis.client_id is not None and not override:
            try:
                verifier_credit_hold(
                    devis.client, override=False, user=request.user,
                    chatter_target=devis, contexte='génération facture')
            except CreditHoldError as exc:
                return Response(
                    {'detail': (
                        'Client en blocage crédit : '
                        f'{exc.motif}. Un responsable/admin peut passer '
                        'outre avec `override_credit: true`.'),
                     'credit_hold': True},
                    status=status.HTTP_403_FORBIDDEN)
        # ZSAL9 — avertissement de vente BLOQUANT (produit/client). Vide → no-op.
        try:
            verifier_sale_warnings(
                devis, override=bool(corps.get('override_avertissement'))
                and _passe_outre(request.user),  # AARG14
                user=request.user, chatter_target=devis)
        except SaleWarningError as exc:
            return Response(
                {'detail': (
                    f'Avertissement de vente bloquant : {exc.motif}. '
                    'Un responsable/admin peut passer outre avec '
                    '`override_avertissement: true`.'),
                 'sale_warning': True},
                status=status.HTTP_403_FORBIDDEN)
        try:
            facture = creer_facture_tranche(
                devis, request.user, company, create_with_reference,
                override_credit=override)
        except CreditHoldError as exc:
            return Response(
                {'detail': f'Client en blocage crédit : {exc.motif}.',
                 'credit_hold': True}, status=status.HTTP_403_FORBIDDEN)
        except ValueError as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_409_CONFLICT,
            )
        return Response(
            FactureSerializer(facture, context={'request': request}).data, status=status.HTTP_201_CREATED,
        )

    # api-only: VNT86-94 (14/10/2026) — porte manuelle fermée : plus d'appelant
    # écran, le panneau de vente (VNT75/VNT79) sert la facturation ; gardé pour
    # intégrations/scripts.
    @extend_schema(request=D.FacturerCompletRequest,
                   responses={201: D.FacturerCompletResponse,
                              403: D.ErreurGarde})
    @action(
        detail=True,
        methods=['post'],
        url_path='facturer-complet',
        # ASEC29 / D-ASEC-1 — geste d'argent : code ``encaisser``.
        permission_classes=[HasPermissionOrLegacy('encaisser')],
    )
    def facturer_complet(self, request, pk=None):
        """« Facturer » un devis ACCEPTÉ en un geste (fondateur, 05/10/2026).

        Crée la facture COMPLÈTE (100 %, lignes du devis recopiées), l'émet
        (numéro définitif) puis consigne les paiements DÉJÀ reçus (0 à 5 :
        montant, date passée possible, mode, référence) — le tout atomique.
        Contrat : ``contract_samples/devis_facturer_complet.json``. Mêmes
        gardes que ``generer-facture`` (blocage crédit XFAC28, avertissement
        de vente ZSAL9, réservation de stock U9). Jamais de prix d'achat ni de
        marge dans la réponse.
        """
        devis = self.get_object()
        valider_corps(request, D.FacturerCompletRequest)
        from ..models import Facture
        from ..domain.encaissements import EncaissementRefuse
        from ..domain.facturation_ops import (
            EmissionRefusee, FacturationRefusee, facturer_devis_complet,
        )
        from ..services import (
            StockInsuffisantError, verifier_credit_hold, CreditHoldError,
            verifier_sale_warnings, SaleWarningError,
        )
        company = request.user.company
        override = bool(request.data.get('override_credit')) and _passe_outre(
            request.user)  # AARG14 ; AARG15 : journalisé à l'émission
        if devis.client_id is not None and not override:
            try:
                verifier_credit_hold(
                    devis.client, override=False,
                    user=request.user, chatter_target=devis,
                    contexte='facturation complète')
            except CreditHoldError as exc:
                return Response(
                    {'detail': (
                        'Client en blocage crédit : '
                        f'{exc.motif}. Un responsable/admin peut passer '
                        'outre avec `override_credit: true`.'),
                     'credit_hold': True},
                    status=status.HTTP_403_FORBIDDEN)
        try:
            verifier_sale_warnings(
                devis,
                override=bool(request.data.get('override_avertissement'))
                and _passe_outre(request.user),  # AARG14
                user=request.user, chatter_target=devis)
        except SaleWarningError as exc:
            return Response(
                {'detail': (
                    f'Avertissement de vente bloquant : {exc.motif}. '
                    'Un responsable/admin peut passer outre avec '
                    '`override_avertissement: true`.'),
                 'sale_warning': True},
                status=status.HTTP_403_FORBIDDEN)
        try:
            facture, paiements = facturer_devis_complet(
                devis=devis, user=request.user, company=company,
                paiements=request.data.get('paiements') or [],
                override_credit=override)
        except (FacturationRefusee, EncaissementRefuse,
                EmissionRefusee) as exc:
            # CI #997 fuzz — corps validé (paiements publiés) : devis non
            # accepté, vente déjà facturée, date de paiement future, refus
            # d'émission ou d'encaissement sont des refus d'ÉTAT (409).
            return Response({'detail': exc.motif},
                            status=status.HTTP_409_CONFLICT)
        except StockInsuffisantError as exc:
            return Response({'detail': exc.message},
                            status=status.HTTP_409_CONFLICT)
        except CreditHoldError as exc:
            return Response(
                {'detail': f'Client en blocage crédit : {exc.motif}.',
                 'credit_hold': True},
                status=status.HTTP_403_FORBIDDEN)
        from decimal import Decimal
        cent = Decimal('0.01')
        montant_paye = Decimal(str(facture.montant_paye))
        if facture.statut == Facture.Statut.PAYEE:
            statut = 'payee'
        elif montant_paye > 0 and facture.statut in (
                Facture.Statut.EMISE, Facture.Statut.EN_RETARD):
            # Statut de PAIEMENT servi à l'écran : la facture reste « Émise »
            # en base (aucun statut « partiellement payée » côté modèle).
            statut = 'partiellement_payee'
        else:
            statut = facture.statut
        return Response({
            'facture_id': facture.id,
            'facture_reference': facture.reference,
            'statut': statut,
            'total_ttc': str(Decimal(str(facture.total_ttc)).quantize(cent)),
            'montant_paye': str(montant_paye.quantize(cent)),
            'montant_du': str(Decimal(str(facture.montant_du)).quantize(cent)),
            'paiements': [{
                'id': p.id,
                'montant': str(Decimal(str(p.montant)).quantize(cent)),
                'date_paiement': p.date_paiement.isoformat(),
                'mode_paiement': p.mode,
                'reference': p.reference or '',
            } for p in paiements],
        }, status=status.HTTP_201_CREATED)

    @extend_schema(methods=['GET'], request=None,
                   responses={200: D.FacturerVenteApercu})
    @extend_schema(methods=['POST'], request=D.FacturerVenteRequest,
                   responses={201: D.FacturerVenteResponse,
                              400: D.ErreurFacturerVente,
                              403: D.ErreurFacturerVente,
                              409: D.ErreurFacturerVente})
    # api-only: l'écran FacturerVenteDialog arrive avec VNT45 (lot M1).
    @action(
        detail=True,
        methods=['get', 'post'],
        url_path='facturer',
        permission_classes=[IsResponsableOrAdmin],
    )
    def facturer(self, request, pk=None):
        """VNT31 — « Facturer la vente » (contrat ``devis_facturer.json``).

        GET : l'aperçu (plan, prochaine tranche, acompte proposé, vente).
        POST : ``domain/facturation_vente.facturer_vente`` — la facture naît
        brouillon (``emettre`` / ``paiements`` / ``utiliser_avances`` exigent
        le code d'encaissement) ; les refus du service sont rendus tels quels
        (``code`` + clé fautive). Jamais de prix d'achat ni de marge."""
        devis = self.get_object()
        if request.method == 'GET':
            return Response(apercu_facturer(devis, request.user))
        corps = valider_corps(request, D.FacturerVenteRequest)
        refus = refus_avant_facturer(self, request, devis, corps)
        if refus is not None:
            return refus
        from ..domain.facturation_vente import (
            FacturationVenteRefusee, facturer_vente)
        try:
            facture, _paiements = facturer_vente(
                devis, user=request.user,
                **{c: corps[c] for c in CHAMPS_FACTURER_VENTE if c in corps})
        except FacturationVenteRefusee as exc:
            return Response(exc.corps, status=exc.status)
        from ..vente_facturation import etat_vente
        etat = etat_vente(Devis.objects.get(
            pk=devis.pk, company_id=devis.company_id), request.user)
        return Response({
            'facture': {'id': facture.pk, 'reference': facture.reference,
                        'statut': facture.statut,
                        'total_ttc': _texte(facture.total_ttc),
                        'nature': facture.type_facture},
            'vente': {cle: etat[cle] for cle in CLES_VENTE_FACTURER},
        }, status=status.HTTP_201_CREATED)

    # api-only: l'écran d'échéancier d'une vente arrive avec le panneau de vente (VNT75/VNT79).
    @extend_schema(request=D.EcheancierRequest,
                   extensions=D.corps_resserre({'required': ['tranches']}),
                   responses={200: DevisSerializer, 400: D.ErreurDevisFige,
                              409: D.ErreurDevisFige})
    @action(
        detail=True,
        methods=['put'],
        url_path='echeancier',
        # Arbitrage 5 : un Commercial porte ``ventes_valider`` et passerait
        # ``IsResponsableOrAdmin`` seul ; le palier l'écarte.
        permission_classes=[IsAdminOrResponsableTier, IsResponsableOrAdmin],
    )
    def echeancier_vente(self, request, pk=None):
        """VNT66 — réécrit l'échéancier du devis, accepté compris
        (``facturation_vente.modifier_echeancier_vente``) ; 200 = le devis
        avec son ``echeancier`` ; refus au format du contrat."""
        from ..domain.facturation_vente import (
            FacturationVenteRefusee, modifier_echeancier_vente)
        devis = self.get_object()
        tranches = request.data.get('tranches') if isinstance(
            request.data, dict) else None
        refus_forme = _refus_forme_echeancier(tranches)
        if refus_forme is not None:
            return Response({'detail': refus_forme,
                             'code': 'echeancier_invalide'},
                            status=status.HTTP_400_BAD_REQUEST)
        # Passe-outre du directeur (vague 2, 03/12/2026) — l'échéancier d'un
        # devis ACTIF refusé ou expiré est gelé pour l'équipe ; le Directeur
        # le franchit (en-tête). La règle d'argent et une tranche déjà
        # facturée restent refusées à tous.
        from ..domain.modifiabilite import (
            ECHEANCIER, echeancier_identique, est_modifiable, gel_par_statut,
            marquer_refus_edition, passe_outre_edition)
        gele = not est_modifiable(devis, ECHEANCIER)
        if gele and gel_par_statut(devis) and echeancier_identique(
                devis, tranches):
            # C-APOD-008 — les mêmes tranches : rien à écrire, donc rien à
            # franchir ni à tracer.
            return Response(
                DevisSerializer(devis, context={'request': request}).data)
        passe = gele and passe_outre_edition(devis, ECHEANCIER, request)
        try:
            devis = modifier_echeancier_vente(devis, tranches,
                                              user=request.user,
                                              passe_outre=passe)
        except FacturationVenteRefusee as exc:
            # ENF11 — la forme est celle du schéma publié (contrôlée
            # ci-dessus) : tout 400 restant (somme ≠ prix convenu, total ≠
            # 100 %, unité incohérente) dépend du devis = refus d'état, 409.
            statut = (status.HTTP_409_CONFLICT
                      if exc.status == status.HTTP_400_BAD_REQUEST
                      else exc.status)
            corps = exc.corps
            if 'statut' in corps and 'code' not in corps:
                # Le refus de statut (``DevisNonModifiable``), marqué pour le
                # seul Directeur (clés littérales : contrat des formes).
                marque = marquer_refus_edition(dict(corps), devis, request)
                if 'passe_outre' in marque:
                    corps = dict(corps)
                    corps['passe_outre'] = marque['passe_outre']
                    corps['passe_outre_effet'] = marque.get(
                        'passe_outre_effet', '')
            return Response(corps, status=statut)
        return Response(
            DevisSerializer(devis, context={'request': request}).data)

    @extend_schema(request=None, responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    @action(
        detail=True,
        methods=['post'],
        url_path='proforma-pdf',
        permission_classes=[IsResponsableOrAdmin],
    )
    def proforma_pdf(self, request, pk=None):
        """XFAC10 — facture PRO-FORMA NON comptabilisée : layout facture
        legacy filigrané « PRO-FORMA — ne constitue pas une facture »,
        numérotation propre PF- (utils/references.py), AUCUN impact sur les
        statuts/GL/numérotation des vraies factures. Trace au chatter.

        QJR19 (décision fondateur D1 du 29/08/2026 — l'endpoint est CONSERVÉ) :
        LE RENDU D'ABORD, LE DOCUMENT ENSUITE. Le ``ProformaDocument`` et sa
        référence ``PF-`` étaient créés AVANT le rendu : un gabarit qui plantait
        (ligne de section/note, XSAL14) consommait quand même le numéro, et la
        séquence de la société avançait pour un document qui n'a jamais existé.
        Le rendu se fait donc À L'INTÉRIEUR de la fabrique passée à
        ``create_with_reference`` — ce qui garantit AUSSI que le numéro IMPRIMÉ
        sur le PDF est exactement celui qui est enregistré, même en cas de
        course sur la référence.
        """
        from ..models import ProformaDocument
        from ..utils.pdf import generate_proforma_pdf

        # ACNC12 — « Idempotency-Key » : la proforma déjà créée est RE-RENDUE
        # sous son numéro PF- (le contrat mémorise son id, jamais le PDF).
        from apps.facturation.views.facture_rectificatifs import rejeu_par_cle

        def _creer_en_json():
            r = self.proforma_pdf(request, pk)
            if not hasattr(r, 'proforma_id'):
                return r  # refus : rendu tel quel, jamais mémorisé
            return Response({'proforma': r.proforma_id},
                            status=status.HTTP_201_CREATED)
        rejeu = rejeu_par_cle(self, request, 'proforma', _creer_en_json)
        if rejeu is not None:
            if getattr(request, '_proforma_rendue', None) is not None:
                return request._proforma_rendue
            if rejeu.status_code >= 400:
                return rejeu
            proforma = ProformaDocument.objects.get(
                pk=rejeu.data['proforma'], company=request.user.company)
            resp = HttpResponse(generate_proforma_pdf(proforma.devis, proforma.reference),
                                content_type='application/pdf')
            resp['Content-Disposition'] = f'inline; filename="{proforma.reference}.pdf"'
            return resp
        devis = self.get_object()
        company = request.user.company
        rendu = {}

        def _rendre_puis_creer(ref):
            rendu['pdf'] = generate_proforma_pdf(devis, ref)
            return ProformaDocument.objects.create(
                company=company, devis=devis, reference=ref,
                created_by=request.user,
            )

        try:
            proforma = create_with_reference(
                ProformaDocument, 'PF', company, _rendre_puis_creer,
                period='monthly')
        except (TypeError, ValueError, ArithmeticError, KeyError,
                AttributeError) as exc:
            # CI #997 fuzz (24/10) : une donnée du DEVIS (ligne sans quantité
            # ni prix, nombre absent…) fait échouer le rendu — la requête est
            # conforme, c'est l'état du devis qui s'oppose : 409, plus 500.
            # Rien n'est enregistré (le rendu précède la création, QJR19).
            logger.warning(
                "devis_facturation.DevisFacturationActionsMixin.proforma_pdf "
                ": rendu impossible sur les données du devis", exc_info=True)
            from core.conflit_etat import ConflitEtat
            raise ConflitEtat(f'PDF indisponible : {exc}')
        except Exception as exc:
            logger.warning(
                "devis_facturation.DevisFacturationActionsMixin.proforma_pdf "
                ": erreur ignorée (mode dégradé)", exc_info=True)
            return Response({'detail': f'PDF indisponible : {exc}'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        pdf_bytes = rendu['pdf']

        from .. import activity
        activity.log_devis_note(
            devis, request.user,
            f'Facture pro-forma {proforma.reference} générée par '
            f'{getattr(request.user, "username", "?")}.')

        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = (
            f'inline; filename="{proforma.reference}.pdf"')
        request._proforma_rendue = resp  # ACNC12 — rendu réutilisé par l'enveloppe
        resp.proforma_id = proforma.id
        return resp
