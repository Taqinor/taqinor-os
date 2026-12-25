"""Rendu HTML → PDF des actes du dossier contractuel.

``html_de(contenu)`` est une fonction PURE : un ``contenu`` (le dictionnaire
décrit par ``contract_samples/acte_contenu.json``) donne toujours le même HTML.
``pdf_de(contenu)`` passe par ``core.pdf.render_pdf`` (seule porte WeasyPrint
permise à un document neuf, ARC11).
"""
from .documents import html_de

#: Niveau du RENDU. À augmenter quand le PDF d'un contenu figé INCHANGÉ doit
#: sortir autrement (mots imprimés par le rendu, mise en page) : un PDF déjà
#: rangé porte le niveau de son rendu, et un niveau dépassé le fait refaire
#: (``services.document_a_jour``) — sans toucher au contenu figé ni à sa
#: preuve. 2 (04/12/2026) : le cadre de la société se remplit seul, plus de
#: « Signature et cachet » à poser à la main, plus de cases de paraphe.
#: 3 : un acte signé électroniquement n'imprime plus de ligne à remplir au
#: stylo (CIN, « Représentée par », « Date à porter »).
NIVEAU_RENDU = 3


def pdf_de(contenu):
    """Octets PDF d'un acte, depuis son ``contenu``."""
    from core.pdf import render_pdf
    return render_pdf(html_de(contenu))


__all__ = ['NIVEAU_RENDU', 'html_de', 'pdf_de']
