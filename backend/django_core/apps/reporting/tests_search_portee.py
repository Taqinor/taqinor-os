"""P47-03 (rejeu des droits du tour 7, chantiers L5) — la recherche globale
applique la portée et le masque des montants de la liste de chaque objet.

Règle tenue PAR LA ROUTE : un résultat rendu à un profil s'ouvre (200) par la
route de détail de son objet avec ce même profil ; un objet que cette route
lui refuse n'apparaît jamais dans ses résultats."""
from datetime import date

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation, Intervention
from apps.reporting import search
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS, TECHNICIEN_PERMISSIONS)
from apps.sav.models import Ticket
from core.texte_libre import MENTION

User = get_user_model()
RECHERCHE = '/api/django/reporting/search/'
DETAILS = {'ticket': '/api/django/sav/tickets/{}/',
           'chantier': '/api/django/installations/chantiers/{}/',
           'client': '/api/django/crm/clients/{}/'}
MOT = 'Zephyrine'
CHIFFRE = '98765'


class DeclarationDesPorteesTests(SimpleTestCase):
    def test_chaque_groupe_declare_sa_portee(self):
        """Un groupe ajouté demain dit sa portée, ou dit qu'il n'en a pas."""
        declares = (*search._PORTEE_DES_GROUPES, *search._PORTEE_DANS_LA_SPEC,
                    *search._SANS_PORTEE)
        self.assertEqual(len(declares), len(set(declares)))
        self.assertEqual({cle for cle, _ in search._SEARCH_SPECS}, set(declares))


class RecherchePorteeTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='p47-03', nom='P47-03')
        self.directeur = self._compte('Directeur', DIRECTEUR_PERMISSIONS)
        self.tech = self._compte('Technicien', TECHNICIEN_PERMISSIONS)
        self.tech2 = self._compte('Technicien 2', TECHNICIEN_PERMISSIONS)
        self.commercial = self._compte('Commercial', COMMERCIAL_PERMISSIONS)
        client = Client.objects.create(
            company=self.company, nom=MOT, created_by=self.directeur)
        self.chantier = Installation.objects.create(
            company=self.company, reference=f'CHT-{MOT}', client=client,
            created_by=self.directeur)
        # Le technicien n'est PAS responsable du chantier : il y intervient.
        Intervention.objects.create(
            company=self.company, installation=self.chantier, technicien=self.tech,
            type_intervention='pose', date_prevue=date(2026, 12, 28))
        # La coupe à 40 caractères tombe DANS le montant : coupé avant d'être
        # masqué, « 9876 » ne serait plus reconnu comme un montant.
        description = f'{MOT} goulotte à refaire, reste {CHIFFRE} DH sur le solde'
        self.assertTrue(description[:40].endswith(CHIFFRE[:4]))
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-P4703', client=client,
            installation=self.chantier, type=Ticket.Type.CORRECTIF,
            description=description, created_by=self.directeur,
            technicien_responsable=self.tech)

    def _compte(self, nom, permissions):
        role = Role.objects.create(
            company=self.company, nom=nom, permissions=list(permissions))
        return User.objects.create_user(
            username=f'p4703-{nom}', password='x', company=self.company, role=role)

    def _api(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _groupes(self, user, q=MOT):
        r = self._api(user).get(RECHERCHE, {'q': q})
        self.assertEqual(r.status_code, 200, r.data)
        return {g['type']: g for g in r.data['groups']}

    def test_ticket_et_chantier_d_un_autre_absents(self):
        """Mutant : retirer ``_dans_la_portee`` ⇒ échec."""
        for user in (self.tech2, self.commercial):
            for q in (MOT, 'SAV-P4703', CHIFFRE):
                groupes = self._groupes(user, q)
                self.assertNotIn('ticket', groupes, (user.username, q))
                self.assertNotIn('chantier', groupes, (user.username, q))
                self.assertNotIn(CHIFFRE, str(groupes))

    def test_le_technicien_affecte_trouve_les_siens_sans_montant(self):
        groupes = self._groupes(self.tech)
        ligne = groupes['ticket']['results'][0]
        self.assertEqual(ligne['id'], self.ticket.pk)
        self.assertNotIn(CHIFFRE[:4], str(groupes))
        # La mention se lit entière : « [montant réservé » ne dit rien.
        self.assertEqual(ligne['sublabel'].partition('reste ')[2], MENTION)
        self.assertEqual([c['id'] for c in groupes['chantier']['results']],
                         [self.chantier.pk])

    def test_le_technicien_trouve_par_un_mot_de_la_description(self):
        """« goulotte » n'est que dans la description."""
        lignes = self._groupes(self.tech, 'goulotte')['ticket']['results']
        self.assertEqual([ligne['id'] for ligne in lignes], [self.ticket.pk])
        self.assertNotIn(CHIFFRE[:4], str(lignes))

    def test_le_directeur_lit_l_extrait_entier(self):
        ligne = self._groupes(self.directeur)['ticket']['results'][0]
        self.assertEqual(ligne['sublabel'], self.ticket.description[:40])

    def test_un_resultat_s_ouvre_et_un_refus_n_apparait_pas(self):
        objets = {'ticket': self.ticket.pk, 'chantier': self.chantier.pk,
                  'client': self.chantier.client_id}
        for user in (self.directeur, self.tech, self.tech2, self.commercial):
            groupes, api = self._groupes(user), self._api(user)
            for type_, pk in objets.items():
                trouve = pk in [ligne['id'] for ligne in
                                groupes.get(type_, {'results': []})['results']]
                code = api.get(DETAILS[type_].format(pk)).status_code
                if trouve:
                    self.assertEqual(code, 200, (user.username, type_))
                elif type_ != 'client':
                    self.assertIn(code, (403, 404), (user.username, type_))
