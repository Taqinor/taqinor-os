"""AUD129 — « Consigner une relance (aucun envoi) » envoyait vraiment un email.

Deux moitiés du même écran :

(a) PAY-4 — le backend faisait ``if request.data.get('envoyer_email', True):``
    (l'envoi était le DÉFAUT) alors que la modale annonce littéralement
    « Cette action journalise la relance (aucun envoi). » et que le lot
    (``doConsigner``) poste ``{niveau}`` seul. Un gestionnaire qui « consigne »
    en lot sur 40 clients envoyait 40 mises en demeure.

(b) PAY-19 — la note saisie n'alimentait que ``RelanceLog.note`` : l'email
    était construit avec ``message=(lvl.message if lvl else '')``, donc la
    personnalisation était perdue pour le destinataire.

Après correctif : l'envoi est un OPT-IN explicite (``envoyer_email=true``) et
le corps de l'email utilise ``note or lvl.message``.
"""
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.ventes.models import (
    EmailLog, Facture, FollowupLevel, RelanceLog,
)

User = get_user_model()


class TestAud129RelanceConsigner(TestCase):
    """Le chemin « consigner » ne doit RIEN envoyer sans opt-in explicite."""

    def setUp(self):
        from authentication.models import Company
        self.company = Company.objects.get_or_create(
            slug='aud129-co', defaults={'nom': 'AUD129 Co'})[0]
        self.user = User.objects.create_user(
            username='aud129_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.niveau = FollowupLevel.objects.create(
            company=self.company, ordre=1, nom='Rappel amiable',
            delai_jours=7, message='Message générique du niveau configuré.')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Débiteur AUD129',
            email='debiteur.aud129@example.com', telephone='+212600000129')
        self.facture = Facture.objects.create(
            company=self.company, reference='FAC-AUD129-0001',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20.00'), libelle='Prestation',
            montant_ht=Decimal('1000.00'),
            date_echeance=date.today() - timedelta(days=30))
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        mail.outbox = []

    def _url(self):
        return f'/api/django/ventes/factures/{self.facture.id}/relancer/'

    def test_consigner_sans_envoyer_email_n_envoie_rien(self):
        """(a) Le corps du lot ``{niveau}`` seul ne doit produire AUCUN email."""
        resp = self.api.post(
            self._url(), {'niveau': 1}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        # La relance est bien consignée…
        self.assertTrue(
            RelanceLog.objects.filter(facture=self.facture).exists())
        # …mais rien n'est parti.
        self.assertEqual(len(mail.outbox), 0)
        self.assertFalse(EmailLog.objects.filter(
            facture=self.facture,
            direction=EmailLog.Direction.SORTANT).exists())
        self.assertIsNone(resp.data.get('email_log_id'))

    def test_consigner_avec_note_sans_case_n_envoie_rien(self):
        """Le chemin unitaire de la modale (niveau+note+date) reste muet."""
        nxt = (date.today() + timedelta(days=7)).isoformat()
        resp = self.api.post(
            self._url(),
            {'niveau': 1, 'note': 'Appelé — promet de payer vendredi.',
             'prochaine_relance': nxt},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(len(mail.outbox), 0)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.prochaine_relance.isoformat(), nxt)

    def test_envoi_explicite_utilise_la_note_saisie(self):
        """(b) Avec la case cochée, le corps porte la note saisie ; AARG25 : sa
        salutation d'ouverture cède la place au « Bonjour <client>, » unique."""
        note = 'Bonjour, votre chèque du 12/08 est revenu impayé.'
        resp = self.api.post(
            self._url(),
            {'niveau': 1, 'note': note, 'envoyer_email': True},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(len(mail.outbox), 1)
        corps = mail.outbox[0].body
        self.assertIn('Votre chèque du 12/08 est revenu impayé.', corps)
        self.assertEqual(corps.count('Bonjour'), 1)
        # Le message générique du niveau ne doit PAS remplacer la note.
        self.assertNotIn('Message générique du niveau configuré.', corps)
        self.assertIsNotNone(resp.data.get('email_log_id'))

    def test_portee_niveaux_prochaines_relances_seulement(self):
        """La phrase de portée des niveaux : une relance déjà faite garde sa
        trace, la suivante suit le réglage, même sur une facture déjà en
        retard."""
        deja_en_retard = Facture.objects.create(
            company=self.company, reference='FAC-AUD129-0002',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20.00'), libelle='Prestation',
            montant_ht=Decimal('1000.00'),
            date_echeance=date.today() - timedelta(days=30))

        def relancer(facture):
            with mock.patch('apps.ventes.email_service._document_pdf',
                            return_value=(b'%PDF', 'facture.pdf')):
                resp = self.api.post(
                    f'/api/django/ventes/factures/{facture.id}/relancer/',
                    {'niveau': 1, 'envoyer_email': True}, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
            return (RelanceLog.objects.get(facture=facture),
                    EmailLog.objects.get(pk=resp.data['email_log_id']))
        trace, email = relancer(self.facture)
        self.niveau.nom = 'Mise en demeure'
        self.niveau.message = 'Texte neuf du niveau.'
        self.niveau.save()
        trace.refresh_from_db()
        email.refresh_from_db()
        self.assertEqual(trace.niveau_nom, 'Rappel amiable')
        self.assertIn('Message générique du niveau configuré.', email.corps)
        trace2, email2 = relancer(deja_en_retard)
        self.assertEqual(trace2.niveau_nom, 'Mise en demeure')
        self.assertIn('Texte neuf du niveau.', email2.corps)

    def test_envoi_explicite_sans_note_retombe_sur_le_niveau(self):
        """Sans note saisie, le message configuré du niveau reste utilisé."""
        resp = self.api.post(
            self._url(), {'niveau': 1, 'envoyer_email': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(
            'Message générique du niveau configuré.', mail.outbox[0].body)

    def test_envoi_en_echec_ne_consomme_pas_le_niveau(self):
        """AARG69 (C-AARG-VER5-010) — PDF en panne : l'e-mail ne part pas ⇒
        502 `{detail, email_log_id}`, aucune `RelanceLog`, le prochain niveau
        reste 1 ; l'essai suivant réussi consigne le niveau 1.
        Mutant : recréer le log avant l'envoi ⇒ échec."""
        from unittest import mock
        from apps.ventes.domain.recouvrement import prochain_niveau
        with mock.patch('apps.ventes.email_service._document_pdf',
                        return_value=(None, None)):
            resp = self.api.post(
                self._url(), {'niveau': 1, 'envoyer_email': True},
                format='json')
        self.assertEqual(resp.status_code, 502, resp.data)
        self.assertEqual(
            resp.data['detail'],
            "L'e-mail de relance n'est pas parti : aucune relance consignée.")
        log = EmailLog.objects.get(pk=resp.data['email_log_id'])
        self.assertEqual(log.statut, EmailLog.Statut.ECHEC)
        # CLAUSE PERSISTANCE — relu en base.
        self.assertFalse(
            RelanceLog.objects.filter(facture=self.facture).exists())
        self.assertEqual(prochain_niveau(self.facture)[0].ordre, 1)
        resp = self.api.post(
            self._url(), {'niveau': 1, 'envoyer_email': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(RelanceLog.objects.get(
            facture=self.facture).niveau, 1)
