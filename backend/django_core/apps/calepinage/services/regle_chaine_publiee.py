"""ACAL645 — la règle de chaîne publiée, extraite de ``electrique.py``.

Extraction pure (aucun changement de comportement) : ``electrique.py``
(≥ 2 000 lignes) ne grossit pas pour la tâche qui compte les optimiseurs sur
les seuls modules marqués. Importée en tête de ``electrique.py`` sous l'ancien
nom ; ``_regle_de_chaine`` y reste et est lue à l'appel (import local : le
noyau de ce module ne dépend pas de ``electrique`` au chargement).
"""


def _regle_chaine_publiee(conception, optimiseur_specs, designation,
                          onduleur_sku=None):
    """La règle de chaîne appliquée — fiche module lue sur la conception."""
    from .electrique import _regle_de_chaine

    return _regle_de_chaine(specs_module_de_regle(conception), None,
                            optimiseur_specs, designation=designation,
                            onduleur_sku=onduleur_sku)


def specs_module_de_regle(conception):
    """Voc, Isc, Pmax confrontés aux bornes d'entrée de l'optimiseur.

    Mono-module : la fiche de l'entrée, telle quelle. Modules mixtes
    (``Conception.modules_par_pan``, ACAL885) : borne par borne, la valeur du
    module POSÉ le plus contraignant — chaque module passe par un optimiseur.
    """
    modules = [spec for _pan, spec in getattr(
        conception, 'modules_par_pan', ()) or ()] or [
        getattr(conception.entree, 'module', None)]
    modules = [spec for spec in modules if spec is not None]
    if not modules:
        return {}
    specs = {}
    for cle in ('voc_v', 'isc_a', 'pmax_wc'):
        valeurs = [getattr(spec, cle) for spec in modules]
        specs[cle] = None if None in valeurs else max(valeurs)
    return specs
