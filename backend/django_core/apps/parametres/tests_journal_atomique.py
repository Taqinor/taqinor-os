"""Un réglage et sa ligne de journal s'écrivent ensemble, ou pas du tout."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import DatabaseError
from django.test import TestCase
from rest_framework.test import APIClient

from apps.automation.models import (
    ActionType, AutomationRule, AutomationRuleVersion, ApprovalRequestType,
    TriggerType,
)
from apps.notifications.models import (
    DefautNotification, Holiday, WhatsAppTemplate,
)
from apps.parametres.models import (
    CompanyProfile, MessageTemplate, SettingsAuditLog, TariffSettings, TauxTVA,
    TranslationOverride,
)
from apps.parametres.models_documents import DocumentTemplates
from apps.parametres.models_email import EmailTemplate
from apps.parametres.models_relance import CadenceRelanceEtape
from apps.parametres.models_statuses import StatutConfig
from apps.parametres.onboarding_pays import provisionner_localisation
from apps.parametres.statuses_defaults import CHANTIER, default_statuses
from authentication.models import Company

P = '/api/django/parametres/'
A = '/api/django/automation/'
PNG = b'\x89PNG\r\n\x1a\n' + b'0' * 32


def panne():
    return mock.patch(
        'apps.parametres.models_audit.SettingsAuditLog.log_change',
        side_effect=DatabaseError('journal en panne'))


class JournalAtomiqueTests(TestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='Atomique', slug='atomique')
        user = get_user_model().objects.create_user(
            username='atomique_admin', password='x', company=self.co,
            role_legacy='admin')
        self.user = user
        self.api = APIClient(raise_request_exception=False)
        self.api.force_authenticate(user)

    def _en_panne(self, nom, appel, etat):
        """Le journal tombe : l'appel échoue et ``etat()`` ne bouge pas."""
        avant = etat()
        with self.subTest(route=nom):
            with panne() as journal:
                res = appel()
            self.assertTrue(journal.called, f'{nom} : {getattr(res, "data", res)}')
            self.assertEqual(res.status_code, 500, nom)
            self.assertEqual(etat(), avant, nom)

    def test_reglages(self):
        api, co = self.api, self.co
        CompanyProfile.get(company=co)
        cle_statut = default_statuses(CHANTIER)[0][0]
        taux = TauxTVA.objects.create(company=co, libelle='Essai', taux=7)
        langue = TranslationOverride.objects.create(
            company=co, locale='fr', key='a.b', value='avant')

        def profil():
            return list(CompanyProfile.objects.filter(company=co).values(
                'nom', 'logo_key', 'devise_defaut'))

        def lignes(modele, *champs):
            return lambda: list(modele.objects.filter(
                company=co).order_by('pk').values(*champs))

        routes = (
            ('profil', lambda: api.patch(
                P + 'update/', {'nom': 'Neuf'}, format='json'), profil),
            ('modèles de documents', lambda: api.patch(
                P + 'document-templates/update/', {'cgv_titre': 'Neuf'},
                format='json'), documents(co)),
            ('tarification', lambda: api.patch(
                P + 'tarification/update/', {'tolerance_kwh': '12'},
                format='json'), lignes(TariffSettings, 'tolerance_kwh', 'version')),
            ('statuts', lambda: api.put(
                P + 'statuts/bulk/', {'domaine': CHANTIER, 'statuts': [
                    {'cle': cle_statut, 'libelle': 'Neuf'}]}, format='json'),
             lignes(StatutConfig, 'cle', 'libelle')),
            ('statut seul', lambda: api.post(
                P + 'statuts/', {'domaine': CHANTIER, 'cle': cle_statut,
                                 'libelle': 'Neuf'}, format='json'),
             lignes(StatutConfig, 'cle', 'libelle')),
            ('messages', lambda: api.put(
                P + 'messages/', {'cle': 'facture', 'corps_fr': 'Neuf {nom}'},
                format='json'), lignes(MessageTemplate, 'cle', 'corps_fr')),
            ('messages remis', lambda: api.put(
                P + 'messages/', {'cle': 'facture', 'reset': True},
                format='json'), lignes(MessageTemplate, 'cle', 'corps_fr')),
            ("modèles d'e-mail", lambda: api.put(
                P + 'email-templates/bulk/', {'templates': [
                    {'cle': 'envoi_devis', 'sujet': 'Neuf', 'corps': 'Neuf'}]},
                format='json'), lignes(EmailTemplate, 'cle', 'sujet')),
            ('traduction (lot)', lambda: api.put(
                P + 'traductions/bulk/', {'items': [
                    {'locale': 'fr', 'key': 'a.b', 'value': ''}]},
                format='json'), lignes(TranslationOverride, 'key', 'value')),
            ('traduction (ligne)', lambda: api.patch(
                f'{P}traductions/{langue.pk}/', {'value': 'neuf'},
                format='json'), lignes(TranslationOverride, 'key', 'value')),
            ('liste : ajout', lambda: api.post(
                P + 'taux-tva/', {'code': 'neuf', 'libelle': 'Neuf', 'taux': '8'},
                format='json'), lignes(TauxTVA, 'libelle')),
            ('liste : changement', lambda: api.patch(
                f'{P}taux-tva/{taux.pk}/', {'libelle': 'Neuf'},
                format='json'), lignes(TauxTVA, 'libelle')),
            ('liste : retrait', lambda: api.delete(
                f'{P}taux-tva/{taux.pk}/'), lignes(TauxTVA, 'libelle')),
            ('étape de relance', lambda: api.post(
                P + 'cadence-relance/', {
                    'cadence': 'contact', 'libelle': 'Neuve',
                    'delai_jours': 3, 'canal': 'appel'},
                format='json'), lignes(CadenceRelanceEtape, 'libelle')),
        )
        for nom, appel, etat in routes:
            self._en_panne(nom, appel, etat)

    def test_automatisations(self):
        api, co = self.api, self.co
        regle = AutomationRule.objects.create(
            company=co, nom='Essai', enabled=True,
            trigger_type=TriggerType.WEBHOOK_INBOUND, trigger_config={},
            action_type=ActionType.WAIT, action_config={})
        genre = ApprovalRequestType.objects.create(company=co, nom='Congé')

        def regles():
            return (list(AutomationRule.objects.filter(company=co).values(
                'nom', 'enabled')),
                AutomationRuleVersion.objects.filter(rule__company=co).count())

        def genres():
            return list(ApprovalRequestType.objects.filter(
                company=co).values('nom'))

        routes = (
            ('règle : changement', lambda: api.patch(
                f'{A}rules/{regle.pk}/', {'nom': 'Neuf'}, format='json'),
             regles),
            ('règle : bascule', lambda: api.post(
                f'{A}rules/{regle.pk}/toggle/'), regles),
            ('règle : ajout', lambda: api.post(A + 'rules/', {
                'nom': 'Neuve', 'trigger_type': TriggerType.WEBHOOK_INBOUND,
                'action_type': ActionType.WAIT}, format='json'), regles),
            ('règle : retrait', lambda: api.delete(f'{A}rules/{regle.pk}/'),
             regles),
            ('type de demande : ajout', lambda: api.post(
                A + 'approval-request-types/', {'nom': 'Neuf'},
                format='json'), genres),
            ('type de demande : retrait', lambda: api.delete(
                f'{A}approval-request-types/{genre.pk}/'), genres),
        )
        for nom, appel, etat in routes:
            self._en_panne(nom, appel, etat)

    def test_notifications(self):
        from apps.roles.models import Role
        role = Role.objects.create(company=self.co, nom='Magasinier')
        gabarit = WhatsAppTemplate.objects.create(company=self.co, name='g1')
        url = f'/api/django/notifications/whatsapp-templates/{gabarit.pk}/'

        def statut():
            gabarit.refresh_from_db()
            return gabarit.statut_approbation, gabarit.motif_rejet

        def refuser(motif):
            return self.api.post(url + 'decision/', {
                'statut_approbation': 'rejete', 'motif_rejet': motif},
                format='json')
        for nom, appel, etat in (
                ('départ par rôle', lambda: self.api.post(
                    '/api/django/notifications/defauts-role/', {
                        'role': role.pk, 'reglages': [
                            {'event_type': 'stock_low', 'push': False}]},
                    format='json'),
                 lambda: DefautNotification.objects.filter(role=role).count()),
                ('gabarit : envoi', lambda: self.api.post(url + 'submit/'), statut),
                ('gabarit : refus', lambda: refuser('A'), statut)):
            self._en_panne(nom, appel, etat)
        refuser('A')
        refuser('B')  # le motif seul change : tracé aussi
        self.assertTrue(SettingsAuditLog.objects.filter(
            company=self.co, old_value__contains='motif_rejet=A',
            new_value__contains='motif_rejet=B').exists())

    def test_images_du_profil(self):
        """L'ancienne image n'est retirée du stockage qu'une fois la trace
        écrite."""
        profile = CompanyProfile.get(company=self.co)
        profile.logo_key = 'logos/avant.png'
        profile.save(update_fields=['logo_key'])

        def logo():
            return CompanyProfile.objects.get(company=self.co).logo_key

        stockage = mock.MagicMock()
        with mock.patch('apps.parametres.views_uploads.get_minio_client',
                        return_value=stockage), \
                mock.patch('apps.parametres.views_uploads.ensure_uploads_bucket'):
            from django.core.files.uploadedfile import SimpleUploadedFile
            self._en_panne('logo : ajout', lambda: self.api.post(
                P + 'upload-logo/',
                {'file': SimpleUploadedFile('a.png', PNG)},
                format='multipart'), logo)
            self._en_panne('logo : retrait', lambda: self.api.delete(
                P + 'delete-logo/'), logo)
        stockage.delete_object.assert_not_called()

    def test_localisation(self):
        def etat():
            return (CompanyProfile.get(company=self.co).devise_defaut,
                    Holiday.objects.filter(company=self.co).count())

        avant = etat()
        with panne(), self.assertRaises(DatabaseError):
            provisionner_localisation(
                self.co, pays='MA', devise='EUR', user=self.user)
        self.assertEqual(etat(), avant)


def documents(co):
    return lambda: list(DocumentTemplates.objects.filter(
        company=co).values('cgv_titre', 'version'))
