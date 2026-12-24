"""P102-01 — la porte du devis quand des pans se superposent (sortie de ``devis.py``, fichier-mur)."""


def refuser_pans_superposes(porteur):
    """P102-01 — le point bloquant ``pans_superposes`` de « Prêt à envoyer ? » refuse aussi le devis (409
    ``roof_layout``) : les mêmes panneaux seraient chiffrés deux fois. Même contrôle, même phrase, aucune
    dérogation. ``porteur`` : le calepinage ou la variante dont le document est chiffré."""
    from .devis import DevisRefuse
    from .pret_a_envoyer import controle_pans_superposes

    controle = controle_pans_superposes(porteur)
    if controle['etat'] != 'bloquant':
        return
    raison = f"{controle['cause']}. {controle['geste']}."
    raise DevisRefuse(raison, champ='roof_layout', statut=409,
                      donnees={'roof_layout': [raison]})
