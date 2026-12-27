"""PEM15 — le geste « faire un mouvement de stock » dans la prise en main.

``MouvementStock`` ne dit pas quel chemin l'a posé : ceux nés d'un chantier,
d'un ticket SAV ou de la création d'une fiche produit sont reconnus à la note
que leur écrivain pose. Aucun prix n'est lu.
"""
from django.db.models import Q

from apps.onboarding.registre_gestes import GestePriseEnMain, declarer

from .models import MouvementStock

#: Débuts de note posés par les écrivains automatiques (installations, sav,
#: fiche produit) : ces mouvements ne sont pas le geste.
NOTES_AUTOMATIQUES = (
    'Consommation réelle intervention ', 'Consommation chantier ',
    'Retour chantier ', 'Consommation SAV ', 'Annulation pièce SAV ',
    'Retrait pièce SAV ', 'Prêt équipement SAV ',
    'Retour prêt équipement SAV ', 'Stock initial',
)


def _lire_mouvement(user, depuis=None):
    automatiques = Q()
    for debut in NOTES_AUTOMATIQUES:
        automatiques |= Q(note__startswith=debut)
    qs = MouvementStock.objects.filter(
        company=user.company, created_by=user).exclude(automatiques)
    if depuis:
        qs = qs.filter(date__gte=depuis)
    fait = qs.select_related('produit').only(
        'date', 'produit__nom').order_by('date', 'pk').first()
    if fait is None:
        return None
    return (user, fait.date, f'Mouvement de stock — {fait.produit.nom}')


GESTES = declarer(
    GestePriseEnMain(
        cle='mouvement_stock', version=1, role='Technicien',
        palier='ensuite', ordre=2, droit='stock_mouvement',
        titre='Faire un mouvement de stock',
        pourquoi='Le dépôt sait ce qui est sorti.',
        se_coche_quand='un mouvement est enregistré',
        module='Stock', chemin='/stock/mouvements',
        ancre='geste-mouvement-stock', preuve='fait', lire=_lire_mouvement),
)
