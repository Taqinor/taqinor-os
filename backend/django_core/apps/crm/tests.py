"""Tests for the CRM Lead/Opportunity model and API."""
import datetime

from django.conf import settings
from django.db import connection
from django.utils import timezone
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.tasks import reancrer_relances_demo
from apps.crm.models import Client, Lead, LeadActivity
from apps.crm.selectors import libelle_champ_lead
from apps.crm.serializers import LeadSerializer
from apps.crm import stages

User = get_user_model()


def make_company(slug='lead-co', nom='Lead Co'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


class TestLeadModel(TestCase):
    def setUp(self):
        self.company = make_company()

    def test_default_stage_is_nouveau(self):
        lead = Lead.objects.create(company=self.company, nom='Alaoui')
        # Canonical default = NEW, French label = Nouveau.
        self.assertEqual(lead.stage, stages.NEW)
        self.assertEqual(lead.stage, 'NEW')
        self.assertEqual(lead.get_stage_display(), 'Nouveau')

    def test_default_source_is_native(self):
        lead = Lead.objects.create(company=self.company, nom='Bennani')
        self.assertEqual(lead.source, Lead.Source.OS_NATIVE)

    def test_stage_choices_match_canonical_stages(self):
        choice_keys = [c[0] for c in Lead._meta.get_field('stage').choices]
        self.assertEqual(choice_keys, stages.STAGES)
        # And exactly the canonical 6.
        self.assertEqual(len(choice_keys), 6)

    def test_external_ref_uniqueness(self):
        Lead.objects.create(
            company=self.company, nom='X',
            source=Lead.Source.ODOO_IMPORT_TEST,
            external_system='odoo', external_id='42',
        )
        # Same (company, system, external_id) must not duplicate.
        from django.db import IntegrityError, transaction
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Lead.objects.create(
                    company=self.company, nom='X dup',
                    source=Lead.Source.ODOO_IMPORT_TEST,
                    external_system='odoo', external_id='42',
                )


class TestLeadAPI(TestCase):
    def setUp(self):
        self.company = make_company()
        self.other = make_company(slug='other-co', nom='Other Co')
        self.user = User.objects.create_user(
            username='lead_api_user', password='x', role_legacy='responsable',
            company=self.company,
        )
        self.api = APIClient()
        token = str(AccessToken.for_user(self.user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_list_scoped_to_company(self):
        Lead.objects.create(company=self.company, nom='Mine')
        Lead.objects.create(company=self.other, nom='Theirs')
        resp = self.api.get('/api/django/crm/leads/')
        self.assertEqual(resp.status_code, 200)
        data = resp.data['results'] if 'results' in resp.data else resp.data
        names = [row['nom'] for row in data]
        self.assertIn('Mine', names)
        self.assertNotIn('Theirs', names)

    def test_create_forces_company_and_defaults(self):
        resp = self.api.post('/api/django/crm/leads/', {'nom': 'Nouveau Lead'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        lead = Lead.objects.get(nom='Nouveau Lead')
        self.assertEqual(lead.company_id, self.company.id)
        self.assertEqual(lead.stage, stages.NEW)

    def test_filter_by_source_and_stage(self):
        Lead.objects.create(company=self.company, nom='Imported',
                            source=Lead.Source.ODOO_IMPORT_TEST,
                            external_system='odoo', external_id='1')
        Lead.objects.create(company=self.company, nom='Native')
        resp = self.api.get('/api/django/crm/leads/?source=odoo_import_test')
        data = resp.data['results'] if 'results' in resp.data else resp.data
        names = [row['nom'] for row in data]
        self.assertEqual(names, ['Imported'])

    def test_patch_adresse_seule_ne_touche_pas_au_gps_existant(self):
        """Ordre fondateur 24/08/2026 — un PATCH de l'adresse (sans clé
        gps_lat/gps_lng) ne doit jamais effacer un GPS déjà posé. Le Lead
        Workspace ne PATCH que les clés dirty (pas de régression possible ici
        par construction), mais la garde serveur (LeadSerializer.validate)
        protège aussi tout autre appelant qui enverrait explicitement des
        valeurs vides."""
        from decimal import Decimal
        lead = Lead.objects.create(
            company=self.company, nom='Avec GPS', adresse='ancienne adresse',
            gps_lat=Decimal('33.5'), gps_lng=Decimal('-7.6'))
        resp = self.api.patch(
            f'/api/django/crm/leads/{lead.id}/',
            {'adresse': 'nouvelle adresse'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        lead.refresh_from_db()
        self.assertEqual(lead.adresse, 'nouvelle adresse')
        self.assertEqual(lead.gps_lat, Decimal('33.500000'))
        self.assertEqual(lead.gps_lng, Decimal('-7.600000'))

        # Même garde si l'appelant envoie explicitement gps_lat/gps_lng vides
        # aux côtés de l'adresse (le cas le plus dur).
        resp = self.api.patch(
            f'/api/django/crm/leads/{lead.id}/',
            {'adresse': 'encore une autre', 'gps_lat': None, 'gps_lng': None},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        lead.refresh_from_db()
        self.assertEqual(lead.adresse, 'encore une autre')
        self.assertEqual(lead.gps_lat, Decimal('33.500000'))
        self.assertEqual(lead.gps_lng, Decimal('-7.600000'))

    def test_patch_gps_explicite_nouveau_accepte_quand_absent(self):
        """La garde protège une valeur EXISTANTE, jamais la toute première
        pose d'un GPS explicite."""
        lead = Lead.objects.create(company=self.company, nom='Sans GPS')
        self.assertIsNone(lead.gps_lat)
        resp = self.api.patch(
            f'/api/django/crm/leads/{lead.id}/',
            {'gps_lat': 33.5, 'gps_lng': -7.6}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        lead.refresh_from_db()
        self.assertAlmostEqual(float(lead.gps_lat), 33.5)
        self.assertAlmostEqual(float(lead.gps_lng), -7.6)

    def test_verrou_optimiste_lock_version_opt_in(self):
        """NTPLT17 — ``lock_version`` servi en lecture ; sans lui dans le corps,
        le PATCH reste inchangé ; avec une version périmée : 409 et rien
        d'écrit ; avec la version à jour : l'écriture passe."""
        lead = Lead.objects.create(company=self.company, nom='Verrou', ville='Oujda')
        url = f'/api/django/crm/leads/{lead.id}/'
        v0 = self.api.get(url).data['lock_version']
        resp = self.api.patch(url, {'ville': 'Rabat'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        lead.refresh_from_db()
        self.assertEqual(lead.ville, 'Rabat')
        self.assertGreater(lead.lock_version, v0)
        resp = self.api.patch(url, {'ville': 'Fes', 'lock_version': v0}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        corps = resp.json()
        self.assertEqual(corps['code'], 'conflit_version')
        self.assertEqual(corps['error']['code'], 'version_conflict')
        self.assertEqual(corps['lock_version'], lead.lock_version)
        self.assertEqual(corps['actuel']['ville'], 'Rabat')
        lead.refresh_from_db()
        self.assertEqual(lead.ville, 'Rabat')
        resp = self.api.patch(
            url, {'ville': 'Fes', 'lock_version': lead.lock_version}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        lead.refresh_from_db()
        self.assertEqual(lead.ville, 'Fès')  # ville normalisée par le référentiel (VREF)
        # Écriture bornée par ``update_fields`` : la version avance quand même.
        avant = lead.lock_version
        lead.save(update_fields=['ville'])
        lead.refresh_from_db()
        self.assertEqual(lead.lock_version, avant + 1)


class TestClientAPI(TestCase):
    """Création de client par l'API : la société vient du serveur (jamais du
    corps de la requête) — le validateur d'unicité (company, email) n'exige
    plus `company` du client HTTP. Champ ICE optionnel accepté."""

    def setUp(self):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        from authentication.models import Company
        self.company, _ = Company.objects.get_or_create(
            slug='test-clientapi', defaults={'nom': 'Test ClientAPI'})
        self.user = User.objects.create_user(
            username='test_clientapi', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def test_create_client_without_company_in_body(self):
        r = self.api.post('/api/django/crm/clients/', {
            'nom': 'Bennani', 'email': 'bennani@example.com',
            'ice': '001122334455667',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.data['ice'], '001122334455667')
        c = Client.objects.get(email='bennani@example.com')
        self.assertEqual(c.company_id, self.company.id)  # forcée serveur

    def test_company_from_body_is_ignored(self):
        from authentication.models import Company
        other, _ = Company.objects.get_or_create(
            slug='test-clientapi-other', defaults={'nom': 'Autre'})
        r = self.api.post('/api/django/crm/clients/', {
            'nom': 'Intrus', 'email': 'intrus@example.com',
            'company': other.id,
        }, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        c = Client.objects.get(email='intrus@example.com')
        self.assertEqual(c.company_id, self.company.id)  # pas `other`


class TestLeadBills(TestCase):
    """A lead stores its electricity bill, with the summer-differs toggle."""

    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='lead_bill_user', password='x',
            role_legacy='responsable', company=self.company,
        )
        self.api = APIClient()
        token = str(AccessToken.for_user(self.user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_lead_stores_bills_and_toggle(self):
        resp = self.api.post('/api/django/crm/leads/', {
            'nom': 'Bennis', 'telephone': '+212600000003',
            'facture_hiver': '650', 'facture_ete': '420',
            'ete_differente': True,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        lead = Lead.objects.get(pk=resp.data['id'])
        self.assertEqual(str(lead.facture_hiver), '650.00')
        self.assertEqual(str(lead.facture_ete), '420.00')
        self.assertTrue(lead.ete_differente)

    def test_toggle_off_single_bill(self):
        resp = self.api.post('/api/django/crm/leads/', {
            'nom': 'Sefrioui', 'facture_hiver': '533.50',
            'ete_differente': False,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        lead = Lead.objects.get(pk=resp.data['id'])
        # Arbitrary typed value kept exactly (no snapping).
        self.assertEqual(str(lead.facture_hiver), '533.50')
        self.assertFalse(lead.ete_differente)
        self.assertIsNone(lead.facture_ete)

    def test_client_link_not_writable_from_browser(self):
        from apps.crm.models import Client
        sneaky = Client.objects.create(
            company=self.company, nom='Sneaky', email='sneaky@example.com')
        resp = self.api.post('/api/django/crm/leads/', {
            'nom': 'Hack', 'client': sneaky.id,
        }, format='json')
        self.assertEqual(resp.status_code, 201)
        self.assertIsNone(Lead.objects.get(pk=resp.data['id']).client_id)


class TestResolveClientForLead(TestCase):
    """Lead → client resolution: reuse, match by email, else create. Never duplicates."""

    def setUp(self):
        from apps.crm.models import Client
        self.company = make_company()
        self.Client = Client

    def test_reuses_already_linked_client(self):
        from apps.crm.clients_identite import resolve_client_for_lead
        client = self.Client.objects.create(
            company=self.company, nom='Linked', email='linked@example.com')
        lead = Lead.objects.create(
            company=self.company, nom='Linked', client=client)
        self.assertEqual(resolve_client_for_lead(lead).id, client.id)
        self.assertEqual(self.Client.objects.count(), 1)

    def test_matches_existing_client_by_email(self):
        from apps.crm.clients_identite import resolve_client_for_lead
        existing = self.Client.objects.create(
            company=self.company, nom='Match', email='Match@Example.com')
        lead = Lead.objects.create(
            company=self.company, nom='Match', email='match@example.com')
        resolved = resolve_client_for_lead(lead)
        self.assertEqual(resolved.id, existing.id)
        lead.refresh_from_db()
        self.assertEqual(lead.client_id, existing.id)
        self.assertEqual(self.Client.objects.count(), 1)  # no duplicate

    def test_creates_client_from_lead_without_email(self):
        from apps.crm.clients_identite import resolve_client_for_lead
        lead = Lead.objects.create(
            company=self.company, nom='Nouveau', prenom='Prospect',
            telephone='+212600000004', ville='Rabat',
        )
        resolved = resolve_client_for_lead(lead)
        self.assertEqual(resolved.nom, 'Nouveau')
        self.assertEqual(resolved.company_id, self.company.id)
        self.assertIsNone(resolved.email)
        # Second resolution reuses the same client (persisted link).
        self.assertEqual(resolve_client_for_lead(lead).id, resolved.id)
        self.assertEqual(self.Client.objects.count(), 1)

    def test_email_match_is_company_scoped(self):
        from apps.crm.clients_identite import resolve_client_for_lead
        other = make_company(slug='other-bills-co', nom='Other')
        self.Client.objects.create(
            company=other, nom='Foreign', email='shared@example.com')
        lead = Lead.objects.create(
            company=self.company, nom='Local', email='shared@example.com')
        resolved = resolve_client_for_lead(lead)
        # Must NOT link the other company's client.
        self.assertEqual(resolved.company_id, self.company.id)
        self.assertEqual(self.Client.objects.count(), 2)


class TestLeadActivity(TestCase):
    """Historique chatter : journal automatique + notes manuelles."""

    def setUp(self):
        from apps.crm.models import LeadActivity
        self.LeadActivity = LeadActivity
        self.company = make_company()
        self.user = User.objects.create_user(
            username='chatter_user', password='x',
            first_name='Chat', last_name='Teur',
            role_legacy='responsable', company=self.company,
        )
        self.api = APIClient()
        token = str(AccessToken.for_user(self.user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def _create(self, **extra):
        payload = {'nom': 'Chatter', **extra}
        resp = self.api.post('/api/django/crm/leads/', payload, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        return resp.data['id']

    def test_creation_is_logged_with_user(self):
        # MRY6/CAD34 — la création déclenche aussi `demarrer_cadence_contact`
        # (`LeadViewSet.perform_create`) ; ce lead de test ne porte ni
        # téléphone ni WhatsApp, donc la garde « sans_numero » refuse la
        # cadence et écrit une seconde activité (note système, `user=None`,
        # cf. `services._refus_cadence`) — un lead sans numéro ne reste
        # jamais suivi en silence. Deux activités bien distinctes, donc :
        # la création (l'utilisateur) et ce refus tracé (le système).
        lead_id = self._create()
        acts = self.LeadActivity.objects.filter(lead_id=lead_id)
        self.assertEqual(acts.count(), 2)
        act = acts.get(kind='creation')
        self.assertEqual(act.user_id, self.user.id)
        # Décision du fondateur (27/11) : l'historique nomme la personne par
        # son nom complet (fixture « Chat » « Teur »), jamais par son login.
        self.assertEqual(act.body, 'Lead créé par Chat Teur')
        self.assertEqual(act.company_id, self.company.id)
        refus = acts.get(kind='note')
        self.assertIsNone(refus.user_id)
        self.assertIn('non initialisée', refus.body)

    def test_field_changes_logged_old_to_new(self):
        lead_id = self._create(facture_hiver='600')
        resp = self.api.patch(f'/api/django/crm/leads/{lead_id}/', {
            'stage': 'CONTACTED',
            'facture_hiver': '750.50',
            'type_toiture': 'tole_metal',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        acts = self.LeadActivity.objects.filter(
            lead_id=lead_id, kind='modification')
        by_field = {a.field: a for a in acts}
        self.assertEqual(by_field['stage'].old_value, 'Nouveau')
        self.assertEqual(by_field['stage'].new_value, 'Contacté')
        self.assertEqual(by_field['facture_hiver'].old_value, '600.00')
        self.assertEqual(by_field['facture_hiver'].new_value, '750.50')
        self.assertEqual(by_field['type_toiture'].old_value, '—')
        self.assertEqual(by_field['type_toiture'].new_value, 'Tôle/Métal')
        for a in acts:
            self.assertEqual(a.user_id, self.user.id)

    def test_unchanged_fields_not_logged(self):
        lead_id = self._create(ville='Rabat')
        self.api.patch(f'/api/django/crm/leads/{lead_id}/',
                       {'ville': 'Rabat'}, format='json')
        self.assertEqual(
            self.LeadActivity.objects.filter(
                lead_id=lead_id, kind='modification').count(), 0)

    def test_manual_note_posted_and_listed(self):
        lead_id = self._create()
        resp = self.api.post(f'/api/django/crm/leads/{lead_id}/noter/',
                             {'body': 'Rappelé, pas de réponse'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['user_nom'], 'Chat Teur')
        hist = self.api.get(f'/api/django/crm/leads/{lead_id}/historique/')
        self.assertEqual(hist.status_code, 200)
        kinds = [a['kind'] for a in hist.data]
        self.assertIn('note', kinds)
        self.assertIn('creation', kinds)
        # RÈGLE FONDATEUR 07/09/2026 (apps/crm/receivers.py,
        # `_avancer_stage_on_contact_activity`) — le funnel ne bouge plus sur
        # une simple note : seule une RÉPONSE CONFIRMÉE (`outcome` « joint »/
        # « intéressé ») avance NEW → CONTACTED. La note manuelle posée ici ne
        # porte pas d'`outcome`, donc l'étape ne bouge pas et la note reste la
        # plus récente ; en dessous, la note système du refus de cadence
        # (MRY6/CAD34 — ce lead de test n'a ni téléphone ni WhatsApp), puis la
        # création.
        self.assertEqual(hist.data[0]['kind'], 'note')
        self.assertEqual(hist.data[0]['body'], 'Rappelé, pas de réponse')
        self.assertEqual(hist.data[1]['kind'], 'note')
        self.assertEqual(hist.data[2]['kind'], 'creation')

    def test_empty_note_rejected(self):
        lead_id = self._create()
        resp = self.api.post(f'/api/django/crm/leads/{lead_id}/noter/',
                             {'body': '   '}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_new_solar_fields_save_and_reload(self):
        lead_id = self._create(
            whatsapp='+212611223344', canal='meta_ads', priorite='haute',
            tags='Régularisation 82-21, VIP', type_installation='industriel',
            conso_mensuelle_kwh='1234.56', raccordement='triphase',
            regularisation_8221=True, type_toiture='bac_acier',
            surface_toiture_m2='850.25', orientation='sud',
            inclinaison_deg='0', ombrage='partiel',
            ombrage_notes='cheminée au sud-ouest', nb_etages='2',
            structure_pref='aluminium', taille_souhaitee_kwc='99.99',
            batterie_souhaitee='les_deux', visite_prevue_le='2026-06-20',
            relance_date='2026-06-15', gps_lat='33.589886', gps_lng='-7.603869',
        )
        data = self.api.get(f'/api/django/crm/leads/{lead_id}/').data
        self.assertEqual(data['canal'], 'meta_ads')
        self.assertEqual(data['priorite'], 'haute')
        self.assertEqual(data['tags'], 'Régularisation 82-21, VIP')
        self.assertEqual(data['conso_mensuelle_kwh'], '1234.56')
        self.assertEqual(data['surface_toiture_m2'], '850.25')
        self.assertEqual(data['taille_souhaitee_kwc'], '99.99')
        self.assertEqual(data['gps_lat'], '33.589886')
        self.assertTrue(data['regularisation_8221'])
        self.assertEqual(data['batterie_souhaitee'], 'les_deux')

    def test_owner_must_be_same_company(self):
        other = make_company(slug='chatter-other', nom='Other')
        foreign_user = User.objects.create_user(
            username='foreign_owner', password='x', company=other)
        resp = self.api.post('/api/django/crm/leads/', {
            'nom': 'X', 'owner': foreign_user.id,
        }, format='json')
        # api-fuzz-full 27/10 (ENF11) : id inconnu ou d'une autre société → 404.
        self.assertEqual(resp.status_code, 404)


class TestStageChangeViaAPI(TestCase):
    """Kanban CRM : le glisser-déposer d'une carte persiste via
    PATCH /leads/<id>/ {'stage': ...} — même endpoint, mêmes garanties :
    journal Historique automatique (libellés français), scoping société,
    rejet des étapes inconnues. Les clés d'étape viennent de `stages`
    (STAGES.py canonique) — jamais de liste codée en dur ici.
    """

    def setUp(self):
        from apps.crm.models import LeadActivity
        self.LeadActivity = LeadActivity
        self.company = make_company()
        self.user = User.objects.create_user(
            username='kanban_user', password='x',
            role_legacy='responsable', company=self.company,
        )
        self.api = APIClient()
        token = str(AccessToken.for_user(self.user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        # Lead créé directement en base (pas via l'API) pour que le
        # journal ne contienne QUE les entrées produites par le PATCH.
        self.lead = Lead.objects.create(company=self.company, nom='Kanban')
        self.assertEqual(self.lead.stage, stages.NEW)

    def _patch_stage(self, stage_key, lead_id=None, api=None):
        api = api or self.api
        lead_id = lead_id or self.lead.id
        return api.patch(f'/api/django/crm/leads/{lead_id}/',
                         {'stage': stage_key}, format='json')

    def test_patch_stage_changes_stage_and_logs_historique(self):
        resp = self._patch_stage('CONTACTED')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, 'CONTACTED')
        acts = self.LeadActivity.objects.filter(
            lead=self.lead, kind='modification', field='stage')
        self.assertEqual(acts.count(), 1)
        act = acts.first()
        self.assertEqual(act.field_label, 'Étape')
        # Libellés français lus depuis STAGES.py — pas codés en dur.
        self.assertEqual(act.old_value, stages.STAGE_LABELS[stages.NEW])
        self.assertEqual(act.old_value, 'Nouveau')
        self.assertEqual(act.new_value, stages.STAGE_LABELS['CONTACTED'])
        self.assertEqual(act.new_value, 'Contacté')
        self.assertEqual(act.user_id, self.user.id)
        self.assertEqual(act.company_id, self.company.id)

    def test_historique_endpoint_returns_stage_entry(self):
        self._patch_stage('CONTACTED')
        hist = self.api.get(
            f'/api/django/crm/leads/{self.lead.id}/historique/')
        self.assertEqual(hist.status_code, 200)
        stage_entries = [a for a in hist.data if a['field'] == 'stage']
        self.assertEqual(len(stage_entries), 1)
        entry = stage_entries[0]
        self.assertEqual(entry['field_label'], 'Étape')
        self.assertEqual(entry['old_value'], stages.STAGE_LABELS[stages.NEW])
        self.assertEqual(entry['new_value'],
                         stages.STAGE_LABELS['CONTACTED'])
        self.assertEqual(entry['user_nom'], 'kanban_user')

    def test_patch_invalid_stage_rejected(self):
        resp = self._patch_stage('PAS_UNE_ETAPE')
        self.assertEqual(resp.status_code, 400)
        self.lead.refresh_from_db()
        # Étape inchangée, rien de journalisé.
        self.assertEqual(self.lead.stage, stages.NEW)
        self.assertEqual(
            self.LeadActivity.objects.filter(lead=self.lead).count(), 0)

    def test_patch_stage_scoped_to_company(self):
        other = make_company(slug='kanban-other', nom='Kanban Other')
        intruder = User.objects.create_user(
            username='kanban_intruder', password='x',
            role_legacy='responsable', company=other,
        )
        foreign_api = APIClient()
        token = str(AccessToken.for_user(intruder))
        foreign_api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        resp = self._patch_stage('CONTACTED', api=foreign_api)
        # Scoping multi-tenant : le lead d'une autre société est invisible.
        self.assertEqual(resp.status_code, 404)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.NEW)
        self.assertEqual(
            self.LeadActivity.objects.filter(lead=self.lead).count(), 0)

    def test_granular_role_user_can_change_stage(self):
        # Rôle fin façon « Commerciale » : permissions CRM seulement.
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='Commerciale Kanban',
            permissions=['crm_voir', 'crm_creer', 'crm_modifier'],
        )
        commerciale = User.objects.create_user(
            username='kanban_commerciale', password='x',
            role=role, company=self.company,
        )
        api = APIClient()
        token = str(AccessToken.for_user(commerciale))
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        resp = self._patch_stage('CONTACTED', api=api)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, 'CONTACTED')
        acts = self.LeadActivity.objects.filter(
            lead=self.lead, kind='modification', field='stage')
        self.assertEqual(acts.count(), 1)
        self.assertEqual(acts.first().user_id, commerciale.id)

    def test_drag_to_signed_logs_label(self):
        # Glissé directement en conversion : seul le journal est attendu,
        # aucun autre effet de bord aujourd'hui.
        resp = self._patch_stage('SIGNED')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, 'SIGNED')
        act = self.LeadActivity.objects.get(
            lead=self.lead, kind='modification', field='stage')
        self.assertEqual(act.new_value, stages.STAGE_LABELS['SIGNED'])
        self.assertEqual(act.new_value, 'Signé')


class TestDefaultResponsable(TestCase):
    """Responsable par défaut des nouveaux leads (Paramètres → profil).

    Couvre l'assignation automatique à la création manuelle et le respect
    d'un responsable explicitement choisi.
    """

    def setUp(self):
        from apps.parametres.models import CompanyProfile
        self.company = make_company(slug='resp-co', nom='Resp Co')
        self.meryem = User.objects.create_user(
            username='meryem', password='x', role_legacy='responsable',
            company=self.company,
        )
        self.autre = User.objects.create_user(
            username='autre_resp', password='x', role_legacy='responsable',
            company=self.company,
        )
        self.profile = CompanyProfile.get(company=self.company)
        self.profile.responsable_defaut_leads = self.meryem
        self.profile.save(update_fields=['responsable_defaut_leads'])

        self.api = APIClient()
        token = str(AccessToken.for_user(self.autre))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_new_lead_gets_default_responsable(self):
        resp = self.api.post('/api/django/crm/leads/', {'nom': 'Sans resp'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        lead = Lead.objects.get(nom='Sans resp')
        self.assertEqual(lead.owner_id, self.meryem.id)

    def test_explicit_responsable_is_respected(self):
        resp = self.api.post(
            '/api/django/crm/leads/',
            {'nom': 'Avec resp', 'owner': self.autre.id}, format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        lead = Lead.objects.get(nom='Avec resp')
        self.assertEqual(lead.owner_id, self.autre.id)

    def test_webhook_lead_gets_default_responsable(self):
        from django.test import override_settings
        from apps.crm.models import Lead as LeadModel
        with override_settings(
            WEBSITE_LEAD_WEBHOOK_SECRET='sekret',
            WEBSITE_LEADS_COMPANY_ID=self.company.id,
        ):
            client = APIClient()
            resp = client.post(
                '/api/django/crm/webhooks/website-leads/',
                data={'fullName': 'Web Lead', 'phoneE164': '+212600000000'},
                format='json',
                HTTP_X_WEBHOOK_SECRET='sekret',
            )
        self.assertIn(resp.status_code, (200, 201), resp.content)
        lead = LeadModel.objects.filter(nom='Web Lead').first()
        self.assertIsNotNone(lead)
        self.assertEqual(lead.owner_id, self.meryem.id)


class TestAssignableUsers(TestCase):
    """Endpoint /assignable-users/ — ouvert à la Commerciale, scopé société."""

    def setUp(self):
        self.company = make_company(slug='assign-co', nom='Assign Co')
        self.other = make_company(slug='assign-other', nom='Assign Other')
        self.commerciale = User.objects.create_user(
            username='assign_commerciale', password='x',
            role_legacy='responsable', company=self.company,
        )
        self.collegue = User.objects.create_user(
            username='assign_collegue', password='x',
            role_legacy='responsable', company=self.company, poste='Technicien',
        )
        User.objects.create_user(
            username='assign_etranger', password='x',
            role_legacy='responsable', company=self.other,
        )
        self.api = APIClient()
        token = str(AccessToken.for_user(self.commerciale))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_commerciale_can_list_assignable_users(self):
        resp = self.api.get('/api/django/crm/assignable-users/')
        self.assertEqual(resp.status_code, 200, resp.data)
        usernames = [u['username'] for u in resp.data]
        self.assertIn('assign_commerciale', usernames)
        self.assertIn('assign_collegue', usernames)
        self.assertNotIn('assign_etranger', usernames)
        collegue = next(
            u for u in resp.data if u['username'] == 'assign_collegue')
        self.assertEqual(collegue['poste'], 'Technicien')
        self.assertIn('first_name', collegue)

    def test_acht1504_forme_du_contrat_nom_servi(self):
        """ACHT1504 — chaque ligne suit ``contract_samples/assignable_users.json`` :
        le nom à afficher est servi, plus seulement le prénom."""
        import json
        from pathlib import Path
        contrat = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                              / 'assignable_users.json').read_text(encoding='utf-8'))
        resp = self.api.get('/api/django/crm/assignable-users/')
        self.assertEqual(resp.status_code, 200, resp.data)
        for ligne in resp.data:
            self.assertEqual(set(ligne), set(contrat['exemple']))

    def test_acht1504_deux_homonymes_se_distinguent_par_le_nom(self):
        """Deux « Youssef » : ``nom`` les distingue ; sans prénom ni nom,
        l'adresse courriel — jamais l'identifiant de connexion."""
        a = User.objects.create_user(
            username='tech-a-1504', password='x', company=self.company,
            role_legacy='responsable', first_name='Youssef', last_name='Alami')
        b = User.objects.create_user(
            username='tech-b-1504', password='x', company=self.company,
            role_legacy='responsable', first_name='Youssef', last_name='Bennis')
        c = User.objects.create_user(
            username='tech-c-1504', password='x', company=self.company,
            role_legacy='responsable', email='c1504@example.com')
        resp = self.api.get('/api/django/crm/assignable-users/')
        par_id = {ligne['id']: ligne for ligne in resp.data}
        self.assertEqual(par_id[a.id]['nom'], 'Youssef Alami')
        self.assertEqual(par_id[b.id]['nom'], 'Youssef Bennis')
        self.assertEqual(par_id[b.id]['last_name'], 'Bennis')
        self.assertEqual(par_id[c.id]['nom'], 'c1504@example.com')
        self.assertNotIn(par_id[c.id]['nom'], ('tech-c-1504', ''))

    def test_reassign_owner_is_logged(self):
        from apps.crm.models import LeadActivity
        lead = Lead.objects.create(
            company=self.company, nom='À réassigner', owner=self.commerciale)
        resp = self.api.patch(
            f'/api/django/crm/leads/{lead.id}/',
            {'owner': self.collegue.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        lead.refresh_from_db()
        self.assertEqual(lead.owner_id, self.collegue.id)
        act = LeadActivity.objects.get(
            lead=lead, kind='modification', field='owner')
        self.assertEqual(act.old_value, 'assign_commerciale')
        self.assertEqual(act.new_value, 'assign_collegue')
        self.assertEqual(act.user_id, self.commerciale.id)


class TestLeadMerge(TestCase):
    """Fusion de leads : aucun devis perdu, absorbé archivé, champs complétés."""

    def setUp(self):
        from apps.ventes.models import Devis
        from apps.crm.models import Client as CrmClient
        self.company = make_company(slug='merge-co', nom='Merge Co')
        self.user = User.objects.create_user(
            username='merge_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        # Survivant : nom + téléphone, pas d'email.
        self.survivor = Lead.objects.create(
            company=self.company, nom='Bennani', telephone='+212 612-345-678')
        # Doublon : même téléphone (formaté autrement) + email + un devis.
        self.dup = Lead.objects.create(
            company=self.company, nom='Bennani', telephone='0612345678',
            email='b@example.ma', ville='Casablanca')
        self.client_obj = CrmClient.objects.create(
            company=self.company, nom='Bennani')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-TEST-0001',
            client=self.client_obj, lead=self.dup, statut='brouillon')

    def test_duplicates_detected_by_phone(self):
        resp = self.api.get(
            f'/api/django/crm/leads/{self.survivor.id}/duplicates/')
        self.assertEqual(resp.status_code, 200, resp.data)
        ids = [d['id'] for d in resp.data]
        self.assertIn(self.dup.id, ids)

    def test_le_survivant_prend_l_etape_la_plus_avancee(self):
        # ACVI33 — annoncée par l'aperçu, appliquée par la fusion, signal émis.
        from unittest import mock
        Lead.objects.filter(pk=self.dup.pk).update(stage=stages.SIGNED)
        apercu = self.api.get('/api/django/crm/leads/doublons/')
        self.assertEqual(apercu.status_code, 200, apercu.data)
        groupe = next(g for g in apercu.data
                      if self.survivor.id in [m['id'] for m in g['members']])
        self.assertEqual(
            groupe['merge_preview']['stage_apres_fusion'], stages.SIGNED)
        with mock.patch('apps.crm.fiche_funnel._emit_stage_changed') as emission:
            resp = self.api.post(
                f'/api/django/crm/leads/{self.survivor.id}/merge/',
                {'others': [self.dup.id]}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.survivor.refresh_from_db()
        self.assertEqual(self.survivor.stage, stages.SIGNED)
        emission.assert_called()

    def test_un_patch_concurrent_survit_a_la_fusion(self):
        # ACVI34 — instance chargée, puis PATCH concurrent d'un champ non fusionné.
        from apps.crm.leads_fusion import merge_leads
        Lead.objects.filter(pk=self.survivor.pk).update(ville='Fès')
        self.survivor.refresh_from_db()
        Lead.objects.filter(pk=self.survivor.pk).update(ville='Meknès')
        merge_leads(self.survivor, [self.dup], self.user)
        relu = Lead.objects.get(pk=self.survivor.pk)
        self.assertEqual(relu.ville, 'Meknès')
        self.assertEqual(relu.email, 'b@example.ma')
        self.assertEqual(relu.email_normalise, self.dup.email_normalise)

    def test_merge_corps_non_objet_400(self):
        # api-fuzz-full 41773314544 : `true` en corps levait AttributeError (500).
        resp = self.api.post(
            f'/api/django/crm/leads/{self.survivor.id}/merge/', True, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)

    def test_merge_moves_devis_and_archives_absorbed(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.survivor.id}/merge/',
            {'others': [self.dup.id]}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.devis.refresh_from_db()
        self.dup.refresh_from_db()
        self.survivor.refresh_from_db()
        # Devis déplacé sur le survivant — jamais orphelin.
        self.assertEqual(self.devis.lead_id, self.survivor.id)
        # Absorbé archivé (pas supprimé).
        self.assertTrue(self.dup.is_archived)
        self.assertTrue(Lead.objects.filter(pk=self.dup.id).exists())
        # Champs vides du survivant complétés depuis l'absorbé.
        self.assertEqual(self.survivor.email, 'b@example.ma')
        self.assertEqual(self.survivor.ville, 'Casablanca')
        # Note de fusion dans l'Historique.
        self.assertTrue(self.LeadActivityExists())

    def LeadActivityExists(self):
        from apps.crm.models import LeadActivity
        return LeadActivity.objects.filter(
            lead=self.survivor, kind='note',
            body__icontains='Fusion').exists()


class TestManagedLists(TestCase):
    """Étiquettes + motifs de perte gérés : admin édite, tout rôle lit."""

    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ALL_PERMISSIONS
        self.company = make_company(slug='lists-co', nom='Lists Co')
        admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        self.admin = User.objects.create_user(
            username='lists_admin', password='x', role=admin_role,
            role_legacy='admin', company=self.company)
        self.commerciale = User.objects.create_user(
            username='lists_comm', password='x', role_legacy='responsable',
            company=self.company)

    def _api(self, u):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(u)}')
        return api

    def test_admin_creates_tag_visible_to_all(self):
        admin = self._api(self.admin)
        resp = admin.post('/api/django/crm/tags/',
                          {'nom': 'VIP', 'couleur': '#fee2e2'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        # La Commerciale voit le tag (lecture ouverte).
        seen = self._api(self.commerciale).get('/api/django/crm/tags/')
        noms = [t['nom'] for t in (seen.data['results'] if 'results' in seen.data else seen.data)]
        self.assertIn('VIP', noms)

    def test_commerciale_cannot_edit_lists(self):
        comm = self._api(self.commerciale)
        resp = comm.post('/api/django/crm/motifs-perte/',
                         {'nom': 'Trop cher'}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_motif_list_company_scoped(self):
        from apps.crm.models import MotifPerte
        other = make_company(slug='lists-other', nom='Lists Other')
        MotifPerte.objects.create(company=other, nom='Autre société')
        MotifPerte.objects.create(company=self.company, nom='Concurrent')
        resp = self._api(self.admin).get('/api/django/crm/motifs-perte/')
        noms = [m['nom'] for m in (resp.data['results'] if 'results' in resp.data else resp.data)]
        self.assertIn('Concurrent', noms)
        self.assertNotIn('Autre société', noms)


class TestLeadLanguePreferee(TestCase):
    """L17 — langue préférée du lead (FR/Darija) : elle persiste et
    pré-sélectionne la langue du message WhatsApp quand la requête n'en
    passe aucune (la valeur explicite de la requête reste prioritaire)."""

    def setUp(self):
        from apps.crm.models import Client as CrmClient
        from apps.ventes.models import Devis
        from apps.parametres.models import MessageTemplate
        self.company = make_company(slug='langpref-co', nom='LangPref Co')
        self.user = User.objects.create_user(
            username='langpref_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        # Lead avec langue préférée Darija + un devis pour le lien WhatsApp.
        self.lead = Lead.objects.create(
            company=self.company, nom='Bennani',
            telephone='+212612345678', langue_preferee='darija')
        self.client_obj = CrmClient.objects.create(
            company=self.company, nom='Bennani')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-LANG-0001',
            client=self.client_obj, lead=self.lead, statut='brouillon')
        # Modèle de message distinct FR vs Darija : permet de détecter quelle
        # langue le constructeur WhatsApp a utilisée.
        MessageTemplate.objects.create(
            company=self.company, cle='devis_unique',
            corps_fr='FR-MARKER {nom} {reference} {lien}',
            corps_darija='DARIJA-MARKER {nom} {reference} {lien}')

    def test_langue_preferee_persists_via_api(self):
        # Création via l'API : la langue préférée est exposée et persiste.
        resp = self.api.post('/api/django/crm/leads/', {
            'nom': 'Alaoui', 'langue_preferee': 'darija',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['langue_preferee'], 'darija')
        lead = Lead.objects.get(pk=resp.data['id'])
        self.assertEqual(lead.langue_preferee, 'darija')

    def test_whatsapp_uses_lead_language_when_none_passed(self):
        # Aucune langue dans le corps → on retombe sur la langue préférée
        # (Darija) du lead.
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.id}/whatsapp-devis/',
            {'devis_ids': [self.devis.id]}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIn('DARIJA-MARKER', resp.data['message'])
        self.assertNotIn('FR-MARKER', resp.data['message'])

    def test_explicit_request_language_wins(self):
        # Langue explicite dans le corps → elle l'emporte sur la préférence.
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.id}/whatsapp-devis/',
            {'devis_ids': [self.devis.id], 'langue': 'fr'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIn('FR-MARKER', resp.data['message'])
        self.assertNotIn('DARIJA-MARKER', resp.data['message'])

    def test_whatsapp_trace_le_nom_complet_dans_l_historique(self):
        # Base requise (CI) : la note du chatter nomme la personne, pas son login.
        User.objects.filter(pk=self.user.pk).update(first_name='Meryem', last_name='Alaoui')
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.id}/whatsapp-devis/',
            {'devis_ids': [self.devis.id]}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        corps = [a.body for a in self.lead.activites.filter(body__startswith='Lien WhatsApp')]
        self.assertEqual(len(corps), 1)
        self.assertIn('par Meryem Alaoui.', corps[0])
        self.assertNotIn('langpref_resp', corps[0])

    def test_whatsapp_falls_back_to_fr_without_preference(self):
        # Lead sans langue préférée et requête sans langue → défaut FR.
        self.lead.langue_preferee = None
        self.lead.save(update_fields=['langue_preferee'])
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.id}/whatsapp-devis/',
            {'devis_ids': [self.devis.id]}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIn('FR-MARKER', resp.data['message'])


class TestLeadSoftDeleteVerrouille(TestCase):
    """CRX15 — le triplet de soft-delete (`is_deleted`/`deleted_at`/
    `deleted_by`) ne se pilote QUE par la suppression, jamais par un PATCH.

    Écrivable, `is_deleted: true` faisait DISPARAÎTRE le lead des listes
    (``Lead.objects`` masque les supprimés) sans écrire de ``DeletionRecord``
    — donc sans corbeille ni annulation — et en contournant la garde 409 qui
    refuse de supprimer un lead porteur de devis. Parité exacte avec
    `is_archived`, déjà verrouillé (« jamais par un PATCH direct »).
    """

    def test_les_colonnes_serveur_sont_en_lecture_seule(self):
        # ACVI30 — 200, et la base ne bouge pas.
        Lead.objects.filter(pk=self.lead.pk).update(source='os_native')
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.pk}/',
            {'score_ajustement': 100, 'source': 'odoo_import_test',
             'whatsapp_opt_in': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertEqual(
            (self.lead.score_ajustement, self.lead.source,
             self.lead.whatsapp_opt_in),
            (None, 'os_native', None))

    def setUp(self):
        self.company = make_company(slug='crx15-co', nom='CRX15 Co')
        self.user = User.objects.create_user(
            username='crx15_user', password='x', role_legacy='responsable',
            company=self.company)
        self.lead = Lead.objects.create(company=self.company, nom='Lead CRX15')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _deletion_records(self):
        from core.models import DeletionRecord
        return DeletionRecord.objects.count()

    def test_patch_is_deleted_est_ignore(self):
        records_avant = self._deletion_records()
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/', {'is_deleted': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertFalse(
            self.lead.is_deleted,
            'Un PATCH a pu poser is_deleted : le lead disparaît des listes '
            'sans corbeille ni undo.')
        # Le lead reste visible du manager par défaut (corbeille masquée).
        self.assertTrue(Lead.objects.filter(pk=self.lead.pk).exists())
        # …et aucune entrée de corbeille n'a été créée (la disparition
        # silencieuse est précisément ce que CRX15 tue).
        self.assertEqual(self._deletion_records(), records_avant)

    def test_patch_deleted_at_et_deleted_by_sont_ignores(self):
        from django.utils import timezone
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/',
            {'deleted_at': timezone.now().isoformat(),
             'deleted_by': self.user.pk}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertIsNone(self.lead.deleted_at)
        self.assertIsNone(self.lead.deleted_by_id)

    def test_le_triplet_est_declare_en_lecture_seule(self):
        from apps.crm.serializers_lead import LeadSerializer
        fields = LeadSerializer().fields
        for name in ('is_deleted', 'deleted_at', 'deleted_by'):
            self.assertTrue(
                fields[name].read_only,
                f'LeadSerializer.{name} doit rester en lecture seule (CRX15).')

    def test_patch_ne_contourne_pas_la_garde_409_devis(self):
        """Un lead porteur de devis ne peut pas être « supprimé » par un PATCH :
        la suppression réelle, elle, reste bloquée en 409."""
        from apps.ventes.models import Devis
        client = Client.objects.create(company=self.company, nom='Client CRX15')
        Devis.objects.create(company=self.company, reference='CRX15-D1',
                             lead=self.lead, client=client)

        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/', {'is_deleted': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.is_deleted)
        self.assertTrue(Lead.objects.filter(pk=self.lead.pk).exists())


class TestLeadPatchEcritureBornee(TestCase):
    """CRX25 — un PATCH n'écrit QUE les champs qu'il porte.

    ``ModelSerializer.update()`` finissait par un ``instance.save()`` NU :
    toutes les colonnes étaient réécrites depuis la copie en mémoire. Deux
    requêtes concurrentes sur des champs DISJOINTS (le commercial change la
    ville pendant que l'assistante corrige le nom) se révertaient donc l'une
    l'autre — la dernière écriture gagnait sur TOUT le lead, pas seulement sur
    son champ.
    """

    def setUp(self):
        self.company = make_company(slug='crx25-co', nom='CRX25 Co')
        self.user = User.objects.create_user(
            username='crx25_user', password='x', role_legacy='responsable',
            company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Avant', ville='Casablanca',
            telephone='0611111111', email='avant@example.com')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _perform_update_avec_instance(self, instance, data, user):
        """Rejoue le ``perform_update`` de la vue sur une instance DONNÉE.

        C'est la seule façon déterministe de simuler la concurrence : en HTTP,
        le serveur relit l'objet à chaque requête, donc deux PATCH séquentiels
        ne se marchent jamais dessus. La vraie course est « A a lu, B a écrit,
        A écrit à son tour depuis sa copie périmée » — reproduite ici.
        """
        from rest_framework.test import APIRequestFactory
        from apps.crm.serializers_lead import LeadSerializer
        from apps.crm.views import LeadViewSet

        django_request = APIRequestFactory().patch('/x/', data, format='json')
        vue = LeadViewSet()
        vue.format_kwarg = None
        # `ViewSetMixin.initialize_request` lit `self.action_map` (posé par
        # `as_view()` en HTTP) pour déduire `action` : on le fournit à la
        # main, comme `as_view({'patch': 'partial_update'})` le ferait.
        vue.action_map = {'patch': 'partial_update'}
        # CAD156 — `perform_update` lit `self.request.data` (l'heure promise de
        # rappel). En vrai, `dispatch()` enveloppe TOUJOURS la requête Django
        # brute dans un `rest_framework.request.Request` (seul porteur de
        # `.data`) avant d'appeler la vue — `initialize_request` reproduit
        # exactement cette étape plutôt que de passer le `WSGIRequest` brut
        # d'`APIRequestFactory` tel quel.
        request = vue.initialize_request(django_request)
        request.user = user
        vue.request = request
        serializer = LeadSerializer(
            instance, data=data, partial=True, context={'request': request})
        serializer.is_valid(raise_exception=True)
        vue.perform_update(serializer)

    def test_deux_patch_concurrents_sur_champs_disjoints_survivent(self):
        # A lit le lead (copie périmée dès que B écrit).
        copie_de_a = Lead.objects.get(pk=self.lead.pk)
        # B écrit la ville (requête concurrente, déjà commitée).
        Lead.objects.filter(pk=self.lead.pk).update(ville='Rabat')
        # A écrit son champ à lui.
        self._perform_update_avec_instance(
            copie_de_a, {'nom': 'Après'}, self.user)

        self.lead.refresh_from_db()
        self.assertEqual(self.lead.nom, 'Après')
        self.assertEqual(
            self.lead.ville, 'Rabat',
            "Le PATCH de A a réécrit la ville depuis sa copie périmée : "
            "l'écriture concurrente de B est perdue (lost update).")

    def test_patch_normal_ecrit_toujours_son_champ(self):
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/', {'ville': 'Agadir'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.ville, 'Agadir')
        self.assertEqual(self.lead.nom, 'Avant')

    def test_updated_by_est_pose_par_le_serveur(self):
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/', {'ville': 'Fès'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.updated_by_id, self.user.id)

    def test_colonnes_derivees_suivent_un_changement_de_telephone(self):
        """QW10 — sans ``phone_normalise`` dans update_fields, la colonne
        INDEXÉE de dédup resterait sur l'ancien numéro et la déduplication
        deviendrait aveugle."""
        from apps.crm.leads_doublons import normalize_phone
        ancien = self.lead.phone_normalise
        self.assertTrue(ancien)
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/',
            {'telephone': '0622222222'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertNotEqual(self.lead.phone_normalise, ancien)
        self.assertEqual(self.lead.phone_normalise,
                         normalize_phone(self.lead.telephone) or '')

    def test_colonnes_derivees_suivent_un_changement_d_email(self):
        from apps.crm.leads_doublons import normalize_email
        ancien = self.lead.email_normalise
        self.assertTrue(ancien)
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/',
            {'email': 'apres@example.com'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertNotEqual(self.lead.email_normalise, ancien)
        self.assertEqual(self.lead.email_normalise,
                         normalize_email(self.lead.email) or '')

    def test_les_champs_ecrivables_excluent_les_noms_inconnus(self):
        """``update_fields`` refuse un nom inconnu ou un M2M (ValueError) —
        le filtre sur le méta du modèle est ce qui l'empêche."""
        from apps.crm.views import LeadViewSet
        champs = LeadViewSet._champs_ecrivables(
            {'nom', 'ville', 'company', 'updated_by', 'champ_inexistant',
             'activites'})
        self.assertIn('nom', champs)
        self.assertIn('company', champs)
        self.assertIn('updated_by', champs)
        self.assertNotIn('champ_inexistant', champs)
        self.assertNotIn('activites', champs)  # relation INVERSE
        # Django ne rafraîchit un champ auto_now que s'il est DANS
        # update_fields : sans lui, la fraîcheur du lead se figerait.
        self.assertIn('date_modification', champs)

    def test_la_date_de_modification_avance_toujours(self):
        avant = Lead.objects.get(pk=self.lead.pk).date_modification
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/', {'ville': 'Tanger'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertGreater(
            self.lead.date_modification, avant,
            "date_modification (auto_now) ne bouge plus : le champ manque "
            "dans update_fields.")


class TestLeadStructureProduitSTKCAT9(TestCase):
    """STKCAT9 — ``Lead.structure_produit`` : exposition et garde d'isolation.

    ``structure_pref`` (acier / aluminium) ne peut PAS désigner une pergola ;
    ce champ le peut. Ce qui compte ici :

      * le champ est exposé en écriture, et son NOM en lecture seule
        (``structure_produit_nom``), pour que la fiche CRM l'affiche sans
        re-demander le catalogue ;
      * le produit d'une AUTRE société est REFUSÉ (le re-scope société de
        ``_CompanyScopedRelationsMixin``), avec le message « objet
        inexistant » standard de DRF — aucun oracle d'existence inter-tenant ;
      * ``structure_pref`` reste intact et indépendant.
    """

    def setUp(self):
        self.company = make_company(slug='stkcat9-crm', nom='STKCAT9 CRM')
        self.autre = make_company(slug='stkcat9-crm-autre',
                                  nom='STKCAT9 CRM Autre')
        self.user = User.objects.create_user(
            username='stkcat9_crm_user', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

        from apps.stock.models import Categorie, Produit
        categorie = Categorie.objects.create(
            company=self.company, nom='STKCAT9 Structures', ordre=15,
            type_equipement=Categorie.TypeEquipement.STRUCTURE)
        self.pergola = Produit.objects.create(
            company=self.company, nom='Pergola acier 4x3',
            categorie=categorie, prix_vente='18000', quantite_stock=5)
        categorie_autre = Categorie.objects.create(
            company=self.autre, nom='STKCAT9 Structures voisines', ordre=15,
            type_equipement=Categorie.TypeEquipement.STRUCTURE)
        self.pergola_voisine = Produit.objects.create(
            company=self.autre, nom='Pergola voisine',
            categorie=categorie_autre, prix_vente='17000', quantite_stock=5)

    def _lead(self):
        return Lead.objects.create(company=self.company, nom='Structure')

    def test_le_champ_est_ecrivable_et_son_nom_expose(self):
        lead = self._lead()
        r = self.api.patch(f'/api/django/crm/leads/{lead.id}/',
                           {'structure_produit': self.pergola.id},
                           format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['structure_produit'], self.pergola.id)
        self.assertEqual(r.data['structure_produit_nom'], 'Pergola acier 4x3')
        lead.refresh_from_db()
        self.assertEqual(lead.structure_produit_id, self.pergola.id)

    def test_un_lead_sans_structure_rend_null(self):
        lead = self._lead()
        r = self.api.get(f'/api/django/crm/leads/{lead.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsNone(r.data['structure_produit'])
        self.assertIsNone(r.data['structure_produit_nom'])

    def test_le_produit_d_une_autre_societe_est_refuse(self):
        lead = self._lead()
        r = self.api.patch(f'/api/django/crm/leads/{lead.id}/',
                           {'structure_produit': self.pergola_voisine.id},
                           format='json')
        # api-fuzz-full 27/10 (ENF11) : id inconnu ou d'une autre société → 404.
        self.assertEqual(r.status_code, 409, r.data)  # ENF45 a : mise à jour = 409
        self.assertIn('structure_produit', r.data)
        lead.refresh_from_db()
        self.assertIsNone(lead.structure_produit_id)

    def test_structure_pref_reste_intact_et_independant(self):
        lead = self._lead()
        r = self.api.patch(f'/api/django/crm/leads/{lead.id}/',
                           {'structure_pref': 'aluminium'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['structure_pref'], 'aluminium')
        lead.refresh_from_db()
        self.assertEqual(lead.structure_pref, 'aluminium')
        self.assertIsNone(lead.structure_produit_id)

    def test_le_champ_est_nullable_et_effacable(self):
        lead = self._lead()
        lead.structure_produit = self.pergola
        lead.save(update_fields=['structure_produit'])
        r = self.api.patch(f'/api/django/crm/leads/{lead.id}/',
                           {'structure_produit': None}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        lead.refresh_from_db()
        self.assertIsNone(lead.structure_produit_id)


class TestIdentiteClientHookFlagOff(TestCase):
    """ARC21 (déplacé de apps.tiers.tests) — flag TIERS_SOURCE_ECRITURE OFF :
    le hook d'écriture identité client est un NO-OP strict."""

    def test_client_hook_noop_when_off(self):
        from apps.crm.services import ecrire_identite_client
        client = Client.objects.create(
            company=make_company(), nom='ClientAvant', email='c@example.ma')
        client.refresh_from_db()  # le miroir ARC18 a posé client.tiers
        self.assertFalse(ecrire_identite_client(client))


class ChargementStagesSilencieuxTests(TestCase):
    """ERR-JPB-BRUIT-DEGRADE-90-TRACES : l'import nu de STAGES echoue en
    conteneur (monte en /opt) - cas normal, aucun avertissement."""

    def test_import_nu_impossible_sans_avertissement(self):
        from unittest import mock
        with mock.patch('importlib.import_module',
                        side_effect=ImportError('x')):
            with self.assertNoLogs('apps.crm.stages', level='WARNING'):
                module = stages._load_stages_module()
        self.assertTrue(hasattr(module, 'STAGES'))


# NTDMO29 — tâche quotidienne : relances des leads de société démo ré-ancrées.
class ReancrerRelancesDemoTest(TestCase):
    def setUp(self):
        self.today = timezone.localdate()
        passe = self.today - datetime.timedelta(days=20)
        self.demo = Company.objects.create(
            nom='Démo 29', slug='demo-29', est_demo=True)
        self.reelle = Company.objects.create(nom='Réelle 29', slug='reelle-29')
        self.leads_demo = [
            Lead.objects.create(company=self.demo, nom=f'D{i}',
                                relance_date=passe) for i in range(4)]
        self.lead_reel = Lead.objects.create(
            company=self.reelle, nom='R', relance_date=passe)

    def test_demo_a_au_moins_trois_relances_futures(self):
        n = reancrer_relances_demo(today=self.today)
        self.assertEqual(n, 4)
        futures = Lead.objects.filter(
            company=self.demo, relance_date__gt=self.today).count()
        self.assertGreaterEqual(futures, 3)
        for lead in Lead.objects.filter(company=self.demo):
            self.assertLessEqual(
                lead.relance_date, self.today + datetime.timedelta(days=5))

    def test_societe_non_demo_jamais_touchee(self):
        avant = self.lead_reel.relance_date
        reancrer_relances_demo(today=self.today)
        self.lead_reel.refresh_from_db()
        self.assertEqual(self.lead_reel.relance_date, avant)

    def test_idempotent(self):
        reancrer_relances_demo(today=self.today)
        self.assertEqual(reancrer_relances_demo(today=self.today), 0)

    def test_relance_reancree_depasse_la_version_lue(self):
        """L5F-282 — la fiche lue avant la tâche ne remet pas en silence
        l'ancienne date de relance."""
        lead = self.leads_demo[0]
        user = User.objects.create_user(
            username='l5f282-demo', password='x', role_legacy='responsable',
            company=self.demo)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        url = f'/api/django/crm/leads/{lead.pk}/'
        vue = api.get(url).data['lock_version']
        reancrer_relances_demo(today=self.today)
        lead.refresh_from_db()
        ancree = lead.relance_date
        voulue = self.today + datetime.timedelta(days=9)
        corps = {'relance_date': voulue.isoformat(), 'lock_version': vue}
        r = api.patch(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()['code'], 'conflit_version')
        lead.refresh_from_db()
        self.assertEqual(lead.relance_date, ancree)
        corps['lock_version'] = api.get(url).data['lock_version']
        r = api.patch(url, corps, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        lead.refresh_from_db()
        self.assertEqual(lead.relance_date, voulue)

    def test_beat_et_route_declares(self):
        from erp_agentique.celery import app
        taches = {v['task'] for v in app.conf.beat_schedule.values()}
        self.assertIn('crm.reancrer_relances_demo', taches)
        self.assertEqual(
            settings.CELERY_TASK_ROUTES['crm.reancrer_relances_demo']['queue'],
            'scheduled')


class NomAfficheTests(__import__("django.test", fromlist=["x"]).SimpleTestCase):
    """Décision 8 — un seul nom d'affichage : prénom + nom, login en dernier."""

    def test_formes(self):
        from types import SimpleNamespace as U
        from core.user_display import nom_affiche
        self.assertEqual(nom_affiche(U(first_name="Reda", last_name="Kasri", username="reda.k")), "Reda Kasri")
        self.assertEqual(nom_affiche(U(first_name="", last_name="Kasri", username="reda.k")), "Kasri")
        self.assertEqual(nom_affiche(U(first_name=" ", last_name="", username="reda.k")), "reda.k")
        self.assertIsNone(nom_affiche(None))


class HistoriqueNomCompletTests(__import__("django.test", fromlist=["x"]).SimpleTestCase):
    """Décision du 27/11 — les NOUVELLES lignes d'historique et la file des
    relances nomment la personne par son nom complet, jamais son login."""

    def _user(self):
        from types import SimpleNamespace as U
        return U(first_name="Meryem", last_name="Alaoui", username="meryem.a")

    def _corps(self, fonction, *args):
        from unittest import mock
        from apps.crm.models import LeadActivity
        with mock.patch.object(LeadActivity.objects, 'create') as creer:
            fonction(*args)
        return creer.call_args.kwargs['body']

    def test_lignes_ecrites_par_activity(self):
        from types import SimpleNamespace as L
        from apps.crm import activity
        lead, user = L(company=None), self._user()
        for fonction, attendu in ((activity.log_creation, 'Lead créé par Meryem Alaoui'),
                                  (activity.log_archive, 'Lead archivé par Meryem Alaoui'),
                                  (activity.log_restore, 'Lead restauré par Meryem Alaoui')):
            self.assertEqual(self._corps(fonction, lead, user), attendu)

    def test_responsable_du_champ_owner(self):
        from apps.crm import activity
        self.assertEqual(activity._display(None, 'owner', self._user()), 'Meryem Alaoui')

    def test_assigner_lead_a_nomme_les_deux_responsables(self):
        from types import SimpleNamespace as U
        from unittest import mock
        from apps.crm import fiche_funnel
        from apps.crm.models import LeadActivity
        ancien = U(first_name="Sara", last_name="Idrissi", username="sara.i")
        lead = U(company=None, owner=ancien, save=lambda **kw: None)
        with mock.patch.object(fiche_funnel, '_resolve_owner', return_value=self._user()), \
                mock.patch.object(LeadActivity.objects, 'create') as creer:
            fiche_funnel.assigner_lead_a(lead, self._user(), 5)
        champs = creer.call_args.kwargs
        self.assertEqual((champs['old_value'], champs['new_value']), ('Sara Idrissi', 'Meryem Alaoui'))

    def test_noter_rdv_nomme_l_acteur(self):
        from types import SimpleNamespace as U
        from unittest import mock
        from apps.crm import visites_views
        with mock.patch.object(visites_views.activity, 'log_note') as note:
            visites_views._noter_rdv(U(), self._user(), 'RDV déplacé')
        self.assertEqual(note.call_args.args[2], 'RDV déplacé (par Meryem Alaoui).')

    def test_annulation_d_acceptation_nomme_l_acteur(self):
        from types import SimpleNamespace as U
        from unittest import mock
        from apps.crm import activity, receivers
        devis = U(company=U(), lead_id=3, client_id=None, pk=9, reference='DEV-1')
        with mock.patch('apps.ventes.selectors.devis_acceptes_actifs', return_value=[1]), \
                mock.patch.object(receivers.Lead, 'objects') as leads, \
                mock.patch('apps.crm.models.Parrainage.objects'), \
                mock.patch.object(activity, 'log_note') as note:
            leads.filter.return_value.first.return_value = U()
            receivers._defaire_acceptation_on_acceptation_annulee(None, devis, self._user())
        self.assertIn('annulée par Meryem Alaoui', note.call_args.args[2])
        self.assertNotIn('meryem.a', note.call_args.args[2])

    def test_nom_affichable_responsable(self):
        from apps.crm.serializers import nom_affichable_responsable
        self.assertEqual(nom_affichable_responsable(self._user()), 'Meryem Alaoui')
        self.assertIsNone(nom_affichable_responsable(None))


class TestLeadVersionDepassee(TestCase):
    """L5F-279 — le 409 d'un PATCH sur une version dépassée (refus NTPLT17,
    déjà en place) NOMME les champs envoyés qui diffèrent de la fiche."""

    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, SCOPE_SELF)
        self.company = make_company('l5f279-co', 'L5F279 Solaire')
        self.autre = make_company('l5f279-autre', 'L5F279 Voisine')
        self.resp = User.objects.create_user(
            username='l5f279-resp', password='x', role_legacy='responsable',
            company=self.company)
        sans_pii = Role.objects.create(
            company=self.company, nom='Sans PII', permissions=[
                p for p in COMMERCIAL_PERMISSIONS if p != 'client_pii_voir'])
        self.masque = User.objects.create_user(
            username='l5f279-masque', password='x', company=self.company,
            role=sans_pii)
        borne = Role.objects.create(
            company=self.company, nom='Portée propre',
            permissions=list(COMMERCIAL_PERMISSIONS) + [SCOPE_SELF])
        self.borne = User.objects.create_user(
            username='l5f279-borne', password='x', company=self.company,
            role=borne)
        self.lead = Lead.objects.create(
            company=self.company, nom='Verrou', ville='Oujda',
            telephone='+212662000111', owner=self.masque)
        self.url = f'/api/django/crm/leads/{self.lead.pk}/'

    def _api(self, user=None):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(user or self.resp)}'))
        return api

    def test_second_onglet_refuse_et_champs_nommes(self):
        premier, second = self._api(), self._api()
        v1 = premier.get(self.url).data['lock_version']
        v2 = second.get(self.url).data['lock_version']
        self.assertEqual(v1, v2)
        r = premier.patch(
            self.url, {'ville': 'Rabat', 'lock_version': v1}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        lignes = LeadActivity.objects.filter(lead=self.lead).count()
        r = second.patch(
            self.url, {'ville': 'Fès', 'nom': 'Verrou', 'lock_version': v2},
            format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.ville, 'Rabat')
        self.assertEqual(
            LeadActivity.objects.filter(lead=self.lead).count(), lignes)
        # ``nom`` est envoyé à sa valeur actuelle : il n'est pas listé.
        self.assertEqual(r.json()['champs_changes'], [{
            'champ': 'ville', 'libelle': libelle_champ_lead('ville'),
            'valeur_actuelle': 'Rabat'}])

    def test_409_nomme_le_champ_envoye_pas_celui_change_par_l_autre(self):
        """L5F-302 — A change la ville, B envoie un nouveau nom avec l'ancienne
        version : le 409 nomme le nom (envoyé), pas la ville (changée par A)."""
        collegue = User.objects.create_user(
            username='l5f302-collegue', password='x',
            role_legacy='responsable', company=self.company)
        premier, second = self._api(), self._api(collegue)
        v1 = premier.get(self.url).data['lock_version']
        v2 = second.get(self.url).data['lock_version']
        r = premier.patch(
            self.url, {'ville': 'Rabat', 'lock_version': v1}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = second.patch(
            self.url, {'nom': 'Renommé', 'lock_version': v2}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.json()['champs_changes'], [{
            'champ': 'nom', 'libelle': libelle_champ_lead('nom'),
            'valeur_actuelle': 'Verrou'}])
        self.lead.refresh_from_db()
        self.assertEqual((self.lead.nom, self.lead.ville), ('Verrou', 'Rabat'))

    def test_fiche_entiere_renvoyee_sur_version_depassee_409(self):
        """Un client renvoie TOUTE la fiche lue (clés en lecture seule et
        calculées comprises, dont ``avertissements``) avec une version
        dépassée : 409, et seuls des champs écrivables sont nommés."""
        Lead.objects.filter(pk=self.lead.pk).update(
            type_installation='residentiel', conso_mensuelle_kwh=100000,
            facture_hiver=500)
        api = self._api()
        corps = api.get(self.url).json()
        self.assertIn('avertissements', corps)
        autre = self._api().patch(self.url, {'ville': 'Rabat'}, format='json')
        self.assertEqual(autre.status_code, 200, autre.data)
        corps['ville'] = 'Fès'
        r = api.patch(self.url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()['code'], 'conflit_version')
        champs = [c['champ'] for c in r.json()['champs_changes']]
        self.assertIn('ville', champs)
        fields = LeadSerializer(Lead.objects.get(pk=self.lead.pk)).fields
        self.assertEqual(
            [c for c in champs if c not in fields or fields[c].read_only], [])

    def test_sans_version_accepte_et_la_version_monte(self):
        api = self._api()
        v0 = api.get(self.url).data['lock_version']
        r = api.patch(self.url, {'ville': 'Rabat'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.ville, 'Rabat')
        self.assertGreater(self.lead.lock_version, v0)
        # La version rendue est celle de la base (l'écran la renvoie telle
        # quelle), y compris après un changement d'étape et ses effets.
        r = api.patch(self.url, {'stage': stages.CONTACTED}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.lead.refresh_from_db()
        self.assertEqual(r.data['lock_version'], self.lead.lock_version)

    def test_budget_de_requetes_accepte_et_refuse(self):
        """L5F-279 — surcoût fixe du verrou sur un PATCH accepté, et plafond
        du refus 409."""
        jumeaux = [Lead.objects.create(
            company=self.company, nom='Jumeau', ville='Oujda',
            telephone=f'+21266200099{i}', owner=self.masque) for i in range(2)]
        api = self._api()
        # Amorçage : les caches de la première requête ne comptent pas.
        self.assertEqual(api.patch(
            self.url, {'ville': 'Taza'}, format='json').status_code, 200)

        def mesurer(lead, corps, attendu):
            with CaptureQueriesContext(connection) as ctx:
                r = api.patch(f'/api/django/crm/leads/{lead.pk}/', corps,
                              format='json')
            self.assertEqual(r.status_code, attendu, r.data)
            return len(ctx.captured_queries)

        sans = mesurer(jumeaux[0], {'ville': 'Rabat'}, 200)
        avec = mesurer(jumeaux[1], {
            'ville': 'Rabat',
            'lock_version': Lead.objects.get(pk=jumeaux[1].pk).lock_version,
        }, 200)
        refus = mesurer(jumeaux[1], {'ville': 'Fès', 'lock_version': 0}, 409)
        # La version coûte 4 requêtes, jamais davantage : sa lecture après
        # validation, puis point de sauvegarde, relecture verrouillée et
        # libération à l'écriture (``core.mixins``, commun à tout le dépôt).
        self.assertEqual(avec, sans + 4)
        self.assertLessEqual(refus, 20)  # 17 mesurées

    def test_compte_sans_pii_valeur_masquee(self):
        v0 = self.lead.lock_version
        self.lead.telephone = '+212662000222'
        self.lead.save()
        api = self._api(self.masque)
        rendus = []
        # Une supposition juste et une fausse donnent la même réponse.
        for essai in ('+212662000222', '+212662000333'):
            r = api.patch(
                self.url, {'telephone': essai, 'lock_version': v0},
                format='json')
            self.assertEqual(r.status_code, 409, r.data)
            self.assertNotIn('662000222', r.content.decode())
            rendus.append(r.json()['champs_changes'])
        self.assertEqual(rendus[0], rendus[1])
        self.assertEqual(rendus[0], [{
            'champ': 'telephone', 'libelle': libelle_champ_lead('telephone'),
            'valeur_actuelle': None}])

    def test_hors_societe_ou_hors_portee_404_jamais_409(self):
        etranger = Lead.objects.create(company=self.autre, nom='Ailleurs')
        etranger.save()
        corps = {'ville': 'Fès', 'lock_version': 0}
        r = self._api().patch(
            f'/api/django/crm/leads/{etranger.pk}/', corps, format='json')
        self.assertEqual(r.status_code, 404, r.data)
        self.lead.save()
        r = self._api(self.borne).patch(self.url, corps, format='json')
        self.assertEqual(r.status_code, 404, r.data)

    def test_deux_copies_perimees_ecrivent_la_meme_version(self):
        """L5F-282 — DÉFAUT CONNU, figé tel qu'il est, à ne pas prendre pour
        la règle : ``core.champs_plateforme.VerrouOptimisteMixin.save`` calcule
        la version depuis la copie EN MÉMOIRE. Deux copies lues à v écrivent
        toutes deux v+1. Inscrit au plan transverse ; quand ``core`` sera
        corrigé, attendre ``v + 2`` à la dernière assertion."""
        v = Lead.objects.get(pk=self.lead.pk).lock_version
        premiere = Lead.objects.get(pk=self.lead.pk)
        seconde = Lead.objects.get(pk=self.lead.pk)
        premiere.nom = 'Verrou bis'
        premiere.save(update_fields=['nom'])
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.lock_version, v + 1)
        seconde.ville = 'Rabat'
        seconde.save(update_fields=['ville'])
        self.lead.refresh_from_db()
        self.assertEqual((self.lead.nom, self.lead.ville), ('Verrou bis', 'Rabat'))
        self.assertEqual(self.lead.lock_version, v + 1)  # DÉFAUT : v + 2
