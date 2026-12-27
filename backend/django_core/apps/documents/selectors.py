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


def attestations_a_reemettre(chantier):
    """``{type: phrase}`` des attestations du chantier encore au nom de son
    ancien client ; vide (sans requête) tant qu'aucune ne peut être émise."""
    if motif_du_refus(chantier) is not None:
        return {}
    from .builders import attestations_a_reemettre as lire
    return lire(chantier)


def actes_face_au_prix(devis):
    """Les actes du chantier de ``devis`` que touche, ou non, un changement de
    prix : ``(émis, signés)``, en titres. Un acte émis qui porte le prix ou
    l'échéancier redeviendra un brouillon ; un acte signé ne bouge pas."""
    from apps.installations.selectors import installation_for_devis

    from .contrats import types as T
    from .models import ActeContractuel
    company = getattr(devis, 'company', None)
    chantier = (installation_for_devis(devis, company=company)
                if company is not None and devis.pk else None)
    emis, signes = [], []
    if chantier is None or chantier.annule:
        return emis, signes
    for acte in ActeContractuel.objects.filter(
            company=company, chantier=chantier,
            statut__in=(T.EMIS, T.SIGNE)).order_by('id'):
        if acte.statut == T.SIGNE:
            liste = signes
        elif acte.contenu and not ({'prix', 'echeancier'} & set(acte.contenu)):
            continue
        else:
            liste = emis
        if T.TITRES[acte.type] not in liste:
            liste.append(T.TITRES[acte.type])
    return emis, signes
