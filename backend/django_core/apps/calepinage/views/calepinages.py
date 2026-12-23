"""Le viewset PIVOT du module Calepinage — CAL16.

UNE SEULE FORME D'URL (CAL233) : tout l'objet métier est servi sous
``/api/django/calepinage/calepinages/<pk>/…``, les sous-ressources en
``@action`` du routeur DRF. Aucune seconde famille d'URL n'est ouverte ici.

CE QUI EST GARANTI PAR LE SOCLE, ET PAS RECODÉ
-----------------------------------------------
* ``core.viewsets.CompanyScopedModelViewSet`` (ARC2) : le queryset est filtré
  sur ``request.user.company`` et la société est POSÉE côté serveur — un
  ``company`` envoyé dans le corps n'existe pas pour le sérialiseur, donc il
  est ignoré, et un calepinage d'une autre société est INTROUVABLE (404),
  jamais « interdit » (un 403 confirmerait son existence) ;
* ``core.permissions.ScopedPermission`` + ``read_permission``/
  ``write_permission`` : lecture gardée par ``calepinage_voir``, écriture par
  ``calepinage_gerer`` (codes lus de ``apps/calepinage/permissions.py``, jamais
  écrits en littéral ici) ;
* chaque ``@action`` déclare EN PLUS sa propre garde (``PeutVoirCalepinage`` /
  ``PeutGererCalepinage``). ``get_permissions`` CUMULE les deux : la garde déclarée par l'action est un plafond
  supplémentaire, jamais une substitution qui jetterait la garde du domaine.

LES FILTRES SONT RÉELLEMENT SERVIS (leçon PV22)
------------------------------------------------
``?lead=`` ``?client=`` ``?statut=`` ``?depuis=`` ``?q=`` passent par
``selectors.appliquer_filtres_liste`` — la MÊME fonction que le sélecteur
public. Un filtre ILLISIBLE (statut inconnu, date invalide) est REFUSÉ 400 en
nommant le champ, jamais avalé en silence : un filtre ignoré fait ouvrir le
mauvais objet (``LeadWorkspace.jsx`` l'a montré).
"""
from __future__ import annotations

import copy
import json

from django.db import OperationalError
from django.utils.dateparse import parse_date, parse_datetime
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter,
    extend_schema, extend_schema_view, inline_serializer,
)
from rest_framework import filters, status
from rest_framework import serializers as drf_serializers
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.exceptions import ValidationError as DrfValidationError
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.records.openapi import ParsersParActionMixin
from apps.records.serializers import ChatterActivitySerializer
from apps.records.views import ChatterViewSetMixin
from authentication.permissions import IsResponsableOrAdmin
from core import passe_outre
from core.champs_stricts import ChaineStricte
from core.parseurs import ObjetJSON
from core.idempotency import (
    IDEMPOTENCY_KEY_HEADER, IdempotencyRecord,
    _fingerprint, _liberer, _reserver,
)
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
from core.permissions import (
    ScopedPermission, _user_has_or_legacy, declared_action_permissions,
)
from core.viewsets import CompanyScopedModelViewSet

from .. import selectors
from ..models import Calepinage
from ..permissions import (
    CAL_APPROUVER, CAL_GERER, CAL_RELEVE, CAL_VOIR,
    PeutApprouverCalepinage, PeutGererCalepinage, PeutLireOuEcrireCalepinage,
    PeutLireOuReleverCalepinage, PeutVoirCalepinage, ecriture_de_releve,
)
from ..serializers import (
    CalepinageLectureSerializer, CalepinageSerializer,
    CalepinageVarianteSerializer, FORME_DETAIL_CALEPINAGE, corps_obligatoire,
    MOTIF_ETAT_RAPIDE, REPONSE_REFUS_GENERER_DEVIS, etat_conception_du_calepinage,
    forme_du_contrat, forme_reponse, optimiser_du_detail, surfaces_chiffrables,
)
# CAL52 — la sous-ressource « photos de site » vit dans SON fichier
# (``views/photos.py``) : une base de plus, zéro logique ajoutée ici.
from .schemas_calepinages import (
    CORPS_CREATION, CORPS_GENERER_DEVIS, CORPS_LAYOUT_RESSERRE, PARAM_IF_MATCH, PUBLICATION_DEVIS, REFUS_VENTES,
    REPONSE_JETON_MANQUANT, SECTION_RESSERRE, VERSION_LIGNE,
)
from .photos import PhotosSiteMixin
# CAL64 — idem pour le relevé terrain mobile (``views/releve.py``).
from .releve import ReleveTerrainMixin
# CAL174 — les SOUS-RESSOURCES de sortie vivent dans leur propre module de vues, greffées ICI.
from .sorties import SortiesMixin
from .liste_compteurs import ListeCompteursMixin  # effectifs par statut de la liste
from ..services.devis_retenu import memoriser_option_dessinee
from ..services.devis import (
    DevisRefuse, generer_devis, refus_calepinage_occupe, reponses_du_corps, resynchroniser_devis,
)
from ..services import besoin_auto, bornes_saisie, lecture_liste
from ..services.approbation import LIBELLES_STATUT, statut_derive
from ..services.layout import (
    MESSAGE_JETON_VERSION_MANQUANT,
    DocumentModifie, LayoutRefuse, empreinte_document, layout_decrit_une_geometrie,
)
# ACAL196 — référence et aperçu : UNE définition, lue aussi par la liste.
from ..services.presentation import image_apercu, reference_calepinage
# ACAL191 — dérive du GPS du lead : mesure (lecture) et deux gestes versionnés.
from ..services import repere as service_repere
from ..services.site import point_de_repli, site_de_repli
from ..services.repere import (
    RepereRefuse, avertissement_derive, etat_derive, repere_du_lead,
)
from ..services.variantes import (
    VarianteRefusee, creer_variante, modifier_variante, retenir_variante,
    supprimer_variante,
)
from ..services.versions import VersionInvalide, restaurer_version
from ..services.zones import natures_admises
from .electrique import ElectriqueActionsMixin
from .schema import SchemaUnifilaireMixin  # CAL195

import logging

logger = logging.getLogger(__name__)

__all__ = ['CalepinageViewSet', 'contexte_conception', 'detail_calepinage']


class ActionIdempotenteMixin:
    """CAL21 — le contrat ``Idempotency-Key`` de ``core.idempotency``, pour une
    ``@action``.

    ``IdempotentCreateMixin`` ne couvre que ``create`` ; une action métier en a
    autant besoin — un double-clic ou un rejeu réseau ne doit pas basculer deux
    fois la variante retenue d'un dossier.

    L'EMPREINTE inclut la CIBLE et le nom de l'action, pas seulement le corps :
    sans cela, deux ``retenir`` sur DEUX variantes, envoyés avec la même clé et
    un corps vide, auraient la même empreinte et le second rejouerait la
    réponse du premier — il aurait retenu la mauvaise variante EN SILENCE.
    (Un autre module du dépôt porte le même mixin ; on ne l'importe pas — une
    app n'importe jamais les vues d'une autre.)
    """

    def _cle_idempotence(self, request):
        brut = (request.META.get(IDEMPOTENCY_KEY_HEADER)
                or request.headers.get('Idempotency-Key'))
        return brut.strip()[:255] if brut else None

    def _empreinte_idempotence(self, request):
        return _fingerprint({
            'action': getattr(self, 'action', ''),
            'cible': str(self.kwargs.get('pk', '')),
            'sous_cible': str(self.kwargs.get('variante_id', '')),
            'corps': json.loads(json.dumps(request.data, default=str)),
        })

    def executer_idempotent(self, request, calcul):
        cle = self._cle_idempotence(request)
        if not cle:
            return calcul()
        company = getattr(request.user, 'company', None)
        endpoint = '%s.%s' % (type(self).__qualname__,
                              getattr(self, 'action', ''))
        empreinte = self._empreinte_idempotence(request)
        if company is None:
            return calcul()
        # ACAL2047 — la clé est RÉSERVÉE avant le calcul (primitive de
        # ``core.idempotency``, celle d'AGNR40) : un second envoi arrivé
        # pendant que le premier tourne encore ne crée rien (409 « en
        # cours »), un second envoi après coup rejoue la réponse mémorisée.
        reservation = _reserver(company, endpoint, cle, empreinte)
        if isinstance(reservation, Response):
            return reservation
        try:
            reponse = calcul()
        except BaseException:
            _liberer(reservation)
            raise
        if reponse.status_code >= 400:
            # Un refus n'est pas mémorisé : corriger puis renvoyer la même
            # clé doit pouvoir réussir.
            _liberer(reservation)
            return reponse
        try:
            # NORMALISÉ avant écriture : un `Decimal` ou un `datetime` resté
            # dans le corps ferait échouer le `json.dumps` du JSONField.
            reservation.etat = IdempotencyRecord.Etat.TERMINE
            reservation.response_status = reponse.status_code
            reservation.response_body = json.loads(
                json.dumps(reponse.data, default=str))
            reservation.save(update_fields=[
                'etat', 'response_status', 'response_body'])
        except Exception:  # l'idempotence est un CONFORT : elle
            # ne fait jamais échouer une action qui a déjà réussi.
            logger.warning("executer idempotent : échec ignoré, comportement dégradé", exc_info=True)
            _liberer(reservation)
        return reponse


#: YAPIC6 — les identifiants de SOUS-RESSOURCE (une variante, une version)
#: ne sont pas des champs du modèle pivot : sans cette déclaration,
#: drf-spectacular ne sait pas les typer et publie un paramètre muet.
def _param_chemin(nom, description):
    return OpenApiParameter(name=nom, type=OpenApiTypes.INT,
                            location=OpenApiParameter.PATH,
                            description=description)


#: ERR-ENF11-FUZZ-CALEPINAGE — les formes de réponse PARTAGÉES de ce fichier
#: (clés de premier niveau ; les sous-documents restent libres).
_FORME_ECRITURE_LAYOUT = forme_reponse(
    'CalepinageLayoutEcrit', 'roof_layout', 'layout_hash', 'inchange',
    'version', 'empreinte_document')
_FORME_LAYOUT_LU = forme_reponse(
    'CalepinageLayoutLu', 'roof_layout', 'layout_hash', 'empreinte_document')
#: ``?etiquette=`` : identifiants entiers POSITIFS séparés par des virgules
#: (jetons vides ignorés) — la règle de ``services/etiquettes.py``, publiée.
_MOTIF_ETIQUETTES = (r'^\s*(?:0*[1-9][0-9]*)?\s*'
                     r'(?:,\s*(?:0*[1-9][0-9]*)?\s*)*$')


#: ACAL120 — DELETE / PUT sur ``calepinages/<pk>/`` : 405, archiver est
#: l'unique geste (le renommage passe par PATCH).
MESSAGE_DELETE_REFUSE = ('Un calepinage ne se supprime pas : archivez le '
                         'calepinage (réversible).')
MESSAGE_PUT_REFUSE = ('Remplacement complet refusé : modifiez par PATCH, ou '
                      'archivez le calepinage.')


class _OrdreStatutDerive(filters.OrderingFilter):
    """ACAL114 — ``?ordering=statut`` ordonne le statut DÉRIVÉ de
    l'approbation (annotation ``statut_derive``), jamais la colonne figée."""

    def filter_queryset(self, request, queryset, view):
        ordre = self.get_ordering(request, queryset, view)
        if ordre and any(o.lstrip('-') == 'titre' for o in ordre):
            # T4-X3-011 — « Titre » range le titre AFFICHÉ (client, lead, titre,
            # repli), sans casse ni accents — jamais la colonne ``titre`` brute.
            from ..selectors import annoter_titre_tri

            queryset = annoter_titre_tri(queryset)
            ordre = [('-' if o.startswith('-') else '') + 'titre_tri'
                     if o.lstrip('-') == 'titre' else o for o in ordre]
            if any(o.lstrip('-') == 'statut' for o in ordre):
                from ..services.approbation import annoter_statut_derive

                queryset = annoter_statut_derive(queryset)
                ordre = [('-' if o.startswith('-') else '') + 'statut_derive'
                         if o.lstrip('-') == 'statut' else o for o in ordre]
            return queryset.order_by(*ordre, '-id')
        if ordre and any(o.lstrip('-') == 'statut' for o in ordre):
            from ..services.approbation import annoter_statut_derive

            ordre = [('-' if o.startswith('-') else '') + 'statut_derive'
                     if o.lstrip('-') == 'statut' else o for o in ordre]
            return annoter_statut_derive(queryset).order_by(*ordre)
        return super().filter_queryset(request, queryset, view)


@extend_schema_view(
    # ENF11 (nocturne 15/10) — ACAL179 refuse toute clé ni inscriptible ni
    # ignorée d'un PATCH : le corps publié le dit (additionalProperties false).
    partial_update=extend_schema(
        responses=CalepinageLectureSerializer,
        extensions={EXTENSION_CORPS_RESSERRE: {
            'properties': {cle: {} for cle in CalepinageSerializer.cles_patch()},
            'additionalProperties': False}}),
    list=extend_schema(responses=CalepinageLectureSerializer(many=True),
                       parameters=[
        OpenApiParameter('q', OpenApiTypes.STR, OpenApiParameter.QUERY,
                         required=False,
                         description="Recherche libre (titre, référence, client)."),
        OpenApiParameter('statut', {'type': 'string', 'enum': ['', *Calepinage.Statut.values]},
                         OpenApiParameter.QUERY, required=False,
                         description="Statut du calepinage (vocabulaire du serveur ; vide = tous)."),
        OpenApiParameter('etape_commerciale',
                         {'type': 'string', 'enum': ['', *selectors.ETAPES_COMMERCIALES]},
                         OpenApiParameter.QUERY, required=False,
                         description="Étape commerciale (brouillon, pret_a_envoyer, "
                                     "devis_envoye, signe ; vide = toutes)."),
        OpenApiParameter('depuis', OpenApiTypes.DATE, OpenApiParameter.QUERY,
                         required=False,
                         description="Date AAAA-MM-JJ : calepinages modifiés depuis "
                                     "(le serveur lit aussi un horodatage ISO 8601)."),
        OpenApiParameter('lead', OpenApiTypes.INT, OpenApiParameter.QUERY,
                         required=False,
                         description="Identifiant du lead."),
        OpenApiParameter('client', OpenApiTypes.INT, OpenApiParameter.QUERY,
                         required=False,
                         description="Identifiant du client."),
        OpenApiParameter('responsable', OpenApiTypes.INT, OpenApiParameter.QUERY,
                         required=False,
                         description="Identifiant du responsable."),
        OpenApiParameter('etiquette', {'type': 'string', 'pattern': _MOTIF_ETIQUETTES},
                         OpenApiParameter.QUERY, required=False,
                         description="Identifiant(s) d'étiquette, séparés par des virgules (ET logique)."),
    ]),
)
class CalepinageViewSet(ParsersParActionMixin, PhotosSiteMixin, ReleveTerrainMixin,
                        ChatterViewSetMixin, ActionIdempotenteMixin, ListeCompteursMixin,
                        ElectriqueActionsMixin, SortiesMixin,
                        SchemaUnifilaireMixin, CompanyScopedModelViewSet):
    """CRUD du pivot ``Calepinage`` + ses sous-ressources en ``@action``.

    CAL26 — le chatter est celui de la PLATEFORME (``records``) :
    ``chatter/historique`` (GET) et ``chatter/noter`` (POST) sont hérités de
    ``apps.records.views.ChatterViewSetMixin``. Aucune classe ``…Activity``
    maison n'existe dans ce module, et aucune seconde API de chatter n'est
    ouverte.
    """

    # CALX406 — ``responsable`` chargé d'avance : la colonne de la liste le
    # lit sur chaque ligne sans requête de plus (budget CALX390).
    queryset = Calepinage.objects.select_related(
        'client', 'devis', 'responsable').all()
    serializer_class = CalepinageSerializer
    filter_backends = [_OrdreStatutDerive]
    ordering_fields = ['created_at', 'updated_at', 'statut', 'titre',
                       'statut_derive']

    read_permission = CAL_VOIR

    # Fuzz CI #997 : le corps de création est un objet JSON (responsable/custom_data
    # typés) ; un multipart n'en porte que des chaînes → JSON seul, sans toucher aux uploads.
    parsers_par_action = {
        'create': [JSONParser],
        'partial_update': [JSONParser],
        # ERR-ENF11-FUZZ-CALEPINAGE — ces corps portent des objets / des entiers
        # (``layout``, ``entree_electrique``, ``tag_id``, ``systeme_id``...) qu'un
        # formulaire ne sait pas dire (tout y est chaine, un objet y devient
        # ``""``) : le schema ne publie que le JSON, le serveur ne lit que lui.
        'chatter_noter': [JSONParser], 'layout': [JSONParser],
        'import_layout': [JSONParser], 'evaluer_electrique': [JSONParser],
        'entree_electrique': [JSONParser], 'etiquettes': [JSONParser],
        'fixation': [JSONParser], 'variantes': [JSONParser],
        'schema_unifilaire': [JSONParser], 'releve': [JSONParser],
        'releve_detail': [JSONParser], 'releve_visite': [JSONParser],
        'variantes_par_module': [JSONParser]}

    #: CALX347 — la décision d'approbation exige ``calepinage_approuver``, pas
    #: ``calepinage_gerer`` : un porteur de GÉRER seul n'y a pas droit, et un
    #: relecteur qui n'a QUE le code d'approbation doit pouvoir décider. Le
    #: défaut ``ScopedPermission`` (lu ci-dessous côté écriture) appliquerait
    #: sinon ``calepinage_gerer`` à TOUTE ``@action`` — y compris celle-ci — en
    #: CUMUL avec la garde déclarée par l'action (jamais en substitution,
    #: cf. ``get_permissions`` plus bas) : sans cette exception, un relecteur
    #: sans ``calepinage_gerer`` échouerait le volet ``ScopedPermission`` alors
    #: même que ``PeutLireOuApprouverCalepinage`` (l'action) l'autorise — 403
    #: au lieu de 200. Patron identique à ``apps.visites.views.
    #: VisiteTerrainViewSet.write_permission`` (VTA10) : une PROPRIÉTÉ, pas un
    #: ``get_permissions()`` réécrit, pour qu'aucune garde déclarée sur une
    #: ``@action`` ne soit jamais écrasée en silence.
    #: ACAL831 — ``pompage`` (POST) est un CALCUL ouvert à ``calepinage_voir``
    #: (garde déclarée ``PeutVoirCalepinage``) ; seul l'enregistrement du
    #: dernier rendu exige ``calepinage_gerer`` (``_enregistrer_dernier``).
    #: ACAL846 — ``ecart_mesures`` (POST, rien d'enregistré) est gardée
    #: ``PeutApprouverCalepinage`` : le porteur de ``calepinage_approuver``
    #: SEUL doit passer (sinon le volet ``ScopedPermission`` exige
    #: ``calepinage_gerer`` en plus : 403 au lieu de 200).
    PERMISSIONS_ECRITURE_PAR_ACTION = {'approbation': CAL_APPROUVER,
                                       'profil_depart': CAL_APPROUVER,
                                       'ecart_mesures': CAL_APPROUVER,
                                       'pompage': CAL_VOIR}

    @property
    def write_permission(self):
        # D-ACAL-106 — une écriture DU RELEVÉ accepte ``calepinage_releve`` à
        # la place de GÉRER ; le porteur de GÉRER reste lu sur GÉRER.
        requete = getattr(self, 'request', None)
        # Le droit GÉRER est lu AVANT le corps : son porteur ne fait jamais
        # parser la requête pendant la vérification des droits.
        if (requete is not None
                and not _user_has_or_legacy(requete.user, CAL_GERER)
                and ecriture_de_releve(requete, self)):
            return CAL_RELEVE
        return self.PERMISSIONS_ECRITURE_PAR_ACTION.get(
            getattr(self, 'action', None), CAL_GERER)

    def initial(self, request, *args, **kwargs):
        # Passe-outre du directeur (vague 2, 03/12/2026) — sans ce suivi, aucun gel de conception ne tombe ; la trace
        # des gels franchis (verrou, ``sync-devis``) s'écrit à la réponse (``ventes.selectors_calepinage``).
        from apps.ventes.selectors_calepinage import suivre_passe_outre_conception
        suivre_passe_outre_conception(request)
        super().initial(request, *args, **kwargs)

    def finalize_response(self, request, response, *args, **kwargs):
        from apps.ventes.selectors_calepinage import tracer_passe_outre_conception
        response = super().finalize_response(request, response, *args, **kwargs)
        tracer_passe_outre_conception(request, response)
        return response

    def get_permissions(self):
        """``ScopedPermission`` TOUJOURS, + la garde déclarée par l'action.

        Cumul et jamais substitution : sans ``declared_action_permissions``,
        le ``permission_classes=`` d'une ``@action`` serait complètement
        inopérant (cf. ``core.permissions``).
        """
        permissions = [ScopedPermission()]
        declared = declared_action_permissions(self)
        if declared is not None:
            permissions.extend(declared)
        return permissions

    # ── ACAL293 — une note du chatter notifie le responsable ───────────────
    @extend_schema(
        request=inline_serializer('CalepinageNoteCorps', {
            # Texte non blanc SANS caractere nul (motif publie) : un NUL ou un
            # demi-substitut cassait l'INSERT du chatter (500).
            'body': ChaineStricte()}),
        responses={201: ChatterActivitySerializer})
    @action(detail=True, methods=['post'], url_path='chatter/noter',
            permission_classes=[IsResponsableOrAdmin])
    def chatter_noter(self, request, pk=None):
        """La note est écrite par ``records`` (inchangé), PUIS le responsable
        du calepinage — à défaut le propriétaire du lead — reçoit UNE
        notification avec le lien et l'extrait. Best-effort : une notification
        en échec ne fait jamais échouer la note déjà écrite. Survivant de
        l'ancien jumeau ``services/commentaires.py`` (CAL205), supprimé."""
        self.get_object()  # L'OBJET D'ABORD : 404 d'un id etranger
        corps = request.data if isinstance(request.data, dict) else {}
        note = corps.get('body')
        if isinstance(note, str) and any(
                c == chr(0) or 0xD800 <= ord(c) <= 0xDFFF for c in note):
            return Response(
                {'body': ["La note contient un caractere interdit (caractere "
                          "nul ou illisible) : corrigez la saisie."]},
                status=status.HTTP_400_BAD_REQUEST)
        reponse = super().chatter_noter(request, pk=pk)
        if reponse.status_code == 201:
            _notifier_la_note(self.get_object(), request.user,
                              (request.data.get('body') or '').strip())
        return reponse

    # ── Liste : des filtres qui filtrent VRAIMENT ──────────────────────────
    def get_queryset(self):
        params = getattr(self.request, 'query_params', {}) or {}
        # ACAL295 — LE prédicat d'accès (``selectors.calepinages_visibles``) :
        # société + filtres de liste + vue restreinte au responsable, le même
        # pour la liste, le détail et chaque action ``detail=True``.
        # ACAL119 (D-ACAL-25) — seule la LISTE écarte les archivés ; toute
        # action sur un calepinage de sa société le retrouve (lectures 200
        # avec mention « archivé », écritures 409 nommées — jamais 404).
        lignes = selectors.calepinages_visibles(
            self.request.user, base=super().get_queryset(),
            inclure_archives=getattr(self, 'action', None) != 'list',
            # ACAL1349 — un exemple se LIT par son identifiant (Résultats) ; seule la liste l'écarte.
            inclure_exemples=(getattr(self, 'action', None) != 'list'
                              and self.request.method in SAFE_METHODS),
            lead_id=_entier(params.get('lead'), 'lead'),
            client_id=_entier(params.get('client'), 'client'),
            statut=None if self.sans_filtre_statut else _statut(params.get('statut')),
            etape_commerciale=(None if self.sans_filtre_statut
                               else _etape_commerciale(params.get('etape_commerciale'))),
            depuis=_moment(params.get('depuis')),
            q=params.get('q'))
        # CALX406 — ``?responsable=<id>`` : la colonne « Responsable » de la
        # liste filtre VRAIMENT (leçon PV22) ; illisible ⇒ 400 qui le nomme.
        responsable_id = _entier(params.get('responsable'), 'responsable')
        if responsable_id:
            lignes = lignes.filter(responsable_id=responsable_id)
        # CALX343 — ``?etiquette=<id>`` (répétable, ET logique) : filtre porté
        # par ``services/etiquettes.py`` (``records.TaggedItem``), jamais par
        # ``selectors.py``. Absent ⇒ rien n'est filtré ; illisible ⇒ 400 qui
        # NOMME le champ (leçon PV22).
        valeurs = (params.getlist('etiquette')
                   if hasattr(params, 'getlist') else [])
        if not valeurs:
            return lignes
        from ..services.etiquettes import (
            EtiquetteRefusee, filtrer_par_etiquette,
        )
        try:
            return filtrer_par_etiquette(lignes, valeurs)
        except EtiquetteRefusee as refus:
            raise DrfValidationError({refus.champ: str(refus)})

    #: ACAL119 — la SEULE écriture admise sur un calepinage archivé.
    #: ACAL187 — « Dupliquer » crée une COPIE (la source n'est pas écrite) :
    #: une source archivée se duplique, sans cible (``_hors_unicite``).
    ACTIONS_ADMISES_SUR_ARCHIVE = frozenset({'restaurer_corbeille',
                                             'dupliquer'})

    def get_object(self):
        """ACAL119 — le point commun de TOUTES les routes ``detail=True`` du
        module (vue racine + rattachements) : une méthode non sûre sur un
        calepinage archivé ⇒ 409 nommé (``refuser_ecriture_si_archive``),
        sauf « Restaurer » ; une lecture est servie telle quelle."""
        calepinage = super().get_object()
        if (self.request.method not in SAFE_METHODS
                and getattr(self, 'action', None)
                not in self.ACTIONS_ADMISES_SUR_ARCHIVE):
            from ..services.archivage import refuser_ecriture_si_archive

            refuser_ecriture_si_archive(calepinage)
        return calepinage

    @extend_schema(request=CORPS_CREATION,
                   responses={201: CalepinageLectureSerializer,
                              409: inline_serializer(
                                  'CalepinageCreationConflit', {
                                      'lead': drf_serializers.CharField(
                                          required=False),
                                      'calepinage_existant':
                                          drf_serializers.IntegerField(
                                              required=False),
                                      'detail': drf_serializers.CharField(
                                          required=False),
                                  })})
    @corps_obligatoire
    def create(self, request, *args, **kwargs):
        """ACAL182 — la porte de l'écran Nouveau passe par ``creation.py``.

        Le sérialiseur VALIDE (lead XOR client, lead/client/responsable de la
        société) ; la création elle-même est celle des autres portes —
        ``ouvrir_ou_creer_pour_lead`` (verrou, un seul calepinage ouvert par
        lead, chatter, client du lead, même titre de repli) ou
        ``creer_pour_client``. Un lead qui a déjà un calepinage OUVERT ⇒ 409
        ``{lead, calepinage_existant}`` (contrat
        ``calepinage_creation_conflit.json``), rien n'est créé. Société et
        auteur toujours posés côté serveur, jamais lus du corps.
        """
        from ..services.creation import (
            CreationRefusee, corps_conflit, creer_pour_client,
            ouvrir_ou_creer_pour_lead,
        )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        donnees = serializer.validated_data
        company = request.user.company
        titre = str(donnees.get('titre') or '')
        responsable = donnees.get('responsable')
        try:
            if donnees.get('lead_id'):
                calepinage, cree = ouvrir_ou_creer_pour_lead(
                    donnees['lead_id'], company, user=request.user,
                    titre=titre, responsable=responsable)
                if not cree:
                    return Response(corps_conflit(calepinage, request.user),
                                    status=status.HTTP_409_CONFLICT)
            else:
                client = donnees.get('client')
                calepinage = creer_pour_client(
                    getattr(client, 'pk', None), company, user=request.user,
                    titre=titre, responsable=responsable)
        except CreationRefusee as refus:
            return Response({refus.champ or 'detail': str(refus)},
                            status=status.HTTP_400_BAD_REQUEST)
        # Les autres champs écrivables du formulaire (statut, devis…) gardent
        # leur effet d'aujourd'hui, posés sur le calepinage créé.
        # Lot 3 critique #8 — ``custom_data`` (ACAL294) validé au POST est
        # aussi POSÉ, jamais validé puis jeté.
        restants = [champ for champ in ('statut', 'devis', 'custom_data')
                    if champ in donnees]
        for champ in restants:
            setattr(calepinage, champ, donnees[champ])
        if restants:
            calepinage.save(update_fields=restants + ['updated_at'])
        return Response(self.get_serializer(calepinage).data,
                        status=status.HTTP_201_CREATED)

    # ENF11 — PUT et DELETE répondent 405 PAR DESIGN (ACAL120) : ces méthodes ne
    # sont pas des opérations de l'API, elles ne figurent donc pas au schéma
    # (PATCH + `archiver/` sont les seuls gestes).
    #: Méthodes que le détail REFUSE (405) tout en restant routées : ``update``
    #: sert le PATCH, ``destroy`` garde le 404 d'isolation société.
    METHODES_REFUSEES = ('PUT', 'DELETE')

    def _allowed_methods(self):
        """CI #956 (fuzz) — l'en-tête ``Allow`` (OPTIONS, 405) annonçait PUT et
        DELETE, absents du schéma : il ne liste que les méthodes servies.

        Seule la route de l'OBJET (``calepinages/{id}/``, dont PUT/DELETE
        mènent à ``update``/``destroy``) les retire : une sous-route de détail
        (``etiquettes/``, ``photos/{photo_id}/``…) sert son propre DELETE/PUT
        et doit l'annoncer (fuzz r13 : « missing documented methods »)."""
        action_map = getattr(self, 'action_map', None) or {}
        refusees = {m for m in self.METHODES_REFUSEES
                    if action_map.get(m.lower()) in ('update', 'destroy')}
        return [m for m in super()._allowed_methods() if m not in refusees]

    @extend_schema(exclude=True)
    def update(self, request, *args, **kwargs):
        """ACAL180 — un refus de rattachement répond 409 avec le corps du
        contrat (``calepinage_creation_conflit.json``), rien n'est écrit."""
        from ..services.liens import RattachementRefuse

        if not kwargs.get('partial'):
            # ACAL120 — PUT (remplacement complet) n'est pas servi : on
            # modifie par PATCH (R3). L'objet est d'abord RÉSOLU dans la
            # société : un calepinage d'ailleurs reste 404 (isolation).
            self.get_object()
            raise MethodNotAllowed(request.method, detail=MESSAGE_PUT_REFUSE)
        try:
            return super().update(request, *args, **kwargs)
        except RattachementRefuse as refus:
            return Response(refus.corps, status=refus.statut)

    @extend_schema(exclude=True)
    def destroy(self, request, *args, **kwargs):
        """ACAL120 — un calepinage ne se SUPPRIME jamais : 405, rien n'est
        détruit (versions, variantes, photos intactes) ; archiver est
        l'unique geste (``POST archiver/``, réversible). L'objet est
        d'abord résolu dans la société : d'ailleurs, c'est 404."""
        self.get_object()
        raise MethodNotAllowed(request.method, detail=MESSAGE_DELETE_REFUSE)

    def perform_update(self, serializer):
        """ACAL180 — lead, client et responsable passent par
        ``liens.changer_rattachement`` (brouillon seulement, un seul ouvert
        par lead, chatter ancien → nouveau) ; le reste du corps est écrit par
        le sérialiseur, dans la MÊME transaction."""
        from django.db import transaction

        from ..services.liens import changer_rattachement

        donnees = serializer.validated_data
        rattachement = {cle: donnees.pop(cle)
                        for cle in ('lead_id', 'client', 'responsable')
                        if cle in donnees}
        with transaction.atomic():
            if rattachement:
                changer_rattachement(serializer.instance,
                                     user=self.request.user, **rattachement)
            super().perform_update(serializer)

    def filter_queryset(self, queryset):
        """CALX390 — la LISTE charge d'avance les lignes du devis lié.

        ``CalepinageSerializer`` publie ``layout_stale``/``layout_nb_panneaux``
        pour CHAQUE ligne, lus sur le devis (``select_related('devis')``) et
        ses lignes : sans ce ``prefetch_related``, chaque calepinage rattaché
        à un devis coûtait sa propre requête de lignes (N+1). Réservé à la
        liste : le détail et les actions n'en lisent pas les lignes.
        Budget gardé par ``docs/query-budgets.yml`` et
        ``tests/test_calx390_budgets_requetes.py``.
        """
        queryset = super().filter_queryset(queryset)
        if getattr(self, 'action', None) == 'list':
            # ACAL122 — la liste ne charge JAMAIS ``resultat`` (série horaire
            # de 8 760 points par ligne) : le sérialiseur ne l'expose pas.
            # ``roof_layout`` reste chargé (layout_stale / nb_panneaux). ACAL1343 — le
            # PRODUIT de chaque ligne aussi (classement panneau : 1 requête par ligne de devis sinon).
            queryset = lecture_liste.annoter(queryset.prefetch_related('devis__lignes__produit').defer('resultat'))
        return queryset

    # ── Détail : l'agrégat du contrat CAL1 ─────────────────────────────────
    @extend_schema(responses=FORME_DETAIL_CALEPINAGE)
    def retrieve(self, request, *args, **kwargs):
        """CAL17 — TOUT ce que la fiche calepinage affiche, en UN appel.

        Sans agrégat, l'écran ouvrirait quatre requêtes et chaque lane
        inventerait sa forme (incident PACT10 du 03/08/2026). La forme est
        celle de ``contract_samples/calepinage_detail.json`` : toutes les clés
        TOUJOURS présentes, une grandeur non mesurée à ``null`` et jamais à
        ``0``. Lecture PURE (aucun statut, aucun layout n'est écrit) ; un
        calepinage d'une autre société est introuvable (404, get_queryset).
        """
        return Response(selectors.detail_lu_une_fois(detail_calepinage, self.get_object(), request))

    # ── La conception elle-même ────────────────────────────────────────────
    @extend_schema(methods=['GET'], responses=_FORME_LAYOUT_LU)
    @extend_schema(
        methods=['POST'], parameters=[PARAM_IF_MATCH],
        request=inline_serializer('CalepinageLayoutCorps', {
            'roof_layout': drf_serializers.JSONField(required=False),
            'layout': drf_serializers.JSONField(required=False)}),
        responses={200: _FORME_ECRITURE_LAYOUT,
                   428: REPONSE_JETON_MANQUANT},
        extensions=CORPS_LAYOUT_RESSERRE)
    @corps_obligatoire
    @action(detail=True, methods=['get', 'post'], url_path='layout',
            permission_classes=[PeutLireOuEcrireCalepinage])
    def layout(self, request, pk=None):
        """CAL18 — lit (GET) ou enregistre (POST) la conception du calepinage.

        Le corps POST EST le layout sérialisé, et les enveloppes
        ``{"layout": …}`` / ``{"roof_layout": …}`` sont acceptées telles
        quelles. SEULS ``roof_layout`` / ``layout_hash`` sont touchés — aucun
        statut n'est écrit (règle #4).

        L'écriture passe par ``services.enregistrer_layout`` (CAL13), jamais
        par une écriture directe de vue : c'est lui qui calcule l'empreinte
        (``apps.ventes.services.layout_hash``, jamais recodée) et qui dépose
        une VERSION quand — et seulement quand — la conception a changé. Un
        renvoi à l'identique répond donc ``{"inchange": true}`` sans créer de
        version. Un corps vide est refusé en français ; un calepinage d'une
        autre société est introuvable (404, ``get_queryset``).
        """
        if request.method.lower() == 'post':
            # ENF11 nocturne — l'en-tête OBLIGATOIRE se refuse AVANT tout
            # contrôle d'ÉTAT : un calepinage archivé sans If-Match répondait
            # 409 (état) alors que la précondition manquait. Existence et
            # portée société d'abord (404 d'un id étranger), puis le jeton
            # (428), puis seulement le garde « archivé » de ``get_object``.
            calepinage = super().get_object()
            if _jeton_if_match(request) is None:
                return Response({'detail': MESSAGE_JETON_VERSION_MANQUANT},
                                status=status.HTTP_428_PRECONDITION_REQUIRED)
        calepinage = self.get_object()  # borné société par get_queryset
        if request.method.lower() == 'get':
            return Response({
                'roof_layout': besoin_auto.document_servi(calepinage.roof_layout),
                'layout_hash': calepinage.layout_hash or None,
                # ACAL22 — le jeton If-Match de la prochaine écriture.
                'empreinte_document': (
                    empreinte_document(calepinage.roof_layout) or None),
            })

        payload = _corps_de_layout(request.data)
        if payload is None:
            return Response(
                {'roof_layout': "Conception manquante ou invalide : le corps "
                                "attendu est le document de conception."},
                status=status.HTTP_400_BAD_REQUEST)
        # ACAL316 (C-ACAL-044) — If-Match OBLIGATOIRE (sans jeton : 428, rien n'est écrit) ; document
        # vide ⇒ ETag vide ``""``. Comparé sous verrou à l'empreinte stockée (jamais layout_hash) ;
        # les écrivains serveur internes appellent ``enregistrer_layout`` directement.
        base = _jeton_if_match(request)
        if base is None:
            return Response({'detail': MESSAGE_JETON_VERSION_MANQUANT},
                            status=status.HTTP_428_PRECONDITION_REQUIRED)
        try:
            resultat = bornes_saisie.enregistrer_layout_borne(  # lot 50 (rejeu 18) : bornes de saisie d'abord
                calepinage, payload, user=request.user, base_empreinte=base, valider_factures=True)  # ACAL1927
        except DocumentModifie as conflit:
            return Response(conflit.corps(), status=status.HTTP_409_CONFLICT)
        except LayoutRefuse as refus:
            return Response({refus.champ or 'roof_layout': str(refus)},
                            status=status.HTTP_400_BAD_REQUEST)
        memoriser_option_dessinee(calepinage)  # ACAL1951 — l'option que le dessin vise
        return Response(_reponse_ecriture(calepinage, resultat))

    @extend_schema(
        request=inline_serializer('CalepinageLayoutSectionCorps', {
            # ERR-ENF11-FUZZ-CALEPINAGE — jeton (vide admis : document encore
            # vide) publié ; la liste blanche de `cle` vit dans SECTION_RESSERRE
            # (anyOf : racines OU zones), sans composant d'énumération neuf.
            'cle': drf_serializers.CharField(),
            'valeur': drf_serializers.JSONField(required=False),
            'zone_id': drf_serializers.CharField(required=False),
            'champs': drf_serializers.JSONField(required=False),
            'base_empreinte': drf_serializers.CharField(allow_blank=True)}),
        responses=_FORME_ECRITURE_LAYOUT, extensions=SECTION_RESSERRE)
    @action(detail=True, methods=['post'], url_path='layout/section',
            permission_classes=[PeutLireOuReleverCalepinage],
            parser_classes=[JSONParser])  # valeur/champs : objets JSON
    def layout_section(self, request, pk=None):
        """ACAL22 (C-ACAL-044) — écrit UNE section du document.

        Corps (contrat ``calepinage_layout_section.json``) : soit
        ``{cle ∈ {horizonProfile, poseSurfaces, underlay}, valeur,
        base_empreinte}``, soit ``{cle: 'zones', zone_id, champs,
        base_empreinte}``. Jeton périmé ⇒ 409 ``{detail, code:
        'document_modifie', empreinte_courante}`` et rien n'est écrit ; clé
        hors liste blanche ⇒ 400 ``{cle}``. L'écriture passe par
        ``services.layout.enregistrer_section`` → ``enregistrer_layout``
        (seul écrivain, verrou CAL207 inchangé). Borné société par
        ``get_queryset`` (404 pour un id étranger).
        """
        calepinage = self.get_object()
        corps = request.data if isinstance(request.data, dict) else {}
        cle = corps.get('cle')
        valeur = corps.get('champs') if cle == 'zones' else corps.get('valeur')
        try:
            resultat = bornes_saisie.enregistrer_section_bornee(  # lot 50 (rejeu 18) : bornes de saisie d'abord
                calepinage, cle, valeur,
                base_empreinte=corps.get('base_empreinte'),
                zone_id=corps.get('zone_id'), user=request.user)
        except DocumentModifie as conflit:
            return Response(conflit.corps(), status=status.HTTP_409_CONFLICT)
        except LayoutRefuse as refus:
            # ERR-ENF11-FUZZ-CALEPINAGE — une zone NOMMÉE absente du document
            # est une ressource introuvable (404) ; zone_id absent reste 400.
            introuvable = (refus.champ == 'zone_id'
                           and corps.get('zone_id') not in (None, ''))
            return Response({refus.champ or 'roof_layout': str(refus)},
                            status=status.HTTP_404_NOT_FOUND if introuvable
                            else status.HTTP_400_BAD_REQUEST)
        return Response(_reponse_ecriture(calepinage, resultat))

    # ── Le pont vers le devis : appeler, jamais refaire ────────────────────
    @extend_schema(
        request=CORPS_GENERER_DEVIS,
        responses={200: PUBLICATION_DEVIS, 201: PUBLICATION_DEVIS,
                   409: REPONSE_REFUS_GENERER_DEVIS})
    @action(detail=True, methods=['post'], url_path='generer-devis',
            permission_classes=[PeutGererCalepinage])
    def generer_devis(self, request, pk=None):
        """CAL24 — crée (ou RETROUVE) le devis de ce calepinage.

        Le chemin canonique existe déjà et n'est pas doublé :
        ``apps.ventes.services.build_devis_from_layout``, appelé par
        ``services.devis.generer_devis`` avec le lead/client DU CALEPINAGE et
        l'auteur côté serveur. Aucune ligne de devis n'est fabriquée ici,
        aucun PDF n'est produit (règle #4).

        Un second appel rend le MÊME devis (dédup ``lead`` + ``layout_hash``)
        et un catalogue invalide remonte le refus du serveur ventes, mot pour
        mot (409). ACAL1946 — ``Idempotency-Key`` : l'écran qui a perdu la
        réponse renvoie la MÊME demande sans jamais créer un second devis.
        """
        return self.executer_idempotent(
            request, lambda: self._generer_devis_corps(request))

    def _generer_devis_corps(self, request):
        corps = request.data if isinstance(request.data, dict) else {}
        # ACAL89 — ce que la composition n'a pas pu faire (avertissements,
        # marques manquantes) revient à l'écran (contrat
        # ``calepinage_publication.json``), jamais avalé.
        calepinage, journal = self.get_object(), {}
        if (refus := _refus_derogation_sans_droit(request, self, corps)) is not None:
            return refus
        try:
            devis, cree = generer_devis(
                calepinage, user=request.user,
                taux_tva=corps.get('taux_tva'),
                remise_globale=corps.get('remise_globale'),
                journal=journal,
                derogation_electrique=corps.get('derogation_electrique'),
                surfaces_chiffrees=corps.get('surfaces_chiffrees'),
                # Lot 69 (21/12) — couple incompatible : seul le Directeur passe outre (en-tête).
                passe_outre_couple=passe_outre.accorde(request),
                **reponses_du_corps(corps))  # ACAL922, recette R2-22
        except DevisRefuse as refus:
            return Response(_refus_devis(refus),
                            status=_statut_refus_devis(refus))
        except OperationalError as erreur:  # lot 69 — verrou / interblocage restant : 409 en clair, jamais 500
            refus = refus_calepinage_occupe(erreur, geste='generer-devis')
            return Response(_refus_devis(refus), status=refus.statut)
        return Response(
            {'devis': devis.pk, 'reference': devis.reference,
             'statut': devis.statut, 'layout_hash': devis.layout_hash or None,
             'deduplique': not cree,
             'avertissements': list(journal.get('avertissements') or ()),
             'marques_manquantes': list(
                 journal.get('marques_manquantes') or ()),
             # ACAL170 — verdict, manquantes, dérogation consignée.
             'electrique': journal.get('electrique')},
            status=(status.HTTP_201_CREATED if cree else status.HTTP_200_OK))

    @extend_schema(
        request=inline_serializer('CalepinageSyncDevisCorps', {
            'derogation_electrique': drf_serializers.JSONField(
                required=False),
            # ACON80 — le devis porté par une variante de ce calepinage.
            'devis': drf_serializers.IntegerField(required=False),
            'surfaces_chiffrees': drf_serializers.JSONField(required=False),  # ACAL968
            # Revue du 26/11 (D-ACAL-73) — envoyé SEULEMENT par la carte d'aperçu confirmée.
            'apercu_confirme': drf_serializers.BooleanField(required=False),
            'jeton_apercu': drf_serializers.CharField(required=False)}),  # le jeton de l'aperçu
        responses={200: forme_reponse(
            'CalepinageSyncDevis', 'inchange', 'panneaux', 'kwc', 'scenario',
            'batterie', 'lignes_modifiees', 'lignes_ajoutees',
            'avertissements', 'electrique',
            # Lot 69 (D-ACAL-73) — devis envoyé : la version 2 créée (contrat ``sync_devis.exemple_version_creee``).
            'version_creee'), 409: REFUS_VENTES})
    @action(detail=True, methods=['post'], url_path='sync-devis',
            permission_classes=[PeutGererCalepinage])
    def sync_devis(self, request, pk=None):
        """CAL25 — resynchronise le devis lié sur la conception COURANTE.

        ``apps.ventes.services.sync_devis_from_layout`` fait le travail
        CHIRURGICAL (quantités, batterie, onduleur accordé au scénario) et
        préserve prix négociés, remises, sections et notes. Son 409 sur un
        devis émis — avec ``revision_possible`` — se propage TEL QUEL : ni
        traduit, ni adouci. Sans devis lié, le refus NOMME le geste à faire
        (« Générer le devis »).
        """
        calepinage = self.get_object()
        corps = request.data if isinstance(request.data, dict) else {}
        refus_droit = _refus_derogation_sans_droit(request, self, corps)
        if refus_droit is not None:
            return refus_droit
        try:
            resultat = resynchroniser_devis(
                calepinage, user=request.user,
                derogation_electrique=corps.get('derogation_electrique'),
                devis_id=_entier_ou_none(corps.get('devis')),
                surfaces_chiffrees=corps.get('surfaces_chiffrees'),
                apercu_confirme=corps.get('apercu_confirme') is True, jeton_apercu=corps.get('jeton_apercu'))
        except DevisRefuse as refus:
            return Response(_refus_devis(refus),
                            status=_statut_refus_devis(refus))
        except OperationalError as erreur:  # lot 69 — verrou / interblocage restant : 409 en clair, jamais 500
            refus = refus_calepinage_occupe(erreur, geste='sync-devis')
            return Response(_refus_devis(refus), status=refus.statut)
        from ..services.devis import avertissements_sans_montant, lit_les_devis
        if not lit_les_devis(request.user):  # D-ACAL-106/165 — aucun montant de vente à qui ne lit pas les devis
            resultat = dict(resultat, avertissements=avertissements_sans_montant(resultat.get('avertissements')))
        return Response(resultat)

    # ── Les variantes : CRUD, bascule idempotente, comparatif ──────────────
    @extend_schema(methods=['GET'],
                   responses=CalepinageVarianteSerializer(many=True))
    @extend_schema(
        methods=['POST'],
        # ERR-ENF11-FUZZ-CALEPINAGE - le corps lu par la vue : un nom texte
        # NON BLANC sans caractere nul (<= 160), la conception et le resultat
        # en objets, ``retenir`` booleen.
        request=inline_serializer('CalepinageVarianteCorps', {
            'nom': ChaineStricte(max_length=160),
            'roof_layout': ObjetJSON(required=False, allow_null=True),
            'resultat': drf_serializers.JSONField(required=False,
                                                  allow_null=True),
            'retenir': drf_serializers.BooleanField(required=False)}),
        responses={201: CalepinageVarianteSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='variantes',
            permission_classes=[PeutLireOuEcrireCalepinage],
            pagination_class=None, parser_classes=[JSONParser])
    def variantes(self, request, pk=None):
        """CAL21 — liste (GET) ou crée (POST) une variante, la RETENUE en tête.

        La création passe par ``services.creer_variante`` : ``retenue`` n'a
        qu'un seul chemin d'écriture, et ``?retenir=1`` dans le corps emprunte
        la bascule ATOMIQUE (jamais deux retenues, jamais zéro).
        """
        calepinage = self.get_object()
        if request.method.lower() == 'get':
            return Response(CalepinageVarianteSerializer(
                selectors.variantes(calepinage), many=True).data)
        corps = request.data if isinstance(request.data, dict) else {}
        try:
            variante = creer_variante(
                calepinage, nom=corps.get('nom'),
                roof_layout=corps.get('roof_layout'),
                resultat=corps.get('resultat'), user=request.user,
                retenir=_booleen(corps.get('retenir')))
        except VarianteRefusee as refus:
            return Response({refus.champ or 'variante': str(refus)},
                            status=_statut_refus_variante(refus))
        return Response(CalepinageVarianteSerializer(variante).data,
                        status=status.HTTP_201_CREATED)

    @extend_schema(parameters=[_param_chemin(
        'variante_id', "L'identifiant de la variante de ce calepinage.")],
        request=CalepinageVarianteSerializer,
        responses={200: CalepinageVarianteSerializer, 204: None})
    @action(detail=True, methods=['get', 'patch', 'delete'],
            url_path=r'variantes/(?P<variante_id>[^/.]+)',
            permission_classes=[PeutLireOuEcrireCalepinage],
            parser_classes=[JSONParser])  # conception/résultat : objets JSON
    def variante(self, request, pk=None, variante_id=None):
        """CAL21 — lit, édite ou retire UNE variante (jamais ``retenue``).

        La variante RETENUE ne se supprime pas : la retirer laisserait le
        calepinage sans option choisie (le refus le dit et nomme le geste).
        """
        calepinage = self.get_object()
        variante = selectors.variantes(calepinage).filter(
            pk=_identifiant_ou_404(variante_id)).first()
        if variante is None:
            return Response({'detail': 'Variante introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        methode = request.method.lower()
        if methode == 'get':
            return Response(CalepinageVarianteSerializer(variante).data)
        corps = request.data if isinstance(request.data, dict) else {}
        try:
            if methode == 'delete':
                supprimer_variante(variante, user=request.user)
                return Response(status=status.HTTP_204_NO_CONTENT)
            variante = modifier_variante(
                variante, nom=corps.get('nom'),
                roof_layout=corps.get('roof_layout', ...),
                resultat=corps.get('resultat', ...), user=request.user)
        except VarianteRefusee as refus:
            return Response({refus.champ or 'variante': str(refus)},
                            status=_statut_refus_variante(refus))
        return Response(CalepinageVarianteSerializer(variante).data)

    @extend_schema(parameters=[_param_chemin(
        'variante_id', "L'identifiant de la variante à retenir.")],
        request=None, responses={200: CalepinageVarianteSerializer})
    @action(detail=True, methods=['post'],
            url_path=r'variantes/(?P<variante_id>[^/.]+)/retenir',
            permission_classes=[PeutGererCalepinage])
    def retenir(self, request, pk=None, variante_id=None):
        """CAL21 — bascule la variante retenue, IDEMPOTEMMENT.

        Deux appels portant la MÊME ``Idempotency-Key`` ne basculent qu'une
        fois : un double-clic ou un rejeu réseau ne doit pas faire valser
        l'option retenue d'un dossier.
        """
        calepinage = self.get_object()
        variante = selectors.variantes(calepinage).filter(
            pk=_identifiant_ou_404(variante_id)).first()
        if variante is None:
            return Response({'detail': 'Variante introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)

        def basculer():
            try:
                retenir_variante(variante, user=request.user)
            except VarianteRefusee as refus:
                return Response({refus.champ or 'variante': str(refus)},
                                status=_statut_refus_variante(refus))
            return Response(CalepinageVarianteSerializer(variante).data)

        return self.executer_idempotent(request, basculer)

    @extend_schema(responses=forme_du_contrat(
        'CalepinageComparaisonVariantes', 'variantes_comparer.json'))
    @action(detail=True, methods=['get'], url_path='comparer',
            permission_classes=[PeutVoirCalepinage])
    def comparer(self, request, pk=None):
        """CAL21 — le comparatif des variantes (contrat CAL3).

        Le calcul est celui du sélecteur : une variante non simulée le DIT et
        ses grandeurs valent ``null`` ; les écarts sont relatifs à la retenue.
        """
        return Response(selectors.comparer_variantes(self.get_object()))

    # ── L'historique : visible, et REJOUABLE sans être réécrit ─────────────
    @extend_schema(responses=VERSION_LIGNE)
    @action(detail=True, methods=['get'], url_path='versions',
            permission_classes=[PeutVoirCalepinage], pagination_class=None)
    def versions(self, request, pk=None):
        """CAL20 — l'historique, du plus récent au plus ancien.

        CAL8 fait vivre l'historique ; sans cette route il reste invisible.
        Borné société par ``get_queryset`` (le calepinage), donc une version
        d'une autre société n'apparaît jamais.
        """
        calepinage = self.get_object()
        return Response([
            _version_en_ligne(version)
            for version in selectors.versions(calepinage)
        ])

    @extend_schema(parameters=[_param_chemin(
        'version_id', "L'identifiant de la version à rejouer.")],
        request=None, responses=forme_reponse(
            'CalepinageVersionRestauree', 'restauree', 'version',
            'layout_hash', 'inchange'))
    @action(detail=True, methods=['post'],
            url_path=r'versions/(?P<version_id>[^/.]+)/restaurer',
            permission_classes=[PeutGererCalepinage])
    def restaurer(self, request, pk=None, version_id=None):
        """CAL20 — REJOUE une version : une version de PLUS, jamais une de moins.

        Aucun instantané n'est réécrit et aucun n'est supprimé : l'état
        restauré redevient courant ET s'ajoute en tête de l'historique
        (``services.versions.restaurer_version``, qui passe par le chemin
        d'écriture commun). Une version d'une AUTRE société — ou d'un autre
        calepinage — est introuvable (404).
        """
        calepinage = self.get_object()  # borné société par get_queryset
        version = selectors.versions(calepinage).filter(
            pk=_identifiant_ou_404(version_id)).first()
        if version is None:
            return Response({'detail': 'Version introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        try:
            resultat = restaurer_version(version, user=request.user)
        except VersionInvalide as refus:
            return Response({refus.champ or 'version': str(refus)},
                            status=status.HTTP_400_BAD_REQUEST)
        neuve = resultat['version']
        return Response({
            'restauree': version.pk,
            'version': neuve.pk if neuve is not None else None,
            'layout_hash': resultat['layout_hash'] or None,
            'inchange': resultat['inchange'],
        })

    @extend_schema(responses=forme_du_contrat(
        'CalepinageDesignContext', 'calepinage_design_context.json'),
        parameters=[OpenApiParameter(
            'devis', OpenApiTypes.INT, OpenApiParameter.QUERY, required=False,
            description="ACON80 — devis porté par une variante de ce calepinage : "
                        "le contexte sert alors la variante et son document.")])
    @action(detail=True, methods=['get'], url_path='design-context',
            permission_classes=[PeutVoirCalepinage])
    def design_context(self, request, pk=None):
        """CAL231 — TOUT ce que l'atelier doit savoir d'un calepinage.

        Jumeau NEUTRE de ``ventes``/``devis/<id>/design-context/`` (PV17) :
        mêmes sept clés,
        TOUJOURS présentes (contrat
        ``contract_samples/calepinage_design_context.json``). LECTURE PURE,
        bornée société par ``get_queryset`` (404 pour une autre société).
        """
        from .chiffrage_contexte import avec_chiffrage  # ACAL993 — + le bloc ``chiffrage``
        calepinage = self.get_object()
        return Response(avec_chiffrage(contexte_conception(calepinage, request), calepinage,
                                       user=request.user))

    def _geste_repere(self, request, geste):
        """ACAL191 — exécute un geste de repère et rend la réponse d'écriture."""
        calepinage = self.get_object()  # borné société par get_queryset
        try:
            resultat = geste(calepinage, user=request.user,
                             base_empreinte=_jeton_if_match(request))
        except DocumentModifie as conflit:
            return Response(conflit.corps(), status=status.HTTP_409_CONFLICT)
        except RepereRefuse as refus:
            # État du calepinage (pas de GPS de lead, pas d'épingle) : 409.
            return Response({refus.champ or 'detail': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        except LayoutRefuse as refus:
            return Response({refus.champ or 'detail': str(refus)},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(_reponse_ecriture(calepinage, resultat))

    @extend_schema(request=None, responses=_FORME_ECRITURE_LAYOUT)
    @action(detail=True, methods=['post'], url_path='recentrer-sur-lead',
            permission_classes=[PeutGererCalepinage])
    def recentrer_sur_lead(self, request, pk=None):
        """ACAL191 (D-ACAL-13) — translate TOUTE la géométrie sur le GPS du
        lead (projection locale, jamais Δlat/Δlng bruts) et dépose une
        version « Recentré sur le GPS du lead ». Verrou respecté (409)."""
        return self._geste_repere(request,
                                  service_repere.recentrer_sur_lead)

    @extend_schema(request=None, responses=_FORME_ECRITURE_LAYOUT)
    @action(detail=True, methods=['post'], url_path='garder-repere',
            permission_classes=[PeutGererCalepinage])
    def garder_repere(self, request, pk=None):
        """ACAL191 (D-ACAL-13) — acquitte la dérive (``repereAcquitte`` = le
        repère du lead) : plus de bannière tant que le lead ne bouge pas."""
        return self._geste_repere(request, service_repere.garder_repere)

    # SOLMVP15 — l'action ``importer-contour-ao`` (CAL240) est retirée avec le
    # module d'appels d'offres (il n'y a plus de toiture AO à reprendre).
    # Le contour de l'atelier, lui, n'a pas changé d'un champ : il vit dans
    # ``roof_layout['outline']`` (v2 canonique), et le tracé sur carte reste la
    # voie normale de le poser.

    @extend_schema(
        request=inline_serializer('CalepinageRoofImageCorps', {
            'image': drf_serializers.ImageField()}),
        responses={201: forme_reponse('CalepinageRoofImageDepot',
                                      'roof_image', 'url')})
    @action(detail=True, methods=['post'], url_path='roof-image',
            permission_classes=[PeutGererCalepinage],
            parser_classes=[MultiPartParser])
    def roof_image(self, request, pk=None):
        """CAL19 — réceptionne le rendu (PNG/JPEG) et le range dans MinIO.

        AUCUN second chemin de stockage : la validation magic-bytes, le bucket
        et l'URL présignée 1 h sont ceux du chemin ventes, exposés par les
        fonctions minces ``apps.ventes.services.type_image_toiture`` /
        ``stocker_image_toiture`` / ``url_image_toiture`` (CAL19). Ce module
        n'importe ni une vue ni un modèle ventes.

        La clé est DÉRIVÉE côté serveur et porte la société
        (``roofs/<company_id>/calepinage-<pk>.<ext>``) : rien n'est lu du corps
        hors le fichier lui-même. Un fichier qui n'est pas une image est refusé
        avec le motif du SERVEUR. Aucun statut ne bouge (règle #4).
        """
        from apps.ventes import services as ventes_services

        # L'OBJET D'ABORD (CAL29) : un calepinage d'une autre société doit
        # rendre 404 quel que soit le corps envoyé. Valider le fichier avant
        # aurait répondu « fichier manquant » sur un objet qui, pour cet
        # appelant, n'existe pas — un oracle d'existence par la bande.
        calepinage = self.get_object()  # borné société par get_queryset
        # ACAL43 — le verrou unique (devis lié figé ⇒ 409) AVANT tout dépôt.
        from ..services.verrou import verifier_ecriture_autorisee

        verifier_ecriture_autorisee(calepinage, champ='image')
        fichier = request.FILES.get('image') or request.FILES.get('file')
        if fichier is None:
            return Response(
                {'image': "Fichier image manquant (champ « image »)."},
                status=status.HTTP_400_BAD_REQUEST)
        donnees = fichier.read()
        extension, mime = ventes_services.type_image_toiture(donnees)
        if extension is None:
            return Response({'image': 'Image invalide (PNG ou JPEG attendu).'},
                            status=status.HTTP_400_BAD_REQUEST)

        cle = (f'roofs/{calepinage.company_id or 0}/'
               f'calepinage-{calepinage.pk}.{extension}')
        ventes_services.stocker_image_toiture(donnees, cle,
                                              content_type=mime)
        calepinage.roof_image = cle
        calepinage.save(update_fields=['roof_image', 'updated_at'])
        from ..services.presentation import url_fichier_roof_image

        return Response(
            {'roof_image': cle,
             'url': url_fichier_roof_image(calepinage.pk)},
            status=status.HTTP_201_CREATED)

    @extend_schema(responses={(200, 'image/*'): OpenApiTypes.BINARY})
    @action(detail=True, methods=['get'], url_path='roof-image/fichier',
            permission_classes=[PeutVoirCalepinage])
    def roof_image_fichier(self, request, pk=None):
        """ACAL200 — les OCTETS de l'aperçu de toiture, par Django.

        Même origine, jamais l'hôte interne de MinIO ; la clé est celle que
        porte le calepinage (société résolue par ``get_queryset``), absente ⇒
        404.
        """
        from ..services.photos import lire_octets_piece
        from .photos import fichier_introuvable, reponse_fichier

        calepinage = self.get_object()  # borné société par get_queryset
        reponse = reponse_fichier(
            lire_octets_piece(_texte(calepinage.roof_image)))
        return reponse if reponse is not None else fichier_introuvable()


def _corps_de_layout(donnees):
    """Le document de conception d'un corps de requête, ou ``None``.

    Accepte le layout NU et les deux enveloppes historiques (``layout`` /
    ``roof_layout``) — les mêmes que côté ventes, pour qu'un même client
    puisse parler aux deux portes sans se reformater.
    """
    if isinstance(donnees, dict):
        for enveloppe in ('layout', 'roof_layout'):
            if set(donnees.keys()) == {enveloppe}:
                donnees = donnees[enveloppe]
                break
    if not isinstance(donnees, dict) or not donnees:
        return None
    return donnees


def _jeton_if_match(request):
    """ACAL22/ACAL316 — l'empreinte portée par l'en-tête ``If-Match``.

    Les guillemets d'une ETag (``"abc"``) et le préfixe faible ``W/`` sont
    tolérés. En-tête absent ou blanc vaut ``None`` (428) ; l'ETag vide ``""``
    vaut ``''`` : le jeton d'un document encore vide.
    """
    brut = request.headers.get('If-Match')
    if brut is None or not brut.strip():
        return None
    brut = brut.strip()
    if brut.startswith('W/'):
        brut = brut[2:]
    return brut.strip().strip('"').strip()


def _reponse_ecriture(calepinage, resultat):
    """La réponse 200 d'une écriture du document (complète ou par section)."""
    version = resultat['version']
    return {
        'roof_layout': besoin_auto.document_servi(calepinage.roof_layout),
        'layout_hash': resultat['layout_hash'] or None,
        'inchange': resultat['inchange'],
        'version': version.pk if version is not None else None,
        'empreinte_document': resultat.get('empreinte_document') or None,
    }


def _refus_derogation_sans_droit(request, vue, corps):
    """ACAL170 (D-ACAL-9) — 403 NOMMÉ quand ``derogation_electrique`` est
    posée par un utilisateur sans ``calepinage_approuver`` ; rien n'est
    écrit. ``None`` quand rien n'est à refuser."""
    if not corps.get('derogation_electrique') or PeutApprouverCalepinage(
            ).has_permission(request, vue):
        return None
    return Response(
        # Le droit se dit en mots, jamais par le nom de la permission ; le
        # début de phrase est celui que l'écran affiche déjà sans le droit.
        {'derogation_electrique': "Dérogation réservée aux approbateurs : "
                                  "demandez à quelqu'un qui a le droit "
                                  "d'approuver un calepinage de la poser."},
        status=status.HTTP_403_FORBIDDEN)


#: ERR-ENF11-FUZZ-CALEPINAGE — un refus 400 du service devis qui dit l'ÉTAT du
#: calepinage (pas de conception, ni lead ni client, lead à la corbeille, aucun
#: devis lié) est un 409 : la requête était bien formée. Le service, lui, garde
#: son statut : la route ventes le relaie.
CHAMPS_ETAT_DEVIS = frozenset({'roof_layout', 'lead', 'client', 'devis'})


def _statut_refus_devis(refus):
    # api-fuzz-full 41773314544 — le 422 du serveur ventes (composition,
    # verdict électrique, lead agricole) dit l'état de la conception, comme le
    # 409 de ``devis/from-layout`` (ACAL368) : même corps, statut d'état.
    if refus.statut == status.HTTP_422_UNPROCESSABLE_ENTITY or (
            refus.statut == status.HTTP_400_BAD_REQUEST
            and refus.champ in CHAMPS_ETAT_DEVIS):
        return status.HTTP_409_CONFLICT
    return refus.statut


def _statut_refus_variante(refus):
    """ENF11 — 409 quand l'état s'oppose (variante RETENUE, verdict électrique,
    conception refusée, objet libre illisible) ; 400 pour la forme du corps."""
    if refus.etat or refus.champ in ('retenue', 'electrique'):
        return status.HTTP_409_CONFLICT
    return status.HTTP_400_BAD_REQUEST


def _refus_devis(refus):
    """Le corps d'un refus du pont devis — la charge VENTES telle quelle.

    Quand le serveur ventes a parlé (pré-vol, conflit : 409), on rend SON
    dictionnaire : ni traduit, ni adouci, ni renuméroté. Sinon on nomme le
    champ fautif, en français.
    """
    return refus.donnees or {refus.champ or 'detail': str(refus)}


def _version_en_ligne(version):
    """Une version d'historique, telle que la liste l'affiche."""
    from ..services.comparaison import _hash_de_simulation

    return {
        'id': version.pk,
        'libelle': version.libelle or '',
        'layout_hash': _texte(version.layout_hash),
        'cree_le': _horodatage(version.created_at),
        'cree_par': _personne(getattr(version, 'cree_par', None)),
        # « Avec résultat » = une simulation déposée (empreinte, ACAL111) —
        # jamais le seul matériel qu'emporte une copie (ACAL959).
        'a_un_resultat': bool(_hash_de_simulation(version.resultat)),
    }


# ── CAL231 — LE CONTEXTE DE CONCEPTION (jumeau neutre de PV17) ────────────

def contexte_conception(calepinage, request=None):
    """Les SEPT clés du contexte d'atelier — toutes toujours présentes.

    Dictionnaire LITTÉRAL (comme ``detail_calepinage``) pour que la garde de
    contrat lise la forme réellement renvoyée.
    """
    from apps.ventes.selectors import config_carte  # ACAL282 — lecture unique

    from .. import selectors as cal_selectors
    from ..services.consommation import facture_mensuelle_du_lead
    from .toiture_lead import prefill_du_lead, toiture_du_lead  # R2-15 ; T4-U3-012

    company = getattr(calepinage, 'company', None)
    devis = _devis_lie_de(calepinage, company)
    # ACON80 — ``?devis=<B>`` : le devis porté par une VARIANTE de ce
    # calepinage ; l'atelier lit et édite alors le document de la variante.
    variante = cal_selectors.variante_portant_le_devis(calepinage, _entier_ou_none(
        getattr(request, 'query_params', {}).get('devis')))
    if variante is not None:
        devis, calepinage = variante.devis, copy.copy(calepinage)
        calepinage.roof_layout, calepinage.layout_hash = variante.roof_layout, variante.layout_hash
    contexte_devis = _contexte_devis_lie(calepinage, company, devis=devis)
    # Lu UNE seule fois et partagé : la géométrie ET l'adresse en sortent.
    geo = cal_selectors.contexte_geographique(calepinage, avec_repere=True)
    geometrie = _geometrie(calepinage, contexte_devis, geo)
    # ACAL191 — la dérive du GPS du lead (LECTURE PURE : rien n'est
    # translaté ici ; seuls les gestes recentrer / garder écrivent).
    geometrie.update(etat_derive(
        getattr(calepinage, 'roof_layout', None), repere_du_lead(geo),
        devis_statut=(_devis_lie_resume(contexte_devis) or {}).get('statut')))
    cible = _cible(calepinage, contexte_devis, devis)
    return {
        # ACAL36 — « Réviser » est-il possible sur le devis lié ? LU sur ventes
        # (``devis_modifiabilite``, jamais une règle recopiée) ; ``False`` sans
        # devis lié.
        'revision_possible': _revision_possible(devis),
        'calepinage': {
            'id': calepinage.pk,
            'titre': _texte(getattr(calepinage, 'titre', '')) or '',
            # ACAL114 — le statut DÉRIVÉ de l'approbation (D-ACAL-19).
            'statut': statut_derive(calepinage),
            'lead': getattr(calepinage, 'lead_id', None),
            # ACAL178 — le lead rattaché est-il à la corbeille ?
            'lead_supprime': _lead_supprime(calepinage, company),
            'client': getattr(calepinage, 'client_id', None),
            'devis': getattr(calepinage, 'devis_id', None),
            # L'ADRESSE DU CLIENT, à la MÊME place et sous les MÊMES noms que
            # dans le contexte devis (``devis.client_adresse`` /
            # ``client_ville``, contrat `devis_design_context.json`) : c'est ce
            # que l'atelier pré-remplit dans sa barre de recherche
            # (`#rp9-address`) pour donner un point de départ à la carte.
            # Sans elles, le mode calepinage ouvrait une barre d'adresse VIDE
            # là où le mode devis affiche l'adresse du client — la divergence
            # laissée ouverte par le correctif du 20/09/2026. Valeurs LUES
            # (lead d'abord, client en repli, ``contexte_geographique``,
            # CAL15) : aucune adresse n'est composée ici, et l'inconnu vaut
            # ``''`` — jamais une clé absente.
            'client_adresse': geo.get('adresse') or '',
            'client_ville': geo.get('ville') or '',
            # Relecture M1 — ce que le calcul fera SANS site posé (libellé de la
            # ville de référence, repère GPS de la fiche, ou ``None`` = refus) :
            # LA résolution du serveur, le bandeau la lit, jamais redérivée.
            'site_de_repli': site_de_repli(geo),
            # T4-X2-005 — son POINT ({lat, lon, libelle} | None) : l'atelier y cale
            # ses calculs solaires tant que le site n'est pas localisé.
            'site_de_repli_point': point_de_repli(geo),
            # ACAL36 — le devis lié tel que le contexte ventes le décrit
            # ({id, reference, statut, client_nom}), ou ``None``.
            'devis_lie': _devis_lie_resume(contexte_devis, devis, getattr(request, 'user', None),
                                           calepinage=calepinage),
        },
        'geometrie': geometrie,
        'cible': cible,
        'carte': config_carte(),
        'modifiable': not _raison_lecture_seule(contexte_devis),
        'raison_lecture_seule': _raison_lecture_seule(contexte_devis),
        'avertissements': _avertissements(geometrie, cible, contexte_devis),
        # Lot 64 — la phrase « pas de géométrie » (ou ``None``), que l'atelier retire quand un toit existe.
        'avertissement_sans_geometrie': _avertissement_sans_geometrie(geometrie),
        # ACAL312 (D-ACAL-20) — les natures de zone d'exclusion ADMISES,
        # servies depuis la source unique (``services.zones.natures_admises``,
        # le noyau ``NatureZone``) : l'atelier lit ICI son sélecteur de nature,
        # jamais une constante recopiée.
        'natures_zones': list(natures_admises()),
        'variante': ({'id': variante.pk, 'nom': variante.nom,
                      'devis': variante.devis_id} if variante else None),
        # ACAL776 — la facture mensuelle moyenne du lead (lecture pure).
        'consommation_lead': facture_mensuelle_du_lead(
            company, getattr(calepinage, 'lead_id', None)),
        # R2-15 / R2-01 (Q1, 22/11) — la toiture DÉCLARÉE sur le lead, affichée en
        # lecture ; seul ``mode_pose`` (relu du document, CIQ112) agit.
        'toiture_lead': toiture_du_lead(company, calepinage),
        # T4-U3-012 — le pompage déclaré sur le lead, à préremplir (``null`` sans lead).
        'prefill_lead': prefill_du_lead(company, calepinage),
    }


def _entier_ou_none(brut):
    """ACON80 — un identifiant entier lu d'un corps/paramètre, sinon ``None``."""
    texte = str(brut if brut is not None else '').strip()
    return int(texte) if texte.isascii() and texte.isdigit() and len(texte) < 19 else None


def _devis_lie_de(calepinage, company):
    """ACAL36 — le devis lié (même société), ou ``None`` — lu par ventes."""
    from apps.ventes.selectors import get_devis_by_pk

    devis_id = getattr(calepinage, 'devis_id', None)
    if not devis_id or company is None:
        return None
    devis = get_devis_by_pk(devis_id)
    if devis is None or devis.company_id != company.pk:
        return None
    return devis


def _contexte_devis_lie(calepinage, company, devis=None):
    """Le contexte d'atelier du DEVIS lié, ou ``None``.

    Lecture cross-app par ``apps.ventes.selectors`` — la MÊME fonction que
    l'atelier devis, jamais un second calcul de cible ni une seconde façon de
    dire « lecture seule ».
    """
    from apps.ventes.selectors import contexte_conception_devis

    if devis is None:
        devis = _devis_lie_de(calepinage, company)
    if devis is None:
        return None
    return contexte_conception_devis(devis, company)


def _revision_possible(devis):
    """ACAL36 — ``revision_possible`` du verdict ventes, ``False`` sans devis."""
    if devis is None:
        return False
    from apps.ventes.selectors import devis_modifiabilite

    return bool(devis_modifiabilite(devis).get('revision_possible'))


def _devis_lie_resume(contexte_devis, devis=None, user=None, calepinage=None):
    """ACAL36 — ``{id, reference, statut, client_nom}`` du devis lié, ou ``None`` — repris du contexte ventes, jamais
    recomposé ici. Passe-outre (vague 2) : ``conception_franchissable``, LU sur ventes pour ce compte.
    R41-8 — ``a_jour`` : LA règle de ventes (``devis_a_jour`` : empreintes puis câblage, rejeu 16), la même que
    ``resultat.conception.devis_lie.a_jour``) ; ``None`` (inconnu) dès qu'une empreinte manque."""
    from apps.ventes.selectors_calepinage import conception_franchissable, devis_a_jour
    bloc = (contexte_devis or {}).get('devis') if contexte_devis else None
    if not isinstance(bloc, dict):
        return None
    return {**{cle: bloc.get(cle) for cle in ('id', 'reference', 'statut', 'client_nom')},
            'conception_franchissable': conception_franchissable(devis, user),
            'a_jour': devis_a_jour(devis, calepinage)}


#: ACAL250 — ``geometrie.source_repere`` (contrat) depuis la source de
#: ``selectors.contexte_geographique`` ; ``None`` sans repère.
_SOURCE_REPERE = {'lead_gps': 'gps', 'lead_roof_point': 'roof_point'}


def _geometrie(calepinage, contexte_devis, geo=None):
    """``{source, roof_layout, pin, outline, contour_client}``.

    Le layout du CALEPINAGE prime ; à défaut, l'épingle et le contour posés
    au diagnostic (CAL15). Sans aucune source, ``source`` vaut ``'none'`` et
    rien n'est deviné — pas de centre du Maroc inventé.

    ``geo`` (``selectors.contexte_geographique``) est passé par l'appelant
    quand il l'a déjà lu ; absent, il est lu ici — même résultat.
    """
    from .. import selectors as cal_selectors

    if geo is None:
        geo = cal_selectors.contexte_geographique(calepinage, avec_repere=True)
    # ACAL250 — le drapeau de ``repere_toit`` est PUBLIÉ, jamais jeté : un
    # contour client dans lequel le repère ne tombe pas reste servi en calque
    # (``contour_client``) mais n'ensemence aucun pan (``outline`` = []).
    utilisable = bool(geo.get('contour_utilisable'))
    source_repere = _SOURCE_REPERE.get(geo.get('source'))
    contour_client = geo['outline'] or []
    if contexte_devis is not None:
        contour_client = (contexte_devis.get('geometrie', {})
                          .get('contour_client') or contour_client)
    layout = getattr(calepinage, 'roof_layout', None)
    if isinstance(layout, dict) and layout:
        pin_brut = layout.get('pin')
        contour = layout.get('outline')
        pin = pin_brut if isinstance(pin_brut, dict) else geo['pin']
        outline = contour if isinstance(contour, list) else (
            geo['outline'] or [])
        # AUTO-PIPELINE — LE TRACÉ DU CLIENT NE DOIT JAMAIS SE PERDRE DERRIÈRE
        # UN LAYOUT SANS GÉOMÉTRIE. Miroir EXACT du repli déjà posé côté ventes
        # (``apps.ventes.selectors.contexte_conception_devis``, ordre fondateur
        # 26/08/2026), qui manquait ici : un calepinage peut parfaitement porter
        # un ``roof_layout`` qui ne décrit AUCUNE géométrie — celui d'un devis
        # automatique repris par ``services.creation.creer_pour_devis`` (que
        # ``result``/``panelWatt``/``scenario``), ou un premier enregistrement
        # fait avant qu'un pan n'ait été dessiné : ``outline`` vaut alors ``[]``
        # et il n'y a aucune zone. L'atelier n'y trouvait ni zone ni contour,
        # retombait sur l'épingle seule, et le commercial devait RE-DESSINER le
        # toit alors que le tracé du client était là, juste à côté, en calque
        # passif — c'est LA cause de « le calepinage ne se fait pas tout seul ».
        # Repli STRICTEMENT non destructif : il ne s'applique que si le layout
        # ne dit RIEN de la géométrie (ni contour exploitable, ni zones), donc
        # un calepinage déjà dessiné garde son dessin, intact, en toutes
        # circonstances. Le contour rendu reste celui du CLIENT, jamais une
        # géométrie inventée.
        #
        # 20/09/2026 — « ne dit RIEN de la géométrie » se DÉCIDE désormais sur
        # les sommets, pas sur la présence d'une clé : voir
        # ``layout_decrit_une_geometrie`` (une zone SANS sommet ne décrit
        # aucun toit, et c'est exactement ce qu'écrit un premier
        # enregistrement fait avant tout dessin).
        if not layout_decrit_une_geometrie(layout):
            outline = (contour_client or []) if utilisable else []
            if pin is None:
                pin = geo['pin']
        return {
            'source': 'calepinage',
            'roof_layout': besoin_auto.document_servi(layout),
            'pin': pin,
            'outline': outline,
            'contour_client': contour_client,
            # ACAL22 — le jeton If-Match de l'écriture (empreinte
            # « document » du document STOCKÉ, D-ACAL-4).
            'empreinte_document': empreinte_document(layout) or None,
            'contour_utilisable': utilisable,
            'source_repere': source_repere,
        }
    if geo['pin'] is not None or geo['outline']:
        return {
            'source': 'lead',
            'roof_layout': None,
            'pin': geo['pin'],
            'outline': (geo['outline'] or []) if utilisable else [],
            'contour_client': contour_client,
            'empreinte_document': empreinte_document(layout) or None,
            'contour_utilisable': utilisable,
            'source_repere': source_repere,
        }
    return {'source': 'none', 'roof_layout': None, 'pin': None,
            'outline': [], 'contour_client': contour_client,
            'empreinte_document': empreinte_document(layout) or None,
            'contour_utilisable': utilisable, 'source_repere': source_repere}


def _cible(calepinage, contexte_devis, devis=None):
    """La cible de puissance, ou ``None`` — JAMAIS une puissance inventée.

    ACAL2012 (D-ACAL-97) — la taille de la conception COURANTE du lead (ou du
    calepinage sans lead), lue par LE point de bascule
    ``services.devis._cible_du_calepinage`` : un devis lié, même envoyé, n'est
    plus la source (``contexte_devis``/``devis`` gardés pour la signature).
    Un refus du moteur est rendu NOMMÉ dans ``refus``, jamais remplacé par un
    repli forfaitaire ; ``None`` pour un dossier d'appel d'offres.
    """
    from ..services.devis import _cible_du_calepinage
    from ..services.devis_retenu import CODE_CONCEPTION_EN_COURS

    cible = _cible_du_calepinage(calepinage)
    if cible is None:
        return None
    cible = _cible_du_devis_agricole(calepinage, cible)
    # Aucun scénario de devis n'est vendu ici : on ne l'invente pas.
    return {'panneaux': cible['panneaux'], 'kwc': cible['kwc'], 'panel_watt': cible['panel_watt'],
            'scenario': None, 'batterie': _batterie_de_la_cible(calepinage, cible), 'avertissements': [],
            'source': cible['source'], 'refus': cible['refus'], 'destination': cible.get('destination'),
            # Lane E9 — la conception que l'atelier OUVRE (sa version, sa raison) ; lot 43 — ``destination``.
            'version': cible.get('version'), 'raison': cible.get('raison'), 'motif_code': cible.get('motif_code'),
            # Relecture E5 B1 — le premier calcul de la conception est en file : l'atelier attend et relit.
            'calcul_en_cours': cible.get('motif_code') == CODE_CONCEPTION_EN_COURS, 'option': cible['option'],
            # ACAL1268 — le devis agricole dont la pose reprend les panneaux (``null`` sinon).
            'devis_agricole': cible['devis_agricole']}


def _cible_du_devis_agricole(calepinage, cible):
    """ACAL1268 (D-ACAL-66 = outil_pose) — un lead de POMPAGE n'a pas de taille tirée
    des factures (refus nommé) : l'atelier pose alors le champ de panneaux du DEVIS
    AGRICOLE du lead, par la cible vendue d'un devis (``source: 'devis'``) — le même
    mécanisme que le résidentiel, jamais un second compte. Sans devis agricole
    portant des panneaux, la cible reste le refus nommé."""
    from ..services.devis_retenu import REFUS_AGRICOLE

    if cible.get('refus') != REFUS_AGRICOLE:
        return dict(cible, devis_agricole=None)
    from apps.ventes.selectors_calepinage import cible_du_devis_agricole_du_lead

    champ = cible_du_devis_agricole_du_lead(
        getattr(calepinage, 'lead_id', None), getattr(calepinage, 'company', None))
    if champ is None:
        return dict(cible, devis_agricole=None)
    return dict(cible, panneaux=champ['panneaux'], kwc=champ['kwc'], panel_watt=champ['panel_watt'],
                source='devis', refus=None, devis_agricole=champ['devis'])


def _batterie_de_la_cible(calepinage, cible):
    """L'option de la conception complète ; relecture E5 m5 — sans elle (absente, en
    calcul, refusée), le souhait du lead (``batterie_souhaitee``), jamais un ``False`` forcé."""
    if cible.get('option'):
        return cible['option'] == 'avec'
    from apps.crm.selectors import get_company_lead

    lead_id = getattr(calepinage, 'lead_id', None)
    lead = get_company_lead(getattr(calepinage, 'company', None), lead_id, avec_corbeille=True) if lead_id else None
    return (getattr(lead, 'batterie_souhaitee', '') or '') == 'avec'


def _raison_lecture_seule(contexte_devis):
    """La phrase FRANÇAISE du serveur ventes, reprise MOT POUR MOT.

    Ni traduite, ni adoucie : si l'écran disait autre chose que la porte
    d'écriture, l'utilisateur apprendrait le refus deux fois, et différemment.
    """
    if contexte_devis is None:
        return ''
    return contexte_devis.get('raison_lecture_seule') or ''


#: Lot 64 — la phrase « pas de géométrie » du calepinage, servie aussi seule (``avertissement_sans_geometrie``) :
#: l'atelier la retire de son bandeau dès qu'un toit existe dans l'outil, sans relire le texte des avertissements.
AVERTISSEMENT_SANS_GEOMETRIE = ('Aucune géométrie de toiture connue pour ce calepinage : '
                                'commencez par situer le bâtiment sur la carte.')


def _avertissement_sans_geometrie(geometrie):
    """La phrase quand le calepinage n'a aucune géométrie (``source`` = ``'none'``), ``None`` sinon."""
    return AVERTISSEMENT_SANS_GEOMETRIE if geometrie['source'] == 'none' else None


def _avertissements(geometrie, cible, contexte_devis):
    """Ce qui manque, DIT en français — jamais tu.

    ACAL351 S-H — l'avertissement « pas de géométrie » du DEVIS lié parle du layout du devis (vide pour un devis
    d'avant la conception) : ici la géométrie est celle du CALEPINAGE, qui le dit elle-même plus bas, et seulement
    quand elle n'a rien (jamais sur une pose dessinée). La phrase écartée est celle de
    ``ventes.selectors_calepinage.contexte_conception_devis``."""
    messages = [m for m in (contexte_devis or {}).get('avertissements') or []
                if not str(m).startswith('Aucune géométrie de toiture connue pour ce devis')]
    # ACAL191 — la dérive ; lot 64 — puis la phrase « pas de géométrie », la même que celle servie seule.
    messages += [m for m in (avertissement_derive(geometrie), _avertissement_sans_geometrie(geometrie)) if m]
    if cible is None:
        messages.append('Aucune cible de puissance connue : renseignez-la, '
                        'ou rattachez un devis.')
    # ACAL965 — le refus du moteur (ACAL194) n'est dit qu'UNE fois : `cible.refus`, que l'écran affiche.
    return messages


# ── CAL17 — L'AGRÉGAT DE DÉTAIL (la forme est le contrat) ──────────────────

def detail_calepinage(calepinage, request=None):
    """Le dictionnaire servi par ``GET /calepinages/<pk>/``.

    Écrit en DICTIONNAIRE LITTÉRAL, et pas monté clé par clé : c'est ce qui
    permet à ``scripts/check_api_shapes.py`` de lire la forme réellement
    renvoyée et de la confronter à l'échantillon committé. Une clé en trop ou
    en moins d'un côté rougit — l'écran ne peut plus diverger en silence.

    Les lectures cross-app passent par ``apps.crm.selectors`` /
    ``apps.ventes.selectors`` (jamais leurs modèles).
    """
    from .. import selectors as cal_selectors

    company = getattr(calepinage, 'company', None)
    layout = getattr(calepinage, 'roof_layout', None)
    # ACAL1413 — le devis lié est lu UNE fois (société bornée) et sert la
    # péremption, le bloc ``devis`` et la sélection chiffrée des surfaces.
    devis_lie = _devis_lie(calepinage, company)
    peremption = _peremption_calepinage(calepinage, devis_lie)
    # Une seule lecture des variantes : le compteur sert aussi la permission
    # « retenir » (plus de second ``.exists()``, budget de requêtes CALX390).
    variantes = _compteur_variantes(calepinage)
    return {
        'id': calepinage.pk,
        'reference': reference_calepinage(calepinage),
        'nom': _texte(getattr(calepinage, 'titre', '')) or str(calepinage),
        'statut': statut_derive(calepinage),
        'statut_libelle': LIBELLES_STATUT[statut_derive(calepinage)],
        'cree_le': _horodatage(getattr(calepinage, 'created_at', None)),
        'modifie_le': _horodatage(getattr(calepinage, 'updated_at', None)),
        'cree_par': _personne(getattr(calepinage, 'cree_par', None)),
        'responsable': _responsable(calepinage, company),
        # T4-X3-016 — le responsable ne peut pas l'ouvrir (donnée d'avant lot 8) : la fiche le dit.
        'responsable_sans_acces': cal_selectors.responsable_sans_acces(calepinage),
        'lead': _lead(calepinage, company),
        'client': _client(calepinage),
        'devis': _devis(devis_lie),
        'layout_present': bool(layout),
        'layout_hash': _texte(getattr(calepinage, 'layout_hash', '')),
        'layout_schema_version': _schema_version(layout),
        'version_moteur': _texte(getattr(calepinage, 'version_moteur', '')),
        # CAL188 — le MÊME champ serveur que la fiche devis (`apps.ventes.
        # serializers`) et la liste calepinages (`CalepinageSerializer`) :
        # l'en-tête de l'atelier n'a pas de troisième vérité.
        'layout_stale': peremption['layout_stale'],
        'layout_nb_panneaux': peremption['layout_nb_panneaux'],
        'versions': _compteur_versions(calepinage),
        'saisie_electrique_le': _saisie_electrique_le(calepinage),
        'variantes': variantes,
        'image': image_apercu(calepinage),
        'contexte_geographique': cal_selectors.contexte_geographique(
            calepinage),
        # CIQ136 — contraintes de site du PROJET ({} = aucune).
        'contraintes_site': getattr(calepinage, 'contraintes_site', None)
        or {},
        # ACAL294 — les champs personnalisés de la société (objet | null).
        'custom_data': getattr(calepinage, 'custom_data', None),
        # ACAL1006 — « rapide » = jamais regardé sur place (marquage, pas un remplissage) ; lu par le bandeau ACAL1007.
        'etat_conception': etat_conception_du_calepinage(calepinage),
        'etat_conception_motif': (MOTIF_ETAT_RAPIDE if etat_conception_du_calepinage(calepinage) == 'rapide' else None),
        'surfaces_chiffrables': surfaces_chiffrables(layout, devis_lie),  # ACAL915 — chiffrées au devis (D-ACAL-5)
        **optimiser_du_detail(calepinage, layout),  # R42-12, ACAL2112, Lot 63 (R27-8 : dernier balayage)
        'permissions': _permissions(calepinage, request,
                                    a_des_variantes=bool(variantes['total'])),
    }


def _peremption_calepinage(calepinage, devis):
    """``{layout_stale, layout_nb_panneaux}`` — CAL189, le MÊME helper que la
    fiche devis (``apps.ventes.selectors.peremption_layout_devis``) et la
    liste calepinages (``CalepinageSerializer._peremption``). Sans devis lié
    (``devis`` ``None``, lu par ``_devis_lie``), la péremption est INCONNUE
    (``None``), jamais ``False`` : il n'y a rien à quoi comparer la
    conception (CAL188 — l'écran affiche « — »)."""
    from ..serializers import nb_panneaux_du_document, peremption_du_calepinage

    if devis is None:
        # R3-12 : péremption inconnue sans devis, mais le compte du document se lit (comme la liste).
        return {'layout_stale': None, 'layout_nb_panneaux': nb_panneaux_du_document(calepinage)}
    # ACAL47 — le calepinage est passé au sélecteur : divergence de conception
    # et compte du DOCUMENT du calepinage (même helper que la liste).
    return peremption_du_calepinage(devis, calepinage)


def _texte(valeur):
    """Une chaîne non vide, ou ``None`` — jamais une chaîne vide trompeuse."""
    texte = (valeur or '').strip() if isinstance(valeur, str) else ''
    return texte or None


def _horodatage(moment):
    return moment.isoformat() if moment is not None else None


def _personne(user):
    """``{id, nom_complet}`` d'un compte, ou ``None``."""
    if user is None:
        return None
    nom = (getattr(user, 'get_full_name', lambda: '')() or '').strip()
    return {'id': user.pk,
            'nom_complet': nom or getattr(user, 'username', '')}


def _responsable(calepinage, company):
    """Le responsable du CALEPINAGE — LA colonne, ou ``None``.

    ACAL297 — la colonne est posée à la création (propriétaire du lead,
    ``creation.responsable_par_defaut``) et rattrapée pour l'existant par la
    migration 0030 : le détail, la liste, le filtre ``?responsable=`` et la
    vue restreinte lisent la MÊME valeur, jamais un repli recalculé.
    """
    return _personne(getattr(calepinage, 'responsable', None))


# ACAL295 — la clé ``CLE_VUE_RESTREINTE``, le réglage
# ``vue_restreinte_au_responsable`` et la restriction elle-même vivent dans
# ``selectors.py`` (``calepinages_visibles``) : UN prédicat d'accès pour toutes
# les routes, plus de jumeau ici.


def _destinataire_de_la_note(calepinage):
    """Le RESPONSABLE du calepinage, sinon le propriétaire du lead rattaché
    (défaut gravé ACAL293), sinon ``None`` — jamais un compte deviné."""
    propre = getattr(calepinage, 'responsable', None)
    if propre is not None:
        return propre
    lead = _lead_objet(calepinage, getattr(calepinage, 'company', None))
    return getattr(lead, 'owner', None) if lead is not None else None


def _notifier_la_note(calepinage, auteur, texte):
    """ACAL293 — UNE notification au destinataire, jamais à l'auteur lui-même.

    Le nom affiché est celui de l'AUTEUR résolu (jamais un prénom codé en
    dur) ; l'``EventType`` est l'existant ``CHAT_MESSAGE``.
    """
    import logging

    destinataire = _destinataire_de_la_note(calepinage)
    if destinataire is None or getattr(destinataire, 'pk', None) == getattr(
            auteur, 'pk', None):
        return
    try:
        from apps.notifications.types_evenements import EventType
        from apps.notifications.services import notify

        nom = (getattr(auteur, 'get_full_name', lambda: '')() or '').strip() \
            or getattr(auteur, 'username', '') or 'Un équipier'
        notify(destinataire, EventType.CHAT_MESSAGE,
               '%s a noté sur votre calepinage' % nom,
               body=texte[:200], link='/calepinage/%d' % calepinage.pk,
               company=calepinage.company)
    except Exception:  # une notif ne casse jamais la note
        logger.warning("notifier la note : échec ignoré, comportement dégradé", exc_info=True)
        logging.getLogger(__name__).exception(
            'ACAL293 : notification de la note en échec (calepinage %s)',
            calepinage.pk)


def _lead_objet(calepinage, company):
    from ..selectors import lead_lu

    return lead_lu(company, getattr(calepinage, 'lead_id', None))


def _lead_supprime(calepinage, company):
    """ACAL178 — ``True`` quand le lead rattaché est dans la corbeille."""
    lead = _lead_objet(calepinage, company)
    return bool(lead is not None and getattr(lead, 'is_deleted', False))


def _lead(calepinage, company):
    """``{id, nom, ville}`` du lead rattaché, ou ``None``."""
    lead = _lead_objet(calepinage, company)
    if lead is None:
        return None
    nom = ' '.join(p for p in [getattr(lead, 'nom', ''),
                               getattr(lead, 'prenom', '') or ''] if p).strip()
    return {'id': lead.pk, 'nom': nom or f'Lead #{lead.pk}',
            'ville': _texte(getattr(lead, 'ville', '')),
            'supprime': bool(getattr(lead, 'is_deleted', False))}


def _client(calepinage):
    """``{id, nom, ville}`` du client rattaché, ou ``None``."""
    client = getattr(calepinage, 'client', None)
    if client is None:
        return None
    return {'id': client.pk, 'nom': str(client),
            'ville': _texte(getattr(client, 'ville', ''))}


def _devis_lie(calepinage, company):
    """Le devis lié (objet), lu par ``apps.ventes.selectors`` et RE-BORNÉ à la
    société : un calepinage ne peut pas servir de passerelle vers le devis
    d'une autre société. ``None`` sans devis lié."""
    from apps.ventes.selectors import get_devis_by_pk

    devis_id = getattr(calepinage, 'devis_id', None)
    if not devis_id or company is None:  # sans société connue : jamais de devis
        return None
    devis = get_devis_by_pk(devis_id, avec_signature=True)  # ``_devis`` sert ``signe``
    if devis is None or devis.company_id != company.pk:
        return None
    return devis


def _devis(devis):
    """``{id, reference, statut, signe}`` du devis lié (lu par ``_devis_lie``), ou ``None``.

    ``signe`` (ACAL2056) : la MÊME définition que ``production_annoncee_du_devis``
    (``ventes.selectors_calepinage.devis_est_signe``) ; le détail ne sert qu'UN devis."""
    if devis is None:
        return None
    from apps.ventes.selectors_calepinage import devis_est_signe
    return {'id': devis.pk, 'reference': devis.reference,
            'statut': devis.statut, 'signe': devis_est_signe(devis)}


def _schema_version(layout):
    """La version de schéma DÉCLARÉE par le document, ou ``None``.

    Jamais une version supposée : un layout qui ne dit pas sa version n'en a
    pas, et l'écran doit pouvoir le lire tel quel.
    """
    if not isinstance(layout, dict):
        return None
    for cle in ('schema_version', 'schemaVersion', 'version'):
        valeur = layout.get(cle)
        if isinstance(valeur, int) and not isinstance(valeur, bool):
            return valeur
    return None


def _saisie_electrique_le(calepinage):
    """ACAL2177 — l'instant de la dernière saisie électrique, ou ``None``."""
    from ..services.resultat import CLE_SAISIE_LE

    resultat = getattr(calepinage, 'resultat', None)
    return resultat.get(CLE_SAISIE_LE) if isinstance(resultat, dict) else None


def _compteur_versions(calepinage):
    """``{total, courante_id, derniere_le}`` — ``null`` quand il n'y a rien.

    Discipline du contrat : un calepinage SANS historique rend ``null``, pas
    ``0``. Publier un zéro ferait lire « aucune version enregistrée » là où
    rien n'a encore été mesuré.
    """
    from .. import selectors as cal_selectors

    derniere = cal_selectors.versions(calepinage).first()
    if derniere is None:
        return {'total': None, 'courante_id': None, 'derniere_le': None}
    return {
        'total': cal_selectors.versions(calepinage).count(),
        'courante_id': derniere.pk,
        'derniere_le': _horodatage(derniere.created_at),
    }


def _compteur_variantes(calepinage):
    """``{total, retenue_id, non_simulees}`` — ``null`` quand il n'y en a pas.

    ``non_simulees`` compte les variantes sans résultat de moteur : ce sont
    celles dont aucune grandeur de production n'est connue (elles ne valent
    pas « zéro kWh »).
    """
    from .. import selectors as cal_selectors
    from ..services.comparaison import colonnes_production

    lignes = list(cal_selectors.variantes(calepinage))
    if not lignes:
        return {'total': None, 'retenue_id': None, 'non_simulees': None}
    retenue = next((v for v in lignes if v.retenue), None)
    return {
        'total': len(lignes),
        'retenue_id': retenue.pk if retenue is not None else None,
        # Même lecture que le comparatif (``colonnes_production``) : le seul
        # matériel d'une copie (ACAL959) n'est pas un résultat de moteur.
        'non_simulees': len([v for v in lignes
                             if not colonnes_production(v.resultat)[0]]),
    }


def _permissions(calepinage, request, *, a_des_variantes):
    """Ce que L'APPELANT a le droit de faire — jamais un drapeau décoratif.

    ``a_des_variantes`` : lu par l'appelant dans ``_compteur_variantes`` (la
    même liste, aucune requête de plus)."""
    from ..services.archivage import raison_refus_archivage

    user = getattr(request, 'user', None) if request is not None else None
    peut_gerer = bool(user) and PeutGererCalepinage().has_permission(
        request, None)
    return {
        'peut_modifier': peut_gerer,
        # ACAL120 — « supprimer » = ARCHIVER (DELETE est 405) : le MÊME
        # prédicat que ``services.archivage.archiver``.
        'peut_supprimer': peut_gerer and not raison_refus_archivage(
            calepinage),
        'peut_retenir_variante': peut_gerer and a_des_variantes,
        # ACAL171 (D-ACAL-9) — dérogation électrique : calepinage_approuver.
        'peut_deroger': bool(user) and PeutApprouverCalepinage(
            ).has_permission(request, None),
    }


# ── Lecture des paramètres de requête : refusée en NOMMANT le champ ────────

#: ACAL277 — la plus grande clé primaire qu'une colonne ``bigint`` PostgreSQL
#: peut porter : au-delà, la base lève ``DataError`` (500) au lieu de « rien ».
_ID_MAX = 2 ** 63 - 1


def _identifiant_ou_404(valeur):
    """ACAL277 — l'identifiant d'un chemin ``[^/.]+``, ou ``None``.

    La regex de route accepte ``abc`` : ``filter(pk='abc')`` levait
    ``ValueError`` ⇒ 500 (SIT-G2-12). Ici un identifiant non numérique, nul
    ou hors de la plage d'une clé primaire rend ``None`` : ``filter(pk=None)``
    ne trouve rien et la route répond SON 404 — corps IDENTIQUE à celui d'un
    identifiant absent (même oracle, défaut gravé). Utilisé par les cinq
    routes à identifiant de chemin (variante, retenir, restaurer, diff,
    calage de photo).
    """
    texte = str(valeur if valeur is not None else '').strip()
    if not (texte.isascii() and texte.isdigit()):
        return None
    ident = int(texte)
    return ident if 0 < ident <= _ID_MAX else None


def _entier(valeur, champ):
    """Un identifiant entier, ou ``None`` quand le filtre est absent."""
    if valeur in (None, ''):
        return None
    try:
        return int(valeur)
    except (TypeError, ValueError):
        # La valeur reçue n'est pas recopiée : c'est le texte de l'appelant.
        raise DrfValidationError({
            champ: (f"Le filtre « {lecture_liste.LIBELLES_FILTRES.get(champ, champ)} » "
                    "attend un identifiant numérique."),
        })


def _statut(valeur):
    """Un statut du vocabulaire du serveur, ou ``None``.

    Un statut INCONNU est refusé : l'avaler rendrait la liste ENTIÈRE là où
    l'écran croit lire un sous-ensemble — exactement le mode de panne PV22.
    """
    if valeur in (None, ''):
        return None
    admis = [choix for choix, _ in Calepinage.Statut.choices]
    if valeur not in admis:
        raise DrfValidationError({
            # Les valeurs admises sont, pour un client d'API, le seul moyen de
            # corriger l'appel ; la valeur reçue n'est pas recopiée.
            'statut': ("Ce statut n'existe pas : choisissez parmi "
                       f"{', '.join(admis)}."),
        })
    return valeur


def _etape_commerciale(valeur):
    """Lot 69 — une étape commerciale de la liste, ou ``None`` ; inconnue : 400."""
    if valeur in (None, ''):
        return None
    if valeur not in selectors.ETAPES_COMMERCIALES:
        raise DrfValidationError({
            'etape_commerciale': ("Cette étape n'existe pas : choisissez parmi "
                                  f"{', '.join(selectors.ETAPES_COMMERCIALES)}."),
        })
    return valeur


def _booleen(valeur):
    """Un drapeau de corps de requête lu SANS deviner (défaut : faux)."""
    if isinstance(valeur, bool):
        return valeur
    return str(valeur or '').strip().lower() in ('1', 'true', 'vrai', 'oui')


def _moment(valeur):
    """Une date (ou un horodatage ISO), ou ``None`` — jamais une date devinée."""
    if valeur is None:  # ``?depuis=`` vide n'est pas une date (format publié) : 400
        return None
    moment = parse_datetime(valeur) or parse_date(valeur)
    if moment is None:
        raise DrfValidationError({
            'depuis': ("La date « Modifié depuis le » est illisible : "
                       "écrivez-la AAAA-MM-JJ (ou un horodatage ISO 8601)."),
        })
    return moment
