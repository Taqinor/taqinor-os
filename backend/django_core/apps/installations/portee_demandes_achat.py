"""Qui lit quelle demande d'achat.

Qui achète, approuve ou gère le magasin les lit toutes. Les autres (le
technicien) lisent les leurs et celles des chantiers qu'ils lisent, sans le
fournisseur suggéré ni les prix.
"""
from django.db.models import Q

from apps.stock.droits_magasin import gere_le_magasin
from core.permissions import _user_has_or_legacy

from .models import DemandeAchat, Installation
from .selectors_portee import chantiers_du_compte

DROITS_DE_TOUT_LIRE = ('achats_commander', 'approuver_demande_achat')

#: Ce que les autres ne reçoivent pas, et n'effacent pas en le renvoyant vide.
CLES_DU_BUREAU = ('fournisseur_suggere', 'prix_estime', 'total_estime', 'montant_estime')


def lit_toutes_les_demandes(user):
    return gere_le_magasin(user) or any(
        _user_has_or_legacy(user, code) for code in DROITS_DE_TOUT_LIRE)


def demandes_lues(qs, user):
    """``qs`` (demandes, déjà bornées à la société) réduit à ce que ``user`` lit."""
    if lit_toutes_les_demandes(user):
        return qs
    chantiers = chantiers_du_compte(
        Installation.objects.filter(company_id=user.company_id), user)
    return qs.filter(Q(created_by=user) | Q(chantier_id__in=chantiers.values('pk')))


def demandes_du_compte(user):
    """Les demandes de sa société que ``user`` lit."""
    return demandes_lues(DemandeAchat.objects.filter(company_id=user.company_id), user)


def lignes_lues(qs, user):
    """``qs`` (lignes) réduit aux demandes que ``user`` lit."""
    if lit_toutes_les_demandes(user):
        return qs
    return qs.filter(demande__in=demandes_lues(
        DemandeAchat.objects.filter(company_id=user.company_id), user))


def demande_lue(demande, user):
    """Vrai si ``demande`` est de la société de ``user`` et qu'il la lit."""
    return demandes_lues(DemandeAchat.objects.filter(
        pk=demande.pk, company_id=user.company_id), user).exists()
