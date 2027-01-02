"""Chaque test rejoue une requête qui passait le 02/01/2027 et ne doit plus."""
import io
from datetime import timedelta
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.automation.actions import rendre_texte
from apps.automation.models import (
    ActionType, ApprovalDelegation, ApprovalRequest, ApprovalRequestType,
    AutomationRule, AutomationRuleVersion, IncomingWebhookTrigger, TriggerType,
)
from apps.roles import permissions_registre as registre
from apps.roles.models import Role
from authentication.models import Company, CustomUser

from .models import CompanyProfile, SettingsAuditLog
from .models_email import EmailTemplate, erreur_de_rendu

P = '/api/django/parametres/'
A = '/api/django/automation/'
ROLES = {
    'directeur': ('Patron', registre.DIRECTEUR_PERMISSIONS),
    'resp': ('Commercial responsable', registre.COMMERCIAL_RESP_PERMISSIONS),
    'commercial': ('Commercial', registre.COMMERCIAL_PERMISSIONS),
    'technicien': ('Technicien', registre.TECHNICIEN_PERMISSIONS),
}


class Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.societe = Company.objects.create(nom='Alpha', slug='relecture-a')
        cls.autre = Company.objects.create(nom='Beta', slug='relecture-b')
        cls.comptes, cls.roles = {}, {}
        for cle, (nom, codes) in ROLES.items():
            role = cls.roles[cle] = Role.objects.create(
                company=cls.societe, nom=nom, permissions=list(codes))
            cls.comptes[cle] = CustomUser.objects.create_user(
                username=f'rel_{cle}', password='x', company=cls.societe,
                role=role, role_legacy=CustomUser.tier_for_role(role))

    def api(self, qui='directeur'):
        api = APIClient()
        api.force_authenticate(
            self.comptes[qui] if isinstance(qui, str) else qui)
        return api

    def importer(self, **corps):
        return self.api().post(
            P + 'config-import/?mode=overwrite', corps, format='json')


class ImportTests(Base):
    def test_le_dernier_directeur_garde_ses_droits(self):
        r = self.importer(
            roles=[{'nom': 'Patron', 'permissions': ['crm_voir']}])
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('roles[0].detail', r.json())
        self.roles['directeur'].refresh_from_db()
        self.assertEqual(self.roles['directeur'].permissions,
                         list(registre.DIRECTEUR_PERMISSIONS))

    def test_une_ligne_refusee_par_son_ecran_l_est_ici(self):
        regle = {'nom': 'R', 'trigger_type': TriggerType.DEVIS_ACCEPTED,
                 'action_type': ActionType.SEND_EMAIL,
                 'action_config': {'body': 'Bonjour'}}
        cas = [
            ('roles', {'nom': 'X', 'permissions': ['n_importe_quoi', 5]}),
            ('roles', {'nom': 'X', 'permissions': 'abc'}),
            ('roles', {'nom': 'X', 'permissions': 5}),
            ('roles', {'nom': 'X' * 999, 'permissions': ['crm_voir']}),
            ('automation_rules', {**regle, 'enabled': 'false'}),
            ('automation_rules', {**regle, 'action_type': 'send_sms'}),
            ('automation_rules', {**regle, 'action_config': 'chaine'}),
            ('automation_rules', {**regle, 'nom': 'R' * 999}),
            ('automation_rules', {
                **regle, 'action_type': ActionType.SET_FIELD,
                'action_config': {'field': 'is_superuser', 'value': True}}),
            ('message_templates', {'cle': 'facture', 'corps_fr': 5}),
            ('message_templates', {'cle': 'facture', 'corps_fr': 'a\x00'}),
            ('email_templates', {'cle': 'devis', 'corps': 5}),
            ('email_templates', {'cle': 'devis', 'sujet': 'x' * 999}),
        ]
        for liste, ligne in cas:
            with self.subTest(liste=liste, ligne=str(ligne)[:90]):
                r = self.importer(**{liste: [ligne]})
                self.assertEqual(r.status_code, 400, r.content[:300])
        self.assertFalse(AutomationRule.objects.exists())
        self.assertFalse(Role.objects.filter(nom='X').exists())

    def test_une_cle_illisible_est_ignoree_et_dite(self):
        for liste, ligne in (
                ('roles', {'nom': 5}), ('message_templates', {'cle': [1]}),
                ('email_templates', {'cle': [1]}),
                ('automation_rules', {'nom': [1], 'trigger_type': [1]}),
                ('statuts', {'domaine': 'lead', 'cle': [1]}),
                ('statuts', {'domaine': [1], 'cle': 'x'})):
            with self.subTest(liste=liste):
                r = self.importer(**{liste: [ligne]})
                self.assertEqual(r.status_code, 200, r.content[:300])

    def test_une_regle_reecrite_garde_une_version_a_restaurer(self):
        regle = AutomationRule.objects.create(
            company=self.societe, nom='R', enabled=False,
            trigger_type=TriggerType.DEVIS_ACCEPTED,
            action_type=ActionType.SEND_EMAIL, action_config={'body': 'Avant'})
        ligne = {'nom': 'R', 'trigger_type': regle.trigger_type,
                 'action_type': regle.action_type,
                 'action_config': {'body': 'Avant'}}
        self.assertEqual(self.importer(
            automation_rules=[ligne]).status_code, 200)
        self.assertFalse(AutomationRuleVersion.objects.exists())
        ligne['action_config'] = {'body': 'Après'}
        self.assertEqual(self.importer(
            automation_rules=[ligne]).status_code, 200)
        regle.refresh_from_db()
        self.assertEqual(regle.action_config, {'body': 'Après'})
        self.assertFalse(regle.enabled)
        self.assertEqual(AutomationRuleVersion.objects.get().snapshot[
            'action_config'], {'body': 'Avant'})


class SansSocieteTests(Base):
    def test_un_compte_sans_societe_ne_touche_aux_reglages_de_personne(self):
        CompanyProfile.objects.all().delete()
        CompanyProfile.objects.create(
            pk=1, company=self.societe, nom='Alpha', rib='RIB-ALPHA')
        seul = CustomUser.objects.create_user(
            username='seul', password='x', company=None, role_legacy='admin')
        api = self.api(seul)
        self.assertEqual(api.get(P).status_code, 409)
        for url in ('update/', 'document-templates/update/',
                    'tarification/update/'):
            with self.subTest(url=url):
                r = api.patch(P + url, {'nom': 'PIRATE'}, format='json')
                self.assertEqual(r.status_code, 409, r.content)
        r = api.patch('/api/django/notifications/working-hours/1/',
                      {'hours_per_day': '7'}, format='json')
        self.assertEqual(r.status_code, 409)
        self.assertEqual(CompanyProfile.objects.get(pk=1).nom, 'Alpha')


class SimulerTests(Base):
    def test_simuler_ne_montre_pas_une_fiche_sans_societe(self):
        regle = AutomationRule.objects.create(
            company=self.societe, nom='R', trigger_type=TriggerType.DEVIS_ACCEPTED,
            action_type=ActionType.SEND_EMAIL, action_config={'body': 'x'})
        r = self.api().post(f'{A}rules/{regle.pk}/simuler/', {
            'target_model': 'authentication.company',
            'target_id': self.autre.pk}, format='json')
        self.assertEqual(r.status_code, 409)


class ApprobationTests(Base):
    def setUp(self):
        type_ = ApprovalRequestType.objects.create(
            company=self.societe, nom='Avance')
        self.demande = ApprovalRequest.objects.create(
            company=self.societe, request_type=type_, payload={'montant': 100},
            demandeur=self.comptes['technicien'])
        self.url = f'{A}approval-requests/{self.demande.pk}/'

    def test_celui_qui_decide_ne_change_pas_la_demande(self):
        for qui in ('resp', 'directeur'):
            r = self.api(qui).patch(
                self.url, {'payload': {'montant': 999999}}, format='json')
            self.assertEqual(r.status_code, 403)
        self.assertEqual(self.api('resp').delete(self.url).status_code, 403)
        self.demande.refresh_from_db()
        self.assertEqual(self.demande.payload, {'montant': 100})

    def test_le_demandeur_la_change_et_le_journal_le_dit(self):
        api = self.api('technicien')
        r = api.patch(self.url, {'payload': {'montant': 200}}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        ligne = SettingsAuditLog.objects.get(
            field=f'demande:{self.demande.pk}')
        self.assertIn('200', ligne.new_value)
        self.assertEqual(self.api().delete(self.url).status_code, 204)

    def test_le_remplacant_ne_prolonge_pas_sa_delegation(self):
        fin = timezone.now() + timedelta(days=1)
        delegation = ApprovalDelegation.objects.create(
            company=self.societe, delegant=self.comptes['directeur'],
            suppleant=self.comptes['technicien'],
            date_debut=timezone.now(), date_fin=fin)
        url = f'{A}approval-delegations/{delegation.pk}/'
        for qui in ('technicien', 'resp'):
            api = self.api(qui)
            self.assertEqual(api.patch(
                url, {'date_fin': '2036-01-01T00:00:00Z'},
                format='json').status_code, 403)
            self.assertEqual(api.delete(url).status_code, 403)
        delegation.refresh_from_db()
        self.assertEqual(delegation.date_fin, fin)
        self.assertEqual(self.api().delete(url).status_code, 204)


class TextesTests(Base):
    def test_aucune_mise_en_forme_ne_remplit_la_memoire(self):
        texte = 'T{client_nom:>99999999999999}'
        rendu, manque = rendre_texte(
            texte, None, self.societe, {'client_nom': 'Ali'})
        self.assertEqual(rendu, texte)
        self.assertTrue(manque)
        for champ in ('sujet', 'corps'):
            r = self.api().put(P + 'email-templates/bulk/', {'templates': [
                {'cle': 'devis', champ: '{reference:>99999999999999}'}]},
                format='json')
            self.assertEqual(r.status_code, 400, r.content[:200])
        r = self.api().post(A + 'rules/', {
            'nom': 'R', 'trigger_type': TriggerType.DEVIS_ACCEPTED,
            'action_type': ActionType.SEND_EMAIL,
            'action_config': {'body': texte}}, format='json')
        self.assertEqual(r.status_code, 409)
        self.assertIn('Écrivez {client_nom}.', r.json()['detail'])
        self.assertIsNotNone(erreur_de_rendu('{nom!r}'))
        self.assertIsNone(erreur_de_rendu('Bonjour {nom}'))

    def test_un_sujet_sur_deux_lignes_part_sur_une_seule(self):
        EmailTemplate.objects.create(
            company=self.societe, cle='devis', sujet='Objet\r\nsuite {nom}',
            corps='a\nb')
        rendu = EmailTemplate.render(self.societe, 'devis', nom='Ali\nBen')
        self.assertEqual(rendu['sujet'], 'Objet suite Ali Ben')
        self.assertEqual(rendu['corps'], 'a\nb')


class ProfilTests(Base):
    def test_le_commercial_ne_recoit_ni_banque_ni_securite(self):
        CompanyProfile.objects.update_or_create(
            company=self.societe, defaults={'nom': 'Alpha', 'rib': 'RIB-A'})
        for qui in ('commercial', 'technicien'):
            donnees = self.api(qui).get(P).json()
            self.assertEqual(donnees['nom'], 'Alpha')
            self.assertEqual({'rib', 'banque', 'cnss', 'signature_url',
                              'password_min_length'} & set(donnees), set())
        for qui in ('resp', 'directeur'):
            self.assertEqual(self.api(qui).get(P).json()['rib'], 'RIB-A')

    def test_le_logo_garde_le_type_lu_dans_ses_octets(self):
        fichier = SimpleUploadedFile(
            'l.html', io.BytesIO(
                b'\x89PNG\r\n\x1a\n<html><script>1</script>').getvalue(),
            content_type='text/html')
        with mock.patch('apps.parametres.views_uploads.ensure_uploads_bucket'), \
                mock.patch(
                    'apps.parametres.views_uploads.get_minio_client') as client:
            self.api().post(P + 'upload-logo/', {'file': fichier}, format='multipart')
        envoi = client.return_value.upload_fileobj.call_args
        self.assertEqual(envoi.kwargs['ExtraArgs'], {'ContentType': 'image/png'})
        self.assertTrue(envoi.args[2].endswith('.png'))


class WebhookTests(Base):
    def test_un_corps_que_la_base_refuse_repond_400(self):
        regle = AutomationRule.objects.create(
            company=self.societe, nom='W', trigger_type=TriggerType.WEBHOOK_INBOUND,
            action_type=ActionType.SEND_EMAIL, action_config={'body': 'x'})
        lien = IncomingWebhookTrigger.objects.create(
            rule=regle, company=self.societe)
        from django.urls import reverse
        url = reverse('automation-inbound-webhook', args=[lien.token])
        for corps in (b'{"event_id":"a\\u0000b"}', b'{"a":"\\ud800"}',
                      b'[' * 100000):
            with self.subTest(corps=corps[:20]):
                r = self.client.post(
                    url, corps, content_type='application/json')
                self.assertEqual(r.status_code, 400)
