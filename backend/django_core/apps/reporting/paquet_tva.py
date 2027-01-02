"""L5 Reporting (D15, R2) — les taux de TVA du paquet comptable.

L'export des ventes lit le taux d'un document à montants figés dans son
en-tête : un document à 10 % et 20 % sans ventilation enregistrée y porte un
« taux mélangé » (18,20 %) qui n'existe pas. Ici un taux n'est JAMAIS déduit
d'une division : le document est réparti par les taux que ses PROPRES lignes
déclarent, quand elles retombent sur sa TVA ; sinon il est nommé, à part."""
from decimal import Decimal

from apps.facturation.totaux import ventilation_document_fige
from apps.parametres.models_taxes import TAUX_TVA_MAROCAINS
from apps.ventes.models import Avoir, NoteDebit

TAUX_LEGAUX = {Decimal(t['taux']) for t in TAUX_TVA_MAROCAINS}
NON_VENTILE = 'non ventilé'
MODELES = {'Avoir': Avoir, 'Note de débit': NoteDebit}
ZERO = Decimal('0')
# Les arrondis au centime d'une pièce (palier compris), jamais un autre taux.
TOLERANCE = Decimal('0.50')

# Colonnes du journal des ventes.
REF, TYPE, QTE, PU, HT, TAUX, TVA, TTC = 0, 2, 6, 7, 8, 9, 10, 11


def _montant(valeur):
    return Decimal(str(valeur or 0)).quantize(Decimal('0.01'))


def ecrire_taux(taux):
    """« 10 % », « 5,5 % »."""
    return f'{Decimal(taux).normalize():f}'.replace('.', ',') + ' %'


def _tient(taux, ht, tva):
    """Un taux légal, et une TVA qui est bien ce taux de la base."""
    return taux in TAUX_LEGAUX and abs(ht * taux / 100 - tva) <= TOLERANCE


def _par_ses_lignes(document, ht, tva):
    """``[(taux, ht, tva)]`` par les taux déclarés des lignes, ou ``None``."""
    bases = {}
    for ligne in document.lignes.all():
        if ligne.taux_tva is None:
            return None
        bases[ligne.taux_tva] = bases.get(ligne.taux_tva, ZERO) + ligne.total_ht
    paniers = [{'taux': t, 'base_ht': b, 'montant': b * t / 100}
               for t, b in sorted(bases.items())]
    if len(paniers) == 1:
        parts = [(paniers[0]['taux'], ht, tva)]
    else:
        parts = [tuple(Decimal(p[c]) for c in ('taux', 'base_ht', 'montant'))
                 for p in ventilation_document_fige(
                     paniers, ht + tva, ht=ht, tva=tva) or ()]
    return parts if parts and all(_tient(*p) for p in parts) else None


def _douteuses(ws):
    """``{(référence, type): [n° de ligne]}`` : les taux qui ne tiennent pas.
    La TVA se juge par document et par taux, l'arrondi d'une ligne à l'autre
    se compensant dans la pièce."""
    groupes = {}
    for cellules in ws.iter_rows(min_row=2):
        valeurs = [c.value for c in cellules]
        if valeurs[TAUX] is None:
            continue
        cle = (valeurs[REF], valeurs[TYPE], Decimal(str(valeurs[TAUX])))
        groupe = groupes.setdefault(cle, [ZERO, ZERO, []])
        groupe[0] += _montant(valeurs[HT])
        groupe[1] += _montant(valeurs[TVA])
        groupe[2].append(cellules[0].row)
    douteuses = {}
    for (ref, genre, taux), (ht, tva, rangs) in groupes.items():
        if not _tient(taux, ht, tva):
            douteuses.setdefault((ref, genre), []).extend(rangs)
    return douteuses


def _documents(company, cles):
    return {(d.reference, genre): d for genre, modele in MODELES.items()
            for d in modele.objects.filter(
                company=company, reference__in=[r for r, g in cles if g == genre])
            .prefetch_related('lignes')}


def corriger_taux(ws, company):
    """Récrit dans le journal chaque taux qui ne tient pas : une ligne par taux
    réel, ou « non ventilé ». Les totaux du document ne bougent pas."""
    douteuses = _douteuses(ws)
    documents = _documents(company, douteuses)
    remplacements = {}
    for cle, rangs in douteuses.items():
        parts = None
        if len(rangs) == 1 and cle in documents:
            ht, tva = (_montant(ws.cell(rangs[0], c + 1).value) for c in (HT, TVA))
            signe = -1 if ht < 0 else 1
            parts = _par_ses_lignes(documents[cle], signe * ht, signe * tva)
            parts = parts and [(t, signe * h, signe * v) for t, h, v in parts]
        for rang in rangs:
            remplacements[rang] = parts
    # De bas en haut : une ligne insérée ne décale que ce qui est déjà traité.
    for rang in sorted(remplacements, reverse=True):
        parts = remplacements[rang]
        if parts is None:
            ws.cell(rang, TAUX + 1).value = NON_VENTILE
            continue
        modele = [c.value for c in ws[rang]]
        ws.insert_rows(rang + 1, len(parts) - 1)
        for i, (taux, ht, tva) in enumerate(parts):
            ligne = list(modele)
            ligne[HT], ligne[TAUX], ligne[TVA], ligne[TTC] = (
                float(v) for v in (ht, taux, tva, ht + tva))
            for colonne, valeur in enumerate(ligne, 1):
                ws.cell(rang + i, colonne).value = valeur


def nombres_du_journal(ws):
    """R10 — l'export écrit la quantité et le prix unitaire en texte."""
    for ligne in ws.iter_rows(min_row=2, min_col=QTE + 1, max_col=PU + 1):
        for cellule in ligne:
            if isinstance(cellule.value, str) and cellule.value.strip():
                cellule.value = float(cellule.value)


def non_ventiles(lignes):
    """Les références du journal dont le taux n'est pas connu, dans l'ordre."""
    return list(dict.fromkeys(li[REF] for li in lignes if li[TAUX] == NON_VENTILE))


def resume_des_taux(lignes):
    """« Résumé TVA » relu dans le journal corrigé : une ligne par taux légal,
    puis une ligne par document au taux non ventilé."""
    par_taux, a_part = {}, {}
    for li in lignes:
        groupe, cle = ((a_part, li[REF]) if li[TAUX] == NON_VENTILE
                       else (par_taux, Decimal(str(li[TAUX]))))
        base, tva = groupe.get(cle, (ZERO, ZERO))
        groupe[cle] = (base + _montant(li[HT]), tva + _montant(li[TVA]))
    ecrites = [(ecrire_taux(t), *par_taux[t]) for t in sorted(par_taux)]
    ecrites += [(f'Taux non ventilé, à vérifier ({ref})', *a_part[ref]) for ref in a_part]
    return [[nom, float(ht), float(tva), float(ht + tva)] for nom, ht, tva in ecrites]
