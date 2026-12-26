"""Les numéros de série d'une réception : mêmes refus pour un article en bon
état, abîmé ou arrivé sans être commandé.

Un numéro ne se saisit qu'une fois par article dans une réception, et un
numéro déjà en stock ne se reçoit pas une seconde fois. Aucun prix.
"""
from .autres_reception import autres_gardes, saisie_gardee
from core.refus_numero import NumeroRefuse

from .erreurs_achats import NumeroDejaPris
from .models import Produit


def _propres(numeros):
    return [n.strip() for n in numeros or [] if isinstance(n, str) and n.strip()]


def _article(ligne_commande):
    """Une ligne libre n'a pas d'article : elle compte pour elle-même."""
    return ligne_commande.produit_id or f'ligne {ligne_commande.pk}'


def _des_autres(autres):
    return [('autres', a['produit'], _propres(a.get('numeros_serie'))) for a in autres]


def saisies_recues(bon_commande, saisie):
    """Le corps de ``recevoir`` : [(champ, article, numéros)], tout ce qui est
    saisi, y compris les numéros comptés en trop."""
    articles = {lg.pk: _article(lg) for lg in bon_commande.lignes.all()}
    sortie = []
    for rec in saisie['receptions']:
        article = articles[rec['ligne']]
        sortie += [
            ('receptions', article, _propres(rec.get('numeros_serie'))),
            ('abimes', article, _propres((rec.get('abimes') or {}).get('numeros_serie')))]
    return sortie + _des_autres(saisie.get('autres') or [])


def series_en_trop(reception):
    """``{ligne de réception: numéros}`` comptés au-delà du reste dû."""
    return {int(pk): numeros for pk, numeros in (
        saisie_gardee(reception).get('series_en_trop') or {}).items()}


def saisies_gardees(reception):
    """La même liste, lue sur la réception enregistrée."""
    sortie, en_trop = [], series_en_trop(reception)
    for ligne in reception.lignes.select_related('ligne_commande').prefetch_related('abimes'):
        article = _article(ligne.ligne_commande)
        sortie += [('lignes', article, _propres(ligne.numeros_serie)),
                   ('lignes', article, en_trop.get(ligne.pk, []))]
        sortie += [('abimes', article, _propres(a.numeros_serie)) for a in ligne.abimes.all()]
    return sortie + _des_autres(autres_gardes(reception))


def _repetition(saisies):
    """(champ, motif, article, numéro) du premier numéro saisi deux fois pour un
    même article ; article None pour une ligne libre."""
    vus = set()
    for champ, article, numeros in saisies:
        for numero in numeros:
            if (article, numero) in vus:
                produit = article if isinstance(article, int) else None
                return champ, f'N° de série {numero} saisi deux fois.', produit, numero
            vus.add((article, numero))
    return None


def refuser_repetitions(saisies):
    """400 sur le champ fautif."""
    trouvee = _repetition(saisies)
    if trouvee:
        raise NumeroRefuse(*trouvee)


def refuser_deja_en_stock(company, produit_id, numeros):
    """AAPV67 — un n° de série déjà « en stock »/« réservé » pour le produit
    (registre installations, lu par son sélecteur) ne se reçoit pas deux
    fois : ``EtatIncompatible`` (409). Une série « retournée » repasse."""
    from apps.installations.selectors import series_en_stock
    deja = series_en_stock(company, produit_id, numeros) if numeros else {}
    for numero, ref in deja.items():
        nom = Produit.objects.get(company=company, pk=produit_id).nom
        raise NumeroDejaPris(f'N° de série {numero} déjà en stock ({ref}) pour {nom}.', produit_id, numero)


def verifier_a_la_confirmation(reception):
    """Avant toute entrée : un ancien brouillon peut porter un numéro répété."""
    saisies = saisies_gardees(reception)
    trouvee = _repetition(saisies)
    if trouvee:
        _champ, motif, produit, numero = trouvee
        raise NumeroDejaPris(f'{motif} Corrigez la réception.', produit, numero)
    for _champ, article, numeros in saisies:
        if isinstance(article, int):
            refuser_deja_en_stock(reception.company, article, numeros)


def numeros_hors_commande(reception, produit_id):
    """Les numéros saisis pour un article arrivé sans être commandé."""
    return next((numeros for _champ, article, numeros in _des_autres(autres_gardes(reception))
                 if article == produit_id), [])
