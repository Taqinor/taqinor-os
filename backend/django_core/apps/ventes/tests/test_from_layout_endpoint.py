"""B1/B2 — HTTP endpoints around build_devis_from_layout.

POST /api/django/ventes/devis/from-layout/  → builds a brouillon Devis from a
finalised roof layout + mints a public proposal link.
POST /api/django/ventes/devis/<id>/share-link/ → (re)mints a proposal link.

Run:
    DJANGO_SETTINGS_MODULE=erp_agentique.settings._local_sqlite_test \
        python manage.py test apps.ventes.tests.test_from_layout_endpoint -v 2
"""
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes.models import Devis

User = get_user_model()


def make_company(slug):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    return company


def make_user(company, username, role='responsable'):
    return User.objects.create_user(
        username=username, password='x',
        role_legacy=role, company=company)


def auth_client(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def seed_catalogue(company):
    """Minimal seeded catalogue mirroring seed_catalogue naming."""
    def mk(nom, sku, prix):
        return Produit.objects.create(
            company=company, nom=nom, sku=sku,
            prix_vente=Decimal(prix), prix_achat=Decimal('1'),
            quantite_stock=100)
    mk('Panneau Jinko 550W', f'PAN-{company.pk}', 1100)
    mk('Onduleur réseau Huawei 5kW Monophasé', f'ONDR-{company.pk}', 14000)
    mk('Onduleur hybride Deye 5kW Monophasé', f'ONDH-{company.pk}', 17000)
    mk('Batterie Dyness 5 kWh', f'BAT-{company.pk}', 17000)


SAMPLE_LAYOUT = {
    'areas': [{
        'vertices': [[0, 0], [10, 0], [10, 6], [0, 6]],
        'obstacles': [],
        'roofType': 'flat',
        'pitch': 10,
        'azimuth': 180,
    }],
    'scenario': 'reseau',
    'result': {'panels': 12, 'kwc': 6.6, 'annualKwh': 10800, 'savings': 9200},
    'renderPlan': {'cells': 12},
}

FROM_LAYOUT_URL = '/api/django/ventes/devis/from-layout/'


class TestFromLayoutEndpoint(TestCase):
    def setUp(self):
        self.company = make_company('b1-co')
        self.user = make_user(self.company, 'b1user')
        self.api = auth_client(self.user)
        seed_catalogue(self.company)

    def _lead(self, **extra):
        return Lead.objects.create(
            company=self.company, nom='Layout', prenom='Lead',
            email='layout@ex.com', **extra)

    def test_creates_devis_with_lines_and_proposal_link(self):
        lead = self._lead()
        resp = self.api.post(
            FROM_LAYOUT_URL,
            {'layout': SAMPLE_LAYOUT, 'lead': lead.id},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        # Response shape.
        self.assertIn('id', resp.data)
        self.assertEqual(resp.data['statut'], 'brouillon')
        self.assertTrue(resp.data['reference'].startswith('DEV-'))
        token = resp.data['proposal_token']
        self.assertTrue(token)
        # ADEV97 — le chemin ne porte plus le nom du client (PV84 retiré).
        self.assertEqual(
            resp.data['proposal_path'], f'/proposition/{token}')
        # The Devis is company-scoped with lines off the layout.
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertEqual(devis.company_id, self.company.id)
        self.assertEqual(devis.statut, 'brouillon')
        desigs = [li.designation for li in devis.lignes.all()]
        self.assertTrue(any('Panneau' in d for d in desigs))
        self.assertTrue(any('réseau' in d for d in desigs))
        # A ShareLink really exists for that token.
        from apps.ventes.models import ShareLink
        link = ShareLink.objects.get(token=token)
        self.assertEqual(link.devis_id, devis.id)
        self.assertEqual(link.company_id, self.company.id)

    def test_lead_ci_au_marche_du_lead_et_agricole_409(self):
        """ACON40 (D-ACON-1) — un lead industriel/commercial donne un devis
        À SON MARCHÉ, sans l'économie ni la production de l'outil de
        toiture ; un lead agricole : 409 ``{type_installation}``, 0 devis."""
        from apps.ventes.services import MESSAGE_LEAD_AGRICOLE

        for marche in ('industriel', 'commercial'):
            with self.subTest(marche=marche):
                lead = self._lead(type_installation=marche)
                resp = self.api.post(
                    FROM_LAYOUT_URL, {'layout': SAMPLE_LAYOUT, 'lead': lead.id},
                    format='json')
                self.assertEqual(resp.status_code, 201, resp.data)
                devis = Devis.objects.get(pk=resp.data['id'])
                self.assertEqual(devis.mode_installation, marche)
                etude = devis.etude_params or {}
                self.assertNotIn('economies_annuelles', etude)
                self.assertNotEqual(etude.get('production_source'),
                                    'calepinage')

        agricole = self._lead(type_installation='agricole')
        avant = Devis.objects.filter(company=self.company).count()
        resp = self.api.post(
            FROM_LAYOUT_URL, {'layout': SAMPLE_LAYOUT, 'lead': agricole.id},
            format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        # ACON90 : même texte aussi sous ``detail`` (lu par ``httpMessage``).
        self.assertEqual(resp.data, {'type_installation': MESSAGE_LEAD_AGRICOLE,
                                     'detail': MESSAGE_LEAD_AGRICOLE})
        self.assertEqual(Devis.objects.filter(company=self.company).count(),
                         avant)

        # Lead sans marché : résidentiel, économies du layout (inchangé).
        resp = self.api.post(
            FROM_LAYOUT_URL, {'layout': SAMPLE_LAYOUT, 'lead': self._lead().id},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertEqual(devis.mode_installation, 'residentiel')

    def test_acal927_quarante_huit_affleurants_ne_vendent_que_le_kit_a_720(self):
        """ACAL927, lot 91 — le kit de fixation tarifé 720 DH HT (prix du fondateur, 27/12) : un devis neuf de 48
        modules affleurants porte UNE ligne de kit, ni structure ni socle ; total, PDF ; l'envoyé ne bouge pas."""
        import fitz
        from django.utils import timezone

        for nom, prix in (('Kit de fixation toiture inclinée', '720'), ('Structures acier', '375'),
                          ('Socles', '66.67')):
            Produit.objects.create(company=self.company, nom=nom, sku='927-%s' % nom[:8], prix_vente=Decimal(prix),
                                   prix_achat=Decimal('1'), quantite_stock=500)
        taille = {'count': 48, 'kwc': 26.4}

        def creer(affleurant):
            pan = {'id': 'A', 'label': 'Pan sud', 'result': taille,
                   'geometry': dict(taille, flush=affleurant, pitchDeg=20, azimuthDeg=180)}
            corps = dict(SAMPLE_LAYOUT, zones=[pan], areas=[dict(SAMPLE_LAYOUT['areas'][0], roofType='pitched')],
                         result={'panels': 48, 'kwc': 26.4, 'annualKwh': 40000, 'savings': 30000})
            resp = self.api.post(FROM_LAYOUT_URL, {'layout': corps, 'lead': self._lead().id}, format='json')
            self.assertEqual(resp.status_code, 201, resp.data)
            return Devis.objects.get(pk=resp.data['id'])

        def lignes(devis):
            return [(li.designation, li.quantite, li.prix_unitaire) for li in devis.lignes.order_by('id')]

        def pdf(devis):
            rendus = {}
            with mock.patch('apps.ventes.quote_engine.builder._ensure_pdf_bucket'), \
                    mock.patch('apps.ventes.utils.pdf._upload_pdf', side_effect=lambda o, cle: rendus.update({cle: o})), \
                    mock.patch('apps.ventes.utils.pdf.download_pdf', side_effect=lambda cle: rendus[cle]):
                rendu = self.api.get('/api/django/ventes/devis/%s/proposal/' % devis.pk)
            self.assertEqual(rendu.status_code, 200)
            with fitz.open(stream=rendu.content, filetype='pdf') as doc:
                return ' '.join(' '.join(page.get_text() for page in doc).split())
        kit = ('Kit de fixation toiture inclinée', Decimal('48'), Decimal('720'))
        neuf = creer(True)
        self.assertEqual(lignes(neuf), [('Onduleur réseau Huawei 5kW Monophasé', Decimal('6'), Decimal('14000')),
                                        ('Panneau Jinko 550W', Decimal('48'), Decimal('1100')), kit])
        # 84 000 + 52 800 + 34 560 = 171 360 HT ; TTC arrondi à la centaine.
        self.assertEqual((neuf.total_ht, neuf.total_ttc), (Decimal('171333.33'), Decimal('205600')))
        page = pdf(neuf)
        self.assertIn('%s 48 720,00 20%% 34 560,00' % kit[0], page)
        self.assertIn('Sous-total HT 171 360,00', page)
        self.assertNotRegex(page, 'Structure|Socle')

        # Parti avant la règle : structures et socles vendus sur le même toit affleurant.
        ancien = creer(False)
        Devis.objects.filter(pk=ancien.pk).update(statut='envoye', regles_calcul=14, date_envoi=timezone.now(),
                                                  roof_layout=neuf.roof_layout)
        ancien = Devis.objects.get(pk=ancien.pk)
        avant = lignes(ancien)
        self.assertEqual([(nom, nb) for nom, nb, _prix in avant[2:]], [('Structures acier', 48), ('Socles', 96)])
        page = pdf(ancien)
        self.assertRegex(page, 'Structures acier 48 375,00.*Socles 96 66,67')
        self.assertNotIn(kit[0], page)
        self.assertEqual(lignes(ancien), avant)

    def test_client_only_also_works(self):
        client = Client.objects.create(
            company=self.company, nom='Cli', prenom='Direct',
            email='cli@ex.com')
        resp = self.api.post(
            FROM_LAYOUT_URL,
            {'layout': SAMPLE_LAYOUT, 'client': client.id},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertEqual(devis.client_id, client.id)

    def test_company_forced_server_side_not_from_body(self):
        # A 'company' in the body is ignored — the devis is scoped to the
        # authenticated user's company.
        other = make_company('b1-other-co')
        lead = self._lead()
        resp = self.api.post(
            FROM_LAYOUT_URL,
            {'layout': SAMPLE_LAYOUT, 'lead': lead.id, 'company': other.id},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertEqual(devis.company_id, self.company.id)

    def test_cross_tenant_lead_rejected(self):
        other = make_company('b1-other')
        other_lead = Lead.objects.create(
            company=other, nom='Foreign', email='foreign@ex.com')
        resp = self.api.post(
            FROM_LAYOUT_URL,
            {'layout': SAMPLE_LAYOUT, 'lead': other_lead.id},
            format='json')
        self.assertEqual(resp.status_code, 404, resp.data)
        self.assertEqual(Devis.objects.filter(company=self.company).count(), 0)

    def test_cross_tenant_client_rejected(self):
        other = make_company('b1-other2')
        other_client = Client.objects.create(
            company=other, nom='ForeignCli', email='fcli@ex.com')
        resp = self.api.post(
            FROM_LAYOUT_URL,
            {'layout': SAMPLE_LAYOUT, 'client': other_client.id},
            format='json')
        self.assertEqual(resp.status_code, 404, resp.data)

    def test_missing_lead_and_client_rejected(self):
        resp = self.api.post(
            FROM_LAYOUT_URL, {'layout': SAMPLE_LAYOUT}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)

    def test_corps_ou_ids_mal_types_400(self):
        # CI #997 — un corps tableau (AttributeError) ou un ``client``
        # tableau (TypeError du filtre ``pk=``) finissaient en 500.
        resp = self.api.post(FROM_LAYOUT_URL, [None, None], format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        resp = self.api.post(
            FROM_LAYOUT_URL, {'layout': SAMPLE_LAYOUT, 'client': [None, None]},
            format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(Devis.objects.count(), 0)

    def test_missing_layout_rejected(self):
        lead = self._lead()
        resp = self.api.post(
            FROM_LAYOUT_URL, {'lead': lead.id}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)

    def test_status_is_brouillon_never_changed(self):
        # Rule #4 — from-layout yields a brouillon; nothing flips a status.
        lead = self._lead()
        resp = self.api.post(
            FROM_LAYOUT_URL,
            {'layout': SAMPLE_LAYOUT, 'lead': lead.id},
            format='json')
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)

    def test_optional_taux_and_remise_applied(self):
        lead = self._lead()
        resp = self.api.post(
            FROM_LAYOUT_URL,
            {'layout': SAMPLE_LAYOUT, 'lead': lead.id,
             'taux_tva': 7, 'remise_globale': 5},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertEqual(devis.taux_tva, Decimal('7'))
        self.assertEqual(devis.remise_globale, Decimal('5'))

    def test_requires_auth(self):
        lead = self._lead()
        anon = APIClient()
        resp = anon.post(
            FROM_LAYOUT_URL,
            {'layout': SAMPLE_LAYOUT, 'lead': lead.id},
            format='json')
        self.assertIn(resp.status_code, (401, 403))


class TestShareLinkAction(TestCase):
    def setUp(self):
        self.company = make_company('b2-co')
        self.user = make_user(self.company, 'b2user')
        self.api = auth_client(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Cli', prenom='Share',
            email='share@ex.com')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-B2-0001',
            client=self.client_obj, statut='brouillon',
            taux_tva=Decimal('20'), remise_globale=Decimal('0'))

    def _url(self, devis_id):
        return f'/api/django/ventes/devis/{devis_id}/share-link/'

    def test_mints_token_and_path(self):
        resp = self.api.post(self._url(self.devis.id), {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        token = resp.data['token']
        self.assertTrue(token)
        # ADEV97 — plus de slug du nom du client devant le token.
        self.assertEqual(resp.data['path'], f'/proposition/{token}')
        from apps.ventes.models import ShareLink
        link = ShareLink.objects.get(token=token)
        self.assertEqual(link.devis_id, self.devis.id)

    def test_reuses_existing_valid_link(self):
        first = self.api.post(self._url(self.devis.id), {}, format='json')
        second = self.api.post(self._url(self.devis.id), {}, format='json')
        self.assertEqual(first.data['token'], second.data['token'])

    def test_cross_tenant_404(self):
        other = make_company('b2-other')
        other_api = auth_client(make_user(other, 'b2other'))
        resp = other_api.post(self._url(self.devis.id), {}, format='json')
        self.assertEqual(resp.status_code, 404)
