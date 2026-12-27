"""PEM5, PEM6 — l'API de la « Prise en main » (contrat ``contract_samples/``).

L'employé lit ses gestes, signale l'ouverture d'un écran, replie sa carte.
AUCUNE route ne coche un geste à sa demande (contrat K6). Le Directeur et le
référent suivent, règlent et valident (``services_prise_en_main``).

Interrupteur ``prise_en_main`` éteint, ou compte non accordé : ``moi/`` rend
la réponse « non accordée » du contrat et toutes les autres routes répondent
404, comme si la fonction n'existait pas.
"""
from django.utils import timezone
from drf_spectacular.utils import (
    OpenApiParameter, OpenApiResponse, extend_schema, inline_serializer,
)
from rest_framework import serializers as s
from rest_framework.exceptions import (
    NotFound, PermissionDenied, ValidationError,
)
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import IsAdminOrResponsableTier, IsAnyRole
from authentication.views import PeutGererComptes

from . import preuves_prise_en_main as preuves
from . import services_prise_en_main as services
from .models import PriseEnMainAccord, PriseEnMainAvancement
from .registre_gestes import CHAMPS_AFFICHES, PALIERS


# ── Formes du contrat, fabriquées UNE fois (collision de schéma sinon) ──────
def _forme(nom, champs, **options):
    # Une copie : la fabrique vide le dictionnaire qu'on lui donne.
    return inline_serializer(f'PriseEnMain{nom}', dict(champs), **options)


def _instant(**options):
    return s.DateTimeField(allow_null=True, **options)


_CHAMPS_MOI = {
    'accorde': s.BooleanField(),
    # Z24 A4-13 — rien d'offert faute de visite : la phrase à afficher.
    'attente': s.CharField(allow_null=True),
    # Z26 A5-14 — les titres des gestes à venir, pendant cette attente.
    'a_venir': s.ListField(child=s.CharField()),
    'profil': s.ChoiceField(
        PriseEnMainAccord.PROFIL_CHOICES, allow_null=True),
    'referent': _forme('Referent', {
        'id': s.IntegerField(), 'nom': s.CharField(), 'role': s.CharField(),
        'telephone': s.CharField()}, allow_null=True),
    'mot': _forme('Mot', {
        'texte': s.CharField(), 'le': _instant(),
        'auteur': s.CharField(allow_null=True)}, allow_null=True),
    # Tous les mots, le dernier en tête (``mot`` est le premier).
    'mots': _forme('MotDeLHistorique', {
        'texte': s.CharField(), 'le': _instant(),
        'auteur': s.CharField(allow_null=True)}, many=True),
    'relances': _forme('Relance', {
        'geste': s.CharField(), 'le': s.DateTimeField(),
        'auteur': s.CharField(allow_null=True)}, many=True),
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
        **{champ: s.ListField(child=s.CharField(), required=False)
           for champ in ('cle', 'referent', 'sait_deja', 'decision')}}),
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
            accord, preuves.masques_de(accord.company)))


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
            accord.user, preuves.masques_de(accord.company), accord.profil)}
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


# ── Le Directeur et le référent ────────────────────────────────────────────
SUIVI_EMPLOYE = _forme('Employe', {
    **_CHAMPS_MOI,
    'employe': _forme('Compte', {
        'id': s.IntegerField(), 'nom': s.CharField(), 'role': s.CharField(),
        'telephone': s.CharField(), 'arrive_le': s.DateField()}),
    'situation': s.ChoiceField(('en_cours', 'terminee', 'non_accordee')),
    'a_aider': s.BooleanField(),
    'blocage': _forme('Blocage', {
        'geste': s.CharField(), 'jours': s.IntegerField(),
        'ouvertures': s.IntegerField(),
        'intervention_du_jour': s.IntegerField(allow_null=True)},
        allow_null=True),
    'dernier_fait': _forme('DernierFait', {
        'geste': s.CharField(), 'fait_le': s.DateTimeField(),
        'preuve': s.CharField()}, allow_null=True),
    'validation_possible': s.BooleanField(),
    'validation_raison': s.CharField(allow_null=True),
    'peut_ecrire': s.BooleanField()})
SUIVI = _forme('Suivi', {
    'en_cours': s.IntegerField(), 'a_aider': s.IntegerField(),
    'a_valider': s.IntegerField(),
    'employes': type(SUIVI_EMPLOYE)(many=True)})
REGISTRE = _forme('Registre', {
    'total': s.IntegerField(), 'en_service': s.IntegerField(),
    'proposer_nouveaux_comptes': s.BooleanField(),
    'gestes': _forme('GesteDuRegistre', {
        **{champ: s.CharField() for champ in CHAMPS_AFFICHES},
        'version': s.IntegerField(), 'ordre': s.IntegerField(),
        'en_service': s.BooleanField(), 'masque': s.BooleanField(),
        'essentiel': s.BooleanField()},
        many=True)})
REFERENTS = _forme('Referents', {
    'referents': _forme('ReferentPermis', {
        'id': s.IntegerField(), 'nom': s.CharField(),
        'role': s.CharField()}, many=True),
})
REFUS_403 = OpenApiResponse(
    _forme('Interdit', {'detail': s.CharField()}),
    description="Ni le Directeur, ni le référent nommé, ou l'employé "
                "lui-même.")
_REPONSES = {200: SUIVI_EMPLOYE, 400: REFUS_400, 403: REFUS_403,
             404: INTROUVABLE}


def _mot(**options):
    return s.CharField(max_length=500, allow_blank=True, **options)


class AccordSerializer(s.Serializer):
    """Accorder ou retirer ; un champ absent garde sa valeur."""
    accorde = s.BooleanField()
    profil = s.ChoiceField(
        PriseEnMainAccord.PROFIL_CHOICES, allow_blank=True, required=False)
    referent = s.IntegerField(allow_null=True, required=False)
    sait_deja = s.ListField(
        child=s.SlugField(max_length=60), required=False)
    mot = _mot(required=False)


class SaitDejaSerializer(OuvertureSerializer):
    sait_deja = s.BooleanField(default=True)


class MotSerializer(s.Serializer):
    mot = _mot()


class ValidationSerializer(s.Serializer):
    """La réponse du référent, ou ``moi_meme`` pour le Directeur."""
    decision = s.ChoiceField([
        *PriseEnMainAccord.REPONSE_CHOICES,
        (services.MOI_MEME, 'Valider moi-même')])
    mot = _mot(required=False, default='')


class ReferentsSerializer(s.Serializer):
    """Pour un compte (``employe``) ou un rôle à créer (``role``)."""
    employe = s.IntegerField(required=False, min_value=1)
    role = s.IntegerField(required=False, min_value=1)

    def validate(self, champs):
        if len(champs) != 1:
            raise ValidationError(
                {'detail': ["Précisez l'employé ou le rôle."]})
        return champs


class ReglageSerializer(s.Serializer):
    """Masquer ou afficher un geste ; proposer aux nouveaux comptes."""
    cle = s.SlugField(max_length=60, required=False)
    masque = s.BooleanField(required=False)
    proposer_nouveaux_comptes = s.BooleanField(required=False)

    def validate(self, attrs):
        if not attrs or ('cle' in attrs) != ('masque' in attrs):
            raise ValidationError({'detail': (
                'Envoyez `cle` avec `masque`, ou '
                '`proposer_nouveaux_comptes`.')})
        return attrs


class GestionView(APIView):
    """Socle : le droit se lit sur le compte connecté, à chaque appel."""
    permission_classes = [IsAnyRole]

    @property
    def directeur(self):
        # Le droit de gérer les comptes, relu là où il est défini.
        return all(droit().has_permission(self.request, self) for droit in (
            IsAdminOrResponsableTier, PeutGererComptes))

    def exiger_directeur(self):
        services.exiger_interrupteur(self.request.user)
        if not self.directeur:
            raise PermissionDenied()

    def corps(self, forme):
        corps = forme(data=self.request.data)
        corps.is_valid(raise_exception=True)
        return corps.validated_data

    def dossier(self, pk):
        return services.ouvrir_dossier(self.request.user, pk, self.directeur)

    def ma_reponse(self, pk):
        """La fiche de l'employé, relue en base après l'action."""
        cible, accord = services.ouvrir_dossier(
            self.request.user, pk, self.directeur, accorde=False)
        return Response(services.fiche(
            self.request.user, cible, accord,
            preuves.masques_de(cible.company)))


class SuiviView(GestionView):
    @extend_schema(responses={
        200: SUIVI, 403: REFUS_403, 404: INTROUVABLE})
    def get(self, request):
        """Les prises en main que je suis : toutes, ou celles qu'on m'a
        confiées."""
        return Response(services.suivi(request.user, self.directeur))


class ReferentsView(GestionView):
    @extend_schema(parameters=[
        OpenApiParameter('employe', int), OpenApiParameter('role', int)],
        responses={200: REFERENTS, 400: REFUS_400, 403: REFUS_403,
                   404: INTROUVABLE})
    def get(self, request):
        """Les référents que ``accord`` acceptera (Directeur)."""
        self.exiger_directeur()
        question = ReferentsSerializer(data=request.query_params.dict())
        question.is_valid(raise_exception=True)
        return Response(services.liste_referents(
            request.user.company, **question.validated_data))


class AccordView(GestionView):
    @extend_schema(request=AccordSerializer, responses=_REPONSES)
    def post(self, request, pk):
        """Accorde ou retire la prise en main d'un employé (Directeur)."""
        self.exiger_directeur()
        cible, _ = services.ouvrir_dossier(
            request.user, pk, True, accorde=False)
        services.accorder(request.user, cible, self.corps(AccordSerializer))
        return self.ma_reponse(pk)


class SaitDejaView(GestionView):
    @extend_schema(request=SaitDejaSerializer, responses=_REPONSES)
    def post(self, request, pk):
        """Marque « sait déjà » sur un geste, ou le retire."""
        cible, accord = self.dossier(pk)
        corps = self.corps(SaitDejaSerializer)
        services.changer_sait_deja(
            request.user, cible, accord, corps['cle'], corps['sait_deja'])
        return self.ma_reponse(pk)


class MotView(GestionView):
    @extend_schema(request=MotSerializer, responses=_REPONSES)
    def post(self, request, pk):
        """Laisse un mot à l'employé ; vide, il le retire."""
        _, accord = self.dossier(pk)
        services.envoyer_mot(
            request.user, accord, self.corps(MotSerializer)['mot'])
        return self.ma_reponse(pk)


class RelanceView(GestionView):
    @extend_schema(request=OuvertureSerializer, responses=_REPONSES)
    def post(self, request, pk):
        """Rappelle un geste à l'employé."""
        cible, _ = self.dossier(pk)
        services.relancer(
            request.user, cible, self.corps(OuvertureSerializer)['cle'])
        return self.ma_reponse(pk)


class ValidationView(GestionView):
    @extend_schema(request=ValidationSerializer, responses=_REPONSES)
    def post(self, request, pk):
        """Répond « vu faire » ou « pas encore », ou valide soi-même."""
        cible, _ = self.dossier(pk)
        corps = self.corps(ValidationSerializer)
        services.valider(request.user, cible, corps['decision'],
                         self.directeur, corps['mot'])
        return self.ma_reponse(pk)


class RegistreView(GestionView):
    @extend_schema(responses={
        200: REGISTRE, 403: REFUS_403, 404: INTROUVABLE})
    def get(self, request):
        """Les gestes de ma société et leur réglage (Directeur)."""
        self.exiger_directeur()
        return Response(services.registre_de(request.user.company))

    @extend_schema(request=ReglageSerializer, responses={
        200: REGISTRE, 400: REFUS_400, 403: REFUS_403, 404: INTROUVABLE})
    def patch(self, request):
        """Masque ou réaffiche un geste ; propose aux nouveaux comptes."""
        self.exiger_directeur()
        corps = self.corps(ReglageSerializer)
        services.regler(
            request.user.company, cle=corps.get('cle'),
            masque=corps.get('masque'),
            proposer=corps.get('proposer_nouveaux_comptes'))
        return self.get(request)
