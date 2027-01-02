"""PT-24 (D-PP-24) — « Votre dossier », sans compte : ``dossier/<token>/``
(contrat ``contract_samples/dossier_client.json``). Un jeton inconnu, fermé ou
expiré rend le même 404 ; une facture d'un autre client aussi."""
import logging

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.conflit_etat import ConflitEtat

from . import activite, avis_virement, demande_dossier, lien_dossier, reponse_devis
from .public_views import ThemePortailPublicThrottle
from .views_avis_virement import VirementEffectueReponse, VirementEffectueRequete

logger = logging.getLogger(__name__)


class DossierThrottle(ThemePortailPublicThrottle):
    scope = 'portail_dossier'
    rate = '60/minute'


class DossierGesteThrottle(ThemePortailPublicThrottle):
    """Une écriture, ou un PDF à fabriquer : plafond propre et bas."""
    scope = 'portail_dossier_geste'
    rate = '10/minute'


class DossierDocumentThrottle(DossierGesteThrottle):
    scope = 'portail_dossier_document'
    rate = '20/minute'


class DossierDemandeLienThrottle(DossierGesteThrottle):
    scope = 'portail_dossier_demande_lien'


def _indisponible():
    return Response({'detail': 'Document indisponible pour le moment.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE)


def _fichier(octets, nom, mime, disposition):
    from apps.ged.reponses import reponse_fichier
    # FIC-1 — un nom arabe garde son nom et son extension ; aucun saut de ligne dans l'en-tête.
    return reponse_fichier(octets, mime, disposition, ' '.join(nom.split()), sandbox=False)


def _pdf(rendre):
    """Le PDF rendu, 404 s'il n'existe pas, 503 si le rendu échoue."""
    try:
        rendu = rendre()
    except Exception:  # noqa: BLE001 — dit au client, détail au journal (D-ENF22-BLE001)
        logger.warning('PT-24 : document du dossier indisponible', exc_info=True)
        return _indisponible()
    if rendu is None:
        raise NotFound('Introuvable.')
    return _fichier(*rendu, 'application/pdf', 'inline')


#: Les neuf clés du contrat ``dossier_client.json``.
_DOSSIER = inline_serializer('DossierClientPublic', {
    'societe': serializers.JSONField(),  # {nom, telephone, adresse}
    'client_nom': serializers.CharField(allow_blank=True),
    'expire_le': serializers.DateTimeField(),
    **{cle: serializers.ListField(child=serializers.JSONField()) for cle in (
        'a_faire', 'chantiers', 'devis', 'factures', 'documents', 'garanties')}})
_DEMANDE_LIEN = inline_serializer('DossierNouveauLien', {'detail': serializers.CharField()})


class _ReponseDuLien(APIView):
    """Toute réponse à un jeton, refus compris : ni cache, ni moteur de recherche, ni adresse transmise."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [DossierThrottle]  # les gestes plus coûteux resserrent le leur

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response['X-Robots-Tag'] = 'noindex, nofollow'
        response['Referrer-Policy'] = 'no-referrer'
        response['Cache-Control'] = 'no-store'
        return response


class _PageDuLien(_ReponseDuLien):
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.lien = lien_dossier.resoudre(kwargs.get('token'))
        if self.lien is None:
            raise NotFound('Lien invalide ou expiré.')

    def _note(self, reponse, nom):
        """ACT-1 — un document remis au client paraît dans son activité ; un échec, non."""
        if reponse.status_code == status.HTTP_200_OK:
            activite.noter_document(self.lien, nom)
        return reponse

    def _facture(self, facture_id):
        from apps.ventes.selectors import facture_du_client_portail
        facture = facture_du_client_portail(self.lien.company, self.lien.client_id, facture_id)
        if facture is None:
            raise NotFound('Introuvable.')
        return facture


class DossierPublicView(_PageDuLien):
    @extend_schema(responses=_DOSSIER)
    def get(self, request, token):
        reponse = Response(lien_dossier.dossier(self.lien))
        lien_dossier.noter_ouverture(self.lien)  # PT-45
        return reponse


class DossierNouveauLienView(_ReponseDuLien):
    """MAQ-1 — ``POST dossier/<token>/nouveau-lien/`` : aucun champ lu, et toujours la même
    réponse, jeton connu ou non (D-CHL5-16 : rien ne dit qu'un dossier existe)."""
    throttle_classes = [DossierDemandeLienThrottle]

    @extend_schema(request=None, responses=_DEMANDE_LIEN)
    def post(self, request, token):
        demande_dossier.demander(token)
        return Response({'detail': 'Si ce lien est reconnu, la personne qui suit votre dossier est prévenue.'})


class DossierFacturePdfView(_PageDuLien):
    throttle_classes = [DossierGesteThrottle]

    @extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    def get(self, request, token, facture_id):
        from apps.ventes.selectors_portail import pdf_facture_portail
        facture = self._facture(facture_id)
        if facture.statut == 'annulee':
            raise NotFound('Introuvable.')
        return self._note(_pdf(lambda: pdf_facture_portail(facture)), f'Facture {facture.reference}')


class DossierDocumentView(_PageDuLien):
    """PT-30 — les trois types que nomme ``documents``, et le devis que sa ligne dit lisible (``pdf``)."""
    throttle_classes = [DossierDocumentThrottle]

    @extend_schema(responses={(200, 'application/octet-stream'): OpenApiTypes.BINARY})
    def get(self, request, token, type_document, document_id):
        from apps.ventes import selectors_portail as ventes
        company, client_id = self.lien.company, self.lien.client_id
        if type_document == 'devis-signe':
            signes = {d['id']: d for d in ventes.devis_signes_du_client(company, client_id)}
            if document_id in signes:
                return self._note(_pdf(lambda: ventes.pdf_devis_signe(document_id, company)),
                                  f"Devis signé {signes[document_id]['reference']}")
        elif type_document == 'devis':
            # D-PP-24 (W) — envoyé à CE client, jamais un brouillon ; les protections de son lien
            # (code de lecture, PDF retiré) sont jugées par Ventes. Lire ne change aucun statut.
            lisibles = {d['id']: d for d in ventes.devis_du_dossier_client(company, client_id) if d.get('pdf')}
            if document_id in lisibles:
                return self._note(_pdf(lambda: ventes.pdf_devis_du_client(company, client_id, document_id)),
                                  f"Devis {lisibles[document_id]['reference']}")
        elif type_document == 'recu':
            return self._note(_pdf(lambda: ventes.pdf_recu_du_client(company, client_id, document_id)),
                              'Reçu de paiement')
        elif type_document == 'partage':
            return self._partage(company, client_id, document_id)
        raise NotFound('Introuvable.')

    def _partage(self, company, client_id, document_id):
        from apps.ged.selectors import document_partage_client_portail

        from .views_client import contenu_diffusable
        doc = document_partage_client_portail(company, client_id, document_id)
        if doc is None:
            raise NotFound('Introuvable.')
        version, octets, mime, erreur = contenu_diffusable(doc, company)
        if version is None:
            raise NotFound('Introuvable.')
        if erreur:
            return _indisponible()
        # Un fichier déposé n'est jamais rendu dans la page : il se télécharge.
        return self._note(_fichier(octets, version.filename or doc.nom or 'document', mime, 'attachment'),
                          doc.nom or 'Document partagé')


class DossierVirementView(_PageDuLien):
    """PT-25 depuis le lien : l'avis du client, jamais un paiement."""
    throttle_classes = [DossierGesteThrottle]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(request=VirementEffectueRequete, responses={201: VirementEffectueReponse})
    def post(self, request, token, facture_id):
        from apps.ventes.selectors import facture_est_payable_portail
        facture = self._facture(facture_id)
        if not facture_est_payable_portail(facture):
            raise ConflitEtat({'detail': "Cette facture n'est plus à régler."})
        corps = VirementEffectueRequete(data=request.data)
        corps.is_valid(raise_exception=True)
        try:
            avis = avis_virement.annoncer(
                facture, corps.validated_data['date'], corps.validated_data['montant'],
                corps.validated_data.get('recu'), corps.validated_data['corrige'])
        except avis_virement.AvisRefuse as refus:
            if refus.champ:
                raise ValidationError({refus.champ: str(refus)})
            raise ConflitEtat({'detail': str(refus)})
        avis_virement.prevenir(avis, self.lien.company, self.lien.client_id)
        return Response({'virement_annonce': avis_virement.servi(avis)},
                        status=status.HTTP_201_CREATED)


class DossierReponseDevisView(_PageDuLien):
    """PT-33 — « Demander une modification » ou « Refuser », avec ses mots."""
    throttle_classes = [DossierGesteThrottle]

    @extend_schema(request=reponse_devis.ReponseDevisRequete, responses={201: reponse_devis.REPONSE_DEVIS})
    def post(self, request, token, devis_id):
        return Response({'reponse': reponse_devis.repondre(
            self.lien.company, self.lien.client_id, devis_id, request.data)}, status=status.HTTP_201_CREATED)
