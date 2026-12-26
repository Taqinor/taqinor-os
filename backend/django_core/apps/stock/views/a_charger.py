"""La liste de chargement d'un chantier et la marque « prêt » partagée.

Contrat : ``contract_samples/a_charger.json``. Le magasinier voit tous les
chantiers ; le technicien le sien seulement. Aucun stock ne bouge, aucun prix.
"""
from django.http import Http404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.installations.selectors import installation_scoped
from apps.installations.selectors_portee import chantiers_du_compte
from authentication.permissions import IsAnyRole
from core.conflit_etat import ConflitEtat
from core.idempotency import IdempotentCreateMixin
from core.permissions import _user_has_or_legacy

from .. import selectors_a_charger
from ..droits_magasin import REFUS_HORS_DE_SON_CHANTIER, gere_le_magasin
from ..models_gestes import PreparationChargement
from ..openapi_helpers import ID_ENTIER, INT, P, corps, detail_reponse
from ..selectors import produits_qs
from ..utils.params import corps_objet, id_requete_ou_400, types_corps_ou_400

_ID = {'min_value': ID_ENTIER['minimum'], 'max_value': ID_ENTIER['maximum']}
DROITS_DE_POSE = ('intervention_gerer', 'installation_gerer')

_LIGNE = inline_serializer('StockACharger_Ligne', {
    'produit_id': serializers.IntegerField(),
    'nom': serializers.CharField(),
    'sku': serializers.CharField(allow_blank=True),
    'unite': serializers.CharField(),
    'besoin': serializers.IntegerField(),
    'deja_charge': serializers.IntegerField(),
    'quantite': serializers.IntegerField(),
    'au_depot': serializers.IntegerField(),
    'reste_au_depot_apres': serializers.IntegerField(),
    'manque': serializers.IntegerField(),
    'pret': serializers.BooleanField(),
    'pret_par': serializers.CharField(allow_null=True),
    'numeros_serie': serializers.ListField(child=serializers.CharField()),
}, many=True)
_LISTE = inline_serializer('StockACharger', {
    'installation': inline_serializer('StockACharger_Chantier', {
        'id': serializers.IntegerField(),
        'reference': serializers.CharField(),
        'nom': serializers.CharField(),
        'ville': serializers.CharField(allow_null=True),
        'date_pose': serializers.DateField(allow_null=True),
    }),
    'equipe': serializers.CharField(allow_null=True),
    'camionnette': inline_serializer('StockACharger_Lieu', {
        'id': serializers.IntegerField(),
        'nom': serializers.CharField(),
        'est_camionnette': serializers.BooleanField(),
    }, allow_null=True),
    'camionnette_raison': serializers.ChoiceField(choices=['aucune', 'plusieurs'], allow_null=True),
    'commence_par': serializers.CharField(allow_null=True),
    'articles_total': serializers.IntegerField(),
    'articles_prets': serializers.IntegerField(),
    'charge': serializers.BooleanField(),
    'lignes': _LIGNE,
})
_REFUS = detail_reponse('StockAChargerRefus')


def _chantier_autorise(user, pk):
    """Le chantier ``pk`` : 404 hors de la société, 403 hors de SON chantier."""
    chantier = installation_scoped(user.company, pk) if user.company_id else None
    if chantier is None:
        raise Http404
    if gere_le_magasin(user):
        return chantier
    societe = type(chantier).objects.filter(company=user.company)
    if (any(_user_has_or_legacy(user, code) for code in DROITS_DE_POSE)
            and chantiers_du_compte(societe, user).filter(pk=chantier.pk).exists()):
        return chantier
    raise PermissionDenied(REFUS_HORS_DE_SON_CHANTIER)


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class AChargerView(APIView):
    """``GET stock/gestes/a-charger/?installation=<id>`` — la liste d'un chantier."""

    permission_classes = [IsAnyRole]
    http_method_names = ['get', 'head', 'options']

    @extend_schema(parameters=[P('installation', INT, required=True, desc='Chantier',
                                 mini=ID_ENTIER['minimum'], maxi=ID_ENTIER['maximum'])],
                   responses={200: _LISTE, 400: _REFUS, 403: _REFUS, 404: _REFUS})
    def get(self, request):
        pk = id_requete_ou_400(request, 'installation')
        if pk is None:
            raise ValidationError({'installation': ['Ce champ est obligatoire.']})
        chantier = _chantier_autorise(request.user, pk)
        return Response(selectors_a_charger.liste_a_charger(
            request.user.company, chantier, request.user))


def _corps_preparer(request):
    donnees = corps_objet(request)
    types_corps_ou_400(donnees, ids=('installation', 'produit'), nuls=())
    erreurs = {nom: ['Ce champ est obligatoire.']
               for nom in ('installation', 'produit', 'pret') if donnees.get(nom) is None}
    if 'pret' not in erreurs and not isinstance(donnees['pret'], bool):
        erreurs['pret'] = ['Booléen attendu (true/false).']
    if erreurs:
        raise ValidationError(erreurs)
    return donnees['installation'], donnees['produit'], donnees['pret']


class PreparerChargementView(IdempotentCreateMixin, APIView):
    """``POST stock/gestes/preparer/`` — pose ou retire la marque « prêt »."""

    permission_classes = [IsAnyRole]
    parser_classes = [JSONParser]
    http_method_names = ['post', 'options']

    @extend_schema(
        request=corps('StockPreparerCorps',
                      installation=serializers.IntegerField(**_ID),
                      produit=serializers.IntegerField(**_ID),
                      pret=serializers.BooleanField()),
        responses={200: _LISTE, 400: _REFUS, 403: _REFUS, 404: _REFUS, 409: _REFUS})
    def post(self, request):
        return self._avec_idempotence(request, lambda: self._marquer(request))

    def _marquer(self, request):
        installation_id, produit_id, pret = _corps_preparer(request)
        company = request.user.company
        chantier = _chantier_autorise(request.user, installation_id)
        if not produits_qs(company).filter(pk=produit_id).exists():
            raise Http404
        if chantier.annule or chantier.canonical_statut(chantier.statut) == chantier.Statut.CLOTURE:
            raise ConflitEtat('Ce chantier est annulé ou clôturé : sa liste ne se prépare plus.')
        if pret:
            PreparationChargement.objects.get_or_create(
                company=company, installation=chantier, produit_id=produit_id,
                defaults={'par': request.user})
        else:
            PreparationChargement.objects.filter(
                company=company, installation=chantier, produit_id=produit_id).delete()
        return Response(selectors_a_charger.liste_a_charger(company, chantier, request.user))
