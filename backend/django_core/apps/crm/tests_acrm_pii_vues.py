"""ACRM4 (C-ACRM-002) — la règle UNIQUE du masquage PII sur toutes les
sorties de ``crm/views.py``.

Un rôle = ``COMMERCIAL_PERMISSIONS`` − ``client_pii_voir`` ne reçoit le numéro
témoin ``+212661909901`` dans AUCUN corps : historique, épingler, doublons
(fiche, pré-création, atelier), rapprochement client, autocomplete clients,
convertir-client, exports xlsx clients et leads (colonnes PII retirées),
partage WhatsApp de devis (403 ``droit_manquant``, comme ``resume_associe``).
Un Commercial complet obtient les réponses d'avant (numéro présent).

Sonde V_VA LVIEW1-2 : avant, les neuf chemins fuyaient. Aucun mock d'une
source interne (seul le fournisseur OCR EXTERNE est remplacé pour le scan de
carte de visite).
"""
import io
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.db import connection
from django.db.models.signals import post_init
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from openpyxl import load_workbook
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm.models import Client, Lead, LeadActivity
from apps.installations.models import Installation
from apps.roles.models import Role
from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS, SCOPE_SELF
from apps.ventes.models import Devis

User = get_user_model()
TEMOIN = '+212661909901'
FRAGMENT = '661909901'
CIN = 'AB123456'
LEADS = '/api/django/crm/leads/'
CLIENTS = '/api/django/crm/clients/'


def _en_tetes(response):
    classeur = load_workbook(io.BytesIO(response.content))
    return [c.value for c in next(classeur.active.iter_rows(max_row=1))]


def _cellules(response):
    classeur = load_workbook(io.BytesIO(response.content))
    return ' '.join(str(v) for row in classeur.active.iter_rows(
        values_only=True) for v in row if v is not None)


class PiiVuesTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='ACRM4 Solaire', slug='acrm4-pii')
        complet = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS), est_systeme=True)
        sans_pii = Role.objects.create(
            company=self.company, nom='Commercial sans PII',
            permissions=[p for p in COMMERCIAL_PERMISSIONS
                         if p != 'client_pii_voir'])
        self.complet = User.objects.create_user(
            username='acrm4-complet', password='x', company=self.company,
            role=complet)
        self.masque = User.objects.create_user(
            username='acrm4-masque', password='x', company=self.company,
            role=sans_pii)
        self.client_c = Client.objects.create(
            company=self.company, nom='Temoin', prenom='Client',
            telephone=TEMOIN, email='temoin-acrm4@example.com', cin=CIN)
        self.lead = Lead.objects.create(
            company=self.company, nom='Temoin', prenom='Un',
            telephone=TEMOIN, email='temoin-acrm4@example.com',
            owner=self.masque, client=self.client_c)
        self.lead2 = Lead.objects.create(
            company=self.company, nom='Temoin', prenom='Deux',
            telephone=TEMOIN, owner=self.masque)
        # Les deux comptes voient les mêmes leads : le second compte possède
        # un jumeau de chaque lead pour rester dans sa portée.
        self.lead_c = Lead.objects.create(
            company=self.company, nom='Temoin', prenom='Trois',
            telephone=TEMOIN, email='temoin-acrm4@example.com',
            owner=self.complet, client=self.client_c)
        self.lead_c2 = Lead.objects.create(
            company=self.company, nom='Temoin', prenom='Quatre',
            telephone=TEMOIN, owner=self.complet)
        self.modif = LeadActivity.objects.create(
            company=self.company, lead=self.lead,
            kind=LeadActivity.Kind.MODIFICATION, field='telephone',
            old_value='+212600000000', new_value=TEMOIN)
        self.modif_c = LeadActivity.objects.create(
            company=self.company, lead=self.lead_c,
            kind=LeadActivity.Kind.MODIFICATION, field='telephone',
            old_value='+212600000000', new_value=TEMOIN)

    def _api(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(user)}'))
        return api

    def _corps(self, user, lead, modif):
        """Les réponses JSON des chemins lus (statut, texte)."""
        api = self._api(user)
        return {
            'historique': api.get(f'{LEADS}{lead.pk}/historique/'),
            'epingler': api.post(
                f'{LEADS}{lead.pk}/activites/{modif.pk}/epingler/'),
            'duplicates': api.get(f'{LEADS}{lead.pk}/duplicates/'),
            'check_duplicates': api.get(
                f'{LEADS}check-duplicates/', {'telephone': TEMOIN}),
            'doublons': api.get(f'{LEADS}doublons/'),
            'client_match': api.get(f'{LEADS}{lead.pk}/client-match/'),
            'clients_search': api.get(f'{CLIENTS}search/', {'q': 'Temoin'}),
            'convertir': api.post(
                f'{LEADS}{lead.pk}/convertir-client/',
                {'mode': 'lier', 'client_id': self.client_c.pk},
                format='json'),
        }

    def test_masque_sur_chaque_chemin_json(self):
        for chemin, resp in self._corps(
                self.masque, self.lead, self.modif).items():
            self.assertEqual(resp.status_code, 200, (chemin, resp.content))
            self.assertNotIn(FRAGMENT, resp.content.decode(), chemin)

    def test_convertir_client_lie_toujours(self):
        self._api(self.masque).post(
            f'{LEADS}{self.lead2.pk}/convertir-client/',
            {'mode': 'lier', 'client_id': self.client_c.pk}, format='json')
        self.lead2.refresh_from_db()
        self.assertEqual(self.lead2.client_id, self.client_c.pk)

    def test_exports_sans_colonnes_pii(self):
        api = self._api(self.masque)
        clients = api.post(f'{CLIENTS}export-xlsx/', {}, format='json')
        leads = api.post(f'{LEADS}export-xlsx/',
                         {'ids': [self.lead.pk, self.lead2.pk]},
                         format='json')
        for nom, resp in (('clients', clients), ('leads', leads)):
            self.assertEqual(resp.status_code, 200, nom)
            texte = _cellules(resp)
            self.assertIn('Temoin', texte, nom)
            self.assertNotIn(FRAGMENT, texte, nom)
            self.assertNotIn('Téléphone', texte, nom)
        # ALEC54 — la CIN suit la même règle : ni l'en-tête ni la valeur.
        self.assertNotIn('CIN', _en_tetes(clients))
        self.assertNotIn(CIN, _cellules(clients))

    def test_whatsapp_devis_refuse(self):
        api = self._api(self.masque)
        avant = LeadActivity.objects.filter(lead=self.lead).count()
        for chemin in ('whatsapp-devis-apercu', 'whatsapp-devis'):
            resp = api.post(f'{LEADS}{self.lead.pk}/{chemin}/', {},
                            format='json')
            self.assertEqual(resp.status_code, 403, chemin)
            self.assertEqual(resp.data.get('code'), 'droit_manquant', chemin)
            self.assertNotIn(FRAGMENT, resp.content.decode(), chemin)
        self.assertEqual(
            LeadActivity.objects.filter(lead=self.lead).count(), avant)

    def test_scan_carte_doublons_masques(self):
        self._scan_carte(self.masque, attendu_present=False)

    def test_commercial_complet_inchange(self):
        corps = self._corps(self.complet, self.lead_c, self.modif_c)
        for chemin in ('historique', 'epingler', 'duplicates',
                       'check_duplicates', 'doublons', 'client_match',
                       'clients_search', 'convertir'):
            self.assertEqual(corps[chemin].status_code, 200, chemin)
            self.assertIn(FRAGMENT, corps[chemin].content.decode(), chemin)
        api = self._api(self.complet)
        resp = api.post(f'{CLIENTS}export-xlsx/', {}, format='json')
        self.assertIn(FRAGMENT, _cellules(resp))
        self.assertIn('CIN', _en_tetes(resp))
        self.assertIn(CIN, _cellules(resp))
        resp = api.post(f'{LEADS}export-xlsx/', {'ids': [self.lead_c.pk]},
                        format='json')
        self.assertIn(FRAGMENT, _cellules(resp))
        self._scan_carte(self.complet, attendu_present=True)

    def _scan_carte(self, user, *, attendu_present):
        from django.core.files.uploadedfile import SimpleUploadedFile

        class _Resultat:
            configured = True
            data = {'nom': 'Temoin', 'telephone': TEMOIN}

        png = b'\x89PNG\r\n\x1a\n' + b'\x00' * 32
        with patch('core.ai.services.extract_document',
                   return_value=_Resultat()):
            resp = self._api(user).post(
                f'{LEADS}scan-carte/',
                {'file': SimpleUploadedFile('carte.png', png,
                                            content_type='image/png')},
                format='multipart')
        self.assertEqual(resp.status_code, 200, resp.content)
        doublons = str(resp.data['doublons'])
        self.assertTrue(resp.data['doublons'])
        self.assertEqual(FRAGMENT in doublons, attendu_present)


class ClientMatchGelTests(TestCase):
    """L5F-025 — gel du rapprochement lead/client : la réponse entière (clés,
    valeurs, ordre, compte de devis et de chantiers) par e-mail, téléphone et
    nom. Le nom seul ne rapproche pas."""

    def setUp(self):
        self.company = Company.objects.create(
            nom='L5F25 Solaire', slug='l5f25-gel')
        self.autre = Company.objects.create(
            nom='L5F25 Voisine', slug='l5f25-voisine')
        self.user = User.objects.create_user(
            username='l5f25-resp', password='x', company=self.company,
            role_legacy='responsable')

    def _client(self, nom, company=None, **champs):
        return Client.objects.create(
            company=company or self.company, nom=nom, **champs)

    def _lead(self, user=None, **champs):
        champs.setdefault('nom', 'Sablier')
        return Lead.objects.create(
            company=self.company, owner=user or self.user, **champs)

    def _match(self, lead, user=None):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(user or self.user)}'))
        resp = api.get(f'{LEADS}{lead.pk}/client-match/')
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp.json()

    def _attendu(self, client, nom, nb_devis=0, nb_chantiers=0):
        return {
            'id': client.pk, 'nom': nom, 'email': client.email,
            'telephone': client.telephone, 'nb_devis': nb_devis,
            'nb_chantiers': nb_chantiers,
        }

    def _dossiers(self, client, nb_devis, nb_chantiers):
        for i in range(nb_devis):
            Devis.objects.create(
                company=self.company, client=client,
                reference=f'DEV-L5F25-{client.pk}-{i}', created_by=self.user)
        for i in range(nb_chantiers):
            Installation.objects.create(
                company=self.company, client=client,
                reference=f'CH-L5F25-{client.pk}-{i}')

    def test_meme_email(self):
        client = self._client('Orvane', prenom='Lys',
                              email='Lys.Orvane@Example.com')
        self._client('Autre', email='autre@example.com')
        self._dossiers(client, 3, 2)
        lead = self._lead(email='  lys.orvane@example.COM ')
        self.assertEqual(
            self._match(lead), [self._attendu(client, 'Orvane Lys', 3, 2)])

    def test_email_avec_espaces_cote_client_non_rapproche(self):
        client = self._client('Orvane')
        Client.objects.filter(pk=client.pk).update(email=' lys@example.com ')
        self.assertEqual(
            self._match(self._lead(email='lys@example.com')), [])

    def test_meme_telephone_quatre_ecritures(self):
        ecritures = ['0612345678', '+212612345678', '00212 6 12 34 56 78',
                     '06.12-34 56 78']
        clients = [self._client(f'Client{i}', telephone=tel)
                   for i, tel in enumerate(ecritures)]
        self._client('Voisin', telephone='0612345679')
        self._client('Prolonge', telephone='06123456780')
        self._dossiers(clients[2], 1, 1)
        attendu = [self._attendu(c, f'Client{i}') for i, c in
                   enumerate(clients)]
        attendu[2].update(nb_devis=1, nb_chantiers=1)
        for ecriture in ecritures:
            lead = self._lead(telephone=ecriture)
            self.assertEqual(self._match(lead), attendu, ecriture)

    def test_numero_court_compare_en_entier(self):
        client = self._client('Court', telephone='05 22 11')
        self._client('Long', telephone='0612052211')
        self.assertEqual(self._match(self._lead(telephone='052211')),
                         [self._attendu(client, 'Court')])
        self.assertEqual(self._match(self._lead(telephone='0000')), [])

    def test_telephone_puis_email_sans_doublon(self):
        par_email = self._client('Mail', email='duo@example.com')
        les_deux = self._client('Deux', telephone='0612000111',
                                email='deux@example.com')
        lead = self._lead(telephone='0612000111', email='duo@example.com')
        self.assertEqual(self._match(lead), [
            self._attendu(les_deux, 'Deux'),
            self._attendu(par_email, 'Mail')])
        Client.objects.filter(pk=les_deux.pk).update(email='duo2@example.com')
        lead2 = self._lead(telephone='0612000111', email='duo2@example.com')
        les_deux.refresh_from_db()
        self.assertEqual(self._match(lead2),
                         [self._attendu(les_deux, 'Deux')])

    def test_meme_nom_seul_non_rapproche(self):
        self._client('Sablier', prenom='Noor', telephone='0612999999',
                     email='noor@example.com')
        lead = self._lead(nom='Sablier', prenom='Noor',
                          telephone='0612000222', email='n2@example.com')
        self.assertEqual(self._match(lead), [])

    def test_aucun(self):
        self._client('Orvane', telephone='0612999999',
                     email='o@example.com')
        self._client('Vide')
        self.assertEqual(self._match(self._lead()), [])

    def test_autre_societe_jamais_rendu(self):
        self._client('Ailleurs', company=self.autre, telephone='0612000333',
                     email='ailleurs@example.com')
        lead = self._lead(telephone='0612000333',
                          email='ailleurs@example.com')
        self.assertEqual(self._match(lead), [])

    def test_portee_du_role_respectee(self):
        role = Role.objects.create(
            company=self.company, nom='Commercial portée propre',
            permissions=list(COMMERCIAL_PERMISSIONS) + [SCOPE_SELF])
        borne = User.objects.create_user(
            username='l5f25-borne', password='x', company=self.company,
            role=role)
        sien = self._client('Sien', telephone='0612000444',
                            created_by=borne)
        self._client('Hors', telephone='0612000444', created_by=self.user)
        lead = self._lead(user=borne, telephone='0612000444')
        self.assertEqual(self._match(lead, borne),
                         [self._attendu(sien, 'Sien')])


class ClientMatchBudgetTests(TestCase):
    """L5F-026 — le rapprochement cherche par requête : même nombre de requêtes
    avec 3 et 300 clients, et seuls les clients trouvés sont lus."""

    TEL = '0612000555'

    def setUp(self):
        self.company = Company.objects.create(
            nom='L5F26 Solaire', slug='l5f26-budget')
        self.user = User.objects.create_user(
            username='l5f26-resp', password='x', company=self.company,
            role_legacy='responsable')
        self.lead = Lead.objects.create(
            company=self.company, nom='Sablier', owner=self.user,
            telephone=self.TEL, email='lead-l5f26@example.com')

    def _semer(self, debut, fin, telephone):
        for i in range(debut, fin):
            Client.objects.create(
                company=self.company, nom=f'C{i}', telephone=telephone,
                email=f'c{i}@example.com')

    def _mesurer(self):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.user)}'))
        lus = []

        def _compter(sender, instance, **kwargs):
            lus.append(instance.pk)

        post_init.connect(_compter, sender=Client)
        try:
            with CaptureQueriesContext(connection) as requetes:
                resp = api.get(f'{LEADS}{self.lead.pk}/client-match/')
        finally:
            post_init.disconnect(_compter, sender=Client)
        self.assertEqual(resp.status_code, 200, resp.content)
        return len(requetes), len(lus), len(resp.data)

    def test_meme_budget_avec_3_et_300_clients_trouves(self):
        self._semer(0, 3, self.TEL)
        self._mesurer()  # amorce les caches de la première requête
        petit, _, trouves = self._mesurer()
        self.assertEqual(trouves, 3)
        self._semer(3, 300, self.TEL)
        grand, _, trouves = self._mesurer()
        self.assertEqual(trouves, 300)
        self.assertEqual(grand, petit)

    def test_les_clients_non_trouves_ne_sont_pas_lus(self):
        self._semer(0, 3, self.TEL)
        self._semer(3, 300, '0699111222')
        _, lus, trouves = self._mesurer()
        self.assertEqual(trouves, 3)
        self.assertEqual(lus, 3)
