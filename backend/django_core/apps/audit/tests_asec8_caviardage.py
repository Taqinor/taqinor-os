"""ASEC8 — aucun secret ne sort du journal d'audit.

Le diff automatique trace le CHANGEMENT d'un champ secret (``totp_secret``,
``password``, tout champ chiffré) avec ``***`` comme valeurs ; la restitution
« as-of » rend ``***`` ; la migration 0009 caviarde les lignes déjà écrites ;
un champ ordinaire garde ses valeurs.
"""
import importlib

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import RequestFactory, SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.audit import recorder
from apps.audit.models import AuditLog
from authentication.models import Company
from core import jetons

User = get_user_model()


class CaviardageSecretsTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ASEC8', slug='asec8-co')
        self.cible = User.objects.create_user(
            username='asec8_cible', password='Ancien-mdp-8!',
            company=self.company, first_name='Avant')
        self.su = User.objects.create_superuser(
            username='asec8_su', password='x', email='su@asec8.ma')
        self.su.company = self.company
        self.su.save()
        self.ct = ContentType.objects.get_for_model(User)

    def _en_requete(self, geste):
        requete = RequestFactory().post('/')
        requete.user = self.su
        recorder.begin_request(requete)
        try:
            geste()
        finally:
            recorder.end_request()

    def _changement(self, champ):
        for ligne in AuditLog.objects.filter(
                content_type=self.ct, object_id=str(self.cible.pk),
                changes__isnull=False).order_by('-pk'):
            for change in ligne.changes:
                if change.get('field') == champ:
                    return change
        return None

    def test_diff_totp_secret_caviarde(self):
        def geste():
            self.cible.totp_secret = 'JBSWY3DPEHPK3PXP'
            self.cible.save()
        self._en_requete(geste)
        change = self._changement('totp_secret')
        self.assertIsNotNone(change, 'le changement doit rester tracé')
        self.assertEqual((change['old'], change['new']), ('***', '***'))
        self.assertNotIn('JBSWY3DPEHPK3PXP', str(AuditLog.objects.filter(
            object_id=str(self.cible.pk)).values_list('changes', flat=True)))

    def test_diff_password_caviarde(self):
        ancien_hash = self.cible.password

        def geste():
            self.cible.set_password('Nouveau-mdp-8!')
            self.cible.save()
        self._en_requete(geste)
        change = self._changement('password')
        self.assertIsNotNone(change)
        self.assertEqual((change['old'], change['new']), ('***', '***'))
        self.assertNotIn(ancien_hash, str(change))

    def test_as_of_caviarde(self):
        AuditLog.objects.create(
            company=self.company, action=AuditLog.Action.UPDATE,
            content_type=self.ct, object_id=str(self.cible.pk),
            changes=[{'field': 'totp_secret', 'old': '', 'new': 'SECRETCLAIR'},
                     {'field': 'first_name', 'old': 'Avant', 'new': 'Apres'}])
        api = APIClient()
        api.force_authenticate(self.su)
        resp = api.get(
            f'/api/django/audit/objets/authentication.customuser/'
            f'{self.cible.pk}/as-of/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['fields']['totp_secret'], '***')
        self.assertEqual(resp.data['fields']['first_name'], 'Apres')
        self.assertNotIn('SECRETCLAIR', str(resp.data))

    def test_migration_caviarde_lignes_existantes(self):
        ligne = AuditLog.objects.create(
            company=self.company, action=AuditLog.Action.UPDATE,
            content_type=self.ct, object_id=str(self.cible.pk),
            changes=[{'field': 'totp_secret', 'old': 'A', 'new': 'B'},
                     {'field': 'password', 'old': 'h1', 'new': 'h2'},
                     {'field': 'first_name', 'old': 'X', 'new': 'Y'}])
        migration = importlib.import_module(
            'apps.audit.migrations.0009_asec8_caviardage_secrets')
        migration.caviarder_lignes(django_apps, None)
        ligne.refresh_from_db()
        par_champ = {c['field']: (c['old'], c['new']) for c in ligne.changes}
        self.assertEqual(par_champ['totp_secret'], ('***', '***'))
        self.assertEqual(par_champ['password'], ('***', '***'))
        self.assertEqual(par_champ['first_name'], ('X', 'Y'))

    def test_champ_ordinaire_inchange(self):
        def geste():
            self.cible.first_name = 'Apres'
            self.cible.save()
        self._en_requete(geste)
        change = self._changement('first_name')
        self.assertIsNotNone(change)
        self.assertEqual((change['old'], change['new']), ('Avant', 'Apres'))

    def test_effacement_caviarde_les_valeurs_personnelles_du_journal(self):
        """ASUP13 (D-ASUP-1) — après l'effacement d'un client, aucune ligne
        ``changes`` de ce client ni de ses leads ne garde son nom, téléphone,
        e-mail, CIN ou ICE ; l'autre client intact ; la chaîne reste ``ok``."""
        import json

        from apps.audit.selectors import verify_audit_chain
        from core import dsr
        from core.models import DataSubjectRequest
        Client = django_apps.get_model('crm', 'Client')
        Lead = django_apps.get_model('crm', 'Lead')
        pii = {'nom': 'Zerhouni', 'prenom': 'Yasmine', 'email': 'y.zerhouni@asup13.test',
               'telephone': '0661234513', 'cin': 'AB123456', 'ice': '001122334455667'}
        client = Client.objects.create(company=self.company, **pii)
        lead = Lead.objects.create(company=self.company, nom='Zerhouni', prenom='Yasmine',
                                   email=pii['email'], telephone=pii['telephone'])
        autre = Client.objects.create(company=self.company, nom='Témoin', email='temoin@asup13.test',
                                      telephone='0661111113')

        def modifier():
            client.telephone, client.cin, client.ice = '0661234599', 'AB654321', '009988776655443'
            client.save()
            lead.telephone = '0661234599'
            lead.save()
            autre.telephone = '0661111199'
            autre.save()
        self._en_requete(modifier)
        demande = DataSubjectRequest.objects.create(
            company=self.company, subject_identifier=pii['email'],
            kind=DataSubjectRequest.KIND_ERASURE)
        self._en_requete(lambda: dsr.traiter_demande(demande))

        def lignes(modele, pk):
            return AuditLog.objects.filter(
                company=self.company, content_type=ContentType.objects.get_for_model(modele),
                object_id=str(pk), changes__isnull=False)
        du_sujet = list(lignes(Client, client.pk)) + list(lignes(Lead, lead.pk))
        self.assertGreaterEqual(len(du_sujet), 2)
        valeurs = list(pii.values()) + ['0661234599', 'AB654321', '009988776655443']
        for ligne in du_sujet:
            texte = json.dumps(ligne.changes, ensure_ascii=False)
            for valeur in valeurs:
                self.assertNotIn(valeur, texte)
        self.assertIn('[effacé]', json.dumps([x.changes for x in du_sujet], ensure_ascii=False))
        temoin = {c['field']: (c['old'], c['new']) for x in lignes(Client, autre.pk) for c in x.changes}
        self.assertEqual(temoin['telephone'], ('0661111113', '0661111199'))
        self.assertTrue(verify_audit_chain(self.company.pk)['ok'])


# Jeton FABRIQUÉ pour les tests (forme de ``secrets.token_urlsafe(32)``).
JETON = 'Zx7Qm2Lp9Vt4Rk1-Nb8Hc3Ws6_Yd5Gf0Ja2Xe7Uo4Ti'


class RegleDesJetonsTests(SimpleTestCase):
    """D10 — ``core.jetons`` : 4 caractères au plus d'un jeton de lien public,
    et rien d'autre n'est touché."""

    def test_un_champ_de_jeton_ne_garde_que_quatre_caracteres(self):
        for champ in ('lien_client_token', 'share_token', 'token', 'jeton'):
            self.assertEqual(jetons.valeur_de_journal(champ, JETON), 'Zx7Q…')
        self.assertEqual(jetons.valeur_de_journal('token', 'abc123'), '***')
        self.assertEqual(jetons.valeur_de_journal('token', ''), '')
        self.assertIsNone(jetons.valeur_de_journal('token', None))
        self.assertEqual(jetons.valeur_de_journal('token', 'Zx7Q…'), 'Zx7Q…')
        for champ in ('token_created_at', 'tokens_utilises', 'statut', ''):
            self.assertFalse(jetons.champ_de_jeton(champ))

    def test_un_jeton_dans_un_texte_est_coupe(self):
        for texte in (f'Lien envoyé : {JETON}',
                      f'https://erp.test/payer/{JETON}?r=1',
                      f'« {JETON} » → « — »',
                      f'BookingLink lead#4 ({JETON[:8]}…)'):
            lu = jetons.masquer_jetons(texte)
            self.assertNotIn(JETON[:5], lu)
            self.assertIn(JETON[:4], lu)
            self.assertEqual(jetons.masquer_jetons(lu), lu)
        # Le début montré par un libellé, même sans signe distinctif.
        self.assertEqual(jetons.masquer_jetons(
            'Lien (abcdefgh…)', ('abcdefghijklmnopqrst',)), 'Lien (abcd…)')

    def test_references_noms_uuid_et_empreintes_intacts(self):
        for texte in ('DEV-202612-0005-BenchekrounMohamed',
                      'pompe-immergee-solaire-15kw-triphasee',
                      '3f2b8c1e-9d47-4a6b-8e21-0c5d7f9a1b34',
                      'a3f5' * 16, 'SN HV2340AB12CD34EF56GH78', 'Installation…',
                      'InterventionRapportPublicPage'):
            self.assertEqual(jetons.masquer_jetons(texte), texte)

    def test_un_lien_tiers_colle_dans_une_note_reste_lisible(self):
        tiers = f'Plan : https://docs.google.com/document/d/{JETON}/edit'
        self.assertEqual(jetons.masquer_liens_publics(tiers), tiers)
        for adresse in ('https://taqinor.test/proposition/',
                        'https://erp.test/intervention/', 'https://erp.test/e/',
                        '/api/django/public/proposal/'):
            self.assertEqual(
                jetons.masquer_liens_publics(f'Voir {adresse}{JETON} svp'),
                f'Voir {adresse}Zx7Q… svp')
        uuid = '3f2b8c1e-9d47-4a6b-8e21-0c5d7f9a1b34'
        self.assertEqual(jetons.masquer_liens_publics(f'/suivi/{uuid}/'),
                         '/suivi/3f2b…/')


class JetonHorsDuJournalTests(TestCase):
    """D10 — le Journal d'activité montrait le jeton entier du lien client."""

    def setUp(self):
        self.company = Company.objects.create(nom='D10', slug='d10-co')
        self.su = User.objects.create_superuser(
            username='d10_su', password='x', email='su@d10.ma')
        self.su.company = self.company
        self.su.save()
        self.Intervention = django_apps.get_model('installations', 'Intervention')
        self.ct = ContentType.objects.get_for_model(self.Intervention)
        self.api = APIClient()
        self.api.force_authenticate(self.su)

    def _ligne_ancienne(self, **kw):
        """Une ligne écrite AVANT la correction : jeton entier en base."""
        return AuditLog.objects.create(
            company=self.company, action=AuditLog.Action.UPDATE,
            content_type=self.ct, object_id='112', **kw)

    def _journal(self):
        reponse = self.api.get('/api/django/audit/entries/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        lignes = reponse.data
        return lignes['results'] if isinstance(lignes, dict) else lignes

    def test_ecriture_sans_jeton(self):
        recorder.record(
            AuditLog.Action.UPDATE, content_type=self.ct, object_id='112',
            object_repr=f'Lien ({JETON[:8]}…)', company=self.company,
            user=self.su, detail=f'Lien client : {JETON}',
            changes=[{'field': 'lien_client_token', 'old': '', 'new': JETON},
                     {'field': 'notes', 'old': '', 'new': f'/suivi/{JETON}'},
                     {'field': 'statut', 'old': 'a', 'new': 'b'}])
        ligne = AuditLog.objects.get(object_id='112')
        self.assertNotIn(JETON[:5], ligne.object_repr + ligne.detail
                         + str(ligne.changes))
        self.assertEqual(ligne.changes[0],
                         {'field': 'lien_client_token', 'old': '', 'new': 'Zx7Q…'})
        self.assertEqual(ligne.changes[2],
                         {'field': 'statut', 'old': 'a', 'new': 'b'})
        from apps.audit.selectors import verify_audit_chain
        self.assertTrue(verify_audit_chain(self.company.pk)['ok'])

    def test_lecture_des_lignes_deja_ecrites(self):
        self._ligne_ancienne(object_repr=f'Lien ({JETON[:8]}…)', changes=[
            {'field': 'lien_client_token', 'old': None, 'new': JETON}])
        self._ligne_ancienne(detail=f'Lien client token : — → {JETON}')
        lignes = [x for x in self._journal() if x['object_id'] == '112']
        self.assertEqual(len(lignes), 2)
        self.assertNotIn(JETON[:5], str(lignes))
        self.assertIn('Lien client : créé', [x['detail'] for x in lignes])
        # La base n'est pas réécrite : la chaîne de hash tient.
        self.assertTrue(AuditLog.objects.filter(detail__contains=JETON).exists())

    def test_as_of_et_admin_sans_jeton(self):
        ligne = self._ligne_ancienne(detail=JETON, changes=[
            {'field': 'lien_client_token', 'old': '', 'new': JETON}])
        from django.contrib.admin.sites import site

        from apps.audit.redaction import caviarder_valeur
        self.assertEqual(caviarder_valeur(
            self.Intervention, 'lien_client_token', JETON), 'Zx7Q…')
        requete = RequestFactory().get('/admin/audit/auditlog/')
        requete.user = self.su
        admin = site._registry[AuditLog]
        fiche = admin.get_object(requete, str(ligne.pk))
        liste = admin.get_changelist_instance(requete)
        for entree in [fiche, *liste.result_list]:
            self.assertNotIn(JETON[:5], entree.detail + str(entree.changes))

    def test_les_autres_fils_sans_jeton(self):
        from apps.parametres.models import SettingsAuditLog
        from apps.parametres.serializers_audit import SettingsAuditLogSerializer
        from apps.records.serializers import ChatterActivitySerializer
        from apps.records.services import log_activity
        client = django_apps.get_model('crm', 'Client').objects.create(
            company=self.company, nom='Client D10')
        ecrite = log_activity(
            client, 'modification', user=self.su, field='share_token',
            old_value='', new_value=JETON,
            body=f'https://erp.test/suivi/{JETON}')
        self.assertEqual((ecrite.new_value, ecrite.body),
                         ('Zx7Q…', 'https://erp.test/suivi/Zx7Q…'))
        type(ecrite).objects.filter(pk=ecrite.pk).update(
            new_value=JETON, body=f'https://erp.test/suivi/{JETON}')
        ecrite.refresh_from_db()
        self.assertNotIn(JETON[:5], str(ChatterActivitySerializer(ecrite).data))
        reglage = SettingsAuditLog.log_change(
            self.company, self.su, 'liens', 'share_token', 'Lien', None, JETON)
        self.assertEqual(reglage.new_value, 'Zx7Q…')
        SettingsAuditLog.objects.filter(pk=reglage.pk).update(new_value=JETON)
        reglage.refresh_from_db()
        self.assertNotIn(JETON[:5], str(SettingsAuditLogSerializer(reglage).data))

    def test_fil_des_emails_sans_jeton(self):
        from apps.ventes.models import EmailLog
        from apps.ventes.serializers import EmailLogSerializer
        log = EmailLog.objects.create(
            company=self.company, to_email='c@d10.test', sujet='Votre facture',
            corps=f'Payer : https://erp.test/payer/{JETON}')
        self.assertEqual(EmailLogSerializer(log).data['corps'],
                         'Payer : https://erp.test/payer/Zx7Q…')
