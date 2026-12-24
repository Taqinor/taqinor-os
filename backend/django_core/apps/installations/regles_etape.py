"""Chantiers L5, lot 3 — règles d'étape décidées par Reda le 23/12/2026.

Module à part : ``services.py`` et ``views/installation.py`` sont des murs
(≥ 2 000 lignes). Rien ici n'écrit ``Installation.statut`` : tout passage se
fait par ``services.changer_statut_chantier`` (gardes et effets de l'étape).
"""
from .models import Installation

Statut = Installation.Statut

# ── ACHT1908 (D-CHL5-17) — « Matériel commandé » exige un bon ENVOYÉ ────────
RAISON_BON_AU_BROUILLON = (
    "Le chantier reste à l'étape « Signé » : un bon de commande au brouillon "
    "ne suffit pas. Il passera à « Matériel commandé » quand un bon de "
    "commande fournisseur de ce chantier sera envoyé.")
STATUT_BON_BROUILLON = 'brouillon'


def bon_envoye_existe(installation):
    """Un bon de commande fournisseur de CE chantier est-il envoyé (ou déjà
    reçu) ? Annulés et brouillons ne comptent pas. Lu par le sélecteur des
    achats, borné à la société du chantier."""
    from apps.achats.selectors import bcf_du_chantier
    return any(bon['statut'] != STATUT_BON_BROUILLON
               for bon in bcf_du_chantier(installation))


def avancer_apres_commande(installation, user):
    """Après ``commander-besoin`` (des bons au BROUILLON viennent de naître) :
    le chantier « Signé » ne passe à « Matériel commandé » que si un bon de ce
    chantier est déjà ENVOYÉ. Ne lève jamais ; rend la raison (texte) pour
    laquelle il n'avance pas, ou None.

    Une garde de l'étape (étape bloquante, site professionnel…) garde sa
    propre phrase, dite en premier comme avant."""
    from . import services
    if Installation.canonical_statut(installation.statut) != Statut.SIGNE:
        return None
    raisons = services._raisons_transition(
        installation, Statut.MATERIEL_COMMANDE, user, None, None)
    if raisons:
        return ' ; '.join(raisons)
    if not bon_envoye_existe(installation):
        return RAISON_BON_AU_BROUILLON
    _avance, raison = services.avancer_materiel_commande_si_couvert(
        installation, user, exiger_couverture=False,
        note=("Chantier passé à « Matériel commandé » (un bon de commande "
              "fournisseur de ce chantier est envoyé)."))
    return raison
