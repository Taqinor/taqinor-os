"""N79 — Tests des rapports sauvegardés : portée société + envoi planifié."""
import json
from datetime import date, timedelta
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from .models import SavedReport
from .scheduled_reports import email_saved_reports
from .tests_envois_periodes import prospects_sur
from apps.reporting.tests_f25_droits_destinataire import comptes_internes

User = get_user_model()

# AANA45 (PACT10) — contrat partagé avec le vitest de l'écran « Envois
# programmés » : chargé, jamais recopié.
CONTRAT_RAPPORTS = (Path(__file__).resolve().parent / 'contract_samples'
                    / 'rapports_programmes.json')


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class SavedReportModelTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ScopeCo')
        comptes_internes(self.company, 'a@b.com')
        self.other = Company.objects.create(nom='OtherCo')
        self.user = User.objects.create_user(
            username='owner', password='x', role_legacy='responsable',
            company=self.company)
        self.api = _auth(self.user)

    def test_create_forces_company_and_owner_server_side(self):
        # On tente d'injecter une autre société via le corps : elle est ignorée.
        res = self.api.post('/api/django/reporting/saved-reports/', {
            'name': 'Mon rapport', 'target_kind': 'sales',
            'schedule': 'daily', 'recipients': 'a@b.com',
            'company': self.other.id,  # doit être ignoré
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        sr = SavedReport.objects.get(id=res.data['id'])
        self.assertEqual(sr.company, self.company)
        self.assertEqual(sr.owner, self.user)

    def test_list_is_company_scoped(self):
        SavedReport.objects.create(company=self.company, name='À moi')
        SavedReport.objects.create(company=self.other, name='Pas à moi')
        res = self.api.get('/api/django/reporting/saved-reports/')
        self.assertEqual(res.status_code, 200)
        results = res.data['results'] if 'results' in res.data else res.data
        names = {r['name'] for r in results}
        self.assertIn('À moi', names)
        self.assertNotIn('Pas à moi', names)

    def test_cannot_fetch_other_company_report(self):
        other_sr = SavedReport.objects.create(
            company=self.other, name='Étranger')
        res = self.api.get(
            f'/api/django/reporting/saved-reports/{other_sr.id}/')
        self.assertEqual(res.status_code, 404)

    def test_definition_nulle_400_et_cible_inconnue_404(self):
        """ERR-ENF11-FUZZ-REPORTING — ``definition`` est un OBJET non nul
        (publié tel quel) ; une cible bien formée inconnue de la société
        répond 404 (elle répondait 400)."""
        url = '/api/django/reporting/saved-reports/'
        res = self.api.post(url, {'name': 'X', 'definition': None},
                            format='json')
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn('definition', res.data)
        res = self.api.post(url, {'name': 'X', 'target_kind': 'dashboard',
                                  'cible_id': 987654}, format='json')
        self.assertEqual(res.status_code, 404, res.data)
        self.assertIn('cible_id', res.data)
        # ENF51 : en MODIFICATION le rapport existe -> 409, même corps.
        rapport = SavedReport.objects.create(company=self.company, name='R')
        for methode in (self.api.patch, self.api.put):
            res = methode(f'{url}{rapport.pk}/', {
                'name': 'X', 'target_kind': 'dashboard', 'cible_id': 987654},
                format='json')
            self.assertEqual(res.status_code, 409, res.data)
            self.assertEqual(res.data['cible_id'],
                             ["Cette cible n'existe pas dans votre société."])

    def test_recipient_list_parsing(self):
        sr = SavedReport.objects.create(
            company=self.company, name='R',
            recipients='a@b.com, c@d.com;e@f.com\ng@h.com')
        self.assertEqual(
            sr.recipient_list(), ['a@b.com', 'c@d.com', 'e@f.com', 'g@h.com'])

    def test_pinned_field_default_false_and_writable(self):
        """FG91 — pinned est exposé dans l'API, défaut False, mis à jour via PATCH."""
        res = self.api.post('/api/django/reporting/saved-reports/', {
            'name': 'Épinglé', 'target_kind': 'sales', 'schedule': 'none',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertFalse(res.data['pinned'])
        sr_id = res.data['id']
        # PATCH pinned=True
        r2 = self.api.patch(
            f'/api/django/reporting/saved-reports/{sr_id}/',
            {'pinned': True}, format='json')
        self.assertEqual(r2.status_code, 200, r2.data)
        self.assertTrue(r2.data['pinned'])
        # Vérifier en base
        sr = SavedReport.objects.get(id=sr_id)
        self.assertTrue(sr.pinned)


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.console.EmailBackend')
class ScheduledReportNoEmailTests(TestCase):
    """Sans email configuré (backend console), la tâche est un NO-OP propre."""

    def setUp(self):
        self.company = Company.objects.create(nom='NoMailCo')

    def test_task_noop_without_email_configured(self):
        SavedReport.objects.create(
            company=self.company, name='Quotidien', target_kind='sales',
            schedule='daily', recipients='boss@example.com')
        # is_email_configured() est False pour le backend console → aucun envoi.
        sent = email_saved_reports()
        self.assertEqual(sent, 0)
        self.assertEqual(len(mail.outbox), 0)


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    # ANYMAIL n'a JAMAIS de clé littéralement nommée BREVO_API_KEY (le
    # backend anymail Brevo s'appelle "sendinblue" — voir la correction QW8
    # dans apps/ventes/email_service.py:is_email_configured) : la clé réelle
    # posée par les settings est SENDINBLUE_API_KEY.
    ANYMAIL={'SENDINBLUE_API_KEY': 'test-key'})
class ScheduledReportSelectionTests(TestCase):
    """Avec une configuration email présente, la tâche sélectionne les rapports
    DUS et envoie le .xlsx en pièce jointe."""

    def setUp(self):
        self.company = Company.objects.create(nom='DueCo')
        comptes_internes(self.company, 'boss@example.com', 'a@example.com')
        hier = date.today() - timedelta(days=1)
        prospects_sur(self.company, hier - timedelta(days=1), hier + timedelta(days=1))
        prospects_sur(self.company, date(2026, 6, 8), date(2026, 6, 14))

    def test_selects_due_daily_report_and_emails_xlsx(self):
        SavedReport.objects.create(
            company=self.company, name='Ventes quotidien', target_kind='sales',
            schedule='daily', recipients='boss@example.com')
        # Un rapport schedule='none' ne doit JAMAIS partir.
        SavedReport.objects.create(
            company=self.company, name='Jamais', target_kind='sales',
            schedule='none', recipients='boss@example.com')
        # Un rapport daily sans destinataire ne part pas non plus.
        SavedReport.objects.create(
            company=self.company, name='Sans dest', target_kind='sales',
            schedule='daily', recipients='')
        sent = email_saved_reports()
        self.assertEqual(sent, 1)
        self.assertEqual(len(mail.outbox), 1)
        msg = mail.outbox[0]
        self.assertEqual(msg.to, ['boss@example.com'])
        self.assertEqual(len(msg.attachments), 1)
        name, _content, mimetype = msg.attachments[0]
        self.assertTrue(name.endswith('.xlsx'))
        self.assertIn('spreadsheetml', mimetype)
        # last_sent_at horodaté sur envoi réussi.
        sr = SavedReport.objects.get(name='Ventes quotidien')
        self.assertIsNotNone(sr.last_sent_at)

    def test_weekly_only_sent_on_monday(self):
        SavedReport.objects.create(
            company=self.company, name='Hebdo', target_kind='sales',
            schedule='weekly', recipients='boss@example.com')
        from unittest import mock
        from datetime import datetime
        try:
            from zoneinfo import ZoneInfo
            tz = ZoneInfo('Africa/Casablanca')
        except Exception:  # pragma: no cover
            tz = None
        # Un mardi : weekly NON dû.
        tuesday = datetime(2026, 6, 16, 6, 0, tzinfo=tz)
        with mock.patch(
                'apps.reporting.scheduled_reports._casablanca_now',
                return_value=tuesday):
            self.assertEqual(email_saved_reports(), 0)
        self.assertEqual(len(mail.outbox), 0)
        # Un lundi : weekly dû.
        monday = datetime(2026, 6, 15, 6, 0, tzinfo=tz)
        with mock.patch(
                'apps.reporting.scheduled_reports._casablanca_now',
                return_value=monday):
            self.assertEqual(email_saved_reports(), 1)
        self.assertEqual(len(mail.outbox), 1)

    def test_societe_suspendue_ne_recoit_rien(self):
        # APFS63 — B suspendue (actif=False, hors active_companies()) : 0 envoi
        # vers son destinataire externe ; A active : inchangé.
        suspendue = Company.objects.create(nom='Suspendue 063', actif=False)
        SavedReport.objects.create(
            company=self.company, name='Ventes A 063', target_kind='sales',
            schedule='daily', recipients='a@example.com')
        rapport_b = SavedReport.objects.create(
            company=suspendue, name='Ventes B 063', target_kind='sales',
            schedule='daily', recipients='externe@example.com')
        self.assertEqual(email_saved_reports(), 1)
        self.assertEqual([m.to for m in mail.outbox], [['a@example.com']])
        rapport_b.refresh_from_db()
        self.assertIsNone(rapport_b.last_sent_at)


class SavedReportTypesStrictsTests(TestCase):
    """CI #997 fuzz — booléens, entiers et textes du rapport sauvegardé : le
    type JSON déclaré, sans coercition silencieuse (``pinned: 0``…)."""

    URL = '/api/django/reporting/saved-reports/'

    def setUp(self):
        self.company = Company.objects.create(nom='StrictCo')
        comptes_internes(self.company, 'a@b.com')
        self.user = User.objects.create_user(
            username='strict_owner', password='x', role_legacy='responsable',
            company=self.company)
        self.api = _auth(self.user)

    def test_types_non_conformes_refuses_400(self):
        base = {'name': 'Rapport', 'target_kind': 'sales',
                'schedule': 'daily', 'recipients': 'a@b.com'}
        for champ, valeur in (('pinned', 0), ('pinned', 'true'),
                              ('name', 0), ('recipients', 5),
                              ('heure_envoi', '8'), ('jour_du_mois', 1.0)):
            with self.subTest(champ=champ, valeur=valeur):
                res = self.api.post(self.URL, {**base, champ: valeur},
                                    format='json')
                self.assertEqual(res.status_code, 400, res.data)
                self.assertIn(champ, res.data)
        self.assertFalse(SavedReport.objects.exists())

    def test_types_conformes_acceptes(self):
        res = self.api.post(self.URL, {
            'name': '0', 'target_kind': 'sales', 'schedule': 'none',
            'pinned': False, 'heure_envoi': 8, 'jour_du_mois': 1,
            'recipients': '', 'destinataires_whatsapp': '',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)


class EnvoisProgrammesContratTests(TestCase):
    """AANA45 / D-AANA-036-BRANCHER — l'écran « Envois programmés » lit la
    forme RÉELLEMENT servie par ``saved-reports/`` (échantillon partagé)."""

    URL = '/api/django/reporting/saved-reports/'

    def setUp(self):
        self.contrat = json.loads(CONTRAT_RAPPORTS.read_text(encoding='utf-8'))
        self.company = Company.objects.create(nom='AANA45 Co')
        comptes_internes(self.company, 'direction@exemple.ma')
        self.user = User.objects.create_user(
            username='aana45_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = _auth(self.user)

    def test_rapport_programme_servi_egale_l_echantillon(self):
        res = self.api.post(self.URL, {
            'name': 'Ventes du lundi', 'target_kind': 'sales',
            'schedule': 'weekly', 'heure_envoi': 8, 'canal': 'email',
            'recipients': 'direction@exemple.ma',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        liste = self.api.get(self.URL).json()
        ligne = (liste['results'] if 'results' in liste else liste)[0]
        attendu = self.contrat['exemple']
        self.assertEqual(set(ligne), set(attendu))
        for cle, valeur in attendu.items():
            if valeur is not None and ligne[cle] is not None:
                self.assertIsInstance(ligne[cle], type(valeur), cle)

    def test_choix_de_l_echantillon_egalent_ceux_du_modele(self):
        choix = self.contrat['choix']
        self.assertEqual(
            choix['target_kind'],
            [list(c) for c in SavedReport.TargetKind.choices])
        self.assertEqual(
            choix['schedule'],
            [list(c) for c in SavedReport.Schedule.choices])
        self.assertEqual(
            choix['canal'], [list(c) for c in SavedReport.CANAL_CHOICES])

    def test_edition_et_suppression_par_les_methodes_existantes(self):
        sr = SavedReport.objects.create(
            company=self.company, name='À éditer', target_kind='sales',
            owner=self.user)
        url = f'{self.URL}{sr.id}/'
        res = self.api.patch(url, {'schedule': 'daily'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        sr.refresh_from_db()
        self.assertEqual(sr.schedule, 'daily')
        self.assertEqual(self.api.delete(url).status_code, 204)
        self.assertFalse(SavedReport.objects.filter(pk=sr.pk).exists())

    def test_erreur_de_validation_portee_par_le_champ(self):
        res = self.api.post(self.URL, {
            'name': 'X', 'target_kind': 'dashboard'}, format='json')
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn('cible_id', res.data)
