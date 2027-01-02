"""Tests NTDATA39 — diffusion WhatsApp d'un LIEN (GATED fondateur).

Couvre :
  * SANS clé WhatsApp : aucun envoi, aucun log de message, ``last_sent_at``
    intact — no-op total ;
  * AVEC le canal armé : un message part, et il contient le LIEN (jamais la
    pièce jointe) ;
  * le lien mène à l'écran du rapport, sans jeton (``tests_aud803_…`` dit qui
    l'ouvre) ;
  * le canal email reste STRICTEMENT inchangé.
"""
from datetime import date, datetime
from unittest import mock

from django.test import TestCase, override_settings

from apps.stock.models import Produit
from authentication.models import Company

from . import diffusion_views
from .models import EnvoiRapport, SavedReport
from .scheduled_reports import email_saved_reports
from .tests_envois_periodes import prospects_sur
from apps.reporting.tests_f25_droits_destinataire import comptes_internes

try:  # pragma: no cover
    from zoneinfo import ZoneInfo
    TZ = ZoneInfo('Africa/Casablanca')
except Exception:  # pragma: no cover
    TZ = None


class LienDuMessageTests(TestCase):
    def test_le_lien_mene_a_l_ecran_sans_aucun_jeton(self):
        rapport = SavedReport.objects.create(
            company=Company.objects.create(nom='LienCo'), name='Ventes',
            target_kind='sales')
        lien = diffusion_views.lien_rapport(rapport)
        self.assertTrue(lien.endswith(f'/reporting/rapport-recu/{rapport.pk}'), lien)
        corps = diffusion_views.corps_message(rapport, lien)
        self.assertIn('après connexion', corps)
        self.assertNotIn('7 jours', corps)


class DiffusionWhatsAppGateTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='WaCo')
        comptes_internes(self.company, 'tel@wa.ma', phone_number='0600000000')
        # « stock » : un état à ce jour, sans période.
        Produit.objects.create(company=self.company, nom='P', sku='WA-P',
                               prix_vente=1, quantite_stock=1)
        self.report = SavedReport.objects.create(
            company=self.company, name='Stock', target_kind='stock',
            schedule='daily', canal='whatsapp',
            destinataires_whatsapp='+212600000000')

    def _lancer(self, arme, envoi):
        with mock.patch('apps.notifications.services.whatsapp_bsp_actif',
                        return_value=arme), mock.patch(
                'apps.notifications.services.send_whatsapp_campaign_message',
                envoi):
            return email_saved_reports()

    def _journal(self):
        envoi = EnvoiRapport.objects.get(saved_report=self.report)
        return envoi.statut, envoi.erreur

    def test_sans_cle_aucun_envoi(self):
        envoi = mock.Mock()
        self.assertEqual(self._lancer(False, envoi), 0)
        envoi.assert_not_called()
        statut, erreur = self._journal()
        self.assertEqual(statut, 'non_configure')
        self.assertIn('non configuré', erreur)

    def test_sans_numero_aucun_envoi(self):
        self.report.destinataires_whatsapp = ''
        self.report.save()
        self.assertEqual(self._lancer(True, mock.Mock()), 0)
        statut, erreur = self._journal()
        self.assertEqual(statut, 'sans_destinataire')
        self.assertIn('Aucun numéro', erreur)

    def test_avec_canal_arme_un_message_avec_le_lien_part(self):
        envoi = mock.Mock(return_value={'provider': 'bsp'})
        self.assertEqual(self._lancer(True, envoi), 1)
        recu = envoi.call_args.kwargs
        self.assertEqual(recu['recipient'], '+212600000000')
        self.assertIn(f'/reporting/rapport-recu/{self.report.pk}', recu['body'])
        # Le message porte un LIEN, jamais la pièce jointe.
        self.assertNotIn('.xlsx', recu['body'])

    def test_tache_planifiee_no_op_sans_cle(self):
        with mock.patch('apps.notifications.services.whatsapp_bsp_actif',
                        return_value=False):
            self.assertEqual(email_saved_reports(), 0)
        self.report.refresh_from_db()
        self.assertIsNone(self.report.last_sent_at)

    def test_tache_planifiee_envoie_quand_le_canal_est_arme(self):
        with mock.patch('apps.notifications.services.whatsapp_bsp_actif',
                        return_value=True):
            with mock.patch(
                    'apps.notifications.services.'
                    'send_whatsapp_campaign_message',
                    return_value={'provider': 'bsp'}):
                self.assertEqual(email_saved_reports(), 1)
        self.report.refresh_from_db()
        self.assertIsNotNone(self.report.last_sent_at)


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    ANYMAIL={'SENDINBLUE_API_KEY': 'test-key'})
class CanalEmailInchangeTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='MailCo')
        comptes_internes(self.company, 'boss@example.com')
        prospects_sur(self.company, date(2026, 6, 16), date(2026, 6, 16))

    def test_defaut_email_et_piece_jointe_conservee(self):
        rapport = SavedReport.objects.create(
            company=self.company, name='Quotidien', target_kind='sales',
            schedule='daily', recipients='boss@example.com')
        self.assertEqual(rapport.canal, 'email')
        from django.core import mail
        with mock.patch('apps.reporting.scheduled_reports._casablanca_now',
                        return_value=datetime(2026, 6, 17, 6, 0, tzinfo=TZ)):
            self.assertEqual(email_saved_reports(), 1)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(len(mail.outbox[0].attachments), 1)

    def test_liste_des_numeros_nettoyee(self):
        rapport = SavedReport.objects.create(
            company=self.company, name='R', target_kind='sales',
            destinataires_whatsapp=' +212600000001, +212600000002 ;\n'
                                   '+212600000003 ')
        self.assertEqual(rapport.whatsapp_list(),
                         ['+212600000001', '+212600000002', '+212600000003'])
