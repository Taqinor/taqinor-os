"""Les numéros de série d'articles reçus entrent au registre des séries."""
from .models_serie_entrepot import SerieEntrepot


def enregistrer_series(*, company, user, produit_id, numeros, reference,
                       chantier_id=None, emplacement=None):
    """Enregistre chaque numéro UNE fois pour l'article : au dépôt donné, à
    défaut au dépôt principal ; « sorti » sur le chantier en livraison directe
    (AAPV66). Un numéro « retourné » (ASTK57) repasse en stock ; un numéro
    sorti ou réservé n'est jamais remis en stock en silence. Renvoie le nombre
    de numéros créés."""
    from apps.stock.services import ensure_emplacements
    if not numeros:
        return 0
    defaut = ({'statut': SerieEntrepot.Statut.SORTI, 'installation_id': chantier_id}
              if chantier_id else {'statut': SerieEntrepot.Statut.EN_STOCK,
                                   'emplacement': emplacement or ensure_emplacements(company)})
    crees = 0
    for numero in numeros:
        serie, cree = SerieEntrepot.objects.get_or_create(
            company=company, produit_id=produit_id, numero_serie=numero,
            defaults={**defaut, 'reference_reception': reference, 'created_by': user})
        if cree:
            crees += 1
        elif serie.statut == SerieEntrepot.Statut.RETOURNE:
            serie.statut = SerieEntrepot.Statut.EN_STOCK
            serie.reference_reception = reference
            serie.save(update_fields=['statut', 'reference_reception'])
    return crees
