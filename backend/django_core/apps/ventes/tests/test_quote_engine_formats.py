"""Moteur premium — gardes PAR FORMAT du document rendu.

Scindé de `test_quote_engine` le 2026-08-19 (module de 3 704 lignes,
146,9 s en CI : à lui seul le plancher du shardage backend).

Rendu WeasyPrint complet du moteur `generate_devis_premium` : nombre de
pages par format (premium / une-page / étude / annexe), chaîne des totaux
HT → remise → TVA → TTC, pompage, TVA par taux, options nettoyées. C'est
la part la plus lourde de la suite — chaque test rend un PDF.

Fixtures partagées : `apps.ventes.tests._quote_engine_common`.

Run:
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_quote_engine_formats -v 2
"""

import re
import hashlib
from datetime import date, datetime, timezone as dt_timezone
from decimal import Decimal
from unittest.mock import patch

from django.test import SimpleTestCase, TestCase, tag

from apps.ventes.tests._quote_engine_common import (
    DEUX_OPTIONS, make_client, make_company, make_devis, make_user,
)


@tag('pdf')  # rendu PDF premium complet — lourd → palier release-verify
class TestPremiumPdfRender(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)

    @patch('apps.ventes.quote_engine.builder._ensure_pdf_bucket')
    @patch('apps.ventes.utils.pdf._upload_pdf')
    def test_generate_premium_pdf_produces_pdf_bytes(self, mock_upload, mock_bucket):
        from apps.ventes.quote_engine import generate_premium_devis_pdf
        devis = make_devis(self.company, self.user, self.client_obj, [
            ('Panneau mono 450W', '12', '1500'),
            ('Onduleur hybride', '1', '12000'),
            ('Structures acier', '12', '450'),
        ])
        key = generate_premium_devis_pdf(devis.id)

        # Stored under company-scoped key, persisted on the model.
        self.assertEqual(key, f'devis/{self.company.id}/{devis.reference}.pdf')
        devis.refresh_from_db()
        self.assertEqual(devis.fichier_pdf, key)

        # Real PDF bytes were uploaded.
        mock_upload.assert_called_once()
        pdf_bytes = mock_upload.call_args[0][0]
        self.assertTrue(pdf_bytes[:4] == b'%PDF')
        self.assertGreater(len(pdf_bytes), 5000)

    def test_premium_pdf_is_exactly_three_pages(self):
        """A full ~10-line quote must fit in exactly 3 pages (no overflow), and
        both page-2 charts must render at a visible size (no blank charts)."""
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        devis = make_devis(self.company, self.user, self.client_obj, [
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
        ], etude_params={**DEUX_OPTIONS, 'conso_annuelle': 7200})  # 20/12 : économies = conso connue
        data = build_quote_data(devis)

        # Capture the generated HTML without writing a file.
        cap = {}
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: cap.update(html=html)
        try:
            G.generate_premium_pdf(data, '/tmp/_three_page_test.pdf')
        finally:
            G._render_pdf_weasyprint = orig

        doc = HTML(string=cap['html']).render()
        self.assertEqual(
            len(doc.pages), 3,
            f'premium quote PDF must be exactly 3 pages, got {len(doc.pages)}',
        )

        # Both charts on page 2 must have a real (non-zero) rendered box.
        def _walk(box):
            yield box
            for child in (getattr(box, 'children', None) or []):
                yield from _walk(child)

        charts = [
            b for b in _walk(doc.pages[1]._page_box)
            if 'Replaced' in type(b).__name__ and b.height > 100 and b.width > 100
        ]
        self.assertGreaterEqual(
            len(charts), 2,
            'both page-2 charts must render at a visible size (not blank)',
        )


class TestPdfFormats(TestCase):
    """Per-format page-count guardrails (replaces the old single '3 pages'
    rule): the premium format renders exactly 3 pages, the one-page format
    exactly 1, and the modifiers (monthly chart off, devis final) keep the
    premium at 3 pages."""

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

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        # PV86 — document à DEUX options : le devis le déclare (ce que le
        # générateur persiste toujours). Rendu identique à l'historique.
        self.devis = make_devis(
            self.company, self.user, self.client_obj, self.FULL_LINES,
            etude_params=DEUX_OPTIONS)

    def _render(self, pdf_options=None, devis=None):
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        data = build_quote_data(devis or self.devis, pdf_options)
        cap = {}
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: cap.update(html=html)
        try:
            G.generate_premium_pdf(data, '/tmp/_format_test.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        return cap['html'], HTML(string=cap['html']).render()

    @staticmethod
    def _charts_on_page(page):
        def _walk(box):
            yield box
            for child in (getattr(box, 'children', None) or []):
                yield from _walk(child)
        return [
            b for b in _walk(page._page_box)
            if 'Replaced' in type(b).__name__ and b.height > 100 and b.width > 100
        ]

    # ── PV46 — page « Annexe technique » (défaut OFF) ────────────────────────
    _ELECTRICAL_DESIGN = {
        'chaines': [
            {'pan': 1, 'mppt': 1, 'nb_modules': 7, 'vmp_froid_v': 268.0,
             'voc_froid_v': 327.2, 'vmp_chaud_v': 212.8, 'conforme': True},
            {'pan': 1, 'mppt': 2, 'nb_modules': 7, 'vmp_froid_v': 268.0,
             'voc_froid_v': 327.2, 'vmp_chaud_v': 212.8, 'conforme': True},
        ],
        'conformite': {'conforme': True, 'bloquants': [], 'alertes': []},
        'ratio_dc_ac': 1.18, 'ratio_ac_dc': 0.847,
        'protections': [
            {'repere': 'QAC1', 'designation': 'Disjoncteur AC général',
             'calibre': '32 A', 'quantite': 1},
        ],
        'cables': [
            {'liaison': 'Liaison DC', 'longueur_m': 40.0,
             'section_mm2': 6.0, 'chute_pct': 0.62},
        ],
        'bom': [
            {'designation': 'Câble solaire H1Z2Z2-K 6,0 mm²', 'quantite': 80.0,
             'spec': 'chute de tension 0,62 %'},
            {'designation': 'QAC1 — Disjoncteur AC général', 'quantite': 1,
             'spec': '32 A ; NF C 15-100 §433'},
        ],
        'note': ["Fenêtre de tension entre -5 °C et 70 °C"],
        'parametres': {'dc_m': 40.0, 'ac_m': 15.0, 'phases': 3,
                       'regime': 'TT'},
    }

    def _equiper_fiches_annexe(self):
        """PVFCH-ANNEXE — le schéma de l'annexe est celui du MOTEUR, jamais
        plus l'esquisse historique : il exige des fiches techniques COMPLÈTES
        (7 variables module + 7 onduleur). Ce helper les pose sur le panneau
        et l'onduleur du devis de la classe (valeurs de fixture plausibles,
        fenêtres larges — le sujet du test est la PAGE, pas le dimensionnement)."""
        from apps.stock.models import FicheTechnique
        panneau, onduleurs = None, []
        for ligne in self.devis.lignes.all():
            nom = (ligne.designation or '').lower()
            if panneau is None and 'panneau' in nom:
                panneau = ligne.produit
            elif 'onduleur' in nom and ligne.produit not in onduleurs:
                # Recalage 25/08 (règle fondateur « choix forcé = avec ») : le
                # schéma unifilaire se génère désormais sur l'onduleur de
                # l'option AVEC quand elle est servable — la fixture équipe
                # donc CHAQUE onduleur du devis (réseau ET hybride), pas
                # seulement le premier venu, sinon le SVG saute en silence.
                onduleurs.append(ligne.produit)
        FicheTechnique.objects.create(
            company=self.company, produit=panneau, type_fiche='module',
            pmax_wc=Decimal('550'), voc_v=Decimal('49.9'),
            vmp_v=Decimal('41.9'), isc_a=Decimal('14.0'),
            imp_a=Decimal('13.2'),
            temp_coeff_voc_pct_c=Decimal('-0.25'),
            temp_coeff_pmax_pct_c=Decimal('-0.29'))
        for onduleur in onduleurs:
            FicheTechnique.objects.create(
                company=self.company, produit=onduleur, type_fiche='onduleur',
                ond_ac_kw=Decimal('10'), ond_phases=3, ond_n_mppt=2,
                ond_mppt_v_min=Decimal('200.0'),
                ond_mppt_v_max=Decimal('950.0'),
                ond_v_max_abs=Decimal('1100.0'),
                ond_i_max_mppt_a=Decimal('26.0'))

    @staticmethod
    def _sans_donnees_binaires(html):
        """Retire les charges utiles ``data:...;base64,...`` du HTML.

        L'en-tête de l'annexe embarque le logo en PNG base64 : ~870 000
        caractères d'alphabet base64, où PRESQUE TOUTE suite de deux ou trois
        chiffres finit par apparaître (ici « 67 » et « 375 », deux prix de
        lignes du montage). Chercher un prix dans ces octets ne dit rien de ce
        que le client LIT — c'est un faux positif de la garde, pas une fuite.
        On garde donc la garde entière sur le contenu lisible : un prix
        RENDU y apparaîtrait toujours, puisqu'il serait du texte.
        """
        import re
        return re.sub(r'data:[^;"\']+;base64,[A-Za-z0-9+/=]+', 'data:…', html)

    def _annexe_html(self):
        """Rend la SEULE page d'annexe (globals posés par un rendu complet)."""
        from apps.ventes.quote_engine import generate_devis_premium as G

        self._render({'include_annexe_technique': True})
        return G.page_annexe_technique()

    # ── PV77 — étude bancable sur la page Étude (additif, sans page en plus) ──
    # QJR159 (b) — CETTE FIXTURE EST ALIGNÉE SUR LE DEVIS. Le bloc bancable
    # n'est publié que s'il DÉCRIT le champ PV vendu (somme des kWc de ses
    # zones == puissance crête du document, à la tolérance d'arrondi). La
    # forme brute ci-dessous portait 42,3 kWc sur un devis de 14 panneaux :
    # elle prouvait donc le rendu d'un cas que la garde refuse désormais.
    # ``_simulation()`` recopie la puissance RÉELLE lue du builder.
    # QJR115 — ET SUR LA PRODUCTION DU DOCUMENT. La même page imprime déjà
    # « Production annuelle » (``_ETUDE_INDUSTRIELLE``, 12 486 kWh) : une P50 de
    # 71 800 kWh à neuf lignes de là, c'est DEUX productions pour une seule
    # installation — le bloc est désormais OMIS dans ce cas (règle fondateur).
    # La fixture décrit donc un document COHÉRENT : P50 = la production de la
    # carte, P90/P75 dérivées à la même variabilité (0,06) qu'auparavant
    # (12 486 × 0,918 ≈ 11 460 ; × 0,959 ≈ 11 970) et
    # ``base_production_kwh`` = P50 ÷ 0,9302 (le derate canonique QJR114).
    _SIMULATION_BRUTE = {
        'version': 1,
        'computed_at': '2026-08-14T10:00:00Z',
        'source': 'pvgis',
        'zones': [{'label': 'Pan Sud', 'lat': 33.57, 'lon': -7.59,
                   'tilt': 30, 'azimuth': 0, 'kwc': 42.3,
                   'base_production_kwh': 13423,
                   'shading_annual_loss_pct': 4.2}],
        'pr': {
            'performance_ratio': 0.812, 'total_loss_pct': 18.8,
            'loss_breakdown': {'temperature': 8.0, 'soiling': 3.0,
                               'shading': 4.2, 'wiring': 2.0,
                               'inverter': 2.5, 'mismatch': 2.0,
                               'availability': 1.0},
            'p50_kwh': 12486, 'p90_kwh': 11460, 'p75_kwh': 11970,
            'annual_variability': 0.06, 'specific_yield_kwh_kwc': 1697,
        },
        'self_consumption': {'hours': 8760, 'self_consumption_rate': 0.41,
                             'coverage_rate': 0.63,
                             'self_consumed_kwh': 29400,
                             'surplus_kwh': 42400, 'grid_import_kwh': 17300},
        'net_metering': {'annual_savings_mad': 33800,
                         'annual_compensated_kwh': 24100,
                         'annual_spill_value_mad': 0},
        'subscribed_power': {'peak_reduction_pct': 22.0,
                             'recommended_subscribed': 68,
                             'annual_saving': 5200},
        'degradation': {'factor_year1': 0.9784, 'factor_last_year': 0.874,
                        'any_warranty_breach': False},
        'projection_25y': {'npv': 412300, 'irr': 0.187, 'payback_year': 6,
                           'discounted_payback_year': 7},
        'warnings': [],
    }

    _ETUDE_INDUSTRIELLE = {
        'kwc': 9.94, 'production_annuelle': 12486, 'conso_annuelle': 120000,
        'taux_autoconso': 100, 'taux_couverture': 10.4,
        'economies_annuelles': 21851, 'payback': 3.0, 'prix_kwc': 6543,
        'prod_mensuelle': [1040] * 12, 'conso_mensuelle': [10000] * 12,
    }

    # ── QJR161 — gardes de POSITION du format une-page ──────────────────────
    @staticmethod
    def _boites_texte(page):
        """Toutes les boîtes de texte COMPOSÉES d'une page WeasyPrint."""
        out = []

        def _walk(box):
            if getattr(box, 'text', None):
                out.append(box)
            for child in (getattr(box, 'children', None) or []):
                _walk(child)

        _walk(page._page_box)
        return out

    def _assert_bloc_totaux_visible(self, doc):
        """Le bloc de totaux est-il composé DANS la zone visible ?

        La zone de contenu du une-page est bornée à ``bottom:72px`` avec
        ``overflow:hidden`` : tout ce qui la franchit DISPARAÎT du document
        sans qu'aucun compteur de pages ne bouge. On vérifie donc la POSITION,
        seule preuve que le client verra son Total TTC.
        """
        from apps.ventes.quote_engine import generate_devis_premium as G

        self.assertEqual(len(doc.pages), 1)
        page = doc.pages[0]
        limite = page.height - G.ONEPAGE_FOOTER_PX
        boites = self._boites_texte(page)
        for etiquette in ('Sous-total HT', 'Total TTC'):
            cibles = [b for b in boites
                      if etiquette.lower() in (b.text or '').lower()]
            self.assertTrue(cibles, '« %s » introuvable dans la page composée'
                            % etiquette)
            for b in cibles:
                self.assertLess(
                    b.position_y + b.height, limite,
                    '« %s » tombe sous la ligne de rognage : il serait '
                    'INVISIBLE sur le document rendu' % etiquette)

    def _assert_derniere_ligne_visible(self, doc, marqueur):
        """La dernière ligne d'équipement rendue est-elle visible ?"""
        from apps.ventes.quote_engine import generate_devis_premium as G

        page = doc.pages[0]
        limite = page.height - G.ONEPAGE_FOOTER_PX
        lignes = [b for b in self._boites_texte(page)
                  if marqueur in (b.text or '')]
        self.assertTrue(lignes,
                        'aucune ligne « %s » composée' % marqueur)
        derniere = max(lignes, key=lambda b: b.position_y)
        self.assertLess(
            derniere.position_y + derniere.height, limite,
            'la dernière ligne d’équipement tombe sous la ligne de rognage')

    def _simulation(self):
        """QJR159 (b) — la simulation de test décrit LE champ PV de ce devis.

        La puissance est LUE du builder (jamais recopiée à la main) : la
        fixture suit donc automatiquement toute évolution des lignes de test,
        et la garde ``_bankable_decrit_ce_champ`` est éprouvée sur son cas
        NOMINAL (concordance) ici, et sur son cas de refus par le test QJR159
        dédié.
        """
        if getattr(self, '_simulation_cache', None) is None:
            from apps.ventes.quote_engine.builder import build_quote_data
            base = type(self)._SIMULATION_BRUTE
            kwc = float(build_quote_data(self.devis).get('puissance_kwc') or 0)
            self.assertGreater(kwc, 0, 'fixture sans puissance lisible')
            self._simulation_cache = {
                **base, 'zones': [dict(base['zones'][0], kwc=kwc)]}
        return self._simulation_cache

    def _devis_avec_etude(self, simulation=None):
        self.devis.mode_installation = 'industriel'
        etude = {**DEUX_OPTIONS, **self._ETUDE_INDUSTRIELLE}
        if simulation is not None:
            etude['simulation'] = simulation
        self.devis.etude_params = etude
        self.devis.save()
        return self.devis

    @staticmethod
    def _cles_profondes(obj):
        """Toutes les clés de dict présentes à N'IMPORTE QUELLE profondeur."""
        vues = set()
        if isinstance(obj, dict):
            for clef, valeur in obj.items():
                vues.add(clef)
                vues |= TestPdfFormats._cles_profondes(valeur)
        elif isinstance(obj, (list, tuple)):
            for valeur in obj:
                vues |= TestPdfFormats._cles_profondes(valeur)
        return vues

    # ── CJ2b-bis (L-PDF, lot 4) — falaise tarifaire / remplissage batterie /
    # part des glitchs, additifs sur la page Étude. ``dimensionnement`` suit
    # le contrat ``apps.ventes.dimensionnement.recommander_taille`` (le même
    # que ``POST /ventes/etude-horaire/preview/`` — voir
    # ``apps/ventes/contract_samples/etude_horaire.json``) : AUCUN devis réel
    # ne le porte encore ([HANDOFF backend], voir generate_devis_premium.
    # _falaise_context), donc ces tests le posent directement pour prouver le
    # rendu une fois le producteur câblé. ``etude_horaire`` en revanche EST
    # déjà posé sur de vrais devis par ``services.rafraichir_etude_horaire_
    # devis`` — le sous-ensemble ``annuel.part_glitch_*`` testé ici est réel.
    _DIMENSIONNEMENT_SAMPLE = {
        'falaise': {
            'cible_kwh_mois': 500.0,
            'tranche_actuelle': {'rang': 6, 'libelle': 'Tranche 6 (> 500 kWh)'},
            'tranche_visee': {'rang': 5, 'libelle': 'Tranche 5 (401-500 kWh)'},
        },
        # QJR13 — cette combinaison DÉCRIT le devis de ce module : 14 panneaux
        # 550 W (7,7 kWc) et « Batterie 5 kWh » dans ses lignes. Sans cette
        # concordance, ses chiffres ne sont plus publiés (le PDF ne parle plus
        # de « ce dimensionnement » à propos d'une combinaison non vendue).
        'meilleure_falaise': {
            'panneaux': 14, 'kwc': 7.7, 'batterie_kwh': 5.0,
            'residuel_kwh_mois': 420.0,
            'tranche_apres': {'rang': 5, 'libelle': 'Tranche 5 (401-500 kWh)'},
            'remplissage': {
                'moyen': 0.62,
                'pire_mois': {'mois': 1, 'ratio': 0.62,
                              'charge_jour_kwh': 8.0, 'surplus_jour_kwh': 5.0},
            },
            'cible_kwh_mois': 500.0,
        },
    }

    _ETUDE_HORAIRE_GLITCH_SAMPLE = {
        'annuel': {
            'part_glitch_sans_kwh': 180.0,
            'part_glitch_avec_kwh': 60.0,
            'part_glitch_batterie_kwh': 120.0,
            'part_glitch_sans_mad': 216.0,
            'part_glitch_avec_mad': 72.0,
        },
    }

    def _devis_avec_falaise(self, dimensionnement=None, etude_horaire=None):
        etude = {**DEUX_OPTIONS, **self._ETUDE_INDUSTRIELLE}
        if dimensionnement is not None:
            etude['dimensionnement'] = dimensionnement
        if etude_horaire is not None:
            etude['etude_horaire'] = etude_horaire
        self.devis.mode_installation = 'industriel'
        # CIQ302 — un C&I à deux options NON accepté titre l'offre RÉSEAU
        # seule (branche sans batterie) : la falaise, le remplissage et la
        # part des pointes décrivent l'option AVEC batterie et seraient donc
        # (à raison) omis. Ces gardes portent sur la branche AVEC : l'option
        # AVEC est acceptée, ce qui lui rend la priorité (QJR401 / DR1).
        self.devis.option_acceptee = 'avec_batterie'
        self.devis.etude_params = etude
        self.devis.save()
        return self.devis

    # ── QJR13 — un optimum du moteur ne se publie que s'il DÉCRIT ce devis ──
    # ``meilleure_falaise`` est une combinaison champ + stockage que le
    # BALAYAGE a trouvée : le PDF l'imprimait comme « ce dimensionnement »
    # quelle que soit la taille et la batterie réellement vendues.
    def _dim_divergent(self, **remplace):
        return {
            'falaise': self._DIMENSIONNEMENT_SAMPLE['falaise'],
            'meilleure_falaise': {
                **self._DIMENSIONNEMENT_SAMPLE['meilleure_falaise'],
                **remplace,
            },
        }

    def _mixed_devis(self, remise='0', reference='DEV-QE-MIX'):
        return make_devis(self.company, self.user, self.client_obj, [
            ('Panneau Canadien Solar 710W', '14', '1272.73', '10'),
            ('Onduleur réseau Huawei 10kW', '1', '16666.67', '20'),
            ('Structures acier', '14', '416.67', '20'),
            ('Installation', '1', '4000', '20'),
        ], remise_globale=remise, reference=reference)


# SOLMVP54 (21/09/2026) — `TestPdfFormats` était UNE classe de 58 tests, chacun
# rendant le HTML complet du devis (3 graphes matplotlib par rendu) : 154 s
# MESURÉES sur le run 35607493246, sur un seul worker — Django affecte une
# classe entière à un worker `--parallel`, donc cette classe fixait à elle
# seule le plancher de la lane backend la plus lente (244 s contre 83-94 s
# pour les lanes légères). Les helpers, `setUp`, `FULL_LINES` et la docstring
# restent dans `TestPdfFormats` (qui ne porte plus aucun test et sert de base
# — les autres modules importent `TestPdfFormats.FULL_LINES`) ; les 58 tests
# sont répartis, dans leur ordre d'origine et SANS modification, en quatre
# classes filles que le runner peut disperser sur quatre workers. Même
# patron que le volet G (21/08/2026) sur `test_gammes_offre`.


class TestPdfFormats1(TestPdfFormats):
    """Tranche 1/4 des tests de `TestPdfFormats` (voir la note ci-dessus)."""

    def test_premium_default_renders_three_pages(self):
        html, doc = self._render()
        self.assertEqual(len(doc.pages), 3)
        # default = no payment/RIB block
        self.assertNotIn('SGMBMAMCXXX', html)

    def test_onepage_format_renders_exactly_one_page(self):
        html, doc = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(
            len(doc.pages), 1,
            f'one-page quote must render exactly 1 page, got {len(doc.pages)}',
        )
        # the product list is there (designations from the quote lines)
        self.assertIn('Panneau mono 550W', html)

    def test_devis_final_keeps_three_pages_with_rib_and_payment(self):
        # APDF2 (C-APDF-001) — le RIB TAQINOR n'est plus imprimé sous le nom
        # d'une société identifiée : la barre de virement porte le RIB DU
        # PROFIL. On le renseigne donc pour prouver que le bloc paiement/RIB
        # du devis final est bien rendu (et tient dans les 3 pages).
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(company=self.company)
        CompanyProfile.objects.filter(pk=profil.pk).update(
            rib='011 780 0000123456789012 34', banque='Banque Exemple')
        html, doc = self._render({'devis_final': True})
        self.assertEqual(len(doc.pages), 3)
        self.assertIn('Virement bancaire', html)  # bloc RIB présent
        self.assertIn('RIB 011 780 0000123456789012 34', html)
        self.assertNotIn('SGMBMAMCXXX', html)  # jamais le BIC Taqinor

    def test_monthly_chart_toggle_keeps_three_pages(self):
        self.devis.etude_params = {**DEUX_OPTIONS, 'conso_annuelle': 7200}  # 20/12 : économies = conso connue
        _, doc_with = self._render({'show_monthly': True})
        _, doc_without = self._render({'show_monthly': False})
        self.assertEqual([len(doc_with.pages), len(doc_without.pages)], [3, 3])
        # page 2 loses exactly one chart when the monthly chart is off
        charts_with = len(self._charts_on_page(doc_with.pages[1]))
        charts_without = len(self._charts_on_page(doc_without.pages[1]))
        self.assertEqual(charts_with - charts_without, 1)

    def test_onepage_brand_column_filled_from_product_names(self):
        """The one-page Marque column shows the product brand (extracted from
        the designation), and stays empty for unbranded items — like the
        simulator's badge column."""
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = make_devis(self.company, self.user, self.client_obj, [
            ('Onduleur hybride Deye 5kW', '1', '14166.67'),
            ('Batterie Dyness 10 kWh', '1', '25000'),
            ('Panneau Canadien Solar 710W', '10', '1166.67'),
            ('Socles béton', '20', '66.67'),
        ], reference='DEV-QE-MARQUE')
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        marques = {it['designation']: it['marque'] for it in data['all_items']}
        self.assertEqual(marques['Onduleur hybride Deye 5kW'], 'Deye')
        self.assertEqual(marques['Batterie Dyness 10 kWh'], 'Dyness')
        self.assertEqual(marques['Panneau Canadien Solar 710W'], 'Canadien Solar')
        self.assertEqual(marques['Socles béton'], '')

    def test_ht_lines_and_visible_discount(self):
        """Per-line HT consistent with stored TTC; explicit Remise line with
        percentage and negative amount; HT → TVA → TTC chain rendered."""
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = make_devis(self.company, self.user, self.client_obj,
                           self.FULL_LINES, remise_globale='8',
                           reference='DEV-QE-HT', etude_params=DEUX_OPTIONS)
        data = build_quote_data(devis)
        for it in data['sans_items'] + data['avec_items']:
            self.assertAlmostEqual(
                it['prix_unit_ht'] * 1.2, it['prix_unit_ttc'], places=1)
        html, doc = self._render(devis=devis)
        self.assertEqual(len(doc.pages), 3)
        self.assertIn('Sous-total HT', html)
        self.assertIn('Remise (8', html)      # ligne remise explicite
        self.assertIn('TVA (20', html)
        self.assertIn('P.U. HT', html)
        # one-page : même chaîne de totaux
        html1, doc1 = self._render({'pdf_mode': 'onepage'}, devis=devis)
        self.assertEqual(len(doc1.pages), 1)
        self.assertIn('Sous-total HT', html1)
        self.assertIn('Remise (8', html1)

    def test_etude_page_renders_four_pages_with_data_three_without(self):
        """include_etude adds the étude page (4 pages) only when the quote
        carries étude data; degrades gracefully to 3 pages otherwise."""
        self.devis.mode_installation = 'industriel'
        self.devis.etude_params = {
            **DEUX_OPTIONS,   # PV86 — l'alternative reste DÉCLARÉE
            'kwc': 9.94, 'production_annuelle': 12486, 'conso_annuelle': 120000,
            'taux_autoconso': 100, 'taux_couverture': 10.4,
            'economies_annuelles': 21851, 'payback': 3.0, 'prix_kwc': 6543,
            'prod_mensuelle': [1040] * 12, 'conso_mensuelle': [10000] * 12,
        }
        self.devis.save()
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('autoconsommation', html)
        self.assertIn('Taux de couverture', html)
        # Sans données d'étude → 3 pages, pas d'erreur
        self.devis.etude_params = None
        self.devis.save(update_fields=['etude_params'])
        _, doc2 = self._render({'include_etude': True})
        self.assertEqual(len(doc2.pages), 3)

    def test_sans_etude_electrique_le_pdf_est_celui_d_hier(self):
        """Aucune conception ⇒ aucune clé nouvelle, aucune page nouvelle."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self.devis.electrical_design = None
        self.devis.save(update_fields=['electrical_design'])
        data = build_quote_data(self.devis)
        for clef in ('include_annexe_technique', 'electrical_design',
                     'sld_svg'):
            self.assertNotIn(clef, data)
        _, doc = self._render()
        self.assertEqual(len(doc.pages), 3)

    def test_l_annexe_est_un_opt_in_explicite_meme_avec_une_etude(self):
        """L-1V (24/08/2026 soir) — l'auto « dès que l'étude existe » est retiré.

        Depuis que ``rafraichir_etudes_du_devis`` pose la conception à la
        CRÉATION de chaque devis, « l'étude existe » est vrai partout : l'auto
        d'hier ajoutait une 4e page à TOUS les PDF 'full' (doctrine : 3 pages).
        L'annexe est donc un opt-in explicite — et le client, lui, voit le
        schéma sur sa page proposition aux deux niveaux (une seule vérité).
        """
        from apps.ventes.quote_engine.builder import (
            DEFAULT_PDF_OPTIONS, build_quote_data, clean_pdf_options)

        self.assertIsNone(DEFAULT_PDF_OPTIONS['include_annexe_technique'])
        self.assertIsNone(clean_pdf_options({})['include_annexe_technique'])

        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        # Étude présente + AUCUNE option ⇒ pas d'annexe, 3 pages (doctrine).
        data = build_quote_data(self.devis)
        self.assertNotIn('include_annexe_technique', data)
        _, doc = self._render()
        self.assertEqual(len(doc.pages), 3)
        # Opt-in explicite ⇒ l'annexe sort, 4 pages.
        data = build_quote_data(self.devis,
                                {'include_annexe_technique': True})
        self.assertTrue(data['include_annexe_technique'])
        self.assertEqual(data['electrical_design'], self._ELECTRICAL_DESIGN)
        html, doc = self._render({'include_annexe_technique': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('Annexe technique', html)

    def test_un_refus_explicite_reste_souverain(self):
        """L'opt-out marche toujours : ``False`` explicite ⇒ 3 pages."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        data = build_quote_data(self.devis,
                                {'include_annexe_technique': False})
        self.assertNotIn('include_annexe_technique', data)
        _, doc = self._render({'include_annexe_technique': False})
        self.assertEqual(len(doc.pages), 3)

    def test_annexe_technique_adds_a_fourth_page(self):
        self._equiper_fiches_annexe()
        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        html, doc = self._render({'include_annexe_technique': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('Annexe technique', html)
        self.assertIn('Nomenclature électrique', html)
        self.assertIn('Disjoncteur AC général', html)
        self.assertIn('Schéma unifilaire', html)
        self.assertIn('<svg', html)
        self.assertIn('Page 4', html)   # la signature reste la DERNIÈRE page

    def test_annexe_sans_fiche_complete_n_imprime_plus_l_esquisse(self):
        """PVFCH-ANNEXE (21/08/2026) — étude rangée mais fiches INCOMPLÈTES
        (le cas des études d'avant le verrou PVFCH) : l'annexe sort avec sa
        nomenclature, mais SANS schéma — plus jamais l'esquisse à cinq blocs,
        qui ignorait l'étude et contredisait la page client."""
        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        html, _doc = self._render({'include_annexe_technique': True})
        self.assertIn('Annexe technique', html)
        self.assertIn('Nomenclature électrique', html)
        # La SECTION schéma n'apparaît pas (les <svg> des graphiques du corps
        # du devis, eux, existent toujours — on épingle la section, pas la
        # simple présence d'un svg).
        self.assertNotIn('Schéma unifilaire', html)

    def test_annexe_technique_degrades_without_design(self):
        """Drapeau activé mais aucune conception électrique → 3 pages, sans
        erreur (même dégradation gracieuse qu'``include_etude``)."""
        self.devis.electrical_design = None
        self.devis.save(update_fields=['electrical_design'])
        html, doc = self._render({'include_annexe_technique': True})
        self.assertEqual(len(doc.pages), 3)
        self.assertNotIn('Annexe technique', html)

    def test_annexe_and_etude_together_make_five_pages(self):
        self.devis.mode_installation = 'industriel'
        self.devis.etude_params = {
            **DEUX_OPTIONS,   # PV86 — l'alternative reste DÉCLARÉE
            'kwc': 9.94, 'production_annuelle': 12486, 'conso_annuelle': 120000,
            'taux_autoconso': 100, 'taux_couverture': 10.4,
            'economies_annuelles': 21851, 'payback': 3.0, 'prix_kwc': 6543,
            'prod_mensuelle': [1040] * 12, 'conso_mensuelle': [10000] * 12,
        }
        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save()
        _, doc = self._render({'include_etude': True,
                               'include_annexe_technique': True})
        self.assertEqual(len(doc.pages), 5)

    def test_annexe_technique_ignored_in_onepage_mode(self):
        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        html, doc = self._render({'pdf_mode': 'onepage',
                                  'include_annexe_technique': True})
        self.assertEqual(len(doc.pages), 1)
        self.assertNotIn('Nomenclature électrique', html)


class TestPdfFormats2(TestPdfFormats):
    """Tranche 2/4 des tests de `TestPdfFormats` (voir la note ci-dessus)."""

    def test_annexe_technique_totals_unchanged(self):
        """L'annexe n'ajoute AUCUN montant : les totaux du devis sont
        identiques avec et sans elle."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        sans = build_quote_data(self.devis,
                                {'include_annexe_technique': False})
        avec = build_quote_data(self.devis,
                                {'include_annexe_technique': True})
        for clef in ('totaux_sans', 'totaux_avec', 'totaux_all',
                     'display_total', 'total_sans', 'total_avec'):
            self.assertEqual(sans.get(clef), avec.get(clef), clef)

    def test_annexe_technique_carries_no_price(self):
        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        from apps.ventes.quote_engine import generate_devis_premium as G
        annexe = self._annexe_html()
        # Ni les prix d'achat/marge, ni AUCUN prix de ligne du devis.
        for interdit in ('prix_achat', 'marge', 'Total TTC', 'Sous-total'):
            self.assertNotIn(interdit, annexe)
        # PVSLD — le schéma v2 du moteur a rendu le scan de SOUS-CHAÎNE nue
        # intenable : « 67 » surgissait d'une coordonnée SVG (x1="67"), puis
        # « 1000 » de « 1000 V DC » — des grandeurs électriques LÉGITIMES.
        # Le vrai vecteur de fuite d'un prix est son RENDU MONÉTAIRE : tout
        # montant que le moteur imprime passe par ``fmt`` (« 11 700 MAD »,
        # séparateurs insécables), et un contournement naïf écrirait
        # « 11700 MAD ». On scanne donc l'annexe BRUTE ENTIÈRE pour ces deux
        # formes — aucune collision possible avec tensions/calibres, et une
        # fuite réelle reste attrapée à coup sûr.
        for _designation, _qte, _prix in self.FULL_LINES:
            self.assertNotIn(G.fmt(float(_prix)), annexe)
            self.assertNotIn(f'{_prix} MAD', annexe)
            self.assertNotIn(f'{_prix} MAD', annexe)
        self.assertIn('Nomenclature électrique', annexe)
        # La page de signature reste la DERNIÈRE page numérotée.
        self.assertEqual(G.PAGE3_NUM, G.PAGES_TOTAL)

    @tag('pdf')
    def test_qjr161_une_page_dense_garde_ses_lignes_et_ses_totaux_VISIBLES(self):
        """QJR161 — fixture DENSE (≥ 20 lignes) : la dernière ligne rendue ET
        le bloc de totaux doivent être composés au-dessus de la ligne de
        rognage. Sans cette garde, la densité adaptative n'a AUCUNE borne
        haute et la page rogne silencieusement son propre Total TTC."""
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        lignes = [(f'D{i:02d} equipement dense', '2', '900') for i in range(24)]
        devis = make_devis(self.company, self.user, self.client_obj, lignes,
                           reference='DEV-QJR161-DENSE')
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        html = G.render_html_for(data)
        doc = HTML(string=html).render()
        self._assert_bloc_totaux_visible(doc)
        self._assert_derniere_ligne_visible(doc, 'equipement dense')

    @tag('pdf')
    def test_qjr161_les_lignes_retirees_sont_declarees(self):
        """Si la page ne peut pas tout montrer, elle le DIT — et ses totaux
        restent ceux du devis ENTIER (aucune ligne retirée d'un total)."""
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        lignes = [(f'E{i:02d} equipement tres dense', '2', '900')
                  for i in range(60)]
        devis = make_devis(self.company, self.user, self.client_obj, lignes,
                           reference='DEV-QJR161-XXL')
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        html = G.render_html_for(data)
        doc = HTML(string=html).render()
        self._assert_bloc_totaux_visible(doc)
        rendues = html.count('equipement tres dense')
        if rendues < 60:
            self.assertIn('autres lignes d&#8217;&#233;quipement', html)
        # Le Total TTC reste celui du devis ENTIER, quoi qu'il arrive.
        self.assertIn(G._fmt2(data['totaux_all']['ttc']), html)

    def test_pv77_sans_simulation_la_charge_utile_est_byte_identique(self):
        """Aucune simulation → AUCUNE clé nouvelle, nulle part, jamais."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self._devis_avec_etude()
        data = build_quote_data(self.devis, {'include_etude': True})
        # Deux constructions du même devis rendent le MÊME dict (déterminisme :
        # sans lui, « byte-identique » ne voudrait rien dire).
        self.assertEqual(data, build_quote_data(self.devis,
                                                {'include_etude': True}))
        self.assertNotIn('bankable', self._cles_profondes(data))
        self.assertNotIn('simulation', data['etude'])

    def test_pv77_avec_simulation_seule_la_cle_bankable_apparait(self):
        """Avec simulation → la charge utile ne gagne QUE ``etude.bankable``."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self._devis_avec_etude()
        sans = build_quote_data(self.devis, {'include_etude': True})
        self._devis_avec_etude(self._simulation())
        avec = build_quote_data(self.devis, {'include_etude': True})

        self.assertEqual(set(avec) - set(sans), set())
        etude_avec = dict(avec['etude'])
        self.assertEqual(etude_avec.pop('bankable'), self._simulation())
        # ``simulation`` est la clé BRUTE déjà portée par etude_params : elle
        # reste telle quelle, le bloc bancable s'AJOUTE à côté sans la toucher.
        self.assertEqual(etude_avec.pop('simulation'), self._simulation())
        self.assertEqual(etude_avec, sans['etude'])
        # Le reste du dict (totaux, ROI, options…) est identique clé par clé.
        for clef in set(sans) - {'etude'}:
            self.assertEqual(sans[clef], avec[clef], clef)

    def test_pv77_le_bloc_bancable_est_une_copie_defensive(self):
        """Le rendu ne peut jamais muter l'étude STOCKÉE sur le devis."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self._devis_avec_etude(self._simulation())
        data = build_quote_data(self.devis, {'include_etude': True})
        data['etude']['bankable']['pr']['p50_kwh'] = 1
        attendu = self._simulation()['pr']['p50_kwh']
        # En mémoire (une copie de surface aurait partagé le sous-dict 'pr')…
        self.assertEqual(
            self.devis.etude_params['simulation']['pr']['p50_kwh'], attendu)
        # … et en base.
        self.devis.refresh_from_db()
        self.assertEqual(
            self.devis.etude_params['simulation']['pr']['p50_kwh'], attendu)

    def test_pv77_la_page_etude_montre_p50_p90_et_la_cascade(self):
        from apps.ventes.quote_engine import generate_devis_premium as G

        self._devis_avec_etude(self._simulation())
        html, doc = self._render({'include_etude': True})
        pr = self._simulation()['pr']
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('Étude bancable', html)
        self.assertIn('Production P50', html)
        self.assertIn('P90', html)
        # Formatés à la française, et LUS de la fixture : QJR115 — la P50
        # imprimée est CELLE de la carte « Production annuelle » de la même
        # page, sans quoi le bloc serait omis (deux vérités interdites).
        self.assertIn(G.fnum(pr['p50_kwh']), html)
        self.assertIn(G.fnum(pr['p90_kwh']), html)
        self.assertEqual(pr['p50_kwh'],
                         self._ETUDE_INDUSTRIELLE['production_annuelle'])
        self.assertIn('Cascade de pertes', html)
        for libelle in ('Température', 'Salissures', 'Ombrage', 'Câblage',
                        'Onduleur', 'Disponibilité'):
            self.assertIn(libelle, html)
        self.assertIn('Ratio de performance', html)

    def test_pv77_le_nombre_de_pages_ne_bouge_jamais(self):
        """Le bloc vit DANS la page Étude : 4 pages avec, 4 pages sans."""
        self._devis_avec_etude()
        _, sans = self._render({'include_etude': True})
        self._devis_avec_etude(self._simulation())
        html, avec = self._render({'include_etude': True})
        self.assertEqual(len(sans.pages), len(avec.pages))
        self.assertEqual(len(avec.pages), 4)
        # Et avec l'annexe technique par-dessus : toujours 5, jamais 6.
        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        _, cinq = self._render({'include_etude': True,
                                'include_annexe_technique': True})
        self.assertEqual(len(cinq.pages), 5)
        self.assertIn('Étude bancable', html)

    def test_pv77_sans_simulation_la_page_etude_est_celle_d_hier(self):
        self._devis_avec_etude()
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertNotIn('Étude bancable', html)
        self.assertNotIn('Cascade de pertes', html)

    def test_pv77_le_bloc_bancable_ne_porte_aucun_montant(self):
        """Règle #4 — que des grandeurs énergétiques : ni VAN, ni TRI, ni prix."""
        from apps.ventes.quote_engine import generate_devis_premium as G

        # QJR159 (b) — le bloc n'est rendu que s'il DÉCRIT le champ PV du
        # document : on pose la puissance globale du moteur sur celle de la
        # simulation (aucun rendu complet n'est nécessaire pour cette garde).
        # QJR115 — et il ne l'est que s'il dit la MÊME production que la carte
        # de la page : on pose donc AUSSI l'étude du document (sans quoi cette
        # assertion dépendrait de l'état laissé par un test précédent).
        sim = self._simulation()
        _kwc, _inc = G.KWC, G.PUISSANCE_INCONNUE
        _etude = getattr(G, 'ETUDE', None)
        G.KWC, G.PUISSANCE_INCONNUE = sim['zones'][0]['kwc'], False
        G.ETUDE = dict(self._ETUDE_INDUSTRIELLE)
        try:
            bloc = G._bankable_block_html(sim)
        finally:
            G.KWC, G.PUISSANCE_INCONNUE = _kwc, _inc
            G.ETUDE = _etude
        self.assertTrue(bloc)
        for interdit in ('MAD', 'VAN', 'TRI', 'npv', 'irr', '412', '33 800',
                         'prix_achat', 'marge'):
            self.assertNotIn(interdit, bloc)

    def test_pv77_une_simulation_illisible_ne_rend_rien(self):
        from apps.ventes.quote_engine import generate_devis_premium as G

        for entree in (None, {}, [], 'oui', {'pr': {}},
                       {'pr': {'loss_breakdown': {}}}):
            self.assertEqual(G._bankable_block_html(entree), '')

    def test_cj2b_bis_falaise_et_remplissage_rendus_quand_le_contrat_existe(self):
        self._devis_avec_falaise(dimensionnement=self._DIMENSIONNEMENT_SAMPLE)
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('Résiduel sous la marche', html)
        self.assertIn('420', html)
        self.assertIn('Tranche 5', html)
        self.assertIn('Tranche 6', html)
        self.assertIn('Remplissage batterie', html)
        self.assertIn('62 %', html)  # espace insécable posée par la passe typo du moteur

    def test_cj2b_bis_remplissage_100_pct_ou_plus_relibelle_cote_client(self):
        """Décision fondateur 24/08 : un ratio brut ≥ 100 % (le générateur
        interne le montre tel quel, hors scope de ce lot) est re-libellé en
        phrase qualitative côté PDF client — jamais un pourcentage > 100 %
        ni un pourcentage plafonné inventé."""
        dim = {
            'falaise': self._DIMENSIONNEMENT_SAMPLE['falaise'],
            'meilleure_falaise': {
                **self._DIMENSIONNEMENT_SAMPLE['meilleure_falaise'],
                'remplissage': {
                    'moyen': 1.10,
                    'pire_mois': {'mois': 1, 'ratio': 1.10,
                                  'charge_jour_kwh': 8.0, 'surplus_jour_kwh': 9.0},
                },
            },
        }
        self._devis_avec_falaise(dimensionnement=dim)
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('Remplissage batterie', html)
        self.assertIn('La batterie se remplit chaque jour', html)
        self.assertNotIn('110 %', html)
        self.assertNotIn('110\xa0%', html)

    def test_cj2b_bis_part_glitch_rendue_quand_le_bloc_horaire_existe(self):
        self._devis_avec_falaise(etude_horaire=self._ETUDE_HORAIRE_GLITCH_SAMPLE)
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('Part des pointes rattrapée par la batterie', html)
        self.assertIn('67 %', html)  # 120 / 180 = 66,7 % → arrondi 67 (espace insécable, passe typo)


class TestPdfFormats3(TestPdfFormats):
    """Tranche 3/4 des tests de `TestPdfFormats` (voir la note ci-dessus)."""

    def test_cj2b_bis_absent_ne_change_rien(self):
        """Sans ``dimensionnement`` ni glitch : page Étude byte-identique à
        avant ce lot — aucune des trois nouvelles cartes n'apparaît."""
        self._devis_avec_falaise()
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        for texte in ('Résiduel sous la marche', 'Remplissage batterie',
                      'Part des pointes rattrapée par la batterie'):
            self.assertNotIn(texte, html)

    def test_cj2b_bis_dimensionnement_malforme_est_ignore(self):
        """Contrat cassé (types inattendus) : omission propre, jamais une
        exception ni un tiret fabriqué."""
        self._devis_avec_falaise(
            dimensionnement={'falaise': 'invalide', 'meilleure_falaise': None})
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertNotIn('Résiduel sous la marche', html)

    def test_cj2b_bis_onepage_mentionne_le_residuel_quand_present(self):
        self._devis_avec_falaise(dimensionnement=self._DIMENSIONNEMENT_SAMPLE)
        html, doc = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(len(doc.pages), 1)
        self.assertIn('R&#233;siduel vis&#233;', html)
        self.assertIn('420', html)

    def test_cj2b_bis_onepage_sans_contrat_est_celui_d_hier(self):
        self._devis_avec_falaise()
        html, doc = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(len(doc.pages), 1)
        self.assertNotIn('R&#233;siduel vis&#233;', html)

    def test_qjr13_falaise_concordante_reste_imprimee_sur_les_deux_formats(self):
        """Combinaison = configuration vendue (14 panneaux, 5 kWh) ⇒ inchangé."""
        self._devis_avec_falaise(dimensionnement=self._DIMENSIONNEMENT_SAMPLE)
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('Résiduel sous la marche', html)
        self.assertIn('fait atterrir', html)
        html1, doc1 = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(len(doc1.pages), 1)
        self.assertIn('R&#233;siduel vis&#233;', html1)

    def test_qjr13_falaise_dune_autre_batterie_disparait_des_deux_formats(self):
        """Le devis vend 5 kWh, la combinaison en suppose 10 : rien n'est
        publié — ni carte, ni phrase, ni cellule une page. Jamais un chiffre
        de repli, la mention DISPARAÎT."""
        self._devis_avec_falaise(
            dimensionnement=self._dim_divergent(batterie_kwh=10.0))
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        for texte in ('Résiduel sous la marche', 'fait atterrir',
                      'Remplissage batterie'):
            self.assertNotIn(texte, html)
        # La tranche ACTUELLE décrit la facture du client, pas une combinaison
        # du balayage : elle reste vraie et reste imprimée.
        self.assertIn('Tranche 6', html)
        html1, doc1 = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(len(doc1.pages), 1)
        self.assertNotIn('R&#233;siduel vis&#233;', html1)

    def test_qjr13_falaise_dun_autre_champ_pv_disparait_des_deux_formats(self):
        """Même règle sur le compte de panneaux (20 trouvés, 14 vendus)."""
        self._devis_avec_falaise(
            dimensionnement=self._dim_divergent(panneaux=20, kwc=11.0))
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertNotIn('Résiduel sous la marche', html)
        self.assertNotIn('fait atterrir', html)
        html1, doc1 = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(len(doc1.pages), 1)
        self.assertNotIn('R&#233;siduel vis&#233;', html1)

    def test_qjr13_combinaison_sans_configuration_nest_pas_publiee(self):
        """Contexte identifiant absent ⇒ inpublié : on ne peut pas prouver
        qu'il décrit ce devis, donc on omet (zéro chiffre inventé)."""
        dim = self._dim_divergent()
        dim['meilleure_falaise'].pop('panneaux')
        self._devis_avec_falaise(dimensionnement=dim)
        html, doc = self._render({'include_etude': True})
        self.assertEqual(len(doc.pages), 4)
        self.assertNotIn('Résiduel sous la marche', html)

    def test_pompage_summary_on_onepage(self):
        """A pompage quote shows pump CV/débit/HMT in the one-page summary."""
        self.devis.mode_installation = 'agricole'
        self.devis.etude_params = {
            **DEUX_OPTIONS,
            'pompe_cv': '5.5', 'pompe_kw': 4.05, 'type_pompe': 'immergee',
            'alim': 'tri', 'hmt_m': '80', 'debit_m3j': '45', 'champ_kwc': 5.68,
        }
        self.devis.save()
        html, doc = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(len(doc.pages), 1)
        self.assertIn('Puissance pompe', html)
        self.assertIn('HMT', html)

    def test_pompage_curve_figures_water_per_day_one_page(self):
        """Curve-sized pump: the one-page summary states pump CV+kW, débit at
        the HMT, and the m³/day with the hours assumption — exactly 1 page."""
        self.devis.mode_installation = 'agricole'
        self.devis.etude_params = {
            **DEUX_OPTIONS,
            'pompe_cv': '10', 'pompe_kw': 7.5,
            'pompe_nom': 'Pompe immergée OSP 30/8 — 10 CV / 7.5 kW (3", 380V)',
            'type_pompe': 'immergee', 'alim': 'tri',
            'hmt_m': '60', 'debit_souhaite_m3h': '30',
            'debit_hmt_m3h': 30, 'heures_pompage': 7, 'm3_jour': 210,
            'champ_kwc': 10.65,
        }
        self.devis.save()
        html, doc = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(len(doc.pages), 1)
        self.assertIn('10 CV (7,5 kW)', html)  # AGR302 — à la française
        self.assertIn('D&#233;bit &#224; 60 m', html)
        self.assertIn('30 m&#179;/h', html)
        self.assertIn('Eau / jour &#8212; estimation, 7 h/j', html)  # AGC12
        self.assertIn('210 m&#179;', html)

    def test_pompage_without_curve_never_shows_water_per_day(self):
        """No curve → no débit-at-HMT, no m³/day card, no dashes — the card
        is omitted entirely rather than faked."""
        self.devis.mode_installation = 'agricole'
        self.devis.etude_params = {
            **DEUX_OPTIONS,
            'pompe_cv': '5.5', 'pompe_kw': 4.05, 'type_pompe': 'immergee',
            'alim': 'tri', 'hmt_m': '80', 'champ_kwc': 5.68,
            'debit_hmt_m3h': None, 'heures_pompage': None, 'm3_jour': None,
        }
        self.devis.save()
        html, doc = self._render({'pdf_mode': 'onepage'})
        self.assertEqual(len(doc.pages), 1)
        self.assertNotIn('Eau / jour', html)
        self.assertNotIn('m&#179;/jour', html)
        # pas de tiret placeholder dans le bloc résumé
        self.assertNotIn('>&#8212;<', html)

    def test_panel_ht_derivation_at_10_percent(self):
        """1 400 TTC @ 10 % → 1 272,73 HT par ligne (TTC ancre, jamais 1 166,67)."""
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = make_devis(self.company, self.user, self.client_obj, [
            ('Panneau Canadien Solar 710W', '14', '1272.73', '10'),
            ('Onduleur réseau Huawei 10kW', '1', '16666.67', '20'),
        ], reference='DEV-QE-TVA10')
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        panel = next(it for it in data['all_items'] if 'Panneau' in it['designation'])
        self.assertEqual(panel['taux_tva'], 10.0)
        self.assertEqual(panel['prix_unit_ht'], 1272.73)
        self.assertEqual(panel['prix_unit_ttc'], 1400.0)
        ond = next(it for it in data['all_items'] if 'Onduleur' in it['designation'])
        self.assertEqual(ond['taux_tva'], 20.0)
        self.assertEqual(ond['prix_unit_ttc'], 20000.0)

    def test_mixed_rates_buckets_reconcile_to_the_centime(self):
        """TVA 10 % + TVA 20 % éclatées ; HT net + somme des TVA = TTC exact,
        avec et sans remise globale."""
        from apps.ventes.quote_engine.builder import build_quote_data
        for remise, ref in (('0', 'DEV-QE-MIX0'), ('8', 'DEV-QE-MIX8')):
            devis = self._mixed_devis(remise=remise, reference=ref)
            data = build_quote_data(devis, {'pdf_mode': 'onepage'})
            t = data['totaux_all']
            buckets = {b['taux']: b for b in t['tva_par_taux']}
            self.assertEqual(set(buckets), {10.0, 20.0})
            # réconciliation au centime
            self.assertAlmostEqual(
                t['ht_net'], sum(b['ht_net'] for b in t['tva_par_taux']), places=2)
            self.assertAlmostEqual(
                t['ttc_exact'],
                round(t['ht_net'] + sum(b['montant'] for b in t['tva_par_taux']), 2),
                places=2)
            # la remise réduit chaque panier proportionnellement
            if remise == '8':
                self.assertGreater(t['remise'], 0)
            # montants TVA cohérents avec leurs paniers nets
            for b in t['tva_par_taux']:
                self.assertAlmostEqual(
                    b['montant'], round(b['ht_net'] * b['taux'] / 100, 2), places=2)
            # le HTML one-page montre les deux lignes TVA et le TTC canonique
            html, doc = self._render({'pdf_mode': 'onepage'}, devis=devis)
            self.assertEqual(len(doc.pages), 1)
            self.assertIn('TVA (10', html)
            self.assertIn('TVA (20', html)

    def test_mixed_rates_tva_note_describes_reform(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._mixed_devis(reference='DEV-QE-MIXN')
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        self.assertIn('10% panneaux photovolta', data['tva_note'])
        self.assertIn('20% autres', data['tva_note'])


class TestPdfFormats4(TestPdfFormats):
    """Tranche 4/4 des tests de `TestPdfFormats` (voir la note ci-dessus)."""

    def test_legacy_single_rate_quote_renders_unchanged(self):
        """Devis historique (lignes sans taux) : note d'origine, ligne TVA
        unique au taux du devis, totaux identiques à l'ancien calcul."""
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = make_devis(self.company, self.user, self.client_obj,
                           self.FULL_LINES, remise_globale='8',
                           reference='DEV-QE-LEGTVA',
                           etude_params=DEUX_OPTIONS)
        data = build_quote_data(devis)
        self.assertFalse(data['per_line_tva'])
        self.assertIn('appliquée sur l\'ensemble', data['tva_note'])
        t = data['totaux_sans']
        # ancien calcul exact : TVA unique sur le HT net
        self.assertAlmostEqual(t['tva'], round(t['ht_net'] * 0.20, 2), places=2)
        self.assertEqual(len(t['tva_par_taux']), 1)
        html, _ = self._render(devis=devis)
        self.assertIn('TVA (20', html)
        self.assertNotIn('TVA (10', html)

    def test_mixed_rates_onepage_15_lines_still_one_page(self):
        """Le format une page absorbe la colonne TVA même en table dense."""
        lignes = [(f'Divers {i} article générique', '2', '500', '20') for i in range(13)]
        lignes += [('Panneau mono 710W', '14', '1272.73', '10'),
                   ('Onduleur réseau 10kW', '1', '16666.67', '20')]
        devis = make_devis(self.company, self.user, self.client_obj,
                           lignes, reference='DEV-QE-MIX15')
        html, doc = self._render({'pdf_mode': 'onepage'}, devis=devis)
        self.assertEqual(len(doc.pages), 1)

    def test_two_option_quote_one_canonical_total_everywhere(self):
        """INTÉGRITÉ : pour un devis à DEUX options (remise incluse), le total
        de liste = total option AVEC du premium = total du une-page, au
        dirham. Le une-page ne mélange JAMAIS les deux options sur une même
        facture.

        PV86 — le devis DÉCLARE son alternative (``etude_params['scenario']``,
        ce que le générateur persiste toujours). Sans cette déclaration, deux
        onduleurs en lignes non optionnelles ne sont plus un document à deux
        options mais un artefact de données rendu en UNE présentation au total
        du devis (cf. ``test_pv86_verite_unique_devis``).

        LANE CHOIX-AVEC (fondateur, 25/08/2026) — une page qui ne peut montrer
        qu'UNE option montre désormais TOUJOURS l'option AVEC batterie quand
        elle est servable (``deux_options`` implique ``avec_ok``), plus
        « option 1 » (sans) comme avant le 25/08 : le total de liste, le
        total du une-page ET ses lignes doivent rester la MÊME option, sinon
        un client verrait des lignes hybride+batterie totalisées au prix de
        l'option sans.
        """
        from apps.ventes.quote_engine.builder import build_quote_data, display_totals
        devis = make_devis(self.company, self.user, self.client_obj, [
            ('Panneau Canadien Solar 710W', '14', '1272.73', '10'),
            ('Onduleur réseau Huawei 10kW Triphasé', '1', '16666.67', '20'),
            ('Onduleur hybride Deye 10kW Triphasé', '1', '23333.33', '20'),
            ('Batterie Dyness 10 kWh', '1', '25000', '20'),
            ('Installation', '1', '4000', '20'),
        ], remise_globale='5', reference='DEV-QE-2OPT',
            etude_params=DEUX_OPTIONS)

        dt = display_totals(devis)
        full = build_quote_data(devis)
        one = build_quote_data(devis, {'pdf_mode': 'onepage'})
        self.assertEqual(dt['nb_options'], 2)
        self.assertEqual(dt['total'], full['totaux_avec']['ttc'])
        self.assertEqual(dt['total'], one['totaux_all']['ttc'])
        # Le total de liste n'est JAMAIS la somme mensongère des deux options.
        # QJR51 / décision fondateur D2 (29/08/2026) — PRÉMISSE RENVERSÉE, et
        # l'assertion se DURCIT. C'était un ``assertLess`` : ``Devis.total_ttc``
        # valait alors cette somme mensongère, donc strictement supérieure.
        # Depuis QJR51 la propriété lit ``Vue.NET`` et rend l'option EFFECTIVE
        # (D9 → AVEC) : le modèle dit désormais EXACTEMENT ce que dit le
        # document. Dérivation (option AVEC, remise 5 %) : 14×1 272,73 +
        # 23 333,33 + 25 000 + 4 000 = 70 151,55 HT ; −5 % → 66 643,97 net ;
        # TVA 10 % sur les panneaux (1 692,73) + 20 % sur le reste (9 943,33)
        # = 11 636,06 ; TTC = **78 280,03** des deux côtés.
        self.assertEqual(dt['total'], float(devis.total_ttc))

        # une page : OPTION AVEC SEULE — un une-page avec deux onduleurs DOIT
        # échouer ce test (règle de sécurité demandée)
        designations = [it['designation'].lower() for it in one['all_items']]
        self.assertTrue(any('hybride' in d for d in designations))
        self.assertTrue(any('batterie' in d for d in designations))
        self.assertFalse(any('réseau' in d or 'reseau' in d for d in designations),
                         'une facture une-page ne contient JAMAIS deux onduleurs')
        html, doc = self._render({'pdf_mode': 'onepage'}, devis=devis)
        self.assertEqual(len(doc.pages), 1)
        self.assertIn('option avec batterie', html)
        self.assertIn('option sans batterie est disponible', html)

    def test_mono_option_quote_display_total_is_full_bill(self):
        """Devis sans options (liste libre/pompage) : total de liste = total
        complet, pas de badge deux-options — comportement inchangé."""
        from apps.ventes.quote_engine.builder import display_totals
        devis = make_devis(self.company, self.user, self.client_obj, [
            ('Pompe immergée 5.5 CV', '1', '9166.67', '20'),
            ('Installation', '1', '4000', '20'),
        ], reference='DEV-QE-MONO')
        dt = display_totals(devis)
        self.assertEqual(dt['nb_options'], 1)
        self.assertEqual(dt['total'], round((9166.67 + 4000) * 1.2))

    def test_payment_terms_by_mode_on_all_formats(self):
        """Conditions de paiement = mapping UNIQUE par mode : résidentiel et
        agricole 30/60/10, industriel 30/40/20/10 rabattu en 30/40/30 sur
        les trois créneaux imprimés (CIQ212, D-CIQ-13) — cohérent sur tous
        formats."""
        # Résidentiel (défaut) — premium
        html, _ = self._render()
        self.assertIn('Acompte à la commande&#160;: 30&#37;', html)
        self.assertIn('60&#37; à la réception du matériel', html)
        self.assertIn('10&#37; après la mise en marche', html)
        self.assertIn('+ acompte 30&#37;', html)
        # Résidentiel — one-page
        # APDF13 — le une-page imprime les puces CGV (``cgv_imprimees``).
        html1, _ = self._render({'pdf_mode': 'onepage'})
        self.assertIn('Acompte à la commande&#160;: 30&#37;', html1)
        self.assertIn('60&#37; à la réception du matériel', html1)
        self.assertIn('10&#37; après la mise en marche', html1)
        # Industriel — 30/40/(20+10) partout (CIQ212)
        self.devis.mode_installation = 'industriel'
        self.devis.save(update_fields=['mode_installation'])
        html2, _ = self._render()
        self.assertIn('Acompte à la commande&#160;: 30&#37;', html2)
        self.assertIn('40&#37; à la réception du matériel', html2)
        self.assertIn('+ acompte 30&#37;', html2)
        self.assertNotIn('Acompte à la commande&#160;: 50&#37;', html2)
        html3, _ = self._render({'pdf_mode': 'onepage'})
        # AMOT81 — une-page C&I : les puces de ``cgv_imprimees`` au ton C&I
        # (UNE puce échéancier à N jalons, jamais « barème ONEE/SRM »).
        self.assertIn('Échéancier de paiement&#160;: ', html3)
        self.assertNotIn('barème ONEE/SRM', html3)
        # Bloc « Modalités de paiement » (devis final) suit aussi le mode
        html4, _ = self._render({'devis_final': True})
        self.assertIn('Modalit', html4)
        self.assertIn('>30%</div>', html4)   # acompte industriel
        # Agricole — défaut résidentiel 30/60/10 (one-page)
        self.devis.mode_installation = 'agricole'
        self.devis.save(update_fields=['mode_installation'])
        html5, _ = self._render({'pdf_mode': 'onepage'})
        self.assertIn('Acompte à la commande&#160;: 30&#37;', html5)

    def test_panel_performance_warranty_is_30_years(self):
        """Performance panneau : 30 ans, jamais 25 — mais LUE sur la fiche.

        M6 (audit adversarial du 19/08/2026) — ces durées étaient des
        littéraux : « Garanties jusqu'à 30 ans », « 30 ans performance
        (87,4 %) » sortaient sur TOUS les devis, y compris un Longi (30 ans
        mais 88,9 %) et des produits sans aucune garantie saisie. Le document
        les dérive maintenant des FICHES PRODUIT — la fixture en porte donc,
        comme le catalogue réel. Le « 87,4 % » ne s'écrit plus : c'est une
        spec Canadian Solar, elle n'appartient pas au libellé générique.

        L'horizon ROI « sur 25 ans » (graphique) n'est PAS une garantie et
        reste : c'est ce que ce test protège depuis toujours.
        """
        self.devis.mode_installation = ''
        self.devis.save(update_fields=['mode_installation'])
        for ligne in self.devis.lignes.all():
            nom = ligne.designation.lower()
            if 'panneau' in nom:
                ligne.produit.garantie_mois = 144            # 12 ans produit
                ligne.produit.garantie_production_mois = 360  # 30 ans perf.
                ligne.produit.save(update_fields=[
                    'garantie_mois', 'garantie_production_mois'])
            elif 'onduleur' in nom:
                ligne.produit.garantie_mois = 120             # 10 ans
                ligne.produit.save(update_fields=['garantie_mois'])
        html, _ = self._render()
        self.assertIn('Garanties jusqu&#8217;&#224; 30 ans', html)
        self.assertIn('Performance panneau', html)
        self.assertNotIn('25 ans performance', html)
        self.assertNotIn('jusqu&#8217;&#224; 25 ans', html)
        # Le pourcentage d'une marque ne s'imprime plus sous un libellé générique.
        self.assertNotIn('87,4', html)

    def test_ice_rendered_when_present_absent_when_empty(self):
        self.client_obj.ice = '003799642000099'
        self.client_obj.save(update_fields=['ice'])
        html, _ = self._render()
        self.assertIn('003799642000099', html)
        self.assertIn('ICE', html)
        html1, _ = self._render({'pdf_mode': 'onepage'})
        self.assertIn('003799642000099', html1)
        # Vide → la ligne disparaît entièrement (pas de tiret)
        self.client_obj.ice = ''
        self.client_obj.save(update_fields=['ice'])
        html2, _ = self._render()
        self.assertNotIn('ICE&#160;:', html2)
        html3, _ = self._render({'pdf_mode': 'onepage'})
        self.assertNotIn('ICE&#160;:', html3)

    def test_buy_prices_never_in_pdf_html(self):
        """Le prix d'achat (revendeur) n'apparaît dans AUCUN rendu client —
        sweep sur les deux formats avec un prix d'achat très reconnaissable."""
        devis = make_devis(self.company, self.user, self.client_obj, [
            ('VARIATEUR VEICHI SI23 7.5KW 380V', '1', '3333.33'),
            ('Pompe immergée OSP 30/8', '1', '12500'),
            ('Panneau Canadien Solar 710W', '15', '1166.67'),
        ], reference='DEV-QE-SWEEP')
        # prix d'achat distinctifs sur les produits liés
        for ligne in devis.lignes.all():
            ligne.produit.prix_achat = Decimal('9876.54')
            ligne.produit.save(update_fields=['prix_achat'])
        devis.mode_installation = 'agricole'
        devis.etude_params = {'pompe_cv': '10', 'pompe_kw': 7.5, 'hmt_m': '60'}
        devis.save()
        for opts in ({'pdf_mode': 'onepage'}, None):
            html, _ = self._render(opts, devis=devis)
            # 29/09/2026 — les URI `data:…;base64,…` (polices/images embarquées)
            # sont du bruit binaire : la suite « 9876 » y est apparue par pur
            # hasard sur main (run 36504005987) sans qu'aucun prix d'achat ne
            # soit rendu. On ne cherche les marqueurs que dans le HTML LISIBLE.
            lisible = re.sub(r'data:[^"\')\s]*?;base64,[A-Za-z0-9+/=]+',
                             'data:base64-retire', html)
            for marker in ('9876', '9 876', '9\u202f876', '9&#8239;876', 'achat'):
                self.assertNotIn(marker, lisible.lower())

    def test_onepage_15_rich_lines_stays_one_page_with_totals_visible(self):
        """Adaptive density: a 15-line quote with long product descriptions
        must compact (descriptions suppressed > 12 lines) so the table AND
        the totals block fit on exactly one page."""
        from apps.stock.models import Produit
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        lignes = [(f'P{i:02d} produit audit', '2', '1000') for i in range(15)]
        devis = make_devis(self.company, self.user, self.client_obj,
                           lignes, reference='DEV-QE-15L')
        # Toutes les fiches portent une longue description + garantie
        Produit.objects.filter(
            lignes_devis__devis=devis).update(
            description='Ligne 1 de description\nLigne 2\nLigne 3\nLigne 4',
            garantie='Garantie constructeur 10 ans')

        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        cap = {}
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: cap.update(html=html)
        try:
            G.generate_premium_pdf(data, '/tmp/_15l.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        html = cap['html']
        doc = HTML(string=html).render()
        self.assertEqual(len(doc.pages), 1)
        # > 12 lignes → mode compact : pas de lignes de description ni de
        # garanties (le tableau + totaux tiennent alors largement sur la page,
        # vérifié visuellement sur un rendu réel)
        self.assertNotIn('Ligne 1 de description', html)
        self.assertNotIn('Garantie constructeur 10 ans', html)
        # QJR161 — ASSERTION DE POSITION, plus une assertion de CHAÎNE.
        # ``assertEqual(len(doc.pages), 1)`` est une TAUTOLOGIE sur un gabarit
        # à une page (la zone de contenu est en ``overflow:hidden`` : ce qui
        # dépasse est ROGNÉ, jamais reporté), et ``assertIn('Sous-total HT')``
        # prouve la présence de la chaîne dans le HTML, pas sa VISIBILITÉ.
        self._assert_bloc_totaux_visible(doc)

        # Cas confortable : 6 lignes → descriptions présentes
        devis2 = make_devis(self.company, self.user, self.client_obj,
                            [(f'C{i} produit confort', '1', '500') for i in range(6)],
                            reference='DEV-QE-6L')
        Produit.objects.filter(lignes_devis__devis=devis2).update(
            description='Desc visible A\nDesc visible B')
        data2 = build_quote_data(devis2, {'pdf_mode': 'onepage'})
        cap2 = {}
        G._render_pdf_weasyprint = lambda html, out: cap2.update(html=html)
        try:
            G.generate_premium_pdf(data2, '/tmp/_6l.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        self.assertIn('Desc visible A', cap2['html'])
        self.assertEqual(len(HTML(string=cap2['html']).render().pages), 1)

    def test_figures_identical_on_every_page(self):
        """ONE source of truth: the page-1 headline totals equal the page-2
        totals block exactly (no rounding drift), and the étude repeats the
        page-1 production/savings/payback verbatim."""
        from apps.ventes.quote_engine.builder import build_quote_data
        self.devis.mode_installation = 'industriel'
        self.devis.etude_params = {
            **DEUX_OPTIONS,
            # QJR625 — l'étude I/C décrit le kWc des LIGNES (7,7 kWc ici) :
            # calculée pour un autre kWc, ses chiffres ne seraient plus imprimés.
            'kwc': 7.7, 'production_annuelle': 156978, 'conso_annuelle': 120000,
            'taux_autoconso': 71.4, 'taux_couverture': 93.3,
            'economies_annuelles': 274711, 'payback': 2.1, 'prix_kwc': 4557,
            'prod_mensuelle': [13081] * 12, 'conso_mensuelle': [10000] * 12,
        }
        self.devis.save()
        data = build_quote_data(self.devis)
        # totaux canoniques : la valeur page 1 EST la valeur du bloc page 2
        self.assertEqual(data['total_sans'], data['totaux_sans']['ttc'])
        self.assertEqual(data['total_avec'], data['totaux_avec']['ttc'])
        # production/économies de l'étude = celles de la page 1 (canoniques)
        self.assertEqual(data['prod_kwh'], data['etude']['production_annuelle'])
        # CIQ301 — en C&I, la branche « étude saisie » ne s'applique plus :
        # l'économie et le payback d'étude ne sont plus imposés (l'argent C&I
        # viendra de ``synthese_ci.argent``, CIQ307), et les gabarits C&I ne
        # republient AUCUNE des deux valeurs.
        self.assertNotEqual(data['eco_s_ann'], 274711)
        self.assertNotEqual(data['savings_method'].get('model')
                            if data.get('savings_method') else None, 'etude')
        # prix/kWc recalculé depuis le total canonique (jamais l'ancien stocké)
        #
        # QJR410 (a) — LE CHIFFRE DÉCRIT L'OPTION QUE LE DOCUMENT TITRE.
        # Cette attente appariait le prix/kWc au total « sans » alors que ce
        # document porte DEUX options : la valeur mise en avant est celle de
        # l'option AVEC (``display_total``). Le prix par kWc doit donc se
        # dériver de CE total et du kWc de LA MÊME branche, sinon la carte
        # chiffre une offre que le document ne porte pas — précisément le
        # « mélange » que QJR160 puis QJR410 ont supprimé. Vérifié au centime
        # sur ce jeu de lignes : option « avec » = 68 994 HT → 82 792,80 TTC,
        # ÷ 7,7 kWc = 10 752,31 → 10 752 (l'ancienne attente, 51 232,80 ÷ 7,7
        # = 6 653,6 → 6 654, décrivait l'option NON titrée).
        # CIQ302 — un INDUSTRIEL à deux options titre l'offre RÉSEAU seule
        # (la batterie n'est qu'une option) : c'est son total qui est mis en
        # avant en page 1, et le prix par kWc se dérive de CE total.
        self.assertEqual(data['option_servie'], 'sans')
        self.assertEqual(data['display_total'], data['totaux_sans']['ttc'],
                         "le document titre l'offre réseau : c'est son "
                         'total qui est mis en avant en page 1')
        # Les deux options partagent le MÊME champ PV (une seule ligne de
        # panneaux, commune) : le kWc de référence ne prête donc à aucune
        # ambiguïté ici, et le quotient décrit bien une offre entière.
        self.assertEqual(data['puissance_kwc_avec'], data['puissance_kwc'])
        ref_total = data['display_total']
        ref_kwc = data['puissance_kwc_avec']
        self.assertEqual(data['etude']['prix_kwc'],
                         round(ref_total / ref_kwc))
        # rendu : le Total TTC canonique apparaît plusieurs fois — même nombre
        # partout (les pages diffèrent seulement par le type d'espace fine)
        import re
        html, doc = self._render()
        # QJR53/D2 (29/08/2026) — LA DONNÉE EST AU CENTIME, L'EN-TÊTE IMPRIMÉE
        # RESTE AU DIRHAM. ``totaux_sans['ttc']`` était un ENTIER (l'ancien
        # ``round(ttc_exact)`` du builder) et ``str()`` en donnait directement
        # les chiffres à grouper ; c'est désormais un float au centime, dont
        # ``str()`` porte un point décimal — le motif groupait alors « .03 »
        # comme un paquet de milliers et ne trouvait plus RIEN (0 occurrence).
        # Ce test lit le RENDU : il doit donc partir de la valeur telle que le
        # formateur l'imprime — ``generate_devis_premium.fmt`` fait
        # ``int(round(float(v)))`` puis groupe par milliers. On reprend son
        # expression à l'identique, ce qui garantit l'accord.
        digits = str(int(round(data['totaux_sans']['ttc'])))
        pattern = r'[\s   ]?'.join(
            [digits[max(0, len(digits) - 3 * (i + 1)):len(digits) - 3 * i]
             for i in range((len(digits) + 2) // 3 - 1, -1, -1)])
        self.assertGreaterEqual(len(re.findall(pattern, html)), 1)
        # QJR122 — LE BLOC DE TOTAUX IMPRIME LE MÊME NOMBRE, AU CENTIME.
        # Le Total TTC passait par ``fmt`` (arrondi à l'unité) alors que les
        # lignes au-dessus étaient au centime : la chaîne affichée
        # n'additionnait pas. Il s'imprime désormais comme elles — la carte de
        # la page 1 garde, elle, le format DIRHAM (convention ``fmt``, tranches
        # arrondies au millier). Les deux décrivent le MÊME nombre canonique :
        # on vérifie donc la présence des DEUX formes, pas deux fois la même.
        from apps.ventes.quote_engine import generate_devis_premium as G
        self.assertIn(G._fmt2(data['totaux_sans']['ttc']), html)

    def test_tva_note_matches_applied_math(self):
        """Le texte TVA décrit exactement le taux appliqué — l'ancienne
        mention contradictoire 10 %/20 % a disparu de tout le document."""
        html, _ = self._render()
        self.assertIn('TVA 20 % appliquée sur l’ensemble'.replace('’', "'"),
                      html.replace('&#8217;', "'").replace('’', "'"))
        self.assertNotIn('10&#37; sur les modules', html)
        self.assertNotIn('10&#37; modules', html)

    def test_industrial_document_single_option_with_etude(self):
        """Document industriel : option unique sans batterie (jamais d'option
        avec batterie fabriquée), étude incluse d'office → 4 pages, mode
        affiché Industrielle, confirmation unique en signature."""
        from apps.ventes.models import Devis
        devis = make_devis(self.company, self.user, self.client_obj, [
            ('Panneau Canadien Solar 710W', '176', '1166.67'),
            ('Onduleur réseau Huawei 100kW Triphasé', '1', '65000'),
            ('Structures acier', '176', '416.67'),
            ('Installation', '1', '52000'),
        ], reference='DEV-QE-IND')
        Devis.objects.filter(pk=devis.pk).update(
            mode_installation='industriel',
            etude_params={
                'kwc': 124.96, 'production_annuelle': 156978,
                'conso_annuelle': 240000, 'taux_autoconso': 92.1,
                'taux_couverture': 60.2, 'economies_annuelles': 252000,
                'payback': 2.2, 'prix_kwc': 4500,
                'prod_mensuelle': [13081] * 12, 'conso_mensuelle': [20000] * 12,
            })
        devis.refresh_from_db()
        # CIQ340 — le builder ne force plus l'étude C&I (le premium 4 pages
        # l'intègre) : le moteur legacy, interrupteur de secours, ne rend la
        # page d'étude que sur la demande EXPLICITE ``include_etude``.
        html, doc = self._render({'include_etude': True}, devis=devis)
        self.assertEqual(len(doc.pages), 4)  # 1 proposition, 2 équipements, 3 étude, 4 signature
        # option unique : pas de boilerplate « Onduleur hybride Deye »,
        # pas de batterie inventée, cases à deux options absentes
        self.assertNotIn('Onduleur hybride Deye', html)
        self.assertNotIn('Batterie de stockage incluse', html)
        self.assertIn('Confirmation de la commande', html)
        # QX43 — industriel et commercial séparés : le libellé industriel est
        # désormais « Industrielle » (plus « Industrielle / Commerciale »).
        self.assertIn('Industrielle', html)
        self.assertNotIn('Industrielle / Commerciale', html)
        # taux réels présents (consommation fournie)
        self.assertIn('Taux de couverture', html)

    def test_etude_without_consumption_omits_rates_no_dashes(self):
        """Étude sans consommation : les cartes taux sont OMISES (pas de tiret,
        pas d'« autoconsommation 100 % » fabriquée)."""
        self.devis.mode_installation = 'industriel'
        self.devis.etude_params = {
            **DEUX_OPTIONS,
            'kwc': 9.94, 'production_annuelle': 12486,
            'conso_annuelle': None, 'taux_autoconso': 100,
            'taux_couverture': None, 'economies_annuelles': 21851,
            'payback': 3.0, 'prix_kwc': 6543,
            'prod_mensuelle': [1040] * 12, 'conso_mensuelle': None,
        }
        self.devis.save()
        html, doc = self._render()
        self.assertNotIn("Taux d'autoconsommation", html)
        self.assertNotIn('Taux de couverture', html)
        self.assertNotIn('Consommation annuelle', html)

    def test_unknown_options_are_whitelisted_away(self):
        from apps.ventes.quote_engine import clean_pdf_options
        opts = clean_pdf_options({
            'pdf_mode': 'evil', 'show_monthly': 1, 'devis_final': 'yes',
            'payment_mode': 'weird', 'custom_acompte': 'abc', 'junk': True,
        })
        self.assertEqual(opts['pdf_mode'], 'full')
        self.assertTrue(opts['show_monthly'])
        self.assertTrue(opts['devis_final'])
        # QJR624 — l'acompte personnalisé n'est plus une option de rendu.
        self.assertNotIn('payment_mode', opts)
        self.assertNotIn('custom_acompte', opts)
        self.assertNotIn('junk', opts)


class TestQjr32DispatchModeNormalise(TestCase):
    """QJR32 — LE DISPATCH LIT LE MODE NORMALISÉ ; AGR312 — L'AGRICOLE A DE
    NOUVEAU SON DOCUMENT COMPLET.

    QJR32 : les prédicats ``is_*`` lisent le ``pdf_mode`` NORMALISÉ publié par
    ``build_quote_data`` (jamais la demande brute). AGR312 (D-AGR-2) : la
    dégradation « full → une page » d'un devis agricole est RETIRÉE ; le
    registre sert le marché agricole en format complet par le renderer de 3
    pages (``agricole/renderer``), et le une-page reste servi pour
    ``pdf_mode='onepage'`` par le moteur legacy.
    """

    LIGNES_POMPAGE = [
        ('Pompe immergée 5,5 CV', '1', '18000'),
        ('Variateur VEICHI 5,5 kW', '1', '9000'),
        ('Panneau mono 550W', '12', '1100'),
        ('Structures acier', '12', '375'),
    ]
    ETUDE_POMPAGE = {
        'pompe_cv': '5.5', 'pompe_kw': 4.05, 'type_pompe': 'immergee',
        'alim': 'tri', 'hmt_m': '80', 'debit_m3j': '45', 'champ_kwc': 5.68,
    }

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.devis = make_devis(
            self.company, self.user, self.client_obj, self.LIGNES_POMPAGE,
            reference='DEV-QJR32-AGRI', etude_params=dict(self.ETUDE_POMPAGE))
        self.devis.mode_installation = 'agricole'
        self.devis.save(update_fields=['mode_installation'])

    def test_full_n_est_plus_degrade_et_le_registre_sert_l_agricole(self):
        """AGR312 — ``full`` reste ``full`` ; l'entrée ``agricole`` du
        registre sert le format complet et PAS le une-page ; aucune autre
        entrée ne sert un devis agricole."""
        from apps.ventes.quote_engine.builder import (
            build_quote_data, registre_renderers)
        data = build_quote_data(self.devis, {'pdf_mode': 'full'})
        self.assertEqual(data['pdf_mode'], 'full')
        self.assertEqual(
            build_quote_data(self.devis, {'pdf_mode': 'onepage'})['pdf_mode'],
            'onepage')
        marches = [m for m, _mod, _p in registre_renderers()]
        self.assertIn('agricole', marches)
        for marche, _module, sert in registre_renderers():
            with self.subTest(marche=marche):
                self.assertEqual(sert(self.devis, {'pdf_mode': 'full'}),
                                 marche == 'agricole')
                self.assertFalse(sert(self.devis, {'pdf_mode': 'onepage'}))

    @patch('apps.ventes.quote_engine.builder._ensure_pdf_bucket')
    @patch('apps.ventes.utils.pdf._upload_pdf')
    def test_generate_premium_devis_pdf_full_trois_pages_onepage_une(
            self, up, _b):
        """Le chemin unique (``generer-pdf``, Celery, ``/proposal`` —
        règle #4) rend le document agricole complet en 3 pages, et la
        version courte en 1 page."""
        import fitz
        from apps.ventes.quote_engine import generate_premium_devis_pdf

        # AGR319 — +1 page (annexe « Note de calcul », dossier FDA) sur
        # l'option EXPLICITE ``include_note_calcul`` seulement.
        for options, pages_attendues in (
                ({'pdf_mode': 'full'}, 3),
                ({'pdf_mode': 'full', 'include_note_calcul': True}, 4),
                ({'pdf_mode': 'onepage'}, 1)):
            with self.subTest(options=options):
                up.reset_mock()
                generate_premium_devis_pdf(self.devis.id,
                                           pdf_options=options)
                up.assert_called_once()
                pdf_bytes = up.call_args[0][0]
                self.assertEqual(pdf_bytes[:4], b'%PDF')
                doc = fitz.open(stream=pdf_bytes, filetype='pdf')
                try:
                    self.assertEqual(len(doc), pages_attendues)
                finally:
                    doc.close()

    def test_le_legacy_ne_rend_jamais_l_agricole_en_format_a_options(self):
        """Repli NOMMÉ (renderer agricole en refus) : le legacy rend la
        version courte d'une page, même pour une donnée bâtie en ``full``."""
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        data = build_quote_data(self.devis, {'pdf_mode': 'full'})
        cap = {}
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: cap.update(html=html)
        try:
            G.generate_premium_pdf(data, '/tmp/_qjr32_test.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        self.assertEqual(len(HTML(string=cap['html']).render().pages), 1)


class TestQjr307PreuveOctetsOnepageAgricole(TestCase):
    """QJR307 — LA PREUVE D'OCTETS DU ONE-PAGE AGRICOLE, ENFIN ÉCRITE.

    QJR236 a supprimé le renderer agricole premium multi-pages ; son ``Done =``
    exigeait de prouver que le format UNE PAGE agricole reste « byte-identique
    (empreinte SHA-256 avant/après) ». Seul le test de DÉGRADATION existait
    (``TestQjr32DispatchModeNormalise`` ci-dessus) — aucun artefact exécuté ne
    portait l'empreinte elle-même.

    Ce test rend le HTML depuis une fixture GELÉE (mêmes lignes, mêmes dates,
    même option, même jeton de lien) et compare son SHA-256 à une empreinte
    ÉPINGLÉE. Toute source de non-déterminisme est neutralisée DANS la fixture
    (jamais contournée par une comparaison partielle) :

    · ``date_creation``/``date_validite`` posés en dur via un ``.update()``
      (contourne ``auto_now_add``) — sinon la date du jour d'exécution change
      la chaîne « Validité » et l'en-tête à chaque run.
    · Référence, société et client passés explicitement (jamais un défaut
      auto-numéroté qui dérive avec l'ordre des tests).
    · Le ``ShareLink`` du QR/lien de proposition (page 1) est PRÉ-CRÉÉ avec un
      jeton fixe — ``ShareLink.for_devis`` réutilise un lien encore valide, il
      n'en mint un nouveau (``secrets.token_urlsafe``, aléatoire) que faute
      d'un lien existant.

    Hash pris sur le HTML CAPTURÉ juste avant l'appel WeasyPrint (même limite
    déterministe que ``test_le_compte_de_pages_est_celui_que_la_degradation_
    annonce`` ci-dessus) — pas sur les octets PDF finaux, dont l'encodage bas
    niveau (WeasyPrint/cairo) n'est pas garanti stable d'une machine à l'autre.
    """

    LIGNES_POMPAGE_GELEES = [
        ('Pompe immergée 5,5 CV', '1', '18000'),
        ('Variateur VEICHI 5,5 kW', '1', '9000'),
        ('Panneau mono 550W', '12', '1100'),
        ('Structures acier', '12', '375'),
    ]
    ETUDE_POMPAGE_GELEE = {
        'pompe_cv': '5.5', 'pompe_kw': 4.05, 'type_pompe': 'immergee',
        'alim': 'tri', 'hmt_m': '80', 'debit_m3j': '45', 'champ_kwc': 5.68,
    }

    # Dates figées — jamais ``timezone.now()``/``date.today()`` : la même
    # empreinte doit sortir un 1er septembre ou un 1er mars.
    _DATE_CREATION_GELEE = datetime(2026, 1, 15, 9, 0, 0, tzinfo=dt_timezone.utc)
    _DATE_VALIDITE_GELEE = date(2026, 2, 14)
    # Loin dans le futur : reste « encore valide » (> timezone.now()) quel que
    # soit le jour d'exécution du test, sans jamais lire l'horloge.
    _SHARE_LINK_EXPIRES_GELE = datetime(2099, 1, 1, tzinfo=dt_timezone.utc)
    _SHARE_LINK_TOKEN_GELE = 'qjr307-jeton-fixe-preuve-octets-onepage-agricole'

    def setUp(self):
        self.company = make_company(
            slug='qjr307-fixture', nom='TAQINOR Fixture QJR307')
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.devis = make_devis(
            self.company, self.user, self.client_obj,
            self.LIGNES_POMPAGE_GELEES,
            reference='DEV-QJR307-AGRI-FIXTURE',
            etude_params=dict(self.ETUDE_POMPAGE_GELEE))
        self.devis.mode_installation = 'agricole'
        self.devis.save(update_fields=['mode_installation'])

        # Gèle date_creation/date_validite — .update() contourne auto_now_add.
        from apps.ventes.models import Devis, ShareLink
        Devis.objects.filter(pk=self.devis.pk).update(
            date_creation=self._DATE_CREATION_GELEE,
            date_validite=self._DATE_VALIDITE_GELEE)
        self.devis.refresh_from_db()

        # Gèle le ShareLink : ShareLink.for_devis réutilise ce lien encore
        # valide au lieu d'en minter un nouveau (jeton aléatoire) à chaque run.
        ShareLink.objects.create(
            company=self.company, devis=self.devis,
            token=self._SHARE_LINK_TOKEN_GELE,
            expires_at=self._SHARE_LINK_EXPIRES_GELE)

    def _render_html_gele(self):
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        data = build_quote_data(self.devis, {'pdf_mode': 'full'})
        cap = {}
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: cap.update(html=html)
        try:
            G.generate_premium_pdf(data, '/tmp/_qjr307_test.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        return cap['html'], HTML

    def test_empreinte_sha256_du_onepage_agricole_est_epinglee(self):
        """VERT au premier coup — une preuve, pas une correction. Rouge dès
        qu'une seule ligne du rendu agricole change (empreinte recopiée
        depuis le message d'échec d'un run CI, pas vérifiée à la main, avant
        d'être épinglée ci-dessous — cf. commentaire QJR430)."""
        html, HTML = self._render_html_gele()

        # Sanity : c'est bien le format UNE PAGE (dégradation QJR236/QJR32).
        self.assertEqual(len(HTML(string=html).render().pages), 1)

        empreinte = hashlib.sha256(html.encode('utf-8')).hexdigest()

        # AGR302 (2026-10-03) — CHANGEMENT VOULU : la fixture gelée imprime
        # désormais « 5,5 CV (4,05 kW) » (virgule décimale, ex « 5.5 CV
        # (4.05 kW) ») et ses libellés passent par ``_L()`` (texte français
        # inchangé). Ré-épinglée le 2026-10-03 (CAD177) : valeur recopiée du
        # message d'échec de ce test exécuté dans l'image CI
        # (.github/ci-image/Dockerfile, WeasyPrint réel) — jamais à la main.
        # Ré-épinglée le 2026-10-02 (ARRONDI-100, CI de la branche
        # claude/quote-rounding-100dh) : le total du devis gelé (44 700 HT,
        # soit 53 640 TTC à 20 %) est ramené au palier de 100 MAD (53 600 TTC),
        # donc le rendu change — changement VOULU. Valeur recopiée du message
        # d'échec du run CI (jamais calculée à la main).
        # Avant : ré-épinglée le 2026-10-01 (PR #764, lot 5 QJR5, shard 1) : QJR627
        # insère dans ``page_onepage`` l'emplacement du bloc « Note » client
        # (``_note_client_html``) — vide ici (devis sans note), donc seule une
        # ligne d'indentation s'ajoute au HTML : aucun changement visible.
        # Avant : 2026-09-30 (PR #743, run 36656394445, shard 1) :
        # seuls des marqueurs cachés `data-figure` (parité des chiffres, QA #2)
        # ont été ajoutés au HTML — aucun changement visible.
        # Avant : épinglée depuis l'exécution CI du 2026-09-07 (run
        # 34080265934, shard 3) — le HTML gelé du one-page agricole, après
        # la remise par ligne (prix catalogue barré / prix remisé dans la même
        # cellule, note sous la table — PR #627). Précédente : 2026-09-01, run
        # 33566842913. Toute
        # modification du rendu agricole la fait dériver : si le changement
        # est VOULU, coller la nouvelle valeur imprimée par le message d'échec.
        # AGR313 (2026-10-05) — CHANGEMENT VOULU, À RÉ-ÉPINGLER DEPUIS LE RUN
        # CI : les cartes pompage du une-page lisent ``synthese_agricole``
        # (la carte « Débit estimé » des anciens devis ``debit_m3j`` disparaît
        # — D-AGR-13) et un « Bon pour accord » compact est ajouté. Mesuré
        # localement (sqlite, sans WeasyPrint — environnement NON canonique,
        # donc jamais épinglé à la main) : le HTML d'avant ne dépendait pas de
        # la demande full/onepage (AGR312) et AGR313 le change. Ré-épinglée
        # depuis le run CI 37341683181 (2026-10-05, PR #810 vague 2).
        # Vague dev-all-9 (PR #886, 2026-10-08) — CHANGEMENTS VOULUS du
        # lot A : ADEV68 (un BROUILLON n'imprime plus de lien « signer » ni
        # de QR — la fixture est un brouillon), AMOT17 (société identifiée
        # sans contact : la ligne de contact TAQINOR est omise — le profil
        # auto-créé porte le nom « TAQINOR Fixture QJR307 »), ADEV67 (le
        # premium agricole imprime clauses/CGV gelées). Ré-épinglée depuis
        # le message d'échec du run CI de la PR #886 (shard fast tier) —
        # jamais calculée à la main.
        # Lane APDF (2026-10-10) — CHANGEMENTS VOULUS : APDF4 (société
        # identifiée « TAQINOR Fixture QJR307 » sans logo téléversé ⇒ en-tête
        # neutre, plus le logo TAQINOR) et APDF13 (+ suite AGR310) — la ligne
        # de conditions imprime les puces CGV de ``cgv_imprimees`` (« Acompte à
        # la commande », « … après la mise en marche », sans la puce
        # ONEE/SRM en agricole) ; APDF9/APDF10 laissent le français
        # octet-identique. Toujours 1 page (garde ci-dessus, verte dans le
        # même run). Valeur recopiée du message d'échec du gate image de la
        # lane (gate_moteur2) — jamais calculée à la main.
        # R3 (28/10/2026) — CHANGEMENT VOULU : le logo de l'en-tête passe par
        # ``quote_engine.logo`` (boîte « onepage » par capitale, plus de
        # ``height:80px``) ; valeur recopiée du harnais docker de la lane.
        # CI #1146 (29/10/2026, run 40798481626, shard 2) — CHANGEMENT VOULU :
        # l'``alt`` du logo legacy est le nom de marque de la société
        # (``ENT_NOM_MARQUE`` = « TAQINOR FIXTURE QJR307 » ici), comme les
        # renderers de famille (``alt="{brand}"``) et comme les pieds de page —
        # plus la constante « TAQINOR » (SCA29). Valeur recopiée du message
        # d'échec du run CI, jamais calculée à la main.
        # Lot 10 (ACAL1217, c81cde20d) — CHANGEMENT VOULU : la fixture est un
        # brouillon (étude sans le drapeau de la migration 0164), son une-page
        # imprime le téléphone formaté (« +212 6 00 … ») au lieu du brut ;
        # adresse inchangée (aucune ville). Valeur recopiée du run CI du 27/11.
        EMPREINTE_EPINGLEE = (
            'f566239d8681d95c92d8bf3d519fa18e9f11c87415655233d18f6268bbaec911')

        self.assertEqual(
            empreinte, EMPREINTE_EPINGLEE,
            f'Empreinte SHA-256 du one-page agricole gelé = {empreinte!r} '
            f'(épinglée = {EMPREINTE_EPINGLEE!r}). Si ce changement est '
            'VOULU, coller cette nouvelle valeur dans EMPREINTE_EPINGLEE '
            '— sinon le rendu agricole a bougé sans intention.')


class TestQjr53TotauxAuCentime(TestCase):
    """QJR53 — ``builder._canonical_totaux`` a DISPARU au profit du noyau.

    CE QUI ÉTAIT FAUX : le moteur portait une SECONDE implémentation en float
    de la chaîne canonique, qui arrondissait le TTC au DIRHAM ENTIER alors que
    toutes les autres lignes du même bloc de totaux — et toutes les factures
    aval — sont au CENTIME. Le devis du client ne s'additionnait pas, et ses
    trois factures de tranche ne sommaient pas au total imprimé.
    """

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)

    def _devis(self, reference, remise='0'):
        # Des prix qui NE tombent PAS sur un dirham rond : c'est là que
        # l'arrondi au dirham se voyait.
        return make_devis(self.company, self.user, self.client_obj, [
            ('Panneau Canadien Solar 710W', '13', '1166.67'),
            ('Onduleur hybride Deye 8kW', '1', '14333.33'),
            ('Structures acier', '13', '416.67'),
        ], remise_globale=remise, reference=reference)

    def test_le_ttc_imprime_est_au_centime(self):
        from apps.ventes.quote_engine.builder import build_quote_data

        devis = self._devis('DEV-QJR53-CENT', remise='7')
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        for cle in ('totaux_sans', 'totaux_avec', 'totaux_all'):
            with self.subTest(cle=cle):
                totaux = data[cle]
                self.assertAlmostEqual(
                    totaux['ttc'],
                    round(totaux['ht_net'] + totaux['tva'], 2), places=2)
                # Plus jamais un TTC arrondi au dirham à côté d'un HT au
                # centime : les deux clés portent la MÊME valeur exacte.
                self.assertEqual(totaux['ttc'], totaux['ttc_exact'])

    def test_le_bloc_de_totaux_s_additionne_pour_le_client(self):
        """« HT net + TVA = TTC », vérifiable à la calculette sur le document."""
        from apps.ventes.quote_engine.builder import build_quote_data

        devis = self._devis('DEV-QJR53-SOMME', remise='12.5')
        totaux = build_quote_data(devis, {'pdf_mode': 'onepage'})['totaux_all']
        # ARRONDI-100 : la chaîne imprimée porte un étage de plus, négatif
        # comme la remise — HT net = HT brut − remise − arrondi commercial
        # (34 916,75 − 4 364,59 − 52,16 = 30 500,00).
        self.assertAlmostEqual(totaux['arrondi'], 52.16, places=2)
        self.assertAlmostEqual(
            totaux['ht_net'],
            round(totaux['ht_brut'] - totaux['remise'] - totaux['arrondi'], 2),
            places=2)
        self.assertAlmostEqual(
            totaux['tva'],
            round(sum(b['montant'] for b in totaux['tva_par_taux']), 2),
            places=2)
        self.assertAlmostEqual(totaux['ttc'],
                               round(totaux['ht_net'] + totaux['tva'], 2),
                               places=2)

    def test_la_somme_des_tranches_egale_le_total_imprime(self):
        """L'échéancier est bâti sur la MÊME chaîne canonique : ses tranches
        somment désormais au total imprimé, au centime."""
        from decimal import Decimal as D

        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.utils.options import option_totaux

        devis = self._devis('DEV-QJR53-TRANCHE', remise='7')
        devis.echeancier = [{'label': 'Acompte', 'pct_or_montant': 40},
                            {'label': 'Livraison', 'pct_or_montant': 40},
                            {'label': 'Solde', 'pct_or_montant': 20}]
        devis.save(update_fields=['echeancier'])

        total = D(str(option_totaux(devis)['ttc']))
        tranches = [(total * D(str(e['pct_or_montant'])) / D('100')).quantize(
            D('0.01')) for e in devis.echeancier]
        # Le résidu de centime part sur la dernière tranche, comme partout.
        tranches[-1] += total - sum(tranches)
        self.assertEqual(sum(tranches), total)

        imprime = build_quote_data(devis, {'pdf_mode': 'onepage'})['totaux_all']
        self.assertAlmostEqual(float(total), imprime['ttc'], places=2)

    def test_le_prix_barre_reste_arrondi_au_dirham(self):
        """``ttc_avant`` n'est PAS un étage de la chaîne : c'est le prix BARRÉ,
        un artefact d'affichage — il reste au dirham, comme le formateur."""
        from apps.ventes.quote_engine.builder import build_quote_data

        devis = self._devis('DEV-QJR53-BARRE', remise='10')
        totaux = build_quote_data(devis, {'pdf_mode': 'onepage'})['totaux_all']
        self.assertEqual(totaux['ttc_avant'], round(totaux['ttc_avant']))
        self.assertGreater(totaux['ttc_avant'], totaux['ttc'])

    def test_la_forme_des_paniers_tva_ne_bouge_pas(self):
        """Les renderers et le bloc multi-villa lisent ``{taux, montant,
        ht_net}`` et testent ``isinstance(..., (int, float))`` : un Decimal y
        désactiverait silencieusement la mise à l'échelle."""
        from apps.ventes.quote_engine.builder import build_quote_data

        devis = make_devis(self.company, self.user, self.client_obj, [
            ('Panneau Canadien Solar 710W', '14', '1272.73', '10'),
            ('Onduleur réseau Huawei 10kW', '1', '16666.67', '20'),
        ], remise_globale='8', reference='DEV-QJR53-FORME')
        totaux = build_quote_data(devis, {'pdf_mode': 'onepage'})['totaux_all']
        for cle in ('ht_brut', 'remise', 'ht_net', 'tva', 'ttc', 'ttc_exact',
                    'ttc_avant'):
            with self.subTest(cle=cle):
                self.assertIsInstance(totaux[cle], (int, float))
                self.assertNotIsInstance(totaux[cle], bool)
        for panier in totaux['tva_par_taux']:
            self.assertEqual(set(panier), {'taux', 'montant', 'ht_net'})
            for valeur in panier.values():
                self.assertIsInstance(valeur, float)

    def _pages(self, devis, mode):
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        data = build_quote_data(devis, {'pdf_mode': mode})
        cap = {}
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: cap.update(html=html)
        try:
            G.generate_premium_pdf(data, '/tmp/_qjr53_test.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        return len(HTML(string=cap['html']).render().pages)

    @tag('pdf')
    def test_le_compte_de_pages_ne_bouge_pas(self):
        """RÈGLE #4 — le rendu est en DEUX passes élastiques (mesure de mou
        PyMuPDF puis re-rendu) : un chiffre plus large peut déplacer un saut de
        page. Le passage au centime est donc éprouvé LÀ où il change quelque
        chose : un devis REMISÉ (dont le TTC tombe entre deux dirhams) doit
        occuper exactement le même nombre de pages qu'un devis sans remise, et
        le une-page ne déborde jamais."""
        sans_remise = self._devis('DEV-QJR53-P0', remise='0')
        remise = self._devis('DEV-QJR53-P7', remise='7')
        self.assertEqual(self._pages(remise, 'onepage'), 1)
        self.assertEqual(self._pages(sans_remise, 'onepage'), 1)
        self.assertEqual(self._pages(remise, 'full'),
                         self._pages(sans_remise, 'full'))


# ── QJR145 — lot de finition des PDF premium et industriel ───────────────────
class QJR145FinitionsTests(SimpleTestCase):
    """Sept constats vérifiés, sans conséquence monétaire, un seul commit.

    (a) ``kwc_fr`` n'avait AUCUN site d'appel : les cinq impressions de
        puissance sortaient le point décimal anglais, et la case de
        confirmation de commande n'avait pas la garde ``PUISSANCE_INCONNUE``
        (« Système photovoltaïque 0.0 kWc ») ;
    (b) ``{fmt(montant)} MAD`` alors que ``fmt`` suffixe déjà « MAD » →
        « 16 000 MAD MAD » sur les trois cases de paiement ;
    (c) les trois pourcentages de l'échéancier, arrondis indépendamment,
        sommaient à 99 ou 101 % ;
    (d) sur « Les deux (Sans + Avec) », les garanties partaient de
        ``SANS_ITEMS`` seul : jamais de badge « Batterie » ;
    (e) ``load_equip`` — code mort qui fabriquait des lignes à prix 0 ;
    (f) ``theme._esc`` n'échappait pas les guillemets (``alt="{brand}"``) ;
    (g) ``com_prod`` / ``ind_prix_kwc`` — calculés, lus par aucun gabarit.
    """

    def _data(self, **surcharges):
        # QJR162 — charge utile CANONIQUE (forme ``build_quote_data``) : le
        # moteur LÈVE désormais quand les totaux canoniques manquent, il ne
        # fabrique plus de chaîne de totaux à taux unique.
        from apps.ventes.tests import _moteur_fixtures as F
        d = F.donnees_legacy(pdf_mode='full')
        for it in d['sans_items'] + d['avec_items']:
            des = it['designation']
            if 'Panneaux' in des:
                it['garantie_mois'] = 144
                it['garantie_production_mois'] = 360
            elif 'Onduleur' in des or 'Batterie' in des:
                it['garantie_mois'] = 120
        d.update(surcharges)
        return d

    def _html(self, **surcharges):
        from apps.ventes.quote_engine import generate_devis_premium as G
        return G.render_html_for(self._data(**surcharges))

    # (a) ------------------------------------------------------------------
    def test_a_la_puissance_s_imprime_a_la_francaise(self):
        from apps.ventes.quote_engine import generate_devis_premium as G
        data = self._data()
        html = G.render_html_for(data)
        attendu = G.kwc_fr(data['puissance_kwc'])
        self.assertIn(',', attendu, 'fixture sans décimale : test sans objet')
        self.assertIn(f'{attendu}&nbsp;kWc', html)
        # …et plus jamais le point décimal anglais sur une puissance.
        self.assertNotIn(f"{data['puissance_kwc']}&nbsp;kWc", html)

    def test_a_kwc_fr_supprime_les_decimales_inutiles(self):
        from apps.ventes.quote_engine import generate_devis_premium as G
        self.assertEqual(G.kwc_fr(10.65), '10,65')
        self.assertEqual(G.kwc_fr(10), '10')
        self.assertEqual(G.kwc_fr(10.5), '10,5')
        self.assertEqual(G.kwc_fr('x'), 'x')

    def test_a_la_confirmation_de_commande_omet_une_puissance_inconnue(self):
        html = self._html(scenario='Sans batterie', devis_final=True,
                          puissance_inconnue=True)
        self.assertIn('Syst&#232;me photovolta&#239;que &#8212;', html)
        self.assertNotIn('0.0&#160;kWc', html)
        self.assertNotIn('0&#160;kWc', html)

    # (b) et (c) -----------------------------------------------------------
    def test_b_le_suffixe_mad_n_est_pas_double(self):
        html = self._html(scenario='Sans batterie', devis_final=True)
        self.assertNotIn('MAD MAD', html)
        self.assertNotIn('MAD&#160;MAD', html)

    def test_c_les_trois_pourcentages_somment_a_cent(self):
        import re as _re
        html = self._html(scenario='Sans batterie', devis_final=True)
        pcts = [int(p) for p in
                _re.findall(r'line-height:1\.0;">(\d+)%</div>', html)]
        self.assertEqual(len(pcts), 3, pcts)
        self.assertEqual(sum(pcts), 100, pcts)

    # (d) ------------------------------------------------------------------
    def test_d_le_badge_batterie_apparait_sur_un_document_a_deux_options(self):
        import re as _re
        html = self._html()
        badges = _re.findall(r'margin-top:2px;">([^<]+)</div>', html)
        self.assertIn('Batterie', badges)
        self.assertIn('Onduleur', badges)

    def test_d_un_document_sans_batterie_n_invente_pas_le_badge(self):
        import re as _re
        html = self._html(scenario='Sans batterie')
        badges = _re.findall(r'margin-top:2px;">([^<]+)</div>', html)
        self.assertNotIn('Batterie', badges)

    # (e) ------------------------------------------------------------------
    def test_e_load_equip_a_disparu(self):
        from apps.ventes.quote_engine import generate_devis_premium as G
        self.assertFalse(hasattr(G, 'load_equip'))

    # (f) ------------------------------------------------------------------
    def test_f_esc_echappe_les_guillemets(self):
        from apps.ventes.quote_engine.residential import theme
        self.assertEqual(theme._esc('Soleil "Atlas" SARL'),
                         'Soleil &quot;Atlas&quot; SARL')
        self.assertEqual(theme._esc('A & B <x>'), 'A &amp; B &lt;x&gt;')
        self.assertEqual(theme._esc(None), '')

    def test_f_un_nom_sans_guillemet_est_rendu_a_l_identique(self):
        from apps.ventes.quote_engine.residential import theme
        self.assertEqual(theme._esc('Taqinor SARL'), 'Taqinor SARL')

    # (g) ------------------------------------------------------------------
    def test_g_les_cles_mortes_ont_disparu(self):
        from apps.ventes.quote_engine.commercial import (
            renderer as c_renderer, sample_data as c_sample)
        from apps.ventes.quote_engine.industriel import (
            renderer as i_renderer, sample_data as i_sample)
        self.assertNotIn('com_prod', c_renderer._augment(c_sample.build()))
        self.assertNotIn('ind_prix_kwc', i_renderer._augment(i_sample.build()))


# ── QJR163 — lot de finition page étude / annexe / une-page ──────────────────
class QJR163FinitionsTests(SimpleTestCase):
    """(a) la nomenclature de l'annexe technique était tronquée à 22 lignes
    SANS mention ni marqueur ; (b) ``tranche_apres`` était interpolée sans
    échappement dans le une-page alors que la page étude l'échappe ;
    (c) le message de console du chemin ``__main__`` annonçait « Pages: 3 » en
    dur alors que ``PAGES_TOTAL`` est déjà calculé ; (d) ``render_html_for`` et
    ``apply_quote_data`` sont deux fonctions publiques SANS verrou."""

    @staticmethod
    def _design(n_composants):
        return {
            'chaines': [{'pan': 1, 'mppt': 1, 'nb_modules': 7,
                         'vmp_froid_v': 268.0, 'voc_froid_v': 327.2,
                         'vmp_chaud_v': 212.8, 'conforme': True}],
            'conformite': {'conforme': True, 'bloquants': [], 'alertes': []},
            'bom': [{'designation': 'Composant %02d' % i, 'quantite': i + 1,
                     'spec': 'spec %02d' % i} for i in range(n_composants)],
        }

    @staticmethod
    def _annexe(design):
        from apps.ventes.quote_engine import generate_devis_premium as G
        from apps.ventes.tests import _moteur_fixtures as F
        data = F.donnees_legacy(pdf_mode='full', electrical_design=design,
                                include_annexe_technique=True)
        G.apply_quote_data(data)
        return G.page_annexe_technique()

    # (a) ------------------------------------------------------------------
    def test_a_une_nomenclature_courte_est_rendue_entiere(self):
        from apps.ventes.quote_engine import generate_devis_premium as G
        html = self._annexe(self._design(5))
        self.assertIn('Composant 04', html)
        self.assertNotIn('autres composants', html)
        self.assertEqual(G.BOM_MAX_LIGNES, 22)

    def test_a_une_nomenclature_longue_declare_sa_troncature(self):
        from apps.ventes.quote_engine import generate_devis_premium as G
        html = self._annexe(self._design(G.BOM_MAX_LIGNES + 8))
        self.assertIn('Composant 00', html)
        self.assertIn('Composant %02d' % (G.BOM_MAX_LIGNES - 1), html)
        # …et le lecteur SAIT que la liste n'est pas complète.
        self.assertIn('et 8 autres composants', html)
        self.assertNotIn('Composant %02d' % (G.BOM_MAX_LIGNES + 7), html)

    def test_a_un_seul_composant_de_trop_est_dit_au_singulier(self):
        from apps.ventes.quote_engine import generate_devis_premium as G
        html = self._annexe(self._design(G.BOM_MAX_LIGNES + 1))
        self.assertIn('et 1 autre composant ', html)

    # (b) ------------------------------------------------------------------
    def test_b_la_tranche_est_echappee_sur_le_une_page(self):
        from apps.ventes.quote_engine import generate_devis_premium as G
        from apps.ventes.tests import _moteur_fixtures as F

        piege = 'Tranche <script>alert("x")</script> & Cie'
        data = F.donnees_legacy(pdf_mode='onepage')
        dim = {
            'falaise': {
                'cible_kwh_mois': 500.0,
                'tranche_actuelle': {'rang': 6, 'libelle': 'Tranche 6'},
            },
            # La garde QJR13 refuse un optimum qui ne décrit pas le devis : on
            # aligne la combinaison sur la composition RENDUE pour exercer le
            # chemin d'échappement.
            'meilleure_falaise': {
                'panneaux': int(data['nb_panneaux']), 'kwc': 0,
                'batterie_kwh': 0.0, 'residuel_kwh_mois': 420.0,
                'tranche_apres': {'rang': 5, 'libelle': piege},
            },
        }
        data['etude'] = dict(data.get('etude') or {}, dimensionnement=dim)
        data['batterie_kwh_total'] = 0.0
        data['onepage_branche'] = 'sans'
        html = G.render_html_for(data)
        self.assertNotIn('<script>alert', html)
        self.assertIn('&lt;script&gt;', html)

    # (c) ------------------------------------------------------------------
    def test_c_le_message_console_lit_le_vrai_nombre_de_pages(self):
        # QJR629 — le script de démo ``generate()`` (et son message console
        # « Pages: … ») est SUPPRIMÉ : plus aucun nombre de pages codé en dur
        # ne peut y renaître.
        from apps.ventes.quote_engine import generate_devis_premium as G
        self.assertFalse(hasattr(G, 'generate'))

    # (d) ------------------------------------------------------------------
    def test_d_l_absence_de_verrou_est_documentee(self):
        from apps.ventes.quote_engine import generate_devis_premium as G
        for fonction in (G.render_html_for, G.apply_quote_data):
            doc = fonction.__doc__ or ''
            with self.subTest(fonction=fonction.__name__):
                self.assertIn('_RENDER_LOCK', doc)
                self.assertIn('concurrent', doc.lower())


#: CAL182 — une conception RÉELLE, minimale : contour en ``[lat, lng]``, un pan
#: en ``[lng, lat]`` (convention GeoJSON du lecteur de cartes) et deux modules
#: posés en mètres ENU. Même document que ``test_cal171_planche`` : la planche
#: du PDF est la planche du module, pas une seconde géométrie de test.
LAYOUT_CAL182 = {
    'version': 2,
    'outline': [[33.5, -7.6], [33.5, -7.5999], [33.5001, -7.5999],
                [33.5001, -7.6]],
    'panelWatt': 720,
    'zones': [{
        'id': 'z1',
        'label': 'Pan Sud',
        'vertices': [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001],
                     [-7.6, 33.5001]],
        'geometry': {
            'azimuthDeg': 180.0, 'tiltDeg': 15.0, 'count': 2,
            'origin': [-7.6, 33.5],
            'panels': [{'cx': 1.0, 'cy': 1.0}, {'cx': 3.5, 'cy': 1.0}],
        },
    }],
}


@tag('pdf')  # rendu WeasyPrint complet — palier release-verify
class TestPageCalepinage(TestCase):
    """CAL182 — la page « Calepinage » du moteur vendorisé (règle #4).

    Ce qui est prouvé ici :

    * la page vaut EXACTEMENT une page de plus, quel que soit l'état de
      ``include_etude`` et ``include_annexe_technique`` ;
    * l'AUTO n'ajoute rien à un devis SANS calepinage (les comptes existants
      ne bougent pas) et l'opt-out explicite la retire ;
    * elle dégrade gracieusement quand la conception n'est pas dessinable —
      jamais une feuille blanche ;
    * ``'onepage'`` reste à UNE page ;
    * la planche ne voyage PAS dans la charge utile publique (leçon
      CALEPDF/A8 : coût + anticopie) ;
    * elle ne porte AUCUN montant, et le PDF reste déterministe.
    """

    FULL_LINES = TestPdfFormats.FULL_LINES

    _ELECTRICAL_DESIGN = {
        'parametres': {'phases': 3, 'regime': 'TT'},
        'chaines': [{'modules': 7}, {'modules': 7}],
        'bom': [{'designation': 'Parafoudre DC', 'quantite': 1,
                 'spec': '1000 V'}],
    }

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.devis = make_devis(
            self.company, self.user, self.client_obj, self.FULL_LINES,
            etude_params=DEUX_OPTIONS)

    # ── fabriques ────────────────────────────────────────────────────────
    def _creer_calepinage(self, roof_layout=LAYOUT_CAL182):
        from apps.calepinage.models import Calepinage
        return Calepinage.objects.create(
            company=self.company, client=self.client_obj, devis=self.devis,
            titre='Villa Anfa', roof_layout=roof_layout,
            layout_hash='ab12cd34' * 8, version_moteur='2.1.0')

    def _options(self, **kwargs):
        """Les options du CHEMIN DE RENDU.

        ``_embed_calepinage_planche`` est le drapeau SERVEUR posé par
        ``generate_premium_devis_pdf`` — ``clean_pdf_options`` ne le
        whiteliste pas (un corps client ne peut pas l'allumer). Les essais le
        posent donc eux-mêmes, exactement comme le fait le chemin de rendu.
        """
        opts = {'_embed_calepinage_planche': True}
        opts.update(kwargs)
        return opts

    def _render(self, pdf_options=None):
        from weasyprint import HTML
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        data = build_quote_data(self.devis, pdf_options)
        cap = {}
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: cap.update(html=html)
        try:
            G.generate_premium_pdf(data, '/tmp/_cal182_test.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        return cap['html'], HTML(string=cap['html']).render()

    # ── comptes de pages ─────────────────────────────────────────────────
    def test_sans_calepinage_l_auto_n_ajoute_rien(self):
        """Le défaut AUTO laisse les comptes existants EXACTEMENT où ils sont
        tant qu'aucun calepinage n'a été dessiné."""
        from apps.ventes.quote_engine.builder import DEFAULT_PDF_OPTIONS

        self.assertIsNone(DEFAULT_PDF_OPTIONS['include_calepinage'])
        html, doc = self._render(self._options())
        self.assertEqual(len(doc.pages), 3)
        self.assertNotIn('>Calepinage</div>', html)

    def test_avec_calepinage_l_auto_ajoute_exactement_une_page(self):
        """ACAL103 (C-ACAL-117, QJR666) — sur ce devis RÉSIDENTIEL, l'AUTO
        n'ajoute PLUS la planche (comportement voulu par la tâche) : seule la
        demande EXPLICITE ajoute sa page, et exactement une."""
        self._creer_calepinage()
        html, doc = self._render(self._options())                     # AUTO
        self.assertEqual(len(doc.pages), 3)
        self.assertNotIn('>Calepinage</div>', html)
        html, doc = self._render(self._options(include_calepinage=True))
        self.assertEqual(len(doc.pages), 4)
        self.assertIn('>Calepinage</div>', html)

    def test_opt_out_explicite_retire_la_page(self):
        self._creer_calepinage()
        html, doc = self._render(self._options(include_calepinage=False))
        self.assertEqual(len(doc.pages), 3)
        self.assertNotIn('>Calepinage</div>', html)

    def test_exactement_une_page_d_ecart_sur_toute_la_matrice(self):
        """Le MÊME devis rendu avec et sans la page diffère d'EXACTEMENT une
        page, quel que soit l'état de l'étude et de l'annexe."""
        self._creer_calepinage()
        self.devis.electrical_design = self._ELECTRICAL_DESIGN
        self.devis.save(update_fields=['electrical_design'])
        for etude in (False, True):
            for annexe in (False, True):
                with self.subTest(etude=etude, annexe=annexe):
                    base = {'include_etude': etude,
                            'include_annexe_technique': annexe}
                    _, sans = self._render(
                        self._options(include_calepinage=False, **base))
                    _, avec = self._render(
                        self._options(include_calepinage=True, **base))
                    self.assertEqual(len(avec.pages), len(sans.pages) + 1)

    def test_onepage_reste_a_une_page(self):
        self._creer_calepinage()
        html, doc = self._render(
            self._options(pdf_mode='onepage', include_calepinage=True))
        self.assertEqual(len(doc.pages), 1)
        self.assertNotIn('>Calepinage</div>', html)

    def test_degrade_sans_conception_dessinable(self):
        """Une conception vide REFUSE de se dessiner : la page est omise, pas
        rendue blanche (même dégradation que l'étude et l'annexe)."""
        self._creer_calepinage(roof_layout={})
        html, doc = self._render(self._options(include_calepinage=True))
        self.assertEqual(len(doc.pages), 3)
        self.assertNotIn('>Calepinage</div>', html)

    # ── la planche est un artefact de RENDU ──────────────────────────────
    def test_la_planche_ne_voyage_pas_dans_la_charge_utile_publique(self):
        """Sans le drapeau serveur, AUCUNE clé de planche n'est produite —
        ni le coût du dessin, ni la géométrie cotée (anticopie)."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self._creer_calepinage()
        data = build_quote_data(self.devis, {})
        for clef in ('include_calepinage', 'calepinage_svg',
                     'calepinage_empreinte'):
            self.assertNotIn(clef, data)

    def test_le_drapeau_serveur_n_est_pas_whitelist(self):
        from apps.ventes.quote_engine.builder import clean_pdf_options
        self.assertNotIn('_embed_calepinage_planche',
                         clean_pdf_options({'_embed_calepinage_planche': True}))

    # ── QJR522 — une planche PÉRIMÉE n'est plus imprimée ────────────────
    def _poser_layout_devis(self, panneaux):
        self.devis.roof_layout = {'result': {'panels': panneaux}}
        self.devis.save(update_fields=['roof_layout'])

    def test_qjr522_planche_perimee_apres_correction_omise(self):
        """Calepinage à 14 panneaux (les lignes aussi), puis la ligne
        panneau passe à 16 (correction) : la planche n'est plus rendue ni
        comptée, et l'équipe en est avertie."""
        from apps.ventes.quote_engine.builder import build_quote_data

        # ACAL103 — résidentiel : la planche n'existe que DEMANDÉE.
        explicite = self._options(include_calepinage=True)
        self._creer_calepinage()
        self._poser_layout_devis(14)
        html, avant = self._render(explicite)
        self.assertIn('>Calepinage</div>', html)

        self.devis.lignes.filter(designation='Panneau mono 550W').update(
            quantite='16')
        data = build_quote_data(self.devis, explicite)
        self.assertTrue(data['layout_stale'])
        self.assertNotIn('calepinage_svg', data)
        self.assertNotIn('include_calepinage', data)
        self.assertIn(
            'planche de calepinage antérieure à la dernière correction',
            data.get('avertissements_internes') or [])
        html, apres = self._render(explicite)
        self.assertNotIn('>Calepinage</div>', html)
        self.assertNotIn('calepinage_svg', html)
        # Ni rendue ni comptée : exactement une page de moins.
        self.assertEqual(len(apres.pages), len(avant.pages) - 1)

    def test_qjr522_planche_a_jour_octet_identique(self):
        """Layout qui concorde avec les lignes : la planche reste, au
        caractère près identique à celle d'un devis sans layout stocké."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self._creer_calepinage()
        sans_layout = build_quote_data(self.devis, self._options())
        self._poser_layout_devis(14)
        avec_layout = build_quote_data(self.devis, self._options())
        self.assertFalse(avec_layout['layout_stale'])
        self.assertTrue(avec_layout['calepinage_svg'])
        self.assertEqual(avec_layout['calepinage_svg'],
                         sans_layout['calepinage_svg'])
        self.assertNotIn(
            'planche de calepinage antérieure à la dernière correction',
            avec_layout.get('avertissements_internes') or [])

    # ── CAL183 — la whitelist d'options ──────────────────────────────────
    def test_cal183_l_option_est_whitelistee_en_tri_etat(self):
        """La whitelist est la SEULE porte autorisée côté client : sans elle
        l'option reste hors de portée de `generer-pdf` et de `/proposal`."""
        from apps.ventes.quote_engine.builder import clean_pdf_options

        self.assertIsNone(clean_pdf_options({})['include_calepinage'])
        self.assertIsNone(
            clean_pdf_options({'include_calepinage': None})
            ['include_calepinage'])
        self.assertIs(
            clean_pdf_options({'include_calepinage': True})
            ['include_calepinage'], True)
        self.assertIs(
            clean_pdf_options({'include_calepinage': False})
            ['include_calepinage'], False)

    def test_cal183_une_cle_inconnue_reste_rejetee(self):
        from apps.ventes.quote_engine.builder import (
            DEFAULT_PDF_OPTIONS, clean_pdf_options)

        opts = clean_pdf_options({'include_calepinage': True,
                                  'include_calepinaje': True,
                                  'montrer_prix_achat': True})
        self.assertNotIn('include_calepinaje', opts)
        self.assertNotIn('montrer_prix_achat', opts)
        self.assertEqual(set(opts), set(DEFAULT_PDF_OPTIONS))

    def test_cal183_la_valeur_explicite_prime_sur_l_auto(self):
        """La valeur explicite prime : `True` ajoute la page, `False` la
        retire, sur un devis qui PORTE un calepinage. ACAL103 (QJR666) — en
        résidentiel l'AUTO vaut désormais le `False` (aucune page)."""
        self._creer_calepinage()
        _, auto = self._render(self._options())                       # AUTO
        _, avec = self._render(self._options(include_calepinage=True))
        _, sans = self._render(self._options(include_calepinage=False))
        self.assertEqual(len(avec.pages), len(sans.pages) + 1)
        self.assertEqual(len(auto.pages), len(sans.pages))

    # ── contenu de la page ───────────────────────────────────────────────
    def _page_calepinage(self, html):
        debut = html.index('>Calepinage</div>')
        fin = html.index('Calepinage — Réf.', debut)
        return html[debut:fin]

    def test_la_page_ne_porte_aucune_mention_interne(self):
        """P94-04 — ni empreinte, ni version du moteur, ni échelle d'un
        tirage A3 sur la page A4 remise au client ; la barre reste."""
        self._creer_calepinage()
        html, _doc = self._render(self._options(include_calepinage=True))
        page = self._page_calepinage(html)
        for interdit in ('ab12cd34ab12', 'moteur 2.1.0', 'tirage A3',
                         'Échelle du tracé'):
            self.assertNotIn(interdit, page)
        self.assertIn('barre d&#x27;échelle', page)

    def test_la_page_ne_porte_aucun_montant(self):
        self._creer_calepinage()
        html, _doc = self._render(self._options(include_calepinage=True))
        page = self._page_calepinage(html)
        # Les images embarquées (``data:image/png;base64,…``) sont de l'octet
        # aléatoire : « MAD » y apparaît par hasard (alphabet base64). On
        # cherche les mots monétaires dans le TEXTE de la page, pas dans le PNG.
        page = re.sub(r'data:[^;"\']+;base64,[A-Za-z0-9+/=]+', 'data:…', page)
        for interdit in ('prix_achat', 'marge', 'MAD', 'Total TTC',
                         'Sous-total', 'Remise'):
            self.assertNotIn(interdit, page)

    def test_le_svg_est_embarque_sans_prologue_xml(self):
        """Un ``<?xml …?>`` au milieu d'un document HTML est une erreur de
        syntaxe, et ``width="420mm"`` déborderait la page A4."""
        from apps.ventes.quote_engine.artefacts_rendu import (
            CALEPINAGE_HAUTEUR_PX, CALEPINAGE_LARGEUR_PX)

        self._creer_calepinage()
        html, _doc = self._render(self._options(include_calepinage=True))
        page = self._page_calepinage(html)
        self.assertNotIn('<?xml', page)
        self.assertNotIn('420mm', page)
        self.assertIn('width="%d"' % CALEPINAGE_LARGEUR_PX, page)
        self.assertIn('height="%d"' % CALEPINAGE_HAUTEUR_PX, page)
        # Le viewBox de la planche n'est PAS touché : même dessin, à
        # l'échelle près.
        self.assertIn('viewBox="0 0 420 297"', page)

    def test_le_document_est_deterministe(self):
        """Deux rendus de la même conception produisent le même document :
        l'empreinte est composée SANS date de rendu."""
        from apps.ventes.quote_engine.builder import build_quote_data

        self._creer_calepinage()
        un = build_quote_data(self.devis, self._options())
        deux = build_quote_data(self.devis, self._options())
        self.assertEqual(un['calepinage_svg'], deux['calepinage_svg'])
        self.assertNotIn('calepinage_empreinte', un)

    def test_les_totaux_sont_inchanges(self):
        from apps.ventes.quote_engine.builder import build_quote_data

        self._creer_calepinage()
        sans = build_quote_data(self.devis,
                                self._options(include_calepinage=False))
        avec = build_quote_data(self.devis,
                                self._options(include_calepinage=True))
        for clef in ('totaux_sans', 'totaux_avec', 'totaux_all',
                     'display_total', 'total_sans', 'total_avec'):
            self.assertEqual(sans.get(clef), avec.get(clef), clef)


# ── NTI18N5 — langue de sortie du document (fr/en/ar) ────────────────────────


class NTI18N5CatalogueLibellesTests(SimpleTestCase):
    """Le CATALOGUE seul (aucun rendu) : trois langues par clé, repli toujours
    français, clé inconnue bruyante, et libellés français identiques aux
    littéraux que le gabarit écrivait avant cette tâche."""

    def test_chaque_cle_porte_les_trois_langues(self):
        from apps.ventes.quote_engine import i18n_labels as L
        for cle, traductions in L.LIBELLES.items():
            for langue in L.LANGUES:
                with self.subTest(cle=cle, langue=langue):
                    self.assertTrue(
                        (traductions.get(langue) or '').strip(),
                        f'{cle}/{langue} vide : un document {langue} '
                        f'imprimerait un blanc ou du français par accident')

    def test_une_langue_inconnue_rend_le_document_francais(self):
        from apps.ventes.quote_engine import i18n_labels as L
        for langue in (None, '', 'de', 'ar-MA', 42):
            with self.subTest(langue=langue):
                self.assertEqual(L.normaliser(langue), 'fr')
                self.assertEqual(L.libelles(langue), L.libelles('fr'))
                self.assertFalse(L.est_rtl(langue))

    def test_une_cle_inconnue_leve_plutot_que_d_imprimer_son_nom(self):
        from apps.ventes.quote_engine import i18n_labels as L
        with self.assertRaises(KeyError):
            L.libelle('cette_cle_n_existe_pas', 'fr')

    def test_les_libelles_francais_sont_les_litteraux_historiques(self):
        """Un devis français doit rester CELUI D'HIER, entités comprises."""
        from apps.ventes.quote_engine import i18n_labels as L
        attendus = {
            'client': 'Client',
            'designation': 'D&#233;signation',
            'marque': 'Marque',
            'qte': 'Qt&#233;',
            'pu_ht': 'P.U. HT',
            'tva': 'TVA',
            'total_ht': 'Total HT',
            'sous_total_ht': 'Sous-total HT',
            'remise': 'Remise',
            'total_ttc': 'Total TTC',
            'acompte': 'Acompte',
            'a_la_reception_materiel':
                '&#224; la r&#233;ception du mat&#233;riel',
            'apres_mise_en_marche': 'apr&#232;s mise en marche',
            'reference': 'R&#233;f.',
        }
        for cle, attendu in attendus.items():
            with self.subTest(cle=cle):
                self.assertEqual(L.libelle(cle, 'fr'), attendu)

    def test_seul_l_arabe_est_de_droite_a_gauche(self):
        from apps.ventes.quote_engine import i18n_labels as L
        self.assertTrue(L.est_rtl('ar'))
        self.assertEqual(L.direction('ar'), 'rtl')
        for langue in ('fr', 'en'):
            with self.subTest(langue=langue):
                self.assertFalse(L.est_rtl(langue))
                self.assertEqual(L.direction(langue), 'ltr')

    def test_la_garde_de_debordement_suit_la_langue_du_document(self):
        """QJR161 — la mesure repère le bas des totaux par le LIBELLÉ : en
        anglais comme en arabe elle doit encore le trouver, sinon la garde se
        tait et un devis dense peut reperdre son Total TTC dans la zone
        ``overflow:hidden`` sans qu'aucun compteur de pages ne bouge."""
        from apps.ventes.quote_engine import generate_devis_premium as G
        from apps.ventes.quote_engine import i18n_labels as L
        for langue in L.LANGUES:
            with self.subTest(langue=langue):
                with patch.object(G, 'LANGUE_SORTIE', langue), \
                        patch.object(G, 'LIBELLES_DOC', L.libelles(langue)):
                    formes = G._formes_total_ttc()
                self.assertIn(L.libelle('total_ttc', langue), formes)
                self.assertIn(L.libelle('total_ttc', langue).upper(), formes)
                # filet : les formes françaises restent reconnues
                self.assertIn('Total TTC', formes)
                self.assertIn('TOTAL TTC', formes)


# Volontairement SANS `@tag('pdf')` : la CI passe `--exclude-tag=pdf`, et ce
# sont justement les comptes de pages par langue qu'il faut faire tourner à
# chaque run — comme ceux de `TestPdfFormats`, non taguée pour la même raison.
class NTI18N5DocumentMultilingueTests(TestCase):
    """Le une-page RENDU en fr / en / ar : même nombre de pages, libellés
    structurels traduits, arabe en RTL — et le français inchangé."""

    LIGNES = [
        ('Panneau mono 550W', '14', '1100'),
        ('Onduleur hybride 5kW', '1', '24000'),
        ('Structures acier', '14', '375'),
        ('Installation', '1', '4000'),
    ]

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.devis = make_devis(self.company, self.user, self.client_obj,
                                self.LIGNES, etude_params=DEUX_OPTIONS)

    def _html(self, langue=None):
        """HTML EXACT du une-page dans ``langue`` (``None`` = appelant
        historique, qui ne passe aucune langue)."""
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import generate_devis_premium as G

        options = {'pdf_mode': 'onepage'}
        if langue is not None:
            options['langue_sortie'] = langue
        return G.render_html_for(build_quote_data(self.devis, options))

    def _pages(self, langue=None):
        """Pages composées par WeasyPrint pour ce même HTML."""
        from weasyprint import HTML
        return HTML(string=self._html(langue)).render().pages

    def test_le_builder_route_la_table_de_libelles(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine import i18n_labels as L
        for demande, attendue in (('fr', 'fr'), ('en', 'en'), ('ar', 'ar'),
                                  ('de', 'fr'), (None, 'fr')):
            with self.subTest(langue=demande):
                data = build_quote_data(
                    self.devis,
                    {'pdf_mode': 'onepage', 'langue_sortie': demande})
                self.assertEqual(data['langue_sortie'], attendue)
                self.assertEqual(data['libelles_document'],
                                 L.libelles(attendue))

    def test_chaque_langue_rend_exactement_une_page(self):
        for langue in (None, 'fr', 'en', 'ar'):
            with self.subTest(langue=langue):
                pages = self._pages(langue)
                self.assertEqual(
                    len(pages), 1,
                    f'le une-page en {langue} doit faire 1 page, '
                    f'il en fait {len(pages)}')

    def test_le_document_francais_est_celui_d_hier(self):
        # Amorce : le premier rendu fait naître (et PERSISTE) le ShareLink du
        # QR de la page 1 — son jeton est tiré au hasard, donc seuls les rendus
        # SUIVANTS, qui réutilisent ce même lien, sont comparables octet à
        # octet.
        self._html('fr')
        html_defaut = self._html(None)
        html_fr = self._html('fr')
        self.assertEqual(html_defaut, html_fr)
        self.assertIn('<html lang="fr"', html_fr)
        self.assertNotIn('dir="rtl"', html_fr)
        for litteral in ('Sous-total HT', 'Total TTC', 'D&#233;signation',
                         'Qt&#233;', 'P.U. HT (MAD)', 'Total HT (MAD)',
                         'Acompte', 'R&#233;f.'):
            with self.subTest(litteral=litteral):
                self.assertIn(litteral, html_fr)

    def test_le_document_anglais_traduit_ses_libelles_structurels(self):
        html = self._html('en')
        self.assertIn('<html lang="en"', html)
        self.assertNotIn('dir="rtl"', html)
        for attendu in ('Subtotal excl. VAT', 'Total incl. VAT', 'Description',
                        'Qty', 'Unit price excl. VAT (MAD)', 'Brand',
                        'Down payment', 'after commissioning', 'Ref.'):
            with self.subTest(attendu=attendu):
                self.assertIn(attendu, html)
        for francais in ('Sous-total HT', 'D&#233;signation', 'Qt&#233;'):
            with self.subTest(francais=francais):
                self.assertNotIn(francais, html)

    def test_le_document_arabe_est_rtl_et_traduit(self):
        from apps.ventes.quote_engine import i18n_labels as L
        html = self._html('ar')
        self.assertIn('<html lang="ar" dir="rtl"', html)
        for cle in ('sous_total_ht', 'total_ttc', 'designation', 'qte',
                    'client', 'reference'):
            with self.subTest(cle=cle):
                self.assertIn(L.libelle(cle, 'ar'), html)
        self.assertNotIn('Sous-total HT', html)

    def test_le_document_arabe_embarque_sa_police_arabe(self):
        """Sans @font-face arabe, WeasyPrint imprime des carrés (tofu)."""
        html = self._html('ar')
        self.assertIn('Noto Sans Arabic', html)
        self.assertIn('data:font/woff2;base64,', html)

    def test_aucune_langue_ne_change_les_montants(self):
        """Zéro chiffre inventé : traduire les MOTS ne touche aucun total."""
        import re as _re
        montants = {}
        for langue in ('fr', 'en', 'ar'):
            html = self._html(langue)
            lus = _re.findall(r'>([^<>]*?)&nbsp;MAD<', html)
            # RPDF30 — l'anglais ÉCRIT les nombres à l'anglaise (« 48,650.00 ») :
            # on compare la VALEUR, jamais l'écriture (séparateurs neutralisés).
            mil, dec = (',', '.') if langue == 'en' else (' ', ',')
            montants[langue] = [m.replace(mil, '').replace(' ', '').replace(dec, '#')
                                for m in lus]
        self.assertTrue(montants['fr'], 'aucun montant lu dans le une-page')
        self.assertEqual(montants['en'], montants['fr'])
        self.assertEqual(montants['ar'], montants['fr'])


class AcalResidentielEtudeSansPlancheAuto(TestCase):
    """ACAL103 (C-ACAL-117, QJR666) — un devis RÉSIDENTIEL rendu avec
    l'étude (moteur legacy) n'ajoute PAS la planche sous l'AUTO : seule une
    demande explicite ``include_calepinage=1`` ajoute sa page. Moteur réel
    (règle #4) ; seul le rendu WeasyPrint final est neutralisé, le compte de
    pages lu est celui que le moteur numérote (``PAGES_TOTAL``).

    Test-du-test : ``include_calepinage=1`` ⇒ une page de plus (le test
    distingue les deux cas)."""

    def setUp(self):
        from apps.calepinage.models import Calepinage
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.devis = make_devis(
            self.company, self.user, self.client_obj, [
                ('Panneau Canadien Solar 710W', '14', '1272.73'),
                ('Onduleur réseau Huawei 10kW Triphasé', '1', '16666.67'),
                ('Onduleur hybride Deye 10kW Triphasé', '1', '23333.33'),
                ('Batterie Dyness 10 kWh', '1', '25000'),
                ('Installation', '1', '4000'),
            ], reference='DEV-ACAL103-1', etude_params=dict(DEUX_OPTIONS))
        self.devis.mode_installation = 'residentiel'
        self.devis.save(update_fields=['mode_installation'])
        Calepinage.objects.create(
            company=self.company, client=self.client_obj, devis=self.devis,
            titre='Villa Anfa', roof_layout=LAYOUT_CAL182,
            layout_hash='ab12cd34' * 8, version_moteur='2.1.0')

    def _pages(self, options):
        from apps.ventes.quote_engine import generate_devis_premium as G
        from apps.ventes.quote_engine.builder import (
            build_quote_data, clean_pdf_options)
        # Le drapeau SERVEUR que ``generate_premium_devis_pdf`` pose sur le
        # chemin de rendu (hors whitelist ``clean_pdf_options``) — sans lui
        # la planche n'est jamais composée (CAL182) et la précondition
        # « sous l'AUTO la planche EXISTE » ne pourrait pas tenir.
        opts = dict(clean_pdf_options(options),
                    _embed_calepinage_planche=True)
        data = build_quote_data(self.devis, opts)
        orig = G._render_pdf_weasyprint
        G._render_pdf_weasyprint = lambda html, out: None
        try:
            G.generate_premium_pdf(data, '/tmp/_acal103_test.pdf')
        finally:
            G._render_pdf_weasyprint = orig
        return data, G.PAGES_TOTAL

    def test_acal_residentiel_include_etude_sans_planche_auto(self):
        data_auto, auto = self._pages({'include_etude': True})
        # Précondition : sous l'AUTO la planche EXISTE (sinon le test ne
        # prouverait rien).
        self.assertTrue(data_auto.get('calepinage_svg'))
        self.assertNotIn('include_calepinage_demande', data_auto)
        _d, sans = self._pages({'include_etude': True,
                                'include_calepinage': False})
        _d, avec = self._pages({'include_etude': True,
                                'include_calepinage': True})
        self.assertEqual(auto, sans)
        self.assertEqual(avec, sans + 1)
