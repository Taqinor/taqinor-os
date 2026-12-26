"""``GET stock/journal/`` — le journal des gestes et mouvements de stock.

Contrat : ``contract_samples/journal_stock.json``. Qui ouvre le stock le lit ;
un compte borné n'y voit que ses gestes et ceux de ses chantiers. Aucun prix.
"""
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView

from authentication.permissions import LectureDuModule

from .. import selectors_journal
from ..openapi_helpers import DATE_OU_VIDE, ID_OU_VIDE, P, choix_ou_vide, corps
from ..utils.params import choix_ou_400, date_ou_400, id_requete_ou_400, texte_sans_nul_ou_400

_IDS = ('produit', 'installation', 'par', 'emplacement')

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


def _filtres(request):
    """Les paramètres validés : un filtre mal formé répond 400 en le nommant."""
    query = request.query_params
    filtres = {
        'genre': choix_ou_400(query.get('genre'), 'genre', selectors_journal.GENRES),
        'search': texte_sans_nul_ou_400(query.get('search') or '', 'search').strip(),
    }
    for nom in _IDS:
        filtres[nom] = id_requete_ou_400(request, nom)
    for nom in ('date_min', 'date_max'):
        filtres[nom] = date_ou_400(query.get(nom) or None, nom)
    return filtres


class JournalStockView(GenericAPIView):
    """Une ligne par geste ou mouvement, le plus récent d'abord."""

    permission_classes = [LectureDuModule]
    permission_module = 'stock'

    @extend_schema(
        parameters=[
            P('genre', choix_ou_vide(selectors_journal.GENRES)),
            *(P(nom, ID_OU_VIDE) for nom in _IDS),
            P('date_min', DATE_OU_VIDE), P('date_max', DATE_OU_VIDE), P('search'),
        ],
        responses={200: _PAGE})
    def get(self, request):
        lignes = selectors_journal.journal(request.user, _filtres(request))
        page = self.paginate_queryset(lignes)
        servies = selectors_journal.lignes_du_journal(request.user.company, list(page))
        for ligne in servies:
            ligne['date'] = timezone.localtime(ligne['date']).isoformat(timespec='seconds')
        return self.get_paginated_response(servies)
