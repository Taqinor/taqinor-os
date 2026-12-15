"""AMOT15 (C-AMOT-013) — les figures d'étude entrent dans LA chaîne de calcul.

* la production imprimée est celle du moteur devis (D-ACAL-6) : une
  production posée par le calepinage n'est plus recopiée ;
* une ``economies_annuelles`` saisie alimente ``compute_cashflow_payback``
  option par option (prix de l'option, dégradation, provision onduleur) :
  ``roi_*`` = croisement de la courbe ``cashflow_*``, ``net_gain_*`` = fin de
  courbe — plus de payback linéaire ;
* la ligne d'hypothèse « ≈ N kWh par kWc » dérive de la production du moteur.

Moteur réel (``build_quote_data`` → ``pricing.calculate_savings_roi``), aucun
mock. Test-du-test : remettre ``roi["roi_s"] = round(_ref_total / eco, 1)``
⇒ ``test_payback_egal_croisement_par_option`` échoue.
"""
from django.test import TestCase

from apps.ventes.quote_engine.builder import build_quote_data, clean_pdf_options
from apps.ventes.tests._quote_engine_common import (
    make_client, make_company, make_devis, make_user,
)

_DEUX = [
    ('Panneau mono 710W', '14', '1200'),
    ('Onduleur réseau Huawei 10kW', '1', '16000'),
    ('Onduleur hybride Deye 10kW', '1', '24000'),
    ('Batterie Dyness 10kWh', '1', '30000'),
]
_ECO = 16500


def _croisement(cumul):
    """Premier passage du cumul (liste annuelle) à zéro, interpolé."""
    prec = None
    for i, val in enumerate(cumul):
        if val >= 0:
            depart = prec if prec is not None else val
            span = val - depart
            frac = (0 - depart) / span if span else 0.0
            return i + frac if prec is not None else 0.0
        prec = val
    return None


class EtudeUneChaineTests(TestCase):
    def setUp(self):
        self.company = make_company(slug='amot15-co', nom='AMOT15')
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.n = 0

    def _devis(self, lignes, etude):
        self.n += 1
        return make_devis(self.company, self.user, self.client_obj, lignes,
                          reference=f'DEV-AMOT15-{self.n}',
                          etude_params=etude)

    @staticmethod
    def _data(devis):
        return build_quote_data(devis, clean_pdf_options({'pdf_mode': 'full'}))

    def test_production_calepinage_non_collee(self):
        lignes = _DEUX[:2]
        temoin = self._data(self._devis(lignes, {'scenario': 'Sans batterie'}))
        data = self._data(self._devis(lignes, {
            'scenario': 'Sans batterie', 'production_annuelle': 10890,
            'production_source': 'calepinage'}))
        self.assertNotEqual(data['prod_kwh'], 10890)
        self.assertEqual(data['prod_kwh'], temoin['prod_kwh'])
        self.assertEqual(data['etude']['production_annuelle'],
                         temoin['prod_kwh'])

    def test_payback_egal_croisement_par_option(self):
        data = self._data(self._devis(_DEUX, {
            'scenario': 'Les deux (Sans + Avec)',
            'production_annuelle': 12000, 'economies_annuelles': _ECO}))
        self.assertEqual(data['nb_options'], 2)
        for opt in ('sans', 'avec'):
            cumul = data[f'cashflow_{opt}']
            self.assertTrue(cumul, opt)
            roi = data['roi_s' if opt == 'sans' else 'roi_a']
            self.assertAlmostEqual(roi, _croisement(cumul), delta=0.1)
            self.assertEqual(data[f'net_gain_{opt}'], cumul[-1])
        self.assertEqual(data['eco_s_ann'], _ECO)
        self.assertEqual(data['eco_a_ann'], _ECO)
        self.assertAlmostEqual(sum(data['eco_s_monthly']), _ECO, delta=6)

    def test_payback_sans_sur_prix_sans(self):
        data = self._data(self._devis(_DEUX, {
            'scenario': 'Les deux (Sans + Avec)',
            'production_annuelle': 12000, 'economies_annuelles': _ECO}))
        # Année 1 de la courbe « sans » = −prix de l'option SANS + économie.
        self.assertAlmostEqual(data['cashflow_sans'][0],
                               -float(data['total_sans']) + _ECO, delta=1)
        self.assertAlmostEqual(data['cashflow_avec'][0],
                               -float(data['total_avec']) + _ECO, delta=1)
        self.assertLess(data['roi_s'], data['roi_a'])

    # ── Lot 24 (fondateur 15/12/2026 : « le PDF n'affiche plus que l'économie
    #    du calcul heure par heure ; un seul chiffre, une seule source ») ──────
    def _poser_layout(self, devis, resultat):
        from apps.ventes.models import Devis
        Devis.objects.filter(pk=devis.pk).update(
            roof_layout={'version': 2, 'result': resultat})
        devis.refresh_from_db()
        return devis

    def _assert_economie_du_moteur(self, data, temoin):
        self.assertEqual(data['nb_options'], 2)
        for cle in ('eco_s_ann', 'eco_a_ann', 'roi_s', 'roi_a'):
            self.assertEqual(data[cle], temoin[cle], cle)
        self.assertNotEqual(data['savings_model'], 'etude')
        for cle in ('eco_s_ann', 'eco_a_ann'):
            if temoin[cle] != _ECO:
                self.assertNotEqual(data[cle], _ECO, cle)

    def test_economie_du_layout_n_ecrase_pas_le_bloc_horaire(self):
        """Un plan de toit qui porte ``savings`` n'influence l'économie
        d'AUCUNE option d'un devis « Les deux ».

        (1) Économie RANGÉE par une synchro d'avant (marque
        ``production_source = 'calepinage'``) — mutant : retirer l'écart de
        ``etude_chiffrage.chiffrer_etude`` ⇒ ``_ECO`` imposée, rouge.
        (2) ``roof_layout.result.savings`` LU au rendu (sans ``annualKwh``,
        donc sans marque) — mutant : remettre ``savings`` dans la boucle du
        builder ⇒ rien n'est imposé aux options (pas de production), mais
        ``data['etude']['economies_annuelles']`` vaut ``_ECO`` (page étude),
        rouge sur l'``assertNotIn`` du cas (2)."""
        base = {'scenario': 'Les deux (Sans + Avec)',
                'production_annuelle': 12000,
                'production_source': 'calepinage'}
        # Témoins : le MÊME layout, sans ``savings`` — seule l'économie du plan
        # diffère entre témoin et cas.
        plan = {'panels': 14, 'kwc': 9.94, 'annualKwh': 12000}
        temoin = self._poser_layout(self._devis(_DEUX, dict(base)), plan)
        rangee = self._devis(_DEUX, dict(base, economies_annuelles=_ECO))
        self._poser_layout(rangee, dict(plan, savings=_ECO))
        self._assert_economie_du_moteur(self._data(rangee), self._data(temoin))

        plan = {'panels': 14, 'kwc': 9.94}
        sans_eco = {'scenario': 'Les deux (Sans + Avec)'}
        temoin = self._poser_layout(self._devis(_DEUX, dict(sans_eco)), plan)
        lu = self._poser_layout(self._devis(_DEUX, dict(sans_eco)),
                                dict(plan, savings=_ECO))
        data_lu, data_temoin = self._data(lu), self._data(temoin)
        self._assert_economie_du_moteur(data_lu, data_temoin)
        # Critique J2 — ce que la PAGE ÉTUDE imprime (carte
        # ``lg_eco_annuelles``, ``legacy_etude``) : sans production, rien
        # n'est imposé aux options, mais le mutant (``savings`` remis dans la
        # boucle du builder) poserait ``_ECO`` dans ``data['etude']`` — un
        # second chiffre. Seul ce bloc garde le retrait du builder.
        self.assertNotIn('economies_annuelles', data_temoin['etude'])
        self.assertNotIn('economies_annuelles', data_lu['etude'])

    def test_economie_saisie_reste_imposee_malgre_le_layout(self):
        """Une économie SAISIE (sans la marque du calepinage) reste imposée
        aux deux options, même quand le layout porte sa propre ``savings``."""
        devis = self._devis(_DEUX, {
            'scenario': 'Les deux (Sans + Avec)',
            'production_annuelle': 12000, 'economies_annuelles': _ECO})
        self._poser_layout(devis, {'panels': 14, 'kwc': 9.94,
                                   'annualKwh': 11000, 'savings': 9999})
        data = self._data(devis)
        self.assertEqual(data['nb_options'], 2)
        self.assertEqual(data['eco_s_ann'], _ECO)
        self.assertEqual(data['eco_a_ann'], _ECO)
        self.assertEqual(data['savings_model'], 'etude')

    def test_economie_saisie_sans_production_reste_imposee(self):
        """Lot 24 (critique J1) — une économie SAISIE, sur un devis SANS
        production stockée dont le plan porte ``annualKwh`` : le builder
        complète la production depuis le plan et pose LUI-MÊME la marque
        ``production_source = 'calepinage'`` sur sa COPIE (``builder.py``).
        Cette marque-là ne dit rien de l'économie : elle reste imposée.
        Mutant : relire la marque sur ``devis_etude_override`` (la copie
        enrichie) dans ``etude_chiffrage.chiffrer_etude`` ⇒ économie retirée,
        ``eco_s_ann`` ≠ ``_ECO``, rouge."""
        devis = self._devis(_DEUX, {
            'scenario': 'Les deux (Sans + Avec)', 'economies_annuelles': _ECO})
        self.assertNotIn('production_annuelle', devis.etude_params)
        self.assertNotIn('production_source', devis.etude_params)
        self._poser_layout(devis, {'panels': 14, 'kwc': 9.94,
                                   'annualKwh': 12000})
        data = self._data(devis)
        self.assertEqual(data['nb_options'], 2)
        self.assertEqual(data['eco_s_ann'], _ECO)
        self.assertEqual(data['eco_a_ann'], _ECO)
        self.assertEqual(data['savings_model'], 'etude')
        self.assertEqual(data['etude']['economies_annuelles'], _ECO)

    def test_hypothese_kwh_kwc_du_moteur(self):
        data = self._data(self._devis(_DEUX[:2], {
            'scenario': 'Sans batterie', 'production_annuelle': 10890,
            'production_source': 'calepinage'}))
        par_kwc = f"{int(round(data['prod_kwh'] / data['puissance_kwc'])):,}"
        par_kwc = par_kwc.replace(',', ' ')
        items = data['hypotheses']['items']
        self.assertTrue(any(f'≈ {par_kwc} kWh par kWc' in it for it in items),
                        items)
        faux = f"{int(round(10890 / data['puissance_kwc'])):,}".replace(',', ' ')
        self.assertFalse(any(f'≈ {faux} kWh par kWc' in it for it in items))
