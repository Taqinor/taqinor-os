"""QX46 — Renderer COMMERCIAL (catégorie-aware) dédié.

Couvre la sélection (full/premium seulement ; jamais un autre mode), les blocs
CONDITIONNELS par catégorie (hôtel saisonnalité + éco-OTA, restaurant/froid
chaîne du froid, boulangerie cuisson nocturne, école fermeture estivale/injection,
bureau alignement horaires ; sans catégorie → générique), la garde rule #4
(prix_achat/marge jamais rendus) et le rendu 3 pages (WeasyPrint, CI/Docker).

Run:
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_qx46_commercial_quote -v 2
"""
import copy
import json
import re
from decimal import Decimal
from html import unescape
from pathlib import Path

from unittest.mock import patch

from django.test import SimpleTestCase, TestCase, tag

from apps.ventes.economie_ci import economie_ci_publique
from apps.ventes.quote_engine.ci.synthese import chiffres_cles, synthese_ci
from apps.ventes.quote_engine.commercial import render, renderer, sample_data

from ._moteur_fixtures import etude_ci_au_kwc_servi


class _Devis:
    def __init__(self, mode):
        self.mode_installation = mode


class TestCommercialSelection(SimpleTestCase):
    def test_full_commercial_selected(self):
        self.assertTrue(renderer.is_commercial(_Devis("commercial"), {"pdf_mode": "full"}))
        self.assertTrue(renderer.is_commercial(_Devis("commercial"), None))  # défaut full

    def test_onepage_commercial_falls_back(self):
        self.assertFalse(renderer.is_commercial(_Devis("commercial"), {"pdf_mode": "onepage"}))

    def test_include_etude_reste_premium(self):
        """CIQ332 (remplace QJR621) — « Inclure l'étude » ne renvoie plus au
        moteur legacy : l'étude est intégrée aux 3 pages premium."""
        self.assertTrue(renderer.is_commercial(
            _Devis("commercial"), {"pdf_mode": "full", "include_etude": 1}))
        self.assertTrue(renderer.is_commercial(
            _Devis("commercial"), {"pdf_mode": "full", "include_etude": 0}))
        self.assertFalse(renderer.is_commercial(
            _Devis("commercial"), {"pdf_mode": "onepage", "include_etude": 1}))

    def test_other_modes_not_commercial(self):
        self.assertFalse(renderer.is_commercial(_Devis("residentiel"), {"pdf_mode": "full"}))
        self.assertFalse(renderer.is_commercial(_Devis("industriel"), {"pdf_mode": "full"}))
        self.assertFalse(renderer.is_commercial(_Devis("agricole"), {"pdf_mode": "full"}))


class TestCommercialContent(SimpleTestCase):
    def _html(self, category="hotel"):
        return render.build_html(renderer._augment(sample_data.build(category)))

    def test_three_pages(self):
        self.assertEqual(self._html().count('class="page"'), 3)

    def test_cover_category_aware(self):
        html = self._html("hotel")
        self.assertIn("Hôtel", html)         # label catégorie
        self.assertIn("Équipements", html)   # P2
        self.assertIn("Total TTC", html)     # totaux

    def test_rule4_no_buy_price_or_margin(self):
        html = self._html("hotel")
        self.assertNotIn("prix_achat", html.lower())
        self.assertNotIn("marge", html.lower())

    def test_no_peak_promise_without_battery(self):
        # Fondateur 27/10/2026 — sans batterie, le document DIT que le réseau
        # fournit le soir et la nuit (un fait, jamais une promesse de pointe).
        html = self._html("hotel")
        self.assertIn("le soir et la nuit, votre consommation reste fournie par le réseau",
                      html.lower())


class TestCommercialCategoryBlocks(SimpleTestCase):
    """Chaque catégorie déclenche SON bloc conditionnel P2.

    CIQ330 — le contenu vient de la table trilingue ``ci/categories.py``
    (réponses DÉCLARÉES) : plus de « Saisonnalité hôtelière », d'« éco-OTA »,
    d'« Alignement horaires » ni de « surplus injectable » en BT."""

    def _html(self, category):
        return render.build_html(renderer._augment(sample_data.build(category)))

    def test_hotel_reponses_declarees_sans_ota(self):
        html = self._html("hotel")
        self.assertIn("Votre hôtel", html)
        self.assertIn("48 chambres, occupation 62 %, piscine chauffée", html)
        self.assertNotIn("éco-OTA", html)
        self.assertNotIn("alignement idéal", html)

    def test_restaurant_reponses_traduites(self):
        html = self._html("restaurant")
        self.assertIn("Votre restaurant", html)
        self.assertIn("service continu, cuisson au gaz", html)

    def test_froid_reponses(self):
        html = self._html("froid")
        self.assertIn("Votre entrepôt froid", html)
        self.assertIn("Consigne -18 °C", html)

    def test_boulangerie_nocturnal_baking(self):
        html = self._html("boulangerie")
        self.assertIn("cuisson nocturne", html)
        self.assertIn("pas couverte", html)
        self.assertIn("Four électrique", html)

    def test_ecole_sans_promesse_injection(self):
        html = self._html("ecole")
        self.assertIn("Votre école", html)
        self.assertNotIn("injectable", html)
        self.assertNotIn("valorisable", html)
        self.assertNotIn("prévisible", html)

    def test_bureau_sans_promesse_export(self):
        html = self._html("bureau")
        self.assertIn("Vos bureaux", html)
        self.assertNotIn("quasi-totalité", html)
        self.assertNotIn("peu d'export", html)

    def test_no_category_generic_block(self):
        base = sample_data.build("hotel")
        base["etude"] = dict(base["etude"])
        base["etude"].pop("categorie_commerciale", None)
        # AMOT85 — la catégorie se lit aussi dans le rythme (devis auto) :
        # « sans catégorie » = nulle part.
        base["etude"]["rythme"] = {k: v for k, v in dict(base["etude"].get("rythme") or {}).items()
                                   if k != "categorie_commerciale"}
        html = render.build_html(renderer._augment(base))
        # CPDF — activité générique : aucun libellé « Autre commerce » et
        # aucune case « Votre établissement » vide (CPDF6).
        self.assertNotIn("Autre commerce", html)
        self.assertNotIn("Votre établissement", html)
        # les blocs spécifiques n'apparaissent pas
        self.assertNotIn("Votre hôtel", html)


class TestCommercialUnsupported(SimpleTestCase):
    def test_no_priced_lines_unsupported(self):
        base = sample_data.build("hotel")
        base["all_items"] = [{"designation": "x", "quantite": 0}]
        with self.assertRaises(renderer.Unsupported):
            renderer._augment(base)


@tag("weasyprint")
class TestCommercialPageCount(SimpleTestCase):
    """Rendu PDF réel — exactement 3 pages A4 (WeasyPrint, CI/Docker)."""
    def test_three_pages(self):
        try:
            __import__('weasyprint')
        except Exception:  # pragma: no cover - skip where native libs absent
            self.skipTest("weasyprint native libs unavailable")
        from weasyprint import HTML
        for cat in sample_data.keys():
            data = renderer._augment(sample_data.build(cat))
            pdf = renderer.render_pdf_bytes(data)
            self.assertTrue(pdf[:4] == b"%PDF")
            doc = HTML(string=render.build_html(data)).render()
            self.assertEqual(len(doc.pages), 3, f"{cat} not 3 pages")


class TestQjr615LignesEnHT(SimpleTestCase):
    """QJR615 — la page équipements imprime P.U. HT / Total HT par ligne, et la
    somme des Total HT imprimés est le Sous-total HT imprimé, au centime."""

    def _page2(self):
        data = sample_data.build("hotel")
        data["all_items"] = [
            {"designation": "Panneau Jinko 710W", "marque": "Jinko",
             "quantite": 3, "prix_unit_ht": 1150.37, "prix_unit_ttc": 1265.41,
             "taux_tva": 10},
            {"designation": "Onduleur Huawei 100kW", "marque": "Huawei",
             "quantite": 1, "prix_unit_ht": 60000.20, "prix_unit_ttc": 72000.24,
             "taux_tva": 20},
        ]
        ht = Decimal("3451.11") + Decimal("60000.20")
        tva = Decimal("345.11") + Decimal("12000.04")
        data["totaux_all"] = {"ht_brut": float(ht), "remise": 0,
                              "ht_net": float(ht), "tva": float(tva),
                              "ttc": float(ht + tva)}
        data["display_total"] = float(ht + tva)
        html = render.build_html(renderer._augment(data))
        return html.split('class="page"')[2]

    @staticmethod
    def _dec(txt):
        return Decimal(re.sub(r"[^0-9,]", "", txt).replace(",", "."))

    def test_en_tetes_ht(self):
        p2 = self._page2()
        self.assertIn("P.U. HT", p2)
        self.assertIn("Total HT", p2)
        self.assertNotIn("P.U. TTC", p2)

    def test_somme_des_lignes_egale_sous_total_ht(self):
        p2 = self._page2()
        totaux = re.findall(r'<td class="c2-t">([^<]*)</td>', p2)
        self.assertEqual(len(totaux), 2, totaux)
        m = re.search(r'Sous-total HT<span[^>]*></span></td><td[^>]*>'
                      r'([^<]*) MAD</td>', p2)
        self.assertIsNotNone(m)
        self.assertEqual(sum(self._dec(t) for t in totaux), self._dec(m.group(1)))
        self.assertEqual(self._dec(m.group(1)), Decimal("63451.31"))

    def test_taux_de_tva_par_ligne(self):
        p2 = self._page2()
        taux = re.findall(r'<td class="c2-v">([^<]*)</td>', p2)
        self.assertEqual([re.sub(r"\D", "", t) for t in taux], ["10", "20"])


@tag('pdf')  # rendu PDF réel (WeasyPrint) — lourd → palier release-verify
class TestCiq332CommercialAvecEtude(TestCase):
    """CIQ332 (réécrit QJR621) — un devis commercial demandé « avec l'étude »
    sort en 3 pages PREMIUM, étude intégrée (D-CIQ-9) : plus de bascule vers
    le legacy 4 pages. Le une-page commercial reste servi par le legacy."""

    LIGNES = [
        ('Onduleur réseau Huawei 50kW', '1', '42000'),
        ('Panneau mono 710W', '70', '1150'),
        ('Structures acier', '70', '400'),
        ('Installation', '1', '30000'),
    ]
    ETUDE = {
        'kwc': 49.7, 'production_annuelle': 79520, 'conso_annuelle': 120000,
        'taux_autoconso': 92, 'taux_couverture': 61,
        'economies_annuelles': 98000, 'payback': 3.4, 'prix_kwc': 6100,
        'prod_mensuelle': [6627] * 12, 'conso_mensuelle': [10000] * 12,
    }

    def setUp(self):
        from apps.ventes.tests._quote_engine_common import (
            make_client, make_company, make_devis, make_user)
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.devis = make_devis(
            self.company, self.user, self.client_obj, self.LIGNES,
            reference='DEV-CIQ332-COM', etude_params=dict(self.ETUDE))
        self.devis.mode_installation = 'commercial'
        self.devis.save(update_fields=['mode_installation'])

    def _rendu(self, pdf_options):
        import fitz
        from apps.ventes.quote_engine import builder
        from apps.ventes.quote_engine import generate_devis_premium as moteur

        with patch('apps.ventes.quote_engine.builder._ensure_pdf_bucket'), \
                patch('apps.ventes.utils.pdf._upload_pdf') as up, \
                patch.object(moteur, 'generate_premium_pdf',
                             wraps=moteur.generate_premium_pdf) as legacy:
            builder.generate_premium_devis_pdf(self.devis.id,
                                               pdf_options=pdf_options)
        up.assert_called_once()
        pdf = up.call_args[0][0]
        self.assertEqual(pdf[:4], b'%PDF')
        doc = fitz.open(stream=pdf, filetype='pdf')
        return [page.get_text() for page in doc], legacy.called

    def test_avec_etude_trois_pages_premium(self):
        pages, legacy = self._rendu({'pdf_mode': 'full', 'include_etude': 1})
        self.assertFalse(legacy, "le moteur legacy ne sert plus l'étude")
        self.assertEqual(len(pages), 3)
        self.assertTrue(any('Comment nous proc' in p for p in pages))

    def test_sans_etude_identique(self):
        pages, legacy = self._rendu({'pdf_mode': 'full'})
        self.assertFalse(legacy)
        self.assertEqual(len(pages), 3)

    def test_une_page_reste_legacy(self):
        pages, legacy = self._rendu({'pdf_mode': 'onepage'})
        self.assertTrue(legacy)
        self.assertEqual(len(pages), 1)


# ── Lane document C&I (AMOT86-93) — HTML RÉEL de ``build_html`` sur la
# fixture commerciale + la sortie du moteur C&I (contrat
# ``etude_ci_preview.json``) et le bloc PUBLIC ``economie_ci``. ──────────────

_CONTRATS_CI = Path(__file__).resolve().parents[1] / "contract_samples"
_ETUDE_CI = json.loads((_CONTRATS_CI / "etude_ci_preview.json").read_text(
    encoding="utf-8"))["exemple"]
_ECONOMIE_CI = json.loads((_CONTRATS_CI / "economie_ci.json").read_text(
    encoding="utf-8"))["exemple"]
#: Trois postes de la composition « à chiffrer après la visite » (ADEV79) :
#: un article du catalogue, deux libellés génériques du moteur.
POSTES_VISITE = [
    {"role": "cable_dc", "produit": 9, "quantite": None, "unite": "m",
     "designation": "Câble solaire Nexans H1Z2Z2-K 4 mm² (au mètre)",
     "prix_connu": False, "a_chiffrer_visite": True},
    {"role": "cable_ac", "produit": None, "quantite": 35, "unite": "m",
     "designation": "Câble AC Onduleur réseau Huawei 50kW Triphasé → TGBT",
     "prix_connu": False, "a_chiffrer_visite": True},
    {"role": "structure_ci", "produit": None, "quantite": 100,
     "unite": "module", "designation": "Structure C&I",
     "prix_connu": False, "a_chiffrer_visite": True},
]
MOTIF_VISITE = ("investissement à compléter après la visite technique "
                "(3 postes hors total)")


def _data_ci(categorie="hotel", *, hors_total=False, langue=None):
    data = copy.deepcopy(sample_data.build(categorie))
    etude_ci = copy.deepcopy(_ETUDE_CI)
    economie = copy.deepcopy(_ECONOMIE_CI)
    if hors_total:
        composition = etude_ci["composition"]
        composition["lignes"] = [
            li for li in composition["lignes"]
            if li["role"] not in ("structure_ci", "cable_ac")
        ] + copy.deepcopy(POSTES_VISITE)
        composition["a_chiffrer_visite"] = [
            p["designation"] for p in POSTES_VISITE]
        # D-ACI-8=a — le moteur omet le retour sur un prix incomplet.
        economie["omissions"] = [{"cle": "investissement_mad",
                                  "motif": MOTIF_VISITE}]
        economie["flux_ht"] = dict(economie["flux_ht"], flux=[],
                                   retour_ans=None)
        economie["indicateurs"] = dict(economie["indicateurs"],
                                       retour_ans=None, tri_pct=None)
        economie["jalons"] = []
    data["etude"] = dict(data["etude"], etude_ci=etude_ci)
    data["economie_ci"] = economie_ci_publique(economie)
    if langue:
        data["langue_sortie"] = langue
    return etude_ci_au_kwc_servi(data)


def _pages_ci(data):
    return render.build_html(renderer._augment(data)).split('class="page"')


def _texte_ci(fragment):
    texte = re.sub(r"<style>.*?</style>", "", fragment, flags=re.S)
    texte = unescape(re.sub(r"<[^>]+>", " ", texte))
    return re.sub(r"\s+", " ", texte.replace(" ", " ")
                  .replace("\xa0", " "))


class TestAmot86PrixHorsTotal(SimpleTestCase):
    """AMOT86 (D-ACI-2=a) — des postes « à chiffrer après la visite » hors
    total : jamais « clé en main », les postes listés SANS montant page 2,
    la légende du retour sur le prix complet, aucun retour imprimé."""

    def test_titre_hors_postes_jamais_cle_en_main(self):
        pages = _pages_ci(_data_ci(hors_total=True))
        self.assertIn("Investissement hors postes à chiffrer après la visite",
                      _texte_ci(pages[1]))
        self.assertNotIn("clé en main", _texte_ci("".join(pages)))

    def test_sans_poste_hors_total_titre_d_hier(self):
        texte = _texte_ci("".join(_pages_ci(_data_ci())))
        self.assertIn("Investissement (clé en main)", texte)
        self.assertNotIn("hors postes à chiffrer", texte)
        self.assertNotIn("Postes à chiffrer après la visite", texte)

    def test_page2_postes_sans_montant_hors_totaux(self):
        p2 = _pages_ci(_data_ci(hors_total=True))[2]
        bloc = p2[p2.index("Postes à chiffrer après la visite technique"):
                  p2.index("</table>")]
        texte = _texte_ci(bloc)
        for nom in ("Câble DC — Câble solaire Nexans H1Z2Z2-K 4 mm² "
                    "(au mètre)", "Câble AC", "Structure de fixation"):
            self.assertIn(nom, texte)
        # Intertitre + une mention par poste.
        self.assertEqual(texte.count("à chiffrer après la visite technique"),
                         4)
        # Aucun montant (ni « 0,00 ») sur ces lignes ; les totaux d'hier.
        self.assertIsNone(re.search(r"\d+,\d{2}", texte), texte)
        self.assertIn("640 000,00", _texte_ci(p2))

    def test_legende_retour_et_aucun_retour(self):
        data = _data_ci(hors_total=True)
        p1 = _pages_ci(data)[1]
        self.assertIn("retour calculé sur le prix complet, après la visite",
                      _texte_ci(p1))
        self.assertIsNone(chiffres_cles(synthese_ci(data))["payback_ans"])
        self.assertNotIn('data-figure="payback_ans', p1)

    def test_poste_ajoute_au_devis_n_est_plus_hors_total(self):
        data = _data_ci(hors_total=True)
        data["all_items"].append({
            "designation": "Structure C&I", "quantite": 100,
            "prix_unit_ht": 300.0, "prix_unit_ttc": 360.0, "taux_tva": 20})
        postes = chiffres_cles(synthese_ci(data))["postes_hors_total"]
        self.assertEqual([p["role"] for p in postes],
                         ["cable_dc", "cable_ac"])

    def test_poste_ajoute_au_devis_designation_echappee_html(self):
        """C-L3-DOC-07 — le moteur reçoit ``all_items`` ÉCHAPPÉS (« C&amp;I ») :
        la ligne « Structure C&I » ajoutée au devis retire bien le poste."""
        data = _data_ci(hors_total=True)
        data["all_items"].append({
            "designation": "Structure C&amp;I", "quantite": 100,
            "prix_unit_ht": 300.0, "prix_unit_ttc": 360.0, "taux_tva": 20})
        postes = chiffres_cles(synthese_ci(data))["postes_hors_total"]
        self.assertEqual([p["role"] for p in postes],
                         ["cable_dc", "cable_ac"])

    def test_industriel_meme_titre_couverture_et_pied_finance(self):
        from apps.ventes.quote_engine.industriel import render as i_render
        from apps.ventes.quote_engine.industriel import renderer as i_rend
        from apps.ventes.quote_engine.industriel import sample_data as i_s
        data = copy.deepcopy(i_s.build())
        modele = _data_ci(hors_total=True)
        data["etude"] = dict(data["etude"],
                             etude_ci=modele["etude"]["etude_ci"])
        data["economie_ci"] = modele["economie_ci"]
        pages = i_render.build_html(i_rend._augment(
            etude_ci_au_kwc_servi(data))).split('class="page"')
        for i in (1, 3):
            self.assertIn("hors postes à chiffrer après la visite",
                          _texte_ci(pages[i]), i)
        self.assertNotIn("clé en main", _texte_ci("".join(pages)))

    def test_anglais_et_arabe_traduits(self):
        for langue, titre in (
                ("en", "Investment excluding items to be priced after the "
                       "site visit"),
                ("ar", "الاستثمار دون البنود التي تُسعَّر بعد الزيارة")):
            with self.subTest(langue=langue):
                texte = _texte_ci("".join(_pages_ci(
                    _data_ci(hors_total=True, langue=langue))))
                self.assertIn(titre, texte)
                self.assertNotIn("à chiffrer après la visite technique",
                                 texte)


class TestAmot87BlocInvestissement(SimpleTestCase):
    """AMOT87 — le montant et son unité sur une rangée insécable, la note
    « soit … HT · TVA récupérable… » sur SA rangée pleine largeur (plus une
    cellule anonyme de la table), sur les deux couvertures."""

    def _bloc(self, html, prefixe):
        debut = html.index(f'<div class="{prefixe}-inv">')
        return html[debut:html.index("</div>\n    </div>", debut)]

    def test_commercial_et_industriel(self):
        from apps.ventes.quote_engine.industriel import render as i_render
        from apps.ventes.quote_engine.industriel import renderer as i_rend
        from apps.ventes.quote_engine.industriel import sample_data as i_s
        data_i = copy.deepcopy(i_s.build())
        # Base « deux » (TVA récupérable inconnue) : le TTC et son HT.
        data_i["totaux_all"] = {"ht_brut": 533333.0, "remise": 0,
                                "ht_net": 533333.0, "tva": 106667.0,
                                "ttc": 640000.0}
        data_i["display_total"] = 640000.0
        data_i["etude"] = dict(data_i["etude"],
                               etude_ci=copy.deepcopy(_ETUDE_CI))
        data_i["economie_ci"] = economie_ci_publique(
            copy.deepcopy(_ECONOMIE_CI))
        cas = (("c1c", "".join(_pages_ci(_data_ci()))),
               ("i1", i_render.build_html(i_rend._augment(
                   etude_ci_au_kwc_servi(data_i)))))
        for prefixe, html in cas:
            with self.subTest(prefixe=prefixe):
                bloc = self._bloc(html, prefixe)
                rangee = bloc[:bloc.index(f'class="{prefixe}-inv-n"')]
                # Montant + « MAD TTC » insécables, dans la rangée du titre.
                self.assertIn("&nbsp;MAD&nbsp;TTC</span>", rangee)
                self.assertIn(f'<div class="{prefixe}-inv-r">', rangee)
                self.assertNotIn("soit", _texte_ci(rangee))
                # La note sur sa propre rangée, sous le montant.
                note = bloc[bloc.index(f'class="{prefixe}-inv-n"'):]
                self.assertIn("soit 533 333,00 MAD HT",
                              _texte_ci(note).replace("  ", " "))
                # CPDF5 — base « deux » : plus de note « TVA récupérable non
                # déclarée » (réserve interne), le HT seul.
                self.assertNotIn("TVA récupérable", _texte_ci(note))
                css = html[:html.index(f'<div class="{prefixe}-inv">')]
                self.assertRegex(css, rf"\.{prefixe}-inv-v\{{[^}}]*"
                                      r"white-space:nowrap")
                self.assertRegex(css, rf"\.{prefixe}-inv-r\{{display:table")


class TestAmot88VocabulaireClient(SimpleTestCase):
    """AMOT88 — le document parle la langue du client : aucun mot interne,
    le bandeau sans bégaiement, les postes dits par leur rôle, le tarif
    sans « repli » ni « capture », l'arabe « للمنشآت التجارية »."""

    MOTS_INTERNES = ("CFO", "aseline", "ashflow", "payback", "moteur",
                     "repli", "capture", "reconfirm", "flux servi", "C&I",
                     "Couverture conso")

    def test_aucun_mot_interne_en_francais(self):
        for hors_total in (False, True):
            texte = _texte_ci("".join(_pages_ci(
                _data_ci(hors_total=hors_total))))
            for mot in self.MOTS_INTERNES:
                with self.subTest(hors_total=hors_total, mot=mot):
                    self.assertNotIn(mot, texte)

    def test_bandeau_sans_begaiement_postes_par_role(self):
        p1 = _texte_ci(_pages_ci(_data_ci(hors_total=True))[1])
        self.assertNotIn("À confirmer : À chiffrer", p1)
        # Décision fondateur 26/10/2026 — plus aucune liste « À confirmer :
        # … » (puissance souscrite, toiture) sur la couverture.
        self.assertNotIn("À confirmer", p1)
        self.assertIn(
            "À chiffrer après la visite technique (hors total) : câble DC — "
            "Câble solaire Nexans H1Z2Z2-K 4 mm² (au mètre), câble AC, "
            "structure de fixation", p1)
        # La désignation brute du moteur n'est plus imprimée.
        self.assertNotIn("Structure C&I", p1)
        self.assertNotIn("Onduleur réseau Huawei 50kW Triphasé → TGBT", p1)

    def test_bandeau_traduit(self):
        p1 = _texte_ci(_pages_ci(_data_ci(hors_total=True, langue="en"))[1])
        self.assertIn("To be priced after the site visit (not in the "
                      "total): DC cable — Câble solaire Nexans H1Z2Z2-K 4 "
                      "mm² (au mètre), AC cable, mounting structure", p1)
        self.assertNotIn("À chiffrer", p1)

    def test_tuile_couverture_et_tarif_en_mots_du_client(self):
        p1 = _texte_ci(_pages_ci(_data_ci())[1])
        self.assertIn("Part de votre consommation couverte", p1)
        # Décision fondateur 26/10/2026 — sans « à confirmer sur votre
        # facture » (réserve interne).
        self.assertIn("Tarif ONEE BT publié (grille du 16/02/2025).", p1)
        self.assertNotIn("à confirmer sur votre facture", p1)

    def test_postes_arabes_sans_balise_echappee(self):
        """Les mots du rôle (libellés isolés en arabe) ne sont jamais
        ré-échappés ; seule la désignation du catalogue l'est."""
        pages = _pages_ci(_data_ci(hors_total=True, langue="ar"))
        for i in (1, 2):
            with self.subTest(page=i):
                self.assertNotIn("&lt;span", pages[i])
                self.assertIn("كابل التيار المستمر", pages[i])
        self.assertIn("هيكل التثبيت", pages[1])

    def test_kicker_arabe_generique(self):
        html = "".join(_pages_ci(_data_ci(langue="ar")))
        self.assertIn("للمنشآت التجارية", html)
        self.assertNotIn("للمحلات", html)


class TestAmot89DefinitionsEtSurplus(SimpleTestCase):
    """AMOT89 — la définition servie sous la tuile d'autoconsommation (la
    tuile de couverture SE dit déjà « Part de votre consommation
    couverte ») et le surplus chiffré en kWh du bilan, dit selon 82-21."""

    def test_definition_sous_la_tuile_sans_redite(self):
        p1 = _texte_ci(_pages_ci(_data_ci())[1])
        self.assertIn("Autoconsommation part de la production consommée sur "
                      "place", p1)
        self.assertIn("Part de votre consommation couverte", p1)
        self.assertNotIn("couverte par le solaire", p1)

    def test_surplus_bt_en_kwh_du_bilan(self):
        data = _data_ci()
        bilan = data["etude"]["etude_ci"]["bilan"]
        self.assertEqual(synthese_ci(data)["energie"]["surplus"], {
            "kwh_an": bilan["surplus_kwh"], "valorise_kwh_an": 0,
            "non_valorise_kwh_an": bilan["non_valorise_kwh"],
            "non_valorise_pct_production": round(
                bilan["non_valorise_kwh"] / bilan["production_kwh"] * 100)})
        self.assertIn("Surplus non valorisé : 25 959 kWh/an (27 % de la "
                      "production) — revente non ouverte en basse tension à "
                      "ce jour (ANRE, décision 04/26).",
                      _texte_ci(_pages_ci(data)[1]))

    def test_surplus_mt_revendu_sous_plafond(self):
        data = _data_ci()
        etude_ci = data["etude"]["etude_ci"]
        etude_ci["entrees_resolues"]["tension"]["valeur"] = "mt"
        etude_ci["bilan"].update(injecte_valorise_kwh=19085,
                                 non_valorise_kwh=6874)
        self.assertIn("Surplus injecté : 19 085 kWh/an valorisés (plafond "
                      "légal : 20 % de la production annuelle, loi 82-21 art. "
                      "12) ; 6 874 kWh/an non valorisés (7 % de la "
                      "production).", _texte_ci(_pages_ci(data)[1]))

    def test_sans_surplus_servi_ligne_omise(self):
        data = _data_ci()
        for cle in ("surplus_kwh", "non_valorise_kwh"):
            data["etude"]["etude_ci"]["bilan"].pop(cle)
        self.assertNotIn("surplus", synthese_ci(data)["energie"])
        self.assertNotIn("Surplus non valorisé", _texte_ci(_pages_ci(data)[1]))

    def test_anglais(self):
        p1 = _texte_ci(_pages_ci(_data_ci(langue="en"))[1])
        self.assertIn("Self-consumption share of the solar production "
                      "consumed on site", p1)
        # AMOT101 (D-ACI-21=a) — milliers « , » en anglais.
        self.assertIn("Surplus not valued: 25,959 kWh/yr (27 % of the "
                      "production)", p1)


class TestAmot90EnergieMensuelle(SimpleTestCase):
    """AMOT90 — l'énergie mois par mois en SVG en ligne sur la page 1, des
    kWh du bilan horaire servi (``synthese_ci.energie.par_mois``) ; retirée
    par le rendu adaptatif quand la page déborde, jamais une page de plus."""

    def setUp(self):
        # Le drapeau « règles d'avant » est une ContextVar posée sans être retirée :
        # un test antérieur du même processus la laissait vraie (PR 1725, shard 1).
        super().setUp()
        from apps.ventes.quote_engine.montants import poser_regles_origine
        poser_regles_origine(False)

    def test_douze_mois_du_bilan_servis(self):
        data = _data_ci()
        bilan = data["etude"]["etude_ci"]["bilan"]["par_mois"]
        par_mois = synthese_ci(data)["energie"]["par_mois"]
        self.assertEqual([m["mois"] for m in par_mois], list(range(1, 13)))
        for servi, brut in zip(par_mois, bilan):
            for cle in ("production_kwh", "consommation_kwh",
                        "autoconso_kwh", "surplus_kwh"):
                self.assertEqual(servi[cle], brut[cle])

    def test_svg_page_1_lu_sur_les_kwh_servis(self):
        data = _data_ci()
        p1 = _pages_ci(data)[1]
        self.assertIn('data-graphique="energie_mensuelle"', p1)
        bloc = p1[p1.index('data-graphique="energie_mensuelle"'):]
        svg = bloc[bloc.index("<svg"):bloc.index("</svg>")]
        # 12 mois × (consommation + autoconsommée + surplus).
        self.assertEqual(svg.count("<rect"), 36)
        mois = data["etude"]["etude_ci"]["bilan"]["par_mois"]
        plafond = max(max(m["consommation_kwh"], m["production_kwh"])
                      for m in mois)
        graduation = f"{plafond:,}".replace(",", " ") + " kWh"
        self.assertIn(_texte_ci(graduation), _texte_ci(svg))
        texte = _texte_ci(p1)
        self.assertIn("Votre énergie mois par mois", texte)
        for legende in ("Votre consommation", "Production autoconsommée",
                        "Surplus non consommé sur place",
                        "calculées heure par heure"):
            self.assertIn(legende, texte)

    @staticmethod
    def _deux_options(**surcharges):
        """Lead nada (13/11/2026) — une couverture à deux options minimale :
        offre sans servie (``synthese.argent``), option avec chiffrée
        (``etude_ci.option_avec`` : bilan mensuel et flux 25 ans)."""
        mois = [{"mois": m, "production_kwh": 2800, "consommation_kwh": 4100,
                 "autoconso_kwh": 1900, "surplus_kwh": 900} for m in range(1, 13)]
        mois_avec = [{"mois": m, "production_kwh": 4800, "consommation_kwh": 4100,
                      "autoconso_kwh": 3900, "surplus_kwh": 900} for m in range(1, 13)]
        flux = {"flux": [{"annee": a, "cumul_mad": -128500.0 + a * 36209.0}
                         for a in range(0, 26)]}
        flux_avec = {"flux": [{"annee": a, "cumul_mad": -327250.0 + a * 66137.0}
                              for a in range(0, 26)]}
        d = {"option_servie": "sans",
             "com_payback": 3.6,
             "com_synthese": {
                 "energie": {"par_mois": mois},
                 "argent": {"base": "ht", "flux_ht": flux},
                 "option_batterie": {"valeur_chiffree": {"retour_simple_ans": 5.0}}},
             "etude": {"etude_ci": {"option_avec": {
                 "bilan": {"par_mois": mois_avec},
                 "economie_flux": {"flux_ht": flux_avec}}}}}
        d.update(surcharges)
        return d

    def test_deux_options_energie_des_deux_options_nommees(self):
        from apps.ventes.quote_engine.ci.graphiques import bloc_energie_mensuelle
        d = self._deux_options()
        html = bloc_energie_mensuelle(
            d, d["com_synthese"], ("#c", "#as", "#ss", "#ax", "#tx"), "x",
            lambda v: str(v), "c1c", couleurs_avec=("#aa", "#sa"))
        self.assertIn("Sans batterie", html)
        self.assertIn("Avec batterie", html)
        # 12 barres « consommé sur place » de l'option avec, à sa couleur.
        self.assertEqual(html.count('fill="#aa"'), 12)
        # La graduation : le plus grand kWh SERVI (production avec).
        self.assertIn("4800 kWh", html)
        # Sans ``couleurs_avec`` (document mono-option) : une seule série.
        mono = bloc_energie_mensuelle(
            d, d["com_synthese"], ("#c", "#as", "#ss", "#ax", "#tx"), "x",
            lambda v: str(v), "c1c")
        self.assertNotIn("Avec batterie", mono)
        self.assertNotIn('fill="#aa"', mono)

    def test_deux_options_courbe_du_retour_par_option(self):
        from apps.ventes.quote_engine.ci.graphiques import bloc_retour_cumul
        d = self._deux_options()
        html = bloc_retour_cumul(d, "com", ("#g", "#b"), "#m", "#m", "x",
                                 lambda v: f"{v} MAD", "c1c")
        self.assertIn('data-graphique="courbe_cumul"', html)
        self.assertEqual(html.count("<polyline"), 2)
        self.assertIn('stroke="#b"', html)
        texte = _texte_ci(html)
        # La légende imprime LE retour de la carte « Sans batterie »
        # (``couverture.retour_affiche``), jamais un autre calcul.
        from apps.ventes.quote_engine.ci import couverture
        retour_carte = couverture.ans(couverture.retour_affiche(d, "com"))
        self.assertIn(f"Sans batterie — remboursé en {retour_carte}", texte)
        self.assertIn("Avec batterie — remboursé en 5,0", texte)
        # Les montants de l'axe sont des cumuls SERVIS (années 0 et 25).
        self.assertIn(f"{round(-327250.0)} MAD", html)
        self.assertIn(f"{round(-327250.0 + 25 * 66137.0)} MAD", html)
        self.assertIn("Gain cumulé (HT)", texte)

    def test_courbe_du_retour_mono_option_et_omissions(self):
        from apps.ventes.quote_engine.ci.graphiques import bloc_retour_cumul
        fmt = lambda v: f"{v} MAD"  # noqa: E731
        mono = self._deux_options(option_servie="avec")
        html = bloc_retour_cumul(mono, "com", ("#g", "#b"), "#m", "#m", "x",
                                 fmt, "c1c")
        self.assertEqual(html.count("<polyline"), 1)
        self.assertIn("Votre installation", _texte_ci(html))
        # Économies masquées, flux absent, bloc cédé : rien.
        self.assertEqual(bloc_retour_cumul(
            self._deux_options(com_masquer_economies=True), "com",
            ("#g", "#b"), "#m", "#m", "x", fmt, "c1c"), "")
        sans_flux = self._deux_options()
        sans_flux["com_synthese"]["argent"].pop("flux_ht")
        self.assertEqual(bloc_retour_cumul(sans_flux, "com", ("#g", "#b"),
                                           "#m", "#m", "x", fmt, "c1c"), "")
        self.assertEqual(bloc_retour_cumul(
            self._deux_options(_sans_graphiques=frozenset({"courbe_cumul"})),
            "com", ("#g", "#b"), "#m", "#m", "x", fmt, "c1c"), "")

    def test_sans_douze_mois_aucun_graphique(self):
        data = _data_ci()
        data["etude"]["etude_ci"]["bilan"]["par_mois"].pop()
        self.assertNotIn("par_mois", synthese_ci(data)["energie"])
        self.assertNotIn('data-graphique="energie_mensuelle"',
                         _pages_ci(data)[1])

    def test_rendu_adaptatif_retire_le_graphique_avant_la_densite(self):
        """Une page qui déborde À CAUSE du graphique : le document sort au
        palier 0 SANS graphique (jamais une page de plus, ni une densité
        réduite pour lui)."""
        from apps.ventes.quote_engine.commercial import equip
        essais = []

        class _Doc:
            def write_pdf(self):
                return b"%PDF-sans-graphique"

        def _build(donnees):
            essais.append((donnees.get("_palier_equip"),
                           donnees.get("_sans_graphiques")))
            return render.build_html(donnees)

        def _tient(html, _doc):
            return 'data-graphique="' not in html

        d = renderer._augment(_data_ci())
        with patch.object(equip, "_tient", _tient):
            pdf = equip.pdf_adaptatif(d, _build, lambda _html: _Doc())
        self.assertEqual(pdf, b"%PDF-sans-graphique")
        # Palier 0 partout — jamais la densité. Page de trop : les blocs des
        # pages 2+ cèdent d'abord (la page 1 gardée), puis le GRAPHIQUE seul
        # (re-mesuré), puis les autres blocs cédables encore posés.
        self.assertTrue(all(palier is None for palier, _r in essais))
        self.assertIsNone(essais[0][1])
        page1 = {"energie_mensuelle", "etapes"}
        i = essais.index((None, frozenset({"energie_mensuelle"})))
        self.assertTrue(all(not (r & page1) for _p, r in essais[1:i]))
        self.assertTrue(page1 <= essais[-1][1])

    def test_rendu_adaptatif_le_graphique_seul_suffit(self):
        """AMOT90 — quand retirer le seul graphique suffit, la page 1 garde
        ses prochaines étapes et la page 2 sa fiche d'installation."""
        from apps.ventes.quote_engine.commercial import equip
        essais = []

        class _Doc:
            def write_pdf(self):
                return b"%PDF"

        def _build(donnees):
            essais.append(donnees.get("_sans_graphiques"))
            return render.build_html(donnees)

        def _tient(html, _doc):
            return 'data-graphique="energie_mensuelle"' not in html

        d = renderer._augment(_data_ci())
        with patch.object(equip, "_tient", _tient):
            self.assertEqual(
                equip.pdf_adaptatif(d, _build, lambda _html: _Doc()),
                b"%PDF")
        # Les essais « page 1 gardée » (blocs des pages 2+) ne suffisent pas
        # ici ; le document livré ne retire QUE le graphique.
        self.assertIsNone(essais[0])
        self.assertEqual(essais[-1], frozenset({"energie_mensuelle"}))
        self.assertTrue(all(not (r & {"energie_mensuelle", "etapes"})
                            for r in essais[1:-1]))

    def test_rendu_adaptatif_page_2_longue_garde_le_graphique_page_1(self):
        """DEV-202611-0037 (13/11/2026) — une page de trop poussée par la
        page 2 : retirer la fiche d'installation de la page 2 suffit, la
        page 1 GARDE son énergie mois par mois et ses prochaines étapes."""
        from apps.ventes.quote_engine.commercial import equip
        essais = []

        class _Doc:
            pages = ["p1", "p2", "p3", "p4"]  # 4 pages pour 3 déclarées

            def write_pdf(self):
                return b"%PDF"

        def _build(donnees):
            essais.append(donnees.get("_sans_graphiques"))
            return render.build_html(donnees)

        def _tient(html, _doc):
            return 'data-graphique="installation"' not in html

        d = renderer._augment(_data_ci())
        self.assertIn('data-graphique="installation"', render.build_html(d))
        with patch.object(equip, "_tient", _tient):
            self.assertEqual(
                equip.pdf_adaptatif(d, _build, lambda _html: _Doc()),
                b"%PDF")
        self.assertIn("installation", essais[-1])
        # Aucun essai n'a retiré un bloc de la page 1.
        self.assertTrue(all(not (r or frozenset()) & {"energie_mensuelle",
                                                      "etapes"}
                            for r in essais))


class TestAmot91Hypotheses(SimpleTestCase):
    """AMOT91 — la page 3 commerciale porte le tableau « Hypothèses de
    l'estimation », chaque rangée lue sur ``synthese_ci`` (tarif et sa date,
    indexation, dégradation, horizon, entretien, onduleur, base de
    production, règle de dimensionnement D-CIQ-2)."""

    def setUp(self):
        # Le drapeau « règles d'avant » est une ContextVar posée sans être retirée :
        # un test antérieur du même processus la laissait vraie (PR 1725, shard 1).
        super().setUp()
        from apps.ventes.quote_engine.montants import poser_regles_origine
        poser_regles_origine(False)

    def _p3(self, data):
        return _texte_ci(_pages_ci(data)[3])

    def test_rangees_lues_sur_les_donnees_servies(self):
        data = _data_ci()
        p3 = self._p3(data)
        from apps.ventes.quote_engine.montants import fmt_centimes
        production = _ETUDE_CI["production"]
        argent = synthese_ci(_data_ci())["argent"]
        # CPDF5 — remplacement sur la base du tableau de flux (HT sauf TTC).
        remplacement = fmt_centimes(argent["remplacements"][0][
            "montant_ht_mad"]).replace("\u202f", " ")
        for rangee in (
                "Bases du calcul",
                "Prix du kWh Tarif ONEE BT publié (grille du 16/02/2025)",
                "Indexation du tarif 0 % / an", "Dégradation des panneaux",
                "Horizon 25 ans",
                "Entretien (O&M) non déduit des économies",
                f"Remplacement onduleur en année 11 {remplacement} MAD HT",
                f"Base de production {production['inclinaison_deg']}° "
                "d'inclinaison, plein sud"):
            with self.subTest(rangee=rangee):
                self.assertIn(rangee, p3)
        # CPDF5 — « Règle de dimensionnement » interne : non imprimée ;
        # compact : les montants de la couverture n'y sont pas répétés.
        self.assertNotIn("Règle de dimensionnement", p3)
        tableau = p3[p3.index("Bases du calcul"):]
        self.assertNotIn("Investissement", tableau)

    def test_om_souscrite_deduite(self):
        data = _data_ci()
        data["economie_ci"]["om"] = {"statut": "souscrit",
                                     "montant_mad_an": 12000.0,
                                     "source": "ligne O&M souscrite"}
        self.assertIn("Entretien (O&M) déduit des économies : 12 000,00 "
                      "MAD/an", self._p3(data))

    def test_calepinage_et_etude_d_une_autre_puissance(self):
        data = _data_ci()
        etude_ci = data["etude"]["etude_ci"]
        etude_ci["production"]["source"] = "calepinage"
        etude_ci["taille"]["retenue_kwc"] = 40  # ≠ 90 kWc servis
        p3 = self._p3(data)
        self.assertIn("Base de production production du calepinage retenu "
                      "pour votre toiture", p3)
        self.assertNotIn("Règle de dimensionnement", p3)

    def test_cede_sa_place_au_rendu_adaptatif(self):
        data = renderer._augment(_data_ci())
        p3 = render.build_html(dict(data, _sans_graphiques=True)).split(
            'class="page"')[3]
        self.assertNotIn("Bases du calcul", p3)
        self.assertIn('data-graphique="hypotheses"',
                      render.build_html(data).split('class="page"')[3])


class TestAmot92CouvertureProjet(SimpleTestCase):
    """AMOT92 — la couverture dit le PROJET du client : « Centrale solaire
    N kWc — raison sociale, ville », la catégorie en surtitre (plus en
    pastille), le téléphone mis en forme, « À l'attention de » omis quand
    c'est la société, le commercial nommé, les prochaines étapes et le QR
    de la proposition en ligne quand un lien de partage existe."""

    def _p1(self, data):
        return _pages_ci(data)[1]

    def _data(self, **surcharges):
        data = _data_ci()
        data.update(surcharges)
        return data

    def test_titre_arabe_segments_latins_isoles(self):
        """Arabe : « nom, ville » forment UN isolat bidirectionnel (U+2068 …
        U+2069) et le kWc un autre — la virgule reste entre le nom et la
        ville ; français et anglais sans isolat."""
        p1 = unescape(self._p1(self._data(langue_sortie="ar")))
        self.assertIn("\u2068Hôtel Atlas Riad SARL, Marrakech\u2069", p1)
        self.assertIn("\u206890\u2069", p1)
        for langue in ("fr", "en"):
            with self.subTest(langue=langue):
                p1 = unescape(self._p1(self._data(langue_sortie=langue)))
                self.assertNotIn("\u2068", p1)
                self.assertIn("Hôtel Atlas Riad SARL, Marrakech", p1)

    def test_titre_projet_et_categorie_en_surtitre(self):
        p1 = self._p1(self._data())
        texte = _texte_ci(p1)
        self.assertIn("Hôtel / Riad · Autoconsommation solaire commerciale "
                      "Centrale solaire 90 kWc — Hôtel Atlas Riad SARL, "
                      "Marrakech", texte)
        self.assertNotIn('class="c1c-tag"', p1)

    def test_raison_sociale_servie_prioritaire(self):
        data = self._data(entreprise_client={
            "raison_sociale": "Atlas Hospitality SA", "ice": "001234567000089"})
        self.assertIn("Centrale solaire 90 kWc — Atlas Hospitality SA, "
                      "Marrakech", _texte_ci(self._p1(data)))

    def test_telephone_mis_en_forme(self):
        from apps.ventes.quote_engine.ci.couverture import format_telephone
        for brut, attendu in (("212661234590", "+212 6 61 23 45 90"),
                              ("0661234590", "+212 6 61 23 45 90"),
                              ("+212 5 24 00 00 00", "+212 5 24 00 00 00"),
                              ("00212524000000", "+212 5 24 00 00 00"),
                              ("+33 1 23 45 67 89", "+33 1 23 45 67 89")):
            with self.subTest(brut=brut):
                self.assertEqual(format_telephone(brut), attendu)
        texte = _texte_ci(self._p1(self._data(client_phone="212661234590")))
        self.assertIn("+212 6 61 23 45 90", texte)
        self.assertNotIn("212661234590", texte)

    def test_a_l_attention_omis_quand_c_est_la_societe(self):
        meme = self._data(entreprise_client={
            "raison_sociale": "Pharmacie Phase", "interlocuteur":
            "Pharmacie Phase"})
        self.assertNotIn("À l'attention de", _texte_ci(self._p1(meme)))
        autre = self._data(entreprise_client={
            "raison_sociale": "Pharmacie Phase",
            "interlocuteur": "Youssef Benjelloun"})
        self.assertIn("À l'attention de Youssef Benjelloun",
                      _texte_ci(self._p1(autre)))

    def test_votre_interlocuteur_servi_jamais_invente(self):
        avec = self._data(seller={"nom": "Yassine Cherkaoui",
                                  "telephone": "0612345678"})
        self.assertIn("Votre interlocuteur : Yassine Cherkaoui · +212 6 12 34 "
                      "56 78", _texte_ci(self._p1(avec)))
        sans = self._data(seller={"nom": "", "telephone": "0522000000"})
        self.assertNotIn("Votre interlocuteur", _texte_ci(self._p1(sans)))

    @staticmethod
    def _sans_flux(data):
        for cle in ("flux_ht", "flux_ttc"):
            data["economie_ci"].pop(cle, None)
        return data

    def test_prochaines_etapes_et_qr_seulement_avec_un_lien(self):
        lien = "https://taqinor.ma/proposition/hotel-atlas/abcdEFGH1234"
        # Sans flux servi (aucune courbe du retour) : les étapes, comme avant.
        p1 = self._p1(self._sans_flux(self._data(links={"signer": lien})))
        texte = _texte_ci(p1)
        self.assertIn("Prochaines étapes 1 Visite technique de votre site 2 "
                      "Validation de l'offre définitive 3 Pose et mise en "
                      "service", texte)
        self.assertIn('alt="QR"', p1)
        self.assertIn("Votre proposition en ligne · taqinor.ma/proposition",
                      texte)
        self.assertNotIn("abcdEFGH1234", texte)
        # Le repli « /signer/<ref> » (jamais servi par le site) : aucun QR.
        p1_sans = self._p1(self._sans_flux(self._data(
            links={"signer": "taqinor.ma/signer/DEV-COM-DEMO"})))
        self.assertNotIn('alt="QR"', p1_sans)
        self.assertIn("Prochaines étapes", _texte_ci(p1_sans))

    def test_courbe_du_retour_remplace_les_etapes_le_qr_reste(self):
        """Lead nada (13/11/2026, Reda) — flux servi : la courbe du retour
        prend la place de « Prochaines étapes » (déjà en page 3) ; le QR de
        la proposition reste."""
        lien = "https://taqinor.ma/proposition/hotel-atlas/abcdEFGH1234"
        p1 = self._p1(self._data(links={"signer": lien}))
        texte = _texte_ci(p1)
        self.assertIn('data-graphique="courbe_cumul"', p1)
        self.assertIn("Votre retour sur investissement", texte)
        self.assertNotIn("Prochaines étapes", texte)
        self.assertIn('alt="QR"', p1)
        self.assertIn("Votre proposition en ligne · taqinor.ma/proposition",
                      texte)

    def test_industriel_titre_projet_et_etapes_cedables(self):
        from apps.ventes.quote_engine.industriel import render as i_render
        from apps.ventes.quote_engine.industriel import renderer as i_rend
        from apps.ventes.quote_engine.industriel import sample_data as i_s
        data = copy.deepcopy(i_s.build())
        data["seller"] = {"nom": "Nadia Sefrioui", "telephone": "0661234590"}
        p1 = i_render.build_html(i_rend._augment(data)).split(
            'class="page"')[1]
        texte = _texte_ci(p1)
        self.assertIn("Centrale solaire 250 kWc — Société Atlas Industrie "
                      "SARL, Fès", texte)
        self.assertIn("Réduire votre coût de l'énergie", texte)
        self.assertIn("Votre interlocuteur : Nadia Sefrioui · +212 6 61 23 "
                      "45 90", texte)
        self.assertIn('data-graphique="etapes"', p1)
        self.assertNotIn('class="i1-tag"', p1)
        sans = i_render.build_html(dict(i_rend._augment(data),
                                        _sans_graphiques=True))
        self.assertNotIn("Prochaines étapes", sans.split('class="page"')[1])


class TestAmot84UnitesCouverture(SimpleTestCase):
    """AMOT84 — la tuile « Puissance crête » des couvertures C&I dit son
    unité dans la langue du document : « kWp » en anglais (comme le titre),
    « kWc » en français, octet pour octet."""

    def _p1_industriel(self, langue=None):
        from apps.ventes.quote_engine.industriel import render as i_render
        from apps.ventes.quote_engine.industriel import renderer as i_rend
        from apps.ventes.quote_engine.industriel import sample_data as i_s
        data = copy.deepcopy(i_s.build())
        data["etude"] = dict(data["etude"], etude_ci=copy.deepcopy(_ETUDE_CI))
        if langue:
            data["langue_sortie"] = langue
        return i_render.build_html(i_rend._augment(
            etude_ci_au_kwc_servi(data))).split('class="page"')[1]

    def test_anglais_kwp(self):
        for p1 in (_pages_ci(_data_ci(langue="en"))[1],
                   self._p1_industriel("en")):
            texte = _texte_ci(p1)
            self.assertIn(" kWp", texte)
            self.assertNotIn("kWc", texte)
            self.assertNotIn("kWh/an", texte)

    def test_francais_inchange(self):
        for p1 in (_pages_ci(_data_ci())[1], self._p1_industriel()):
            self.assertIn("&nbsp;kWc", p1)
            self.assertNotIn("kWp", _texte_ci(p1))


class TestAmot93VotreInstallation(SimpleTestCase):
    """AMOT93 — « Votre installation en bref » sous le tableau de la page 2
    (commercial ET industriel) : modules (modèle, Wc, nombre, kWc),
    onduleurs (modèle × n, kW AC SEULEMENT quand la composition décrit les
    onduleurs du devis), type de pose et surface DÉCLARÉS."""

    def _fiche(self, html_page):
        debut = html_page.index('data-graphique="installation"')
        return _texte_ci(html_page[debut:html_page.index("</table>", debut)])

    def test_fiche_lue_sur_les_lignes_et_la_synthese(self):
        fiche = self._fiche(_pages_ci(_data_ci())[2])
        self.assertIn("Votre installation en bref", fiche)
        self.assertIn("Modules 127 × Panneau Jinko 710W · 710 Wc par module · "
                      "90 kWc au total", fiche)
        # Composition (50 kW) ≠ onduleur du devis (100 kW) : aucun kW AC.
        self.assertIn("Onduleurs 1 × Onduleur réseau Huawei 100kW Triphasé",
                      fiche)
        self.assertNotIn("kW AC", fiche)
        self.assertIn("Type de pose Toit plat — lesté", fiche)
        self.assertIn("Surface disponible (déclarée) 650 m²", fiche)

    def test_kw_ac_quand_la_composition_decrit_les_onduleurs_du_devis(self):
        data = _data_ci()
        data["all_items"][1]["designation"] = \
            "Onduleur réseau Huawei 50kW Triphasé"
        self.assertEqual(synthese_ci(data)["installation"]["onduleurs"],
                         [{"kw_ac": 50, "quantite": 1}])
        self.assertIn("1 × Onduleur réseau Huawei 50kW Triphasé · 50 kW AC "
                      "au total", self._fiche(_pages_ci(data)[2]))

    def test_un_disjoncteur_qui_nomme_son_onduleur_n_est_pas_un_onduleur(self):
        """Devis DEV-202611-0080 (19/11/2026) — la fiche listait « 1 ×
        Disjoncteur AC 32 A 4P — sortie Onduleur réseau… » parmi les
        onduleurs : un organe du tableau (``role_ci``) n'en est pas un."""
        data = _data_ci()
        data["all_items"][1]["designation"] = \
            "Onduleur réseau Huawei 50kW Triphasé"
        data["all_items"].append(dict(
            data["all_items"][1], role_ci="protection_ac", prix_unit_ht=700.0,
            designation="Disjoncteur AC 80 A 4P — sortie Onduleur réseau "
                        "Huawei 50kW Triphasé"))
        fiche = self._fiche(_pages_ci(data)[2])
        self.assertIn("1 × Onduleur réseau Huawei 50kW Triphasé", fiche)
        self.assertNotIn("Disjoncteur", fiche)

    def test_kw_ac_total_lu_tel_que_servi(self):
        """Le total AC vient de ``synthese_ci.installation.kw_ac_total``
        (servi une fois), imprimé tel quel ; un bloc sans ``kw_ac_total``
        n'imprime aucun total — le gabarit ne recalcule rien."""
        data = _data_ci()
        data["all_items"][1]["designation"] = (
            "Onduleur réseau Huawei 50kW Triphasé")
        self.assertEqual(synthese_ci(data)["installation"]["kw_ac_total"],
                         50)
        augmente = renderer._augment(data)
        installation = augmente["com_synthese"]["installation"]
        installation["kw_ac_total"] = 75
        fiche = self._fiche(render.build_html(augmente).split(
            'class="page"')[2])
        self.assertIn("75 kW AC au total", fiche)
        self.assertNotIn("50 kW AC", fiche)
        del installation["kw_ac_total"]
        fiche = self._fiche(render.build_html(augmente).split(
            'class="page"')[2])
        self.assertIn("1 × Onduleur réseau Huawei 50kW Triphasé", fiche)
        self.assertNotIn("kW AC", fiche)

    def test_industriel_et_cedable(self):
        from apps.ventes.quote_engine.industriel import render as i_render
        from apps.ventes.quote_engine.industriel import renderer as i_rend
        from apps.ventes.quote_engine.industriel import sample_data as i_s
        data = copy.deepcopy(i_s.build())
        data["etude"] = dict(data["etude"], etude_ci=copy.deepcopy(_ETUDE_CI))
        augmente = i_rend._augment(etude_ci_au_kwc_servi(data))
        p2 = i_render.build_html(augmente).split('class="page"')[2]
        self.assertIn("Modules 352 × Panneau Canadien Solar 710W",
                      self._fiche(p2))
        sans = i_render.build_html(dict(augmente, _sans_graphiques=True))
        self.assertNotIn("Votre installation en bref",
                         sans.split('class="page"')[2])


class TestAmot95BaseDeclaree(SimpleTestCase):
    """AMOT95 — base « deux » (TVA récupérable non déclarée) : l'économie de
    l'année 1 HT ET la TTC servie, chacune étiquetée, sur la couverture et la
    page énergie ; la mention TVA de la page 1 dit le statut déclaré."""

    TTC = "soit 118 717 MAD TTC"

    def _industriel(self, base="deux", **drapeaux):
        from apps.ventes.quote_engine.industriel import render as i_render
        from apps.ventes.quote_engine.industriel import renderer as i_rend
        from apps.ventes.quote_engine.industriel import sample_data as i_s
        data = dict(copy.deepcopy(i_s.build()), **drapeaux)
        data["totaux_all"] = {"ht_brut": 533333.0, "remise": 0,
                              "ht_net": 533333.0, "tva": 106667.0,
                              "ttc": 640000.0}
        data["etude"] = dict(data["etude"], etude_ci=copy.deepcopy(_ETUDE_CI))
        economie = copy.deepcopy(_ECONOMIE_CI)
        economie["base"] = base
        data["economie_ci"] = economie_ci_publique(economie)
        return i_render.build_html(i_rend._augment(
            etude_ci_au_kwc_servi(data))).split('class="page"')

    def test_commercial_couverture_ht_et_ttc(self):
        self.assertEqual(_ECONOMIE_CI["base"], "deux")
        p1 = _texte_ci(_pages_ci(_data_ci())[1])
        self.assertIn("Économies estimées / an (HT)", p1)
        self.assertIn(self.TTC, p1)
        # CPDF5 — « TVA récupérable non déclarée » est une réserve interne :
        # le HT et le TTC servis suffisent.
        self.assertNotIn("TVA récupérable non déclarée", p1)
        self.assertNotIn("selon votre régime", p1)

    def test_tva_inconnue_mise_en_avant_en_une_seule_base(self):
        """R92-16 — investissement TTC en avant : l'économie l'est aussi, la HT
        servie à côté ; sans le drapeau (devis envoyé), la couverture d'avant."""
        data = dict(_data_ci(), mise_en_avant_meme_base=True)
        p1 = _texte_ci(_pages_ci(data)[1])
        self.assertIn("Économies estimées / an (TTC)", p1)
        ht = chiffres_cles(synthese_ci(_data_ci()))["economie_annuelle_mad"]
        self.assertIn(f"soit {round(ht):,} MAD HT".replace(",", " "), p1)
        self.assertNotIn("Économies estimées / an (HT)", p1)
        self.assertNotIn(self.TTC, p1)

    def test_tva_inconnue_industriel_et_une_page_meme_base(self):
        """R92-16 — page finance industrielle et une-page C&I : TTC en avant,
        HT servie à côté ; sans le drapeau, la présentation d'avant."""
        from apps.ventes.quote_engine.ci import onepage
        from apps.ventes.quote_engine.residential.theme import fmt
        finance = _texte_ci("".join(self._industriel(
            mise_en_avant_meme_base=True)[2:]))
        self.assertIn("(TTC)", finance)
        self.assertIn("MAD HT", finance)
        self.assertNotIn(self.TTC, finance)
        mots = {"ci_soit": "soit", "ci_ttc": "TTC", "ci_ht": "HT"}
        data = dict(_data_ci(), mise_en_avant_meme_base=True)
        chiffres = onepage.lire_synthese(data, "commercial")[1]
        base, soit, montant = onepage.economie_en_avant(chiffres, fmt, mots.get)
        self.assertEqual((base, _texte_ci(montant)), ("TTC", "118 717"))
        ht = f"{round(chiffres['economie_annuelle_mad']):,}".replace(",", " ")
        self.assertIn(f"soit {ht} MAD HT", _texte_ci(soit))
        avant = onepage.lire_synthese(_data_ci(), "commercial")[1]
        base, soit, montant = onepage.economie_en_avant(avant, fmt, mots.get)
        self.assertEqual((base, _texte_ci(montant)), ("HT", ht))
        self.assertIn(self.TTC, _texte_ci(soit))

    def test_industriel_couverture_et_page_energie(self):
        pages = self._industriel()
        self.assertIn(self.TTC, _texte_ci(pages[1]))
        self.assertIn(self.TTC, _texte_ci("".join(pages[2:])))
        sans = self._industriel("ht")
        self.assertNotIn(self.TTC, _texte_ci("".join(sans)))
        self.assertIn("TVA récupérable déclarée : économies en HT.",
                      _texte_ci(sans[1]))

    def test_une_page_ttc_servie(self):
        from apps.ventes.quote_engine.ci import onepage
        from apps.ventes.quote_engine.residential.theme import fmt
        chiffres = chiffres_cles(synthese_ci(_data_ci()))
        self.assertEqual(chiffres["economie_annuelle_ttc_mad"], 118717.39)
        mots = {"ci_soit": "soit", "ci_ttc": "TTC"}
        self.assertIn("118 717 MAD TTC",
                      onepage.economie_ttc(chiffres, fmt, mots.get))
        self.assertEqual(onepage.economie_ttc(
            dict(chiffres, economie_annuelle_ttc_mad=None), fmt, str), "")

    def test_une_page_moitie_vers_le_haut(self):
        """AMOT126 (C-AMOT-VER4-040) — l'argent entier du une-page C&I passe
        par ``fmt_dirhams`` : 98 930,50 HT / 118 716,50 TTC ⇒ « 98 931 » et
        « soit 118 717 MAD TTC » comme la couverture ; anglais « , » ; devis
        avant le niveau 12 (``regles_0411_historique``) : 98 930 / 118 716.
        Mutant : remettre ``fnum`` ⇒ échec."""
        from apps.ventes.quote_engine import generate_devis_premium as legacy
        from apps.ventes.quote_engine.ci import onepage
        from apps.ventes.quote_engine.montants import format_langue, poser_regles_du_rendu
        mots = {"ci_soit": "soit", "ci_ttc": "TTC"}
        chiffres = {"economie_annuelle_ttc_mad": 118716.5}
        self.addCleanup(poser_regles_du_rendu, {})
        poser_regles_du_rendu({})
        self.assertEqual(onepage.argent(98930.5, legacy.fnum), "98\u202f931")
        self.assertIn("soit 118\u202f717 MAD TTC", onepage.economie_ttc(chiffres, legacy.fnum, mots.get))
        with format_langue({"langue_sortie": "en", "mode_installation": "commercial"}):
            self.assertEqual(onepage.argent(98930.5, legacy.fnum), "98,931")
        poser_regles_du_rendu({"regles_0411_historique": True})
        self.assertEqual(onepage.argent(98930.5, legacy.fnum), "98\u202f930")
        self.assertIn("soit 118\u202f716 MAD TTC", onepage.economie_ttc(chiffres, legacy.fnum, mots.get))

    def test_deux_options_cartes_ht_et_ttc(self):
        """AMOT115 (C-AMOT-VER-030) — base « deux », deux options : chaque
        carte imprime la TTC servie sous la HT ; base ht/ttc ou drapeau
        ``regles_ecarts_0111_historique`` : les cartes d'avant le niveau 9."""
        import html as _h
        import re
        from apps.ventes.quote_engine.ci import options_cote
        from apps.ventes.quote_engine.residential.theme import fmt

        def cartes(cle, base="deux", **extra):
            synthese = {
                "argent": {"base": base, "economie_annee1": {
                    "total_mad": 98931.16, "total_mad_ttc": 118717.39},
                    "indicateurs": {"retour_ans": 5.4}},
                "option_batterie": {"totaux": {"ht_net": 700000.0, "ttc": 840000.0},
                                    "valeur_chiffree": {"economie_annuelle_mad": 20000.0,
                                                        "retour_simple_ans": 9.1}}}
            ch = chiffres_cles(synthese)
            d = {"langue_sortie": "fr", "option_servie": "sans", f"{cle}_synthese": synthese,
                 f"{cle}_economies": ch["economie_annuelle_mad"],
                 f"{cle}_economie_base": ch["base_economie"], f"{cle}_payback": 5.4,
                 f"{cle}_kwc": 100.0, "puissance_kwc_avec": 100.0,
                 "totaux_all": {"ht_net": 533333.0, "ttc": 640000.0},
                 "etude": {"etude_ci": {"option_avec": {"economie_ci": {"economie_annee1": {
                     "total_mad": 20000.0, "total_mad_ttc": 24000.0}}}}}, **extra}
            brut = options_cote.cartes_options(d, cle, "c1c", fmt, fmt, 640000.0)
            texte = re.sub(r"\s+", " ", _h.unescape(re.sub(r"<[^>]+>", " ", brut)).replace("\xa0", " "))
            return texte.split("Avec batterie")

        for cle in ("com", "ind"):
            with self.subTest(cle=cle):
                sans, avec = cartes(cle)
                self.assertIn(self.TTC, sans)
                self.assertIn("soit 24 000 MAD TTC", avec)
                for base in ("ht", "ttc"):
                    self.assertNotIn("soit", " ".join(cartes(cle, base)))
                self.assertNotIn("soit", " ".join(cartes(cle, regles_ecarts_0111_historique=True)))

    def test_base_ttc_carte_avec_en_ttc(self):
        """AMOT123 (C-AMOT-VER4-030) — base « ttc », deux options : la carte
        Avec et la phrase de l'option impriment l'économie TTC (24 000), la
        valeur chiffrée sert ``economie_annuelle_ttc_mad`` ; base ht/deux et
        drapeau ``regles_0411_historique`` : rendu d'hier. Mutant : « HT » en
        dur dans ``lignes_avec`` ⇒ échec."""
        import html as _h
        import re
        from apps.ventes.quote_engine.ci import options_cote
        from apps.ventes.quote_engine.ci.mentions import valeur_option_avec
        from apps.ventes.quote_engine.residential.theme import fmt
        option_avec = {"economie_annuelle_mad": 20000.0, "retour_simple_ans": 9.1,
                       "bilan": {"batterie": {"capacite_utile_kwh": 100.0, "restitue_kwh_an": 30000}},
                       "economie_ci": {"economie_annee1": {"total_mad": 20000.0, "total_mad_ttc": 24000.0}}}

        def carte_avec(base, **extra):
            synthese = {
                "argent": {"base": base, "economie_annee1": {
                    "total_mad": 98931.16, "total_mad_ttc": 118717.39},
                    "indicateurs": {"retour_ans": 5.4}},
                "option_batterie": {"totaux": {"ht_net": 700000.0, "ttc": 840000.0},
                                    "valeur_chiffree": {"economie_annuelle_mad": 20000.0,
                                                        "retour_simple_ans": 9.1}}}
            ch = chiffres_cles(synthese)
            d = {"langue_sortie": "fr", "option_servie": "sans", "com_synthese": synthese,
                 "com_economies": ch["economie_annuelle_mad"],
                 "com_economie_base": ch["base_economie"], "com_payback": 5.4,
                 "com_kwc": 100.0, "puissance_kwc_avec": 100.0,
                 "totaux_all": {"ht_net": 533333.0, "ttc": 640000.0},
                 "etude": {"etude_ci": {"option_avec": option_avec}}, **extra}
            brut = options_cote.cartes_options(d, "com", "c1c", fmt, fmt, 640000.0)
            texte = re.sub(r"\s+", " ", _h.unescape(re.sub(r"<[^>]+>", " ", brut)).replace("\xa0", " "))
            return texte.split("Avec batterie", 1)[1]

        avec = carte_avec("ttc")
        self.assertIn("24 000 MAD TTC", avec)
        self.assertNotIn("20 000 MAD HT", avec)
        self.assertIn("20 000 MAD HT", carte_avec("ttc", regles_0411_historique=True))
        self.assertIn("20 000 MAD HT", carte_avec("ht"))
        self.assertIn("20 000 MAD", carte_avec("deux"))

        def valeur(base, **extra):
            return valeur_option_avec({"economie_ci": {"base": base},
                                       "etude": {"etude_ci": {"option_avec": option_avec}}, **extra})

        v = valeur("ttc")
        self.assertEqual(v["economie_annuelle_ttc_mad"], 24000.0)
        self.assertEqual(v["economie_annuelle_mad"], 20000.0)
        self.assertIn("24 000 MAD TTC", v["textes"]["fr"])
        self.assertIn("24,000 MAD incl. VAT", v["textes"]["en"])
        for hier in (valeur("deux"), valeur("ht"), valeur("ttc", regles_0411_historique=True)):
            self.assertNotIn("economie_annuelle_ttc_mad", hier)
            self.assertIn("20 000 MAD HT", hier["textes"]["fr"])

    def test_base_ttc_bloc_option_avec_en_ttc(self):
        """AMOT129 (C-AMOT-VER5-123) — base « ttc », deux options : le bloc
        « Option avec batterie » de la page équipements imprime « Économie
        annuelle TTC » et 24 000 MAD (la valeur servie), comme la carte ;
        bases « ht » / « deux » et ``regles_0411_historique`` : la ligne HT
        d'hier. Mutant : relire ``economie_annuelle_mad`` en dur ⇒ échec."""
        import html as _h
        import re
        from apps.ventes.quote_engine.ci.blocs import bloc_option_avec
        from apps.ventes.quote_engine.residential.theme import fmt
        option_avec = {"economie_annuelle_mad": 20000.0, "retour_simple_ans": 9.1,
                       "bilan": {"batterie": {"capacite_utile_kwh": 100.0, "restitue_kwh_an": 30000}},
                       "economie_ci": {"economie_annee1": {"total_mad": 20000.0, "total_mad_ttc": 24000.0}}}

        def bloc(base, **extra):
            d = {"langue_sortie": "fr", "economie_ci": {"base": base}, "all_items": [],
                 "option_batterie": {"totaux": {"ht_net": 700000.0, "tva": 140000.0, "ttc": 840000.0},
                                     "lignes": []},
                 "etude": {"etude_ci": {"option_avec": option_avec}}, **extra}
            brut = bloc_option_avec(d, lambda cle, fr: fr, fmt, ("#000", "#111", "#222", "#333"))
            texte = _h.unescape(re.sub(r"<[^>]+>", " ", brut))
            return re.sub(r"\s+", " ", texte.replace("\xa0", " ").replace(" ", " "))

        ttc = bloc("ttc")
        self.assertIn("Économie annuelle TTC 24 000 MAD", ttc)
        self.assertNotIn("Économie annuelle HT", ttc)
        for hier in (bloc("ht"), bloc("deux"), bloc("ttc", regles_0411_historique=True)):
            self.assertIn("Économie annuelle HT 20 000 MAD", hier)
            self.assertNotIn("24 000", hier)

    def test_anglais(self):
        p1 = _texte_ci(_pages_ci(_data_ci(langue="en"))[1])
        self.assertNotIn("Recoverable VAT not declared", p1)  # CPDF5
        self.assertIn("i.e. 118,717 MAD incl. VAT", p1)


class TestT4X6002ProductionParOption(SimpleTestCase):
    """T4-X6-002 — deux options de TAILLES différentes (35,03 / 36,47 kWc) :
    chaque carte porte SA production (offre sans : ``com_production`` ;
    option avec : ``etude_ci.option_avec.bilan.production_kwh``) et la tuile
    unique « Production annuelle » n'est plus imprimée comme si elle valait
    pour les deux. Niveau de règles 15 (``regles_pose_reelle``) seulement ;
    tailles égales ou niveau 14 : la couverture d'hier."""

    def _d(self, kwc_avec=36.47, **extra):
        synthese = {"argent": {"base": "ht"},
                    "option_batterie": {"totaux": {"ht_net": 700000.0, "ttc": 840000.0},
                                        "valeur_chiffree": {"retour_simple_ans": 9.1}}}
        d = {"langue_sortie": "fr", "option_servie": "sans", "com_synthese": synthese,
             "com_kwc": 35.03, "puissance_kwc_avec": kwc_avec, "com_production": 55780.4,
             "totaux_all": {"ht_net": 533333.0, "ttc": 640000.0},
             "etude": {"etude_ci": {"option_avec": {"bilan": {"production_kwh": 56601.2}}}}}
        d.update(extra)
        return d

    def _cartes(self, d):
        import html as _h
        from apps.ventes.quote_engine.ci import options_cote
        from apps.ventes.quote_engine.residential.theme import fmt
        brut = options_cote.cartes_options(d, "com", "c1c", fmt, fmt, 640000.0)
        texte = re.sub(r"\s+", " ", _h.unescape(re.sub(r"<[^>]+>", " ", brut))
                       .replace("\xa0", " ").replace("\u202f", " "))
        return texte.split("Avec batterie", 1), brut

    def test_niveau_15_chaque_carte_sa_production(self):
        from apps.ventes.quote_engine.ci import options_cote
        d = self._d(regles_pose_reelle=True)
        (sans, avec), brut = self._cartes(d)
        self.assertIn("Production annuelle 55 780 kWh/an", sans)
        self.assertIn("Production annuelle 56 601 kWh/an", avec)
        self.assertNotIn("56 601", sans)
        self.assertEqual(brut.count('data-figure="production_annuelle_kwh"'), 1)
        self.assertTrue(options_cote.production_par_option(d, "com"))

    def test_niveau_14_ou_tailles_egales_rien_ne_change(self):
        from apps.ventes.quote_engine.ci import options_cote
        for d in (self._d(), self._d(kwc_avec=35.03, regles_pose_reelle=True)):
            with self.subTest(d=d.get("puissance_kwc_avec")):
                (sans, avec), _brut = self._cartes(d)
                self.assertNotIn("Production annuelle", sans + avec)
                self.assertFalse(options_cote.production_par_option(d, "com"))

    def test_production_avec_absente_aucune_ligne(self):
        from apps.ventes.quote_engine.ci import options_cote
        d = self._d(regles_pose_reelle=True, etude={"etude_ci": {"option_avec": {}}})
        (sans, avec), _brut = self._cartes(d)
        self.assertNotIn("Production annuelle", sans + avec)
        self.assertFalse(options_cote.production_par_option(d, "com"))


class TestAmot97ScenarioPrudent(SimpleTestCase):
    """AMOT97 (D-ACI-15=a) — les sensibilités restent SERVIES
    (``argent.sensibilites``) ; CPDF5 (décision prise pour le fondateur, à
    revoir : la règle du 26/10 « aucune incertitude imprimée » prime) — la
    ligne « scénario prudent : retour ≈ N ans » n'est plus imprimée."""

    def _data(self, sensibilites, langue=None):
        data = _data_ci(langue=langue)
        data["economie_ci"]["sensibilites"] = sensibilites
        return data

    def test_ligne_prudente_lue_sur_les_scenarios_servis(self):
        p1 = _texte_ci(_pages_ci(self._data([
            {"cle": "production", "variation_pct": -7.7, "source": "P90",
             "retour_ans": 4, "tri_pct": 30.0},
            {"cle": "degradation", "variation_pct": 0.75, "source": "D-ACI-15",
             "retour_ans": 5, "tri_pct": 28.0}]))[1])
        self.assertNotIn("scénario prudent", p1)
        self.assertNotIn("≈ 5 ans", p1)
        self.assertNotIn("≈ 4 ans", p1)

    def test_sans_scenario_chiffre_aucune_ligne(self):
        for sensibilites in ([], [{"cle": "production", "variation_pct": -7.7,
                                   "source": "P90", "retour_ans": None,
                                   "motif": "non chiffré"}]):
            with self.subTest(sensibilites=sensibilites):
                p1 = _texte_ci(_pages_ci(self._data(sensibilites))[1])
                self.assertNotIn("scénario prudent", p1)

    def test_anglais(self):
        p1 = _texte_ci(_pages_ci(self._data([
            {"cle": "production", "variation_pct": -7.7, "source": "P90",
             "retour_ans": 6, "tri_pct": 20.0}], langue="en"))[1])
        self.assertNotIn("cautious scenario", p1)


class TestAmot98TarifSurDemande(SimpleTestCase):
    """AMOT98 (D-ACI-17=a) — l'option O&M sans prix s'imprime « tarif sur
    demande » (fr/en/ar) sur le document ; le statut servi reste l'alerte
    interne « tarif à renseigner » (l'ERP la garde)."""

    def test_trois_langues(self):
        attendus = {None: "tarif sur demande", "en": "price on request",
                    "ar": "السعر عند الطلب"}
        for langue, attendu in attendus.items():
            with self.subTest(langue=langue):
                data = _data_ci(langue=langue)
                self.assertEqual(synthese_ci(data)["services"]["om_option"][
                    "statut"], "tarif_a_renseigner")
                html = "".join(_pages_ci(data))
                self.assertIn(attendu, html)
                for interne in ("prix à renseigner", "price to be set",
                                "السعر في انتظار التحديد"):
                    self.assertNotIn(interne, html)


class TestAmot100Co2Evite(SimpleTestCase):
    """AMOT100 (D-ACI-19=a) — « CO₂ évité » SEULEMENT sur le facteur réseau
    réglé par la société (valeur + source) : kWh autoconsommés + injectés
    valorisés du bilan × facteur, servis par ``synthese_ci`` et imprimés avec
    la source ; facteur vide ⇒ aucune mention (CIQ344 pour ce cas)."""

    FACTEUR = {"g_kwh": 700.5, "source": "Inventaire réseau exemple 2025",
               "date": "2026-01-15"}

    def _data(self, facteur=None, langue=None):
        data = _data_ci(langue=langue)
        if facteur is not None:
            data["facteur_co2_reseau"] = facteur
        return data

    def test_facteur_regle_tuile_servie_avec_sa_source(self):
        data = self._data(dict(self.FACTEUR))
        bilan = data["etude"]["etude_ci"]["bilan"]
        kwh = bilan["autoconso_kwh"] + (bilan.get("injecte_valorise_kwh") or 0)
        co2 = synthese_ci(data)["decarbonation"]["co2_evite"]
        self.assertEqual(co2["t_an"], round(kwh * 700.5 / 1e6, 1))
        self.assertEqual(co2["source"], self.FACTEUR["source"])
        p1 = _texte_ci(_pages_ci(data)[1])
        self.assertIn(f"≈ {co2['t_an']:g} t".replace(".", ","), p1)
        self.assertIn("CO₂ évité / an", p1)
        self.assertIn("facteur réseau 700,5 gCO₂/kWh — Inventaire réseau "
                      "exemple 2025", p1)

    def test_sans_facteur_ou_sans_source_aucune_mention(self):
        for facteur in (None, dict(self.FACTEUR, source=""),
                        dict(self.FACTEUR, g_kwh=None)):
            with self.subTest(facteur=facteur):
                data = self._data(facteur)
                self.assertNotIn("decarbonation", synthese_ci(data))
                html = "".join(_pages_ci(data))
                self.assertNotIn("CO₂ évité", html)
                self.assertNotIn("gCO₂", html)

    def test_industriel_tuile_servie(self):
        from apps.ventes.quote_engine.industriel import render as i_render
        from apps.ventes.quote_engine.industriel import renderer as i_rend
        from apps.ventes.quote_engine.industriel import sample_data as i_s
        data = copy.deepcopy(i_s.build())
        data["etude"] = dict(data["etude"], etude_ci=copy.deepcopy(_ETUDE_CI))
        data["facteur_co2_reseau"] = dict(self.FACTEUR)
        data = etude_ci_au_kwc_servi(data)
        synthese = synthese_ci(data)
        self.assertEqual(set(synthese["decarbonation"]),
                         {"cbam", "textes", "co2_evite"})
        p1 = i_render.build_html(i_rend._augment(data)).split(
            'class="page"')[1]
        self.assertIn("CO₂ évité / an", _texte_ci(p1))

    def test_anglais(self):
        p1 = _texte_ci(_pages_ci(self._data(dict(self.FACTEUR),
                                            langue="en"))[1])
        self.assertIn("CO₂ avoided / yr", p1)
        self.assertIn("grid factor", p1)

    def test_regles_d_origine_jamais_de_facteur(self):
        from types import SimpleNamespace

        from apps.ventes.quote_engine import reglages_societe
        for regles, attendu in ((1, False), (2, True)):
            with self.subTest(regles=regles), patch.object(
                    reglages_societe, "facteur_co2_societe",
                    return_value=dict(self.FACTEUR)):
                data = {}
                reglages_societe.poser_services_ci(
                    data, ([], None), SimpleNamespace(regles_calcul=regles))
                self.assertEqual("facteur_co2_reseau" in data, attendu)
