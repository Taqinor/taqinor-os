"""La pièce de la vente que citent la livraison, la réception et le quitus :
le contrat d'installation une fois ÉMIS, sinon le devis accepté (D-ACTR-4) —
jamais un contrat resté brouillon.
"""
from .gabarits import A_PRECISER
from .rendu import composants as C

#: (contrat émis, devis seul, devis cité après le contrat).
_FORMES = {
    'fr': ('contrat {contrat} du {date}', 'devis {devis}',
           ' et au devis {devis}'),
    'ar': ('العقد {contrat} المؤرَّخ في {date}', 'عرض الأثمان {devis}',
           ' وفي عرض الأثمان {devis}'),
}


def reperes(contrat, date_contrat, devis, langue='fr'):
    """``{piece_vente, et_au_devis}`` ; ``date_contrat`` : la date du contrat
    émis, None tant qu'il ne l'est pas. ``et_au_devis`` est un fragment collé
    à ``piece_vente`` (une espace en tête), vide quand elle est déjà le
    devis."""
    avec_contrat, sans_contrat, suite = _FORMES[langue]
    devis = devis or A_PRECISER[langue]
    if not date_contrat:
        return {'piece_vente': sans_contrat.format(devis=devis),
                'et_au_devis': ''}
    return {'piece_vente': avec_contrat.format(
                contrat=contrat, date=C.date_longue(date_contrat,
                                                    langue=langue)),
            'et_au_devis': suite.format(devis=devis)}
