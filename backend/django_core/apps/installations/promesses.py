"""ASTK290 — « Libérer » et « Réserver » UN article d'un chantier.

La promesse d'un article au chantier (``StockReservation``) se lève ou se repose
à la main, sans mouvement de stock. Le chantier est verrouillé le temps du geste :
deux clics ne font qu'un effet, le second répond 409.

Une promesse libérée n'est pas définitive : les recalculs du chantier (devis
revu, réactivation, « Réserver le stock », bon de commande, réception liée) la
reposent. La note au fil le dit.
"""
from django.db import transaction

from apps.stock.quantites import quantites
from core.conflit_etat import ConflitEtat

from . import activity, services
from .models import Installation, StockReservation
from .selectors import calepinage_retenu_du_chantier

REPOSE = ('Elle sera reposée au prochain recalcul du chantier : devis revu, '
          'réactivation, « Réserver le stock », bon de commande ou réception liée.')


def _verrouiller(installation):
    """Le chantier relu sous verrou ; 409 s'il n'engage plus de stock. Le verrou
    laisse passer un mouvement qui nomme le chantier (``no_key``)."""
    chantier = Installation.objects.select_for_update(no_key=True).get(pk=installation.pk)
    if not services.chantier_peut_reserver(chantier):
        raise ConflitEtat('Ce chantier est annulé ou clôturé : rien ne se libère ni ne se réserve.')
    return chantier


def _promesse(chantier, produit_id):
    return (StockReservation.objects.select_for_update()
            .filter(installation=chantier, produit_id=produit_id).first())


def _promis_en_cours(promesse):
    if promesse is None or not promesse.active or promesse.consomme:
        return 0
    return promesse.quantite


def _reponse(chantier, promesse, quantite):
    etat = quantites(promesse.produit)
    return {'installation_id': chantier.pk, 'produit_id': promesse.produit_id,
            'quantite': quantite, 'promis': etat.promis, 'disponible': etat.disponible}


@transaction.atomic
def liberer(installation, produit_id, user, motif=''):
    chantier = _verrouiller(installation)
    promesse = _promesse(chantier, produit_id)
    quantite = _promis_en_cours(promesse)
    if quantite <= 0:
        raise ConflitEtat("Rien n'est promis de cet article à ce chantier.")
    services.release_reservations(chantier, produits=[produit_id])
    raison = f' Motif : {motif}.' if motif else ''
    activity.log_note(
        chantier, user,
        f'{quantite} × {promesse.produit.nom} libéré(s) pour les autres chantiers.'
        f'{raison} {REPOSE}')
    return _reponse(chantier, promesse, quantite)


@transaction.atomic
def reserver(installation, produit_id, user):
    chantier = _verrouiller(installation)
    besoin = services._bom_quantities(chantier).get(produit_id)
    if not besoin:
        raise ConflitEtat("La nomenclature de ce chantier ne demande pas cet article.")
    promesse = _promesse(chantier, produit_id)
    avant = _promis_en_cours(promesse)
    ecart = besoin - services.quantite_deja_sortie_chantier(chantier, produit_id)
    soldee = promesse is not None and promesse.consomme and promesse.quantite > 0
    if soldee or ecart <= avant:
        raise ConflitEtat('Le besoin de ce chantier est déjà couvert pour cet article.')
    calepinage = calepinage_retenu_du_chantier(chantier)
    promesse = services._poser_reservation_ecart(
        chantier, produit_id, besoin,
        origine_calepinage_id=calepinage['calepinage_id'] if calepinage else None)
    quantite = promesse.quantite - avant
    activity.log_note(
        chantier, user, f'{quantite} × {promesse.produit.nom} réservé(s) pour ce chantier.')
    return _reponse(chantier, promesse, quantite)
