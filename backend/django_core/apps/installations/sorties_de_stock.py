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


def _sorties(installation):
    """``(hors_installe, du_magasin)`` : ``{produit_id: quantité}`` sorties pour
    ce chantier hors passage à « Installé » ; et, parmi elles, celles faites à
    la main au magasin."""
    from apps.stock.services_sortie import sorties_retenues
    from .services import _note_consommation_n14
    hors_installe, du_magasin = {}, {}
    for produit_id, note, quantite in sorties_retenues(installation, DEBUT_NOTE_POSE):
        if note == _note_consommation_n14(installation):
            continue
        hors_installe[produit_id] = hors_installe.get(produit_id, 0) + quantite
        if not (note or '').startswith(DEBUT_NOTE_POSE):
            du_magasin[produit_id] = du_magasin.get(produit_id, 0) + quantite
    return hors_installe, du_magasin


def pose_ou_sorti(installation, produit_id):
    """Chantier SANS devis : ce que la pose validée a consommé ou, s'il en est
    sorti davantage avec les sorties du magasin, ce qui est sorti."""
    from .field_capture import _deja_pose_f11
    sorti = _sorties(installation)[0].get(produit_id, 0)
    return max(Decimal(str(_deja_pose_f11(installation).get(produit_id) or 0)), Decimal(sorti))


def deja_sorti_sans_devis(installation, poses):
    """``{'sorti', 'cumul'}`` de ``field_capture._quantite_a_sortir`` pour un
    chantier sans devis ; None tant que le magasin n'a rien sorti pour lui
    (toute la pose sort alors du stock)."""
    hors_installe, du_magasin = _sorties(installation)
    if not du_magasin:
        return None
    return {'cumul': poses, 'sorti': {
        pid: max(poses.get(pid, 0), hors_installe.get(pid, 0)) for pid in {*poses, *hors_installe}}}
