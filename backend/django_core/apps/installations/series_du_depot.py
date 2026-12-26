"""L'état d'un numéro de série au registre du dépôt (``SerieEntrepot``).

Un seul écrivain : le chargement, la remise au dépôt, la pose relevée sur
place, la sortie et le retour au fournisseur passent tous par ici. Un numéro
cité à un chargement, une remise ou une sortie, et inconnu du registre, y entre.
"""
from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver
from django.http import Http404
from django.utils import timezone

from apps.stock.lieux import est_camionnette
from core.refus_numero import NumeroPris

from .models_serie_entrepot import SerieEntrepot
from .selectors_series_relevees import parc_du_numero, releves_du_numero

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


def exiger_inchange(company_id, produit_id, numeros, installation_id, lieu_id, a_bord):
    """409 à l'annulation d'un geste : l'état, le chantier ou le lieu d'un numéro
    n'est plus celui que :func:`charger` ou :func:`rendre` lui avait donné."""
    statut = Statut.RESERVE if a_bord and installation_id else Statut.EN_STOCK
    laisse = (statut, installation_id if a_bord else None, lieu_id)
    for numero, *lu in _series(company_id, produit_id, numeros).values_list(
            'numero_serie', 'statut', 'installation_id', 'emplacement_id'):
        if tuple(lu) != laisse:
            raise a_bouge(produit_id, numero)


def a_bouge(produit_id, numero):
    return NumeroPris(f'Le numéro {numero} a bougé depuis ce geste : il ne s’annule plus. '
                      'Annulez d’abord ce qui l’a suivi.', produit_id, numero)


def poser(company_id, produit_id, numero, installation_id):
    """Relevé sur place : posé sur ce chantier, plus dans aucun lieu du stock."""
    return _ecrire(company_id, produit_id, [numero], Statut.POSE,
                   installation_id=installation_id, emplacement=None, bin=None)


def liberer_la_pose(company_id, produit_id, numero, installation_id):
    """Le dernier relevé est retiré : le numéro redevient réservé pour ce chantier."""
    return _ecrire(company_id, produit_id, [numero], Statut.RESERVE,
                   filtre={'statut': Statut.POSE, 'installation_id': installation_id})


def reserver(serie, installation=None):
    """Promis depuis le registre : réservé, pour le chantier donné s'il l'est."""
    if installation is not None:
        serie.installation = installation
    serie.statut = Statut.RESERVE
    serie.save(update_fields=['statut', 'installation', 'date_modification'])
    return serie


def exiger_disponibles(company_id, produit_id, numeros, installation_id, sens, lit=None):
    """409 : reparti chez le fournisseur, ou posé. Une sortie ou un retour fait
    pour le chantier où il est posé passe ; un retour sans chantier aussi ; un
    chargement d'un numéro posé, jamais. ``sens`` : chargement, retour, sortie.
    ``lit(chantier)`` faux : le refus ne le nomme pas."""
    for numero in numeros or []:
        entree = _series(company_id, produit_id, [numero]).select_related('installation').first()
        if entree is not None and entree.statut == Statut.RETOURNE:
            raise NumeroPris(f'Le numéro {numero} est reparti chez le fournisseur.', produit_id, numero)
        if sens == 'retour' and installation_id is None:
            continue
        chantier = _pose_sur(company_id, produit_id, numero, entree)
        if chantier is not None and (sens == 'chargement' or chantier.pk != installation_id):
            ou = f'le chantier {chantier.reference}' if lit is None or lit(chantier) else 'un autre chantier'
            raise NumeroPris(f'Le numéro {numero} est déjà posé sur {ou}.', produit_id, numero)


def _pose_sur(company_id, produit_id, numero, entree):
    """Le registre fait foi ; un numéro qu'il ignore se cherche dans les relevés et le parc."""
    if entree is not None:
        return entree.installation if entree.statut == Statut.POSE else None
    for releve in releves_du_numero(company_id, numero):
        if (releve.produit_id, releve.numero_serie) == (produit_id, numero):
            return releve.intervention.installation
    for equipement in parc_du_numero(company_id, numero):
        if (equipement.produit_id, equipement.numero_serie) == (produit_id, numero) and equipement.installation_id:
            return equipement.installation
    return None


def echanger(company_id, produit_id, chantier_id, promis, libre):
    """Le chantier prend ``libre`` à la place de ``promis`` ; l'échange inverse
    l'annule. Aucun lieu ni aucune quantité ne change. À appeler chantier et
    article verrouillés ; les deux lignes le sont ici, dans l'ordre des numéros.
    404 : un numéro inconnu ; 409 : un numéro plus dans l'état attendu."""
    lues = {s.numero_serie: s for s in _series(company_id, produit_id, [promis, libre])
            .select_for_update(of=('self',)).select_related('emplacement').order_by('numero_serie')}
    if promis not in lues or libre not in lues:
        raise Http404
    if promis == libre:
        raise NumeroPris(f'Le numéro {libre} est celui qui est déjà attendu : scannez-en un autre.',
                         produit_id, libre)
    ancien, nouveau = lues[promis], lues[libre]
    if (ancien.statut, ancien.installation_id) != (Statut.RESERVE, chantier_id) or est_camionnette(
            ancien.emplacement):
        raise NumeroPris(f'Le numéro {promis} n’est plus en attente pour ce chantier.', produit_id, promis)
    if nouveau.statut != Statut.EN_STOCK or est_camionnette(nouveau.emplacement):
        raise NumeroPris(f'Le numéro {libre} n’est plus libre.', produit_id, libre)
    _ecrire(company_id, produit_id, [promis], Statut.EN_STOCK, installation=None)
    _ecrire(company_id, produit_id, [libre], Statut.RESERVE, installation_id=chantier_id)


def avant_le_geste(company_id, produit_id, numeros):
    """À lire AVANT d'écrire, pour pouvoir annuler : ``{numéro: chantier}`` des
    promis, ``{numéro: False}`` de ceux que le registre ne connaît pas."""
    connus = {n: (statut, chantier) for n, statut, chantier in _series(company_id, produit_id, numeros or [])
              .values_list('numero_serie', 'statut', 'installation_id')}
    return {n: connus[n][1] if n in connus else False
            for n in numeros or [] if n not in connus or connus[n][0] == Statut.RESERVE}


def sortir(company, produit_id, numero):
    """Vente comptoir : sorti. Renvoie l'objet, ou None s'il n'est pas au registre."""
    entree = _series(company.pk, produit_id, [numero]).first()
    if entree is not None and entree.statut != Statut.SORTI:
        entree.statut = Statut.SORTI
        entree.save(update_fields=['statut', 'date_modification'])
    return entree


def sortir_du_depot(company_id, produit_id, numeros, installation_id, lieu_id, auteur_id):
    """Numéros cités à une sortie du magasin : partis de ce lieu, pour ce chantier.
    Rend leur état d'avant, pour l'annulation."""
    avant = avant_le_geste(company_id, produit_id, numeros)
    _inscrire(company_id, produit_id, numeros, lieu_id, auteur_id)
    _ecrire(company_id, produit_id, numeros, Statut.SORTI,
            installation_id=installation_id, emplacement_id=lieu_id, bin=None)
    return avant


def annuler_la_sortie(company_id, produit_id, numeros, avant, lieu_id, depot_id):
    """Chaque numéro encore sorti reprend son état ; inscrit par la sortie, il
    reste au dépôt, en stock : il existe vraiment."""
    for numero in numeros:
        chantier = avant.get(numero)
        promis = numero in avant and chantier is not False
        _ecrire(company_id, produit_id, [numero], Statut.RESERVE if promis else Statut.EN_STOCK,
                filtre={'statut': Statut.SORTI}, installation_id=chantier if promis else None,
                emplacement_id=depot_id if chantier is False else lieu_id, bin=None)


def retourner_au_fournisseur(company, produit_id, numeros, **filtre):
    """Seuls les numéros encore en stock repartent. Renvoie leur nombre."""
    return _ecrire(company.pk, produit_id, numeros, Statut.RETOURNE,
                   filtre={'statut': Statut.EN_STOCK, **filtre})


def _inscrire(company_id, produit_id, numeros, lieu_id, auteur_id):
    """Un numéro cité et inconnu du registre existe : il y entre. Une ligne par numéro, même au rejeu."""
    from .models import SerieEntrepot
    for numero in numeros:
        SerieEntrepot.objects.get_or_create(
            company_id=company_id, produit_id=produit_id, numero_serie=numero,
            defaults={'emplacement_id': lieu_id, 'created_by_id': auteur_id})


def noter_le_geste(geste, lignes):
    """Chargement ou remise (ou son annulation) : le registre suit les numéros cités.
    Annuler un geste rend à chaque numéro la promesse qu'il portait."""
    annule = geste.annulation_de if geste.type == geste.Type.ANNULATION else None
    a_bord = geste.type == geste.Type.CHARGEMENT or (annule is not None and annule.type == geste.Type.RETOUR)
    for ligne in lignes:
        numeros = ligne.get('numeros_serie')
        if not numeros:
            continue
        _inscrire(geste.company_id, ligne['produit'], numeros, geste.destination_id, geste.created_by_id)
        if a_bord:
            charger(geste.company_id, ligne['produit'], numeros, geste.installation_id, geste.destination_id)
        else:
            rendre(geste.company_id, ligne['produit'], numeros, geste.destination_id)
    if annule is not None:
        _retablir(geste.company_id, annule)


def _retablir(company_id, annule):
    """Geste annulé : un numéro qu'il avait inscrit reste au dépôt, en stock ; les
    autres reprennent la promesse qu'ils portaient."""
    chargement = annule.type == annule.Type.CHARGEMENT
    depot_id = annule.source_id if chargement else annule.destination_id
    for ligne in annule.lignes.all():
        for numero, avant in ligne.promis_avant.items():
            if avant is False:
                rendre(company_id, ligne.produit_id, [numero], depot_id)
            else:
                _ecrire(company_id, ligne.produit_id, [numero], Statut.RESERVE, installation_id=avant)


def _releve_a_suivre(releve):
    return bool(releve.company_id and releve.produit_id and releve.numero_serie)


def _depose_sans_releve(releves, company_id, produit_id, numero, chantier_id):
    """``releves`` : le modèle des relevés. Plus aucun relevé valable : plus posé."""
    encore = releves.objects.filter(
        company_id=company_id, produit_id=produit_id, numero_serie=numero,
        intervention__installation_id=chantier_id, intervention__annulee=False)
    if not encore.exists():
        liberer_la_pose(company_id, produit_id, numero, chantier_id)


@receiver(pre_save, sender='installations.ComponentSerial', dispatch_uid='serie_avant_correction')
def _avant_correction(sender, instance, raw=False, **kwargs):
    instance._serie_avant = None
    if not raw and instance.pk:
        instance._serie_avant = sender.objects.filter(pk=instance.pk).values_list(
            'produit_id', 'numero_serie').first()


@receiver(post_save, sender='installations.ComponentSerial', dispatch_uid='serie_posee')
def _a_la_pose(sender, instance, created, update_fields=None, raw=False, **kwargs):
    if raw:
        return
    if not created and update_fields and not {'numero_serie', 'produit'} & set(update_fields):
        return
    avant = instance._serie_avant
    if avant and all(avant) and avant != (instance.produit_id, instance.numero_serie):
        _depose_sans_releve(sender, instance.company_id, *avant, instance.intervention.installation_id)
    if _releve_a_suivre(instance) and not instance.intervention.annulee:
        poser(instance.company_id, instance.produit_id, instance.numero_serie,
              instance.intervention.installation_id)


@receiver(post_delete, sender='installations.ComponentSerial', dispatch_uid='serie_depose')
def _au_retrait(sender, instance, **kwargs):
    if _releve_a_suivre(instance):
        _depose_sans_releve(sender, instance.company_id, instance.produit_id, instance.numero_serie,
                            instance.intervention.installation_id)


@receiver(post_save, sender='installations.Intervention', dispatch_uid='serie_intervention_annulee')
def _a_l_annulation(sender, instance, update_fields=None, raw=False, **kwargs):
    """Intervention annulée : ses relevés ne posent plus rien ; relevée, ils reposent."""
    if raw or 'annulee' not in (update_fields or ()):
        return
    for releve in instance.serials.all():
        if not _releve_a_suivre(releve):
            continue
        cle = (releve.company_id, releve.produit_id, releve.numero_serie)
        if instance.annulee:
            _depose_sans_releve(type(releve), *cle, instance.installation_id)
        else:
            poser(*cle, instance.installation_id)
