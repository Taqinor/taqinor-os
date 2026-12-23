"""La LISTE des calepinages sert aussi ``compteurs_statut`` : les effectifs par statut
et ``compteurs_etape``, ceux par étape commerciale, pour les puces de l'écran, en UNE requête
groupée pour les deux (``services/lecture_liste.py``).

Les effectifs suivent la recherche et les filtres de la liste mais PAS le filtre de
statut (une puce « Brouillon » active ne fait pas tomber les autres à zéro), et la
même portée que la liste : société de l'appelant et vue restreinte au responsable,
car la requête est celle de ``get_queryset``.
"""
from __future__ import annotations

from ..services.lecture_liste import compteurs_des_puces, effectifs_de_la_liste

__all__ = ['ListeCompteursMixin']


class ListeCompteursMixin:
    """Ajoute ``compteurs_statut`` à la réponse paginée de ``list``."""

    #: Posé le temps du calcul des effectifs : ``get_queryset`` ignore alors ``?statut=``.
    sans_filtre_statut = False

    def list(self, request, *args, **kwargs):
        reponse = super().list(request, *args, **kwargs)
        if isinstance(reponse.data, dict):
            self.sans_filtre_statut = True
            try:
                statuts, etapes = compteurs_des_puces(effectifs_de_la_liste(self.get_queryset()))
                reponse.data['compteurs_statut'] = statuts
                reponse.data['compteurs_etape'] = etapes
            finally:
                self.sans_filtre_statut = False
        return reponse
