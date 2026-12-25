"""Le matériel de protection DC du catalogue, lu par sa tension assignée (sorti de ``selectors.py``, fichier-mur)."""


def tensions_organes_dc(company):
    """``((organe, tension assignée en V), …)`` du matériel de protection DC ACTIF
    du catalogue de ``company``, dans les mots du moteur électrique (un
    interrupteur DC est un sectionneur). Une fiche sans tension n'apporte
    rien ; sans société : ``()``. Aucun prix n'est lu ici."""
    from .models import FicheTechnique
    from .selectors import produits_par_type_fiche_qs

    if company is None:
        return ()
    lignes = (produits_par_type_fiche_qs(company, FicheTechnique.TypeFiche.PROTECTION)
              .filter(fiche_technique__prot_cote='dc', fiche_technique__prot_tension_v__gt=0)
              .values_list('fiche_technique__prot_type', 'fiche_technique__prot_tension_v'))
    organes = {'interrupteur': 'sectionneur', 'sectionneur': 'sectionneur',
               'parafoudre': 'parafoudre', 'fusible': 'fusible'}
    return tuple(sorted({(organes[type_], float(tension)) for type_, tension in lignes if type_ in organes}))
