"""LW30 — ``chatter_recent`` embarqué sur le GET détail (RETRIEVE uniquement).

Les 50 dernières ``LeadActivity`` (select_related user/attachment, tri
épingle-d'abord LW28) sont embarquées dans la réponse ``GET
/leads/<id>/`` — jamais dans ``GET /leads/`` (payload de liste). Le budget de
requêtes ne doit PAS grandir avec le nombre d'activités (même garde N+1 que
LW8, recon 02 §5)."""
from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Lead, LeadActivity
from apps.records.models import Attachment
from core.test_utils import AssertQueryBudgetMixin

User = get_user_model()


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class LeadDetailChatterRecentTests(AssertQueryBudgetMixin, TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='LW30 SARL')
        self.owner = User.objects.create_user(
            username='lw30_owner', password='x', role_legacy='admin',
            company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='LW30 Lead', owner=self.owner)
        self.api = _api(self.owner)

    def _detail_url(self):
        return f'/api/django/crm/leads/{self.lead.id}/'

    def _seed_activites(self, count, start=0):
        ct = ContentType.objects.get_for_model(Lead)
        for i in range(start, start + count):
            author = User.objects.create_user(
                username=f'lw30_user_{i}', password='x',
                role_legacy='utilisateur', company=self.company)
            attachment = Attachment.objects.create(
                company=self.company, content_type=ct, object_id=self.lead.id,
                filename=f'note_{i}.jpg', uploaded_by=author)
            LeadActivity.objects.create(
                company=self.company, lead=self.lead, user=author,
                kind=LeadActivity.Kind.NOTE, body=f'Note {i}',
                attachment=attachment)

    # ── Présent sur RETRIEVE, borné à 50, épingle-d'abord ────────────────────

    def test_chatter_recent_present_on_retrieve(self):
        self._seed_activites(3)
        resp = self.api.get(self._detail_url())
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIn('chatter_recent', resp.data)
        # Jamais un compte FIGÉ : la création du lead (et de futurs receivers)
        # journalise déjà ses propres activités automatiques — on compare au
        # VRAI contenu de la table (CI rouge « 4 != 3 », log_creation).
        attendu = self.lead.activites.count()
        self.assertGreaterEqual(attendu, 3)
        self.assertEqual(len(resp.data['chatter_recent']), min(attendu, 50))

    def test_chatter_recent_capped_at_50(self):
        self._seed_activites(55)
        resp = self.api.get(self._detail_url())
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(resp.data['chatter_recent']), 50)

    def test_chatter_recent_pinned_first(self):
        self._seed_activites(3)
        oldest = LeadActivity.objects.filter(lead=self.lead).order_by(
            'created_at').first()
        pin_url = (f'/api/django/crm/leads/{self.lead.id}/activites/'
                   f'{oldest.id}/epingler/')
        pin_resp = self.api.post(pin_url)
        self.assertEqual(pin_resp.status_code, 200, pin_resp.data)

        resp = self.api.get(self._detail_url())
        self.assertEqual(resp.status_code, 200)
        rows = resp.data['chatter_recent']
        self.assertEqual(rows[0]['id'], oldest.id)
        self.assertTrue(rows[0]['pinned'])

    # ── Absent sur list() ────────────────────────────────────────────────────

    def test_chatter_recent_absent_from_list(self):
        self._seed_activites(2)
        resp = self.api.get('/api/django/crm/leads/')
        self.assertEqual(resp.status_code, 200, resp.data)
        rows = resp.data['results'] if 'results' in resp.data else resp.data
        self.assertGreaterEqual(len(rows), 1)
        for row in rows:
            self.assertNotIn('chatter_recent', row)

    # ── Budget de requêtes borné (pas de N+1) ────────────────────────────────

    def test_query_count_does_not_grow_with_activity_count(self):
        self._seed_activites(3)
        with CaptureQueriesContext(connection) as ctx_3:
            resp = self.api.get(self._detail_url())
        self.assertEqual(resp.status_code, 200)
        count_at_3 = len(ctx_3.captured_queries)

        self._seed_activites(12, start=3)  # total 15
        with CaptureQueriesContext(connection) as ctx_15:
            resp = self.api.get(self._detail_url())
        self.assertEqual(resp.status_code, 200)
        count_at_15 = len(ctx_15.captured_queries)

        self.assertEqual(
            count_at_3, count_at_15,
            'Le nombre de requêtes a grandi avec le nombre d\'activités '
            '(N+1) — vérifier select_related(\'user\',\'attachment\') sur '
            'LeadSerializer.get_chatter_recent.')

    def test_query_count_stays_within_fixed_budget(self):
        """Plafond absolu généreux (comportement RETRIEVE existant déjà
        chargé : owner/client/devis + next_activity + stage_since_days +
        chatter_recent) — attrape un N+1 dès la 1ère ligne d'activité.
        ACAL2021 (25/11/2026) : 15 → 16, la pastille kWc lit la conception
        COURANTE du lead (une requête constante de trois colonnes)."""
        self._seed_activites(10)
        with self.assertMaxQueries(16):
            resp = self.api.get(self._detail_url())
        self.assertEqual(resp.status_code, 200)

    # ── Budget de requêtes d'une ÉCRITURE de la fiche ────────────────────────
    # Mesuré en régime permanent : le même geste est d'abord joué sur un autre
    # lead de la société (caches de processus et réglages de la société lus une
    # première fois), puis mesuré. Les nombres sont ceux mesurés à l'écriture
    # du test : une requête de plus dans `perform_update` fait échouer.

    def _patch_mesure(self, corps_de, plafond):
        temoin = Lead.objects.create(
            company=self.company, nom='LW30 Témoin', owner=self.owner,
            telephone='+212661000091')
        Lead.objects.filter(pk=self.lead.pk).update(telephone='+212661000090')
        resp = self.api.patch(
            f'/api/django/crm/leads/{temoin.id}/', corps_de(temoin),
            format='json')
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        with self.assertMaxQueries(plafond):
            resp = self.api.patch(
                self._detail_url(), corps_de(self.lead), format='json')
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))

    def test_patch_d_un_champ_dans_son_budget(self):
        """Mesuré le 27/12/2026 : 60 requêtes pour un PATCH d'un seul champ."""
        self._patch_mesure(lambda lead: {'ville': 'Rabat'}, 60)

    def test_patch_d_etape_dans_son_budget(self):
        """Mesuré le 27/12/2026 : 83 requêtes pour un PATCH qui fait avancer
        l'étape (clé lue dans `apps.crm.stages`, miroir de STAGES.py)."""
        from apps.crm import stages
        self._patch_mesure(lambda lead: {'stage': stages.CONTACTED}, 83)

    # ── L5F-277 — l'historique départage deux lignes de même instant ────────

    def test_historique_departage_le_meme_instant_par_l_identifiant(self):
        """Deux lignes écrites au MÊME instant (une horloge figée en test, ou
        deux écritures dans la même microseconde) sortaient dans un ordre
        laissé à la base. La plus récente (identifiant le plus grand) sort
        d'abord, comme avec deux instants distincts."""
        import datetime

        from django.utils import timezone
        instant = timezone.make_aware(datetime.datetime(2026, 12, 27, 9, 0))
        lignes = [
            LeadActivity.objects.create(
                company=self.company, lead=self.lead, user=self.owner,
                kind=LeadActivity.Kind.NOTE, body=f'Même instant {i}')
            for i in range(6)]
        LeadActivity.objects.filter(lead=self.lead).update(created_at=instant)
        r = self.api.get(self._detail_url() + 'historique/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(
            [ligne['id'] for ligne in r.data],
            [ligne.pk for ligne in reversed(lignes)])

    def test_chatter_recent_departage_le_meme_instant_par_l_identifiant(self):
        """L5F-277 (jumeau) — même règle pour ``chatter_recent`` de la fiche :
        à instant égal, la ligne la plus récente sort d'abord."""
        import datetime

        from django.utils import timezone
        instant = timezone.make_aware(datetime.datetime(2026, 12, 27, 9, 0))
        lignes = [
            LeadActivity.objects.create(
                company=self.company, lead=self.lead, user=self.owner,
                kind=LeadActivity.Kind.NOTE, body=f'Même instant {i}')
            for i in range(6)]
        # Réécrites une à une dans le désordre : l'ordre physique de la base
        # n'est alors ni croissant ni décroissant.
        for i in (3, 0, 5, 1, 4, 2):
            LeadActivity.objects.filter(pk=lignes[i].pk).update(
                created_at=instant)
        r = self.api.get(self._detail_url())
        self.assertEqual(r.status_code, 200)
        self.assertEqual(
            [ligne['id'] for ligne in r.data['chatter_recent']],
            [ligne.pk for ligne in reversed(lignes)])

    def test_enveloppe_departage_le_meme_instant_par_l_identifiant(self):
        """L5F-283 — même règle pour l'enveloppe uniforme du chatter (lue par
        ``selectors`` ; aucune route HTTP ne la sert)."""
        import datetime

        from django.utils import timezone

        from apps.crm.selectors import lead_chatter_envelope
        instant = timezone.make_aware(datetime.datetime(2026, 12, 27, 9, 0))
        lignes = [
            LeadActivity.objects.create(
                company=self.company, lead=self.lead, user=self.owner,
                kind=LeadActivity.Kind.NOTE, body=f'Même instant {i}')
            for i in range(6)]
        for i in (3, 0, 5, 1, 4, 2):
            LeadActivity.objects.filter(pk=lignes[i].pk).update(
                created_at=instant)
        self.assertEqual(
            [ligne['id'] for ligne in lead_chatter_envelope(self.lead)],
            [ligne.pk for ligne in reversed(lignes)])
