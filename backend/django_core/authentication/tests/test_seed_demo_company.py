"""Tests de la commande ``seed_demo_company`` (NTDMO1-5)."""
from django.core.management import call_command
from django.test import TestCase, override_settings

from authentication.models import Company, CustomUser


@override_settings(DEBUG=True)
class SeedDemoCompanyNTDMO1Test(TestCase):
    SLUG = 'taqinor-demo-full'

    def test_creates_company_profile_users_and_marks_demo(self):
        call_command('seed_demo_company', verbosity=0)
        company = Company.objects.get(slug=self.SLUG)
        # NTDMO8 — la société est marquée démo.
        self.assertTrue(company.est_demo)
        self.assertFalse(company.mode_presentation_actif)
        # Profil complet avec identité légale placeholder.
        profile = company.profile
        self.assertTrue(profile.ice)
        self.assertTrue(profile.identifiant_fiscal)
        self.assertTrue(profile.rc)
        # Utilisateurs connus créés et protégés.
        admin = CustomUser.objects.get(username='demo_admin_full')
        self.assertTrue(admin.is_protected)
        self.assertTrue(admin.check_password('DemoFull@2026!'))
        self.assertTrue(
            CustomUser.objects.filter(username='demo_resp_full').exists())

    def test_never_collides_with_seed_demo_company(self):
        call_command('seed_demo_company', verbosity=0)
        self.assertFalse(Company.objects.filter(slug='taqinor-demo').exists())

    def test_idempotent_run_twice_stable_counts(self):
        call_command('seed_demo_company', verbosity=0)
        c1 = Company.objects.count()
        u1 = CustomUser.objects.count()
        call_command('seed_demo_company', verbosity=0)
        self.assertEqual(Company.objects.count(), c1)
        self.assertEqual(CustomUser.objects.count(), u1)

    @override_settings(DEBUG=False)
    def test_refused_outside_debug_without_force(self):
        from django.core.management.base import CommandError
        with self.assertRaises(CommandError):
            call_command('seed_demo_company', verbosity=0)


@override_settings(DEBUG=True)
class SeedDemoLeadsNTDMO2Test(TestCase):
    SLUG = 'taqinor-demo-full'

    def setUp(self):
        call_command('seed_demo_company', verbosity=0)
        self.company = Company.objects.get(slug=self.SLUG)

    def test_lead_on_each_of_six_stages_and_lost(self):
        from apps.crm.models import Lead
        from apps.crm.stages import STAGES
        stages_present = set(
            Lead.objects.filter(company=self.company)
            .values_list('stage', flat=True))
        for key in STAGES:
            self.assertIn(key, stages_present, f'stage {key} manquant')
        lost = Lead.objects.filter(company=self.company, perdu=True)
        self.assertGreaterEqual(lost.count(), 3)
        # Les leads perdus portent un motif peuplé.
        self.assertTrue(all(bool(m) for m in lost.values_list(
            'motif_perte', flat=True)))

    def test_leads_dated_relative_to_now(self):
        from django.utils import timezone
        from apps.crm.models import Lead
        # Aucune date de création dans le futur, ~40 leads sur 12 mois.
        qs = Lead.objects.filter(company=self.company)
        self.assertGreaterEqual(qs.count(), 35)
        self.assertFalse(
            qs.filter(date_creation__gt=timezone.now()).exists())

    def test_some_future_relances(self):
        from django.utils import timezone
        from apps.crm.models import Lead
        self.assertTrue(
            Lead.objects.filter(
                company=self.company,
                relance_date__gte=timezone.now().date()).exists())


@override_settings(DEBUG=True)
class SeedDemoDevisNTDMO3Test(TestCase):
    SLUG = 'taqinor-demo-full'

    def setUp(self):
        call_command('seed_demo_company', verbosity=0)
        self.company = Company.objects.get(slug=self.SLUG)

    def test_devis_span_at_least_eight_months(self):
        from apps.ventes.models import Devis
        qs = Devis.objects.filter(company=self.company)
        self.assertGreaterEqual(qs.count(), 20)
        months = {(d.date_creation.year, d.date_creation.month) for d in qs}
        self.assertGreaterEqual(len(months), 8)

    def test_three_market_modes_present(self):
        from apps.ventes.models import Devis
        modes = set()
        for d in Devis.objects.filter(company=self.company):
            if d.etude_params:
                modes.add(d.etude_params.get('mode'))
            else:
                modes.add('residentiel')
        self.assertIn('residentiel', modes)
        self.assertIn('industriel', modes)
        self.assertIn('agricole', modes)

    def test_roughly_forty_percent_signed(self):
        from apps.ventes.models import Devis
        qs = Devis.objects.filter(company=self.company)
        signed = qs.filter(statut=Devis.Statut.ACCEPTE).count()
        self.assertGreaterEqual(signed, qs.count() * 0.3)

    def test_uses_reference_numbering(self):
        from apps.ventes.models import Devis
        refs = list(Devis.objects.filter(company=self.company)
                    .values_list('reference', flat=True))
        self.assertTrue(all(r.startswith('DEV-') for r in refs))
        self.assertEqual(len(refs), len(set(refs)))  # aucune collision


@override_settings(DEBUG=True)
class SeedDemoChantiersFacturesNTDMO4Test(TestCase):
    SLUG = 'taqinor-demo-full'

    def setUp(self):
        call_command('seed_demo_company', verbosity=0)
        self.company = Company.objects.get(slug=self.SLUG)

    def test_chantiers_created_some_receptionnes(self):
        from apps.installations.models import Installation
        qs = Installation.objects.filter(company=self.company)
        self.assertTrue(qs.exists())
        self.assertTrue(
            qs.filter(statut=Installation.Statut.RECEPTIONNE).exists())

    def test_aged_balance_has_three_plus_buckets(self):
        from django.utils import timezone
        from apps.ventes.models import Facture
        today = timezone.now().date()
        overdue = Facture.objects.filter(
            company=self.company, statut=Facture.Statut.EMISE,
            date_echeance__lt=today)
        buckets = set()
        for f in overdue:
            days = (today - f.date_echeance).days
            if days <= 30:
                buckets.add('0-30')
            elif days <= 60:
                buckets.add('31-60')
            elif days <= 90:
                buckets.add('61-90')
            else:
                buckets.add('90+')
        self.assertGreaterEqual(len(buckets), 3)

    def test_payment_mix(self):
        from apps.ventes.models import Facture, Paiement
        self.assertTrue(Facture.objects.filter(
            company=self.company, statut=Facture.Statut.PAYEE).exists())
        self.assertTrue(
            Paiement.objects.filter(company=self.company).exists())


@override_settings(DEBUG=True)
class SeedDemoSavStockNTDMO5Test(TestCase):
    SLUG = 'taqinor-demo-full'

    def setUp(self):
        call_command('seed_demo_company', verbosity=0)
        self.company = Company.objects.get(slug=self.SLUG)

    def test_tickets_span_four_plus_statuses(self):
        from apps.sav.models import Ticket
        statuts = set(Ticket.objects.filter(company=self.company)
                      .values_list('statut', flat=True))
        self.assertGreaterEqual(len(statuts), 4)

    def test_active_maintenance_contracts(self):
        from apps.sav.models import ContratMaintenance
        self.assertGreaterEqual(
            ContratMaintenance.objects.filter(
                company=self.company, actif=True).count(), 3)

    def test_stock_movements_span_six_plus_months(self):
        from apps.stock.models import MouvementStock
        months = {(m.date.year, m.date.month) for m in
                  MouvementStock.objects.filter(company=self.company)}
        self.assertGreaterEqual(len(months), 6)

    def test_some_pieces_consumed(self):
        from apps.sav.models import PieceConsommee
        self.assertTrue(
            PieceConsommee.objects.filter(company=self.company).exists())


@override_settings(DEBUG=True)
class SeedDemoFacturesCoherenceTest(TestCase):
    """AFAC106 (C-AFAC-VER2-030) — `seed_demo` : l'auditeur de cohérence ne
    relève aucune violation de facturation sur la société démo."""

    def test_factures_demo_coherentes(self):
        from datetime import timedelta
        from decimal import Decimal

        from django.utils import timezone

        from apps.ventes.coherence.moteur import run_audit
        from apps.ventes.models import Facture, Paiement
        call_command('seed_demo', verbosity=0)
        company = Company.objects.get(slug='taqinor-demo')
        rapport = run_audit(company=company, persist=False).as_json()
        self.assertEqual(
            [v for v in rapport['violations']
             if v.get('object_type') == 'facture'], [])
        payee = Facture.objects.get(company=company, reference='FAC-DEMO-0002')
        self.assertEqual(payee.statut, Facture.Statut.PAYEE)
        self.assertEqual(payee.montant_du, Decimal('0'))
        jour = timezone.now().date()  # le même « aujourd'hui » que le seed
        self.assertEqual(payee.date_emission, jour - timedelta(days=35))
        self.assertEqual(payee.date_echeance, jour - timedelta(days=5))
        paiement = Paiement.objects.get(facture=payee)
        self.assertEqual(paiement.statut, Paiement.Statut.ENCAISSE)
        self.assertEqual(paiement.montant, payee.total_ttc)
        self.assertEqual(
            Facture.objects.get(company=company, reference='FAC-DEMO-0001'
                                ).statut, Facture.Statut.EMISE)
        # Rejoué : toujours un seul paiement.
        call_command('seed_demo', verbosity=0)
        self.assertEqual(Paiement.objects.filter(facture=payee).count(), 1)

    def test_prochaine_echeance_decoule_de_l_echeancier(self):
        # ACHT1434 — FAC-DEMO-0001 (hors échéancier) rognait l'acompte de
        # DEV-DEMO-0003 : la « prochaine échéance » du chantier ne découlait
        # plus de l'échéancier du devis.
        from decimal import Decimal

        from apps.ventes.models import Devis, Facture
        from apps.ventes.vente_facturation import etat_vente, plan_facturation
        call_command('seed_demo', verbosity=0)
        company = Company.objects.get(slug='taqinor-demo')
        self.assertIsNone(Facture.objects.get(
            company=company, reference='FAC-DEMO-0001').bon_commande_id)
        devis = Devis.objects.get(company=company, reference='DEV-DEMO-0003')
        plan = plan_facturation(devis)
        self.assertEqual(plan['hors_tranche'], [])
        premiere = plan['tranches'][0]
        self.assertEqual(premiere['statut'], 'a_faire')
        self.assertEqual(premiere['montant_ttc'], premiere['cible_cumul_ttc'])
        echeance = etat_vente(devis)['prochaines_echeances'][0]
        self.assertEqual(Decimal(echeance['montant_ttc']),
                         premiere['montant_ttc'])


@override_settings(DEBUG=True)
class SeedDemoPortailSavQAH12Test(TestCase):
    """QAH12 — `seed_demo` sème un compte portail client + tickets SAV."""

    def test_portail_account_and_sav_seeded_idempotent(self):
        from apps.portail.models import ComptePortailClient
        from apps.sav.models import Equipement, Ticket
        call_command('seed_demo', verbosity=0)
        company = Company.objects.get(slug='taqinor-demo')
        user = CustomUser.objects.get(username='demo_portail')
        self.assertEqual(user.portee, CustomUser.PORTEE_PORTAIL_CLIENT)
        self.assertEqual(user.company_id, company.id)
        self.assertTrue(user.check_password('Portail@2026!'))
        self.assertTrue(ComptePortailClient.objects.filter(
            company=company, client_id=user.portail_client_id).exists())
        self.assertEqual(Ticket.objects.filter(company=company).count(), 3)
        self.assertEqual(
            Equipement.objects.filter(company=company).count(), 2)
        # Idempotent : 2e passage, aucun doublon.
        call_command('seed_demo', verbosity=0)
        self.assertEqual(
            CustomUser.objects.filter(username='demo_portail').count(), 1)
        self.assertEqual(Ticket.objects.filter(company=company).count(), 3)
        self.assertEqual(
            Equipement.objects.filter(company=company).count(), 2)


@override_settings(DEBUG=True)
class SeedDemoNomsDesComptesTest(TestCase):
    """ACHT1506 — aucun compte de démonstration ne s'affiche par son adresse."""

    COMPTES = ('demo_admin', 'demo_resp', 'demo_tech', 'demo_tech2', 'demo_portail')

    def test_acht1506_chaque_compte_de_demo_a_un_nom_distinct(self):
        call_command('seed_demo', verbosity=0)
        noms = [CustomUser.objects.get(username=u).get_full_name() for u in self.COMPTES]
        self.assertTrue(all(noms), noms)
        self.assertEqual(len(set(noms)), len(noms), noms)

    def test_acht1506_rejouer_ne_nomme_que_les_comptes_de_demo_sans_nom(self):
        call_command('seed_demo', verbosity=0)
        company = Company.objects.get(slug='taqinor-demo')
        CustomUser.objects.filter(username='demo_admin').update(first_name='', last_name='')
        CustomUser.objects.filter(username='demo_resp').update(first_name='Sara', last_name='')
        autre = CustomUser.objects.create_user(
            username='autre-1506', password='x', company=company)
        call_command('seed_demo', verbosity=0)
        self.assertEqual(
            CustomUser.objects.get(username='demo_admin').get_full_name(), 'Nadia Berrada')
        self.assertEqual(
            CustomUser.objects.get(username='demo_resp').get_full_name(), 'Sara')
        autre.refresh_from_db()
        self.assertEqual(autre.get_full_name(), '')

    def test_acht1506_les_comptes_de_la_societe_complete_ont_un_nom(self):
        """Mutant : créer ``demo_admin_full`` sans prénom ni nom ⇒ échec."""
        from authentication.management.commands.seed_demo import Command

        def noms():
            return [CustomUser.objects.get(username=u).get_full_name()
                    for u in ('demo_admin_full', 'demo_resp_full')]
        call_command('seed_demo_company', verbosity=0)
        self.assertEqual(noms(), ['Salma Chraibi', 'Mehdi Lahlou'])
        tous = list(Command.NOMS_DES_COMPTES.values())
        self.assertEqual(len(set(tous)), len(tous), tous)
        CustomUser.objects.filter(username='demo_admin_full').update(first_name='', last_name='')
        CustomUser.objects.filter(username='demo_resp_full').update(first_name='Sara', last_name='')
        for _ in range(2):  # le second passage ne change rien
            call_command('seed_demo_company', verbosity=0)
            self.assertEqual(noms(), ['Salma Chraibi', 'Sara'])
