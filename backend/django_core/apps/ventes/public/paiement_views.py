"""Paiement public : acompte de succès, virement déclaré, page et webhook de paiement (SPL252, déplacé de
``public_views.py``).

RIB de la société, bloc d'acompte renvoyé à la signature, déclaration de
virement (note chatter, aucun statut changé), page publique « Payer en ligne »
et webhook du prestataire (jeton ``PaymentLink``). Le suffixe ``_views.py`` est
obligatoire : ``pay_page``, ``pay_webhook`` et ``proposal_virement_declare``
sont AllowAny et doivent rester vus par les scanners (cliquet de throttle
YRBAC9). Déplacement pur : corps octet-identiques (seule la profondeur des
imports relatifs locaux change), prouvé par ``tests/golden/split_pv_paiement.json``.
"""
from rest_framework import status
from rest_framework.decorators import (
    authentication_classes, api_view, permission_classes, throttle_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from ..models import PaymentLink
from .noyau import (
    PublicLinkRateThrottle, _noindex, _not_found, _refus_apercu_interne,
    _resolve_proposal_link,
)
from .payload_conditions import _acompte_publique
import logging

logger = logging.getLogger(__name__)


def _company_rib(company=None):
    """QX33be / AFAC59 (C-AFAC-051) — coordonnées de virement (RIB) de la
    SOCIÉTÉ émettrice : ``parametres.selectors.company_identity(company)``,
    la même source que le PDF facture et le portail (le
    réglage global de RIB n'était défini nulle part). Vide → aucune
    instruction de virement affichée (dégradation propre)."""
    if company is None:
        return ''
    from apps.parametres.selectors import company_identity
    return (company_identity(company).get('rib') or '').strip()


def _deposit_success_payload(devis, token):
    """QX33be — payload d'acompte pour l'écran/email de succès post-signature.

    Montant = 1ʳᵉ tranche de l'échéancier (acompte) calculée sur le TTC REMISÉ
    (chaîne canonique QX1). RIB si configuré. ADEV53 (C-ADEV-023) : aucune
    clé ``card_payment_url`` — la route ``pay-card`` n'existe pas, la page ne
    doit jamais lier une route inexistante (contrat ``proposal_accept.json``).
    Best-effort : jamais d'exception (renvoie un payload minimal)."""
    from decimal import Decimal
    payload = {
        'acompte_ttc': None,
        'pourcentage': None,
        'rib': _company_rib(getattr(devis, 'company', None)),
        'message': '',
        'declare_url': f'/api/django/public/proposal/{token}/virement/',
    }
    try:
        from ..deposit import deposit_protection_message
        # PREVIEW-V3 — MÊME helper que la page AVANT signature
        # (`_acompte_publique`) : les deux côtés du parcours ne peuvent plus
        # diverger d'un centime ni d'un pourcent.
        tr = _acompte_publique(devis)
        if tr is not None:
            acompte = Decimal(tr['ttc'])
            payload['acompte_ttc'] = tr['ttc']
            payload['pourcentage'] = tr['pourcentage']
            payload['message'] = deposit_protection_message(
                acompte, reference=devis.reference)
            if devis.mode_installation == 'agricole':
                # ADVS38 (D-AGQ-12=a) — le texte imprimé au PDF (AGQ30), un seul.
                from ..quote_engine.i18n_labels import libelle
                payload['message'] += ' ' + libelle('agr_acompte_apres_fda')
    except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', '_deposit_success_payload', exc_info=True)
    return payload


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([PublicLinkRateThrottle])
def proposal_virement_declare(request, token):
    """QX33be — le client déclare « j'ai effectué le virement ».

    Notifie le vendeur (Notification + chatter) et pose un horodatage sur le
    devis via une note chatter — NE change JAMAIS le statut du devis ni ne crée
    de Paiement (l'encaissement réel reste manuel/vérifié, règle #4). Idempotent
    par lien (cache.add). Best-effort : jamais d'exception 500."""
    link = _resolve_proposal_link(token)
    if link is None:
        return _not_found()
    # R4 — déclarer un virement au nom du client poserait une note chatter et
    # enverrait le vendeur vérifier un versement qui n'existe pas.
    if link.via_interne:
        return _refus_apercu_interne()
    # ADEV53 (C-ADEV-022) — même garde que la LECTURE de la proposition : un
    # lien à OTP de lecture non déverrouillé ne déclare rien (403
    # ``otp_required``, le contrat que la page sait déjà traiter).
    from ..services import preuve_lecture_valide
    if not preuve_lecture_valide(request, link):
        return _noindex(Response(
            {'detail': 'otp_required'}, status=status.HTTP_403_FORBIDDEN))
    devis = link.devis
    from .signature_views import refus_visite_avant_signature  # CADV132
    if (refus := refus_visite_avant_signature(devis)) is not None:
        return refus
    # APUB34 — un acompte n'est dû qu'une fois le devis accepté (avant la clé d'idempotence).
    if devis.statut != 'accepte':
        return _noindex(Response({'detail': "Le virement d'acompte se déclare après "
                                  "l'acceptation du devis."}, status=status.HTTP_409_CONFLICT))
    # Idempotence : une déclaration par lien et par heure.
    try:
        from django.core.cache import cache
        if not cache.add(f'qx33-virement:{link.pk}', True, 3600):
            return _noindex(Response({
                'detail': 'Votre déclaration a bien été prise en compte.',
                'already': True,
            }))
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', 'proposal_virement_declare', exc_info=True)
    # Chatter + notification vendeur (best-effort).
    try:
        from .. import activity
        activity.log_devis_note(
            devis, None,
            'Le client déclare avoir effectué le virement de l\'acompte.')
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', 'proposal_virement_declare', exc_info=True)
    try:
        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType
        vendeur = getattr(devis, 'created_by', None)
        if vendeur is not None:
            notify(
                vendeur, EventType.CLIENT_CONTACT_REQUEST,
                title=f'Virement déclaré — devis {devis.reference}',
                body='Le client indique avoir effectué le virement de '
                     'l\'acompte. À vérifier sur le compte bancaire.',
                link=f'/ventes/devis?devis={devis.id}',
                company=devis.company)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', 'proposal_virement_declare', exc_info=True)
    return _noindex(Response({
        'detail': 'Merci ! Votre déclaration a été transmise à votre '
                  'conseiller.',
    }))


# ── FG53 — Page publique « Payer en ligne » + webhook ────────────────────────
# Authentifiée par le jeton PaymentLink (long, imprévisible, expirant) ; bornée
# à une seule facture d'une seule société par construction. Aucun login. Aucune
# donnée interne (prix d'achat/marge) n'est jamais exposée.

def _resolve_payment_link(token, *, require_valid=True):
    link = (
        PaymentLink.objects
        .select_related('facture', 'facture__client', 'company')
        .filter(token=token)
        .first()
    )
    if link is None:
        return None
    if require_valid and not link.is_valid:
        return None
    return link


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([PublicLinkRateThrottle])
def pay_page(request, token):
    """FG53 — données minimales de la page publique de paiement.

    Lecture seule, authentifiée par le jeton. Renvoie la référence facture, le
    montant à payer et le statut du lien — jamais de prix d'achat ni de marge.
    Un lien payé renvoie statut='paye' (page de confirmation côté front).

    AUD136 — `montant` était le chiffre FIGÉ à la création du lien : après un
    règlement partiel, la page réclamait au client une somme qu'il ne devait
    plus. Elle affiche désormais `link.montant_a_payer` — le reste dû à
    l'instant T, exactement la valeur à laquelle le webhook borne déjà
    l'encaissement (`record_payment_from_link`). `montant_initial` reste
    exposé comme trace."""
    link = _resolve_payment_link(token, require_valid=False)
    if link is None:
        return _not_found()
    from ..utils.pdf import virement_de_la_facture
    facture = link.facture
    # AFAC23 (C-AFAC-018) — une facture ANNULÉE ne réclame jamais rien, même
    # par un lien resté ouvert : la page répond « annulé », montant 0.00. Un
    # lien fermé (annulé ou payé) ne réclame rien non plus.
    statut = link.statut
    if facture.statut == 'annulee':
        statut = PaymentLink.Statut.ANNULE
    if statut in (PaymentLink.Statut.ANNULE, PaymentLink.Statut.PAYE):
        montant = '0.00'
    else:
        montant = str(link.montant_a_payer)
    expire = not link.is_valid and link.statut != PaymentLink.Statut.PAYE
    # APUB33 — un lien fermé (annulé ou expiré) ne livre ni client, ni montant, ni RIB.
    ferme = expire or statut == PaymentLink.Statut.ANNULE
    return _noindex(Response({
        'reference': facture.reference,
        'client_name': str(facture.client) if facture.client_id and not ferme else '',
        'montant': montant,
        'montant_initial': '0.00' if ferme else str(link.montant),
        'devise': 'MAD',
        'statut': statut,
        'paye': link.statut == PaymentLink.Statut.PAYE,
        'expire': expire,
        # AFAC21 — clé du contrat ``paiement_public.json`` ; ASOC43 — le RIB
        # FIGÉ de la facture (celui du PDF), null si aucun n'est paramétré.
        'rib': None if ferme else (virement_de_la_facture(facture)['rib'] or None),
    }))


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([PublicLinkRateThrottle])
def pay_webhook(request, token):
    """FG53 — webhook : enregistre un Paiement quand le fournisseur confirme.

    Idempotent (un double appel ne crée pas deux paiements). Le fournisseur du
    lien valide d'abord la notification (verify_webhook) ; le défaut NoOp confirme
    en mode manuel. Aucune passerelle live n'est câblée — c'est le scaffold."""
    link = _resolve_payment_link(token, require_valid=False)
    if link is None:
        return _not_found()
    from ..services import record_payment_from_link
    paiement, err = record_payment_from_link(link=link, payload=request.data)
    if err is not None:
        return _noindex(Response(
            {'detail': err}, status=status.HTTP_400_BAD_REQUEST))
    return _noindex(Response({
        'detail': 'Paiement enregistré. Merci !',
        'reference': link.facture.reference,
        'montant': str(paiement.montant),
        'statut': PaymentLink.Statut.PAYE,
    }))
