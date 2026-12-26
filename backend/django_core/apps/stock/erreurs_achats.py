"""ENF11 (achats) — refus MÉTIER des écritures d'achats, avec leur vrai statut.

Un refus qui dépend de l'ÉTAT des données (fournisseur bloqué, BCF encore en
brouillon, facture en exception, solde dépassé…) n'est pas une entrée mal
formée : le corps était conforme au schéma, c'est la situation qui s'oppose.
Il répond donc 409 (état nommé dans le message), et une référence qui ne
résout rien (aucun fournisseur trouvé pour le document, BCF absent) répond 404 —
jamais un 400 « corps invalide » que le schéma ne permettait pas d'éviter.

``IntrouvableMetier`` et ``EtatIncompatible`` sont des ``ValueError`` (les appelants historiques qui
attrapent ``ValueError`` continuent de fonctionner) que les vues traduisent en
404 / 409 ; ``ConflitEtat`` est une exception DRF (409) levable depuis un
serializer, là où un ``ValidationError`` donnerait un 400.
"""
from contextlib import contextmanager
from decimal import Decimal

from django.db import DataError, transaction
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound, ValidationError

from core.champs_stricts import IdInconnu404Mixin, _ids_inconnus_seulement
from core.conflit_etat import ConflitEtat as _ConflitEtatCoeur
from core.refus_numero import NumeroPris

#: SQLSTATE Postgres « numeric value out of range » (psycopg2 ``pgcode``).
_SQLSTATE_HORS_PLAGE = '22003'


class IntrouvableMetier(ValueError):
    """Une référence métier ne résout rien (fournisseur, bon de commande…)."""


class EtatIncompatible(ValueError):
    """L'état courant des données refuse l'opération (traduit en 409)."""


class NumeroDejaPris(EtatIncompatible):
    """``EtatIncompatible`` qui vise un numéro : ``produit`` et ``numero``."""

    def __init__(self, phrase, produit, numero):
        super().__init__(phrase)
        self.vise = {'produit': produit, 'numero': numero}


def corps_du_refus(exc):
    """Le corps HTTP d'un refus de service rendu par une vue."""
    return {'detail': str(exc), **getattr(exc, 'vise', {})}


def statut_refus_metier(exc):
    """Statut HTTP d'un ``ValueError`` de service : ``IntrouvableMetier`` →
    404, ``EtatIncompatible`` → 409, toute autre forme (entrée illisible) → 400."""
    if isinstance(exc, IntrouvableMetier):
        return status.HTTP_404_NOT_FOUND
    if isinstance(exc, EtatIncompatible):
        return status.HTTP_409_CONFLICT
    return status.HTTP_400_BAD_REQUEST


class ConflitEtat(_ConflitEtatCoeur):
    """409 — l'état courant des données s'oppose à l'écriture demandée.

    Hérite de ``core.conflit_etat.ConflitEtat`` pour que l'enveloppe d'erreur
    porte ``error.code: state_conflict`` (ERR-ACVI-CODE-STATE-CONFLICT : une
    classe sœur tombait sur ``api_error``). Constructeur DRF d'origine gardé :
    le corps des refus par champ reste inchangé.
    """

    __init__ = APIException.__init__


class NumeroPrisAuStock(NumeroPris, ConflitEtat):
    """Le même refus, levé en 409 : reste un ``ConflitEtat`` du stock."""


class IdInconnu404LignesMixin(IdInconnu404Mixin):
    """``IdInconnu404Mixin`` étendu aux lignes IMBRIQUÉES (ENF11, réception) :
    ``lignes[].ligne_commande`` inconnu (``0`` compris) répond 404 comme une
    clé de premier niveau — même corps DRF. Toute autre erreur garde le 400."""

    def is_valid(self, *, raise_exception=False):
        valide = super().is_valid(raise_exception=False)
        if valide or not raise_exception:
            return valide
        if self._ligne_commande_inconnue_seulement():
            raise NotFound(self.errors)
        if _ids_inconnus_seulement(self.errors, self.fields):
            raise NotFound(self.errors)
        raise ValidationError(self.errors)

    def _ligne_commande_inconnue_seulement(self):
        erreurs = self.errors
        lignes = erreurs.get('lignes') if isinstance(erreurs, dict) else None
        if not isinstance(lignes, list) or not all(
                isinstance(e, dict) for e in lignes):
            return False
        inconnues = 0
        for erreur in lignes:
            if not erreur:
                continue
            details = erreur.get('ligne_commande')
            if set(erreur) != {'ligne_commande'} or not isinstance(
                    details, list) or any(
                    getattr(d, 'code', None) != 'does_not_exist'
                    for d in details):
                return False
            inconnues += 1
        reste = {nom: v for nom, v in erreurs.items() if nom != 'lignes'}
        return bool(inconnues) and (
            not reste or _ids_inconnus_seulement(reste, self.fields))


_MESSAGE_COMPTEUR = (
    'Quantité impossible à enregistrer : le stock du produit ou du '
    'casier dépasserait la capacité de son compteur.')


@contextmanager
def debordement_compteur_en_409(message=_MESSAGE_COMPTEUR):
    """CI #997 fuzz (3) — écriture de stock dans un point de sauvegarde : un
    compteur entier (``quantite_stock``, casier, emplacement) qui DÉBORDERAIT
    sa colonne (SQLSTATE 22003) répond 409 nommé — c'est le niveau déjà
    enregistré qui s'oppose, le corps était conforme — au lieu d'un 500. Rien
    n'est écrit (point de sauvegarde annulé). Toute autre erreur base remonte
    telle quelle."""
    try:
        with transaction.atomic():
            yield
    except DataError as exc:
        cause = exc.__cause__
        if (getattr(cause, 'pgcode', None) or getattr(cause, 'sqlstate', None)) != _SQLSTATE_HORS_PLAGE:
            raise
        raise ConflitEtat(message)


#: Plus grand total de ligne / de document que ``total_achat`` sait servir
#: (``DecimalField(max_digits=14, decimal_places=2)``).
PLAFOND_MONTANT = Decimal('999999999999.99')
#: Plus grand prix unitaire d'une colonne ``max_digits=10, decimal_places=2``.
PLAFOND_PRIX = Decimal('99999999.99')

MESSAGE_CAPACITE = (
    'Montants hors capacité : le total d’une ligne ou du bon de commande '
    'dépasserait 999 999 999 999,99 (quantité × prix d’achat).')


def refus_corps_ou_etat(erreur, *, du_corps):
    """api-fuzz stock (vague 8) — une règle croisée violée par le CORPS seul
    (règle publiée au schéma) est un 400 ; la même règle violée par une
    valeur RELUE sur l'enregistrement (PATCH partiel) est un refus d'état 409."""
    raise (ValidationError(erreur) if du_corps else ConflitEtat(erreur))


def delta_revalorisation_borne(ancien_cout, delta):
    """api-fuzz stock (vague 8) — ``delta`` (écart × stock ENREGISTRÉ) d'une
    revalorisation, ou ``EtatIncompatible`` (409) s'il dépasse
    ``delta_valeur`` numeric(14,2) — ou le coût moyen actuel
    ``ancien_cout`` numeric(10,2) — au lieu d'un 500 « numeric overflow »."""
    if abs(delta) > PLAFOND_MONTANT or abs(Decimal(ancien_cout)) > PLAFOND_PRIX:
        raise EtatIncompatible(
            'Revalorisation hors capacité : le coût moyen actuel ou l’écart de '
            'valeur (nouveau coût − ancien coût) × quantité en stock dépasse '
            'ce que le document peut enregistrer.')
    return delta


def controler_capacite_montants(lignes):
    """``lignes`` : couples ``(quantité, prix unitaire MAD)``. Lève
    ``ConflitEtat`` (409) si un prix, un total de ligne ou le total du
    document dépasse sa colonne."""
    total = Decimal('0')
    for quantite, prix in lignes:
        prix = abs(Decimal(prix or 0))
        montant = abs(int(quantite or 0)) * prix
        if prix > PLAFOND_PRIX or montant > PLAFOND_MONTANT:
            raise ConflitEtat(MESSAGE_CAPACITE)
        total += montant
    if total > PLAFOND_MONTANT:
        raise ConflitEtat(MESSAGE_CAPACITE)


def controler_capacite_bcf(bon):
    """Même contrôle sur les lignes DÉJÀ écrites d'un BCF (après révision)."""
    controler_capacite_montants(
        (ligne.quantite, ligne.prix_achat_unitaire) for ligne in bon.lignes.all())


class CapaciteMontantsBcfMixin:
    """Mixin de ``BonCommandeFournisseurSerializer`` : refuse (409) des lignes
    dont le prix converti ou le total ne tiendrait pas en base, AVANT toute
    écriture. À placer AVANT ``serializers.ModelSerializer``."""

    #: Champs d'une ligne existante repris quand ils ne sont pas transmis
    #: (même liste que ``_upsert_lignes``).
    _CHAMPS_CAPACITE = ('quantite', 'prix_achat_unitaire', 'prix_achat_unitaire_devise')

    def validate(self, attrs):
        attrs = super().validate(attrs)
        lignes = attrs.get('lignes')
        if not lignes:
            return attrs
        from .services import apply_devise_ligne_bcf
        instance = getattr(self, 'instance', None)
        devise = attrs.get('devise', getattr(instance, 'devise', None))
        taux = attrs.get('taux_change', getattr(instance, 'taux_change', None))
        existantes = ({ligne.id: ligne for ligne in instance.lignes.all()}
                      if instance is not None else {})
        montants = []
        for data in lignes:
            base = existantes.get(data.get('id'))
            fusion = {champ: data.get(champ, getattr(base, champ, None))
                      for champ in self._CHAMPS_CAPACITE}
            apply_devise_ligne_bcf(fusion, devise, taux)
            montants.append((fusion['quantite'], fusion['prix_achat_unitaire']))
        controler_capacite_montants(montants)
        return attrs


MESSAGE_CAPACITE_FACTURE = (
    'Montant hors capacité : la contre-valeur MAD du TTC (montant en devise '
    '× taux de change) dépasserait 999 999 999 999,99.')


class CapaciteMontantsFactureMixin:
    """Mixin de ``FactureFournisseurSerializer`` (api-fuzz-full 27/10) : la
    contre-valeur MAD dérivée (``montant_ttc_devise`` × ``taux_change``,
    XPUR3) qui ne tiendrait pas dans ``montant_ttc`` répond 409 AVANT toute
    écriture — règle à deux champs que OpenAPI 3.0 ne sait pas publier —
    au lieu d'un 500 « numeric field overflow ». À placer AVANT
    ``serializers.ModelSerializer``."""

    _CHAMPS_DEVISE = ('montant_ttc_devise', 'devise', 'taux_change')

    def validate(self, attrs):
        attrs = super().validate(attrs)
        instance = getattr(self, 'instance', None)
        if instance is not None and not set(self._CHAMPS_DEVISE) & set(attrs):
            return attrs
        from .services import apply_devise_facture
        mad = apply_devise_facture(*(
            attrs.get(champ, getattr(instance, champ, None))
            for champ in self._CHAMPS_DEVISE))
        if mad is not None and abs(mad) > PLAFOND_MONTANT:
            raise ConflitEtat({'montant_ttc_devise': [MESSAGE_CAPACITE_FACTURE]})
        if mad is not None:  # AAPV44 — HT et TVA convertis au même taux
            from .services import contre_valeur_mad
            taux = attrs.get('taux_change', getattr(instance, 'taux_change', None))
            for champ in ('montant_ht', 'montant_tva'):
                if attrs.get(champ) is not None and abs(
                        contre_valeur_mad(attrs[champ], taux)) > PLAFOND_MONTANT:
                    raise ConflitEtat({champ: [MESSAGE_CAPACITE_FACTURE]})
        return attrs
