"""SEC — chaque route publique du portail : ce qui la ferme, son plafond, ce qui s'écrit.

Une route neuve absente de ``ROUTES`` ou de ``SANS_JETON`` fait rougir le premier test."""
import logging
from threading import Barrier, Thread
from unittest import mock

from django.core.cache import cache
from django.db import connection
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.dsr_provider import anonymiser_client
from apps.installations.models import Installation, Intervention
from apps.portail import lien_dossier, public_urls
from apps.portail.models import InvitationPortail, LienDossierClient
from apps.portail.services import (
    accepter_invitation_portail, inviter_membre_portail, provisionner_compte_portail_client, revoquer_acces_client,
)
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_facture
from apps.ventes.models import Devis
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

    def test_q_l_invitation_survit_au_compte_de_l_invitant_et_le_client_la_retire(self):
        """Question Q (02/01/2027) : désactiver UN compte n'est pas couper le client."""
        CustomUser.objects.filter(pk=self.admin.pk).update(is_active=False)
        verifier = {'token': self.invitation.token_invitation}
        self.assertEqual(self.api.post(f'{BASE}invitations/verifier/', verifier, format='json').status_code, 200)
        CustomUser.objects.filter(pk=self.admin.pk).update(is_active=True, must_change_password=False)
        self.admin.refresh_from_db()
        client = APIClient()
        client.force_authenticate(self.admin)
        equipe = '/api/django/portail/mon-equipe/'
        self.assertEqual([x['email'] for x in client.get(equipe).json()['results']], ['collegue@example.invalid'])
        self.assertEqual(client.post(f'{equipe}{self.invitation.pk}/revoquer/').status_code, 200)
        self._mort()

    def test_q_l_invite_entre_meme_si_l_invitant_est_desactive(self):
        CustomUser.objects.filter(pk=self.admin.pk).update(is_active=False)
        r = self.api.post(f'{BASE}invitations/accepter/', {
            'token': self.invitation.token_invitation, 'mot_de_passe': MDP}, format='json')
        self.assertIn(r.status_code, (200, 201), r.content)
        self.assertTrue(CustomUser.objects.get(email='collegue@example.invalid').is_active)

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

    def test_efface_ses_adresses_et_celles_de_ses_collegues_sortent(self):
        """SEC-8 (loi 09-08)."""
        collegue = accepter_invitation_portail(self.invitation.token_invitation, MDP)
        type(collegue).objects.filter(pk=collegue.pk).update(
            first_name='Omar', last_name='Tazi', avatar_key='photos/omar.jpg')
        anonymiser_client(self.co, self.client_a, motif='essai')
        for compte in (self.admin, collegue):
            compte.refresh_from_db()
            self.assertEqual((compte.username, compte.email, compte.is_active),
                             (f'portail-efface-{compte.pk}', '', False))
            self.assertEqual((compte.first_name, compte.last_name, compte.avatar_key), ('', '', ''))
        self.invitation.refresh_from_db()
        self.assertEqual((self.invitation.email, self.invitation.statut), ('', InvitationPortail.Statut.ACCEPTEE))

    def test_l_identifiant_cree_est_dit_meme_si_l_e_mail_etait_pris(self):
        """SEC-9 — sans lui, l'invité ne peut pas se connecter."""
        CustomUser.objects.create_user(username='collegue@example.invalid', password=MDP)
        r = self.api.post(f'{BASE}invitations/accepter/',
                          {'token': self.invitation.token_invitation, 'mot_de_passe': MDP}, format='json')
        self.assertEqual(r.json()['identifiant'], 'collegue@example.invalid-2')
        self.assertTrue(CustomUser.objects.get(username=r.json()['identifiant']).check_password(MDP))


class SuiviFermeTests(TestCase):
    """SEC-6, SEC-7 — le lien de suivi et le compte rendu se ferment comme « Votre dossier »."""

    SUIVI = '/api/django/public/installations/'

    def setUp(self):
        cache.clear()
        self.co = make_company('sec-suivi', 'SEC Suivi')
        self.client_a = make_client(self.co, 'Alpha')
        self.chantier = Installation.objects.create(
            company=self.co, reference='CHT-SEC', client=self.client_a, statut='receptionne')
        self.visite = Intervention.objects.create(
            company=self.co, installation=self.chantier, type_intervention='pose', date_prevue=timezone.localdate())
        self.jeton = self.visite.ensure_lien_client_token()
        self.api = APIClient()

    def _reponses(self, jeton):
        base = f'{self.SUIVI}intervention/{jeton}/'
        jour = timezone.localdate().isoformat()
        return [self.api.get(base).status_code, self.api.get(f'{base}societe/').status_code,
                self.api.post(f'{base}date-de-pose/', {'reponse': 'confirmer', 'date': jour},
                              format='json').status_code,
                self.api.post(f'{base}panne/', {'description': 'Plus de courant'}, format='json').status_code]

    def test_societe_suspendue_ou_client_efface_plus_rien_ne_s_ouvre_ni_ne_s_ecrit(self):
        self.assertEqual(self._reponses(self.jeton)[0], 200)
        causes = {
            'société suspendue': lambda: Company.objects.filter(pk=self.co.pk).update(actif=False),
            'client effacé': lambda: anonymiser_client(self.co, self.client_a, motif='essai'),
        }
        for cause, couper in causes.items():
            with self.subTest(cause):
                cache.clear()
                Company.objects.filter(pk=self.co.pk).update(actif=True)
                couper()
                self.assertEqual(self._reponses(self.jeton), [404] * 4)

    def test_le_compte_rendu_aussi(self):
        with mock.patch('apps.installations.public_views._rapport_publiable', return_value=True):
            Intervention.objects.filter(pk=self.visite.pk).update(lien_rapport_token='jeton-rapport')
            base = f'{self.SUIVI}intervention-rapport/jeton-rapport/'
            self.assertEqual(self.api.get(base).status_code, 200)
            anonymiser_client(self.co, self.client_a, motif='essai')
            chemins = ('', 'pdf/', 'societe/', 'photos/1/')
            self.assertEqual([self.api.get(base + s).status_code for s in chemins], [404] * 4)

    def test_changer_de_jeton_ne_remet_pas_le_plafond_a_zero(self):
        codes = [self.api.get(f'{self.SUIVI}intervention/faux-{i}/').status_code for i in range(125)]
        self.assertEqual((codes.count(404), codes.count(429)), (120, 5))
        cache.clear()
        autres = [Intervention.objects.create(company=self.co, installation=self.chantier, type_intervention='pose',
                                              date_prevue=timezone.localdate()).ensure_lien_client_token()
                  for _ in range(5)]
        vrais = [self.api.get(f'{self.SUIVI}intervention/{autres[i % 5]}/').status_code for i in range(125)]
        self.assertEqual(vrais, [200] * 125)  # un même réseau, cinq clients : personne n'est freiné


class SaisiesDuClientTests(TestCase):
    """SEC-10, SEC-11 — un client connecté : plafond par compte, et jamais d'erreur du serveur."""

    def setUp(self):
        cache.clear()
        self.co = make_company('sec-saisie', 'SEC Saisie')
        self.client_a = make_client(self.co, 'Alpha')
        self.admin, _ = provisionner_compte_portail_client(self.co, self.client_a.pk)
        CustomUser.objects.filter(pk=self.admin.pk).update(must_change_password=False)
        self.admin.refresh_from_db()
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def test_plafonds(self):
        for adresse, corps, permis in (
                ('mon-equipe', lambda i: {'email': f'c{i}@example.invalid'}, 20),
                ('mes-demandes-sav', lambda i: {'sujet': f'Panne {i}'}, 30)):
            with self.subTest(adresse):
                codes = [self.api.post(f'/api/django/portail/{adresse}/', corps(i), format='json').status_code
                         for i in range(permis + 2)]
                self.assertEqual((codes.count(201), codes.count(429)), (permis, 2))
                self.assertEqual(self.api.get(f'/api/django/portail/{adresse}/').status_code, 200)

    def test_une_saisie_impossible_est_un_400(self):
        cas = [('mon-equipe', {'email': v}) for v in (1, ['a'], 'a\x00@b.ma', 'pas un email', 'a' * 300 + '@b.ma')]
        cas += [('mes-demandes-sav', {'sujet': v}) for v in (1, {'a': 1}, 'a\x00')]
        cas += [('mes-demandes-sav', {'sujet': 'x', 'description': ['a']})]
        cas += [('mes-demandes-sav', {'sujet': 'x', 'chantier': v}) for v in (['a'], {'a': 1}, 'abc')]
        for adresse, corps in cas:
            with self.subTest(corps=str(corps)[:60]):
                r = self.api.post(f'/api/django/portail/{adresse}/', corps, format='json')
                self.assertEqual(r.status_code, 400, r.content[:200])

    def test_le_nom_du_signataire_est_un_texte(self):
        devis = Devis.objects.create(company=self.co, client=self.client_a, reference='DEV-SEC-1', statut='envoye')
        for nom in (1, ['a'], 'a\x00', 'a' * 201):
            with self.subTest(nom=str(nom)[:20]):
                r = self.api.post(f'/api/django/portail/mes-devis/{devis.pk}/accepter/',
                                  {'nom': nom, 'consent_esign': True, 'accepte_conditions': True}, format='json')
                self.assertEqual((r.status_code, 'nom' in r.json()), (400, True), r.content[:200])

    def test_un_client_illisible_ou_une_date_impossible_est_dit(self):
        from apps.portail.views_externes import MesCommissionsPortailPartenaireViewSet as Releve
        requete = mock.Mock(query_params={'debut': '2026-02-30'})
        self.assertEqual(list(Releve._bornes(requete)[2]), ['debut'])
        bureau = CustomUser.objects.create_superuser('sec-bureau', 'b@example.invalid', MDP, company=self.co)
        self.api.force_authenticate(bureau)
        r = self.api.post('/api/django/portail/comptes-portail/ouvrir-acces/', {'client': '²'}, format='json')
        self.assertEqual(r.status_code, 400, r.content[:200])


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
