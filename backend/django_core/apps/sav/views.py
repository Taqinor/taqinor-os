import logging
import re
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction, IntegrityError
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_view, inline_serializer,
)
from rest_framework import filters, serializers as drf_serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import (
    APIException, NotFound, PermissionDenied, ValidationError,
)
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminRole, IsAnyRole, IsResponsableOrAdmin, LectureDuModule,
)
from apps.roles.permissions import DroitDeLaGrille, droits_de_la_grille  # ASEC50
from apps.parametres.views_common import SettingsAuditedMixin  # ASOC82
from core.champs_stricts import (
    MOTIF_NON_BLANC_SANS_NUL, MOTIF_SANS_NUL, BooleenStrict, ChaineStricte,
    DateStricte, DecimalBornee, EntierStrict, entier_ou_400,
)
from core.conflit_etat import ConflitEtat
from core.idempotency import IdempotentCreateMixin  # ACNC26
from core.numbering import est_reference_provisoire
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
from core.parametres_requete import choix_ou_400
from core.parseurs import PARSEURS_JSON, JsonSeulementMixin
from core.permissions import declared_action_permissions
from core.texte_libre import EcritureSansMentionMixin, RechercheSansMontant, pour_document, sans_montant
from core.viewsets import CompanyScopedModelViewSet
from apps.ventes.utils.references import create_with_reference

from apps.records.champs_stricts import RegexStricte

from . import activity, services as sav_services, suppression_ticket, textes_reserves
from .champs_corps import (
    CORPS_PIECE_RETIREE, QuantitePositive, TexteSansSubstitut, erreurs_nombres_lignes,
    refus_stock_en_conflit,
)
from .validations_releve import date_du_corps, datetime_du_corps, exiger_objet
from .models import (
    Equipement, Ticket, TicketActivity, PieceConsommee,
    SavSlaSettings, MaintenanceChecklistTemplate, TicketChecklistItem,
    WarrantyClaim, KbArticle, AlarmeOnduleur,
    CauseDefaillance, RemedeDefaillance, EquipementDowntime,
    ReponseType, CompatibilitePiece, PieceRetiree,
    CategorieTicket, EquipeMaintenance, CategorieEquipement,
    TicketActiviteAFaire, TicketFollower,
    WorksheetMaintenanceModele, TicketWorksheet, Probleme, ProblemeIncident,
)
from .dateutils import add_months
from .selectors_assistant import LIEN_TICKET
from .query_params import (
    CORPS_ACTIONS_GROUPEES_VALEUR_REQUISE, CORPS_TICKET_CLIENT_OU_EQUIPEMENT,
    DATE_OU_VIDE, ENTIER_ID, ID_MAX, LIMITE_MAX, ORDRES_PROBLEME, ORDRES_PROBLEME_SCHEMA, ou_vide,
    actifs_en_liste, archives_incluses, choix_param, date_param, entier_param,
)
from .pdf import fiche_synthese_ticket_pdf, rapport_intervention_pdf
from .serializers import (
    DowntimeEntreeSerializer, EquipementSerializer, TicketSerializer, TicketActivitySerializer,
    PieceConsommeeSerializer, PieceRetireeSerializer, PretEquipementSerializer,
    EXPIRING_SOON_DAYS,
    SavSlaSettingsSerializer,
    MaintenanceChecklistTemplateSerializer, TicketChecklistItemSerializer,
    WarrantyClaimSerializer,
    KbArticleSerializer,
    AlarmeOnduleurSerializer,
    CauseDefaillanceSerializer, RemedeDefaillanceSerializer,
    EquipementDowntimeSerializer,
    ReleveCompteurEquipementSerializer,
    ReponseTypeSerializer,
    CompatibilitePieceSerializer,
    CategorieTicketSerializer,
    EquipeMaintenanceSerializer,
    CategorieEquipementSerializer,
    TicketActiviteAFaireSerializer, ProblemeSerializer, equipement_neuf_resume,
    WorksheetMaintenanceModeleSerializer, TicketWorksheetSerializer,
)


def _qr_data_uri(target):
    """NTMOB23 — encode ``target`` en QR PNG (data-URI), ou ``None``.

    Même patron que le QR de signalement QHSE (``apps.qhse.services``) : la lib
    ``qrcode`` est DÉJÀ épinglée pour la cérémonie de signature devis — aucune
    nouvelle dépendance. Absente ou en échec → ``None``, jamais une exception :
    le partage dégrade sur le lien en clair."""
    try:
        import base64
        import io as _io

        import qrcode
    except ImportError:  # pragma: no cover - défensif
        return None
    try:
        qr = qrcode.QRCode(
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=8, border=2)
        qr.add_data(target)
        qr.make(fit=True)
        buf = _io.BytesIO()
        qr.make_image().save(buf, 'PNG')
        return 'data:image/png;base64,' + base64.b64encode(
            buf.getvalue()).decode()
    except Exception:  # pragma: no cover - défensif
        logging.getLogger(__name__).warning("sav._qr_data_uri : exception ignorée", exc_info=True)
        return None


READ_ACTIONS = ['list', 'retrieve']

# ENF9 — petits schémas inline partagés par les @extend_schema des actions.
_CharF = drf_serializers.CharField


def _sch(name, fields, extra=False, null=False, many=False):
    """Sérialiseur inline pour la documentation OpenAPI (``extra`` : objet
    à propriétés libres, ``fields`` ne liste alors que le minimum)."""
    return inline_serializer(name, fields, many=many, allow_null=null)


def _valider_corps(schema, data):
    """Valide ``data`` par le sérialiseur inline déclaré au schéma (400 nommant
    le champ fautif) et renvoie les données validées."""
    serializer = type(schema)(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


_SCHEMA_REBUT = _sch('SavMettreAuRebutRequete', {'motif': ChaineStricte()})
# CI #997 api-fuzz : corps lus PAR leur déclaration (un tableau/objet en corps
# levait un 500 sur ``.get``).
_SCHEMA_CHECKLIST_INIT = _sch('SavChecklistInitRequete', {
    'template_id': drf_serializers.IntegerField(min_value=1, max_value=ID_MAX)})
# api-fuzz-full : corps lus PAR leur déclaration (``[]`` en corps, ``numero_serie``
# numérique, ``date_sortie: ""`` : 500 ou refus d'un corps conforme).
_SCHEMA_PLANIFIER_INTERVENTION = _sch('SavPlanifierInterventionRequete', {
    'type_intervention': ChaineStricte(required=False, max_length=20)})
_SCHEMA_PRET_EQUIPEMENT = _sch('SavPretEquipementRequete', {
    # Entier non strict : le sélecteur de l'écran envoie l'identifiant en texte.
    'produit': drf_serializers.IntegerField(min_value=1, max_value=ID_MAX),
    'date_sortie': DateStricte(required=False),
    'date_retour_prevue': DateStricte(required=False),
    'numero_serie': ChaineStricte(required=False, allow_blank=True)})
_SCHEMA_LOG_APPEL = _sch('SavLogAppelRequete', {
    'issue': RegexStricte(
        r'^(joint|non_joint|rappel|refuse|interesse)?$',
        required=False, allow_blank=True),
    'duree_minutes': EntierStrict(
        required=False, allow_null=True, min_value=0, max_value=ID_MAX),
    'notes': TexteSansSubstitut(required=False, allow_blank=True)})
_SCHEMA_PIECE_CONSOMMEE = _sch('SavPieceConsommeeRequete', {
    'produit': drf_serializers.IntegerField(min_value=1, max_value=ID_MAX),
    'quantite': QuantitePositive(required=False),
    'decrement': drf_serializers.BooleanField(required=False)})
_SCHEMA_PIECE_RETIREE = _sch('SavPieceRetireeRequete', {
    'produit': drf_serializers.IntegerField(min_value=1, max_value=ID_MAX),
    'quantite': QuantitePositive(required=False),
    'numero_serie': TexteSansSubstitut(required=False, allow_blank=True),
    'destination': drf_serializers.ChoiceField(
        choices=PieceRetiree.Destination.values, required=False),
    'operation': drf_serializers.ChoiceField(
        choices=PieceRetiree.Operation.values, required=False),
    'serie_neuve': TexteSansSubstitut(required=False, allow_blank=True),
    'produit_neuf': drf_serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=ID_MAX)})
_SCHEMA_ANNULER = _sch('SavAnnulerRequete', {
    'motif': TexteSansSubstitut(
        required=False, allow_blank=True, allow_null=True)})
#: ASAV109 — champs réécrits par ``Ticket.reprendre_apres_attente``.
_CHAMPS_PAUSE = ('en_attente_client', 'attente_depuis', 'jours_pause')
_SCHEMA_NOTER = _sch('SavNoterRequete', {
    'body': TexteSansSubstitut(required=False, allow_blank=True),
    'reponse_type_id': EntierStrict(
        required=False, min_value=1, max_value=ID_MAX),
    'visible_client': BooleenStrict(required=False)})
#: ``noter`` exige un texte non blanc OU une réponse type (sinon 400 « Note vide »).
_CORPS_NOTER = {EXTENSION_CORPS_RESSERRE: {'anyOf': [
    {'required': ['body'],
     'properties': {'body': {'pattern': MOTIF_NON_BLANC_SANS_NUL}}},
    {'required': ['reponse_type_id']}]}}
_SCHEMA_FUSIONNER = _sch('SavFusionnerRequete', {
    'doublon_id': drf_serializers.IntegerField(min_value=1, max_value=ID_MAX)})


# `description`/`cause_racine` peuvent être vides : l'écran « problème depuis
# regroupement » envoie `cause_racine: ''` tant que l'utilisateur n'a rien saisi.
_SCHEMA_PROBLEME_REGROUPEMENT = inline_serializer(
    'SavProblemeDepuisRegroupementRequest', {
        'titre': ChaineStricte(),
        'description': ChaineStricte(required=False, allow_blank=True),
        'cause_racine': ChaineStricte(required=False, allow_blank=True),
        'ticket_ids': drf_serializers.ListField(
            child=drf_serializers.IntegerField(min_value=1, max_value=ID_MAX),
            min_length=1),
    })


class SavFacturerRequete(drf_serializers.Serializer):
    """Corps de ``facturer`` / ``generer-facture`` (ENF11 : validé, jamais
    coercé — ``override`` est un vrai booléen JSON ou absent)."""
    override = BooleenStrict(required=False)


class SavPremierReponseRequete(drf_serializers.Serializer):
    """Corps de ``premier-reponse`` : ``at`` ISO 8601 ou absent."""
    at = drf_serializers.DateTimeField(required=False)


# ENF11 (api-fuzz) — corps des actions ticket VALIDÉS par le sérialiseur
# déclaré au schéma (un tableau/objet à la place d'un texte levait
# ``.strip()``/``fromisoformat`` → 500 ; un objet pour ``equipe_id`` ou
# ``destinataire`` était accepté puis ignoré).
class SavResoudreRequete(drf_serializers.Serializer):
    canal_resolution = drf_serializers.ChoiceField(
        choices=Ticket.CanalResolution.choices, required=False,
        allow_null=True, allow_blank=True)


class SavCloturerRequete(drf_serializers.Serializer):
    """Corps de ``cloturer`` (ACSV60) : forcage responsable motive."""
    sans_facture = BooleenStrict(required=False)
    motif = ChaineStricte(required=False, allow_blank=True)


class SavReplanifierRequete(drf_serializers.Serializer):
    date_tournee = drf_serializers.DateField()


class SavReaffecterEquipeRequete(drf_serializers.Serializer):
    equipe = drf_serializers.IntegerField(required=False, allow_null=True)
    equipe_id = drf_serializers.IntegerField(required=False, allow_null=True)


class SavRepondreEmailRequete(drf_serializers.Serializer):
    corps = ChaineStricte()
    sujet = ChaineStricte(required=False, allow_blank=True, allow_null=True)
    destinataire = ChaineStricte(
        required=False, allow_blank=True, allow_null=True)


class SavChecklistMajRequete(drf_serializers.Serializer):
    cle = ChaineStricte()
    coche = BooleenStrict(required=False)
    note = ChaineStricte(required=False, allow_blank=True, allow_null=True)


_CreerLeadReponse = _sch('SavCreerLeadReponse', {
    'lead_id': drf_serializers.IntegerField(),
    'created': drf_serializers.BooleanField(),
})

_MOTIF_STATUT = '^(' + '|'.join(c for c, _ in Ticket.Statut.choices) + ')$'
_MOTIF_PRIORITE = '^(' + '|'.join(c for c, _ in Ticket.Priorite.choices) + ')$'

# Corps de ``actions-groupees`` : déclaré ET appliqué (CI #997 api-fuzz, 2e passe :
# ``technicien: {}`` était lu faux, donc « désassigner », au lieu d'être refusé).
_SCHEMA_ACTIONS_GROUPEES = _sch('SavActionsGroupeesRequete', {
    'ids': drf_serializers.ListField(child=drf_serializers.IntegerField(
        min_value=1, max_value=ID_MAX), min_length=1),
    'operation': drf_serializers.RegexField(
        r'^(technicien|priorite|statut|annuler)$'),
    'statut': drf_serializers.RegexField(_MOTIF_STATUT, required=False),
    'technicien': drf_serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=ID_MAX),
    'priorite': drf_serializers.RegexField(_MOTIF_PRIORITE, required=False),
    'motif': ChaineStricte(required=False, allow_blank=True),
})

_RegistreGaranties = _sch('SavRegistreGaranties', {
    'today': drf_serializers.DateField(),
    'expiring_soon_days': drf_serializers.IntegerField(),
    'parcs': _sch('SavRegistreParc', {
        'installation': drf_serializers.IntegerField(allow_null=True),
        'installation_nom': _CharF(allow_blank=True),
        'client_nom': _CharF(allow_blank=True),
        'prochaine_echeance': drf_serializers.DateField(allow_null=True),
        'items': drf_serializers.ListField(child=drf_serializers.DictField()),
        'alertes': drf_serializers.DictField(
            child=drf_serializers.IntegerField()),
    }, many=True),
    'totaux': drf_serializers.DictField(child=drf_serializers.IntegerField()),
})

WRITE_ACTIONS = ['create', 'update', 'partial_update']

#: ``?garantie=`` du parc : l'énumération PUBLIÉE est celle que la vue applique
#: (CI #997, api-fuzz : ``?garantie=AAA`` rendait la liste non filtrée en 200).
_GARANTIES = (
    'non_renseignee', 'hors_garantie', 'expire_bientot', 'sous_garantie',
    'legale_uniquement')


@extend_schema_view(list=extend_schema(
    parameters=[
        # CI #956 (fuzz) — identifiants lus par ``entier_param`` (1..ID_MAX) :
        # le schéma publie ces bornes, ``?produit=0`` n'est plus « conforme ».
        OpenApiParameter('produit', ENTIER_ID, required=False),
        OpenApiParameter('marque', OpenApiTypes.STR, required=False),
        OpenApiParameter('installation', ENTIER_ID, required=False),
        OpenApiParameter('client', ENTIER_ID, required=False),
        OpenApiParameter(
            'statut', OpenApiTypes.STR, required=False,
            enum=[*Equipement.Statut.values, '']),
        OpenApiParameter(
            'garantie', OpenApiTypes.STR, required=False, enum=list(_GARANTIES)),
        OpenApiParameter('categorie', ENTIER_ID, required=False),
        OpenApiParameter('rebut', OpenApiTypes.STR, required=False, enum=['only', 'tous']),
    ]))
class EquipementViewSet(EcritureSansMentionMixin, JsonSeulementMixin,
                        CompanyScopedModelViewSet):
    """Parc d'équipements (n° de série + horloges de garantie). Tout est scopé
    à la société ; les dates de fin de garantie sont CALCULÉES côté serveur."""
    queryset = Equipement.objects.select_related(
        'produit', 'installation', 'installation__client', 'client_vente',
        'categorie', 'created_by', 'remplace_par_ticket',
    ).all()
    serializer_class = EquipementSerializer
    filter_backends = [RechercheSansMontant, filters.OrderingFilter]
    search_fields = ['numero_serie', 'produit__nom', 'produit__marque']
    ordering_fields = [
        'date_fin_garantie', 'date_pose', 'date_creation', 'numero_serie',
    ]
    ordering = ['-date_creation']

    def get_queryset(self):
        qs = super().get_queryset()
        # APRF30 — compteurs de tickets annotés (une seule requête pour la
        # page) ; le serializer les lit et retombe sur ``.count()`` hors liste.
        if self.action == 'list':
            depuis = timezone.localdate() - timedelta(days=365)
            qs = qs.annotate(
                nb_tickets_ouverts_annote=Count(
                    'tickets', distinct=True,
                    filter=Q(tickets__statut__in=Ticket.OPEN_STATUTS,
                             tickets__annule=False)),
                nb_tickets_12m_annote=Count(
                    'tickets', distinct=True,
                    filter=Q(tickets__type=Ticket.Type.CORRECTIF,
                             tickets__date_creation__date__gte=depuis)),
            )
        # Portée de visibilité (Feature F) — équipements créés par soi / l'équipe,
        # OU parc d'un chantier visible (ACSV58, D-ACSV-2).
        from authentication.scoping import visible_user_ids
        ids = visible_user_ids(self.request.user)
        if ids is not None:
            from apps.installations.selectors import chantiers_visibles
            qs = qs.filter(Q(created_by__in=ids) | Q(installation__in=chantiers_visibles(self.request.user)))
        params = self.request.query_params
        # ENF11 — filtres d'identifiants validés (400, jamais 500).
        produit = entier_param(self.request, 'produit')
        marque = params.get('marque')
        installation = entier_param(self.request, 'installation')
        client = entier_param(self.request, 'client')
        # api-fuzz-full : ``statut`` hors énumération (NUL compris) = 500.
        statut = choix_param(
            self.request, 'statut', tuple(Equipement.Statut.values))
        garantie = choix_ou_400(self.request, 'garantie', _GARANTIES)
        categorie = entier_param(self.request, 'categorie')
        if produit:
            qs = qs.filter(produit_id=produit)
        if marque:
            qs = qs.filter(produit__marque__icontains=marque)
        if installation:
            qs = qs.filter(installation_id=installation)
        if categorie:
            qs = qs.filter(categorie_id=categorie)
        # ZMFG12 — parc actif par défaut : exclut les équipements au rebut.
        # ?rebut=tous pour tout voir ; ?rebut=only pour ne voir que le rebut.
        rebut = choix_ou_400(self.request, 'rebut', ('only', 'tous'))
        if self.action == 'list':
            if rebut == 'only':
                qs = qs.filter(mis_au_rebut=True)
            elif rebut != 'tous':
                qs = qs.filter(mis_au_rebut=False)
        if client:
            # XPOS9 — un équipement vendu au comptoir (sans chantier) est
            # rattaché via `client_vente` plutôt que `installation__client`.
            qs = qs.filter(
                Q(installation__client_id=client)
                | Q(client_vente_id=client))
        if statut:
            qs = qs.filter(statut=statut)
        if garantie:
            today = timezone.localdate()
            soon = today + timedelta(days=EXPIRING_SOON_DAYS)
            if garantie == 'non_renseignee':
                qs = qs.filter(date_fin_garantie__isnull=True)
            elif garantie == 'hors_garantie':
                qs = qs.filter(date_fin_garantie__lt=today)
            elif garantie == 'expire_bientot':
                qs = qs.filter(
                    date_fin_garantie__gte=today, date_fin_garantie__lte=soon)
            elif garantie == 'sous_garantie':
                qs = qs.filter(date_fin_garantie__gt=soon)
            elif garantie == 'legale_uniquement':
                # XSAV13 — SEULE la garantie légale (loi 31-08, 12 mois à
                # compter de la pose) couvre encore l'équipement : commerciale
                # absente/expirée, mais date_pose < 12 mois (donc légale
                # toujours active). Seuil calculé via le même helper de date
                # (add_months, -12) que les autres horloges de garantie.
                seuil_legal = add_months(today, -Equipement.GARANTIE_LEGALE_MOIS)
                qs = qs.filter(
                    date_pose__isnull=False, date_pose__gt=seuil_legal,
                ).filter(
                    Q(date_fin_garantie__isnull=True)
                    | Q(date_fin_garantie__lt=today))
        return qs

    def get_permissions(self):
        if self.action == 'fiabilite':
            # XSAV15 — MTBF/MTTR restent visibles à tout rôle authentifié de
            # la société ; le coût cumulé (sensible) est gated en interne sur
            # `prix_achat_voir` (voir plus bas), jamais au niveau de l'action.
            return [IsAnyRole()]
        if self.action in READ_ACTIONS + [
                # NTMOB23 — QR de partage : une LECTURE (le jeton public
                # existait déjà pour les étiquettes imprimées).
                'partage_qr',
                'etiquettes', 'registre_garanties',
                'estimations_maintenance', 'disponibilite']:
            return [HasPermissionOrLegacy('equipement_voir')()]
        elif self.action in WRITE_ACTIONS + [
                # ZMFG12 — mise au rebut / réactivation, réservé responsable/
                # admin (spec : action motivée, pas une simple écriture de
                # champ).
                'mettre_au_rebut', 'reactiver_rebut']:
            if self.action in ('mettre_au_rebut', 'reactiver_rebut'):  # ADRG39 : + equipement_gerer
                return [IsResponsableOrAdmin(), HasPermissionOrLegacy('equipement_gerer')()]
            return [HasPermissionOrLegacy('equipement_gerer')()]
        elif self.action == 'destroy':
            return [IsAdminRole()]
        return [IsAdminRole()]

    def _check_tenant(self, serializer):
        company = self.request.user.company
        installation = serializer.validated_data.get('installation')
        produit = serializer.validated_data.get('produit')
        ticket = serializer.validated_data.get('remplace_par_ticket')
        categorie = serializer.validated_data.get('categorie')
        if installation is not None and installation.company_id != company.id:
            raise ValidationError({'installation': 'Chantier inconnu.'})
        if produit is not None and produit.company_id not in (company.id, None):
            raise ValidationError({'produit': 'Produit inconnu.'})
        if ticket is not None and ticket.company_id != company.id:
            raise ValidationError({'remplace_par_ticket': 'Ticket inconnu.'})
        if categorie is not None and categorie.company_id != company.id:
            raise ValidationError({'categorie': 'Catégorie inconnue.'})

    def perform_create(self, serializer):
        self._check_tenant(serializer)
        company = self.request.user.company
        vd, rempli = serializer.validated_data, False
        try:
            if vd.get('installation') is None:
                serializer.save(company=company, created_by=self.request.user)
            else:  # ACSV59 — écrivain unique du parc d'un chantier (ACHT46)
                from apps.installations.selectors import quantites_nomenclature_chantier
                chantier, produit = vd['installation'], vd.get('produit')
                statut, serializer.instance = sav_services.assurer_equipement_chantier(
                    company=company, installation=chantier, produit=produit, numero_serie=vd.get('numero_serie'),
                    quantite_ligne=quantites_nomenclature_chantier(chantier).get(getattr(produit, 'pk', None), 1),
                    date_pose=chantier.date_reception or vd.get('date_pose'), created_by=self.request.user)
                if statut == 'doublon':
                    raise IntegrityError
                rempli = statut == 'rempli'
        except IntegrityError:
            # L636 — filet de course si la contrainte d'unicité DB se déclenche
            # entre la validation serializer et l'écriture.
            raise ValidationError(
                {'numero_serie':
                 'Ce numéro de série existe déjà dans votre société.'})
        # Calcul des horloges de garantie après la pose des FK.
        inst = serializer.instance
        if not rempli:  # placeholder rempli : horloges figées (ASAV7)
            inst.recompute_garanties()
        # FG85 — jeton QR EQUIP:<id> posé à la création.
        inst.equipement_token = f'EQUIP:{inst.pk}'
        inst.save(update_fields=[
            'date_fin_garantie', 'date_fin_garantie_production',
            'equipement_token'])

    def perform_update(self, serializer):
        self._check_tenant(serializer)
        # ASAV7 — horloges figées : on ne recalcule la garantie que si la
        # pose ou le produit CHANGENT réellement, et jamais au rebut (sinon
        # éditer une note réalignait la fin sur la durée COURANTE du
        # catalogue et deux jumeaux divergeaient).
        avant = serializer.instance
        pose_avant, produit_avant = avant.date_pose, avant.produit_id
        donnees = serializer.validated_data
        if 'installation' in donnees and (
                getattr(donnees['installation'], 'pk', None)
                != avant.installation_id):
            # ACSV68 — déplacer un équipement de chantier : refus tant qu'un
            # ticket ouvert le vise, sinon pose recalée sur la réception du
            # nouveau chantier (sauf date_pose saisie dans le même PATCH).
            if avant.tickets.filter(statut__in=Ticket.OPEN_STATUTS,
                                    annule=False).exists():
                raise ConflitEtat({'installation': [
                    'Un ticket ouvert vise cet équipement : clôturez-le '
                    'avant de le déplacer.']})
            reception = getattr(donnees['installation'], 'date_reception', None)
            if reception and 'date_pose' not in donnees:
                donnees['date_pose'] = reception
        try:
            super().perform_update(serializer)
        except IntegrityError:
            raise ValidationError(
                {'numero_serie':
                 'Ce numéro de série existe déjà dans votre société.'})
        inst = serializer.instance
        update_fields = []
        if not inst.mis_au_rebut and (
                inst.date_pose != pose_avant
                or inst.produit_id != produit_avant):
            inst.recompute_garanties()
            update_fields = [
                'date_fin_garantie', 'date_fin_garantie_production']
        # FG85 — assure que le jeton est toujours présent (migration d'équipements existants).
        token = f'EQUIP:{inst.pk}'
        if inst.equipement_token != token:
            inst.equipement_token = token
            update_fields.append('equipement_token')
        if update_fields:
            inst.save(update_fields=update_fields)

    def perform_destroy(self, instance):
        """ACSV70 — un équipement référencé (ticket, pièce retirée, arrêt,
        relevé, RMA) ne se supprime pas : 409, le rebut reste le chemin."""
        refs = [(n, un, plusieurs) for n, un, plusieurs in (
            (instance.tickets.count(), 'ticket', 'tickets'),
            (instance.retraits_pieces.count(), 'pièce retirée', 'pièces retirées'),
            (instance.downtimes.count(), 'arrêt', 'arrêts'),
            (instance.releves_compteur.count(), 'relevé', 'relevés'),
            (instance.warranty_claims.count(), 'RMA', 'RMA')) if n]
        if refs:
            raise ConflitEtat(
                'Équipement référencé ('
                + ', '.join(f'{n} {un if n == 1 else plusieurs}' for n, un, plusieurs in refs)
                + ') : mettez-le au rebut.')
        super().perform_destroy(instance)

    @extend_schema(
        request=_SCHEMA_REBUT, responses=EquipementSerializer)
    @action(detail=True, methods=['post'], url_path='mettre-au-rebut',
            permission_classes=[IsResponsableOrAdmin])
    def mettre_au_rebut(self, request, pk=None):
        """ZMFG12 — Mise au rebut motivée (motif obligatoire, réservé
        responsable/admin). Fige les horloges de garantie (aucun recalcul
        futur) et exclut l'équipement du parc actif ET des générations de
        visites préventives (XSAV17 — voir `enregistrer_releve_compteur`)."""
        equipement = self.get_object()
        # ENF11 : `motif` est une chaîne non vide (un tableau levait `.strip()` → 500).
        motif = _valider_corps(
            _SCHEMA_REBUT, request.data)['motif'].strip()
        if not motif:
            return Response(
                {'motif': 'Le motif de mise au rebut est obligatoire.'},
                status=status.HTTP_400_BAD_REQUEST)
        if not equipement.mis_au_rebut:
            equipement.mis_au_rebut = True
            equipement.date_rebut = timezone.localdate()
            equipement.motif_rebut = motif
            equipement.save(update_fields=[
                'mis_au_rebut', 'date_rebut', 'motif_rebut'])
        return Response(
            EquipementSerializer(
                equipement, context={'request': request}).data)

    @extend_schema(request=None, responses=EquipementSerializer)
    @action(detail=True, methods=['post'], url_path='reactiver-rebut',
            permission_classes=[IsResponsableOrAdmin])
    def reactiver_rebut(self, request, pk=None):
        """ZMFG12 — Réactivation d'un équipement au rebut (retour au parc
        actif et aux générations de visites préventives)."""
        equipement = self.get_object()
        if equipement.mis_au_rebut:
            equipement.mis_au_rebut = False
            equipement.date_rebut = None
            equipement.motif_rebut = ''
            equipement.save(update_fields=[
                'mis_au_rebut', 'date_rebut', 'motif_rebut'])
        return Response(
            EquipementSerializer(
                equipement, context={'request': request}).data)

    @extend_schema(responses=_sch('SavPartageQrReponse', {
        'url': _CharF(), 'qr': _CharF(allow_null=True)}))
    @action(detail=True, methods=['get'], url_path='partage-qr',
            permission_classes=[HasPermissionOrLegacy('equipement_voir')])
    def partage_qr(self, request, pk=None):
        """NTMOB23 — QR de partage rapide d'une fiche équipement.

        Renvoie le lien de partage TOKENISÉ DÉJÀ EXISTANT (``/e/<public_token>``,
        XSAV19 — le même que les étiquettes imprimées, jamais un second canal)
        plus son encodage QR en data-URI PNG, pour qu'un technicien puisse le
        faire scanner à un collègue sur site sans taper d'URL. Aucune nouvelle
        infrastructure de partage : ni modèle, ni jeton, ni route publique.

        La lib ``qrcode`` est déjà épinglée (cérémonie de signature devis,
        QR QHSE) ; absente, on dégrade proprement en renvoyant ``qr`` à
        ``null`` — le lien reste affichable et copiable."""
        equipement = self.get_object()
        from apps.ventes.services import public_url  # AMSG90 : PUBLIC_BASE_URL d'abord
        url = public_url(f'/e/{equipement.ensure_public_token()}', request)
        return Response({'url': url, 'qr': _qr_data_uri(url)})

    @extend_schema(
        parameters=[
            OpenApiParameter('ids', {'type': 'string', 'pattern': r'^([0-9]+(,[0-9]+)*)?$'},
                             required=False,
                             description='Identifiants séparés par des virgules.'),
            OpenApiParameter('public', OpenApiTypes.STR, required=False,
                             enum=['0', '1', 'true', 'false'],
                             description="'1'/'true' : QR de l'URL publique."),
            OpenApiParameter('symbology', {
                'type': 'string', 'enum': ['qr', 'code128', '']},
                required=False),
        ],
        responses={(200, 'text/html'): OpenApiTypes.STR})
    @action(detail=False, methods=['get'], url_path='etiquettes',
            permission_classes=[HasPermissionOrLegacy('equipement_voir')])
    def etiquettes(self, request):
        """FG85 — Étiquettes QR pour les équipements du parc.

        ?ids=1,2,3 pour un sous-ensemble ; sans filtre = tous les équipements
        de la société (limité à 200 pour WeasyPrint). Symbologie : qr (défaut)
        ou code128. Renvoie HTML prêt pour impression / conversion PDF."""
        from apps.stock.labels import render_labels_html
        from apps.ventes.services import public_url  # AMSG90 : PUBLIC_BASE_URL d'abord
        from django.http import HttpResponse as HR

        qs = self.get_queryset()
        ids_param = request.query_params.get('ids', '')
        symbology = choix_param(
            request, 'symbology', ('qr', 'code128'), 'qr')
        if ids_param:
            if not re.fullmatch(r'[0-9]+(,[0-9]+)*', ids_param):
                return Response({'detail': 'ids invalides.'}, status=400)
            ids = [n for n in map(int, ids_param.split(',')) if n <= ID_MAX]
            qs = qs.filter(pk__in=ids)
        qs = qs[:200]

        # XSAV19 — ?public=1 encode l'URL publique « Signaler un problème »
        # (/e/<public_token>) au lieu du jeton interne EQUIP:<id> (scan
        # interne inchangé par défaut). Le jeton public est généré lazily.
        public = choix_ou_400(
            request, 'public', ('0', '1', 'true', 'false')) in ('1', 'true')

        # AGR621 — étiquette PUBLIQUE (coffret d'un forage isolé) : pied
        # « SAV : <téléphone société> · Chantier <référence> », chaque partie
        # omise si vide. Jamais un délai d'intervention (aucun engagement
        # décidé). L'étiquette interne reste octet-identique.
        telephone = ''
        if public:
            from apps.parametres.models import CompanyProfile
            try:
                profil = CompanyProfile.lire(company=request.user.company)
                telephone = (getattr(profil, 'telephone', '') or '').strip()
            except Exception:
                logging.getLogger(__name__).warning("sav.etiquettes : exception ignorée", exc_info=True)
                telephone = ''

        items = []
        for eq in qs:
            if public:
                token = public_url(f'/e/{eq.ensure_public_token()}', request)
            else:
                # Assure le jeton présent (rétro-compat équipements sans token).
                token = eq.equipement_token or f'EQUIP:{eq.pk}'
            titre = eq.produit.nom if eq.produit_id else '—'
            sous_titre = eq.numero_serie or '(sans série)'
            item = {'token': token, 'titre': titre, 'sous_titre': sous_titre}
            if public:
                parties = []
                if telephone:
                    parties.append(f'SAV : {telephone}')
                reference = (getattr(eq.installation, 'reference', '') or ''
                             if eq.installation_id else '')
                if reference:
                    parties.append(f'Chantier {reference}')
                if parties:
                    item['pied'] = ' · '.join(parties)
            items.append(item)

        if not items:
            return Response({'detail': 'Aucun équipement.'}, status=404)

        html = render_labels_html(items, symbology=symbology)
        return HR(html, content_type='text/html; charset=utf-8')

    @extend_schema(
        parameters=[OpenApiParameter(
            'jours', ou_vide(
                {'type': 'integer', 'minimum': 0, 'maximum': 36500}),
            required=False,
            description="Seuil « expire bientôt » en jours.")],
        responses=_RegistreGaranties)
    @action(detail=False, methods=['get'], url_path='registre-garanties',
            permission_classes=[HasPermissionOrLegacy('equipement_voir')])
    def registre_garanties(self, request):
        """FG290 — Registre des garanties matériel & échéancier PAR PARC.

        Renvoie le parc regroupé par installation, chaque unité avec ses dates
        de fin de garantie (matériel + production, CALCULÉES) et un statut
        d'alerte (expirée / expire bientôt / sous garantie / non renseignée),
        trié par échéance la plus proche. Respecte le scoping société +
        visibilité et TOUS les filtres de `get_queryset` (produit, marque,
        installation, client, statut, garantie). Le seuil « expire bientôt »
        est paramétrable via ?jours=N (défaut EXPIRING_SOON_DAYS)."""
        from .selectors import warranty_registry
        # ENF11 — seuil borné comme le schéma (0..36500 j) : une valeur
        # démesurée faisait déborder `timedelta` (500).
        jours = entier_param(
            request, 'jours', EXPIRING_SOON_DAYS, mini=0, maxi=36500)
        data = warranty_registry(self.get_queryset(), expiring_soon_days=jours)
        return Response(data)

    @extend_schema(responses=_sch('SavFiabiliteEquipement', {}, extra=True))
    @action(detail=True, methods=['get'], url_path='fiabilite',
            permission_classes=[IsAnyRole])
    def fiabilite(self, request, pk=None):
        """XSAV15 — MTBF / MTTR / coût cumulé de CET équipement.

        Le coût cumulé (Ticket.cout + pièces valorisées prix d'achat) et
        l'indicateur réparer-vs-remplacer ne sont inclus QUE si l'utilisateur
        porte la permission `prix_achat_voir` — jamais exposés autrement
        (admin-only, jamais client-facing ni dans un PDF). Gated en interne
        (et non au niveau de l'action) via `HasPermissionOrLegacy` pour que
        les comptes légacy SANS rôle fin suivent le même repli que
        `IsResponsableOrAdmin` (responsable/admin uniquement) plutôt que le
        repli toujours-vrai de `can_view_buy_prices` — trop large ici."""
        from .selectors import fiabilite_equipement
        equipement = self.get_object()
        include_couts = HasPermissionOrLegacy('prix_achat_voir')().has_permission(
            request, self)
        data = fiabilite_equipement(  # D-ACAL-165 : prix catalogue sous « voir les prix de vente »
            equipement, include_couts=include_couts, include_prix_vente=request.user.can_view_sale_prices)
        return Response(data)

    @extend_schema(responses=_sch('SavEstimationsMaintenance', {}, extra=True))
    @action(detail=True, methods=['get'], url_path='estimations-maintenance',
            permission_classes=[HasPermissionOrLegacy('equipement_voir')])
    def estimations_maintenance(self, request, pk=None):
        """ZMFG11 — Prochaine défaillance estimée (MTBF) + prochain entretien
        dû (contrat de maintenance ou seuil compteur) pour CET équipement."""
        from .selectors import estimations_maintenance as _estimations_maintenance

        equipement = self.get_object()
        data = _estimations_maintenance(equipement)
        # Le sélecteur renvoie des `date` Python brutes (utile aux appelants
        # internes, ex. comparaison directe à `contrat.prochaine_visite()`) —
        # la frontière API suit ici la même convention que le reste du
        # module (`.isoformat()` explicite) plutôt que de compter sur
        # `Response.data` pour les convertir (il ne le fait pas).
        for champ in ('prochaine_defaillance_estimee', 'prochain_entretien_du'):
            if data.get(champ) is not None:
                data[champ] = data[champ].isoformat()
        return Response(data)

    @extend_schema(
        methods=['GET'], request=None,
        responses=EquipementDowntimeSerializer(many=True))
    @extend_schema(
        methods=['POST'],
        request=_sch('SavDowntimeRequete', {
            'debut': drf_serializers.DateTimeField(required=False),
            'ticket': drf_serializers.IntegerField(
                required=False, min_value=1, max_value=2147483647),
            'motif': TexteSansSubstitut(required=False, allow_blank=True),
        }),
        responses={201: EquipementDowntimeSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='downtime', pagination_class=None,
            permission_classes=[IsAdminRole])
    def downtime(self, request, pk=None):
        """XSAV16 — Journal d'immobilisation de cet équipement.

        GET : liste les fenêtres (en cours + closes). POST : ouvre une
        nouvelle fenêtre (body : ``debut`` ISO8601 optionnel — défaut
        maintenant, ``ticket`` id optionnel, ``motif`` optionnel). Refuse tout
        chevauchement avec une fenêtre existante (409 explicite, jamais une
        seconde fenêtre concurrente créée par erreur)."""
        equipement = self.get_object()
        if request.method == 'GET':
            qs = equipement.downtimes.select_related('ticket')
            return Response(EquipementDowntimeSerializer(qs, many=True).data)

        # ENF11 — corps validé (date mal formée / id non entier : 400, jamais 500).
        entree = DowntimeEntreeSerializer(data=request.data)
        entree.is_valid(raise_exception=True)
        debut = entree.validated_data.get('debut') or timezone.now()
        ticket = None
        ticket_id = entree.validated_data.get('ticket')
        if ticket_id:
            ticket = Ticket.objects.filter(
                id=ticket_id, company=equipement.company_id).first()
            if ticket is None:
                raise NotFound({'ticket': 'Ticket inconnu.'})

        try:
            dt = sav_services.ouvrir_downtime(
                company=equipement.company, equipement=equipement,
                debut=debut, ticket=ticket,
                motif=(entree.validated_data.get('motif') or '').strip(),
                created_by=request.user)
        except sav_services.DowntimeOverlapError as exc:
            # ERR-ENF11-FUZZ-SAV : une immobilisation déjà ouverte (ou qui
            # chevauche) est un refus d'ÉTAT — 409, jamais un 400.
            raise ConflitEtat(str(exc))
        return Response(
            EquipementDowntimeSerializer(dt).data, status=201)

    @extend_schema(
        request=_sch('SavCloturerDowntimeRequete', {
            'fin': drf_serializers.DateTimeField(required=False)}),
        parameters=[OpenApiParameter('downtime_id', OpenApiTypes.INT, OpenApiParameter.PATH)],  # ENF11 — PK entière
        responses=EquipementDowntimeSerializer)
    @action(detail=True, methods=['post'],
            url_path=r'downtime/(?P<downtime_id>[^/.]+)/cloturer',
            permission_classes=[IsAdminRole])
    def cloturer_downtime(self, request, pk=None, downtime_id=None):
        """XSAV16 — Ferme une fenêtre d'immobilisation en cours (idempotent)."""
        equipement = self.get_object()
        try:
            dt = equipement.downtimes.get(pk=downtime_id)
        except (EquipementDowntime.DoesNotExist, ValueError):
            return Response({'detail': 'Immobilisation introuvable.'}, status=404)
        dt.clore(fin=datetime_du_corps(exiger_objet(request.data), 'fin'))
        return Response(EquipementDowntimeSerializer(dt).data)

    @extend_schema(
        parameters=[
            OpenApiParameter('debut', DATE_OU_VIDE, required=False),
            OpenApiParameter('fin', DATE_OU_VIDE, required=False),
        ],
        responses=_sch('SavDisponibiliteEquipement', {}, extra=True))
    @action(detail=True, methods=['get'], url_path='disponibilite',
            permission_classes=[HasPermissionOrLegacy('equipement_voir')])
    def disponibilite(self, request, pk=None):
        """XSAV16 — Disponibilité % de cet équipement sur une période.

        ``?debut=AAAA-MM-JJ&fin=AAAA-MM-JJ`` (défaut : les 30 derniers jours).
        """
        from .query_params import periode_param
        from .services import disponibilite_equipement  # résolu par check_api_shapes

        equipement = self.get_object()
        # api-fuzz-full 27/10 (ENF11) : `fin=0001-01-01` débordait (500).
        debut_periode, fin_periode = periode_param(request)

        data = disponibilite_equipement(
            equipement, debut_periode=debut_periode, fin_periode=fin_periode)
        return Response(data)

    @extend_schema(
        methods=['GET'], request=None,
        responses=ReleveCompteurEquipementSerializer(many=True))
    @extend_schema(
        methods=['POST'],
        request=_sch('SavReleveCompteurRequete', {
            'type': drf_serializers.RegexField(r'^(heures|kwh|m3)$'),
            # ENF11 — bornes 0..9999999999.99 PUBLIÉES au motif (sans signe) :
            # ``lire_releve`` refuse tout le reste (400 « hors bornes »).
            'valeur': DecimalBornee(
                max_digits=12, decimal_places=2, min_value=Decimal('0')),
            'date': drf_serializers.DateField(required=False),
        }),
        responses={201: _sch('SavReleveCompteurReponse', {
            'ticket_genere': _sch('SavReleveTicketGenere', {
                'id': drf_serializers.IntegerField(),
                'reference': _CharF()}, null=True)}, extra=True)})
    @action(detail=True, methods=['get', 'post'], url_path='releves-compteur', pagination_class=None,
            permission_classes=[IsAdminRole])
    def releves_compteur(self, request, pk=None):
        """XSAV17 — Relevés compteur (heures/kWh) de cet équipement.

        GET : historique des relevés (plus récent d'abord). POST : enregistre
        un relevé (body : ``type`` heures|kwh, ``valeur``, ``date`` AAAA-MM-JJ
        optionnel — défaut aujourd'hui). Au franchissement du seuil
        (`entretien_toutes_les_heures`), génère idempotemment UN ticket
        préventif — renvoyé dans la réponse (``ticket_genere``)."""
        equipement = self.get_object()
        if request.method == 'GET':
            qs = equipement.releves_compteur.all()
            return Response(ReleveCompteurEquipementSerializer(qs, many=True).data)

        from .validations_releve import lire_releve

        lu = lire_releve(request.data)
        if isinstance(lu, Response):
            return lu
        type_releve, valeur, date_releve = lu

        try:
            releve, ticket = sav_services.enregistrer_releve_compteur(
                company=equipement.company, equipement=equipement,
                type_releve=type_releve, valeur=valeur,
                date_releve=date_releve, created_by=request.user)
        except sav_services.ReleveDecroissantError as exc:
            return Response({'detail': str(exc)}, status=409)  # ENF11 : le dernier relevé s'oppose

        payload = ReleveCompteurEquipementSerializer(releve).data
        payload['ticket_genere'] = (
            {'id': ticket.id, 'reference': ticket.reference}
            if ticket is not None else None)
        return Response(payload, status=201)


def _tickets_visibles(request):
    """ASAV25 — tickets de la société VISIBLES par l'utilisateur : la même
    portée (``scope_queryset`` : créés par soi / dont on est technicien /
    équipe ; « tous » inchangé) que la liste ``TicketViewSet``. Toute action
    qui reçoit des ids de tickets dans son corps les résout ICI — jamais par
    ``Ticket.objects.filter(company=…)`` nu."""
    from authentication.scoping import scope_queryset
    return scope_queryset(
        Ticket.objects.filter(company=request.user.company), request.user,
        ['technicien_responsable', 'created_by'])


def _ticket_visible_du_corps(request, brut, champ='ticket'):
    """ASAV25 — ticket du corps : inconnu de la société → 400 sous ``champ``
    (inchangé) ; de la société mais HORS portée → 404 (introuvable)."""
    try:
        ticket_id = int(brut)
    except (TypeError, ValueError):
        raise ValidationError({champ: 'Ticket inconnu.'})
    ticket = _tickets_visibles(request).filter(pk=ticket_id).first()
    if ticket is not None:
        return ticket
    if Ticket.objects.filter(
            pk=ticket_id, company=request.user.company).exists():
        raise NotFound({champ: 'Ticket introuvable.'})
    raise ValidationError({champ: 'Ticket inconnu.'})


class _ProduitNeufInconnu(Exception):
    """ASAV9 — ``produit_neuf`` introuvable (annule le remplacement)."""


class TicketEnDoubleError(APIException):
    """ASAV23 — création d'un ticket identique dans la fenêtre anti-doublon."""
    status_code = 409
    default_detail = 'Ticket en double.'
    default_code = 'ticket_en_double'


@extend_schema_view(create=extend_schema(
    extensions=CORPS_TICKET_CLIENT_OU_EQUIPEMENT), list=extend_schema(
    parameters=[
        OpenApiParameter('statut', OpenApiTypes.STR, required=False),
        OpenApiParameter('type', OpenApiTypes.STR, required=False),
        OpenApiParameter('priorite', OpenApiTypes.STR, required=False),
        OpenApiParameter('technicien', OpenApiTypes.INT, required=False),
        OpenApiParameter('client', OpenApiTypes.INT, required=False),
        OpenApiParameter('installation', OpenApiTypes.INT, required=False),
        OpenApiParameter('equipement', OpenApiTypes.INT, required=False),
        OpenApiParameter('categorie', OpenApiTypes.INT, required=False),
        OpenApiParameter('equipe', OpenApiTypes.INT, required=False),
        OpenApiParameter('ouvert', OpenApiTypes.STR, required=False, enum=['tous']),
        OpenApiParameter('annule', OpenApiTypes.STR, required=False, enum=['only', 'sans']),
    ]))
class TicketViewSet(EcritureSansMentionMixin, IdempotentCreateMixin, CompanyScopedModelViewSet):  # ACNC26
    """Tickets SAV + historique « chatter ». Cycle de vie propre (liste fermée
    en ordre d'entonnoir), indépendant des étapes lead / statuts de document.
    Tout est scopé à la société ; acteur et société posés côté serveur."""
    parser_classes = PARSEURS_JSON  # ENF11 (D2) — aucun upload sur ce viewset
    queryset = Ticket.objects.select_related(
        'client', 'installation', 'equipement', 'equipement__produit',
        'technicien_responsable', 'cause', 'remede', 'categorie', 'equipe',
        'categorie_equipement',
    ).prefetch_related('interventions__technicien').all()
    serializer_class = TicketSerializer
    filter_backends = [RechercheSansMontant, filters.OrderingFilter]
    search_fields = [
        'reference', 'description', 'client__nom', 'client__prenom',
        'installation__reference',
    ]
    ordering_fields = [
        'reference', 'date_creation', 'date_ouverture', 'priorite', 'statut',
    ]
    ordering = ['-date_creation']

    @extend_schema(responses=suppression_ticket.REPONSES)
    def destroy(self, request, *args, **kwargs):
        """ASUP21 — un ticket ne se supprime pas : 405 pour tout compte. Le
        Directeur passe outre (03/12/2026, ``suppression_ticket``) ;
        ``http_method_names`` ne convient pas : ``pieces/{piece_id}/`` sert son
        propre DELETE. La route est désormais au schéma : ``Allow`` l'annonce
        à tous (DRF le compose AVANT d'authentifier, hors de son ``try`` — y
        lire ``request.user`` changeait tout jeton refusé en 500)."""
        return suppression_ticket.supprimer_ticket(self, request)

    def get_queryset(self):
        qs = super().get_queryset()
        # ASAV39 — « suis-je abonné ? » préchargé (1 requête pour la page).
        if getattr(self.request.user, 'pk', None):
            from django.db.models import Prefetch
            qs = qs.prefetch_related(Prefetch(
                'followers',
                queryset=TicketFollower.objects.filter(
                    user=self.request.user),
                to_attr='_suivis_de_moi'))
        # Portée de visibilité (Feature F) — tickets créés par soi / dont on est
        # le technicien responsable / ceux de l'équipe. 'all' → inchangé.
        from authentication.scoping import scope_queryset
        qs = scope_queryset(
            qs, self.request.user, ['technicien_responsable', 'created_by'])
        params = self.request.query_params
        statut = params.get('statut')
        type_ = params.get('type')
        priorite = params.get('priorite')
        if statut:
            qs = qs.filter(statut=statut)
        if type_:
            qs = qs.filter(type=type_)
        if priorite:
            qs = qs.filter(priorite=priorite)
        # ENF11 (api-fuzz) — identifiants : entier ou 400 nommant le paramètre
        # (jamais une coercition silencieuse), vide = filtre absent.
        for nom, champ in (('technicien', 'technicien_responsable_id'),
                           ('client', 'client_id'),
                           ('installation', 'installation_id'),
                           ('equipement', 'equipement_id'),
                           ('categorie', 'categorie_id'),
                           ('equipe', 'equipe_id')):
            valeur = entier_ou_400(params.get(nom), nom)
            if valeur is not None:
                qs = qs.filter(**{champ: valeur})
        # File de service par défaut = tickets OUVERTS non annulés. ?ouvert=tous
        # pour tout voir ; un filtre ?statut explicite l'emporte. Une valeur
        # hors énumération déclarée → 400 (le schéma dit la vérité).
        ouvert = params.get('ouvert')
        if ouvert is not None and ouvert != 'tous':
            raise ValidationError({'ouvert': ['Valeur attendue : tous.']})
        if self.action == 'list' and not statut and ouvert != 'tous':
            qs = qs.filter(statut__in=Ticket.OPEN_STATUTS, annule=False)
        # Drapeau d'annulation (comme « Perdu »).
        annule = params.get('annule')
        if annule is not None and annule not in ('only', 'sans'):
            raise ValidationError({'annule': ['Valeur attendue : only ou sans.']})
        if self.action == 'list' and annule:
            qs = qs.filter(annule=(annule == 'only'))
        return qs

    def get_permissions(self):
        # Une garde déclarée par l'@action elle-même (permission_classes= sur
        # le décorateur @action) PRIME sur le tiering ci-dessous — sinon le
        # kwarg du décorateur devient du code mort et l'action retombe sur
        # IsAdminRole. Le reste de cette surcharge NE lit PAS
        # self.permission_classes ; le tier de chaque @action SANS garde
        # déclarée doit donc être listé EXPLICITEMENT ci-dessous — tenu par
        # apps/sav/tests_ticket_action_permissions.py.
        declared = declared_action_permissions(self)
        if declared is not None:
            return declared
        if self.action in READ_ACTIONS + [
                'historique', 'rapport_pdf', 'lien_client', 'similaires',
                'triage_ia',
                # ZSAV9 — suivre/ne plus suivre est ouvert à tout rôle voyant
                # le ticket (pas seulement sav_gerer).
                'suivre', 'ne_plus_suivre']:
            return [HasPermissionOrLegacy('sav_voir')()]
        elif self.action in WRITE_ACTIONS + [
                'noter', 'annuler', 'reactiver', 'creer_devis',
                'attente_client', 'reprendre', 'fusionner',
                'facturer', 'planifier_intervention',
                'pieces_compatibles', 'premier_reponse', 'pieces',
                'supprimer_piece', 'pieces_retirees', 'generer_facture',
                'prets_equipement', 'retourner_pret', 'creer_lead',
                'checklist',
                # YDOCF1 — actions guardées de la machine d'états.
                'planifier', 'demarrer', 'resoudre', 'cloturer', 'reouvrir',
                # ZMFG3 — replanification calendrier (date_tournee, un ticket).
                'replanifier',
                # ZSAV3 — activités planifiées à échéance.
                'activites', 'cocher_activite',
                # ZSAV10 — endpoint d'actions groupées.
                'actions_groupees',
                # ZSAV6 — pièces unifiées (vue fusionnée) + fiche d'intervention.
                'pieces_unifiees', 'worksheet']:
            # ASEC50 / D-ASEC-4 — changer l'``equipe`` ou le
            # ``technicien_responsable`` au PUT/PATCH est la même réaffectation
            # que ``reaffecter-equipe`` / ``actions-groupees`` op ``technicien`` :
            # ``sav_reassign``.
            return [HasPermissionOrLegacy('sav_gerer')()] + droits_de_la_grille(  # ADRG40 : + create (ticket affecté)
                self, **dict.fromkeys(('create', 'update', 'partial_update'), [
                    DroitDeLaGrille('sav_reassign', champ=c) for c in ('equipe', 'technicien_responsable')]))
        # destroy, et toute action non listée : palier administrateur.
        return [IsAdminRole()]

    def _check_tenant(self, serializer):
        company = self.request.user.company
        for field in ('client', 'installation', 'equipement', 'cause',
                      'remede', 'equipe'):
            obj = serializer.validated_data.get(field)
            if obj is not None and obj.company_id != company.id:
                raise ValidationError({field: 'Référence inconnue.'})

    @staticmethod
    def _interventions_ouvertes(ticket):
        """YSERV2 — liste (id, statut) des interventions liées à ce ticket
        PAS ENCORE terminées/validées. Lecture cross-app via
        ``installations.selectors`` (jamais un import du modèle) ; liste vide
        = comportement historique (aucune intervention liée)."""
        from apps.installations.selectors import interventions_ouvertes_pour_ticket
        return interventions_ouvertes_pour_ticket(ticket.id)

    def _resolve_from_equipement(self, serializer):
        """Quand un ticket est ouvert depuis le parc (un équipement lié) sans
        client ni chantier explicite, déduire l'installation et le client de
        l'équipement — ainsi un ticket créé depuis un équipement porte
        client + installation + equipement sans sélection manuelle."""
        equipement = serializer.validated_data.get('equipement')
        if equipement is None:
            return
        installation = getattr(equipement, 'installation', None)
        if installation is None:
            # ASAV40 — équipement vendu au comptoir (XPOS9) : pas de chantier,
            # mais un client de vente.
            if (serializer.validated_data.get('client') is None
                    and equipement.client_vente_id):
                serializer.validated_data['client'] = equipement.client_vente
            return
        if serializer.validated_data.get('installation') is None:
            serializer.validated_data['installation'] = installation
        if serializer.validated_data.get('client') is None:
            client = getattr(installation, 'client', None)
            if client is not None:
                serializer.validated_data['client'] = client

    def _resolve_resolution_days(self, company, client, priorite):
        """XSAV7 — Résout le délai de résolution (jours) avec précédence :
        contrat de maintenance ACTIF du client avec override > sla_par_priorite
        > défauts société (premier match gagne). Sans contrat/override, la
        résolution retombe exactement sur le comportement FG81 d'origine.

        AUD519 — l'implémentation vit désormais dans ``services`` (une seule
        copie, partagée avec les 7 autres producteurs de tickets)."""
        return sav_services.resolution_days_pour(company, client, priorite)

    def _compute_sla_due_at(self, company, client, priorite, date_ouverture):
        """FG81 — Calcule sla_due_at depuis les réglages société (ou None).

        XSAV5 — quand ``sla_jours_ouvres`` est activé, l'échéance avance de
        ``resolution_days`` JOURS OUVRÉS (via ``core.calendar``, jours ouvrés +
        fériés marocains) plutôt qu'en jours calendaires. OFF (défaut) =
        comportement calendaire byte-identique à avant XSAV5.

        XSAV7 — ``resolution_days`` peut venir d'un contrat de maintenance actif
        du client (override), avant repli sur ``sla_par_priorite``/défauts.

        AUD519 — délègue à ``services.compute_sla_due_at`` : ce chemin manuel
        n'est plus le seul à poser l'échéance, la logique est partagée."""
        return sav_services.compute_sla_due_at(company, client, priorite, date_ouverture)

    def perform_create(self, serializer):
        self._check_tenant(serializer)
        company = self.request.user.company
        self._resolve_from_equipement(serializer)
        # client est optionnel au niveau sérialiseur (peut venir de l'équipement) ;
        # s'il n'a pas pu être résolu, on rétablit l'exigence ici.
        if not serializer.validated_data.get('client'):
            # ENF11 — corps conforme au schéma publié (client OU équipement) :
            # l'ÉTAT d'un équipement sans chantier ni client de vente empêche
            # la déduction → 409 ; ni l'un ni l'autre → 400.
            raise (ConflitEtat(
                "Le client ne peut pas être déduit de cet équipement "
                "(aucun chantier ni client de vente) : précisez le client.")
                if serializer.validated_data.get('equipement') is not None
                else ValidationError({'client': 'Ce champ est obligatoire.'}))
        date_ouverture = (
            serializer.validated_data.get('date_ouverture')
            or timezone.localdate())
        # FG81 — SLA : calcul de l'échéance cible à la création.
        # XSAV7 — le client résolu alimente l'override contrat éventuel.
        priorite = serializer.validated_data.get('priorite', 'normale')
        client = serializer.validated_data.get('client')
        sla_due_at = self._compute_sla_due_at(
            company, client, priorite, date_ouverture)
        # ASAV19 — échéance de PREMIÈRE RÉPONSE, même service.
        sla_reponse_due_at = sav_services.compute_sla_reponse_due_at(
            company, client, priorite, date_ouverture)
        # ASAV21 — horodatage de l'échéance (chemin heures ouvrées seulement).
        sla_echeance_at = sav_services.compute_sla_echeance(
            company, client, priorite, date_ouverture)[1]
        # ASAV23 — un double clic ne crée qu'un ticket ; ACNC33 — contrôle et
        # création sérialisés par le verrou de la fiche client (sans importer crm).
        with transaction.atomic():
            type(client)._base_manager.select_for_update().filter(pk=client.pk).first()
            self._refuser_doublon_recent(company, serializer.validated_data)
            create_with_reference(
                Ticket, 'SAV', company,
                lambda ref: serializer.save(
                    reference=ref, company=company,
                    created_by=self.request.user,
                    date_ouverture=date_ouverture,
                    sla_due_at=sla_due_at,
                    sla_echeance_at=sla_echeance_at,
                    sla_reponse_due_at=sla_reponse_due_at),
            )
        # XSAV9 — affectation automatique si aucun technicien n'a été choisi
        # à la création et que la société l'a activée (défaut OFF = inchangé).
        inst = serializer.instance
        if not inst.technicien_responsable_id:
            sla = SavSlaSettings.get(company)
            if sla.affectation_auto_sav:
                technicien = sav_services.assign_technicien_auto(company=company)
                if technicien is not None:
                    inst.technicien_responsable = technicien
                    inst.save(update_fields=['technicien_responsable'])
        # XFSM15 / ACSV51 — la récidive est marquée par le récepteur
        # `post_save` (`services.marquer_recidive`), pour toute porte d'INSERT.
        # XSAV24 — la trace de création (CREATION) est désormais posée
        # automatiquement par le récepteur `post_save` de `receivers.py`
        # (voir `_log_creation_on_ticket_created`), pour TOUT chemin de
        # création (API, WhatsApp, e-mail...) — jamais seulement celui-ci.
        # ZSAV9 — abonne automatiquement les suiveurs globaux (réglage
        # société, liste vide par défaut = no-op).
        sav_services.abonner_suiveurs_globaux(inst)
        # XCTR2 — avertissement NON BLOQUANT si l'équipement lié n'est pas
        # couvert par le contrat de maintenance actif du client (registre
        # XCTR2). Un client sans contrat, ou un ticket sans équipement, ne
        # déclenche rien (comportement historique inchangé).
        if inst.equipement_id and inst.client_id:
            # ASAV108 — contrat couvrant à la date de référence du ticket.
            contrat = inst._contrat_couvrant(inst.date_reference_couverture)
            if contrat is not None and not contrat.couvre_equipement(inst.equipement):
                activity.log_note(
                    inst, self.request.user,
                    'Avertissement : équipement non couvert par le '
                    "registre des équipements du contrat de maintenance "
                    f'#{contrat.pk}.')
        # XCTR3 — avertissement NON BLOQUANT si ce ticket dépasse le quota de
        # visites/déplacements inclus au contrat (droits_restants). NULL sur le
        # contrat = illimité : aucun avertissement possible dans ce cas.
        if inst.client_id and inst.type in (Ticket.Type.PREVENTIF, Ticket.Type.CORRECTIF):
            from .droits_contrat import droits_restants
            # ASAV108 — même contrat couvrant ; le ticket ne se compte pas.
            contrat = inst._contrat_couvrant(inst.date_reference_couverture)
            if contrat is not None:
                droits = droits_restants(
                    contrat, inst.date_ouverture.year, ticket=inst)
                if (inst.type == Ticket.Type.PREVENTIF
                        and droits['visites_restantes'] == 0):
                    activity.log_note(
                        inst, self.request.user,
                        'Avertissement : quota de visites incluses au '
                        f'contrat #{contrat.pk} déjà atteint pour '
                        f"{droits['annee']}.")
                elif (inst.type == Ticket.Type.CORRECTIF
                        and droits['deplacements_restants'] == 0):
                    activity.log_note(
                        inst, self.request.user,
                        'Avertissement : quota de déplacements inclus au '
                        f'contrat #{contrat.pk} déjà atteint pour '
                        f"{droits['annee']}.")

    # XSAV11 — statuts « clos » depuis lesquels revenir à un statut ouvert
    # compte comme une réouverture.
    _CLOTURE_STATUTS = (Ticket.Statut.RESOLU, Ticket.Statut.CLOTURE)

    #: ASAV23 — fenêtre (secondes) dans laquelle un ticket identique est un
    #: double envoi (double clic, retry réseau), pas une nouvelle demande.
    FENETRE_DOUBLON_SECONDES = 60

    @classmethod
    def _refuser_doublon_recent(cls, company, data):
        """ASAV23 — 409 si un ticket OUVERT identique (même société, client,
        chantier, équipement, description normalisée) a été créé il y a
        moins de 60 s ; le corps nomme la référence existante."""
        def _normaliser(texte):
            return ' '.join((texte or '').split()).casefold()

        client = data.get('client')
        installation = data.get('installation')
        equipement = data.get('equipement')
        description = _normaliser(data.get('description'))
        depuis = timezone.now() - timedelta(
            seconds=cls.FENETRE_DOUBLON_SECONDES)
        candidats = Ticket.objects.filter(
            company=company, client=client,
            installation_id=getattr(installation, 'pk', None),
            equipement_id=getattr(equipement, 'pk', None),
            statut__in=Ticket.OPEN_STATUTS, annule=False,
            date_creation__gte=depuis,
        ).only('reference', 'description').order_by('-date_creation')
        for existant in candidats:
            if _normaliser(existant.description) == description:
                raise TicketEnDoubleError({
                    'detail': (f"Ce ticket vient déjà d'être créé "
                               f'({existant.reference}).'),
                    'reference_existante': existant.reference,
                })

    @staticmethod
    def _cle_sla(ticket):
        """ASAV15 — les entrées de l'échéance SLA d'un ticket."""
        return (ticket.priorite, ticket.date_ouverture, ticket.client_id)

    @staticmethod
    def _recalculer_sla(ticket):
        """ASAV15 — recalcule l'échéance SLA (override contrat compris, même
        ``compute_sla_due_at`` que la création) et ouvre un nouveau cycle :
        pré-alerte, escalade (paliers compris) et ``sla_breach`` remis à
        zéro puis ``sla_breach`` recalculé sur la nouvelle échéance."""
        ouverture = ticket.date_ouverture or timezone.localdate()
        ticket.sla_due_at, ticket.sla_echeance_at = sav_services.compute_sla_echeance(
            ticket.company, ticket.client, ticket.priorite, ouverture)
        # ASAV19 — l'échéance de première réponse suit les mêmes entrées.
        ticket.sla_reponse_due_at = sav_services.compute_sla_reponse_due_at(
            ticket.company, ticket.client, ticket.priorite, ouverture)
        ticket.sla_pre_alert_notifiee = False
        ticket.sla_escalade_notifiee = False
        ticket.sla_escalade_paliers_notifies = None
        ticket.sla_breach = False
        ticket.recompute_sla_breach()
        ticket.save(update_fields=[
            'sla_due_at', 'sla_echeance_at', 'sla_reponse_due_at',
            'sla_pre_alert_notifiee',
            'sla_escalade_notifiee', 'sla_escalade_paliers_notifies',
            'sla_breach'])

    def perform_update(self, serializer):
        self._check_tenant(serializer)
        # YDOCF1 — `statut` est désormais read-only sur le sérialiseur : plus
        # aucune transition n'arrive ici via PATCH direct. Les transitions
        # passent exclusivement par les actions guardées ci-dessous
        # (`planifier`/`demarrer`/`resoudre`/`cloturer`), qui appliquent la
        # même chaîne d'effets (SLA/chatter/notification/downtime) via
        # `_appliquer_transition_statut`.
        # CIQ642 — passage « installation à l'arrêt » : vrai maintenant, faux
        # avant → l'action « notifier le distributeur » est posée sur le
        # dossier 82-21 (no-op hors site professionnel sous accord /
        # autorisation).
        etait_a_l_arret = bool(serializer.instance.arret_installation)
        # ASAV15 — l'échéance SLA dépend de la priorité, de l'ouverture et du
        # client (override contrat) : capturés AVANT la mise à jour.
        avant = self._cle_sla(serializer.instance)
        # ASAV22 — instantané AVANT la correction, pour l'historique.
        ancien = Ticket.objects.get(pk=serializer.instance.pk)
        super().perform_update(serializer)
        if self._cle_sla(serializer.instance) != avant:
            self._recalculer_sla(serializer.instance)
        # ASAV22 — chaque champ suivi corrigé par PATCH laisse une ligne
        # avant → après au chatter (aucune ligne sans changement réel).
        activity.log_changes(ancien, serializer.instance, self.request.user)
        if serializer.instance.arret_installation and not etait_a_l_arret:
            sav_services.notifier_arret_installation(serializer.instance)

    def _appliquer_transition_statut(self, ticket, statut_cible, **options):
        """ASAV12 — délégué d'une ligne vers LE service unique
        ``services.appliquer_transition_ticket`` (même chaîne d'effets pour la
        vue et le récepteur d'intervention terminée). Une transition refusée
        lève ``ValidationError`` (400) avec le détail du service."""
        try:
            return sav_services.appliquer_transition_ticket(
                ticket, statut_cible, self.request.user, request=self.request,
                **options)
        except sav_services.TransitionTicketRefusee as exc:
            raise ConflitEtat(exc.detail)

    @extend_schema(request=None)
    @action(detail=True, methods=['post'], url_path='planifier',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def planifier(self, request, pk=None):
        """YDOCF1 — Transition gardée NOUVEAU/... → PLANIFIE."""
        ticket = self.get_object()
        self._appliquer_transition_statut(ticket, Ticket.Statut.PLANIFIE)
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=None)
    @action(detail=True, methods=['post'], url_path='demarrer',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def demarrer(self, request, pk=None):
        """YDOCF1 — Transition gardée → EN_COURS."""
        ticket = self.get_object()
        self._appliquer_transition_statut(ticket, Ticket.Statut.EN_COURS)
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=SavResoudreRequete)
    @action(detail=True, methods=['post'], url_path='resoudre',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def resoudre(self, request, pk=None):
        """YDOCF1 — Transition gardée → RESOLU.

        YSERV12 — ``canal_resolution`` optionnel dans le corps : posé
        explicitement AVANT la transition pour ne jamais être écrasé par la
        proposition automatique (même règle qu'avant YDOCF1)."""
        ticket = self.get_object()
        entree = SavResoudreRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        canal = entree.validated_data.get('canal_resolution')
        if canal:
            ticket.canal_resolution = canal
        self._appliquer_transition_statut(ticket, Ticket.Statut.RESOLU)
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=SavCloturerRequete, extensions={EXTENSION_CORPS_RESSERRE: {'allOf': [{'anyOf': [
        {'properties': {'sans_facture': {'enum': [False]}}},  # ACSV60 : forçage = motif non blanc
        {'required': ['motif'], 'properties': {'motif': {'pattern': MOTIF_NON_BLANC_SANS_NUL}}}]}]}})
    @action(detail=True, methods=['post'], url_path='cloturer',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def cloturer(self, request, pk=None):
        """YDOCF1 — Transition gardée → CLOTURE (garde YSERV2 conservée).

        ACSV60 — un ticket facturable non facturé (pièces / main-d'œuvre) est
        refusé (409 ``ticket_non_facture``) ; ``{sans_facture: true, motif}``
        (responsable/admin) force la clôture, tracée au chatter."""
        ticket = self.get_object()
        corps = SavCloturerRequete().run_validation(request.data)
        motif = (corps.get('motif') or '').strip()
        if corps.get('sans_facture'):
            from authentication.models import CustomUser
            if getattr(request.user, 'menu_tier', None) not in (
                    CustomUser.ROLE_ADMIN, CustomUser.ROLE_RESPONSABLE):
                raise PermissionDenied(
                    'Seul un responsable ou un administrateur clôture '
                    'sans facture.')
            if not motif:
                raise ValidationError({'motif': 'Motif obligatoire.'})
        self._appliquer_transition_statut(
            ticket, Ticket.Statut.CLOTURE,
            sans_facture=motif if corps.get('sans_facture') else '')
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=None)
    @action(detail=True, methods=['post'], url_path='reouvrir',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def reouvrir(self, request, pk=None):
        """XSAV11/YDOCF1 — Réouverture GARDÉE → NOUVEAU depuis PLANIFIE/RESOLU/
        CLOTURE (le graphe machine_etats l'autorise ; EN_COURS → NOUVEAU est
        refusé et renvoie 400). C'est l'unique point d'entrée pour ramener un
        ticket à « nouveau » depuis l'UI (le PATCH direct de statut est
        read-only depuis YDOCF1). ``_appliquer_transition_statut`` incrémente
        ``reopen_count`` quand on rouvre depuis un statut clôturé/résolu."""
        ticket = self.get_object()
        self._appliquer_transition_statut(ticket, Ticket.Statut.NOUVEAU)
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=SavReplanifierRequete)
    @action(detail=True, methods=['post'], url_path='replanifier',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def replanifier(self, request, pk=None):
        """ZMFG3 — Replanifie CE ticket (préventif ou correctif) à une nouvelle
        ``date_tournee`` — glisser-déposer d'une carte du calendrier vers un
        autre jour. Contrairement à ``planifier_tournee`` (FG88, bulk et
        restreint aux PREVENTIF pour la tournée groupée), cette action porte
        sur UN SEUL ticket, quel que soit son type, et ne force aucun
        changement de statut ni de technicien. Scopée société via
        ``get_object`` (TenantMixin) ; jamais de PATCH direct (date_tournee
        reste read-only sur le serializer)."""
        ticket = self.get_object()
        entree = SavReplanifierRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        ticket.date_tournee = entree.validated_data['date_tournee']
        ticket.save(update_fields=['date_tournee'])
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    # ZSAV10 — opérations groupées supportées + leur validation d'entrée.
    _ACTIONS_GROUPEES_VALEURS = {
        'technicien': None,  # validé/résolu séparément (FK utilisateur).
        'priorite': {c for c, _ in Ticket.Priorite.choices},
        'statut': {c for c, _ in Ticket.Statut.choices},
        'annuler': None,  # pas de valeur — motif optionnel.
    }

    @extend_schema(
        request=_SCHEMA_ACTIONS_GROUPEES,
        extensions=CORPS_ACTIONS_GROUPEES_VALEUR_REQUISE,
        responses=_sch('SavActionsGroupeesReponse', {
            'traites': drf_serializers.ListField(
                child=drf_serializers.IntegerField()),
            'echecs': drf_serializers.ListField(child=drf_serializers.DictField()),
            'nb_traites': drf_serializers.IntegerField(),
            'nb_echecs': drf_serializers.IntegerField(),
        }))
    @action(detail=False, methods=['post'], url_path='actions-groupees',
            permission_classes=[HasPermissionOrLegacy('sav_gerer'), DroitDeLaGrille(
                'sav_reassign', operation='technicien', cle='operation')])
    def actions_groupees(self, request):
        """ZSAV10 — Applique UNE opération (statut/technicien/priorite/
        annuler) à un LOT de tickets en une seule requête, atomiquement PAR
        TICKET (chaque ticket journalisé) mais tolérante : les ids d'une
        autre société sont silencieusement ignorés (jamais un 404/500 qui
        casserait tout le lot). ``statut`` respecte la machine d'états
        gardée (YDOCF1) — un ticket dont la transition est illégale est
        rapporté dans ``echecs`` plutôt que de faire échouer le lot entier.
        """
        if not isinstance(request.data, dict):
            return Response({'detail': 'Un objet JSON est attendu.'}, status=400)
        ids = request.data.get('ids') or []
        operation = request.data.get('operation')
        if not isinstance(ids, list) or not ids:
            return Response({'ids': 'Liste d\'identifiants requise.'},
                            status=400)
        # CI #997 : un objet/une liste n'est pas hachable (``{} in dict`` → 500) —
        # `operation` est une chaîne de l'énumération publiée, rien d'autre.
        if (not isinstance(operation, str)
                or operation not in self._ACTIONS_GROUPEES_VALEURS):
            return Response(
                {'operation': 'Opération inconnue.'}, status=400)
        # ENF11 : `motif` est déclaré chaîne — un objet/nombre n'est plus avalé.
        if not isinstance(request.data.get('motif', ''), str):
            return Response({'motif': 'Une chaîne est attendue.'}, status=400)
        # ENF11 : `statut`/`priorite` sont publiés énumérés — une valeur fournie
        # hors énumération (chaîne vide comprise : l'écran n'envoie jamais que la
        # clé de l'opération) est refusée, même quand l'opération ne la lit pas.
        for cle in ('statut', 'priorite'):
            valeur = request.data.get(cle)
            if cle in request.data and (
                    not isinstance(valeur, str)
                    or valeur not in self._ACTIONS_GROUPEES_VALEURS[cle]):
                return Response({cle: 'Valeur inconnue.'}, status=400)

        _valider_corps(_SCHEMA_ACTIONS_GROUPEES, request.data)

        # ASAV25 — seuls les tickets VISIBLES (portée de l'utilisateur) sont
        # traités ; les autres ids sortent en échec « introuvable », sans
        # dire s'ils existent.
        company = request.user.company
        tickets = list(_tickets_visibles(request).filter(id__in=ids))
        traites = []
        echecs = []
        vus = {t.id for t in tickets}
        for brut in ids:
            try:
                ident = int(brut)
            except (TypeError, ValueError):
                ident = brut
            if ident not in vus:
                echecs.append({'id': ident, 'raison': 'Ticket introuvable.'})

        if operation == 'statut':
            statut_cible = request.data.get('statut')
            if statut_cible not in self._ACTIONS_GROUPEES_VALEURS['statut']:
                return Response({'statut': 'Statut inconnu.'}, status=400)
            from . import machine_etats
            for ticket in tickets:
                try:
                    self._appliquer_transition_statut(ticket, statut_cible)
                    traites.append(ticket.id)
                except (ConflitEtat, ValidationError,
                        machine_etats.TransitionInterdite) as exc:
                    echecs.append({'id': ticket.id, 'raison': str(exc)})

        elif operation == 'technicien':
            technicien_id = request.data.get('technicien')
            technicien = None
            if technicien_id:
                technicien = get_user_model().objects.filter(
                    id=technicien_id, company=company).first()
                if technicien is None:
                    raise NotFound({'technicien': 'Technicien inconnu.'})
            for ticket in tickets:
                old = Ticket.objects.get(pk=ticket.pk)
                ticket.technicien_responsable = technicien
                ticket.save(update_fields=['technicien_responsable'])
                activity.log_changes(old, ticket, request.user)
                traites.append(ticket.id)

        elif operation == 'priorite':
            priorite = request.data.get('priorite')
            if priorite not in self._ACTIONS_GROUPEES_VALEURS['priorite']:
                return Response({'priorite': 'Priorité inconnue.'}, status=400)
            for ticket in tickets:
                old = Ticket.objects.get(pk=ticket.pk)
                ticket.priorite = priorite
                ticket.save(update_fields=['priorite'])
                # ASAV15 — même recalcul d'échéance que le PATCH.
                if old.priorite != priorite:
                    self._recalculer_sla(ticket)
                activity.log_changes(old, ticket, request.user)
                traites.append(ticket.id)

        elif operation == 'annuler':
            motif = (request.data.get('motif') or '').strip()
            for ticket in tickets:
                try:  # ACSV108 — même porte que l'action unitaire
                    self._annuler_ticket(ticket, request.user, motif)
                except ConflitEtat as exc:
                    echecs.append({'id': ticket.id, 'raison': str(exc)})
                else:
                    traites.append(ticket.id)

        return Response({
            'traites': traites, 'echecs': echecs,
            'nb_traites': len(traites), 'nb_echecs': len(echecs),
        })

    @extend_schema(responses=TicketActivitySerializer(many=True))
    @action(detail=True, methods=['get'], url_path='historique', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def historique(self, request, pk=None):
        ticket = self.get_object()
        return Response(
            TicketActivitySerializer(ticket.activites.all(), many=True).data)

    @extend_schema(
        parameters=[OpenApiParameter(
            'limit', ou_vide({'type': 'integer', 'minimum': 1}),
            required=False)],
        responses=_sch('SavSimilairesReponse', {
            'results': drf_serializers.ListField(child=drf_serializers.DictField())}))
    @action(detail=True, methods=['get'], url_path='similaires',
            pagination_class=None,  # ENF15 : liste calculée complète, jamais paginée
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def similaires(self, request, pk=None):
        """XSAV21 — Tickets RÉSOLUS similaires (même produit > même cause >
        similarité texte), pour le panneau « Résolutions similaires »."""
        from .selectors import tickets_similaires
        ticket = self.get_object()
        # ENF11 (api-fuzz) — ``limit`` : entier ≥ 1 ou 400 (jamais un repli muet).
        limit = entier_ou_400(request.query_params.get('limit'), 'limit',
                              defaut=5, mini=1)
        return Response({'results': tickets_similaires(ticket, limit=limit)})

    @extend_schema(responses=_sch('SavPiecesCompatiblesReponse', {
        'results': drf_serializers.ListField(child=drf_serializers.DictField())}))
    @action(detail=True, methods=['get'], url_path='pieces-compatibles',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def pieces_compatibles(self, request, pk=None):
        """XSAV25 — Pièces catalogue compatibles avec le produit de
        l'équipement lié à ce ticket, pour que le picker de pièces les
        propose EN PREMIER. Liste vide (jamais une erreur) si le ticket
        n'a pas d'équipement lié ou si aucune compatibilité n'est mappée."""
        from .selectors import pieces_compatibles as _pieces_compatibles
        ticket = self.get_object()
        if not ticket.equipement_id or not ticket.equipement.produit_id:
            return Response({'results': []})
        data = _pieces_compatibles(
            ticket.company, ticket.equipement.produit_id)
        return Response({'results': data})

    @extend_schema(
        methods=['GET'], request=None,
        responses=TicketActiviteAFaireSerializer(many=True))
    @extend_schema(
        methods=['POST'], request=TicketActiviteAFaireSerializer,
        responses={201: TicketActiviteAFaireSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='activites', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def activites(self, request, pk=None):
        """ZSAV3 — Activités planifiées à échéance du ticket. GET liste
        (triées par échéance), POST crée une nouvelle activité (société et
        ticket posés côté serveur)."""
        ticket = self.get_object()
        if request.method == 'GET':
            qs = ticket.activites_a_faire.select_related('assigne')
            return Response(
                TicketActiviteAFaireSerializer(qs, many=True).data)
        # ENF17 — la requête en contexte borne ``assigne`` à la société
        # (``same_company_fields``) : un id d'ailleurs = un id absent (400).
        serializer = TicketActiviteAFaireSerializer(
            data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        assigne = serializer.validated_data.get('assigne')
        if assigne is not None and assigne.company_id != ticket.company_id:
            return Response(
                {'assigne': 'Utilisateur inconnu.'}, status=400)
        instance = serializer.save(
            company=ticket.company, ticket=ticket,
            created_by=request.user)
        return Response(
            TicketActiviteAFaireSerializer(instance).data,
            status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses=TicketActiviteAFaireSerializer,
                   parameters=[OpenApiParameter('activite_id', OpenApiTypes.INT, OpenApiParameter.PATH)])
    @action(detail=True, methods=['post'],
            url_path=r'activites/(?P<activite_id>[^/.]+)/cocher',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def cocher_activite(self, request, pk=None, activite_id=None):
        """ZSAV3 — Marque une activité à faire comme faite (idempotent)."""
        ticket = self.get_object()
        try:
            act = ticket.activites_a_faire.get(pk=activite_id)
        except (TicketActiviteAFaire.DoesNotExist, ValueError):
            return Response({'detail': 'Activité introuvable.'}, status=404)
        if not act.fait:
            act.fait = True
            act.fait_le = timezone.now()
            act.save(update_fields=['fait', 'fait_le'])
        return Response(TicketActiviteAFaireSerializer(act).data)

    @extend_schema(
        request=_SCHEMA_NOTER, extensions=_CORPS_NOTER,
        responses={201: TicketActivitySerializer})
    @action(detail=True, methods=['post'], url_path='noter',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def noter(self, request, pk=None):
        """Ajoute une note au chatter du ticket.

        XSAV23 — ``reponse_type_id`` (optionnel) insère en un clic le corps
        d'une réponse type (macro), placeholders whitelistés rendus
        (``{client}{reference}{technicien}{date}``) ; ``body`` explicite,
        s'il est fourni, est utilisé TEL QUEL en plus/à la place (le body
        gagne si les deux sont fournis — la macro reste une aide au
        pré-remplissage, pas une contrainte). Si la macro porte un
        ``nouveau_statut``, il est appliqué au ticket (idempotent : ignoré
        si le ticket est déjà dans ce statut)."""
        ticket = self.get_object()
        corps = _valider_corps(_SCHEMA_NOTER, request.data)
        body = (corps.get('body') or '').strip()
        reponse_type_id = corps.get('reponse_type_id')
        statut_macro = None

        if not body and reponse_type_id:
            try:
                macro = ReponseType.objects.get(
                    pk=reponse_type_id, company=ticket.company)
            except ReponseType.DoesNotExist:
                raise NotFound('Réponse type introuvable.')
            # NTSRV34 — une macro restreinte à d'autres canaux n'est pas
            # seulement masquée du sélecteur : elle est refusée côté serveur
            # (une macro SANS restriction reste acceptée partout — défaut).
            canal_ticket = ReponseType.canal_de_ticket(ticket)
            if not macro.autorise_canal(canal_ticket):
                raise ConflitEtat(  # état du ticket (canal), pas la forme du corps
                    {'detail': 'Cette réponse type n\'est pas autorisée sur '
                               'le canal de ce ticket.'})
            body = macro.rendu(
                client=str(ticket.client) if ticket.client_id else '',
                reference=ticket.reference,
                technicien=getattr(
                    ticket.technicien_responsable, 'username', ''),
                date=timezone.localdate().strftime('%d/%m/%Y'),
            ).strip()
            if macro.nouveau_statut and ticket.statut != macro.nouveau_statut:
                statut_macro = macro.nouveau_statut

        if not body:
            return Response({'body': 'Note vide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if statut_macro:
            # ASAV13 — le statut d'une macro passe par LE service gardé
            # (graphe, YSERV2, effets complets d'ASAV12) ; un refus renvoie
            # 409 (l'état du ticket s'oppose, la requête est bien formée) SANS
            # note ni changement de statut.
            try:
                sav_services.appliquer_transition_ticket(
                    ticket, statut_macro, request.user, request=request)
            except sav_services.TransitionTicketRefusee as exc:
                return Response(exc.detail, status=status.HTTP_409_CONFLICT)
        # NTPRT12 — opt-in EXPLICITE : sans `visible_client` vrai dans le
        # corps, la note reste interne et le portail client ne la voit jamais.
        visible_client = bool(corps.get('visible_client'))
        act = activity.log_note(
            ticket, request.user, body, visible_client=visible_client)
        # ASAV19 — une note VISIBLE CLIENT est une réponse au client ; une
        # note interne ne l'est pas.
        if visible_client:
            sav_services.poser_premiere_reponse(ticket)
        # ZSAV9 — notifie les suiveurs du ticket (jamais l'auteur de la note).
        from apps.notifications.types_evenements import EventType
        sav_services.notify_followers(
            ticket, event_type=EventType.SAV_TICKET_FOLLOWED_UPDATE,
            title=f'Nouvelle note — {ticket.reference}',
            body=body, link=LIEN_TICKET.format(ticket.pk),
            exclude_user=request.user)
        return Response(TicketActivitySerializer(act).data,
                        status=status.HTTP_201_CREATED)

    @extend_schema(request=_SCHEMA_ANNULER)
    @action(detail=True, methods=['post'], url_path='annuler',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def annuler(self, request, pk=None):
        """Annule le ticket (DRAPEAU avec motif — pas une étape)."""
        ticket = self.get_object()
        self._annuler_ticket(ticket, request.user, (
            _valider_corps(_SCHEMA_ANNULER, request.data).get('motif') or '').strip())
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    def _annuler_ticket(self, ticket, user, motif):
        # ACSV108 — porte unique de l'annulation (unitaire et en lot).
        if ticket.annule:
            return
        if ticket.prets_equipement.filter(statut='en_cours').exists():
            raise ConflitEtat(  # ACSV67
                "Impossible d'annuler : un pr\u00eat d'\u00e9quipement est "
                'encore en cours (retournez-le d\u0027abord).')
        ticket.annule, ticket.motif_annulation = True, motif or None
        ticket.reprendre_apres_attente()
        ticket.save(update_fields=[
            'annule', 'motif_annulation', *_CHAMPS_PAUSE])
        activity.log_note(
            ticket, user, f"Ticket annulé{(' : ' + motif) if motif else ''}")
        from apps.installations.services import annuler_interventions_du_ticket  # ACSV65
        annuler_interventions_du_ticket(ticket.pk, user, f'Ticket {ticket.reference} annulé')

    @extend_schema(request=None)
    @action(detail=True, methods=['post'], url_path='reactiver',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def reactiver(self, request, pk=None):
        ticket = self.get_object()
        if ticket.annule:
            ticket.annule = False
            ticket.motif_annulation = None
            ticket.reprendre_apres_attente()
            ticket.save(update_fields=[
                'annule', 'motif_annulation', *_CHAMPS_PAUSE])
            activity.log_note(ticket, request.user, "Ticket réactivé")
            from apps.installations.services import reactiver_interventions_du_ticket  # ACSV65
            reactiver_interventions_du_ticket(ticket.pk, request.user)
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=None, responses=_sch('SavSuivreReponse', {
        'suivi': drf_serializers.BooleanField()}))
    @action(detail=True, methods=['post'], url_path='suivre',
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def suivre(self, request, pk=None):
        """ZSAV9 — S'abonner aux notifications de ce ticket (idempotent)."""
        ticket = self.get_object()
        TicketFollower.objects.get_or_create(
            company=ticket.company, ticket=ticket, user=request.user)
        return Response({'suivi': True})

    @suivre.mapping.delete
    @extend_schema(request=None, responses={200: _sch('SavNePlusSuivreReponse', {
        'suivi': drf_serializers.BooleanField()})})
    def ne_plus_suivre(self, request, pk=None):
        """ZSAV9 — Se désabonner des notifications de ce ticket (idempotent)."""
        ticket = self.get_object()
        TicketFollower.objects.filter(
            ticket=ticket, user=request.user).delete()
        return Response({'suivi': False})

    @extend_schema(request=SavPremierReponseRequete)
    @action(detail=True, methods=['post'], url_path='premier-reponse',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def premier_reponse(self, request, pk=None):
        """FG81 — Enregistre la date de première réponse (horloge de réponse SLA).

        Idempotent : si déjà posée, renvoie la valeur existante. La date peut
        être fournie en body (`at` ISO8601) sinon utilise now()."""
        ticket = self.get_object()
        # ENF11 (api-fuzz) — corps validé par son schéma (``at`` illisible → 400),
        # même quand la date est déjà posée.
        at_corps = SavPremierReponseRequete().run_validation(request.data).get('at')
        if ticket.date_premiere_reponse is None:
            at = at_corps or timezone.now()
            sav_services.poser_premiere_reponse(ticket, at)
            activity.log_note(
                ticket, request.user,
                f'Première réponse enregistrée le {at.strftime("%d/%m/%Y %H:%M")}')
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=SavReaffecterEquipeRequete)
    @action(detail=True, methods=['post'], url_path='reaffecter-equipe',
            # ASEC50 / D-ASEC-4 — réaffecter l'équipe exige ``sav_reassign``.
            permission_classes=[HasPermissionOrLegacy('sav_gerer'),
                                DroitDeLaGrille('sav_reassign')])
    def reaffecter_equipe(self, request, pk=None):
        """NTSRV8 — Réaffecte le ticket à une autre équipe de maintenance.

        SEUL chemin d'écriture du débordement : la file d'attente
        (``sav/file-attente/``) ne fait que PROPOSER — elle ne réaffecte
        jamais en silence. ``equipe: null`` détache le ticket de son équipe."""
        ticket = self.get_object()

        entree = SavReaffecterEquipeRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        corps = entree.validated_data
        equipe_id = corps.get('equipe', corps.get('equipe_id'))
        equipe = None
        if equipe_id is not None:
            equipe = EquipeMaintenance.objects.filter(
                pk=equipe_id, company=request.user.company).first()
            if equipe is None:
                return Response({'equipe': 'Équipe inconnue.'}, status=404)  # ENF11 : id inconnu
        try:
            sav_services.reaffecter_equipe(ticket, equipe, user=request.user)
        except ValueError as exc:
            champ, _, detail = str(exc).partition(': ')
            return Response({champ: detail or str(exc)}, status=400)
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(
        request=_SCHEMA_LOG_APPEL,
        responses={201: _sch('SavLogAppelReponse', {
            'id': drf_serializers.IntegerField(),
            'kind': _CharF(),
            'body': _CharF(),
            'issue': _CharF(allow_blank=True, allow_null=True),
            'duree_minutes': drf_serializers.IntegerField(allow_null=True),
            'created_at': drf_serializers.DateTimeField(),
        })})
    @action(detail=True, methods=['post'], url_path='log-appel',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def log_appel(self, request, pk=None):
        """NTSRV5 — Enregistre un APPEL SAV au chatter (durée, notes, issue).

        Trace MANUELLE structurée — aucune intégration PBX dans ce lot (elle
        exigerait un fournisseur tiers, GATED). La liste d'issues est celle
        de ``crm.LeadActivity`` (joint / non joint / à rappeler / refus /
        intéressé). Erreurs en français, nommant le champ fautif."""
        ticket = self.get_object()
        corps_appel = _valider_corps(_SCHEMA_LOG_APPEL, request.data)
        issue = (corps_appel.get('issue') or '').strip()
        duree = corps_appel.get('duree_minutes')
        notes = (corps_appel.get('notes') or '').strip()[:4000]
        libelle = dict(TicketActivity.OUTCOMES).get(issue, issue)
        corps = 'Appel téléphonique'
        if duree is not None:
            corps += f' — {duree} min'
        if issue:
            corps += f' — issue : {libelle}'
        if notes:
            corps += f'\n\n{notes}'

        entree = activity.log_appel(
            ticket, request.user, corps, outcome=issue, duree_minutes=duree)
        # ASAV19 — un appel journalisé (hors « non joint ») est une réponse
        # réelle au client : pose la première réponse (une seule fois).
        if issue != 'non_joint':
            sav_services.poser_premiere_reponse(ticket)
        return Response({
            'id': entree.pk, 'kind': entree.kind, 'body': sans_montant(entree.body, None, entree, 'body'),
            'issue': entree.outcome, 'duree_minutes': entree.duree_minutes,
            'created_at': entree.created_at,
        }, status=201)

    @extend_schema(
        request=SavRepondreEmailRequete,
        responses={201: _sch('SavRepondreEmailReponse', {
            'id': drf_serializers.IntegerField(),
            'message_id': _CharF(allow_blank=True, allow_null=True),
            'thread_root': _CharF(allow_blank=True, allow_null=True),
            'destinataire': _CharF(allow_blank=True, allow_null=True),
            'sujet': _CharF(allow_blank=True, allow_null=True),
        })})
    @action(detail=True, methods=['post'], url_path='repondre-email',
            permission_classes=[
                HasPermissionOrLegacy('sav_repondre_client_externe')])
    def repondre_email(self, request, pk=None):
        """NTSRV1 — Répond au client par e-mail DEPUIS le ticket.

        NTSRV40 — écrire AU CLIENT est un geste distinct de « travailler le
        ticket » : la garde est ``sav_repondre_client_externe``, pas
        ``sav_gerer``. Un agent en formation garde l'assignation et les notes
        INTERNES (``noter``) mais ne peut rien envoyer à l'extérieur. Le code
        est accordé par défaut à tous les rôles système qui portaient déjà
        ``sav_gerer`` : aucun accès existant n'est retiré. Le futur envoi
        WhatsApp (NTSRV3) devra porter la MÊME garde.

        Le message sortant reprend les en-têtes de fil (``In-Reply-To`` /
        ``References``) du dernier e-mail entrant : la réponse du client
        revient sur le MÊME ticket. Sans clé fournisseur configurée, l'envoi
        retombe sur le backend console (no-op réseau silencieux) — le fil est
        journalisé dans tous les cas."""
        ticket = self.get_object()

        entree = SavRepondreEmailRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        corps = entree.validated_data
        try:
            ligne = sav_services.repondre_par_email(
                ticket,
                corps=corps['corps'],
                sujet=(corps.get('sujet') or '').strip(),
                destinataire=(corps.get('destinataire') or '').strip(),
                user=request.user)
        except ValueError as exc:
            champ, _, detail = str(exc).partition(': ')
            # api-fuzz #1377 — e-mail non configuré : l'état du serveur s'oppose
            # à un corps conforme → 409 (ENF11) ; un autre refus garde son 400.
            code = 409 if isinstance(exc, sav_services.EmailNonConfigure) else 400
            return Response({champ: detail or str(exc)}, status=code)
        # ASAV19 — un e-mail envoyé au client pose la première réponse.
        sav_services.poser_premiere_reponse(ticket)
        return Response({
            'id': ligne.pk, 'message_id': ligne.message_id,
            'thread_root': ligne.thread_root,
            'destinataire': ligne.destinataire, 'sujet': ligne.sujet,
        }, status=201)

    @extend_schema(responses=_sch('SavEmailLigne', {
        'id': drf_serializers.IntegerField(),
        'direction': _CharF(),
        'message_id': _CharF(allow_blank=True, allow_null=True),
        'thread_root': _CharF(allow_blank=True, allow_null=True),
        'expediteur': _CharF(allow_blank=True, allow_null=True),
        'destinataire': _CharF(allow_blank=True, allow_null=True),
        'sujet': _CharF(allow_blank=True, allow_null=True),
        'corps': _CharF(allow_blank=True, allow_null=True),
        'date_reception': drf_serializers.DateTimeField(allow_null=True),
    }, many=True))
    @action(detail=True, methods=['get'], url_path='emails', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def emails(self, request, pk=None):
        """NTSRV1 — Fil e-mail complet du ticket (entrants + sortants),
        ordonné du plus ancien au plus récent. Aucun champ interne (coût,
        prix d'achat) n'y figure."""
        ticket = self.get_object()
        lignes = ticket.emails.all().order_by('date_reception', 'id')
        return Response([{
            'id': ligne.pk, 'direction': ligne.direction,
            'message_id': ligne.message_id, 'thread_root': ligne.thread_root,
            'expediteur': ligne.expediteur, 'destinataire': ligne.destinataire,
            'sujet': sans_montant(ligne.sujet, None, ligne, 'sujet'),
            'corps': sans_montant(ligne.corps_brut, None, ligne, 'corps_brut'),
            'date_reception': ligne.date_reception,
        } for ligne in lignes])

    @extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    @action(detail=True, methods=['get'], url_path='rapport-pdf',
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def rapport_pdf(self, request, pk=None):
        """Rapport d'intervention SAV (N45) — PDF régénéré à la demande.

        Aucun prix d'achat / marge n'y figure. Disponible sur tout ticket."""
        ticket = self.get_object()
        pdf_bytes = rapport_intervention_pdf(ticket, demandeur=request.user)
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = (
            f'attachment; filename="rapport-intervention-{ticket.reference}.pdf"')
        return resp

    @extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    @action(detail=True, methods=['get'], url_path='fiche-pdf',
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def fiche_pdf(self, request, pk=None):
        """NTSRV28 — Fiche de synthèse INTERNE du ticket (PDF WeasyPrint).

        Historique complet (chatter), feuille de maintenance, cause/remède,
        pièces utilisées et signature client si présente. Destinée au
        classeur d'intervention et à la transmission assurance/garantie —
        JAMAIS un document commercial : aucun prix d'achat, aucune marge,
        aucun coût interne n'y figure (verrouillé par un test)."""
        ticket = self.get_object()
        pdf_bytes = fiche_synthese_ticket_pdf(ticket)
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = (
            f'attachment; filename="fiche-ticket-{ticket.reference}.pdf"')
        return resp

    @extend_schema(
        methods=['GET'], request=None,
        responses=PieceConsommeeSerializer(many=True))
    @extend_schema(
        methods=['POST'],
        request=_SCHEMA_PIECE_CONSOMMEE,
        responses={201: PieceConsommeeSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='pieces', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_gerer'),
                                DroitDeLaGrille('stock_mouvement', champ='decrement')])
    def pieces(self, request, pk=None):
        """N46 — pièces consommées sur le ticket. GET liste, POST ajoute.

        Sur ajout, `decrement` (vrai) décrémente le stock (MouvementStock
        SORTIE, jamais en double). Les prix d'achat restent internes : ils
        n'apparaissent jamais ici ni sur le rapport d'intervention."""
        ticket = self.get_object()
        if request.method == 'GET':
            qs = ticket.pieces.select_related('produit')
            return Response(PieceConsommeeSerializer(qs, many=True).data)

        # ACNC26 — pose rejouable : même Idempotency-Key => une seule pièce.
        def _poser():
            from apps.stock.selectors import (
                get_produit_or_raise, produit_does_not_exist,
            )
            from apps.stock.services import (
                mouvement_type_sortie, record_stock_movement,
            )
            corps = _valider_corps(_SCHEMA_PIECE_CONSOMMEE, request.data)
            quantite = corps.get('quantite', Decimal('1'))
            try:
                produit = get_produit_or_raise(ticket.company, corps['produit'])
            except (produit_does_not_exist(), ValueError, TypeError):
                return Response({'detail': 'Produit inconnu.'}, status=404)
            decrement = bool(corps.get('decrement'))
            with transaction.atomic():
                if decrement:
                    # ACSV52 - verrou de ligne AVANT la lecture du stock (deux
                    # poses concurrentes ne lisent plus la meme valeur) ; ERR80 -
                    # garde plancher : ne jamais piloter le stock en negatif ;
                    # ASTK248 - la part en quarantaine n'est jamais prelevee.
                    from apps.stock.services import verrouiller_produit
                    from apps.stock.services_wms import exiger_hors_quarantaine
                    from apps.stock.erreurs_achats import EtatIncompatible
                    produit = verrouiller_produit(produit.pk)
                    if quantite > produit.quantite_stock:
                        return Response(
                            {'detail': 'Stock insuffisant : '
                             f'{produit.quantite_stock} en main, {quantite} demandé(s).'},
                            status=status.HTTP_409_CONFLICT)  # ENF11 : état du stock
                    try:
                        exiger_hors_quarantaine(ticket.company, produit, quantite)
                    except EtatIncompatible as exc:
                        raise ConflitEtat(str(exc)) from exc
                piece = PieceConsommee.objects.create(
                    company=ticket.company, ticket=ticket, produit=produit,
                    quantite=quantite, created_by=request.user)
                if decrement:
                    try:
                        record_stock_movement(
                            company=ticket.company, produit=produit,
                            type_mouvement=mouvement_type_sortie(),
                            quantite=quantite, quantite_avant=produit.quantite_stock,
                            quantite_apres=produit.quantite_stock - quantite,
                            reference=ticket.reference,
                            note=f'Consommation SAV {ticket.reference}',
                            created_by=request.user)
                    except ValidationError as exc:
                        # ERR-ENF11 : quantité conforme, le stock du produit se compte en unités entières.
                        raise ConflitEtat(exc.detail) from exc
                    piece.stock_decremente = True
                    piece.save(update_fields=['stock_decremente'])
                # L310 — journaliser l'ajout (et le décrément éventuel) à l'Historique.
                activity.log_note(
                    ticket, request.user,
                    f'Pièce {produit.nom} ×{quantite} consommée'
                    + (' (stock −)' if decrement else ''))
            return Response(
                PieceConsommeeSerializer(piece).data, status=201)
        return self._avec_idempotence(request, _poser, suffixe='pieces')

    @extend_schema(request=None, responses={204: None},
                   parameters=[OpenApiParameter('piece_id', OpenApiTypes.INT, OpenApiParameter.PATH)])
    @action(detail=True, methods=['delete'],
            url_path=r'pieces/(?P<piece_id>[^/.]+)',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def supprimer_piece(self, request, pk=None, piece_id=None):
        """Retire une pièce du ticket ; si le stock avait été décrémenté, le
        ré-incrémente (MouvementStock ENTRÉE) pour rester cohérent."""
        ticket = self.get_object()
        from apps.stock.services import (
            mouvement_type_entree, record_stock_movement,
        )
        try:
            piece = ticket.pieces.select_related('produit').get(pk=piece_id)
        except (PieceConsommee.DoesNotExist, ValueError):
            return Response({'detail': 'Introuvable.'}, status=404)
        if piece.stock_decremente:  # ACSV62 / D-ACSV-3 : la remise est un mouvement
            garde = DroitDeLaGrille('stock_mouvement')()
            if not garde.has_permission(request, self):
                raise PermissionDenied(garde.message)
        with transaction.atomic():
            # ACNC26 — pièce relue SOUS VERROU : un retrait croisé de la même
            # pièce attend, la retrouve supprimée et rend 404 (une seule ENTRÉE).
            piece = PieceConsommee.objects.select_for_update().filter(
                pk=piece.pk, ticket=ticket).first()
            if piece is None:
                return Response({'detail': 'Introuvable.'}, status=404)
            if piece.stock_decremente:
                from apps.stock.services import verrouiller_produit
                produit = verrouiller_produit(piece.produit_id)  # ACSV52
                qte_avant = produit.quantite_stock
                qte_apres = qte_avant + piece.quantite
                record_stock_movement(
                    company=ticket.company, produit=produit,
                    type_mouvement=mouvement_type_entree(),
                    quantite=piece.quantite, quantite_avant=qte_avant,
                    quantite_apres=qte_apres, reference=ticket.reference,
                    note=f'Annulation pièce SAV {ticket.reference}',
                    created_by=request.user)
            # L310 — journaliser le retrait (et la ré-incrémentation éventuelle).
            suffixe = ' (stock +)' if piece.stock_decremente else ''
            nom = getattr(piece.produit, 'nom', '?')
            qte = piece.quantite
            activity.log_note(
                ticket, request.user,
                f'Pièce {nom} ×{qte} retirée{suffixe}')
            piece.delete()
        return Response(status=204)

    @extend_schema(
        methods=['GET'], request=None,
        responses=PieceRetireeSerializer(many=True))
    @extend_schema(
        methods=['POST'],
        request=_SCHEMA_PIECE_RETIREE, extensions=CORPS_PIECE_RETIREE,
        responses={201: PieceRetireeSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='pieces-retirees', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_gerer'),
                                DroitDeLaGrille('stock_mouvement', operation='stock_occasion',
                                                cle='destination')])
    def pieces_retirees(self, request, pk=None):
        """XMFG10 — pièces RETIRÉES du ticket (onduleur remplacé, pompe HS…).

        GET liste, POST trace un retrait avec sa `destination` (rebut /
        retour_fournisseur / stock_occasion) via `services.retirer_piece`."""
        ticket = self.get_object()
        if request.method == 'GET':
            qs = ticket.pieces_retirees.select_related('produit')
            return Response(PieceRetireeSerializer(qs, many=True).data)
        from apps.stock.selectors import (
            get_produit_or_raise, produit_does_not_exist,
        )
        corps = _valider_corps(_SCHEMA_PIECE_RETIREE, request.data)
        quantite = corps.get('quantite', Decimal('1'))
        try:
            produit = get_produit_or_raise(ticket.company, corps['produit'])
        except (produit_does_not_exist(), ValueError, TypeError):
            return Response({'detail': 'Produit inconnu.'}, status=404)
        destination = corps.get('destination') or PieceRetiree.Destination.REBUT
        # ZMFG8 — typage opérationnel explicite (retrait/recyclage).
        operation = corps.get('operation') or PieceRetiree.Operation.RETRAIT
        numero_serie = (corps.get('numero_serie') or '').strip()
        # ASAV9 — ``serie_neuve`` (optionnel) : l'appareil neuf entre au parc.
        serie_neuve = (corps.get('serie_neuve') or '').strip()
        if serie_neuve:
            from .models import Equipement
            if Equipement.objects.filter(
                    company=ticket.company,
                    numero_serie=serie_neuve).exists():
                return Response(
                    {'serie_neuve': ['Ce numéro de série est déjà au parc.']},
                    status=409)  # ENF11 : état du parc
            if (not numero_serie or not Equipement.objects.filter(
                    company=ticket.company,
                    numero_serie=numero_serie).exists()) and (
                    sav_services.equipement_vise(ticket, produit) is None):
                return Response(
                    {'serie_neuve': ["Le numéro de série de l'appareil "
                                     'remplacé doit exister au parc.']},
                    status=409)  # ENF11 : état du parc
        equipement_neuf = None
        try:
            with transaction.atomic(), refus_stock_en_conflit():
                piece = sav_services.retirer_piece(
                    company=ticket.company, ticket=ticket, produit=produit,
                    quantite=quantite, numero_serie=numero_serie,
                    destination=destination, operation=operation,
                    user=request.user)
                if serie_neuve and piece.equipement_remplace is not None:
                    produit_neuf = produit
                    if corps.get('produit_neuf'):
                        try:
                            produit_neuf = get_produit_or_raise(
                                ticket.company, corps['produit_neuf'])
                        except (produit_does_not_exist(), ValueError,
                                TypeError):
                            raise _ProduitNeufInconnu()
                    equipement_neuf = sav_services.remplacer_equipement(
                        ticket=ticket, ancien=piece.equipement_remplace,
                        produit_neuf=produit_neuf, serie_neuve=serie_neuve,
                        date_pose=timezone.localdate(), user=request.user)
        except _ProduitNeufInconnu:
            return Response({'produit_neuf': ['Produit inconnu.']},
                            status=404)
        except sav_services.SerieNeuveDejaAuParcError as exc:
            return Response({'serie_neuve': [str(exc)]}, status=400)
        except sav_services.OperationDestinationIncoherenteError as exc:
            return Response({'detail': str(exc)}, status=400)
        # ASAV8 — retrait borné au périmètre du ticket, une fois par équipement.
        except sav_services.RetraitHorsPerimetreError as exc:
            return Response({'numero_serie': [str(exc)]}, status=400)
        except sav_services.RetraitProduitIncoherentError as exc:
            return Response({'produit': [str(exc)]}, status=400)
        except sav_services.EquipementDejaRemplaceError as exc:
            return Response({'detail': str(exc)}, status=409)
        suffixe = {
            PieceRetiree.Destination.STOCK_OCCASION: ' (stock occasion +)',
            PieceRetiree.Destination.RETOUR_FOURNISSEUR: ' (RMA)',
            PieceRetiree.Destination.REBUT: ' (rebut)',
        }.get(destination, '')
        activity.log_note(
            ticket, request.user,
            f'Pièce {produit.nom} ×{quantite} retirée{suffixe}')
        data = dict(PieceRetireeSerializer(piece).data)
        data['equipement_neuf'] = equipement_neuf_resume(equipement_neuf)
        return Response(data, status=201)

    @extend_schema(responses=_sch('SavPiecesUnifiees', {}, extra=True))
    @action(detail=True, methods=['get'], url_path='pieces-unifiees',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def pieces_unifiees(self, request, pk=None):
        """ZMFG8 — Affichage unifié Ajout/Retrait/Recyclage des pièces du
        ticket (`PieceConsommee` + `PieceRetiree`), avec sous-totaux."""
        from .selectors import pieces_unifiees as _pieces_unifiees

        ticket = self.get_object()
        return Response(_pieces_unifiees(ticket))

    @extend_schema(
        request=SavFacturerRequete,
        responses={201: _sch('SavFacturerReponseA', {
            'facture_id': drf_serializers.IntegerField(),
            'facture_reference': _CharF(),
            'couverture': _CharF(),
            'sous_garantie': drf_serializers.BooleanField(),
        })})
    @action(detail=True, methods=['post'], url_path='generer-facture',
            permission_classes=[HasPermissionOrLegacy('sav_gerer'),
                                DroitDeLaGrille('ventes_creer')])
    def generer_facture(self, request, pk=None):
        """XFSM1 — génère une facture BROUILLON depuis un ticket SAV hors
        garantie : lignes pièces (PieceConsommee, prix de vente catalogue) +
        ligne main-d'œuvre (heures_main_oeuvre × taux_horaire_sav société).

        Un ticket sous garantie (calculé ou couvert par un contrat actif)
        génère les mêmes lignes mais à 0 DH, marquées « couvert ». Idempotent
        (réutilise ``facture_id_ext`` si déjà posé) — jamais de double
        facture. Facture = PDF legacy (jamais /proposal, réservé aux devis
        client-facing — règle #4 CLAUDE.md)."""
        # ASAV2 — alias de ``facturer`` : même service de décision.
        return self._facturer_ticket(request, self.get_object())

    @extend_schema(
        request=SavFacturerRequete,
        responses={201: _sch('SavFacturerReponseB', {
            'facture_id': drf_serializers.IntegerField(),
            'facture_reference': _CharF(),
            'couverture': _CharF(),
            'sous_garantie': drf_serializers.BooleanField(),
        })})
    @action(detail=True, methods=['post'], url_path='facturer',
            permission_classes=[HasPermissionOrLegacy('sav_gerer'),
                                DroitDeLaGrille('ventes_creer')])
    def facturer(self, request, pk=None):
        """XCTR4 — Facture CE ticket selon le routage de couverture calculé
        (garantie/contrat de maintenance/facturable).

        POST /sav/tickets/{id}/facturer/

        Réutilise EXACTEMENT ``generer_facture_ticket_sav`` (XFSM1) : garantie
        et contrat (avec quota non épuisé) produisent une facture à 0 DH
        (« couvert »), facturable produit la facture réelle au prix de vente
        catalogue (jamais ``prix_achat`` — pièces au prix VENTE uniquement).
        Idempotent (réutilise ``facture_id_ext`` si déjà posé). Renvoie aussi
        la couverture retenue pour cette facturation."""
        return self._facturer_ticket(request, self.get_object())

    def _facturer_ticket(self, request, ticket):
        """ASAV2 — corps commun de ``facturer`` et ``generer-facture`` : la
        décision « qui paie » vient de ``services.decision_facturation``."""
        from apps.ventes.services import generer_facture_ticket_sav

        # XFSM15 — récidive : refus 403 sans ``override`` d'un responsable.
        # ENF11 (api-fuzz) — ``override`` validé (vrai booléen JSON ou absent).
        override = SavFacturerRequete().run_validation(request.data).get(
            'override', False)
        decision = sav_services.decision_facturation(ticket, request.user, override)
        if decision['refuse']:
            return Response({'detail': decision['detail']},
                            status=decision['http'])
        couverture = decision['couverture']
        sous_garantie = decision['couvert']
        from apps.installations.selectors import consommations_appliquees_du_ticket
        pieces = list(ticket.pieces.select_related('produit')) + (  # ACSV53 — F11 appliquée
            consommations_appliquees_du_ticket(ticket.company, ticket.id))
        facture = generer_facture_ticket_sav(
            ticket=ticket, sous_garantie=sous_garantie, pieces=pieces,
            user=request.user)
        activity.log_note(
            ticket, request.user,
            f'Facture {facture.reference} générée depuis le ticket '
            f'(couverture : {couverture}).')
        return Response({
            'facture_id': facture.id,
            'facture_reference': facture.reference,
            'couverture': couverture,
            'sous_garantie': sous_garantie,
        }, status=201)

    @extend_schema(
        request=_SCHEMA_PLANIFIER_INTERVENTION,
        responses={201: _sch('SavPlanifierInterventionReponse', {
            'intervention_id': drf_serializers.IntegerField(),
            'ticket_statut': _CharF(),
        })})
    @action(detail=True, methods=['post'], url_path='planifier-intervention',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def planifier_intervention(self, request, pk=None):
        """YSERV2 — crée une Intervention pré-remplie (apps.installations)
        depuis ce ticket, EN UN CLIC, et passe le ticket en PLANIFIE.

        POST /sav/tickets/{id}/planifier-intervention/
        body optionnel : {type_intervention: 'depanning'|'controle'|...}

        Refuse proprement (400) si le ticket n'a pas de chantier lié — rien
        à planifier sans installation. Écrit via
        ``apps.installations.services`` (frontière cross-app, jamais un
        import du modèle ``Intervention``)."""
        ticket = self.get_object()
        corps = _valider_corps(_SCHEMA_PLANIFIER_INTERVENTION, request.data)
        from apps.installations.services import (
            TicketSansInstallationError, creer_intervention_depuis_ticket,
        )
        try:
            interv = creer_intervention_depuis_ticket(
                ticket=ticket, user=request.user, company=ticket.company,
                type_intervention=corps.get('type_intervention'))
        except TicketSansInstallationError as exc:
            raise ConflitEtat(str(exc))
        # AUD514 — le passage NOUVEAU → PLANIFIE passe par la machine d'états
        # gardée (``machine_etats``), plus par une écriture directe qui
        # court-circuitait le graphe. La transition est dans le graphe normal ;
        # un refus (statut inattendu) laisse simplement le ticket en l'état —
        # l'intervention, elle, est déjà créée.
        if ticket.statut == Ticket.Statut.NOUVEAU:
            # ASAV12 — même service unique que les actions de statut.
            try:
                sav_services.appliquer_transition_ticket(
                    ticket, Ticket.Statut.PLANIFIE, request.user,
                    request=request)
            except sav_services.TransitionTicketRefusee:
                import logging
                logging.getLogger(__name__).warning(
                    'sav: planifier_intervention — transition NOUVEAU → '
                    'PLANIFIE refusée sur le ticket #%s', ticket.pk)
        activity.log_note(
            ticket, request.user,
            f'Intervention #{interv.id} planifiée depuis le ticket.')
        return Response({
            'intervention_id': interv.id,
            'ticket_statut': ticket.statut,
        }, status=201)

    @extend_schema(
        methods=['GET'], request=None,
        responses=PretEquipementSerializer(many=True))
    @extend_schema(
        methods=['POST'],
        request=_SCHEMA_PRET_EQUIPEMENT,
        responses={201: PretEquipementSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='prets-equipement', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_gerer'),
                                DroitDeLaGrille('stock_mouvement', champ='produit')])
    def prets_equipement(self, request, pk=None):
        """XSAV27 — prêt/échange anticipé d'équipement (loaner). GET liste,
        POST sort une unité du stock immédiatement (`services.
        creer_pret_equipement`, jamais de stock négatif)."""
        ticket = self.get_object()
        if request.method == 'GET':
            qs = ticket.prets_equipement.select_related('produit')
            return Response(PretEquipementSerializer(qs, many=True).data)
        from apps.stock.selectors import (
            get_produit_or_raise, produit_does_not_exist,
        )
        corps = _valider_corps(_SCHEMA_PRET_EQUIPEMENT, request.data)
        try:
            produit = get_produit_or_raise(ticket.company, corps['produit'])
        except (produit_does_not_exist(), ValueError, TypeError):
            return Response({'detail': 'Produit inconnu.'}, status=404)
        date_sortie = corps.get('date_sortie') or timezone.localdate()
        date_retour_prevue = corps.get('date_retour_prevue')
        numero_serie = (corps.get('numero_serie') or '').strip()
        try:
            with transaction.atomic():
                pret = sav_services.creer_pret_equipement(
                    company=ticket.company, ticket=ticket, produit=produit,
                    numero_serie=numero_serie, date_sortie=date_sortie,
                    date_retour_prevue=date_retour_prevue, user=request.user)
        except sav_services.PretEquipementError as exc:
            return Response({'detail': str(exc)}, status=409)  # ENF11 : stock insuffisant = état
        activity.log_note(
            ticket, request.user,
            f'Prêt équipement {produit.nom} sorti (retour prévu : '
            f'{date_retour_prevue or "non renseigné"}).')
        return Response(PretEquipementSerializer(pret).data, status=201)

    @extend_schema(
        request=_sch('SavRetournerPretRequete', {
            'date_retour_reelle': drf_serializers.DateField(required=False)}),
        parameters=[OpenApiParameter('pret_id', OpenApiTypes.INT, OpenApiParameter.PATH)],  # ENF11 — PK entière
        responses=PretEquipementSerializer)
    @action(detail=True, methods=['post'],
            url_path=r'prets-equipement/(?P<pret_id>[^/.]+)/retourner',
            permission_classes=[HasPermissionOrLegacy('sav_gerer'),
                                DroitDeLaGrille('stock_mouvement')])
    def retourner_pret(self, request, pk=None, pret_id=None):
        """XSAV27 — clôture un prêt : réintègre le stock (idempotent)."""
        ticket = self.get_object()
        from .models import PretEquipement
        try:
            pret = ticket.prets_equipement.select_related('produit').get(
                pk=pret_id)
        except (PretEquipement.DoesNotExist, ValueError, TypeError):
            return Response({'detail': 'Introuvable.'}, status=404)
        date_retour = (date_du_corps(exiger_objet(request.data), 'date_retour_reelle')
                       or timezone.localdate())
        with transaction.atomic():
            # ACNC27 — prêt relu SOUS VERROU : un retour croisé le retrouve
            # « retourné » et ne réintègre rien (une seule ENTRÉE).
            pret = PretEquipement.objects.select_for_update().get(pk=pret.pk)
            pret = sav_services.retourner_pret_equipement(
                pret=pret, date_retour_reelle=date_retour, user=request.user)
        activity.log_note(
            ticket, request.user,
            f'Prêt équipement {pret.produit.nom} retourné.')
        return Response(PretEquipementSerializer(pret).data, status=200)

    @extend_schema(responses=_sch('SavTriageIa', {}, extra=True))
    @action(detail=True, methods=['get'], url_path='triage-ia',
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def triage_ia(self, request, pk=None):
        """XSAV28 — triage IA du ticket (clé-gated, propose→confirme).
        Suggestions JAMAIS auto-appliquées : GET pur, rien n'est écrit sur le
        ticket. Sans GROQ_API_KEY, renvoie ``{'disponible': False}`` (200,
        comportement actuel byte-identique)."""
        from .services import suggerer_triage_ticket  # résolu par check_api_shapes
        ticket = self.get_object()
        result = suggerer_triage_ticket(
            company=ticket.company, description=ticket.description)
        return Response(result)

    @extend_schema(
        request=None,
        responses={200: _CreerLeadReponse, 201: _CreerLeadReponse})
    @action(detail=True, methods=['post'], url_path='creer-lead',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def creer_lead(self, request, pk=None):
        """ZSAV8 — convertit un ticket en opportunité CRM (upsell/
        remplacement). Écrit via `apps.crm.services.create_lead_depuis_ticket`
        (jamais un import direct des modèles crm). Idempotent : réutilise un
        lead OUVERT existant du même client plutôt que d'en créer un second."""
        ticket = self.get_object()
        from apps.crm.services import create_lead_depuis_ticket
        # Le contexte (référence + description du ticket, sans montant : ACHT1934)
        # est tracé sur le chatter du lead, attribué au SYSTÈME (user=None) : le
        # récepteur QJ7 ne fait PAS avancer le lead hors du stade NEW (ZSAV8).
        contexte = (
            f'Créé depuis le ticket SAV {ticket.reference}'
            + (f' : {defaut}' if (defaut := pour_document(ticket.description)) else ''))
        lead, created = create_lead_depuis_ticket(
            company=ticket.company, user=request.user, client=ticket.client,
            contexte=contexte)
        if ticket.lead_id_ext != lead.id:
            ticket.lead_id_ext = lead.id
            ticket.save(update_fields=['lead_id_ext'])
        suffixe = 'créé' if created else 'existant réutilisé'
        activity.log_note(
            ticket, request.user, f'Lead CRM #{lead.id} {suffixe}.')
        return Response(
            {'lead_id': lead.id, 'created': created},
            status=201 if created else 200)

    @extend_schema(
        methods=['GET'], request=None,
        responses=TicketChecklistItemSerializer(many=True))
    @extend_schema(
        methods=['POST'],
        request=_SCHEMA_CHECKLIST_INIT,
        responses={
            200: TicketChecklistItemSerializer(many=True),
            201: TicketChecklistItemSerializer(many=True)})
    @extend_schema(
        methods=['PATCH'],
        # Corps OBLIGATOIRE (sans corps, ``cle`` manque : 400 « conforme »).
        extensions={EXTENSION_CORPS_RESSERRE: {'required': ['cle']}},
        # Schéma brut : ``cle`` est OBLIGATOIRE (sans lui le composant « Patched »
        # annonçait tous les champs facultatifs alors que la vue exige ``cle``).
        request={'application/json': {
            'type': 'object', 'required': ['cle'], 'properties': {
                'cle': {'type': 'string', 'minLength': 1,
                        'pattern': MOTIF_NON_BLANC_SANS_NUL},
                'coche': {'type': 'boolean'},
                'note': {'type': 'string', 'nullable': True,
                         'pattern': MOTIF_SANS_NUL}}}},
        responses=TicketChecklistItemSerializer)
    @action(detail=True, methods=['get', 'post', 'patch'],
            url_path='checklist', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def checklist(self, request, pk=None):
        """FG82 — Checklist de visite de maintenance sur le ticket.

        GET : liste les items cochés/non cochés.
        POST : initialise depuis un template (body: {template_id: N}) ;
               idempotent (ne duplique pas si déjà initialisée).
        PATCH : met à jour un item (body: {cle: 'X', coche: true, note: '…'}).
        """
        ticket = self.get_object()
        if request.method == 'GET':
            items = ticket.checklist_items.order_by('ordre', 'cle')
            return Response(TicketChecklistItemSerializer(items, many=True).data)

        if request.method == 'POST':
            template_id = _valider_corps(
                _SCHEMA_CHECKLIST_INIT, request.data)['template_id']
            try:
                tmpl = MaintenanceChecklistTemplate.objects.get(
                    pk=template_id, company=ticket.company)
            except MaintenanceChecklistTemplate.DoesNotExist:
                return Response({'detail': 'Template introuvable.'}, status=404)
            created = 0
            for item in tmpl.items.filter(actif=True):
                _, is_new = TicketChecklistItem.objects.get_or_create(
                    ticket=ticket, cle=item.cle,
                    defaults={
                        'company': ticket.company,
                        'libelle': item.libelle,
                        'ordre': item.ordre,
                    })
                if is_new:
                    created += 1
            items = ticket.checklist_items.order_by('ordre', 'cle')
            return Response(TicketChecklistItemSerializer(items, many=True).data,
                            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

        # PATCH — mise à jour d'un item (corps validé : un tableau nu → 400).
        entree = SavChecklistMajRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        corps = entree.validated_data
        cle = corps.get('cle')
        if not cle:
            return Response({'detail': 'cle requis.'}, status=400)
        try:
            item = ticket.checklist_items.get(cle=cle)
        except TicketChecklistItem.DoesNotExist:
            return Response({'detail': 'Item introuvable.'}, status=409)  # ENF47 : refus d'état (ENF40)
        if 'coche' in corps:
            item.coche = corps['coche']
            if item.coche:
                item.coche_par = request.user
                item.date_coche = timezone.now()
            else:
                item.coche_par = None
                item.date_coche = None
        if 'note' in corps:
            textes_reserves.ecrire_note(item, corps['note'] or '', request)
        item.save()
        return Response(TicketChecklistItemSerializer(item).data)

    @extend_schema(methods=['GET'], request=None, responses={
        200: TicketWorksheetSerializer, 409: _sch('SavWorksheetRefus', {'detail': drf_serializers.CharField()})})
    @extend_schema(
        methods=['POST'],
        request=_sch('SavWorksheetInitRequete', {
            'modele_id': drf_serializers.IntegerField()}),
        responses={200: TicketWorksheetSerializer, 201: TicketWorksheetSerializer})
    @extend_schema(
        methods=['PATCH'],
        request=_sch('SavWorksheetMajRequete', {
            'valeurs': drf_serializers.DictField(required=False),
            'complete': drf_serializers.BooleanField(required=False),
        }),
        responses=TicketWorksheetSerializer)
    @action(detail=True, methods=['get', 'post', 'patch'],
            url_path='worksheet',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def worksheet(self, request, pk=None):
        """ZMFG6 — Feuille de maintenance (worksheet) remplie sur le ticket.

        GET : renvoie la feuille existante (404 si aucune).
        POST : crée la feuille depuis un modèle (body: {modele_id: N}) ;
               idempotent (renvoie l'existante si déjà créée, jamais deux
               feuilles sur le même ticket — OneToOne).
        PATCH : met à jour les valeurs (body: {valeurs: {...}}) et/ou
               marque complétée (body: {complete: true}) — refuse (400) si
               un champ requis du modèle manque encore.
        Gaté par ``SavSlaSettings.worksheets_maintenance_actifs`` (défaut
        OFF) : 409 tant que la société n'a pas activé la fonctionnalité."""
        ticket = self.get_object()
        sla = SavSlaSettings.get(ticket.company)
        if not sla.worksheets_maintenance_actifs:
            return Response(
                {'detail': 'Feuilles de maintenance non activées pour cette société.'},
                status=409)  # ENF50 : ticket existant, fonction éteinte = état (ENF40)

        if request.method == 'GET':
            worksheet = getattr(ticket, 'worksheet', None)
            if worksheet is None:
                return Response({'detail': 'Aucune feuille sur ce ticket.'}, status=404)
            return Response(TicketWorksheetSerializer(worksheet).data)

        if request.method == 'POST':
            existing = getattr(ticket, 'worksheet', None)
            if existing is not None:
                return Response(TicketWorksheetSerializer(existing).data, status=200)
            modele_id = request.data.get('modele_id')
            if not modele_id:
                return Response({'detail': 'modele_id requis.'}, status=400)
            try:
                modele = WorksheetMaintenanceModele.objects.get(
                    pk=modele_id, company=ticket.company)
            except WorksheetMaintenanceModele.DoesNotExist:
                return Response({'detail': 'Modèle introuvable.'}, status=404)
            worksheet = TicketWorksheet.objects.create(
                company=ticket.company, ticket=ticket, modele=modele)
            return Response(
                TicketWorksheetSerializer(worksheet).data, status=201)

        # PATCH — mise à jour des valeurs / complétion.
        worksheet = getattr(ticket, 'worksheet', None)
        if worksheet is None:
            return Response({'detail': 'Aucune feuille sur ce ticket.'}, status=404)
        if 'valeurs' in request.data:
            textes_reserves.ecrire_valeurs(worksheet, request.data['valeurs'] or {}, request)
        if request.data.get('complete'):
            try:
                worksheet.marquer_complete(request.user)
            except ValueError as exc:
                return Response({'detail': str(exc)}, status=400)
        return Response(TicketWorksheetSerializer(worksheet).data)

    @extend_schema(request=None)
    @action(detail=True, methods=['post'], url_path='attente-client',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def attente_client(self, request, pk=None):
        """XSAV5 — Démarre la pause « en attente client » (idempotent).

        Pendant la pause, l'échéance SLA effective (``sla_due_at_effectif``)
        avance d'autant de jours — l'horloge SLA ignore le temps d'attente."""
        ticket = self.get_object()
        if ticket.statut not in Ticket.OPEN_STATUTS or ticket.annule:  # ASAV110
            raise ConflitEtat("Seul un ticket ouvert non annulé se met en attente client.")
        if not ticket.en_attente_client:
            ticket.mettre_en_attente_client()
            ticket.save(update_fields=['en_attente_client', 'attente_depuis'])
            activity.log_note(ticket, request.user, 'Mis en attente client')
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=None)
    @action(detail=True, methods=['post'], url_path='reprendre',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def reprendre(self, request, pk=None):
        """XSAV5 — Clôt la pause « en attente client » (idempotent).

        Cumule la durée de la pause dans ``jours_pause`` puis recalcule
        ``sla_breach`` avec la nouvelle échéance effective."""
        ticket = self.get_object()
        if ticket.en_attente_client:
            ticket.reprendre_apres_attente()
            ticket.save(update_fields=[
                'en_attente_client', 'attente_depuis', 'jours_pause'])
            ticket.recompute_sla_breach()
            ticket.save(update_fields=['sla_breach'])
            activity.log_note(ticket, request.user, "Reprise après attente client")
        return Response(
            TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(request=_SCHEMA_FUSIONNER, responses=_sch(
            'SavFusionnerReponse', {}, extra=True))
    @action(detail=True, methods=['post'], url_path='fusionner',
            permission_classes=[HasPermissionOrLegacy('sav_gerer')])
    def fusionner(self, request, pk=None):
        """XSAV12 — Fusionne un ticket doublon dans ce ticket (principal).

        Body : ``{'doublon_id': N}`` — même société obligatoire (cross-tenant
        → 404 comme le reste de l'API, via ``get_object``/filtre société).
        Déplace vers le PRINCIPAL : activités (TicketActivity), pièces
        consommées (PieceConsommee), items de checklist (TicketChecklistItem)
        et pièces jointes (records.Attachment via ContentType). Le doublon
        est marqué ``annule`` avec motif « Doublon de {reference} » et des
        notes croisées sont ajoutées aux DEUX chatters : celle du principal
        avant le déplacement, celle du doublon APRÈS (sinon elle repartirait
        elle-même vers le principal avec le reste de ses activités
        déplacées, et le chatter du doublon perdrait toute trace de la
        fusion)."""
        principal = self.get_object()
        doublon_id = _valider_corps(_SCHEMA_FUSIONNER, request.data)['doublon_id']
        if doublon_id == principal.pk:
            # État des données (même ticket des deux côtés) : 409, pas 400.
            raise ConflitEtat(
                "Un ticket ne peut pas être fusionné avec lui-même.")

        # ASAV25 — le doublon doit être VISIBLE par l'utilisateur (sinon sa
        # fusion transférerait son chatter vers un ticket qu'il voit).
        doublon = _tickets_visibles(request).filter(
            pk=doublon_id, company=principal.company).first()
        if doublon is None:
            return Response({'detail': 'Ticket doublon introuvable.'}, status=404)
        if doublon.facture_id_ext:  # ACSV57 — la facture resterait sur le doublon
            from apps.ventes.selectors import get_facture_scoped
            facture = get_facture_scoped(
                principal.company, doublon.facture_id_ext)
            if facture is None:
                precision = ''
            elif est_reference_provisoire(facture.reference):
                precision = ' (facture en brouillon)'
            else:
                precision = f' (facture {facture.reference})'
            raise ConflitEtat(
                f'Ce doublon est déjà facturé{precision} : '
                'annulez sa facture avant de fusionner.')

        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        from .models import TicketChecklistItem

        with transaction.atomic():
            # Note sur le principal AVANT le déplacement (elle doit rester
            # dans le chatter du principal, ce qui est trivialement le cas).
            activity.log_note(
                principal, request.user,
                f'Fusion : ticket {doublon.reference} fusionné dans celui-ci')

            doublon.activites.update(ticket=principal, company=principal.company)
            doublon.pieces.update(ticket=principal, company=principal.company)
            doublon.prets_equipement.update(  # ACSV67
                ticket=principal, company=principal.company)
            TicketChecklistItem.objects.filter(ticket=doublon).update(
                ticket=principal, company=principal.company)
            ct = ContentType.objects.get_for_model(Ticket)
            Attachment.objects.filter(
                content_type=ct, object_id=doublon.pk,
            ).update(object_id=principal.pk, company=principal.company)
            from apps.installations.services import rattacher_interventions_au_ticket  # ACSV65
            rattacher_interventions_au_ticket(doublon.pk, principal.pk)

            # Note sur le doublon APRÈS le déplacement de ses activités
            # (sinon elle partirait elle-même vers le principal et le
            # chatter du doublon perdrait toute trace de la fusion).
            activity.log_note(
                doublon, request.user,
                f'Ce ticket a été fusionné dans {principal.reference}')

            doublon.annule = True
            doublon.motif_annulation = f'Doublon de {principal.reference}'
            doublon.reprendre_apres_attente()
            doublon.save(update_fields=[
                'annule', 'motif_annulation', *_CHAMPS_PAUSE])

        return Response(
            TicketSerializer(principal, context={'request': request}).data)

    @staticmethod
    def _produits_lignes_hors_societe(company, lignes):
        """ASEC35/ASEC80 — résout dans la société chaque ``produit_id`` de ``creer-devis``
        AVANT le domaine ventes (sélecteur stock borné société) et contrôle quantité / prix.
        Renvoie ``{index: {champ: [msg]}}`` — un produit d'une autre société et un id
        inexistant reçoivent la MÊME réponse (aucun oracle) ; ``{}`` si tout est valide."""
        from apps.stock.selectors import valid_produit_ids

        message = "Produit introuvable pour votre société."
        if not isinstance(lignes, list):
            return {'non_field_errors': ['Liste de lignes attendue.']}
        erreurs, a_verifier = {}, {}
        for i, ligne in enumerate(lignes):
            if not isinstance(ligne, dict):
                erreurs[i] = {'non_field_errors': ['Ligne invalide.']}
                continue
            brut = ligne.get('produit_id')
            if brut in (None, ''):
                continue
            try:
                a_verifier[i] = int(brut)
            except (TypeError, ValueError):
                erreurs[i] = {'produit_id': [message]}
        valides = valid_produit_ids(company, set(a_verifier.values()))
        for i, pid in a_verifier.items():
            if pid not in valides:
                erreurs[i] = {'produit_id': [message]}
        return erreurs_nombres_lignes(lignes, erreurs)

    @extend_schema(
        request=_sch('SavCreerDevisRequete', {
            'client_id': drf_serializers.IntegerField(required=False),
            'lignes': drf_serializers.ListField(
                child=drf_serializers.DictField(), required=False),
        }),
        responses={201: _sch('SavCreerDevisReponse', {
            'devis_id': drf_serializers.IntegerField(),
            'devis_reference': _CharF(),
        })})
    @action(detail=True, methods=['post'], url_path='creer-devis',
            permission_classes=[HasPermissionOrLegacy('sav_gerer'),
                                DroitDeLaGrille('ventes_creer')])
    def creer_devis(self, request, pk=None):
        """XSAV3 — Crée un devis de réparation hors garantie depuis le ticket.

        Refusé si le ticket est sous garantie (constructeur/légale calculée)
        ou couvert par un contrat de maintenance actif — le travail couvert
        ne se facture pas. Pré-rempli depuis les PieceConsommee du ticket,
        valorisées au prix de VENTE catalogue (jamais prix_achat). Écrit via
        ``apps.ventes.services.create_devis_pour_ticket`` (cross-app write,
        jamais d'import direct du modèle ventes)."""
        ticket = self.get_object()
        # ASAV2 — même décision que les deux portes de facture.
        override = str(exiger_objet(request.data).get('override') or '') in (
            '1', 'true', 'True', 'on')
        decision = sav_services.decision_facturation(ticket, request.user, override)
        if decision['refuse']:
            return Response({'detail': decision['detail']},
                            status=decision['http'])
        if decision['couvert']:
            return Response(
                {'detail': 'Ticket couvert (garantie ou contrat) : aucun '
                           "devis de réparation n'est nécessaire."},
                status=status.HTTP_409_CONFLICT)

        from apps.ventes.services import create_devis_pour_ticket

        client_id = request.data.get('client_id') or ticket.client_id
        if not client_id:
            return Response({'detail': 'client_id requis.'}, status=400)

        lignes = request.data.get('lignes')
        if lignes is None:
            # Pré-remplissage depuis les pièces consommées du ticket,
            # valorisées au prix de VENTE catalogue (jamais prix_achat).
            lignes = []
            for piece in ticket.pieces.select_related('produit'):
                produit = piece.produit
                lignes.append({
                    'produit_id': produit.id,
                    'designation': produit.nom,
                    'quantite': piece.quantite,
                    'prix_unitaire': produit.prix_vente,
                })
        else:
            erreurs = self._produits_lignes_hors_societe(ticket.company, lignes)
            if erreurs:
                return Response({'lignes': erreurs},
                                status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            # ACNC33 — ticket relu SOUS VERROU : un devis déjà lié est rendu
            # (200, même id), jamais un second brouillon numéroté.
            ticket = Ticket.objects.select_for_update().get(pk=ticket.pk)
            from apps.ventes.selectors import get_devis_by_pk
            existant = ticket.devis_id_ext and get_devis_by_pk(ticket.devis_id_ext)
            if existant and existant.company_id == ticket.company_id:
                return Response(
                    {'devis_id': existant.id, 'devis_reference': existant.reference})
            try:
                devis = create_devis_pour_ticket(
                    company=ticket.company, user=request.user,
                    client_id=client_id, lignes=lignes,
                    note=f'Devis de réparation SAV — ticket {ticket.reference}')
            except ObjectDoesNotExist:  # ASEC80 — seul le client inconnu est un 404
                return Response(
                    {'detail': 'Client introuvable pour votre société.'},
                    status=status.HTTP_404_NOT_FOUND)

            ticket.devis_id_ext = devis.id
            ticket.save(update_fields=['devis_id_ext'])
            activity.log_note(
                ticket, request.user,
                f'Devis de réparation {devis.reference} créé (brouillon)')
        return Response(
            {'devis_id': devis.id, 'devis_reference': devis.reference},
            status=status.HTTP_201_CREATED)

    @extend_schema(responses=_sch('SavLienClientReponse', {
        'token': _CharF(), 'url': _CharF()}))
    @action(detail=True, methods=['get'], url_path='lien-client',
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def lien_client(self, request, pk=None):
        """FG86 — Génère (lazily) le lien de suivi public du ticket.

        Retourne l'URL absolue du lien client tokenisé + le jeton brut.
        Le jeton est créé à la première demande ; les appels suivants renvoient
        le même jeton sans régénérer. Aucun cout ni chatter n'est exposé.

        XSAV10/XSAV19 — l'URL pointe vers la page FRONTEND ``/suivi/<token>``
        (statut + CSAT), pas directement l'API JSON (même origine, même
        patron que XSAL17 ``public_booking_url``)."""
        ticket = self.get_object()
        token = ticket.ensure_share_token()
        from apps.ventes.services import public_url  # AMSG90 : PUBLIC_BASE_URL d'abord
        url = public_url(f'/suivi/{token}', request)
        return Response({'token': token, 'url': url})


# ── FG81 — Réglages SLA ────────────────────────────────────────────────────────

@extend_schema_view(list=extend_schema(responses=SavSlaSettingsSerializer))
class SavSlaSettingsViewSet(SettingsAuditedMixin, JsonSeulementMixin, CompanyScopedModelViewSet):
    """Réglages SLA SAV par société (FG81), singleton ; écritures journalisées (ASOC82)."""
    audit_section, audit_libelle = 'sav', 'Réglages SLA SAV'
    queryset = SavSlaSettings.objects.all()
    serializer_class = SavSlaSettingsSerializer
    # CI #956 (fuzz) — singleton : ``list`` ne pagine pas, donc le schéma ne
    # déclare plus ``page``/``page_size`` (``?page_size=null`` passait en 200).
    pagination_class = None

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin(), HasPermissionOrLegacy('parametres_modifier')()]  # ADRG46 (D-ADRG-5)

    def list(self, request, *args, **kwargs):
        company = request.user.company
        if company is None:
            return Response({})
        return Response(self.get_serializer(SavSlaSettings.get(company)).data)

    @extend_schema(responses={200: SavSlaSettingsSerializer})
    def create(self, request, *args, **kwargs):
        """Upsert du singleton (PATCH-like via POST)."""
        serializer = self.get_serializer(SavSlaSettings.get(
            request.user.company), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data, status=status.HTTP_200_OK)


# ── FG82 — Checklist templates ────────────────────────────────────────────────

class MaintenanceChecklistTemplateViewSet(EcritureSansMentionMixin, CompanyScopedModelViewSet):
    """Templates de checklist de maintenance (FG82). Lecture tout rôle."""
    parser_classes = PARSEURS_JSON  # ENF11 (D2) — aucun upload sur ce viewset
    queryset = MaintenanceChecklistTemplate.objects.prefetch_related('items').all()
    serializer_class = MaintenanceChecklistTemplateSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        if getattr(self, 'action', None) == 'list':
            # AGR619 — sème une seule fois « Entretien pompage solaire » à
            # l'affichage des modèles (même patron que seed_checklist_etapes).
            company = getattr(self.request.user, 'company', None)
            sav_services.ensure_modele_entretien_pompage(company)
            # CIQ641 — et « Entretien site professionnel » (C&I), même patron.
            sav_services.ensure_modele_entretien_ci(company)
        return actifs_en_liste(self, super().get_queryset())

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)

    def perform_destroy(self, instance):
        if instance.protege:
            raise ConflitEtat('Ce template est protégé et ne peut être supprimé.')  # ERR-ENF11 : état = 409
        instance.delete()


# ── FG83 — Réclamation garantie fournisseur ───────────────────────────────────

@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('equipement', ENTIER_ID, required=False),
        OpenApiParameter('ticket', ENTIER_ID, required=False),
        OpenApiParameter('statut', OpenApiTypes.STR, required=False),
    ]))
class WarrantyClaimViewSet(EcritureSansMentionMixin, IdempotentCreateMixin,
                           JsonSeulementMixin, CompanyScopedModelViewSet):
    """Réclamations garantie fournisseur / flux RMA (FG83).
    Lecture tout rôle ; écriture responsable/admin."""
    queryset = WarrantyClaim.objects.select_related(
        'equipement', 'equipement__produit', 'ticket',
    ).all()
    serializer_class = WarrantyClaimSerializer
    filter_backends = [RechercheSansMontant, filters.OrderingFilter]
    search_fields = ['rma_ref', 'description', 'fournisseur_nom_cache']
    ordering_fields = ['date_creation', 'date_signalement', 'statut']
    ordering = ['-date_creation']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        equipement = entier_param(self.request, 'equipement')
        ticket = entier_param(self.request, 'ticket')
        statut = self.request.query_params.get('statut')
        if equipement:
            qs = qs.filter(equipement_id=equipement)
        if ticket:
            qs = qs.filter(ticket_id=ticket)
        if statut:
            qs = qs.filter(statut=statut)
        return qs

    def _check_tenant(self, serializer):
        company = self.request.user.company
        equipement = serializer.validated_data.get('equipement')
        ticket = serializer.validated_data.get('ticket')
        if equipement and equipement.company_id != company.id:
            raise ValidationError({'equipement': 'Équipement inconnu.'})
        if ticket and ticket.company_id != company.id:
            raise ValidationError({'ticket': 'Ticket inconnu.'})

    def _resolve_fournisseur(self, serializer):
        """Résout le nom du fournisseur via stock.selectors (cross-app)."""
        fid = serializer.validated_data.get('fournisseur_id_ext')
        if fid:
            try:
                from apps.stock.selectors import get_fournisseur_by_id
                f = get_fournisseur_by_id(self.request.user.company, fid)
                if f:
                    serializer.validated_data['fournisseur_nom_cache'] = f.nom
            except Exception:
                logging.getLogger(__name__).warning("sav._resolve_fournisseur : exception ignorée", exc_info=True)
                pass

    @staticmethod
    def _poser_dates_statut(claim):
        """ASAV37 — le serveur pose ``date_envoi_fournisseur`` (envoi) et
        ``date_resolution`` (résolu / refusé) à la transition, si vides
        (date locale Maroc). Quitter résolu / refusé vide ``date_resolution``.
        Éditer un autre champ ne les touche pas."""
        champs = []
        aujourdhui = timezone.localdate()
        if (claim.statut == WarrantyClaim.Statut.ENVOYE
                and not claim.date_envoi_fournisseur):
            claim.date_envoi_fournisseur = aujourdhui
            champs.append('date_envoi_fournisseur')
        clos = claim.statut in (WarrantyClaim.Statut.RESOLU,
                                WarrantyClaim.Statut.REFUSE)
        if clos != bool(claim.date_resolution):
            claim.date_resolution = aujourdhui if clos else None
            champs.append('date_resolution')
        if champs:
            claim.save(update_fields=champs)

    def perform_create(self, serializer):
        self._check_tenant(serializer)
        self._resolve_fournisseur(serializer)
        claim = serializer.save(
            company=self.request.user.company,
            created_by=self.request.user)
        self._poser_dates_statut(claim)

    def perform_update(self, serializer):
        self._check_tenant(serializer)
        self._resolve_fournisseur(serializer)
        super().perform_update(serializer)
        self._poser_dates_statut(serializer.instance)


# ── FG87 — Base de connaissances SAV ─────────────────────────────────────────

@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('produit', ENTIER_ID, required=False),
        OpenApiParameter('categorie', OpenApiTypes.STR, required=False),
    ]))
class KbArticleViewSet(EcritureSansMentionMixin, JsonSeulementMixin, CompanyScopedModelViewSet):
    """Articles de la base de connaissances SAV (FG87).
    Cherchables par texte libre + filtrables par produit/catégorie."""
    queryset = KbArticle.objects.select_related('produit').all()
    serializer_class = KbArticleSerializer
    filter_backends = [RechercheSansMontant, filters.OrderingFilter]
    search_fields = ['titre', 'corps', 'categorie', 'tags']
    ordering_fields = ['date_modification', 'date_creation', 'titre']
    ordering = ['-date_modification']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = actifs_en_liste(self, super().get_queryset())
        produit = entier_param(self.request, 'produit')
        categorie = self.request.query_params.get('categorie')
        if produit:
            qs = qs.filter(produit_id=produit)
        if categorie:
            qs = qs.filter(categorie__icontains=categorie)
        return qs

    def perform_create(self, serializer):
        serializer.save(
            company=self.request.user.company,
            created_by=self.request.user)


# ── FG280 — Alarmes / défauts onduleur ────────────────────────────────────────

@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('gravite', OpenApiTypes.STR, required=False),
        OpenApiParameter('statut', OpenApiTypes.STR, required=False),
        OpenApiParameter('equipement', ENTIER_ID, required=False),
    ]))
class AlarmeOnduleurViewSet(EcritureSansMentionMixin,
                            JsonSeulementMixin, CompanyScopedModelViewSet):
    """Alarmes / défauts onduleur (FG280) — DISTINCTES du ticket SAV.

    Cycle de vie propre (active → acquittée → escaladée/résolue) avec
    acquittement (utilisateur + horodatage posés côté serveur) et escalade
    (ouvre/relie un ticket SAV). Lecture tout rôle ; écriture + actions
    responsable/admin. Tout est scopé à la société."""
    queryset = AlarmeOnduleur.objects.select_related(
        'equipement', 'equipement__produit', 'ticket', 'acquittee_par',
    ).all()
    serializer_class = AlarmeOnduleurSerializer
    filter_backends = [RechercheSansMontant, filters.OrderingFilter]
    search_fields = ['code', 'libelle', 'description']
    ordering_fields = [
        'date_creation', 'date_detection', 'gravite', 'statut', 'code',
    ]
    ordering = ['-date_creation']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        gravite = params.get('gravite')
        statut = params.get('statut')
        equipement = entier_param(self.request, 'equipement')
        if gravite:
            qs = qs.filter(gravite=gravite)
        if statut:
            qs = qs.filter(statut=statut)
        if equipement:
            qs = qs.filter(equipement_id=equipement)
        return qs

    def _check_tenant(self, serializer):
        company = self.request.user.company
        equipement = serializer.validated_data.get('equipement')
        if equipement is not None and equipement.company_id != company.id:
            raise ValidationError({'equipement': 'Équipement inconnu.'})

    def perform_create(self, serializer):
        self._check_tenant(serializer)
        # date_detection par défaut = maintenant si non fournie.
        date_detection = (
            serializer.validated_data.get('date_detection') or timezone.now())
        serializer.save(
            company=self.request.user.company,
            created_by=self.request.user,
            date_detection=date_detection)

    def perform_update(self, serializer):
        self._check_tenant(serializer)
        super().perform_update(serializer)

    @extend_schema(request=None, responses=AlarmeOnduleurSerializer)
    @action(detail=True, methods=['post'], url_path='acquitter',
            permission_classes=[IsResponsableOrAdmin])
    def acquitter(self, request, pk=None):
        """Acquitte l'alarme (« j'ai vu ») — acteur + horodatage côté serveur.

        Idempotent : si déjà acquittée/escaladée/résolue, ne ré-écrit pas
        l'auteur d'acquittement. Ne touche PAS au cycle de vie du ticket."""
        alarme = self.get_object()
        if alarme.statut == AlarmeOnduleur.Statut.ACTIVE:
            alarme.statut = AlarmeOnduleur.Statut.ACQUITTEE
            alarme.acquittee_par = request.user
            alarme.date_acquittement = timezone.now()
            alarme.save(update_fields=[
                'statut', 'acquittee_par', 'date_acquittement',
                'date_modification'])
        return Response(AlarmeOnduleurSerializer(alarme).data)

    @extend_schema(
        request=_sch('SavEscaladerRequete', {'ticket': drf_serializers.IntegerField(
            required=False, min_value=1, max_value=ID_MAX)}),
        responses=AlarmeOnduleurSerializer)
    @action(detail=True, methods=['post'], url_path='escalader',
            permission_classes=[IsResponsableOrAdmin])
    def escalader(self, request, pk=None):
        """Escalade l'alarme : relie un ticket SAV existant (`ticket` en body)
        ou en ouvre un nouveau (correctif) pour traiter le défaut.

        L'alarme reste l'enregistrement source : son statut passe à
        « escaladée » et porte le lien `ticket`. Le cycle de vie du ticket
        reste indépendant. Idempotent : une alarme déjà escaladée renvoie son
        ticket existant sans en créer un second."""
        alarme = self.get_object()
        company = request.user.company
        if alarme.ticket_id:
            return Response(AlarmeOnduleurSerializer(alarme).data)

        ticket_id = request.data.get('ticket')
        if ticket_id:
            # ASAV25 — résolu par la portée de l'utilisateur.
            ticket = _ticket_visible_du_corps(request, ticket_id)
        else:
            # Ouvre un ticket correctif. Le client/chantier sont déduits de
            # l'équipement lié à l'alarme quand c'est possible.
            equipement = alarme.equipement
            installation = getattr(equipement, 'installation', None)
            client = (getattr(installation, 'client', None)
                      if installation is not None
                      else getattr(equipement, "client_vente", None))  # ASAV40
            if client is None:
                raise ConflitEtat({
                    'ticket': "Aucun ticket fourni et l'alarme n'a pas "
                              "d'équipement rattaché à un client — précisez "
                              "un ticket existant."})
            description = (
                f'Escalade alarme onduleur {alarme.code} '
                f'({alarme.get_gravite_display()})'
                + (f' : {alarme.libelle}' if alarme.libelle else ''))
            # AUD519 — l'escalade d'alarme pose la même échéance SLA que le
            # chemin manuel (sans quoi le ticket était invisible aux scans).
            ticket = sav_services.poser_sla_due_at(create_with_reference(
                Ticket, 'SAV', company,
                lambda ref: Ticket.objects.create(
                    reference=ref, company=company,
                    client=client, installation=installation,
                    equipement=equipement,
                    type=Ticket.Type.CORRECTIF,
                    priorite=(
                        Ticket.Priorite.URGENTE
                        if alarme.gravite == AlarmeOnduleur.Gravite.CRITIQUE
                        else Ticket.Priorite.NORMALE),
                    description=description,
                    date_ouverture=timezone.localdate(),
                    created_by=request.user),
            ))
        alarme.ticket = ticket
        alarme.statut = AlarmeOnduleur.Statut.ESCALADEE
        alarme.save(update_fields=['ticket', 'statut', 'date_modification'])
        return Response(AlarmeOnduleurSerializer(alarme).data)


# ── XSAV14 — Taxonomie panne / cause / remède ─────────────────────────────────

@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('archived', OpenApiTypes.STR, required=False, enum=['1']),
    ]))
class CauseDefaillanceViewSet(EcritureSansMentionMixin,
                              JsonSeulementMixin, CompanyScopedModelViewSet):
    """Référentiel des causes de panne (XSAV14). Lecture tout rôle, écriture
    responsable/admin (édité dans Paramètres).

    ARC2 — pilote : base transverse unique (TenantMixin + ModelViewSet). Le
    get_queryset (filtre archived) et perform_create (company forcée serveur)
    SURCHARGENT la base : réponses inchangées."""
    queryset = CauseDefaillance.objects.all()
    serializer_class = CauseDefaillanceSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == 'list' and not archives_incluses(self.request):
            qs = qs.filter(archived=False)
        return qs

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)


@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('archived', OpenApiTypes.STR, required=False, enum=['1']),
    ]))
class RemedeDefaillanceViewSet(EcritureSansMentionMixin,
                               JsonSeulementMixin, CompanyScopedModelViewSet):
    """Référentiel des remèdes de panne (XSAV14). Lecture tout rôle, écriture
    responsable/admin (édité dans Paramètres)."""
    queryset = RemedeDefaillance.objects.all()
    serializer_class = RemedeDefaillanceSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        # CI #993 — ``?archived=`` hors ``enum: ['1']`` : 400 (archives_incluses).
        if self.action == 'list' and not archives_incluses(self.request):
            qs = qs.filter(archived=False)
        return qs

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)


@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('actif', OpenApiTypes.STR, required=False, enum=['0']),
    ]))
class CategorieTicketViewSet(EcritureSansMentionMixin,
                             JsonSeulementMixin, CompanyScopedModelViewSet):
    """ZSAV2 — Référentiel de catégorie de ticket (au-delà de correctif/
    préventif). Lecture tout rôle, écriture responsable/admin (édité dans
    Paramètres). Même patron que CauseDefaillance/RemedeDefaillance."""
    queryset = CategorieTicket.objects.all()
    serializer_class = CategorieTicketSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == 'list' and choix_ou_400(
                self.request, 'actif', ('0',)) == '0':
            qs = qs.filter(actif=False)
        elif self.action == 'list':
            qs = qs.filter(actif=True)
        return qs

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)


# ── ZMFG1 — Équipes de maintenance ────────────────────────────────────────────

@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('actif', OpenApiTypes.STR, required=False, enum=['0']),
    ]))
class EquipeMaintenanceViewSet(EcritureSansMentionMixin,
                               JsonSeulementMixin, CompanyScopedModelViewSet):
    """ZMFG1 — CRUD équipe de maintenance, company-scopé. Lecture tout rôle,
    écriture responsable/admin (édité dans Paramètres SAV)."""
    queryset = EquipeMaintenance.objects.prefetch_related('membres').all()
    serializer_class = EquipeMaintenanceSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == 'list' and choix_ou_400(
                self.request, 'actif', ('0',)) == '0':
            qs = qs.filter(actif=False)
        elif self.action == 'list':
            qs = qs.filter(actif=True)
        return qs

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)


# ── ZMFG2 — Catégories d'équipement ───────────────────────────────────────────

class CategorieEquipementViewSet(EcritureSansMentionMixin,
                                 JsonSeulementMixin, CompanyScopedModelViewSet):
    """ZMFG2 — CRUD catégorie d'équipement, company-scopé. Lecture tout rôle,
    écriture responsable/admin (édité dans Paramètres SAV)."""
    queryset = CategorieEquipement.objects.select_related(
        'responsable', 'equipe_responsable',
    ).annotate(nb_equipements_annote=Count('equipements', distinct=True))
    serializer_class = CategorieEquipementSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin(), HasPermissionOrLegacy('equipement_gerer')()]  # ADRG39

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)


# ── ZMFG6 — Feuilles de maintenance (worksheets) ──────────────────────────────

class WorksheetMaintenanceModeleViewSet(EcritureSansMentionMixin, CompanyScopedModelViewSet):
    """ZMFG6 — CRUD modèle de feuille de maintenance, company-scopé (édité
    dans Paramètres SAV). Lecture tout rôle, écriture responsable/admin."""
    queryset = WorksheetMaintenanceModele.objects.all()
    serializer_class = WorksheetMaintenanceModeleSerializer
    # ENF11 (api-fuzz) — `champs` est un objet JSON : un corps multipart ne
    # peut pas le porter (texte « None » → 400 sur une requête déclarée
    # valide). Le schéma ne publie plus que application/json.
    parser_classes = PARSEURS_JSON

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)


# ── XSAV23 — Réponses types (macros) SAV ──────────────────────────────────────

@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('archived', OpenApiTypes.STR, required=False, enum=['1']),
        OpenApiParameter('canal', OpenApiTypes.STR, required=False),
        OpenApiParameter('ticket', ENTIER_ID, required=False),
    ]))
class ReponseTypeViewSet(EcritureSansMentionMixin, JsonSeulementMixin, CompanyScopedModelViewSet):
    """CRUD des réponses types (macros) SAV, company-scoped (Paramètres)."""
    queryset = ReponseType.objects.all()
    serializer_class = ReponseTypeSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == 'list' and not archives_incluses(self.request):
            qs = qs.filter(archived=False)
        if self.action == 'list':
            qs = self._filtrer_par_canal(qs)
        return qs

    def _filtrer_par_canal(self, qs):
        """NTSRV34 — restreint la liste au canal demandé (sélecteur de macro).

        Deux façons de le demander, l'une ou l'autre :
        ``?canal=whatsapp`` (canal de réponse direct) ou ``?ticket=<id>``
        (le canal est alors DÉDUIT du ``canal_ouverture`` du ticket, jamais
        lu du corps de la requête). Sans paramètre : liste complète, donc le
        comportement XSAV23 est strictement inchangé pour tout appelant
        existant.

        Le filtre est appliqué en Python sur les ids (les macros d'une société
        se comptent en dizaines) : une macro sans restriction reste visible
        partout, et une valeur héritée mal formée ne fait jamais disparaître
        une macro."""
        params = self.request.query_params
        canal = (params.get('canal') or '').strip().lower()
        ticket_id = entier_param(self.request, 'ticket')
        if not canal and ticket_id:
            ticket = Ticket.objects.filter(
                pk=ticket_id, company=self.request.user.company).first()
            if ticket is None:
                return qs
            canal = ReponseType.canal_de_ticket(ticket)
        if not canal:
            return qs
        if canal not in ReponseType.CANAUX:
            # Canal inconnu : on ne devine pas, on ne masque rien.
            return qs
        autorisees = [m.pk for m in qs if m.autorise_canal(canal)]
        return qs.filter(pk__in=autorisees)

    def perform_create(self, serializer):
        serializer.save(company=self.request.user.company)


# ── XSAV25 — Compatibilité pièces ─────────────────────────────────────────────

@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('produit_equipement', ENTIER_ID, required=False),
    ]))
class CompatibilitePieceViewSet(EcritureSansMentionMixin,
                                JsonSeulementMixin, CompanyScopedModelViewSet):
    """CRUD du mapping pièce compatible <-> modèle d'équipement (XSAV25)."""
    queryset = CompatibilitePiece.objects.select_related(
        'produit_equipement', 'piece', 'remplace_par').all()
    serializer_class = CompatibilitePieceSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        produit_equipement = entier_param(self.request, 'produit_equipement')
        if produit_equipement:
            qs = qs.filter(produit_equipement_id=produit_equipement)
        return qs

    def _check_tenant(self, serializer):
        company = self.request.user.company
        for field in ('produit_equipement', 'piece', 'remplace_par'):
            obj = serializer.validated_data.get(field)
            if obj is not None and obj.company_id not in (company.id, None):
                raise ValidationError({field: 'Produit inconnu.'})

    def perform_create(self, serializer):
        self._check_tenant(serializer)
        serializer.save(company=self.request.user.company)

    def perform_update(self, serializer):
        self._check_tenant(serializer)
        super().perform_update(serializer)


# ── NTSRV16 — Gestion Problème (Problem Management) ─────────────────────────

@extend_schema_view(list=extend_schema(
    parameters=[
        OpenApiParameter('statut', OpenApiTypes.STR, required=False),
        OpenApiParameter('ordering', ORDRES_PROBLEME_SCHEMA, required=False),
    ]))
class ProblemeViewSet(EcritureSansMentionMixin, JsonSeulementMixin,
                      CompanyScopedModelViewSet):
    """NTSRV16 — CRUD des problèmes + rattachement/détachement des incidents.

    Un « problème » regroupe N tickets qui partagent UNE cause racine. Les
    deux machines d'états restent INDÉPENDANTES : passer un problème à
    « résolu » ne touche jamais le statut des tickets liés (garanti par un
    test). Le tri ``?ordering=impact`` classe par nb de tickets × ancienneté.
    """
    queryset = Probleme.objects.all()
    serializer_class = ProblemeSerializer
    filter_backends = [RechercheSansMontant, filters.OrderingFilter]
    search_fields = ['reference', 'titre', 'description', 'cause_racine']
    ordering_fields = ['reference', 'titre', 'statut', 'created_at']
    ordering = ['-created_at']

    def get_permissions(self):
        # Une garde déclarée par l'@action elle-même PRIME (sinon le kwarg du
        # décorateur devient du code mort — même motif que TicketViewSet).
        declared = declared_action_permissions(self)
        if declared is not None:
            return declared
        if self.action in READ_ACTIONS:
            return [HasPermissionOrLegacy('sav_voir')()]
        # NTSRV39 — l'ÉCRITURE d'un problème est un geste de responsable,
        # distinct de `sav_gerer` (traiter ses tickets). Un technicien de base
        # lit les problèmes (`sav_voir`) mais n'en crée/modifie aucun. Les
        # comptes hérités SANS rôle fin gardent le comportement historique
        # (repli `is_responsable` de HasPermissionOrLegacy).
        return [HasPermissionOrLegacy('sav_probleme_gerer')()]

    def get_queryset(self):
        from django.db.models import Case, Count, IntegerField, Value, When

        qs = super().get_queryset().annotate(
            nb_tickets_annote=Count('incidents', distinct=True))
        statut = self.request.query_params.get('statut')
        if statut:
            qs = qs.filter(statut=statut)
        # Tri par IMPACT (nb tickets × ancienneté) : le produit se calcule en
        # Python sur une table de taille référentielle (quelques dizaines de
        # lignes par société), puis l'ordre est REPROJETÉ en SQL via
        # Case/When — la pagination DRF reste donc exacte, et aucune
        # arithmétique de durée (non portable) n'est envoyée à la base.
        ordering = choix_param(
            self.request, 'ordering', ORDRES_PROBLEME, '')
        if ordering in ('impact', '-impact'):
            maintenant = timezone.now()
            lignes = []
            for probleme in qs:
                jours = 1
                if probleme.created_at:
                    jours = max(1, (maintenant - probleme.created_at).days)
                lignes.append(
                    (probleme.pk, (probleme.nb_tickets_annote or 0) * jours))
            lignes.sort(key=lambda ligne: (ligne[1], ligne[0]),
                        reverse=ordering == '-impact')
            if not lignes:
                return qs
            rang = Case(
                *[When(pk=pk, then=Value(index))
                  for index, (pk, _) in enumerate(lignes)],
                default=Value(len(lignes)), output_field=IntegerField())
            return qs.annotate(rang_impact=rang).order_by('rang_impact')
        return qs

    def perform_create(self, serializer):
        """Référence ``PRB-YYYYMM-NNNN`` posée côté serveur, race-safe."""
        company = self.request.user.company
        create_with_reference(
            Probleme, 'PRB', company,
            lambda ref: serializer.save(reference=ref, company=company),
        )

    def _ticket_de_la_societe(self, request):
        """Résout le ticket du corps, scopé société. Erreur FRANÇAISE qui
        NOMME le champ fautif (jamais un « non enregistré » générique)."""
        exiger_objet(request.data)
        brut = request.data.get('ticket')
        if brut in (None, ''):
            raise ValidationError({'ticket': 'Indiquez le ticket à rattacher.'})
        # ASAV25 — résolu par la portée de l'utilisateur (404 hors portée).
        return _ticket_visible_du_corps(request, brut)

    @extend_schema(
        request=inline_serializer('SavProblemeLierTicketRequest', {
            'ticket': drf_serializers.IntegerField(),
        }),
        responses=inline_serializer('SavProblemeLierTicketResponse', {
            'lien_id': drf_serializers.IntegerField(allow_null=True),
            'cree': drf_serializers.BooleanField(),
            'probleme': drf_serializers.CharField(),
            'ticket': drf_serializers.CharField(),
            'nb_tickets': drf_serializers.IntegerField(),
        }))
    @action(detail=True, methods=['post'], url_path='lier-ticket',
            permission_classes=[HasPermissionOrLegacy('sav_probleme_gerer')])
    def lier_ticket(self, request, pk=None):
        """Rattache UN ticket au problème. Idempotent : un second appel
        renvoie le lien existant sans doublon (contrainte unique en base).

        Le STATUT du ticket n'est jamais touché — seule une note de chatter
        trace le rattachement."""
        probleme = self.get_object()
        ticket = self._ticket_de_la_societe(request)
        lien = ProblemeIncident.objects.filter(
            probleme=probleme, ticket=ticket).first()
        cree = False
        if lien is None:
            try:
                with transaction.atomic():
                    lien = ProblemeIncident.objects.create(
                        company=probleme.company, probleme=probleme,
                        ticket=ticket)
                cree = True
            except IntegrityError:
                # Course : un autre appel a créé le même lien entre-temps.
                lien = ProblemeIncident.objects.filter(
                    probleme=probleme, ticket=ticket).first()
        if cree:
            activity.log_note(
                ticket, request.user,
                f'Rattaché au problème {probleme.reference} — '
                f'{probleme.titre}')
        return Response({
            'lien_id': lien.pk if lien else None,
            'cree': cree,
            'probleme': probleme.reference,
            'ticket': ticket.reference,
            'nb_tickets': probleme.incidents.count(),
        })

    @extend_schema(
        request=inline_serializer('SavProblemeDelierTicketRequest', {
            'ticket': drf_serializers.IntegerField(),
        }),
        responses=inline_serializer('SavProblemeDelierTicketResponse', {
            'delie': drf_serializers.BooleanField(),
            'probleme': drf_serializers.CharField(),
            'ticket': drf_serializers.CharField(),
            'nb_tickets': drf_serializers.IntegerField(),
        }))
    @action(detail=True, methods=['post'], url_path='delier-ticket',
            permission_classes=[HasPermissionOrLegacy('sav_probleme_gerer')])
    def delier_ticket(self, request, pk=None):
        """Détache un ticket du problème : supprime la LIGNE DE LIAISON,
        jamais le ticket. Idempotent (détacher deux fois ne casse rien)."""
        probleme = self.get_object()
        ticket = self._ticket_de_la_societe(request)
        supprimes, _ = ProblemeIncident.objects.filter(
            probleme=probleme, ticket=ticket).delete()
        return Response({
            'delie': bool(supprimes),
            'probleme': probleme.reference,
            'ticket': ticket.reference,
            'nb_tickets': probleme.incidents.count(),
        })

    @extend_schema(
        responses=inline_serializer('SavProblemeTicketsResponse', {
            'results': inline_serializer('SavProblemeTicketLigne', {
                'id': drf_serializers.IntegerField(),
                'reference': drf_serializers.CharField(),
                'statut': drf_serializers.CharField(),
                'priorite': drf_serializers.CharField(),
                'client': drf_serializers.CharField(),
                'date_ouverture': drf_serializers.DateField(allow_null=True),
                'lie_le': drf_serializers.DateTimeField(),
            }, many=True),
        }))
    @action(detail=True, methods=['get'], url_path='tickets', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def tickets(self, request, pk=None):
        """Tous les tickets rattachés à ce problème, en UN appel (« voir en
        un clic tous les tickets concernés »)."""
        probleme = self.get_object()
        lignes = (ProblemeIncident.objects
                  .filter(probleme=probleme)
                  .select_related('ticket', 'ticket__client')
                  .order_by('-created_at', '-id'))
        return Response({'results': [{
            'id': ligne.ticket_id,
            'reference': ligne.ticket.reference,
            'statut': ligne.ticket.statut,
            'priorite': ligne.ticket.priorite,
            'client': getattr(ligne.ticket.client, 'nom', '') or '',
            'date_ouverture': ligne.ticket.date_ouverture,
            'lie_le': ligne.created_at,
        } for ligne in lignes]})

    @extend_schema(
        parameters=[
            OpenApiParameter('fenetre_jours', ou_vide(
                {'type': 'integer', 'minimum': 1, 'maximum': 3650}),
                required=False, description='Fenêtre en jours (défaut 30).'),
            OpenApiParameter('seuil', ou_vide(
                {'type': 'integer', 'minimum': 1, 'maximum': 1000}),
                required=False,
                description="Nombre d'occurrences (défaut 3)."),
        ],
        responses=inline_serializer('SavProblemeRegroupementsResponse', {
            'fenetre_jours': drf_serializers.IntegerField(),
            'seuil': drf_serializers.IntegerField(),
            'results': inline_serializer('SavProblemeRegroupement', {
                'produit_id': drf_serializers.IntegerField(),
                'produit_nom': drf_serializers.CharField(),
                'cause_id': drf_serializers.IntegerField(allow_null=True),
                'cause_libelle': drf_serializers.CharField(),
                'titre_suggere': drf_serializers.CharField(),
                'nb_tickets': drf_serializers.IntegerField(),
                'tickets': inline_serializer('SavProblemeRegroupementTicket', {
                    'id': drf_serializers.IntegerField(),
                    'reference': drf_serializers.CharField(),
                    'statut': drf_serializers.CharField(),
                    'priorite': drf_serializers.CharField(),
                    'date_ouverture': drf_serializers.DateField(
                        allow_null=True),
                    'client': drf_serializers.CharField(),
                }, many=True),
            }, many=True),
        }))
    @action(detail=False, methods=['get'], url_path='regroupements-suggeres', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('sav_voir')])
    def regroupements_suggeres(self, request):
        """NTSRV17 — « Regroupements suggérés » : tickets ouverts qui
        partagent produit + cause dans la fenêtre, ≥ seuil occurrences.

        LECTURE PURE : aucun ``Probleme`` n'est créé ici — l'agent valide
        ensuite dans l'assistant (NTSRV31)."""
        from .selectors import tickets_candidats_probleme

        # ENF11 — bornes publiées (un entier démesuré faisait déborder
        # ``timedelta`` : 500).
        fenetre = entier_param(request, 'fenetre_jours', 30, maxi=3650)
        seuil = entier_param(request, 'seuil', 3, maxi=1000)
        groupes = tickets_candidats_probleme(
            request.user.company, fenetre, seuil=seuil)
        return Response({
            'fenetre_jours': fenetre,
            'seuil': seuil,
            'results': groupes,
        })

    @extend_schema(
        request=_SCHEMA_PROBLEME_REGROUPEMENT,
        responses={201: inline_serializer(
            'SavProblemeDepuisRegroupementResponse', {
                'id': drf_serializers.IntegerField(),
                'reference': drf_serializers.CharField(),
                'titre': drf_serializers.CharField(),
                'nb_tickets': drf_serializers.IntegerField(),
            })})
    @action(detail=False, methods=['post'],
            url_path='creer-depuis-regroupement',
            permission_classes=[
                HasPermissionOrLegacy('sav_probleme_gerer')])  # NTSRV39
    def creer_depuis_regroupement(self, request):
        """NTSRV31 — crée le problème ET rattache les tickets COCHÉS en UN
        SEUL appel transactionnel.

        Décocher un ticket dans l'assistant l'exclut réellement : seuls les
        ids reçus sont rattachés (aucun « tout le groupe » implicite côté
        serveur). Tout ou rien : si un id est inconnu, RIEN n'est créé."""
        company = request.user.company
        corps = _valider_corps(_SCHEMA_PROBLEME_REGROUPEMENT, request.data)
        titre = corps['titre'].strip()
        demandes = corps['ticket_ids']

        # ASAV76 — bornés à la portée de l'utilisateur (comme lier-ticket).
        tickets = list(_tickets_visibles(request).filter(
            pk__in=demandes, company=company))
        if len(tickets) != len(set(demandes)):
            # ERR-ENF11-FUZZ-SAV : identifiants bien formés mais inconnus
            # (ou hors portée) = ressource introuvable, 404 — jamais un 400.
            raise NotFound('Ticket inconnu (il appartient à une autre '
                           'société ou a été supprimé).')

        with transaction.atomic():
            probleme = create_with_reference(
                Probleme, 'PRB', company,
                lambda ref: Probleme.objects.create(
                    company=company, reference=ref, titre=titre,
                    description=corps.get('description', ''),
                    cause_racine=corps.get('cause_racine', '')),
            )
            ProblemeIncident.objects.bulk_create([
                ProblemeIncident(company=company, probleme=probleme,
                                 ticket=ticket)
                for ticket in tickets])
        for ticket in tickets:
            activity.log_note(
                ticket, request.user,
                f'Rattaché au problème {probleme.reference} — '
                f'{probleme.titre}')
        return Response({
            'id': probleme.pk,
            'reference': probleme.reference,
            'titre': probleme.titre,
            'nb_tickets': len(tickets),
        }, status=status.HTTP_201_CREATED)


def _bornes_periode(request):
    """Bornes ``?date_debut=`` / ``?date_fin=`` (AAAA-MM-JJ), optionnelles.

    Une date mal formée est REFUSÉE en NOMMANT le champ fautif — jamais
    ignorée en silence (un rapport calculé sur une autre période que celle
    demandée est pire qu'une erreur)."""
    return {c: date_param(request, c) for c in ('date_debut', 'date_fin')}


def sav_fcr_insight(request):
    """NTSRV24 — Taux de résolution au premier contact (FCR).

    ``?date_debut=&date_fin=`` (bornes inclusives, optionnelles) et
    ``?export=xlsx`` pour la liste ticket par ticket. Réservé au tier
    responsable/admin (vérifié côté urls.py)."""
    from .selectors import taux_resolution_premier_contact

    bornes = _bornes_periode(request)
    data = taux_resolution_premier_contact(
        request.user.company,
        date_debut=bornes['date_debut'], date_fin=bornes['date_fin'])

    if choix_param(request, 'export', ('xlsx',)):
        from apps.records.xlsx import build_xlsx_response

        entetes = ['Référence', 'Premier contact', 'Motif',
                   'Réouvertures', 'Échanges client']
        lignes = [[
            ligne['reference'],
            'Oui' if ligne['fcr'] else 'Non',
            ligne['motif'],
            ligne['reopen_count'],
            ligne['nb_echanges_client'],
        ] for ligne in data['tickets']]
        return build_xlsx_response(
            'sav-fcr.xlsx', entetes, lignes, sheet_title='FCR')

    return Response(data)


def sav_performance_agent_insight(request):
    """NTSRV27 — Charge et performance par agent.

    ``?date_debut=&date_fin=`` (bornes inclusives, optionnelles) et
    ``?export=xlsx``. JAMAIS un classement public/gamifié : la liste arrive
    triée alphabétiquement du sélecteur, et l'accès est réservé au tier
    responsable/admin (vérifié côté urls.py)."""
    from .selectors import performance_agent

    bornes = _bornes_periode(request)
    data = performance_agent(
        request.user.company,
        date_debut=bornes['date_debut'], date_fin=bornes['date_fin'])

    if choix_param(request, 'export', ('xlsx',)):
        from apps.records.xlsx import build_xlsx_response

        entetes = ['Agent', 'Tickets traités', 'Résolution moyenne (jours)',
                   'CSAT moyen', 'Respect SLA (%)']
        lignes = [[
            ligne['agent_nom'],
            ligne['nb_tickets_traites'],
            ligne['delai_resolution_moyen_jours'],
            ligne['csat_moyen'],
            ligne['taux_respect_sla'],
        ] for ligne in data['agents']]
        return build_xlsx_response(
            'sav-performance-agent.xlsx', entetes, lignes,
            sheet_title='Performance agent')

    return Response(data)


def sav_pareto_pannes(request):
    """XSAV14 — Pareto des pannes par modèle de produit (ou fournisseur).

    ``?group_by=produit`` (défaut) ou ``?group_by=fournisseur`` ;
    ``?date_debut=AAAA-MM-JJ&date_fin=AAAA-MM-JJ`` optionnels. Alimente les
    réclamations garantie FG83 avec des preuves chiffrées (récurrence par
    modèle/fournisseur)."""
    from .selectors import pareto_pannes

    company = request.user.company
    group_by = choix_param(
        request, 'group_by', ('produit', 'fournisseur'), 'produit')
    bornes = _bornes_periode(request)
    data = pareto_pannes(
        company, group_by=group_by,
        date_debut=bornes['date_debut'], date_fin=bornes['date_fin'])
    return Response({'group_by': group_by, 'results': data})


# ── XSAV15 — MTBF/MTTR/coût cumulé — vue d'ensemble parc ──────────────────────

def sav_fiabilite_insight(request):
    """XSAV15 — Fiabilité (MTBF/MTTR/coût) de tout le parc, triée pour
    identifier les « citrons ». Le coût cumulé n'est inclus que pour les
    utilisateurs avec `prix_achat_voir` (jamais exposé sinon)."""
    from .selectors import fiabilite_equipements
    company = request.user.company
    include_couts = bool(request.user.can_view_buy_prices)
    limit = entier_param(request, 'limit', 50, maxi=LIMITE_MAX)
    data = fiabilite_equipements(  # D-ACAL-165
        company, include_couts=include_couts, limit=limit,
        include_prix_vente=request.user.can_view_sale_prices)
    return Response({'results': data, 'couts_inclus': include_couts})


# ── ZMFG4 — Tableau de bord maintenance par équipe/statut ────────────────────

def sav_resume_par_equipe(request):
    """ZMFG4 — Résumé du dashboard SAV groupé par équipe de maintenance
    (ZMFG1). Réservé au tier responsable/admin (vérifié côté urls.py)."""
    from .selectors import resume_par_equipe
    company = request.user.company
    data = resume_par_equipe(company)
    return Response({'results': data})


# ── NTSRV8 — File d'attente par équipe + PROPOSITION de débordement ─────────

def sav_file_attente(request):
    """NTSRV8 — File d'attente par équipe de maintenance et, quand une équipe
    dépasse sa capacité déclarée, la PROPOSITION de transfert associée.

    LECTURE PURE : aucune réaffectation n'est jamais exécutée ici. Le
    transfert passe par l'action explicite
    ``tickets/{id}/reaffecter-equipe/``. Réservé au tier responsable/admin
    (vérifié côté urls.py)."""
    from .selectors import charges_equipes, file_attente_equipe

    company = request.user.company
    charges = charges_equipes(company)
    equipes = (EquipeMaintenance.objects
               .filter(company=company, actif=True)
               .order_by('nom'))
    resultats = []
    for equipe in equipes:
        file_attente = list(file_attente_equipe(equipe))
        proposition = sav_services.debordement_equipe(equipe)
        resultats.append({
            'equipe_id': equipe.pk,
            'equipe_nom': equipe.nom,
            'capacite': equipe.capacite_max_tickets_ouverts,
            'charge': charges.get(equipe.pk, 0),
            'file_attente': [{
                'id': t.pk, 'reference': t.reference,
                'client': getattr(t.client, 'nom', '') or '',
                'statut': t.statut, 'priorite': t.priorite,
                'date_ouverture': t.date_ouverture,
                'sla_due_at': t.sla_due_at,
            } for t in file_attente],
            # Toujours présent : `excedent=0` = rien à proposer.
            'debordement': proposition,
        })
    return Response({'results': resultats})


# ── ZSAV6 — Vue « activité » : file d'action suivante par ticket ────────────

def sav_file_action(request):
    """ZSAV6 — Regroupe les tickets ouverts par action attendue (à répondre/
    à planifier/à relancer/à clôturer). Réservé au tier responsable/admin
    (vérifié côté urls.py)."""
    from .selectors import file_action
    company = request.user.company
    data = file_action(company)
    return Response(data)


# ── FG89 — Prévision pièces SAV ───────────────────────────────────────────────

def sav_parts_forecast(request):
    """FG89 — Aperçu consommation de pièces SAV sur une fenêtre glissante.

    Agrège PieceConsommee par produit sur les N derniers mois, calcule la
    consommation mensuelle moyenne et suggère une quantité de réapprovisionnement.
    Interne uniquement — aucun prix d'achat n'est exposé.
    """
    from apps.sav.models import PieceConsommee
    from django.db.models import Sum

    company = request.user.company
    # ENF11 — fenêtre bornée comme le schéma (1..1200 mois) : 400, jamais 500.
    months = entier_param(request, 'months', 12, mini=1, maxi=1200)
    since = timezone.localdate() - timedelta(days=months * 30)

    qs = (PieceConsommee.objects
          .filter(company=company, date_creation__date__gte=since)
          .values('produit', 'produit__nom', 'produit__marque', 'produit__sku')
          .annotate(total_consomme=Sum('quantite'))
          .order_by('-total_consomme'))

    results = []
    for row in qs:
        mensuel_moyen = float(row['total_consomme']) / max(months, 1)
        results.append({
            'produit': row['produit'],
            'nom': row['produit__nom'],
            'marque': row['produit__marque'] or '',
            'sku': row['produit__sku'] or '',
            'total_consomme': float(row['total_consomme']),
            'mois_fenetre': months,
            'consommation_mensuelle_moy': round(mensuel_moyen, 2),
            # Suggestion : 2 mois de stock de sécurité.
            'qte_suggere_reappro': round(mensuel_moyen * 2, 1),
        })

    return Response(results)


# ── ASAV33 — les balayages SAV vivent dans ``apps/sav/tasks.py`` ───────────
# (bornés aux sociétés actives, verrou, entrées beat). Les noms historiques
# restent ici en DÉLÉGUÉS d'une ligne pour les appelants existants.

def scan_sla_breaches():
    """FG81 — délégué de ``tasks.scan_sla_breaches`` (ASAV33)."""
    from .tasks import scan_sla_breaches as _scan
    return _scan()


def scan_sla_pre_alerts_and_escalations():
    """XSAV6 — délégué de ``tasks.scan_sla_pre_alerts_and_escalations``."""
    from .tasks import scan_sla_pre_alerts_and_escalations as _scan
    return _scan()


def scan_auto_cloture_tickets_resolus():
    """XSAV24 — délégué de ``tasks.scan_auto_cloture_tickets_resolus``."""
    from .tasks import scan_auto_cloture_tickets_resolus as _scan
    return _scan()
