"""Tests du rapport PDF d'intervention SAV (N45).

Le rapport est régénéré à la demande, scopé société (404 inter-société), et
n'expose jamais de prix d'achat / marge.
"""
from unittest.mock import patch

from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation, Intervention
from apps.roles.models import Role
from apps.sav.garde_appareil import gardes, html_recu
from apps.sav.models import Equipement, Ticket
from apps.stock.models import Produit

User = get_user_model()


def _company(slug='savpdf-co', nom='SAV PDF Co'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def _user(company, username):
    return User.objects.create_user(
        username=username, password='pw',
        role_legacy='responsable', company=company)


def _ticket(company, client, **kw):
    return Ticket.objects.create(
        company=company, reference='SAV-PDF-0001', client=client,
        type=Ticket.Type.PANNE if hasattr(Ticket.Type, 'PANNE')
        else list(Ticket.Type)[0],
        statut=Ticket.Statut.RESOLU if hasattr(Ticket.Statut, 'RESOLU')
        else list(Ticket.Statut)[0],
        priorite=list(Ticket.Priorite)[0],
        description='Onduleur en défaut.', **kw)


@patch('apps.ventes.utils.pdf._download', return_value=None)
class SavReportEndpointTest(TestCase):
    def setUp(self):
        self.company = _company()
        self.user = _user(self.company, 'savpdf_user')
        self.client_obj = Client.objects.create(
            nom='Bennani', prenom='Karim', telephone='0600000000',
            company=self.company)
        self.installation = Installation.objects.create(
            company=self.company, reference='CH-SAVPDF-1',
            client=self.client_obj)
        self.ticket = _ticket(
            self.company, self.client_obj, installation=self.installation,
            technicien_responsable=self.user)
        Intervention.objects.create(
            company=self.company, installation=self.installation,
            ticket=self.ticket,
            type_intervention=list(Intervention.Type)[0],
            technicien=self.user, compte_rendu='Remplacement onduleur.',
            date_realisee=None)

        self.other_company = _company(slug='savpdf-other', nom='Other')
        self.other_user = _user(self.other_company, 'savpdf_other')
        self.other_client = Client.objects.create(
            nom='X', company=self.other_company)
        self.other_ticket = _ticket(
            self.other_company, self.other_client)
        self.other_ticket.reference = 'SAV-PDF-9999'
        self.other_ticket.save()

        self.api = APIClient()
        token = str(AccessToken.for_user(self.user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def _url(self, pk):
        return f'/api/django/sav/tickets/{pk}/rapport-pdf/'

    def test_rapport_pdf_ok(self, _dl):
        r = self.api.get(self._url(self.ticket.id))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r['Content-Type'], 'application/pdf')
        self.assertTrue(len(r.content) > 1000)
        self.assertEqual(r.content[:4], b'%PDF')

    def test_rapport_pdf_foreign_404(self, _dl):
        r = self.api.get(self._url(self.other_ticket.id))
        self.assertEqual(r.status_code, 404)

    @patch('apps.sav.pdf._html_to_pdf')
    def test_no_buy_price_leak(self, mock_pdf, _dl):
        mock_pdf.return_value = b'%PDF-fake'
        from apps.sav.pdf import rapport_intervention_pdf
        rapport_intervention_pdf(self.ticket)
        html = mock_pdf.call_args[0][0]
        # Le rapport ne contient aucune notion de prix d'achat.
        self.assertNotIn('prix_achat', html)
        self.assertNotIn('marge', html.lower())


@patch('apps.ventes.utils.pdf._download', return_value=None)
class D19GardeAppareilTest(TestCase):
    """D19 / XS-F22 — appareil du client emporté puis rendu, deux reçus."""

    def setUp(self):
        self.company = _company(slug='d19-co', nom='D19 Co')
        self.user = _user(self.company, 'd19_user')
        self.client_obj = Client.objects.create(
            nom='Bennani', prenom='Karim', company=self.company)
        self.ticket = _ticket(
            self.company, self.client_obj, technicien_responsable=self.user)
        self.api = self._api(self.user)

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _url(self, suite=''):
        return f'/api/django/sav/tickets/{self.ticket.pk}/garde-appareil/{suite}'

    def _prendre(self, **corps):
        corps.setdefault('designation', 'Onduleur 5 kW')
        return self.api.post(self._url('prendre/'), corps, format='json')

    def _rendre(self):
        return self.api.post(
            self._url('rendre/'), {'etat': 'Réparé, propre'}, format='json')

    def test_prendre_puis_rendre(self, _dl):
        r = self._rendre()
        self.assertEqual(r.status_code, 409, r.content)
        r = self._prendre(serie='SN-9', etat='Boîtier rayé')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.data['chez_nous'])
        self.assertEqual(r.data['gardes'][0]['jours'], 0)
        self.assertEqual(self._prendre().status_code, 409)
        # D5 (revue écran) — sans l'état au retour, rien n'est rendu.
        for corps in ({}, {'etat': ''}, {'etat': '   '}):
            r = self.api.post(self._url('rendre/'), corps, format='json')
            self.assertEqual(r.status_code, 400, r.content)
        r = self._rendre()
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['gardes'][0]['etat'], 'Boîtier rayé')
        self.assertEqual(r.data['gardes'][0]['etat_retour'], 'Réparé, propre')
        # D4 — sans nom saisi, l'identifiant ; jamais la société.
        self.assertEqual(r.data['gardes'][0]['pris_par'], self.user.username)
        self.assertFalse(r.data['chez_nous'])
        self.assertIsNotNone(r.data['gardes'][0]['rendu_le'])
        self.ticket.refresh_from_db()
        journal = self.ticket.gardes_appareil
        self.assertEqual(
            [e['action'] for e in journal], ['prise', 'retour'])
        self.assertEqual({e['par'] for e in journal}, {self.user.pk})
        self.assertTrue(all(e['le'] for e in journal))

    def test_jours_gardes(self, _dl):
        Ticket.objects.filter(pk=self.ticket.pk).update(gardes_appareil=[
            {'action': 'prise', 'le': '2026-03-01T10:00:00+00:00',
             'designation': 'Onduleur'},
            {'action': 'retour', 'le': '2026-03-08T09:00:00+00:00'}])
        r = self.api.get(self._url())
        self.assertEqual(r.data['gardes'][0]['jours'], 7)

    def test_sans_designation_refuse(self, _dl):
        r = self._prendre(designation='')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()['designation'], ['Écrivez quel appareil vous emportez.'])

    def test_equipement_lie_fait_foi(self, _dl):
        equipement = Equipement.objects.create(
            company=self.company, numero_serie='SN-LIE',
            produit=Produit.objects.create(
                company=self.company, nom='Onduleur lié', prix_vente=1))
        Ticket.objects.filter(pk=self.ticket.pk).update(equipement=equipement)
        r = self._prendre(designation='Autre chose', serie='FAUX')
        self.assertEqual(r.data['gardes'][0]['designation'], 'Onduleur lié')
        self.assertEqual(r.data['gardes'][0]['serie'], 'SN-LIE')

    def test_recus(self, _dl):
        self._prendre(etat='Boîtier rayé')
        r = self.api.get(self._url('1/recu/retour/'))
        self.assertEqual(r.status_code, 404)
        self.assertEqual(self._rendre().status_code, 200)
        for sens in ('prise', 'retour'):
            r = self.api.get(self._url(f'1/recu/{sens}/'))
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.content[:4], b'%PDF')
        self.ticket.refresh_from_db()
        html = html_recu(self.ticket, gardes(self.ticket)[0], 'retour')
        self.assertIn('Reçu de retour', html)
        # Le client signe l'état au RETOUR : celui de la prise n'y est pas.
        self.assertIn('Réparé, propre', html)
        self.assertNotIn('Boîtier rayé', html)
        prise = html_recu(self.ticket, gardes(self.ticket)[0], 'prise')
        self.assertIn('Boîtier rayé', prise)
        self.assertNotIn('Réparé, propre', prise)
        self.assertEqual(html.count('Signature'), 2)
        for interdit in ('31-08', 'loi ', 'garantie', 'Garantie', 'prix',
                         'MAD', 'Onduleur en défaut'):
            self.assertNotIn(interdit, html)

    def test_droit_et_autre_societe(self, _dl):
        role = Role.objects.create(
            company=self.company, nom='Lecture D19',
            permissions=['sav_voir'])
        lecteur = User.objects.create_user(
            username='d19_lecteur', password='pw', company=self.company,
            role=role)
        api = self._api(lecteur)
        for suite in ('prendre/', 'rendre/'):
            self.assertEqual(api.post(self._url(suite)).status_code, 403)
        autre = self._api(_user(
            _company(slug='d19-autre', nom='D19 Autre'), 'd19_autre'))
        for suite in ('prendre/', 'rendre/'):
            self.assertEqual(autre.post(self._url(suite)).status_code, 404)
        self.assertEqual(autre.get(self._url()).status_code, 404)
        self.assertEqual(autre.get(self._url('1/recu/prise/')).status_code, 404)
