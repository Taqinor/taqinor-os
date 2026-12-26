"""Ce que les écrans lisent en plus sur un article.

Nom court et « ne plus prévenir » (``ProfilArticle``), rangement au dépôt,
prix d'achat moyen de la fiche, et le filtre de la liste par lieu.
"""
from decimal import Decimal

from drf_spectacular.extensions import OpenApiSerializerFieldExtension
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.champs_stricts import BooleenStrict, ChaineUneLigne, entier_ou_400

from .models_gestes import ProfilArticle

NOM_COURT_MAX = 60
_CENTIME = Decimal('0.01')
_CHAMPS_ECRITS = ('nom_court', 'sans_seuil')


def _profil(produit):
    return getattr(produit, 'profil_stock', None)


def nom_court_de(produit):
    """Le nom court écrit, sinon le nom complet (jamais abrégé)."""
    profil = _profil(produit)
    return (profil.nom_court.strip() if profil else '') or produit.nom


def noms_courts(company, produit_ids):
    """``{produit_id: texte}`` en une requête, bornée à ``company``."""
    from .models import Produit
    lignes = Produit.objects.filter(company=company, pk__in=list(produit_ids)).values_list(
        'pk', 'nom', 'profil_stock__nom_court')
    return {pk: (court or '').strip() or nom for pk, nom, court in lignes}


def poser_noms_courts(company, servi):
    """Ajoute ``nom_court`` à côté de chaque ``nom`` d'article d'une réponse
    (dictionnaire portant ``produit_id``, ou sous la clé ``produit``), en une
    seule requête. ``company`` : la société ou son identifiant. Rend ``servi``."""
    articles = list(_articles_nommes(servi))
    courts = noms_courts(company, {pk for _a, pk in articles if pk}) if articles else {}
    for article, pk in articles:
        article['nom_court'] = courts.get(pk, article['nom'])
    return servi


def _articles_nommes(servi):
    """``(dictionnaire d'article, identifiant)``, à toute profondeur."""
    if isinstance(servi, list):
        for element in servi:
            yield from _articles_nommes(element)
    elif isinstance(servi, dict):
        if 'produit_id' in servi and 'nom' in servi:
            yield servi, servi['produit_id']
        for cle, valeur in servi.items():
            if cle == 'produit' and isinstance(valeur, dict) and 'nom' in valeur:
                yield valeur, valeur['id']
            else:
                yield from _articles_nommes(valeur)


def sans_seuil(produit):
    """« Ne plus prévenir » a-t-il été choisi pour cet article ?"""
    profil = _profil(produit)
    return bool(profil and profil.sans_seuil)


def lecteur_sans_seuil(company):
    """``lire(produit) -> bool`` en lot : le profil déjà chargé avec l'article,
    sinon une seule requête pour toute la société."""
    muets = []

    def lire(produit):
        if type(produit).profil_stock.is_cached(produit):
            return sans_seuil(produit)
        if not muets:
            muets.append(set(ProfilArticle.objects.filter(
                company=company, sans_seuil=True).values_list('produit_id', flat=True)))
        return produit.pk in muets[0]
    return lire


def filtrer_par_lieu(queryset, company, valeur):
    """``?emplacement=<id>`` : les articles présents (> 0) dans ce lieu.

    La quantité de chaque lieu, dépôt principal compris, est celle de
    ``stock_breakdown_map``. Lieu inconnu ou d'une autre société : 400.
    """
    from .models import EmplacementStock
    from .services import ensure_emplacements, stock_breakdown_map
    lieu = entier_ou_400(valeur, 'emplacement', mini=1)
    if lieu is None:
        return queryset
    if company is not None:
        ensure_emplacements(company)
    if not EmplacementStock.objects.filter(company=company, archived=False, pk=lieu).exists():
        raise serializers.ValidationError({'emplacement': 'Lieu inconnu.'})
    presents = [pid for pid, soldes in stock_breakdown_map(company).items()
                if any(s['emplacement_id'] == lieu and s['quantite'] > 0 for s in soldes)]
    return queryset.filter(pk__in=presents)


def ecrire_profil(produit, champs):
    """Crée ou complète le profil, dans la société de l'article."""
    if not champs:
        return
    profil, _cree = ProfilArticle.objects.update_or_create(
        produit=produit, defaults={**champs, 'company': produit.company})
    produit.profil_stock = profil


class NomCourt(ChaineUneLigne):
    """60 caractères au plus à l'écriture ; servi, c'est le nom complet à défaut."""
    default_error_messages = {'trop_long': f'{NOM_COURT_MAX} caractères au plus.'}

    def to_internal_value(self, data):
        valeur = super().to_internal_value(data)
        if len(valeur) > NOM_COURT_MAX:
            self.fail('trop_long')
        return valeur

    def get_attribute(self, instance):
        return nom_court_de(instance)


class _SchemaNomCourt(OpenApiSerializerFieldExtension):
    target_class = 'apps.stock.profil_article.NomCourt'
    priority = 1  # avant l'extension générique de ``ChaineStricte``

    def map_serializer_field(self, auto_schema, direction):
        if direction == 'response':
            return {'type': 'string'}
        return {'type': 'string', 'maxLength': NOM_COURT_MAX, 'pattern': ChaineUneLigne.motif_publie}


class SansSeuil(BooleenStrict):
    def get_attribute(self, instance):
        return sans_seuil(instance)


class ChampsProfilArticle(serializers.Serializer):
    nom_court = NomCourt(required=False, allow_blank=True)
    sans_seuil = SansSeuil(required=False)
    rangement = serializers.SerializerMethodField()
    cout_moyen = serializers.SerializerMethodField()

    def get_fields(self):
        champs = super().get_fields()
        if not self._montre_cout_moyen():
            champs.pop('cout_moyen', None)
        return champs

    def _montre_cout_moyen(self):
        """Fiche seule, et compte qui voit les prix d'achat (même garde que
        ``prix_achat``). La clé est absente, jamais à null, sinon."""
        view = self.context.get('view')
        if getattr(view, 'swagger_fake_view', False):
            return True
        user = getattr(self.context.get('request'), 'user', None)
        return (self.parent is None and getattr(view, 'action', None) == 'retrieve'
                and user is not None and getattr(user, 'can_view_buy_prices', True))

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_rangement(self, obj):
        if not hasattr(self, '_rangements'):
            from apps.installations.selectors_rangement import rangements_du_depot
            company = getattr(getattr(self.context.get('request'), 'user', None), 'company', None)
            self._rangements = rangements_du_depot(company) if company else {}
        return self._rangements.get(obj.pk)

    @extend_schema_field(serializers.DecimalField(max_digits=14, decimal_places=2, allow_null=True))
    def get_cout_moyen(self, obj):
        # Le coût de valorisation de la société, celui de l'écran de valeur du
        # stock. Sans coût connu : null, jamais un zéro.
        from .services import valuation_cost_with_source
        cout = valuation_cost_with_source(obj)[0]
        if cout is None or cout <= 0:
            return None
        return str(Decimal(cout).quantize(_CENTIME))

    def create(self, validated_data):
        champs = {k: validated_data.pop(k) for k in _CHAMPS_ECRITS if k in validated_data}
        produit = super().create(validated_data)
        ecrire_profil(produit, champs)
        return produit

    def update(self, instance, validated_data):
        champs = {k: validated_data.pop(k) for k in _CHAMPS_ECRITS if k in validated_data}
        produit = super().update(instance, validated_data)
        ecrire_profil(produit, champs)
        return produit
