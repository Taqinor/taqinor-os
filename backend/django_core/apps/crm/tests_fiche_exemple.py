"""La fiche d'exemple d'un nouveau commercial.

PEM20 — absente des querysets par défaut. PEM21 — créée, ouverte et retirée
par son employé seul, sans aucun envoi réel. PEM22 — hors des chiffres du
suivi, des exports et des balayages."""
import json
from datetime import datetime, timedelta
from io import BytesIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from openpyxl import load_workbook
from rest_framework.test import APIClient

from apps.crm import (
    cadence_selectors, horaires, mesure_cadence, services, stages)
from apps.crm.cadence_reperes import journaliser_whatsapp_ouvert
from apps.crm.controle_suivi import controle_suivi
from apps.crm.exports import export_leads_xlsx
from apps.crm.fiche_selectors import saisies_joint_anormales
from apps.crm.kpis import kpi_crm
from apps.crm.management.commands import notifier_relances_dues as commande
from apps.crm.models import EquipeCommerciale, Lead, LeadActivity
from apps.crm.models_cadence import RelanceEtape
from apps.crm.models_clients import Client
from apps.crm.serializers_lead import LeadSerializer
from apps.crm.serializers_clients import ClientSerializer
from apps.notifications.calendar_utils import ajouter_jours_ouvres
from apps.notifications.models import Notification
from apps.onboarding.models import PriseEnMainAccord
from apps.roles.models import Role
from core.models import ConsentRecord, ModuleToggle
from testkit.factories import CompanyFactory


class ManagerTests(TestCase):

    def setUp(self):
        self.company = CompanyFactory()
        self.vrai = Lead.objects.create(company=self.company, nom='Vrai')
        self.lead = Lead.all_objects.create(
            company=self.company, nom='Exemple', exemple=True)
        self.client_reel = Client.objects.create(
            company=self.company, nom='Vrai')
        self.client_exemple = Client.all_objects.create(
            company=self.company, nom='Exemple', exemple=True)

    def test_exemple_absent_par_defaut(self):
        for modele, vrai, exemple in (
                (Lead, self.vrai, self.lead),
                (Client, self.client_reel, self.client_exemple)):
            with self.subTest(modele=modele.__name__):
                ids = modele.objects.filter(company=self.company)
                self.assertEqual([o.pk for o in ids], [vrai.pk])
                self.assertIs(modele._default_manager.model, modele)
                self.assertFalse(
                    modele._default_manager.filter(pk=exemple.pk).exists())
                self.assertEqual(
                    modele.all_objects.filter(company=self.company).count(), 2)
                self.assertFalse(vrai.exemple)

    def test_etape_garde_son_lead(self):
        etape = RelanceEtape.objects.create(
            company=self.company, lead=self.lead, ordre=1,
            due_date=timezone.localdate(), canal='appel')
        relue = RelanceEtape.objects.get(pk=etape.pk)
        self.assertEqual(relue.lead.pk, self.lead.pk)
        relue.lead.refresh_from_db()

    def test_relation_inverse_exclut_l_exemple(self):
        Lead.all_objects.filter(pk__in=[self.vrai.pk, self.lead.pk]).update(
            client=self.client_reel)
        self.assertEqual(
            [o.pk for o in self.client_reel.leads.all()], [self.vrai.pk])

    def test_code_parrainage_pose_en_base(self):
        relu = Client.all_objects.get(pk=self.client_exemple.pk)
        self.assertEqual(relu.code_parrainage, f'TQ-{relu.pk}')

    def test_jamais_saisi_par_l_api(self):
        for serializer in (LeadSerializer, ClientSerializer):
            with self.subTest(serializer=serializer.__name__):
                champ = serializer().fields.get('exemple')
                self.assertTrue(champ is None or champ.read_only)


NUMERO = '+212661850999'
URL = '/api/django/crm/fiche-exemple/'
FILE = '/api/django/crm/relance-etapes/'
LEADS = '/api/django/crm/leads/'


class SocleExemple(TestCase):
    """Une société où la prise en main est accordée à ``employe``."""

    def setUp(self):
        self.company = CompanyFactory()
        ModuleToggle.objects.update_or_create(
            company=self.company, module='prise_en_main',
            defaults={'actif': True})
        self.referent = self.compte('referent', 'Directeur')
        self.employe = self.compte(
            'employe', 'Commercial responsable', phone_number=NUMERO)
        self.accorder(self.employe)
        self.api = self.api_de(self.employe)

    def compte(self, nom, role, **champs):
        if role:
            role, _ = Role.objects.get_or_create(
                company=self.company, nom=role, defaults={'permissions': [
                    'crm_voir', 'crm_creer', 'crm_modifier', 'crm_supprimer',
                    'crm_reassign', 'client_pii_voir',
                    'ventes_voir', 'ventes_creer', 'ventes_modifier']})
        return get_user_model().objects.create_user(
            username=f'{nom}-{self.company.pk}', password='x',
            company=self.company, role=role, **champs)

    def accorder(self, user):
        return PriseEnMainAccord.objects.create(
            company=self.company, user=user, accorde=True,
            accorde_le=timezone.now() - timedelta(days=1),
            referent=self.referent)

    def api_de(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api

    def creer(self):
        self.lead, _ = services.creer_exemple(self.employe)
        self.etape = RelanceEtape.objects.get(lead=self.lead)
        return self.lead


class CreationTests(SocleExemple):

    def test_une_seule_fois(self):
        self.assertIsNone(self.api.get(URL).json()['fiche'])
        premier, second = self.api.post(URL), self.api.post(URL)
        self.assertEqual((premier.status_code, second.status_code), (201, 200))
        self.assertEqual(premier.json(), second.json())
        self.assertEqual(self.api.get(URL).json(), premier.json())
        lead = Lead.all_objects.get(company=self.company, exemple=True)
        client = Client.all_objects.get(company=self.company, exemple=True)
        etape = RelanceEtape.objects.get(company=self.company)
        self.assertEqual(
            (lead.owner, lead.client_id, lead.telephone, client.telephone),
            (self.employe, client.pk, NUMERO, NUMERO))
        self.assertEqual((etape.lead_id, etape.due_date),
                         (lead.pk, timezone.localdate()))
        self.assertIn('exemple', lead.nom)  # CORRECTIONS-v1.2 C : « Client d’exemple »
        self.assertFalse(LeadActivity.objects.filter(lead=lead).exists())

    def test_retiree_puis_jamais_recreee_d_office(self):
        self.creer()
        self.assertEqual(self.api.delete(URL).status_code, 204)
        for url in (URL, FILE, LEADS):
            self.api.get(url)
        self.assertFalse(Lead.all_objects.filter(exemple=True).exists())
        self.assertFalse(Client.all_objects.filter(exemple=True).exists())
        self.assertIsNone(self.api.get(URL).json()['fiche'])

    def test_introuvable_sans_accord_ou_eteinte(self):
        self.creer()
        sans = self.api_de(self.compte('sans', 'Commercial responsable'))
        self.assertEqual(sans.get(URL).status_code, 404)
        self.assertEqual(sans.post(URL).status_code, 404)
        self.assertEqual(sans.delete(URL).status_code, 404)
        ModuleToggle.objects.filter(module='prise_en_main').update(actif=False)
        self.assertEqual(self.api.get(URL).status_code, 404)
        self.assertEqual(self.api.post(URL).status_code, 404)
        self.assertEqual(
            self.api.get(f'{LEADS}{self.lead.pk}/').status_code, 404)
        self.assertEqual(self.api.get(FILE).json()['results'], [])

    def test_corps_ignore(self):
        autre = CompanyFactory()
        self.api.post(URL, {'company': autre.pk, 'telephone': '0600000000',
                            'owner': self.referent.pk}, format='json')
        lead = Lead.all_objects.get(exemple=True)
        self.assertEqual((lead.company, lead.telephone, lead.owner),
                         (self.company, NUMERO, self.employe))

    def test_sans_numero_les_boutons_le_disent(self):
        self.employe.phone_number = ''
        self.employe.save()
        fiche = self.api.post(URL).json()['fiche']
        self.assertIsNone(fiche['telephone'])
        self.assertIn('« Mes préférences »', fiche['avis'])
        # D6 — le numéro se saisit désormais : l'avis dit où, sans demander
        # de retirer la fiche.
        self.assertNotIn('retirez', fiche['avis'])

    def test_le_numero_suit_le_compte_sans_reprendre_la_fiche(self):
        self.employe.phone_number = ''
        self.employe.save()
        lead = self.creer()
        collegue = self.compte('collegue', 'Commercial responsable',
                               phone_number='+212612000002')
        autre, _ = services.creer_exemple(collegue)
        self.employe.phone_number = '+212612000001'
        self.employe.save(update_fields=['phone_number'])
        fiche = self.api.get(URL).json()['fiche']
        self.assertEqual(
            (fiche['lead'], fiche['telephone'], fiche['avis']),
            (lead.pk, '+212612000001', None))
        relu = Lead.all_objects.get(pk=lead.pk)
        self.assertEqual(relu.whatsapp, '+212612000001')
        self.assertEqual(
            Client.all_objects.get(pk=relu.client_id).telephone,
            '+212612000001')
        self.assertEqual(
            Lead.all_objects.get(pk=autre.pk).telephone, '+212612000002')
        self.employe.phone_number = None
        self.employe.save()
        self.assertIsNone(Lead.all_objects.get(pk=lead.pk).telephone)

    def test_premiere_de_sa_file_et_hors_du_compte(self):
        vrai = Lead.objects.create(
            company=self.company, nom='Vrai', owner=self.employe)
        RelanceEtape.objects.create(
            company=self.company, lead=vrai, ordre=1, canal='appel',
            due_date=timezone.localdate())
        avant = self.api.get(FILE).json()
        self.creer()
        apres = self.api.get(FILE).json()
        self.assertEqual(apres['count'], avant['count'])
        self.assertEqual([r['exemple'] for r in apres['results']],
                         [True, False])
        self.assertEqual(apres['results'][0]['id'], self.etape.pk)

    def test_en_tete_du_suivi_de_son_employe_seul_et_hors_des_comptes(self):
        vrai = Lead.objects.create(
            company=self.company, nom='Vrai', owner=self.employe)
        RelanceEtape.objects.create(
            company=self.company, lead=vrai, ordre=1, canal='appel',
            due_date=timezone.localdate())
        jour = timezone.localdate().isoformat()
        suivi = f'{FILE}suivi/?date_debut={jour}&date_fin={jour}'
        avant = self.api.get(suivi).json()
        self.creer()
        apres = self.api.get(suivi).json()
        self.assertEqual((apres['count'], apres['resume']),
                         (avant['count'], avant['resume']))
        self.assertEqual([r['exemple'] for r in apres['results']],
                         [True, False])
        self.assertEqual(apres['results'][0]['id'], self.etape.pk)
        for filtre in ('&statut=fait', f'&owner={self.referent.pk}'):
            with self.subTest(filtre=filtre):
                self.assertEqual(
                    self.api.get(suivi + filtre).json()['results'], [])
        collegue = self.compte('collegue', 'Commercial responsable')
        self.accorder(collegue)
        for user in (self.referent, collegue):
            with self.subTest(compte=user.username):
                lignes = self.api_de(user).get(suivi).json()['results']
                self.assertFalse([r for r in lignes if r['exemple']])

    def test_collegue_404(self):
        self.creer()
        collegue = self.compte('collegue', 'Commercial responsable')
        self.accorder(collegue)
        chemins = [f'{LEADS}{self.lead.pk}/',
                   f'{LEADS}{self.lead.pk}/historique/',
                   f'{FILE}journal/?lead={self.lead.pk}']
        for nom, user in (
                ('collegue', collegue),
                ('autre directeur', self.compte('dir2', 'Directeur'))):
            api = self.api_de(user)
            for chemin in chemins:
                with self.subTest(compte=nom, chemin=chemin):
                    self.assertEqual(api.get(chemin).status_code, 404)
            for chemin, corps in (
                    (f'{LEADS}{self.lead.pk}/noter/', {'body': 'x'}),
                    (f'{FILE}{self.etape.pk}/fait/', {'outcome': 'joint'})):
                with self.subTest(compte=nom, chemin=chemin):
                    self.assertEqual(api.post(
                        chemin, corps, format='json').status_code, 404)
            for chemin in (FILE, f'{FILE}?lead={self.lead.pk}', LEADS):
                with self.subTest(compte=nom, chemin=chemin):
                    self.assertEqual(api.get(chemin).json()['results'], [])

    def test_le_referent_lit_sans_ecrire(self):
        self.creer()
        api = self.api_de(self.referent)
        chemin = f'{LEADS}{self.lead.pk}/'
        self.assertEqual(api.get(chemin).status_code, 200)
        self.assertEqual(
            api.get(f'{FILE}journal/?lead={self.lead.pk}').status_code, 200)
        self.assertEqual(api.patch(
            chemin, {'ville': 'Rabat'}, format='json').status_code, 404)
        self.assertEqual(api.get(FILE).json()['results'], [])
        self.assertEqual(api.get(LEADS).json()['results'], [])

    def test_lectures_annexes_vides_et_non_introuvables(self):
        """N-06 — la fiche ouverte lit la photo du toit et la conception :
        réponse vide, jamais 404 ; le collègue garde son 404."""
        self.creer()
        photo = f'{LEADS}{self.lead.pk}/photo-toit/'
        conception = f'/api/django/ventes/conception/{self.lead.pk}/'
        rep = self.api.get(photo)
        self.assertEqual(rep.status_code, 200)
        self.assertEqual(rep.json(), {
            'visite_id': None, 'url': None, 'texture_calage': None})
        rep = self.api.get(conception)
        self.assertEqual(rep.status_code, 200)
        self.assertEqual(rep.json()['etat'], 'aucune')
        collegue = self.compte('collegue', 'Commercial responsable')
        self.accorder(collegue)
        api = self.api_de(collegue)
        for chemin in (photo, conception):
            with self.subTest(chemin=chemin):
                self.assertEqual(api.get(chemin).status_code, 404)

    def test_l_employe_travaille_dessus(self):
        self.creer()
        fiche = f'{LEADS}{self.lead.pk}/'
        rep = self.api.get(fiche)
        self.assertEqual(rep.status_code, 200)
        self.assertTrue(rep.json()['exemple'])
        # « Reporter » refuse un jour non travaillé.
        demain = str(ajouter_jours_ouvres(
            timezone.localdate(), 1, self.lead.company))
        for methode, chemin, corps in (
                ('patch', fiche, {'stage': stages.CONTACTED}),
                ('patch', fiche, {'relance_date': demain}),
                ('post', f'{fiche}noter/', {'body': 'Premier essai'}),
                ('post', f'{fiche}log-interaction/',
                 {'kind': 'appel', 'outcome': 'joint'}),
                ('post', f'{FILE}{self.etape.pk}/reporter/', {'rappel_le': demain}),
                ('post', f'{FILE}{self.etape.pk}/fait/',
                 {'outcome': 'joint'})):
            with self.subTest(chemin=chemin, corps=corps):
                rep = getattr(self.api, methode)(chemin, corps, format='json')
                self.assertLess(rep.status_code, 300, rep.content)
        self.lead = Lead.all_objects.get(pk=self.lead.pk)
        self.assertGreaterEqual(str(self.lead.relance_date), demain)
        self.assertEqual(self.lead.phone_normalise, '')
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.statut, RelanceEtape.Statut.FAIT)
        self.assertEqual(self.api.get(LEADS).json()['results'], [])
        self.assertFalse(Lead.objects.filter(pk=self.lead.pk).exists())

    def test_rien_de_reel_ne_s_y_attache(self):
        # Un Directeur en prise en main : aucun droit ne manque, seul
        # l'exemple refuse.
        self.employe = self.compte(
            'patron', None, phone_number=NUMERO, role_legacy='admin')
        self.accorder(self.employe)
        self.api = self.api_de(self.employe)
        self.creer()
        fiche = f'{LEADS}{self.lead.pk}/'
        for methode, chemin, corps in (
                ('delete', fiche, {}),
                ('patch', fiche, {'nom': 'Client réel'}),
                ('patch', fiche, {'telephone': '0600000000'}),
                ('patch', fiche, {'owner': self.referent.pk}),
                ('post', f'{fiche}devis-auto/', {}),
                ('post', f'{fiche}archiver/', {})):
            with self.subTest(chemin=chemin, corps=corps):
                rep = getattr(self.api, methode)(chemin, corps, format='json')
                self.assertEqual(rep.status_code, 409, rep.content)
        relu = Lead.all_objects.get(pk=self.lead.pk)
        self.assertEqual((relu.telephone, relu.owner, relu.is_deleted),
                         (NUMERO, self.employe, False))

    def test_aucun_envoi_meta(self):
        """Créer la fiche puis changer son étape n'appelle jamais Meta."""
        vrai = Lead.objects.create(
            company=self.company, nom='Vrai', telephone=NUMERO,
            owner=self.employe, fbclid='fb.2')
        with mock.patch('apps.adsengine.capi_crm._default_transport',
                        return_value=(200, '{}')) as envoi, \
                mock.patch('urllib.request.urlopen') as reseau, \
                self.settings(META_CRM_STAGE_CAPI_ENABLED='true',
                              META_CAPI_ACCESS_TOKEN='jeton',
                              META_CAPI_PIXEL_ID='1'):
            def avancer(pk):
                with self.captureOnCommitCallbacks(execute=True):
                    self.assertEqual(self.api.patch(
                        f'{LEADS}{pk}/', {'stage': stages.CONTACTED},
                        format='json').status_code, 200)
            with self.captureOnCommitCallbacks(execute=True):
                pk = self.api.post(URL).json()['fiche']['lead']
            Lead.all_objects.filter(pk=pk).update(fbclid='fb.1')
            avancer(pk)
            envoi.assert_not_called()
            reseau.assert_not_called()
            avancer(vrai.pk)  # témoin : le même geste sur un vrai lead part
            envoi.assert_called_once()


class VersionApresVisiteTests(SocleExemple):
    """L5S-246 — les écritures directes de la visite font monter
    ``lock_version`` : une saisie partie d'une version lue avant est refusée."""

    def _assert_version_perimee(self, ecrire):
        self.creer()
        url = f'{LEADS}{self.lead.pk}/'
        lue = self.api.get(url).json()['lock_version']
        ecrire(self.lead)
        resp = self.api.patch(
            url, {'ville': 'Rabat', 'lock_version': lue}, format='json')
        self.assertEqual(resp.status_code, 409, resp.json())
        self.assertEqual(resp.json()['code'], 'conflit_version')
        self.assertEqual(self.lead.lock_version, resp.json()['lock_version'])

    def test_date_de_visite_posee(self):
        self._assert_version_perimee(lambda lead: services.dater_visite_exemple(
            lead, timezone.localdate()))

    def test_visite_notee_faite(self):
        self._assert_version_perimee(services.noter_visite_exemple_faite)


class RetraitTests(SocleExemple):

    def test_n_efface_qu_elle(self):
        """Un vrai lead et un vrai client du même nom et du même téléphone, et
        l'exemple d'un collègue, restent ; la fiche seule part."""
        self.creer()
        jumeaux = [m.objects.create(
            company=self.company, nom=self.lead.nom, telephone=NUMERO,
            **({'owner': self.employe} if m is Lead else {}))
            for m in (Client, Lead)]
        collegue = self.compte('collegue', 'Commercial responsable',
                               phone_number=NUMERO)
        self.accorder(collegue)
        sien, _ = services.creer_exemple(collegue)
        self.assertEqual(self.api.delete(URL).status_code, 204)
        self.assertFalse(
            Lead.all_objects.filter(pk=self.lead.pk).exists())
        self.assertFalse(
            Client.all_objects.filter(pk=self.lead.client_id).exists())
        for vrai in jumeaux:
            self.assertTrue(type(vrai).objects.filter(pk=vrai.pk).exists())
        self.assertTrue(Lead.all_objects.filter(pk=sien.pk).exists())
        self.assertTrue(
            Client.all_objects.filter(pk=sien.client_id).exists())

    def test_reste_possible_apres_l_accord(self):
        self.creer()
        PriseEnMainAccord.objects.filter(user=self.employe).delete()
        self.assertEqual(self.api.delete(URL).status_code, 204)
        self.assertFalse(Lead.all_objects.filter(exemple=True).exists())

    def test_les_gestes_faits_dessus_restent_coches(self):
        """Retirer avant la prochaine lecture de « moi/ » ne décoche rien."""
        self.creer()
        rep = self.api.post(
            f'{LEADS}{self.lead.pk}/log-interaction/',
            {'kind': 'appel', 'outcome': 'joint'}, format='json')
        self.assertIn(rep.status_code, (200, 201), rep.content)
        self.assertEqual(self.api.delete(URL).status_code, 204)
        rep = self.api.get('/api/django/onboarding/prise-en-main/moi/')
        self.assertEqual(rep.status_code, 200, rep.content)
        faits = [g['cle'] for palier in rep.json()['paliers']
                 for g in palier['gestes'] if g['etat'] == 'fait']
        self.assertIn('noter_appel', faits)


class AucunEnvoiTests(SocleExemple):
    """K22 — un test par canal ; un vrai lead au même numéro sert de témoin."""

    def setUp(self):
        super().setUp()
        self.vrai = Lead.objects.create(
            company=self.company, nom='Vrai', telephone=NUMERO,
            email='vrai@example.com', owner=self.employe,
            source='meta_lead_ads')
        self.creer()
        # Le refus tient au marqueur, pas à une adresse ou une origine vide.
        Lead.all_objects.filter(pk=self.lead.pk).update(
            email='employe@example.com', source='meta_lead_ads')
        self.lead = Lead.all_objects.get(pk=self.lead.pk)

    def automatiser(self, geste, lead):
        from apps.automation import actions
        from apps.automation.models import AutomationRule
        regle = AutomationRule(
            company=self.company, nom='Relance',
            action_config={'subject': 'Bonjour', 'body': 'Bonjour'})
        return getattr(actions, geste)(
            regle, lead, self.company, {}, self.employe)

    def test_email_d_automatisation(self):
        mail.outbox = []
        statut, _ = self.automatiser('_send_email', self.lead)
        self.assertEqual((statut, mail.outbox), ('skipped', []))
        self.automatiser('_send_email', self.vrai)
        self.assertEqual(len(mail.outbox), 1)

    def test_whatsapp_d_automatisation(self):
        self.assertEqual(
            self.automatiser('_send_whatsapp', self.lead)[0], 'skipped')
        self.assertEqual(
            self.automatiser('_send_whatsapp', self.vrai)[0], 'success')

    def test_sms(self):
        """Aucun SMS ne part d'un lead aujourd'hui ; la règle ne s'évalue même
        pas sur l'exemple."""
        from apps.automation import engine
        self.assertEqual(
            self.automatiser('_send_sms', self.lead)[0], 'noop')
        with mock.patch.object(
                engine.AutomationRule.objects, 'filter') as regles:
            engine.evaluate('lead_created', self.lead, self.company)
            regles.assert_not_called()
            engine.evaluate('lead_created', self.vrai, self.company)
            regles.assert_called()

    def test_whatsapp_du_devis(self):
        for chemin in ('whatsapp-devis', 'whatsapp-devis-apercu'):
            rep = self.api.post(f'{LEADS}{self.lead.pk}/{chemin}/',
                                {'devis_ids': []}, format='json')
            self.assertEqual(rep.status_code, 409, rep.content)

    def test_garde_commune(self):
        """La garde que lisent questionnaire, liste froide, SAV, chantier,
        documents et envoi de devis."""
        from apps.crm.selectors import peut_contacter
        self.assertFalse(peut_contacter(self.lead))
        self.assertTrue(peut_contacter(self.vrai))

    def test_evenement_meta(self):
        from apps.adsengine.capi_crm import build_stage_event
        juger = [build_stage_event(
            self.company, lead.pk, stages.CONTACTED, old_stage=stages.NEW)
            for lead in (self.lead, self.vrai)]
        self.assertEqual([j['eligible'] for j in juger], [False, True])

    def test_webhook_sortant(self):
        with mock.patch(
                'apps.publicapi.delivery.dispatch_event') as envoi:
            self.lead.stage = stages.CONTACTED
            self.lead.save()
            envoi.assert_not_called()
            self.vrai.stage = stages.CONTACTED
            self.vrai.save()
            envoi.assert_called()

    def test_ni_notification_ni_bus(self):
        from core.events import lead_stage_changed
        recus = []

        def noter(sender, **kwargs):
            recus.append(kwargs)
        lead_stage_changed.connect(noter)
        self.addCleanup(lead_stage_changed.disconnect, noter)
        Notification.objects.all().delete()
        with self.captureOnCommitCallbacks(execute=True):
            rep = self.api.patch(f'{LEADS}{self.lead.pk}/',
                                 {'stage': stages.CONTACTED}, format='json')
        self.assertEqual(rep.status_code, 200)
        self.assertEqual(recus, [])
        self.assertFalse(Notification.objects.exists())


class VraiLeadEntrantTests(SocleExemple):
    """Un vrai lead au numéro de l'employé ne se rattache jamais à l'exemple."""

    def setUp(self):
        super().setUp()
        self.creer()
        self.lead.refresh_from_db(from_queryset=Lead.all_objects)
        self.lead.ville = 'Rabat'
        self.lead.save()  # les colonnes de rapprochement restent vides

    def verifier(self, recu):
        self.assertNotEqual(recu.pk, self.lead.pk)
        self.assertFalse(recu.exemple)
        self.assertEqual(services.find_duplicates_by_contact(
            self.company, phone=NUMERO, exclude_pk=recu.pk), [])
        self.assertFalse(
            LeadActivity.objects.filter(lead=self.lead).exists())

    @override_settings(WEBSITE_LEAD_WEBHOOK_SECRET='secret-d-essai')
    def test_site_web(self):
        with self.settings(WEBSITE_LEADS_COMPANY_ID=self.company.pk):
            rep = self.client.post(
                reverse('website-lead-webhook'), json.dumps({
                    'fullName': 'Vraie Personne', 'phoneE164': NUMERO,
                    'consent': True, 'city': 'Casablanca'}),
                content_type='application/json',
                HTTP_X_WEBHOOK_SECRET='secret-d-essai')
        self.assertEqual(rep.status_code, 201, rep.content)
        self.verifier(Lead.objects.get(nom__contains='Personne'))

    def test_formulaire_meta(self):
        self.verifier(services.create_lead_from_meta_lead_ads(
            company=self.company, leadgen_id='4242', field_data=[
                {'name': 'full_name', 'values': ['Vraie Personne']},
                {'name': 'phone_number', 'values': [NUMERO]}]))

    def test_whatsapp_entrant(self):
        lead = services.resolve_or_create_lead_from_whatsapp(
            self.company, NUMERO)
        self.verifier(lead)

    def test_import(self):
        from apps.crm.management.commands import import_odoo_leads as m
        self.assertEqual(m._find_existing(
            self.company, None, {'telephone': NUMERO}), (None, False))

    def test_opposition_ne_deborde_pas(self):
        """Refus dit sur l'exemple : aucune vraie fiche ne devient muette."""
        vrai = Lead.objects.create(
            company=self.company, nom='Vrai', telephone=NUMERO)
        self.api.patch(f'{LEADS}{self.lead.pk}/',
                       {'ne_plus_contacter': True}, format='json')
        vrai.refresh_from_db()
        self.assertFalse(vrai.ne_plus_contacter)
        self.assertFalse(Lead.objects.create(
            company=self.company, nom='Suivant',
            telephone=NUMERO).ne_plus_contacter)


class RegistreTests(SocleExemple):
    """K22 — le numéro de l'exemple est celui de l'employé : le registre des
    consentements n'en garde rien, avant comme après le retrait."""

    def setUp(self):
        super().setUp()
        self.creer()

    def registre(self):
        return list(ConsentRecord.objects.filter(company=self.company)
                    .values_list('subject_identifier', 'purpose', 'granted'))

    def test_opposition_dite_a_la_touche(self):
        rep = self.api.post(f'{FILE}{self.etape.pk}/fait/',
                            {'reponse': 'ne_plus_contacter'}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        self.assertEqual(self.registre(), [])
        self.assertEqual(self.api.delete(URL).status_code, 204)
        self.assertEqual(self.registre(), [])

    def test_case_cochee_puis_decochee_sur_la_fiche(self):
        for coche in (True, False):
            rep = self.api.patch(f'{LEADS}{self.lead.pk}/',
                                 {'ne_plus_contacter': coche}, format='json')
            self.assertEqual(rep.status_code, 200, rep.content)
            self.assertEqual(rep.data['ne_plus_contacter'], coche)
            self.assertEqual(self.registre(), [])


class ChiffresTests(SocleExemple):
    """Chaque sortie du suivi rend la même chose avec et sans l'exemple."""

    def setUp(self):
        super().setUp()
        self.vrai = Lead.objects.create(
            company=self.company, nom='Vrai', owner=self.employe,
            telephone='+212661850111')
        self.charger(self.vrai, 1)

    def charger(self, lead, fois):
        """Tout ce qu'une sortie peut compter : appels joints, signature,
        étapes faites, arrêtées et en retard, messages de réactivation."""
        maintenant = timezone.now()
        for tour in range(fois):
            LeadActivity.objects.create(
                company=self.company, lead=lead, user=self.employe,
                kind=LeadActivity.Kind.APPEL, outcome='joint', body='essai')
            for champ in (stages.SIGNED, stages.COLD):
                LeadActivity.objects.create(
                    company=self.company, lead=lead, user=self.employe,
                    kind=LeadActivity.Kind.MODIFICATION, field='stage',
                    new_value=stages.STAGE_LABELS[champ])
            LeadActivity.objects.create(
                company=self.company, lead=lead, kind=LeadActivity.Kind.NOTE,
                body=mesure_cadence.trace_reactivation('k3'))
            for ordre, (cadence, statut, jours, note) in enumerate((
                    ('contact', RelanceEtape.Statut.FAIT, 0, ''),
                    ('contact', RelanceEtape.Statut.ANNULEE, 0, 'joint'),
                    ('apres_devis', RelanceEtape.Statut.A_FAIRE, 20, '')), 2):
                ouverte = statut == RelanceEtape.Statut.A_FAIRE
                RelanceEtape.objects.create(
                    company=self.company, lead=lead, ordre=ordre + tour,
                    canal='appel', cadence=cadence, statut=statut, note=note,
                    due_date=timezone.localdate() - timedelta(days=jours),
                    traite_le=None if ouverte else maintenant,
                    outcome='joint' if statut == RelanceEtape.Statut.FAIT
                    else '')

    def meme_resultat(self, sortie):
        """``sortie()`` compte la vraie fiche, et rien de l'exemple."""
        avant = sortie()
        self.creer()
        self.charger(self.lead, 12)
        self.assertEqual(sortie(), avant)
        return avant

    def test_cockpit(self):
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Équipe', responsable=self.referent)
        equipe.membres.add(self.employe)
        api = self.api_de(self.referent)
        rendu = self.meme_resultat(lambda: api.get(
            '/api/django/crm/cockpit-equipe/',
            {'equipe': equipe.pk}).json())
        self.assertEqual(
            rendu['equipe_totaux']['suivi']['relances_en_retard'], 1)

    def test_controle_suivi(self):
        maintenant = timezone.now()
        rendu = self.meme_resultat(lambda: controle_suivi(
            self.company, self.referent, maintenant=maintenant))
        self.assertIn('Vrai', str(rendu))

    def test_mesure_cadence(self):
        rendu = self.meme_resultat(
            lambda: mesure_cadence.mesure_cadence(self.company))
        self.assertTrue(rendu['taux_joint_par_creneau'])
        self.assertTrue(rendu['signatures_par_touches_consommees'])

    def test_kpi_cadences(self):
        rendu = self.meme_resultat(
            lambda: cadence_selectors.kpi_cadences(self.company))
        self.assertIn(1, rendu.values())

    def test_releve_de_reactivation(self):
        rendu = self.meme_resultat(
            lambda: mesure_cadence.releve_reactivation(
                self.company, timezone.localdate()))
        self.assertEqual(rendu['k3']['contacts'], 1)

    @mock.patch.object(mesure_cadence, 'LOT_PLAFOND', 1000)
    def test_lot_de_reactivation(self):
        """Ni la marge ni la ponctualité de la semaine passée ne bougent."""
        self.compte('vendeur', 'Commercial')
        lundi = datetime(2026, 3, 2, 10, tzinfo=horaires.CASABLANCA)

        def faite(lead, retard):
            RelanceEtape.objects.create(
                company=self.company, lead=lead, ordre=1, canal='appel',
                cadence='contact', statut=RelanceEtape.Statut.FAIT,
                due_date=lundi.date(), traite_le=lundi + timedelta(days=retard))

        def lot():
            return mesure_cadence.lot_reactivation(
                self.company, lundi + timedelta(days=7))

        faite(self.vrai, 0)
        avant = lot()
        self.assertEqual(avant, {
            'taille': mesure_cadence.CAPACITE_HEBDO_COMMERCIAL - 1,
            'motif_arret': None})
        self.creer()
        faite(self.lead, 0)
        self.assertEqual(lot(), avant)
        faite(self.lead, 4)
        self.assertEqual(lot(), avant)

    def test_saisies_anormales(self):
        self.assertEqual(self.meme_resultat(
            lambda: saisies_joint_anormales(self.company)), [])

    def test_kpi_crm(self):
        self.meme_resultat(lambda: kpi_crm(self.company))

    def test_export(self):
        def lignes():
            leads = Lead.all_objects.filter(company=self.company)
            contenu = export_leads_xlsx(leads.order_by('pk')).content
            return list(load_workbook(
                BytesIO(contenu)).active.iter_rows(values_only=True))
        self.assertEqual(len(self.meme_resultat(lignes)), 2)

    def test_digest_des_relances(self):
        """Ni le compte, ni un destinataire de plus, ni un « sans responsable »."""
        seul = self.compte('seul', 'Commercial responsable',
                           phone_number=NUMERO)
        parti = self.compte('parti', 'Commercial responsable',
                            phone_number=NUMERO)

        def sortie():
            Notification.objects.all().delete()
            jour = timezone.localdate()
            while not commande._jour_ouvre(self.company, jour):
                jour += timedelta(days=1)
            compte = commande.notifier_relances_dues(today=jour)
            return (compte, commande._compter_leads_sans_responsable(
                self.company, jour), sorted(Notification.objects.values_list(
                    'recipient_id', 'title', 'body')))

        avant = self.meme_resultat(sortie)
        self.assertEqual(len(avant[2]), 1)
        for user in (seul, parti):
            self.accorder(user)
            services.creer_exemple(user)
        parti.is_active = False
        parti.save()
        self.assertEqual(sortie(), avant)


VISITES = '/api/django/visites/visites/'
DEVIS = '/api/django/ventes/devis/'


class SocleDevisExemple(SocleExemple):
    """Un catalogue, et la fiche d'exemple de l'employé."""

    def setUp(self):
        super().setUp()
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue
        seed_catalogue(self.company)
        self.creer()

    def devis_d_essai(self):
        from apps.ventes.models import Devis
        rep = self.api.post(f'{DEVIS}auto/', {'lead': self.lead.pk},
                            format='json')
        self.assertEqual(rep.status_code, 201, rep.content)
        return Devis.all_objects.get(pk=rep.json()['id'])

    def gestes_faits(self):
        rep = self.api.get('/api/django/onboarding/prise-en-main/moi/')
        return {g['cle'] for palier in rep.json()['paliers']
                for g in palier['gestes'] if g['etat'] == 'fait'}

    def trace(self):
        """Tout ce qu'un envoi réel laisserait derrière lui."""
        from apps.ventes.models import EmailLog, ShareLink
        from apps.ventes.models import Devis
        from apps.ventes.utils.references import next_reference
        self.lead.refresh_from_db()
        return {
            'liens': ShareLink.objects.count(),
            'courriels': EmailLog.objects.count(),
            'notifications': Notification.objects.count(),
            'etapes': sorted(RelanceEtape.objects.values_list(
                'pk', 'statut', 'due_date', 'devis_id')),
            'etape_du_lead': self.lead.stage,
            'journal_du_lead': self.lead.activites.count(),
            'numero': next_reference(Devis, 'DEV', self.company)}


class DevisAutoExempleTests(SocleDevisExemple):
    """A-11 — « Devis automatique » et le générateur sur la fiche d'exemple :
    les mêmes boutons que sur une vraie fiche, pour son employé seul."""

    def test_devis_auto_actif_des_l_ouverture(self):
        """Point 3 — la fiche est semée complète : rien à saisir d'abord."""
        fiche = self.api.get(f'{LEADS}{self.lead.pk}/').json()
        self.assertTrue(fiche['devis_auto']['pret'], fiche['devis_auto'])
        self.assertEqual(fiche['devis_auto']['manquants'], [])

    def test_fiche_a_trous_completee_a_la_lecture(self):
        """Une fiche créée avant : ses trous se comblent, sa saisie reste."""
        for lire in (lambda: self.api.get(f'{LEADS}{self.lead.pk}/'),
                     lambda: self.api.get(URL), lambda: self.api.post(URL)):
            Lead.all_objects.filter(pk=self.lead.pk).update(
                ville='Rabat', facture_hiver=None, type_installation=None)
            self.assertEqual(lire().status_code, 200)
            lead = Lead.all_objects.get(pk=self.lead.pk)
            self.assertEqual(lead.ville, 'Rabat')
            self.assertTrue(lead.facture_hiver)
            self.assertEqual(lead.type_installation, 'residentiel')

    def test_un_vrai_lead_incomplet_le_reste(self):
        vrai = Lead.objects.create(
            company=self.company, nom='Vrai', owner=self.employe)
        self.assertEqual(
            self.api.get(f'{LEADS}{vrai.pk}/').status_code, 200)
        vrai.refresh_from_db()
        self.assertFalse(vrai.ville or vrai.facture_hiver)

    def numero(self):
        from apps.ventes.models import Devis
        from apps.ventes.utils.references import next_reference
        return next_reference(Devis, 'DEV', self.company)

    def test_devis_automatique_est_le_devis_d_essai(self):
        avant = self.numero()
        rep = self.api.post(f'{DEVIS}auto/', {'lead': self.lead.pk},
                            format='json')
        self.assertEqual(rep.status_code, 201, rep.content)
        self.assertEqual(rep.json()['reference'], f"EXEMPLE-{rep.json()['id']}")
        self.assertEqual(self.numero(), avant)
        rep = self.api.get('/api/django/onboarding/prise-en-main/moi/')
        faits = [g['cle'] for palier in rep.json()['paliers']
                 for g in palier['gestes'] if g['etat'] == 'fait']
        self.assertIn('creer_devis', faits)

    def test_composition_du_generateur(self):
        rep = self.api.post(
            f'{DEVIS}composition/',
            {'lead': self.lead.pk, 'nb_panneaux': 6}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)

    def test_collegue_lead_inconnu(self):
        autre = self.api_de(self.compte('collegue', 'Commercial responsable'))
        for chemin in ('auto/', 'composition/'):
            rep = autre.post(f'{DEVIS}{chemin}',
                             {'lead': self.lead.pk, 'nb_panneaux': 6},
                             format='json')
            self.assertEqual(rep.status_code, 404, rep.content)

    def test_apercus_du_generateur_lisent_la_fiche(self):
        """L'étude en direct lit le profil de la fiche, sans « introuvable »."""
        rep = self.api.post('/api/django/ventes/etude-horaire/preview/',
                            {'lead': self.lead.pk, 'kwc': 3}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        self.assertNotIn('Lead introuvable', rep.content.decode())

    def test_apercus_du_generateur_suivent_la_fiche(self):
        """L'aperçu lit l'exemple exactement quand sa fiche répond 200."""
        collegue = self.compte('collegue', 'Commercial responsable')
        for user, code in ((self.employe, 200), (self.referent, 200),
                           (collegue, 404)):
            with self.subTest(compte=user.username):
                api = self.api_de(user)
                fiche = api.get(f'/api/django/crm/leads/{self.lead.pk}/')
                self.assertEqual(fiche.status_code, code)
                rep = api.post('/api/django/ventes/etude-horaire/preview/',
                               {'lead': self.lead.pk, 'kwc': 3}, format='json')
                self.assertEqual('Lead introuvable' in rep.content.decode(),
                                 code != 200)


class AppelSurExempleTests(SocleExemple):
    def test_fait_sur_la_touche_d_appel_coche_le_geste(self):
        self.creer()
        reponse = self.api.post(
            f'/api/django/crm/relance-etapes/{self.etape.pk}/fait/', {},
            format='json')
        self.assertEqual(reponse.status_code, 200)
        rep = self.api.get('/api/django/onboarding/prise-en-main/moi/')
        faits = [g['cle'] for palier in rep.json()['paliers']
                 for g in palier['gestes'] if g['etat'] == 'fait']
        self.assertIn('noter_appel', faits)

    def test_le_message_de_l_exemple_est_prepare_et_coche_le_geste(self):
        self.creer()
        url = f'/api/django/crm/relance-etapes/{self.etape.pk}/'
        rendu = self.api.get(f'{url}message/').json()
        self.assertTrue(rendu['message'].strip())
        self.assertIn(NUMERO.lstrip('+'), rendu['wa_url'])
        self.assertFalse(rendu['crochets'])  # Z11-2 : le bouton vert l'ouvre tel quel
        self.assertEqual(self.api.post(f'{url}whatsapp/').status_code, 200)
        rep = self.api.get('/api/django/onboarding/prise-en-main/moi/')
        faits = [g['cle'] for palier in rep.json()['paliers']
                 for g in palier['gestes'] if g['etat'] == 'fait']
        self.assertIn('envoyer_whatsapp', faits)

    # Z11 A2-08 — le champ « Relance le » de la fiche, où la carte mène.
    def test_la_date_saisie_sur_la_fiche_d_exemple_coche_le_rappel(self):
        self.creer()
        demain = str(timezone.localdate() + timedelta(days=1))
        self.assertLess(self.api.patch(
            f'{LEADS}{self.lead.pk}/', {'relance_date': demain},
            format='json').status_code, 300)
        rep = self.api.get('/api/django/onboarding/prise-en-main/moi/')
        faits = [g['cle'] for palier in rep.json()['paliers']
                 for g in palier['gestes'] if g['etat'] == 'fait']
        self.assertIn('fixer_rappel', faits)

    # K7 — « visite acceptée » sur l'exemple : aucune touche de cadence ne naît.
    def test_planifier_la_visite_depuis_la_touche_ne_cree_aucune_touche(self):
        self.creer()
        touches = RelanceEtape.objects.filter(lead=self.lead)
        avant = set(touches.values_list('pk', flat=True))
        rep = self.api.post(
            f'{LEADS}{self.lead.pk}/visites/planifier/',
            {'date_prevue': str(timezone.localdate() + timedelta(days=1)),
             'etape': self.etape.pk}, format='json')
        self.assertEqual(rep.status_code, 201, rep.content)
        self.assertEqual(
            sorted(touches.exclude(pk__in=avant).values_list(
                'cadence', 'cle', 'libelle')), [])
        self.assertIsNone(rep.json()['prochaine_touche'])
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.statut, RelanceEtape.Statut.FAIT)

    def test_issue_visite_acceptee_sur_l_exemple_ne_cree_aucune_touche(self):
        self.creer()
        touches = RelanceEtape.objects.filter(lead=self.lead)
        avant = set(touches.values_list('pk', flat=True))
        rep = self.api.post(
            f'{FILE}{self.etape.pk}/fait/', {'outcome': 'visite_acceptee'},
            format='json')
        self.assertLess(rep.status_code, 300, rep.content)
        self.assertEqual(
            sorted(touches.exclude(pk__in=avant).values_list(
                'cadence', 'cle', 'libelle')), [])

    # A5-01/02 — sur l'exemple, TOUTE touche offerte sert le message préparé de
    # la première : ni « ... » à l'écran, ni geste qui reste à faire.
    def ouvrir_depuis_la_ligne(self, etape):
        url = f'{FILE}{etape.pk}/'
        rendu = self.api.get(f'{url}message/').json()
        self.assertTrue(rendu['message'].strip(), (etape.cle, etape.libelle))
        self.assertIn('?text=', rendu['wa_url'])
        rep = self.api.post(f'{url}whatsapp/')
        self.assertEqual(rep.status_code, 200, rep.content)
        self.assertTrue(rep.json()['message'].strip())

    # Z26 A5-01 — appel noté « Pas joint » : aucune touche ne suit (K7), et le
    # bouton de la fiche sert toujours le message de la première touche.
    def test_apres_un_appel_note_la_fiche_sert_toujours_le_message(self):
        self.creer()
        rep = self.api.post(
            f'{FILE}{self.etape.pk}/fait/',
            {'outcome': 'non_joint', 'canal_reel': 'appel'}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        self.assertFalse(RelanceEtape.objects.filter(
            lead=self.lead, statut=RelanceEtape.Statut.A_FAIRE).exists())
        liste = self.api.get(
            FILE, {'lead': self.lead.pk, 'scope': 'lead'}).json()['results']
        rendu = self.api.get(f"{FILE}{liste[0]['id']}/message/").json()
        self.assertTrue(rendu['message'].strip())
        self.ouvrir_whatsapp_depuis_la_fiche()
        self.assertIn('envoyer_whatsapp', self.gestes_faits())

    def test_une_touche_de_l_exemple_sans_gabarit_sert_le_message_prepare(self):
        self.creer()
        RelanceEtape.objects.filter(pk=self.etape.pk).update(template_cle='')
        self.ouvrir_depuis_la_ligne(self.etape)
        self.assertIn('envoyer_whatsapp', self.gestes_faits())

    def test_une_ouverture_sans_texte_sur_l_exemple_prouve_aussi_le_geste(self):
        self.creer()
        journaliser_whatsapp_ouvert(self.etape, self.employe, {'message': ''})
        self.assertIn('envoyer_whatsapp', self.gestes_faits())

    # Z10 N-01 — la preuve d'un geste ne dépend pas de l'ordre des gestes :
    # touche d'appel fermée, il ne reste que le bouton WhatsApp de la fiche.
    def gestes_faits(self):
        rep = self.api.get('/api/django/onboarding/prise-en-main/moi/')
        return {g['cle'] for palier in rep.json()['paliers']
                for g in palier['gestes'] if g['etat'] == 'fait'}

    def noter_l_appel(self):
        rep = self.api.post(f'{FILE}{self.etape.pk}/fait/', {}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)

    def ouvrir_whatsapp_depuis_la_fiche(self):
        rep = self.api.post(
            f'{LEADS}{self.lead.pk}/whatsapp-ouvert/', {}, format='json')
        self.assertEqual(rep.status_code, 204, rep.content)

    def test_appel_puis_whatsapp_de_la_fiche_coche_les_deux(self):
        self.creer()
        self.noter_l_appel()
        self.ouvrir_whatsapp_depuis_la_fiche()
        self.assertLessEqual(
            {'noter_appel', 'envoyer_whatsapp'}, self.gestes_faits())

    def test_whatsapp_de_la_fiche_puis_appel_coche_les_deux(self):
        self.creer()
        self.ouvrir_whatsapp_depuis_la_fiche()
        self.assertNotIn('noter_appel', self.gestes_faits())
        self.noter_l_appel()
        self.assertLessEqual(
            {'noter_appel', 'envoyer_whatsapp'}, self.gestes_faits())

    def test_whatsapp_ouvert_refuse_sur_un_vrai_lead(self):
        vrai = Lead.objects.create(
            company=self.company, nom='Vrai', owner=self.employe)
        rep = self.api.post(
            f'{LEADS}{vrai.pk}/whatsapp-ouvert/', {}, format='json')
        self.assertEqual(rep.status_code, 409, rep.content)
        self.assertFalse(vrai.activites.filter(field='whatsapp_ouvert').exists())

    def test_whatsapp_ouvert_de_la_fiche_d_un_collegue_introuvable(self):
        self.creer()
        autre = self.api_de(self.compte('collegue', 'Commercial responsable'))
        rep = autre.post(
            f'{LEADS}{self.lead.pk}/whatsapp-ouvert/', {}, format='json')
        self.assertEqual(rep.status_code, 404, rep.content)


class EnvoiABlancTests(SocleDevisExemple):
    """A3-04 — envoyer SON devis d'exemple : tout l'écran, et rien ne part."""

    def setUp(self):
        super().setUp()
        from apps.ventes.models import Devis
        self.devis = self.devis_d_essai()
        self.vrai = Devis.objects.create(
            company=self.company, created_by=self.employe, reference='DEV-1',
            client=Client.objects.create(
                company=self.company, nom='Vrai', telephone='+212661000001'))
        self.url = f'{DEVIS}{self.devis.pk}/'

    def references(self, api, **params):
        corps = api.get(DEVIS, params).json()
        return corps['count'], [d['reference'] for d in corps['results']]

    def test_liste_pour_son_employe_seul(self):
        essai = self.devis.reference
        self.assertEqual(self.references(self.api, avec_exemple=1),
                         (1, [essai, 'DEV-1']))
        self.assertEqual(self.references(self.api), (1, ['DEV-1']))
        self.assertEqual(
            self.references(self.api, avec_exemple=1, q='DEV-1'),
            (1, ['DEV-1']))
        self.assertEqual(
            self.references(self.api, avec_exemple=1, statut='envoye'), (0, []))
        for user in (self.referent,
                     self.compte('collegue', 'Commercial responsable')):
            self.assertNotIn(essai, self.references(
                self.api_de(user), avec_exemple=1)[1])

    def test_apercu_sans_lien_ni_effet(self):
        from apps.ventes.models import ShareLink
        rep = self.api.post(f'{self.url}whatsapp-preview/', {}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        corps = rep.json()
        self.assertIn(self.devis.reference, corps['message'])
        self.assertIsNone(corps['wa_url'])
        self.assertIsNone(corps['url'])
        self.assertNotIn('http', corps['message'])
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, 'brouillon')
        self.assertFalse(ShareLink.objects.filter(devis=self.devis).exists())

    def test_envoi_a_blanc_coche_le_geste_et_rien_ne_part(self):
        from core.events import devis_sent
        recu = mock.Mock()
        devis_sent.connect(recu, weak=False)
        self.addCleanup(devis_sent.disconnect, recu)
        self.assertNotIn('envoyer_devis', self.gestes_faits())
        avant = self.trace()
        with mock.patch('apps.ventes.domain.envoi.mark_devis_sent') as reel, \
                mock.patch('django.core.mail.message.EmailMessage.send') as mail, \
                mock.patch('requests.sessions.Session.request') as reseau:
            for _ in range(2):
                rep = self.api.post(
                    f'{self.url}envoyer-exemple/', {}, format='json')
                self.assertEqual(rep.status_code, 200, rep.content)
            for espion in (reel, mail, reseau):
                espion.assert_not_called()
        recu.assert_not_called()
        self.assertEqual(self.trace(), avant)
        self.devis.refresh_from_db()
        self.assertEqual(rep.json()['devis_statut'], 'envoye')
        self.assertEqual(self.devis.statut, 'envoye')
        self.assertIsNotNone(self.devis.date_envoi)
        self.assertEqual(self.devis.activites.filter(
            body__contains='aucun message').count(), 1)
        self.assertIn('envoyer_devis', self.gestes_faits())

    def test_l_evenement_d_essai_n_a_que_la_prise_en_main(self):
        """Aucun abonné réel (relances, CRM, publicité) n'écoute l'essai."""
        from core.events import devis_exemple_envoye
        self.assertEqual(
            [cle[0] for cle, *_ in devis_exemple_envoye.receivers],
            ['prise_en_main:devis_exemple_envoye'])

    def test_un_vrai_devis_ne_s_envoie_pas_a_blanc(self):
        rep = self.api.post(
            f'{DEVIS}{self.vrai.pk}/envoyer-exemple/', {}, format='json')
        self.assertEqual(rep.status_code, 409, rep.content)
        self.vrai.refresh_from_db()
        self.assertEqual(self.vrai.statut, 'brouillon')

    def test_ni_le_referent_ni_un_collegue(self):
        for user in (self.referent,
                     self.compte('collegue', 'Commercial responsable')):
            rep = self.api_de(user).post(
                f'{self.url}envoyer-exemple/', {}, format='json')
            self.assertEqual(rep.status_code, 404, rep.content)

    def test_chaque_envoi_reel_reste_refuse(self):
        """K22 — par canal, sur le brouillon puis sur « Envoyé »."""
        from core.events import devis_sent
        recu = mock.Mock()
        devis_sent.connect(recu, weak=False)
        self.addCleanup(devis_sent.disconnect, recu)
        corps = {'envoyer-email': {'email': 'a@example.com'}}
        avant = self.trace()
        for _ in range(2):
            for canal in ('whatsapp', 'share-link', 'envoyer-email',
                          'pdf-partage', 'contacter-superieur'):
                rep = self.api.post(f'{self.url}{canal}/',
                                    corps.get(canal, {}), format='json')
                self.assertEqual(rep.status_code, 409, (canal, rep.content))
            self.api.patch(self.url, {'statut': 'envoye'}, format='json')
            self.assertEqual(self.trace(), avant)
            self.api.post(f'{self.url}envoyer-exemple/', {}, format='json')
        recu.assert_not_called()


#: Un service d'envoi par canal (K22).
CANAUX = {
    'courriel': 'django.core.mail.message.EmailMessage.send',
    'whatsapp': 'apps.notifications.services.send_whatsapp_campaign_message',
    'sms': 'core.sms.send_sms',
    'notification': 'apps.notifications.services.notify',
    'notifications groupées': 'apps.notifications.services.notify_many',
    'webhook': 'apps.publicapi.delivery.dispatch_event',
    'agenda externe': 'core.calendar_sync.push_events',
    'rappel de rendez-vous':
        'apps.crm.visites_rdv.dispatch_appointment_reminder',
    'publicité': 'apps.adsengine.capi_crm.build_stage_event',
    'envoi réel du devis': 'apps.ventes.domain.envoi.mark_devis_sent',
    'réseau': 'requests.sessions.Session.request',
    'réseau (urllib)': 'urllib.request.urlopen',
}


class VisiteABlancTests(SocleDevisExemple):
    """A3-08 — la visite de SA fiche d'exemple s'ouvre, se remplit et se
    termine ; rien ne part et rien ne s'inscrit ailleurs."""

    def setUp(self):
        super().setUp()
        for user in (self.employe, self.referent):
            user.role.permissions = [
                *user.role.permissions, 'visites_voir', 'visites_creer',
                'visites_modifier']
            user.role.save()
        self.visite = self.visite_d_essai()
        self.url = f'{VISITES}{self.visite.pk}/'

    def visite_d_essai(self):
        from apps.visites.models import VisiteTerrain
        demain = timezone.localdate() + timedelta(days=1)
        rep = self.api.patch(f'{LEADS}{self.lead.pk}/', {
            'visite_prevue_le': demain.isoformat()}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        return VisiteTerrain._base_manager.get(lead_id=self.lead.pk)

    def trace(self):
        from apps.crm.models import Appointment
        from apps.records.models import Attachment
        return {
            **super().trace(),
            'agenda': Appointment._base_manager.count(),
            'pieces': Attachment.objects.count()}

    def test_ouverte_pour_son_employe_et_son_referent(self):
        for api in (self.api, self.api_de(self.referent)):
            rep = api.get(self.url)
            self.assertEqual(rep.status_code, 200, rep.content)
            self.assertIs(rep.json()['exemple'], True)
            self.assertEqual(rep.json()['lead'], self.lead.pk)
        collegue = self.api_de(self.compte('collegue', 'Commercial responsable'))
        self.assertEqual(collegue.get(self.url).status_code, 404)
        for api in (collegue, self.api_de(self.referent)):
            rep = api.post(f'{self.url}terminer/', {}, format='json')
            self.assertEqual(rep.status_code, 404, rep.content)
        self.assertEqual(self.api.get(VISITES).json()['count'], 0)
        for inconnu in (self.visite.pk + 1, 'abc'):
            self.assertEqual(
                self.api.get(f'{VISITES}{inconnu}/').status_code, 404)

    def test_faite_a_blanc_coche_le_geste_et_rien_ne_part(self):
        from core.events import visite_terminee
        recu = mock.Mock()
        visite_terminee.connect(recu, weak=False)
        self.addCleanup(visite_terminee.disconnect, recu)
        self.assertNotIn('terminer_visite', self.gestes_faits())
        avant = self.trace()
        with mock.patch('django.core.mail.message.EmailMessage.send') as mail, \
                mock.patch('requests.sessions.Session.request') as reseau, \
                mock.patch('apps.notifications.services.notify') as cloche:
            for geste, corps in (
                    ('demarrer-route', {}), ('arriver', {}),
                    ('terminer', {}), ('terminer', {'constat': True})):
                rep = self.api.post(f'{self.url}{geste}/', corps, format='json')
                self.assertEqual(rep.status_code, 200, (geste, rep.content))
                if geste == 'arriver':
                    rep = self.api.patch(self.url, {
                        'retour_terrain': 'Toit plat, accès facile.'},
                        format='json')
                    self.assertEqual(rep.status_code, 200, rep.content)
            for espion in (mail, reseau, cloche):
                espion.assert_not_called()
        recu.assert_not_called()
        self.assertEqual(rep.json()['statut'], 'terminee')
        self.assertEqual(self.trace(), avant)
        self.visite.refresh_from_db()
        self.assertEqual(self.visite.statut, 'terminee')
        self.assertIsNotNone(self.visite.date_realisee)
        self.assertEqual(
            self.visite.retour_terrain, 'Toit plat, accès facile.')
        self.assertIn('terminer_visite', self.gestes_faits())
        # Z34 — la fiche d'exemple dit ce qui vient d'être fait.
        self.assertIs(Lead.all_objects.get(pk=self.lead.pk).visite_effectuee, True)
        fiche = self.api.get(f'{LEADS}{self.lead.pk}/').json()
        self.assertIs(fiche['visite_effectuee'], True)

    def test_l_evenement_d_essai_n_a_que_la_prise_en_main(self):
        """Aucun abonné réel (historique, relances, bureau) ne l'écoute."""
        from core.events import visite_exemple_terminee
        self.assertEqual(
            [cle[0] for cle, *_ in visite_exemple_terminee.receivers],
            ['prise_en_main:visite_exemple_terminee'])

    def test_ce_qui_sortirait_de_l_essai_reste_refuse(self):
        """K22 — ni créneau d'agenda, ni autre personne, ni pièce, ni message."""
        collegue = self.compte('collegue', 'Commercial responsable')
        avant = self.trace()
        for corps in ({'heure_debut': '09:00'}, {'commercial': collegue.pk},
                      {'date_prevue': '2030-01-01', 'notes': 'x'}):
            rep = self.api.patch(self.url, corps, format='json')
            self.assertEqual(rep.status_code, 409, (corps, rep.content))
        for geste in ('annuler', 'signature',
                      'messages-client/confirmation/journaliser'):
            rep = self.api.post(f'{self.url}{geste}/', {}, format='json')
            self.assertEqual(rep.status_code, 409, (geste, rep.content))
        rep = self.api.post(f'{self.url}photos/', {}, format='multipart')
        self.assertEqual(rep.status_code, 409, rep.content)
        self.assertEqual(self.api.delete(self.url).status_code, 409)
        self.assertEqual(self.trace(), avant)

    def test_aucun_canal_d_envoi_n_est_appele(self):
        """K22 — le devis envoyé et la visite faite, à blanc : chaque service
        d'envoi est espionné, aucun n'est appelé."""
        devis = self.devis_d_essai()
        espions = {}
        for canal, cible in CANAUX.items():
            pose = mock.patch(cible)
            espions[canal] = pose.start()
            self.addCleanup(pose.stop)
        with self.captureOnCommitCallbacks(execute=True):
            for url in (f'{DEVIS}{devis.pk}/envoyer-exemple/',
                        f'{self.url}demarrer-route/', f'{self.url}arriver/',
                        f'{self.url}terminer/'):
                rep = self.api.post(url, {}, format='json')
                self.assertEqual(rep.status_code, 200, (url, rep.content))
        for canal, espion in espions.items():
            with self.subTest(canal=canal):
                espion.assert_not_called()

    def test_retirer_emporte_devis_et_visite_et_rien_d_autre(self):
        """K23 — envoyé et faite, le devis et la visite d'essai partent avec
        la fiche ; les vrais, et ceux d'un collègue, restent."""
        from apps.ventes.models import Devis
        from apps.visites.models import VisiteTerrain
        devis = self.devis_d_essai()
        for url in (f'{DEVIS}{devis.pk}/envoyer-exemple/',
                    f'{self.url}terminer/'):
            rep = self.api.post(url, {}, format='json')
            self.assertEqual(rep.status_code, 200, rep.content)
        collegue = self.compte('collegue', 'Commercial responsable',
                               phone_number=NUMERO)
        self.accorder(collegue)
        sienne, _ = services.creer_exemple(collegue)
        rep = self.api_de(collegue).post(
            f'{DEVIS}auto/', {'lead': sienne.pk}, format='json')
        self.assertEqual(rep.status_code, 201, rep.content)
        vrai = Lead.objects.create(
            company=self.company, nom=self.lead.nom, owner=self.employe)
        restent = [
            Devis.all_objects.get(pk=rep.json()['id']),
            Devis.objects.create(
                company=self.company, created_by=self.employe, lead=vrai,
                reference='DEV-1', client=Client.objects.create(
                    company=self.company, nom=self.lead.nom)),
            *(VisiteTerrain._base_manager.create(
                company=self.company, lead=lead, commercial=self.employe)
              for lead in (sienne, vrai))]
        self.assertEqual(self.api.delete(URL).status_code, 204)
        for parti in (self.lead, devis, self.visite):
            self.assertFalse(type(parti)._base_manager.filter(
                pk=parti.pk).exists(), parti)
        self.assertEqual(
            Devis._base_manager.count() + VisiteTerrain._base_manager.count(),
            len(restent))
        for objet in restent:
            self.assertTrue(type(objet)._base_manager.filter(
                pk=objet.pk).exists(), objet)
        self.assertLessEqual(
            {'envoyer_devis', 'terminer_visite'}, self.gestes_faits())

    def test_une_vraie_visite_garde_ses_regles(self):
        from apps.visites.models import VisiteTerrain
        vrai = Lead.objects.create(
            company=self.company, nom='Vrai', owner=self.employe)
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=vrai, commercial=self.employe)
        url = f'{VISITES}{visite.pk}/'
        self.assertIs(self.api.get(url).json()['exemple'], False)
        rep = self.api.post(f'{url}terminer/', {}, format='json')
        self.assertEqual(rep.status_code, 409, rep.content)
        self.assertTrue(rep.json()['manquants'])


class PlanifierABlancTests(SocleDevisExemple):
    """« Planifier la visite technique » de SA fiche d'exemple : le bouton
    marche, rien ne part."""

    def setUp(self):
        super().setUp()
        self.employe.role.permissions = [
            *self.employe.role.permissions, 'visites_creer']
        self.employe.role.save()

    def planifier(self, **corps):
        demain = timezone.localdate() + timedelta(days=1)
        return self.api.post(
            f'{LEADS}{self.lead.pk}/visites/planifier/',
            {'date_prevue': demain.isoformat(), **corps}, format='json')

    def test_le_bouton_planifie_coche_le_geste_et_rien_ne_part(self):
        from apps.visites.models import VisiteTerrain
        self.assertNotIn('planifier_visite', self.gestes_faits())
        with mock.patch('django.core.mail.message.EmailMessage.send') as mail, \
                mock.patch('requests.sessions.Session.request') as reseau, \
                mock.patch('apps.notifications.services.notify') as cloche, \
                self.captureOnCommitCallbacks(execute=True):
            for _fois in (1, 2):
                rep = self.planifier()
                self.assertEqual(rep.status_code, 201, rep.content)
        for espion in (mail, reseau, cloche):
            espion.assert_not_called()
        visite = VisiteTerrain._base_manager.get(lead_id=self.lead.pk)
        self.assertEqual(rep.json()['visite']['id'], visite.pk)
        self.assertEqual(visite.commercial, self.employe)
        self.assertIn('planifier_visite', self.gestes_faits())

    def test_le_bouton_et_la_date_planifient_a_blanc(self):
        """A4-09 — ni agenda, ni ``visite_planifiee``, ni suivi recalculé."""
        from apps.crm.models import Appointment
        from apps.visites.models import VisiteTerrain
        from core.events import visite_planifiee
        recus = []

        def ecouter(sender, **kwargs):
            recus.append(kwargs)

        visite_planifiee.connect(ecouter, dispatch_uid='essai-a4-09')
        self.addCleanup(
            visite_planifiee.disconnect, dispatch_uid='essai-a4-09')

        def suivi():
            return list(RelanceEtape.objects.filter(
                lead_id=self.lead.pk).order_by('pk').values_list(
                    'pk', 'statut', 'due_date', 'libelle'))
        avant = suivi()
        jours = [timezone.localdate() + timedelta(days=n) for n in (1, 2)]
        with self.captureOnCommitCallbacks(execute=True):
            rep = self.planifier()
            self.assertEqual(rep.status_code, 201, rep.content)
            rep = self.api.patch(
                f'{LEADS}{self.lead.pk}/',
                {'visite_prevue_le': jours[1].isoformat()}, format='json')
            self.assertEqual(rep.status_code, 200, rep.content)
            self.assertEqual(
                rep.json()['visite_prevue_le'], jours[1].isoformat())
        self.assertEqual(recus, [])
        self.assertEqual(suivi(), avant)
        self.assertFalse(
            Appointment._base_manager.filter(lead_id=self.lead.pk).exists())
        visite = VisiteTerrain._base_manager.get(lead_id=self.lead.pk)
        self.assertEqual(visite.date_prevue, jours[1])
        self.assertEqual(Lead.all_objects.get(
            pk=self.lead.pk).visite_prevue_le, jours[1])
        self.assertIn('planifier_visite', self.gestes_faits())

    def test_la_touche_repondue_se_clot_sans_touche_de_visite(self):
        """La réponse donnée sur la touche reste enregistrée ; la visite à
        blanc ne pose ni confirmation ni débrief."""
        rep = self.planifier(etape=self.etape.pk)
        self.assertEqual(rep.status_code, 201, rep.content)
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.statut, RelanceEtape.Statut.FAIT)
        self.assertFalse(RelanceEtape.objects.filter(
            lead_id=self.lead.pk, statut=RelanceEtape.Statut.A_FAIRE,
            libelle__icontains='visite').exists())

    def test_l_evenement_de_date_d_essai_n_a_que_la_prise_en_main(self):
        from core.events import visite_exemple_planifiee
        self.assertEqual(
            [cle[0] for cle, *_ in visite_exemple_planifiee.receivers],
            ['prise_en_main:visite_exemple_planifiee'])

    def test_ni_creneau_ni_autre_personne_ni_referent(self):
        from apps.visites.models import VisiteTerrain
        collegue = self.compte('collegue', 'Commercial responsable')
        for corps in ({'heure_debut': '09:00'}, {'commercial': collegue.pk},
                      {'duree_minutes': 60}):
            rep = self.planifier(**corps)
            self.assertEqual(rep.status_code, 409, (corps, rep.content))
        self.api = self.api_de(self.referent)
        self.assertNotEqual(self.planifier().status_code, 201)
        self.assertFalse(VisiteTerrain._base_manager.filter(
            lead_id=self.lead.pk).exists())
