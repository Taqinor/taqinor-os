"""Vues publiques tokenisées de l'app Installations (SANS LOGIN)."""
import logging

from django.http import HttpResponse
from django.utils.html import escape
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from core.champs_stricts import date_ou_400

from .models import Intervention
from .partage_rapport import rapport_partageable as _rapport_publiable

logger = logging.getLogger(__name__)


class PublicTokenThrottle(SimpleRateThrottle):
    """Throttle des pages publiques tokenisées d'intervention (XFSM7/ZFSM2) —
    protège le jeton contre le brute-force. Clé par (IP, token)."""
    scope = 'installations_public_token'

    def get_cache_key(self, request, view):
        kwargs = getattr(view, 'kwargs', None) or (
            request.resolver_match.kwargs if request.resolver_match else {})
        ident = f"{self.get_ident(request)}:{kwargs.get('token', '')}"
        return self.cache_format % {'scope': self.scope, 'ident': ident}

    def get_rate(self):
        return '30/min'


class PublicPhotoThrottle(PublicTokenThrottle):
    """APDF38 — les photos d'une page publique partent en rafale (une requête
    par image) : plafond plus large que la page elle-même, même clé (IP, jeton)
    mais compteur distinct."""
    scope = 'installations_public_photo'

    def get_rate(self):
        return '300/min'


# APUB36 — réponse publique d'intervention (200 comme 404) : jamais indexée ni
# gardée en cache partagé ; PDF et photos : ``nosniff``.
def _entetes_publics(response, nosniff=False):
    response['X-Robots-Tag'] = 'noindex, nofollow, noarchive'
    response['Cache-Control'] = 'private, no-store'
    if nosniff:
        response['X-Content-Type-Options'] = 'nosniff'
    return response


class _EntetesPublicsMixin:  # APUB36 — ``_entetes_publics`` sur toute réponse de la vue.
    nosniff = False

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        return _entetes_publics(response, self.nosniff)


#: ENF11 — formes des deux pages publiques tokenisées (reflets EXACTS de
#: ``selectors.intervention_public_payload`` / ``intervention_rapport_public_payload``).
_SuiviInterventionPublic = inline_serializer('InterventionSuiviPublic', {
    'statut': serializers.CharField(),
    'statut_display': serializers.CharField(),
    'technicien_nom': serializers.CharField(allow_null=True),
    'technicien_avatar_url': serializers.CharField(allow_null=True),
    'fenetre_debut': serializers.CharField(allow_null=True),
    'fenetre_fin': serializers.CharField(allow_null=True),
    'date_prevue': serializers.CharField(allow_null=True),
    'distance_km': serializers.FloatField(allow_null=True),
    'eta_minutes': serializers.IntegerField(allow_null=True),
    'site_ville': serializers.CharField(allow_null=True),
    # ACHT1370 — clé ADDITIVE : contrat ``contract_samples/chantier_suivi_client.json``.
    'suivi_client': serializers.JSONField(),
})
_RapportInterventionPublic = inline_serializer('InterventionRapportPublic', {
    'societe': serializers.JSONField(),  # {nom, telephone}
    'statut': serializers.CharField(),
    'statut_display': serializers.CharField(),
    'type_intervention_display': serializers.CharField(),
    'chantier_reference': serializers.CharField(allow_null=True),
    'site_ville': serializers.CharField(allow_null=True),
    'date_realisee': serializers.CharField(allow_null=True),
    'equipe': serializers.JSONField(),
    'photos': serializers.JSONField(),
    'serials': serializers.JSONField(),
    'consommation': serializers.JSONField(),
    'reserves': serializers.JSONField(),
    'signataire_nom': serializers.CharField(allow_null=True),
    'signe_le': serializers.CharField(allow_null=True),
    'pdf_url': serializers.CharField(),
})


class InterventionLienClientPublicView(_EntetesPublicsMixin, APIView):
    """XFSM7 — page publique tokenisée « technicien en route » : statut
    courant, technicien (nom + avatar), fenêtre promise (XFSM5) et ETA
    indicative. Token inconnu, révoqué ou expiré → 404 (jamais 403 : on ne
    confirme pas l'existence du token à un tiers). Read-only : aucune donnée
    interne (coûts, autres chantiers, etc.) n'entre dans le payload."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicTokenThrottle]

    @extend_schema(responses=_SuiviInterventionPublic)  # selectors.intervention_public_payload
    def get(self, request, token):
        # ACHT51 — une intervention annulée est servie comme un lien expiré ;
        # ACHT1370 — un chantier annulé aussi (même réponse neutre).
        interv = _intervention_du_lien_client(token)
        if interv is None:
            return Response(
                {'detail': 'Lien invalide ou expiré.'},
                status=status.HTTP_404_NOT_FOUND)
        from .selectors import intervention_public_payload
        from .suivi_client import arrivee_a_venir, nom_public, suivi_client
        payload = intervention_public_payload(interv)
        # ACHT1519 — le client ne lit jamais un identifiant ni un courriel de
        # compte ; aucune arrivée « prévue » dans le passé (date passée ou
        # arrivée déjà enregistrée : fenêtre, distance et délai omis).
        payload['technicien_nom'] = nom_public(interv.technicien)
        if not arrivee_a_venir(interv):
            # Clés écrites une à une : la garde de forme d'API lit la vue.
            payload['fenetre_debut'] = None
            payload['fenetre_fin'] = None
            payload['distance_km'] = None
            payload['eta_minutes'] = None
        payload['suivi_client'] = suivi_client(interv.installation, request, jeton=token)
        return Response(payload)


#: ACHT1902 — corps de la réponse du client à sa date de pose (rien d'autre).
_ReponseDatePosePublique = inline_serializer('ReponseDatePosePublique', {
    'reponse': serializers.ChoiceField(choices=['confirmer', 'autre_date']),
    'date': serializers.DateField(),
    'date_proposee': serializers.DateField(required=False, allow_null=True),
})


#: Réponse de la même route : la forme réduite servie au client, ou ``null``.
_ConfirmationClientPublique = inline_serializer('ConfirmationClientPublique', {
    'etat': serializers.ChoiceField(
        choices=['a_confirmer', 'confirmee', 'autre_date_proposee']),
    'date': serializers.DateField(),
    'confirmee_le': serializers.DateTimeField(allow_null=True),
    'canal': serializers.CharField(allow_null=True),
    'date_proposee': serializers.DateField(allow_null=True),
})
_ReponseDatePoseEnregistree = inline_serializer('ReponseDatePoseEnregistree', {
    'confirmation_client': _ConfirmationClientPublique,
})
_ErreurPublique = inline_serializer('ErreurReponseDatePose', {
    'detail': serializers.CharField(required=False),
})


class PublicReponseThrottle(PublicTokenThrottle):
    """ACHT1902 (D-CHL5-16) — la RÉPONSE du client à sa date de pose est une
    écriture sans compte : plafond propre et bas, même clé (IP, jeton)."""
    scope = 'installations_public_reponse'

    def get_rate(self):
        return '10/min'


def _intervention_du_lien_client(token):
    """L'intervention d'un lien « technicien en route » SERVI aujourd'hui, ou
    ``None`` : jeton inconnu, coupé, expiré, intervention ou chantier annulé
    (ACHT51, ACHT1370) — une seule réponse neutre pour tous ces cas."""
    interv = (Intervention.objects
              .select_related('installation', 'technicien')
              .filter(lien_client_token=token).first())
    if (interv is None or interv.annulee or interv.lien_client_expire
            or interv.installation.annule):
        return None
    return interv


def _intervention_du_rapport(token):
    """L'intervention d'un lien de compte-rendu SERVI aujourd'hui, ou ``None``
    (ACHT36 : un compte-rendu rouvert n'est plus servi)."""
    interv = (Intervention.objects.select_related('installation')
              .filter(lien_rapport_token=token).first())
    return interv if interv is not None and _rapport_publiable(interv) else None


class PublicApercuThrottle(PublicTokenThrottle):
    """ACHT1932 — l'aperçu du lien ne consomme pas le plafond de la page."""
    scope = 'installations_public_apercu'


class SocieteDuLienPublicView(_EntetesPublicsMixin, APIView):
    """ACHT1932 — le nom de la société (profil) d'un lien envoyé au client,
    en texte échappé, suivi de « — » : ``frontend/nginx.conf`` le pose devant
    le titre du HTML brut, que lit l'aperçu WhatsApp. Lien inconnu, coupé ou
    expiré : le 404 neutre, donc aucune marque (D-CHL5-16)."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicApercuThrottle]
    nosniff = True
    rapport = False

    @extend_schema(responses={(200, 'text/plain'): OpenApiTypes.STR})
    def get(self, request, token):
        interv = _intervention_du_rapport(token) if self.rapport else _intervention_du_lien_client(token)
        if interv is None:
            return Response({'detail': 'Lien invalide ou expiré.'}, status=status.HTTP_404_NOT_FOUND)
        from .suivi_client import _societe
        nom = _societe(interv.company)['nom']
        return HttpResponse(f'{escape(nom)} — ' if nom else '', content_type='text/plain; charset=utf-8')


class _DocumentDeLaVentePublicView(_EntetesPublicsMixin, APIView):
    """Décision du fondateur (25/12/2026) — un PDF de la vente du chantier,
    ouvert par le MÊME jeton que la page de suivi, sans code. L'adresse ne
    porte aucun identifiant : le jeton donne le chantier, le chantier donne sa
    vente. Lien coupé ou expiré, document absent ⇒ le 404 neutre."""
    nosniff = True
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicTokenThrottle]

    def _lire(self, installation):
        """``(octets, nom de fichier)`` du document, ou ``None``."""
        raise NotImplementedError

    @extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    def get(self, request, token):
        interv = _intervention_du_lien_client(token)
        try:
            document = None if interv is None else self._lire(interv.installation)
        except Exception:  # noqa: BLE001 — journalisé, jamais un 500 au client (D-ENF22-BLE001)
            logger.warning('%s : rendu impossible (chantier %s)', type(self).__name__,
                           interv.installation_id, exc_info=True)
            return Response(
                {'detail': 'Document indisponible pour le moment.'},
                status=status.HTTP_404_NOT_FOUND)
        if document is None:
            return Response(
                {'detail': 'Lien invalide ou expiré.'},
                status=status.HTTP_404_NOT_FOUND)
        from django.http import HttpResponse
        octets, nom = document
        resp = HttpResponse(octets, content_type='application/pdf')
        resp['Content-Disposition'] = f'inline; filename="{nom}"'
        return resp


class DevisSignePublicView(_DocumentDeLaVentePublicView):
    """``GET intervention/<token>/devis-signe/`` — le devis accepté."""

    def _lire(self, installation):
        from apps.ventes.selectors_portail import pdf_devis_signe
        return pdf_devis_signe(
            installation.devis_id, installation.company, installation.client_id)


class RecuAcomptePublicView(_DocumentDeLaVentePublicView):
    """``GET intervention/<token>/recu-acompte/`` — le reçu du premier acompte."""

    def _lire(self, installation):
        from apps.ventes.selectors_portail import pdf_recu_acompte
        return pdf_recu_acompte(
            installation.devis_id, installation.company, installation.client_id)


class DatePosePubliqueView(_EntetesPublicsMixin, APIView):
    """ACHT1902 — ``POST intervention/<token>/date-de-pose/`` : le client
    confirme sa date de pose ou en propose une autre, depuis son lien de
    suivi. Corps ``{reponse, date, date_proposee}`` et RIEN d'autre (aucun
    champ libre). Idempotente ; ne change jamais le planning ; mauvais jeton
    ⇒ le 404 neutre des autres pages publiques."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicReponseThrottle]
    CLES = frozenset({'reponse', 'date', 'date_proposee'})

    def _lire(self, request):
        """``(date, date_proposee)`` validées, ou ``(None, {champ: message})``."""
        corps = request.data
        if not isinstance(corps, dict) or set(corps) - self.CLES:
            return None, {'detail': 'Seuls reponse, date et date_proposee sont acceptés.'}
        reponse = corps.get('reponse')
        if not isinstance(reponse, str) or reponse not in ('confirmer', 'autre_date'):
            return None, {'reponse': 'Réponse attendue : confirmer ou autre_date.'}
        try:
            date = date_ou_400(corps.get('date'), 'date')
            proposee = date_ou_400(corps.get('date_proposee'), 'date_proposee')
        except ValidationError as exc:
            return None, exc.detail
        if date is None:
            return None, {'date': 'La date de pose lue est obligatoire.'}
        if reponse == 'confirmer' and proposee is not None:
            return None, {'date_proposee': 'Aucune date à proposer avec « confirmer ».'}
        if reponse == 'autre_date' and proposee is None:
            return None, {'date_proposee': 'Indiquez la date que vous proposez.'}
        return (date, proposee), None

    @extend_schema(request=_ReponseDatePosePublique,
                   responses={200: _ReponseDatePoseEnregistree, 400: _ErreurPublique,
                              409: _ErreurPublique})
    def post(self, request, token):
        from . import confirmation_pose
        from .models import ReponseDatePose
        interv = _intervention_du_lien_client(token)
        if interv is None:
            return Response({'detail': 'Lien invalide ou expiré.'},
                            status=status.HTTP_404_NOT_FOUND)
        lu, erreur = self._lire(request)
        if erreur is None and lu[1] is not None:
            message = confirmation_pose.date_proposee_valide(lu[1], lu[0])
            erreur = {'date_proposee': message} if message else None
        if erreur is not None:
            return Response(erreur, status=status.HTTP_400_BAD_REQUEST)
        try:
            confirmation_pose.enregistrer_reponse(
                interv.installation, lu[0], canal=ReponseDatePose.Canal.LIEN_CLIENT,
                date_proposee=lu[1])
        except confirmation_pose.DatePoseChangee as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_409_CONFLICT)
        return Response({'confirmation_client':
                         confirmation_pose.confirmation_client(interv.installation)})


class PhotoClientPubliqueView(_EntetesPublicsMixin, APIView):
    """ACHT1903 (D-CHL5-4) — une photo du chantier ACCEPTÉE par le bureau,
    servie au client par un jeton propre à la photo. Jeton inconnu, photo non
    relue ou retirée, chantier annulé, fichier absent ⇒ le même 404 neutre."""
    nosniff = True
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicPhotoThrottle]

    @extend_schema(responses={(200, 'image/*'): OpenApiTypes.BINARY})
    def get(self, request, token):
        from django.http import HttpResponse

        from apps.records.storage import fetch_attachment

        from .photos_client import photo_publique
        att = photo_publique(token)
        data = fetch_attachment(att.file_key)[0] if att is not None else None
        if not data:
            return Response({'detail': 'Lien invalide ou expiré.'},
                            status=status.HTTP_404_NOT_FOUND)
        return HttpResponse(data, content_type=att.mime or 'image/jpeg')


class InterventionRapportPublicView(_EntetesPublicsMixin, APIView):
    """ZFSM2 — page publique tokenisée du compte-rendu d'intervention signé
    (F19) : photos avant/après, réserves, matériel consommé SANS prix
    d'achat ni marge, signature, + lien de téléchargement PDF. Token inconnu
    ou révoqué → 404 (jamais 403 : on ne confirme pas l'existence du token à
    un tiers). Read-only, aucune donnée interne."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicTokenThrottle]

    @extend_schema(responses=_RapportInterventionPublic)  # selectors.intervention_rapport_public_payload
    def get(self, request, token):
        interv = _intervention_du_rapport(token)
        if interv is None:
            return Response(
                {'detail': 'Lien invalide ou expiré.'},
                status=status.HTTP_404_NOT_FOUND)
        from . import intervention_pdf
        from .selectors import intervention_rapport_public_payload
        payload = intervention_rapport_public_payload(interv, request)
        # Critique M1 (choix du lot 3, 24/12) — par la porte publique du
        # client, les intervenants sont nommés par leur PRÉNOM seul.
        payload['equipe'] = intervention_pdf._equipe_payload(interv, prenoms=True)
        payload['reserves'] = intervention_pdf._reserves_payload(interv, prenoms=True)
        return Response(payload)


class InterventionRapportPhotoPublicView(_EntetesPublicsMixin, APIView):
    """APDF38 — une photo de la page publique du compte-rendu, servie par le
    MÊME jeton : la pièce doit appartenir à l'intervention du jeton (photo de
    créneau, image) — une pièce étrangère, un jeton inconnu ou un rapport
    rouvert répondent 404 (jamais 403 : on ne confirme rien à un tiers)."""
    nosniff = True
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicPhotoThrottle]

    @extend_schema(responses={(200, 'image/*'): OpenApiTypes.BINARY})
    def get(self, request, token, att_id):
        interv = (
            Intervention.objects
            .filter(lien_rapport_token=token).first())
        if interv is None or not _rapport_publiable(interv):
            return Response(
                {'detail': 'Lien invalide ou expiré.'},
                status=status.HTTP_404_NOT_FOUND)
        from . import field_services
        att = (field_services.intervention_photos(interv)
               .filter(pk=att_id, mime__startswith='image/').first())
        # APUB30 — seules les photos que la page publie (créneau ACTIF, règle
        # de ``intervention_pdf._photos_payload``) ; plaque, image sans créneau → 404.
        par_creneau = field_services.photos_by_slot(interv)
        publiees = {a.pk for slot in field_services.active_shotlist(interv.company)
                    for a in par_creneau.get(slot.cle, [])}
        if att is None or att.pk not in publiees:
            return Response(
                {'detail': 'Lien invalide ou expiré.'},
                status=status.HTTP_404_NOT_FOUND)
        from django.http import HttpResponse

        from apps.records.storage import fetch_attachment
        data, _err = fetch_attachment(att.file_key)
        if not data:
            return Response(
                {'detail': 'Lien invalide ou expiré.'},
                status=status.HTTP_404_NOT_FOUND)
        return HttpResponse(data, content_type=att.mime or 'image/jpeg')


class InterventionRapportPdfPublicView(_EntetesPublicsMixin, APIView):
    """ZFSM2 — téléchargement du PDF du compte-rendu signé, via le MÊME jeton
    public que la page ci-dessus. Réutilise le rendu F19 existant
    (`intervention_pdf.compte_rendu_pdf`) — aucune donnée interne."""
    nosniff = True
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicTokenThrottle]

    @extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    def get(self, request, token):
        interv = (
            Intervention.objects
            .filter(lien_rapport_token=token).first())
        if interv is None or not _rapport_publiable(interv):
            return Response(
                {'detail': 'Lien invalide ou expiré.'},
                status=status.HTTP_404_NOT_FOUND)
        from django.http import HttpResponse

        from . import intervention_pdf
        pdf_bytes = intervention_pdf.compte_rendu_pdf(interv, prenoms=True)
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = (
            f'inline; filename="compte-rendu-intervention-{interv.id}.pdf"')
        return resp
