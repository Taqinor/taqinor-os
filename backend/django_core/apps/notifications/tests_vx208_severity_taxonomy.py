"""VX208 — taxonomie de sévérité/catégorie + dédoublonnage/compteurs/undo.

Couvre : (a) `severity.py` classe `INCIDENT_CRITICAL` au-dessus de `DIGEST` ;
(b) `DIGEST` ne compte jamais dans le compteur ACTIONS de `unread-count` ;
(c) `read-all` renvoie les ids marqués (undo exact via `mark_unread`)."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from . import severity
from .models import Notification
from .types_evenements import EventType

User = get_user_model()


class SeverityTaxonomyUnitTests(TestCase):
    """Tests unitaires purs sur `severity.py` (aucune DB)."""

    def test_incident_critical_ranks_above_digest(self):
        self.assertLess(
            severity.severity_rank(EventType.INCIDENT_CRITICAL),
            severity.severity_rank(EventType.DIGEST))

    def test_digest_is_never_an_action(self):
        self.assertFalse(severity.is_action(EventType.DIGEST))

    def test_unknown_event_type_falls_back_safely(self):
        # Un type non répertorié (futur EventType) ne casse jamais.
        self.assertEqual(severity.severity_of('__unknown__'), severity.NORMAL)
        self.assertEqual(severity.category_of('__unknown__'), 'general')
        self.assertFalse(severity.is_action('__unknown__'))

    def test_chaque_type_est_a_faire_ou_pour_information(self):
        # NT-12 — un type ajouté au catalogue sans classe échoue ici.
        a_faire, info = severity.ACTION_EVENT_TYPES, severity.INFO_EVENT_TYPES
        sans_classe = set(EventType.values) - set(a_faire) - set(info)
        self.assertEqual(sans_classe, set())
        self.assertEqual(set(a_faire) & set(info), set())


class AttentionCountersTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(nom='VX208 Co')
        self.user = User.objects.create_user(
            username='vx208_user', password='pw', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def test_digest_never_inflates_actions_counter(self):
        Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.DIGEST, title='Récap du jour')
        Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.LEAD_ASSIGNED, title='Nouveau lead')

        resp = self.api.get('/api/django/notifications/notifications/unread-count/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data['unread'], 2)
        self.assertEqual(resp.data['actions'], 1)
        self.assertEqual(resp.data['infos'], 1)

    def test_la_pastille_compte_les_a_faire_jamais_vus(self):
        # NT-13 — 40 informations : rien ; ouvrir la cloche vide la pastille,
        # la ligne reste non lue.
        base = '/api/django/notifications/notifications/'
        Notification.objects.bulk_create([Notification(
            company=self.company, recipient=self.user,
            event_type=EventType.DEVIS_OPENED, title='Info')
            for _ in range(40)])
        self.assertEqual(
            self.api.get(f'{base}unread-count/').data['non_vues'], 0)
        Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.LEAD_ASSIGNED, title='À faire')
        self.assertEqual(
            self.api.get(f'{base}unread-count/').data['non_vues'], 1)
        self.assertEqual(self.api.post(f'{base}vues/').status_code, 200)
        apres = self.api.get(f'{base}unread-count/').data
        self.assertEqual((apres['non_vues'], apres['actions']), (0, 1))

    def test_les_deux_vues_et_leurs_nombres(self):
        # NT-19 — une ligne lue reste « à faire » ; 40 informations ne la
        # chassent pas de sa vue.
        base = '/api/django/notifications/notifications/'
        Notification.objects.create(
            company=self.company, recipient=self.user, read=True,
            event_type=EventType.LEAD_ASSIGNED, title='À faire')
        Notification.objects.bulk_create([Notification(
            company=self.company, recipient=self.user,
            event_type=EventType.DEVIS_OPENED, title='Info')
            for _ in range(40)])
        lignes = self.api.get(f'{base}?vue=a_faire').data
        lignes = lignes.get('results', lignes) if isinstance(
            lignes, dict) else lignes
        self.assertEqual([n['title'] for n in lignes], ['À faire'])
        compte = self.api.get(f'{base}unread-count/').data
        self.assertEqual((compte['a_faire'], compte['infos']), (1, 40))
        self.assertEqual(self.api.get(f'{base}?vue=zz').status_code, 400)
        # SEM-13 — la même fiche fait une ligne, la même liste en fait deux.
        for lien in ('/crm/leads?lead=7', '/crm/leads?lead=7', '/stock', '/stock'):
            Notification.objects.create(
                company=self.company, recipient=self.user, link=lien,
                event_type=EventType.LEAD_ASSIGNED, title='À faire')
        compte = self.api.get(f'{base}unread-count/').data
        # La pastille compte comme la vue ; la première ligne est déjà lue.
        self.assertEqual((compte['a_faire'], compte['non_vues']), (4, 3))

    def test_serializer_exposes_severity_category_is_action(self):
        Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.INCIDENT_CRITICAL, title='Incident')
        resp = self.api.get('/api/django/notifications/notifications/')
        self.assertEqual(resp.status_code, 200, resp.content)
        results = resp.data.get('results', resp.data)
        item = results[0]
        self.assertEqual(item['severity'], 'critique')
        self.assertEqual(item['category'], 'qhse')
        self.assertTrue(item['is_action'])

    def test_badge_et_tout_lu_ignorent_les_archivees(self):
        """ASUP43 — 12 non-lues ARCHIVÉES par la purge (70 j) + 3 récentes : la
        cloche compte 3 comme la liste, « tout lu » ne touche que ces 3 ; le
        lien profond d'une archivée répond toujours."""
        from datetime import timedelta

        from django.utils import timezone
        anciennes = [Notification.objects.create(
            company=self.company, recipient=self.user, event_type=EventType.LEAD_ASSIGNED,
            title=f'Ancienne {i}', archived=True) for i in range(12)]
        Notification.objects.filter(pk__in=[n.pk for n in anciennes]).update(
            created_at=timezone.now() - timedelta(days=70))
        recentes = [Notification.objects.create(
            company=self.company, recipient=self.user, event_type=EventType.LEAD_ASSIGNED,
            title=f'Récente {i}') for i in range(3)]
        base = '/api/django/notifications/notifications/'
        self.assertEqual(self.api.get(f'{base}unread-count/').data['unread'], 3)
        liste = self.api.get(base).data
        self.assertEqual(len(liste.get('results', liste)), 3)
        resp = self.api.post(f'{base}read-all/')
        self.assertCountEqual(resp.data['ids'], [n.id for n in recentes])
        self.assertEqual(Notification.objects.filter(pk__in=[n.pk for n in anciennes], read=False).count(), 12)
        self.assertEqual(self.api.get(f'{base}unread-count/').data['unread'], 0)
        self.assertEqual(self.api.get(f'{base}{anciennes[0].pk}/').status_code, 200)

    def test_read_all_returns_exact_ids_for_undo(self):
        n1 = Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.LEAD_ASSIGNED, title='A')
        n2 = Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.LEAD_ASSIGNED, title='B')

        resp = self.api.post('/api/django/notifications/notifications/read-all/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data['updated'], 2)
        self.assertCountEqual(resp.data['ids'], [n1.id, n2.id])

        n1.refresh_from_db()
        n2.refresh_from_db()
        self.assertTrue(n1.read)
        self.assertTrue(n2.read)

        # Undo exact via mark_unread pour CHAQUE id renvoyé (jamais un
        # "tout non-lu" qui déborderait sur d'autres notifs).
        for nid in resp.data['ids']:
            r = self.api.post(f'/api/django/notifications/notifications/{nid}/unread/')
            self.assertEqual(r.status_code, 200, r.content)
        n1.refresh_from_db()
        n2.refresh_from_db()
        self.assertFalse(n1.read)
        self.assertFalse(n2.read)
