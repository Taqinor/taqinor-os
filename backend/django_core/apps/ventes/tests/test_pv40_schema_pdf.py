"""PV40 — le schéma unifilaire en PDF (``?format=pdf``).

Deux garanties :

* le PDF sort du service de rendu PARTAGÉ ``core.pdf.render_pdf`` (ARC11) —
  jamais d'appel direct à WeasyPrint dans l'app, jamais le moteur de devis
  premium (règle #4) ; le mock porte donc sur ``core.pdf.render_pdf`` ;
* la planche prend le format A4/A3 PAYSAGE que le schéma se donne lui-même
  (largeur déclarée dans son ``viewBox``) ;
* fondateur 03/12/2026 — ``?destinataire=client`` rend le schéma de la PAGE
  du client (mêmes options, même niveau de détail) en un fichier à lui
  envoyer : une planche par option, l'en-tête de la société, aucun montant.

Run :
    DB_NAME=erp_ventes python manage.py test \
        apps.ventes.tests.test_pv40_schema_pdf -v 2
"""
import json
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes import diagram_views as dv
from apps.ventes.models import Devis, LigneDevis, ShareLink
from authentication.models import Company
from core.electrique.schema import FORMAT_A3_PAYSAGE, FORMAT_A4_PAYSAGE

User = get_user_model()

_FAUX_PDF = b'%PDF-1.4 faux'

#: Enveloppes RÉELLES du contrat de la page du client : ``exemple`` porte les
#: deux options, ``exemple_standard`` la seule option avec batterie.
_CONTRAT = json.loads(
    (Path(__file__).resolve().parents[1] / 'contract_samples'
     / 'schema_electrique.json').read_text(encoding='utf-8'))
_DEUX_OPTIONS = _CONTRAT['exemple']['schema_electrique']
_UNE_OPTION = _CONTRAT['exemple_standard']['schema_electrique']
_PAGE = 'apps.ventes.diagram_views.schema_electrique_de_la_page'


class FormatDePlancheTest(SimpleTestCase):
    """Le format de page suit la taille que le schéma se donne."""

    def test_brouillon_v1_tient_en_a4_paysage(self):
        from apps.ventes.single_line_diagram import build_single_line_svg
        svg = build_single_line_svg({"n_panneaux": 24})
        self.assertEqual(dv._largeur_svg(svg), 980.0)
        self.assertEqual(dv._format_planche(svg), "A4 landscape")

    def test_planche_du_noyau_a4(self):
        svg = '<svg viewBox="0 0 %s %s"></svg>' % FORMAT_A4_PAYSAGE
        self.assertEqual(dv._format_planche(svg), "A4 landscape")

    def test_planche_du_noyau_a3(self):
        svg = '<svg viewBox="0 0 %s %s"></svg>' % FORMAT_A3_PAYSAGE
        self.assertEqual(dv._format_planche(svg), "A3 landscape")

    def test_largeur_repli_sur_attribut_width(self):
        self.assertEqual(dv._largeur_svg('<svg width="1400" height="900">'),
                         1400.0)
        self.assertEqual(dv._largeur_svg(''), 0.0)
        self.assertEqual(dv._format_planche(''), "A4 landscape")

    def test_enveloppe_html_porte_le_format_et_le_svg(self):
        html = dv._pdf_html('<svg viewBox="0 0 980 260"><g/></svg>')
        self.assertIn("@page { size: A4 landscape; margin: 8mm; }", html)
        self.assertIn('<svg viewBox="0 0 980 260"><g/></svg>', html)
        # Pas de double échappement du littéral CSS 100%.
        self.assertIn("width: 100%;", html)


class SchemaPdfEndpointTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom="Acme", slug="pv40-acme")
        self.other = Company.objects.create(nom="Autre", slug="pv40-autre")
        self.user = User.objects.create_user(
            username="pv40_vendeur", password="x",
            role_legacy="responsable", company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.crm_client = Client.objects.create(
            company=self.company, nom="Client PV40", email="pv40@example.com")

    def _make_devis(self, company):
        devis = Devis.objects.create(
            company=company, reference="DV-PV40/1", client=self.crm_client,
            etude_params={"phases": 3, "injection": True})
        panneau = Produit.objects.create(
            company=company, nom="Panneau PV 550W mono",
            sku="PV40-PV-%s" % company.id, prix_vente=Decimal("1000"),
            prix_achat=Decimal("1"), quantite_stock=100)
        LigneDevis.objects.create(
            devis=devis, produit=panneau, designation="Panneau PV 550W mono",
            quantite=20, prix_unitaire=Decimal("1000"))
        return devis

    def test_post_format_pdf_returns_pdf_bytes(self):
        with mock.patch('core.pdf.render_pdf',
                        return_value=_FAUX_PDF) as rendu:
            resp = self.api.post(
                "/api/django/ventes/schema-unifilaire/?format=pdf",
                {"n_panneaux": 12, "puissance_panneau_wc": 550},
                format="json")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp["Content-Type"], "application/pdf")
        self.assertEqual(resp.content, _FAUX_PDF)
        self.assertIn("schema-unifilaire.pdf", resp["Content-Disposition"])
        # Le rendu passe par le service PARTAGÉ, avec du HTML (pas un template).
        html = rendu.call_args.kwargs["html"]
        self.assertIn("@page { size: A4 landscape", html)
        self.assertIn("<svg", html)

    def test_get_devis_format_pdf(self):
        devis = self._make_devis(self.company)
        with mock.patch('core.pdf.render_pdf', return_value=_FAUX_PDF):
            resp = self.api.get(
                "/api/django/ventes/devis/%s/schema-unifilaire/?format=pdf"
                % devis.id)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp["Content-Type"], "application/pdf")
        self.assertEqual(resp.content, _FAUX_PDF)
        # Le nom de fichier est assaini (« / » de la référence).
        self.assertIn("schema-unifilaire-DV-PV40-1.pdf",
                      resp["Content-Disposition"])

    def test_pdf_scope_societe(self):
        devis = self._make_devis(self.other)
        with mock.patch('core.pdf.render_pdf', return_value=_FAUX_PDF):
            resp = self.api.get(
                "/api/django/ventes/devis/%s/schema-unifilaire/?format=pdf"
                % devis.id)
        self.assertEqual(resp.status_code, 404)
        # ENF11 — l'erreur sort en JSON (pas les noms de clés en
        # ``application/pdf``), comme le contrat le déclare.
        self.assertIn("application/json", resp["Content-Type"])
        self.assertIn("detail", resp.json())

    def test_pdf_ne_contient_aucun_prix(self):
        devis = self._make_devis(self.company)
        capture = {}

        def _faux_rendu(*args, **kwargs):
            capture["html"] = kwargs.get("html", "")
            return _FAUX_PDF

        with mock.patch('core.pdf.render_pdf', side_effect=_faux_rendu):
            self.api.get(
                "/api/django/ventes/devis/%s/schema-unifilaire/?format=pdf"
                % devis.id)
        self.assertNotIn("1000", capture["html"])
        self.assertNotIn("prix", capture["html"].lower())

    def test_svg_et_json_inchanges(self):
        devis = self._make_devis(self.company)
        svg = self.api.get(
            "/api/django/ventes/devis/%s/schema-unifilaire/" % devis.id)
        self.assertIn("image/svg+xml", svg["Content-Type"])
        js = self.api.get(
            "/api/django/ventes/devis/%s/schema-unifilaire/?format=json"
            % devis.id)
        self.assertEqual(js.data["params"]["n_panneaux"], 20)

    # --- fondateur 03/12/2026 : le schéma de la page du client, en fichier ----

    def _client_url(self, devis, format_demande="pdf"):
        return ("/api/django/ventes/devis/%s/schema-unifilaire/"
                "?destinataire=client&format=%s" % (devis.id, format_demande))

    def test_client_pdf_une_planche_par_option_de_la_page(self):
        devis = self._make_devis(self.company)
        with mock.patch(_PAGE, return_value=_DEUX_OPTIONS), \
                mock.patch('core.pdf.render_pdf',
                           return_value=_FAUX_PDF) as rendu:
            resp = self.api.get(self._client_url(devis))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp["Content-Type"], "application/pdf")
        self.assertEqual(resp.content, _FAUX_PDF)
        # Un fichier à envoyer : pièce jointe, nom lisible, référence assainie.
        self.assertEqual(
            resp["Content-Disposition"],
            'attachment; filename="schema-electrique-DV-PV40-1.pdf"')
        html = rendu.call_args.kwargs["html"]
        self.assertIn("@page { size: A4 landscape; margin: 10mm; }", html)
        self.assertEqual(html.count('<section class="planche">'), 2)
        self.assertEqual(html.count("<svg"), 2)
        self.assertIn("Devis DV-PV40/1", html)
        self.assertIn("Client PV40", html)
        self.assertLess(html.index("Option sans batterie"),
                        html.index("Option avec batterie"))
        # Le dessin en blocs de la page (l'onduleur de l'option y est nommé),
        # jamais l'ancien croquis à cinq blocs de ``?format=pdf`` seul.
        self.assertIn("Deye SUN-20K-SG05LP3", html)
        self.assertIn("Acme", html)                     # l'en-tête de la société
        self.assertNotIn("prix", html.lower())
        self.assertNotIn("1000", html.split("<body>")[1].split("<svg")[0])

    def test_client_pdf_une_seule_option_sans_mention_d_option(self):
        devis = self._make_devis(self.company)
        with mock.patch(_PAGE, return_value=_UNE_OPTION), \
                mock.patch('core.pdf.render_pdf',
                           return_value=_FAUX_PDF) as rendu:
            resp = self.api.get(self._client_url(devis))
        self.assertEqual(resp.status_code, 200)
        html = rendu.call_args.kwargs["html"]
        self.assertEqual(html.count('<section class="planche">'), 1)
        self.assertNotIn("Option avec batterie", html)
        self.assertNotIn("Option sans batterie", html)

    def test_client_le_lien_que_le_client_tient_donne_le_niveau(self):
        """Le lien non révoqué qui expire le plus tard (``ShareLink.for_devis``),
        jamais un lien révoqué ; aucun lien n'est créé par la lecture."""
        from datetime import timedelta
        from django.utils import timezone
        devis = self._make_devis(self.company)
        with mock.patch(_PAGE, return_value=_UNE_OPTION) as page, \
                mock.patch('core.pdf.render_pdf', return_value=_FAUX_PDF):
            self.api.get(self._client_url(devis))
            self.assertIsNone(page.call_args.args[1])        # jamais envoyé
            self.assertFalse(ShareLink.objects.filter(devis=devis).exists())
            tenu = ShareLink.objects.create(
                company=self.company, devis=devis,
                niveau=ShareLink.NIVEAU_CONFIANCE)
            ShareLink.objects.create(
                company=self.company, devis=devis,
                expires_at=timezone.now() + timedelta(days=900),
                revoque_le=timezone.now())
            self.api.get(self._client_url(devis))
        self.assertEqual(page.call_args.args[0].pk, devis.pk)
        self.assertEqual(page.call_args.args[1].pk, tenu.pk)
        self.assertEqual(ShareLink.objects.filter(devis=devis).count(), 2)

    def _assert_rien_a_envoyer(self, resp, rendu):
        self.assertEqual(resp.status_code, 404)
        self.assertIn("application/json", resp["Content-Type"])
        self.assertIn("Aucun schéma électrique à envoyer",
                      resp.json()["detail"])
        rendu.assert_not_called()

    def test_client_404_quand_la_page_ne_montre_aucun_schema(self):
        devis = self._make_devis(self.company)
        with mock.patch(_PAGE, return_value=None):
            with mock.patch('core.pdf.render_pdf',
                            return_value=_FAUX_PDF) as rendu:
                resp = self.api.get(self._client_url(devis))
        self._assert_rien_a_envoyer(resp, rendu)

    def test_client_404_journalise_quand_la_page_est_cassee(self):
        """Comme la page (« Proposition indisponible ») : 404 dit au vendeur,
        la trace au journal — jamais une erreur 500."""
        devis = self._make_devis(self.company)
        cassee = mock.patch(_PAGE, side_effect=RuntimeError("page cassée"))
        with cassee, self.assertLogs('apps.ventes.diagram_views',
                                     level='ERROR') as journal:
            with mock.patch('core.pdf.render_pdf',
                            return_value=_FAUX_PDF) as rendu:
                resp = self.api.get(self._client_url(devis))
        self._assert_rien_a_envoyer(resp, rendu)
        self.assertIn("devis %s" % devis.pk, journal.output[0])

    def test_client_devis_sans_etude_rangee_404_par_le_vrai_chemin(self):
        """Aucun simulacre de la page : un devis sans étude électrique rangée
        n'a pas de schéma sur sa page, donc rien à envoyer."""
        devis = self._make_devis(self.company)
        # ``assertNoLogs`` : la page se prépare sans erreur (le 404 vient bien
        # de « aucune étude rangée », pas du repli sur une page cassée).
        with mock.patch('core.pdf.render_pdf',
                        return_value=_FAUX_PDF) as rendu, \
                self.assertNoLogs('apps.ventes.diagram_views', level='ERROR'):
            resp = self.api.get(self._client_url(devis))
        self._assert_rien_a_envoyer(resp, rendu)

    def test_client_scope_societe(self):
        devis = self._make_devis(self.other)
        with mock.patch(_PAGE, return_value=_DEUX_OPTIONS) as page, \
                mock.patch('core.pdf.render_pdf', return_value=_FAUX_PDF):
            resp = self.api.get(self._client_url(devis))
        self.assertEqual(resp.status_code, 404)
        page.assert_not_called()

    def test_client_json_garde_la_forme_de_la_route(self):
        devis = self._make_devis(self.company)
        with mock.patch(_PAGE, return_value=_DEUX_OPTIONS):
            js = self.api.get(self._client_url(devis, "json"))
            svg = self.api.get(
                "/api/django/ventes/devis/%s/schema-unifilaire/"
                "?destinataire=client" % devis.id)
        self.assertEqual(js.status_code, 200)
        self.assertEqual(set(js.data), {"params", "svg", "schema_electrique"})
        self.assertEqual(js.data["schema_electrique"], _DEUX_OPTIONS)
        self.assertEqual(js.data["params"]["n_panneaux"], 20)
        self.assertTrue(js.data["svg"].startswith("<svg"))
        self.assertIn("image/svg+xml", svg["Content-Type"])
        self.assertEqual(svg.content.decode("utf-8"), js.data["svg"])
