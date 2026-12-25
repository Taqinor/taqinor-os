"""Garantie de pose du chantier — écriture demandée par le dossier contractuel.

Module frère de ``services.py`` (fichier-mur : il ne grossit plus).
"""
from .models import Installation


def poser_garantie_installation_mois(company_id, installation_id, mois):
    """Dossier contractuel (03/12/2026) — la durée de la garantie de pose
    retenue au CONTRAT s'écrit aussi sur le chantier, pour que le SAV compte
    la même (``garantie_installation_mois``). Portée : la société ; écrit
    seulement une durée valide qui change. Rend True si le chantier a bougé."""
    if not mois or isinstance(mois, bool) or not 0 < int(mois) <= 32767:
        return False
    chantier = Installation.objects.filter(
        company_id=company_id, pk=installation_id).first()
    if chantier is None or chantier.garantie_installation_mois == int(mois):
        return False
    chantier.garantie_installation_mois = int(mois)
    chantier.save(update_fields=['garantie_installation_mois'])
    return True


def retablir_garantie_installation_mois(company_id, installation_id, posee, avant):
    """« Rétablir » du dossier contractuel — la durée ``posee`` par un acte
    redevient ``avant`` (None : le chantier n'en portait pas). Une durée
    changée depuis sur la fiche reste. Rend True si le chantier a bougé."""
    chantier = Installation.objects.filter(
        company_id=company_id, pk=installation_id,
        garantie_installation_mois=posee).first()
    if chantier is None or posee == avant:
        return False
    chantier.garantie_installation_mois = avant
    chantier.save(update_fields=['garantie_installation_mois'])
    return True
