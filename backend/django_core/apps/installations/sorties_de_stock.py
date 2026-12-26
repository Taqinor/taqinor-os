"""Ce qui est déjà sorti du stock pour un chantier, sorties du magasin comprises.

Chantier né d'un devis : ``ventes.selectors.sorties_de_la_vente`` compte tout ce
qui est sorti sous sa référence. Sans devis, c'est ce module.
"""
from decimal import Decimal

DEBUT_NOTE_POSE = 'Consommation réelle intervention '


def chantier_de_reference(company, reference):
    """Le chantier de la société qui porte EXACTEMENT cette référence."""
    from .models import Installation
    return Installation.objects.filter(company=company, reference=reference).first()


def chantiers_servis(chantiers):
    """``{pk: {id, reference, nom, ville, date_pose}}`` : le chantier tel que
    le magasin le nomme (client préchargé par l'appelant)."""
    from .date_de_pose import dates_de_pose
    from .selectors_promesses import _nom_du_client
    chantiers = list(chantiers)
    if not chantiers:
        return {}
    dates = dates_de_pose(chantiers)
    return {inst.pk: {
        'id': inst.pk, 'reference': inst.reference, 'nom': _nom_du_client(inst) or inst.reference,
        'ville': (inst.site_ville or '').strip() or None,
        'date_pose': dates[inst.pk].isoformat() if dates[inst.pk] else None} for inst in chantiers}


def _poses_en_lot(chantiers):
    """``{pk: {produit_id: Σ posé}}`` des poses validées, une requête."""
    from django.db.models import Sum
    from .models import ConsommationLigne
    poses = {c.pk: {} for c in chantiers}
    for pk, produit_id, total in ConsommationLigne.objects.filter(
            consommation__intervention__installation_id__in=list(poses), stock_applique=True,
            produit__isnull=False).order_by().values_list(
                'consommation__intervention__installation_id', 'produit_id').annotate(Sum('quantite_utilisee')):
        poses[pk][produit_id] = total or 0
    return poses


def _sorties_en_lot(chantiers):
    """``({pk: {produit_id: quantité}}, {pk sorti autrement que par une pose})``
    : TOUT ce qui est sorti du stock pour ces chantiers, une requête. Une sortie
    est une sortie : pose validée, passage à « Installé » ou main du magasin."""
    from apps.stock.services_sortie import sorties_retenues
    from .services import _note_consommation_n14
    sorties, autrement = {c.pk: {} for c in chantiers}, set()
    for pk, produit_id, note, quantite in sorties_retenues(
            chantiers, DEBUT_NOTE_POSE, {_note_consommation_n14(c) for c in chantiers}):
        sorties[pk][produit_id] = sorties[pk].get(produit_id, 0) + quantite
        if quantite > 0 and not (note or '').startswith(DEBUT_NOTE_POSE):
            autrement.add(pk)
    return sorties, autrement


def _le_plus_grand(poses, sorties):
    """Posé et sorti disent les mêmes unités : elles comptent une fois, au plus
    grand des deux (une pose peut dépasser ce que le stock contenait)."""
    return {pid: max(Decimal(str(poses.get(pid, 0))), Decimal(sorties.get(pid, 0)))
            for pid in {*poses, *sorties}}


def poses_ou_sortis(chantiers):
    """``{pk: {produit_id: quantité}}`` déjà parties pour ces chantiers SANS
    devis, HORS ventes soldées : l'appelant ajoute les marqueurs, et le total
    vaut alors le plus grand de « posé » et « mouvements + vendu ». Trois
    requêtes, quel que soit leur nombre."""
    from .services_solde_vente import net_marqueurs_en_lot
    chantiers = list(chantiers)
    if not chantiers:
        return {}
    poses, sorties = _poses_en_lot(chantiers), _sorties_en_lot(chantiers)[0]
    vendus = net_marqueurs_en_lot(chantiers)
    return {c.pk: _le_plus_grand(
        {pid: Decimal(str(qte)) - vendus[c.pk].get(pid, 0) for pid, qte in poses[c.pk].items()},
        sorties[c.pk]) for c in chantiers}


def pose_ou_sorti(installation, produit_id):
    """:func:`poses_ou_sortis` d'un seul chantier et d'un seul article."""
    return poses_ou_sortis([installation])[installation.pk].get(produit_id, Decimal('0'))


def deja_sorti_sans_devis(installation, poses):
    """``{'sorti', 'cumul'}`` de ``field_capture._quantite_a_sortir`` pour un
    chantier sans devis ; None tant que seules des poses ont sorti du stock pour
    lui (toute la pose suivante en sort alors). Ce que le passage à « Installé »
    a sorti et ce qu'une vente a soldé comptent comme le reste."""
    from .services_solde_vente import net_marqueurs_en_lot
    sorties, autrement = _sorties_en_lot([installation])
    vendus = net_marqueurs_en_lot([installation])[installation.pk]
    if installation.pk not in autrement and not any(vendus.values()):
        return None
    partis = dict(sorties[installation.pk])
    for pid, qte in vendus.items():
        partis[pid] = partis.get(pid, 0) + qte
    return {'cumul': poses, 'sorti': _le_plus_grand(poses, partis)}
