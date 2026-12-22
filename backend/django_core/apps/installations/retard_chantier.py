"""ACHT1000 — règle UNIQUE du retard d'un chantier, calculée par le serveur.

En retard = LA fin de pose qui fait foi (``date_de_pose.fin_retenue`` : fin
de la pose retenue — intervention de pose active, à défaut
``date_pose_prevue`` —, à défaut la date de pose) est STRICTEMENT avant le
jour métier, le statut (rabattu par ``canonical_statut``) est avant
« Installé » dans ``STATUT_ORDER``, et le chantier n'est pas annulé (N3 : une
pose replanifiée plus tard n'est plus en retard de l'ancienne date). ``jours``
= jour métier moins cette fin ; ``null`` quand le chantier n'est pas en retard
(contrats ``chantiers_liste_carte.json`` et ``chantier_pret_a_poser.json`` :
jamais 0). ``selectors_lot.chantiers_en_retard_qs`` en est la requête.

Poses lues dans ``poses`` (lot de l'appelant) ou le préchargement
``interventions`` : aucune requête par ligne dans une liste.
"""
from .date_de_pose import fin_retenue
from .models import Installation


def retard_du_chantier(installation, aujourd_hui, poses=None):
    """``{en_retard, jours}`` du chantier au jour ``aujourd_hui`` (date)."""
    pas_en_retard = {'en_retard': False, 'jours': None}
    ordre = list(Installation.STATUT_ORDER)
    statut = Installation.canonical_statut(installation.statut)
    if installation.annule or statut not in ordre or ordre.index(statut) >= ordre.index(
            Installation.Statut.INSTALLE):
        return pas_en_retard
    fin = fin_retenue(installation, aujourd_hui, poses)
    if fin is None or fin >= aujourd_hui:
        return pas_en_retard
    return {'en_retard': True, 'jours': (aujourd_hui - fin).days}
