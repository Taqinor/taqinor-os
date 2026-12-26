"""PEM5 — l'API de la « Prise en main » (contrat ``contract_samples/``).

L'employé lit ses gestes, signale l'ouverture d'un écran, replie sa carte.
AUCUNE route ne coche un geste à sa demande (contrat K6).

Interrupteur ``prise_en_main`` éteint, ou compte non accordé : ``moi/`` rend
la réponse « non accordée » du contrat et toutes les autres routes répondent
404, comme si la fonction n'existait pas.
"""
from django.utils import timezone
from drf_spectacular.utils import (
    OpenApiResponse, extend_schema, inline_serializer,
)
from rest_framework import serializers as s
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import IsAnyRole

from . import preuves_prise_en_main as preuves
from .models import PriseEnMainAccord, PriseEnMainAvancement
from .registre_gestes import PALIERS


# ── Formes du contrat, fabriquées UNE fois (collision de schéma sinon) ──────
def _forme(nom, champs, **options):
    return inline_serializer(f'PriseEnMain{nom}', champs, **options)


def _instant(**options):
    return s.DateTimeField(allow_null=True, **options)


_CHAMPS_MOI = {
    'accorde': s.BooleanField(),
    'profil': s.ChoiceField(
        PriseEnMainAccord.PROFIL_CHOICES, allow_null=True),
    'referent': _forme('Referent', {
        'id': s.IntegerField(), 'nom': s.CharField(), 'role': s.CharField(),
        'telephone': s.CharField()}, allow_null=True),
    'mot': _forme('Mot', {
        'texte': s.CharField(), 'le': _instant(),
        'auteur': s.CharField(allow_null=True)}, allow_null=True),
    'plus_tard_le': _instant(),
    'reponse_referent': _forme('ReponseReferent', {
        'reponse': s.ChoiceField(PriseEnMainAccord.REPONSE_CHOICES),
        'le': _instant()}, allow_null=True),
    'pret': _forme('Pret', {
        'le': s.DateTimeField(), 'par': s.CharField(allow_null=True),
        'valide_soi_meme': s.BooleanField()}, allow_null=True),
    'geste_suivant': s.CharField(allow_null=True),
    'paliers': _forme('Palier', {
        'cle': s.ChoiceField(PALIERS), 'titre': s.CharField(),
        'faits': s.IntegerField(), 'total': s.IntegerField(),
        'termine_le': _instant(),
        'gestes': _forme('Geste', {
            **{champ: s.CharField() for champ in (
                'cle', 'titre', 'pourquoi', 'se_coche_quand', 'module',
                'chemin', 'ancre')},
            'etat': s.ChoiceField(PriseEnMainAvancement.ETAT_CHOICES),
            'fait_le': _instant(),
            'preuve': s.CharField(allow_null=True)}, many=True),
    }, many=True),
}
MOI = _forme('Moi', _CHAMPS_MOI)
INTROUVABLE = OpenApiResponse(
    _forme('Introuvable', {'detail': s.CharField()}),
    description='Interrupteur éteint, ou prise en main non accordée.')
REFUS_400 = OpenApiResponse(
    _forme('Refus', {
        'detail': s.CharField(required=False),
        'cle': s.ListField(child=s.CharField(), required=False)}),
    description='Corps invalide ; `detail` ou le champ en cause.')


class OuvertureSerializer(s.Serializer):
    """La clé du geste dont l'employé vient d'ouvrir l'écran."""
    cle = s.SlugField(max_length=60)


# ── L'employé ──────────────────────────────────────────────────────────────
class PriseEnMainView(APIView):
    """Socle : l'accord vient du compte connecté, jamais de la requête."""
    permission_classes = [IsAnyRole]

    def mon_accord(self):
        accord = preuves.accord_de(self.request.user)
        if accord is None:
            raise NotFound()
        return accord

    def ma_reponse(self, accord):
        preuves.relire_les_faits(accord)
        return Response(preuves.prise_en_main_de(
            accord, preuves.masques_de(accord.company_id)))


class MoiView(PriseEnMainView):
    @extend_schema(responses=MOI)
    def get(self, request):
        """Ma prise en main ; « non accordée » si rien ne m'est ouvert."""
        accord = preuves.accord_de(request.user)
        if accord is None:
            return Response(preuves.NON_ACCORDE)
        return self.ma_reponse(accord)


class OuverturesView(PriseEnMainView):
    @extend_schema(request=OuvertureSerializer, responses={
        200: MOI, 400: REFUS_400, 404: INTROUVABLE})
    def post(self, request):
        """Note l'ouverture d'un écran servi ; refuse toute autre clé."""
        accord = self.mon_accord()
        corps = OuvertureSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        servis = {g.cle: g for g in preuves.gestes_montres(
            accord.user, preuves.masques_de(accord.company_id))}
        geste = servis.get(corps.validated_data['cle'])
        if geste is None:
            raise ValidationError({'cle': ["Ce geste n'est pas le vôtre."]})
        preuves.noter_ouverture(accord, geste)
        return self.ma_reponse(accord)


class PlusTardView(PriseEnMainView):
    @extend_schema(request=None, responses={200: MOI, 404: INTROUVABLE})
    def post(self, request):
        """Replie tout jusqu'à ma prochaine connexion."""
        accord = self.mon_accord()
        accord.plus_tard_le = timezone.now()
        accord.save(update_fields=['plus_tard_le', 'updated_at'])
        return self.ma_reponse(accord)
