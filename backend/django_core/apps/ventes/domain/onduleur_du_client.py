"""Le raccordement à respecter quand un onduleur en place est remplacé."""


def phase_du_client(devis, ligne):
    """ADEV29 — raccordement DÉCLARÉ du lead, sinon la phase de l'onduleur en
    place (le client a déjà ce raccordement)."""
    from apps.ventes.compatibilites import (
        PHASE_MONO, PHASE_TRI, est_triphase_produit)
    from apps.ventes.domain.taille import phase_et_isolement_pour_composer
    lead = getattr(devis, 'lead', None)
    phase = phase_et_isolement_pour_composer(lead)[0] if lead else None
    if phase:
        return phase
    produit = getattr(ligne, 'produit', None)
    if produit is None:
        return None
    return PHASE_TRI if est_triphase_produit(produit) else PHASE_MONO
