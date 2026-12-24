"""Les onduleurs d'un devis tels que le schéma électrique les compte.

Un onduleur se reconnaît à son RÔLE et à sa FICHE avant son nom : « Disjoncteur AC … — sortie
Onduleur … » porte le mot et doublait le compte des onduleurs dessinés.

Aucun prix, aucun statut, aucune ligne n'est touché ici.
"""
from __future__ import annotations


def _nomme_un_organe(designation):
    """Le nom désigne un organe AVANT d'écrire « onduleur » : disjoncteur, câble, coffret,
    protection. « Onduleur … avec coffret » reste un onduleur."""
    from .bordereau import _boq_famille, _boq_normaliser
    tete = _boq_normaliser(designation).split("onduleur")[0].strip()
    return bool(_boq_famille(tete)) or tete.startswith("protection")


def est_onduleur(ligne):
    """Cette ligne vend-elle un onduleur ? Rôle du catalogue, rôle de la ligne, fiche, puis nom."""
    from apps.ventes import electrical_service as service
    from apps.ventes import solar_classification as sc
    from core.product_roles import ROLES_ONDULEUR_CI, est_onduleur_devis

    produit = getattr(ligne, "produit", None)
    role = getattr(ligne, "role_devis", None)
    role_ci = getattr(produit, "role_ci", None)
    if role and not est_onduleur_devis(role):
        return False
    if role_ci:
        return role_ci in ROLES_ONDULEUR_CI
    if produit is not None and service._flottant(
            service._specs_produit(produit).get("ac_kw"), 0.0) > 0:
        return True
    designation = ligne.designation or ""
    if _nomme_un_organe(designation):
        # Le rôle figé par les mots-clés s'y trompe aussi : le nom de l'organe tranche.
        return False
    return bool(role) or sc.is_any_inverter(designation) or sc.is_any_inverter(
        getattr(produit, "nom", "") or "")
