"""Lien public d'un acte du dossier contractuel — sans compte.

Le client ouvre le lien reçu par WhatsApp (``views_contrats.ActeWhatsappView``)
sur la page publique ``/acte/<jeton>`` : il y lit son acte et, si l'acte est
émis et signable à distance, le signe (fondateur, 04/12/2026 ; contrat :
contract_samples/acte_public.json). Le jeton est signé par ce serveur pour UN
acte, UNE version et une langue (``contrats/liens.py``) ; tout refus qui tient
au lien répond le même 404, sans rien révéler : jeton altéré ou expiré, acte
rouvert, refait dans une autre version ou annulé, chantier annulé.

Les deux GET sont des lectures pures : rien n'est écrit
(``pdf_de_l_acte(deposer=False)``). Seul ``signer/`` écrit, par la même
fonction que la signature sur place (``services._poser_signature``).
"""
import hashlib
import logging
import re
import unicodedata

from django.db import transaction
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from apps.ventes.public.noyau import (
    LINK_EXPIRED_MESSAGE, PublicLinkRateThrottle,
)

from .contrats import liens, selectors, services
from .contrats import types as T
from .serializers_contrats import (
    CorpsSignerPublicSerializer, ErreurActeSerializer,
    EtatActePublicSerializer, RefusActeSerializer,
)
from .views_contrats import _agent, _corps_invalide, _ip, _refus

logger = logging.getLogger(__name__)


def _acte_du_jeton(token):
    """``(acte, langue)`` que nomme le jeton, ou ``(None, None)`` quand le
    lien ne montre plus rien. ``liens.jeton_sans_montant`` dit ensuite si le
    lien ouvre la version sans montant (D-CHL5-18)."""
    lu = liens.lire_jeton(token)
    if lu is None:
        return None, None
    acte_id, langue, version = lu
    acte = selectors.acte_du_lien_public(acte_id, version)
    return (acte, langue) if acte is not None else (None, None)


def _lien_mort():
    """Le 404 neutre, identique pour chaque cause."""
    return Response({'detail': LINK_EXPIRED_MESSAGE},
                    status=status.HTTP_404_NOT_FOUND)


class JetonActePublicThrottle(SimpleRateThrottle):
    """ACTR43 — débit PAR JETON, quelle que soit l'adresse (jumeau de
    ``ged.PublicSignatureTokenThrottle``). Le jeton n'entre que haché au cache."""
    scope = 'public_acte_jeton'
    rate = '60/minute'

    def get_rate(self):
        return self.rate

    def get_cache_key(self, request, view):
        jeton = (view.kwargs or {}).get('token', '')
        return self.cache_format % {
            'scope': self.scope,
            'ident': hashlib.sha256(jeton.encode()).hexdigest()}


class _VueDuLienPublic(APIView):
    """Socle des routes du lien : sans compte, débit limité par IP et par
    jeton, puis par jeton seul, réponses jamais indexées ni mises en cache
    partagé."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicLinkRateThrottle, JetonActePublicThrottle]

    def finalize_response(self, request, response, *args, **kwargs):
        # Réponse publique (200 comme 404) : jamais indexée, jamais gardée en
        # cache partagé, type de contenu jamais deviné.
        response = super().finalize_response(request, response, *args, **kwargs)
        response['X-Robots-Tag'] = 'noindex, nofollow, noarchive'
        response['Cache-Control'] = 'private, no-store'
        response['X-Content-Type-Options'] = 'nosniff'
        return response


class ActePublicPdfView(_VueDuLienPublic):
    """Le PDF en vigueur d'un acte émis ou signé, derrière son jeton."""

    @extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                              503: ErreurActeSerializer})
    def get(self, request, token):
        acte, langue = _acte_du_jeton(token)
        if acte is None:
            return _lien_mort()
        try:
            pdf = services.pdf_de_l_acte(
                acte, langue, deposer=False,
                sans_montant=liens.jeton_sans_montant(token))
        except Exception:  # noqa: BLE001 — la cause va au journal, pas au client
            logger.exception('contrats : PDF public impossible (acte %s, %s)',
                             acte.pk, langue)
            return Response({'detail': "Le document n'a pas pu être préparé : "
                                       'réessayez dans un instant.'},
                            status=status.HTTP_503_SERVICE_UNAVAILABLE)
        nom = (acte.reference or f'acte-{acte.pk}') + (
            '-ar' if langue == 'ar' else '')
        reponse = HttpResponse(pdf, content_type='application/pdf')
        reponse['Content-Disposition'] = f'inline; filename="{nom}.pdf"'
        return reponse


class ActePublicEtatView(_VueDuLienPublic):
    """Ce que la page publique affiche autour du PDF : le titre, la
    référence, les parties, et si le client peut signer."""

    @extend_schema(responses={200: EtatActePublicSerializer})
    def get(self, request, token):
        acte, langue = _acte_du_jeton(token)
        if acte is None:
            return _lien_mort()
        return Response(selectors.etat_public(
            acte, langue, sans_montant=liens.jeton_sans_montant(token)))


class ActePublicSignerView(_VueDuLienPublic):
    """Le client signe son acte depuis le lien : nom tapé, signature tracée,
    case « j'ai lu » cochée. Rend l'état après signature."""

    @extend_schema(request=CorpsSignerPublicSerializer,
                   responses={200: EtatActePublicSerializer,
                              400: ErreurActeSerializer,
                              409: RefusActeSerializer})
    def post(self, request, token):
        acte, langue = _acte_du_jeton(token)
        if acte is None:
            return _lien_mort()
        corps = CorpsSignerPublicSerializer(data=request.data)
        if not corps.is_valid():
            return _corps_invalide(corps)
        valide = corps.validated_data
        sans_montant = liens.jeton_sans_montant(token)
        if not valide['consentement']:
            return _refus(T.CODE_CONTENU_INVALIDE,
                          "Cochez la case « J'ai lu ce document » pour signer.")
        try:
            acte, _avertissements = services.signer_a_distance(
                acte, signature_client=valide['signature_client'],
                signataire_nom=valide['signataire_nom'], langue=langue,
                empreinte_lue=valide['empreinte'],
                lien_prepare_le=liens.lien_prepare_le(token),
                ip=_ip(request), agent=_agent(request),
                sans_montant=sans_montant)
        except services.LienPublicMort:
            return _lien_mort()
        except services.ErreurActe as exc:
            return _refus(exc.code, exc.detail, exc.statut_http)
        _tracer_au_chantier(acte)
        return Response(selectors.etat_public(acte, langue,
                                              sans_montant=sans_montant))


def _mots(nom):
    """Les mots d'un nom, sans casse, accents ni variantes d'écriture arabe."""
    nu = ''.join(c for c in unicodedata.normalize('NFKD', nom.casefold())
                 if not unicodedata.combining(c))
    nu = nu.translate({ord('ـ'): None, ord('ة'): 'ه', ord('ى'): 'ي'})
    return {m for m in re.findall(r'[^\W\d_]+', nu) if len(m) > 1}


def _autre_nom(acte):
    """ACTR41 (D-ACTR-8) — la phrase si le nom tapé n'a aucun mot entier du nom
    du client figé dans l'acte, sinon ''. Société : signée par son gérant."""
    client = (acte.contenu or {}).get('client') or {}
    nom = client.get('nom_complet') or ''
    if (client.get('type') == 'entreprise' or not _mots(nom)
            or _mots(nom) & _mots(acte.signataire_nom)):
        return ''
    return (f"Signé sous le nom {acte.signataire_nom} : le client de l'acte "
            f'est {nom}, vérifiez')


def _tracer_au_chantier(acte):
    """Une ligne à l'historique du chantier : quel acte, signé par qui (et une
    seconde si ce n'est pas le nom du client). Sans auteur : pas de compte."""
    from apps.installations import activity
    try:
        with transaction.atomic():
            activity.log_note(
                acte.chantier, None,
                f'{acte.reference or T.TITRES[acte.type]} '
                f'({T.TITRES[acte.type]}, version {acte.version}) signé à '
                f'distance par {acte.signataire_nom}, depuis le lien envoyé '
                f'par WhatsApp.')
            if averti := _autre_nom(acte):
                activity.log_note(acte.chantier, None, averti)
    except Exception:  # noqa: BLE001 — la signature est déjà enregistrée
        # Le client ne reçoit pas une erreur pour un document bien signé.
        logger.warning("contrats : ligne d'historique non posée (acte %s)",
                       acte.pk, exc_info=True)
