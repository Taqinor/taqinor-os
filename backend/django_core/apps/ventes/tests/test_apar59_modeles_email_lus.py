"""APAR59 — les modèles d'e-mail éditables ``devis``, ``facture`` et ``relance``
(Paramètres › E-mails) sont LUS par ``send_document_email`` et
``composer_relance_email`` ; sans personnalisation, le texte codé actuel reste
identique octet pour octet.

Run :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_apar59_modeles_email_lus -v 2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.parametres.models_email import EmailTemplate
from apps.ventes.models import Devis, EmailLog, Facture

User = get_user_model()

LOCMEM = 'django.core.mail.backends.locmem.EmailBackend'


@override_settings(EMAIL_BACKEND=LOCMEM)
class ModelesEmailLusTests(TestCase):
    def setUp(self):
        from authentication.models import Company
        self.company = Company.objects.create(nom='APAR59 Co', slug='apar59-co')
        self.user = User.objects.create_user(
            username='apar59-resp', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Alaoui', prenom='Karim',
            email='karim.apar59@example.ma', telephone='+212600005900')
        self.facture = Facture.objects.create(
            company=self.company, reference='FAC-APAR59-0001',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20.00'))
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-APAR59-0001',
            client=self.client_obj, statut=Devis.Statut.ENVOYE,
            taux_tva=Decimal('20.00'))
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def _modele(self, cle, corps, sujet=''):
        return EmailTemplate.objects.create(
            company=self.company, cle=cle, sujet=sujet, corps=corps)

    def _envoyer_facture(self):
        resp = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/envoyer-email/',
            {'attach_pdf': False}, format='json')
        self.assertEqual(resp.status_code, 202, resp.data)
        return EmailLog.objects.get(pk=resp.data['email_log_id'])

    def test_modele_facture_personnalise_est_le_corps(self):
        self._modele('facture', 'CORPS-PROBE {reference}',
                     sujet='SUJET-PROBE {reference}')
        log = self._envoyer_facture()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].body, 'CORPS-PROBE FAC-APAR59-0001')
        self.assertEqual(mail.outbox[0].subject, 'SUJET-PROBE FAC-APAR59-0001')
        log.refresh_from_db()
        self.assertEqual(log.corps, 'CORPS-PROBE FAC-APAR59-0001')

    def test_modele_devis_personnalise_est_le_corps(self):
        from apps.ventes.email_service import send_document_email
        self._modele('devis', 'DEVIS-PROBE {nom} {reference}')
        log = send_document_email(self.devis, user=self.user, attach_pdf=False)
        self.assertEqual(mail.outbox[0].body,
                         'DEVIS-PROBE Alaoui Karim DEV-APAR59-0001')
        # Sujet non personnalisé → sujet codé actuel.
        self.assertEqual(mail.outbox[0].subject, 'Votre devis DEV-APAR59-0001')
        log.refresh_from_db()
        self.assertEqual(log.corps, 'DEVIS-PROBE Alaoui Karim DEV-APAR59-0001')

    def test_modele_relance_personnalise_est_le_corps(self):
        from apps.ventes.email_service import (
            composer_relance_email, send_relance_email,
        )
        self._modele('relance', 'RELANCE-PROBE {reference}')
        sujet, corps = composer_relance_email(self.facture)
        self.assertEqual(corps, 'RELANCE-PROBE FAC-APAR59-0001')
        log = send_relance_email(self.facture, user=self.user)
        self.assertEqual(mail.outbox[0].body, 'RELANCE-PROBE FAC-APAR59-0001')
        log.refresh_from_db()
        self.assertEqual(log.corps, 'RELANCE-PROBE FAC-APAR59-0001')

    def test_message_saisi_prime_sur_le_modele_relance(self):
        from apps.ventes.email_service import composer_relance_email
        self._modele('relance', 'RELANCE-PROBE {reference}')
        _sujet, corps = composer_relance_email(
            self.facture, message='Note saisie {reference}')
        self.assertNotIn('RELANCE-PROBE', corps)
        self.assertIn('Note saisie FAC-APAR59-0001', corps)

    def test_relance_une_seule_salutation(self):
        """AARG25 — le message du niveau qui salue déjà ne l'est pas deux fois."""
        from apps.ventes.email_service import composer_relance_email
        _sujet, corps = composer_relance_email(
            self.facture, niveau_nom='Rappel courtois',
            message='Bonjour, sauf erreur la facture {reference} reste due.')
        self.assertEqual(corps.count('Bonjour'), 1)
        self.assertTrue(corps.startswith(
            'Bonjour Alaoui Karim,\n\nSauf erreur la facture FAC-APAR59-0001'))
        _sujet, sans_salut = composer_relance_email(
            self.facture, message='Merci de régler {reference}, sous 8 jours.')
        self.assertIn(
            '\n\nMerci de régler FAC-APAR59-0001, sous 8 jours.\n\n', sans_salut)

    def test_sans_personnalisation_texte_actuel_identique(self):
        log = self._envoyer_facture()
        self.assertTrue(mail.outbox[0].body.startswith(
            'Bonjour Alaoui Karim,\n\nVeuillez trouver ci-joint votre facture '
            'FAC-APAR59-0001.\n\nNous restons à votre disposition pour toute '
            'question.\n\nCordialement,\n'))
        self.assertEqual(mail.outbox[0].subject, 'Votre facture FAC-APAR59-0001')
        self.assertEqual(log.corps, mail.outbox[0].body)

    def test_modele_vide_garde_le_texte_actuel(self):
        """Une ligne enregistrée mais laissée vide n'est pas une
        personnalisation : le texte codé reste."""
        self._modele('facture', '   ')
        self._envoyer_facture()
        self.assertTrue(mail.outbox[0].body.startswith(
            'Bonjour Alaoui Karim,\n\nVeuillez trouver ci-joint votre facture'))

    @override_settings(PUBLIC_BASE_URL='')
    def test_modele_reinitialise_sans_lien_possible_garde_le_ci_joint(self):
        """APAR83 (C-APAR-VER-020) — un texte à ``{lien}`` quand aucun lien ne
        peut être fait (ni adresse publique ni requête) : texte codé, jamais
        « au lien suivant : » suivi de rien."""
        from apps.parametres.models_email import EMAIL_TEMPLATE_DEFAULTS
        from apps.ventes.email_service import (
            composer_relance_email, send_document_email,
        )
        for cle in ('facture', 'relance'):
            self._modele(cle, EMAIL_TEMPLATE_DEFAULTS[cle]['corps'],
                         sujet=EMAIL_TEMPLATE_DEFAULTS[cle]['sujet'])
        log = send_document_email(self.facture, attach_pdf=False)
        self.assertIn('Veuillez trouver ci-joint votre facture', log.corps)
        self.assertNotIn('au lien suivant :', log.corps)
        _sujet, corps = composer_relance_email(self.facture)
        self.assertNotIn('Petit rappel concernant', corps)
        self.assertIn('FAC-APAR59-0001', corps)

    def test_corps_explicite_de_l_appelant_prime(self):
        self._modele('facture', 'CORPS-PROBE {reference}')
        resp = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/envoyer-email/',
            {'attach_pdf': False, 'corps': 'Corps tapé'}, format='json')
        self.assertEqual(resp.status_code, 202, resp.data)
        self.assertEqual(mail.outbox[0].body, 'Corps tapé')

    def test_client_arabe_recoit_le_modele_arabe(self):
        """ASOC83 — client ``langue_document='ar'`` : l'envoi du devis et la
        pré-échéance portent le sujet/corps ARABES de la société ; traduction
        vide → repli FR."""
        from apps.ventes.email_service import send_pre_echeance_email
        from apps.ventes.tests.test_qj14_email_send import rendu_ok
        rendu_ok(self)
        self.client_obj.langue_document = 'ar'
        self.client_obj.save(update_fields=['langue_document'])
        EmailTemplate.objects.create(
            company=self.company, cle='envoi_devis',
            sujet='Devis FR {reference}', corps='Corps FR {reference}',
            sujet_ar='عرض {reference}', corps_ar='نص عربي {reference}')
        EmailTemplate.objects.create(
            company=self.company, cle='pre_echeance',
            sujet='Echeance FR {reference}', corps='Rappel FR {reference}',
            sujet_ar='استحقاق {reference}')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-APAR59-0083',
            client=self.client_obj, statut=Devis.Statut.BROUILLON,
            taux_tva=Decimal('20.00'), created_by=self.user)
        resp = self.api.post(
            f'/api/django/ventes/devis/{devis.id}/envoyer-email/', {},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        log = EmailLog.objects.filter(devis=devis).first()
        self.assertEqual(log.sujet, 'عرض DEV-APAR59-0083')
        self.assertIn('نص عربي DEV-APAR59-0083', log.corps)
        log = send_pre_echeance_email(self.facture, user=self.user)
        log.refresh_from_db()
        self.assertEqual(log.sujet, 'استحقاق FAC-APAR59-0001')
        self.assertEqual(log.corps, 'Rappel FR FAC-APAR59-0001')  # repli FR

    def test_modele_d_une_autre_societe_ignore(self):
        from authentication.models import Company
        autre = Company.objects.create(nom='Autre APAR59', slug='apar59-autre')
        EmailTemplate.objects.create(
            company=autre, cle='facture', corps='AUTRE-SOCIETE {reference}')
        self._envoyer_facture()
        self.assertNotIn('AUTRE-SOCIETE', mail.outbox[0].body)
