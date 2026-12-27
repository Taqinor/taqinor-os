"""PEM21 — quelle fiche d'exemple la requête en cours a ouverte.

Lu par les gestionnaires des modèles de ``crm`` et de ``ventes`` : dans
``core``, sinon chacun de ces modèles tirerait ceux de l'autre domaine.
"""
from contextlib import contextmanager
from contextvars import ContextVar

from django.db.models import Q

from core.numbering import PREFIXE_EXEMPLE

#: PEM21 — le nom de la fiche d'exemple (le journal d'audit la reconnaît
#: à ce préfixe).
NOM_FICHE_EXEMPLE = 'Client d’exemple'
#: Les fiches ouvertes avant gardent leur nom : le journal les écarte aussi.
ANCIEN_NOM_FICHE_EXEMPLE = 'Exemple (votre fiche d’essai)'

_ouverte = ContextVar('crm_fiche_exemple_ouverte', default=None)


def lead_ouvert():
    """L'id du lead d'exemple ouvert par la requête en cours, ou ``None``."""
    return (_ouverte.get() or (None, None))[0]


def ouvrir(lead):
    """Rend ``lead`` et son client visibles jusqu'à la fin de la requête."""
    _ouverte.set((lead.pk, lead.client_id))


def sans_exemple(qs, rang):
    """``qs`` sans les exemples, sauf celui que la requête a ouvert
    (``rang`` : 0 = lead, 1 = client)."""
    ouvert = _ouverte.get()
    if ouvert is None or ouvert[rang] is None:
        return qs.filter(exemple=False)
    return qs.filter(Q(exemple=False) | Q(pk=ouvert[rang]))


def journal_sans_exemple(qs):
    """PEM26 — les lignes d'audit à COMPTER : le journal reste entier,
    les chiffres qu'on en tire ignorent la fiche et le devis d'exemple."""
    return qs.exclude(Q(object_repr__startswith=NOM_FICHE_EXEMPLE)
                      | Q(object_repr__startswith=ANCIEN_NOM_FICHE_EXEMPLE)
                      | Q(object_repr__startswith=PREFIXE_EXEMPLE))


@contextmanager
def fermee():
    """Chaque requête commence et finit fiche fermée, même après une erreur."""
    jeton = _ouverte.set(None)
    try:
        yield
    finally:
        _ouverte.reset(jeton)
