"""Le corps d'un geste, lu strictement et publié au schéma (L5 Stock, D8)."""
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.fields import empty

from core.champs_stricts import QUANTITE_MAX, ChaineStricte, ChaineUneLigne
from core.refus_numero import NumeroRefuse

from .openapi_helpers import corps
from .utils.params import ID_MAX, corps_objet, types_corps_ou_400

_ID = {'min_value': 1, 'max_value': ID_MAX}
_LIEN = {**_ID, 'required': False, 'allow_null': True}
SERIE_MAX = 100


def _texte(maxi):
    return ChaineStricte(required=False, allow_blank=True, max_length=maxi)


def _series():
    return serializers.ListField(required=False, child=ChaineStricte(max_length=SERIE_MAX))


# Une seule CLASSE par nom publié ; chaque emploi en prend une instance.
_lieu = type(corps('GesteLieu', id=serializers.IntegerField(), nom=serializers.CharField(),
                   est_camionnette=serializers.BooleanField()))


CHARGER = corps(
    'GesteChargerCorps', destination=serializers.IntegerField(**_ID), source=serializers.IntegerField(**_LIEN),
    installation=serializers.IntegerField(**_LIEN), intervention=serializers.IntegerField(**_LIEN),
    remis_a=_texte(150), note=_texte(2000), accepter_depassement=serializers.BooleanField(required=False),
    lignes=serializers.ListField(min_length=1, child=corps(
        'GesteChargerLigne', produit=serializers.IntegerField(**_ID),
        quantite=serializers.IntegerField(min_value=1, max_value=QUANTITE_MAX),
        numeros_serie=_series())))

RENDRE = corps(
    'GesteRendreCorps', source=serializers.IntegerField(**_ID), destination=serializers.IntegerField(**_LIEN),
    installation=serializers.IntegerField(**_LIEN), note=_texte(2000),
    accepter_depassement=serializers.BooleanField(required=False),
    lignes=serializers.ListField(min_length=1, child=corps(
        'GesteRendreLigne', produit=serializers.IntegerField(**_ID),
        quantite=serializers.IntegerField(min_value=1, max_value=QUANTITE_MAX),
        etat=serializers.ChoiceField(choices=['bon', 'abime'], required=False), note=_texte(255),
        numeros_serie=_series())))

SORTIR = corps(
    'SortieGroupeeCorps', source=serializers.IntegerField(**_LIEN), installation=serializers.IntegerField(**_LIEN),
    note=_texte(2000), accepter_depassement=serializers.BooleanField(required=False),
    lignes=serializers.ListField(min_length=1, child=corps(
        'SortieGroupeeLigne', produit=serializers.IntegerField(**_ID),
        quantite=serializers.IntegerField(min_value=1, max_value=QUANTITE_MAX), numeros_serie=_series())))

ECHANGER_NUMERO = corps(
    'EchangeNumeroCorps', installation=serializers.IntegerField(**_ID), produit=serializers.IntegerField(**_ID),
    numero_promis=ChaineUneLigne(max_length=SERIE_MAX), numero=ChaineUneLigne(max_length=SERIE_MAX))

BILAN = corps(
    'BilanChantier', installation=serializers.DictField(), pose_dite=serializers.BooleanField(),
    lignes=serializers.ListField(child=corps(
        'BilanChantierLigne', produit_id=serializers.IntegerField(), nom=serializers.CharField(),
        nom_court=serializers.CharField(),
        sku=serializers.CharField(allow_null=True), unite=serializers.CharField(),
        charge=serializers.IntegerField(), pose=serializers.IntegerField(), rendu=serializers.IntegerField(),
        a_rendre=serializers.IntegerField(), emplacement=_lieu())))

VIDE = corps('AnnulationCorps')

GESTE = corps(
    'GesteStockServi', id=serializers.IntegerField(),
    type=serializers.ChoiceField(choices=['chargement', 'retour', 'annulation']),
    reference=serializers.CharField(), date=serializers.DateTimeField(),
    par=serializers.DictField(allow_null=True), source=_lieu(), destination=_lieu(),
    installation=serializers.DictField(allow_null=True), remis_a=serializers.CharField(allow_blank=True),
    note=serializers.CharField(allow_blank=True), lignes=serializers.ListField(child=serializers.DictField()),
    annulable=serializers.BooleanField(), annule_par_geste_id=serializers.IntegerField(allow_null=True),
    annule_geste_id=serializers.IntegerField(allow_null=True), annule_le=serializers.DateTimeField(allow_null=True),
    a_verifier=serializers.IntegerField())


def lire_corps(request, exige):
    """Les champs communs (``exige`` : le lieu à nommer) ; toute valeur mal formée → 400 qui nomme le champ."""
    from apps.installations.selectors import installation_scoped, intervention_scoped
    donnees, company = corps_objet(request), request.user.company
    types_corps_ou_400(
        donnees, textes=('remis_a', 'note'), ids=('source', 'destination', 'installation', 'intervention'),
        nuls=('source', 'destination', 'installation', 'intervention'), longueurs={'remis_a': 150, 'note': 2000})
    if donnees.get(exige) is None:
        raise ValidationError({exige: ['Choisissez la camionnette.']})
    if not isinstance(donnees.get('accepter_depassement', False), bool):
        raise ValidationError({'accepter_depassement': ['Booléen attendu (true/false).']})
    lu = {'note': (donnees.get('note') or '').strip(), 'lignes': _lignes(donnees.get('lignes')),
          'accepter_depassement': donnees.get('accepter_depassement', False),
          'source': _emplacement(company, donnees, 'source'),
          'destination': _emplacement(company, donnees, 'destination'),
          'installation': _lie(company, donnees, 'installation', installation_scoped, 'Chantier inconnu.')}
    intervention = _lie(company, donnees, 'intervention', intervention_scoped, 'Intervention inconnue.')
    if intervention is not None:
        lu['installation'] = lu['installation'] or intervention.installation
        if lu['installation'] != intervention.installation:
            raise ValidationError({'intervention': ['Cette intervention est celle d’un autre chantier.']})
    return lu, intervention, (donnees.get('remis_a') or '').strip()


def lire_sortie(request):
    """Le corps d'une sortie de plusieurs articles ; ``source`` vide = le dépôt principal."""
    from apps.installations.selectors import installation_scoped
    donnees, company = corps_objet(request), request.user.company
    types_corps_ou_400(donnees, textes=('note',), ids=('source', 'installation'),
                       nuls=('source', 'installation'), longueurs={'note': 2000})
    if not isinstance(donnees.get('accepter_depassement', False), bool):
        raise ValidationError({'accepter_depassement': ['Booléen attendu (true/false).']})
    return {'note': (donnees.get('note') or '').strip(), 'lignes': _lignes(donnees.get('lignes')),
            'accepter_depassement': donnees.get('accepter_depassement', False),
            'source': _emplacement(company, donnees, 'source'),
            'installation': _lie(company, donnees, 'installation', installation_scoped, 'Chantier inconnu.')}


def lire_echange(request):
    """Le corps d'un échange de numéro : les quatre champs, tous obligatoires."""
    donnees = corps_objet(request)
    types_corps_ou_400(donnees, ids=('installation', 'produit'), nuls=())
    lu, erreurs = {}, {}
    for nom in ('installation', 'produit'):
        lu[nom] = donnees.get(nom)
        if lu[nom] is None:
            erreurs[nom] = ['Ce champ est obligatoire.']
    for nom in ('numero_promis', 'numero'):
        try:
            lu[nom] = ChaineUneLigne(max_length=SERIE_MAX).run_validation(donnees.get(nom, empty))
        except ValidationError as refus:
            erreurs[nom] = refus.detail
    if erreurs:
        raise ValidationError(erreurs)
    return lu


def _lie(company, donnees, nom, lecteur, message):
    if donnees.get(nom) is None:
        return None
    objet = lecteur(company, donnees[nom])
    if objet is None:
        raise ValidationError({nom: [message]})
    return objet


def _emplacement(company, donnees, nom):
    """Le lieu nommé ; ``null`` = le dépôt principal."""
    from .models import EmplacementStock
    from .services import ensure_emplacements
    ensure_emplacements(company)
    lieux = EmplacementStock.objects.filter(company=company, archived=False)
    if donnees.get(nom) is None:
        return lieux.get(is_principal=True)
    return _lie(company, donnees, nom, lambda _c, pk: lieux.filter(pk=pk).first(), 'Lieu inconnu.')


def _lignes(lignes):
    if not isinstance(lignes, list) or not lignes or not all(isinstance(ligne, dict) for ligne in lignes):
        raise ValidationError({'lignes': ['Au moins un article attendu.']})
    lues = [_ligne(ligne) for ligne in lignes]
    cites = [(ligne['produit'], numero) for ligne in lues for numero in ligne['numeros_serie']]
    double = next((cite for rang, cite in enumerate(cites) if cite in cites[:rang]), None)
    if double:
        raise NumeroRefuse('numeros_serie', 'Un même numéro est cité deux fois.', *double)
    return lues


def _ligne(ligne):
    types_corps_ou_400(ligne, textes=('etat', 'note'), entiers=('quantite',), ids=('produit',),
                       nuls=(), longueurs={'note': 255})
    if ligne.get('produit') is None:
        raise ValidationError({'produit': ['Ce champ est obligatoire.']})
    if not 1 <= (ligne.get('quantite') or 0) <= QUANTITE_MAX:
        raise ValidationError({'quantite': [f'Quantité entière de 1 à {QUANTITE_MAX} attendue.']})
    if ligne.get('etat', 'bon') not in ('bon', 'abime'):
        raise ValidationError({'etat': ['Valeur attendue : bon, abime.']})
    series = ligne.get('numeros_serie', [])
    if not isinstance(series, list) or not all(
            isinstance(s, str) and s.strip() and len(s) <= SERIE_MAX and '\x00' not in s for s in series):
        raise ValidationError({'numeros_serie': ['Liste de numéros attendue.']})
    if len(series) > ligne['quantite']:
        raise NumeroRefuse('numeros_serie', 'Plus de numéros que la quantité.',
                           ligne['produit'], series[ligne['quantite']].strip())
    return {'produit': ligne['produit'], 'quantite': ligne['quantite'], 'etat': ligne.get('etat', 'bon'),
            'note': ligne.get('note', '').strip(), 'numeros_serie': [s.strip() for s in series]}
