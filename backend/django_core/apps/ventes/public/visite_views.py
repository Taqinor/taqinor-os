"""CADV131 (fondateur 12/12/2026, « visite d'abord, signature après ») — le
client demande sa visite technique gratuite depuis sa proposition.

``POST /api/django/ventes/proposal/<token>/visite/`` (contrat
``contract_samples/proposal_visite.json``). Jumeau de
``signature_views.proposal_decliner`` : mêmes refus, dans le même ordre. Le
suffixe ``_views.py`` est voulu : la vue est AllowAny et doit rester vue par
le scanner des endpoints publics (cliquet de throttle YRBAC9). Rien n'est
envoyé au client ; aucun statut n'est écrit (règle #4).
"""
import logging

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import (
    authentication_classes, api_view, permission_classes, throttle_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .. import openapi_shapes as SH
from .noyau import (
    PublicLinkRateThrottle, _noindex, _not_found, _refus_apercu_interne,
    _refus_brouillon, _resolve_proposal_link,
)

logger = logging.getLogger(__name__)


@extend_schema(request=SH.VisiteRequest,
               responses={200: SH.VisiteResponse, 400: SH.VisiteRefusChamp,
                          403: SH.DetailResponse, 409: SH.AcceptRefus})
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([PublicLinkRateThrottle])
def proposal_demande_visite(request, token):
    """Le client choisit un à trois créneaux souhaités (``{jour, moment}``)
    et un mot facultatif. Consigné et notifié par
    ``domain.demande_visite`` ; une demande IDENTIQUE est idempotente une
    heure par lien (``already_sent``), une demande aux créneaux différents
    remplace la précédente, au plus ``DEMANDES_MAX_HEURE`` par heure et
    ``DEMANDES_MAX_JOUR`` par jour et par lien (au-delà : réponse
    ``already_sent``, rien d'écrit) ; un cache en panne ne donne jamais un 500."""
    link = _resolve_proposal_link(token, refuser_brouillon=False)
    if link is None:
        return _not_found()
    if link.via_interne:
        return _refus_apercu_interne()
    refus = _refus_brouillon(link)
    if refus is not None:
        return refus
    # Même garde que l'acceptation et le déclin (QJR132/QJR418) : sur un lien
    # qui exige le code de lecture, pas sans lui ; no-op sans ``otp_lecture``.
    from ..services import preuve_lecture_valide
    if not preuve_lecture_valide(request, link):
        return _noindex(Response(
            {'detail': 'otp_required'}, status=status.HTTP_403_FORBIDDEN))
    from ..domain.demande_visite import (
        MESSAGE_RECUE, DemandeInvalide, enregistrer_demande_visite, lire_demande,
    )
    corps = request.data if hasattr(request.data, 'get') else {}
    try:
        creneaux, texte = lire_demande(
            link.devis.company, corps.get('creneaux'), corps.get('texte'))
    except DemandeInvalide as exc:
        corps_400 = {'detail': exc.detail, 'champ': exc.champ}
        if exc.jour_refuse:
            corps_400['jour_refuse'] = exc.jour_refuse
        return _noindex(Response(corps_400, status=status.HTTP_400_BAD_REQUEST))
    if link.devis.statut == 'accepte':
        return _noindex(Response(
            {'detail': 'Ce devis est déjà accepté.', 'code': 'statut'},
            status=status.HTTP_409_CONFLICT))
    deja = False
    try:
        import hashlib
        import json

        from django.core.cache import cache
        # A2/A3 — la clé porte LA demande : la même, renvoyée dans l'heure,
        # n'écrit rien ; d'autres créneaux passent (les derniers gagnent).
        empreinte = hashlib.sha256(json.dumps(
            [creneaux, texte], sort_keys=True).encode()).hexdigest()[:16]
        deja = not cache.add(f'cadv-visite:{link.pk}:{empreinte}', True, 3600)
        # F1 (revue r4) — au plus N demandes ÉCRITES par lien (heure, jour) :
        # au-delà, même réponse amicale que ``already_sent``, rien d'écrit.
        deja = deja or _plafond_atteint(cache, link.pk)
    except Exception:  # noqa: BLE001 — un cache indisponible ne bloque rien (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', 'proposal_demande_visite',
                       exc_info=True)
        deja = False
    if not deja:
        enregistrer_demande_visite(link.devis, creneaux=creneaux, texte=texte)
    return _noindex(Response({'detail': MESSAGE_RECUE, 'already_sent': deja}))


def _plafond_atteint(cache, link_pk):
    """Compte une demande écrite de plus sur ce lien ; ``True`` si elle
    dépasse ``DEMANDES_MAX_HEURE`` (heure) ou ``DEMANDES_MAX_JOUR`` (jour).
    Une demande refusée à l'heure n'entame pas le compte du jour."""
    from ..domain.demande_visite import DEMANDES_MAX_HEURE, DEMANDES_MAX_JOUR
    for cle, duree, plafond in (
            (f'cadv-visite-n-h:{link_pk}', 3600, DEMANDES_MAX_HEURE),
            (f'cadv-visite-n-j:{link_pk}', 86400, DEMANDES_MAX_JOUR)):
        cache.add(cle, 0, duree)
        if cache.incr(cle) > plafond:
            return True
    return False
