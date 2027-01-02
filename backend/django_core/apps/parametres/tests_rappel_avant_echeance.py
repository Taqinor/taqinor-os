"""Le délai du rappel avant la date limite se règle à l'écran, et 0 le coupe
VRAIMENT : réglage par la route de l'écran, puis la vraie tâche planifiée."""
from datetime import timedelta
from decimal import Decimal

from django.core import mail
from django.test import override_settings

from apps.crm.models import Client
from apps.parametres.models_audit import SettingsAuditLog
from apps.parametres.selectors import derniere_modification_par_onglet
from apps.parametres.tests_envois_clients import URL, EnvoisClientsBase
from apps.ventes.models import Facture
from apps.ventes.scheduled import casablanca_today, pre_echeance_reminders

ENREGISTRER = '/api/django/parametres/update/'


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class RappelAvantEcheanceTests(EnvoisClientsBase):
    def setUp(self):
        super().setUp()
        client = Client.objects.create(
            company=self.societe, nom='Rappel', email='client@example.com')
        Facture.objects.create(
            company=self.societe, client=client, reference='FAC-RAPPEL-1',
            statut=Facture.Statut.EMISE, montant_ht=Decimal('100'),
            montant_tva=Decimal('20'), montant_ttc=Decimal('120'),
            date_echeance=casablanca_today() + timedelta(days=5))

    def regler(self, jours):
        return self.api.patch(
            ENREGISTRER, {'rappel_pre_echeance_jours': jours}, format='json')

    def test_zero_coupe_le_rappel_et_cinq_le_remet(self):
        self.assertEqual(self.regler(0).status_code, 200)
        self.assertEqual(pre_echeance_reminders(), 0)
        self.assertEqual(mail.outbox, [])
        self.assertEqual(self.regler(5).status_code, 200)
        self.assertEqual(pre_echeance_reminders(), 1)

    def test_un_delai_hors_bornes_est_refuse_en_francais(self):
        """Un très grand délai faisait déborder la date calculée par la tâche,
        donc le rappel de TOUTES les sociétés."""
        for jours in (-1, 366, 2147483647):
            rep = self.regler(jours)
            self.assertEqual(rep.status_code, 400, jours)
            self.assertIn('entre 0 et 365 jours', str(rep.json()))
        self.assertEqual(self.regler(365).status_code, 200)
        pre_echeance_reminders()

    def test_le_changement_est_au_journal_de_cet_ecran(self):
        self.regler(3)
        trace = SettingsAuditLog.objects.get(
            company=self.societe, field='rappel_pre_echeance_jours')
        self.assertEqual((trace.old_value, trace.new_value), ('5', '3'))
        self.assertIn('envois', derniere_modification_par_onglet(self.societe))

    def test_la_page_rend_le_delai_enregistre(self):
        self.assertEqual(
            self.api.get(URL).json()['rappel_avant_echeance_jours'], 5)
        self.regler(0)
        self.assertEqual(
            self.api.get(URL).json()['rappel_avant_echeance_jours'], 0)
