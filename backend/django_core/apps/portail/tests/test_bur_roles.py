"""BUR-1 à BUR-6 — l'écran « Portail client, Administration » côté bureau : ce que
chaque rôle livré peut lire et faire. Le serveur refuse ce que l'écran cache."""
import json
import pathlib
from datetime import date
from decimal import Decimal
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.installations.models import Installation, Intervention
from apps.portail import avis_virement
from apps.portail.models import ComptePortailClient, DemandeTicketPortail, DocumentClientPortail
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_facture
from apps.records.models import Activity
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES, RESPONSABLE_PERMISSIONS
from authentication.models import CustomUser

CONTRATS = pathlib.Path(__file__).parents[1] / 'contract_samples'
ROLES_LIVRES = {**dict(CANONICAL_SYSTEM_ROLES), 'Responsable': RESPONSABLE_PERMISSIONS}
P = '/api/django/portail/'
LISTES = ('comptes-portail', 'liens-envoyes', 'activite-clients', 'virements-annonces', 'acceptations-devis-portail',
          'paiements-facture-portail', 'documents-client-portail', 'jalons-chantier-portail',
          'demandes-ticket-portail')


def _contrat(nom):
    return json.loads((CONTRATS / nom).read_text(encoding='utf-8'))


@override_settings(PUBLIC_BASE_URL='https://erp.exemple.test')
class BureauPortailTests(TestCase):
    def setUp(self):
        cache.clear()
        self.co = make_company('bur-co', 'BUR')
        self.client_a = make_client(self.co, 'Alaoui')
        self.client_a.prenom, self.client_a.telephone = 'Nadia', '+212600000801'
        self.client_a.save()
        self.compte = ComptePortailClient.objects.create(
            company=self.co, client=self.client_a, token_acces='bur-jeton')
        self.chantier = Installation.objects.create(
            company=self.co, client=self.client_a, reference='CHT-BUR-1', site_ville='Tanger')
        self.pose = Intervention.objects.create(
            company=self.co, installation=self.chantier,
            type_intervention=Intervention.Type.POSE, date_prevue=date.today())
        self.pose.ensure_lien_client_token()
        self.facture = make_facture(self.co, self.client_a)
        self.demande = DemandeTicketPortail.objects.create(
            company=self.co, client=self.client_a, sujet='Panne', description='Rien ne marche')
        self.document = DocumentClientPortail.objects.create(company=self.co, client=self.client_a)

    def _api(self, nom):
        role, _ = Role.objects.get_or_create(company=self.co, nom=nom, defaults={
            'permissions': list(ROLES_LIVRES[nom]), 'est_systeme': True})
        user, _ = CustomUser.objects.get_or_create(
            username='bur-' + nom.replace(' ', '-').lower(), defaults={'company': self.co, 'role': role})
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _codes(self, nom):
        api = self._api(nom)
        return [api.get(f'{P}{liste}/').status_code for liste in LISTES]

    def test_bur1_ce_que_chaque_role_lit(self):
        oui, non = 200, 403
        self.assertEqual(self._codes('Directeur'), [oui] * 9)
        self.assertEqual(self._codes('Responsable'), [oui] * 9)
        # Le chantier n'est pas dans ses droits : l'écran ne montre pas l'onglet des jalons.
        self.assertEqual(self._codes('Commercial responsable'), [oui] * 7 + [non, oui])
        # Question M : la commerciale lit « Liens envoyés », et rien d'autre ici.
        self.assertEqual(self._codes('Commercial'), [non, oui] + [non] * 7)
        for nom in ('Technicien', 'Viewer'):
            self.assertEqual(self._codes(nom), [non] * 9, nom)

    def test_m_la_commerciale_lit_les_liens_de_ses_clients_sans_votre_dossier(self):
        from apps.portail import lien_dossier
        api = self._api('Commercial')
        elle = CustomUser.objects.get(username='bur-commercial')
        a_elle = make_client(self.co, 'Bennani')
        type(a_elle).objects.filter(pk=a_elle.pk).update(created_by=elle)
        pose = Intervention.objects.create(
            company=self.co, type_intervention=Intervention.Type.POSE, date_prevue=date.today(),
            installation=Installation.objects.create(company=self.co, client=a_elle, reference='CHT-BUR-2'))
        pose.ensure_lien_client_token()
        for client in (a_elle, self.client_a):
            lien_dossier.ouvrir(self.co, client, None)
        lus = [(x['type'], x['client']) for x in api.get(P + 'liens-envoyes/').json()]
        self.assertEqual(lus, [('suivi', a_elle.pk)])
        lus = self._api('Responsable').get(P + 'liens-envoyes/').json()
        self.assertEqual(len(lus), 4)

        # Question S — elle remet et renvoie le lien de suivi de SES clients, sans jamais le couper.
        a_lui, a_autrui = (f'{P}liens-envoyes/suivi/{pk}/' for pk in (pose.pk, self.pose.pk))
        self.assertEqual([api.post(a_lui).status_code, api.post(a_autrui).status_code,
                          api.delete(a_lui).status_code], [200, 404, 403])
        self.assertEqual(self._api('Technicien').post(a_autrui).status_code, 403)
        pose.refresh_from_db()
        self.assertTrue(pose.lien_client_token)

    def test_bur1_un_commercial_n_ecrit_rien_par_l_adresse(self):
        """L'écran lui est fermé ; le serveur répondait pourtant à ces gestes."""
        gestes = (
            ('patch', f'comptes-portail/{self.compte.pk}/', {'actif': False}),
            ('post', 'comptes-portail/', {'client': self.client_a.pk}),
            ('post', f'comptes-portail/{self.compte.pk}/provisionner-acces/', {}),
            ('delete', f'liens-envoyes/suivi/{self.pose.pk}/', None),
            ('post', f'clients/{self.client_a.pk}/lien-dossier/', {}),
            ('delete', f'clients/{self.client_a.pk}/lien-dossier/', None),
            ('post', f'documents-client-portail/{self.document.pk}/marquer_traite/', {}),
            ('post', f'demandes-ticket-portail/{self.demande.pk}/prendre_en_charge/', {}),
            ('post', f'demandes-ticket-portail/{self.demande.pk}/refuser/', {'motif': 'non'}),
        )
        for nom in ('Commercial', 'Technicien'):
            api = self._api(nom)
            for methode, chemin, corps in gestes:
                r = getattr(api, methode)(P + chemin, corps, format='json')
                self.assertEqual(r.status_code, 403, f'{nom} {methode} {chemin}')
        self.compte.refresh_from_db()
        self.pose.refresh_from_db()
        self.demande.refresh_from_db()
        self.assertTrue(self.compte.actif and self.pose.lien_client_token)
        self.assertEqual(self.demande.statut, DemandeTicketPortail.Statut.SOUMISE)

    def test_bur1_le_responsable_ferme_un_acces_seul_le_directeur_le_rouvre(self):
        url = f'{P}comptes-portail/{self.compte.pk}/'
        resp, directeur = self._api('Commercial responsable'), self._api('Directeur')
        self.assertEqual(resp.patch(url, {'actif': False}, format='json').status_code, 200)
        self.assertEqual(resp.patch(url, {'actif': True}, format='json').status_code, 403)
        self.assertEqual(directeur.patch(url, {'actif': True}, format='json').status_code, 200)

    def test_bur3_le_commercial_responsable_remet_le_lien(self):
        url = f'{P}liens-envoyes/suivi/{self.pose.pk}/'
        r = self._api('Commercial responsable').post(url)
        self.assertEqual(r.status_code, 200, r.content)
        lien = r.json()
        self.assertEqual(set(lien), set(_contrat('lien_suivi_a_remettre.json')['exemple']))
        self.pose.refresh_from_db()
        self.assertEqual(lien['url'], f'https://erp.exemple.test/intervention/{self.pose.lien_client_token}')
        self.assertIn(lien['url'], lien['message'])
        self.assertTrue(lien['wa_url'].startswith('https://wa.me/212600000801'), lien['wa_url'])
        jeton = lien['url'].rsplit('/', 1)[1]
        self.assertEqual(APIClient().get(
            f'/api/django/public/installations/intervention/{jeton}/').status_code, 200)

    def test_bur3_sans_numero_le_lien_se_copie_et_annule_ou_oppose_rien_ne_part(self):
        url = f'{P}liens-envoyes/suivi/{self.pose.pk}/'
        api = self._api('Responsable')
        type(self.client_a).objects.filter(pk=self.client_a.pk).update(telephone='')
        lien = api.post(url).json()
        self.assertTrue(lien['url'] and lien['motif'])
        self.assertIsNone(lien['wa_url'])
        with patch('apps.crm.selectors.peut_contacter', return_value=False):
            self.assertEqual(api.post(url).status_code, 409)
        Installation.objects.filter(pk=self.chantier.pk).update(annule=True)
        self.assertEqual(api.post(url).status_code, 409)
        ailleurs = APIClient()
        ailleurs.force_authenticate(CustomUser.objects.create_user(
            username='bur-autre', password='x', company=make_company('bur-b', 'BURB'), role_legacy='admin'))
        self.assertEqual(ailleurs.post(url).status_code, 404)

    def test_bur4_enregistrer_un_reglement_demande_le_droit_d_encaisser(self):
        self.assertNotIn('encaisser', ROLES_LIVRES['Responsable'])
        url = P + 'paiements-facture-portail/0/rapprocher/'
        self.assertEqual(self._api('Responsable').post(url).status_code, 403)
        self.assertEqual(self._api('Commercial responsable').post(url).status_code, 404)

    def test_bur5_le_bureau_lit_les_virements_annonces(self):
        avis_virement.annoncer(self.facture, date.today(), Decimal('1200'))
        api = self._api('Commercial responsable')
        ligne, = api.get(P + 'virements-annonces/').json()
        self.assertEqual(set(ligne), set(_contrat('virements_annonces.json')['exemple']))
        self.assertEqual((ligne['facture'], ligne['client_nom'], ligne['montant'], ligne['a_verifier']),
                         (self.facture.pk, 'Nadia Alaoui', '1200.00', True))
        Activity.objects.filter(summary=avis_virement.RESUME_TACHE).update(done=True)
        self.assertFalse(api.get(P + 'virements-annonces/').json()[0]['a_verifier'])
        ailleurs = APIClient()
        ailleurs.force_authenticate(CustomUser.objects.create_user(
            username='bur-c', password='x', company=make_company('bur-c', 'BURC'), role_legacy='admin'))
        self.assertEqual(ailleurs.get(P + 'virements-annonces/').json(), [])

    def test_bur6_la_panne_signalee_par_le_lien_selon_le_role(self):
        """La panne que le client signale par son lien : les responsables la
        lisent et la traitent ; un Commercial, ou un Technicien à qui elle
        n'est pas confiée, ne l'ouvre pas, même par son adresse."""
        from apps.sav.signalement_client import signaler_panne
        signaler_panne(self.chantier, 'Plus de production depuis ce matin')
        ticket = self.chantier.tickets.get()
        adresse = f'/api/django/sav/tickets/{ticket.pk}/'
        for nom in ('Directeur', 'Responsable', 'Commercial responsable'):
            with self.subTest(nom):
                api = self._api(nom)
                self.assertEqual(api.get(adresse).status_code, 200)
                self.assertEqual(api.patch(adresse, {'priorite': 'haute'}, format='json').status_code, 200)
        for nom in ('Commercial', 'Technicien'):
            with self.subTest(nom):
                api = self._api(nom)
                self.assertEqual(api.get(adresse).status_code, 404)
                self.assertIn(api.patch(adresse, {'priorite': 'basse'}, format='json').status_code, (403, 404))
        ticket.refresh_from_db()
        self.assertEqual(ticket.priorite, 'haute')
