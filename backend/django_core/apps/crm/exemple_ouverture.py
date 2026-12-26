"""PEM21 — quelle fiche d'exemple la requête en cours a ouverte.

Lu par ``models.py`` : n'importe rien des apps, sinon les modèles du CRM
tireraient ceux des autres domaines.
"""
from contextlib import contextmanager
from contextvars import ContextVar

from django.db.models import Q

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


@contextmanager
def fermee():
    """Chaque requête commence et finit fiche fermée, même après une erreur."""
    jeton = _ouverte.set(None)
    try:
        yield
    finally:
        _ouverte.reset(jeton)
