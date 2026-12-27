"""ADSDEEP57/58/59 — Tests des audiences Meta (aucun réseau réel).

Invariants prouvés :
  * consentement OFF par défaut ⇒ AUCUN envoi (57/58) ;
  * la PII brute (email/téléphone) n'apparaît JAMAIS dans un payload — seuls des
    hachés SHA-256 sont émis (57) ;
  * sessions ≤10 000 lignes/appel, ``usersreplace`` atomique (57) ;
  * seed ≥100 requis pour un lookalike, ratio MA 1-5 %, value-based (58) ;
  * audiences d'engagement = objets Meta-side, AUCUNE donnée CRM envoyée (59).

PUB58/59/60/61 — mêmes invariants pour les PREMIERS appelants production de
57/58 (boucles de croissance ERP : devis vu/jamais-ouvert, devis expiré,
cross-sell base installée, lookalike signatures réelles).
"""
import hashlib
import json
from decimal import Decimal
from urllib.parse import parse_qs

import httpx
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, override_settings

from authentication.models import Company
from apps.crm.models import Client, Lead
from apps.crm.services import creer_exemple
from apps.crm.stages import SIGNED
from apps.installations.models import Installation
from apps.ventes.models import Devis, ShareLink

from apps.adsengine import audiences as aud
from apps.adsengine import meta_client as mc


def _sha(value):
    return hashlib.sha256(value.encode()).hexdigest()


def _televerse(client):
    """ACRM72 — tout ce que ``add_users_to_audience`` a réellement reçu."""
    return json.dumps([k for (n, k) in client.calls
                       if n == 'add_users_to_audience'], default=str)


class RecordingClient:
    """Double du ``MetaClient`` qui ENREGISTRE chaque appel (aucun réseau).

    ``add_users_to_audience`` applique la même borne dure ≤10 000 que le vrai
    client (pour prouver que l'orchestrateur ne la franchit jamais)."""

    def __init__(self, *, page_id='PAGE1', ig_user_id='IG1'):
        self.calls = []
        self.page_id = page_id
        self.ig_user_id = ig_user_id
        self._next_id = 1000

    def _id(self):
        self._next_id += 1
        return str(self._next_id)

    def create_custom_audience(self, **kwargs):
        self.calls.append(('create_custom_audience', kwargs))
        return {'id': self._id()}

    def add_users_to_audience(self, **kwargs):
        if len(kwargs.get('data') or []) > mc.MetaClient.CUSTOM_AUDIENCE_MAX_USERS_PER_CALL:
            raise AssertionError('session > 10 000 franchie par l\'orchestrateur')
        self.calls.append(('add_users_to_audience', kwargs))
        return {'audience_id': kwargs.get('audience_id'),
                'num_received': len(kwargs.get('data') or [])}

    def delete_custom_audience(self, **kwargs):
        self.calls.append(('delete_custom_audience', kwargs))
        return {'success': True}

    def get_audience(self, audience_id, **kwargs):
        self.calls.append(('get_audience', {'audience_id': audience_id}))
        return {'id': audience_id, 'operation_status': {'code': 200},
                'delivery_status': {'code': 200},
                'approximate_count_lower_bound': 5000}

    def create_lookalike_audience(self, **kwargs):
        self.calls.append(('create_lookalike_audience', kwargs))
        return {'id': self._id()}

    def create_engagement_audience(self, **kwargs):
        self.calls.append(('create_engagement_audience', kwargs))
        return {'id': self._id()}

    def get_delivery_estimate(self, **kwargs):
        self.calls.append(('get_delivery_estimate', kwargs))
        return {'estimate_ready': True, 'estimate_dau': 12000,
                'estimate_mau_lower_bound': 300000}


class ExplodingClient:
    """Tout appel lève — prouve qu'une porte fermée ne touche jamais le réseau."""

    def __getattr__(self, name):
        def _boom(*a, **k):
            raise AssertionError(
                f'{name} appelé alors qu\'aucun réseau n\'est permis')
        return _boom


CONTACTS = [
    {'email': 'User@Example.COM ', 'telephone': '0600000001'},
    {'email': '', 'telephone': '+212600000002'},
    {'email': 'third@x.ma', 'telephone': ''},
    {'email': '', 'telephone': ''},  # ligne vide → ignorée
]


class Adsdeep57ConsentGateTests(SimpleTestCase):
    def test_consent_off_by_default_blocks_all_sends(self):
        """META_CUSTOM_AUDIENCE_CONSENT absent → OFF → aucun appel client."""
        summary = aud.sync_crm_custom_audience(
            company=None, name='Seed', contacts=CONTACTS,
            client=ExplodingClient())
        self.assertFalse(summary['configured'])
        self.assertEqual(summary['audience_id'], '')
        self.assertEqual(summary['sent'], 0)
        # Les compteurs de préviz sont calculés localement (3 lignes matchées).
        self.assertEqual(summary['matched_rows'], 3)
        self.assertIn('customaudiences/tos', summary['tos_url'])

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='0')
    def test_consent_explicit_off_blocks_all_sends(self):
        summary = aud.sync_crm_custom_audience(
            company=None, name='Seed', contacts=CONTACTS,
            client=ExplodingClient())
        self.assertFalse(summary['configured'])
        self.assertEqual(summary['sent'], 0)

    def test_delete_off_by_default_no_call(self):
        result = aud.delete_crm_custom_audience(
            company=None, audience_id='AUD1', client=ExplodingClient())
        self.assertFalse(result['configured'])
        self.assertFalse(result['deleted'])


@override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
class Adsdeep57UploadTests(SimpleTestCase):
    # test_no_connection_reports_cleanly résout le client via _client_for →
    # MetaConnection.objects (lecture DB) ; on l'autorise explicitement.
    databases = {'default'}

    def test_raw_pii_never_in_payload_only_hashes(self):
        client = RecordingClient()
        summary = aud.sync_crm_custom_audience(
            company=None, name='Seed', contacts=CONTACTS, client=client)
        self.assertTrue(summary['configured'])
        self.assertTrue(summary['audience_id'])
        self.assertEqual(summary['sent'], 3)

        # Sérialise TOUS les payloads add_users et vérifie l'absence de PII brute.
        add_calls = [k for (n, k) in client.calls if n == 'add_users_to_audience']
        blob = json.dumps([c for c in add_calls], default=str)
        for raw in ('User@Example.COM', 'user@example.com', '0600000001',
                    '212600000002', 'third@x.ma'):
            self.assertNotIn(raw, blob,
                             f'PII brute « {raw} » ne doit jamais figurer')
        # Les HACHÉS attendus, eux, sont bien présents.
        self.assertIn(_sha('user@example.com'), blob)
        self.assertIn(_sha('212600000001'), blob)
        self.assertIn(_sha('212600000002'), blob)
        self.assertIn(_sha('third@x.ma'), blob)

    def test_schema_is_email_phone(self):
        client = RecordingClient()
        aud.sync_crm_custom_audience(
            company=None, name='S', contacts=CONTACTS, client=client)
        add = next(k for (n, k) in client.calls if n == 'add_users_to_audience')
        self.assertEqual(add['schema'], ['EMAIL', 'PHONE'])

    def test_empty_field_is_blank_not_hash_of_empty(self):
        client = RecordingClient()
        aud.sync_crm_custom_audience(
            company=None, name='S',
            contacts=[{'email': '', 'telephone': '0600000001'}], client=client)
        add = next(k for (n, k) in client.calls if n == 'add_users_to_audience')
        row = add['data'][0]
        self.assertEqual(row[0], '')  # email vide → '' (jamais sha256(''))
        self.assertEqual(row[1], _sha('212600000001'))

    def test_sessions_capped_at_10000_and_atomic_replace(self):
        contacts = [{'email': f'u{i}@x.ma', 'telephone': ''}
                    for i in range(25000)]
        client = RecordingClient()
        summary = aud.sync_crm_custom_audience(
            company=None, name='Big', contacts=contacts, replace=True,
            client=client)
        self.assertEqual(summary['sessions'], 3)
        self.assertEqual(summary['sent'], 25000)
        add_calls = [k for (n, k) in client.calls if n == 'add_users_to_audience']
        self.assertEqual(len(add_calls), 3)
        sizes = [len(k['data']) for k in add_calls]
        self.assertEqual(sizes, [10000, 10000, 5000])
        for k in add_calls:
            self.assertLessEqual(len(k['data']),
                                 mc.MetaClient.CUSTOM_AUDIENCE_MAX_USERS_PER_CALL)
            self.assertTrue(k['replace'])  # usersreplace → remplacement atomique
        # Une seule session_id, dernier batch marqué.
        session_ids = {k['session']['session_id'] for k in add_calls}
        self.assertEqual(len(session_ids), 1)
        self.assertTrue(add_calls[-1]['session']['last_batch_flag'])
        self.assertFalse(add_calls[0]['session']['last_batch_flag'])

    def test_no_connection_reports_cleanly(self):
        # Flag ON mais aucun client résolu (pas de connexion) → pas d'exception.
        summary = aud.sync_crm_custom_audience(
            company=None, name='S', contacts=CONTACTS, client=None)
        self.assertTrue(summary['configured'])
        self.assertEqual(summary['error'], 'no_connection')

    def test_delete_on_calls_client(self):
        client = RecordingClient()
        result = aud.delete_crm_custom_audience(
            company=None, audience_id='AUD9', client=client)
        self.assertTrue(result['deleted'])
        self.assertEqual(client.calls[0][0], 'delete_custom_audience')


class Adsdeep58LookalikeTests(SimpleTestCase):
    def test_seed_off_by_default_no_send(self):
        summary = aud.create_lookalike_from_seed(
            company=None, name='LAL', origin_audience_id='SEED',
            seed_matched_count=500, client=ExplodingClient())
        self.assertFalse(summary['configured'])
        self.assertEqual(summary['audience_id'], '')

    def test_seed_below_100_refused_before_network(self):
        summary = aud.create_lookalike_from_seed(
            company=None, name='LAL', origin_audience_id='SEED',
            seed_matched_count=99, client=ExplodingClient())
        self.assertFalse(summary['seed_sufficient'])
        self.assertEqual(summary['error'], 'seed_too_small')
        self.assertEqual(summary['min_seed'], 100)

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_lookalike_created_with_ma_spec(self):
        client = RecordingClient()
        summary = aud.create_lookalike_from_seed(
            company=None, name='LAL', origin_audience_id='SEED',
            seed_matched_count=250, ratio=0.03, client=client)
        self.assertTrue(summary['configured'])
        self.assertTrue(summary['audience_id'])
        call = next(k for (n, k) in client.calls
                    if n == 'create_lookalike_audience')
        spec = call['lookalike_spec']
        self.assertEqual(spec['country'], 'MA')
        self.assertEqual(spec['ratio'], 0.03)
        self.assertEqual(spec['origin_audience_id'], 'SEED')
        self.assertNotIn('type', spec)  # non value-based

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_ratio_clamped_to_ma_range(self):
        client = RecordingClient()
        # 20 % demandé → borné à 5 % (plage MA 1-5 %).
        summary = aud.create_lookalike_from_seed(
            company=None, name='L', origin_audience_id='S',
            seed_matched_count=200, ratio=0.20, client=client)
        self.assertEqual(summary['ratio'], 0.05)
        # 0.2 % demandé → borné à 1 %.
        client2 = RecordingClient()
        s2 = aud.create_lookalike_from_seed(
            company=None, name='L', origin_audience_id='S',
            seed_matched_count=200, ratio=0.002, client=client2)
        self.assertEqual(s2['ratio'], 0.01)

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_value_based_uses_custom_ratio(self):
        client = RecordingClient()
        aud.create_lookalike_from_seed(
            company=None, name='L', origin_audience_id='S',
            seed_matched_count=200, value_based=True, client=client)
        call = next(k for (n, k) in client.calls
                    if n == 'create_lookalike_audience')
        self.assertEqual(call['lookalike_spec']['type'], 'custom_ratio')

    def test_delivery_status_gated_off(self):
        result = aud.lookalike_delivery_status(
            company=None, audience_id='LAL', client=ExplodingClient())
        self.assertFalse(result['configured'])

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_delivery_status_polls_and_reports_ready(self):
        client = RecordingClient()
        result = aud.lookalike_delivery_status(
            company=None, audience_id='LAL', client=client)
        self.assertTrue(result['configured'])
        self.assertTrue(result['ready'])
        self.assertEqual(result['approximate_count'], 5000)
        self.assertEqual(client.calls[0][0], 'get_audience')


class MetaClientAudienceTransportTests(SimpleTestCase):
    """Transport bas niveau : schéma/données correctes, edges users/usersreplace/
    DELETE, borne dure ≤10 000 AVANT tout réseau."""

    def _client(self, handler):
        transport = httpx.MockTransport(handler)
        return mc.MetaClient(
            access_token='tok', ad_account_id='act_1',
            http_client=httpx.Client(transport=transport),
            max_retries=0, backoff_base=0)

    def test_add_users_over_10000_raises_before_network(self):
        def handler(request):  # ne doit jamais être atteint
            raise AssertionError('réseau atteint malgré >10 000 lignes')
        client = self._client(handler)
        with self.assertRaises(mc.MetaError):
            client.add_users_to_audience(
                audience_id='A', schema=['EMAIL'],
                data=[['h']] * 10001)

    def test_usersreplace_edge_and_payload(self):
        captured = {}

        def handler(request):
            captured['request'] = request
            return httpx.Response(200, json={'num_received': 2})

        client = self._client(handler)
        client.add_users_to_audience(
            audience_id='AUD', schema=['EMAIL', 'PHONE'],
            data=[['e1', 'p1'], ['e2', 'p2']],
            session={'session_id': 7, 'batch_seq': 1, 'last_batch_flag': True},
            replace=True)
        req = captured['request']
        self.assertTrue(str(req.url).endswith('/AUD/usersreplace'))
        form = parse_qs(req.content.decode())
        payload = json.loads(form['payload'][0])
        self.assertEqual(payload['schema'], ['EMAIL', 'PHONE'])
        self.assertEqual(payload['data'], [['e1', 'p1'], ['e2', 'p2']])

    def test_users_add_edge(self):
        captured = {}

        def handler(request):
            captured['request'] = request
            return httpx.Response(200, json={})

        client = self._client(handler)
        client.add_users_to_audience(
            audience_id='AUD', schema=['EMAIL'], data=[['e1']], replace=False)
        self.assertTrue(str(captured['request'].url).endswith('/AUD/users'))

    def test_delete_uses_http_delete(self):
        captured = {}

        def handler(request):
            captured['request'] = request
            return httpx.Response(200, json={'success': True})

        client = self._client(handler)
        client.delete_custom_audience(audience_id='AUD')
        self.assertEqual(captured['request'].method, 'DELETE')
        self.assertTrue(str(captured['request'].url).endswith('/AUD'))


class Pub58DevisViewAudiencesTests(TestCase):
    """PUB58 — sync_devis_view_audiences : PREMIER appelant production
    d'ADSDEEP57, sur les 2 segments devis vu/jamais-ouvert (QJ1)."""

    def setUp(self):
        self.company = Company.objects.create(nom='PUB58 Audiences Co')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='X',
            email='x@example.ma', telephone='+212600000010')

    def _devis(self, ref, **kw):
        return Devis.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            taux_tva=Decimal('20'), statut=Devis.Statut.ENVOYE, **kw)

    def test_consent_off_no_network_at_all(self):
        self._devis('DEV-PUB58A')
        result = aud.sync_devis_view_audiences(
            self.company, client=ExplodingClient())
        self.assertFalse(result['jamais_ouvert']['configured'])
        self.assertFalse(result['ouvert_non_signe']['configured'])

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_consent_on_pushes_two_distinct_segments(self):
        never = self._devis('DEV-PUB58B')
        opened = self._devis('DEV-PUB58C')
        ShareLink.objects.create(
            company=self.company, devis=opened, view_count=2)
        client = RecordingClient()
        result = aud.sync_devis_view_audiences(self.company, client=client)
        self.assertEqual(result['jamais_ouvert']['name'], 'Devis jamais ouvert')
        self.assertEqual(result['jamais_ouvert']['matched_rows'], 1)
        self.assertEqual(result['ouvert_non_signe']['name'],
                         'Devis ouvert non signé')
        self.assertEqual(result['ouvert_non_signe']['matched_rows'], 1)
        self.assertTrue(result['jamais_ouvert']['audience_id'])
        self.assertTrue(result['ouvert_non_signe']['audience_id'])
        self.assertIsNotNone(never)

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_lead_oppose_exclu(self):
        """ACRM72 (D-ACRM-5) — le devis d'un lead « ne plus contacter »
        n'entre dans aucun panier ; le témoin, si."""
        oppose = Lead.objects.create(
            company=self.company, nom='Opposé', email='oppose58@example.ma',
            ne_plus_contacter=True)
        self._devis('DEV-PUB58-TEMOIN')
        self._devis('DEV-PUB58-OPPOSE', lead=oppose)
        client = RecordingClient()
        result = aud.sync_devis_view_audiences(self.company, client=client)
        self.assertEqual(result['jamais_ouvert']['matched_rows'], 1)
        self.assertNotIn(_sha('oppose58@example.ma'), _televerse(client))
        self.assertIn(_sha('x@example.ma'), _televerse(client))

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_fiche_exemple_absente(self):
        """PEM25 — devis d'essai ouvert puis expiré, fiche signée en canal
        Meta : la fiche n'entre dans aucune audience ; le témoin, si."""
        employe = get_user_model().objects.create_user(
            username='pem25', password='x', company=self.company,
            phone_number='+212661850999')
        fiche = creer_exemple(employe)[0]
        essai = 'essai25@example.ma'
        Client.all_objects.filter(pk=fiche.client_id).update(email=essai)
        Lead.all_objects.filter(pk=fiche.pk).update(
            email=essai, stage=SIGNED, canal=Lead.Canal.META_ADS)
        self._devis('DEV-PUB58-TEMOIN')
        for rang, statut in enumerate((Devis.Statut.ENVOYE,
                                       Devis.Statut.EXPIRE,
                                       Devis.Statut.ACCEPTE)):
            devis = Devis.all_objects.create(
                company=self.company, reference=f'EXEMPLE-{rang}',
                client_id=fiche.client_id, lead=fiche,
                taux_tva=Decimal('20'), statut=statut)
            ShareLink.objects.create(
                company=self.company, devis=devis, view_count=2)
        client = RecordingClient()
        vus = aud.sync_devis_view_audiences(self.company, client=client)
        self.assertEqual(vus['jamais_ouvert']['matched_rows'], 1)
        self.assertEqual(vus['ouvert_non_signe']['matched_rows'], 0)
        aud.sync_expired_devis_audience(self.company, client=client)
        aud.sync_installed_base_upsell_audiences(self.company, client=client)
        aud.build_signed_customers_lookalike(self.company, client=client)
        envoye = _televerse(client)
        self.assertIn(_sha('x@example.ma'), envoye)
        for brut in (essai, '212661850999'):
            self.assertNotIn(_sha(brut), envoye)


class Pub59ExpiredDevisAudienceTests(TestCase):
    """PUB59 — sync_expired_devis_audience : angle « devis expiré », avec
    exclusion des clients déjà signés PAR AILLEURS."""

    def setUp(self):
        self.company = Company.objects.create(nom='PUB59 Co')
        self.client_expired = Client.objects.create(
            company=self.company, nom='Expiré', prenom='Client',
            email='expire@example.ma', telephone='+212600000020')
        self.client_signed = Client.objects.create(
            company=self.company, nom='Signé', prenom='Ailleurs',
            email='signe@example.ma', telephone='+212600000021')

    def test_consent_off_no_network(self):
        Devis.objects.create(
            company=self.company, reference='DEV-PUB59A',
            client=self.client_expired, taux_tva=Decimal('20'),
            statut=Devis.Statut.EXPIRE)
        result = aud.sync_expired_devis_audience(
            self.company, client=ExplodingClient())
        self.assertFalse(result['configured'])

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_signed_elsewhere_excluded(self):
        Devis.objects.create(
            company=self.company, reference='DEV-PUB59B',
            client=self.client_expired, taux_tva=Decimal('20'),
            statut=Devis.Statut.EXPIRE)
        Devis.objects.create(
            company=self.company, reference='DEV-PUB59C',
            client=self.client_signed, taux_tva=Decimal('20'),
            statut=Devis.Statut.EXPIRE)
        Devis.objects.create(
            company=self.company, reference='DEV-PUB59D',
            client=self.client_signed, taux_tva=Decimal('20'),
            statut=Devis.Statut.ACCEPTE)
        client = RecordingClient()
        result = aud.sync_expired_devis_audience(self.company, client=client)
        self.assertEqual(result['name'], 'Devis expiré')
        self.assertEqual(result['matched_rows'], 1)  # seul le client_expired

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_client_oppose_exclu(self):
        """ACRM72 — un client rattaché à un lead « ne plus contacter » sort
        de l'audience « devis expiré » ; le témoin y reste."""
        oppose = Client.objects.create(
            company=self.company, nom='Opposé', prenom='Client',
            email='oppose59@example.ma', telephone='+212600000022')
        Lead.objects.create(company=self.company, nom='Opposé',
                            client=oppose, ne_plus_contacter=True)
        for ref, cli in (('DEV-PUB59-TEMOIN', self.client_expired),
                         ('DEV-PUB59-OPPOSE', oppose)):
            Devis.objects.create(
                company=self.company, reference=ref, client=cli,
                taux_tva=Decimal('20'), statut=Devis.Statut.EXPIRE)
        client = RecordingClient()
        result = aud.sync_expired_devis_audience(self.company, client=client)
        self.assertEqual(result['matched_rows'], 1)
        self.assertNotIn(_sha('oppose59@example.ma'), _televerse(client))
        self.assertIn(_sha('expire@example.ma'), _televerse(client))


class Pub60UpsellAudiencesTests(TestCase):
    """PUB60 — sync_installed_base_upsell_audiences : cross-sell entretien
    (sans contrat sav actif) + batterie (devis d'origine sans_batterie)."""

    def setUp(self):
        self.company = Company.objects.create(nom='PUB60 Co')

    def _signed_client(self, nom, *, option_acceptee=''):
        client = Client.objects.create(
            company=self.company, nom=nom, prenom='C',
            email=f'{nom.lower()}@example.ma', telephone='+212600000030')
        Devis.objects.create(
            company=self.company, reference=f'DEV-PUB60-{nom}',
            client=client, taux_tva=Decimal('20'),
            statut=Devis.Statut.ACCEPTE, option_acceptee=option_acceptee)
        return client

    def test_consent_off_no_network(self):
        self._signed_client('SansTout')
        result = aud.sync_installed_base_upsell_audiences(
            self.company, client=ExplodingClient())
        self.assertFalse(result['entretien']['configured'])
        self.assertFalse(result['batterie']['configured'])

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_without_contract_and_without_battery_both_segmented(self):
        self._signed_client('SansRien')
        avec_batterie = self._signed_client(
            'AvecBatterie', option_acceptee=Devis.OptionAcceptee.AVEC_BATTERIE)
        from django.utils import timezone

        from apps.sav.models import ContratMaintenance
        ContratMaintenance.objects.create(
            company=self.company, client=avec_batterie,
            date_debut=timezone.now().date(), actif=True)

        client = RecordingClient()
        result = aud.sync_installed_base_upsell_audiences(
            self.company, client=client)
        # sans_contrat : seul 'SansRien' n'a pas de ContratMaintenance actif.
        self.assertEqual(result['entretien']['matched_rows'], 1)
        # sans_batterie : seul 'SansRien' (option_acceptee='') qualifie.
        self.assertEqual(result['batterie']['matched_rows'], 1)

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_client_oppose_exclu(self):
        """ACRM72 — un client signé rattaché à un lead « ne plus contacter »
        sort des DEUX paniers du cross-sell ; le témoin y reste."""
        self._signed_client('Temoin')
        oppose = self._signed_client('Oppose')
        Lead.objects.create(company=self.company, nom='Opposé',
                            client=oppose, ne_plus_contacter=True)
        client = RecordingClient()
        result = aud.sync_installed_base_upsell_audiences(
            self.company, client=client)
        self.assertEqual(result['entretien']['matched_rows'], 1)
        self.assertEqual(result['batterie']['matched_rows'], 1)
        self.assertNotIn(_sha('oppose@example.ma'), _televerse(client))
        self.assertIn(_sha('temoin@example.ma'), _televerse(client))


class Pub61SignedLookalikeTests(TestCase):
    """PUB61 — build_signed_customers_lookalike : graine « signatures
    réelles » (leads SIGNÉS ERP) + lookalike dérivé, dégradation propre <100."""

    def setUp(self):
        self.company = Company.objects.create(nom='PUB61 Co')

    def _signed_leads(self, n):
        from apps.crm.stages import SIGNED
        for i in range(n):
            Lead.objects.create(
                company=self.company, nom=f'Lead{i}', stage=SIGNED,
                email=f'lead{i}@example.ma', telephone=f'+21260000{i:04d}')

    def test_seed_below_100_no_lookalike_call(self):
        self._signed_leads(5)
        client = RecordingClient()
        with override_settings(META_CUSTOM_AUDIENCE_CONSENT='1'):
            result = aud.build_signed_customers_lookalike(
                self.company, client=client)
        self.assertTrue(result['seed_insufficient'])
        self.assertIsNone(result['lookalike'])
        self.assertFalse(
            any(name == 'create_lookalike_audience' for name, _ in client.calls))

    @override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
    def test_seed_above_100_derives_lookalike(self):
        self._signed_leads(120)
        client = RecordingClient()
        result = aud.build_signed_customers_lookalike(
            self.company, client=client)
        self.assertFalse(result['seed_insufficient'])
        self.assertIsNotNone(result['lookalike'])
        self.assertTrue(result['lookalike']['audience_id'])
        self.assertTrue(
            any(name == 'create_lookalike_audience' for name, _ in client.calls))

    def test_consent_off_no_network_regardless_of_seed_size(self):
        self._signed_leads(150)
        result = aud.build_signed_customers_lookalike(
            self.company, client=ExplodingClient())
        self.assertFalse(result['seed']['configured'])
        self.assertIsNone(result['lookalike'])


class Pub66GeoHaloTests(TestCase):
    """PUB66 — fresh_installation_geo_halos : halo géo pur (aucune donnée
    client), targeting_spec borné 500 m-2 km."""

    def setUp(self):
        self.company = Company.objects.create(nom='PUB66 Audiences Co')
        self.client_obj = Client.objects.create(
            company=self.company, nom='C', prenom='PUB66')

    def test_no_fresh_installation_empty_list(self):
        self.assertEqual(aud.fresh_installation_geo_halos(self.company), [])

    def test_halo_built_for_fresh_installation_with_gps(self):
        Installation.objects.create(
            company=self.company, reference='CHT-AUD66-01',
            client=self.client_obj, gps_lat='33.573100', gps_lng='-7.589800')
        halos = aud.fresh_installation_geo_halos(self.company)
        self.assertEqual(len(halos), 1)
        spec = halos[0]['targeting_spec']
        loc = spec['geo_locations']['custom_locations'][0]
        self.assertEqual(loc['latitude'], 33.5731)
        self.assertEqual(loc['radius'], aud.GEO_HALO_DEFAULT_RADIUS_KM)
        self.assertIn('halo géo', halos[0]['reason_fr'])

    def test_radius_clamped_to_ma_range(self):
        Installation.objects.create(
            company=self.company, reference='CHT-AUD66-02',
            client=self.client_obj, gps_lat='34.020000', gps_lng='-6.841600')
        halos = aud.fresh_installation_geo_halos(self.company, radius_km=10)
        loc = halos[0]['targeting_spec']['geo_locations']['custom_locations'][0]
        self.assertEqual(loc['radius'], aud.GEO_HALO_MAX_RADIUS_KM)

    def test_no_client_data_in_targeting_spec(self):
        Installation.objects.create(
            company=self.company, reference='CHT-AUD66-03',
            client=self.client_obj, gps_lat='31.629500', gps_lng='-8.008900')
        halos = aud.fresh_installation_geo_halos(self.company)
        self.assertEqual(
            set(halos[0]['targeting_spec'].keys()), {'geo_locations'})
        # Classe #69 — un garde anti-fuite par SOUS-CHAINE de chiffres nus est
        # un faux positif garanti : sous --parallel, le pk client redevient
        # petit (« 2 ») et se retrouve DANS la latitude « 31.6295 ». On borne
        # la spec a sa forme structurelle : uniquement des cles geo connues et
        # des VALEURS exactes jamais egales a un identifiant client.
        loc = halos[0]['targeting_spec']['geo_locations']['custom_locations'][0]
        self.assertEqual(
            set(loc.keys()),
            {'latitude', 'longitude', 'radius', 'distance_unit'})
        for valeur in loc.values():
            self.assertNotEqual(str(valeur), str(self.client_obj.pk))
            self.assertNotEqual(str(valeur), str(self.client_obj.nom))
