"""APDF49 (C-APDF-007) — garde de CLASSE « option PDF sans relais » : chaque
clé publique de ``quote_engine.DEFAULT_PDF_OPTIONS`` est soit RELAYÉE par la
vue ``/proposal`` (le seul chemin du PDF client, règle #4), soit EXCLUE avec
sa raison. Une clé ajoutée au moteur sans relais ni exclusion fait échouer
le test.

Vrai GET ``/proposal`` par clé (valeur non défaut), moteur RÉEL enveloppé
(``wraps``) pour lire les options qu'il reçoit ; seul MinIO est doublé.

Test-du-test : retirer le relais ``include_note_calcul`` de la vue ⇒ le
test échoue sur cette clé.
"""
from unittest import mock

from django.test import TestCase
from rest_framework.test import APIClient

from apps.ventes import quote_engine
from apps.ventes.quote_engine.builder import DEFAULT_PDF_OPTIONS
from apps.ventes.tests._quote_engine_common import (
    make_client, make_company, make_devis, make_user,
)

#: clé du moteur → (paramètre de requête, valeur envoyée, valeur attendue).
RELAIS = {
    'pdf_mode': ('pdf_mode', 'onepage', 'onepage'),
    'show_monthly': ('show_monthly', '0', False),
    'devis_final': ('devis_final', '1', True),
    'include_etude': ('include_etude', '1', True),
    'include_calepinage': ('include_calepinage', '0', False),
    'include_note_calcul': ('include_note_calcul', '1', True),
    'langue_sortie': ('langue', 'en', 'en'),
}

#: Clés volontairement NON relayées par ``/proposal`` — chacune avec sa raison.
EXCLUES_DE_PROPOSAL = {
    # AUTO par défaut (présente dès que le devis porte une conception) ;
    # l'opt-in/out explicite passe par le dialogue interne (generer-pdf).
    'include_annexe_technique': 'auto moteur ; choix explicite via generer-pdf',
    # L-NIV — dégradation anticopie posée par le serveur selon le niveau du
    # lien public, jamais un choix du lecteur.
    'kit_agrege': 'flag serveur (niveau du lien public)',
    # L-VAR — variante téléchargée depuis la page publique, pas /proposal.
    'variante_option': 'flag serveur (page publique, variante choisie)',
    # QRP1/A5 — jeton du lien qui sert le PDF : posé par le chemin public.
    'share_token': 'flag serveur (chemin public tokenisé)',
}


class OptionsRelayeesTests(TestCase):
    def setUp(self):
        self.company = make_company(slug='apdf49-co', nom='APDF49')
        self.user = make_user(self.company)
        self.devis = make_devis(
            self.company, self.user, make_client(self.company), [
                ('Panneau mono 450W', '12', '1500'),
                ('Onduleur hybride', '1', '12000'),
                ('Structures acier', '12', '450'),
            ], reference='DEV-APDF49-1')
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def _options_recues(self, param, valeur):
        captures = {}

        def _upload(pdf_bytes, key, *a, **k):
            captures[key] = pdf_bytes
            return key
        with mock.patch('apps.ventes.quote_engine.builder._ensure_pdf_bucket'), \
                mock.patch('apps.ventes.utils.pdf._upload_pdf',
                           side_effect=_upload), \
                mock.patch('apps.ventes.utils.pdf.download_pdf',
                           side_effect=lambda key: captures.get(key, b'')), \
                mock.patch.object(
                    quote_engine, 'generate_premium_devis_pdf',
                    wraps=quote_engine.generate_premium_devis_pdf) as moteur:
            resp = self.api.get(
                '/api/django/ventes/devis/%s/proposal/' % self.devis.pk,
                {param: valeur})
        self.assertEqual(resp.status_code, 200, (param, resp.content[:200]))
        return moteur.call_args.args[1]

    def test_chaque_cle_relayee_ou_exclue(self):
        cles = set(DEFAULT_PDF_OPTIONS)
        self.assertEqual(set(RELAIS) & set(EXCLUES_DE_PROPOSAL), set())
        self.assertEqual(
            cles - set(RELAIS) - set(EXCLUES_DE_PROPOSAL), set(),
            'clé du moteur ni relayée par /proposal ni exclue avec raison')
        for raison in EXCLUES_DE_PROPOSAL.values():
            self.assertTrue(raison.strip())

    def test_chaque_option_relayee(self):
        for cle, (param, valeur, attendu) in RELAIS.items():
            with self.subTest(cle=cle):
                self.assertNotEqual(DEFAULT_PDF_OPTIONS[cle], attendu,
                                    'la valeur testée doit différer du défaut')
                options = self._options_recues(param, valeur)
                self.assertEqual(options[cle], attendu)


class DevisFinalSansVisiteTests(TestCase):
    """T4-X6-004 — « Devis final » (visite faite) refusé, sur le serveur, pour
    un site qui demande une visite avant le devis (moyenne tension, CIQ404) tant
    qu'aucune visite n'est enregistrée — sur les trois chemins qui la posent."""

    def setUp(self):
        from apps.crm.models import Lead
        self.company = make_company(slug='t4x6-004', nom='T4X6')
        self.user = make_user(self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Usine MT', type_installation='industriel',
            tension_raccordement='mt')
        self.devis = make_devis(
            self.company, self.user, make_client(self.company), [
                ('Panneau mono 450W', '12', '1500'),
                ('Onduleur réseau', '1', '12000'),
            ], reference='DEV-T4X6-004')
        self.devis.lead = self.lead
        self.devis.mode_installation = 'industriel'
        self.devis.save(update_fields=['lead', 'mode_installation'])
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.url = '/api/django/ventes/devis/%s/' % self.devis.pk

    def _refus(self, resp):
        self.assertEqual(resp.status_code, 409, resp.content[:300])
        self.assertEqual(resp.data['field'], 'devis_final')
        self.assertIn('visite technique', resp.data['detail'])
        self.assertIn('site en moyenne tension', resp.data['detail'])
        self.assertIn('Visite effectuée', resp.data['detail'])

    def test_generer_pdf_refuse(self):
        with mock.patch('apps.ventes.tasks.task_generate_devis_pdf.delay') as tache:
            tache.return_value.id = 'x'
            self._refus(self.api.post(self.url + 'generer-pdf/',
                                      {'pdf_mode': 'full', 'devis_final': True},
                                      format='json'))
        tache.assert_not_called()

    def test_proposal_refuse(self):
        self._refus(self.api.get(self.url + 'proposal/', {'devis_final': '1'}))

    def test_case_enregistree_refusee(self):
        self._refus(self.api.patch(self.url + 'etude-params/',
                                   {'devis_final': True}, format='json'))
        self.devis.refresh_from_db()
        self.assertNotEqual((self.devis.etude_params or {}).get('devis_final'), True)

    def _lignes_postees(self):
        from apps.stock.models import Produit
        produit = Produit.objects.create(
            company=self.company, nom='Panneau mono 450W', sku='ADNV33-PV',
            prix_vente=1500, quantite_stock=50)
        return [{'produit': produit.pk, 'designation': produit.nom,
                 'quantite': '12', 'prix_unitaire': '1500'}]

    def _replace(self):
        return self.api.post(
            self.url + 'replace-lines/',
            {'lignes': self._lignes_postees(),
             'etude_params': {'devis_final': True}}, format='json')

    def test_replace_lines_refuse(self):
        self._refus(self._replace())
        self.devis.refresh_from_db()
        self.assertNotEqual((self.devis.etude_params or {}).get('devis_final'), True)
        self.assertEqual(self.devis.lignes.count(), 2)

    def test_atomic_refuse(self):
        from apps.ventes.models import Devis
        avant = Devis.objects.filter(company=self.company).count()
        self._refus(self.api.post(
            '/api/django/ventes/devis/atomic/',
            {'lead': self.lead.pk, 'taux_tva': '20',
             'mode_installation': 'industriel',
             'lignes': self._lignes_postees(),
             'etude_params': {'devis_final': True}}, format='json'))
        self.assertEqual(Devis.objects.filter(company=self.company).count(), avant)

    def test_auto_refuse(self):
        """ADNV33, jumeau — ``POST devis/auto/`` fusionne aussi les clés d'étude."""
        from apps.ventes.models import Devis
        avant = Devis.objects.filter(company=self.company).count()
        self._refus(self.api.post(
            '/api/django/ventes/devis/auto/',
            {'lead': self.lead.pk, 'etude_params': {'devis_final': True}},
            format='json'))
        self.assertEqual(Devis.objects.filter(company=self.company).count(), avant)

    def test_replace_lines_visite_effectuee_passe(self):
        self.lead.visite_effectuee = True
        self.lead.save(update_fields=['visite_effectuee'])
        resp = self._replace()
        self.assertEqual(resp.status_code, 200, resp.content[:300])
        self.devis.refresh_from_db()
        self.assertTrue(self.devis.etude_params.get('devis_final'))

    def test_replace_lines_case_deja_rangee_renvoyee_sans_refus(self):
        self.devis.etude_params = {'devis_final': True}
        self.devis.save(update_fields=['etude_params'])
        resp = self._replace()
        self.assertEqual(resp.status_code, 200, resp.content[:300])

    def test_visite_effectuee_la_case_passe(self):
        self.lead.visite_effectuee = True
        self.lead.save(update_fields=['visite_effectuee'])
        with mock.patch('apps.ventes.tasks.task_generate_devis_pdf.delay') as tache:
            tache.return_value.id = 'x'
            resp = self.api.post(self.url + 'generer-pdf/',
                                 {'pdf_mode': 'full', 'devis_final': True},
                                 format='json')
        self.assertEqual(resp.status_code, 202, resp.content[:300])

    def test_sans_case_rien_ne_change(self):
        with mock.patch('apps.ventes.tasks.task_generate_devis_pdf.delay') as tache:
            tache.return_value.id = 'x'
            resp = self.api.post(self.url + 'generer-pdf/', {'pdf_mode': 'full'},
                                 format='json')
        self.assertEqual(resp.status_code, 202, resp.content[:300])

    def test_l93g22_annexe_que_le_document_ne_porte_pas_refusee_en_le_disant(self):
        def demander(mode, **options):
            self.devis.mode_installation = mode
            self.devis.save(update_fields=['mode_installation'])
            with mock.patch('apps.ventes.tasks.task_generate_devis_pdf.delay') as tache:
                tache.return_value.id = 'x'
                resp = self.api.post(self.url + 'generer-pdf/', options, format='json')
            self.assertEqual(tache.called, resp.status_code == 202)
            return resp
        for mode, options, dit in (
                ('residentiel', {}, 'sans étude'),
                ('residentiel', {'pdf_mode': 'onepage'}, 'format une page'),
                ('industriel', {'include_etude': True}, 'devis résidentiel')):
            with self.subTest(mode=mode, options=options):
                resp = demander(mode, include_annexe_technique=True, **options)
                self.assertEqual(resp.status_code, 409, resp.content[:300])
                self.assertEqual(resp.data['field'], 'include_annexe_technique')
                self.assertIn(dit, resp.data['detail'])
        for options in ({'include_annexe_technique': True, 'include_etude': True},
                        {'include_annexe_technique': False}, {}):
            self.assertEqual(demander('residentiel', **options).status_code, 202, options)
