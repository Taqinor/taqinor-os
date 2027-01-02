"""L5 Reporting (D15) — refaire chaque ligne du journal des ventes.

L'export des ventes écrit le prix AVANT remise et un total HT NET de toutes les
remises : le comptable ne pouvait pas refaire le calcul. Deux colonnes le
permettent : la remise que la facture déclare (ligne puis remise globale), et ce
qui reste pour retomber sur la facture (centimes, arrondi à la centaine).
Qté × P.U. HT − Remise HT − Arrondi HT = Total HT, au centime, sur toute ligne
qui porte une quantité."""
from decimal import ROUND_HALF_UP, Decimal

from .paquet_tva import HT, PU, QTE, REF, TYPE, ZERO

ENTETES = ('Remise HT', 'Arrondi HT')
NOTE_JOURNAL = 'Qté × P.U. HT − Remise HT − Arrondi HT = Total HT'
CENT = Decimal('100')


def _q(valeur):
    return Decimal(str(valeur)).quantize(Decimal('0.01'), ROUND_HALF_UP)


def _prendre_net(lignes, quantite, prix, total):
    """Le net remisé de la ligne de facture écrite ici : même quantité et même
    prix, la plus proche du total (``None`` si aucune : jamais une autre)."""
    memes = [li for li in lignes if (li[0].quantite, li[0].prix_unitaire) == (quantite, prix)]
    if not memes:
        return None
    choisie = min(memes, key=lambda li: abs(li[1] - total))
    lignes.remove(choisie)
    return choisie[1]


def _nets(facture):
    reste = 1 - Decimal(facture.remise_globale or 0) / CENT
    return [(li, _q(li.total_ht * reste)) for li in facture.lignes.all()]


def calculer_remises(ws, factures):
    """``({rang: (remise, arrondi)}, [références dont le reste dépasse un
    arrondi])``. ``factures`` : celles du journal."""
    par_ref = {f.reference: (f, _nets(f)) for f in factures}
    calculs, restes = {}, {}
    for cellules in ws.iter_rows(min_row=2):
        valeurs = [c.value for c in cellules]
        if (valeurs[QTE] in (None, '') or valeurs[REF] not in par_ref
                or valeurs[TYPE] in ('Avoir', 'Note de débit')):
            continue
        facture, lignes = par_ref[valeurs[REF]]
        quantite, prix = (Decimal(str(valeurs[c])) for c in (QTE, PU))
        brut = _q(quantite * prix)
        total = _q(valeurs[HT])
        net = _prendre_net(lignes, quantite, prix, total)
        remise = ZERO if net is None else brut - net
        arrondi = brut - remise - total
        calculs[cellules[0].row] = (remise, arrondi)
        somme, nombre = restes.get(facture.reference, (ZERO, 0))
        restes[facture.reference] = (somme + arrondi, nombre + 1)
    ecarts = []
    for reference, (somme, nombre) in restes.items():
        facture = par_ref[reference][0]
        palier = (facture.arrondi_pas or 0) * (facture.arrondi_unites or 1)
        if abs(somme) > palier + Decimal('0.02') * nombre:
            ecarts.append(reference)
    return calculs, ecarts


def inserer_remises(ws, calculs):
    """Les deux colonnes, entre le prix unitaire et le total HT."""
    gras = ws.cell(1, HT + 1).font.copy()
    ws.insert_cols(HT + 1, len(ENTETES))
    for i, titre in enumerate(ENTETES, HT + 1):
        ws.cell(1, i, titre).font = gras
        for rang, montants in calculs.items():
            ws.cell(rang, i, float(montants[i - HT - 1]))
