"""Ce que le devis facture DÉJÀ parmi les organes du bordereau électrique.

« Ajouter le BOQ électrique » (``bordereau.ajouter_lignes_boq_electrique``) complète un devis ; il
ne vend jamais deux fois le même organe. Un devis commercial ou industriel facture un disjoncteur
AC par onduleur, ses protections DC par chaîne, ses coffrets : le bordereau les recopiait à côté.

Ici chaque ligne de bordereau reçoit la quantité que les lignes du devis couvrent. Un organe se
reconnaît au rôle C&I et à la fiche de son produit, puis seulement à son nom. Rien n'est écrit.
"""
from __future__ import annotations

from decimal import Decimal

from .bordereau import (
    BOQ_SUFFIXE_A_CHIFFRER, _boq_courant, _boq_courant_alternatif, _boq_famille, _boq_normaliser,
    _boq_quantite)

DISJONCTEUR_AC, SECTIONNEUR_AC, PARAFOUDRE_AC = 'disjoncteur_ac', 'sectionneur_ac', 'parafoudre_ac'
FUSIBLE_DC, SECTIONNEUR_DC, PARAFOUDRE_DC = 'fusible_dc', 'sectionneur_dc', 'parafoudre_dc'
DIFFERENTIEL, TERRE = 'differentiel', 'terre'
COFFRET, COFFRET_AC, COFFRET_DC = 'coffret', 'coffret_ac', 'coffret_dc'

#: La phrase servie quand la ligne du bordereau n'est pas ajoutée : l'organe est déjà vendu.
BOQ_AVERTISSEMENT_DEJA_FACTURE = '« %s » non ajouté : déjà compris dans « %s »'

#: Un coffret du devis (AC, DC ou les deux) tient lieu de l'enveloppe commune du schéma ; un
#: coffret AC seul n'est tenu que par un coffret qui a un côté AC, et de même en DC.
_COFFRETS_QUI_COUVRENT = {
    COFFRET: {COFFRET, COFFRET_AC, COFFRET_DC},
    COFFRET_AC: {COFFRET, COFFRET_AC},
    COFFRET_DC: {COFFRET, COFFRET_DC},
}
#: Les organes DC vendus « par chaîne » : le devis les compte par chaîne, le schéma par pôle ou
#: par onduleur. Une ligne vendue couvre donc le poste entier, jamais une différence de comptage.
_POSTES_ENTIERS = {FUSIBLE_DC, SECTIONNEUR_DC, PARAFOUDRE_DC, TERRE, *_COFFRETS_QUI_COUVRENT}

_POSTE_DE_FAMILLE = {'fusible': FUSIBLE_DC, 'porte_fusible': FUSIBLE_DC,
                     'differentiel': DIFFERENTIEL, 'liaison_terre': TERRE}


def _poste_du_nom(texte):
    """Le poste qu'un libellé nomme, ou ``None`` (câble, structure, organe d'un côté inconnu)."""
    famille, alternatif = _boq_famille(texte), _boq_courant_alternatif(texte)
    if famille == 'coffret':
        return {True: COFFRET_AC, False: COFFRET_DC}.get(alternatif, COFFRET)
    if famille == 'parafoudre':
        return {True: PARAFOUDRE_AC, False: PARAFOUDRE_DC}.get(alternatif)
    if famille == 'sectionneur':
        return {True: SECTIONNEUR_AC, False: SECTIONNEUR_DC}.get(alternatif)
    if famille == 'disjoncteur':
        return None if alternatif is False else DISJONCTEUR_AC
    if famille is None and _boq_normaliser(texte).startswith('protection ac'):
        return DISJONCTEUR_AC      # « Protection AC sortie … » : le départ au-delà de 125 A
    return _POSTE_DE_FAMILLE.get(famille)


def postes_de_la_ligne(ligne):
    """Les postes que cette ligne du devis FACTURE : rôle C&I et fiche du produit, puis le nom."""
    designation = (ligne.designation or '').strip()
    if (ligne.type_ligne != 'produit' or getattr(ligne, 'optionnelle', False)
            or designation.endswith(BOQ_SUFFIXE_A_CHIFFRER.strip())):
        return frozenset()
    role = getattr(ligne.produit, 'role_ci', None) or ''
    if role in ('protection_ac', 'protection_dc'):
        cote = 'ac' if role == 'protection_ac' else 'dc'
        nature = (getattr(getattr(ligne.produit, 'fiche_technique', None), 'prot_type', '')
                  or _boq_famille(designation) or '')
        if nature in ('fusible', 'porte_fusible') and cote == 'dc':
            return frozenset({FUSIBLE_DC})
        nature = 'sectionneur' if nature == 'interrupteur' else nature
        if nature in ('parafoudre', 'sectionneur'):
            return frozenset({'%s_%s' % (nature, cote)})
        if nature in ('ddr', 'differentiel'):
            return frozenset({DIFFERENTIEL})
        # « Protection DC par chaîne » : fusibles et sectionneur de la chaîne (règle R3).
        return frozenset({DISJONCTEUR_AC} if cote == 'ac' else {FUSIBLE_DC, SECTIONNEUR_DC})
    if role in (COFFRET_AC, COFFRET_DC):
        return frozenset({role})
    if role == 'mise_a_la_terre':
        return frozenset({TERRE})
    poste = _poste_du_nom(designation)
    if poste in _COFFRETS_QUI_COUVRENT and ligne.role_devis == 'tableau':
        return frozenset()         # le tableau résidentiel : ``bordereau._boq_meme_role``
    return frozenset({poste} if poste else ())


def _calibre_de_la_ligne(ligne):
    return _boq_courant(ligne.designation) or _boq_courant(getattr(ligne.produit, 'nom', ''))


def _de_l_option_la_mieux_dotee(lignes):
    """Les lignes communes et celles d'UNE option (la plus fournie) : le bordereau décrit une
    seule installation, les organes de deux options ne s'additionnent pas."""
    par_option = {}
    for ligne in lignes:
        par_option.setdefault(ligne.variante or '', []).append(ligne)
    communes = par_option.pop('', [])
    return communes + max(par_option.values(), default=[],
                          key=lambda groupe: sum(li.quantite or 0 for li in groupe))


def couvertures(bom, lignes):
    """``{rang: (quantité déjà facturée, [désignations])}`` des lignes de ``bom`` que les
    ``lignes`` du devis couvrent, en tout ou partie."""
    items = {}
    for rang, item in enumerate(bom):
        designation = (item.get('designation') or '') if isinstance(item, dict) else ''
        quantite = _boq_quantite(item.get('quantite')) if designation else None
        poste = _poste_du_nom(designation) if quantite is not None else None
        if poste:
            items[rang] = (poste, quantite, designation, _boq_courant(item.get('spec') or ''))
    factures = {}
    for ligne in lignes:
        for poste in postes_de_la_ligne(ligne):
            factures.setdefault(poste, []).append(ligne)

    couvert = {}
    for rang, (poste, quantite, _nom, _calibre) in items.items():
        if poste in _POSTES_ENTIERS:
            noms = [li.designation for cle in sorted(_COFFRETS_QUI_COUVRENT.get(poste, {poste}))
                    for li in factures.get(cle, ()) if li.quantite]
            if noms:
                couvert[rang] = (quantite, noms)
    commune = next((r for r, i in items.items() if i[0] == COFFRET and r not in couvert), None)
    for rang, (poste, quantite, _nom, _calibre) in items.items():
        if poste == COFFRET_AC and rang not in couvert and commune is not None:
            couvert[rang] = (quantite, [items[commune][2]])   # l'enveloppe commune l'est déjà
    for poste in (DISJONCTEUR_AC, SECTIONNEUR_AC, PARAFOUDRE_AC, DIFFERENTIEL):
        _couvrir_a_l_unite({r: i for r, i in items.items() if i[0] == poste},
                           _de_l_option_la_mieux_dotee(factures.get(poste, ())), couvert)
    return couvert


def _couvrir_a_l_unite(items, lignes, couvert):
    """Un organe vendu couvre un départ : le même calibre d'abord, puis n'importe lequel (une
    étude rangée avant les départs par onduleur porte UN calibre de tête)."""
    restes = [[ligne, Decimal(ligne.quantite or 0)] for ligne in lignes]
    for exact in (True, False):
        for rang, (_poste, quantite, _nom, calibre) in items.items():
            deja, noms = couvert.get(rang, (Decimal('0'), []))
            for reste in restes:
                ligne, libre = reste
                pris = min(libre, quantite - deja)
                if pris <= 0 or (exact and _calibre_de_la_ligne(ligne) != calibre):
                    continue
                reste[1] -= pris
                deja += pris
                noms = [*noms, *([ligne.designation] if ligne.designation not in noms else [])]
            if deja > 0:
                couvert[rang] = (deja, noms)
