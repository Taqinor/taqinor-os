"""La tension du matériel DC dans l'étude électrique d'un devis (sorti de ``electrical_service.py``, fichier-mur)."""


def tensions_du_devis(devis):
    """:func:`apps.stock.selectors_organes_dc.tensions_organes_dc` pour la société du devis."""
    from apps.stock.selectors_organes_dc import tensions_organes_dc

    return tensions_organes_dc(getattr(devis, "company", None))


def pour_empreinte(entree):
    """``{'tensions_organes_dc': …}`` quand une chaîne du champ peut dépasser le matériel DC courant : l'étude rangée
    d'un devis ouvert est alors relue. ``{}`` sinon : toute autre empreinte reste celle d'avant."""
    from core.electrique.tensions_dc import TENSION_ORGANE_DC_V

    plus_grand_pan = max((groupe.nb_modules for groupe in entree.groupes), default=0)
    if not entree.chaines_inegales_sur_bloquant_seul:
        return {}
    voc_du_pan = plus_grand_pan * entree.module.tension_voc_a(entree.temp_froid_c)
    if min(entree.onduleur.v_max_abs or 0, voc_du_pan) <= TENSION_ORGANE_DC_V:
        return {}
    return {"tensions_organes_dc": [list(couple) for couple in entree.tensions_organes_dc]}
