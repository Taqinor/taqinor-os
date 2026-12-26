"""Ce que les gestes du magasin exigent des numéros de série qu'ils citent."""
from apps.installations import series_du_depot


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
                raise series_du_depot.a_bouge(numero)
        series_du_depot.exiger_inchange(
            geste.company_id, ligne.produit_id, ligne.numeros_serie, geste.installation_id,
            geste.destination_id, a_bord)
