"""AVIS70 — le tableau de bord du responsable des visites (lecture SEULE).

Deux routes de MODULE (comme ``ma-journee/``), montées avant le routeur :

* ``GET tableau-de-bord/?periode=30|90`` — les chiffres (contrat
  ``contract_samples/tableau_de_bord.json``) ;
* ``GET tableau-de-bord/liste/?indicateur=…&periode=…[&semaine=…][&technicien=…]``
  — les visites derrière UN chiffre (contrat ``tableau_de_bord_liste.json``).

Porte : ``visites_valider`` (le bureau d'études / responsable : c'est une vue
d'ÉQUIPE). Société : ``request.user.company`` seule, jamais lue de la requête.
Aucune écriture, aucun prix.
"""
import datetime

from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import HasPermissionOrLegacy
from core.texte_libre import LectureSansMontantMixin

from . import selectors
from .selectors_tableau import INDICATEURS_TABLEAU, PERIODES_TABLEAU, SANS_TECHNICIEN

_PERIODE = OpenApiParameter(
    'periode', {'type': 'integer', 'enum': list(PERIODES_TABLEAU)},
    OpenApiParameter.QUERY,
    description='Fenêtre en jours (30 par défaut).')


def _periode(request):
    brut = str(request.query_params.get('periode', '') or '30').strip()
    if brut not in {str(p) for p in PERIODES_TABLEAU}:
        raise ValidationError({'periode': [
            'Période inconnue. Choix possibles : '
            + ', '.join(str(p) for p in PERIODES_TABLEAU) + ' jours.']})
    return int(brut)


class TableauDeBordView(LectureSansMontantMixin, APIView):
    """Les chiffres du tableau de bord des visites de la société."""

    permission_classes = [HasPermissionOrLegacy('visites_valider')]

    @extend_schema(
        parameters=[_PERIODE],
        responses=inline_serializer(
            name='VisitesTableauDeBord',
            fields={
                'periode_jours': serializers.IntegerField(),
                'du': serializers.CharField(),
                'au': serializers.CharField(),
                'delais': serializers.ListField(child=serializers.DictField()),
                'totaux': serializers.DictField(),
                'premier_coup_pourcent': serializers.IntegerField(allow_null=True),
                'en_attente_plus_ancienne_jours': serializers.FloatField(
                    allow_null=True),
                'par_semaine': serializers.ListField(
                    child=serializers.DictField()),
                'par_technicien': serializers.ListField(
                    child=serializers.DictField()),
                'indicateurs': serializers.DictField(),
            }))
    def get(self, request):
        return Response(selectors.tableau_de_bord_visites(
            request.user.company, _periode(request)))


class TableauDeBordListeView(LectureSansMontantMixin, APIView):
    """Les visites derrière un chiffre du tableau de bord."""

    permission_classes = [HasPermissionOrLegacy('visites_valider')]

    @extend_schema(
        parameters=[
            OpenApiParameter(
                'indicateur', {'type': 'string',
                               'enum': sorted(INDICATEURS_TABLEAU)},
                OpenApiParameter.QUERY, required=True,
                description='Le chiffre cliqué.'),
            _PERIODE,
            OpenApiParameter(
                'semaine', {'type': 'string', 'format': 'date'},
                OpenApiParameter.QUERY,
                description='Un jour AAAA-MM-JJ : la semaine (lundi → dimanche) qui le contient.'),
            OpenApiParameter(
                'technicien', {'type': 'string'}, OpenApiParameter.QUERY,
                description=f'Id du technicien, ou « {SANS_TECHNICIEN} ».'),
        ],
        responses=inline_serializer(
            name='VisitesTableauDeBordListe',
            fields={
                'indicateur': serializers.CharField(),
                'titre': serializers.CharField(),
                'count': serializers.IntegerField(),
                'results': serializers.ListField(
                    child=serializers.DictField()),
            }))
    def get(self, request):
        params = request.query_params
        indicateur = str(params.get('indicateur', '')).strip()
        if indicateur not in INDICATEURS_TABLEAU:
            raise ValidationError({'indicateur': [
                'Indicateur inconnu. Choix possibles : '
                + ', '.join(sorted(INDICATEURS_TABLEAU)) + '.']})
        semaine = None
        brut = str(params.get('semaine', '') or '').strip()
        if brut:
            try:
                semaine = datetime.date.fromisoformat(brut)
            except ValueError:
                semaine = None
            if semaine is None:
                raise ValidationError({'semaine': [
                    'Date attendue au format AAAA-MM-JJ.']})
            # Tout jour désigne SA semaine : ramené au lundi.
            semaine -= datetime.timedelta(days=semaine.weekday())
        technicien = str(params.get('technicien', '') or '').strip() or None
        if technicien not in (None, SANS_TECHNICIEN):
            if not technicien.isdigit() or int(technicien) > 2 ** 31 - 1:
                raise ValidationError({'technicien': [
                    f'Id de technicien ou « {SANS_TECHNICIEN} » attendu.']})
            technicien = int(technicien)
        return Response(selectors.liste_tableau_de_bord(
            request.user.company, _periode(request), indicateur,
            semaine=semaine, technicien=technicien))
