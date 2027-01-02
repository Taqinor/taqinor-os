"""SEC — chaque route publique du portail : ce qui la ferme, son plafond, ce qui s'écrit.

Une route neuve absente de ``ROUTES`` ou de ``SANS_JETON`` fait rougir le premier test."""
import logging
from threading import Barrier, Thread

from django.core.cache import cache
from django.db import connection
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.dsr_provider import anonymiser_client
from apps.portail import lien_dossier, public_urls
from apps.portail.models import InvitationPortail, LienDossierClient
from apps.portail.services import inviter_membre_portail, provisionner_compte_portail_client, revoquer_acces_client
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_facture
from authentication.models import Company, CustomUser
from core.models import TenantTheme

BASE = '/api/django/public/portail/'
MDP = 'Un-mot-de-passe-solide-2026'
#: Route par jeton : (méthode, suite de l'adresse, appels permis par minute).
ROUTES = {
    'portail-dossier': ('get', '', 60),
    'portail-dossier-facture-pdf': ('get', 'factures/{f}/pdf/', 10),
    'portail-dossier-virement': ('post', 'factures/{f}/virement-effectue/', 10),
    'portail-dossier-reponse-devis': ('post', 'devis/1/reponse/', 10),
    'portail-dossier-document': ('get', 'documents/recu/1/', 20),
}
NOUVEAU_LIEN = 'portail-dossier-nouveau-lien'
#: Jeton dans le corps, ou aucun : (méthode, adresse, appels permis, corps).
SANS_JETON = {
    'portail-theme-public': ('get', 'theme/', 60, None),
    'portail-invitation-accepter': ('post', 'invitations/accepter/', 20, {'token': 'x', 'mot_de_passe': MDP}),
    'portail-invitation-verifier': ('post', 'invitations/verifier/', 60, {'token': 'x'}),
}


class SecuriteLiensTests(TestCase):
    def setUp(self):
        cache.clear()
        self.co = make_company('sec-co', 'SEC')
        self.client_a = make_client(self.co, 'Alpha')
        self.facture = make_facture(self.co, self.client_a)
        self.api = APIClient()

    def _appel(self, route, token):
        methode, suite, _ = ROUTES[route]
        return getattr(self.api, methode)(f'{BASE}dossier/{token}/{suite.format(f=self.facture.pk)}')

    def test_chaque_route_publique_est_dans_le_tableau(self):
        self.assertEqual({r.name for r in public_urls.urlpatterns}, {*ROUTES, NOUVEAU_LIEN, *SANS_JETON})

    def test_coupe_expire_anonymise_ou_societe_fermee_tout_se_ferme(self):
        causes = {
            'coupé par le bureau': lambda li: lien_dossier.fermer(self.co, li.client_id),
            "accès du client retiré": lambda li: revoquer_acces_client(self.co, li.client_id),
            'expiré': lambda li: LienDossierClient.objects.filter(pk=li.pk).update(expire_le=timezone.now()),
            'société fermée': lambda li: Company.objects.filter(pk=self.co.pk).update(actif=False),
            'client anonymisé': lambda li: anonymiser_client(self.co, self.client_a, motif='essai'),
        }
        for cause, couper in causes.items():
            Company.objects.filter(pk=self.co.pk).update(actif=True)
            lien = lien_dossier.ouvrir(self.co, self.client_a, None)
            self.assertEqual(self._appel('portail-dossier', lien.token).status_code, 200)
            couper(lien)
            for route in ROUTES:
                with self.subTest(cause, route=route):
                    cache.clear()
                    r = self._appel(route, lien.token)
                    inconnu = self._appel(route, 'x' * 43)
                    self.assertEqual((r.status_code, r.json()['detail']), (404, inconnu.json()['detail']))

    def test_aucune_reponse_n_est_gardee_ni_indexee(self):
        token = lien_dossier.ouvrir(self.co, self.client_a, None).token
        reponses = [self._appel(route, t) for route in ROUTES for t in (token, 'x' * 43)]
        reponses += [self.api.post(f'{BASE}dossier/{t}/nouveau-lien/') for t in (token, 'x' * 43)]
        for r in reponses:
            self.assertEqual((r['Cache-Control'], r['X-Robots-Tag'], r['Referrer-Policy']),
                             ('no-store', 'noindex, nofollow', 'no-referrer'), r.request['PATH_INFO'])

    def test_chaque_route_a_son_plafond_meme_pour_un_jeton_devine(self):
        for route, (_, _, permis) in ROUTES.items():
            with self.subTest(route):
                cache.clear()
                # Un jeton différent à chaque fois : deviner ne remet pas le compteur à zéro.
                codes = [self._appel(route, f'{n:043d}').status_code for n in range(permis + 1)]
                self.assertEqual(codes, [404] * permis + [429])
        cache.clear()
        codes = [self.api.post(f'{BASE}dossier/{n:043d}/nouveau-lien/').status_code for n in range(11)]
        self.assertEqual(codes, [200] * 10 + [429])
        for route, (methode, adresse, permis, corps) in SANS_JETON.items():
            with self.subTest(route):
                cache.clear()
                codes = [getattr(self.api, methode)(BASE + adresse, corps, format='json').status_code
                         for _ in range(permis + 1)]
                self.assertEqual((codes.count(429), codes[-1]), (1, 429))

    def test_le_jeton_ne_s_ecrit_dans_aucun_journal(self):
        token = lien_dossier.ouvrir(self.co, self.client_a, None).token
        with self.assertLogs(level='DEBUG') as journal:
            logging.getLogger('essai').warning('ouverture de %s', f'{BASE}dossier/{token}/')
            for route in ROUTES:
                self._appel(route, token)
        self.assertNotIn(token, '\n'.join(journal.output))

    def test_le_domaine_d_une_societe_fermee_ne_mene_a_rien(self):
        TenantTheme.objects.update_or_create(
            company=self.co, defaults={'domaine': 'sec.exemple.test', 'nom_affichage': 'Solaire SEC'})
        with self.settings(ALLOWED_HOSTS=['*']):
            def nom():
                return self.api.get(f'{BASE}theme/', HTTP_HOST='sec.exemple.test').json()['nom_affichage']
            self.assertEqual(nom(), 'Solaire SEC')
            Company.objects.filter(pk=self.co.pk).update(actif=False)
            self.assertFalse(nom())


class InvitationCoupeeTests(TestCase):
    """Une invitation vaut un compte : elle se ferme avec l'accès du client qui invite."""

    def setUp(self):
        cache.clear()
        self.co = make_company('sec-inv', 'SEC Invitation')
        self.client_a = make_client(self.co, 'Alpha')
        self.admin, _ = provisionner_compte_portail_client(self.co, self.client_a.pk)
        self.invitation = inviter_membre_portail(self.co, self.client_a.pk, 'collegue@example.invalid', 'lecture')
        self.api = APIClient()

    def _mort(self):
        corps = {'token': self.invitation.token_invitation}
        self.assertEqual([
            self.api.post(f'{BASE}invitations/verifier/', corps, format='json').status_code,
            self.api.post(f'{BASE}invitations/accepter/', {**corps, 'mot_de_passe': MDP}, format='json').status_code,
        ], [404, 404])
        self.assertFalse(CustomUser.objects.filter(email='collegue@example.invalid').exists())

    def test_acces_retire(self):
        revoquer_acces_client(self.co, self.client_a.pk)
        self.invitation.refresh_from_db()
        self.assertEqual(self.invitation.statut, InvitationPortail.Statut.REVOQUEE)
        self._mort()

    def test_invitation_restee_en_attente_apres_une_ancienne_coupure(self):
        type(self.invitation.compte_portail_client).objects.update(actif=False)
        self._mort()

    def test_societe_fermee(self):
        Company.objects.filter(pk=self.co.pk).update(actif=False)
        self._mort()

    def test_client_anonymise_ses_comptes_se_ferment_aussi(self):
        anonymiser_client(self.co, self.client_a, motif='essai')
        self.admin.refresh_from_db()
        self.assertFalse(self.admin.is_active)
        self._mort()


class InvitationUneFoisTests(TransactionTestCase):
    def test_deux_envois_a_la_fois_un_seul_compte(self):
        co = Company.objects.create(nom='SEC Une fois', slug='sec-une-fois')
        client = make_client(co, 'Alpha')
        provisionner_compte_portail_client(co, client.pk)
        jeton = inviter_membre_portail(co, client.pk, 'deux@example.invalid', 'lecture').token_invitation
        cache.clear()
        depart, codes = Barrier(2), []

        def envoyer():
            try:
                depart.wait(10)
                codes.append(APIClient().post(f'{BASE}invitations/accepter/', {
                    'token': jeton, 'mot_de_passe': MDP}, format='json').status_code)
            finally:
                connection.close()
        fils = [Thread(target=envoyer) for _ in range(2)]
        for fil in fils:
            fil.start()
        for fil in fils:
            fil.join(60)
        self.assertEqual(sorted(codes), [200, 404])
        self.assertEqual(CustomUser.objects.filter(email='deux@example.invalid').count(), 1)
