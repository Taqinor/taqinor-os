"""N84 — calendrier / agenda (multi-tenant, agrégation + replanification)."""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.installations.models import Installation
from authentication.models import Company

User = get_user_model()


class TestCalendar(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='cal-co', defaults={'nom': 'Cal Co'})[0]
        self.other = Company.objects.create(slug='cal-other', nom='Autre')
        self.user = User.objects.create_user(
            username='cal_user', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client A')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _chantier(self, **kw):
        return Installation.objects.create(
            company=self.company, reference=kw.pop('reference', 'CH-1'),
            client=self.client_obj, **kw)

    def test_pose_event_in_window_and_scoped(self):
        soon = date.today() + timedelta(days=5)
        self._chantier(reference='CH-POSE', date_pose_prevue=soon)
        # Chantier d'une autre société : ne doit pas apparaître.
        Installation.objects.create(
            company=self.other, reference='CH-X',
            client=Client.objects.create(company=self.other, nom='B'),
            date_pose_prevue=soon)
        resp = self.api.get('/api/django/reporting/calendar/')
        self.assertEqual(resp.status_code, 200)
        poses = [e for e in resp.data['events'] if e['type'] == 'pose']
        self.assertEqual(len(poses), 1)
        self.assertEqual(poses[0]['link_id'], self._only_pk('CH-POSE'))
        self.assertTrue(poses[0]['editable'])

    def test_pose_a_la_date_de_pose_pas_a_la_colonne(self):
        """L'agenda suit la règle commune (intervention de pose, sinon date
        saisie, jamais l'estampille). Échouerait sans la correction : la pose
        serait à la date de la colonne et l'estampillé apparaîtrait."""
        from apps.installations.models import Intervention
        colonne = date.today() + timedelta(days=20)
        pose = date.today() + timedelta(days=9)
        inst = self._chantier(reference='CH-IV', date_pose_prevue=colonne)
        Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='pose', date_prevue=pose)
        self._chantier(reference='CH-EST', date_pose_prevue=colonne,
                       custom_data={'date_pose_estampillee': str(colonne)})
        resp = self.api.get('/api/django/reporting/calendar/?types=pose')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            [(e['link_id'], e['date']) for e in resp.data['events']],
            [(inst.pk, pose.isoformat())])

    def _only_pk(self, ref):
        return Installation.objects.get(company=self.company,
                                        reference=ref).pk

    def test_type_filter_excludes_others(self):
        soon = date.today() + timedelta(days=3)
        self._chantier(reference='CH-MES', date_mise_en_service=soon)
        self._chantier(reference='CH-P', date_pose_prevue=soon)
        resp = self.api.get('/api/django/reporting/calendar/?types=pose')
        self.assertEqual(resp.status_code, 200)
        types = {e['type'] for e in resp.data['events']}
        self.assertEqual(types, {'pose'})

    def test_reschedule_pose_updates_date(self):
        soon = date.today() + timedelta(days=5)
        inst = self._chantier(reference='CH-R', date_pose_prevue=soon)
        new = (date.today() + timedelta(days=12)).isoformat()
        resp = self.api.post(
            '/api/django/reporting/calendar/reschedule/',
            {'type': 'pose', 'id': inst.pk, 'date': new}, format='json')
        self.assertEqual(resp.status_code, 200)
        inst.refresh_from_db()
        self.assertEqual(inst.date_pose_prevue.isoformat(), new)

    def _pose(self, inst, jours, **kw):
        from apps.installations.models import Intervention
        return Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            created_by=self.user, date_prevue=self._jour(jours), **kw)

    def _jour(self, jours):
        from core.dates import aujourd_hui_local
        return aujourd_hui_local() + timedelta(days=jours)

    def _glisser_pose(self, inst, jours):
        return self.api.post(
            '/api/django/reporting/calendar/reschedule/',
            {'type': 'pose', 'id': inst.pk, 'date': self._jour(jours).isoformat()},
            format='json')

    def _poses_affichees(self, inst):
        resp = self.api.get('/api/django/reporting/calendar/?types=pose')
        self.assertEqual(resp.status_code, 200)
        return [e['date'] for e in resp.data['events'] if e['obj_id'] == inst.pk]

    def test_glisser_la_pose_deplace_l_intervention_qui_fait_foi(self):
        """Le glisser de « pose » reporte l'intervention affichée. Échouerait
        sans la correction : seule la colonne du chantier était écrite, « ok »
        était répondu et la lecture suivante montrait encore J+3."""
        from apps.installations.models import InterventionActivity
        inst = self._chantier(reference='CH-GL', date_pose_prevue=self._jour(3))
        pose = self._pose(inst, 3, rdv_confirme=True)
        self.assertEqual(self._poses_affichees(inst), [self._jour(3).isoformat()])
        resp = self._glisser_pose(inst, 6)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data, {'ok': True, 'date': self._jour(6).isoformat()})
        pose.refresh_from_db()
        inst.refresh_from_db()
        self.assertEqual(pose.date_prevue, self._jour(6))
        self.assertEqual(inst.date_pose_prevue, self._jour(6))
        self.assertEqual(pose.rdv_reschedule_count, 1)
        self.assertFalse(pose.rdv_confirme)
        self.assertEqual(InterventionActivity.objects.filter(
            intervention=pose, body__startswith='RDV reporté').count(), 1)
        self.assertEqual(self._poses_affichees(inst), [self._jour(6).isoformat()])

    def test_glisser_la_pose_sans_intervention_n_en_cree_aucune(self):
        """Sans intervention de pose, la date saisie bouge par le service, avec
        sa trace au fil. Échouerait sans la correction : aucune trace."""
        from apps.installations.models import InstallationActivity
        inst = self._chantier(reference='CH-SI', date_pose_prevue=self._jour(3))
        resp = self._glisser_pose(inst, 6)
        self.assertEqual(resp.status_code, 200, resp.data)
        inst.refresh_from_db()
        self.assertEqual(inst.date_pose_prevue, self._jour(6))
        self.assertFalse(inst.interventions.exists())
        self.assertEqual(InstallationActivity.objects.filter(
            installation=inst, field='date_pose_prevue').count(), 1)
        self.assertEqual(self._poses_affichees(inst), [self._jour(6).isoformat()])

    def test_glisser_une_pose_sur_plusieurs_jours(self):
        """Seule la journée affichée bouge. Au-delà d'une autre journée de pose,
        l'agenda montrerait cette autre : refus nommé, rien d'écrit. Échouerait
        sans la correction : « ok » dans les deux cas, aucune pose déplacée."""
        inst = self._chantier(reference='CH-PJ', date_pose_prevue=self._jour(3))
        premiere, seconde = self._pose(inst, 3), self._pose(inst, 5)
        resp = self._glisser_pose(inst, 6)
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['code'], 'autre_journee_de_pose')
        self.assertEqual(self._poses_affichees(inst), [self._jour(3).isoformat()])
        self.assertEqual(self._glisser_pose(inst, 4).status_code, 200)
        premiere.refresh_from_db()
        seconde.refresh_from_db()
        self.assertEqual((premiere.date_prevue, seconde.date_prevue),
                         (self._jour(4), self._jour(5)))
        self.assertEqual(self._poses_affichees(inst), [self._jour(4).isoformat()])

    def test_glisser_la_pose_refusee_dit_la_raison_et_n_ecrit_rien(self):
        """Pose commencée, chantier annulé, date passée : le 409 du service
        avec sa raison. Échouerait sans la correction : 200 « ok » et la
        colonne écrite."""
        commencee = self._chantier(reference='CH-CO', date_pose_prevue=self._jour(3))
        pose = self._pose(commencee, 3, statut='en_route')
        annule = self._chantier(reference='CH-AN', date_pose_prevue=self._jour(3),
                                annule=True)
        ouvert = self._chantier(reference='CH-OU', date_pose_prevue=self._jour(3))
        for inst, jours, code in ((commencee, 6, 'pose_commencee'),
                                  (annule, 6, 'chantier_annule'),
                                  (ouvert, -1, 'date_passee')):
            resp = self._glisser_pose(inst, jours)
            self.assertEqual(resp.status_code, 409, resp.data)
            self.assertEqual(resp.data['code'], code)
            self.assertTrue(resp.data['detail'])
            inst.refresh_from_db()
            self.assertEqual(inst.date_pose_prevue, self._jour(3))
        pose.refresh_from_db()
        self.assertEqual((pose.date_prevue, pose.rdv_reschedule_count),
                         (self._jour(3), 0))

    def test_gel_de_statut_jamais_une_impasse_pour_le_directeur(self):
        """Le directeur peut tout (03/12/2026) — chantier clôturé, déjà posé,
        annulé : le Responsable lit le refus de l'équipe ; le Directeur lit le
        même refus MARQUÉ, puis écrit avec l'en-tête de passe-outre, la trace
        et le motif. Échouerait sans la correction : 409 pour le Directeur
        avec ou sans passe-outre."""
        from core import passe_outre
        from django.apps import apps as django_apps
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        directeur = User.objects.create_user(
            username='cal_dir', password='x', role_legacy='admin', company=self.company)
        jeton = f'Bearer {AccessToken.for_user(directeur)}'
        api_dir, api_outre = APIClient(), APIClient()
        api_dir.credentials(HTTP_AUTHORIZATION=jeton)
        api_outre.credentials(HTTP_AUTHORIZATION=jeton,
                              **{'HTTP_' + passe_outre.ENTETE.upper().replace('-', '_'): passe_outre.VALEUR})
        cas = (('CH-GA', {'annule': True}, 'chantier_annule'),
               ('CH-GC', {'statut': Installation.Statut.CLOTURE}, 'chantier_cloture'),
               ('CH-GP', {'statut': Installation.Statut.INSTALLE}, 'chantier_deja_pose'))
        for reference, etat, code in cas:
            inst = self._chantier(reference=reference, date_pose_prevue=self._jour(3), **etat)
            corps = {'type': 'pose', 'id': inst.pk, 'date': self._jour(6).isoformat(),
                     'motif_passe_outre': 'Date corrigée après coup'}
            url = '/api/django/reporting/calendar/reschedule/'
            # Responsable : refus lisible, rien de marqué, rien d'écrit.
            resp = self.api.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 409, resp.data)
            self.assertEqual(resp.data['code'], code)
            self.assertTrue(resp.data['detail'])
            self.assertNotIn(passe_outre.CLE, resp.data)
            # Directeur sans l'en-tête : même refus, marqué pour lui.
            resp = api_dir.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 409, resp.data)
            self.assertEqual(resp.data[passe_outre.CLE], passe_outre.VALEUR)
            inst.refresh_from_db()
            self.assertEqual(inst.date_pose_prevue, self._jour(3))
            # Directeur avec l'en-tête : la date s'écrit, avec sa trace.
            resp = api_outre.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
            inst.refresh_from_db()
            self.assertEqual(inst.date_pose_prevue, self._jour(6))
            trace = AuditLog.objects.filter(
                detail__startswith=passe_outre.PREFIXE_JOURNAL, object_id=str(inst.pk)).last()
            self.assertIsNotNone(trace)
            self.assertIn('Date corrigée après coup', trace.detail)

    def test_glisser_la_pose_sur_une_absence_refuse_et_annule_tout(self):
        """Le 409 de la garde d'absence sort tel quel, et la date du chantier
        écrite juste avant est annulée avec lui. Échouerait sans la
        correction : 200, la garde n'était pas appelée."""
        from apps.installations.models import Equipe, IndisponibiliteRessource
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Nord')
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=equipe,
            date_debut=self._jour(6), date_fin=self._jour(6))
        inst = self._chantier(reference='CH-AB', date_pose_prevue=self._jour(3))
        pose = self._pose(inst, 3, equipe_ref=equipe)
        resp = self._glisser_pose(inst, 6)
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('Équipe Nord', str(resp.data['date_prevue']))
        inst.refresh_from_db()
        pose.refresh_from_db()
        self.assertEqual((inst.date_pose_prevue, pose.date_prevue),
                         (self._jour(3), self._jour(3)))

    def test_le_directeur_passe_outre_une_absence_avec_sa_trace(self):
        """ACHT1931 — même absence, geste du Directeur : le refus lui est
        MARQUÉ ; avec l'en-tête, la pose et la date du chantier bougent
        ensemble et le journal garde qui, quoi et pourquoi."""
        from core import passe_outre
        from django.apps import apps as django_apps
        from apps.installations.models import Equipe, IndisponibiliteRessource
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Nord')
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=equipe,
            date_debut=self._jour(6), date_fin=self._jour(6))
        inst = self._chantier(reference='CH-AD', date_pose_prevue=self._jour(3))
        pose = self._pose(inst, 3, equipe_ref=equipe)
        directeur = User.objects.create_user(
            username='cal_dir_abs', password='x', role_legacy='admin', company=self.company)
        entete = {'HTTP_' + passe_outre.ENTETE.upper().replace('-', '_'): passe_outre.VALEUR}
        corps = {'type': 'pose', 'id': inst.pk, 'date': self._jour(6).isoformat(),
                 'motif_passe_outre': 'Renfort trouvé'}

        def glisser(**entetes):
            api = APIClient()
            api.credentials(
                HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(directeur)}', **entetes)
            resp = api.post('/api/django/reporting/calendar/reschedule/', corps, format='json')
            inst.refresh_from_db()
            pose.refresh_from_db()
            return resp
        traces = AuditLog.objects.filter(detail__startswith=passe_outre.PREFIXE_JOURNAL)
        resp = glisser()
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data[passe_outre.CLE], passe_outre.VALEUR)
        self.assertEqual((inst.date_pose_prevue, pose.date_prevue),
                         (self._jour(3), self._jour(3)))
        self.assertFalse(traces.exists())
        resp = glisser(**entete)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual((inst.date_pose_prevue, pose.date_prevue),
                         (self._jour(6), self._jour(6)))
        trace = traces.get()
        self.assertEqual(trace.user_id, directeur.pk)
        for attendu in ('malgré une absence déclarée', 'Équipe Nord', 'Renfort trouvé'):
            self.assertIn(attendu, trace.detail)

    def test_reschedule_rejects_computed_type(self):
        resp = self.api.post(
            '/api/django/reporting/calendar/reschedule/',
            {'type': 'visite_maintenance', 'id': 1,
             'date': date.today().isoformat()}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_maintenance_visits_visible_when_filtering_by_assignee(self):
        """Un filtre ?assignee= ne doit pas masquer les visites de maintenance
        (calculées, sans responsable)."""
        from apps.sav.models import ContratMaintenance
        soon = date.today() + timedelta(days=10)
        # Visite due dans la fenêtre : date_debut tel que +1 mois ≈ soon.
        ContratMaintenance.objects.create(
            company=self.company, client=self.client_obj,
            periodicite='mensuel',
            date_debut=date.today() - timedelta(days=20),
            derniere_visite=soon - timedelta(days=30), actif=True)
        resp = self.api.get(
            f'/api/django/reporting/calendar/?assignee={self.user.pk}')
        self.assertEqual(resp.status_code, 200)
        visites = [e for e in resp.data['events']
                   if e['type'] == 'visite_maintenance']
        self.assertGreaterEqual(len(visites), 1)
        self.assertIsNone(visites[0]['assignee_id'])

    def test_visites_de_maintenance_reservees_a_qui_lit_le_sav(self):
        """L5 A3 — un rôle sans lecture du SAV ne lit ni visite ni nom de client
        dans l'agenda (la liste des contrats lui répond 403) ; avec
        ``sav_voir`` : inchangé."""
        from apps.roles.models import Role
        from apps.sav.models import ContratMaintenance
        ContratMaintenance.objects.create(
            company=self.company, client=self.client_obj, periodicite='mensuel',
            date_debut=date.today() - timedelta(days=20),
            derniere_visite=date.today() - timedelta(days=20), actif=True)
        for nom, permissions, contrats, nombre in (
                ('sans-sav', ['installation_voir'], 403, 0),
                ('avec-sav', ['installation_voir', 'sav_voir'], 200, 1)):
            role = Role.objects.create(
                company=self.company, nom=nom, permissions=permissions)
            api = self._api_de(User.objects.create_user(
                username=f'a3-{nom}', password='x', company=self.company, role=role))
            with self.subTest(role=nom):
                self.assertEqual(
                    api.get('/api/django/sav/contrats-maintenance/').status_code, contrats)
                resp = api.get('/api/django/reporting/calendar/')
                self.assertEqual(resp.status_code, 200)
                self.assertEqual(len([e for e in resp.data['events']
                                      if e['type'] == 'visite_maintenance']), nombre)

    def test_reschedule_intervention_comme_un_report(self):
        """ACHT135 (C-ACHT-VER4-030) — glisser une intervention confirmée dans
        l'Agenda la déconfirme, compte un report et le trace (comme le PATCH) ;
        rejouer la même date n'est pas un second report."""
        from apps.installations.models import Intervention, InterventionActivity
        iv = Intervention.objects.create(
            company=self.company, installation=self._chantier(reference='CH-IV'),
            type_intervention='pose', created_by=self.user,
            date_prevue=date.today() + timedelta(days=3), rdv_confirme=True)
        new = (date.today() + timedelta(days=5)).isoformat()
        corps = {'type': 'intervention', 'id': iv.pk, 'date': new}
        for _ in range(2):
            resp = self.api.post(
                '/api/django/reporting/calendar/reschedule/', corps, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
            self.assertEqual(resp.data, {'ok': True, 'date': new})
        iv.refresh_from_db()
        self.assertEqual(iv.date_prevue.isoformat(), new)
        self.assertFalse(iv.rdv_confirme)
        self.assertEqual(iv.rdv_reschedule_count, 1)
        self.assertEqual(InterventionActivity.objects.filter(
            intervention=iv, body__startswith='RDV reporté').count(), 1)

    def _portee(self):
        """ACHT136/137 — t1, t2 Techniciens (portée équipe), un admin ; i1 (t1),
        i2 (t2) sur un chantier C2 hors portée de t1, pose dans la fenêtre."""
        from apps.installations.models import Intervention
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            CANONICAL_SYSTEM_ROLES, TECHNICIEN_PERMISSIONS)
        role_tech = Role.objects.create(
            company=self.company, nom='Technicien',
            permissions=list(TECHNICIEN_PERMISSIONS))
        role_admin = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Administrateur']))
        p = {nom: User.objects.create_user(
            username=f'{nom}-cal', password='x', company=self.company, role=role)
            for nom, role in (('t1', role_tech), ('t2', role_tech), ('admin', role_admin))}
        jour = date.today() + timedelta(days=2)
        p['c2'] = Installation.objects.create(
            company=self.company, reference='CH-C2', client=self.client_obj,
            technicien_responsable=p['t2'], created_by=p['admin'], date_pose_prevue=jour)
        for n, tech in (('i1', p['t1']), ('i2', p['t2'])):
            p[n] = Intervention.objects.create(
                company=self.company, installation=p['c2'],
                type_intervention='pose', technicien=tech, date_prevue=jour)
        return p

    def _api_de(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_technicien_borne_a_sa_portee(self):
        """ACHT136 (C-ACHT-VER4-031) — l'agenda d'un Technicien a la portée de
        ses listes : i1, et la pose de C2 dont il est le technicien, jamais i2 ;
        l'admin voit tout."""
        p = self._portee()

        def vus(user):
            r = self._api_de(user).get('/api/django/reporting/calendar/')
            self.assertEqual(r.status_code, 200, r.data)
            return {e['id'] for e in r.data['events'] if e['type'] in ('pose', 'intervention')}
        self.assertEqual(vus(p['t1']), {f"intervention-{p['i1'].pk}", f"pose-{p['c2'].pk}"})
        self.assertEqual(vus(p['admin']), {
            f"intervention-{p['i1'].pk}", f"intervention-{p['i2'].pk}", f"pose-{p['c2'].pk}"})
        autre = User.objects.create_user(
            username='autre-cal', password='x', role_legacy='responsable', company=self.other)
        self.assertEqual(vus(autre), set())

    def test_reschedule_hors_portee_404(self):
        """ACHT137 (C-ACHT-VER4-032) — hors portée : 404, dates inchangées ;
        admin : 200 ; autre société : 404. ACHT1529 (24/12/2026, « planifier
        est un geste du bureau », plus récente qu'ASEC11) : le Technicien t1 ne
        redate plus rien par l'agenda, même sa i1 (403 en clair)."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
        p = self._portee()
        jour = p['i2'].date_prevue
        url = '/api/django/reporting/calendar/reschedule/'
        cible = (date.today() + timedelta(days=9)).isoformat()

        def bouger(user, type_key, obj):
            return self._api_de(user).post(
                url, {'type': type_key, 'id': obj.pk, 'date': cible}, format='json')
        jour_i1 = p['i1'].date_prevue
        for type_key, obj in (('intervention', p['i1']), ('intervention', p['i2']),
                              ('pose', p['c2']), ('mise_en_service', p['c2'])):
            refus = bouger(p['t1'], type_key, obj)
            self.assertEqual(refus.status_code, 403, refus.data)
            self.assertIn('réservé au bureau', refus.data['detail'])
        commercial = User.objects.create_user(
            username='com-cal', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Commercial',
                                     permissions=list(COMMERCIAL_PERMISSIONS)))
        self.assertIn(bouger(commercial, 'intervention', p['i2']).status_code, (403, 404))
        autre = User.objects.create_user(
            username='autre-cal2', password='x', role_legacy='responsable', company=self.other)
        self.assertEqual(bouger(autre, 'intervention', p['i2']).status_code, 404)
        for obj, champ in ((p['i2'], 'date_prevue'), (p['c2'], 'date_pose_prevue')):
            obj.refresh_from_db()
            self.assertEqual(getattr(obj, champ), jour)
        p['i1'].refresh_from_db()
        self.assertEqual(p['i1'].date_prevue, jour_i1)
        self.assertEqual(bouger(p['admin'], 'intervention', p['i1']).status_code, 200)
        p['i1'].refresh_from_db()
        self.assertEqual(p['i1'].date_prevue.isoformat(), cible)
        self.assertEqual(bouger(p['admin'], 'pose', p['c2']).status_code, 200)
        self.assertEqual(bouger(p['admin'], 'intervention', p['i2']).status_code, 200)

    def _drapeaux(self, user):
        r = self._api_de(user).get('/api/django/reporting/calendar/')
        self.assertEqual(r.status_code, 200, r.data)
        return {(e['type'], e['obj_id']): e['editable'] for e in r.data['events']}

    def _drapeau_dit_la_route(self, user):
        """``editable`` faux ⇔ la route de report répond 403 ou 404, pour chaque
        évènement que ``user`` lit ; rend les drapeaux lus AVANT les reports."""
        lus = self._drapeaux(user)
        for (type_key, pk), editable in lus.items():
            statut = self._api_de(user).post(
                '/api/django/reporting/calendar/reschedule/',
                {'type': type_key, 'id': pk, 'date': self._jour(20).isoformat()},
                format='json').status_code
            self.assertEqual(editable, statut not in (403, 404),
                             f'{user.username} {type_key} {pk} : {statut}')
        return lus

    def test_deplacable_ssi_la_route_de_report_l_accepte(self):
        """Un évènement lu n'est offert au glisser que si la route l'accepte :
        lecteur seul et Technicien sur l'intervention de son chantier : non ;
        Technicien responsable : la sienne oui, celle qu'il lit par son équipe
        seulement, non ; Administrateur : tout."""
        from django.core.management import call_command
        from apps.installations.models import Equipe, Intervention
        from apps.roles.models import Role
        p, jour = self._portee(), self._jour(4)
        call_command('init_roles', verbosity=0)
        roles = {r.nom: r for r in Role.objects.filter(company=self.company)}
        resp = User.objects.create_user(
            username='tr-cal', password='x', company=self.company,
            role=roles['Technicien responsable'])
        viewer = User.objects.create_user(
            username='vw-cal', password='x', company=self.company, role=roles['Viewer'])
        sien = self._chantier(reference='CH-TR', technicien_responsable=resp,
                              date_pose_prevue=jour, date_mise_en_service=jour)
        equipe = Equipe.objects.create(company=self.company, nom='Équipe cal', chef=p['t2'])
        equipe.membres.add(resp, viewer)
        lu = self._chantier(reference='CH-EQ', technicien_responsable=p['t2'],
                            created_by=p['admin'],
                            date_pose_prevue=jour, date_mise_en_service=jour)
        iv = Intervention.objects.create(
            company=self.company, installation=lu, type_intervention='controle',
            technicien=p['t2'], equipe_ref=equipe, date_prevue=jour)

        admin = self._drapeaux(p['admin'])
        self.assertTrue(admin and all(admin.values()), admin)
        for user in (viewer, p['t1']):
            lus = self._drapeau_dit_la_route(user)
            self.assertTrue(lus)
            self.assertFalse(any(lus.values()), lus)
        lus = self._drapeau_dit_la_route(resp)
        for type_key in ('pose', 'mise_en_service'):
            self.assertIs(lus[type_key, sien.pk], True)
            self.assertIs(lus[type_key, lu.pk], False)
        self.assertIs(lus['intervention', iv.pk], False)
        self._drapeau_dit_la_route(p['admin'])

    def test_deplacable_activite_ssi_la_route_l_accepte(self):
        p = self._activites()
        for k in ('T', 'C', 'D'):
            lus = self._drapeau_dit_la_route(p[k])
            self.assertIn('activite', {t for t, _ in lus})

    def test_deplacable_requetes_independantes_du_nombre_d_evenements(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        p = self._portee()

        def requetes():
            with CaptureQueriesContext(connection) as lues:
                self._drapeaux(p['admin'])
            return len(lues)
        self._chantier(reference='CH-M0', date_mise_en_service=self._jour(3))
        requetes()
        avant = requetes()
        for n in range(1, 4):
            self._chantier(reference=f'CH-M{n}', date_mise_en_service=self._jour(3),
                           date_pose_prevue=self._jour(3))
        self.assertEqual(requetes(), avant)

    def _activites(self):
        """ACHT138/139 — Directeur D et son à-faire personnel P, Commercial C
        (portée soi) et l'activité A de son lead, Technicien T et A_T."""
        from django.contrib.contenttypes.models import ContentType

        from apps.crm.models import Lead
        from apps.records.models import Activity
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            CANONICAL_SYSTEM_ROLES, COMMERCIAL_PERMISSIONS, TECHNICIEN_PERMISSIONS)
        roles = {nom: Role.objects.create(company=self.company, nom=nom, permissions=list(perms))
                 for nom, perms in (('Directeur', dict(CANONICAL_SYSTEM_ROLES)['Directeur']),
                                    ('Commercial', COMMERCIAL_PERMISSIONS),
                                    ('Technicien', TECHNICIEN_PERMISSIONS))}
        p = {k: User.objects.create_user(username=f'{k}-act', password='x',
                                         company=self.company, role=roles[nom])
             for k, nom in (('D', 'Directeur'), ('C', 'Commercial'), ('T', 'Technicien'))}
        lead = Lead.objects.create(company=self.company, nom='L-act', owner=p['C'])
        ct, jour = ContentType.objects.get_for_model(Lead), date.today() + timedelta(days=3)
        p['P'] = Activity.objects.create(company=self.company, summary='perso D', personnelle=True,
                                         created_by=p['D'], assigned_to=p['D'], due_date=jour)
        for k, qui in (('A', p['C']), ('A_T', p['T'])):
            p[k] = Activity.objects.create(company=self.company, content_type=ct,
                                           object_id=lead.pk, summary=k, created_by=p['C'],
                                           assigned_to=qui, due_date=jour)
        return p

    def test_activites_bornees_a_la_vue_des_activites(self):
        """ACHT138 (C-ACHT-OPT1-136) — T : {A_T} ; C : A, jamais P ; D : tout ;
        autre société : rien."""
        p = self._activites()

        def vus(user):
            r = self._api_de(user).get('/api/django/reporting/calendar/?types=activite')
            self.assertEqual(r.status_code, 200, r.data)
            return {e['obj_id'] for e in r.data['events']}
        self.assertEqual(vus(p['T']), {p['A_T'].pk})
        self.assertIn(p['A'].pk, vus(p['C']))
        self.assertNotIn(p['P'].pk, vus(p['C']))
        self.assertEqual(vus(p['D']), {p['P'].pk, p['A'].pk, p['A_T'].pk})
        autre = User.objects.create_user(
            username='autre-act', password='x', role_legacy='responsable', company=self.other)
        self.assertEqual(vus(autre), set())

    def test_reschedule_activite_hors_vue_404(self):
        """ACHT139 (C-ACHT-OPT1-137) — T sur A et P : 404, échéances
        inchangées ; T sur A_T : 200 ; C sur P : 404 ; D sur A : 200 ; autre
        société : 404."""
        p = self._activites()
        jour, cible = p['A'].due_date, (date.today() + timedelta(days=10)).isoformat()

        def bouger(user, act):
            return self._api_de(user).post('/api/django/reporting/calendar/reschedule/',
                                           {'type': 'activite', 'id': act.pk, 'date': cible},
                                           format='json').status_code
        self.assertEqual(bouger(p['T'], p['A']), 404)
        self.assertEqual(bouger(p['T'], p['P']), 404)
        self.assertEqual(bouger(p['C'], p['P']), 404)
        autre = User.objects.create_user(
            username='autre-act2', password='x', role_legacy='responsable', company=self.other)
        self.assertEqual(bouger(autre, p['A']), 404)
        for k in ('A', 'P'):
            p[k].refresh_from_db()
            self.assertEqual(p[k].due_date, jour)
        self.assertEqual(bouger(p['T'], p['A_T']), 200)
        p['A_T'].refresh_from_db()
        self.assertEqual(p['A_T'].due_date.isoformat(), cible)
        self.assertEqual(bouger(p['D'], p['A']), 200)


class TestCalendarVisitesTerrain(TestCase):
    """AVIS18 — visites terrain au calendrier via ``visites_pour_calendrier``.

    La fonction est livrée par L0 (``lane/avis-l0``) : simulée ici avec
    ``create=True`` ; le test reste valide une fois L0 fusionnée.
    """

    setUp = TestCalendar.setUp

    def test_visite_incluse_etiquetee_et_liee(self):
        from unittest import mock
        ligne = {
            'type': 'visite', 'id': 7, 'titre': 'Alaoui',
            'debut': '2026-12-10T09:00:00+01:00',
            'fin': '2026-12-10T10:00:00+01:00', 'journee_entiere': False,
            'technicien': {'id': self.user.pk, 'nom': 'Tech'},
            'statut': 'brouillon', 'statut_libelle': 'Brouillon',
            'url': '/visites/7'}
        url = '/api/django/reporting/calendar/?from=2026-12-01&to=2026-12-31'
        with mock.patch('apps.visites.selectors.visites_pour_calendrier',
                        create=True, return_value=[ligne]) as m:
            resp = self.api.get(url)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(m.call_args[0][0], self.company)
        ev = [e for e in resp.data['events'] if e['type'] == 'visite']
        self.assertEqual(len(ev), 1)
        self.assertEqual(ev[0]['type_label'], 'Visite')
        self.assertEqual(ev[0]['title'], 'Visite — Alaoui')
        self.assertEqual(ev[0]['date'], '2026-12-10')
        self.assertEqual(ev[0]['url'], '/visites/7')
        self.assertFalse(ev[0]['editable'])
        with mock.patch('apps.visites.selectors.visites_pour_calendrier',
                        create=True, return_value=[ligne]):
            r2 = self.api.get(url + '&types=pose')
        self.assertFalse([e for e in r2.data['events'] if e['type'] == 'visite'])
