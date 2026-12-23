"""QF3 — « Comment nous calculons vos économies » method block + worked example.

The block (method line + compact chiffré example) appears on the premium PDF and
in the /proposal payload, degrades cleanly when there's no bill data, and the
per-format page counts stay put (full=3, +etude=4, onepage=1 unaffected).

Run:
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_qf3_method_block -v 2
"""
import itertools
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, tag

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis

User = get_user_model()


# Compteur de tenants : une société NEUVE à chaque appel sans slug.
_company_seq = itertools.count(1)


def make_company(slug=None, nom=None):
    """Une société neuve par appel — passer ``slug`` pour la nommer.

    Sans compteur, ce helper faisait un ``get_or_create`` sur un slug
    FIXE ('test-qf3-co') : deux appels rendaient la MÊME société, et un
    test cross-tenant écrivant ``other = make_company()`` ne testait rien.
    """
    from authentication.models import Company
    n = next(_company_seq)
    c, _ = Company.objects.get_or_create(
        slug=slug or f'test-qf3-co-{n}',
        defaults={'nom': nom or f'Test QF3 Co {n}'})
    return c


def make_user(company):
    return User.objects.create_user(
        username='qf3user', password='x', role_legacy='responsable',
        company=company)


def make_client(company):
    return Client.objects.create(
        company=company, nom='Sabri', prenom='Amine',
        email='a@example.com', telephone='+212600000002')


def make_devis(company, user, client, lignes, etude_params=None,
               reference='DEV-QF3-0001'):
    # PV86 — les fixtures de ce module rendent le DOCUMENT À DEUX OPTIONS
    # (réseau + hybride/batterie) : le devis DÉCLARE donc son alternative dans
    # ``etude_params['scenario']``, exactement comme le générateur la persiste.
    # Sans déclaration, deux onduleurs en lignes non optionnelles seraient un
    # artefact de données rendu en UNE présentation au total de toutes les
    # lignes (cf. test_pv86_verite_unique_devis). Sur une composition
    # mono-option, la déclaration est sans effet (le scénario retombe sur
    # l'option réellement disponible).
    etude_params = {'scenario': 'Les deux (Sans + Avec)', **(etude_params or {})}
    devis = Devis.objects.create(
        company=company, reference=reference, client=client,
        statut='brouillon', taux_tva=Decimal('20.00'),
        remise_globale=Decimal('0'), created_by=user,
        etude_params=etude_params)
    for desig, qty, pu in lignes:
        produit = Produit.objects.create(
            company=company, nom=desig, sku=f'{reference[-6:]}-{desig[:10]}',
            prix_vente=Decimal(pu), prix_achat=Decimal('1'), quantite_stock=50)
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=desig,
            quantite=Decimal(qty), prix_unitaire=Decimal(pu),
            remise=Decimal('0'))
    return devis


FULL_LINES = [
    ('Onduleur réseau 10kW', '1', '11700'),
    ('Onduleur hybride 5kW', '1', '24000'),
    ('Panneau mono 550W', '14', '1100'),
    ('Batterie 5 kWh', '1', '14000'),
    ('Structures acier', '14', '375'),
    ('Socles', '30', '67'),
    ('Accessoires', '1', '1667'),
    ('Tableau De Protection AC/DC', '1', '1667'),
    ('Installation', '1', '4000'),
    ('Transport', '1', '1000'),
]


class TestSavingsMethodInData(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)

    def test_method_block_with_real_bill_carries_worked_example(self):
        from apps.ventes.quote_engine import build_quote_data
        devis = make_devis(
            self.company, self.user, self.client_obj, FULL_LINES,
            etude_params={'distributeur': 'onee', 'conso_annuelle': 7200},
            reference='DEV-QF3-FACT')
        data = build_quote_data(devis)
        sm = data['savings_method']
        self.assertEqual(sm['model'], 'factures')
        self.assertIsNotNone(sm['facture_actuelle'])
        self.assertIn('Facture actuelle', sm['exemple'])
        self.assertIn('économie', sm['exemple'])
        self.assertIn('MAD/an', sm['exemple'])
        # per-tranche principle stated in one line
        self.assertIn('tranche', sm['ligne_methode'])

    def test_method_block_degrades_to_estimation_without_bill(self):
        from apps.ventes.quote_engine import build_quote_data
        devis = make_devis(self.company, self.user, self.client_obj,
                           FULL_LINES, reference='DEV-QF3-EST')
        data = build_quote_data(devis)
        sm = data['savings_method']
        self.assertEqual(sm['model'], 'estimation')
        self.assertIsNone(sm['exemple'])       # no fabricated numbers
        self.assertTrue(sm['approximatif'])
        self.assertIn('82-21', sm['ligne_methode'])


@tag('pdf')
class TestSavingsMethodRendersAndKeepsPageCounts(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)

    def _render(self, devis, pdf_options=None, **surcharges):
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G
        data = {**build_quote_data(devis, pdf_options), **surcharges}
        cap = {}
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: cap.update(html=html)
        try:
            G.generate_premium_pdf(data, '/tmp/_qf3_test.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        return cap['html'], HTML(string=cap['html']).render()

    def test_block_appears_on_premium_pdf_and_full_still_three_pages(self):
        devis = make_devis(
            self.company, self.user, self.client_obj, FULL_LINES,
            etude_params={'distributeur': 'onee', 'conso_annuelle': 7200},
            reference='DEV-QF3-PDF')
        html, doc = self._render(devis)
        self.assertIn('Comment nous calculons vos', html)
        self.assertIn('Facture actuelle', html)
        self.assertEqual(len(doc.pages), 3)

    def test_full_still_three_pages_without_bill_data(self):
        devis = make_devis(self.company, self.user, self.client_obj,
                           FULL_LINES, reference='DEV-QF3-PDF2')
        # 20/12/2026 (règle 5, D-ACAL-45) — sans facture ni consommation, le
        # document n'imprime aucune économie, donc pas la méthode qui la décrit.
        html, doc = self._render(devis)
        self.assertNotIn('Comment nous calculons vos', html)
        self.assertNotIn('economie_annuelle', html)
        self.assertEqual(len(doc.pages), 3)
        # Un rendu d'AVANT cette règle garde son bloc, toujours sur 3 pages.
        html, doc = self._render(
            devis, regles_pose_reelle=False, une_page_sans_economie=False)
        self.assertIn('Comment nous calculons vos', html)
        self.assertIn('economie_annuelle', html)
        self.assertEqual(len(doc.pages), 3)

    def test_onepage_still_one_page(self):
        devis = make_devis(self.company, self.user, self.client_obj,
                           FULL_LINES, reference='DEV-QF3-1P')
        _, doc = self._render(devis, {'pdf_mode': 'onepage'})
        self.assertEqual(len(doc.pages), 1)

    def test_etude_still_four_pages(self):
        devis = make_devis(self.company, self.user, self.client_obj,
                           FULL_LINES, reference='DEV-QF3-ET')
        devis.mode_installation = 'industriel'
        devis.etude_params = {
            # PV86 — l'alternative reste DÉCLARÉE malgré l'écrasement.
            'scenario': 'Les deux (Sans + Avec)',
            'kwc': 9.94, 'production_annuelle': 12486, 'conso_annuelle': 120000,
            'taux_autoconso': 100, 'taux_couverture': 10.4,
            'economies_annuelles': 21851, 'payback': 3.0, 'prix_kwc': 6543,
            'prod_mensuelle': [1040] * 12, 'conso_mensuelle': [10000] * 12,
        }
        devis.save()
        _, doc = self._render(devis, {'include_etude': True})
        self.assertEqual(len(doc.pages), 4)

    def test_residential_renderer_shows_block_and_three_pages(self):
        """QRES65 (fondateur, 2026-08-18) — sur le moteur résidentiel v2, la
        méthode n'est PLUS une ligne de la carte « Conditions » (elle y servait
        de bourrage vertical à côté du bloc « Financement possible ») : elle est
        rendue À PLAT, sans boîte ni carte, SOUS la rangée des deux boîtes. Le
        texte et l'exemple chiffré sont inchangés, la page 3 reste une page."""
        from weasyprint import HTML
        from apps.ventes.quote_engine.residential import renderer, render
        from apps.ventes.tests.test_quote_engine import _residential_sample_data
        data = _residential_sample_data()
        data['savings_method'] = {
            'model': 'factures', 'ligne_methode': 'Chaque kWh au prix de sa tranche.',
            'exemple': 'Facture actuelle ≈ 9 000 DH/an → avec solaire ≈ 3 000 → économie ≈ 6 000',
            'approximatif': False,
        }
        d = renderer._augment(data)
        html = render.build_html(d)
        doc = HTML(string=html).render()
        self.assertIn('Comment nous calculons vos', html)
        self.assertIn('Facture actuelle', html)
        # plat, hors de la carte Conditions
        self.assertIn('class="p3-method"', html)
        self.assertNotIn('p3-cond-k">Comment nous calculons', html)
        # ... et posé APRÈS la rangée des deux boîtes
        i_row = html.index('class="p3-cols')
        self.assertLess(html.index('</table>', i_row),
                        html.index('class="p3-method"'))
        self.assertEqual(len(doc.pages), 3)


class MethodeHoraireSourceMeteoTest(SimpleTestCase):
    """L67-METEO — la phrase de méthode horaire nomme la source météo SERVIE : « (données PVGIS) »
    sauf quand la production vient de la pose enregistrée simulée sur un fichier météo déposé
    (``etude_horaire.base_production``), le MÊME mot en fr (builder) et en en / ar (catalogue).
    Mutant : la phrase fixe « (données PVGIS) » ⇒ rouge."""

    def _methode(self, base):
        from apps.ventes import etude_horaire as EH
        from apps.ventes.courbes_journalieres import OCCUPATION_PRESENCE
        from apps.ventes.horaire import conso as HC
        from apps.ventes.quote_engine.etude_restitution import restituer_etude
        from apps.ventes.quote_engine.pricing import calculate_savings_roi
        from apps.ventes.quote_engine.residential.trust import _methode_traduite
        conso, _s, _d = HC.profil_depuis_factures(facture_hiver_mad=1500)
        bloc = EH.calculer_etude_horaire(
            kwc=6.0, conso_kwh_mensuelles=conso, ville='Casablanca',
            occupation=OCCUPATION_PRESENCE, tranches=None, charges_fixes_mad=None)
        roi = calculate_savings_roi(6.0, 60000.0, 60000.0, etude_horaire=bloc,
                                    utility='onee', tarif_kwh_override=1.6)
        self.assertEqual(roi['savings_model'], 'horaire')
        etude = {'etude_horaire': {'base_production': base}} if base is not None else {}
        sm = restituer_etude(
            _client_city='Casablanca', _co_productible=None, _corrige=True, _utility='onee',
            etude=etude, puissance_kwc=6.0, roi=roi, savings_model='horaire',
            savings_model_avec=None, savings_model_sans=None, scenario='Sans batterie')[5]
        return {langue: _methode_traduite({'langue_sortie': langue}, sm)[0] for langue in ('fr', 'en', 'ar')}

    def test_pose_sur_fichier_meteo_depose_le_dit_dans_les_trois_langues(self):
        lignes = self._methode({'source': 'calepinage_enregistre', 'meteo_source': 'fichier'})
        self.assertIn('la production solaire de votre site (fichier météo déposé) confrontée', lignes['fr'])
        self.assertIn('site (uploaded weather file) set against', lignes['en'])
        self.assertIn('(ملف الطقس المرفوع)', lignes['ar'])
        for ligne in lignes.values():
            self.assertNotIn('PVGIS', ligne)

    def test_pvgis_garde_la_phrase_d_hier(self):
        hier = ("Économies intégrées heure par heure : la production solaire de votre site (données PVGIS) "
                "confrontée à votre courbe de consommation, mois par mois, chaque mois valorisé au barème "
                "réel du distributeur. Le point de départ est VOTRE facture — c'est la méthode la plus fine "
                "de ce document.")
        for base in (None, {'source': 'calepinage_enregistre', 'meteo_source': 'pvgis'},
                     {'source': 'calepinage_enregistre'},
                     {'source': 'plan_par_defaut', 'meteo_source': 'fichier'}):
            lignes = self._methode(base)
            self.assertEqual(lignes['fr'], hier, base)
            self.assertIn('site (PVGIS data) set against', lignes['en'], base)
            self.assertIn('(بيانات PVGIS)', lignes['ar'], base)
