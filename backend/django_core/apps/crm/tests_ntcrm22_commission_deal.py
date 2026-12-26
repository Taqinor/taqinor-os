"""NTCRM22 — Commission apporteur calculée automatiquement à l'acceptation
du devis lié à un DealEnregistre APPROUVE."""
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Apporteur, DealEnregistre, Lead
from apps.crm.clients_identite import resolve_client_for_lead
from apps.parametres.models import CompanyProfile
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from core.events import devis_accepted

User = get_user_model()


class CommissionDealTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor NTCRM22', slug='taqinor-ntcrm22')
        # ACRM66 — la commission n'est calculée que réglage ALLUMÉ.
        CompanyProfile.objects.update_or_create(
            company=self.company, defaults={'apporteurs_actif': True})
        self.apporteur = Apporteur.objects.create(
            company=self.company, nom='Apporteur commission',
            taux_commission_pct=Decimal('5.00'))
        self.lead = Lead.objects.create(company=self.company, nom='Lead deal')
        self.deal = DealEnregistre.objects.create(
            company=self.company, apporteur=self.apporteur, lead=self.lead,
            statut=DealEnregistre.Statut.APPROUVE)
        self.client_obj = resolve_client_for_lead(self.lead)
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_obj, lead=self.lead,
            reference='DVC1', statut=Devis.Statut.ACCEPTE)
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau NTCRM22', prix_vente=Decimal('10000'))
        LigneDevis.objects.create(
            devis=self.devis, produit=self.produit, designation='Panneau', quantite=1,
            prix_unitaire=Decimal('10000.00'))

    def test_commission_calculee_et_statut_a_payer(self):
        devis_accepted.send(
            sender='test', devis=self.devis, user=None, ancien_statut='envoye')
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.statut, DealEnregistre.Statut.A_PAYER)
        self.assertEqual(self.deal.montant_commission_du, Decimal('500.00'))

    def test_deal_non_approuve_ignore(self):
        self.deal.statut = DealEnregistre.Statut.EN_ATTENTE
        self.deal.save(update_fields=['statut'])
        devis_accepted.send(
            sender='test', devis=self.devis, user=None, ancien_statut='envoye')
        self.deal.refresh_from_db()
        self.assertIsNone(self.deal.montant_commission_du)

    def test_sans_taux_commission_ignore(self):
        self.apporteur.taux_commission_pct = None
        self.apporteur.save(update_fields=['taux_commission_pct'])
        devis_accepted.send(
            sender='test', devis=self.devis, user=None, ancien_statut='envoye')
        self.deal.refresh_from_db()
        self.assertIsNone(self.deal.montant_commission_du)

    # ── APOD25 : le devis accepté est modifié par le Directeur ──────────────
    def _modifier_le_prix(self, prix, devis=None):
        """PATCH de la ligne par le Directeur, passe-outre demandé."""
        directeur = User.objects.filter(username='dir_ntcrm22').first()
        if directeur is None:
            role = Role.objects.create(
                company=self.company, nom='Directeur NTCRM22', est_systeme=True,
                permissions=list(DIRECTEUR_PERMISSIONS))
            directeur = User.objects.create_user(
                username='dir_ntcrm22', password='x', company=self.company,
                role=role)
        api = APIClient()
        api.force_authenticate(directeur)
        ligne = (devis or self.devis).lignes.get()
        reponse = api.patch(
            f'/api/django/ventes/devis-lignes/{ligne.pk}/',
            {'prix_unitaire': prix}, format='json',
            HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.prix_unitaire, Decimal(prix))
        self.deal.refresh_from_db()
        return self.deal.montant_commission_du

    def _commission_due(self):
        """10 % sur 100 000 HT : 10 000 à payer."""
        self.apporteur.taux_commission_pct = Decimal('10.00')
        self.apporteur.save(update_fields=['taux_commission_pct'])
        LigneDevis.objects.filter(devis=self.devis).update(
            prix_unitaire=Decimal('100000'))
        devis_accepted.send(
            sender='test', devis=self.devis, user=None, ancien_statut='envoye')
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.montant_commission_du, Decimal('10000.00'))

    def test_commission_a_payer_suit_le_devis_modifie(self):
        self._commission_due()
        self.assertEqual(self._modifier_le_prix('80000'), Decimal('8000.00'))
        self.assertEqual(self.deal.statut, DealEnregistre.Statut.A_PAYER)

    def test_commission_pas_a_payer_ou_parquee_ne_bouge_pas(self):
        self._commission_due()
        for reglage, statut in ((True, DealEnregistre.Statut.REJETE),
                                (False, DealEnregistre.Statut.A_PAYER)):
            with self.subTest(reglage=reglage, statut=statut):
                CompanyProfile.objects.filter(company=self.company).update(
                    apporteurs_actif=reglage)
                DealEnregistre.objects.filter(pk=self.deal.pk).update(
                    statut=statut)
                prix = '80000' if reglage else '70000'
                self.assertEqual(self._modifier_le_prix(prix),
                                 Decimal('10000.00'))

    def test_un_devis_plus_recent_porte_la_commission(self):
        self._commission_due()
        recent = Devis.objects.create(
            company=self.company, client=self.client_obj, lead=self.lead,
            reference='DVC2', statut=Devis.Statut.ACCEPTE)
        LigneDevis.objects.create(
            devis=recent, produit=self.produit, designation='Batterie', quantite=1,
            prix_unitaire=Decimal('50000.00'))
        self.assertEqual(self._modifier_le_prix('80000'), Decimal('10000.00'))
        self.assertEqual(self._modifier_le_prix('60000', recent),
                         Decimal('6000.00'))

    def test_panne_du_recalcul_le_geste_est_garde(self):
        """Une erreur base dans le recalcul n'annule que le recalcul."""
        self._commission_due()

        def panne(*_args, **_kwargs):
            with connection.cursor() as curseur:
                curseur.execute('SELECT 1/0')

        with mock.patch.object(DealEnregistre, 'save', panne):
            self.assertEqual(self._modifier_le_prix('80000'),
                             Decimal('10000.00'))


class APayerEndpointTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor NTCRM22b', slug='taqinor-ntcrm22b')
        # ACRM66 — `deals-enregistres/a-payer/` n'est servi que réglage allumé.
        CompanyProfile.objects.update_or_create(
            company=self.company, defaults={'apporteurs_actif': True})
        self.role = Role.objects.create(
            company=self.company, nom='Comptable', permissions=['crm_creer'])
        self.user = User.objects.create_user(
            username='compta_ntcrm22', password='x',
            company=self.company, role=self.role)
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def test_liste_seulement_les_a_payer(self):
        apporteur = Apporteur.objects.create(company=self.company, nom='A')
        lead1 = Lead.objects.create(company=self.company, nom='L1')
        lead2 = Lead.objects.create(company=self.company, nom='L2')
        DealEnregistre.objects.create(
            company=self.company, apporteur=apporteur, lead=lead1,
            statut=DealEnregistre.Statut.A_PAYER,
            montant_commission_du=Decimal('300.00'))
        DealEnregistre.objects.create(
            company=self.company, apporteur=apporteur, lead=lead2,
            statut=DealEnregistre.Statut.EN_ATTENTE)

        resp = self.api.get('/api/django/crm/deals-enregistres/a-payer/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(len(resp.data), 1)
        self.assertEqual(resp.data[0]['statut'], 'a_payer')
