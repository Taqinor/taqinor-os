"""Où se trouve, à l'écran de l'atelier, ce qu'un texte servi demande d'ouvrir — UNE formule.

Le panneau « Affiner ma consommation » est masqué en mode « Guidé » (le mode par défaut) : un
texte qui le cite dit donc l'étape ET le mode. Lue par le calepinage et par le devis (ventes) ;
les textes écrits hors Python (``explications.json``, repli de l'écran) sont tenus égaux par
``apps/ventes/tests/test_acal_contrats_ventes_f06.py``.

Noyau pur : stdlib seule, aucune entrée-sortie, aucune globale mutable.
"""


def lieu_affiner_consommation(precision=''):
    """Le bouton, son étape et son mode ; ``precision`` suit le nom de l'étape (« du calepinage »)."""
    return "« Affiner ma consommation » à l'étape Panneaux%s, en mode Expert" % precision
