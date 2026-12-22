"""Lot 69 (liste des calepinages) — les produits et fiches que le jugement « simulation à jour »
relit pour chaque ligne : sur une page, ce sont presque toujours les MÊMES quelques produits.

``electrique.resoudre_materiel`` (et ``_fiches_modules_du_document``) lisent le catalogue par ces deux
fonctions, qui passent par le SÉLECTEUR du stock (``apps.stock.selectors.get_produit_scoped`` /
``specs_for_produit``, résolus à l'appel) : seule la mémoire change. Elle est celle de la PAGE de
liste (``selectors.lu_pour_la_page``) : durée de vie = le bloc ``selectors.page_de_liste``, jamais un
cache de module ni de processus (un prix ou une fiche modifiés sont relus à la page suivante) ; la
SOCIÉTÉ est dans chaque clé (jamais un produit d'une société servi à une autre) ; hors de la page
(détail, atelier, tâches) chaque appel lit comme avant."""
from __future__ import annotations


def get_produit_scoped(company, pk):
    """:func:`apps.stock.selectors.get_produit_scoped`, lu une fois par page et par ``(société, produit)``."""
    from apps.stock import selectors as stock

    from ..selectors import lu_pour_la_page

    if company is None or getattr(company, 'pk', None) is None:
        return stock.get_produit_scoped(company, pk)
    return lu_pour_la_page(('produit', str(company.pk), str(pk)), lambda: stock.get_produit_scoped(company, pk))


def specs_for_produit(produit):
    """:func:`apps.stock.selectors.specs_for_produit`, lu une fois par page et par ``(société, produit)``."""
    from apps.stock import selectors as stock

    from ..selectors import lu_pour_la_page

    if produit is None or getattr(produit, 'pk', None) is None or getattr(produit, 'company_id', None) is None:
        return stock.specs_for_produit(produit)
    cle = ('fiche', str(produit.company_id), str(produit.pk))
    return lu_pour_la_page(cle, lambda: stock.specs_for_produit(produit))
