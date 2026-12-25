"""P102-01 — la porte du devis quand des pans se superposent (sortie de ``devis.py``, fichier-mur)."""

#: Où faire la correction, et le cas de l'étage : c'est la hauteur saisie des bâtiments qui distingue deux niveaux.
OU_CORRIGER = ('Dans l’atelier, étape Toit : reprenez le contour, ou supprimez le pan en trop. Si l’un est un étage, '
               'donnez à chacun son bâtiment et la hauteur de ce bâtiment, avec sa provenance.')


def refuser_pans_superposes(porteur):
    """P102-01 — le point bloquant ``pans_superposes`` de « Prêt à envoyer ? » refuse aussi le devis (409
    ``roof_layout``) : les mêmes panneaux seraient chiffrés deux fois. Même contrôle, même phrase, suivie de
    l'endroit où corriger ; aucune dérogation. ``porteur`` : le calepinage ou la variante chiffrée."""
    from .devis import DevisRefuse
    from .pret_a_envoyer import controle_pans_superposes

    controle = controle_pans_superposes(porteur)
    if controle['etat'] != 'bloquant':
        return
    raison = f"{controle['cause']}. {controle['geste']}. {OU_CORRIGER}"
    raise DevisRefuse(raison, champ='roof_layout', statut=409,
                      donnees={'roof_layout': [raison]})
