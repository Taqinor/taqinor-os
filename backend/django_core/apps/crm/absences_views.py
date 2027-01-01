"""Les routes des absences (L5S-082, L5S-083, L5S-172), sous
``relance-etapes/absences/`` ; les règles vivent dans ``absence_declaree``."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin
from core.champs_stricts import EntierStrict

from . import absence_declaree as regles
from . import schema_docs as sd
from .models import PeriodeAbsence


def _identifiant(**options):
    return EntierStrict(min_value=1, max_value=10 ** 18 - 1, **options)


class AbsenceEtapeATraiterSerializer(serializers.Serializer):
    etape = serializers.IntegerField()
    lead = serializers.IntegerField()
    nom = serializers.CharField()
    libelle = serializers.CharField()
    canal = serializers.CharField()
    due_date = serializers.DateField()
    rappel_promis = serializers.BooleanField()
    raison = serializers.ChoiceField(
        choices=[regles.RAPPEL_PROMIS, regles.VISITE])


class AbsenceServieSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    utilisateur = serializers.IntegerField(allow_null=True)
    utilisateur_nom = serializers.CharField(allow_null=True)
    date_debut = serializers.DateField()
    date_fin = serializers.DateField()
    motif = serializers.CharField()
    motif_libelle = serializers.CharField()
    remplacant = serializers.IntegerField(allow_null=True)
    remplacant_nom = serializers.CharField(allow_null=True)


class AbsenceDemandeSerializer(serializers.Serializer):
    """Le corps de la déclaration ; la société et l'auteur viennent du compte."""
    utilisateur = _identifiant()
    date_debut = serializers.DateField()
    date_fin = serializers.DateField()
    motif = serializers.RegexField(
        rf'^({"|".join(PeriodeAbsence.Motif.values)})$', required=False,
        error_messages={'invalid': '« Motif » : choisissez dans la liste.'})
    remplacant = _identifiant(required=False, allow_null=True)
    reporter_au_retour = serializers.BooleanField(required=False)


class AbsenceApercuDemandeSerializer(serializers.Serializer):
    utilisateur = serializers.IntegerField(min_value=1, max_value=10 ** 18 - 1)
    date_debut = serializers.DateField()
    date_fin = serializers.DateField()


class AbsencesActionsMixin:
    """Les absences : liste, aperçu, déclaration, retrait. La liste, seule
    lecture d'une action qui écrit aussi, s'ouvre sur ``crm_voir`` dans
    ``RelanceEtapeViewSet.get_permissions``."""

    @extend_schema(methods=['GET'], responses=inline_serializer('CrmAbsences', {
        'absences': AbsenceServieSerializer(many=True)}))
    @extend_schema(methods=['POST'], request=AbsenceDemandeSerializer, responses={
        201: inline_serializer('CrmAbsenceDeclaree', {
            'absence': AbsenceServieSerializer(), 'etapes_reportees': serializers.IntegerField(),
            'a_traiter': AbsenceEtapeATraiterSerializer(many=True)})})
    @action(detail=False, methods=['get', 'post'], url_path='absences',
            permission_classes=[IsResponsableOrAdmin,
                                DroitDeLaGrille('crm_modifier')])
    def absences(self, request):
        """``GET`` : les absences en cours ou à venir (contrat
        ``absences.json``). ``POST`` : en déclarer une."""
        if request.method == 'GET':
            return Response({'absences': regles.absences_a_venir(request.user)})
        demande = AbsenceDemandeSerializer(data=request.data)
        if not demande.is_valid():
            return Response({'erreurs': demande.errors},
                            status=status.HTTP_400_BAD_REQUEST)
        voulu = demande.validated_data
        periode, reportees, a_traiter = regles.declarer(
            request.user,
            regles.personne_geree(request.user, voulu['utilisateur']),
            voulu['date_debut'], voulu['date_fin'],
            motif=voulu.get('motif', PeriodeAbsence.Motif.CONGE),
            remplacant_id=voulu.get('remplacant'),
            reporter_au_retour=voulu.get('reporter_au_retour', False))
        return Response({
            'absence': regles.servir(periode), 'etapes_reportees': reportees,
            'a_traiter': a_traiter}, status=status.HTTP_201_CREATED)

    @extend_schema(
        parameters=[sd.param('utilisateur', {'type': 'integer', 'minimum': 1,
                                             'maximum': 10 ** 18 - 1},
                             required=True, description='La personne absente.'),
                    sd.param('date_debut', OpenApiTypes.DATE, required=True),
                    sd.param('date_fin', OpenApiTypes.DATE, required=True)],
        responses=inline_serializer('CrmAbsenceApercu', {
            'utilisateur': serializers.IntegerField(),
            'date_debut': serializers.DateField(),
            'date_fin': serializers.DateField(),
            'retour_le': serializers.DateField(),
            'rappels_promis': serializers.IntegerField(),
            'autres_etapes': serializers.IntegerField(),
            'etapes_deplacables': serializers.IntegerField(),
            'a_traiter': AbsenceEtapeATraiterSerializer(many=True)}))
    @action(detail=False, methods=['get'], url_path='absences/apercu',
            permission_classes=[DroitDeLaGrille('crm_voir')])
    def absences_apercu(self, request):
        """Ce qui tombe pendant deux dates. LECTURE PURE."""
        demande = AbsenceApercuDemandeSerializer(data=request.query_params)
        if not demande.is_valid():
            return Response({'erreurs': demande.errors},
                            status=status.HTTP_400_BAD_REQUEST)
        voulu = demande.validated_data
        personne = regles.personne_geree(request.user, voulu['utilisateur'])
        regles.controler_dates(voulu['date_debut'], voulu['date_fin'])
        return Response(regles.ce_qui_tombe(
            request.user, personne,
            voulu['date_debut'], voulu['date_fin']))

    @extend_schema(request=None, responses={204: None})
    @action(detail=False, methods=['delete'],
            url_path=r'absences/(?P<absence_id>[0-9]{1,18})',
            permission_classes=[IsResponsableOrAdmin,
                                DroitDeLaGrille('crm_modifier')])
    def absence_retirer(self, request, absence_id=None):
        """Retire une absence en cours ou à venir ; 404 hors de portée."""
        if regles.retirer(request.user, int(absence_id)) is None:
            raise NotFound('Absence introuvable.')
        return Response(status=status.HTTP_204_NO_CONTENT)
