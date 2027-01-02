"""Parité Reporting / Ventes : lignes devis ÉGALES (K10) et goldens (K11).

Même jeu et même date gelée que ``tests_parite_ventes`` (``JeuParite``).

Les goldens figent ce que les routes SERVENT aujourd'hui, y compris les écarts
relevés dans ``docs/audits/l5-reporting/parite-executee.md`` : un golden n'est
pas « le bon chiffre », c'est le chiffre qu'on ne change pas sans décision
(``docs/audits/l5-reporting/decisions-a-poser.md``).
"""
import io

from django.core.management import call_command
from django.test import TestCase
from freezegun import freeze_time
from openpyxl import load_workbook

from apps.crm import stages
from apps.ventes.models import Devis
from apps.ventes.reports import kpi_ventes

from .tests_parite_ventes import (
    AUJOURDHUI, REPORTING, VENTES, D, JeuParite)

FENETRES = (('2026-01-01', '2027-01-15'), ('2027-01-01', '2027-01-15'))
ALICE, BILAL = 'parite_alice', 'parite_bilal'
NEW, DEVIS_ENVOYE, SIGNE = stages.NEW, stages.QUOTE_SENT, stages.SIGNED


def _r(valeur):
    return round(valeur, 2) if isinstance(valeur, float) else valeur


def _lignes(lignes, *cles):
    return [tuple(_r(ligne[c]) for c in cles) for ligne in lignes]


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


@freeze_time(AUJOURDHUI)
class GoldenReportingTests(JeuParite, TestCase):
    """K11 — un test nommé par route ; tout chiffre ci-dessous est servi."""

    def _fige(self, route, servi, attendu):
        self.assertEqual(
            servi, attendu,
            f'Golden K11 : {route} sert d\'autres chiffres sur le jeu de '
            'parité. Un changement de définition demande la décision inscrite '
            'dans docs/audits/l5-reporting/decisions-a-poser.md ; une fois '
            'prise, mettre ce golden à jour dans le même commit.')

    def test_golden_reporting_dashboard(self):
        def extrait(user):
            d = self.lire(f'{REPORTING}/dashboard/', user).data
            self.assertEqual(len(d['ca_mensuel']), 12)
            return {
                'kpis': {c: _r(v) for c, v in d['kpis'].items()},
                'ca_mensuel': {m['mois']: _r(m['ca'])
                               for m in d['ca_mensuel'] if m['ca']},
                'top_produits': _lignes(d['top_produits'], 'nom', 'qte'),
                'statuts_factures': dict(
                    _lignes(d['statuts_factures'], 'name', 'value')),
                'conversion': d['conversion'],
                'creances': [
                    (c['client'].strip(), c['nb_factures'],
                     _r(c['montant_total']), c['jours_retard_max'])
                    for c in d['creances']],
                'stock_alerte': d['stock_alerte'],
                'comparison': d['comparison'],
            }

        # F5 / D1 / D3 : TTC, date du paiement, créances = balance âgée.
        bases = {'ca_paye_base': 'TTC', 'ca_paye_du': '2027-01-01',
                 'ca_paye_au': '2027-01-15', 'ca_attente_base': 'TTC'}
        direction = extrait(self.direction)
        self._fige('reporting/dashboard/ (direction)', direction, {
            'kpis': {'ca_paye': 3400.0, 'ca_attente': 9320.0, 'ca_attente_echu': 6720.0,
                     'nb_clients': 3, 'valeur_stock': 10000.0, **bases},
            'ca_mensuel': {'Déc 2026': 10800.0, 'Jan 2027': 3400.0},
            'top_produits': [('Panneau 550', 1.0)],
            'statuts_factures': {'Annulée': 1, 'Brouillon': 1, 'Émise': 5,
                                 'En retard': 1, 'Payée': 1},
            'conversion': {
                'nb_devis': 4, 'nb_acceptes': 2, 'nb_factures': 7,
                'taux_acceptation_pct': 66.7, 'nb_envoyes_periode': 3,
                'nb_acceptes_periode': 2},
            'creances': [('Benani', 2, 6000.0, 76), ('Atlas', 2, 3320.0, 26)],
            'stock_alerte': [],
            'comparison': None,
        })
        self._fige('reporting/dashboard/ (commercial)', extrait(self.alice), {
            'kpis': {'ca_paye': 3400.0, 'ca_attente': 3320.0, 'ca_attente_echu': 720.0,
                     'nb_clients': 3, 'valeur_stock': None, **bases},
            'ca_mensuel': {'Jan 2027': 3400.0},
            'top_produits': [('Panneau 550', 1.0)],
            'statuts_factures': {'Annulée': 1, 'Brouillon': 1, 'Émise': 3,
                                 'Payée': 1},
            'conversion': {
                'nb_devis': 2, 'nb_acceptes': 1, 'nb_factures': 4,
                'taux_acceptation_pct': 100.0, 'nb_envoyes_periode': 1,
                'nb_acceptes_periode': 1},
            'creances': [('Atlas', 2, 3320.0, 26)],
            'stock_alerte': [],
            'comparison': None,
        })

    def test_golden_reporting_reports_sales(self):
        def extrait(user):
            d = self.lire(f'{REPORTING}/reports/sales/', user).data
            self.assertEqual([x['stage'] for x in d['funnel']], stages.STAGES)
            return {
                'funnel': {x['stage']: x['count']
                           for x in d['funnel'] if x['count']},
                'total_leads': d['total_leads'],
                'par_responsable': _lignes(
                    d['par_responsable'],
                    'owner__username', 'count', 'gagnes'),
                'par_canal': _lignes(d['par_canal'], 'canal', 'count'),
                'perdus_par_motif': d['perdus_par_motif'],
                'devis_par_statut': dict(
                    _lignes(d['devis_par_statut'], 'statut', 'count')),
                'comparison': d['comparison'],
            }

        self._fige('reporting/reports/sales/ (direction)',
                   extrait(self.direction), {
                       'funnel': {DEVIS_ENVOYE: 1, SIGNE: 2},
                       'total_leads': 3,
                       'par_responsable': [(BILAL, 2, 1), (ALICE, 1, 1)],
                       'par_canal': [(None, 3)],
                       'perdus_par_motif': [],
                       'devis_par_statut': {
                           'accepte': 1, 'brouillon': 1, 'expire': 1},
                       'comparison': None,
                   })
        self._fige('reporting/reports/sales/ (commercial)',
                   extrait(self.alice), {
                       'funnel': {SIGNE: 1},
                       'total_leads': 1,
                       'par_responsable': [(ALICE, 1, 1)],
                       'par_canal': [(None, 1)],
                       'perdus_par_motif': [],
                       'devis_par_statut': {'brouillon': 1},
                       'comparison': None,
                   })

    def test_golden_reporting_pipeline(self):
        def extrait(user):
            d = self.lire(f'{REPORTING}/pipeline/', user).data
            self.assertEqual(
                [x['stage'] for x in d['par_etape']], stages.STAGES)
            return {
                'par_etape': {x['stage']: (x['count'], x['valeur'])
                              for x in d['par_etape'] if x['count']},
                'prevision_ponderee': D(d['prevision_ponderee']),
                'devis_par_statut': _lignes(
                    d['devis_par_statut'], 'statut', 'count', 'valeur'),
                'gagnes': (d['gagnes']['count'], d['gagnes']['valeur']),
                'perdus_par_motif': d['perdus_par_motif'],
            }

        direction = extrait(self.direction)
        self._fige('reporting/pipeline/ (direction)', direction, {
            'par_etape': {DEVIS_ENVOYE: (1, '6000.00'),
                          SIGNE: (2, '15600.00')},
            'prevision_ponderee': D('15600'),
            'devis_par_statut': [('accepte', 1, '3600.00'),
                                 ('brouillon', 1, '14400.00'),
                                 ('expire', 1, '6000.00')],
            'gagnes': (2, '15600.00'),
            'perdus_par_motif': [],
        })
        self._fige('reporting/pipeline/ (commercial)', extrait(self.alice), {
            'par_etape': {SIGNE: (1, '12000.00')},
            'prevision_ponderee': D('12000'),
            'devis_par_statut': [('brouillon', 1, '14400.00')],
            'gagnes': (1, '12000.00'),
            'perdus_par_motif': [],
        })

    def _classement(self, lignes):
        return _lignes(lignes, 'commercial', 'ca_ht', 'nb_devis_signes',
                       'avg_deal_ht', 'kwc', 'win_rate_pct')

    def test_golden_reporting_commercial_dashboard(self):
        def extrait(user):
            d = self.lire(f'{REPORTING}/commercial/dashboard/', user).data
            self.assertEqual([x['stage'] for x in d['funnel']], stages.STAGES)
            return {
                'funnel': {
                    x['stage']: (x['count'], x['valeur'], x['conversion_pct'])
                    for x in d['funnel'] if x['count']},
                'win_rate_pct': d['win_rate_pct'],
                'time_in_stage': [
                    (x['avg_days'], x['sample_count'])
                    for x in d['time_in_stage']],
                'sales_velocity': d['sales_velocity'],
                'leaderboard': self._classement(d['leaderboard']),
                'time_to_first_touch': d['time_to_first_touch'],
                'totaux': (d['total_leads'], d['total_signes']),
            }

        sans_historique = [(None, 0)] * len(stages.STAGES)
        sans_contact = {
            'avg_minutes': None, 'sample_count': 0, 'by_seller': []}
        alice = (ALICE, '10000.00', 1, '10000.0', '5.50', 100.0)
        self._fige('reporting/commercial/dashboard/ (direction)',
                   extrait(self.direction), {
                       'funnel': {DEVIS_ENVOYE: (1, '6000.00', 33.3),
                                  SIGNE: (2, '15600.00', 66.7)},
                       'win_rate_pct': 66.7,
                       'time_in_stage': sans_historique,
                       'sales_velocity': {
                           'avg_days': None, 'sample_count': 0, 'non_mesures': 2},
                       'leaderboard': [
                           alice,
                           (BILAL, '3000.00', 1, '3000.0', '0', 50.0)],
                       'time_to_first_touch': sans_contact,
                       'totaux': (3, 2),
                   })
        self._fige('reporting/commercial/dashboard/ (commercial)',
                   extrait(self.alice), {
                       'funnel': {SIGNE: (1, '12000.00', 100.0)},
                       'win_rate_pct': 100.0,
                       'time_in_stage': sans_historique,
                       'sales_velocity': {
                           'avg_days': None, 'sample_count': 0, 'non_mesures': 1},
                       'leaderboard': [
                           alice, (BILAL, None, None, None, None, None)],
                       'time_to_first_touch': sans_contact,
                       'totaux': (1, 1),
                   })

    def test_golden_reporting_sales_leaderboard(self):
        def extrait(user):
            d = self.lire(
                f'{REPORTING}/insights/sales-leaderboard/', user).data
            return d['total_commerciaux'], self._classement(d['rows'])

        alice = (ALICE, '10000.00', 1, '10000.0', '5.50', 100.0)
        self._fige('reporting/insights/sales-leaderboard/ (direction)',
                   extrait(self.direction),
                   (2, [alice, (BILAL, '3000.00', 1, '3000.0', '0', 50.0)]))
        self._fige('reporting/insights/sales-leaderboard/ (commercial)',
                   extrait(self.alice),
                   (2, [alice, (BILAL, None, None, None, None, None)]))

    def _classeur(self):
        reponse = self.lire(f'{REPORTING}/balance-agee/export/')
        return load_workbook(io.BytesIO(reponse.content)).worksheets

    def _sous_entetes(self, feuille):
        """Les lignes sous l'en-tête « Client » (un titre peut le précéder)."""
        lignes = list(feuille.iter_rows(values_only=True))
        return lignes[[x[0] for x in lignes].index('Client') + 1:]

    def test_golden_reporting_balance_agee_export(self):
        self._fige(
            'reporting/balance-agee/export/ (par client)',
            [tuple(x) for x in self._sous_entetes(self._classeur()[0])],
            [('Benani', 4200, 0, 1800, 0, 6000),
             ('Atlas', 3320, 0, 0, 0, 3320),
             ('Total', 7520, 0, 1800, 0, 9320)])

    def test_golden_reporting_balance_agee_export_detail(self):
        # Feuille ajoutée après 6376250d (lot C2) : figée à part.
        self._fige(
            'reporting/balance-agee/export/ (détail par facture)',
            [(x[0], x[2], x[5], x[6], x[7])
             for x in self._sous_entetes(self._classeur()[1])],
            [('Benani', 'FAC-PAR-REJ', 76, '61–90 j', 1800),
             ('Benani', 'FAC-PAR-AV', 5, '0–30 j', 4200),
             ('Atlas', 'FAC-PAR-SE', 26, '0–30 j', 720),
             ('Atlas', 'FAC-PAR-ACO', 0, '0–30 j', 2600),
             ('Total', None, None, None, 9320)])
