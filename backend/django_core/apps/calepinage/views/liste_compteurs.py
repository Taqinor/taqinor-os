"""La LISTE des calepinages sert aussi ``compteurs_statut`` : les effectifs par statut
et ``compteurs_etape``, ceux par étape commerciale, pour les puces de l'écran, en UNE requête
groupée pour les deux (``services/lecture_liste.py``). La même requête donne le
``count`` de la pagination (somme des groupes retenus par les deux filtres) : pas
de ``COUNT(*)`` en plus.

Les effectifs suivent la recherche et les filtres de la liste mais PAS le filtre de
statut (une puce « Brouillon » active ne fait pas tomber les autres à zéro), et la
même portée que la liste : société de l'appelant et vue restreinte au responsable,
car la requête est celle de ``get_queryset``.
"""
from __future__ import annotations

from functools import partial

from django.core.paginator import Paginator

from ..services.lecture_liste import compteurs_des_puces, effectif_filtre, effectifs_de_la_liste

__all__ = ['ListeCompteursMixin']


class _PaginateurCompte(Paginator):
    """``Paginator`` dont le ``count`` est déjà connu."""

    def __init__(self, lignes, par_page, *args, effectif, **kwargs):
        super().__init__(lignes, par_page, *args, **kwargs)
        self.__dict__['count'] = effectif


class ListeCompteursMixin:
    """Ajoute ``compteurs_statut`` à la réponse paginée de ``list``."""

    #: Posé le temps du calcul des effectifs : ``get_queryset`` ignore alors ``?statut=``.
    sans_filtre_statut = False

    def paginate_queryset(self, queryset):
        """Les effectifs se lisent AVANT la page : ils en donnent le ``count``.

        ``queryset`` est déjà passé par ``get_queryset`` : ``?statut=`` et
        ``?etape_commerciale=`` inconnus ont déjà été refusés (400).
        """
        if self.action == 'list' and self.paginator is not None:
            self.sans_filtre_statut = True
            try:
                self._effectifs = effectifs_de_la_liste(self.get_queryset())
            finally:
                self.sans_filtre_statut = False
            params = self.request.query_params
            self.paginator.django_paginator_class = partial(
                _PaginateurCompte,
                effectif=effectif_filtre(self._effectifs, params.get('statut'), params.get('etape_commerciale')))
        return super().paginate_queryset(queryset)

    def list(self, request, *args, **kwargs):
        reponse = super().list(request, *args, **kwargs)
        if isinstance(reponse.data, dict):
            statuts, etapes = compteurs_des_puces(self._effectifs)
            reponse.data['compteurs_statut'] = statuts
            reponse.data['compteurs_etape'] = etapes
        return reponse
