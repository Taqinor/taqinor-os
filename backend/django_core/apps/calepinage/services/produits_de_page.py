"""Lot 69 (liste des calepinages) — les produits et fiches que le jugement « simulation à jour »
relit pour chaque ligne : sur une page, ce sont presque toujours les MÊMES quelques produits.

``electrique.resoudre_materiel`` (et ``_fiches_modules_du_document``) lisent le catalogue par ces deux
fonctions, qui passent par le SÉLECTEUR du stock (``apps.stock.selectors.get_produit_scoped`` /
``specs_for_produit``, résolus à l'appel) : seule la mémoire change. Elle est celle de la PAGE de
liste (``selectors.lu_pour_la_page``) : durée de vie = le bloc ``selectors.page_de_liste``, jamais un
cache de module ni de processus (un prix ou une fiche modifiés sont relus à la page suivante) ; la
SOCIÉTÉ est dans chaque clé (jamais un produit d'une société servi à une autre) ; pendant la
lecture d'UN dossier (``selectors.detail_lu_une_fois``) la mémoire est celle de cette lecture ; hors des deux
(tâches, écritures) chaque appel lit comme avant. La conception COURANTE des leads de la page suit
la même règle (:func:`conception_de_la_page`)."""
from __future__ import annotations


def get_produit_scoped(company, pk):
    """:func:`apps.stock.selectors.get_produit_scoped`, lu une fois par page et par ``(société, produit)``."""
    from apps.stock import selectors as stock

    if company is None or getattr(company, 'pk', None) is None:
        return stock.get_produit_scoped(company, pk)
    return _lu_une_fois(('produit', str(company.pk), str(pk)), lambda: stock.get_produit_scoped(company, pk))


def _lu_une_fois(cle, lire):
    """``lire()`` une fois par page de liste, sinon une fois par lecture de dossier
    (``selectors.detail_lu_une_fois``) ; hors des deux, à chaque appel."""
    from ..selectors import _lu_pour_le_detail, lu_pour_la_page

    return lu_pour_la_page(cle, lambda: _lu_pour_le_detail(cle, lire))


def ranger_les_produits(company_id, lignes):
    """Les produits DÉJÀ chargés par les lignes d'un devis de la page (même société) : :func:`get_produit_scoped` les
    sert sans les relire. Ne lit rien elle-même ; sans effet hors de la page."""
    from ..selectors import memoire_de_la_page

    page = memoire_de_la_page()
    if page is None or company_id is None:
        return
    for ligne in lignes:
        produit = ligne._state.fields_cache.get('produit')
        if produit is not None and produit.company_id == company_id:
            page['societe'].setdefault(('produit', str(company_id), str(produit.pk)), produit)


def specs_for_produit(produit):
    """:func:`apps.stock.selectors.specs_for_produit`, lu une fois par page et par ``(société, produit)``."""
    from apps.stock import selectors as stock

    if produit is None or getattr(produit, 'pk', None) is None or getattr(produit, 'company_id', None) is None:
        return stock.specs_for_produit(produit)
    cle = ('fiche', str(produit.company_id), str(produit.pk))
    return _lu_une_fois(cle, lambda: stock.specs_for_produit(produit))


def tensions_organes_dc(company, onduleur_specs):
    """:func:`apps.stock.selectors_organes_dc.tensions_organes_dc`, lu seulement quand l'onduleur admet plus que le
    matériel DC courant (en dessous, aucune chaîne ne peut le dépasser), une fois par page et par société."""
    from core.electrique.tensions_dc import TENSION_ORGANE_DC_V

    from apps.stock import selectors_organes_dc as stock

    from ..selectors import lu_pour_la_page
    from .chaines import specs_onduleur

    onduleur = specs_onduleur(onduleur_specs or {})[0]
    if company is None or onduleur is None or float(onduleur.v_max_abs or 0) <= TENSION_ORGANE_DC_V:
        return ()
    return lu_pour_la_page(('organes_dc', str(company.pk)), lambda: stock.tensions_organes_dc(company))


def conception_de_la_page(company, lead_id):
    """Lot 69 — la conception COURANTE du lead, sous la page de liste : celle que
    ``conception_ou_calcul(company, lead_id)`` rend quand une version est rangée (forme du contrat, sans
    le suivi des devis, péremption lue). Les versions de TOUS les leads de la page sont lues en UNE requête
    (``apps.ventes.selectors_conception.versions_courantes_des_leads``) ; la forme est lue à la demande, une
    fois par lead et par page. ``None`` hors page, sans société ou sans version rangée : l'appelant
    lit alors comme avant."""
    from .equipements import lecture_des_conceptions_courantes

    lue = _versions_de_la_page(company, lead_id).get(str(lead_id)) or [None, None]
    if lue[0] is not None and lue[1] is None:
        conception_de_la_version, _versions = lecture_des_conceptions_courantes()
        lue[1] = conception_de_la_version(lue[0], suivi_des_devis=False, peremption=True, payback=True)
    return lue[1]


def options_de_la_page(company, lead_id):
    """``{str(lead_id): option retenue}`` des leads de la page, sur les MÊMES versions que
    :func:`conception_de_la_page` et sans composer leur forme (``None`` : aucune version rangée, ou aucune option
    retenue). ``{}`` hors page, sans société ou sans lead : l'appelant lit alors comme avant."""
    return {pk: getattr(version, 'option_retenue', None) or None
            for pk, (version, _forme) in _versions_de_la_page(company, lead_id).items()}


def _versions_de_la_page(company, lead_id):
    """``{str(lead_id): [version courante, forme du contrat]}`` de la page, celle de ``lead_id`` comprise."""
    from ..selectors import lignes_rangees_de_la_page, memoire_de_la_page
    from .equipements import lecture_des_conceptions_courantes

    page = memoire_de_la_page()
    if page is None or not lead_id or getattr(company, 'pk', None) is None:
        return {}
    lues = page['societe'].setdefault(('conception', str(company.pk)), {})
    if str(lead_id) not in lues:
        ids = {str(lead_id)} | {str(ligne.lead_id) for ligne in lignes_rangees_de_la_page(company)
                                if getattr(ligne, 'lead_id', None)}
        ids = sorted(pk for pk in ids if pk not in lues)
        _forme, versions_courantes_des_leads = lecture_des_conceptions_courantes()
        versions = versions_courantes_des_leads(company, ids)
        lues.update({pk: [versions.get(pk), None] for pk in ids})
    return lues
