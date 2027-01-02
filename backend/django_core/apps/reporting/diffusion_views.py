"""NTDATA39 — diffusion WhatsApp d'un LIEN tokenisé vers un rapport (GATED).

Pourquoi un lien et pas la pièce jointe : WhatsApp n'est pas un canal de
transport de fichiers d'entreprise, et un .xlsx qui circule dans des
téléphones ne se révoque pas. On envoie donc un LIEN SIGNÉ et EXPIRANT vers un
rendu du rapport — même modèle de confiance que le flux ICS tokenisé (FG6) et
que les liens de partage GED/proposal : jeton signé côté serveur, aucune
session, jeton invalide → 404 générique (jamais d'indice sur l'existence du
rapport).

GATED fondateur : sans le canal WhatsApp BSP réellement armé
(``WHATSAPP_BSP_ENABLED=1`` + les trois credentials Meta —
``notifications.services.whatsapp_bsp_actif``), l'envoi programmé est un
NO-OP TOTAL : aucun message, aucun appel réseau, aucune ligne de log de
message. Armé, un message part vers le numéro de chaque compte interne actif.

Le lien est PERSONNEL : le jeton nomme le rapport ET les comptes du numéro. À
l'ouverture, ces comptes sont relus et le rendu est borné par LEURS droits du
moment ; un jeton sans compte (ancien lien, droits du propriétaire) ne sert plus.
"""
from django.contrib.auth import get_user_model
from django.core import signing
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle

from core.throttling import ip_de_requete

import logging

logger = logging.getLogger(__name__)

_SALT = 'reporting.rapport_partage'

#: Durée de vie d'un lien de rapport (7 jours) — un lien qui traîne s'éteint.
DUREE_LIEN_SECONDES = 7 * 24 * 3600

#: Chemin public du rendu tokenisé (monté par ``reporting/urls.py``).
CHEMIN_PARTAGE = '/api/django/reporting/rapports-partages/{token}/'


def make_report_token(report, comptes=()):
    """Jeton signé, expirant : UN rapport, pour CES comptes."""
    return signing.dumps(
        {'rapport': report.pk, 'comptes': [c.pk for c in comptes]}, salt=_SALT)


def resolve_report_token(token, max_age=DUREE_LIEN_SECONDES, ip=None):
    """Rapport désigné par le jeton, ou ``None``.

    ``None`` couvre : jeton absent, signature invalide, jeton expiré, rapport
    supprimé — et, depuis AUD803, rapport dont le PARTAGE A ÉTÉ RÉVOQUÉ.

    AUD803 — la révocabilité est la justification ÉCRITE du dispositif
    (« un .xlsx qui circule ne se révoque pas », en-tête de ce module), or le
    LIEN ne se révoquait pas davantage : cette fonction ne faisait qu'un
    ``filter(pk=…).first()``, sans aucun état révocable ; seule l'expiration à
    7 jours bornait l'exposition (catalogue + stocks + funnel leads, servis en
    ``AllowAny``). Chaque résolution RÉUSSIE écrit désormais une ligne
    ``AccesRapportPartage`` (IP + horodatage) — sans elle, personne ne peut
    savoir qu'un lien fuité est consulté, ni décider de le révoquer.

    ``report.lecteurs_du_lien`` : les comptes du jeton encore actifs dans la
    société du rapport ; sans aucun, le lien ne sert plus.
    """
    if not token:
        return None
    try:
        vise = signing.loads(token, salt=_SALT, max_age=max_age)
    except signing.BadSignature:
        return None
    if not isinstance(vise, dict):  # lien d'avant les liens personnels
        return None
    from .models import SavedReport
    report = SavedReport.objects.filter(pk=vise['rapport']).first()
    if report is None or not report.partage_actif:
        return None
    report.lecteurs_du_lien = list(get_user_model().objects.filter(
        pk__in=vise['comptes'], company_id=report.company_id, is_active=True))
    if not report.lecteurs_du_lien:
        return None
    _tracer_acces(report, ip)
    return report


def _tracer_acces(report, ip):
    """Écrit la trace d'accès (best-effort : jamais bloquer un lien légitime)."""
    from .models import AccesRapportPartage
    try:
        AccesRapportPartage.objects.create(
            company=report.company, saved_report=report, ip=ip or None)
    except Exception:  # noqa: BLE001 — une trace en échec ne casse pas l'accès (D-ENF22-BLE001)
        logger.warning("tracer acces : échec ignoré, comportement dégradé", exc_info=True)
        import logging
        logging.getLogger(__name__).warning(
            'AUD803 : trace d\'accès non écrite (rapport %s)', report.pk,
            exc_info=True)


def lien_rapport(report, comptes=(), base_url=''):
    """Lien profond tokenisé vers le rendu du rapport."""
    from django.conf import settings

    from apps.ventes.services import public_url
    chemin = CHEMIN_PARTAGE.format(token=make_report_token(report, comptes))
    if base_url and not getattr(settings, 'PUBLIC_BASE_URL', ''):
        return f"{base_url.rstrip('/')}{chemin}"
    return public_url(chemin)  # AMSG69 — base publique d'abord (beat inclus)


def corps_message(report, lien):
    """Message WhatsApp : un lien, jamais de chiffre d'affaires en clair."""
    return (f'Bonjour, votre rapport « {report.name} » est disponible ici '
            f'(lien valable 7 jours) : {lien}')


def envoyer_lien(report, numero, comptes, base_url=''):
    """Envoie à ``numero`` le lien PERSONNEL de ses comptes. Vrai si le
    fournisseur a pris le message. L'appelant a vérifié que le canal est armé
    et que ces comptes ont droit au rapport."""
    from apps.notifications.services import send_whatsapp_campaign_message

    corps = corps_message(report, lien_rapport(report, comptes, base_url=base_url))
    resultat = send_whatsapp_campaign_message(
        report.company, recipient=numero, body=corps)
    return (resultat or {}).get('provider') == 'bsp'


class RapportPartageThrottle(SimpleRateThrottle):
    """Débit par IP + jeton — décourage le balayage de jetons sans jamais
    gêner un destinataire légitime (même patron que les autres liens publics)."""

    scope = 'rapport_partage'
    rate = '20/minute'

    def get_rate(self):
        return self.rate

    def get_cache_key(self, request, view):
        token = (view.kwargs or {}).get('token', '') if view else ''
        return self.cache_format % {
            'scope': self.scope,
            'ident': f'{self.get_ident(request)}:{token}',
        }


@extend_schema(responses={200: OpenApiTypes.BINARY})
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([RapportPartageThrottle])
def rapport_partage_public(request, token):
    """Rendu PUBLIC d'un rapport, résolu depuis le SEUL jeton signé.

    Le jeton porte le rapport, ses lecteurs et son expiration ; le rendu suit
    les droits de ces lecteurs, relus ici, jamais ceux du seul propriétaire.
    Un jeton invalide/expiré — ou dont le partage a été RÉVOQUÉ (AUD803) —
    renvoie le MÊME 404 générique : jamais d'indice sur l'existence du rapport
    ni sur le motif du refus. Chaque résolution réussie laisse une trace
    (IP + horodatage)."""
    # APUB42 — la lecture UNIQUE du dépôt (dernier saut de confiance, QJR416).
    report = resolve_report_token(token, ip=ip_de_requete(request) or None)
    if report is None:
        return Response({'detail': 'Lien invalide ou expiré.'},
                        status=status.HTTP_404_NOT_FOUND)
    # NTDATA37 — la cible peut être un tableau de bord (PDF) ou une requête
    # sauvegardée (XLSX) : c'est le RENDU qui dit son nom de fichier et son
    # type MIME. Servir un PDF sous un nom .xlsx ne s'ouvrirait nulle part.
    from .scheduled_reports import (
        MIME_XLSX, DestinataireRefuse, RapportVide, rendre_rapport,
    )
    from .envois_periodes import peut_exporter_fichier, periode_du_dernier_lien
    report.periode_envoi = periode_du_dernier_lien(report)
    lecteurs = report.lecteurs_du_lien
    try:
        if not all(peut_exporter_fichier(c) for c in lecteurs):  # D23
            raise DestinataireRefuse
        contenu, titre, nom_fichier, type_mime = rendre_rapport(report, lecteurs)
    except DestinataireRefuse:
        return Response({'detail': 'Lien invalide ou expiré.'},
                        status=status.HTTP_404_NOT_FOUND)
    except RapportVide:
        return Response({'detail': 'Aucune donnée sur la période de ce rapport.'},
                        status=status.HTTP_404_NOT_FOUND)
    if contenu is None:
        return Response({'detail': 'Rapport indisponible.'},
                        status=status.HTTP_404_NOT_FOUND)
    reponse = HttpResponse(contenu, content_type=type_mime or MIME_XLSX)
    reponse['Content-Disposition'] = (
        'attachment; filename="%s"'
        % (nom_fichier or f'{report.target_kind}.xlsx'))
    reponse['X-Rapport'] = titre or report.target_kind
    return reponse
