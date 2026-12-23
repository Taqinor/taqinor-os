"""Lot 69 (liste des calepinages) — les produits et fiches que le jugement « simulation à jour »
relit pour chaque ligne : sur une page, ce sont presque toujours les MÊMES quelques produits.

``electrique.resoudre_materiel`` (et ``_fiches_modules_du_document``) lisent le catalogue par ces deux
fonctions, qui passent par le SÉLECTEUR du stock (``apps.stock.selectors.get_produit_scoped`` /
``specs_for_produit``, résolus à l'appel) : seule la mémoire change. Elle est celle de la PAGE de
liste (``selectors.lu_pour_la_page``) : durée de vie = le bloc ``selectors.page_de_liste``, jamais un
cache de module ni de processus (un prix ou une fiche modifiés sont relus à la page suivante) ; la
SOCIÉTÉ est dans chaque clé (jamais un produit d'une société servi à une autre) ; hors de la page
(détail, atelier, tâches) chaque appel lit comme avant. La conception COURANTE des leads de la page suit
la même règle (:func:`conception_de_la_page`)."""
from __future__ import annotations


def get_produit_scoped(company, pk):
    """:func:`apps.stock.selectors.get_produit_scoped`, lu une fois par page et par ``(société, produit)``."""
    from apps.stock import selectors as stock

    from ..selectors import lu_pour_la_page

    if company is None or getattr(company, 'pk', None) is None:
        return stock.get_produit_scoped(company, pk)
    return lu_pour_la_page(('produit', str(company.pk), str(pk)), lambda: stock.get_produit_scoped(company, pk))


def memoriser_les_produits(lignes):
    """Verse à la mémoire de la page les produits que des lignes de devis ont DÉJÀ chargés (avec leur
    fiche) : :func:`get_produit_scoped` ne les relit pas. La société de la clé est celle du produit ;
    aucune lecture ici ; sans effet hors de la page."""
    from ..selectors import memoire_de_la_page

    page = memoire_de_la_page()
    if page is None:
        return
    for ligne in lignes:
        produit = ligne._state.fields_cache.get('produit') if hasattr(ligne, '_state') else None
        if produit is not None and produit.company_id is not None:
            page['societe'].setdefault(('produit', str(produit.company_id), str(produit.pk)), produit)


def specs_for_produit(produit):
    """:func:`apps.stock.selectors.specs_for_produit`, lu une fois par page et par ``(société, produit)``."""
    from apps.stock import selectors as stock

    from ..selectors import lu_pour_la_page

    if produit is None or getattr(produit, 'pk', None) is None or getattr(produit, 'company_id', None) is None:
        return stock.specs_for_produit(produit)
    cle = ('fiche', str(produit.company_id), str(produit.pk))
    return lu_pour_la_page(cle, lambda: stock.specs_for_produit(produit))


def conception_de_la_page(company, lead_id):
    """Lot 69 — la conception COURANTE du lead, sous la page de liste : celle que
    ``conception_ou_calcul(company, lead_id)`` rend quand une version est rangée (forme du contrat, sans
    le suivi des devis, péremption lue). Les versions de TOUS les leads de la page sont lues en UNE requête
    (``apps.ventes.selectors_conception.versions_courantes_des_leads``) ; la forme est lue à la demande, une
    fois par lead et par page. ``None`` hors page, sans société ou sans version rangée : l'appelant
    lit alors comme avant."""
    from ..selectors import lignes_rangees_de_la_page, memoire_de_la_page
    from .equipements import lecture_des_conceptions_courantes

    conception_de_la_version, versions_courantes_des_leads = lecture_des_conceptions_courantes()
    page = memoire_de_la_page()
    if page is None or not lead_id or getattr(company, 'pk', None) is None:
        return None
    lues = page['societe'].setdefault(('conception', str(company.pk)), {})
    if str(lead_id) not in lues:
        ids = {str(lead_id)} | {str(ligne.lead_id) for ligne in lignes_rangees_de_la_page(company)
                                if getattr(ligne, 'lead_id', None)}
        ids = sorted(pk for pk in ids if pk not in lues)
        versions = versions_courantes_des_leads(company, ids)
        lues.update({pk: [versions.get(pk), None] for pk in ids})
    lue = lues[str(lead_id)]
    if lue[0] is not None and lue[1] is None:
        lue[1] = conception_de_la_version(lue[0], suivi_des_devis=False, peremption=True, payback=True)
    return lue[1]
