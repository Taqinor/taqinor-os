"""APAR21 — les règles de routage (Paramètres › Notifications) sont LUES par
tous les émetteurs de l'app notifications (C-APAR-026) : une règle
``approval_requested → Commercial n`` fait notifier n à la création d'une
approbation d'automatisation ; une règle sur un événement non routable est
refusée (400).
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import F
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company

from . import digests, sweeps
from .models import Notification, NotificationRoutingRule
from .services import EVENEMENTS_ROUTABLES, merged_preferences
from .types_evenements import EventType

User = get_user_model()


class RoutageLuTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='APAR21')
        self.admin = User.objects.create_user(
            username='apar21_admin', password='pw', company=self.company,
            role_legacy='admin')
        self.commercial = User.objects.create_user(
            username='apar21_commercial', password='pw',
            company=self.company, role_legacy='normal')

    def _approbation(self):
        from apps.automation.models import (
            ActionType, AutomationApproval, AutomationRule, TriggerType,
        )
        regle = AutomationRule.objects.create(
            company=self.company, nom='APAR21',
            trigger_type=TriggerType.DEVIS_ACCEPTED,
            action_type=ActionType.SEND_EMAIL, requires_approval=True)
        with self.captureOnCommitCallbacks(execute=True):
            AutomationApproval.objects.create(
                company=self.company, rule=regle, description='À valider',
                requested_by=self.admin)

    def test_regle_utilisateur_notifie_la_cible(self):
        NotificationRoutingRule.objects.create(
            company=self.company, event_type=EventType.APPROVAL_REQUESTED,
            target_user=self.commercial, enabled=True)
        self._approbation()
        self.assertEqual(Notification.objects.filter(
            recipient=self.commercial,
            event_type=EventType.APPROVAL_REQUESTED).count(), 1)

    def test_sans_regle_managers_par_defaut(self):
        self._approbation()
        self.assertEqual(Notification.objects.filter(
            recipient=self.admin,
            event_type=EventType.APPROVAL_REQUESTED).count(), 1)
        self.assertFalse(Notification.objects.filter(
            recipient=self.commercial).exists())

    def test_managers_et_digest_lisent_la_regle(self):
        NotificationRoutingRule.objects.create(
            company=self.company, event_type=EventType.CHANTIER_DUE,
            target_user=self.commercial, enabled=True)
        self.assertEqual(
            sweeps._managers(self.company, EventType.CHANTIER_DUE),
            [self.commercial])
        NotificationRoutingRule.objects.create(
            company=self.company, event_type=EventType.DIGEST,
            target_user=self.commercial, enabled=True)
        self.assertEqual(digests._recipients(self.company), [self.commercial])

    def test_defaut_de_role_et_choix_personnel(self):
        """NT-45 — le défaut du rôle vaut pour qui n'a rien choisi, et un
        choix personnel survit à son changement."""
        from apps.parametres.models import SettingsAuditLog
        from apps.roles.models import Role
        from .services import resolve_prefs
        role = Role.objects.create(
            company=self.company, nom='Magasinier', permissions=['stock_voir'])
        ailleurs = Role.objects.create(
            company=Company.objects.create(nom='AUTRE'), nom='Magasinier')
        neuf, choisi = (User.objects.create_user(
            username=f'nt45_{n}', password='pw', company=self.company,
            role=role) for n in 'ab')
        url = '/api/django/notifications/defauts-role/'
        api = APIClient()
        api.force_authenticate(choisi)
        self.assertEqual(api.get(url).status_code, 403)
        api.post('/api/django/notifications/preferences/lot/', {'reglages': [
            {'event_type': 'stock_low', 'push': True}]}, format='json')
        api.force_authenticate(self.admin)
        regle = {'role': role.pk, 'reglages': [
            {'event_type': 'stock_low', 'push': False},
            {'event_type': 'security_alert', 'push': False}]}
        rep = api.post(url, regle, format='json')
        self.assertEqual(rep.status_code, 200, rep.data)
        self.assertEqual([r['nom'] for r in rep.data['roles']], ['Magasinier'])
        types = {t['event_type']: t for t in rep.data['types']}
        self.assertNotIn('facture_overdue', types)
        self.assertEqual(
            (types['stock_low']['push'], types['stock_low']['personnel']),
            (False, True))

        def sonne(user, type_='stock_low'):
            return resolve_prefs(user, type_)['push']
        self.assertEqual((sonne(neuf), sonne(choisi)), (False, True))
        self.assertTrue(sonne(neuf, 'security_alert'))  # toujours envoyée
        api.force_authenticate(neuf)
        vu = {p['event_type']: p for p in api.get(
            '/api/django/notifications/preferences/').data}['stock_low']
        self.assertEqual((vu['du_role'], vu['personnel']), (True, False))
        trace = SettingsAuditLog.objects.get(field_label__startswith='Magasinier')
        self.assertEqual((trace.old_value, trace.new_value),
                         ('appareils', 'cloche seulement'))
        api.force_authenticate(self.admin)
        api.post(url, {'role': role.pk, 'reglages': [
            {'event_type': 'stock_low', 'defaut': True}]}, format='json')
        self.assertEqual((sonne(neuf), sonne(choisi)), (True, True))
        self.assertEqual(api.post(
            url, {**regle, 'role': ailleurs.pk}, format='json').status_code, 404)

    def test_trente_jours_sans_ouverture_une_proposition(self):
        """NT-55 — proposée, jamais imposée ; « garder » la fait taire."""
        def recevoir(type_, jours, **champs):
            ligne = Notification.objects.create(
                company=self.company, recipient=self.commercial,
                event_type=type_, title='T')
            quand = timezone.now() - timedelta(days=jours)
            Notification.objects.filter(pk=ligne.pk).update(
                created_at=quand, **{
                    c: quand if v else None for c, v in champs.items()})
        for type_ in ('stock_low', 'bcf_late', 'relance_due'):
            for jours in (40, 9, 8, 7, 6, 5):
                recevoir(type_, jours)
        recevoir('bcf_late', 4, read_at=True)  # une seule ouverte suffit
        Notification.objects.filter(  # classée d'office : ne compte pas
            event_type='relance_due').update(terminee_le=F('created_at'))
        api = APIClient()
        api.force_authenticate(self.commercial)
        url = '/api/django/notifications/preferences/'

        def proposees():
            return [p['event_type'] for p in api.get(url).data
                    if p['jamais_ouverte']]
        avant = {p['event_type']: p for p in api.get(url).data}['stock_low']
        self.assertTrue(avant['push'])
        self.assertEqual(proposees(), ['stock_low'])
        api.post(f'{url}lot/', {'reglages': [{
            'event_type': 'stock_low', 'push': avant['push'],
            'email': avant['email']}]}, format='json')
        apres = {p['event_type']: p for p in api.get(url).data}['stock_low']
        self.assertEqual(
            (apres['push'], apres['jamais_ouverte']), (True, False))

    def test_chiffres_par_type(self):
        """NT-44 — volume, suite donnée et coupures, réels et par société."""
        from .models import NotificationPreference
        for i in range(4):
            Notification.objects.create(
                company=self.company, recipient=self.commercial,
                event_type='stock_low', title='T', occurrences=2 if i else 1,
                terminee_le=None if i else
                timezone.now() + timedelta(minutes=1))
        ailleurs = Company.objects.create(nom='AUTRE')
        Notification.objects.create(
            company=ailleurs, event_type='stock_low', title='T',
            recipient=User.objects.create_user(
                username='nt44_x', password='pw', company=ailleurs))
        NotificationPreference.objects.create(
            user=self.commercial, company=self.company,
            event_type='stock_low', push=False, email=False)
        api = APIClient()
        api.force_authenticate(self.commercial)
        url = '/api/django/notifications/chiffres/'
        self.assertEqual(api.get(url).status_code, 403)
        recues = {p['event_type']: p['recues_7_jours'] for p in api.get(
            '/api/django/notifications/preferences/').data}
        self.assertEqual((recues['stock_low'], recues['bcf_late']), (7, 0))
        api.force_authenticate(self.admin)
        lignes = {c['event_type']: c for c in api.get(url).data}
        self.assertEqual(lignes['stock_low'], {
            'event_type': 'stock_low', 'event_label': 'Stock bas',
            'domaine': 'Stock et achats',
            'volume': 7, 'suivies': 25, 'coupees': 50})
        self.assertEqual(
            (lignes['bcf_late']['volume'], lignes['bcf_late']['suivies']),
            (0, None))
        self.assertNotIn('contrat_signe', lignes)  # rien ne l'envoie

    def test_palier_du_role_fait_autorite(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ADMIN_PERMISSIONS
        role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=list(ADMIN_PERMISSIONS), est_systeme=True)
        # role_legacy dérivé 'normal' mais Role administrateur.
        self.commercial.role = role
        self.commercial.save()
        self.assertIn(self.commercial, sweeps._managers(self.company))

    def test_evenement_non_routable_refuse(self):
        api = APIClient()
        api.force_authenticate(self.admin)
        r = api.post('/api/django/notifications/routing-rules/', {
            'event_type': EventType.LEAD_ASSIGNED, 'target_role': 'admin'},
            format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('non routable', str(r.data))
        r = api.post('/api/django/notifications/routing-rules/', {
            'event_type': EventType.APPROVAL_REQUESTED,
            'target_user': self.commercial.pk}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_routage_et_jours_ouvres_journalises(self):
        """ASOC82 (C-ASOC-164) — créer une règle de routage et modifier les
        jours ouvrés écrivent chacun une ligne ``SettingsAuditLog`` ;
        réponses inchangées."""
        from apps.parametres.models import SettingsAuditLog
        from .models import WorkingHoursConfig
        api = APIClient()
        api.force_authenticate(self.admin)
        r = api.post('/api/django/notifications/routing-rules/', {
            'event_type': EventType.APPROVAL_REQUESTED,
            'target_user': self.commercial.pk}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r = api.patch('/api/django/notifications/working-hours/1/',
                      {'working_days': 63}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['working_days'], 63)
        lignes = list(SettingsAuditLog.objects.filter(
            company=self.company, section='notifications').order_by('id'))
        self.assertEqual([ligne.field_label for ligne in lignes],
                         ['Règle de routage créé', 'Jours ouvrés modifié'])
        self.assertIn(f'target_user={self.commercial.pk}', lignes[0].new_value)
        self.assertIn(
            f'working_days={WorkingHoursConfig.DEFAULT_WORKING_DAYS}',
            lignes[1].old_value)
        self.assertIn('working_days=63', lignes[1].new_value)

    def test_liste_servie_a_l_ecran(self):
        lignes = {p['event_type']: p['routable']
                  for p in merged_preferences(self.admin)}
        self.assertFalse(lignes[EventType.LEAD_ASSIGNED])
        self.assertTrue(lignes[EventType.APPROVAL_REQUESTED])
        self.assertTrue(EVENEMENTS_ROUTABLES <= set(EventType.values))

    def test_regle_vers_un_role_ou_une_personne_de_la_societe(self):
        from apps.roles.models import Role

        from .services import resolve_recipients

        role = Role.objects.create(company=self.company, nom='Pose')
        self.commercial.role = role
        self.commercial.save()
        ailleurs = Role.objects.create(
            company=Company.objects.create(nom='Autre', slug='apar21-autre'),
            nom='Pose')
        api = APIClient()
        api.force_authenticate(self.admin)
        url = '/api/django/notifications/routing-rules/'
        corps = {'event_type': EventType.DIGEST}

        refus = api.post(url, {**corps, 'target_company_role': ailleurs.pk},
                         format='json')
        self.assertEqual(refus.status_code, 404, refus.data)
        cree = api.post(url, {**corps, 'target_company_role': role.pk},
                        format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        self.assertEqual(cree.data['cible_nom'], 'Rôle Pose')
        double = api.post(url, {**corps, 'target_company_role': role.pk},
                          format='json')
        self.assertEqual(double.status_code, 409, double.data)
        self.assertEqual(
            list(resolve_recipients(self.company, EventType.DIGEST)),
            [self.commercial])

        # Plus personne dans le rôle : le défaut reprend, jamais le silence.
        self.commercial.role = None
        self.commercial.save()
        self.assertTrue(resolve_recipients(self.company, EventType.DIGEST))
        role.delete()
        self.assertFalse(NotificationRoutingRule.objects.filter(
            company=self.company).exists())
