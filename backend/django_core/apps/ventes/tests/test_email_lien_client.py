"""D-PP-47 — un texte d'e-mail de la société à ``{lien}`` part, avec le même
lien client public que le message WhatsApp."""
from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone

from apps.parametres.models_email import EMAIL_TEMPLATE_DEFAULTS
from apps.ventes.email_service import (
    composer_relance_email, send_document_email, send_relance_email,
)
from apps.ventes.models import ShareLink
from apps.ventes.tests import test_apar59_modeles_email_lus as base


@override_settings(EMAIL_BACKEND=base.LOCMEM, PUBLIC_BASE_URL='',
                   SITE_URL='https://site.example')
class LienDansLEmailTests(TestCase):
    setUp = base.ModelesEmailLusTests.setUp
    _modele = base.ModelesEmailLusTests._modele
    _envoyer_facture = base.ModelesEmailLusTests._envoyer_facture

    def _url_facture(self):
        lien = ShareLink.objects.get(facture=self.facture)
        self.assertEqual(lien.company, self.company)
        return f'/api/django/public/document/{lien.token}/'

    def test_devis_porte_le_lien_de_la_proposition(self):
        self._modele('devis', 'Votre devis : {lien}', sujet='Devis {lien}')
        log = send_document_email(self.devis, attach_pdf=False)
        lien = ShareLink.objects.get(devis=self.devis)
        self.assertIn(lien.token, log.corps)
        self.assertTrue(log.corps.startswith('Votre devis : https://site'))
        self.assertNotIn('{lien}', log.corps + log.sujet)

    def test_facture_envoyee_de_l_ecran(self):
        self._modele('facture', EMAIL_TEMPLATE_DEFAULTS['facture']['corps'])
        log = self._envoyer_facture()
        self.assertIn(
            'http://testserver' + self._url_facture(), log.corps)
        self.assertEqual(mail.outbox[0].body, log.corps)

    def test_relance_sans_requete_avec_adresse_publique(self):
        self._modele('relance', 'Payez : {lien}')
        with override_settings(PUBLIC_BASE_URL='https://erp.example'):
            log = send_relance_email(self.facture)
        self.assertEqual(
            log.corps, 'Payez : https://erp.example' + self._url_facture())

    def test_apercu_de_relance_n_ecrit_rien(self):
        self._modele('relance', 'Payez : {lien}')
        with override_settings(PUBLIC_BASE_URL='https://erp.example'):
            _sujet, corps = composer_relance_email(self.facture, apercu=True)
            self.assertFalse(ShareLink.objects.exists())
            self.assertIn('créé à l', corps)
            send_relance_email(self.facture)
            _sujet, corps = composer_relance_email(self.facture, apercu=True)
        self.assertIn(self._url_facture(), corps)

    def test_lien_revoque_texte_standard(self):
        self._modele('facture', 'Payez : {lien}')
        lien = ShareLink.for_facture(self.facture)
        lien.revoque_le = timezone.now()
        lien.save()
        with override_settings(PUBLIC_BASE_URL='https://erp.example'):
            log = send_document_email(self.facture, attach_pdf=False)
        self.assertIn('Veuillez trouver ci-joint', log.corps)
