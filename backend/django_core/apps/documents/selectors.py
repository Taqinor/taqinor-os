"""Lectures des documents de chantier offertes aux autres applications."""
from apps.installations.models import Installation

# ADOC72 — messages des refus d'état (409 {detail}), forme d'erreur DRF déjà
# consommée par la fiche chantier (InstallationDetail.jsx, ADOC73).
MSG_CHANTIER_ANNULE = 'Chantier annulé'
MSG_PAS_INSTALLE = 'Disponible une fois le chantier installé'
MSG_RECETTE_NON_CONFORME = (
    "Attestation de fin de travaux impossible : recette non conforme")


def _chantier_installe(chantier):
    """ADOC72 — statut CANONIQUE (statuts hérités rabattus) au rang ≥
    « installé » dans ``Installation.STATUT_ORDER`` — même règle que
    ``pvReady`` de la fiche chantier. Un statut inconnu n'est pas installé."""
    canonique = Installation.canonical_statut(chantier.statut)
    ordre = [str(s) for s in Installation.STATUT_ORDER]
    if canonique not in ordre:
        return False
    return ordre.index(canonique) >= ordre.index(
        str(Installation.Statut.INSTALLE))


def _recette_non_conforme(chantier):
    record = getattr(chantier, 'commissioning_record', None)
    if record is None:
        return False
    return record.resultat == record.Resultat.NON_CONFORME


def motif_du_refus(chantier, attestation_type=None):
    """Pourquoi un document après-vente du chantier ne peut pas être émis, ou
    ``None`` s'il le peut : LA règle de la route du PDF et de la liste de
    l'archive documentaire, qui ne propose que ce que la route rendra."""
    if chantier.annule:
        return MSG_CHANTIER_ANNULE
    if not _chantier_installe(chantier):
        return MSG_PAS_INSTALLE
    if attestation_type == 'fin_travaux' and _recette_non_conforme(chantier):
        return MSG_RECETTE_NON_CONFORME
    return None


def attestation_ouverte(chantier, user):
    """ADOC202 — l'attestation ne s'ouvre qu'à la portée propriétaire du
    chantier (D-ADOC-VER4-1), plus étroite que la fiche : LA règle de sa route
    et de l'archive documentaire."""
    from apps.installations.selectors import scoper_chantiers
    return scoper_chantiers(
        Installation.objects.filter(pk=chantier.pk), user).exists()
