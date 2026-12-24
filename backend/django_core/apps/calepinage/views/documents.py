"""Les DOCUMENTS du lot 6 (« Livrables & rapports ») servis en HTTP.

POURQUOI UN FICHIER NEUF (D-CALX 13)
------------------------------------
``views/sorties.py`` est déjà partagé par les sorties historiques (planche,
note, DXF, tableur, dossier technique) : chaque pièce du lot 6 y aurait
rouvert le même fichier. Les actions du lot vivent donc ICI, surface
APPEND-ONLY (une section par tâche, ajoutée EN FIN), et chacune se rattache au
``CalepinageViewSet`` par AFFECTATION D'ATTRIBUT écrite — le nom d'attribut
est EXACTEMENT ``fonction.__name__`` (DRF mappe par ``__name__``, piège de
classe #105). L'import qui exécute ce module vit en fin de
``views/rattachements.py``, donc AVANT ``router.register``.

CE QUI EST GARANTI, ET PAR QUI
------------------------------
* **Société** — ``self.get_object()`` passe par le ``get_queryset`` du viewset
  pivot : un calepinage d'une autre société est INTROUVABLE (404) ;
* **Permission** — chaque action déclare ``PeutVoirCalepinage`` ;
* **Aucun statut ne bouge** (règle #4) et aucune pièce n'est un devis client :
  ``/proposal`` reste le seul PDF de devis ; aucune pièce ne porte de montant
  (D5).
"""
from __future__ import annotations

import importlib

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from core.champs_stricts import MOTIF_NON_BLANC_SANS_NUL

from ..permissions import PeutGererCalepinage, PeutVoirCalepinage
from ..serializers import REPONSE_REFUS_ETAT, corps_objet
from .calepinages import CalepinageViewSet
from .sorties import porte_execution  # ACAL116
from drf_spectacular.utils import inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework.renderers import JSONRenderer


# ── CALX297 — le rapport d'étude (PDF) ──────────────────────────────────────
@extend_schema(
    responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
               202: inline_serializer('CalepinageRapportPreparation', {
                   'etat': drf_serializers.CharField()}),
               409: REPONSE_REFUS_ETAT},
    parameters=[
        OpenApiParameter(
            name='langue', type=OpenApiTypes.STR, required=False,
            description="Langue de sortie demandée (fr, en ; ar retombe sur "
                        "le français en le disant au pied du document)."),
        OpenApiParameter(
            name='regenerer', type=OpenApiTypes.STR, required=False,
            description="« 1 » : rend le rapport à neuf au lieu de servir la "
                        "version déjà remise (droit de remettre exigé)."),
    ],
)
@action(detail=True, methods=['get'], url_path=r'rapport-etude\.pdf',
        url_name='rapport-etude-pdf', permission_classes=[PeutVoirCalepinage])
def rapport_etude_pdf(self, request, pk=None):
    """CALX297 — le rapport d'étude : site, système, pertes, production…

    ACAL2174 — la mise en page dure : la route répond aussitôt par l'état de la
    préparation, à redemander jusqu'à l'issue.

    * **200** — PRÊT : le PDF, nommé d'après le calepinage (tout de suite quand
      la version remise est à jour) ;
    * **202** — EN COURS : ``{"etat": "en_cours"}`` ;
    * **409** — ÉCHEC : aucun résultat de moteur, une donnée refusée (clé de
      coût, températures illisibles) ou une préparation interrompue, motif
      français sous le champ NOMMÉ ; la demande suivante relance ;
    * **403** — ``?regenerer=1`` sans le droit de remettre un document.
    """
    from ..services.rapport import RapportRefuse
    from .sorties import MIME_PDF, nom_de_livrable, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    langue = request.query_params.get('langue')
    # ``?regenerer=1`` — un rendu neuf même si la version remise est à jour ;
    # la remise, elle, reste dédoublonnée sur l'empreinte.
    regenerer = request.query_params.get('regenerer') == '1'
    if regenerer and not PeutGererCalepinage().has_permission(request, self):
        raise PermissionDenied(
            "Vous n'avez pas le droit de régénérer ce rapport.")
    from ..services.documents import preparation_rapport
    from ..services.documents.versions_document import (
        octets_de_la_version_a_jour,
    )
    from ..services.documents.libelles_document import resolution_langue
    try:
        # Sans ``?langue=``, le rapport suit la langue du client : la version
        # cherchée est celle de cette langue, jamais le français par défaut.
        # Une version déjà REMISE dont les entrées n'ont pas bougé est servie
        # telle quelle : le rapport coûte trop cher à remettre en page.
        demandee = resolution_langue(calepinage, langue)['demandee']
        octets = None if regenerer else octets_de_la_version_a_jour(
            calepinage, 'rapport_etude', demandee)
        # La REMISE (``remise_document``) attend les octets : rendu sur place.
        if not octets and not getattr(request, 'rendu_immediat', False):
            etat = preparation_rapport.etat_de_la_preparation(
                calepinage, user=request.user, langue=langue,
                langue_demandee=demandee)
            if etat is not None:
                if etat['etat'] == preparation_rapport.EN_COURS:
                    return Response(etat, status=status.HTTP_202_ACCEPTED)
                if etat['etat'] == preparation_rapport.ECHEC:
                    return Response({etat['champ']: etat['motif']},
                                    status=status.HTTP_409_CONFLICT)
                octets = etat['octets']
        # CALX307 (clôture M4) — la sélection de sections de la SOCIÉTÉ
        # s'applique au rendu ; un réglage invalide est REFUSÉ en nommant
        # ``sections`` (RapportRefuse, attrapé ci-dessous).
        octets = octets or preparation_rapport.octets_du_rapport(
            calepinage, langue)
    except RapportRefuse as refus:
        return Response({refus.champ or 'resultat': str(refus)},
                        status=status.HTTP_409_CONFLICT)
    # ACAL222 — une LECTURE n'écrit plus de version : la remise est un geste
    # explicite (``POST remettre-document``, ``views/remise_document.py``).
    return reponse_de_fichier(
        octets, mime=MIME_PDF,
        nom_fichier=nom_de_livrable(calepinage, 'rapport-etude'))


CalepinageViewSet.rapport_etude_pdf = rapport_etude_pdf


# ── CALX308 — le diagramme de pertes (SVG dessiné par le serveur) ──────────
@extend_schema(
    responses={(200, 'image/svg+xml'): OpenApiTypes.BINARY,
               409: REPONSE_REFUS_ETAT},
    parameters=[OpenApiParameter(
        name='langue', type=OpenApiTypes.STR, required=False,
        description='Langue des libellés (fr, en ; ar retombe sur fr).')],
)
@action(detail=True, methods=['get'], url_path=r'diagramme-pertes\.svg',
        url_name='diagramme-pertes-svg',
        permission_classes=[PeutVoirCalepinage])
def diagramme_pertes_svg(self, request, pk=None):
    """CALX308 — la cascade de pertes en SVG autonome (aucun accès réseau).

    * **200** — le SVG, nommé d'après le calepinage ;
    * **400** — aucun résultat, aucune cascade produite, ou une donnée
      refusée : le motif français et le champ NOMMÉ.
    """
    from ..services.diagramme_pertes import DiagrammeRefuse, svg_du_calepinage
    from ..services.planche import nom_de_fichier
    from ..services.rapport import RapportRefuse
    from .sorties import MIME_SVG, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    try:
        svg = svg_du_calepinage(calepinage,
                                langue=request.query_params.get('langue'))
    except (DiagrammeRefuse, RapportRefuse) as refus:
        return Response({refus.champ or 'cascade': str(refus)},
                        status=status.HTTP_409_CONFLICT)
    return reponse_de_fichier(
        svg.encode('utf-8'), mime=MIME_SVG,
        nom_fichier=nom_de_fichier(calepinage, 'diagramme-pertes.svg'))


CalepinageViewSet.diagramme_pertes_svg = diagramme_pertes_svg


@extend_schema(
    responses={(200, 'image/svg+xml'): OpenApiTypes.BINARY,
               409: REPONSE_REFUS_ETAT},
    parameters=[OpenApiParameter(
        name='langue', type=OpenApiTypes.STR, required=False,
        description='Langue des libellés (fr, en ; ar retombe sur fr).')],
)
@action(detail=True, methods=['get'], url_path=r'diagramme-energie\.svg',
        url_name='diagramme-energie-svg',
        permission_classes=[PeutVoirCalepinage])
def diagramme_energie_svg(self, request, pk=None):
    """ACAL761 — le schéma « où va l'énergie » en SVG autonome.

    * **200** — le SVG, nommé d'après le calepinage ;
    * **409** — aucun résultat ou aucune cascade regroupée : motif français
      et champ NOMMÉ.
    """
    from ..services.diagramme_energie import svg_de_l_energie_du_calepinage
    from ..services.diagramme_pertes import DiagrammeRefuse
    from ..services.planche import nom_de_fichier
    from ..services.rapport import RapportRefuse
    from .sorties import MIME_SVG, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    try:
        svg = svg_de_l_energie_du_calepinage(
            calepinage, langue=request.query_params.get('langue'))
    except (DiagrammeRefuse, RapportRefuse) as refus:
        return Response({refus.champ or 'cascade': str(refus)},
                        status=status.HTTP_409_CONFLICT)
    return reponse_de_fichier(
        svg.encode('utf-8'), mime=MIME_SVG,
        nom_fichier=nom_de_fichier(calepinage, 'diagramme-energie.svg'))


CalepinageViewSet.diagramme_energie_svg = diagramme_energie_svg


# ── CALX321 — l'inventaire des documents du lot 6, DONNÉE PAR DONNÉE ───────
# Imports de SECTION (fichier append-only : l'en-tête ne se rouvre pas).

#: La forme du contrat ``calepinage_documents.json`` (CALX291), telle que
#: ``services/documents.inventaire_des_documents`` la rend — jamais un
#: « type: object » vide, qui validerait tout (check_openapi_shapes, R1).
DOCUMENTS_SCHEMA = inline_serializer('CalepinageDocuments', {
    'calepinage': drf_serializers.IntegerField(allow_null=True),
    'layout_hash': drf_serializers.CharField(allow_null=True),
    'version_moteur': drf_serializers.CharField(allow_null=True),
    'langue': drf_serializers.CharField(allow_null=True),
    'documents': inline_serializer('CalepinageDocumentEntree', {
        'code': drf_serializers.CharField(),
        'libelle': drf_serializers.CharField(),
        'format': drf_serializers.CharField(),
        'endpoint': drf_serializers.CharField(),
        'produit_par': drf_serializers.CharField(),
        'disponible': drf_serializers.BooleanField(),
        'motif_indisponible': drf_serializers.CharField(allow_null=True),
        # Une pièce indisponible NOMME le champ à saisir, et où.
        'manque': inline_serializer('CalepinageDocumentManque', {
            'champ': drf_serializers.CharField(),
            'libelle': drf_serializers.CharField(),
            'ou_saisir': drf_serializers.CharField(),
        }, many=True),
        # CALX322 — les versions enregistrées, la plus récente d'abord.
        'versions': inline_serializer('CalepinageDocumentVersion', {
            'numero': drf_serializers.IntegerField(),
            'produit_le': drf_serializers.DateTimeField(),
            'produit_par_utilisateur': inline_serializer(
                'CalepinageDocumentAuteur', {
                    'id': drf_serializers.IntegerField(),
                    'nom_complet': drf_serializers.CharField(),
                }, allow_null=True),
            'attachment': drf_serializers.IntegerField(),
            # ACAL222 — l'empreinte des entrées (16 hex, null sur un ancien
            # nom) et la péremption contre les entrées d'aujourd'hui.
            'empreinte': drf_serializers.CharField(allow_null=True),
            'perimee': drf_serializers.BooleanField(),
        }, many=True),
    }, many=True),
    # CALX302 — les images déposées par le navigateur, la plus récente
    # d'abord (``services/images_document.images_du_calepinage``).
    'images': inline_serializer('CalepinageDocumentImage', {
        'genre': drf_serializers.CharField(),
        'attachment': drf_serializers.IntegerField(),
        'depose_le': drf_serializers.DateTimeField(),
        # ACAL224 — liée à la conception qui l'a produite.
        'empreinte': drf_serializers.CharField(allow_null=True),
        'perimee': drf_serializers.BooleanField(),
    }, many=True),
})


@extend_schema(responses={200: DOCUMENTS_SCHEMA})
@action(detail=True, methods=['get'], url_path='documents',
        url_name='documents', permission_classes=[PeutVoirCalepinage])
def documents(self, request, pk=None):
    """CALX321 — l'inventaire des NEUF documents du lot 6 (contrat
    ``calepinage_documents.json``), DISTINCT de l'inventaire des sorties
    techniques (``sorties/``, CAL175). Une pièce indisponible reste LISTÉE,
    avec ``manque[]`` qui NOMME le ou les champs à saisir."""
    from ..services.documents import inventaire_des_documents

    calepinage = self.get_object()  # borné société par get_queryset
    return Response(inventaire_des_documents(calepinage))


CalepinageViewSet.documents = documents


# ── CALX323 — l'aperçu HTML d'un document, AVANT le PDF ─────────────────────
@extend_schema(
    responses={(200, 'text/html'): OpenApiTypes.STR,
               409: REPONSE_REFUS_ETAT},
    parameters=[
        # ENF11 (nocturne 15/10) — « code » vide = 400 : le motif publié exige
        # un caractère non blanc (``?code=`` était « conforme » puis refusé).
        OpenApiParameter(
            name='code', type={'type': 'string', 'pattern': MOTIF_NON_BLANC_SANS_NUL}, required=True,
            description='Code du document (inventaire GET documents/).'),
        OpenApiParameter(
            name='langue', type=OpenApiTypes.STR, required=False,
            description='Langue de sortie demandée (fr, en).'),
    ],
)
@action(detail=True, methods=['get'], url_path='apercu-document',
        url_name='apercu-document', permission_classes=[PeutVoirCalepinage])
def apercu_document(self, request, pk=None):
    """CALX323 — le HTML EXACT que consomme le rendu PDF de ``?code=``.

    UNE seule fonction de mise en page par document (``services/documents``
    ``::MISES_EN_PAGE``) : cette action et le rendu PDF (``rapport-etude
    .pdf/``…) appellent la MÊME — aucune rastérisation, aucun second
    gabarit qui pourrait diverger.

    * **200** — le document en ``text/html``, sans PDF ;
    * **400** — ``code`` absent/inconnu (le code NOMMÉ), ou le document
      refuse (motif et champ NOMMÉS, identiques au rendu PDF).
    """
    from django.http import HttpResponse

    from ..services.documents import mise_en_page
    from ..services.planche import PlancheRefusee
    from ..services.rapport import RapportRefuse

    #: Les refus RÉELLEMENT levés par les mises en page aujourd'hui
    #: enregistrées (``MISES_EN_PAGE``) — un document neuf AJOUTE sa
    #: propre exception ici quand il rejoint le registre, exactement comme
    #: ``sorties.py::_tableur`` capture ``(ExportRefuse, PlancheRefusee)``.
    REFUS_CONNUS = (RapportRefuse, PlancheRefusee)

    calepinage = self.get_object()  # borné société par get_queryset
    code = (request.query_params.get('code') or '').strip()
    if not code:
        return Response({'code': "Paramètre « code » requis (voir GET "
                                 "documents/)."},
                        status=status.HTTP_400_BAD_REQUEST)
    try:
        fonction = mise_en_page(code)
    except KeyError as refus:
        # ``KeyError.__str__`` ré-encapsule son message entre guillemets —
        # ``args[0]`` reste le texte FRANÇAIS propre, tel qu'écrit.
        message = refus.args[0] if refus.args else str(refus)
        return Response({'code': message}, status=status.HTTP_404_NOT_FOUND)

    langue = request.query_params.get('langue')
    try:
        html = fonction(calepinage, langue=langue)
    except REFUS_CONNUS as refus:
        return Response({getattr(refus, 'champ', '') or 'resultat':
                         str(refus)},
                        status=status.HTTP_409_CONFLICT)
    return HttpResponse(html, content_type='text/html; charset=utf-8')


CalepinageViewSet.apercu_document = apercu_document


# ── CALX310 — le plan de câblage des chaînes (PDF et DXF) ──────────────────
def _refus_plan_cablage(refus):
    """400 + la donnée NOMMÉE (géométrie, chaînage, pare-feu de montants)."""
    return Response({getattr(refus, 'champ', '') or 'electrique.chainage':
                     str(refus)}, status=status.HTTP_409_CONFLICT)


@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                          409: REPONSE_REFUS_ETAT})
@action(detail=True, methods=['get'], url_path=r'plan-cablage\.pdf',
        url_name='plan-cablage-pdf', permission_classes=[PeutVoirCalepinage])
def plan_cablage_pdf(self, request, pk=None):
    """CALX310 — le plan de câblage : modules teintés par chaîne, légende.

    * **200** — le PDF A3, nommé d'après le calepinage ;
    * **400** — aucune conception, aucune chaîne publiée, ou une donnée
      refusée : le motif français et le champ NOMMÉ.
    """
    from ..services.documents.plan_cablage import rendre_plan_cablage_pdf
    from ..services.planche import PlancheRefusee, nom_de_fichier
    from ..services.rapport import RapportRefuse
    from .sorties import MIME_PDF, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    porte_execution(calepinage, 'plan_cablage')  # ACAL116
    try:
        octets = rendre_plan_cablage_pdf(calepinage,
                                         company=calepinage.company)
    except (PlancheRefusee, RapportRefuse) as refus:
        return _refus_plan_cablage(refus)
    return reponse_de_fichier(
        octets, mime=MIME_PDF,
        nom_fichier=nom_de_fichier(calepinage, 'plan-cablage.pdf'))


CalepinageViewSet.plan_cablage_pdf = plan_cablage_pdf


@extend_schema(responses={(200, 'image/vnd.dxf'): OpenApiTypes.BINARY,
                          409: REPONSE_REFUS_ETAT})
@action(detail=True, methods=['get'], url_path=r'plan-cablage\.dxf',
        url_name='plan-cablage-dxf', permission_classes=[PeutVoirCalepinage])
def plan_cablage_dxf(self, request, pk=None):
    """CALX310 — le DXF de pose AVEC le calque ``CHAINES``.

    * **200** — le DXF (mètres), nommé d'après le calepinage ;
    * **400** — mêmes refus que le PDF, champ NOMMÉ.
    """
    from ..services.documents.plan_cablage import exporter_plan_cablage_dxf
    from ..services.planche import PlancheRefusee, nom_de_fichier
    from ..services.rapport import RapportRefuse
    from .sorties import MIME_DXF, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    porte_execution(calepinage, 'plan_cablage_dxf')  # ACAL116
    try:
        octets = exporter_plan_cablage_dxf(calepinage)
    except (PlancheRefusee, RapportRefuse) as refus:
        return _refus_plan_cablage(refus)
    return reponse_de_fichier(
        octets, mime=MIME_DXF,
        nom_fichier=nom_de_fichier(calepinage, 'plan-cablage.dxf'))


CalepinageViewSet.plan_cablage_dxf = plan_cablage_dxf


# ── CALX312 — l'export JSON versionné du projet et de ses résultats ────────
# Imports de SECTION (fichier append-only : l'en-tête ne se rouvre pas).

#: La forme du contrat ``export_projet.json`` (quinze clés) — jamais un
#: « type: object » vide, qui validerait tout (check_openapi_shapes, R1).
EXPORT_PROJET_SCHEMA = inline_serializer('CalepinageExportProjet', {
    'format_version': drf_serializers.IntegerField(),
    'produit_le': drf_serializers.CharField(),
    'calepinage': drf_serializers.DictField(),
    'site': drf_serializers.DictField(),
    'equipements': drf_serializers.DictField(),
    'roof_layout': drf_serializers.JSONField(allow_null=True),
    'layout_hash': drf_serializers.CharField(allow_null=True),
    'version_moteur': drf_serializers.CharField(allow_null=True),
    'resultat': drf_serializers.JSONField(allow_null=True),
    'pertes': drf_serializers.ListField(child=drf_serializers.DictField()),
    'avertissements': drf_serializers.ListField(
        child=drf_serializers.CharField()),
    # CALX314 — la provenance partagée avec le XLSX et le DXF.
    'provenance': drf_serializers.ListField(
        child=drf_serializers.DictField()),
    # CALX370 — format 2 : ce que la réimportation restitue.
    'postes_pertes': drf_serializers.ListField(
        child=drf_serializers.DictField()),
    'variantes': drf_serializers.ListField(
        child=drf_serializers.DictField()),
    # ACAL243 — format 3 : les saisies électriques portables.
    'saisies': drf_serializers.DictField(),
})


@extend_schema(responses={200: EXPORT_PROJET_SCHEMA,
                          409: REPONSE_REFUS_ETAT})
@action(detail=True, methods=['get'], url_path=r'export-projet\.json',
        url_name='export-projet-json', permission_classes=[PeutVoirCalepinage],
        renderer_classes=[JSONRenderer])
def export_projet_json(self, request, pk=None):
    """CALX312 — projet + résultats en JSON, forme ``export_projet.json``.

    * **200** — le document, en TÉLÉCHARGEMENT nommé d'après le calepinage
      (``Content-Disposition: attachment``, même nom assaini que
      ``reponse_de_fichier``). Servi par une ``Response`` DRF au rendu JSON
      SEUL (jamais l'API navigable) plutôt que par un ``HttpResponse`` nu :
      la garde de surface CAL122 (``tests/test_aucun_prix_achat.py``) balaie
      le ``.data`` de chaque GET — un corps brut lui échapperait ;
    * **400** — une clé de montant, une valeur non finie ou des températures
      illisibles : le motif français et le champ NOMMÉ.
    """
    from ..services.export_projet import ExportProjetRefuse, document_de_projet
    from ..services.planche import nom_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    try:
        document = document_de_projet(calepinage)
    except ExportProjetRefuse as refus:
        return Response({refus.champ or 'resultat': str(refus)},
                        status=status.HTTP_409_CONFLICT)
    from .sorties import en_tete_de_telechargement

    reponse = Response(document)
    reponse['Content-Disposition'] = en_tete_de_telechargement(
        nom_de_fichier(calepinage, 'export-projet.json'))
    return reponse


CalepinageViewSet.export_projet_json = export_projet_json


# ── CALX302 — le dépôt d'une image PRODUITE PAR LE NAVIGATEUR ──────────────
#: La réponse du dépôt (``calepinage_documents.json::publication_image
#: .reponse``) — jamais un « type: object » vide (check_openapi_shapes, R1).
IMAGE_DOCUMENT_SCHEMA = inline_serializer('CalepinageImageDocumentDepot', {
    'ok': drf_serializers.BooleanField(),
    'genre': drf_serializers.CharField(),
    'attachment': drf_serializers.IntegerField(),
    'depose_le': drf_serializers.DateTimeField(),
    'empreinte': drf_serializers.CharField(allow_null=True),  # ACAL224
    'perimee': drf_serializers.BooleanField(),
})


#: ERR-ENF11-FUZZ-CALEPINAGE — la forme du ``fichier`` dépend du type de
#: contenu : un fichier en ``multipart``, une DATA-URL base64 en JSON (ce que
#: produit le navigateur, ``deposerImage.js``). Un schéma unique (« fichier »
#: binaire) laissait le fuzz JSON envoyer une chaîne vide, refusée. Le contenu
#: décodable (octets, dimensions) n'est pas dans le schéma : refus = 409.
_MOTIF_DATA_URL_IMAGE = r'^data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
_REQUETE_IMAGE_DOCUMENT = {
    'multipart/form-data': inline_serializer(
        'CalepinageImageDocumentCorps', {
            'genre': drf_serializers.ChoiceField(choices=['ombrage']),
            'fichier': drf_serializers.FileField()}),
    'application/json': inline_serializer(
        'CalepinageImageDocumentCorpsJson', {
            'genre': drf_serializers.ChoiceField(choices=['ombrage']),
            'fichier': drf_serializers.RegexField(_MOTIF_DATA_URL_IMAGE)}),
}


@extend_schema(
    request=_REQUETE_IMAGE_DOCUMENT,
    responses={201: IMAGE_DOCUMENT_SCHEMA, 409: REPONSE_REFUS_ETAT})
@action(detail=True, methods=['post'], url_path='image-document',
        url_name='image-document', permission_classes=[PeutGererCalepinage])
def image_document(self, request, pk=None):
    """CALX302 — dépose une image PRODUITE PAR LE NAVIGATEUR (carte de
    chaleur d'ombrage) — genre parmi une énumération FERMÉE (ACAL224 :
    ``ombrage`` seul ; réservé à ``calepinage_gerer``), stockée en
    ``records.Attachment`` (MinIO, jamais un binaire au dépôt). Corps
    ``{genre, fichier}`` — ``fichier`` accepte un fichier multipart OU une
    data-URL base64 produite par le navigateur.

    * **201** — ``{ok, genre, attachment, depose_le}`` ;
    * **400** — genre inconnu, fichier absent/illisible, format ou
      dimensions refusés : le motif français et le CHAMP NOMMÉ (jamais une
      confiance au ``Content-Type`` déclaré par le navigateur).
    """
    from ..services.images_document import (
        ImageDocumentRefuse, deposer_image_document,
    )

    calepinage = self.get_object()  # borné société par get_queryset
    corps = corps_objet(request)  # ENF11 : un scalaire JSON en corps = 400
    fichier = request.FILES.get('fichier')
    if fichier is None:
        fichier = corps.get('fichier')
    genre = corps.get('genre')
    try:
        depot = deposer_image_document(
            calepinage, genre=genre, fichier=fichier,
            user=getattr(request, 'user', None))
    except ImageDocumentRefuse as refus:
        # Le corps est conforme au schéma ; c'est le CONTENU (octets illisibles,
        # dimensions, format) ou l'absence de fichier qui est refusé : la forme
        # ne peut pas le dire. Genre inconnu / fichier absent restent 400.
        contenu = (refus.champ == 'fichier' and fichier not in (None, ''))
        return Response({refus.champ or 'fichier': str(refus)},
                        status=(status.HTTP_409_CONFLICT if contenu
                                else status.HTTP_400_BAD_REQUEST))
    return Response({
        'ok': True,
        'genre': depot['genre'],
        'attachment': depot['attachment'].pk,
        'depose_le': depot['attachment'].created_at,
        # ACAL224 — l'empreinte de la conception pour laquelle elle est
        # déposée : fraîche par construction au moment du dépôt.
        'empreinte': depot['empreinte'],
        'perimee': not depot['empreinte'],
    }, status=status.HTTP_201_CREATED)


CalepinageViewSet.image_document = image_document


# ── CALX317 — le rapport d'ombrage AUTONOME (matrice, horizon, carte) ──────
@extend_schema(
    responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
               409: REPONSE_REFUS_ETAT},
    parameters=[OpenApiParameter(
        name='langue', type=OpenApiTypes.STR, required=False,
        description="Langue de sortie demandée (fr, en ; ar retombe sur le "
                    "français en le disant au pied du document).")],
)
@action(detail=True, methods=['get'], url_path=r'rapport-ombrage\.pdf',
        url_name='rapport-ombrage-pdf',
        permission_classes=[PeutVoirCalepinage])
def rapport_ombrage_pdf(self, request, pk=None):
    """CALX317 — le rapport d'ombrage autonome : par pan (kWc, modules,
    azimut, inclinaison, accès solaire moyen/minimum, TOF/TSRF, chaîne la
    plus faible), la matrice 12×24, ses moyennes mensuelles, le profil
    d'horizon enregistré et la carte de chaleur déposée (CALX302).

    * **200** — le PDF, nommé d'après le calepinage ;
    * **400** — aucune matrice d'ombrage (``shading12x24`` NOMMÉ), aucune
      conception/résultat, ou des blocs dont l'accès solaire vient de
      méthodes qui ne se comparent pas : le motif français et le champ
      NOMMÉ.
    """
    from ..services.planche import nom_de_fichier
    from ..services.rapport_ombrage import (
        RapportOmbrageRefuse, rendre_rapport_ombrage,
    )
    from .sorties import MIME_PDF, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    langue = request.query_params.get('langue')
    try:
        octets = rendre_rapport_ombrage(calepinage, company=calepinage.company,
                                        langue=langue)
    except RapportOmbrageRefuse as refus:
        return Response({refus.champ or 'roof_layout': str(refus)},
                        status=status.HTTP_409_CONFLICT)
    return reponse_de_fichier(
        octets, mime=MIME_PDF,
        nom_fichier=nom_de_fichier(calepinage, 'rapport-ombrage.pdf'))


CalepinageViewSet.rapport_ombrage_pdf = rapport_ombrage_pdf
# ── CALX316 — le manuel du propriétaire, depuis le gabarit société ─────────


@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                          409: REPONSE_REFUS_ETAT})
@action(detail=True, methods=['get'], url_path=r'manuel-proprietaire\.pdf',
        url_name='manuel-proprietaire-pdf',
        permission_classes=[PeutVoirCalepinage])
def manuel_proprietaire_pdf(self, request, pk=None):
    """CALX316 — le manuel du propriétaire : gabarit société (genre
    « manuel »), aucun texte de consigne rédigé par le module.

    * **200** — le PDF, nommé d'après le calepinage ;
    * **400** — aucun gabarit de genre « manuel » déposé, aucun résultat de
      moteur, une variable inconnue dans le gabarit, ou une donnée refusée
      (clé de coût) : le motif français et le champ NOMMÉ.
    """
    from ..services.documents.manuel_proprietaire import rendre_manuel
    from ..services.planche import nom_de_fichier
    from ..services.rapport import RapportRefuse
    from .sorties import MIME_PDF, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    try:
        octets = rendre_manuel(calepinage, company=calepinage.company)
    except RapportRefuse as refus:  # ManuelRefuse en est une sous-classe
        return Response({refus.champ or 'gabarit': str(refus)},
                        status=status.HTTP_409_CONFLICT)
    return reponse_de_fichier(
        octets, mime=MIME_PDF,
        nom_fichier=nom_de_fichier(calepinage, 'manuel-proprietaire.pdf'))


CalepinageViewSet.manuel_proprietaire_pdf = manuel_proprietaire_pdf


# ── CALX318 — le document as-built (prévu, posé, écarts, photos) ───────────
@extend_schema(responses={
    (200, 'application/pdf'): OpenApiTypes.BINARY,
    202: inline_serializer('CalepinageAsBuiltEnCours', {
        'etat': drf_serializers.CharField()}),
    409: REPONSE_REFUS_ETAT})
@action(detail=True, methods=['get'], url_path=r'document-asbuilt\.pdf',
        url_name='document-asbuilt-pdf',
        permission_classes=[PeutVoirCalepinage])
def document_asbuilt_pdf(self, request, pk=None):
    """CALX318 — le document as-built : prévu, posé, écarts, photos de site.

    P102-18 — la mise en page dure : même préparation en tâche de fond que le
    rapport d'étude (ACAL2174), à redemander jusqu'à l'issue.

    * **200** — le PDF, nommé d'après le calepinage ;
    * **202** — EN COURS : ``{"etat": "en_cours"}`` ;
    * **409** — la préparation a échoué, motif en français.

    Aucune donnée manquante ne refuse ce document : un pan sans relevé imprime sa mention
    (``asbuilt.MENTION_SANS_SAISIE``), une conception absente laisse la
    planche « en regard » vide, et l'absence de photo est DITE — jamais un
    document manquant pour autant.
    """
    from ..services.asbuilt import conception_du_chantier
    from ..services.documents import preparation_rapport
    from ..services.planche import nom_de_fichier
    from .sorties import MIME_PDF, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    octets = None
    # La REMISE (``remise_document``) attend les octets : rendu sur place.
    if not getattr(request, 'rendu_immediat', False):
        etat = preparation_rapport.etat_de_la_preparation(
            calepinage, user=request.user, langue=None, langue_demandee='fr',
            document=preparation_rapport.ASBUILT)
        if etat is not None:
            if etat['etat'] == preparation_rapport.EN_COURS:
                return Response(etat, status=status.HTTP_202_ACCEPTED)
            if etat['etat'] == preparation_rapport.ECHEC:
                return Response({etat['champ']: etat['motif']},
                                status=status.HTTP_409_CONFLICT)
            octets = etat['octets']
    octets = octets or preparation_rapport.octets_du_document(
        calepinage, preparation_rapport.ASBUILT)
    return reponse_de_fichier(
        octets, mime=MIME_PDF,
        nom_fichier=nom_de_fichier(
            calepinage, 'document-asbuilt.pdf',
            document=conception_du_chantier(calepinage)[0]))


CalepinageViewSet.document_asbuilt_pdf = document_asbuilt_pdf


# ── CALX315 — la présentation compacte interne, deux pages, sans montant ───
@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                          409: REPONSE_REFUS_ETAT})
@action(detail=True, methods=['get'], url_path=r'presentation-compacte\.pdf',
        url_name='presentation-compacte-pdf',
        permission_classes=[PeutVoirCalepinage])
def presentation_compacte_pdf(self, request, pk=None):
    """CALX315 — la présentation compacte : deux pages, INTERNE, sans aucun
    montant — ne vaut jamais offre de prix (règle #4, ``/proposal`` seul
    chemin de devis client).

    * **200** — le PDF (2 pages), nommé d'après le calepinage ;
    * **400** — une donnée refusée (clé de coût) : le motif français et le
      champ NOMMÉ. Un calepinage non simulé ne refuse PAS : la page 2 nomme
      ce qui manque.
    """
    from ..services.documents.presentation_compacte import (
        rendre_presentation_compacte,
    )
    from ..services.planche import nom_de_fichier
    from ..services.rapport import RapportRefuse
    from .sorties import MIME_PDF, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    try:
        octets = rendre_presentation_compacte(calepinage,
                                              company=calepinage.company)
    except RapportRefuse as refus:
        return Response({refus.champ or 'resultat': str(refus)},
                        status=status.HTTP_409_CONFLICT)
    return reponse_de_fichier(
        octets, mime=MIME_PDF,
        nom_fichier=nom_de_fichier(calepinage, 'presentation-compacte.pdf'))


CalepinageViewSet.presentation_compacte_pdf = presentation_compacte_pdf


# ── ACAL697 — la fiche « pertes en 5 postes », une page, sans production ───
@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                          409: REPONSE_REFUS_ETAT})
@action(detail=True, methods=['get'], url_path=r'pertes-en-postes\.pdf',
        url_name='pertes-en-postes-pdf',
        permission_classes=[PeutVoirCalepinage])
def pertes_en_postes_pdf(self, request, pk=None):
    """ACAL697 — les pertes en cinq postes, une page « Étude technique », SANS
    kWh de production ni montant (D-ACAL-38 d) ; remise par
    ``remettre-document`` (code ``pertes_en_postes``).

    * **200** — le PDF ;
    * **409** — une donnée refusée (clé de coût) : motif et champ NOMMÉ.
    """
    from ..services.documents.pertes_en_postes import rendre_pertes_en_postes
    from ..services.planche import nom_de_fichier
    from ..services.rapport import RapportRefuse
    from .sorties import MIME_PDF, reponse_de_fichier

    calepinage = self.get_object()  # borné société par get_queryset
    try:
        octets = rendre_pertes_en_postes(calepinage,
                                         company=calepinage.company)
    except RapportRefuse as refus:
        return Response({refus.champ or 'resultat': str(refus)},
                        status=status.HTTP_409_CONFLICT)
    return reponse_de_fichier(
        octets, mime=MIME_PDF,
        nom_fichier=nom_de_fichier(calepinage, 'pertes-en-postes.pdf'))


CalepinageViewSet.pertes_en_postes_pdf = pertes_en_postes_pdf


# ── CALX319 — le dossier de fin de chantier ─────────────────────────────────
#: La réponse 201 telle que l'action la compose ci-dessous — jamais un
#: « type: object » vide (check_openapi_shapes, R1).
DOSSIER_FIN_CHANTIER_SCHEMA = inline_serializer(
    'CalepinageDossierFinChantier', {
        'document': drf_serializers.IntegerField(allow_null=True),
        'nom': drf_serializers.CharField(),
        'pieces': inline_serializer('CalepinageDossierFinChantierPiece', {
            'code': drf_serializers.CharField(),
            'libelle': drf_serializers.CharField(),
            'pages': drf_serializers.IntegerField(),
        }, many=True),
        'pages_attendues': drf_serializers.IntegerField(),
        # Les pièces absentes, la recette et les garanties : DITES, jamais
        # tues (``pack_technique.MENTION_RECETTE_GARANTIES`` toujours là).
        'signalements': drf_serializers.ListField(
            child=drf_serializers.CharField()),
    })


@extend_schema(request=None,
               responses={201: DOSSIER_FIN_CHANTIER_SCHEMA})
@action(detail=True, methods=['post'], url_path='dossier-fin-chantier',
        url_name='dossier-fin-chantier',
        permission_classes=[PeutGererCalepinage])
def dossier_fin_chantier(self, request, pk=None):
    """CALX319 — produit le dossier de fin de chantier et le RANGE en GED.

    Plan de pose, document as-built, plan de câblage, nomenclature, manuel
    du propriétaire — LA MÊME mécanique que ``pack-technique`` (CAL181,
    ``views/sorties.py``). La recette IEC 62446-1 et les garanties restent
    PRODUITES PAR LE CHANTIER : ``signalements`` le NOMME toujours, ce
    dossier ne les fabrique jamais.

    En ÉCRITURE (POST) et gardée par ``calepinage_gerer``, comme
    ``pack-technique`` : l'appel CRÉE des documents GED.

    * **201** — le document, ses pièces (code, libellé, pages) et
      ``signalements`` ;
    * **400** — aucune pièce à fusionner, ou aucune société : le motif
      français et la pièce NOMMÉE.
    """
    from ..services.pack_technique import (
        PackRefuse, construire_dossier_fin_chantier,
    )

    calepinage = self.get_object()  # borné société par get_queryset
    porte_execution(calepinage, 'dossier_fin_chantier')  # ACAL116
    try:
        resultat = construire_dossier_fin_chantier(
            calepinage, company=calepinage.company, created_by=request.user)
    except PackRefuse as refus:
        return Response({refus.piece or 'pieces': str(refus)},
                        status=status.HTTP_400_BAD_REQUEST)
    document = resultat['document']
    return Response({
        'document': getattr(document, 'pk', None),
        'nom': getattr(document, 'nom', ''),
        'pieces': [{'code': code, 'libelle': libelle, 'pages': pages}
                   for code, libelle, pages in resultat['pieces']],
        'pages_attendues': resultat['pages_attendues'],
        # Les pièces ABSENTES sont dites, jamais tues — de même la recette
        # et les garanties, produites par le chantier (MENTION_RECETTE_
        # GARANTIES, toujours présente ici).
        'signalements': resultat['signalements'],
    }, status=status.HTTP_201_CREATED)


CalepinageViewSet.dossier_fin_chantier = dossier_fin_chantier


# ACAL222 — la REMISE explicite (``POST remettre-document``) : rattachée au
# viewset par l'import de son module, ici en fin de fichier (donc avant
# ``router.register``, via ``views/rattachements.py``).

# Rattache l'action de remise du document (import pour effet de bord, exécuté
# AVANT `router.register` comme avant).
importlib.import_module(f'{__package__}.remise_document')
