"""N85 — vue carte : agrégation géographique (multi-tenant, lecture seule)."""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations.models import Installation, Intervention
from authentication.models import Company

User = get_user_model()

URL = '/api/django/reporting/geo/'


class TestGeoPoints(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='geo-co', defaults={'nom': 'Geo Co'})[0]
        self.other = Company.objects.create(slug='geo-other', nom='Autre')
        self.user = User.objects.create_user(
            username='geo_user', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client A')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    # ── Helpers ───────────────────────────────────────────────────────────
    def _lead(self, company=None, **kw):
        return Lead.objects.create(
            company=company or self.company,
            nom=kw.pop('nom', 'Prospect'),
            gps_lat=kw.pop('gps_lat', Decimal('33.589886')),
            gps_lng=kw.pop('gps_lng', Decimal('-7.603869')),
            **kw)

    def _chantier(self, company=None, **kw):
        client = kw.pop('client', None) or self.client_obj
        return Installation.objects.create(
            company=company or self.company,
            reference=kw.pop('reference', 'CH-1'),
            client=client,
            gps_lat=kw.pop('gps_lat', Decimal('34.020882')),
            gps_lng=kw.pop('gps_lng', Decimal('-6.841650')),
            **kw)

    def _points_by_type(self, data, type_key):
        return [p for p in data['points'] if p['type'] == type_key]

    # ── Tests ─────────────────────────────────────────────────────────────
    def test_lead_point_returned_with_detail_path(self):
        lead = self._lead(nom='Alaoui')
        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        leads = self._points_by_type(resp.data, 'lead')
        self.assertEqual(len(leads), 1)
        p = leads[0]
        self.assertEqual(p['id'], f'lead-{lead.id}')
        self.assertEqual(p['detail_path'], f'/crm/leads?lead={lead.id}')
        self.assertEqual(p['lat'], 33.589886)
        self.assertEqual(p['lng'], -7.603869)
        self.assertEqual(p['statut'], lead.stage)
        self.assertEqual(p['statut_label'], lead.get_stage_display())

    def test_point_pose_prevue_dit_la_date_de_pose(self):
        """Échouerait sans la correction : le point portait la colonne
        ``date_pose_prevue`` et l'estampillé en avait un."""
        colonne = date.today() + timedelta(days=20)
        pose = date.today() + timedelta(days=9)
        inst = self._chantier(reference='CH-IV', date_pose_prevue=colonne)
        Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='pose', date_prevue=pose)
        self._chantier(reference='CH-EST', date_pose_prevue=colonne,
                       custom_data={'date_pose_estampillee': str(colonne)})
        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            [(p['id'], p['date']) for p in resp.data['points']
             if p['id'].startswith('visite-pose-')],
            [(f'visite-pose-{inst.id}', pose.isoformat())])

    def test_company_scoping_excludes_other_company(self):
        self._lead(nom='Mine')
        other_client = Client.objects.create(company=self.other, nom='B')
        Lead.objects.create(
            company=self.other, nom='Theirs',
            gps_lat=Decimal('31.0'), gps_lng=Decimal('-8.0'))
        self._chantier(reference='CH-MINE')
        Installation.objects.create(
            company=self.other, reference='CH-THEIRS',
            client=other_client,
            gps_lat=Decimal('35.0'), gps_lng=Decimal('-5.0'))
        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        labels = {p['label'] for p in resp.data['points']}
        self.assertIn('Mine', labels)
        self.assertNotIn('Theirs', labels)
        self.assertIn('CH-MINE', labels)
        self.assertNotIn('CH-THEIRS', labels)

    def test_records_without_gps_are_skipped(self):
        Lead.objects.create(company=self.company, nom='NoGPS')
        resp = self.api.get(URL)
        self.assertEqual(self._points_by_type(resp.data, 'lead'), [])

    def test_installed_vs_chantier_classification(self):
        # Statut canonique amont → chantier ; canonique « installé » → installe.
        self._chantier(reference='CH-INPROG',
                       statut=Installation.Statut.PLANIFIE)
        self._chantier(reference='CH-DONE',
                       statut=Installation.Statut.RECEPTIONNE)
        resp = self.api.get(URL)
        chantiers = {p['label'] for p in self._points_by_type(
            resp.data, 'chantier')}
        installes = {p['label'] for p in self._points_by_type(
            resp.data, 'installe')}
        self.assertIn('CH-INPROG', chantiers)
        self.assertIn('CH-DONE', installes)
        self.assertNotIn('CH-DONE', chantiers)

    def test_legacy_statut_is_canonicalised_for_classification(self):
        # Statut HÉRITÉ « pose » → rabattu sur INSTALLE (canonique) → installe.
        self._chantier(reference='CH-LEGACY',
                       statut=Installation.Statut.POSE)
        resp = self.api.get(URL)
        installes = {p['label'] for p in self._points_by_type(
            resp.data, 'installe')}
        self.assertIn('CH-LEGACY', installes)

    def test_type_filter_restricts_output(self):
        self._lead(nom='OnlyLead')
        self._chantier(reference='CH-HIDDEN')
        resp = self.api.get(URL + '?types=lead')
        types = {p['type'] for p in resp.data['points']}
        self.assertEqual(types, {'lead'})

    def test_statut_filter_restricts_leads_by_stage(self):
        from apps.crm.stages import STAGES
        first, second = STAGES[0], STAGES[1]
        self._lead(nom='LeadFirst', stage=first)
        self._lead(nom='LeadSecond', stage=second,
                   gps_lat=Decimal('32.0'), gps_lng=Decimal('-6.0'))
        resp = self.api.get(URL + f'?types=lead&statuts={first}')
        labels = {p['label'] for p in self._points_by_type(resp.data, 'lead')}
        self.assertIn('LeadFirst', labels)
        self.assertNotIn('LeadSecond', labels)

    def test_visite_points_from_lead_chantier_and_intervention(self):
        soon = date.today() + timedelta(days=5)
        self._lead(nom='ToVisit', visite_prevue_le=soon,
                   visite_effectuee=False)
        ch = self._chantier(reference='CH-POSE', date_pose_prevue=soon)
        Intervention.objects.create(
            company=self.company, installation=ch,
            type_intervention=Intervention.Type.CONTROLE, date_prevue=soon)
        resp = self.api.get(URL + '?types=visite')
        visites = self._points_by_type(resp.data, 'visite')
        labels = {p['label'] for p in visites}
        self.assertTrue(any('Visite' in lbl for lbl in labels))
        self.assertTrue(any(lbl.startswith('Pose') for lbl in labels))
        # Toutes les visites portent une date et un detail_path.
        for p in visites:
            self.assertIn('date', p)
            self.assertTrue(p['detail_path'])

    def test_counts_total_matches_points(self):
        self._lead(nom='L1')
        self._chantier(reference='CH-C')
        resp = self.api.get(URL)
        self.assertEqual(resp.data['counts']['total'],
                         len(resp.data['points']))

    def test_requires_authentication(self):
        anon = APIClient()
        resp = anon.get(URL)
        self.assertIn(resp.status_code, (401, 403))

    def test_points_lead_bornes_au_droit_a_la_portee_et_aux_pii(self):
        """APFS25 (C-APFS-026) — Admin RH : aucun point ; Technicien : chantier,
        aucun lead ; C2 « soi » : pas le lead de C1 ; rôle sans client_pii_voir :
        aucun point lead ; C1 et Directeur : le lead de C1."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            CANONICAL_SYSTEM_ROLES, COMMERCIAL_PERMISSIONS)
        roles = dict(CANONICAL_SYSTEM_ROLES)
        sans_pii = [c for c in COMMERCIAL_PERMISSIONS if c != 'client_pii_voir']
        comptes = {}
        for nom, perms in (('C1', COMMERCIAL_PERMISSIONS),
                           ('C2', COMMERCIAL_PERMISSIONS),
                           ('Technicien', roles['Technicien']),
                           ('Admin RH', roles['Admin RH']),
                           ('Sans PII', sans_pii),
                           ('Directeur', roles['Directeur'])):
            comptes[nom] = User.objects.create_user(
                username=f'apfs25-{nom}', password='x', company=self.company,
                role=Role.objects.create(company=self.company, nom=f'APFS25 {nom}',
                                         permissions=list(perms)))
        lead = self._lead(nom='Alaoui026', owner=comptes['C1'])
        self._chantier(reference='CH-APFS25',
                       technicien_responsable=comptes['Technicien'])

        def types(nom):
            api = APIClient()
            api.force_authenticate(comptes[nom])
            resp = api.get(URL)
            self.assertEqual(resp.status_code, 200, (nom, resp.data))
            return {p['type'] for p in resp.data['points']}, {
                p['id'] for p in resp.data['points']}

        self.assertEqual(types('Admin RH'), (set(), set()))
        tech_types, _ids = types('Technicien')
        self.assertIn('chantier', tech_types)
        self.assertNotIn('lead', tech_types)
        for nom in ('C2', 'Sans PII'):
            self.assertNotIn(f'lead-{lead.id}', types(nom)[1], nom)
        self.assertNotIn('lead', types('Sans PII')[0])
        for nom in ('C1', 'Directeur'):
            self.assertIn(f'lead-{lead.id}', types(nom)[1], nom)


class TestGeoVisitesTerrain(TestCase):
    """AVIS19 — couche « visites » : VisiteTerrain planifiées, GPS du lead."""

    setUp = TestGeoPoints.setUp
    _lead = TestGeoPoints._lead
    _points_by_type = TestGeoPoints._points_by_type

    def test_visite_terrain_point_statut_lien_et_pas_de_doublon(self):
        from apps.visites.models import VisiteTerrain
        jour = date.today() + timedelta(days=2)
        lead = self._lead(nom='Planifié', visite_prevue_le=jour,
                          visite_effectuee=False)
        vt = VisiteTerrain.objects.create(
            company=self.company, lead=lead, commercial=self.user,
            statut='brouillon', date_prevue=jour)
        # Visite terminée : pas de point (déjà faite).
        VisiteTerrain.objects.create(
            company=self.company, lead=self._lead(nom='Fait'),
            commercial=self.user, statut='terminee', date_prevue=jour)
        resp = self.api.get(URL + '?types=visite,visite_terrain')
        pts = [p for p in resp.data['points'] if p['type'].startswith('visite')]
        terrain = [p for p in pts if p['id'] == f'visite-terrain-{vt.id}']
        self.assertEqual(len(terrain), 1)
        self.assertEqual(terrain[0]['detail_path'], f'/visites/{vt.id}')
        self.assertEqual(terrain[0]['statut_label'], 'Brouillon')
        self.assertEqual(terrain[0]['date'], jour.isoformat())
        # Le point dérivé du lead n'est pas dupliqué.
        self.assertFalse([p for p in pts if p['id'] == f'visite-lead-{lead.id}'])
        self.assertEqual(
            len([p for p in pts if p['id'].startswith('visite-terrain-')]), 1)

    def test_visite_validee_reste_jusqu_a_perdu_et_signee_a_part(self):
        """Finale L5 (fondateur 05/12/2026) — une visite validée garde son
        point (calque `visite_validee`) tant que le lead n'est pas perdu ;
        lead signé : calque `visite_signee` ; lead perdu : plus de point."""
        from apps.crm import stages as stage_mod
        from apps.visites.models import VisiteTerrain
        jour = date.today() - timedelta(days=3)
        visites = {}
        for nom in ('Validé', 'Signé', 'Perdu'):
            visites[nom] = VisiteTerrain.objects.create(
                company=self.company, lead=self._lead(nom=nom),
                commercial=self.user, statut='validee', date_prevue=jour)
        signe, perdu = visites['Signé'].lead, visites['Perdu'].lead
        type(signe).objects.filter(pk=signe.pk).update(stage=stage_mod.SIGNED)
        type(perdu).objects.filter(pk=perdu.pk).update(perdu=True)
        resp = self.api.get(URL)
        par_id = {p['id']: p for p in resp.data['points']}
        valide = par_id[f"visite-terrain-{visites['Validé'].id}"]
        self.assertEqual(valide['type'], 'visite_validee')
        self.assertEqual(valide['detail_path'],
                         f"/visites/{visites['Validé'].id}")
        self.assertEqual(
            par_id[f"visite-terrain-{visites['Signé'].id}"]['type'],
            'visite_signee')
        self.assertNotIn(f"visite-terrain-{visites['Perdu'].id}", par_id)
        self.assertEqual(resp.data['counts']['visite_validee'], 1)
        self.assertEqual(resp.data['counts']['visite_signee'], 1)
