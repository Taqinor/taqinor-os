"""PT-24 (D-PP-24) — « Votre dossier », sans compte : ``dossier/<token>/``
(contrat ``contract_samples/dossier_client.json``). Un jeton inconnu, fermé ou
expiré rend le même 404 ; une facture d'un autre client aussi."""
import logging

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.conflit_etat import ConflitEtat

from . import activite, avis_virement, demande_dossier, lien_dossier, services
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
    reponse = HttpResponse(octets, content_type=mime)
    nom = nom.replace('"', '').replace('\r', '').replace('\n', '')
    reponse['Content-Disposition'] = f'{disposition}; filename="{nom}"'
    reponse['X-Content-Type-Options'] = 'nosniff'
    return reponse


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
_REPONSE_DEVIS = inline_serializer('DossierReponseDevis', {
    'reponse': serializers.JSONField(allow_null=True)})
_DEMANDE_LIEN = inline_serializer('DossierNouveauLien', {'detail': serializers.CharField()})


class _ReponseDuLien(APIView):
    """Toute réponse à un jeton, refus compris : ni cache, ni moteur de recherche, ni adresse transmise."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response['X-Robots-Tag'] = 'noindex, nofollow'
        response['Referrer-Policy'] = 'no-referrer'
        response['Cache-Control'] = 'no-store'
        return response


class _PageDuLien(_ReponseDuLien):
    throttle_classes = [DossierThrottle]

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
    """PT-30 — les trois types que nomme ``documents``, rien d'autre."""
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
                corps.validated_data.get('recu'))
        except avis_virement.AvisRefuse as refus:
            if refus.champ:
                raise ValidationError({refus.champ: str(refus)})
            raise ConflitEtat({'detail': str(refus)})
        if not getattr(avis, 'rejoue', False):  # RES-3 — un renvoi ne prévient pas deux fois
            services.notifier_demande_client(
                self.lien.company, self.lien.client_id, 'virement annoncé',
                f'Facture {facture.reference} : à vérifier en banque. Elle reste due.',
                lien=f'/ventes/factures?facture={facture.pk}')
        return Response({'virement_annonce': avis_virement.servi(avis)},
                        status=status.HTTP_201_CREATED)


class ReponseDevisRequete(serializers.Serializer):
    type = serializers.ChoiceField(choices=('modifier', 'refuser'))
    # Seulement pour un refus : les motifs de la page de la proposition.
    motif = serializers.CharField(required=False, allow_blank=True, default='')
    texte = serializers.CharField(required=False, allow_blank=True, default='', max_length=2000)


class DossierReponseDevisView(_PageDuLien):
    """PT-33 — « Demander une modification » ou « Refuser », avec ses mots. La
    réponse est notée et le responsable prévenu ; aucun statut ne change."""
    throttle_classes = [DossierGesteThrottle]

    @extend_schema(request=ReponseDevisRequete, responses={201: _REPONSE_DEVIS})
    def post(self, request, token, devis_id):
        from apps.ventes.selectors import devis_du_client_portail_obj
        from apps.ventes.selectors_portail import devis_du_dossier_client
        from apps.ventes.services import reponse_devis_deja_recue, repondre_devis_client

        def ligne():
            return next((d for d in devis_du_dossier_client(self.lien.company, self.lien.client_id)
                         if d['id'] == devis_id), None)
        avant = ligne()
        if avant is None:
            raise NotFound('Introuvable.')
        corps = ReponseDevisRequete(data=request.data)
        corps.is_valid(raise_exception=True)
        demande = corps.validated_data
        if not avant['repondable']:
            raise ConflitEtat({'detail': "Ce devis n'attend plus de réponse."})
        devis = devis_du_client_portail_obj(self.lien.company, self.lien.client_id, devis_id)
        mots = {'type_reponse': demande['type'], 'motif': demande['motif'],
                'texte': demande['texte'].strip()}
        if avant['reponse'] and avant['reponse']['type'] == demande['type']:
            if reponse_devis_deja_recue(devis, **mots):  # RES-4 — le même envoi, réponse perdue
                return Response({'reponse': avant['reponse']}, status=status.HTTP_201_CREATED)
            raise ConflitEtat({'detail': 'Votre réponse nous est déjà parvenue.'})
        erreur = repondre_devis_client(devis, **mots)
        if erreur:
            raise ValidationError(erreur)
        return Response({'reponse': ligne()['reponse']}, status=status.HTTP_201_CREATED)
