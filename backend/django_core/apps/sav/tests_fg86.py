"""Tests FG86 — Lien de suivi public tokenisé des tickets SAV.

Couvre :
  * ensure_share_token() : génère le jeton la première fois, idempotent ensuite.
  * endpoint public /api/django/public/sav/ticket/<token>/ :
      – retourne reference, statut, date_modification, statut_display ;
      – ne fuit JAMAIS cout, chatter (TicketActivity), ni aucun champ interne ;
      – token inconnu → 404 sans fuite ;
  * action /lien-client/ (requête authentifiée) :
      – retourne token + url absolue ;
      – idempotent (même token au second appel) ;
  * les endpoints normaux (/tickets/) restent company-scopés (isolation).

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_fg86 -v 2
"""
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.parametres.models import CompanyProfile
from apps.sav.models import Ticket, TicketActivity

User = get_user_model()

# ── helpers ────────────────────────────────────────────────────────────────────


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(username, company, role='admin'):
    return User.objects.create_user(
        username=username, password='x', role_legacy=role, company=company)


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_installation(company, ref_suffix='1'):
    client = Client.objects.create(
        company=company, nom='Test', prenom='Client',
        email=f'tc-fg86-{company.id}-{ref_suffix}@example.invalid')
    inst = Installation.objects.create(
        company=company, reference=f'CHT-FG86-{company.id}-{ref_suffix}',
        client=client)
    return inst, client


def make_ticket(company, user, inst, client, ref_suffix='001'):
    return Ticket.objects.create(
        company=company,
        reference=f'SAV-FG86-{company.id}-{ref_suffix}',
        client=client,
        installation=inst,
        created_by=user,
        cout=Decimal('999.99'),
    )


# ── Tests ──────────────────────────────────────────────────────────────────────


class TestEnsureShareToken(TestCase):
    """Teste la génération et l'idempotence du share_token."""

    def setUp(self):
        self.company = make_company('fg86-tok', 'FG86 Token Co')
        self.user = make_user('fg86_tok_admin', self.company)
        self.inst, self.client_obj = make_installation(self.company, 'tok')
        self.ticket = make_ticket(
            self.company, self.user, self.inst, self.client_obj, '001')

    def test_token_initially_null(self):
        """Le champ share_token est None avant toute génération."""
        self.ticket.refresh_from_db()
        self.assertIsNone(self.ticket.share_token)

    def test_ensure_share_token_generates_token(self):
        token = self.ticket.ensure_share_token()
        self.assertIsNotNone(token)
        self.assertTrue(len(token) >= 32)

    def test_ensure_share_token_persists(self):
        token = self.ticket.ensure_share_token()
        # Relire depuis la DB.
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.share_token, token)

    def test_ensure_share_token_idempotent(self):
        token_first = self.ticket.ensure_share_token()
        token_second = self.ticket.ensure_share_token()
        self.assertEqual(token_first, token_second)

    def test_tokens_unique_across_tickets(self):
        inst2, client2 = make_installation(self.company, 'tok2')
        ticket2 = make_ticket(self.company, self.user, inst2, client2, '002')
        t1 = self.ticket.ensure_share_token()
        t2 = ticket2.ensure_share_token()
        self.assertNotEqual(t1, t2)


class TestPublicEndpoint(TestCase):
    """Teste l'endpoint public /api/django/public/sav/ticket/<token>/."""

    PUBLIC_URL = '/api/django/public/sav/ticket/{}/'

    def setUp(self):
        self.company = make_company('fg86-pub', 'FG86 Pub Co')
        self.user = make_user('fg86_pub_admin', self.company)
        self.inst, self.client_obj = make_installation(self.company, 'pub')
        self.ticket = make_ticket(
            self.company, self.user, self.inst, self.client_obj, 'P001')
        self.token = self.ticket.ensure_share_token()
        self.anon = APIClient()

    def test_valid_token_returns_200(self):
        resp = self.anon.get(self.PUBLIC_URL.format(self.token))
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_response_contains_required_fields(self):
        resp = self.anon.get(self.PUBLIC_URL.format(self.token))
        data = resp.data
        self.assertIn('reference', data)
        self.assertIn('statut', data)
        self.assertIn('date_modification', data)
        self.assertIn('statut_display', data)
        self.assertEqual(data['reference'], self.ticket.reference)

    def test_cout_never_exposed(self):
        """Le cout interne ne doit JAMAIS apparaître dans la réponse publique."""
        resp = self.anon.get(self.PUBLIC_URL.format(self.token))
        self.assertNotIn('cout', resp.data)
        # Vérification supplémentaire : la valeur brute non plus.
        response_str = str(resp.data)
        self.assertNotIn('999.99', response_str)

    def test_chatter_never_exposed(self):
        """Les activités chatter (TicketActivity) ne doivent pas fuiter."""
        TicketActivity.objects.create(
            company=self.company, ticket=self.ticket,
            kind=TicketActivity.Kind.NOTE, body='Note confidentielle interne',
            user=self.user)
        resp = self.anon.get(self.PUBLIC_URL.format(self.token))
        response_str = str(resp.data)
        self.assertNotIn('confidentielle', response_str)
        self.assertNotIn('activites', resp.data)
        self.assertNotIn('chatter', resp.data)

    def test_no_internal_fields_exposed(self):
        """Aucun champ interne sensible ne doit apparaître."""
        resp = self.anon.get(self.PUBLIC_URL.format(self.token))
        forbidden = [
            'cout', 'company', 'client', 'installation', 'equipement',
            'technicien_responsable', 'created_by', 'sla_due_at',
            'sla_breach', 'sous_garantie', 'activites',
            'motif_annulation', 'custom_data', 'share_token',
        ]
        for field in forbidden:
            self.assertNotIn(field, resp.data,
                             msg=f"Champ interdit exposé : {field!r}")
        # ASAV30/ASAV1 — `annule` (booléen seul) est désormais servi au client
        # pour afficher l'état « Annulé » ; le motif, lui, reste interne.
        self.assertIs(resp.data['annule'], False)

    def test_invalid_token_returns_404(self):
        resp = self.anon.get(self.PUBLIC_URL.format('jeton-inexistant-fg86'))
        self.assertEqual(resp.status_code, 404)

    def test_unknown_token_no_data_leak(self):
        resp = self.anon.get(self.PUBLIC_URL.format('jeton-inexistant-fg86'))
        self.assertNotIn('reference', resp.data)
        self.assertNotIn('cout', resp.data)

    def test_no_auth_required(self):
        """L'endpoint public est accessible sans aucune authentification."""
        anon = APIClient()  # aucun header
        resp = anon.get(self.PUBLIC_URL.format(self.token))
        self.assertEqual(resp.status_code, 200)

    def test_noindex_header(self):
        resp = self.anon.get(self.PUBLIC_URL.format(self.token))
        self.assertIn('noindex', resp.get('X-Robots-Tag', ''))


class TestLienClientAction(TestCase):
    """Teste l'action /lien-client/ (authentifiée) sur TicketViewSet."""

    def setUp(self):
        self.company = make_company('fg86-act', 'FG86 Action Co')
        self.user = make_user('fg86_act_admin', self.company)
        self.inst, self.client_obj = make_installation(self.company, 'act')
        self.ticket = make_ticket(
            self.company, self.user, self.inst, self.client_obj, 'A001')
        self.api = auth(self.user)
        self.url = f'/api/django/sav/tickets/{self.ticket.pk}/lien-client/'

    def test_returns_200_with_token_and_url(self):
        resp = self.api.get(self.url)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIn('token', resp.data)
        self.assertIn('url', resp.data)

    def test_url_contains_token(self):
        resp = self.api.get(self.url)
        self.assertIn(resp.data['token'], resp.data['url'])

    def test_url_points_to_public_endpoint(self):
        # XSAV10/XSAV19 — pointe vers la page FRONTEND /suivi/<token>
        # (statut + CSAT), pas l'API JSON brute.
        resp = self.api.get(self.url)
        self.assertIn('/suivi/', resp.data['url'])

    def test_idempotent_token(self):
        """Deux appels successifs renvoient le même token."""
        r1 = self.api.get(self.url)
        r2 = self.api.get(self.url)
        self.assertEqual(r1.data['token'], r2.data['token'])

    def test_requires_auth(self):
        anon = APIClient()
        resp = anon.get(self.url)
        self.assertIn(resp.status_code, [401, 403])

    def test_liens_publics_sav_sur_base_publique(self):
        """AMSG90 (C-AMSG-VER1-107) — lien de suivi du ticket, QR de partage
        et étiquettes publiques d'équipement bâtis sur ``PUBLIC_BASE_URL``
        (``public_url``), jamais sur l'hôte de la requête de l'employé ; sans
        ``PUBLIC_BASE_URL``, l'hôte de la requête comme avant."""
        from django.test import override_settings

        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        responsable = make_user('fg86_amsg90', self.company, role='responsable')
        api = auth(responsable)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur AMSG90', sku='OND-AMSG90',
            prix_vente=6000)
        eq = Equipement.objects.create(
            company=self.company, produit=produit, installation=self.inst,
            numero_serie='SN-AMSG90')
        base = '/api/django/sav/equipements/'
        hote = {'HTTP_HOST': 'ancien.example.invalid'}
        with override_settings(
                PUBLIC_BASE_URL='https://erp.example.invalid',
                ALLOWED_HOSTS=['ancien.example.invalid', 'testserver']):
            r = api.get(self.url, **hote)
            self.assertEqual(r.status_code, 200, r.content)
            self.assertTrue(r.data['url'].startswith(
                'https://erp.example.invalid/suivi/'), r.data['url'])
            r = api.get(f'{base}{eq.pk}/partage-qr/', **hote)
            self.assertEqual(r.status_code, 200, r.content)
            self.assertTrue(r.data['url'].startswith(
                'https://erp.example.invalid/e/'), r.data['url'])
            r = api.get(f'{base}etiquettes/?ids={eq.pk}&public=1', **hote)
            self.assertEqual(r.status_code, 200, r.content)
            eq.refresh_from_db()
            html = r.content.decode()
            self.assertIn(f'https://erp.example.invalid/e/{eq.public_token}', html)
            self.assertNotIn('ancien.example.invalid', html)
        with override_settings(
                PUBLIC_BASE_URL='',
                ALLOWED_HOSTS=['ancien.example.invalid', 'testserver']):
            r = api.get(self.url, **hote)
            self.assertTrue(r.data['url'].startswith(
                'http://ancien.example.invalid/suivi/'), r.data['url'])


class TestCompanyScopePreserved(TestCase):
    """Vérifie que l'isolation par société reste intacte sur les endpoints normaux."""

    def setUp(self):
        self.co1 = make_company('fg86-scope1', 'FG86 Scope1')
        self.co2 = make_company('fg86-scope2', 'FG86 Scope2')
        self.u1 = make_user('fg86_u1', self.co1)
        self.u2 = make_user('fg86_u2', self.co2)
        inst1, cl1 = make_installation(self.co1, 's1')
        inst2, cl2 = make_installation(self.co2, 's2')
        self.t1 = make_ticket(self.co1, self.u1, inst1, cl1, 'S001')
        self.t2 = make_ticket(self.co2, self.u2, inst2, cl2, 'S002')

    def test_user_of_co1_cannot_see_co2_ticket(self):
        api = auth(self.u1)
        resp = api.get(f'/api/django/sav/tickets/{self.t2.pk}/')
        self.assertIn(resp.status_code, [403, 404])

    def test_user_of_co1_cannot_get_lien_client_of_co2_ticket(self):
        api = auth(self.u1)
        resp = api.get(
            f'/api/django/sav/tickets/{self.t2.pk}/lien-client/')
        self.assertIn(resp.status_code, [403, 404])


class SuiviClientD2Test(TestCase):
    """L5 SAV — D2 / XS-F2 : étapes, attente, date, contact, extinction."""

    URL = '/api/django/public/sav/ticket/{}/'
    CLES = {
        'messages', 'peut_repondre',
        'reference', 'statut', 'date_modification', 'statut_display', 'annule',
        'fusionne_dans_reference', 'csat_detaille_actif', 'societe', 'etapes',
        'prochaine_date', 'attente_motif', 'contact',
    }

    def setUp(self):
        cache.clear()
        self.company = make_company('fg86-d2', 'FG86 D2 Co')
        self.user = make_user('fg86_d2_admin', self.company)
        self.user.first_name = 'Prenomtech'
        self.user.save(update_fields=['first_name'])
        inst, client = make_installation(self.company, 'd2')
        self.ticket = make_ticket(self.company, self.user, inst, client, 'D2')
        Ticket.objects.filter(pk=self.ticket.pk).update(
            technicien_responsable=self.user)
        self.token = self.ticket.ensure_share_token()
        self.anon = APIClient()
        self.today = timezone.localdate()

    def _maj(self, **champs):
        Ticket.objects.filter(pk=self.ticket.pk).update(**champs)

    def _get(self):
        return self.anon.get(self.URL.format(self.token))

    def _passage(self, statut, il_y_a=0, field='statut'):
        ligne = TicketActivity.objects.create(
            company=self.company, ticket=self.ticket, user=self.user,
            kind=TicketActivity.Kind.MODIFICATION, field=field,
            new_value=Ticket.Statut(statut).label)
        TicketActivity.objects.filter(pk=ligne.pk).update(
            created_at=timezone.now() - timedelta(days=il_y_a))

    def test_cles_servies_exactement(self):
        data = self._get().json()
        self.assertEqual(set(data), self.CLES)
        self.assertEqual([e['cle'] for e in data['etapes']],
                         ['recue', 'prise_en_charge', 'intervention', 'resolu'])
        for etape in data['etapes']:
            self.assertEqual(set(etape), {'cle', 'etat', 'date'})
        self.assertEqual(set(data['contact']), {'telephone', 'lien_whatsapp'})
        self.assertNotIn('Prenomtech', str(data))
        self.assertNotIn('999.99', str(data))

    def test_etapes_des_cinq_statuts(self):
        attendu = {
            'nouveau': ['fait', 'en_cours', 'a_venir', 'a_venir'],
            'planifie': ['fait', 'fait', 'en_cours', 'a_venir'],
            'en_cours': ['fait', 'fait', 'en_cours', 'a_venir'],
            'resolu': ['fait', 'fait', 'fait', 'fait'],
            'cloture': ['fait', 'fait', 'fait', 'fait'],
        }
        for statut, etats in attendu.items():
            self._maj(statut=statut)
            data = self._get().json()
            self.assertEqual([e['etat'] for e in data['etapes']], etats, statut)

    def test_etapes_datees_par_l_historique(self):
        self._maj(statut='resolu', date_resolution=self.today)
        self._passage('planifie', il_y_a=3)
        self._passage('en_cours', il_y_a=2)
        dates = [e['date'] for e in self._get().json()['etapes']]
        self.assertEqual(dates[1:], [
            (self.today - timedelta(days=3)).isoformat(),
            (self.today - timedelta(days=2)).isoformat(),
            self.today.isoformat()])

    def test_chaque_motif_d_attente(self):
        retour = self.today + timedelta(days=4)
        for motif in ('client', 'piece', 'fabricant', 'retour'):
            self._maj(statut='en_cours', attente_motif=motif,
                      attente_retour_le=retour)
            data = self._get().json()
            self.assertEqual(data['attente_motif'], motif)
            self.assertEqual(data['prochaine_date'],
                             {'type': 'point', 'date': retour.isoformat()})
        self._maj(attente_motif=None, attente_retour_le=None,
                  en_attente_client=True)
        self.assertEqual(self._get().json()['attente_motif'], 'client')
        self._maj(statut='resolu', attente_motif='piece')
        self.assertIsNone(self._get().json()['attente_motif'])

    def test_prochaine_date(self):
        self.assertIsNone(self._get().json()['prochaine_date'])
        demain = self.today + timedelta(days=1)
        self._maj(date_tournee=demain, attente_motif='piece',
                  attente_retour_le=self.today + timedelta(days=9))
        self.assertEqual(self._get().json()['prochaine_date'],
                         {'type': 'rendez_vous', 'date': demain.isoformat()})
        self._maj(date_tournee=self.today - timedelta(days=1),
                  attente_motif=None, attente_retour_le=None)
        self.assertIsNone(self._get().json()['prochaine_date'])

    def test_note_interne_ne_bouge_pas_la_derniere_mise_a_jour(self):
        avant = self._get().json()['date_modification']
        TicketActivity.objects.create(
            company=self.company, ticket=self.ticket, user=self.user,
            kind=TicketActivity.Kind.NOTE, body='Note interne')
        self._maj(date_modification=timezone.now() + timedelta(days=1),
                  description='retouche interne')
        self.assertEqual(self._get().json()['date_modification'], avant)
        self._passage('en_cours')
        self.assertNotEqual(self._get().json()['date_modification'], avant)

    def test_lien_eteint_90_jours_apres_cloture_puis_revit(self):
        inconnu = self.anon.get(self.URL.format('jeton-inconnu'))
        self._maj(statut='cloture', date_resolution=self.today - timedelta(days=200))
        self._passage('cloture', il_y_a=89)
        self.assertEqual(self._get().status_code, 200)
        TicketActivity.objects.filter(ticket=self.ticket).update(
            created_at=timezone.now() - timedelta(days=91))
        eteint = self._get()
        self.assertEqual(eteint.status_code, 404)
        self.assertEqual(eteint.json(), inconnu.json())
        note = self.anon.post(
            self.URL.format(self.token) + 'satisfaction/', {'note': 5},
            format='json')
        self.assertEqual(note.status_code, 404)
        self._maj(statut='en_cours')
        self.assertEqual(self._get().status_code, 200)

    def test_sans_historique_la_date_de_resolution_fait_foi(self):
        self._maj(statut='cloture', date_resolution=self.today - timedelta(days=91))
        self.assertEqual(self._get().status_code, 404)
        self._maj(date_resolution=None)
        self.assertEqual(self._get().status_code, 200)

    def test_contact_lu_du_profil_et_omis_si_vide(self):
        self.assertEqual(self._get().json()['contact'],
                         {'telephone': None, 'lien_whatsapp': None})
        CompanyProfile.objects.create(
            company=self.company, nom='FG86 D2 Co', telephone='0612345678')
        contact = self._get().json()['contact']
        self.assertEqual(contact['telephone'], '0612345678')
        self.assertIn('wa.me/212612345678', contact['lien_whatsapp'])
        self.assertIn(self.ticket.reference, contact['lien_whatsapp'])
