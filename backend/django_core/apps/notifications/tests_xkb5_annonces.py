"""XKB5 — Annonces internes ciblées et programmées.

Couverture :
  - publication programmée : le sweep publie une annonce dont
    `date_publication` est atteinte, jamais avant, jamais deux fois.
  - ciblage : TOUS / ROLE / DEPARTEMENT ne notifient QUE les destinataires
    voulus.
  - dashboard : `?active=1` ne renvoie que les annonces publiées non
    expirées ; `epinglee` reste visible jusqu'à expiration.
  - multi-tenant : une annonce d'une société n'est jamais visible/notifiée
    pour une autre.
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from authentication.models import Company

from .models import Annonce, Notification
from .types_evenements import EventType

User = get_user_model()


def _make_company(name='AnnonceCo'):
    return Company.objects.create(nom=name)


def _make_user(company, username, role_legacy='normal'):
    return User.objects.create_user(
        username=username, password='pw', company=company,
        role_legacy=role_legacy)


class AnnonceSweepTests(TestCase):
    """Publication programmée via `sweep_daily` / `_sweep_annonces_due`."""

    def setUp(self):
        self.company = _make_company()
        self.user1 = _make_user(self.company, 'u1')
        self.user2 = _make_user(self.company, 'u2')

    def test_annonce_not_due_before_date_publication(self):
        from .sweeps import _sweep_annonces_due
        future = timezone.now() + timedelta(days=1)
        Annonce.objects.create(
            company=self.company, titre='Future', date_publication=future)
        count = _sweep_annonces_due(self.company)
        self.assertEqual(count, 0)
        self.assertEqual(Notification.objects.count(), 0)

    def test_annonce_due_is_published_and_notifies_targets(self):
        from .sweeps import _sweep_annonces_due
        past = timezone.now() - timedelta(minutes=5)
        annonce = Annonce.objects.create(
            company=self.company, titre='Annonce due',
            corps='Contenu', date_publication=past)
        count = _sweep_annonces_due(self.company)
        self.assertEqual(count, 1)
        annonce.refresh_from_db()
        self.assertTrue(annonce.publiee)
        self.assertIsNotNone(annonce.date_publication_effective)
        notifs = Notification.objects.filter(
            event_type=EventType.ANNONCE_PUBLISHED)
        self.assertEqual(notifs.count(), 2)  # user1 + user2 (cible=TOUS)

    def test_sweep_idempotent_does_not_reemit_on_rerun(self):
        from .sweeps import _sweep_annonces_due
        past = timezone.now() - timedelta(minutes=5)
        Annonce.objects.create(
            company=self.company, titre='Annonce due', date_publication=past)
        _sweep_annonces_due(self.company)
        first_count = Notification.objects.count()
        second_run = _sweep_annonces_due(self.company)
        self.assertEqual(second_run, 0)
        self.assertEqual(Notification.objects.count(), first_count)

    def test_annonce_due_un_jour_chome_part_au_balayage_de_30_min(self):
        """ACEL76 (C-ACEL-033) — une annonce échue est publiée par le
        balayage ``*/30`` (``reveiller_snoozes``), jour chômé compris ;
        ``sweep_daily`` n'en publie aucune de plus."""
        from unittest import mock

        from . import sweeps
        annonce = Annonce.objects.create(
            company=self.company, titre='Annonce chômée',
            date_publication=timezone.now() - timedelta(minutes=5))
        with mock.patch.object(sweeps, 'is_jour_ouvre', return_value=False):
            sweeps.reveiller_snoozes()
            annonce.refresh_from_db()
            self.assertTrue(annonce.publiee)
            avant = Notification.objects.count()
            sweeps.sweep_daily()
        self.assertEqual(Notification.objects.count(), avant)

    def test_annonce_without_date_publication_never_auto_published(self):
        """Pas de date = pas de publication automatique (comportement
        additif préservé — création manuelle non-programmée)."""
        from .sweeps import _sweep_annonces_due
        Annonce.objects.create(company=self.company, titre='Sans date')
        count = _sweep_annonces_due(self.company)
        self.assertEqual(count, 0)


class AnnonceTargetingTests(TestCase):
    """Ciblage TOUS / ROLE / DEPARTEMENT — seuls les destinataires voulus
    reçoivent la notification."""

    def setUp(self):
        self.company = _make_company('TargetCo')

    def test_cible_tous_notifies_all_active_users(self):
        from .services import publish_annonce
        u1 = _make_user(self.company, 't1')
        u2 = _make_user(self.company, 't2')
        annonce = Annonce.objects.create(
            company=self.company, titre='Pour tous',
            cible_type=Annonce.Cible.TOUS)
        publish_annonce(annonce)
        self.assertEqual(
            Notification.objects.filter(recipient__in=[u1, u2]).count(), 2)

    def test_cible_role_notifies_only_matching_role(self):
        from .services import publish_annonce
        admin = _make_user(self.company, 'admin_t', role_legacy='admin')
        normal = _make_user(self.company, 'normal_t', role_legacy='normal')
        annonce = Annonce.objects.create(
            company=self.company, titre='Pour admins',
            cible_type=Annonce.Cible.ROLE, cible_role='admin')
        publish_annonce(annonce)
        self.assertEqual(
            Notification.objects.filter(recipient=admin).count(), 1)
        self.assertEqual(
            Notification.objects.filter(recipient=normal).count(), 0)

    def test_cible_role_without_role_set_notifies_no_one(self):
        from .services import publish_annonce
        _make_user(self.company, 'norole_t')
        annonce = Annonce.objects.create(
            company=self.company, titre='Rôle non défini',
            cible_type=Annonce.Cible.ROLE, cible_role='')
        publish_annonce(annonce)
        self.assertEqual(Notification.objects.count(), 0)

    def test_cible_departement_notifies_no_one_since_rh_parked(self):
        """SOLMVP19 — l'app rh (source des départements) est sortie du
        produit : ce ciblage ne résout plus personne (no-op), jamais une
        exception."""
        from .services import publish_annonce

        someone = _make_user(self.company, 'dept_u')
        annonce = Annonce.objects.create(
            company=self.company, titre='Pour atelier',
            cible_type=Annonce.Cible.DEPARTEMENT,
            cible_departement_nom='Atelier')
        publish_annonce(annonce)
        self.assertEqual(
            Notification.objects.filter(recipient=someone).count(), 0)
        self.assertEqual(Notification.objects.count(), 0)

    def test_publish_is_noop_when_already_published(self):
        from .services import publish_annonce
        u1 = _make_user(self.company, 'idem_u')
        annonce = Annonce.objects.create(
            company=self.company, titre='Déjà publiée', publiee=True)
        publish_annonce(annonce)
        self.assertEqual(
            Notification.objects.filter(recipient=u1).count(), 0)


class CiblesReellesTests(TestCase):
    """NT-52/NT-53 — viser un vrai rôle ou des personnes."""
    URL = '/api/django/notifications/annonces/'

    def setUp(self):
        from rest_framework.test import APIClient

        from apps.roles.models import Role
        self.company = _make_company('CibleCo')
        self.admin = _make_user(self.company, 'cible_admin', role_legacy='admin')
        self.role = Role.objects.create(
            company=self.company, nom='Technicien chantier', permissions=[])
        Role.objects.create(company=self.company, nom='Vide', permissions=[])
        self.tech = _make_user(self.company, 'cible_tech')
        self.tech.role = self.role
        self.tech.save()
        self.autre = _make_user(self.company, 'cible_autre')
        self.api = APIClient()

    def publier(self, **cible):
        self.api.force_authenticate(self.admin)
        rep = self.api.post(self.URL, {'titre': 'T', **cible}, format='json')
        self.assertEqual(rep.status_code, 201, rep.data)
        rep = self.api.post(f"{self.URL}{rep.data['id']}/publier/")
        self.assertEqual(rep.status_code, 200, rep.data)
        return rep.data['id']

    def recue_par(self, annonce):
        """Notifiés et lecteurs : la même liste, à l'auteur près (son propre
        geste ne le prévient pas)."""
        notifies = set(Notification.objects.filter(
            link=f'/annonces?annonce={annonce}').values_list(
                'recipient__username', flat=True))
        lecteurs = set()
        for compte in (self.admin, self.tech, self.autre):
            self.api.force_authenticate(compte)
            rep = self.api.get(self.URL, {'active': 1})
            if annonce in [a['id'] for a in rep.data['results']]:
                lecteurs.add(compte.username)
        self.assertEqual(notifies, lecteurs - {'cible_admin'})
        return lecteurs

    def test_une_annonce_supprimee_quitte_la_cloche(self):
        gardee, retiree = (self.publier(cible_type='tous') for _ in range(2))
        self.api.delete(f'{self.URL}{retiree}/')
        ouvertes = Notification.objects.filter(
            recipient=self.tech, terminee_le__isnull=True)
        self.assertEqual([n.link for n in ouvertes],
                         [f'/annonces?annonce={gardee}'])

    def test_la_liste_nomme_la_cible(self):
        self.publier(cible_type='role', cible_roles=[self.role.pk])
        self.publier(cible_type='personnes', cible_personnes=[self.autre.pk])
        self.publier(cible_type='tous')
        noms = [a['cible_noms'] for a in sorted(
            self.api.get(self.URL).data['results'], key=lambda a: a['id'])]
        self.assertEqual(noms, [['Technicien chantier'], ['cible_autre'], []])

    def test_annonce_ciblee(self):
        """Seules les personnes visées la reçoivent et la lisent."""
        self.assertEqual(self.recue_par(self.publier(
            cible_type='role', cible_roles=[self.role.pk])), {'cible_tech'})
        self.assertEqual(self.recue_par(self.publier(
            cible_type='personnes', cible_personnes=[self.autre.pk])),
            {'cible_autre'})
        self.assertEqual(len(self.recue_par(self.publier())), 3)

    def test_toute_cible_proposee_a_des_destinataires(self):
        self.api.force_authenticate(self.admin)
        cibles = self.api.get(f'{self.URL}cibles/').data
        self.assertEqual([(r['nom'], r['nombre']) for r in cibles['roles']],
                         [('Technicien chantier', 1)])
        self.assertEqual(len(cibles['personnes']), 3)
        self.api.force_authenticate(self.tech)
        self.assertEqual(
            self.api.get(f'{self.URL}cibles/').status_code, 403)

    def test_cible_refusee(self):
        """Une personne d'ailleurs, un service, ou personne du tout."""
        ailleurs = _make_user(_make_company('AilleursCo'), 'cible_ailleurs')
        self.api.force_authenticate(self.admin)
        rep = self.api.post(self.URL, {
            'titre': 'T', 'cible_type': 'personnes',
            'cible_personnes': [ailleurs.pk]}, format='json')
        self.assertEqual(rep.status_code, 404, rep.data)
        for cible in ('personnes', 'departement'):
            vide = Annonce.objects.create(
                company=self.company, titre='Vide', cible_type=cible)
            self.assertEqual(self.api.post(
                f'{self.URL}{vide.pk}/publier/').status_code, 409)
            vide.refresh_from_db()
            self.assertFalse(vide.publiee)

    def test_j_ai_lu_tient_apres_rechargement(self):
        annonce = self.publier(lecture_obligatoire=True)
        self.api.force_authenticate(self.tech)
        self.api.post(f'{self.URL}{annonce}/accuser-lecture/')

        def lu():
            return self.api.get(
                self.URL, {'active': 1}).data['results'][0]['lu_par_moi']
        self.assertTrue(lu())
        self.api.force_authenticate(self.autre)
        self.assertFalse(lu())


class AnnonceApiTests(TestCase):
    """Dashboard `?active=1`, épinglage, scoping multi-tenant."""

    def setUp(self):
        self.company = _make_company('ApiAnnonceCo')
        self.other_company = _make_company('OtherAnnonceCo')
        self.admin = _make_user(self.company, 'api_admin', role_legacy='admin')

    def test_active_filter_excludes_unpublished_and_expired(self):
        from rest_framework.test import APIClient
        past = timezone.now() - timedelta(days=1)
        future = timezone.now() + timedelta(days=1)

        Annonce.objects.create(
            company=self.company, titre='Non publiée', publiee=False)
        Annonce.objects.create(
            company=self.company, titre='Expirée', publiee=True,
            date_expiration=past)
        active = Annonce.objects.create(
            company=self.company, titre='Active', publiee=True,
            date_expiration=future)

        client = APIClient()
        client.force_authenticate(self.admin)
        resp = client.get('/api/django/notifications/annonces/?active=1')
        self.assertEqual(resp.status_code, 200)
        results = resp.data['results'] if 'results' in resp.data else resp.data
        ids = [r['id'] for r in results]
        self.assertEqual(ids, [active.pk])

    def test_annonces_scoped_per_company(self):
        Annonce.objects.create(company=self.company, titre='Mine')
        Annonce.objects.create(company=self.other_company, titre='Not mine')
        from rest_framework.test import APIClient
        client = APIClient()
        client.force_authenticate(self.admin)
        resp = client.get('/api/django/notifications/annonces/')
        results = resp.data['results'] if 'results' in resp.data else resp.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['titre'], 'Mine')

    def test_publier_action_publishes_immediately(self):
        from rest_framework.test import APIClient
        annonce = Annonce.objects.create(
            company=self.company, titre='À publier maintenant')
        client = APIClient()
        client.force_authenticate(self.admin)
        resp = client.post(
            f'/api/django/notifications/annonces/{annonce.pk}/publier/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['publiee'])

    def test_normal_user_cannot_create_annonce(self):
        from rest_framework.test import APIClient
        normal = _make_user(self.company, 'api_normal')
        client = APIClient()
        client.force_authenticate(normal)
        resp = client.post(
            '/api/django/notifications/annonces/',
            {'titre': 'Interdit'}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_create_forces_company_and_auteur_server_side(self):
        from rest_framework.test import APIClient
        client = APIClient()
        client.force_authenticate(self.admin)
        resp = client.post(
            '/api/django/notifications/annonces/',
            {'titre': 'Créée via API', 'company': self.other_company.pk},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        annonce = Annonce.objects.get(pk=resp.data['id'])
        self.assertEqual(annonce.company_id, self.company.pk)
        self.assertEqual(annonce.auteur_id, self.admin.pk)


class CorrectionDeBrouillonTests(TestCase):
    """D1 — un brouillon se corrige, une annonce publiée se remplace."""
    URL = '/api/django/notifications/annonces/'

    def setUp(self):
        from rest_framework.test import APIClient
        self.company = _make_company('CorrigeCo')
        self.api = APIClient()
        self.api.force_authenticate(
            _make_user(self.company, 'corrige_admin', role_legacy='admin'))

    def test_seul_le_brouillon_se_corrige(self):
        annonce = Annonce.objects.create(company=self.company, titre='Avant')
        url = f'{self.URL}{annonce.pk}/'
        rep = self.api.patch(url, {'titre': 'Après'}, format='json')
        self.assertEqual(rep.status_code, 200, rep.data)
        self.api.post(f'{url}publier/')
        for verbe, corps in ((self.api.patch, {'titre': 'Trop tard'}),
                             (self.api.put, {'titre': 'Trop tard'}),
                             (self.api.patch, {'titre': ''})):
            rep = verbe(url, corps, format='json')
            self.assertEqual(rep.status_code, 409, rep.data)
            self.assertIn('detail', rep.data)
        annonce.refresh_from_db()
        self.assertEqual(annonce.titre, 'Après')

    def test_le_compte_annonce_est_celui_de_l_envoi(self):
        """D3 — le nombre vient du serveur, de la société seule."""
        _make_user(self.company, 'corrige_collegue')
        ailleurs = _make_company('AilleursCompte')
        _make_user(ailleurs, 'compte_ailleurs')
        annonce = Annonce.objects.create(company=self.company, titre='Combien')
        url = f'{self.URL}{annonce.pk}/nombre-destinataires/'
        self.assertEqual(self.api.get(url).data, {'nombre': 2})
        # L'auteur n'est pas prévenu de sa propre annonce.
        Annonce.objects.filter(pk=annonce.pk).update(
            auteur=User.objects.get(username='corrige_collegue'))
        self.assertEqual(self.api.get(url).data, {'nombre': 1})
        autre = Annonce.objects.create(company=ailleurs, titre='Autre')
        self.assertEqual(self.api.get(
            f'{self.URL}{autre.pk}/nombre-destinataires/').status_code, 404)
        self.api.force_authenticate(_make_user(self.company, 'corrige_simple'))
        self.assertEqual(self.api.get(url).status_code, 403)


class JoursDAnnonceTests(TestCase):
    """D4 — on choisit un jour : l'annonce part à 8 h à Casablanca."""
    URL = '/api/django/notifications/annonces/'

    def setUp(self):
        from rest_framework.test import APIClient
        self.company = _make_company('JourCo')
        self.api = APIClient()
        self.api.force_authenticate(
            _make_user(self.company, 'jour_admin', role_legacy='admin'))
        _make_user(self.company, 'jour_equipe')

    @staticmethod
    def a(jour, heure, minute=0):
        from datetime import datetime
        from unittest import mock
        from zoneinfo import ZoneInfo
        instant = datetime(2099, 1, jour, heure, minute,
                           tzinfo=ZoneInfo('Africa/Casablanca'))
        return mock.patch('django.utils.timezone.now', return_value=instant)

    def creer(self, **corps):
        return self.api.post(self.URL, {'titre': 'T', **corps}, format='json')

    def test_part_a_8_h_et_une_seule_fois(self):
        from .sweeps import _sweep_annonces_due
        rep = self.creer(jour_publication='2099-01-12')
        self.assertEqual(rep.status_code, 201, rep.data)
        self.assertEqual(rep.data['jour_publication'], '2099-01-12')
        for heure, minute, attendu in ((7, 30, 0), (8, 0, 1), (8, 30, 0)):
            with self.a(12, heure, minute):
                self.assertEqual(_sweep_annonces_due(self.company), attendu)
        self.assertEqual(Notification.objects.filter(
            event_type=EventType.ANNONCE_PUBLISHED).count(), 2)

    def test_jamais_un_jour_passe_et_le_jour_se_retire(self):
        with self.a(12, 9):
            for jour in ('2099-01-11', '2099-01-12'):
                rep = self.creer(jour_publication=jour)
                self.assertEqual(rep.status_code, 400, rep.data)
                self.assertIn('jour_publication', rep.data)
            rep = self.creer(jour_publication='2099-01-13')
            self.assertEqual(rep.status_code, 201, rep.data)
            url = f"{self.URL}{rep.data['id']}/"
            rep = self.api.patch(
                url, {'jour_publication': None}, format='json')
            self.assertEqual(rep.status_code, 200, rep.data)
            self.assertIsNone(rep.data['date_publication'])

    def test_le_dernier_jour_suit_la_publication(self):
        """D5 — fin de journée à Casablanca, après le jour de départ."""
        from datetime import datetime
        from zoneinfo import ZoneInfo
        with self.a(12, 9):
            for corps in ({'jour_publication': '2099-01-20',
                           'jour_fin': '2099-01-20'},
                          {'jour_fin': '2099-01-11'}):
                rep = self.creer(**corps)
                self.assertEqual(rep.status_code, 400, rep.data)
                self.assertIn('jour_fin', rep.data)
            rep = self.creer(
                jour_publication='2099-01-20', jour_fin='2099-01-21')
        self.assertEqual(rep.status_code, 201, rep.data)
        self.assertEqual(rep.data['jour_fin'], '2099-01-21')
        annonce = Annonce.objects.get(pk=rep.data['id'])
        self.assertEqual(annonce.date_expiration, datetime(
            2099, 1, 21, 23, 59, 59, tzinfo=ZoneInfo('Africa/Casablanca')))
        url = f'{self.URL}{annonce.pk}/'
        rep = self.api.patch(
            url, {'jour_publication': '2099-01-22'}, format='json')
        self.assertEqual(rep.status_code, 400, rep.data)
        with self.a(22, 9):
            self.assertEqual(
                self.api.post(f'{url}publier/').status_code, 409)
        self.assertEqual(Notification.objects.count(), 0)


class AnnonceDatesAncienneRfc3339Tests(TestCase):
    """api-fuzz-full : une date ancienne était rendue avec le décalage
    historique du fuseau local (``-00:30:20``), invalide en RFC 3339."""

    def test_dates_rendues_en_utc(self):
        from rest_framework.test import APIClient
        admin = _make_user(
            _make_company('AnnonceAncienneCo'), 'ann_ancienne',
            role_legacy='admin')
        client = APIClient()
        client.force_authenticate(admin)
        resp = client.post('/api/django/notifications/annonces/', {
            'titre': 'Ancienne', 'date_publication': '1434-11-16T06:04:25.8+00:00',
            'date_expiration': '2999-01-01T00:00:00+01:00',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertTrue(resp.data['date_publication'].endswith('Z'),
                        resp.data['date_publication'])
        self.assertTrue(resp.data['date_expiration'].endswith('Z'),
                        resp.data['date_expiration'])
