"""En arabe, un numéro ou un RIB écrit avec des espaces reste de gauche à droite.

Sans marque, l'algorithme Unicode affiche « +212 661 23 45 67 » à l'envers
(« 67 45 23 661 212+ ») dans un message en écriture arabe.
"""
from django.test import TestCase

from apps.parametres.models_email import EmailTemplate
from apps.parametres.models_messages import (
    MESSAGE_TEMPLATE_DEFAULTS_DARIJA, MessageTemplate,
)
from authentication.models import Company

LRM = '\u200e'
AR = 'اتصلوا بنا على +212 661 23 45 67 أو الحساب 011 780 0000123456789012 34'


class SensLectureArabeTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='sens', nom='Sens')

    def test_message_darija_envoye_isole_numero_et_rib(self):
        ligne = MessageTemplate.objects.create(
            company=self.company, cle='devis_unique', corps_fr='Bonjour',
            corps_darija=AR)
        corps = MessageTemplate.get_corps(self.company, 'devis_unique', 'darija')
        self.assertIn(LRM + '+212 661 23 45 67', corps)
        self.assertIn(LRM + '011 780 0000123456789012 34', corps)
        self.assertEqual(corps.replace(LRM, ''), AR)
        ligne.refresh_from_db()
        self.assertEqual(ligne.corps_darija, AR)

    def test_email_arabe_isole_aussi_les_valeurs_substituees(self):
        EmailTemplate.objects.create(
            company=self.company, cle='devis', sujet='Devis', corps='Bonjour',
            corps_ar='هاتف {nom} https://x.ma/a-1 contact@x.ma')
        rendu = EmailTemplate.render(
            self.company, 'devis', 'ar', nom='+212 661 23 45 67')
        self.assertEqual(
            rendu['corps'],
            f'هاتف {LRM}+212 661 23 45 67 https://x.ma/a-1 contact@x.ma')

    def test_texte_francais_et_textes_par_defaut_inchanges(self):
        MessageTemplate.objects.create(
            company=self.company, cle='devis_unique',
            corps_fr='Appelez le +212 661 23 45 67')
        self.assertNotIn(LRM, MessageTemplate.get_corps(
            self.company, 'devis_unique', 'fr'))
        autre = Company.objects.create(slug='sens-2', nom='Sens 2')
        for cle, texte in MESSAGE_TEMPLATE_DEFAULTS_DARIJA.items():
            self.assertEqual(
                MessageTemplate.get_corps(autre, cle, 'darija'), texte, cle)
