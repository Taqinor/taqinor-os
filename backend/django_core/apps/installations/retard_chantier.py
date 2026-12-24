"""ACHT1000 — règle UNIQUE du retard d'un chantier, calculée par le serveur.

En retard = LA fin de pose qui fait foi (``date_de_pose.fin_retenue`` : la fin
de pose prévue saisie, à défaut le dernier jour de pose planifié, à défaut
``date_pose_prevue``) est STRICTEMENT avant le
jour métier, le statut (rabattu par ``canonical_statut``) est avant
« Installé » dans ``STATUT_ORDER``, et le chantier n'est pas annulé
(D-CHL5-6 : une fin saisie dépassée est un retard même s'il reste une journée
de pose à venir ; un report du chantier, lui, efface l'ancienne fin). ``jours``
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
