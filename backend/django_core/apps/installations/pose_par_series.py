"""ACHT1984 (D-CHL5-64) — « Consommé » : la quantité des panneaux et des
onduleurs vient des numéros de série relevés sur le chantier, sans saisie.

Le compte est celui des autres écrans (``selectors_lot.series_suivies``). Un
genre sans aucun numéro reste saisi à la main. Une réconciliation validée
n'est jamais recalculée. Un appareil posé sans numéro lisible s'ajoute à la
main, sur sa propre ligne hors devis, avec une justification (D-CHL5-86)."""
from decimal import Decimal, InvalidOperation

MESSAGE_QUANTITE_DES_SERIES = (
    "Cette quantité vient des numéros de série relevés : elle ne se tape pas. "
    "Ajoutez ou retirez un numéro de série pour la changer.")

MESSAGE_SANS_NUMERO = (
    "Justification obligatoire : dites pourquoi le numéro de série de cet "
    "appareil n'est pas relevé.")


def justification_exigee(cons, produit, justification):
    """D-CHL5-86 — la justification, ou 400 au champ quand un article compté sur ses séries
    s'ajoute à la main sans dire pourquoi."""
    if produit is not None and not justification.strip() and cons.lignes.filter(
            hors_nomenclature=False, produit=produit, quantite_source='series').exists():
        from rest_framework.exceptions import ValidationError
        raise ValidationError({'justification': [MESSAGE_SANS_NUMERO]})
    return justification


def sans_numero(lignes):
    """``{produit_id: quantité}`` ajoutée à la main à côté du compte des séries."""
    suivis, ajouts = {li.produit_id for li in lignes if getattr(li, 'quantite_source', '') == 'series'}, {}
    for li in lignes:
        if li.hors_nomenclature and li.produit_id in suivis:
            ajouts[li.produit_id] = ajouts.get(li.produit_id, 0) + li.quantite_utilisee
    return ajouts


def contredit_les_series(ligne, saisie):
    """Une quantité tapée, différente du compte, sur une ligne qui suit les
    séries. Illisible : le contrôle de la quantité répond, pas celui-ci."""
    if ligne.quantite_source != 'series':
        return False
    try:
        valeur = Decimal(str(saisie))
    except InvalidOperation:
        return False
    return valeur.is_finite() and valeur != ligne.quantite_utilisee


def quantite_acceptee(ligne, quantite):
    """La quantité tapée, ou 409 au champ si elle contredit les séries."""
    if contredit_les_series(ligne, quantite):
        from core.conflit_etat import ConflitEtat
        raise ConflitEtat({'quantite_utilisee': [MESSAGE_QUANTITE_DES_SERIES]})
    return quantite


def _deja_comptees(series, passages):
    """Séries déjà comptées par les passages validés d'un article. Un passage
    compté par ses séries les couvre toutes ; un passage saisi à la main ne
    couvre que les numéros relevés pendant lui."""
    saisies, par_series = {}, {}
    for p in passages:
        cible = par_series if p['quantite_source'] == 'series' else saisies
        iv = p['consommation__intervention_id']
        cible[iv] = cible.get(iv, 0) + (p['t'] or 0)
    return sum(par_series.values()) + sum(
        min(qte, sum(1 for s in series if s['intervention'] == iv))
        for iv, qte in saisies.items() if iv not in par_series)


def quantites(lignes, series, passages):
    """``{id de ligne: quantité}`` des lignes qui suivent les séries.

    ``series`` : ``{produit_id: [série]}`` du chantier entier ; ``passages`` :
    les lignes déjà validées, dont les séries ne se comptent pas deux fois.
    Après un passage saisi à la main, un numéro relevé en retard ne se
    distingue pas d'un panneau neuf : le total s'arrête alors au prévu, pour ne
    jamais sortir deux fois le même matériel du stock."""
    par_produit = {}
    for li in lignes:
        if li.produit_id in series:
            par_produit.setdefault(li.produit_id, []).append(li)
    comptes = {}
    for pid, siennes in par_produit.items():
        avant = [p for p in passages if p['produit_id'] == pid]
        reste = len(series[pid]) - _deja_comptees(series[pid], avant)
        if any(p['quantite_source'] != 'series' and p['t'] for p in avant):
            reste = min(reste, sum(li.quantite_prevue for li in siennes)
                        - sum(p['t'] or 0 for p in avant))
        reste = max(reste, 0)
        for li in siennes[:-1]:
            comptes[li.id] = min(reste, li.quantite_prevue)
            reste -= comptes[li.id]
        comptes[siennes[-1].id] = reste
    return comptes


def _lignes(cons):
    return list(cons.lignes.filter(hors_nomenclature=False, produit__isnull=False)
                .select_related('produit__categorie').order_by('ordre', 'id'))


def _passages_valides(installation):
    """Hors lignes ajoutées à la main : elles n'ont, par définition, aucun numéro."""
    from django.db.models import Sum
    from .models import ConsommationLigne
    return list(ConsommationLigne.objects.filter(
        consommation__intervention__installation=installation,
        stock_applique=True, hors_nomenclature=False, produit__isnull=False).order_by()
        .values('consommation__intervention_id', 'produit_id', 'quantite_source')
        .annotate(t=Sum('quantite_utilisee')))


def _ecrire(ligne, quantite, source):
    """Écrit si la ligne est encore telle que lue et non validée. Sans toucher
    ``date_modification`` : un recompte n'est pas une correction du bureau, une
    justification écrite hors ligne ne doit pas y voir un conflit."""
    from .models import ConsommationLigne
    return ConsommationLigne.objects.filter(
        pk=ligne.pk, consommation__valide=False, stock_applique=False,
        quantite_utilisee=ligne.quantite_utilisee, quantite_source=ligne.quantite_source,
    ).update(quantite_utilisee=quantite, quantite_source=source)


def suivre(cons):
    """Aligne les lignes de panneaux et d'onduleurs sur les séries relevées. Une
    quantité tapée que le compte remplace est notée au journal ; une ligne dont
    toutes les séries ont été retirées redevient à saisir, à zéro."""
    from . import intervention_activity
    from .selectors_lot import series_suivies
    lignes, installation = _lignes(cons), cons.intervention.installation
    if not lignes or installation is None:
        return
    series = series_suivies(installation, {
        li.produit_id: li.produit for li in lignes}.values())
    comptes = quantites(lignes, series, _passages_valides(installation)) if series else {}
    for li in lignes:
        suivie = li.quantite_source == 'series'
        if li.id not in comptes and not suivie:
            continue
        cible = (comptes.get(li.id, 0), 'series' if li.id in comptes else 'saisie')
        if cible == (li.quantite_utilisee, li.quantite_source):
            continue
        ecrite = _ecrire(li, *cible)
        if ecrite and not suivie and li.quantite_utilisee and li.quantite_utilisee != cible[0]:
            intervention_activity.log_note(
                cons.intervention, None,
                f"{li.designation} : quantité saisie {li.quantite_utilisee:.0f} remplacée par "
                f"{cible[0]:.0f}, le compte des numéros de série relevés.")
