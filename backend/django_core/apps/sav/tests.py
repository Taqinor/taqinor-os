"""
Tests du module Après-vente — parc d'équipements & tickets SAV (2026-06-13).

Couvre :
  * calcul des dates de fin de garantie (= date_pose + Produit.garantie_mois ;
    vide quand la durée n'est pas renseignée) ;
  * filtres du parc global (par modèle, par état de garantie, expirant ≤ 90 j)
    et tri par date de fin de garantie ;
  * la garantie d'un ticket reflète l'équipement lié (sinon valeur manuelle) ;
  * un changement de statut écrit une ligne de chatter et refuse les statuts
    hors liste ;
  * lier une intervention à un ticket marche et ne casse pas le lien
    chantier→intervention existant ;
  * isolation par société sur tous les nouveaux modèles ;
  * numérotation de référence via l'utilitaire (SAV-AAAAMM-NNNN) ;
  * habilitations (equipement_voir/gerer, sav_voir/gerer).

Run :
    docker compose exec django_core python manage.py test apps.sav -v 2
"""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.roles.models import Role
from apps.crm.models import Client
from apps.stock.models import Produit
from apps.installations.models import Installation
from apps.sav.models import Equipement, Ticket, TicketActivity, ContratMaintenance
from apps.sav.dateutils import add_months
from apps.sav.tests_ydocf1 import MOTIFS

User = get_user_model()


def make_company(slug='sav-co', nom='Sav Co'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def ids_of(resp):
    data = resp.data
    rows = data['results'] if isinstance(data, dict) and 'results' in data else data
    return [x['id'] for x in rows]


def make_produit(company, nom='Onduleur X', sku='OND-X', marque='Huawei',
                 garantie_mois=None, garantie_production_mois=None):
    return Produit.objects.create(
        company=company, nom=nom, sku=sku, marque=marque,
        prix_achat=Decimal('100'), prix_vente=Decimal('200'),
        garantie_mois=garantie_mois,
        garantie_production_mois=garantie_production_mois)


def make_installation(company, ref='CHT-T-1'):
    client = Client.objects.create(
        company=company, nom='Client', prenom='Test',
        email=f'c-{company.id}-{ref}@example.invalid')
    inst = Installation.objects.create(
        company=company, reference=ref, client=client)
    return inst, client


class TestWarrantyComputation(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='sav_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.inst, self.client_obj = make_installation(self.company)

    def _create_equip(self, produit, date_pose):
        return self.api.post('/api/django/sav/equipements/', {
            'produit': produit.id, 'installation': self.inst.id,
            'numero_serie': 'SN-1', 'date_pose': date_pose,
        }, format='json')

    def test_fin_garantie_computes_from_garantie_mois(self):
        produit = make_produit(self.company, garantie_mois=120,
                               garantie_production_mois=300)
        r = self._create_equip(produit, '2020-01-15')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['date_fin_garantie'], '2030-01-15')
        self.assertEqual(r.data['date_fin_garantie_production'], '2045-01-15')

    def test_fin_garantie_empty_when_duration_unset(self):
        produit = make_produit(self.company, sku='OND-NOGAR', garantie_mois=None)
        r = self._create_equip(produit, '2020-01-15')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIsNone(r.data['date_fin_garantie'])
        # ASAV44 — l'état se juge sur la garantie EFFECTIVE : sans durée
        # constructeur, la garantie légale (24 mois, loi 31-08) fait foi ;
        # posé en 2020 elle est échue.
        self.assertEqual(r.data['garantie_etat'], 'hors_garantie')

    def test_fin_garantie_empty_when_no_pose_date(self):
        produit = make_produit(self.company, sku='OND-NODATE', garantie_mois=120)
        r = self.api.post('/api/django/sav/equipements/', {
            'produit': produit.id, 'installation': self.inst.id,
            'numero_serie': 'SN-2',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIsNone(r.data['date_fin_garantie'])

    def test_add_months_clamps_end_of_month(self):
        self.assertEqual(add_months(date(2021, 1, 31), 1), date(2021, 2, 28))
        self.assertEqual(add_months(date(2020, 1, 31), 1), date(2020, 2, 29))
        self.assertEqual(add_months(date(2020, 1, 15), 12), date(2021, 1, 15))


class TestEquipementFilters(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='sav_admin2', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.inst, _ = make_installation(self.company)
        self.prod_a = make_produit(self.company, nom='Onduleur A', sku='A',
                                   marque='Huawei')
        self.prod_b = make_produit(self.company, nom='Panneau B', sku='B',
                                   marque='Canadian')
        today = timezone.localdate()
        # 4 états de garantie distincts (date posée directement sur la colonne).
        self.sous = Equipement.objects.create(
            company=self.company, produit=self.prod_a, installation=self.inst,
            numero_serie='SOUS', date_fin_garantie=today + timedelta(days=300))
        self.expire = Equipement.objects.create(
            company=self.company, produit=self.prod_a, installation=self.inst,
            numero_serie='EXP', date_fin_garantie=today + timedelta(days=30))
        self.hors = Equipement.objects.create(
            company=self.company, produit=self.prod_b, installation=self.inst,
            numero_serie='HORS', date_fin_garantie=today - timedelta(days=10))
        self.vide = Equipement.objects.create(
            company=self.company, produit=self.prod_b, installation=self.inst,
            numero_serie='VIDE', date_fin_garantie=None)

    def test_filter_by_model(self):
        r = self.api.get('/api/django/sav/equipements/',
                         {'produit': self.prod_a.id})
        got = set(ids_of(r))
        self.assertEqual(got, {self.sous.id, self.expire.id})

    def test_filtres_identifiants_bornes_publiees(self):
        # CI #956 (fuzz « rejected schema-compliant ») : le schéma publie les
        # bornes 1..ID_MAX que `entier_param` applique — même verdict des deux
        # côtés (0, négatif, non entier → 400 nommé ; vide → ignoré).
        from apps.sav.query_params import ENTIER_ID, ID_MAX
        self.assertEqual(ENTIER_ID, {'oneOf': [
            {'type': 'integer', 'minimum': 1, 'maximum': ID_MAX},
            {'type': 'string', 'enum': ['']}]})
        for nom in ('produit', 'installation', 'client', 'categorie'):
            for brut in ('0', '-1', 'abc', '99999999999'):
                r = self.api.get('/api/django/sav/equipements/', {nom: brut})
                self.assertEqual(r.status_code, 400, (nom, brut, r.data))
                self.assertIn(nom, r.data)
        r = self.api.get('/api/django/sav/equipements/',
                         {'produit': '', 'client': ''})
        self.assertEqual(r.status_code, 200, r.data)
        # api-fuzz-full : un paramètre RÉPÉTÉ (tableau) est refusé en 400.
        r = self.api.get('/api/django/sav/equipements/?produit=1&produit=2')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('produit', r.data)

    def test_filter_by_marque(self):
        r = self.api.get('/api/django/sav/equipements/', {'marque': 'Canadian'})
        self.assertEqual(set(ids_of(r)), {self.hors.id, self.vide.id})

    def test_filter_expiring_soon(self):
        r = self.api.get('/api/django/sav/equipements/',
                         {'garantie': 'expire_bientot'})
        self.assertEqual(set(ids_of(r)), {self.expire.id})

    def test_filter_warranty_states(self):
        for etat, expected in [
            ('sous_garantie', {self.sous.id}),
            ('hors_garantie', {self.hors.id}),
            ('non_renseignee', {self.vide.id}),
        ]:
            r = self.api.get('/api/django/sav/equipements/', {'garantie': etat})
            self.assertEqual(set(ids_of(r)), expected, etat)

    def test_garantie_hors_enumeration_400(self):
        # CI #997 api-fuzz (2e passe) : `?garantie=AAA` (énumération publiée)
        # rendait la liste non filtrée en 200 ; il est refusé en nommant le
        # paramètre, et les cinq valeurs publiées restent acceptées.
        r = self.api.get('/api/django/sav/equipements/', {'garantie': 'AAA'})
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('garantie', r.data)
        r = self.api.get('/api/django/sav/equipements/',
                         {'garantie': 'legale_uniquement'})
        self.assertEqual(r.status_code, 200, r.data)

    def test_sort_by_fin_garantie(self):
        r = self.api.get('/api/django/sav/equipements/',
                         {'ordering': 'date_fin_garantie'})
        # Les vides (NULL) en premier sous tri ascendant Postgres, puis dates.
        ordered = [x['numero_serie'] for x in ids_payload(r)]
        # On vérifie l'ordre relatif des dates non nulles.
        non_null = [s for s in ordered if s != 'VIDE']
        self.assertEqual(non_null, ['HORS', 'EXP', 'SOUS'])


def ids_payload(resp):
    data = resp.data
    return data['results'] if isinstance(data, dict) and 'results' in data else data


class TestSerieUnicite(TestCase):
    """L636 — unicité du n° de série par société (les vides sont permis).

    Deux équipements à n° de série non vide identique dans une même société
    sont refusés (message FR clair) ; les séries vides ne déclenchent rien et
    une autre société peut réutiliser la même série."""

    def setUp(self):
        self.company = make_company(slug='sav-serie', nom='Serie Co')
        self.user = User.objects.create_user(
            username='sav_serie', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.inst, _ = make_installation(self.company, ref='CHT-SERIE')
        self.produit = make_produit(self.company, sku='OND-SERIE')

    def _create(self, numero_serie):
        body = {'produit': self.produit.id, 'installation': self.inst.id}
        if numero_serie is not None:
            body['numero_serie'] = numero_serie
        return self.api.post('/api/django/sav/equipements/', body,
                             format='json')

    def test_duplicate_serial_rejected(self):
        r1 = self._create('SN-DUP')
        self.assertEqual(r1.status_code, 201, r1.data)
        r2 = self._create('SN-DUP')
        # ENF11 (api-fuzz-full) : doublon = refus d'état, 409.
        self.assertEqual(r2.status_code, 409, r2.data)
        self.assertIn('numero_serie', r2.data)

    def test_blank_serials_allowed(self):
        # Plusieurs équipements sans série : aucune collision.
        r1 = self._create('')
        r2 = self._create('')
        r3 = self._create(None)
        self.assertEqual(
            [r1.status_code, r2.status_code, r3.status_code], [201, 201, 201])

    def test_other_company_can_reuse_serial(self):
        self._create('SN-SHARED')
        other = make_company(slug='sav-serie-2', nom='Serie Co 2')
        ouser = User.objects.create_user(
            username='sav_serie2', password='x', role_legacy='admin',
            company=other)
        oapi = auth(ouser)
        oinst, _ = make_installation(other, ref='CHT-SERIE-2')
        oprod = make_produit(other, sku='OND-SERIE-2')
        r = oapi.post('/api/django/sav/equipements/', {
            'produit': oprod.id, 'installation': oinst.id,
            'numero_serie': 'SN-SHARED'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_update_keeps_own_serial(self):
        # Mettre à jour un équipement sans changer sa série ne se rejette pas.
        r = self._create('SN-KEEP')
        eid = r.data['id']
        r2 = self.api.patch(f'/api/django/sav/equipements/{eid}/',
                            {'numero_serie': 'SN-KEEP', 'statut': 'hors_service'},
                            format='json')
        self.assertEqual(r2.status_code, 200, r2.data)

    def test_update_to_existing_serial_rejected(self):
        self._create('SN-A')
        second = self._create('SN-B')
        sid = second.data['id']
        r = self.api.patch(f'/api/django/sav/equipements/{sid}/',
                           {'numero_serie': 'SN-A'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('numero_serie', r.data)

    def test_numero_serie_nul_publie(self):
        """api-fuzz-full 27/10 (ENF11) — PATCH ``numero_serie: "4\\u0000"``
        était « conforme » (aucun motif publié) puis refusé 400 : le motif
        « sans NUL » est désormais PUBLIÉ ; le refus reste un 400 nommé."""
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator
        from core.champs_stricts import MOTIF_SANS_NUL
        from apps.sav import urls as sav_urls
        schema = SchemaGenerator(patterns=[
            path('api/django/sav/', include(sav_urls)),
        ]).get_schema(request=None, public=True)
        props = schema['components']['schemas']['PatchedEquipementRequest'][
            'properties']
        # Motif porté par le champ lui-même ou par une variante ``oneOf`` /
        # ``anyOf`` (champ vide-ou-texte) selon la version de drf-spectacular.
        champ = props['numero_serie']
        motifs = [champ.get('pattern')] + [
            variante.get('pattern')
            for variante in champ.get('oneOf', []) + champ.get('anyOf', [])]
        self.assertIn(MOTIF_SANS_NUL, motifs)
        eid = self._create('SN-NUL').data['id']
        r = self.api.patch(f'/api/django/sav/equipements/{eid}/',
                           {'numero_serie': '4\x00'}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('numero_serie', r.data)


class TestEquipementDetailFields(TestCase):
    """L624/L629/L632 — champs de détail exposés par le serializer :
    nb_tickets_ouverts, remplace_par_ticket_reference, created_by_nom."""

    def setUp(self):
        self.company = make_company(slug='sav-detail', nom='Detail Co')
        self.user = User.objects.create_user(
            username='sav_detail', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.inst, self.client_obj = make_installation(
            self.company, ref='CHT-DETAIL')
        self.produit = make_produit(self.company, sku='OND-DETAIL')
        self.eq = Equipement.objects.create(
            company=self.company, produit=self.produit, installation=self.inst,
            numero_serie='EQ-DETAIL', created_by=self.user)

    def test_nb_tickets_ouverts_counts_open_only(self):
        # Deux tickets ouverts + un clôturé + un annulé : seul 2 comptent.
        Ticket.objects.create(
            company=self.company, reference='SAV-D-1', client=self.client_obj,
            installation=self.inst, equipement=self.eq, statut='nouveau')
        Ticket.objects.create(
            company=self.company, reference='SAV-D-2', client=self.client_obj,
            installation=self.inst, equipement=self.eq, statut='en_cours')
        Ticket.objects.create(
            company=self.company, reference='SAV-D-3', client=self.client_obj,
            installation=self.inst, equipement=self.eq, statut='cloture')
        Ticket.objects.create(
            company=self.company, reference='SAV-D-4', client=self.client_obj,
            installation=self.inst, equipement=self.eq, statut='nouveau',
            annule=True)
        r = self.api.get(f'/api/django/sav/equipements/{self.eq.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['nb_tickets_ouverts'], 2)
        self.assertEqual(r.data['created_by_nom'], 'sav_detail')

    def test_remplace_par_ticket_reference_surfaced(self):
        tk = Ticket.objects.create(
            company=self.company, reference='SAV-RMP-9', client=self.client_obj,
            installation=self.inst)
        self.eq.statut = 'remplace'
        self.eq.remplace_par_ticket = tk
        self.eq.save(update_fields=['statut', 'remplace_par_ticket'])
        r = self.api.get(f'/api/django/sav/equipements/{self.eq.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['remplace_par_ticket_reference'], 'SAV-RMP-9')


class TestTicketWarrantyAndChatter(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='sav_admin3', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.inst, self.client_obj = make_installation(self.company)
        self.produit = make_produit(self.company, garantie_mois=120)
        today = timezone.localdate()
        self.eq_sous = Equipement.objects.create(
            company=self.company, produit=self.produit, installation=self.inst,
            numero_serie='EQ-SOUS', date_fin_garantie=today + timedelta(days=400))
        self.eq_hors = Equipement.objects.create(
            company=self.company, produit=self.produit, installation=self.inst,
            numero_serie='EQ-HORS', date_fin_garantie=today - timedelta(days=400))

    def _open_ticket(self, **extra):
        body = {
            'client': self.client_obj.id, 'installation': self.inst.id,
            'type': 'correctif', 'description': 'Panne onduleur',
        }
        body.update(extra)
        return self.api.post('/api/django/sav/tickets/', body, format='json')

    def test_reference_uses_utility(self):
        r = self._open_ticket()
        self.assertEqual(r.status_code, 201, r.data)
        prefix = 'SAV-' + timezone.now().strftime('%Y%m')
        self.assertTrue(r.data['reference'].startswith(prefix), r.data['reference'])

    def test_sous_garantie_from_linked_equipment(self):
        r = self._open_ticket(equipement=self.eq_sous.id)
        self.assertEqual(r.data['sous_garantie_effectif'], 'oui', r.data)
        r2 = self._open_ticket(equipement=self.eq_hors.id)
        self.assertEqual(r2.data['sous_garantie_effectif'], 'non', r2.data)

    def test_sous_garantie_manual_without_equipment(self):
        r = self._open_ticket(sous_garantie='a_determiner')
        self.assertEqual(r.data['sous_garantie_effectif'], 'a_determiner', r.data)
        tid = r.data['id']
        r2 = self.api.patch(f'/api/django/sav/tickets/{tid}/',
                            {'sous_garantie': 'oui'}, format='json')
        self.assertEqual(r2.data['sous_garantie_effectif'], 'oui', r2.data)

    def test_status_change_logs_chatter(self):
        # YDOCF1 — la transition passe désormais par l'action guardée dédiée.
        tid = self._open_ticket().data['id']
        r = self.api.post(f'/api/django/sav/tickets/{tid}/demarrer/',
                          {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        acts = TicketActivity.objects.filter(ticket_id=tid, kind='modification',
                                             field='statut')
        self.assertEqual(acts.count(), 1)
        self.assertEqual(acts.first().old_value, 'Nouveau')
        self.assertEqual(acts.first().new_value, 'En cours')
        self.assertEqual(acts.first().user_id, self.user.id)

    def test_status_not_editable_via_direct_patch(self):
        # YDOCF1 — `statut` est read-only : un PATCH direct est silencieusement
        # ignoré (statut inchangé), contrairement à avant YDOCF1.
        tid = self._open_ticket().data['id']
        r = self.api.patch(f'/api/django/sav/tickets/{tid}/',
                           {'statut': 'en_cours'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'nouveau')

    def test_illegal_status_jump_rejected(self):
        # YDOCF1 — un saut NOUVEAU → CLOTURE (hors graphe) est refusé (409, conflit d'état).
        tid = self._open_ticket().data['id']
        r = self.api.post(f'/api/django/sav/tickets/{tid}/cloturer/',
                          {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_default_list_shows_open_only(self):
        open_id = self._open_ticket().data['id']
        # ASAV23 — un second ticket identique dans les 60 s = doublon (409) :
        # description distincte, c'est une autre demande.
        closed_id = self._open_ticket(
            description='Panne compteur').data['id']
        self.api.post(f'/api/django/sav/tickets/{closed_id}/demarrer/',
                      {}, format='json')
        self.api.post(f'/api/django/sav/tickets/{closed_id}/resoudre/',
                      MOTIFS, format='json')
        self.api.post(f'/api/django/sav/tickets/{closed_id}/cloturer/',
                      {}, format='json')
        r = self.api.get('/api/django/sav/tickets/')
        got = set(ids_of(r))
        self.assertIn(open_id, got)
        self.assertNotIn(closed_id, got)
        r_all = self.api.get('/api/django/sav/tickets/', {'ouvert': 'tous'})
        self.assertIn(closed_id, set(ids_of(r_all)))

    def test_annuler_is_flag_with_reason(self):
        tid = self._open_ticket().data['id']
        r = self.api.post(f'/api/django/sav/tickets/{tid}/annuler/',
                          {'motif': 'Doublon'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['annule'])
        self.assertEqual(r.data['motif_annulation'], 'Doublon')
        self.assertTrue(Ticket.objects.filter(pk=tid).exists())

    def test_annuler_corps_mal_forme_400_pas_500(self):
        tid = self._open_ticket().data['id']
        for corps in ([], {'motif': 5}):
            r = self.api.post(f'/api/django/sav/tickets/{tid}/annuler/',
                              corps, format='json')
            self.assertEqual(r.status_code, 400, (corps, r.data))
        self.assertFalse(Ticket.objects.get(pk=tid).annule)


class TestTicketDescriptionObligatoire(TestCase):
    """T4-V1-008 — un ticket ne s'ouvre pas sans description du problème : le
    bouton du chantier créait un ticket vide (POST 201, description null)."""

    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='sav_desc', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.inst, self.client_obj = make_installation(
            self.company, ref='CHT-DESC')

    def _creer(self, **extra):
        body = {'client': self.client_obj.id, 'installation': self.inst.id,
                'type': 'correctif'}
        body.update(extra)
        return self.api.post('/api/django/sav/tickets/', body, format='json')

    def test_sans_description_refuse_en_francais(self):
        for corps in ({}, {'description': ''}, {'description': '   '},
                      {'description': None}):
            r = self._creer(**corps)
            self.assertEqual(r.status_code, 400, (corps, r.data))
            self.assertIn('Décrivez le problème', str(r.data['description']))
        self.assertFalse(Ticket.objects.filter(installation=self.inst).exists())

    def test_avec_description_cree(self):
        r = self._creer(description='Onduleur en défaut')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['description'], 'Onduleur en défaut')

    def test_ancien_ticket_sans_description_reste_modifiable(self):
        ancien = Ticket.objects.create(
            company=self.company, reference='SAV-DESC-1',
            client=self.client_obj, installation=self.inst)
        r = self.api.patch(f'/api/django/sav/tickets/{ancien.pk}/',
                           {'priorite': 'haute'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        # Servi en texte (jamais null) : le schéma publié n'est pas nullable.
        self.assertEqual(r.data['description'], '')

    def test_fiche_ancien_ticket_sans_description_enregistre(self):
        """Relecture B1 — la charge RÉELLE du bouton « Mettre à jour » de la
        fiche (description non touchée → clé absente) passe sur un ancien
        ticket sans description."""
        ancien = Ticket.objects.create(
            company=self.company, reference='SAV-DESC-2',
            client=self.client_obj, installation=self.inst)
        charge = {
            'type': 'correctif', 'priorite': 'haute', 'sous_garantie': 'non',
            'equipement': None, 'technicien_responsable': None,
            'instructions': '', 'cause': None, 'remede': None}
        r = self.api.patch(f'/api/django/sav/tickets/{ancien.pk}/', charge,
                           format='json')
        self.assertEqual(r.status_code, 200, r.data)
        ancien.refresh_from_db()
        self.assertEqual(ancien.priorite, 'haute')

    def test_vider_une_description_existante_refuse(self):
        r = self._creer(description='Onduleur en défaut')
        self.assertEqual(r.status_code, 201, r.data)
        tid = r.data['id']
        r = self.api.patch(f'/api/django/sav/tickets/{tid}/',
                           {'description': ''}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('Décrivez le problème', str(r.data['description']))
        self.assertEqual(Ticket.objects.get(pk=tid).description,
                         'Onduleur en défaut')


class TestTicketPrefillFromEquipement(TestCase):
    """Un ticket ouvert depuis le parc (équipement) porte client + installation
    + equipement sans sélection manuelle (déduits côté serveur)."""

    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='sav_prefill', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.inst, self.client_obj = make_installation(
            self.company, ref='CHT-PREFILL')
        self.produit = make_produit(self.company, sku='OND-PREFILL',
                                    garantie_mois=120)
        self.eq = Equipement.objects.create(
            company=self.company, produit=self.produit, installation=self.inst,
            numero_serie='EQ-PREFILL')

    def test_equipement_only_resolves_client_and_installation(self):
        r = self.api.post('/api/django/sav/tickets/', {
            'equipement': self.eq.id,
            'type': 'correctif', 'description': 'Panne depuis le parc',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['equipement'], self.eq.id)
        self.assertEqual(r.data['installation'], self.inst.id)
        self.assertEqual(r.data['client'], self.client_obj.id)

    def test_explicit_client_and_installation_not_overwritten(self):
        other = Client.objects.create(
            company=self.company, nom='Autre', prenom='Client',
            email='autre-prefill@example.invalid')
        r = self.api.post('/api/django/sav/tickets/', {
            'equipement': self.eq.id, 'client': other.id,
            'type': 'correctif', 'description': 'Choix manuel',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['client'], other.id)
        # L'installation reste déduite de l'équipement quand non fournie.
        self.assertEqual(r.data['installation'], self.inst.id)


class TestTicketInterventionLink(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='sav_admin4', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.inst, self.client_obj = make_installation(self.company)
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-T-1', client=self.client_obj,
            installation=self.inst)

    def test_link_intervention_to_ticket(self):
        r = self.api.post('/api/django/installations/interventions/', {
            'installation': self.inst.id, 'ticket': self.ticket.id,
            'type_intervention': 'depannage',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r2 = self.api.get('/api/django/installations/interventions/',
                          {'ticket': self.ticket.id})
        self.assertEqual(len(ids_of(r2)), 1)

    def test_existing_installation_link_still_works(self):
        # Intervention SANS ticket — comportement historique intact.
        r = self.api.post('/api/django/installations/interventions/', {
            'installation': self.inst.id, 'type_intervention': 'pose',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIsNone(r.data['ticket'])
        r2 = self.api.get('/api/django/installations/interventions/',
                          {'installation': self.inst.id})
        self.assertEqual(len(ids_of(r2)), 1)


class TestTenantScoping(TestCase):
    def setUp(self):
        self.a = make_company(slug='sav-a', nom='A')
        self.b = make_company(slug='sav-b', nom='B')
        self.ua = User.objects.create_user(
            username='u_a', password='x', role_legacy='admin', company=self.a)
        self.ub = User.objects.create_user(
            username='u_b', password='x', role_legacy='admin', company=self.b)
        self.inst_a, self.client_a = make_installation(self.a, ref='CHT-A')
        self.prod_a = make_produit(self.a, sku='PA')
        self.eq_a = Equipement.objects.create(
            company=self.a, produit=self.prod_a, installation=self.inst_a,
            numero_serie='A-EQ')
        self.tk_a = Ticket.objects.create(
            company=self.a, reference='SAV-A-1', client=self.client_a,
            installation=self.inst_a)

    def test_other_company_cannot_see_equipment(self):
        api_b = auth(self.ub)
        self.assertEqual(ids_of(api_b.get('/api/django/sav/equipements/')), [])
        self.assertEqual(
            api_b.get(f'/api/django/sav/equipements/{self.eq_a.id}/').status_code,
            404)

    def test_other_company_cannot_see_ticket(self):
        api_b = auth(self.ub)
        self.assertEqual(
            ids_of(api_b.get('/api/django/sav/tickets/', {'ouvert': 'tous'})), [])
        self.assertEqual(
            api_b.get(f'/api/django/sav/tickets/{self.tk_a.id}/').status_code,
            404)

    def test_company_forced_server_side(self):
        # Même si B tente d'injecter company=A, le serveur force sa société.
        api_b = auth(self.ub)
        inst_b, client_b = make_installation(self.b, ref='CHT-B')
        r = api_b.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'company': self.a.id, 'client': client_b.id,
            'installation': inst_b.id, 'type': 'correctif',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(Ticket.objects.get(pk=r.data['id']).company_id, self.b.id)


class TestPermissions(TestCase):
    def setUp(self):
        self.company = make_company()
        self.inst, self.client_obj = make_installation(self.company)
        self.produit = make_produit(self.company)
        # Rôle fin « lecture seule SAV + équipements ».
        self.role_voir = Role.objects.create(
            company=self.company, nom='Lecteur SAV',
            permissions=['equipement_voir', 'sav_voir'])
        self.viewer = User.objects.create_user(
            username='viewer', password='x', company=self.company)
        self.viewer.role = self.role_voir
        self.viewer.save(update_fields=['role'])
        # Rôle fin « Commerciale » : voit le parc, ouvre/traite les tickets.
        self.role_com = Role.objects.create(
            company=self.company, nom='Commerciale',
            permissions=['equipement_voir', 'sav_voir', 'sav_gerer'])
        self.com = User.objects.create_user(
            username='com', password='x', company=self.company)
        self.com.role = self.role_com
        self.com.save(update_fields=['role'])

    def test_viewer_can_read_but_not_write(self):
        api = auth(self.viewer)
        self.assertEqual(api.get('/api/django/sav/equipements/').status_code, 200)
        self.assertEqual(api.get('/api/django/sav/tickets/').status_code, 200)
        # Pas de equipement_gerer → création refusée.
        r = api.post('/api/django/sav/equipements/', {
            'produit': self.produit.id, 'installation': self.inst.id,
        }, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        # Pas de sav_gerer → création de ticket refusée.
        r2 = api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
        }, format='json')
        self.assertEqual(r2.status_code, 403, r2.data)

    def test_commerciale_can_open_and_work_tickets(self):
        api = auth(self.com)
        r = api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'type': 'correctif',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        tid = r.data['id']
        # YDOCF1 — la transition passe par l'action guardée dédiée.
        r2 = api.post(f'/api/django/sav/tickets/{tid}/demarrer/',
                      {}, format='json')
        self.assertEqual(r2.status_code, 200, r2.data)
        # Mais la Commerciale ne GÈRE pas le parc (pas de equipement_gerer).
        r3 = api.post('/api/django/sav/equipements/', {
            'produit': self.produit.id, 'installation': self.inst.id,
        }, format='json')
        self.assertEqual(r3.status_code, 403, r3.data)


# ENFP (D1) — ``?client=`` est déclaré ET honoré sur la liste des contrats.
class ContratsFiltreClientTest(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='sav-enfp-client', defaults={'nom': 'Sav Co ENFP'})
        self.admin = User.objects.create_user(
            username='enfp_sav_admin', password='x', role_legacy='admin',
            company=self.company)
        self.c1 = Client.objects.create(
            company=self.company, nom='Un', prenom='ENFP',
            email='enfp-un@example.invalid')
        self.c2 = Client.objects.create(
            company=self.company, nom='Deux', prenom='ENFP',
            email='enfp-deux@example.invalid')
        for c in (self.c1, self.c2):
            ContratMaintenance.objects.create(
                company=self.company, client=c, date_debut=date(2026, 1, 1),
                actif=True)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')

    def _ids(self, resp):
        data = resp.json()
        rows = data.get('results', data) if isinstance(data, dict) else data
        return sorted(r['client'] for r in rows)

    def test_filtre_client(self):
        r = self.api.get('/api/django/sav/contrats-maintenance/',
                         {'client': self.c1.id})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self._ids(r), [self.c1.id])

    def test_client_invalide_refuse_400(self):
        # ENF11 : le seul appelant (InstallationDetail) envoie un id entier ;
        # un `?client=abc` est une erreur de l'appelant -> 400 nommant le champ.
        r = self.api.get('/api/django/sav/contrats-maintenance/',
                         {'client': 'abc'})
        self.assertEqual(r.status_code, 400)
        self.assertIn('client', r.json())


class EnfOnzeCorpsStrictsSavTests(SimpleTestCase):
    """ENF11 (api-fuzz) — corps et paramètres de ``sav/tickets`` validés par
    leur schéma : jamais une coercition silencieuse, toujours un 400 nommé."""

    def test_override_doit_etre_un_vrai_booleen_json(self):
        from rest_framework.exceptions import ValidationError
        from apps.sav.views import SavFacturerRequete
        self.assertEqual(
            SavFacturerRequete().run_validation({'override': True}),
            {'override': True})
        self.assertNotIn('override', SavFacturerRequete().run_validation({}))
        for corps in ({'override': {}}, {'override': 'true'}, {'override': 1},
                      [], 0):
            with self.assertRaises(ValidationError, msg=repr(corps)):
                SavFacturerRequete().run_validation(corps)

    def test_at_de_premiere_reponse_est_une_date_heure_ou_absent(self):
        from rest_framework.exceptions import ValidationError
        from apps.sav.views import SavPremierReponseRequete
        ok = SavPremierReponseRequete().run_validation(
            {'at': '2026-01-02T10:00:00Z'})
        from datetime import datetime, timezone as dt_tz
        self.assertEqual(ok['at'], datetime(2026, 1, 2, 10, tzinfo=dt_tz.utc))
        self.assertNotIn('at', SavPremierReponseRequete().run_validation({}))
        for corps in ({'at': ''}, {'at': None}, {'at': 0}, {'at': 'hier'}, 0):
            with self.assertRaises(ValidationError, msg=repr(corps)):
                SavPremierReponseRequete().run_validation(corps)

    def test_champs_du_modele_de_checklist_stricts(self):
        from rest_framework.exceptions import ValidationError
        from apps.sav.serializers import MaintenanceChecklistTemplateSerializer
        champs = MaintenanceChecklistTemplateSerializer().fields
        self.assertIs(champs['protege'].run_validation(False), False)
        self.assertEqual(champs['nom'].run_validation('Entretien'), 'Entretien')
        for champ, valeur in (('protege', 0), ('actif', 'False'), ('nom', 0)):
            with self.assertRaises(ValidationError, msg=champ):
                champs[champ].run_validation(valeur)

    def test_textes_equipement_stricts_motif_sans_nul_publie(self):
        """api-fuzz-full 27/10 (ENF11) — ``numero_serie`` d'un équipement :
        le caractère nul que DRF refuse est exclu du motif PUBLIÉ (le PATCH
        « conforme » recevait 400) ; un non-texte reste un 400."""
        from rest_framework.exceptions import ValidationError
        from core.champs_stricts import ChaineStricte
        from apps.sav.serializers import EquipementSerializer
        champ = EquipementSerializer().fields['numero_serie']
        self.assertIsInstance(champ, ChaineStricte)
        self.assertEqual(champ.run_validation('SN-1'), 'SN-1')
        for valeur in ('4\x00', 12):
            with self.assertRaises(ValidationError, msg=repr(valeur)):
                champ.run_validation(valeur)
        # Motif publié : voir ``TestSerieUnicite.test_numero_serie_nul_publie``.

    def test_champs_probleme_reponse_type_sla_stricts(self):
        # CI #985 (api-fuzz) : cause_racine=0, archived=0, csat_detaille_actif=0
        # étaient coercés en "0"/False au lieu d'être refusés.
        from rest_framework.exceptions import ValidationError
        from apps.sav.serializers import (
            ProblemeSerializer, ReponseTypeSerializer,
            SavSlaSettingsSerializer)
        for ser, champ, bon, mauvais in (
                (ProblemeSerializer, 'cause_racine', 'Câble', 0),
                (ProblemeSerializer, 'description', 'x', 5),
                (ReponseTypeSerializer, 'archived', True, 0),
                (ReponseTypeSerializer, 'corps', 'x', 0),
                (SavSlaSettingsSerializer, 'csat_detaille_actif', False, 0)):
            champs = ser().fields
            self.assertEqual(champs[champ].run_validation(bon), bon)
            with self.assertRaises(ValidationError, msg=champ):
                champs[champ].run_validation(mauvais)

    def test_limit_des_similaires_entier_strict_minimum_un(self):
        from rest_framework.exceptions import ValidationError
        from core.champs_stricts import entier_ou_400
        self.assertEqual(entier_ou_400(None, 'limit', defaut=5, mini=1), 5)
        self.assertEqual(entier_ou_400('3', 'limit', defaut=5, mini=1), 3)
        for brut in ('null', '0', '-1', 'abc'):
            with self.assertRaises(ValidationError, msg=brut):
                entier_ou_400(brut, 'limit', defaut=5, mini=1)

    def test_intervention_du_ticket_dates_et_compte_rendu_nullables(self):
        # api-fuzz-full (annuler/reprendre) : une intervention non réalisée
        # sert ``null`` ; le schéma les annonçait non nulles.
        from apps.sav.serializers import TicketInterventionSerializer
        champs = TicketInterventionSerializer().fields
        for nom in ('date_prevue', 'date_realisee', 'compte_rendu'):
            self.assertTrue(champs[nom].allow_null, nom)

    def test_quantite_positive_motif_publie_egal_au_serveur(self):
        import re
        from rest_framework.exceptions import ValidationError
        from apps.sav.champs_corps import (
            MOTIF_QUANTITE_POSITIVE, QuantitePositive)
        champ = QuantitePositive()
        for bonne in ('1', '12.5', '99999999.99', '0.01', '.5', '0.10'):
            self.assertTrue(re.fullmatch(MOTIF_QUANTITE_POSITIVE, bonne), bonne)
            champ.run_validation(bonne)
        for mauvaise in ('0', '0.00', '-1', '', '.', '1.234', '123456789'):
            self.assertFalse(
                re.fullmatch(MOTIF_QUANTITE_POSITIVE, mauvaise), mauvaise)
        for mauvaise in ('0', '0.00', '-1', '1.234', '123456789'):
            with self.assertRaises(ValidationError, msg=mauvaise):
                champ.run_validation(mauvaise)

    def test_parametre_repete_ou_vide_publie(self):
        from rest_framework.exceptions import ValidationError
        from rest_framework.test import APIRequestFactory
        from rest_framework.request import Request
        from apps.sav.query_params import entier_param, ou_vide
        fabrique = APIRequestFactory()
        un = Request(fabrique.get('/x/', {'n': '3'}))
        self.assertEqual(entier_param(un, 'n'), 3)
        vide = Request(fabrique.get('/x/', {'n': ''}))
        self.assertIsNone(entier_param(vide, 'n'))
        deux = Request(fabrique.get('/x/?n=1&n=2'))
        with self.assertRaises(ValidationError):
            entier_param(deux, 'n')
        self.assertIn({'type': 'string', 'enum': ['']},
                      ou_vide({'type': 'integer'})['oneOf'])


class ProfilLuSansCreationTests(SimpleTestCase):
    """Profil société — l étiquette publique lit le téléphone sans créer le profil."""

    def test_etiquettes_publiques(self):
        from types import SimpleNamespace
        from unittest import mock
        from django.http import QueryDict
        from apps.parametres.models import CompanyProfile
        from apps.sav.views import EquipementViewSet
        company = SimpleNamespace(pk=6, id=6, nom='Sans Profil')
        defaut = CompanyProfile(
            company_id=None, nom=company.nom, telephone='0522000000')
        equipement = SimpleNamespace(
            produit_id=None, numero_serie='SN1', installation_id=None,
            ensure_public_token=lambda: 'tok')
        requete = SimpleNamespace(
            user=SimpleNamespace(company=company),
            query_params=QueryDict('public=1'))
        with mock.patch.object(CompanyProfile, 'get',
                               side_effect=AssertionError('get')) as get, \
                mock.patch.object(CompanyProfile, 'lire',
                                  return_value=defaut) as lu, \
                mock.patch.object(EquipementViewSet, 'get_queryset',
                                  return_value=[equipement]), \
                mock.patch('apps.ventes.services.public_url',
                           return_value='https://x/e/tok'), \
                mock.patch('apps.stock.labels.render_labels_html',
                           return_value='') as rendu:
            EquipementViewSet().etiquettes(requete)
        get.assert_not_called()
        lu.assert_called_once_with(company=company)
        self.assertEqual(rendu.call_args.args[0][0]['pied'],
                         'SAV : 0522000000')
