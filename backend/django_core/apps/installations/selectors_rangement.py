"""Où un article est rangé au dépôt, lu dans les casiers. Lecture seule."""
from .models import BinAffectation


def _texte(allee, casier, code):
    morceaux = [f'allée {allee}' if allee else '', casier or '']
    return ', '.join(m for m in morceaux if m) or (code or '')


def rangements_du_depot(company):
    """``{produit_id: texte}`` au dépôt principal, en une requête.

    Le casier le plus fourni ; à quantité égale, l'ordre de parcours du
    magasin. Un article sans casier garni est absent : rien n'est deviné.
    """
    lignes = (BinAffectation.objects
              .filter(company=company, quantite__gt=0, bin__company=company,
                      bin__archived=False, bin__emplacement__is_principal=True)
              .order_by('produit_id', '-quantite', 'bin__ordre', 'bin__code', 'pk')
              .values_list('produit_id', 'bin__allee', 'bin__casier', 'bin__code'))
    rangements = {}
    for produit_id, allee, casier, code in lignes:
        texte = _texte((allee or '').strip(), (casier or '').strip(), (code or '').strip())
        if texte:
            rangements.setdefault(produit_id, texte)
    return rangements
