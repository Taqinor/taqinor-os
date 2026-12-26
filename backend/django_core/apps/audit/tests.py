"""Tests du Journal d'activité (Feature G).

Couvre : capture connexion/échec/déconnexion, capture CRUD + changement de
statut via les signaux pendant une requête, non-capture hors requête (ORM
direct), gating de permission (Directeur uniquement par défaut), et les
endpoints stats/liste.
"""
from datetime import datetime, timezone as dt_timezone
from decimal import Decimal
from itertools import count
from unittest.mock import MagicMock, patch
from zoneinfo import ZoneInfo

from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from django.test import RequestFactory, TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company, CustomUser
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    DIRECTEUR_PERMISSIONS,
    COMMERCIAL_PERMISSIONS,
    ADMIN_PERMISSIONS,
)
from apps.crm.models import Client, Lead
from core import passe_outre
from apps.audit.models import AuditLog
from core.conflit_etat import ConflitEtat


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class AuditBase(TestCase):
    def setUp(self):
        cache.clear()  # remet à zéro le throttle de connexion entre tests
        self.company = Company.objects.create(nom='Audit Co', slug='audit-co')
        self.dir_role = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=DIRECTEUR_PERMISSIONS, est_systeme=True)
        self.admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ADMIN_PERMISSIONS, est_systeme=True)
        self.com_role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=COMMERCIAL_PERMISSIONS, est_systeme=True)
        self.directeur = CustomUser.objects.create_user(
            username='dir', password='Secret@2026', company=self.company,
            role=self.dir_role, role_legacy='admin')
        self.admin = CustomUser.objects.create_user(
            username='adm', password='Secret@2026', company=self.company,
            role=self.admin_role, role_legacy='admin')
        self.com = CustomUser.objects.create_user(
            username='com', password='Secret@2026', company=self.company,
            role=self.com_role)


class TestCapture(AuditBase):
    def test_orm_create_outside_request_not_logged(self):
        Lead.objects.create(company=self.company, nom='Direct ORM')
        self.assertFalse(
            AuditLog.objects.filter(action='create').exists())

    @override_settings(
        EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_ecritures_argent_hors_requete_journalisees_systeme(self):
        """ASOC81 — bascule en retard et relance automatique (hors requête)
        journalisées « système » ; note de débit (requête) : 1 CREATE.
        Mutant : retirer ``RelanceLog`` de l'ensemble ⇒ échec."""
        from datetime import timedelta

        from django.contrib.contenttypes.models import ContentType

        from apps.ventes.models import Facture, NoteDebit, RelanceLog
        from apps.ventes.recouvrement import ensure_default_followup_levels
        from apps.ventes.scheduled import (
            casablanca_today, check_overdue_factures, relance_reminders,
        )

        def lignes(action, objet):
            return AuditLog.objects.filter(
                action=action, object_id=str(objet.pk),
                content_type=ContentType.objects.get_for_model(type(objet)))

        ensure_default_followup_levels(self.company)
        aujourdhui = casablanca_today()
        facture = Facture.objects.create(
            company=self.company, reference='FAC-ASOC81-0001',
            client=Client.objects.create(
                company=self.company, nom='ASOC81',
                email='asoc81@example.invalid'),
            statut=Facture.Statut.EMISE, taux_tva=Decimal('20'),
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'),
            date_echeance=aujourdhui - timedelta(days=10))
        self.assertEqual(check_overdue_factures(), 1)
        bascule = lignes(AuditLog.Action.STATUS, facture)
        self.assertEqual(bascule.count(), 1)
        self.assertIsNone(bascule.get().user_id)

        Facture.objects.filter(pk=facture.pk).update(
            prochaine_relance=aujourdhui)
        relance_reminders()
        relance = RelanceLog.objects.get(facture=facture)
        creation = lignes(AuditLog.Action.CREATE, relance)
        self.assertEqual(creation.count(), 1)
        self.assertIsNone(creation.get().user_id)

        r = auth(self.directeur).post(
            f'/api/django/ventes/factures/{facture.id}/creer-note-debit/',
            {'motif': 'pénalité', 'montant': '4000.00', 'taux_tva': '20'},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        note = NoteDebit.objects.get(pk=r.data['id'])
        self.assertEqual(lignes(AuditLog.Action.CREATE, note).count(), 1)

    def test_api_create_logs(self):
        auth(self.com).post('/api/django/crm/leads/', {'nom': 'Via API'})
        entry = AuditLog.objects.filter(action='create').first()
        self.assertIsNotNone(entry)
        self.assertEqual(entry.user_id, self.com.id)
        self.assertEqual(entry.company_id, self.company.id)

    def test_status_change_logged(self):
        lead = Lead.objects.create(company=self.company, nom='Funnel')
        auth(self.directeur).patch(
            f'/api/django/crm/leads/{lead.id}/',
            {'stage': 'CONTACTED'}, format='json')
        entry = AuditLog.objects.filter(
            action='status', object_id=str(lead.id)).first()
        self.assertIsNotNone(entry)
        self.assertIn('→', entry.detail)

    def test_login_success_and_failure_logged(self):
        api = APIClient()
        ok = api.post('/api/django/token/',
                      {'username': 'dir', 'password': 'Secret@2026'},
                      format='json')
        self.assertEqual(ok.status_code, 200)
        self.assertTrue(AuditLog.objects.filter(
            action='login', user=self.directeur).exists())
        bad = api.post('/api/django/token/',
                       {'username': 'ghost', 'password': 'nope'},
                       format='json')
        self.assertEqual(bad.status_code, 401)
        failed = AuditLog.objects.filter(action='login_failed').first()
        self.assertIsNotNone(failed)
        self.assertEqual(failed.actor_username, 'ghost')
        self.assertIsNone(failed.user_id)


class TestReadApi(AuditBase):
    def test_permission_directeur_only(self):
        # Commercial : pas la permission journal → 403.
        self.assertEqual(
            auth(self.com).get('/api/django/audit/entries/').status_code, 403)
        # Admin : pas le journal par défaut → 403.
        self.assertEqual(
            auth(self.admin).get('/api/django/audit/entries/').status_code, 403)
        # Directeur : 200.
        self.assertEqual(
            auth(self.directeur).get('/api/django/audit/entries/').status_code,
            200)

    def test_stats_buckets(self):
        auth(self.com).post('/api/django/crm/leads/', {'nom': 'X'})
        resp = auth(self.directeur).get('/api/django/audit/stats/?period=jour')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['granularity'], 'hour')
        self.assertEqual(len(resp.data['buckets']), 24)
        self.assertGreaterEqual(resp.data['total'], 1)

    def test_list_company_scoped(self):
        other = Company.objects.create(nom='Other', slug='other-audit')
        AuditLog.objects.create(company=other, action='create',
                                object_repr='foreign')
        AuditLog.objects.create(company=self.company, action='create',
                                object_repr='mine')
        resp = auth(self.directeur).get('/api/django/audit/entries/')
        reprs = {r['object_repr'] for r in resp.data['results']}
        self.assertIn('mine', reprs)
        self.assertNotIn('foreign', reprs)

    def test_filtre_user_illisible_ignore_sans_400(self):
        # api-fuzz-full 24/10 : « ² » passe str.isdigit mais pas int() (400) ;
        # un entier géant déborde la colonne. Valeur illisible = ignorée.
        AuditLog.objects.create(company=self.company, action='create',
                                object_repr='mine')
        for valeur in ('%C2%B2', '9' * 30, 'abc'):
            resp = auth(self.directeur).get(
                f'/api/django/audit/entries/?user={valeur}')
            self.assertEqual(resp.status_code, 200, (valeur, resp.content))


class TestPdfEventCapture(AuditBase):
    """M4 — la génération d'un PDF (devis/facture) produit toujours une entrée
    ``AuditLog.Action.PDF``, désormais via l'événement ``document_pdf_generated``
    du bus ``core.events`` (ventes n'importe plus ``apps.audit``)."""

    def _client(self):
        return Client.objects.create(company=self.company, nom='Cli PDF')

    def test_devis_pdf_logs_pdf_audit_row(self):
        from apps.ventes.models import Devis
        devis = Devis.objects.create(
            company=self.company, reference='DEV-AUD-0001',
            client=self._client(), statut='brouillon',
            taux_tva=Decimal('20.00'), created_by=self.directeur)
        # ADEV22 (C-ADEV-028) — l'audit n'est plus écrit à la DEMANDE
        # ``generer-pdf`` (202, la tâche peut échouer) mais au RENDU réussi :
        # ``/proposal`` 200 (synchrone, même requête ⇒ même acteur). Le rendu
        # et le stockage sont doublés ; signal et receveur audit réels.
        with patch('apps.ventes.tasks.task_generate_devis_pdf') as task:
            task.delay.return_value = MagicMock(id='t1')
            resp = auth(self.directeur).post(
                f'/api/django/ventes/devis/{devis.id}/generer-pdf/')
        self.assertEqual(resp.status_code, 202)
        self.assertFalse(AuditLog.objects.filter(
            action='pdf', object_id=str(devis.id)).exists())
        rendu = patch('apps.ventes.quote_engine.generate_premium_devis_pdf',
                      return_value='fake-key')
        relecture = patch('apps.ventes.utils.pdf.download_pdf',
                          return_value=b'%PDF-1.4 fake')
        with rendu, relecture:
            resp = auth(self.directeur).get(
                f'/api/django/ventes/devis/{devis.id}/proposal/')
        self.assertEqual(resp.status_code, 200)
        entry = AuditLog.objects.filter(
            action='pdf', object_id=str(devis.id)).first()
        self.assertIsNotNone(entry)
        # Acteur, société et détail identiques à l'ancien appel direct.
        self.assertEqual(entry.user_id, self.directeur.id)
        self.assertEqual(entry.company_id, self.company.id)
        self.assertEqual(entry.detail, 'PDF devis généré')

    def test_facture_pdf_journalise_apres_rendu_reussi(self):
        # ASOC8 (C-ASOC-134) — rien à la mise en file (202) ni sur un rendu en
        # échec ; une ligne au nom du DEMANDEUR après le rendu réussi.
        from apps.ventes.models import Facture
        from apps.ventes.tasks import task_generate_facture_pdf as tache
        facture = Facture.objects.create(
            company=self.company, reference='FAC-AUD-0001',
            client=self._client(), statut='emise',
            taux_tva=Decimal('20.00'), created_by=self.directeur)
        with patch('apps.ventes.tasks.task_generate_facture_pdf') as task:
            task.delay.return_value = MagicMock(id='t2')
            resp = auth(self.directeur).post(
                f'/api/django/ventes/factures/{facture.id}/generer-pdf/')
        self.assertEqual(resp.status_code, 202)
        task.delay.assert_called_once_with(
            facture.id, user_id=self.directeur.id)
        pdf = AuditLog.objects.filter(action='pdf', object_id=str(facture.id))
        self.assertEqual(pdf.count(), 0)
        with patch('apps.ventes.utils.pdf.generate_facture_pdf',
                   side_effect=RuntimeError('rendu KO')):
            with self.assertRaises(RuntimeError):
                tache(facture.id, user_id=self.directeur.id)
        self.assertEqual(pdf.count(), 0)
        with patch('apps.ventes.utils.pdf.generate_facture_pdf',
                   return_value='fake-key'):
            tache(facture.id, user_id=self.directeur.id)
        self.assertEqual(pdf.count(), 1)
        entry = pdf.first()
        self.assertEqual(entry.user_id, self.directeur.id)
        self.assertEqual(entry.company_id, self.company.id)
        self.assertEqual(entry.detail, 'PDF facture généré')


class TestAuditAnalytics(TestCase):
    """FG97 — audit/analytics/ rollups (top users, action mix, churn, failed logins)."""

    def setUp(self):
        # Pas de cache.clear() ici (pas de Redis en CI/test local).
        self.company = Company.objects.create(nom='Analytics Co', slug='analytics-co')
        self.dir_role = Role.objects.create(
            company=self.company, nom='Directeur-A97',
            permissions=DIRECTEUR_PERMISSIONS, est_systeme=True)
        self.admin_role = Role.objects.create(
            company=self.company, nom='Admin-A97',
            permissions=ADMIN_PERMISSIONS, est_systeme=True)
        self.com_role = Role.objects.create(
            company=self.company, nom='Commercial-A97',
            permissions=COMMERCIAL_PERMISSIONS, est_systeme=True)
        self.directeur = CustomUser.objects.create_user(
            username='dir_a97', password='Secret@2026', company=self.company,
            role=self.dir_role, role_legacy='admin')
        self.admin = CustomUser.objects.create_user(
            username='adm_a97', password='Secret@2026', company=self.company,
            role=self.admin_role, role_legacy='admin')
        self.com = CustomUser.objects.create_user(
            username='com_a97', password='Secret@2026', company=self.company,
            role=self.com_role)

    def _seed(self):
        """Crée quelques entrées de log pour la société de test."""
        AuditLog.objects.create(
            company=self.company, user=self.directeur,
            actor_username='dir_a97', action='create', object_repr='Lead 1')
        AuditLog.objects.create(
            company=self.company, user=self.com,
            actor_username='com_a97', action='update', object_repr='Lead 1')
        AuditLog.objects.create(
            company=self.company, actor_username='ghost',
            action='login_failed', object_repr='')
        AuditLog.objects.create(
            company=self.company, actor_username='ghost',
            action='login_failed', object_repr='')

    def test_analytics_requires_directeur_permission(self):
        """Les commerciaux/admins ne peuvent pas voir les analytics."""
        self.assertEqual(
            auth(self.com).get('/api/django/audit/analytics/').status_code, 403)
        self.assertEqual(
            auth(self.admin).get('/api/django/audit/analytics/').status_code, 403)

    def test_analytics_directeur_200(self):
        """Le Directeur obtient un 200 avec les blocs attendus."""
        self._seed()
        resp = auth(self.directeur).get('/api/django/audit/analytics/?days=30')
        self.assertEqual(resp.status_code, 200)
        for key in ('top_users', 'action_mix', 'daily_counts',
                    'failed_logins', 'object_churn', 'total_entries'):
            self.assertIn(key, resp.data, f'Clé manquante : {key}')

    def test_analytics_top_users_ranked(self):
        """top_users est trié par count décroissant."""
        self._seed()
        resp = auth(self.directeur).get('/api/django/audit/analytics/?days=30')
        users = resp.data['top_users']
        self.assertTrue(len(users) >= 1)
        counts = [u['count'] for u in users]
        self.assertEqual(counts, sorted(counts, reverse=True))

    def test_analytics_action_mix_has_pct(self):
        """action_mix contient des entrées avec les clés count/pct/label."""
        self._seed()
        resp = auth(self.directeur).get('/api/django/audit/analytics/')
        self.assertEqual(resp.status_code, 200)
        mix = resp.data['action_mix']
        self.assertTrue(len(mix) > 0)
        for item in mix:
            self.assertIn('action', item)
            self.assertIn('count', item)
            self.assertIn('pct', item)
            self.assertIn('label', item)

    def test_analytics_failed_logins_counted(self):
        """Les échecs de connexion sont isolés dans failed_logins."""
        self._seed()
        resp = auth(self.directeur).get('/api/django/audit/analytics/?days=30')
        total_failed = sum(d['count'] for d in resp.data['failed_logins'])
        self.assertEqual(total_failed, 2)

    def test_analytics_company_scoped(self):
        """Les logs d'autres sociétés ne contaminent pas les analytics."""
        other = Company.objects.create(nom='Other97', slug='other-a97')
        for _ in range(10):
            AuditLog.objects.create(company=other, actor_username='hacker_a97',
                                    action='create')
        self._seed()
        resp = auth(self.directeur).get('/api/django/audit/analytics/?days=30')
        usernames = {u['actor_username'] for u in resp.data['top_users']}
        self.assertNotIn('hacker_a97', usernames)

    def test_analytics_daily_counts_length_matches_days(self):
        """daily_counts a exactement ?days entrées."""
        resp = auth(self.directeur).get('/api/django/audit/analytics/?days=7')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(resp.data['daily_counts']), 7)
        self.assertEqual(len(resp.data['failed_logins']), 7)


class TestTrackedModelsCoverage(TestCase):
    """FG15 — les écritures argent/sécurité sont désormais suivies par l'audit.

    On vérifie (a) que les nouvelles paires sont déclarées et (b) qu'elles
    résolvent toutes en un vrai modèle (anti-typo app_label/ModelName).
    """
    def test_money_and_security_models_are_tracked(self):
        from apps.audit.modeles_suivis import TRACKED_MODELS
        attendus = {
            ('ventes', 'BonCommande'),
            # ODX17 — Paiement déplacé vers ``facturation`` (state-only).
            ('facturation', 'Paiement'),
            ('sav', 'ContratMaintenance'),
            # ODX19 — chaîne achats fournisseur déplacée de ``stock`` vers
            # ``achats``.
            ('achats', 'BonCommandeFournisseur'),
            ('achats', 'ReceptionFournisseur'),
            ('achats', 'FactureFournisseur'),
            ('achats', 'PaiementFournisseur'),
            ('publicapi', 'ApiKey'),
            ('publicapi', 'Webhook'),
        }
        self.assertTrue(attendus.issubset(set(TRACKED_MODELS)))

    def test_all_tracked_models_resolve(self):
        from django.apps import apps as django_apps
        from apps.audit.modeles_suivis import TRACKED_MODELS
        for app_label, model_name in TRACKED_MODELS:
            # Lève LookupError si la paire est erronée.
            django_apps.get_model(app_label, model_name)


class TestFournisseurAuditTrail(AuditBase):
    """WIR1 — le RIB/coordonnées/conditions de paiement d'un ``Fournisseur``
    alimentent la chaîne achats déjà tracée mais leur propre modification ne
    produisait aucune ligne AuditLog jusqu'ici (perte d'audit silencieuse,
    surface fraude)."""

    def test_fournisseur_is_tracked(self):
        from apps.audit.modeles_suivis import TRACKED_MODELS
        self.assertIn(('stock', 'Fournisseur'), TRACKED_MODELS)

    def test_fournisseur_rib_update_logs_filterable_audit_entry(self):
        from apps.stock.models import Fournisseur

        fournisseur = Fournisseur.objects.create(
            company=self.company, nom='ACME Solaire', rib='RIB-OLD')
        resp = auth(self.directeur).patch(
            f'/api/django/stock/fournisseurs/{fournisseur.id}/',
            {'rib': 'RIB-NEW'}, format='json')
        self.assertEqual(resp.status_code, 200)

        entry = AuditLog.objects.filter(
            action='update', object_id=str(fournisseur.id),
            content_type__app_label='stock',
            content_type__model='fournisseur').first()
        self.assertIsNotNone(entry)
        self.assertEqual(entry.user_id, self.directeur.id)
        self.assertEqual(entry.company_id, self.company.id)

        # Filtrable depuis le Journal (module=stock&model=fournisseur).
        listing = auth(self.directeur).get(
            '/api/django/audit/entries/',
            {'module': 'stock', 'model': 'fournisseur'})
        self.assertEqual(listing.status_code, 200)
        ids = [row['id'] for row in listing.data['results']]
        self.assertIn(entry.id, ids)

    def test_detail_vide_rend_le_diff_stocke(self):
        """AMON95 — ligne UPDATE générique (detail vide, diff dans ``changes``,
        ex. attendu monitoring 6000 → 9000) : le Journal sert le diff au lieu
        de « — » ; un ``detail`` écrit reste servi tel quel."""
        from apps.monitoring.models import MonitoringConfig
        from django.contrib.contenttypes.models import ContentType
        ct = ContentType.objects.get_for_model(MonitoringConfig)
        diff = AuditLog.objects.create(
            company=self.company, action='update', content_type=ct, object_id='194',
            object_repr='Monitoring #194', detail='',
            changes=[{'field': 'expected_annual_kwh', 'old': '6000.00', 'new': '9000.00'}])
        ecrit = AuditLog.objects.create(
            company=self.company, action='update', content_type=ct, object_id='194',
            object_repr='Monitoring #194', detail='Statut : A → B', changes=None)
        listing = auth(self.directeur).get('/api/django/audit/entries/', {'module': 'monitoring'})
        self.assertEqual(listing.status_code, 200)
        par_id = {row['id']: row['detail'] for row in listing.data['results']}
        self.assertEqual(par_id[diff.id], 'Expected annual kwh : 6000.00 → 9000.00')
        self.assertEqual(par_id[ecrit.id], 'Statut : A → B')

    def test_un_changement_se_lit_en_francais_sans_code(self):
        """Un contenu structuré n'est pas recopié, une date se lit à l'heure du
        Maroc, un choix et un oui / non en toutes lettres."""
        from apps.ventes.models import Devis
        from django.contrib.contenttypes.models import ContentType
        ct = ContentType.objects.get_for_model(Devis)

        def lu(*changes):
            ligne = AuditLog.objects.create(
                company=self.company, action='update', content_type=ct, object_id='9',
                object_repr='DEV-9', detail='', changes=[
                    dict(zip(('field', 'old', 'new'), c)) for c in changes])
            listing = auth(self.directeur).get(
                '/api/django/audit/entries/', {'module': 'ventes', 'model': 'devis'})
            return next(r['detail'] for r in listing.data['results'] if r['id'] == ligne.id)
        self.assertEqual(
            lu(('etude_params', "{'scenario': 'Avec batterie'…", "{'scenario': 'Sans'…"),
               ('clauses_appliquees', '', "[{'type': 'doc_texts_geles'…"),
               ('overrides', "{'a': 1}", '{}')),
            "Paramètres de l'étude : modifié ; Clauses du devis : renseigné ; "
            'Valeurs saisies à la main : vidé')
        envoi = datetime(2026, 12, 26, 23, 30, tzinfo=dt_timezone.utc).astimezone(
            ZoneInfo('Africa/Casablanca'))
        self.assertEqual(
            lu(('date_envoi', '', '2026-12-26 23:30:00+00:00'),
               ('date_validite', '2026-12-26', '2026-02-31'),
               ('is_active', 'True', 'False'), ('statut', 'brouillon', 'envoye')),
            f"Date d'envoi : — → {envoi:%d/%m/%Y à %H:%M} ; "
            'Date de validité : 26/12/2026 → 2026-02-31 ; '
            'Version en vigueur : oui → non ; Statut : Brouillon → Envoyé')

    def test_une_cle_etrangere_se_lit_par_son_nom(self):
        """Le Journal écrit le nom ou la référence, jamais le numéro, y compris
        pour une ligne enregistrée avant ce correctif (elle reste intacte)."""
        from apps.audit.selectors import reconstruct_as_of
        from apps.crm.models import Client
        from apps.ventes.models import BonCommande
        from django.contrib.contenttypes.models import ContentType
        ancien, nouveau = (
            Client.objects.create(company=self.company, nom=nom)
            for nom in ('Amrani', 'Bennani'))
        ailleurs = Client.objects.create(
            company=Company.objects.create(slug='cle-ailleurs', nom='Ailleurs'),
            nom='Secret')
        changes = [{'field': 'client', 'old': str(ancien.pk), 'new': str(nouveau.pk)},
                   {'field': 'devis', 'old': str(ailleurs.pk + 10_000), 'new': ''}]
        autre = [{'field': 'client', 'old': str(ailleurs.pk), 'new': str(nouveau.pk)}]
        ct = ContentType.objects.get_for_model(BonCommande)
        lignes = [AuditLog.objects.create(
            company=self.company, action='update', content_type=ct, object_id='7',
            object_repr='BC-7', detail='', changes=diff) for diff in (changes, autre)]
        listing = auth(self.directeur).get(
            '/api/django/audit/entries/', {'module': 'ventes', 'model': 'boncommande'})
        par_id = {row['id']: row['detail'] for row in listing.data['results']}
        self.assertEqual(
            par_id[lignes[0].id],
            'Client : Amrani → Bennani ; Devis : élément supprimé → —')
        self.assertNotIn('Secret', par_id[lignes[1].id])
        lignes[0].refresh_from_db()
        self.assertEqual(lignes[0].changes, changes)
        etat = reconstruct_as_of(ct, '7', company=self.company)
        self.assertEqual(etat['fields']['client'], 'Bennani')

    def test_fournisseur_orm_create_outside_request_not_logged(self):
        from apps.stock.models import Fournisseur

        Fournisseur.objects.create(company=self.company, nom='Direct ORM')
        self.assertFalse(
            AuditLog.objects.filter(action='create',
                                    object_repr__icontains='Direct ORM')
            .exists())


# ── Passe-outre du directeur (règle fondateur du 03/12/2026) ────────────────
# Le module commun ``core/passe_outre.py`` : qui est Directeur, quand le
# passe-outre est accordé (en-tête ET Directeur), le refus marqué pour un
# Directeur seulement, et la ligne laissée au journal d'activité.

_seq_passe_outre = count(1)


def _societe():
    societe, _ = Company.objects.get_or_create(
        slug='passe-outre-co', defaults={'nom': 'Passe-outre Co'})
    return societe


def _compte(societe, **champs):
    return CustomUser.objects.create_user(
        username=f'passe-outre-{next(_seq_passe_outre)}', password='x', company=societe,
        **champs)


def _avec_role(societe, permissions, nom):
    role = Role.objects.create(
        company=societe, nom=f'{nom} {next(_seq_passe_outre)}', permissions=permissions)
    compte = _compte(societe)
    compte.role = role
    compte.save(update_fields=['role'])
    return compte


def _directeur(societe):
    return _avec_role(societe, list(DIRECTEUR_PERMISSIONS), 'Directeur')


def _administrateur(societe):
    return _avec_role(societe, list(ADMIN_PERMISSIONS), 'Administrateur')


def _requete(compte, entete=None):
    extra = {} if entete is None else {'HTTP_X_TAQINOR_PASSE_OUTRE': entete}
    requete = RequestFactory().delete('/api/django/ventes/factures/1/', **extra)
    requete.user = compte
    return requete


class EstDirecteurTests(TestCase):
    def setUp(self):
        self.societe = _societe()

    def test_role_fin_directeur(self):
        self.assertTrue(passe_outre.est_directeur(_directeur(self.societe)))

    def test_administrateur_n_est_pas_directeur(self):
        # L'Administrateur porte ``roles_gerer`` mais pas le droit réservé au
        # Directeur : le passe-outre ne lui est pas ouvert.
        self.assertFalse(
            passe_outre.est_directeur(_administrateur(self.societe)))

    def test_voir_le_journal_ne_fait_pas_le_directeur(self):
        """APOD1 — un Administrateur à qui l'on a rendu « Voir le journal »
        ne passe plus pour le Directeur."""
        admin = _avec_role(
            self.societe, [*ADMIN_PERMISSIONS, 'journal_activite_voir'], 'Administrateur')
        self.assertFalse(passe_outre.est_directeur(admin))
        self.assertFalse(passe_outre.accorde(_requete(admin, 'directeur')))

    def test_responsable_herite_non(self):
        self.assertFalse(passe_outre.est_directeur(
            _compte(self.societe, role_legacy='responsable')))

    def test_proprietaire_herite_et_superuser(self):
        self.assertTrue(passe_outre.est_directeur(
            _compte(self.societe, role_legacy='admin')))
        self.assertTrue(passe_outre.est_directeur(
            _compte(self.societe, is_superuser=True)))

    def test_anonyme_et_absent(self):
        self.assertFalse(passe_outre.est_directeur(AnonymousUser()))
        self.assertFalse(passe_outre.est_directeur(None))


class AccordeTests(TestCase):
    def setUp(self):
        self.societe = _societe()
        self.directeur = _directeur(self.societe)
        self.responsable = _compte(self.societe, role_legacy='responsable')

    def test_sans_entete_le_gel_reste_la_regle_du_directeur(self):
        requete = _requete(self.directeur)
        self.assertFalse(passe_outre.demande(requete))
        self.assertFalse(passe_outre.accorde(requete))

    def test_entete_et_directeur(self):
        requete = _requete(self.directeur, 'directeur')
        self.assertTrue(passe_outre.demande(requete))
        self.assertTrue(passe_outre.accorde(requete))
        self.assertTrue(passe_outre.accorde(_requete(self.directeur, ' Directeur ')))

    def test_entete_sans_l_autorite(self):
        requete = _requete(self.responsable, 'directeur')
        self.assertTrue(passe_outre.demande(requete))
        self.assertFalse(passe_outre.accorde(requete))

    def test_autre_valeur_d_entete(self):
        for valeur in ('1', 'true', 'admin', ''):
            self.assertFalse(
                passe_outre.accorde(_requete(self.directeur, valeur)), valeur)

    def test_utilisateur_explicite_prime_sur_celui_de_la_requete(self):
        requete = _requete(self.responsable, 'directeur')
        self.assertTrue(passe_outre.accorde(requete, self.directeur))

    def test_sans_requete(self):
        self.assertFalse(passe_outre.accorde(None, self.directeur))


class RefusEtFranchirTests(TestCase):
    def setUp(self):
        self.societe = _societe()
        self.directeur = _directeur(self.societe)
        self.responsable = _compte(self.societe, role_legacy='responsable')

    def test_refus_marque_pour_le_directeur_seulement(self):
        corps = {'detail': 'Document figé.', 'code': 'fige'}
        pour_directeur = passe_outre.marquer(corps, _requete(self.directeur))
        self.assertEqual(pour_directeur['passe_outre'], 'directeur')
        self.assertEqual(pour_directeur['code'], 'fige')
        self.assertNotIn(
            'passe_outre', passe_outre.marquer(corps, _requete(self.responsable)))
        # Le corps reçu n'est jamais modifié en place.
        self.assertNotIn('passe_outre', corps)

    def test_effet_annonce_au_directeur_seulement(self):
        corps = {'detail': 'Cet acte est émis.'}
        effet = 'Le contrat sera réémis en version 3.'
        marque = passe_outre.marquer(corps, _requete(self.directeur), effet=effet)
        self.assertEqual(marque['passe_outre_effet'], effet)
        self.assertEqual(marque['detail'], 'Cet acte est émis.')
        equipe = passe_outre.marquer(corps, _requete(self.responsable), effet=effet)
        self.assertEqual(equipe, corps)
        with self.assertRaises(ConflitEtat) as refus:
            passe_outre.franchir(corps, request=_requete(self.directeur),
                                 objet=self.societe, geste='Essai', effet=effet)
        self.assertEqual(
            str(refus.exception.detail['passe_outre_effet']), effet)

    def test_refus_d_un_texte_seul(self):
        exc = passe_outre.refus('Document figé.', _requete(self.directeur))
        self.assertIsInstance(exc, ConflitEtat)
        self.assertEqual(exc.status_code, 409)
        self.assertEqual(str(exc.detail['detail']), 'Document figé.')
        self.assertEqual(str(exc.detail['passe_outre']), 'directeur')

    def test_franchir_refuse_sans_entete(self):
        with self.assertRaises(ConflitEtat) as refus:
            passe_outre.franchir({'detail': 'Document figé.'},
                                 request=_requete(self.directeur),
                                 objet=self.societe, geste='Essai')
        self.assertEqual(str(refus.exception.detail['passe_outre']), 'directeur')
        self.assertFalse(AuditLog.objects.filter(
            detail__startswith=passe_outre.PREFIXE_JOURNAL).exists())

    def test_franchir_refuse_un_responsable_meme_avec_l_entete(self):
        with self.assertRaises(ConflitEtat) as refus:
            passe_outre.franchir({'detail': 'Document figé.'},
                                 request=_requete(self.responsable, 'directeur'),
                                 objet=self.societe, geste='Essai')
        self.assertNotIn('passe_outre', refus.exception.detail)

    def test_franchir_accorde_trace_au_journal(self):
        requete = _requete(self.directeur, 'directeur')
        self.assertTrue(passe_outre.franchir(
            {'detail': 'Document figé.'}, request=requete, objet=self.societe,
            geste="Suppression d'une facture émise", action='delete',
            changes=[{'field': 'statut', 'old': 'emise', 'new': None}]))
        ligne = AuditLog.objects.get(
            detail__startswith=passe_outre.PREFIXE_JOURNAL)
        self.assertEqual(
            ligne.detail,
            "Passe-outre du directeur : Suppression d'une facture émise")
        self.assertEqual(ligne.action, 'delete')
        self.assertEqual(ligne.user, self.directeur)
        self.assertEqual(ligne.company, self.societe)
        self.assertEqual(ligne.object_id, str(self.societe.pk))
        self.assertEqual(ligne.changes[0]['old'], 'emise')

    def test_tracer_inscrit_le_motif_du_corps_sans_que_l_appelant_y_pense(self):
        """L5 Chantiers lot 5 (D4) — le motif écrit est tracé partout ; un
        corps illisible n'annule pas un geste déjà fait."""
        from rest_framework.exceptions import UnsupportedMediaType
        requete = _requete(self.directeur, 'directeur')
        requete.data = {'motif_passe_outre': ' Accord du client '}
        passe_outre.tracer(self.societe, 'Essai', request=requete)
        passe_outre.tracer(self.societe, 'Essai', request=requete, motif='Dit ici')

        class Illisible:
            user = self.directeur
            headers = requete.headers

            @property
            def data(self):
                raise UnsupportedMediaType('application/x-www-form-urlencoded')
        passe_outre.tracer(self.societe, 'Essai', request=Illisible())
        self.assertEqual(
            list(AuditLog.objects.filter(
                detail__startswith=passe_outre.PREFIXE_JOURNAL)
                .order_by('pk').values_list('detail', flat=True)),
            ['Passe-outre du directeur : Essai — motif : Accord du client',
             'Passe-outre du directeur : Essai — motif : Dit ici',
             'Passe-outre du directeur : Essai'])

    def test_tracer_depuis_un_service_sans_requete(self):
        passe_outre.tracer(self.societe, 'Acte signé rouvert',
                           user=self.directeur)
        ligne = AuditLog.objects.get(
            detail__startswith=passe_outre.PREFIXE_JOURNAL)
        self.assertEqual(ligne.user, self.directeur)
