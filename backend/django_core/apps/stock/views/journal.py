"""``GET stock/journal/`` — le journal des gestes et mouvements de stock.

Contrat : ``contract_samples/journal_stock.json``. Qui ouvre le stock le lit ;
un compte borné n'y voit que ses gestes et ceux de ses chantiers. Aucun prix.
``?export=xlsx`` : les mêmes lignes en Excel, sous le droit ``stock_export``.
"""
import datetime

from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.settings import api_settings
from rest_framework.views import APIView

from apps.records.storage import should_async_export
from apps.records.xlsx import build_xlsx_response
from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import LectureDuModule

from .. import selectors_journal
from ..bon_de_pose import bon_de_pose_pdf
from ..openapi_helpers import BINARY, DATE, DATE_OU_VIDE, ID_OU_VIDE, INT, PDF, XLSX, P, corps
from ..utils.params import choix_ou_400, date_ou_400, id_requete_ou_400, texte_sans_nul_ou_400

_IDS = ('produit', 'installation', 'par', 'emplacement')
_EN_TETES = ['Date', 'Genre', 'Référence', 'Article', 'Quantité', 'Unité', 'De', 'Vers', 'Chantier', 'Par', 'Note']
_GENRES_DITS = {
    'entree': 'Entrée', 'sortie': 'Sortie', 'chargement': 'Chargement', 'retour': 'Retour', 'pose': 'Pose',
    'casse': 'Casse', 'ajustement': 'Ajustement', 'annulation': 'Annulation'}

_LIEU = corps('StockJournalLieu', id=serializers.IntegerField(), nom=serializers.CharField(),
              est_camionnette=serializers.BooleanField())
_PAR = corps('StockJournalPar', id=serializers.IntegerField(), nom=serializers.CharField())
_CHANTIER = corps(
    'StockJournalChantier', id=serializers.IntegerField(), reference=serializers.CharField(),
    nom=serializers.CharField(), ville=serializers.CharField(allow_null=True),
    date_pose=serializers.DateField(allow_null=True))
_SOLDE = corps('StockJournalSolde', emplacement_id=serializers.IntegerField(),
               nom=serializers.CharField(), quantite=serializers.IntegerField())
_ARTICLE = corps(
    'StockJournalArticle', produit_id=serializers.IntegerField(), nom=serializers.CharField(),
    nom_court=serializers.CharField(),
    quantite=serializers.IntegerField(), unite=serializers.CharField(),
    en_tout=serializers.IntegerField(allow_null=True),
    soldes=serializers.ListField(child=_SOLDE),
    numeros_serie=serializers.ListField(child=serializers.CharField()))
_LIGNE = corps(
    'StockJournalLigne', cle=serializers.CharField(),
    genre=serializers.ChoiceField(choices=selectors_journal.GENRES),
    date=serializers.DateTimeField(), par=_PAR.__class__(allow_null=True),
    installation=_CHANTIER.__class__(allow_null=True), reference=serializers.CharField(allow_blank=True),
    note=serializers.CharField(allow_blank=True), de=_LIEU.__class__(allow_null=True),
    vers=_LIEU.__class__(allow_null=True), deplace=serializers.BooleanField(),
    articles=serializers.ListField(child=_ARTICLE), annulable=serializers.BooleanField(),
    annulee_par=serializers.CharField(allow_null=True),
    annule_ligne=serializers.CharField(allow_null=True), a_verifier=serializers.BooleanField())
_PAGE = corps(
    'StockJournalPage', count=serializers.IntegerField(), next=serializers.CharField(allow_null=True),
    previous=serializers.CharField(allow_null=True), results=serializers.ListField(child=_LIGNE))


def _nom(bloc):
    return bloc['nom'] if bloc else ''


def _lignes_excel(servies):
    """Une ligne Excel par article de chaque geste ou mouvement servi."""
    for ligne in servies:
        for article in ligne['articles']:
            yield [
                timezone.localtime(ligne['date']).strftime('%d/%m/%Y %H:%M'), _GENRES_DITS[ligne['genre']],
                ligne['reference'], article['nom'], article['quantite'], article['unite'], _nom(ligne['de']),
                _nom(ligne['vers']), _nom(ligne['installation']), _nom(ligne['par']), ligne['note']]


def _exporter(company, lignes):
    """Même fabrique et même seuil que l'export des mouvements. Au-delà, pas
    d'export en tâche de fond ici : on demande de resserrer les filtres."""
    if should_async_export(lignes.count()):
        raise ValidationError({'export': 'Trop de lignes à exporter : resserrez la période ou les filtres.'})
    servies = selectors_journal.lignes_du_journal(company, list(lignes))
    return build_xlsx_response(
        'journal-du-stock.xlsx', _EN_TETES, list(_lignes_excel(servies)), sheet_title='Journal du stock')


def _filtres(request):
    """Les paramètres validés : un filtre mal formé répond 400 en le nommant."""
    query = request.query_params
    filtres = {
        'genre': tuple(choix_ou_400(g.strip(), 'genre', selectors_journal.GENRES)
                       for g in (query.get('genre') or '').split(',') if g.strip()),
        'search': texte_sans_nul_ou_400(query.get('search') or '', 'search').strip(),
    }
    for nom in _IDS:
        filtres[nom] = id_requete_ou_400(request, nom)
    for nom in ('date_min', 'date_max'):
        filtres[nom] = date_ou_400(query.get(nom) or None, nom)
    return filtres


class JournalStockView(APIView):
    """Une ligne par geste ou mouvement, le plus récent d'abord."""

    permission_classes = [LectureDuModule, DroitDeLaGrille('stock_export', export=('xlsx',))]
    permission_module = 'stock'

    @extend_schema(
        parameters=[
            P('genre', desc='Un ou plusieurs genres, séparés par des virgules'),
            *(P(nom, ID_OU_VIDE) for nom in _IDS),
            P('date_min', DATE_OU_VIDE), P('date_max', DATE_OU_VIDE), P('search'),
            P('page', INT, mini=1), P('page_size', INT),
            P('export', desc='xlsx pour télécharger', enum=['xlsx']),
        ],
        responses={200: _PAGE, XLSX: BINARY})
    def get(self, request):
        lignes = selectors_journal.journal(request.user, _filtres(request))
        if choix_ou_400(request.query_params.get('export'), 'export', ('xlsx',)) == 'xlsx':
            return _exporter(request.user.company, lignes)
        pagination = api_settings.DEFAULT_PAGINATION_CLASS()
        page = pagination.paginate_queryset(lignes, request, view=self)
        servies = selectors_journal.lignes_du_journal(request.user.company, list(page))
        for ligne in servies:
            ligne['date'] = timezone.localtime(ligne['date']).isoformat(timespec='seconds')
        return pagination.get_paginated_response(servies)


def _obligatoire(valeur, nom):
    if valeur is None:
        raise ValidationError({nom: ['Paramètre obligatoire.']})
    return valeur


class BonDePoseView(APIView):
    """Le bon de pose d'un chantier pour un jour, à qui lit ces poses au journal."""

    permission_classes = [LectureDuModule]
    permission_module = 'stock'

    @extend_schema(
        parameters=[P('installation', INT, required=True, mini=1), P('date', DATE, required=True)],
        responses={PDF: BINARY})
    def get(self, request):
        installation = _obligatoire(id_requete_ou_400(request, 'installation'), 'installation')
        jour = _obligatoire(date_ou_400(request.query_params.get('date'), 'date'), 'date')
        pdf, reference = bon_de_pose_pdf(request.user, installation, datetime.date.fromisoformat(jour))
        reponse = HttpResponse(pdf, content_type='application/pdf')
        reponse['Content-Disposition'] = f'inline; filename="bon-de-pose-{reference}-{jour}.pdf"'
        return reponse
