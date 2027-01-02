"""NTADM22 — impersonation auditée SOUS CONSENTEMENT.

Les deux critères d'acceptation sont testés frontalement :
  1. sans consentement, AUCUNE session n'est possible (à aucun endroit) ;
  2. les actions faites pendant une session sont distinctement marquées dans
     le journal d'audit.
"""
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.roles.models import Role
from apps.roles.permissions_registre import ADMIN_PERMISSIONS, DIRECTEUR_PERMISSIONS
from authentication.models import Company, CustomUser

from .. import impersonation_service
from ..models import SessionImpersonation


def _company(nom, slug):
    return Company.objects.create(nom=nom, slug=slug)


class ImpersonationConsentementTests(TestCase):
    """Cœur sécurité : pas de consentement ⇒ pas de session."""

    def setUp(self):
        self.tenant = _company('Client Alpha', 'client-alpha-imp')
        self.admin = CustomUser.objects.create_user(
            username='admin_alpha_imp', password='pw41827',
            company=self.tenant, role_legacy='admin')
        self.cible = CustomUser.objects.create_user(
            username='vendeur_alpha_imp', password='pw41827',
            company=self.tenant, role_legacy='normal')
        self.support = CustomUser.objects.create_user(
            username='support_editeur_imp', password='pw41827',
            is_taqinor_support=True)

    def _demande(self):
        return impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=self.support,
            motif='Diagnostic incident #4182')

    # ── 1. Sans consentement, aucune session ────────────────────────────────
    def test_demande_naît_inerte(self):
        demande = self._demande()
        self.assertFalse(demande.consentement_donne)
        self.assertFalse(demande.est_active())
        self.assertEqual(demande.statut, 'en_attente')

    def test_sans_consentement_aucun_jeton(self):
        demande = self._demande()
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.emettre_jeton_impersonation(demande)

    def test_refus_bloque_definitivement(self):
        demande = self._demande()
        impersonation_service.refuser(demande, par=self.admin)
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.donner_consentement(demande, par=self.admin)
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.emettre_jeton_impersonation(demande)

    def test_demande_expiree_jamais_autorisable_retroactivement(self):
        demande = self._demande()
        SessionImpersonation.objects.filter(pk=demande.pk).update(
            expire_le=timezone.now() - timezone.timedelta(minutes=1))
        demande.refresh_from_db()
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.donner_consentement(demande, par=self.admin)
        demande.refresh_from_db()
        self.assertFalse(demande.consentement_donne)
        self.assertTrue(demande.expiree)

    def test_motif_obligatoire(self):
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.demander_impersonation(
                utilisateur_cible=self.cible, initiee_par=self.support,
                motif='   ')
        self.assertEqual(SessionImpersonation.objects.count(), 0)

    def test_non_support_ne_peut_pas_demander(self):
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.demander_impersonation(
                utilisateur_cible=self.cible, initiee_par=self.admin,
                motif='tentative')

    # ── Consentement donné : la session devient exploitable ─────────────────
    def test_consentement_ouvre_la_session(self):
        demande = self._demande()
        impersonation_service.donner_consentement(demande, par=self.admin)
        self.assertTrue(demande.est_active())
        self.assertEqual(demande.statut, 'active')
        jeton = impersonation_service.emettre_jeton_impersonation(demande)
        self.assertTrue(jeton)

    def test_session_terminee_nest_plus_active(self):
        demande = self._demande()
        impersonation_service.donner_consentement(demande, par=self.admin)
        impersonation_service.terminer(demande)
        self.assertFalse(demande.est_active())
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.emettre_jeton_impersonation(demande)

    def test_notification_envoyee_a_l_administrateur(self):
        from apps.notifications.models import Notification
        from apps.notifications.types_evenements import EventType
        self._demande()
        self.assertTrue(Notification.objects.filter(
            recipient=self.admin,
            event_type=EventType.IMPERSONATION_REQUESTED).exists())


class ImpersonationApiTests(TestCase):
    """Gardes d'accès des endpoints (support vs Administrateur vs tiers)."""

    def setUp(self):
        self.tenant = _company('Client Beta', 'client-beta-imp')
        self.autre = _company('Client Gamma', 'client-gamma-imp')
        self.admin = CustomUser.objects.create_user(
            username='admin_beta_imp', password='pw41827',
            company=self.tenant, role_legacy='admin')
        self.admin_autre = CustomUser.objects.create_user(
            username='admin_gamma_imp', password='pw41827',
            company=self.autre, role_legacy='admin')
        self.cible = CustomUser.objects.create_user(
            username='vendeur_beta_imp', password='pw41827',
            company=self.tenant, role_legacy='normal')
        self.support = CustomUser.objects.create_user(
            username='support_beta_imp', password='pw41827',
            is_taqinor_support=True)

    def _api(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def test_demande_sans_motif_refusee_par_le_serveur(self):
        resp = self._api(self.support).post(
            '/api/django/adminops/impersonation/',
            {'utilisateur_cible': self.cible.pk, 'motif': ''}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(SessionImpersonation.objects.count(), 0)

    def test_demande_creee_par_le_support(self):
        resp = self._api(self.support).post(
            '/api/django/adminops/impersonation/',
            {'utilisateur_cible': self.cible.pk,
             'motif': 'Analyse du devis bloqué'}, format='json')
        self.assertEqual(resp.status_code, 201)
        self.assertFalse(resp.data['consentement_donne'])
        self.assertEqual(resp.data['statut'], 'en_attente')

    def test_utilisateur_normal_ne_peut_pas_demander(self):
        resp = self._api(self.cible).post(
            '/api/django/adminops/impersonation/',
            {'utilisateur_cible': self.cible.pk, 'motif': 'x'}, format='json')
        self.assertIn(resp.status_code, (401, 403))

    def test_admin_dun_autre_tenant_ne_peut_pas_consentir(self):
        demande = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=self.support,
            motif='Diagnostic')
        resp = self._api(self.admin_autre).post(
            f'/api/django/adminops/impersonation/{demande.pk}/consentir/')
        self.assertEqual(resp.status_code, 404)
        demande.refresh_from_db()
        self.assertFalse(demande.consentement_donne)

    def test_parcours_consentir_puis_demarrer(self):
        demande = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=self.support,
            motif='Diagnostic')
        # Le support ne peut pas démarrer avant le consentement.
        refus = self._api(self.support).post(
            f'/api/django/adminops/impersonation/{demande.pk}/demarrer/')
        self.assertEqual(refus.status_code, 403)

        ok = self._api(self.admin).post(
            f'/api/django/adminops/impersonation/{demande.pk}/consentir/')
        self.assertEqual(ok.status_code, 200)
        self.assertTrue(ok.data['consentement_donne'])

        demarre = self._api(self.support).post(
            f'/api/django/adminops/impersonation/{demande.pk}/demarrer/')
        self.assertEqual(demarre.status_code, 200)
        self.assertIn('access', demarre.data)

    def test_cible_directeur_l_administrateur_ne_consent_pas(self):
        """APOD4 — le jeton d'assistance porte les droits de la cible : seul un
        Directeur l'accorde sur un compte Directeur."""
        def compte(nom, codes):
            role = Role.objects.create(company=self.tenant, nom=nom, permissions=list(codes))
            return CustomUser.objects.create_user(
                username=f'apod4_{nom}', password='pw41827', company=self.tenant, role=role)
        administrateur = compte('Administrateur', ADMIN_PERMISSIONS)
        directeur = compte('Directeur', DIRECTEUR_PERMISSIONS)

        def consentir(cible, par):
            demande = impersonation_service.demander_impersonation(
                utilisateur_cible=cible, initiee_par=self.support, motif='Diagnostic')
            resp = self._api(par).post(
                f'/api/django/adminops/impersonation/{demande.pk}/consentir/')
            demande.refresh_from_db()
            return demande, resp

        demande, resp = consentir(directeur, administrateur)
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(
            resp.data['detail'],
            'Seul le Directeur consent à une session support sur un compte Directeur.')
        self.assertFalse(demande.consentement_donne)
        self.assertIsNone(demande.consentement_par)
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.emettre_jeton_impersonation(demande)
        self.assertEqual(consentir(directeur, directeur)[1].status_code, 200)
        self.assertEqual(consentir(self.cible, administrateur)[1].status_code, 200)

    def test_superuser_ne_consent_pas_pour_un_autre_tenant_ni_pour_lui(self):
        """APFS60 (C-APFS-060, D-APFS-2) — un superutilisateur rattaché à
        Gamma qui consent à SA demande sur un compte de Beta : 404, demande
        inerte ; l'auto-consentement est refusé par le service ; une cible
        superutilisateur ou support : 400, aucune demande. Mutant : remettre
        ``and not request.user.is_superuser`` dans ``_charger`` ⇒ 200."""
        su = CustomUser.objects.create_superuser(
            username='su_gamma_apfs60', password='pw41827', email='su60@example.com', company=self.autre)
        demande = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=su, motif='Diagnostic APFS60')
        resp = self._api(su).post(f'/api/django/adminops/impersonation/{demande.pk}/consentir/')
        self.assertEqual(resp.status_code, 404)
        self.assertEqual(resp.data['detail'], 'Demande introuvable.')
        demande.refresh_from_db()  # CLAUSE PERSISTANCE
        self.assertFalse(demande.consentement_donne)
        self.assertEqual(self._api(su).post(
            f'/api/django/adminops/impersonation/{demande.pk}/demarrer/').status_code, 403)
        for par in (su, demande.initiee_par, self.admin_autre):
            with self.assertRaises(impersonation_service.ImpersonationRefusee):
                impersonation_service.donner_consentement(demande, par=par)
        su_beta = CustomUser.objects.create_superuser(
            username='su_beta_apfs60', password='pw41827', email='sub60@example.com', company=self.tenant)
        propre = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=su_beta, motif='Auto APFS60')
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.donner_consentement(propre, par=su_beta)
        self.assertEqual(self._api(self.admin).post(
            f'/api/django/adminops/impersonation/{demande.pk}/consentir/').status_code, 200)
        avant = SessionImpersonation.objects.count()
        for cible in (su_beta, self.support):
            resp = self._api(self.support).post('/api/django/adminops/impersonation/', {
                'utilisateur_cible': cible.pk, 'motif': 'Cible interdite'}, format='json')
            self.assertEqual(resp.status_code, 400, resp.data)
            self.assertIn('detail', resp.data)
        self.assertEqual(SessionImpersonation.objects.count(), avant)

    def test_session_active_faux_pour_une_requete_ordinaire(self):
        resp = self._api(self.cible).get(
            '/api/django/adminops/impersonation/session-active/')
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.data['active'])


class ImpersonationAuditTests(TestCase):
    """Critère d'acceptation 2 : les actions de la session sont marquées."""

    def setUp(self):
        self.tenant = _company('Client Delta', 'client-delta-imp')
        self.admin = CustomUser.objects.create_user(
            username='admin_delta_imp', password='pw41827',
            company=self.tenant, role_legacy='admin')
        self.cible = CustomUser.objects.create_user(
            username='vendeur_delta_imp', password='pw41827',
            company=self.tenant, role_legacy='normal')
        self.support = CustomUser.objects.create_user(
            username='support_delta_imp', password='pw41827',
            is_taqinor_support=True)

    def test_ligne_daudit_marquee_pendant_une_session(self):
        from apps.audit.models import AuditLog
        from apps.audit.recorder import begin_request, end_request, record

        from ..receivers import MARQUEUR_IMPERSONATION

        demande = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=self.support,
            motif='Diagnostic incident')
        impersonation_service.donner_consentement(demande, par=self.admin)

        class _FausseRequete:
            """Requête minimale portant les revendications du jeton."""
            def __init__(self, user, claims):
                self.user = user
                self.auth = claims

        requete = _FausseRequete(self.cible, {
            impersonation_service.CLAIM_SESSION: demande.pk,
            impersonation_service.CLAIM_SUPPORT: self.support.pk,
        })
        begin_request(requete)
        try:
            record('update', company=self.tenant, user=self.cible,
                   detail='Modification du devis')
        finally:
            end_request()

        ligne = AuditLog.objects.filter(company=self.tenant).latest('id')
        self.assertIn(MARQUEUR_IMPERSONATION, ligne.detail)
        self.assertIn(f'session={demande.pk}', ligne.detail)
        self.assertIn(self.support.username, ligne.detail)

    def test_purge_ntadm37_perime_les_demandes_sans_consentement(self):
        """NTADM37 — le job quotidien périme les demandes hors délai, et une
        demande périmée n'est jamais autorisable rétroactivement."""
        from ..tasks import perimer_demandes_impersonation

        demande = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=self.support,
            motif='Diagnostic')
        SessionImpersonation.objects.filter(pk=demande.pk).update(
            expire_le=timezone.now() - timezone.timedelta(minutes=5))

        perimer_demandes_impersonation()

        demande.refresh_from_db()
        self.assertTrue(demande.expiree)
        self.assertEqual(demande.statut, 'expiree')
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.donner_consentement(demande, par=self.admin)
        with self.assertRaises(impersonation_service.ImpersonationRefusee):
            impersonation_service.emettre_jeton_impersonation(demande)

    def test_purge_ntadm37_epargne_une_session_consentie(self):
        """Une session en cours n'est jamais interrompue par le job."""
        from ..tasks import perimer_demandes_impersonation

        demande = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=self.support,
            motif='Diagnostic')
        impersonation_service.donner_consentement(demande, par=self.admin)

        perimer_demandes_impersonation()

        demande.refresh_from_db()
        self.assertFalse(demande.expiree)
        self.assertTrue(demande.est_active())

    def test_ligne_daudit_non_marquee_hors_session(self):
        from apps.audit.models import AuditLog
        from apps.audit.recorder import begin_request, end_request, record

        from ..receivers import MARQUEUR_IMPERSONATION

        class _FausseRequete:
            def __init__(self, user):
                self.user = user
                self.auth = None

        begin_request(_FausseRequete(self.cible))
        try:
            record('update', company=self.tenant, user=self.cible,
                   detail='Modification ordinaire')
        finally:
            end_request()

        ligne = AuditLog.objects.filter(company=self.tenant).latest('id')
        self.assertNotIn(MARQUEUR_IMPERSONATION, ligne.detail)


class Aud404JetonImpersonationRevocableTests(TestCase):
    """AUD404 — « Terminer » coupe RÉELLEMENT le jeton déjà émis.

    `terminer()` n'écrivait que `terminee_le` en base ; le jeton d'accès émis
    pour le support, autoporteur et borné par son seul `exp` (jusqu'à 30 min),
    continuait d'authentifier avec un accès complet à toute la société — le
    bandeau passait à « inactif » mais le coupe-circuit du tenant était
    cosmétique. `session_depuis_requete()` faisait déjà ce lookup, mais
    seulement pour l'audit et l'affichage, jamais comme garde
    d'authentification. Ces tests sont ROUGES avant le correctif (200) et VERTS
    après (401).
    """

    ME = '/api/django/auth/me/'

    def setUp(self):
        self.tenant = _company('Client Aud404', 'client-aud404')
        self.admin = CustomUser.objects.create_user(
            username='admin_aud404', password='pw41827',
            company=self.tenant, role_legacy='admin')
        self.cible = CustomUser.objects.create_user(
            username='vendeur_aud404', password='pw41827',
            company=self.tenant, role_legacy='normal')
        self.support = CustomUser.objects.create_user(
            username='support_aud404', password='pw41827',
            is_taqinor_support=True)

    def _session_active(self):
        demande = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=self.support,
            motif='Diagnostic incident #404')
        impersonation_service.donner_consentement(demande, par=self.admin)
        return demande

    @staticmethod
    def _client(jeton):
        """Client portant RÉELLEMENT le jeton : `force_authenticate`
        court-circuiterait l'authenticator, donc la garde testée ici."""
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {jeton}')
        return client

    def test_terminer_coupe_le_jeton_deja_emis(self):
        demande = self._session_active()
        jeton = impersonation_service.emettre_jeton_impersonation(demande)
        client = self._client(jeton)
        # La session est active : le support travaille normalement.
        self.assertEqual(client.get(self.ME).status_code, 200)

        impersonation_service.terminer(demande)

        # AUD404 : la requête SUIVANTE est refusée (avant : 200 jusqu'à 30 min).
        self.assertEqual(client.get(self.ME).status_code, 401)

    def test_refus_apres_peremption_de_la_session(self):
        demande = self._session_active()
        jeton = impersonation_service.emettre_jeton_impersonation(demande)
        client = self._client(jeton)
        self.assertEqual(client.get(self.ME).status_code, 200)
        # Péremption serveur (NTADM37) : même effet immédiat.
        demande.expiree = True
        demande.save(update_fields=['expiree'])
        self.assertEqual(client.get(self.ME).status_code, 401)

    def test_claim_sans_session_est_refuse_fail_closed(self):
        """Un jeton portant `imp` sans ligne de session ne passe jamais."""
        from rest_framework_simplejwt.tokens import AccessToken
        token = AccessToken.for_user(self.cible)
        token[impersonation_service.CLAIM_SESSION] = 99999999
        self.assertEqual(
            self._client(str(token)).get(self.ME).status_code, 401)

    def test_jeton_ordinaire_inchange(self):
        """Aucun jeton normal ne porte le claim : chemin utilisateur intact."""
        from rest_framework_simplejwt.tokens import AccessToken
        token = str(AccessToken.for_user(self.cible))
        self.assertEqual(self._client(token).get(self.ME).status_code, 200)

    def test_le_nom_du_claim_ne_peut_pas_diverger(self):
        """`authentication` (app de FONDATION) ne peut pas importer
        `impersonation_service` — la chaîne adminops → notifications →
        ventes/sav/stock/crm casse le contrat import-linter « core imports
        downward only » (mesuré : 5 contrats rouges). Le nom du claim y est donc
        redéclaré ; ce test interdit qu'ils divergent."""
        from authentication import cookie_auth
        self.assertEqual(cookie_auth._IMPERSONATION_CLAIM,
                         impersonation_service.CLAIM_SESSION)

    def test_aucun_acces_durable_depuis_la_session(self):
        from rest_framework_simplejwt.tokens import AccessToken
        api = self._client(impersonation_service.emettre_jeton_impersonation(self._session_active()))
        for methode, chemin in (
                ('post', 'auth/switch-company/'), ('post', 'auth/2fa/setup/'),
                ('post', 'auth/change-password/'), ('post', 'register/'), ('post', 'users/'),
                ('patch', f'users/{self.cible.pk}/'), ('post', 'roles/'), ('post', 'publicapi/keys/')):
            r = getattr(api, methode)(
                f'/api/django/{chemin}', {'company_id': self.cible.company_id}, format='json')
            with self.subTest(chemin=chemin):
                self.assertEqual((r.status_code, r.json().get('code')), (403, 'session_assistance'))
                self.assertFalse(r.cookies)
        self.assertEqual(api.get('/api/django/auth/me/').status_code, 200)
        # La personne elle-même n'est pas gênée.
        r = self._client(str(AccessToken.for_user(self.cible))).post(
            '/api/django/auth/switch-company/', {'company_id': self.cible.company_id}, format='json')
        self.assertEqual(r.status_code, 200)

    def test_un_ancien_administrateur_ne_consent_plus(self):
        from types import SimpleNamespace

        from apps.adminops.views_impersonation import _est_administrateur
        from apps.roles.services import remove_role_from_user, role_administrateur
        ancien = CustomUser.objects.create_user(
            username='ancien_imp', password='pw41827', company=self.cible.company,
            role=role_administrateur(self.cible.company), role_legacy='admin')
        self.assertTrue(_est_administrateur(ancien))
        self.assertTrue(remove_role_from_user(
            ancien, ancien.role_id, acteur=SimpleNamespace(is_superuser=True)))
        ancien.refresh_from_db()
        self.assertEqual(ancien.role_legacy, 'normal')
        CustomUser.objects.filter(pk=ancien.pk).update(role_legacy='admin')
        ancien.refresh_from_db()
        self.assertFalse(_est_administrateur(ancien))

    def test_le_support_ne_consent_pas_a_sa_place(self):
        """Le jeton d'une première session n'autorise pas la suivante ; finir, si."""
        session = self._session_active()
        api = self._client(impersonation_service.emettre_jeton_impersonation(session))
        suite = impersonation_service.demander_impersonation(
            utilisateur_cible=self.cible, initiee_par=self.support, motif='encore')
        for geste in ('consentir', 'refuser'):
            r = api.post(f'/api/django/adminops/impersonation/{suite.pk}/{geste}/', {}, format='json')
            self.assertEqual((r.status_code, r.json().get('code')), (403, 'session_assistance'))
        r = api.post(f'/api/django/adminops/impersonation/{session.pk}/terminer/', {}, format='json')
        self.assertNotEqual(r.json().get('code'), 'session_assistance')

    def test_le_support_parti_n_est_plus_dans_la_place(self):
        api = self._client(impersonation_service.emettre_jeton_impersonation(self._session_active()))
        for etat in ({'is_active': False}, {'is_active': True, 'is_taqinor_support': False}):
            self.assertEqual(api.get('/api/django/auth/me/').status_code, 200)
            CustomUser.objects.filter(pk=self.support.pk).update(**etat)
            self.assertEqual(api.get('/api/django/auth/me/').status_code, 401, etat)
            CustomUser.objects.filter(pk=self.support.pk).update(is_active=True, is_taqinor_support=True)
