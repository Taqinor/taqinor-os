"""
XFAC13 — Abandon de créance (write-off) avec motifs + tolérance petits écarts.

Un solde de 0,50 MAD sous tolérance se solde automatiquement à
l'encaissement ; un abandon manuel exige un motif et sort la facture des
impayés/balance âgée ; l'écriture est équilibrée et respecte le verrou de
période.

Run :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_xfac13_abandon_creance -v 2
"""
from contextlib import nullcontext
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.parametres.models import CompanyProfile
from apps.ventes.models import Facture

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


def make_company(slug='xfac13-co', nom='XFAC13 Co'):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_client(company, email='xfac13@example.com'):
    return Client.objects.create(
        company=company, nom='Abandon', prenom='Client',
        email=email, telephone='+212600000062', adresse='Casablanca',
    )


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XFAC13AbandonCreanceTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.client_obj = make_client(self.company)
        self.admin = User.objects.create_user(
            username='xfac13_admin', password='x', role_legacy='admin',
            company=self.company,
        )
        self.api = auth(self.admin)
        self.facture = Facture.objects.create(
            company=self.company, reference=f'FAC-{MONTH}-0101',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            montant_ht=Decimal('8333.33'), montant_tva=Decimal('1666.67'),
            montant_ttc=Decimal('10000'), created_by=self.admin,
        )

    def test_manual_abandon_requires_motif(self):
        r = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/'
            'abandonner-solde/', {}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, Facture.Statut.EMISE)

    def test_manual_abandon_motif_mal_type_ou_corps_non_objet_400(self):
        # ENF11 — un motif objet/liste levait TypeError (500, clé non
        # hachable) ; un corps liste levait AttributeError : 400 nommé.
        url = (f'/api/django/ventes/factures/{self.facture.id}/'
               'abandonner-solde/')
        for corps in ({'motif': {}}, {'motif': [1]}, {'motif': 3}, [None]):
            r = self.api.post(url, corps, format='json')
            self.assertEqual(r.status_code, 400, (corps, r.data))
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, Facture.Statut.EMISE)

    def test_reprendre_abandon_motif_avec_nul_400(self):
        # api-fuzz-pr 30/10 — un motif portant « \x00 » (publié SANS NUL)
        # atteignait l'écriture PostgreSQL (ValueError, 500) : 400 nommé,
        # l'abandon reste actif.
        base = f'/api/django/ventes/factures/{self.facture.id}'
        r = self.api.post(f'{base}/abandonner-solde/',
                          {'motif': 'irrecouvrable'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = self.api.post(f'{base}/reprendre-abandon/',
                          {'motif': 'ok\x00m', 'abandon': 1}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertEqual(r.data['champ'], 'motif')
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, Facture.Statut.PAYEE)
        r = self.api.post(f'{base}/reprendre-abandon/',
                          {'motif': 'erreur de saisie'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_manual_abandon_with_motif_soldes_facture(self):
        r = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/'
            'abandonner-solde/', {'motif': 'irrecouvrable'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, Facture.Statut.PAYEE)
        self.assertEqual(self.facture.montant_du, Decimal('0'))
        self.assertEqual(self.facture.abandon_motif, 'irrecouvrable')
        self.assertEqual(self.facture.abandon_montant, Decimal('10000'))
        self.assertFalse(self.facture.abandon_auto)
        self.assertIsNotNone(self.facture.abandon_date)

    def test_abandon_on_cancelled_facture_refused(self):
        self.facture.statut = Facture.Statut.ANNULEE
        self.facture.save(update_fields=['statut'])
        r = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/'
            'abandonner-solde/', {'motif': 'irrecouvrable'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_abandon_with_no_residual_refused(self):
        self.facture.statut = Facture.Statut.PAYEE
        self.facture.save(update_fields=['statut'])
        r = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/'
            'abandonner-solde/', {'motif': 'irrecouvrable'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_auto_writeoff_under_tolerance_on_payment(self):
        """Tolérance société activée : un résiduel de 0,50 MAD sous le seuil
        de 1 MAD se solde automatiquement à l'encaissement d'un paiement
        partiel qui laisse ce résiduel."""
        profile = CompanyProfile.get(company=self.company)
        profile.tolerance_ecart_reglement = Decimal('1.00')
        profile.save(update_fields=['tolerance_ecart_reglement'])
        r = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/'
            'enregistrer-paiement/',
            {'montant': '9999.50',
             'date_paiement': timezone.now().date().isoformat(),
             'mode': 'virement'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, Facture.Statut.PAYEE)
        self.assertEqual(self.facture.montant_du, Decimal('0'))
        self.assertTrue(self.facture.abandon_auto)
        self.assertEqual(self.facture.abandon_motif, 'ecart_reglement')
        self.assertEqual(self.facture.abandon_montant, Decimal('0.50'))

    def test_residual_above_tolerance_not_written_off(self):
        """Un résiduel AU-DESSUS du seuil reste dû (comportement inchangé)."""
        profile = CompanyProfile.get(company=self.company)
        profile.tolerance_ecart_reglement = Decimal('1.00')
        profile.save(update_fields=['tolerance_ecart_reglement'])
        r = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/'
            'enregistrer-paiement/',
            {'montant': '9990',
             'date_paiement': timezone.now().date().isoformat(),
             'mode': 'virement'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, Facture.Statut.EMISE)
        self.assertEqual(self.facture.montant_du, Decimal('10.00'))
        self.assertFalse(self.facture.abandon_auto)

    def test_zero_tolerance_byte_identical_behaviour(self):
        """Tolérance par défaut (0) : un résiduel de 0,50 MAD reste dû,
        comportement historique strictement inchangé."""
        r = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/'
            'enregistrer-paiement/',
            {'montant': '9999.50',
             'date_paiement': timezone.now().date().isoformat(),
             'mode': 'virement'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, Facture.Statut.EMISE)
        self.assertEqual(self.facture.montant_du, Decimal('0.50'))
        self.assertFalse(self.facture.abandon_auto)

    def test_rejet_reprend_l_abandon_automatique(self):
        """AARG55 — rejeter le paiement de 1 199,95 qui avait déclenché
        l'abandon auto de 0,05 reprend cet abandon : dû 1 200, puis un
        nouveau paiement de 1 200 est accepté."""
        from apps.ventes.models import AbandonCreance
        profile = CompanyProfile.get(company=self.company)
        profile.tolerance_ecart_reglement = Decimal('0.10')
        profile.save(update_fields=['tolerance_ecart_reglement'])
        self.facture.montant_ht = Decimal('1000')
        self.facture.montant_tva = Decimal('200')
        self.facture.montant_ttc = Decimal('1200')
        self.facture.save(update_fields=[
            'montant_ht', 'montant_tva', 'montant_ttc'])
        base = f'/api/django/ventes/factures/{self.facture.id}/'
        jour = timezone.now().date().isoformat()
        r = self.api.post(base + 'enregistrer-paiement/', {
            'montant': '1199.95', 'date_paiement': jour, 'mode': 'virement'},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.abandon_montant, Decimal('0.05'))
        paiement = self.facture.paiements.get()
        r = self.api.post(
            f'/api/django/ventes/paiements/{paiement.id}/rejeter/',
            {'motif': 'Chèque impayé'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.abandon_montant, Decimal('0'))
        self.assertEqual(self.facture.montant_du, Decimal('1200'))
        abandon = AbandonCreance.objects.get(facture=self.facture)
        self.assertIsNotNone(abandon.annule_le)
        self.assertEqual(abandon.motif_reprise, 'Paiement rejeté')
        r = self.api.post(base + 'enregistrer-paiement/', {
            'montant': '1200', 'date_paiement': jour, 'mode': 'virement'},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)


class RepriseAbandonAnnonceeTests(SimpleTestCase):
    """Reprendre un abandon fait remonter le reste dû : l'événement part, le
    quitus émis est relu (``apps/documents/receivers.py``)."""

    def _reprendre(self, abandon):
        from apps.ventes.domain import encaissements, recouvrement
        from apps.ventes.models import AbandonCreance, FactureActivity
        from core.events import reste_du_facture_augmente
        facture = SimpleNamespace(
            pk=8, company=self, statut=Facture.Statut.PAYEE, save=mock.Mock())
        with mock.patch('django.db.transaction.atomic', nullcontext), \
                mock.patch.object(Facture, 'objects') as factures, \
                mock.patch.object(AbandonCreance, 'objects') as abandons, \
                mock.patch.object(FactureActivity, 'objects'), \
                mock.patch.object(recouvrement,
                                  '_assurer_abandons_enregistres'), \
                mock.patch.object(recouvrement, '_somme_abandons_actifs',
                                  return_value=Decimal('0')), \
                mock.patch.object(encaissements, 'recalculer_statut_paiement'), \
                mock.patch.object(reste_du_facture_augmente, 'send') as hausse:
            factures.select_for_update.return_value.get.return_value = facture
            (abandons.select_for_update.return_value.filter.return_value
             .order_by.return_value.first.return_value) = abandon
            try:
                recouvrement.reprendre_abandon_creance(
                    facture, motif='Le client paie')
            except recouvrement.RepriseAbandonRefusee:
                pass
        return facture, [
            (a.kwargs['facture'], a.kwargs['company'], a.kwargs['source'])
            for a in hausse.call_args_list]

    def test_reprise_annonce_la_hausse_du_reste_du(self):
        facture, emis = self._reprendre(
            mock.Mock(montant=Decimal('120.00')))
        self.assertEqual(emis, [(facture, self, 'reprise_abandon')])

    def test_reprise_refusee_n_annonce_rien(self):
        self.assertEqual(self._reprendre(None)[1], [])
