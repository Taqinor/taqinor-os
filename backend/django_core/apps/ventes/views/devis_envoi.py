"""SPL138 — l'envoi du devis (lien client, courriel, WhatsApp, PDF partagé,
lecture client, supérieur), déplacement pur depuis ``views/devis.py`` :
corps octet-identiques, routes inchangées.

Les imports function-locaux des corps restent dans les corps (les
``mock.patch`` ``apps.ventes.services.*`` / ``apps.ventes.utils.pdf.*``
n'interceptent qu'ainsi).
"""
from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from . import openapi_docs as D
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from ..exemple_devis import est_reference_exemple
from ..models import Devis
from ..serializers_apercu import adresse_client_lisible
from ..domain.envoi import exiger_contact_permis
from ..domain.modifiabilite import ENVOYER
from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsAnyRole, IsResponsableOrAdmin
from ..utils.client_links import chemin_proposition, url_proposition
from ..utils.corps import valider_corps
import logging

logger = logging.getLogger(__name__)


def _gamme_envoi_payload(devis):
    """GAMME — bloc « envoi à la carte » pour la modale d'envoi de l'ERP.

    ``None`` quand le devis n'appartient pas à une paire de gammes : la modale
    d'envoi reste alors strictement celle d'aujourd'hui. Sinon : le libellé de
    CHAQUE gamme, laquelle est recommandée et le mode d'envoi courant (défaut
    « les_deux » — décision fondateur)."""
    from ..services import gamme_envoi, gamme_info, gamme_soeur
    soeur = gamme_soeur(devis)
    if soeur is None:
        return None
    ici, la_soeur = gamme_info(devis), gamme_info(soeur)
    recommandee = (la_soeur.get('nom') if la_soeur.get('recommandee')
                   else ici.get('nom'))
    return {
        'envoi': gamme_envoi(devis),
        'nom': ici.get('nom') or '',
        'soeur_nom': la_soeur.get('nom') or '',
        'soeur_reference': soeur.reference,
        'recommandee': recommandee or '',
    }


def _corps_lien_invalide(corps):
    """ENF11 (api-fuzz « accepted schema-violating ») — types STRICTS du
    corps de ``share-link``, vérifiés AVANT tout effet : ``envoi: {}`` ou
    ``otp_lecture: "false"`` étaient lus par leur vérité (« false » valait
    vrai), ``niveau: null`` ignoré. Rend le message d'un 400, ou ``None``.
    ``sections`` garde sa garde dédiée (whitelist + booléens)."""
    if not isinstance(corps, dict):
        return 'Corps JSON objet attendu.'
    for cle in ('envoi', 'otp_lecture'):
        if cle in corps and not isinstance(corps[cle], bool):
            return f'{cle} : booléen attendu.'
    if 'niveau' in corps and corps['niveau'] not in ('standard', 'confiance'):
        return "niveau invalide (attendu : 'standard' ou 'confiance')."
    if corps.get('gamme_envoi') is not None and not isinstance(corps['gamme_envoi'], str):
        return 'gamme_envoi : texte attendu.'
    # api-fuzz (24/10/2026) — un mode hors vocabulaire était ignoré en
    # silence (200) alors que le schéma le refuse : 400 nommé.
    if corps.get('gamme_envoi'):
        from ..domain.gammes import GAMME_ENVOIS
        if corps['gamme_envoi'].strip() not in GAMME_ENVOIS:
            return ('gamme_envoi invalide (attendu : %s).'
                    % ' ou '.join(repr(m) for m in GAMME_ENVOIS))
    return None


def _appliquer_gamme_envoi(devis, mode):
    """GAMME — applique le mode d'envoi demandé (no-op hors paire de gammes)."""
    from ..services import regler_envoi_gamme
    return regler_envoi_gamme(devis, mode)


class _RemiseEnvoiRefusee(APIException):
    """QJR539 — 400 ``{detail}`` : garde de remise T17 d'un envoi."""
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = 'remise_non_approuvee'


class _VersionRemplaceeConflit(APIException):
    """ADEV7 / VNT24 — 409 ``{detail, code, successeur}`` : geste d'envoi sur
    une version remplacée par une révision (ou archivée)."""
    status_code = status.HTTP_409_CONFLICT
    default_code = 'version_remplacee'

    def __init__(self, corps):
        super().__init__(corps)
        # VNT24 — corps rendu TEL QUEL : sans cela DRF convertit chaque
        # valeur en chaîne (``successeur.id`` sortirait « 414 »).
        self.detail = corps


def _exiger_version_en_jeu(devis, geste):
    """ADEV7 — lève ``_VersionRemplaceeConflit`` AVANT tout effet de bord
    quand ``geste`` (ENVOYER, RELANCER…) vise une version hors jeu."""
    from ..domain.modifiabilite import (
        corps_version_remplacee, geste_cycle_permis)
    permis, message = geste_cycle_permis(devis, geste)
    if not permis:  # AMSG38 — le motif du prédicat (refusé / expiré compris)
        raise _VersionRemplaceeConflit(corps_version_remplacee(devis, message))


def _exiger_remise_envoi(devis, user, *, enregistrer=True):
    """QJR539 — garde de remise T17 d'un VRAI envoi (lien client, courriel,
    aperçu/commit WhatsApp), appelée AVANT tout effet de bord ; lève
    ``_RemiseEnvoiRefusee`` (400 ``{detail}``). Ne juge que les devis encore
    envoyables (brouillon, envoyé). ``enregistrer=False`` : un aperçu n'écrit
    pas l'approbation implicite d'un admin."""
    from ..services import RemiseNonApprouvee, exiger_approbation_remise
    if devis.statut not in ('brouillon', 'envoye'):
        return
    try:
        exiger_approbation_remise(devis, user, enregistrer=enregistrer)
    except RemiseNonApprouvee as erreur:
        raise _RemiseEnvoiRefusee(erreur.message)


#: ADVS12 — message d'une panne de rendu ou de stockage (le motif technique
#: reste dans l'``EmailLog``, jamais montré au commercial).
PDF_INDISPONIBLE = ("Le PDF du devis n'a pas pu être produit : l'e-mail n'est "
                    "pas parti. Réessayez dans un instant.")


class _EnvoiAvorte(Exception):
    """ADVS12 / ADVS13 — rendu ou envoi en échec : traverse le bloc atomique
    (tout est annulé) en portant la réponse et le motif à consigner."""

    def __init__(self, http, detail, erreur, piece_jointe='', code=''):
        super().__init__(erreur)
        self.http, self.detail, self.erreur = http, detail, erreur
        self.piece_jointe, self.code = piece_jointe, code


def _refus_rendu(exc):
    """ADVS12 — le refus d'un rendu de pièce jointe : ``ValueError`` = refus
    NOMMÉ du moteur (409, le motif est montré) ; toute autre panne de rendu ou
    de stockage = 502."""
    if isinstance(exc, ValueError):
        return _EnvoiAvorte(status.HTTP_409_CONFLICT, str(exc), str(exc), code='pdf_refuse')
    return _EnvoiAvorte(status.HTTP_502_BAD_GATEWAY, PDF_INDISPONIBLE,
                        f'{type(exc).__name__}: {exc}', code='pdf_indisponible')


def _envoi_atomique(devis, user, dest, sujet, corps, pdf_mode, token):
    """ADVS13 (C-ADVS-010) — ``mark_devis_sent`` (seul chemin brouillon → envoyé,
    règle #4 ; idempotent, ne régresse rien), PUIS le rendu, PUIS ``_send``, sous
    UNE transaction : les receveurs synchrones de ``devis_sent`` ont posé
    ``date_validite`` quand le moteur la lit, le PDF joint imprime donc la date
    de la fiche ; QJR668 / ADVS29 — les CGV du jour, gelées par ``mark_devis_sent``,
    y figurent ; toute panne annule tout (brouillon, aucune validité, aucun plan de
    relance, aucun gel). Rendu à la volée (persist=False). Rend le nom de la pièce."""
    from ..email_service import _send
    from ..quote_engine import generate_premium_devis_pdf
    from ..services import mark_devis_sent
    from ..utils.pdf import download_pdf

    nom = f'Devis_{devis.reference}.pdf'
    with transaction.atomic():
        mark_devis_sent(devis=devis, user=user)
        try:
            opts = _options_piece_jointe(devis, pdf_mode, token)
            attachment = download_pdf(generate_premium_devis_pdf(devis.id, opts, persist=False))
        except Exception as exc:  # noqa: BLE001 — traduit en refus nommé (D-ENF22-BLE001)
            logger.warning("devis_envoi._envoi_atomique : pièce jointe non rendue", exc_info=True)
            raise _refus_rendu(exc) from exc
        ok, err = _send(dest, sujet, corps, attachment, nom, company=devis.company)
        if not ok:
            raise _EnvoiAvorte(status.HTTP_502_BAD_GATEWAY, f'Échec envoi email : {err}', err, nom)
    return nom


def _message_relance(devis, langue, url):
    """AMSG37 — « Relancer ce devis » : gabarit ``relance_devis`` de la société
    (langue du lead, Darija vide ⇒ FR), rendu comme ``build_single_devis_whatsapp``."""
    from apps.parametres.models import MessageTemplate
    from ..utils.whatsapp import _nom_complet, marque_societe, render_message_template
    personne = devis.client if devis.client_id else getattr(devis, 'lead', None)
    return render_message_template(MessageTemplate.get_corps(devis.company, 'relance_devis', langue), {
        'civilite': '', 'nom': _nom_complet(getattr(personne, 'prenom', ''), getattr(personne, 'nom', '')),
        'reference': devis.reference, 'lien': url, 'marque': marque_societe(devis.company)})


def _options_piece_jointe(devis, pdf_mode, token):
    """AMOT117 — options de la pièce jointe : celles du dernier rendu persisté
    (``pdf_render_meta['options']``, même lecture que ``cle_pdf_a_jour``) ;
    ``pdf_mode`` explicite prime ; sans rendu mémorisé : « full »."""
    from ..domain.pdf_signe import options_du_dernier_rendu
    from ..quote_engine import clean_pdf_options
    memo = options_du_dernier_rendu(devis)
    return clean_pdf_options(dict(memo, share_token=token, **({'pdf_mode': pdf_mode} if pdf_mode else {})))


def _pdf_partage_fichier(devis):
    """ADVS14 — le PDF que la feuille de partage native va envoyer : rendu avec le
    lien « signer » et son QR (idiome ADEV68 d'``envoyer_email``, ``persist=False``),
    jamais le fichier d'un brouillon sans jeton. Le lien créé est celui que
    ``ShareLink.for_devis`` réutilise ; aucun statut ne bouge (le POST marque envoyé)."""
    from django.http import HttpResponse

    from ..models import ShareLink
    from ..quote_engine import generate_premium_devis_pdf
    from ..utils.filenames import document_filename
    from ..utils.pdf import download_pdf
    from ..domain.envoi import exiger_contact_permis

    exiger_contact_permis(devis)  # ACVI102 — aucun lien ni PDF pour un opposé
    opts = _options_piece_jointe(devis, '', ShareLink.for_devis(devis).token)
    try:
        octets = download_pdf(generate_premium_devis_pdf(devis.id, opts, persist=False))
    except Exception as exc:  # noqa: BLE001 — traduit en refus nommé (D-ENF22-BLE001)
        logger.warning("devis_envoi._pdf_partage_fichier : PDF non rendu", exc_info=True)
        refus = _refus_rendu(exc)
        return Response({'detail': refus.detail, 'code': refus.code}, status=refus.http)
    reponse = HttpResponse(octets, content_type='application/pdf')
    nom = document_filename('Devis', devis.reference,
                            client=devis.client if devis.client_id else None,
                            company=devis.company)
    reponse['Content-Disposition'] = f'inline; filename="{nom}"'
    return reponse


class DevisEnvoiActionsMixin:
    """SPL138 — actions d'envoi de ``DevisViewSet`` (mixin, aucune base)."""

    @extend_schema(request=D.ShareLinkRequest, responses=D.ShareLinkResponse,
                   extensions=D.CORPS_SHARE_LINK)
    @action(detail=True, methods=['post'], url_path='share-link',
            permission_classes=[IsResponsableOrAdmin])
    def share_link(self, request, pk=None):
        """B2 — frappe (ou réutilise) un lien public de proposition pour ce
        devis. Permet au site de (re)générer le lien de proposition d'un devis
        existant lors de la livraison. Le devis est déjà borné à la société de
        l'utilisateur par ``get_queryset`` (autre société → 404).

        L-NIV (24/08/2026) — ``niveau`` (« standard » | « confiance ») et
        ``otp_lecture`` (bool) sont optionnels dans le corps : le commercial
        RÉVOQUE ou change le niveau d'un lien EXISTANT sans jamais régénérer
        le jeton (le lien déjà envoyé au client continue de fonctionner).
        Absents du corps → valeurs du lien inchangées (déjà posées, ou les
        défauts du modèle sur un lien fraîchement créé).

        L-SECT (24/08/2026) — ``sections`` (dict {clé: bool}) dit CE QUE le
        client reçoit sur sa page devis, choisi dans le dialogue « Envoyer au
        client ». Mêmes garanties : optionnel, révocable, jeton inchangé.

        QJ-FUNNEL (fondateur 09/09/2026 — « le lead reste en Contacté, il ne
        passe jamais à Devis envoyé ») — ``envoi: true`` (optionnel) dit que
        CE POST est un ENVOI au client (copier le lien pour l'envoyer,
        WhatsApp par devis) et non un aperçu interne ni un simple réglage
        niveau/OTP/sections : le devis passe alors brouillon → « envoyé » via
        ``mark_devis_sent`` — LE chemin unique U4/QJ14, déjà celui de l'email
        et de la barre WhatsApp multi-devis — dont l'événement ``devis_sent``
        avance le funnel du lead vers QUOTE_SENT et démarre la cadence
        après-devis. Idempotent (un devis déjà envoyé/accepté ne bouge pas) ;
        absent/false → comportement d'avant, byte-identique."""
        from ..models import ShareLink
        devis = self.get_object()
        invalide = _corps_lien_invalide(request.data)
        if invalide:
            return Response({'detail': invalide},
                            status=status.HTTP_400_BAD_REQUEST)
        # ADEV20 (C-ADEV-021) — un code de lecture exigé d'un client qu'aucun
        # canal ne peut joindre rendrait le lien illisible pour toujours : 409
        # qui nomme ``otp_lecture``, AVANT tout effet (gamme, mint, statut).
        # ENF11 (nocturne 41958593088) : le corps est conforme, c'est l'ÉTAT
        # de la fiche client (sans e-mail) qui s'oppose — 409, plus 400.
        if 'otp_lecture' in request.data \
                and bool(request.data.get('otp_lecture')):
            from ..domain.cycle_vie import canal_otp_disponible
            if not canal_otp_disponible(getattr(devis, 'client', None)):
                return Response(
                    {'otp_lecture': [
                        "Ce client n'a ni e-mail ni canal actif : aucun code "
                        "de lecture ne pourrait lui parvenir. Renseignez son "
                        "e-mail ou désactivez le code d'accès."]},
                    status=status.HTTP_409_CONFLICT)
        # QJR539 — garde T17 AVANT tout effet d'un ENVOI (gamme, mint, statut).
        if request.data.get('envoi'):
            # ADEV7 — une version remplacée ne s'envoie plus (409).
            _exiger_version_en_jeu(devis, ENVOYER)
            _exiger_remise_envoi(devis, request.user)
            exiger_contact_permis(devis)  # ACVI112 — opposé : 409 avant mode et lien
        # GAMME — le mode d'envoi (« seule » / « les_deux ») accompagne le lien
        # quand le vendeur le précise ; absent du corps → mode déjà posé.
        # ADVS52 — mode, bascule et lien sous UNE transaction (un 409 n'écrit rien).
        with transaction.atomic():
            _appliquer_gamme_envoi(devis, request.data.get('gamme_envoi'))
            # QJ-FUNNEL — AVANT le mint : si l'envoi est refusé, l'erreur nommée
            # part au commercial et aucun lien ne sort de ce POST.
            if request.data.get('envoi'):
                from ..services import mark_devis_sent
                mark_devis_sent(devis=devis, user=request.user)
            link = ShareLink.for_devis(devis)
        # L-NIV — ne touche jamais au jeton : simple mise à jour de champs sur
        # le lien déjà résolu (créé ou réutilisé) ci-dessus.
        champs_modifies = []
        niveau = request.data.get('niveau')
        if niveau is not None:
            if niveau not in dict(ShareLink.NIVEAU_CHOICES):
                return Response(
                    {'detail': "niveau invalide (attendu : 'standard' ou "
                               "'confiance')."},
                    status=status.HTTP_400_BAD_REQUEST)
            if link.niveau != niveau:
                link.niveau = niveau
                champs_modifies.append('niveau')
        if 'otp_lecture' in request.data:
            otp_lecture = bool(request.data.get('otp_lecture'))
            if link.otp_lecture != otp_lecture:
                link.otp_lecture = otp_lecture
                champs_modifies.append('otp_lecture')
        # L-SECT (24/08/2026) — sections servies au client, choisies dans le
        # dialogue « Envoyer au client ». Whitelist STRICTE de clés + valeurs
        # BOOLÉENNES seulement : rien d'autre n'entre en base. Absent du corps
        # → sections du lien inchangées (comportement d'aujourd'hui).
        if 'sections' in request.data:
            brut = request.data.get('sections')
            if not isinstance(brut, dict):
                return Response(
                    {'detail': 'sections invalide (objet attendu).'},
                    status=status.HTTP_400_BAD_REQUEST)
            inconnues = sorted(set(brut) - set(ShareLink.SECTIONS_CLES))
            if inconnues:
                return Response(
                    {'detail': 'sections invalide — clés inconnues : '
                               + ', '.join(inconnues) + '.'},
                    status=status.HTTP_400_BAD_REQUEST)
            non_bool = sorted(k for k, v in brut.items() if not isinstance(v, bool))
            if non_bool:
                return Response(
                    {'detail': 'sections invalide — valeurs booléennes '
                               'attendues : ' + ', '.join(non_bool) + '.'},
                    status=status.HTTP_400_BAD_REQUEST)
            if (link.sections or {}) != brut:
                link.sections = brut
                champs_modifies.append('sections')
        if champs_modifies:
            link.save(update_fields=champs_modifies)
        # L-INTPREV (fondateur 25/08/2026) — second lien « aperçu interne » :
        # même page, même construction de chemin (``chemin_proposition``),
        # jeton différent. ``jeton_interne_effectif`` génère paresseusement
        # celui d'un très étroit lien préexistant qui aurait échappé au
        # backfill de la migration 0103 (garde défensive — le cas normal
        # porte déjà un jeton interne, posé par le default du champ ou par ce
        # backfill).
        token_interne = link.jeton_interne_effectif()
        return Response(
            {'token': link.token, 'path': chemin_proposition(devis, link.token),
             'token_interne': token_interne,
             'path_interne': chemin_proposition(devis, token_interne),
             'gamme': _gamme_envoi_payload(devis),
             'niveau': link.niveau, 'otp_lecture': link.otp_lecture,
             'sections': link.sections or {}},
            status=status.HTTP_200_OK)

    @extend_schema(request=D.EnvoyerEmailRequest,
                   responses={200: D.EnvoyerEmailResponse,
                              409: D.EnvoyerEmailSansDestinataire,
                              502: D.EnvoyerEmailEchec})
    @action(detail=True, methods=['post'], url_path='envoyer-email',
            permission_classes=[IsResponsableOrAdmin])
    def envoyer_email(self, request, pk=None):
        """QJ14 — Envoie la proposition (PDF premium + lien tokenisé) au client
        par email, consigne l'envoi dans EmailLog et marque le devis « envoyé »
        via mark_devis_sent (règle #4 — seul chemin de transition brouillon→envoyé).

        Body (tous optionnels) :
          - ``to_email``  : adresse destinataire (défaut : client.email)
          - ``sujet``     : objet de l'email (défaut : modèle FR)
          - ``corps``     : corps de l'email (défaut : modèle FR)
          - ``pdf_mode``  : « full » | « onepage » (défaut : le format du
            dernier rendu persisté, sinon « full » — AMOT117)

        Idempotent : un devis déjà « envoyé » (ou plus avancé) ne régresse pas
        — l'email est tout de même envoyé mais mark_devis_sent ne re-stampe pas.

        Retourne l'EmailLog id + statut + le statut courant du devis.
        """
        from ..models import ShareLink

        devis = self.get_object()
        valider_corps(request, D.EnvoyerEmailRequest)
        # ADEV7 — une version remplacée ne s'envoie plus (409).
        _exiger_version_en_jeu(devis, ENVOYER)
        # QJR539 — garde T17 AVANT tout effet (gamme, PDF, lien, `_send`).
        _exiger_remise_envoi(devis, request.user)
        exiger_contact_permis(devis)  # ACVI112 — opposé : 409 avant mode, lien et rendu
        to_email = (request.data.get('to_email') or '').strip() or None
        sujet = (request.data.get('sujet') or '').strip() or None
        corps = (request.data.get('corps') or '').strip() or None
        pdf_mode = (request.data.get('pdf_mode') or '').strip()
        # ADVS52 — mode de gamme, lien et bascule sous UNE transaction : un
        # refus de ``mark_devis_sent`` (409) n'écrit ni le mode ni de lien.
        try:
            with transaction.atomic():
                # GAMME — mode d'envoi « à la carte », réglé au moment de l'envoi.
                # UN PDF = UNE GAMME : la pièce jointe reste le PDF de CE devis, jamais
                # un PDF fusionné des deux gammes (chaque gamme a le sien).
                _appliquer_gamme_envoi(devis, request.data.get('gamme_envoi'))

                # ADEV68 — le lien de proposition est créé AVANT le rendu et son jeton
                # passé au moteur : la pièce jointe imprime CE lien, le moteur ne
                # frappant plus de lien pour un brouillon.
                link = ShareLink.for_devis(devis)

                # Ajoute le lien de proposition tokenisé dans le corps si fourni.
                proposal_url = chemin_proposition(devis, link.token)
                # ZSAL5 — gabarit ``envoi_devis`` (EmailTemplate) : sujet/corps
                # explicitement fournis dans le corps de requête restent prioritaires
                # (comportement historique) ; sinon on rend le gabarit effectif de la
                # société (défaut = texte historique byte-identique tant que non édité).
                if not sujet or not corps:
                    from apps.parametres.models_email import EmailTemplate
                    client = devis.client
                    nom_client = ''
                    civilite = ''
                    if client:
                        nom_client = f"{client.nom} {getattr(client, 'prenom', '') or ''}".strip()
                        civilite = getattr(client, 'civilite', '') or ''
                    # ``{nom}`` porte le salut complet ("Bonjour X," / "Bonjour,")
                    # pour préserver EXACTEMENT le rendu historique par défaut.
                    salut = f'Bonjour {nom_client},' if nom_client else 'Bonjour,'
                    # XSAL17 — {lien_rdv} : résolu paresseusement, jamais de
                    # BookingLink créé si le gabarit effectif ne référence pas le
                    # placeholder (évite un jeton inutile à chaque envoi de devis).
                    lien_rdv = ''
                    from apps.parametres.i18n_resolver import resolve_langue_sortie
                    langue = resolve_langue_sortie(client=client, company=devis.company)  # ASOC83
                    if devis.lead_id and '{lien_rdv}' in EmailTemplate.get_template(
                            devis.company, 'envoi_devis', langue)['corps']:
                        try:
                            from apps.crm.services import public_booking_url
                            lien_rdv = public_booking_url(devis.lead, request=request)
                        except Exception:  # noqa: BLE001 — jamais bloquer l'envoi (D-ENF22-BLE001)
                            logger.warning(
                                "devis_envoi.DevisEnvoiActionsMixin.envoyer_email "
                                ": erreur ignorée (mode dégradé)", exc_info=True)
                            lien_rdv = ''
                    rendu = EmailTemplate.render(
                        devis.company, 'envoi_devis', langue,
                        civilite=civilite, nom=salut,
                        reference=devis.reference or '', lien=url_proposition(devis, link.token),
                        validite=(devis.date_validite.strftime('%d/%m/%Y')
                                  if devis.date_validite else ''),
                        lien_rdv=lien_rdv,
                    )
                    sujet = sujet or rendu['sujet']
                    corps = corps or rendu['corps']

                # Envoi + EmailLog via le service centralisé. attach_pdf=False car on
                # a déjà le contenu — on passe attachment/attachment_name directement.
                from ..email_service import _from_email, _chatter_note
                from ..models import EmailLog

                client = devis.client
                dest = (to_email or (getattr(client, 'email', '') or '')).strip()
                reference = devis.reference or ''
                if not sujet:
                    sujet = f'Votre devis {reference}'

                log = EmailLog(
                    company=devis.company,
                    direction=EmailLog.Direction.SORTANT,
                    client=client,
                    devis=devis,
                    to_email=dest, from_email=_from_email(),
                    sujet=(sujet or '')[:300], corps=corps,
                    reference=reference[:80],
                    created_by=request.user if getattr(request.user, 'is_authenticated', False) else None,
                )

                if not dest:
                    log.statut = EmailLog.Statut.ECHEC
                    log.erreur = 'Aucune adresse email destinataire.'
                    log.save()
                    return Response(
                        {'detail': log.erreur, 'log_id': log.id, 'statut': 'echec'},
                        # ENF11 — corps conforme au schéma (tous champs facultatifs) :
                        # c'est la FICHE (ni client ni adresse) qui s'y oppose = 409.
                        status=status.HTTP_409_CONFLICT)

                # ADVS13 — bascule, rendu et envoi sous UNE transaction (voir
                # ``_envoi_atomique``). QJR519 / ADVS12 — un échec ne marque JAMAIS le
                # devis envoyé (ni date_envoi, ni devis_sent → funnel, ni cadence) :
                # EmailLog ECHEC et note chatter écrits HORS de la transaction annulée.
                log.piece_jointe = _envoi_atomique(
                    devis, request.user, dest, sujet, corps, pdf_mode, link.token)
        except _EnvoiAvorte as avorte:
            devis.refresh_from_db()
            log.statut, log.erreur = EmailLog.Statut.ECHEC, avorte.erreur
            log.piece_jointe = avorte.piece_jointe[:255]
            log.save()
            _chatter_note(devis, f"Email du devis {reference} — échec d'envoi (à {dest}).", request.user)
            # Clés littérales : check_api_shapes lit la forme servie à ``envoyerEmailDevis``.
            if avorte.code:
                return Response({'detail': avorte.detail, 'code': avorte.code, 'log_id': log.id,
                                 'email_statut': log.statut, 'devis_statut': devis.statut},
                                status=avorte.http)
            return Response({'detail': avorte.detail, 'log_id': log.id, 'email_statut': log.statut,
                             'devis_statut': devis.statut}, status=avorte.http)
        log.statut = EmailLog.Statut.ENVOYE
        log.save()
        _chatter_note(devis, f"Email du devis {reference} — envoyé (à {dest}).", request.user)

        # ZSAL5 — reflet de l'envoi dans le chatter du LEAD lié (best-effort,
        # jamais un import des models crm depuis ventes).
        if devis.lead_id:
            try:
                from apps.crm.services import noter_devis_envoye
                noter_devis_envoye(reference, devis.lead)
            except Exception:  # noqa: BLE001 — best-effort, ne bloque jamais l'envoi (D-ENF22-BLE001)
                logger.warning(
                    "devis_envoi.DevisEnvoiActionsMixin.envoyer_email : erreur ignorée (mode dégradé)", exc_info=True)

        return Response({
            # Sans adresse saisie, ``dest`` vient de la fiche : tue à qui ne peut pas la lire.
            'detail': (f'Email envoyé à {dest}.' if to_email or adresse_client_lisible(request.user)
                       else 'Email envoyé au client.'),
            'log_id': log.id,
            'email_statut': log.statut,
            'devis_statut': devis.statut,
            'proposal_path': proposal_url,
        }, status=status.HTTP_200_OK)

    @extend_schema(responses=D.LectureClientResponse)
    @action(detail=True, methods=['get'], url_path='lecture-client',
            permission_classes=[IsResponsableOrAdmin])
    def lecture_client(self, request, pk=None):
        """ANALYT1 (audit item 64, 26/08/2026) — « Lecture par le client » :
        combien de VISITES DISTINCTES chaque section de la proposition
        publique a reçues, et l'alerte de friction si une section a été
        RELUE au-delà du seuil (``ShareLink.friction_alert``).

        Réservé responsable/admin (VX199 — voir ``get_permissions`` ci-
        dessus) : ce sont des analytics INTERNES (temps/visites du client sur
        sa propre proposition) — jamais montrées au client, jamais une
        promesse de conversion, juste un signal « ce client relit, un appel
        peut aider ». Lecture PURE sur le ``ShareLink`` le plus récent du
        devis, borné à sa société (déjà scopée par ``get_object()``).
        ``sections``/``friction`` vides ⇒ aucun beacon reçu pour ce devis."""
        from ..models import ShareLink

        devis = self.get_object()
        link = (ShareLink.objects
                .filter(devis=devis, company=devis.company)
                .order_by('-id').first())
        return Response({
            'sections': link.visites_par_section if link else {},
            'friction': link.friction_alert if link else None,
        })

    @extend_schema(request=D.WhatsappRequest, responses=D.WhatsappPreviewResponse)
    @action(detail=True, methods=['post'], url_path='whatsapp-preview',
            permission_classes=[IsResponsableOrAdmin])
    def whatsapp_preview(self, request, pk=None):
        """QX22be — PRÉVISUALISATION WhatsApp (lecture seule) : construit le lien
        wa.me + le message SANS marquer le devis « envoyé ».

        Le vendeur ouvre la modale d'envoi (aperçu) puis clique le lien wa.me
        pour VRAIMENT envoyer (l'action ``whatsapp`` marque alors « envoyé »).
        Ouvrir puis fermer la modale ne doit JAMAIS créer un devis fantôme
        « envoyé » dont l'horloge de validité a démarré. Aucune transition de
        statut, aucune écriture (hormis le ShareLink réutilisé, idempotent)."""
        from ..utils.phone import normalize_phone_e164
        from ..utils.whatsapp import (
            build_single_devis_whatsapp, build_wa_url, devis_recipient_phone,
            message_devis_exemple,
        )

        devis = self.get_object()
        _exiger_version_en_jeu(devis, ENVOYER)  # AMSG85 — V1, refusé, expiré : 409
        valider_corps(request, D.WhatsappRequest)
        # QJR539 — garde T17 : l'aperçu précède un envoi, il est refusé
        # d'emblée (sans écrire l'approbation implicite d'un admin).
        _exiger_remise_envoi(devis, request.user, enregistrer=False)
        phone = devis_recipient_phone(devis)
        if est_reference_exemple(devis.reference):  # aucun lien créé
            return Response({
                'wa_url': None, 'phone': phone, 'url': None,
                'message': message_devis_exemple(
                    devis, request.data.get('langue') or 'fr'),
                'message_relance': '', 'devis_statut': devis.statut,
                'preview': True, 'gamme': None})
        if not normalize_phone_e164(phone):
            return Response(
                # ENF11 — le numéro vient de la FICHE client, pas du corps :
                # refus d'état (409), la requête est valide.
                {'detail': 'Numéro de téléphone invalide.'},
                status=status.HTTP_409_CONFLICT,
            )
        langue = request.data.get('langue')
        if langue is None:
            lead = getattr(devis, 'lead', None)
            langue = (getattr(lead, 'langue_preferee', None) or 'fr'
                      if lead is not None else 'fr')
        message, link = build_single_devis_whatsapp(request, devis, langue)
        # PAS de mark_devis_sent, PAS de chatter : simple aperçu.
        return Response({
            'wa_url': build_wa_url(phone, message),
            'phone': phone, 'message': message, 'url': link['url'],
            'message_relance': _message_relance(devis, langue, link['url']),
            'devis_statut': devis.statut,  # inchangé
            'preview': True,
            # GAMME — de quoi afficher le choix « envoyer cette gamme seule /
            # envoyer les deux » dans la modale d'envoi. ``None`` quand le
            # devis n'a pas de gamme sœur (modale inchangée).
            'gamme': _gamme_envoi_payload(devis),
        })

    @extend_schema(request=None, responses=D.EnvoiExempleResponse)
    @action(detail=True, methods=['post'], url_path='envoyer-exemple',
            permission_classes=[IsResponsableOrAdmin, DroitDeLaGrille('ventes_creer')])
    def envoyer_exemple(self, request, pk=None):
        """L'envoi À BLANC du devis de sa fiche d'exemple : rien ne part."""
        from ..services import envoyer_a_blanc
        devis = envoyer_a_blanc(devis=self.get_object(), user=request.user)
        return Response({'devis_statut': devis.statut})

    @extend_schema(request=D.WhatsappRequest, responses=D.WhatsappResponse)
    @action(detail=True, methods=['post'], url_path='whatsapp',
            permission_classes=[IsResponsableOrAdmin])
    def whatsapp(self, request, pk=None):
        """QG8 — « Envoyer » un devis = le flux WhatsApp des leads.

        Miroir de ``crm.LeadViewSet.whatsapp_devis`` au niveau du devis :
          * construit un lien wa.me PRÊT à envoyer (n'envoie rien — le commercial
            appuie lui-même sur Envoyer) ;
          * le {lien} est un lien public tokenisé (30 j) vers le PDF CLIENT du
            devis — jamais de prix d'achat ni de marge (règle #4 : le moteur ne
            fait que rendre) ;
          * marque le devis « envoyé » via ``mark_devis_sent`` (U4 — le SEUL
            chemin de transition brouillon→envoyé) et fait avancer le funnel
            (→ QUOTE_SENT) via l'événement domaine ``devis_sent`` ;
          * idempotent, ne dégrade JAMAIS un devis accepté/refusé/expiré.

        Le destinataire vient du client, sinon du lead (WhatsApp puis
        téléphone). Body optionnel : ``langue`` (défaut : langue du lead, sinon
        « fr »). La société est déjà bornée par ``get_queryset``.
        """
        from ..utils.phone import normalize_phone_e164
        from ..utils.whatsapp import (
            build_single_devis_whatsapp, build_wa_url, devis_recipient_phone,
        )
        from ..services import mark_devis_sent

        devis = self.get_object()
        valider_corps(request, D.WhatsappRequest)
        # ADEV7 — une version remplacée ne s'envoie plus (409).
        _exiger_version_en_jeu(devis, ENVOYER)
        # QJR539 — garde T17 AVANT tout effet (gamme, lien, statut).
        _exiger_remise_envoi(devis, request.user)
        phone = devis_recipient_phone(devis)
        if not normalize_phone_e164(phone):
            return Response(
                # ENF11 — le numéro vient de la FICHE client, pas du corps :
                # refus d'état (409), la requête est valide.
                {'detail': 'Numéro de téléphone invalide.'},
                status=status.HTTP_409_CONFLICT,
            )
        langue = request.data.get('langue')
        if langue is None:
            lead = getattr(devis, 'lead', None)
            langue = (getattr(lead, 'langue_preferee', None) or 'fr'
                      if lead is not None else 'fr')
        # GAMME — le MODE D'ENVOI est réglé À L'ENVOI et vit sur le devis
        # (``etude_params['gamme']['envoi']``), des deux côtés de la paire.
        # Absent du corps → le mode déjà posé (défaut « les_deux »).
        # ADVS52 — mode, lien et bascule sous UNE transaction : un 409 de
        # ``mark_devis_sent`` n'écrit ni le mode ni de lien.
        with transaction.atomic():
            _appliquer_gamme_envoi(devis, request.data.get('gamme_envoi'))
            message, link = build_single_devis_whatsapp(request, devis, langue)
            # U4 — partager le devis le marque « envoyé » (idempotent, jamais de
            # régression accepté/refusé/expiré). Le funnel avance via devis_sent.
            mark_devis_sent(devis=devis, user=request.user)

        # Trace l'action au chatter du devis (même app — autorisé). L'audit
        # transverse passe par le bus core.events (contrat d'import M4 : ventes
        # n'importe jamais apps.audit directement), jamais par un appel direct.
        from .. import activity
        activity.log_devis_note(
            devis, request.user,
            f'Lien WhatsApp du devis {devis.reference} préparé.')

        return Response({
            'wa_url': build_wa_url(phone, message),
            'phone': phone, 'message': message, 'url': link['url'],
            'devis_statut': devis.statut,
        })

    @extend_schema(request=None, responses=D.PdfPartageResponse)
    @action(detail=True, methods=['post'], url_path='pdf-partage',
            permission_classes=[IsResponsableOrAdmin])
    def pdf_partage(self, request, pk=None):
        """QJR659 (décision fondateur 01/10) — le PDF du devis a été partagé
        par la feuille de partage native (``navigator.share`` résolu) : cela
        vaut ENVOI, comme copier le lien client (D-QJR5-3).

        Ce n'est PAS un « marquer envoyé » nu : la garde de remise T17
        (QJR539) passe AVANT tout effet (400 ``{detail}``, le devis reste
        brouillon), puis ``mark_devis_sent`` — le seul chemin brouillon →
        envoyé (idempotent, ne régresse jamais un accepté/refusé/expiré,
        funnel via ``devis_sent``). Aucun lien client n'est minté par le POST.
        Le frontend ne l'appelle ni sur AbortError ni sur le repli
        téléchargement."""
        from ..services import mark_devis_sent
        from .. import activity

        devis = self.get_object()
        _exiger_version_en_jeu(devis, ENVOYER)
        _exiger_remise_envoi(devis, request.user)
        etait_brouillon = devis.statut == Devis.Statut.BROUILLON
        mark_devis_sent(devis=devis, user=request.user)
        if etait_brouillon:
            activity.log_devis_note(
                devis, request.user,
                f'PDF du devis {devis.reference} partagé (feuille de partage).')
        return Response({'devis_statut': devis.statut})

    # Fuzz CI #1257 : 409 ``pdf_refuse`` (devis sans onduleur dans une option).
    @extend_schema(request=None, responses={
        (200, 'application/pdf'): OpenApiTypes.BINARY, 409: D.ErreurDevisFige})
    @pdf_partage.mapping.get
    def pdf_partage_fichier(self, request, pk=None):
        """ADVS14 — GET ``pdf-partage`` : le PDF à partager, avec son lien et son QR
        de signature (mêmes gardes que le POST, d'abord)."""
        devis = self.get_object()
        _exiger_version_en_jeu(devis, ENVOYER)
        _exiger_remise_envoi(devis, request.user)
        return _pdf_partage_fichier(devis)

    @extend_schema(request=D.ContacterSuperieurRequest, responses=D.ContacterSuperieurResponse)
    @action(detail=True, methods=['post'], url_path='contacter-superieur',
            permission_classes=[IsResponsableOrAdmin])
    def contacter_superieur(self, request, pk=None):
        """QJ28 — « Contacter mon supérieur » : notifie le SUPÉRIEUR du vendeur
        sur ce devis (action MANUELLE — un bouton, jamais automatique).

        Destinataires : le ``supervisor`` du créateur du devis (repli : le
        vendeur courant), sinon les managers de repli de la société
        (« Commercial responsable » / « Directeur ») — jamais le vendeur
        lui-même. La notification passe par ``notify()`` (event
        ``devis_superior_contact_requested``) et porte un lien vers le devis.
        Aucun statut n'est touché (règle #4). La société vient TOUJOURS du
        devis (déjà borné à la société du user par ``get_queryset``).

        Body optionnel : ``message`` (max 500 caractères).
        """
        devis = self.get_object()
        valider_corps(request, D.ContacterSuperieurRequest)
        handler = devis.created_by or request.user
        from apps.crm.services import user_and_superior_recipients
        recipients = [
            u for u in user_and_superior_recipients(handler, devis.company)
            if u.pk not in {handler.pk, request.user.pk}
        ]
        if not recipients:
            return Response(
                {'detail': (
                    'Aucun supérieur à notifier : définissez un superviseur '
                    'dans Paramètres → Équipe, ou un rôle « Commercial '
                    'responsable » / « Directeur ».')},
                status=status.HTTP_400_BAD_REQUEST)

        message = (str(request.data.get('message') or '')).strip()[:500]
        client_nom = str(devis.client) if devis.client_id else ''
        body_parts = [
            f'{request.user.username} demande votre avis sur le devis '
            f'{devis.reference}'
            + (f' (client : {client_nom})' if client_nom else '') + '.']
        if message:
            body_parts.append(f'Message : « {message} »')

        from apps.notifications.services import notify_many
        notify_many(
            recipients,
            'devis_superior_contact_requested',
            f'Avis demandé — devis {devis.reference}',
            body='\n'.join(body_parts),
            link=f'/ventes/devis?devis={devis.pk}',
            company=devis.company,
        )
        from .. import activity
        activity.log_devis_note(
            devis, request.user,
            'Supérieur notifié pour avis sur ce devis.'
            + (f' Message : « {message} »' if message else ''))
        return Response({
            'detail': 'Votre supérieur a été notifié.',
            'recipients': [u.username for u in recipients],
        })

    @extend_schema(responses=D.SuperiorContactStatusResponse)
    @action(detail=True, methods=['get'],
            url_path='superior-contact-status',
            permission_classes=[IsAnyRole])
    def superior_contact_status(self, request, pk=None):
        """VX215 — boucle de retour « pris en charge » (version lecture
        seule) : après « Contacter mon supérieur » (ci-dessus), l'ÉMETTEUR
        voit si sa demande a été VUE — sans jamais lire le CONTENU des
        notifications d'autrui, seulement l'état `read`/lecteur de CETTE
        demande précise (scopée à ce devis + cet événement). Zéro nouveau
        modèle : relit directement les `Notification` déjà créées par
        `contacter_superieur` (même société, même `link`)."""
        devis = self.get_object()
        from apps.notifications.selectors import superior_contact_status
        link = f'/ventes/devis?devis={devis.pk}'
        return Response(superior_contact_status(devis.company, link))
