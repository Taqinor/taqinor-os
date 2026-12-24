"""Vues publiques tokenisées de l'app Installations (SANS LOGIN)."""
import datetime

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from .models import Intervention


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
        interv = (
            Intervention.objects
            .select_related('installation', 'technicien')
            .filter(lien_client_token=token).first())
        # ACHT51 — une intervention annulée est servie comme un lien expiré ;
        # ACHT1370 — un chantier annulé aussi (même réponse neutre).
        if (interv is None or interv.annulee or interv.lien_client_expire
                or interv.installation.annule):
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
        payload['suivi_client'] = suivi_client(interv.installation, request)
        return Response(payload)


#: APUB7 (D-APUB-4) — durée de vie du lien public après la clôture.
DUREE_LIEN_RAPPORT_JOURS = 90


def _rapport_publiable(interv):
    """ACHT36 — le compte-rendu public n'est servi qu'en terminée/validée ;
    APUB7 — et au plus 90 jours après la clôture (``cloturee_notifiee_le``,
    repli ``date_realisee`` puis ``date_creation``), relu à chaque GET."""
    if interv.statut not in (
            Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE):
        return False
    ref = interv.cloturee_notifiee_le or interv.date_realisee or interv.date_creation
    if isinstance(ref, datetime.datetime):
        ref = timezone.localdate(ref)
    return (timezone.localdate() - ref).days <= DUREE_LIEN_RAPPORT_JOURS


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
        interv = (
            Intervention.objects
            .select_related('installation')
            .filter(lien_rapport_token=token).first())
        # ACHT36 — un compte-rendu rouvert (recul de statut) n'est plus servi
        # tant que l'intervention n'est pas reclôturée.
        if interv is None or not _rapport_publiable(interv):
            return Response(
                {'detail': 'Lien invalide ou expiré.'},
                status=status.HTTP_404_NOT_FOUND)
        from .selectors import intervention_rapport_public_payload
        return Response(intervention_rapport_public_payload(interv, request))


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
        pdf_bytes = intervention_pdf.compte_rendu_pdf(interv)
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = (
            f'inline; filename="compte-rendu-intervention-{interv.id}.pdf"')
        return resp
