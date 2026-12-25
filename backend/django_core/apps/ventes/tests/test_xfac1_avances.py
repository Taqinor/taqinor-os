"""
XFAC1 — Avances client (paiement sans facture) + affectation multi-factures.

On enregistre une avance sans facture, on la ventile ensuite sur 2 factures,
chaque ``montant_du`` baisse du montant affecté, un paiement ne peut jamais
être sur-affecté (>montant), tests multi-tenant (cross-company 404).

Run :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_xfac1_avances -v 2
"""
from datetime import date
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.ventes.models import AffectationPaiement, Facture, Paiement

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


def make_company(slug='xfac1-co', nom='XFAC1 Co'):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_client(company, email='xfac1@example.com'):
    return Client.objects.create(
        company=company, nom='Avance', prenom='Client',
        email=email, telephone='+212600000051', adresse='Casablanca',
    )


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XFAC1AvancesTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.client_obj = make_client(self.company)
        self.admin = User.objects.create_user(
            username='xfac1_admin', password='x', role_legacy='admin',
            company=self.company,
        )
        self.api = auth(self.admin)

    def _facture(self, ttc='3000'):
        return Facture.objects.create(
            company=self.company,
            reference=f'FAC-{MONTH}-{Facture.objects.count() + 1:04d}',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            montant_ht=Decimal(ttc) / Decimal('1.20') * Decimal('1'),
            montant_tva=Decimal('0'), montant_ttc=Decimal(ttc),
            created_by=self.admin,
        )

    # ── 1. Enregistrer une avance sans facture ──
    def test_enregistrer_avance_creates_unaffected_payment(self):
        r = self.api.post(
            '/api/django/ventes/paiements/enregistrer-avance/', {
                'client': self.client_obj.id, 'montant': '5000',
                'date_paiement': timezone.now().date().isoformat(),
                'mode': 'virement',
            }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['statut_affectation'], 'non_affecte')
        self.assertIsNone(r.data['facture'])
        paiement = Paiement.objects.get(pk=r.data['id'])
        self.assertEqual(paiement.montant_disponible, Decimal('5000'))

    def test_enregistrer_avance_meme_cle_une_avance(self):
        """ACNC12 (C-ACNC-010) — même clé envoyée deux fois : une seule avance
        de 2 000, la 2e réponse rend la même ; sans clé : deux avances
        (inchangé). Mutant : retirer la relecture par clé ⇒ 2 avances."""
        url = '/api/django/ventes/paiements/enregistrer-avance/'
        corps = {'client': self.client_obj.id, 'montant': '2000',
                 'mode': 'virement', 'idempotency_key': 'ACNC12-AV'}
        r1 = self.api.post(url, corps, format='json')
        r2 = self.api.post(url, corps, format='json')
        self.assertEqual((r1.status_code, r2.status_code), (201, 201), r2.data)
        self.assertEqual(r2.data['id'], r1.data['id'])
        avances = Paiement.objects.filter(client=self.client_obj, facture__isnull=True)
        self.assertEqual(avances.count(), 1)
        sans = {k: v for k, v in corps.items() if k != 'idempotency_key'}
        self.api.post(url, sans, format='json')
        self.api.post(url, sans, format='json')
        self.assertEqual(avances.count(), 3)

    def test_enregistrer_avance_requires_positive_montant(self):
        r = self.api.post(
            '/api/django/ventes/paiements/enregistrer-avance/', {
                'client': self.client_obj.id, 'montant': '0',
                'date_paiement': timezone.now().date().isoformat(),
                'mode': 'virement',
            }, format='json')
        self.assertEqual(r.status_code, 400)

    def test_enregistrer_avance_entrees_invalides_repondent_400(self):
        # ENF11 — ``client`` non entier / date / mode / montant démesuré
        # finissaient en 500 (ValueError, DataError) : 400 nommés.
        url = '/api/django/ventes/paiements/enregistrer-avance/'
        base = {'client': self.client_obj.id, 'montant': '10',
                'date_paiement': timezone.now().date().isoformat(),
                'mode': 'virement'}
        for corps in (
                dict(base, client='None'),
                dict(base, date_paiement='pas-une-date'),
                dict(base, mode='0'),
                dict(base, montant='1e20'),
                dict(base, reference='x' * 121),
                # api-fuzz-full 27/10 (ENF11) : un NUL dans ``note`` faisait un
                # 500 à l'INSERT ; textes stricts (motif sans NUL publié).
                dict(base, note='a\x00b'), dict(base, reference='\x00'),
                dict(base, note={}), dict(base, reference=None)):
            r = self.api.post(url, corps, format='json')
            self.assertEqual(r.status_code, 400, (corps, r.data))
        self.assertFalse(Paiement.objects.exists())
        from core.champs_stricts import ChaineStricte
        from apps.ventes.views import openapi_docs as D
        for nom in ('note', 'reference'):
            self.assertIsInstance(D.EnregistrerAvanceRequest.fields[nom],
                                  ChaineStricte, nom)

    def test_enregistrer_avance_corps_tableau_400(self):
        # CI #997 — ``[null, null]`` levait AttributeError (500).
        r = self.api.post('/api/django/ventes/paiements/enregistrer-avance/',
                          [None, None], format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertFalse(Paiement.objects.exists())

    def test_avances_non_affectees_client_non_entier_400(self):
        # ENF11 — ``?client=abc`` levait ValueError (500).
        r = self.api.get(
            '/api/django/ventes/paiements/avances-non-affectees/?client=abc')
        self.assertEqual(r.status_code, 400, r.data)
        # CI #997 fuzz (24/10) : ``?client=`` publié entier — vide ou répété
        # = 400 aussi (il était lu « pas de filtre »).
        for brut in ('?client=', '?client=1&client=2'):
            r = self.api.get(
                '/api/django/ventes/paiements/avances-non-affectees/' + brut)
            self.assertEqual(r.status_code, 400, (brut, r.data))
        r = self.api.get(
            '/api/django/ventes/paiements/avances-non-affectees/'
            f'?client={self.client_obj.id}')
        self.assertEqual(r.status_code, 200, r.data)

    # ── 2. Ventiler une avance sur 2 factures ──
    def test_ventiler_avance_across_two_factures(self):
        avance = Paiement.objects.create(
            company=self.company, client=self.client_obj, facture=None,
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            montant=Decimal('5000'), date_paiement=timezone.now().date(),
            mode='virement', created_by=self.admin,
        )
        f1 = self._facture('2000')
        f2 = self._facture('2500')
        self.assertEqual(f1.montant_du, Decimal('2000'))
        self.assertEqual(f2.montant_du, Decimal('2500'))

        r1 = self.api.post(
            f'/api/django/ventes/paiements/{avance.id}/ventiler/',
            {'facture': f1.id, 'montant': '2000'}, format='json')
        self.assertEqual(r1.status_code, 201, r1.data)
        f1.refresh_from_db()
        self.assertEqual(f1.montant_du, Decimal('0'))
        self.assertEqual(f1.statut, Facture.Statut.PAYEE)

        r2 = self.api.post(
            f'/api/django/ventes/paiements/{avance.id}/ventiler/',
            {'facture': f2.id, 'montant': '2500'}, format='json')
        self.assertEqual(r2.status_code, 201, r2.data)
        f2.refresh_from_db()
        self.assertEqual(f2.montant_du, Decimal('0'))

        avance.refresh_from_db()
        # 5000 ventilés à 2000 + 2500 = 4500 : il reste 500 disponibles sur
        # l'avance (les DEUX factures sont soldées, mais l'avance elle-même
        # n'est pas totalement affectée).
        self.assertEqual(avance.statut_affectation, 'partiellement_affecte')
        self.assertEqual(avance.montant_disponible, Decimal('500'))

    # ── 3. Jamais de sur-affectation ──
    def test_ventiler_cannot_exceed_montant_disponible(self):
        avance = Paiement.objects.create(
            company=self.company, client=self.client_obj, facture=None,
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            montant=Decimal('1000'), date_paiement=timezone.now().date(),
            mode='virement', created_by=self.admin,
        )
        f1 = self._facture('5000')
        r = self.api.post(
            f'/api/django/ventes/paiements/{avance.id}/ventiler/',
            {'facture': f1.id, 'montant': '1500'}, format='json')
        self.assertEqual(r.status_code, 409)

    def test_ventiler_cannot_exceed_facture_montant_du(self):
        avance = Paiement.objects.create(
            company=self.company, client=self.client_obj, facture=None,
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            montant=Decimal('10000'), date_paiement=timezone.now().date(),
            mode='virement', created_by=self.admin,
        )
        f1 = self._facture('2000')
        r = self.api.post(
            f'/api/django/ventes/paiements/{avance.id}/ventiler/',
            {'facture': f1.id, 'montant': '3000'}, format='json')
        self.assertEqual(r.status_code, 409)

    # ── 4. Multi-tenant : cross-company 404 ──
    def test_ventiler_cross_company_facture_404(self):
        avance = Paiement.objects.create(
            company=self.company, client=self.client_obj, facture=None,
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            montant=Decimal('1000'), date_paiement=timezone.now().date(),
            mode='virement', created_by=self.admin,
        )
        other_company = make_company(slug='xfac1-other', nom='Other Co')
        other_client = make_client(other_company, email='other@example.com')
        other_facture = Facture.objects.create(
            company=other_company,
            reference=f'FAC-{MONTH}-OTH-0001',
            client=other_client, statut=Facture.Statut.EMISE,
            montant_ht=Decimal('1000'), montant_tva=Decimal('0'),
            montant_ttc=Decimal('1000'),
        )
        r = self.api.post(
            f'/api/django/ventes/paiements/{avance.id}/ventiler/',
            {'facture': other_facture.id, 'montant': '500'}, format='json')
        self.assertEqual(r.status_code, 404)

    def test_ventiler_sans_montant_400_jamais_500(self):
        """CI #1001 (fuzz) — `{"facture": id}` sans `montant` : 400 sous le
        champ, plus de `Decimal(None)` → 500 ; rien n'est affecté."""
        avance = Paiement.objects.create(
            company=self.company, client=self.client_obj, facture=None,
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            montant=Decimal('500'), date_paiement=timezone.now().date(),
            mode='virement', created_by=self.admin,
        )
        f1 = self._facture('2000')
        r = self.api.post(
            f'/api/django/ventes/paiements/{avance.id}/ventiler/',
            {'facture': f1.id}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('montant', r.data)
        self.assertFalse(AffectationPaiement.objects.filter(
            paiement=avance).exists())

    def test_ventiler_cross_company_paiement_404(self):
        other_company = make_company(slug='xfac1-other2', nom='Other Co 2')
        other_client = make_client(other_company, email='other2@example.com')
        other_avance = Paiement.objects.create(
            company=other_company, client=other_client, facture=None,
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            montant=Decimal('1000'), date_paiement=timezone.now().date(),
            mode='virement',
        )
        f1 = self._facture('2000')
        r = self.api.post(
            f'/api/django/ventes/paiements/{other_avance.id}/ventiler/',
            {'facture': f1.id, 'montant': '500'}, format='json')
        self.assertEqual(r.status_code, 404)

    def test_avances_non_affectees_list_scoped_by_company(self):
        Paiement.objects.create(
            company=self.company, client=self.client_obj, facture=None,
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            montant=Decimal('1000'), date_paiement=timezone.now().date(),
            mode='virement',
        )
        other_company = make_company(slug='xfac1-other3', nom='Other Co 3')
        other_client = make_client(other_company, email='other3@example.com')
        Paiement.objects.create(
            company=other_company, client=other_client, facture=None,
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            montant=Decimal('2000'), date_paiement=timezone.now().date(),
            mode='virement',
        )
        r = self.api.get('/api/django/ventes/paiements/avances-non-affectees/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 1)


class VentilerEntreeTests(SimpleTestCase):
    """CI #1001 (fuzz) — l'entrée de `ventiler` est validée par son
    sérialiseur publié (sans base)."""

    def _erreurs(self, corps):
        from apps.facturation.serializers import (
            PaiementVentilerRequestSerializer)
        entree = PaiementVentilerRequestSerializer(data=corps)
        return None if entree.is_valid() else entree.errors

    def test_montant_requis_et_positif_facture_entiere(self):
        self.assertIn('montant', self._erreurs({'facture': 2}))
        self.assertIn('montant', self._erreurs({'facture': 2, 'montant': '0'}))
        self.assertIn('facture', self._erreurs({'facture': '2', 'montant': '5'}))
        self.assertIsNone(self._erreurs({'facture': 2, 'montant': '10.50'}))
        self.assertIsNone(self._erreurs({'facture': 2, 'montant': 10}))


class RecuDAvanceSurLaPageDuClientTests(TestCase):
    """Décision du fondateur (25/12/2026) : la page de suivi propose le reçu
    d'une avance seulement si elle a servi EN ENTIER à la vente du chantier."""

    def setUp(self):
        self.company = make_company('xfac1-recu', 'XFAC1 Reçu')
        self.client_obj = make_client(self.company, 'xfac1-recu@example.invalid')
        self.devis, self.autre = self._devis('A'), self._devis('B')

    def _devis(self, suffixe):
        from apps.ventes.models import Devis
        return Devis.objects.create(
            company=self.company, client=self.client_obj, reference=f'DEV-XFAC1-{suffixe}',
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'))

    def _facture(self, devis, type_facture, numero):
        return Facture.objects.create(
            company=self.company, client=self.client_obj, devis=devis, type_facture=type_facture,
            statut=Facture.Statut.EMISE, reference=f'FAC-XFAC1-{numero}', montant_ttc=Decimal('18600'))

    def _avance(self, montant, *parts, jour=3, **champs):
        avance = Paiement.objects.create(
            company=self.company, client=self.client_obj, montant=Decimal(montant),
            date_paiement=date(2026, 12, jour), mode='virement', **champs)
        for facture, part in parts:
            AffectationPaiement.objects.create(
                company=self.company, paiement=avance, facture=facture, montant=Decimal(part))
        return avance

    def _recu(self, devis=None):
        """``(date annoncée, paiement dont le PDF est rendu)``."""
        from apps.ventes.selectors_portail import documents_du_chantier, pdf_recu_acompte
        pk = (devis or self.devis).pk
        with mock.patch('apps.ventes.utils.pdf.generate_recu_pdf', return_value=b'%PDF') as rendu:
            servi = pdf_recu_acompte(pk, self.company)
        self.assertEqual(servi is None, not rendu.called)
        paiement = rendu.call_args.args[0].pk if rendu.called else None
        return documents_du_chantier(pk, self.company)['acompte_le'], paiement

    def test_avance_servie_en_entier_a_la_vente(self):
        acompte = self._facture(self.devis, 'acompte', 1)
        solde = self._facture(self.devis, 'solde', 2)
        avance = self._avance('20000', (acompte, '18600'), (solde, '1400'))
        self.assertEqual(self._recu(), (date(2026, 12, 3), avance.pk))
        self.assertEqual(self._recu(self.autre), (None, None))
        # Le reçu nomme les factures réglées (la colonne était vide).
        from apps.ventes.utils.pdf import generate_recu_pdf
        with mock.patch('apps.ventes.utils.pdf._html_to_pdf', side_effect=lambda html: html):
            html = generate_recu_pdf(avance)
        self.assertIn(acompte.reference, html)
        self.assertIn(solde.reference, html)

    def test_avance_partagee_entamee_ou_rejetee_sans_recu(self):
        acompte = self._facture(self.devis, 'acompte', 1)
        ailleurs = self._facture(self.autre, 'acompte', 2)
        self._avance('10000', (acompte, '5000'), (ailleurs, '5000'))
        self._avance('9000', (acompte, '8600'))
        self._avance('1000', (acompte, '1000'), statut=Paiement.Statut.REJETE)
        self.assertEqual(self._recu(), (None, None))
        self.assertEqual(self._recu(self.autre), (None, None))

    def test_le_premier_en_date_l_emporte(self):
        acompte = self._facture(self.devis, 'acompte', 1)
        self._avance('5000', (acompte, '5000'), jour=5)
        direct = Paiement.objects.create(
            company=self.company, facture=acompte, montant=Decimal('5000'),
            date_paiement=date(2026, 12, 4), mode='virement')
        self.assertEqual(self._recu(), (date(2026, 12, 4), direct.pk))
        premiere = self._avance('2000', (acompte, '2000'), jour=2)
        self.assertEqual(self._recu(), (date(2026, 12, 2), premiere.pk))
