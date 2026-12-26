"""Lectures du parc par numéro de série, pour les autres domaines."""
from .models import Equipement


def equipements_du_numero(company, fragment):
    """ASTK294 — équipements du parc dont le numéro contient ``fragment``, pour
    la frise d'un numéro de ``apps.stock`` (lecture seule)."""
    return list(Equipement.objects.filter(company=company, numero_serie__icontains=fragment).select_related(
        'installation__client', 'created_by').order_by('pk'))
