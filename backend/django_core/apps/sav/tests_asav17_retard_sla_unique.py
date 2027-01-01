"""ASAV17 — UNE définition du retard SLA (``sav.selectors``) pour le scan,
``performance_agent`` et ``file_action`` : l'échéance EFFECTIVE (pauses
« en attente client » décomptées), société sans SLA = jamais en retard.

Run :
    python manage.py test apps.sav.tests_asav17_retard_sla_unique -v2
"""
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client
from apps.notifications.models import Notification
from apps.notifications.types_evenements import EventType
from apps.roles.models import Role
from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
from apps.sav import selectors, vues_file
from apps.sav.models import SavSlaSettings, Ticket
from apps.sav.views import scan_sla_breaches

User = get_user_model()


class RetardSlaUniqueTests(TestCase):

    def setUp(self):
        self.today = timezone.localdate()
        self.company, _ = Company.objects.get_or_create(
            slug='asav17-co', defaults={'nom': 'ASAV17 Co'})
        sla = SavSlaSettings.get(self.company)
        sla.sla_breach_enabled = True
        sla.save()
        self.tech = User.objects.create_user(
            username='asav17_tech', password='x', role_legacy='admin',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='ASAV17')
        self._n = 0

    def _ticket(self, company=None, **champs):
        self._n += 1
        company = company or self.company
        valeurs = dict(
            company=company, reference=f'SAV-ASAV17-{self._n}',
            client=self.client_obj, type=Ticket.Type.CORRECTIF,
            technicien_responsable=self.tech, created_by=self.tech)
        t = Ticket.objects.create(**valeurs)
        Ticket.objects.filter(pk=t.pk).update(**champs)
        t.refresh_from_db()
        return t

    def _en_pause(self, **extra):
        # Échéance brute J-1, en pause depuis J-3 → échéance effective J+2.
        return self._ticket(
            statut=Ticket.Statut.EN_COURS,
            date_ouverture=self.today - timedelta(days=8),
            sla_due_at=self.today - timedelta(days=1),
            en_attente_client=True,
            attente_depuis=self.today - timedelta(days=3), **extra)

    def _notifs(self, ticket):
        return Notification.objects.filter(
            company=self.company, event_type=EventType.SAV_TICKET_BREACHING,
            link=f'/sav?id={ticket.pk}').count()

    def test_scan_pause_pas_en_retard(self):
        t = self._en_pause()
        self.assertFalse(selectors.ticket_en_retard_sla(t, self.today))
        scan_sla_breaches()
        t.refresh_from_db()
        self.assertFalse(t.sla_breach)
        self.assertEqual(self._notifs(t), 0)

    def test_scan_remet_false(self):
        t = self._en_pause(sla_breach=True)
        scan_sla_breaches()
        t.refresh_from_db()
        self.assertFalse(t.sla_breach)

    def test_scan_vrai_retard_marque_une_fois(self):
        t = self._ticket(
            statut=Ticket.Statut.EN_COURS,
            sla_due_at=self.today - timedelta(days=2))
        scan_sla_breaches()
        scan_sla_breaches()
        t.refresh_from_db()
        self.assertTrue(t.sla_breach)
        self.assertEqual(self._notifs(t), 1)

    def test_scan_sans_technicien_notifie_les_managers_une_fois(self):
        """ASAV124 — le scan (qui pose ``sla_breach``) notifie les managers
        quand il n'y a pas de technicien ; le balayage quotidien ne revoit
        plus le ticket : exactement UNE notification, scan + balayages."""
        from apps.notifications.sweeps import _sweep_sav_breaching
        sans = self._ticket(
            statut=Ticket.Statut.EN_COURS, technicien_responsable=None,
            sla_due_at=self.today - timedelta(days=2))
        scan_sla_breaches()
        _sweep_sav_breaching(self.company)
        _sweep_sav_breaching(self.company)
        sans.refresh_from_db()
        self.assertTrue(sans.sla_breach)
        notifs = Notification.objects.filter(
            company=self.company, event_type=EventType.SAV_TICKET_BREACHING)
        self.assertEqual(notifs.count(), 1)
        self.assertEqual(notifs.get().recipient_id, self.tech.pk)

    def test_societe_sans_sla_jamais_en_retard(self):
        autre, _ = Company.objects.get_or_create(
            slug='asav17-off', defaults={'nom': 'ASAV17 Off'})
        t = self._ticket(
            company=autre, statut=Ticket.Statut.EN_COURS,
            sla_due_at=self.today - timedelta(days=5), sla_breach=True)
        # ASAV57 — le retard est calculé même interrupteur OFF, mais aucune
        # notification n'est émise.
        self.assertTrue(selectors.ticket_en_retard_sla(t, self.today))
        scan_sla_breaches()
        t.refresh_from_db()
        self.assertTrue(t.sla_breach)
        self.assertEqual(self._notifs(t), 0)

    def test_performance_agent_effectif(self):
        t = self._ticket(
            statut=Ticket.Statut.RESOLU, date_resolution=self.today,
            sla_due_at=self.today - timedelta(days=3), jours_pause=5)
        self.assertTrue(selectors.sla_respecte(t))
        agents = selectors.performance_agent(self.company)
        agents = agents['agents'] if isinstance(agents, dict) else agents
        ligne = next(a for a in agents if a['agent_id'] == self.tech.id)
        self.assertEqual(ligne['taux_respect_sla'], 100.0)

    def test_file_action_effectif(self):
        t = self._ticket(
            statut=Ticket.Statut.EN_COURS,
            date_ouverture=self.today - timedelta(days=12),
            sla_due_at=self.today + timedelta(days=2),
            date_premiere_reponse=timezone.now(),
            en_attente_client=True,
            attente_depuis=self.today - timedelta(days=10))
        res = selectors.file_action(self.company, today=self.today)
        self.assertNotIn(t.id, res['buckets']['a_relancer']['ids'])

    def test_ma_file_lien_retard_et_annules(self):
        # XS-F7 — « Ma file » : lien vers LE ticket, retard = ``sla_breach``.
        ouvert_hier = dict(
            statut=Ticket.Statut.EN_COURS,
            date_ouverture=self.today - timedelta(days=1))
        a_venir = self._ticket(
            sla_due_at=self.today + timedelta(days=5), **ouvert_hier)
        en_retard = self._ticket(
            sla_due_at=self.today - timedelta(days=2), sla_breach=True,
            **ouvert_hier)
        sans_echeance = self._ticket(**ouvert_hier)
        self._ticket(annule=True, **ouvert_hier)

        items = {i['link']: i for i in selectors.affectations_pour(self.tech)}

        self.assertEqual(
            {lien: (i['due'], i['urgency']) for lien, i in items.items()},
            {
                f'/sav?id={a_venir.pk}': (a_venir.sla_due_at, 'upcoming'),
                f'/sav?id={en_retard.pk}': (en_retard.sla_due_at, 'overdue'),
                f'/sav?id={sans_echeance.pk}': (None, 'today'),
            })


class VuesDuMatinTests(TestCase):
    """XS-S3 — ``?vue=`` et ``compteurs-vues`` : même code, même portée."""

    BASE = '/api/django/sav/tickets/'
    VUES = ('en_retard', 'a_risque', 'aujourdhui', 'action_requise',
            'en_attente')

    def setUp(self):
        self.today = timezone.localdate()
        self.company, _ = Company.objects.get_or_create(
            slug='xss3-co', defaults={'nom': 'XSS3 Co'})
        self.admin = User.objects.create_user(
            username='xss3_admin', password='x', role_legacy='admin',
            company=self.company)
        role = Role.objects.create(
            company=self.company, nom='Technicien XSS3',
            permissions=list(TECHNICIEN_PERMISSIONS) + ['records_scope_equipe'],
            est_systeme=False)
        self.tech = User.objects.create_user(
            username='xss3_tech', password='x', company=self.company,
            role=role, role_legacy='responsable')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='XSS3')
        self._n = 0
        j = timedelta(days=1)
        en_cours = Ticket.Statut.EN_COURS
        self.retard = self._ticket(sla_due_at=self.today - j, statut=en_cours)
        self.auj = self._ticket(
            sla_due_at=self.today, date_tournee=self.today)
        self.demain = self._ticket(sla_due_at=self.today + j, user=self.tech)
        self.plus_tard = self._ticket(
            sla_due_at=self.today + 5 * j, date_tournee=self.today + j)
        # Pause en cours : jamais « à risque », l'échéance est décalée.
        self.attente = self._ticket(
            sla_due_at=self.today, en_attente_client=True,
            attente_depuis=self.today)
        # Hors vues : annulé, résolu.
        commun = dict(sla_due_at=self.today - j, date_tournee=self.today,
                      en_attente_client=True, attente_depuis=self.today)
        self._ticket(annule=True, **commun)
        self._ticket(statut=Ticket.Statut.RESOLU, **commun)
        # Autre société : jamais vu.
        autre, _ = Company.objects.get_or_create(
            slug='xss3-autre', defaults={'nom': 'XSS3 Autre'})
        self._ticket(company=autre, **{**commun, 'en_attente_client': False})

    def _ticket(self, company=None, user=None, **champs):
        self._n += 1
        user = user or self.admin
        t = Ticket.objects.create(
            company=company or self.company, reference=f'SAV-XSS3-{self._n}',
            client=self.client_obj, type=Ticket.Type.CORRECTIF,
            technicien_responsable=user, created_by=user)
        Ticket.objects.filter(pk=t.pk).update(**champs)
        t.refresh_from_db()
        return t

    def _api(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _ids(self, api, query):
        r = api.get(f'{self.BASE}?{query}')
        self.assertEqual(r.status_code, 200, r.content)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        return {row['id'] for row in rows}

    def _compteurs(self, api, query=''):
        r = api.get(f'{self.BASE}compteurs-vues/?{query}')
        self.assertEqual(r.status_code, 200, r.content)
        return dict(r.data)

    def test_chaque_vue(self):
        api = self._api(self.admin)
        attendu = {
            'en_retard': {self.retard.pk},
            'a_risque': {self.auj.pk, self.demain.pk},
            'aujourdhui': {self.auj.pk},
            'action_requise': set(),
            'en_attente': {self.attente.pk},
        }
        for vue, ids in attendu.items():
            with self.subTest(vue=vue):
                self.assertEqual(self._ids(api, f'vue={vue}'), ids)
                # « ouvert=tous » n'élargit pas la vue.
                self.assertEqual(
                    self._ids(api, f'vue={vue}&ouvert=tous'), ids)
        self.assertEqual(
            self._compteurs(api), {v: len(i) for v, i in attendu.items()})

    def test_delai_de_prevenance_de_la_societe(self):
        sla = SavSlaSettings.get(self.company)
        sla.sla_warning_days = 5
        sla.save()
        self.assertEqual(
            self._ids(self._api(self.admin), 'vue=a_risque'),
            {self.auj.pk, self.demain.pk, self.plus_tard.pk})

    def test_compteur_suit_la_portee_et_les_filtres(self):
        api = self._api(self.tech)
        compteurs = self._compteurs(api)
        self.assertEqual(compteurs, {
            'en_retard': 0, 'a_risque': 1, 'aujourdhui': 0,
            'action_requise': 0, 'en_attente': 0})
        for vue in self.VUES:
            self.assertEqual(len(self._ids(api, f'vue={vue}')), compteurs[vue])
        filtre = f'technicien={self.tech.pk}'
        self.assertEqual(
            self._compteurs(self._api(self.admin), filtre), compteurs)

    # ── D5 — attentes avec motif ─────────────────────────────────────────
    def test_en_attente_couvre_tous_les_motifs(self):
        attentes = {self.attente.pk}
        for motif in ('piece', 'fabricant', 'retour'):
            attentes.add(self._ticket(
                attente_motif=motif, attente_depuis=self.today,
                attente_retour_le=self.today + timedelta(days=3)).pk)
        api = self._api(self.admin)
        self.assertEqual(self._ids(api, 'vue=en_attente'), attentes)
        self.assertEqual(self._compteurs(api)['en_attente'], len(attentes))

    def test_action_requise_au_jour_dit_pas_la_veille(self):
        j = timedelta(days=1)
        demain = self._ticket(
            attente_motif='piece', attente_retour_le=self.today + j)
        ce_jour = self._ticket(
            attente_motif='fabricant', attente_retour_le=self.today)
        depasse = self._ticket(
            attente_motif='client', attente_retour_le=self.today - j,
            en_attente_client=True, attente_depuis=self.today - 3 * j)
        self._ticket(attente_motif='piece', attente_retour_le=self.today,
                     annule=True)
        self._ticket(attente_motif='piece', attente_retour_le=self.today,
                     statut=Ticket.Statut.RESOLU)
        api = self._api(self.admin)
        self.assertEqual(
            self._ids(api, 'vue=action_requise'), {ce_jour.pk, depasse.pk})
        self.assertEqual(self._compteurs(api)['action_requise'], 2)
        self.assertNotIn(demain.pk, self._ids(api, 'vue=action_requise'))

    def test_action_requise_accepte_une_autre_source(self):
        def source(ouverts, company):
            self.assertEqual(company, self.company)
            return [self.demain.pk]

        sources = (*vues_file.SOURCES_ACTION_REQUISE, source)
        with mock.patch.object(
                vues_file, 'SOURCES_ACTION_REQUISE', sources):
            api = self._api(self.admin)
            self.assertEqual(
                self._ids(api, 'vue=action_requise'), {self.demain.pk})
            self.assertEqual(self._compteurs(api)['action_requise'], 1)

    def test_vue_inconnue_400(self):
        for valeur in ('piece', ''):
            r = self._api(self.admin).get(f'{self.BASE}?vue={valeur}')
            self.assertEqual(r.status_code, 400, r.content)
            self.assertIn('vue', str(r.content))

    def test_pas_de_requete_par_ticket(self):
        api = self._api(self.admin)
        with CaptureQueriesContext(connection) as avant:
            self._compteurs(api)
        for _ in range(5):
            self._ticket(sla_due_at=self.today)
            self._ticket(sla_due_at=self.today, jours_pause=2)
        with CaptureQueriesContext(connection) as apres:
            self._compteurs(api)
        self.assertEqual(len(apres), len(avant))
