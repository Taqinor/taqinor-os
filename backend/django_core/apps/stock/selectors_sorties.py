"""Ce qui est vraiment sorti du stock, annulations comprises (L5 Stock)."""


def sans_les_annules(mouvements):
    """Les ``mouvements`` moins ceux qui ont été annulés et moins leurs
    inverses : une sortie annulée n'a rien sorti. L'inverse s'écrit sous sa
    propre référence (« ANNUL-… ») : lue par la seule référence du document, la
    sortie annulée comptait encore. Le registre, lui, garde les deux."""
    return mouvements.filter(contexte_annulation__isnull=True, contexte__annulation_de__isnull=True)
