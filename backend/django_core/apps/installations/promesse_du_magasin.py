"""La promesse d'un chantier, quand le magasin sort pour lui puis annule (L5 Stock).

La sortie solde la promesse et le note au fil du chantier ; l'annuler la
rouvre, jamais au-delà de ce qui manque encore à ce chantier. Appelé dans la
transaction du mouvement, son article déjà verrouillé.
"""
from decimal import ROUND_HALF_UP, Decimal

from django.utils import timezone

from . import services
from .models import InstallationActivity, StockReservation

MARQUEUR = 'reservation_soldee_magasin'


def verrouiller_le_chantier(installation):
    """Avant ses articles (ordre maison : chantier, articles, promesses). Le
    verrou laisse passer un mouvement qui nomme le chantier (``no_key``)."""
    if installation is not None:
        list(type(installation).objects.select_for_update(no_key=True).filter(pk=installation.pk))


def _promesse(installation, produit_id):
    return (StockReservation.objects.select_for_update(of=('self',)).select_related('produit')
            .filter(installation=installation, produit_id=produit_id).first())


def _en_cours(promesse):
    if promesse is None or not promesse.active or promesse.consomme:
        return 0
    return promesse.quantite


def _sorties_reelles(installation, produit_id):
    """Ce qui a vraiment quitté le stock pour ce chantier : une pose que le
    stock n'a pas suivie ne compte pas, son matériel reste dû."""
    from .sorties_de_stock import _sorties_en_lot
    if installation.devis_id:
        total = services._sorties_vente_du_chantier(installation, produit_id)
    else:
        total = _sorties_en_lot([installation])[0][installation.pk].get(produit_id, 0) + (
            services._quantite_soldee_par_vente(installation, produit_id))
    return int(Decimal(str(total)).quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def _noter(installation, user, corps, **marque):
    InstallationActivity.objects.create(
        company=installation.company, installation=installation, user=user,
        kind=InstallationActivity.Kind.NOTE, body=corps, **marque)


def solder(installation, mouvement):
    """La promesse baisse de ce qui vient de sortir. Le fil retient le besoin
    qu'elle disait : sans nomenclature, c'est lui qui borne la réouverture."""
    promesse = _promesse(installation, mouvement.produit_id)
    promis = _en_cours(promesse)
    if promesse is None or not promesse.active or promesse.consomme:
        return
    avant = max(_sorties_reelles(installation, mouvement.produit_id) - mouvement.quantite, 0)
    decompte = min(mouvement.quantite, promis)
    promesse.quantite = promis - decompte
    champs, nom = ['quantite'], promesse.produit.sku or promesse.produit.nom
    corps = f'Réservation {nom} : {decompte} sorti(s) du magasin, reste {promesse.quantite} à sortir.'
    if promesse.quantite <= 0:
        promesse.consomme, promesse.date_consommation = True, timezone.now()
        champs += ['consomme', 'date_consommation']
        corps = f'Réservation {nom} soldée par une sortie du magasin ({decompte} sorti(s)).'
    promesse.save(update_fields=champs)
    _noter(installation, mouvement.created_by, corps, field=MARQUEUR, old_value=str(mouvement.pk),
           new_value=f'{mouvement.produit_id}:{promis + avant}')


def _besoin(installation, produit_id):
    """Ce que le chantier demande : sa nomenclature, sinon ce que sa promesse
    disait à la dernière sortie du magasin ; None si aucune n'a rien soldé."""
    marque = (InstallationActivity.objects.filter(
        installation=installation, field=MARQUEUR, new_value__startswith=f'{produit_id}:')
        .order_by('-pk').values_list('new_value', flat=True).first())
    if marque is None:
        return None
    return services._bom_quantities(installation).get(produit_id) or int(marque.split(':', 1)[1])


def a_rouvrir(installation, mouvement):
    """Combien redeviendra promis si cette sortie est annulée. À lire AVANT
    d'écrire l'inverse, tant que la sortie compte encore."""
    if (mouvement.type_mouvement != mouvement.TypeMouvement.SORTIE
            or not services.chantier_peut_reserver(installation)):
        return 0
    besoin = _besoin(installation, mouvement.produit_id)
    if besoin is None:
        return 0
    promis = _en_cours(_promesse(installation, mouvement.produit_id))
    reste_sorti = max(_sorties_reelles(installation, mouvement.produit_id) - mouvement.quantite, 0)
    return max(min(mouvement.quantite, besoin - reste_sorti - promis), 0)


def rouvrir(installation, mouvement, quantite, user):
    """``quantite`` (:func:`a_rouvrir`) redevient promise au chantier."""
    promesse = _promesse(installation, mouvement.produit_id)
    if promesse is None or quantite <= 0:
        return
    promesse.quantite = _en_cours(promesse) + quantite
    promesse.consomme, promesse.date_consommation, promesse.active = False, None, True
    promesse.save(update_fields=['quantite', 'consomme', 'date_consommation', 'active'])
    _noter(installation, user, (
        f'Réservation {promesse.produit.sku or promesse.produit.nom} rouverte : {quantite} à sortir de nouveau, '
        'la sortie du magasin est annulée.'))
