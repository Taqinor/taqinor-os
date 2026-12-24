"""ACAL122 (C-ACAL-089) — la série horaire ne se charge ni ne se recopie hors
du calepinage courant : la LISTE diffère ``resultat`` et ``roof_layout`` ; les versions de
géométrie et les copies n'emportent aucun sac de simulation.

Calepinage simulé par les VRAIS écrivains (8 760 points), enregistré en
base ; versions et copie par les services réels ; rien n'est mocké.

Run :
    python manage.py test apps.calepinage.tests.test_acal_volume_resultat -v2
"""
import copy
import json
import re

from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.calepinage.models import Calepinage, CalepinageVersion
from apps.calepinage.services.layout import enregistrer_layout
from apps.calepinage.services.variantes import dupliquer
from apps.calepinage.views.calepinages import CalepinageViewSet

from .acal_livrables_helpers import calepinage_simule_reel
from .test_api_liste import URL, BaseApiCalepinage
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

#: Borne de la tâche : la somme des ``resultat`` des versions reste < 10 Ko.
BORNE_OCTETS = 10 * 1024


class VolumeResultatTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        pivot = calepinage_simule_reel()
        self.assertGreater(len(json.dumps(pivot.resultat)), BORNE_OCTETS)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='ACAL122',
            roof_layout=copy.deepcopy(pivot.roof_layout),
            resultat=copy.deepcopy(pivot.resultat),
            layout_hash=pivot.layout_hash or '')

    def _queryset_de_liste(self):
        requete = APIRequestFactory().get(URL)
        force_authenticate(requete, user=self.user)
        vue = CalepinageViewSet()
        # ``initialize_request`` d'un ViewSet relit l'action dans sa table.
        vue.action_map = {'get': 'list'}
        vue.action = 'list'
        vue.request = vue.initialize_request(requete)
        vue.request.user = self.user
        vue.format_kwarg = None
        vue.kwargs = {}
        return vue.filter_queryset(vue.get_queryset())

    def _colonnes_lues_en_entier(self):
        """Parmi les deux colonnes lourdes, celles que la liste HTTP sélectionne telles quelles (un extrait
        JSON ou une empreinte calculés par la base ne comptent pas), et la réponse."""
        with CaptureQueriesContext(connection) as requetes:
            reponse = self.api.get(URL)
        return {colonne for colonne in ('resultat', 'roof_layout') for requete in requetes.captured_queries
                if re.search(rf'[ ,]"\w+"\."{colonne}"(?: AS "\w+")?(?:,| FROM)', requete['sql'])}, reponse

    def test_liste_ne_charge_pas_resultat(self):
        lignes = list(self._queryset_de_liste())
        self.assertIn(self.calepinage.pk, [ligne.pk for ligne in lignes])
        for ligne in lignes:
            self.assertIn('resultat', ligne.get_deferred_fields())
            self.assertIn('roof_layout', ligne.get_deferred_fields())
        # La liste HTTP sert toujours ses lignes : ``resultat`` n'est jamais lu en entier ; le document ne
        # l'est qu'au premier affichage, puis plus une fois son résumé rangé (``precharger_la_page``).
        cache.clear()
        premiere, _reponse = self._colonnes_lues_en_entier()
        self.assertEqual(premiere, {'roof_layout'})
        ensuite, reponse = self._colonnes_lues_en_entier()
        self.assertEqual(ensuite, set())
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIn(self.calepinage.pk,
                      [ligne['id'] for ligne in self._lignes(reponse)])

    def test_versions_et_copies_sans_serie_horaire(self):
        for rang in range(5):
            document = copy.deepcopy(self.calepinage.roof_layout)
            document['zones'][0]['geometry']['count'] += rang + 1
            enregistrer_layout(self.calepinage, document, user=self.user)
        versions = CalepinageVersion.objects.filter(
            calepinage=self.calepinage)
        self.assertEqual(versions.count(), 5)
        taille = sum(len(json.dumps(version.resultat))
                     for version in versions)
        self.assertLess(taille, BORNE_OCTETS)

        # ACAL187 (D-ACAL-12) — la source est un calepinage OUVERT de son
        # lead : la copie vise un AUTRE lead (sinon 409, une variante).
        # ACON11 — une source épinglée exige un repère toit à la cible.
        from apps.crm.models import Lead

        Lead.objects.filter(pk=self.lead_2.pk).update(
            roof_point=dict(self.calepinage.roof_layout['pin']))
        copie = dupliquer(self.calepinage, user=self.user,
                          lead_id=self.lead_2.pk)
        copie = Calepinage.objects.get(pk=copie.pk)
        # ACAL959 (D-ACAL-15) — la copie emporte le seul MATÉRIEL choisi
        # (``resultat['entree_electrique']``) : aucune série horaire, aucun
        # chiffre de simulation.
        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.calepinage.services.variantes import (
            CHAMPS_ENTREE_DU_MODELE, CLE_ONDULEUR_REPRIS)

        if copie.resultat is not None:
            # Lot 22 (Q-a) — plus la provenance de l'onduleur repris de
            # l'original (aucun chiffre de simulation).
            self.assertLessEqual(set(copie.resultat),
                                 {CLE_ENTREE, CLE_ONDULEUR_REPRIS})
            self.assertLessEqual(set(copie.resultat[CLE_ENTREE]),
                                 set(CHAMPS_ENTREE_DU_MODELE))
        self.assertLess(len(json.dumps(copie.resultat)), 1024)
