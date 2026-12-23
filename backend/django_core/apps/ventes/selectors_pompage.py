"""Lectures du devis AGRICOLE pour l'atelier de pose (lecture seule, bornée société)."""


def etat_du_devis_agricole(devis_id, company):
    """``{brouillon}`` du devis agricole, ou ``None`` hors société.

    ``brouillon`` : ses lignes peuvent encore suivre la pose (un devis envoyé garde les siennes)."""
    from .models import Devis

    devis = Devis.objects.filter(
        pk=devis_id, company=company,
        mode_installation=Devis.ModeInstallation.AGRICOLE).only('pk', 'statut').first()
    if devis is None:
        return None
    return {'brouillon': devis.statut == Devis.Statut.BROUILLON}
