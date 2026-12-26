"""L'état d'un numéro de série au registre du dépôt (``SerieEntrepot``).

Un seul écrivain : le chargement, la remise au dépôt, la pose relevée sur
place, la sortie et le retour au fournisseur passent tous par ici. Un numéro
que le registre ne connaît pas n'y est jamais créé.
"""
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver
from django.utils import timezone

from .models_serie_entrepot import SerieEntrepot

Statut = SerieEntrepot.Statut


def _series(company_id, produit_id, numeros, **filtre):
    return SerieEntrepot.objects.filter(
        company_id=company_id, produit_id=produit_id, numero_serie__in=numeros, **filtre)


def _ecrire(company_id, produit_id, numeros, statut, filtre=None, **champs):
    return _series(company_id, produit_id, numeros, **(filtre or {})).update(
        statut=statut, date_modification=timezone.now(), **champs)


def charger(company_id, produit_id, numeros, installation_id, lieu_id):
    """Monté à bord : réservé pour le chantier, sinon toujours en stock, mais là-bas."""
    statut = Statut.RESERVE if installation_id else Statut.EN_STOCK
    return _ecrire(company_id, produit_id, numeros, statut,
                   installation_id=installation_id, emplacement_id=lieu_id, bin=None)


def rendre(company_id, produit_id, numeros, lieu_id):
    """Revenu au dépôt : libre."""
    return _ecrire(company_id, produit_id, numeros, Statut.EN_STOCK,
                   installation=None, emplacement_id=lieu_id, bin=None)


def poser(company_id, produit_id, numero, installation_id):
    """Relevé sur place : posé sur ce chantier, plus dans aucun lieu du stock."""
    return _ecrire(company_id, produit_id, [numero], Statut.POSE,
                   installation_id=installation_id, emplacement=None, bin=None)


def liberer_la_pose(company_id, produit_id, numero, installation_id):
    """Le dernier relevé est retiré : le numéro redevient réservé pour ce chantier."""
    return _ecrire(company_id, produit_id, [numero], Statut.RESERVE,
                   filtre={'statut': Statut.POSE, 'installation_id': installation_id})


def sortir(company, produit_id, numero):
    """Vente comptoir : sorti. Renvoie l'objet, ou None s'il n'est pas au registre."""
    entree = _series(company.pk, produit_id, [numero]).first()
    if entree is not None and entree.statut != Statut.SORTI:
        entree.statut = Statut.SORTI
        entree.save(update_fields=['statut', 'date_modification'])
    return entree


def retourner_au_fournisseur(company, produit_id, numeros, **filtre):
    """Seuls les numéros encore en stock repartent. Renvoie leur nombre."""
    return _ecrire(company.pk, produit_id, numeros, Statut.RETOURNE,
                   filtre={'statut': Statut.EN_STOCK, **filtre})


def noter_le_geste(geste, lignes):
    """Chargement ou remise (ou son annulation) : le registre suit les numéros cités."""
    annule = geste.annulation_de if geste.type == geste.Type.ANNULATION else None
    a_bord = geste.type == geste.Type.CHARGEMENT or (annule is not None and annule.type == geste.Type.RETOUR)
    for ligne in lignes:
        numeros = ligne.get('numeros_serie')
        if not numeros:
            continue
        if a_bord:
            charger(geste.company_id, ligne['produit'], numeros, geste.installation_id, geste.destination_id)
        else:
            rendre(geste.company_id, ligne['produit'], numeros, geste.destination_id)


def _releve_a_suivre(releve):
    return bool(releve.company_id and releve.produit_id and releve.numero_serie)


@receiver(post_save, sender='installations.ComponentSerial', dispatch_uid='serie_posee')
def _a_la_pose(sender, instance, created, update_fields=None, raw=False, **kwargs):
    if raw or not _releve_a_suivre(instance):
        return
    if not created and update_fields and not {'numero_serie', 'produit'} & set(update_fields):
        return
    if instance.intervention.annulee:
        return
    poser(instance.company_id, instance.produit_id, instance.numero_serie,
          instance.intervention.installation_id)


@receiver(post_delete, sender='installations.ComponentSerial', dispatch_uid='serie_depose')
def _au_retrait(sender, instance, **kwargs):
    if not _releve_a_suivre(instance):
        return
    chantier_id = instance.intervention.installation_id
    encore = sender.objects.filter(
        company_id=instance.company_id, produit_id=instance.produit_id, numero_serie=instance.numero_serie,
        intervention__installation_id=chantier_id, intervention__annulee=False)
    if not encore.exists():
        liberer_la_pose(instance.company_id, instance.produit_id, instance.numero_serie, chantier_id)
