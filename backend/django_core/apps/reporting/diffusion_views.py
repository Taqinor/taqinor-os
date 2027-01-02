"""NTDATA39 — diffusion WhatsApp d'un LIEN vers un rapport (GATED).

Pourquoi un lien et pas la pièce jointe : WhatsApp n'est pas un canal de
transport de fichiers d'entreprise, et un .xlsx qui circule dans des
téléphones ne se révoque pas.

Décision du fondateur (02/01/2027) : « Require login ». Le lien ouvre un écran
de l'ERP (``/reporting/rapport-recu/<id>``) : sans session, la page de
connexion, puis le rapport. Il ne porte aucun jeton ; un message transféré ne
montre rien. Les anciens liens à jeton n'ont plus de route : 404.

GATED fondateur : sans le canal WhatsApp BSP réellement armé
(``WHATSAPP_BSP_ENABLED=1`` + les trois credentials Meta —
``notifications.services.whatsapp_bsp_actif``), l'envoi programmé est un
NO-OP TOTAL : aucun message, aucun appel réseau, aucune ligne de log de
message. Armé, un message part vers le numéro de chaque compte interne actif.
"""
import logging

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound

from authentication.permissions import HasPermissionOrLegacy
from core.throttling import ip_de_requete

logger = logging.getLogger(__name__)

#: Écran de l'ERP que le message ouvre (``features/reporting/module.config.jsx``).
CHEMIN_ECRAN = '/reporting/rapport-recu/{id}'
#: Une seule phrase, que le rapport n'existe pas, soit coupé ou pas pour lui.
MOTIF_INDISPONIBLE = "Ce rapport n'est pas disponible pour votre compte."


def peut_lire_rapport(user, report):
    """Qui ouvre un rapport envoyé : qui l'a créé, un administrateur, ou l'un
    de ses destinataires ACTUELS (un destinataire retiré ne l'ouvre plus)."""
    from .scheduled_reports import partager_destinataires, partager_numeros

    if report.company_id is None or report.company_id != user.company_id:
        return False
    if report.owner_id == user.pk or user.is_admin_role:
        return True
    lots = (partager_numeros(report.company, report.whatsapp_list())[1]
            + partager_destinataires(report.company, report.recipient_list())[1])
    return any(compte.pk == user.pk for _adresse, comptes in lots for compte in comptes)


def _tracer_acces(report, ip):
    """Écrit la trace d'accès (best-effort : jamais bloquer un lecteur légitime)."""
    from .models import AccesRapportPartage
    try:
        AccesRapportPartage.objects.create(
            company=report.company, saved_report=report, ip=ip or None)
    except Exception:  # noqa: BLE001 — une trace en échec ne casse pas l'accès (D-ENF22-BLE001)
        logger.warning("AUD803 : trace d'accès non écrite (rapport %s)",
                       report.pk, exc_info=True)


def lien_rapport(report, base_url=''):
    """Adresse de l'écran du rapport, à ouvrir une fois connecté."""
    from django.conf import settings

    from apps.ventes.services import public_url
    chemin = CHEMIN_ECRAN.format(id=report.pk)
    if base_url and not getattr(settings, 'PUBLIC_BASE_URL', ''):
        return f"{base_url.rstrip('/')}{chemin}"
    return public_url(chemin)  # AMSG69 — base publique d'abord (beat inclus)


def corps_message(report, lien):
    """Message WhatsApp : un lien, jamais de chiffre d'affaires en clair."""
    return (f'Bonjour, votre rapport « {report.name} » est disponible ici, '
            f"après connexion à l'ERP : {lien}")


def envoyer_lien(report, numero, base_url=''):
    """Envoie à ``numero`` le lien du rapport. Vrai si le fournisseur a pris le
    message. L'appelant a vérifié que le canal est armé et que les comptes de ce
    numéro ont droit au rapport."""
    from apps.notifications.services import send_whatsapp_campaign_message

    corps = corps_message(report, lien_rapport(report, base_url=base_url))
    resultat = send_whatsapp_campaign_message(
        report.company, recipient=numero, body=corps)
    return (resultat or {}).get('provider') == 'bsp'


@extend_schema(responses={200: OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('reporting_export')])  # D23
def rapport_recu(request, pk):
    """Le fichier d'un rapport envoyé, pour un compte CONNECTÉ qui peut le lire
    (:func:`peut_lire_rapport`), borné par SES droits du moment.

    Un rapport inconnu, d'une autre société, coupé (AUD803) ou pas pour ce
    compte rend le MÊME 404. Chaque lecture réussie laisse une trace."""
    from .envois_periodes import periode_du_dernier_lien
    from .models import SavedReport
    from .scheduled_reports import MIME_XLSX, DestinataireRefuse, RapportVide, rendre_rapport

    report = SavedReport.objects.filter(
        pk=pk, company_id=request.user.company_id).first()
    if report is None or not report.partage_actif or not peut_lire_rapport(
            request.user, report):
        raise NotFound(MOTIF_INDISPONIBLE)
    report.periode_envoi = periode_du_dernier_lien(report)
    try:
        # NTDATA37 — le RENDU dit son nom de fichier et son type (PDF ou XLSX).
        contenu, titre, nom_fichier, type_mime = rendre_rapport(
            report, [request.user])
    except DestinataireRefuse as exc:
        raise NotFound(MOTIF_INDISPONIBLE) from exc
    except RapportVide as exc:
        raise NotFound('Aucune donnée sur la période de ce rapport.') from exc
    if contenu is None:
        raise NotFound('Rapport indisponible.')
    _tracer_acces(report, ip_de_requete(request))
    reponse = HttpResponse(contenu, content_type=type_mime or MIME_XLSX)
    reponse['Content-Disposition'] = (
        'attachment; filename="%s"'
        % (nom_fichier or f'{report.target_kind}.xlsx'))
    reponse['X-Rapport'] = titre or report.target_kind
    return reponse
