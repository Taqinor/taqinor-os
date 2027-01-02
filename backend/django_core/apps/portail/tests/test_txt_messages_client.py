"""TXT-1 à TXT-5 — chaque e-mail écrit au client du portail, rendu pour un cas
complet : aucun lien mort, le client nommé, une phrase juste, une date avec
son année."""
import re
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from django.core import mail
from django.test import TestCase, override_settings

from apps.crm.models import Client
from apps.installations.models import Installation, JalonProjet
from apps.installations.services import _notifier_client_jalon_atteint
from apps.notifications.services import pied_de_l_email
from apps.notifications.types_evenements import POUR_LE_PORTAIL, EventType
from apps.parametres.models_email import EmailTemplate
from apps.portail.services import inviter_membre_portail, provisionner_compte_portail_client
from authentication.models import Company, CustomUser

ARABE = re.compile('[\u0600-\u06ff]')


@override_settings(
    PUBLIC_BASE_URL='https://erp.exemple.test',
    ANYMAIL={'SENDGRID_API_KEY': 'sg-test-key'},
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class MessagesAuClientTests(TestCase):
    def setUp(self):
        self.co = Company.objects.create(slug='txt-messages', nom='Soleil Atlas')
        self.cl = Client.objects.create(
            company=self.co, prenom='Nadia', nom='Alaoui', email='nadia@example.invalid')

    def _acces(self):
        user, _cree = provisionner_compte_portail_client(self.co, self.cl.pk)
        return user

    def test_txt1_aucun_lien_vers_les_reglages_de_l_erp(self):
        for type_ in POUR_LE_PORTAIL:
            with self.subTest(type_):
                pied = pied_de_l_email(type_, '/portail/client/chantiers')
                self.assertNotIn('reglage', pied)
                self.assertEqual(pied['bouton'], (
                    'Ouvrir votre espace client', 'https://erp.exemple.test/portail/client/chantiers'))
        # Un collaborateur garde son réglage.
        self.assertIn('/parametres/notifications#', pied_de_l_email(EventType.LEAD_ASSIGNED, '/crm')['reglage'])

    def test_txt2_l_etape_franchie_nomme_le_client_et_s_accorde(self):
        self._acces()
        mail.outbox = []
        chantier = Installation.objects.create(company=self.co, client=self.cl, reference='CHT-202701-0002')
        jalon = JalonProjet.objects.create(
            company=self.co, installation=chantier, phase=JalonProjet.Phase.POSE, libelle='Pose')
        with patch('apps.notifications.services._report_hors_fenetre', return_value=None), \
                self.captureOnCommitCallbacks(execute=True):
            _notifier_client_jalon_atteint(chantier, jalon)
        message = mail.outbox[0]
        self.assertEqual(message.subject, 'Chantier CHT-202701-0002 : étape « Pose » franchie')
        self.assertTrue(message.body.startswith('Bonjour Nadia'), message.body)
        html = message.alternatives[0][0]
        for texte in (message.body, html):
            self.assertIn('https://erp.exemple.test/portail/client/chantiers', texte)
            self.assertNotIn('/parametres/', texte)

    def test_txt3_sans_civilite_ni_nom_la_salutation_reste_propre(self):
        cle = 'livraison_en_transit'
        for ctx, attendu in (
                ({'civilite': '', 'nom': 'Nadia Alaoui'}, 'Bonjour Nadia Alaoui,'),
                ({'civilite': 'Mme', 'nom': 'Alaoui'}, 'Bonjour Mme Alaoui,'),
                ({'civilite': '', 'nom': ''}, 'Bonjour,')):
            with self.subTest(attendu):
                corps = EmailTemplate.render(self.co, cle, reference='BL-1', lien='x', **ctx)['corps']
                self.assertTrue(corps.startswith(attendu), corps)

    def test_txt4_les_identifiants_nomment_le_client_et_disent_ou_entrer(self):
        self._acces()
        corps = mail.outbox[0].body
        self.assertTrue(corps.startswith('Bonjour Nadia Alaoui,\n'), corps)
        self.assertIn('https://erp.exemple.test/portail/client\n', corps)

    def test_txt5_l_invitation_dit_quel_espace_et_date_avec_l_annee(self):
        self._acces()
        mail.outbox = []
        invitation = inviter_membre_portail(
            self.co, self.cl.pk, 'collegue@example.invalid', 'lecture', base_url='https://erp.exemple.test/')
        corps = mail.outbox[0].body
        self.assertIn("l'espace client de Nadia Alaoui chez Soleil Atlas", corps)
        self.assertRegex(corps, r'expire le \d{2}/\d{2}/20\d{2} à \d{2}:\d{2}\.')
        self.assertIn(invitation.token_invitation, corps)

    def test_msg3_l_invitation_ne_demande_qu_un_geste(self):
        self._acces()
        mail.outbox = []
        inviter_membre_portail(
            self.co, self.cl.pk, 'collegue@example.invalid', 'lecture', base_url='https://erp.exemple.test/')
        avant, apres = mail.outbox[0].body.split('Pour revenir plus tard')
        self.assertEqual(len(re.findall(r'https?://', avant)), 1, avant)
        self.assertIn('/portail/invitation/accepter', avant)
        self.assertIn('https://erp.exemple.test/portail/client\n', apres)

    def test_msg2_le_client_lit_espace_client_jamais_portail(self):
        self._acces()
        inviter_membre_portail(
            self.co, self.cl.pk, 'collegue@example.invalid', 'lecture', base_url='https://erp.exemple.test/')
        self.assertEqual(len(mail.outbox), 2)
        for message in mail.outbox:
            dit = re.sub(r'https?://\S+', '', f'{message.subject} {message.body}')
            self.assertNotIn('portail', dit.lower())
            self.assertIn('espace client', dit)

    def test_msg1_le_lien_votre_dossier_part_avec_son_message(self):
        from rest_framework.test import APIClient
        from authentication.models import CustomUser
        bureau = APIClient()
        bureau.force_authenticate(CustomUser.objects.create_user(
            username='patron', password='x', company=self.co, is_superuser=True, role_legacy='admin'))
        adresse = f'/api/django/portail/clients/{self.cl.pk}/lien-dossier/'
        self.assertEqual(bureau.get(adresse).data, {'url': None, 'message': None, 'expire_le': None})
        lien = bureau.post(adresse).data
        self.assertTrue(lien['message'].startswith('Bonjour Nadia Alaoui, voici votre dossier'), lien['message'])
        self.assertTrue(lien['message'].endswith(f": {lien['url']}"), lien['message'])
        self.assertIn('https://erp.exemple.test/dossier/', lien['url'])

    def test_aucun_message_ne_laisse_un_champ_vide_ou_brut(self):
        """Français et arabe (le texte arabe saisi par la société prime, sinon
        le français) : ni accolade, ni double espace, ni « None »."""
        from apps.sav.notifications_client import build_ticket_transition_message
        EmailTemplate.objects.create(
            company=self.co, cle='ticket_recu', sujet_ar='{reference}', corps_ar='مرحبا {civilite} {nom}، {reference}')
        for langue in ('fr', 'ar'):
            self.cl.langue_document = langue
            self.cl.save(update_fields=['langue_document'])
            for cle in ('ticket_recu', 'ticket_planifie', 'ticket_resolu'):
                ticket = SimpleNamespace(
                    pk=1, company=self.co, client=self.cl, reference='SAV-202701-0003',
                    installation=None, ensure_share_token=lambda: 'jeton', share_token='jeton')
                texte, courriel = build_ticket_transition_message(ticket, cle)
                self.assertIn('SAV-202701-0003', courriel['corps'])
                for dit in (texte, courriel['sujet'], courriel['corps']):
                    with self.subTest(langue=langue, cle=cle):
                        self.assertIsNone(re.search(r'[{}]|  |None', dit), dit)
        self.assertTrue(build_ticket_transition_message(
            ticket, 'ticket_recu')[1]['corps'].startswith('مرحبا Nadia Alaoui'))

    def _quatre_messages(self):
        """Les messages du portail à cette cliente : ses identifiants, l'invitation d'un
        collègue, son lien « Votre dossier », son lien de suivi."""
        from types import SimpleNamespace as Requete

        from apps.installations.liens_envoyes import a_remettre
        from apps.installations.models import Intervention
        from apps.portail import lien_dossier
        from apps.portail.views_lien_dossier import LienDossierClientView
        mail.outbox = []
        self._acces()
        inviter_membre_portail(
            self.co, self.cl.pk, 'collegue@example.invalid', 'lecture', base_url='https://erp.exemple.test/')
        pose = Intervention.objects.create(
            company=self.co, type_intervention=Intervention.Type.POSE, date_prevue=date.today(),
            installation=Installation.objects.create(company=self.co, client=self.cl, reference='CHT-N-1'))
        dossier = LienDossierClientView._servi(None, lien_dossier.ouvrir(self.co, self.cl, None))
        suivi = a_remettre(self.co, Client.objects.all(), pose.pk, Requete(pk=None))
        return [m.body for m in mail.outbox], [m.subject for m in mail.outbox], dossier, suivi

    def test_n_l_arabe_est_eteint_et_s_allume_avec_les_pages(self):
        from django.conf import settings

        from apps.portail.messages_arabe import ARABE_RELU
        pages = Path(settings.BASE_DIR).parents[1] / 'frontend/src/features/lien/langueLien.js'
        allume = re.search(r'export const ARABE_RELU = (true|false)', pages.read_text(encoding='utf-8'))[1]
        self.assertEqual(ARABE_RELU, allume == 'true', 'pages et messages arabes : les deux, ou aucun')
        self.cl.langue_document = 'ar'
        self.cl.save(update_fields=['langue_document'])
        corps, sujets, dossier, suivi = self._quatre_messages()
        if not ARABE_RELU:
            for texte in (*corps, *sujets, dossier['message'], suivi['message']):
                self.assertNotRegex(texte, ARABE)

    def test_n_allume_le_client_regle_en_arabe_recoit_l_arabe_et_lui_seul(self):
        with patch('apps.portail.messages_arabe.ARABE_RELU', True):
            for langue, compte in (('fr', 0), ('ar', 6)):
                self.cl.langue_document = langue
                self.cl.save(update_fields=['langue_document'])
                corps, sujets, dossier, suivi = self._quatre_messages()
                textes = (*corps, *sujets, dossier['message'], suivi['message'])
                with self.subTest(langue):
                    self.assertEqual(sum(bool(ARABE.search(t)) for t in textes), compte, textes)
                    self.assertFalse([t for t in textes if 'None' in t or '{' in t])
                CustomUser.objects.filter(company=self.co).delete()
                Installation.objects.filter(company=self.co).delete()
        # Le message arabe ouvre la page en arabe ; l'adresse reste seule à toucher, en dernier.
        for lien in (dossier, suivi):
            self.assertTrue(lien['message'].endswith(f": {lien['url']}?langue=ar"), lien['message'])
        self.assertIn('\u2068Nadia Alaoui\u2069', corps[0])

    def test_n_allume_le_client_venu_d_un_lead_darija_lit_le_francais(self):
        """Fondateur, 02/01/2027 : « Darija » ne met pas l'arabe d'office, le client a le bouton."""
        from apps.crm.models import Lead
        from apps.crm.services import resolve_client_for_lead
        from apps.portail.messages_arabe import en_arabe
        lead = Lead.objects.create(company=self.co, nom='Darija', telephone='0612345699', langue_preferee='darija')
        client = resolve_client_for_lead(lead)
        self.assertEqual(client.langue_document, 'ar')  # posé par le CRM, pas par une personne
        with patch('apps.portail.messages_arabe.ARABE_RELU', True):
            self.assertFalse(en_arabe(client))
