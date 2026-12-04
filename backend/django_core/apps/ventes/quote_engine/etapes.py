"""« Prochaines étapes » — l'ordre des deux premières étapes d'un devis.

Fondateur 03/12/2026 : la visite technique, gratuite et sans engagement, AVANT
la signature (+ acompte) pour les nouveaux rendus (drapeau
``visite_avant_signature``, ``regles_calcul.COUPURE_VISITE_AVANT_SIGNATURE``).

Module à part parce que les deux moteurs de rendu qui impriment ces étapes
(``residential/trust.py::build`` et ``generate_devis_premium.py``) sont une
fonction et un fichier « murs » (garde C20) : ils ne grossissent pas, la règle
vit donc ici, une seule fois, pure.
"""


def ordre_etapes(visite_avant, signature, visite, gratuite, *, bloc=False):
    """Les étapes 1 et 2, chacune ``(titre, sous-titre)``.

    ``signature`` et ``visite`` sont les deux couples d'hier (la visite porte
    son délai, ou ``''``). Sans drapeau : ``(signature, visite)``, à l'octet
    près. Avec : la visite d'abord, sous-titrée ``gratuite`` puis de son délai
    sur une seconde ligne ; ``bloc`` enveloppe ce sous-titre pour le moteur
    résidentiel (aligné en fin de ligne, comme les autres sous-titres).
    """
    if not visite_avant:
        return signature, visite
    sous = gratuite + (f"<br>{visite[1]}" if visite[1] else "")
    if bloc:
        sous = f'<span style="display:block;text-align:end;">{sous}</span>'
    return (visite[0], sous), signature
