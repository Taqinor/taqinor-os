"""XFSM16 — rapport analytics field service (FTF, MTTR, ponctualité, récidive)."""
import uuid
from datetime import date, datetime, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.installations.models import Installation, Intervention
from apps.sav.models import Ticket
from authentication.models import Company

User = get_user_model()

URL = '/api/django/reporting/reports/field/'


class FieldReportBase(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='xfsm16-co', defaults={'nom': 'XFSM16 Co'})[0]
        self.user = User.objects.create_user(
            username='xfsm16_u', password='x', role_legacy='responsable',
            company=self.company)
        self.tech = User.objects.create_user(
            username='xfsm16_tech', password='x', company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='ClientXFSM16')
        self.installation = Installation.objects.create(
            company=self.company, reference='CH-XFSM16-1', client=self.client_obj)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _ticket(self, **kwargs):
        defaults = dict(
            company=self.company, reference=f'T-XFSM16-{uuid.uuid4().hex[:8]}',
            client=self.client_obj, technicien_responsable=self.tech,
        )
        defaults.update(kwargs)
        return Ticket.objects.create(**defaults)

    def _intervention(self, **kwargs):
        defaults = dict(
            company=self.company, installation=self.installation,
            type_intervention=Intervention.Type.DEPANNAGE,
            technicien=self.tech,
        )
        defaults.update(kwargs)
        return Intervention.objects.create(**defaults)


class TestFieldServiceReport(FieldReportBase):
    def test_requires_responsable_or_admin(self):
        limited = User.objects.create_user(
            username='xfsm16_limited', password='x', company=self.company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(limited)}')
        resp = api.get(URL)
        self.assertEqual(resp.status_code, 403)

    def test_lecture_du_module_source_exigee(self):
        """ADRG71 (C-ADRG-019) — rapports chantiers / SAV / stock : lecture du
        module SOURCE exigée. Commercial : 403 sur les 5 routes chantiers, 200
        sur SAV et stock ; Admin RH : 403 partout ; Technicien responsable :
        200 partout, sauf le revenu récurrent (prix de vente, D-ACAL-165)."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        roles = dict(CANONICAL_SYSTEM_ROLES)
        chantiers = ['reports/service/', 'reports/field/',
                     'insights/technicien-scorecard/?technicien={moi}',
                     'reports/chantier/',
                     f'archive/chantier/{self.installation.pk}/']
        autres = ['insights/sav-sla/', 'insights/recurring-revenue/',
                  'reports/stock/']

        def statuts(nom, routes):
            role = Role.objects.create(company=self.company, nom=nom,
                                       permissions=list(roles[nom]))
            user = User.objects.create_user(
                username=f'adrg71-{nom}', password='x',
                company=self.company, role=role)
            # ALEC22 — l'archive chantier est bornée à la portée du rôle
            # (chantier hors portée → 404) : le chantier est confié à
            # l'utilisateur, pour que seul le droit de lecture du module source
            # (ADRG71) décide ici.
            Installation.objects.filter(pk=self.installation.pk).update(
                technicien_responsable=user)
            api = APIClient()
            api.credentials(
                HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
            return {r: api.get('/api/django/reporting/'
                               + r.format(moi=user.pk)).status_code
                    for r in routes}

        commercial = statuts('Commercial', chantiers + autres)
        self.assertEqual({commercial[r] for r in chantiers}, {403}, commercial)
        self.assertEqual({commercial[r] for r in autres}, {200}, commercial)
        rh = statuts('Admin RH', chantiers + autres)
        self.assertEqual(set(rh.values()), {403}, rh)
        tr = statuts('Technicien responsable', chantiers + autres)
        self.assertEqual(tr.pop('insights/recurring-revenue/'), 403, tr)
        self.assertEqual(set(tr.values()), {200}, tr)

    def test_first_time_fix_rate(self):
        today = date.today()
        # Résolu en UNE seule intervention → FTF.
        t1 = self._ticket(date_resolution=today)
        self._intervention(ticket=t1)
        # Résolu en DEUX interventions → pas FTF.
        t2 = self._ticket(date_resolution=today)
        self._intervention(ticket=t2)
        self._intervention(ticket=t2)
        # Non résolu → exclu du calcul FTF.
        self._ticket()

        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        ftf = resp.data['first_time_fix']
        self.assertEqual(ftf['nb_resolus'], 2)
        self.assertEqual(ftf['nb_ftf'], 1)
        self.assertEqual(ftf['pct_ftf'], 50.0)

    def test_mttr_average_days(self):
        # CRX26/AUD836 — date MÉTIER (Casablanca), pas `date.today()` (fuseau
        # système du serveur CI) : le rapport convertit `date_creation` via
        # le même fuseau (apps/reporting/reports_field.py), donc les deux
        # côtés doivent partir de la même référence pour rester déterministes
        # autour de minuit.
        from core.dates import aujourd_hui_local
        today = aujourd_hui_local()
        t1 = self._ticket(date_resolution=today)
        Ticket.objects.filter(pk=t1.pk).update(
            date_creation=datetime.combine(today - timedelta(days=2), datetime.min.time()))
        t2 = self._ticket(date_resolution=today)
        Ticket.objects.filter(pk=t2.pk).update(
            date_creation=datetime.combine(today - timedelta(days=4), datetime.min.time()))

        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['mttr_jours_moyen'], 3.0)

    def test_recidive_rate(self):
        self._ticket(est_recidive=True)
        self._ticket(est_recidive=False)
        self._ticket(est_recidive=False)

        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        recidive = resp.data['recidive']
        self.assertEqual(recidive['total'], 1)
        self.assertAlmostEqual(recidive['taux_pct'], 33.3, places=1)

    def test_interventions_par_type_et_statut(self):
        self._intervention(
            type_intervention=Intervention.Type.POSE,
            statut=Intervention.Statut.TERMINEE)
        self._intervention(
            type_intervention=Intervention.Type.DEPANNAGE,
            statut=Intervention.Statut.PRETE)

        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['total_interventions'], 2)
        types = {p['type']: p['total'] for p in resp.data['par_type']}
        self.assertEqual(types.get('pose'), 1)
        self.assertEqual(types.get('depannage'), 1)
        statuts = {p['statut']: p['total'] for p in resp.data['par_statut']}
        self.assertEqual(statuts.get('terminee'), 1)
        self.assertEqual(statuts.get('prete'), 1)

    def test_trajet_vs_sur_site(self):
        now = datetime.now()
        self._intervention(
            depart_depot_le=now - timedelta(minutes=90),
            arrivee_site_le=now - timedelta(minutes=60),
            retour_depot_le=now,
        )
        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        temps = resp.data['temps_trajet_vs_site']
        self.assertEqual(temps['trajet_moyen_min'], 30)
        self.assertEqual(temps['duree_sur_site_moyenne_min'], 60)

    def test_filters_by_technicien(self):
        other_tech = User.objects.create_user(
            username='xfsm16_tech2', password='x', company=self.company)
        self._ticket(technicien_responsable=self.tech)
        self._ticket(technicien_responsable=other_tech)

        resp = self.api.get(URL, {'technicien': self.tech.id})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['total_tickets'], 1)

    def test_multi_tenant_scoping(self):
        other_co = Company.objects.create(slug='xfsm16-other', nom='Autre Co')
        other_client = Client.objects.create(company=other_co, nom='Autre client')
        Ticket.objects.create(
            company=other_co, reference='T-OTHER', client=other_client)

        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['total_tickets'], 0)

    def test_export_xlsx(self):
        self._ticket()
        resp = self.api.get(URL, {'export': 'xlsx'})
        body = b''.join(resp.streaming_content) if resp.streaming else resp.content
        self.assertTrue(body.startswith(b'PK'))

    def test_par_technicien_breakdown(self):
        today = date.today()
        t1 = self._ticket(date_resolution=today)
        self._intervention(ticket=t1)

        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        entry = next(
            p for p in resp.data['par_technicien']
            if p['technicien_id'] == self.tech.id)
        self.assertEqual(entry['total_tickets'], 1)
        self.assertEqual(entry['pct_ftf'], 100.0)


class TestParametresStrictsFuzzR12(FieldReportBase):
    """api-fuzz r12 (CI #956) — ``?to=`` vide accepté (schéma ``DATE_OU_VIDE``) ;
    ``technicien``/``equipe`` illisibles ou 0 → 400 nommant le paramètre."""

    def test_date_vide_et_identifiants_stricts(self):
        resp = self.api.get(URL + '?from=&to=')
        self.assertEqual(resp.status_code, 200, resp.content)
        for nom in ('technicien', 'equipe'):
            for valeur in ('abc', '0'):
                resp = self.api.get(URL, {nom: valeur})
                self.assertEqual(resp.status_code, 400, (nom, valeur, resp.content))
                self.assertIn(nom, resp.data)
