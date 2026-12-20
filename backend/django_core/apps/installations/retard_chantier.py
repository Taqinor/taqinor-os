"""ACHT1000 — règle UNIQUE du retard d'un chantier, calculée par le serveur.

En retard = la fin prévue (``date_pose_fin_prevue``, à défaut
``date_pose_prevue``) est STRICTEMENT avant le jour métier, le statut (rabattu
par ``canonical_statut``) est avant « Installé » dans ``STATUT_ORDER``, et le
chantier n'est pas annulé. ``jours`` = jour métier moins fin prévue ; ``null``
quand le chantier n'est pas en retard (contrats ``chantiers_liste_carte.json``
et ``chantier_pret_a_poser.json`` : jamais 0).

Calcul sur les colonnes de la ligne : aucune requête (garde N+1 de la liste).
"""
from .models import Installation


def retard_du_chantier(installation, aujourd_hui):
    """``{en_retard, jours}`` du chantier au jour ``aujourd_hui`` (date)."""
    pas_en_retard = {'en_retard': False, 'jours': None}
    fin = installation.date_pose_fin_prevue or installation.date_pose_prevue
    if installation.annule or fin is None or fin >= aujourd_hui:
        return pas_en_retard
    ordre = list(Installation.STATUT_ORDER)
    statut = Installation.canonical_statut(installation.statut)
    if statut not in ordre or ordre.index(statut) >= ordre.index(
            Installation.Statut.INSTALLE):
        return pas_en_retard
    return {'en_retard': True, 'jours': (aujourd_hui - fin).days}
