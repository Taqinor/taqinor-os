"""XSTK22 — suivi de livraison côté client : numéro de suivi + notification +
section portail.

Couvre :
  * ``Livraison.numero_suivi`` (nullable, additif) est exposé par l'API ;
  * la notification client part au passage en transit, UNE SEULE FOIS
    (ré-appeler ``expedier`` ne renvoie pas une 2e notification) ;
  * la section portail (scopée client) liste les livraisons de SES chantiers
    avec date prévue / statut / articles (désignation + quantité) ;
  * ``cout_transport`` (interne) ne fuit JAMAIS dans le payload portail ;
  * la POD (FG330) est indiquée disponible + son URL une fois livrée.

Run :
    python manage.py test apps.installations.tests_xstk22_livraison_client -v2
"""
import itertools

from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import (
    Installation, Livraison, LivraisonLigne, PreuveLivraison,
)

_seq = itertools.count(1)
BASE = '/api/django/installations'
# AMSG56 — une clé factice + ``locmem`` = l'envoi est opérationnel.
AVEC_CLE = override_settings(
    ANYMAIL={'SENDGRID_API_KEY': 'sg-test-key'},
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')


def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'xstk22-co-{n}', defaults={'nom': nom or f'XSTK22 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, role='responsable', username=None):
    from django.contrib.auth import get_user_model
    User = get_user_model()
    return User.objects.create_user(
        username=username or f'xstk22-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_client_crm(company, email=None, telephone=None):
    from apps.crm.models import Client
    return Client.objects.create(
        company=company, nom='Client Test', email=email, telephone=telephone)


def make_installation(company, client):
    n = next(_seq)
    return Installation.objects.create(
        company=company, client=client, reference=f'CH-XSTK22-{n}')


class TestNumeroSuivi(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.client_crm = make_client_crm(self.company)
        self.inst = make_installation(self.company, self.client_crm)
        self.liv = Livraison.objects.create(
            company=self.company, installation=self.inst,
            reference='LIV-XSTK22-1')

    def test_numero_suivi_writable_and_exposed(self):
        r = self.api.patch(
            f'{BASE}/livraisons/{self.liv.id}/', {'numero_suivi': 'DHL123456'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.liv.refresh_from_db()
        self.assertEqual(self.liv.numero_suivi, 'DHL123456')
        self.assertEqual(r.data['numero_suivi'], 'DHL123456')


class TestNotificationTransit(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.client_crm = make_client_crm(
            self.company, email='client@example.com', telephone='0612345678')
        self.inst = make_installation(self.company, self.client_crm)
        self.liv = Livraison.objects.create(
            company=self.company, installation=self.inst,
            reference='LIV-XSTK22-2')

    @AVEC_CLE
    def test_expedier_sends_notification_once(self):
        r = self.api.post(f'{BASE}/livraisons/{self.liv.id}/expedier/')
        self.assertEqual(r.status_code, 200, r.data)
        self.liv.refresh_from_db()
        self.assertIsNotNone(self.liv.notifie_transit_le)
        self.assertEqual(len(mail.outbox), 1)

        first_notified_at = self.liv.notifie_transit_le
        # Ré-appeler expedier (déjà en transit) ne renvoie PAS une 2e fois.
        # ACHT19 — l'action hors séquence est désormais refusée (409 :
        # refus d'état), toujours sans second envoi.
        r2 = self.api.post(f'{BASE}/livraisons/{self.liv.id}/expedier/')
        self.assertEqual(r2.status_code, 409, r2.data)
        self.liv.refresh_from_db()
        self.assertEqual(self.liv.notifie_transit_le, first_notified_at)
        self.assertEqual(len(mail.outbox), 1)

    @AVEC_CLE
    def test_livraison_coupee_par_la_societe_rien_ne_part(self):
        """TP-52 — la livraison avance, le client ne reçoit rien."""
        from apps.records.models import Activity
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(company=self.company)
        profil.envois_client_coupes = ['livraison']
        profil.save()
        for geste in ('expedier', 'livrer'):
            r = self.api.post(f'{BASE}/livraisons/{self.liv.id}/{geste}/')
            self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(mail.outbox, [])
        self.assertFalse(Activity.objects.filter(
            summary='Envoyer ce WhatsApp').exists())

    @AVEC_CLE
    def test_client_arabe_recoit_la_livraison_en_arabe(self):
        """ASOC83 — client ``langue_document='ar'`` : e-mail et WhatsApp de
        livraison en transit dans l'arabe de la société ; vide → repli FR."""
        from urllib.parse import unquote
        from apps.installations.livraison_client_notify import (
            notify_livraison_transition,
        )
        from apps.parametres.models import MessageTemplate
        from apps.parametres.models_email import EmailTemplate
        self.client_crm.langue_document = 'ar'
        self.client_crm.save(update_fields=['langue_document'])
        EmailTemplate.objects.create(
            company=self.company, cle='livraison_en_transit',
            sujet='FR {reference}', corps='Corps FR {reference}',
            sujet_ar='شحنة {reference}', corps_ar='في الطريق {reference}')
        MessageTemplate.objects.create(
            company=self.company, cle='livraison_en_transit',
            corps_fr='WA FR {reference}', corps_ar='واتساب {reference}')
        result = notify_livraison_transition(self.liv, 'en_transit')
        self.assertEqual(mail.outbox[-1].subject, 'شحنة LIV-XSTK22-2')
        self.assertIn('في الطريق LIV-XSTK22-2', mail.outbox[-1].body)
        self.assertIn('واتساب LIV-XSTK22-2', unquote(result['wa_draft_url']))

    def _expedier_oppose_puis_temoin(self):
        """Expédie ``self.liv`` chez un client opposé, puis une seconde
        livraison du même chantier une fois l'opposition levée."""
        from apps.crm.models import Lead
        lead = Lead.objects.create(
            company=self.company, nom='Client Test', ne_plus_contacter=True)
        Installation.objects.filter(pk=self.inst.pk).update(lead=lead)
        r = self.api.post(f'{BASE}/livraisons/{self.liv.id}/expedier/')
        self.assertEqual(r.status_code, 200, r.data)
        self.liv.refresh_from_db()
        self.assertIsNone(self.liv.notifie_transit_le)
        self.assertEqual(len(mail.outbox), 0)
        traces = self.inst.activites.filter(
            body__contains='non envoyé : client opposé au contact')
        self.assertEqual([t.user_id for t in traces], [self.user.pk])
        self.assertIn('LIV-XSTK22-2', traces[0].body)
        Lead.objects.filter(pk=lead.pk).update(ne_plus_contacter=False)
        temoin = Livraison.objects.create(
            company=self.company, installation=self.inst, reference='LIV-XSTK22-3')
        r = self.api.post(f'{BASE}/livraisons/{temoin.id}/expedier/')
        self.assertEqual(r.status_code, 200, r.data)
        temoin.refresh_from_db()
        self.assertIsNotNone(temoin.notifie_transit_le)
        return temoin

    @AVEC_CLE
    def test_client_oppose_aucun_email_de_livraison(self):
        """Client opposé au contact : la livraison est expédiée, aucun e-mail
        ne part, le fil du chantier le dit ; opposition levée : il part."""
        self._expedier_oppose_puis_temoin()
        self.assertEqual([m.to for m in mail.outbox], [['client@example.com']])

    def test_client_oppose_aucun_brouillon_de_livraison(self):
        """Sans e-mail configuré : aucun brouillon WhatsApp non plus."""
        from apps.records.models import Activity
        temoin = self._expedier_oppose_puis_temoin()
        self.assertEqual(
            list(Activity.objects.filter(summary='Envoyer ce WhatsApp')
                 .values_list('object_id', flat=True)), [temoin.pk])

    def test_sans_email_configure_brouillon_remis(self):
        """AMSG56 — état de la prod (``locmem`` sans clé) : rien ne part,
        ``email_sent`` faux, le brouillon WhatsApp devient une tâche
        « Envoyer ce WhatsApp » sur la livraison, marqueur de transit posé."""
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Activity
        r = self.api.post(f'{BASE}/livraisons/{self.liv.id}/expedier/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(mail.outbox), 0)
        self.liv.refresh_from_db()
        self.assertIsNotNone(self.liv.notifie_transit_le)
        taches = Activity.objects.filter(
            content_type=ContentType.objects.get_for_model(Livraison),
            object_id=self.liv.pk, summary='Envoyer ce WhatsApp')
        self.assertEqual(taches.count(), 1)
        self.assertIn('wa.me/', taches.get().note)
        self.assertIn('LIV-XSTK22-2', taches.get().note)

    def test_tache_whatsapp_assignee_au_responsable_du_chantier(self):
        """AMSG96 — sans clé d'envoi, la tâche « Envoyer ce WhatsApp » de
        l'expédition va au technicien responsable actif (chantier A), à défaut
        au créateur (chantier B, puis A au responsable inactif), sinon non
        assignée ; T la voit dans « Mes activités » ; ``created_by`` inchangé."""
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Activity
        t, c = make_user(self.company), make_user(self.company)
        Installation.objects.filter(pk=self.inst.pk).update(technicien_responsable=t)
        inst_b = make_installation(self.company, self.client_crm)
        Installation.objects.filter(pk=inst_b.pk).update(created_by=c)
        inst_c = make_installation(self.company, self.client_crm)

        def tache_de(installation, ref):
            liv = Livraison.objects.create(
                company=self.company, installation=installation, reference=ref)
            r = self.api.post(f'{BASE}/livraisons/{liv.id}/expedier/')
            self.assertEqual(r.status_code, 200, r.data)
            return Activity.objects.get(
                content_type=ContentType.objects.get_for_model(Livraison),
                object_id=liv.pk, summary='Envoyer ce WhatsApp')
        tache_a = tache_de(self.inst, 'LIV-AMSG96-A')
        self.assertEqual(tache_a.assigned_to_id, t.id)
        self.assertEqual(tache_a.created_by_id, self.user.id)
        self.assertEqual(tache_de(inst_b, 'LIV-AMSG96-B').assigned_to_id, c.id)
        self.assertIsNone(tache_de(inst_c, 'LIV-AMSG96-C').assigned_to_id)
        mine = auth(t).get('/api/django/records/activities/mine/')
        self.assertEqual(mine.status_code, 200, mine.data)
        self.assertIn(tache_a.id, [a['id'] for bucket in mine.data.values() for a in bucket])
        t.is_active = False
        t.save(update_fields=['is_active'])
        Installation.objects.filter(pk=self.inst.pk).update(created_by=c)
        self.assertEqual(tache_de(self.inst, 'LIV-AMSG96-D').assigned_to_id, c.id)

    def test_no_client_no_crash(self):
        """Chantier sans client email/tel → aucune exception, pas d'envoi."""
        client_sans_contact = make_client_crm(self.company)
        inst2 = make_installation(self.company, client_sans_contact)
        liv2 = Livraison.objects.create(
            company=self.company, installation=inst2,
            reference='LIV-XSTK22-3')
        r = self.api.post(f'{BASE}/livraisons/{liv2.id}/expedier/')
        self.assertEqual(r.status_code, 200, r.data)


class TestPortailLivraisons(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.client_crm = make_client_crm(self.company)
        self.autre_client = make_client_crm(self.company)
        self.inst = make_installation(self.company, self.client_crm)
        self.autre_inst = make_installation(self.company, self.autre_client)
        self.liv = Livraison.objects.create(
            company=self.company, installation=self.inst,
            reference='LIV-XSTK22-4', numero_suivi='TRACK-1',
            cout_transport=500, statut=Livraison.Statut.LIVREE)
        LivraisonLigne.objects.create(
            livraison=self.liv, designation='Panneau 550W', quantite=10)
        PreuveLivraison.objects.create(
            company=self.company, livraison=self.liv,
            signataire_nom='M. Client')
        # Livraison d'un AUTRE client — ne doit jamais apparaître.
        Livraison.objects.create(
            company=self.company, installation=self.autre_inst,
            reference='LIV-XSTK22-5')

    def test_portail_scoped_to_client(self):
        r = self.api.get(
            f'{BASE}/livraisons/portail/', {'client': self.client_crm.id})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(r.data), 1)
        row = r.data[0]
        self.assertEqual(row['reference'], 'LIV-XSTK22-4')
        self.assertEqual(row['numero_suivi'], 'TRACK-1')
        self.assertEqual(len(row['articles']), 1)
        self.assertEqual(row['articles'][0]['designation'], 'Panneau 550W')
        self.assertEqual(row['articles'][0]['quantite'], 10)
        self.assertTrue(row['pod_disponible'])
        self.assertIsNotNone(row['pod_url'])

    def test_cout_transport_never_leaks(self):
        r = self.api.get(
            f'{BASE}/livraisons/portail/', {'client': self.client_crm.id})
        self.assertEqual(r.status_code, 200)
        self.assertNotIn('cout_transport', str(r.data))
        self.assertNotIn('500', str(r.data))

    def test_requires_client_param(self):
        r = self.api.get(f'{BASE}/livraisons/portail/')
        self.assertEqual(r.status_code, 400)

    def test_client_illisible_400_nomme(self):
        # ERR-ENF11-FUZZ-INSTALLATIONS — `client=abc` faisait un 500 ORM et
        # `client=0` répondait 200 : id 1..ID_MAX publié et appliqué.
        for valeur in ('abc', '0', '', '-3'):
            r = self.api.get(f'{BASE}/livraisons/portail/', {'client': valeur})
            self.assertEqual(r.status_code, 400, valeur)
            self.assertIn('client', r.json())
