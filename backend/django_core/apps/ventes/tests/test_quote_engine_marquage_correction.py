"""QJR628 — le PDF dit quand un devis a été corrigé après envoi et quel devis
une révision remplace.

Avec D-QJR5-1 (correction SUR PLACE d'un envoyé), le client peut détenir deux
PDF de même référence au contenu différent : l'en-tête premium imprime
« Document mis à jour le JJ/MM/AAAA » (``etude_params.resync_apres_envoi``,
posé par QJR518) et, pour une révision, « Remplace le devis <réf> » (relation
inverse ``remplace`` de ``superseded_by``). Jamais depuis ``Devis.version``
(partagé avec variantes et gammes) ni ``updated_at`` (auto_now).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_quote_engine_marquage_correction"
"""
from types import SimpleNamespace

from django.test import SimpleTestCase, TestCase

from apps.ventes.models import Devis
from apps.ventes.tests._quote_engine_common import (
    make_client, make_company, make_devis, make_user,
)

LIGNES = [
    ('Panneau mono 450W', '10', '1500'),
    ('Onduleur réseau 5kW', '1', '9000'),
]


class TestMarquageCorrection(TestCase):

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)

    def _devis(self, ref, etude_params=None):
        return make_devis(self.company, self.user, self.client_obj, LIGNES,
                          reference=ref, etude_params=etude_params)

    @staticmethod
    def _htmls(data):
        """Couverture résidentielle premium + PDF premium legacy (full).

        Les deux gabarits exigent une composition résidentielle COMPLÈTE (deux
        options, factures, économies — ``residential.renderer._augment``) que
        ce devis minimal n'a pas : on rend donc les gabarits sur l'échantillon
        des fixtures moteur, en y portant les DEUX marques telles que le
        builder les a décidées pour ce devis (``mis_a_jour_le`` /
        ``remplace_reference``)."""
        from apps.ventes.tests._moteur_fixtures import (
            html_legacy, html_residentiel)
        marques = {'mis_a_jour_le': data['mis_a_jour_le'],
                   'remplace_reference': data['remplace_reference']}
        return html_residentiel(**marques), html_legacy(**marques)

    def test_envoye_corrige_imprime_mis_a_jour_le(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._devis('DEV-QJR628-A', etude_params={
            'resync_apres_envoi': {'date': '2026-09-30T10:15:00+00:00'}})
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        devis.refresh_from_db()
        data = build_quote_data(devis)
        self.assertEqual(data['mis_a_jour_le'], '30/09/2026')
        self.assertEqual(data['remplace_reference'], '')
        residentiel, legacy = self._htmls(data)
        self.assertIn('Document mis à jour le 30/09/2026', residentiel)
        self.assertIn('Document mis &#224; jour le 30/09/2026', legacy)
        self.assertNotIn('Remplace le devis', residentiel)

    def test_revision_imprime_remplace_le_devis(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        v1 = self._devis('DEV-QJR628-V1')
        v2 = self._devis('DEV-QJR628-V2')
        Devis.objects.filter(pk=v1.pk).update(
            superseded_by=v2, is_active=False)
        data = build_quote_data(v2)
        self.assertEqual(data['remplace_reference'], 'DEV-QJR628-V1')
        self.assertEqual(data['mis_a_jour_le'], '')
        residentiel, legacy = self._htmls(data)
        self.assertIn('Remplace le devis DEV-QJR628-V1', residentiel)
        self.assertIn('Remplace le devis DEV-QJR628-V1', legacy)
        self.assertNotIn('mis à jour le', residentiel)

    def test_variante_version_2_sans_predecesseur_n_imprime_rien(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._devis('DEV-QJR628-VAR')
        Devis.objects.filter(pk=devis.pk).update(version=2)
        devis.refresh_from_db()
        data = build_quote_data(devis)
        self.assertEqual(data['mis_a_jour_le'], '')
        self.assertEqual(data['remplace_reference'], '')
        residentiel, legacy = self._htmls(data)
        for html in (residentiel, legacy):
            self.assertNotIn('Remplace le devis', html)
            self.assertNotIn('Document mis', html)

    def test_marque_booleenne_historique_ignoree(self):
        """Un ``resync_apres_envoi`` booléen (forme historique du calepinage)
        n'est pas une date : rien n'est imprimé, jamais une date inventée."""
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._devis('DEV-QJR628-B',
                            etude_params={'resync_apres_envoi': True})
        self.assertEqual(build_quote_data(devis)['mis_a_jour_le'], '')

    def test_accepte_modifie_imprime_modifie_apres_acceptation(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._devis('DEV-APOD32-A', etude_params={
            'resync_apres_envoi': {'date': '2026-11-30T10:15:00+00:00'},
            'modifie_apres_acceptation': {
                'date': '2026-12-05T10:15:00+00:00', 'instantane': 42}})
        Devis.objects.filter(pk=devis.pk).update(statut='accepte')
        devis.refresh_from_db()
        data = build_quote_data(devis)
        self.assertEqual(data['modifie_apres_acceptation_le'], '05/12/2026')
        self.assertNotIn('modifie_apres_acceptation_le', build_quote_data(
            devis, {'_totaux_seuls': True}))
        self.assertNotIn('modifie_apres_acceptation_le', build_quote_data(
            self._devis('DEV-APOD32-B')))


class TestModifieApresAcceptation(SimpleTestCase):
    """APOD32 — chaque rendu dit « Modifié le … après acceptation », une fois,
    à la place de « Document mis à jour le … »."""

    PHRASE = 'Modifié le 05/12/2026 après acceptation'
    MARQUES = {'mis_a_jour_le': '30/11/2026',
               'modifie_apres_acceptation_le': '05/12/2026'}

    @staticmethod
    def _rendus(**marques):
        from apps.ventes.quote_engine.agricole import pages
        from apps.ventes.quote_engine.commercial import (
            render as c_render, renderer as c_renderer, sample_data as c_data)
        from apps.ventes.quote_engine.industriel import (
            render as i_render, renderer as i_renderer, sample_data as i_data)
        from apps.ventes.tests._moteur_fixtures import (
            html_legacy, html_onepage, html_residentiel)
        from apps.ventes.tests.test_agr310_renderer_agricole import (
            data_complete)
        return {
            'residentiel': html_residentiel(**marques),
            'legacy': html_legacy(**marques),
            'une_page': html_onepage(**marques),
            'commercial': c_render.build_html(
                c_renderer._augment({**c_data.build(), **marques})),
            'industriel': i_render.build_html(
                i_renderer._augment({**i_data.build(), **marques})),
            'agricole': pages.build_html({**data_complete(), **marques}),
        }

    def test_chaque_rendu_imprime_la_mention_une_fois(self):
        for nom, html in self._rendus(**self.MARQUES).items():
            with self.subTest(rendu=nom):
                self.assertEqual(html.count(self.PHRASE), 1)
                self.assertNotIn('jour le 30/11/2026', html)

    def test_sans_marque_aucune_mention_meme_apres_un_rendu_marque(self):
        self._rendus(**self.MARQUES)
        for nom, html in self._rendus().items():
            with self.subTest(rendu=nom):
                self.assertNotIn('après acceptation', html)
                self.assertNotIn('05/12/2026', html)

    def test_une_page_traduite(self):
        from apps.ventes.quote_engine import i18n_labels
        from apps.ventes.tests._moteur_fixtures import html_onepage
        for langue, phrase in (
                ('en', 'Modified on 05/12/2026 after acceptance'),
                ('ar', 'تم التعديل في 05/12/2026 بعد القبول')):
            with self.subTest(langue=langue):
                self.assertIn(phrase, html_onepage(
                    langue_sortie=langue,
                    libelles_document=i18n_labels.libelles(langue),
                    **self.MARQUES))

    def test_le_marqueur_date_est_la_seule_source(self):
        from apps.ventes.quote_engine.builder import (
            marque_modification_acceptee)
        date = '2026-12-05T10:15:00+00:00'
        for etude, attendu in (
                ({'modifie_apres_acceptation': {'date': date}},
                 {'modifie_apres_acceptation_le': '05/12/2026'}),
                ({'resync_apres_envoi': {'date': date}}, {}),
                ({'modifie_apres_acceptation': True}, {}),
                ({'modifie_apres_acceptation': {'date': None}}, {}),
                (None, {})):
            with self.subTest(etude=etude):
                self.assertEqual(marque_modification_acceptee(
                    SimpleNamespace(etude_params=etude)), attendu)
