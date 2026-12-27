"""CH3 — Vues de la fiche de recette IEC 62446-1 (mise en service structurée).

La fiche est first-class côté ``installations`` : elle remplace la saisie libre
(``mes_*``) tout en la laissant lisible. Une fiche PASSÉE est requise par le
gate « Mise en service » (CH2). Multi-tenant : la société est TOUJOURS posée
côté serveur (jamais lue du corps) ; le queryset est scopé à la société du
demandeur.
"""
import logging
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.http import Http404
from django.utils import timezone
from drf_spectacular.utils import OpenApiResponse
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import IsAdminRole, LectureDuModule, IsResponsableOrAdmin
from core import passe_outre, texte_libre
from core.conflit_etat import ConflitEtat
from core.viewsets import CompanyScopedModelViewSet
from apps.core.destroy_mixins import UsageGuardedDestroyMixin
from apps.roles.permissions import DroitDeLaGrille

from ..models import (
    CommissioningRecord, CommissioningIVReading, Installation, RecettePompage,
    Reserve,
)
from ..permissions import FicheReserveeAuBureau
from ..photos_pv import exiger_retirable
from ..pieces_retirees import sans_pieces_retirees
from ..serializers_commissioning import (
    CommissioningRecordSerializer, CommissioningIVReadingSerializer,
    RecettePompageSerializer, recette_pompage_envelope,
)
from . import _openapi as oa

logger = logging.getLogger(__name__)

READ_ACTIONS = ['list', 'retrieve', 'valeurs_attendues']  # ACAL667 : lecture tout rôle
MESSAGE_RECETTE_IEC_VERROUILLEE = 'Recette IEC 62446-1 verrouillée : le PV de réception est signé.'
#: Passe-outre du directeur (03/12/2026) — le verrou « PV signé » est un gel PAR
#: STATUT : le PV signé est figé en GED à la signature (ADOC71, servi tel quel
#: tant que l'état signé ne change pas), il ne relit pas la fiche.
EFFET_PV_SIGNE = ('Le PV de réception signé garde les valeurs signées : la fiche '
                  "dira autre chose que le PV tant qu'il n'est pas refait signer.")


def garder_le_pv_signe(installation, message, cle='verrouillee'):
    """Le PV signé doit GARDER les valeurs signées (la vérité d'un document ne
    se passe jamais outre) : avant toute écriture en passe-outre, il est figé
    dans les documents (``figer_documents_signes``, idempotent — déjà fait à la
    signature, sauf panne du stockage ce jour-là) puis on VÉRIFIE qu'il l'est
    (``pv_signe_est_fige`` : le dépôt avale ses pannes). Pas figé : refus pour
    tous, rien n'est écrit (l'appelant est dans une transaction, la ligne de
    journal part avec elle)."""
    try:
        from apps.documents import builders
        builders.figer_documents_signes(installation)
        fige = builders.pv_signe_est_fige(installation)
    except Exception:  # noqa: BLE001 — stockage indisponible : refus, jamais un PV réécrit (D-ENF22-BLE001)
        logger.warning('passe-outre recette : gel du PV signé impossible (chantier %s)',
                       installation.pk, exc_info=True)
        fige = False
    if not fige:
        raise ConflitEtat({cle: (
            f"{message} Passe-outre impossible pour l'instant : le PV signé n'a "
            "pas pu être figé dans les documents (stockage indisponible). "
            'Réessayez dans un instant.')})


def franchir_verrou(request, recette, message, geste, action='update'):
    """Le refus ``{'verrouillee': …}`` d'une recette au PV signé (inchangé pour
    l'équipe), marqué pour le Directeur ; avec son en-tête, journalisé, le PV
    signé gardé tel quel (``garder_le_pv_signe``)."""
    passe_outre.franchir(
        {'verrouillee': message}, request=request, objet=recette, action=action,
        effet=EFFET_PV_SIGNE,
        geste=f'{geste} du chantier {recette.installation.reference} (PV de réception signé)')
    garder_le_pv_signe(recette.installation, message)


@oa.listing(p0=oa.qi('installation'))
class CommissioningRecordViewSet(oa.JsonOnlyMixin, UsageGuardedDestroyMixin,
                                 CompanyScopedModelViewSet):
    """CH3 — fiches de recette IEC 62446-1. Lecture tout rôle, écriture
    Responsable/Admin. Filtrable par ``?installation=<id>``.

    AUD302 — le ``destroy`` nu de DRF laissait un simple Responsable/Admin
    détruire définitivement une fiche PASSÉE (conforme / conforme avec
    réserves), c'est-à-dire la preuve de conformité qui débloque le gate
    « Mise en service » (CH2), sans une seule ligne au Journal. Le mixin
    apporte les deux : la garde 409 en français et la trace ``AuditLog`` de
    toute suppression restant autorisée (ce modèle n'est pas dans
    ``TRACKED_MODELS`` — le mixin est donc le SEUL endroit qui la pose)."""
    queryset = CommissioningRecord.objects.select_related(
        'installation').prefetch_related('iv_readings').all()
    serializer_class = CommissioningRecordSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def destroy_guard_message(self, record):
        message = None
        if record.verrouillee:  # ACSV19
            message = MESSAGE_RECETTE_IEC_VERROUILLEE
        elif record.passe:
            message = ("Cette fiche de recette IEC 62446-1 est PASSÉE "
                       f"({record.get_resultat_display()}) : elle atteste la "
                       "conformité du chantier et ne peut plus être supprimée. "
                       "Corrigez son résultat si la recette doit être refaite.")
        # Passe-outre du directeur : deux gels PAR STATUT (PV signé, résultat
        # « passé » que l'équipe lève en corrigeant le résultat). L'équipe garde
        # le 409 d'hier ; le Directeur reçoit le refus marqué, puis supprime.
        if message and passe_outre.est_directeur(self.request.user):
            passe_outre.franchir(
                {'detail': message}, request=self.request, objet=record,
                action='delete', effet=(
                    f'La fiche de recette du chantier {record.installation.reference} '
                    'et ses relevés I-V seront supprimés ; le statut du chantier ne change pas. '
                    + (f'Elle atteste la conformité ({record.get_resultat_display()}). '
                       if record.verrouillee and record.passe else '')
                    + (EFFET_PV_SIGNE if record.verrouillee else '')).strip(),
                geste=('Suppression de la fiche de recette IEC 62446-1 du chantier '
                       f'{record.installation.reference} ({record.get_resultat_display()})'))
            if record.verrouillee:  # le PV lit la fiche : figé avant qu'elle parte
                garder_le_pv_signe(record.installation, message, cle='detail')
            return None
        return message

    def destroy(self, request, *args, **kwargs):
        with transaction.atomic():  # la ligne du passe-outre vit avec la suppression
            return super().destroy(request, *args, **kwargs)

    def get_queryset(self):
        qs = super().get_queryset()
        installation = self.request.query_params.get('installation')
        if installation:
            qs = qs.filter(installation_id=installation)
        return qs

    def _check_installation_tenant(self, serializer):
        """Le chantier ciblé doit appartenir à la société du demandeur."""
        from rest_framework.exceptions import ValidationError
        inst = serializer.validated_data.get('installation')
        company = self.request.user.company
        if inst is not None and inst.company_id != getattr(company, 'id', None):
            raise ValidationError({'installation': 'Chantier inconnu.'})

    @staticmethod
    def _check_instrument_etalonnage(serializer):
        """XFSM12 — un instrument dont l'étalonnage FG80 est expiré est
        toujours signalé (`instrument_etalonnage_expire`), et REFUSÉ (400)
        AVANT toute écriture seulement si `INSTRUMENT_ETALONNAGE_BLOQUANT` est
        activé (défaut : avertissement non-bloquant). Vérifié sur un
        instrument NON PERSISTÉ pour ne jamais créer/modifier la fiche quand le
        mode strict refuse."""
        if not settings.INSTRUMENT_ETALONNAGE_BLOQUANT:
            return
        instrument_id = serializer.validated_data.get('instrument_id')
        if not instrument_id:
            return
        pk = (serializer.instance.pk
              if serializer.instance is not None else None)
        transient = CommissioningRecord(
            pk=pk, instrument_id=instrument_id,
            company=serializer.context['request'].user.company)  # ACHT44
        if transient.instrument_etalonnage_expire:
            raise ValidationError({
                'instrument_id': (
                    "L'étalonnage de cet instrument est expiré — "
                    "enregistrement bloqué (mode strict).")})

    def perform_create(self, serializer):
        self._check_installation_tenant(serializer)
        self._check_instrument_etalonnage(serializer)
        serializer.save(
            company=self.request.user.company,
            created_by=self.request.user)

    @transaction.atomic  # la ligne du passe-outre n'existe que si la fiche change
    def perform_update(self, serializer):
        if serializer.instance.verrouillee:  # ACSV19 — PV signé : fiche figée
            # api-fuzz #1377 — refus d'ÉTAT sur un corps conforme : 409 (ENF11).
            franchir_verrou(self.request, serializer.instance, MESSAGE_RECETTE_IEC_VERROUILLEE,
                            'Modification de la fiche de recette IEC 62446-1')
        self._check_installation_tenant(serializer)
        self._check_instrument_etalonnage(serializer)
        serializer.save(company=self.request.user.company)

    @oa.extend_schema(request=CommissioningIVReadingSerializer, responses={
        201: CommissioningIVReadingSerializer,
        409: OpenApiResponse(description=(
            "Écart de Pmax hors de la capacité de la colonne (± 9 999,99 %) : "
            "relevé refusé, rien n'est écrit."))})
    @action(detail=True, methods=['post'], url_path='ajouter-iv',
            permission_classes=[IsResponsableOrAdmin])
    @transaction.atomic  # la ligne du passe-outre n'existe que si le relevé s'écrit
    def ajouter_iv(self, request, pk=None):
        """CH3/FG275 — ajoute un relevé I-V par string à la fiche ; l'écart de
        Pmax (mesuré vs attendu) et le drapeau de défaut sont calculés côté
        serveur."""
        from ..services import compute_iv_ecart
        record = self.get_object()
        if record.verrouillee:  # ACSV19 — refus d'état : 409 (ENF11)
            franchir_verrou(request, record, MESSAGE_RECETTE_IEC_VERROUILLEE,
                            "Ajout d'un relevé I-V à la fiche de recette IEC 62446-1")
        serializer = CommissioningIVReadingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reading = CommissioningIVReading(
            record=record, company=record.company,
            **{k: v for k, v in serializer.validated_data.items()
               if k != 'record'})
        compute_iv_ecart(reading)
        # ENF48 — l'écart est CALCULÉ (mesuré vs attendu) : un attendu minuscule
        # le pousse au-delà de la colonne (« numeric field overflow », 500).
        # Refus nommé AVANT toute écriture, jamais un écart tronqué en silence.
        champ = CommissioningIVReading._meta.get_field('ecart_pmax_pct')
        borne = Decimal(10) ** (champ.max_digits - champ.decimal_places)
        if reading.ecart_pmax_pct is not None and abs(reading.ecart_pmax_pct) >= borne:
            raise ConflitEtat({'pmax_attendu_w': (
                "Écart de Pmax mesuré/attendu hors limites (± 9 999,99 %) : "
                "vérifiez la puissance attendue du string.")})
        reading.save()
        # CIQ625 — un relevé I-V en défaut est un essai faux : le résultat
        # de la fiche est recalculé (jamais laissé « conforme »).
        from ..services import recalculer_resultat_recette
        recalculer_resultat_recette(record)
        return Response(
            CommissioningIVReadingSerializer(reading).data,
            status=status.HTTP_201_CREATED)

    @oa.extend_schema(
        parameters=[oa.qfv('temperature_c'), oa.qfv('eclairement_w_m2')],
        responses={200: OpenApiResponse(description=(
            "ACAL667 — valeurs attendues par chaîne du calepinage retenu "
            "(contrat recette_valeurs_attendues.json)."))})
    @action(detail=True, methods=['get'], url_path='valeurs-attendues')
    def valeurs_attendues(self, request, pk=None):
        """ACAL667 — Voc / Isc / Pmax attendus par chaîne, lus sur le
        calepinage retenu du devis du chantier (jamais saisis) ; la fiche est
        bornée à la société du demandeur par ``get_object``."""
        from ..selectors_recette import valeurs_attendues_du_chantier
        record = self.get_object()
        temperature_c = oa.nombre_requete(request, 'temperature_c')
        eclairement_w_m2 = oa.nombre_requete(request, 'eclairement_w_m2')
        # La correction exige les DEUX conditions : un seul paramètre serait
        # ignoré en silence ; refus 400 qui nomme celui qui manque.
        if (temperature_c is None) != (eclairement_w_m2 is None):
            manquant = 'eclairement_w_m2' if eclairement_w_m2 is None else 'temperature_c'
            raise ValidationError({manquant: (
                "Paramètre manquant : la correction des valeurs attendues "
                "exige la température cellule ET l'éclairement ; renseignez "
                "les deux, ou aucun pour les valeurs STC.")})
        return Response(valeurs_attendues_du_chantier(
            record.installation, temperature_c=temperature_c,
            eclairement_w_m2=eclairement_w_m2))


MESSAGE_RECETTE_VERROUILLEE = (
    "Recette pompage verrouillée : le PV de réception du chantier est signé, "
    "la fiche ne peut plus être modifiée.")


@oa.listing(p0=oa.qi('installation'))
class RecettePompageViewSet(oa.JsonOnlyMixin, CompanyScopedModelViewSet):
    """AGR608 — fiches de recette POMPAGE (cadre IEC 62253:2011). Lecture
    tout rôle ; PATCH Responsable/Admin. La création passe par l'action
    ``chantiers/{id}/recette-pompage/`` (POST, chantier agricole seulement).
    Société TOUJOURS posée côté serveur (TenantMixin) ; queryset scopé.
    PATCH refusé (400 FR nommant ``verrouillee``) dès que le PV du chantier
    est signé : sinon le PV signé dirait autre chose que l'état servi.
    Réponse ``{installation, record}`` (contrat ``recette_pompage.json``)."""
    queryset = RecettePompage.objects.select_related(
        'installation', 'technicien').all()
    serializer_class = RecettePompageSerializer
    http_method_names = ['get', 'patch', 'head', 'options']
    # YAPIC2/YAPIC11 — tri et recherche explicites (jamais l'OrderingFilter
    # ouvert sur tous les champs).
    ordering_fields = ['date_essai', 'resultat', 'date_creation',
                       'date_modification']
    ordering = ['-date_creation']
    search_fields = ['installation__reference', 'instrument_id',
                     'observations']

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        installation = self.request.query_params.get('installation')
        if installation:
            qs = qs.filter(installation_id=installation)
        return qs

    def retrieve(self, request, *args, **kwargs):
        recette = self.get_object()
        return Response(recette_pompage_envelope(
            recette.installation, recette, {'request': request}))

    @transaction.atomic  # la ligne du passe-outre n'existe que si la fiche change
    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        recette = self.get_object()
        if recette.verrouillee:  # PV signé — refus d'état : 409 (ENF11, api-fuzz #1377)
            franchir_verrou(request, recette, MESSAGE_RECETTE_VERROUILLEE,
                            'Modification de la recette pompage')
        # AGR609 (a) — la promesse du devis est FIGÉE à la première écriture
        # (une V2 du devis ne réécrit jamais une recette).
        from ..services import figer_promesse_recette
        figer_promesse_recette(recette)
        serializer = self.get_serializer(
            recette, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        recette.refresh_from_db()
        return Response(recette_pompage_envelope(
            recette.installation, recette, {'request': request}))


# ── ACHT1528 — retirer une réserve saisie par erreur ────────────────────────
MESSAGE_RETRAIT_PV_SIGNE = ('Le PV de réception est signé : seul le Directeur '
                            'peut encore retirer une réserve.')
MESSAGE_MODIFICATION_PV_SIGNE = ('Le PV de réception est signé : seul le Directeur '
                                 'peut encore modifier une réserve.')
MESSAGE_RETRAIT_INDISPONIBLE = "Le retrait d'une réserve n'est pas encore disponible."


class RetirerReserveRequete(serializers.Serializer):
    """ACHT1528 — ``{motif}`` : le motif court, obligatoire."""
    motif = serializers.CharField(max_length=200)


class ReserveDuChantierMixin(oa.JsonOnlyMixin):
    """Le chantier (société et portée d'écriture) et SA réserve, verrouillée ;
    ailleurs ⇒ 404."""

    def _chantier(self, request, pk):
        from ..selectors import scoper_chantiers
        chantier = scoper_chantiers(
            Installation.objects.filter(company=request.user.company), request.user
        ).filter(pk=pk).first() if pk <= oa.ID_MAX else None
        if chantier is None:
            raise Http404
        return chantier

    def _reserve_verrouillee(self, chantier, rid):
        """À appeler dans une transaction. Verrou sur la seule réserve : le
        chantier et l'intervention sont des jointures facultatives, que
        PostgreSQL refuse de verrouiller."""
        reserve = Reserve.objects.select_for_update(of=('self',)).filter(
            Q(installation=chantier) | Q(intervention__installation=chantier),
            company=chantier.company, pk=rid).first() if rid <= oa.ID_MAX else None
        if reserve is None:
            raise Http404
        return reserve


class PhotoReserveRequete(serializers.Serializer):
    """ACHT1509 — ``{photo}`` : une pièce jointe déjà envoyée sur le chantier."""
    photo = oa.EntierStrict(min_value=1, max_value=oa.ID_MAX)


class PhotoReserveView(ReserveDuChantierMixin, APIView):
    """ACHT1509 — ``POST chantiers/<pk>/reserves/<rid>/photo/`` ``{photo}``
    (contrat ``contract_samples/chantier_reserve_photo.json``) : rattache à la
    réserve une photo déjà envoyée sur ce chantier (deux temps, comme
    ``checklist-photo``). Case de terrain : le Technicien la remplit."""
    permission_classes = [IsResponsableOrAdmin, DroitDeLaGrille('installation_gerer')]

    @oa.extend_schema(
        request=PhotoReserveRequete,
        responses={200: oa.OBJ, 400: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk, rid):
        from apps.records.models import Attachment
        from apps.records.serializers import resolve_target
        from .. import activity
        from ..selectors_recette import ligne_reserve
        from .intervention_liens import photo_a_joindre
        chantier = self._chantier(request, pk)
        photo_id = oa.corps_valide(PhotoReserveRequete, request)['photo']
        ct, _obj = resolve_target('installations.installation', chantier.id, chantier.company)
        with transaction.atomic():
            reserve = self._reserve_verrouillee(chantier, rid)
            if getattr(reserve, 'retiree_le', None):  # champ du lot srv-terrain
                raise ConflitEtat({'detail': 'Réserve retirée : elle ne reçoit plus de photo.'})
            nouvelle = photo_a_joindre(sans_pieces_retirees(Attachment.objects).filter(
                company=chantier.company, content_type=ct,
                object_id=chantier.id, mime__startswith='image/'), photo_id, request.user)
            if reserve.photo_id and reserve.photo_id != nouvelle.pk:  # D-CHL5-96
                exiger_retirable(reserve.photo, request=request, remplacee=True)
            reserve.photo = nouvelle
            reserve.save(update_fields=['photo', 'date_modification'])
            activity.log_note(chantier, request.user,
                              f'Photo jointe à la réserve : {reserve.description}')
        return Response(ligne_reserve(reserve, chantier.pk))


class RetirerReserveView(ReserveDuChantierMixin, APIView):
    """ACHT1528 (Reda, 24/12/2026) — ``POST chantiers/<pk>/reserves/<rid>/retirer/``
    ``{motif}`` (contrat ``contract_samples/chantier_reserve_retirer.json``).

    La réserve est MARQUÉE retirée (qui, quand, motif), jamais effacée. Le
    bureau avant la signature du PV ; après, le Directeur seul, par le
    passe-outre commun ; jamais le Technicien (D-CHL5-19). Société et portée
    d'écriture du chantier : ailleurs ⇒ 404."""
    permission_classes = [IsResponsableOrAdmin, DroitDeLaGrille('installation_gerer'),
                          FicheReserveeAuBureau]

    @oa.extend_schema(
        request=RetirerReserveRequete,
        responses={200: oa.OBJ, 400: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk, rid):
        from .. import activity
        from ..selectors_recette import ligne_reserve, pv_reception_signe, retrait_disponible
        chantier = self._chantier(request, pk)
        corps = oa.corps_valide(RetirerReserveRequete, request)
        motif = corps['motif'].strip()
        with transaction.atomic():
            reserve = self._reserve_verrouillee(chantier, rid)
            if not retrait_disponible():
                raise ConflitEtat({'detail': MESSAGE_RETRAIT_INDISPONIBLE})
            if reserve.retiree_le:
                raise ConflitEtat({'detail': (
                    f'Réserve déjà retirée le {timezone.localtime(reserve.retiree_le):%d/%m/%Y}.')})
            if pv_reception_signe(chantier):
                passe_outre.franchir(
                    {'verrouillee': MESSAGE_RETRAIT_PV_SIGNE}, request=request, objet=reserve,
                    effet=('Le PV de réception signé garde la réserve : la liste du chantier '
                           "dira autre chose que le PV tant qu'il n'est pas refait signer."),
                    geste=f"Retrait d'une réserve du chantier {chantier.reference} "
                          '(PV de réception signé)')
                garder_le_pv_signe(chantier, MESSAGE_RETRAIT_PV_SIGNE)
            reserve.retiree_le = timezone.now()
            reserve.retiree_par = request.user
            reserve.motif_retrait = motif
            reserve.save(update_fields=['retiree_le', 'retiree_par', 'motif_retrait',
                                        'date_modification'])
            activity.log_note(
                chantier, request.user,
                f'Réserve retirée (saisie par erreur) : {reserve.description} — motif : {motif}', cite='reserve')
        return Response(ligne_reserve(reserve, chantier.pk))


class ModifierReserveRequete(serializers.Serializer):
    """RC7-3 — ``{description, [bloquante], [date_echeance], [responsable]}`` :
    ce que la création accepte ; une clé absente ne change rien."""
    description = oa.ChaineStricte()
    bloquante = oa.BooleenStrict(required=False)
    date_echeance = oa.DateStricte(required=False, allow_null=True)
    responsable = oa.ChaineStricte(required=False, allow_blank=True, max_length=120)


def refuser_reserve_close(reserve, request, chantier):
    """RC7-3 — une réserve levée ou retirée, ou celle d'un chantier annulé, ne
    se modifie plus, par la fiche du chantier comme par l'intervention
    (``chantier`` : ``None`` si elle n'en a pas) : 409 en clair, que le
    Directeur seul franchit par le passe-outre commun."""
    annule = chantier is not None and chantier.annule
    if reserve.retiree_le:
        phrase = f'Réserve retirée le {timezone.localtime(reserve.retiree_le):%d/%m/%Y} : elle ne se modifie plus.'
    elif reserve.statut == Reserve.Statut.RESOLUE:
        phrase = ('Réserve levée' + (f' le {timezone.localtime(reserve.resolue_le):%d/%m/%Y}'
                                     if reserve.resolue_le else '') + ' : elle ne se modifie plus.')
    elif annule:
        phrase = 'Chantier annulé : une réserve ne se modifie plus.'
    else:
        return
    ou = f" du chantier {'annulé ' if annule else ''}{chantier.reference}" if chantier is not None else ''
    passe_outre.franchir(
        {'detail': phrase}, request=request, objet=reserve,
        effet="Le texte de la réserve change, son état reste le même.",
        geste=f"Modification d'une réserve{' close' if phrase.startswith('Réserve') else ''}{ou}")


def refuser_modification_pv_signe(reserve, request, chantier):
    """RC7-3 — PV de réception signé : une réserve ne se modifie plus (409), par
    la fiche du chantier comme par l'intervention ; le Directeur passe outre,
    une fois le PV signé figé. À appeler dans une transaction, avant d'écrire."""
    from ..selectors_recette import pv_reception_signe
    if not pv_reception_signe(chantier):
        return
    passe_outre.franchir(
        {'verrouillee': MESSAGE_MODIFICATION_PV_SIGNE}, request=request, objet=reserve,
        effet=("Le PV de réception signé garde l'ancien texte : la liste du chantier "
               "dira autre chose que le PV tant qu'il n'est pas refait signer."),
        geste=f"Modification d'une réserve du chantier {chantier.reference} "
              '(PV de réception signé)')
    garder_le_pv_signe(chantier, MESSAGE_MODIFICATION_PV_SIGNE)


class ModifierReserveView(ReserveDuChantierMixin, APIView):
    """RC7-3 — ``POST chantiers/<pk>/reserves/<rid>/modifier/`` ``{description,
    [bloquante], [date_echeance], [responsable]}`` (contrat
    ``contract_samples/chantier_reserve_modifier.json``) : corrige une réserve ouverte. Mêmes droits que sa
    création ; le texte suit la règle des montants (``core.texte_libre``)."""
    permission_classes = [IsResponsableOrAdmin, DroitDeLaGrille('installation_gerer')]

    @oa.extend_schema(
        request=ModifierReserveRequete,
        responses={200: oa.OBJ, 400: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk, rid):
        from .. import activity
        from ..auteurs_textes import citer_la_retouche
        from ..selectors_recette import ligne_reserve
        chantier = self._chantier(request, pk)
        corps = oa.corps_valide(ModifierReserveRequete, request)
        with transaction.atomic():
            reserve = self._reserve_verrouillee(chantier, rid)
            refuser_reserve_close(reserve, request, chantier)
            refuser_modification_pv_signe(reserve, request, chantier)
            avant, etait_bloquante = reserve.description, reserve.bloquante
            bloquante = corps.get('bloquante', etait_bloquante)
            if bloquante and not etait_bloquante and chantier.date_reception_definitive:
                # ACSV97 — la règle même de la création.
                passe_outre.franchir(
                    {'detail': f'Réception définitive prononcée le {chantier.date_reception_definitive:%d/%m/%Y} : '
                               'ouvrez un ticket SAV.'},
                    request=request, objet=reserve,
                    effet='La réserve devient bloquante alors que la réception définitive est prononcée.',
                    geste=f'Réserve rendue bloquante sur le chantier {chantier.reference}')
            reserve.description = texte_libre.garder(
                reserve, 'description', corps['description'].strip(), request.user, request)
            reserve.bloquante = bloquante
            faits, reecrite = [], reserve.description != avant
            if reecrite:
                faits.append(f'« {avant} » → « {reserve.description} »')
            if bloquante != etait_bloquante:
                faits.append('devient bloquante' if bloquante else "n'est plus bloquante")
            echeance, responsable = reserve.date_echeance, reserve.responsable
            reserve.date_echeance = corps.get('date_echeance', echeance)
            reserve.responsable = corps.get('responsable', responsable).strip()
            if reserve.date_echeance != echeance:
                faits.append('à lever avant le : ' + ' → '.join(
                    f'{j:%d/%m/%Y}' if j else 'sans date' for j in (echeance, reserve.date_echeance)))
            if reserve.responsable != responsable:
                faits.append(f"responsable : {responsable or 'personne'} → {reserve.responsable or 'personne'}")
            if faits:
                reserve.save(update_fields=['description', 'bloquante', 'date_echeance', 'responsable',
                                            'date_modification'])
                activity.log_note(
                    chantier, request.user,
                    f"Réserve modifiée : {'' if reecrite else avant + ' '}{', '.join(faits)}",
                    cite=citer_la_retouche(reserve, 'description', request.user) if reecrite else 'reserve')
        return Response(ligne_reserve(reserve, chantier.pk))


class RemiseClientRequete(serializers.Serializer):
    """Lot 4 — ``{piece, remis}`` : la ligne cochée, et son nouvel état."""
    piece = serializers.CharField(max_length=60)
    remis = oa.BooleenStrict()


class RemiseClientView(ReserveDuChantierMixin, APIView):
    """Lot 4 — ``POST chantiers/<pk>/remise-client/`` ``{piece, remis}``
    (contrat ``contract_samples/chantier_remise_client.json``) : coche ou
    décoche une pièce remise au client. Case de terrain, mêmes droits que
    joindre une photo à une réserve ; une ligne au journal par geste."""
    permission_classes = [IsResponsableOrAdmin, DroitDeLaGrille('installation_gerer')]

    @oa.extend_schema(
        request=RemiseClientRequete,
        responses={200: oa.OBJ, 400: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk):
        from .. import remise_client
        chantier = self._chantier(request, pk)
        corps = oa.corps_valide(RemiseClientRequete, request)
        with transaction.atomic():
            # Deux tablettes, un geste : le second attend et ne réécrit rien.
            chantier = Installation.objects.select_for_update(of=('self',)).get(
                pk=chantier.pk, company=request.user.company)
            ligne = remise_client.pieces_a_remettre(chantier).get(corps['piece'])
            if ligne is None:
                raise NotFound('Pièce inconnue pour ce chantier.')
            libelle, au_dossier = ligne
            if corps['remis'] and not au_dossier:
                raise ConflitEtat({'detail': (
                    f"« {libelle} » n'est pas encore au dossier du chantier : "
                    "ajoutez-la avant de la noter remise.")})
            if chantier.annule:
                passe_outre.franchir(
                    {'detail': 'Chantier annulé : la remise au client ne se note plus.'},
                    request=request, objet=chantier,
                    effet='La remise est notée sur un chantier annulé.',
                    geste=f'Remise au client notée sur le chantier annulé {chantier.reference}')
            if remise_client.fige_par_le_pv(chantier, corps['piece'], corps['remis']):
                passe_outre.franchir(
                    {'detail': f"Le PV de réception est signé : « {libelle} » reste notée remise au client."},
                    request=request, objet=chantier,
                    effet="La pièce ne sera plus notée remise, alors que le client a signé le PV de réception.",
                    geste=f'« {libelle} » décochée après la signature du PV du chantier {chantier.reference}')
            remise_client.noter(chantier, corps['piece'], libelle, corps['remis'], request.user)
        return Response(remise_client.bloc_remise(chantier, True))


class CreerAccesClientView(ReserveDuChantierMixin, APIView):
    """D-CHL5-46 — ``POST chantiers/<pk>/acces-client/`` (sans corps ; contrat
    ``contract_samples/chantier_acces_client.json``) : ouvre au client du
    chantier son accès à l'espace client, par le service du portail. Réservé à
    l'administrateur, la garde de ``comptes-portail/<id>/provisionner-acces/``. Un accès
    RETIRÉ ne se rouvre pas ici : c'est une décision, prise à l'écran des comptes."""
    permission_classes = [IsAdminRole]

    @oa.extend_schema(
        request=None,
        responses={200: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk):
        from apps.portail import services as portail

        from ..remise_client import acces_du_client
        chantier = self._chantier(request, pk)
        lu = acces_du_client(chantier, request.user)
        if lu is None:
            raise NotFound("Ce chantier n'a pas de client.")
        if lu['etat'] == 'retire':
            raise ConflitEtat({'detail': (
                "L'accès de ce client a été retiré : il se rouvre "
                "dans « Portail client », « Comptes d'accès ».")})
        try:
            user, cree, envoye = portail.provisionner_compte_portail_client(
                chantier.company, chantier.client_id, avec_envoi=True)
        except portail.ProvisionnementSansEmail as exc:
            raise ConflitEtat({'detail': str(exc)}) from exc
        if user is None:
            raise NotFound('Client inconnu pour cette société.')
        return Response({
            'cree': cree, 'email_envoye': envoye,
            'detail': portail.phrase_du_provisionnement(cree, envoye),
            'acces_client': acces_du_client(chantier, request.user)})
