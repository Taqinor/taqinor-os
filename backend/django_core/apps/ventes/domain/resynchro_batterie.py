"""Le retrait de la batterie à la resynchronisation d'un devis (voisin de ``resynchronisation.py``).

La batterie que le calepinage ne prévoit plus part, ses accessoires HT avec elle.
Une ligne au prix ou à la quantité saisis à la main est gardée et dite.
"""
from __future__ import annotations


#: ``Produit.role_ci`` des articles qui ne servent qu'à une batterie (HT24, ``core.product_roles``).
ROLES_ACCESSOIRES_BATTERIE = ('boitier_batterie_ht', 'rack_batterie_ht')


def _retirer_accessoires_batterie(verrou, avertissements):
    """Lot 73 — la dernière batterie d'un BROUILLON vient de partir : son boîtier de contrôle et son rack ne
    servent plus à rien et partent avec elle, sauf une ligne au prix ou à la quantité saisis à la main, gardée
    et dite (même garde que la batterie). Rend les désignations retirées.

    ``verrou`` est le devis déjà verrouillé par l'appelant (``resynchronisation.reconcilier``). Les lignes sont
    relues SOUS VERROU : le prix et la quantité qui décident du retrait sont encore ceux de la base quand la
    ligne part."""
    from apps.ventes.domain.composition import _est_au_prix_catalogue
    from apps.ventes.domain.resynchronisation import _quantite_verrouillee

    # Statut relu sous le verrou de l'appelant (même transaction : la ligne est déjà tenue, rien n'attend).
    if not type(verrou).objects.select_for_update().filter(pk=verrou.pk, statut=verrou.Statut.BROUILLON).exists():
        return []
    retires = []
    for ligne in list(verrou.lignes.select_for_update(of=('self',)).select_related('produit')):
        if getattr(ligne.produit, 'role_ci', '') not in ROLES_ACCESSOIRES_BATTERIE:
            continue
        nom = ligne.designation or 'ligne sans désignation'
        if _est_au_prix_catalogue(ligne) and not _quantite_verrouillee(ligne):
            ligne.delete()
            retires.append(nom)
        else:
            avertissements.append(
                'La batterie a été retirée, mais « %s » porte un prix ou une quantité saisis à la main : la ligne '
                'est conservée. Retirez-la à la main, elle ne sert qu\'avec une batterie.' % nom)
    return retires


def retirer_les_batteries(verrou, lignes_batterie, avertissements):
    """Retire les batteries au prix catalogue (QJR556, D12). Rend ``(a_batterie, nombre de lignes modifiées)``."""
    from apps.ventes.domain.composition import _est_au_prix_catalogue
    from apps.ventes.domain.resynchronisation import _quantite_verrouillee

    modifiees = 0
    batteries_conservees, retirees = [], []
    for ligne in lignes_batterie:
        if (not _est_au_prix_catalogue(ligne)
                or _quantite_verrouillee(ligne)):
            batteries_conservees.append(ligne)
            avertissements.append(
                'Le calepinage ne prévoit plus de batterie, mais '
                '« %s » porte un prix ou une quantité saisis à la '
                'main : elle a été CONSERVÉE — retirez-la à la main '
                's\'il n\'a rien à y faire.'
                % (ligne.designation or 'ligne sans désignation'))
            continue
        retirees.append(ligne.designation or 'ligne sans désignation')
        ligne.delete()
        modifiees += 1
    a_batterie = bool(batteries_conservees)
    # Lot 73 — ses accessoires partent avec la dernière batterie, et le résumé du geste le dit.
    if not a_batterie:
        accessoires = _retirer_accessoires_batterie(verrou, avertissements)
        modifiees += len(accessoires)
        retirees += accessoires
    if retirees:
        avertissements.append('Batterie retirée : %s.' % ', '.join('« %s »' % nom for nom in retirees))
    return a_batterie, modifiees
