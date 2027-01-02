"""
Tests des générateurs de PDF après-vente (N21–N24).

Chaque endpoint :
  - renvoie un PDF valide (application/pdf, non vide) pour un chantier de la
    société du user ;
  - renvoie 404 pour un chantier d'une autre société ;
  - ne laisse JAMAIS fuiter un prix d'achat dans le PDF.

MinIO est mocké (pas de logo/signature à télécharger).
"""
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock
from unittest.mock import patch

from django.template.loader import get_template
from django.test import SimpleTestCase, TestCase
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.documents import builders
from apps.documents.contrats.rendu import composants
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from apps.installations.models import Installation
from core.affichage_chantier import adresse_et_ville, nombre_compact

User = get_user_model()

# Chaîne de prix d'achat à NE JAMAIS retrouver dans un PDF client.
BUY_PRICE_MARKER = '777.77'


def _company(slug='doc-co', nom='Doc Co'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def _user(company, username):
    return User.objects.create_user(
        username=username, password='pw',
        role_legacy='responsable', company=company,
    )


def _client_obj(company):
    return Client.objects.create(
        nom='Bennani', prenom='Karim', email=None,
        telephone='0600000000', adresse='10 rue Test, Casablanca',
        company=company,
    )


def _produit(company):
    return Produit.objects.create(
        nom='Panneau 550W', sku='PV-550',
        prix_vente=Decimal('1500.00'),
        prix_achat=Decimal(BUY_PRICE_MARKER),
        quantite_stock=100, company=company,
        marque='JA Solar',
        garantie='25 ans performance / 12 ans produit',
    )


def _devis(company, user, client, produit):
    devis = Devis.objects.create(
        reference='DEV-DOC-0001', client=client, statut='accepte',
        taux_tva=Decimal('20.00'), remise_globale=Decimal('0'),
        created_by=user, company=company,
    )
    LigneDevis.objects.create(
        devis=devis, produit=produit, designation='Panneau 550W',
        quantite=Decimal('12'), prix_unitaire=Decimal('1500.00'),
        remise=Decimal('0'),
    )
    return devis


def _chantier(company, user, client, devis):
    return Installation.objects.create(
        company=company, reference='CH-DOC-0001', client=client, devis=devis,
        statut=Installation.Statut.INSTALLE,  # ADOC72 — documents émis
        puissance_installee_kwc=Decimal('6.60'),
        type_installation=Installation.TypeInstallation.RESIDENTIEL,
        raccordement=Installation.Raccordement.MONOPHASE,
        technicien_responsable=user,
        date_mise_en_service='2026-06-10',
        date_pose_reelle='2026-06-05',
        site_adresse='10 rue Test', site_ville='Casablanca',
    )


@patch('apps.ventes.utils.pdf._download', return_value=None)
class DocumentEndpointsTest(TestCase):

    def setUp(self):
        self.company = _company()
        self.user = _user(self.company, 'doc_user')
        self.client_obj = _client_obj(self.company)
        self.produit = _produit(self.company)
        self.devis = _devis(
            self.company, self.user, self.client_obj, self.produit)
        self.chantier = _chantier(
            self.company, self.user, self.client_obj, self.devis)

        # Société étrangère + chantier étranger (tenant isolation).
        self.other_company = _company(slug='other-co', nom='Other Co')
        self.other_user = _user(self.other_company, 'other_user')
        self.other_client = _client_obj(self.other_company)
        self.other_chantier = Installation.objects.create(
            company=self.other_company, reference='CH-OTHER-0001',
            client=self.other_client,
        )

        self.api = APIClient()
        token = str(AccessToken.for_user(self.user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def _assert_valid_pdf(self, resp):
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')
        body = resp.content
        self.assertTrue(len(body) > 1000)
        self.assertEqual(body[:4], b'%PDF')

    def _url(self, kind, pk):
        return f'/api/django/documents/chantiers/{pk}/{kind}/'

    # ── N21 ──
    def test_pv_reception_ok(self, _dl):
        resp = self.api.get(self._url('pv-reception', self.chantier.id))
        self._assert_valid_pdf(resp)

    def test_pv_reception_foreign_404(self, _dl):
        resp = self.api.get(self._url('pv-reception', self.other_chantier.id))
        self.assertEqual(resp.status_code, 404)

    # ── N22 ──
    def test_bon_livraison_ok(self, _dl):
        resp = self.api.get(self._url('bon-livraison', self.chantier.id))
        self._assert_valid_pdf(resp)

    def test_bon_livraison_foreign_404(self, _dl):
        resp = self.api.get(self._url('bon-livraison', self.other_chantier.id))
        self.assertEqual(resp.status_code, 404)

    # ── N23 ──
    def test_dossier_remise_ok(self, _dl):
        resp = self.api.get(self._url('dossier-remise', self.chantier.id))
        self._assert_valid_pdf(resp)

    def _pages(self, **params):
        """Le texte de CHAQUE page du dossier composé."""
        import fitz
        resp = self.api.get(self._url('dossier-remise', self.chantier.id), params)
        self._assert_valid_pdf(resp)
        with fitz.open(stream=resp.content, filetype='pdf') as pdf:
            return [' '.join(page.get_text().split()) for page in pdf]

    def test_dt53_une_piece_ecartee_n_est_nulle_part_dans_le_dossier(self, _dl):
        from apps.documents import builders
        self.produit.prix_achat = Decimal('7777.77')
        self.produit.save(update_fields=['prix_achat'])
        url = self._url('dossier-remise', self.chantier.id)
        cles = lambda: [p['cle'] for p in self.api.get(f'{url}pieces/').data]  # noqa: E731
        # Rien de signé ni d'établi : seulement les parties de la fiche.
        self.assertEqual(cles(), ['garanties', 'conseils'])
        Installation.objects.filter(pk=self.chantier.pk).update(
            signature_client='data:image/png;base64,iVBORw0KGgo=', signataire_nom='Karim', signe_le=timezone.now())
        self.chantier.refresh_from_db()
        builders.attestation_pour_client(self.chantier, 'installation')
        toutes = cles()
        self.assertEqual(toutes, [
            'garanties', 'conseils', 'pv_reception', 'bon_livraison', 'attestation_installation'])
        entier = self._pages(pieces=','.join(toutes))
        ecarte = self._pages(pieces='conseils,bon_livraison')
        for titre in ('DOSSIER DE REMISE', 'PROCÈS-VERBAL DE RÉCEPTION', 'BON DE LIVRAISON',
                      "ATTESTATION D'INSTALLATION"):
            self.assertTrue(any(titre in page.upper() for page in entier), titre)
        self.assertEqual(
            [any(t in page.upper() for page in ecarte) for t in (
                'GARANTIES DES COMPOSANTS', 'PROCÈS-VERBAL DE RÉCEPTION',
                "ATTESTATION D'INSTALLATION", 'BON DE LIVRAISON',
                'EXPLOITATION')],
            [False, False, False, True, True])
        for page in entier:
            self.assertNotIn('7777', page.replace(' ', ''))
            self.assertNotIn('MARGE', page.upper())
        self.assertEqual(self.api.get(url, {'pieces': 'devis'}).status_code, 400)

    def test_dossier_remise_foreign_404(self, _dl):
        resp = self.api.get(self._url('dossier-remise', self.other_chantier.id))
        self.assertEqual(resp.status_code, 404)

    # ── N24 ──
    def test_attestation_installation_ok(self, _dl):
        resp = self.api.get(
            self._url('attestation', self.chantier.id) + '?type=installation')
        self._assert_valid_pdf(resp)

    def test_attestation_fin_travaux_ok(self, _dl):
        resp = self.api.get(
            self._url('attestation', self.chantier.id) + '?type=fin_travaux')
        self._assert_valid_pdf(resp)

    def test_attestation_default_type_ok(self, _dl):
        resp = self.api.get(self._url('attestation', self.chantier.id))
        self._assert_valid_pdf(resp)

    def test_attestation_unknown_type_400(self, _dl):
        resp = self.api.get(
            self._url('attestation', self.chantier.id) + '?type=bidon')
        self.assertEqual(resp.status_code, 400)

    def test_attestation_foreign_404(self, _dl):
        resp = self.api.get(self._url('attestation', self.other_chantier.id))
        self.assertEqual(resp.status_code, 404)


@patch('apps.ventes.utils.pdf._download', return_value=None)
@patch('apps.documents.builders._html_to_pdf')
class DocumentHtmlContentTest(TestCase):
    """Vérifie le HTML rendu : contenu attendu présent, prix d'achat absent.

    On capture le HTML passé à WeasyPrint (le PDF compresse ses flux texte, on
    ne peut donc pas chercher une chaîne dans les octets du PDF de façon
    fiable). C'est la garde anti-fuite de prix d'achat.
    """

    def setUp(self):
        from apps.documents import builders
        self.builders = builders
        self.company = _company(slug='html-co', nom='HTML Co')
        self.user = _user(self.company, 'html_user')
        self.client_obj = _client_obj(self.company)
        self.produit = _produit(self.company)
        self.devis = _devis(
            self.company, self.user, self.client_obj, self.produit)
        self.chantier = _chantier(
            self.company, self.user, self.client_obj, self.devis)

    def _captured_html(self, mock_html_to_pdf):
        return mock_html_to_pdf.call_args[0][0]

    def test_no_buy_price_leak_in_any_document(self, mock_pdf, _dl):
        mock_pdf.return_value = b'%PDF-fake'
        gens = [
            lambda: self.builders.generate_pv_reception(self.chantier),
            lambda: self.builders.generate_bon_livraison(self.chantier),
            lambda: self.builders.generate_dossier_remise(self.chantier),
            lambda: self.builders.generate_attestation(
                self.chantier, 'installation'),
            lambda: self.builders.generate_attestation(
                self.chantier, 'fin_travaux'),
        ]
        for gen in gens:
            mock_pdf.reset_mock()
            gen()
            html = self._captured_html(mock_pdf)
            self.assertNotIn(BUY_PRICE_MARKER, html)

    def test_dossier_remise_reuses_product_warranty(self, mock_pdf, _dl):
        mock_pdf.return_value = b'%PDF-fake'
        self.builders.generate_dossier_remise(self.chantier)
        html = self._captured_html(mock_pdf)
        self.assertIn('25 ans', html)
        self.assertIn('Panneau 550W', html)

    def test_pv_reception_has_bon_pour_accord(self, mock_pdf, _dl):
        mock_pdf.return_value = b'%PDF-fake'
        self.builders.generate_pv_reception(self.chantier)
        html = self._captured_html(mock_pdf)
        self.assertIn('Bon pour accord', html)
        self.assertIn('6,6 kWc', html)  # puissance kWc

    def test_attestation_company_identity(self, mock_pdf, _dl):
        mock_pdf.return_value = b'%PDF-fake'
        self.builders.generate_attestation(self.chantier, 'installation')
        html = self._captured_html(mock_pdf)
        # L'apostrophe est échappée par Jinja (autoescape) → &#39;.
        self.assertIn('Attestation d', html)
        self.assertIn('installation', html)
        self.assertIn(self.company.nom, html)

    # ── NTMOB16 — signature client tracée sur le bon de livraison ──────────
    def test_bon_livraison_without_signature_keeps_fallback_mention(self, mock_pdf, _dl):
        # Chantier SANS signature (comportement historique inchangé).
        mock_pdf.return_value = b'%PDF-fake'
        self.builders.generate_bon_livraison(self.chantier)
        html = self._captured_html(mock_pdf)
        self.assertIn('Reçu en bon état', html)
        # La règle CSS `.signature-trace` vit dans le <style>, donc elle est
        # TOUJOURS émise : on vérifie l'absence de l'ÉLÉMENT qui porte la
        # classe, pas celle du nom de classe (sinon on teste la feuille de
        # style, pas le rendu).
        self.assertNotIn('class="signature-trace"', html)

    def test_bon_livraison_embeds_signature_data_url_when_present(self, mock_pdf, _dl):
        mock_pdf.return_value = b'%PDF-fake'
        self.chantier.signature_client = 'data:image/png;base64,AAAA'
        self.chantier.signataire_nom = 'Karim Bennani'
        self.chantier.save(update_fields=['signature_client', 'signataire_nom'])
        self.builders.generate_bon_livraison(self.chantier)
        html = self._captured_html(mock_pdf)
        self.assertIn('data:image/png;base64,AAAA', html)
        self.assertIn('Karim Bennani', html)
        # Le repli texte disparaît au profit du trait — jamais les deux.
        self.assertNotIn('Reçu en bon état', html)


# Nombres français, ville non répétée, prénom puis nom : règles, gabarits et
# attestation sur des objets factices, sans base.
ADRESSE_AVEC_VILLE = 'Villa Chraibi, Souissi, Rabat'


class NombresTest(SimpleTestCase):
    def test_virgule_et_zeros_inutiles(self):
        for brut, attendu in (
                (Decimal('8.10'), '8,1'), (Decimal('14.00'), '14'),
                ('1.00', '1'), (2.5, '2,5'), (Decimal('0.00'), '0'),
                (10, '10'), (None, ''), ('', '')):
            self.assertEqual(nombre_compact(brut), attendu, brut)

    def test_bon_de_livraison_planifie_et_compte_rendu(self):
        bl = get_template('bon_livraison.html').render({
            'lignes': [{'designation': 'Panneau',
                        'quantite': Decimal('14.00')}]})
        self.assertIn('<td class="text-right">14</td>', bl)
        cr = get_template('compte_rendu_intervention.html').render({
            'consommation_du_bureau': True,
            'consommation': [{
                'designation': 'Câble', 'quantite_prevue': Decimal('0.00'),
                'quantite_utilisee': Decimal('2.50'), 'variance': 0}],
            'photos': {}})
        self.assertIn('<td class="text-right">0</td>', cr)
        self.assertIn('<td class="text-right">2,5</td>', cr)

    def test_tableau_des_actes(self):
        html = composants.tableau_materiel(
            [{'designation': 'Câble', 'quantite': '2.5'}])
        self.assertIn('<td class="n">2,5</td>', html)


class VilleSansDoublonTest(SimpleTestCase):
    def test_ville_deja_en_fin_d_adresse(self):
        for adresse in (ADRESSE_AVEC_VILLE, 'Souissi, RABAT ', 'Souissi, 10170 Rabat',
                        'Souissi, Rabat, Maroc'):
            self.assertEqual(
                adresse_et_ville(adresse, 'Rabat'), adresse.strip())
        self.assertEqual(
            adresse_et_ville('Hay Riad, Kénitra', 'kenitra'),
            'Hay Riad, Kénitra')

    def test_rue_ou_quartier_homonyme_garde_la_ville(self):
        self.assertEqual(
            adresse_et_ville('Avenue Rabat', 'Rabat'), 'Avenue Rabat, Rabat')
        self.assertEqual(
            adresse_et_ville('Agdal, Rabat, Salé', 'Agdal'),
            'Agdal, Rabat, Salé, Agdal')
        self.assertEqual(adresse_et_ville('', 'Rabat'), 'Rabat')
        self.assertEqual(adresse_et_ville(None, None), '')

    def test_compte_rendu(self):
        cr = get_template('compte_rendu_intervention.html').render(
            {'site_adresse': ADRESSE_AVEC_VILLE, 'site_ville': 'Rabat', 'photos': {}})
        self.assertEqual(cr.count('Rabat'), 1)


class AttestationTest(SimpleTestCase):
    def test_nom_puissance_et_site(self):
        chantier = SimpleNamespace(
            company=None, reference='CH-1', statut=None,
            type_installation=None, raccordement=None,
            puissance_installee_kwc=Decimal('8.10'),
            site_adresse=ADRESSE_AVEC_VILLE, site_ville='Rabat',
            date_mise_en_service=None, date_pose_reelle=None,
            technicien_responsable=None,
            client=SimpleNamespace(nom='Chraibi', prenom='Omar'))
        with mock.patch.object(
                builders, '_company_context',
                return_value={'entreprise_nom': 'Société'}), \
                mock.patch.object(
                    builders, '_html_to_pdf', side_effect=lambda html: html), \
                mock.patch('apps.parametres.selectors.nom_intervenant',
                           return_value=''):
            for type_attestation in builders.ATTESTATION_TYPES:
                html = builders.generate_attestation(
                    chantier, type_attestation)
                self.assertNotIn('Rabat, Rabat', html)
                self.assertNotIn('Chraibi Omar', html)
                self.assertNotIn('8.10', html)
                self.assertIn('Omar Chraibi', html)
                self.assertIn('8,1 kWc', html)


class FicheDeRemiseTest(SimpleTestCase):
    def test_puissance_quantite_site_et_nom(self):
        from apps.ventes.quote_engine.extra_docs import build_fiche_remise_html
        html = build_fiche_remise_html(
            {'entreprise_nom': 'Co'}, {'nom': 'Chraibi', 'prenom': 'Omar'},
            {'reference': 'CH-1', 'puissance_kwc': Decimal('8.10'),
             'site_adresse': ADRESSE_AVEC_VILLE, 'site_ville': 'Rabat'},
            [{'designation': 'Panneau', 'quantite': Decimal('14.00'),
              'garantie': 'Garantie 12 ans'}])
        self.assertIn('8,1 kWc', html)
        self.assertIn('<td class="c">14</td>', html)
        self.assertIn('Omar Chraibi', html)
        self.assertEqual(html.count('Rabat'), 1)

    def test_une_prestation_n_a_ni_ligne_ni_garantie_constructeur(self):
        from apps.ventes.quote_engine import extra_docs

        def ligne(designation):
            return SimpleNamespace(designation=designation, produit=None)
        vendues = [(ligne('Panneau 550W'), 14),
                   (ligne('Installation et mise en service'), 1),
                   (ligne('Transport'), 1)]
        chantier = SimpleNamespace(devis=SimpleNamespace())
        with mock.patch.object(builders, '_equipements_poses', return_value=[]), \
                mock.patch('apps.ventes.utils.options.lignes_vendues',
                           return_value=vendues), \
                mock.patch.object(extra_docs, 'garantie_vendue', return_value=''):
            composants_lus = extra_docs._chantier_composants(chantier)
        self.assertEqual([c['designation'] for c in composants_lus], ['Panneau 550W'])
