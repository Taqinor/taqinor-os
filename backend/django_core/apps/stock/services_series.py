"""Ce que les gestes du magasin exigent des numéros de série qu'ils citent."""
from apps.installations import series_du_depot
from apps.installations.selectors_series_relevees import au_registre
from core.refus_numero import NumeroPris

from .droits_gestes import chantiers_lus
from .lieux import est_camionnette


def exiger_numeros(company_id, produit_id, numeros, sens, installation_id, source, destination=None,
                   lecteur=None):
    """409 avant d'écrire, sous le verrou de l'article : le numéro est reparti,
    posé, déjà à bord d'une autre camionnette, déjà rendu ou déjà sorti."""
    series_du_depot.exiger_disponibles(
        company_id, produit_id, numeros, installation_id, sens,
        lit=lambda chantier: bool(chantiers_lus(company_id, lecteur, [chantier.pk])))
    connus = au_registre(company_id, produit_id, numeros)
    for numero, serie in connus.items():
        if sens == 'sortie' and serie.statut == serie.Statut.SORTI:
            raise NumeroPris(f'Le numéro {numero} est déjà sorti.', produit_id, numero)
        if serie.statut not in (serie.Statut.EN_STOCK, serie.Statut.RESERVE):
            continue
        if (sens == 'chargement' and serie.emplacement_id != source.pk and est_camionnette(serie.emplacement)
                and not _revenu(company_id, produit_id, numero, serie.emplacement_id)):
            raise NumeroPris(f'Le numéro {numero} est déjà à bord de « {serie.emplacement.nom} ».', produit_id, numero)
        if (sens == 'retour' and serie.statut == serie.Statut.EN_STOCK and serie.emplacement_id == destination.pk
                and _deja_rendu(company_id, produit_id, numero, source.pk)):
            raise NumeroPris(f'Le numéro {numero} est déjà rendu.', produit_id, numero)


def _lignes_valables(company_id, produit_id):
    """Les lignes de chargement et de retour qui n'ont pas été annulées."""
    from .models import GesteStock, LigneGeste
    return LigneGeste.objects.filter(
        geste__company_id=company_id, produit_id=produit_id, geste__annule_par__isnull=True,
    ).exclude(geste__type=GesteStock.Type.ANNULATION)


def _revenu(company_id, produit_id, numero, camionnette_id):
    """Un retour de cet article est parti de cette camionnette depuis que le
    numéro y a été chargé, même sans citer de numéro."""
    lignes = _lignes_valables(company_id, produit_id)
    monte = lignes.filter(geste__type='chargement', geste__destination_id=camionnette_id,
                          numeros_serie__contains=[numero]).order_by('-pk').first()
    return lignes.filter(geste__type='retour', geste__source_id=camionnette_id,
                         pk__gt=monte.pk if monte else 0).exists()


def _deja_rendu(company_id, produit_id, numero, camionnette_id):
    """Le dernier geste qui le cite l'a rendu, et l'article n'a pas été rechargé
    dans cette camionnette depuis."""
    lignes = _lignes_valables(company_id, produit_id)
    dernier = lignes.filter(numeros_serie__contains=[numero]).select_related('geste').order_by('-pk').first()
    return (dernier is not None and dernier.geste.type == 'retour'
            and not lignes.filter(geste__type='chargement', geste__destination_id=camionnette_id,
                                  pk__gt=dernier.pk).exists())


def exiger_numeros_intacts(geste, lignes):
    """409 à l'annulation : un geste plus récent cite le numéro, ou son état au
    registre n'est plus celui que ce geste a laissé."""
    from .models import GesteStock, LigneGeste
    a_bord = geste.type == GesteStock.Type.CHARGEMENT
    for ligne in lignes:
        if not ligne.numeros_serie:
            continue
        suite = LigneGeste.objects.filter(
            geste__company=geste.company, produit_id=ligne.produit_id, pk__gt=ligne.pk,
            geste__annule_par__isnull=True).exclude(geste__type=GesteStock.Type.ANNULATION)
        for numero in ligne.numeros_serie:
            if suite.exclude(geste=geste).filter(numeros_serie__contains=[numero]).exists():
                raise series_du_depot.a_bouge(ligne.produit_id, numero)
        series_du_depot.exiger_inchange(
            geste.company_id, ligne.produit_id, ligne.numeros_serie, geste.installation_id,
            geste.destination_id, a_bord)
