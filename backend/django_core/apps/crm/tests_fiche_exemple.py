"""PEM20 — la fiche d'exemple est absente des querysets par défaut."""
from django.test import TestCase
from django.utils import timezone

from apps.crm.models import Lead
from apps.crm.models_cadence import RelanceEtape
from apps.crm.models_clients import Client
from apps.crm.serializers import LeadSerializer
from apps.crm.serializers_clients import ClientSerializer
from testkit.factories import CompanyFactory


class ManagerTests(TestCase):

    def setUp(self):
        self.company = CompanyFactory()
        self.vrai = Lead.objects.create(company=self.company, nom='Vrai')
        self.lead = Lead.all_objects.create(
            company=self.company, nom='Exemple', exemple=True)
        self.client_reel = Client.objects.create(
            company=self.company, nom='Vrai')
        self.client_exemple = Client.all_objects.create(
            company=self.company, nom='Exemple', exemple=True)

    def test_exemple_absent_par_defaut(self):
        for modele, vrai, exemple in (
                (Lead, self.vrai, self.lead),
                (Client, self.client_reel, self.client_exemple)):
            with self.subTest(modele=modele.__name__):
                ids = modele.objects.filter(company=self.company)
                self.assertEqual([o.pk for o in ids], [vrai.pk])
                self.assertIs(modele._default_manager.model, modele)
                self.assertFalse(
                    modele._default_manager.filter(pk=exemple.pk).exists())
                self.assertEqual(
                    modele.all_objects.filter(company=self.company).count(), 2)
                self.assertFalse(vrai.exemple)

    def test_etape_garde_son_lead(self):
        etape = RelanceEtape.objects.create(
            company=self.company, lead=self.lead, ordre=1,
            due_date=timezone.localdate(), canal='appel')
        relue = RelanceEtape.objects.get(pk=etape.pk)
        self.assertEqual(relue.lead.pk, self.lead.pk)
        relue.lead.refresh_from_db()

    def test_relation_inverse_exclut_l_exemple(self):
        Lead.all_objects.filter(pk__in=[self.vrai.pk, self.lead.pk]).update(
            client=self.client_reel)
        self.assertEqual(
            [o.pk for o in self.client_reel.leads.all()], [self.vrai.pk])

    def test_code_parrainage_pose_en_base(self):
        relu = Client.all_objects.get(pk=self.client_exemple.pk)
        self.assertEqual(relu.code_parrainage, f'TQ-{relu.pk}')

    def test_jamais_saisi_par_l_api(self):
        for serializer in (LeadSerializer, ClientSerializer):
            with self.subTest(serializer=serializer.__name__):
                champ = serializer().fields.get('exemple')
                self.assertTrue(champ is None or champ.read_only)
