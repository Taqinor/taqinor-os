"""Parité Reporting / Ventes (K10) : les lignes devis ÉGALES.

Même jeu et même date gelée que ``tests_parite_ventes`` (``JeuParite``).
"""
from django.core.management import call_command
from django.test import TestCase
from freezegun import freeze_time

from apps.ventes.models import Devis
from apps.ventes.reports import kpi_ventes

from .tests_parite_ventes import (
    AUJOURDHUI, REPORTING, VENTES, D, JeuParite)

FENETRES = (('2026-01-01', '2027-01-15'), ('2027-01-01', '2027-01-15'))


@freeze_time(AUJOURDHUI)
class PariteDevisEgaleTests(JeuParite, TestCase):

    def test_i4_23_taux_acceptation_egal_au_taux_q2c(self):
        for user in (self.direction, self.alice):
            for debut, fin in FENETRES:
                reporting = self.lire(f'{REPORTING}/dashboard/', user,
                                      **{'from': debut, 'to': fin}).data
                ventes = self.lire(f'{VENTES}/dashboard/', user,
                                   start=debut, end=fin).data
                self.assertEqual(
                    reporting['conversion']['taux_acceptation_pct'],
                    ventes['devis']['taux_acceptation_pct'])

    def test_i4_25_acceptes_egal_acceptes_q2c_a_periode_egale(self):
        debut, fin = FENETRES[0]  # couvre toutes les signatures du jeu
        for user in (self.direction, self.alice):
            reporting = self.lire(f'{REPORTING}/dashboard/', user).data
            ventes = self.lire(f'{VENTES}/dashboard/', user,
                               start=debut, end=fin).data
            self.assertEqual(reporting['conversion']['nb_acceptes'],
                             ventes['devis']['acceptes'])

    def _cartes(self, user):
        donnees = self.lire(f'{VENTES}/devis/synthese/', user).data
        return {statut: (c['count'], D(str(c['total'])))
                for statut, c in donnees['par_statut'].items() if c['count']}

    def test_i4_27_pipeline_par_statut_egal_aux_cartes_de_la_liste(self):
        # Les cartes somment un total RANGÉ : on le range comme le balayage.
        call_command('ranger_totaux_affiches', verbosity=0)
        for user in (self.direction, self.alice):
            lignes = self.lire(
                f'{REPORTING}/pipeline/', user).data['devis_par_statut']
            self.assertEqual(
                {x['statut']: (x['count'], D(x['valeur'])) for x in lignes},
                self._cartes(user))

    def test_i4_28_rapport_ventes_par_statut_egal_aux_cartes(self):
        for user in (self.direction, self.alice):
            lignes = self.lire(
                f'{REPORTING}/reports/sales/', user).data['devis_par_statut']
            self.assertEqual(
                {x['statut']: x['count'] for x in lignes},
                {s: n for s, (n, _total) in self._cartes(user).items()})

    def test_i4_35_tuiles_ventes_du_hub_egales_a_kpi_ventes(self):
        # Un calepinage sur les devis signés, sinon les tuiles valent 0.
        Devis.objects.filter(
            company=self.co, reference__in=['DEV-PAR-V1', 'DEV-PAR-JAN'],
        ).update(roof_layout={'result': {'kwc': 6.6}})
        hub = self.lire(f'{REPORTING}/reports/kpi-federes/').data['tuiles']
        servies = {t['id']: t['valeur'] for t in hub
                   if t['id'].startswith('ventes_')}
        attendues = {t['id']: t['valeur'] for t in kpi_ventes(self.co)}
        self.assertTrue(attendues['ventes_kwc_signes'])
        self.assertEqual(servies, attendues)
