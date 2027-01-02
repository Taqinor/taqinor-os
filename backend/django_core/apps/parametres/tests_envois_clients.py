"""« Ce que vos clients reçoivent » : une ligne par envoi automatique, avec son
état RÉEL pour la société qui regarde (route jouée pour de bon)."""
import json
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.automation.models import ActionType, AutomationRule, TriggerType
from apps.crm.models import Client
from apps.facturation.models import FollowupLevel
from apps.parametres.models import CompanyProfile
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from apps.sav.models import SavSlaSettings
from authentication.models import Company

User = get_user_model()
URL = '/api/django/parametres/envois-clients/'
CONTRAT = (Path(__file__).resolve().parent / 'contract_samples'
           / 'envois_clients.json')
BRANCHE = mock.patch('apps.parametres.envois_clients.email_branche',
                     return_value=True)
DEBRANCHE = mock.patch('apps.parametres.envois_clients.email_branche',
                       return_value=False)


class EnvoisClientsBase(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='Envois', slug='envois')
        self.autre = Company.objects.create(nom='Voisine', slug='voisine')
        role = Role.objects.create(
            company=self.societe, nom='Directeur',
            permissions=DIRECTEUR_PERMISSIONS)
        self.directeur = User.objects.create_user(
            'envois_dir', password='x', role=role, company=self.societe)
        self.api = self.client_pour(self.directeur)

    def client_pour(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def lignes(self):
        rep = self.api.get(URL)
        self.assertEqual(rep.status_code, 200, rep.content)
        return {ligne['cle']: ligne for ligne in rep.json()['envois']}


class EtatsReelsTests(EnvoisClientsBase):
    def test_sans_cle_email_rien_n_est_annonce_en_marche(self):
        with DEBRANCHE:
            lignes = self.lignes()
        en_marche = [c for c, li in lignes.items() if li['etat'] == 'en_marche']
        self.assertEqual(en_marche, [])
        self.assertEqual(lignes['rappel_rendez_vous']['etat'], 'impossible')
        self.assertIn("n'est pas branché", lignes['rappel_rendez_vous']['raison'])

    def test_rappel_avant_echeance_suit_le_reglage_en_jours(self):
        profil = CompanyProfile.get(company=self.societe)
        profil.rappel_pre_echeance_jours = 3
        profil.save()
        with BRANCHE:
            ligne = self.lignes()['facture_avant_echeance']
            self.assertEqual(ligne['etat'], 'en_marche')
            self.assertIn('3 jours avant', ligne['quand'])
            profil.rappel_pre_echeance_jours = 0
            profil.save()
            self.assertEqual(
                self.lignes()['facture_avant_echeance']['etat'], 'coupe')

    def test_relance_coupee_si_aucun_niveau_ne_passe_par_email(self):
        niveau = FollowupLevel.objects.create(
            company=self.societe, ordre=1, nom='Un', delai_jours=9,
            canal='whatsapp')
        FollowupLevel.objects.create(
            company=self.autre, ordre=1, nom='Un', delai_jours=4,
            canal='email')
        with BRANCHE:
            self.assertEqual(
                self.lignes()['facture_impayee']['etat'], 'coupe')
            niveau.canal = 'email'
            niveau.save()
            ligne = self.lignes()['facture_impayee']
        self.assertEqual(ligne['etat'], 'en_marche')
        self.assertIn('9 jours', ligne['quand'])

    def test_releve_du_mois_compte_les_clients_de_la_societe(self):
        Client.objects.create(
            company=self.autre, nom='Ailleurs', releve_mensuel_auto=True)
        with BRANCHE:
            self.assertEqual(self.lignes()['releve_mensuel']['etat'], 'coupe')
            Client.objects.create(
                company=self.societe, nom='Ici', releve_mensuel_auto=True)
            ligne = self.lignes()['releve_mensuel']
        self.assertEqual(ligne['etat'], 'en_marche')
        self.assertIn('1 client ', ligne['destinataire'])

    def test_suivi_sav_lit_l_interrupteur_du_sav(self):
        with BRANCHE:
            self.assertEqual(self.lignes()['suivi_sav']['etat'], 'coupe')
            reglage = SavSlaSettings.get(self.societe)
            reglage.notifications_client_sav = True
            reglage.save()
            ligne = self.lignes()['suivi_sav']
        self.assertEqual(ligne['etat'], 'en_marche')
        self.assertEqual(ligne['reglage']['lien'], '/sav/parametres')

    def test_code_de_signature_suit_le_reglage_du_serveur(self):
        with BRANCHE:
            with mock.patch.dict('os.environ', {'ESIGN_OTP_ENABLED': '0'}):
                self.assertEqual(
                    self.lignes()['code_signature_devis']['etat'], 'coupe')
            with mock.patch.dict('os.environ', {'ESIGN_OTP_ENABLED': '1'}):
                self.assertEqual(
                    self.lignes()['code_signature_devis']['etat'], 'en_marche')

    def test_accuse_whatsapp_seulement_pour_la_societe_rattachee(self):
        cles = {'WHATSAPP_CLOUD_ACCESS_TOKEN': 'a',
                'WHATSAPP_CLOUD_PHONE_NUMBER_ID': 'b',
                'WHATSAPP_ACK_TEMPLATE': 'c'}
        self.assertEqual(self.lignes()['accuse_whatsapp']['etat'], 'impossible')
        with override_settings(
                WHATSAPP_CLOUD_COMPANY_ID=str(self.autre.pk), **cles):
            self.assertEqual(
                self.lignes()['accuse_whatsapp']['etat'], 'impossible')
        with override_settings(
                WHATSAPP_CLOUD_COMPANY_ID=str(self.societe.pk), **cles):
            self.assertEqual(
                self.lignes()['accuse_whatsapp']['etat'], 'en_marche')

    def test_un_envoi_sans_interrupteur_le_dit(self):
        for cle, ligne in self.lignes().items():
            if not ligne['interrupteur']:
                self.assertTrue(ligne['reglage']['texte'], cle)


class ReglesAutomatisationTests(EnvoisClientsBase):
    def regle(self, nom, company=None, **champs):
        valeurs = {'trigger_type': TriggerType.DEVIS_ACCEPTED,
                   'action_type': ActionType.SEND_EMAIL, 'enabled': True,
                   **champs}
        return AutomationRule.objects.create(
            company=company or self.societe, nom=nom, **valeurs)

    def titres(self):
        return [li['titre'] for cle, li in self.lignes().items()
                if cle.startswith('automatisation:')]

    def test_une_regle_active_qui_ecrit_au_client_parait(self):
        self.regle('Merci au client')
        self.regle('Éteinte', enabled=False)
        self.regle('Chez la voisine', company=self.autre)
        self.regle('Tâche équipe', action_type=ActionType.SEND_WHATSAPP)
        self.assertEqual(self.titres(), ['Merci au client'])

    def test_etapes_et_boucles_sont_lues(self):
        etapes = self.regle('Par étapes', action_type=ActionType.SEND_WHATSAPP)
        etapes.steps.create(ordre=1, action_type=ActionType.SEND_EMAIL)
        remplacee = self.regle('Action remplacée')
        remplacee.steps.create(ordre=1, action_type=ActionType.SEND_WHATSAPP)
        self.regle('En boucle', action_type=ActionType.FOR_EACH, action_config={
            'source': 'lignes',
            'sous_actions': [{'action_type': 'send_email'}]})
        self.assertEqual(
            sorted(self.titres()), ['En boucle', 'Par étapes'])


class AccesEtContratTests(EnvoisClientsBase):
    def test_un_compte_simple_ne_lit_pas_la_page(self):
        simple = User.objects.create_user(
            'envois_simple', password='x', company=self.societe)
        self.assertEqual(self.client_pour(simple).get(URL).status_code, 403)

    def test_l_exemple_partage_avec_l_ecran_est_a_jour(self):
        exemple = json.loads(CONTRAT.read_text(encoding='utf-8'))['exemple']
        with BRANCHE:
            reel = self.api.get(URL).json()
        self.assertEqual(set(exemple), set(reel))
        self.assertEqual([li['cle'] for li in exemple['envois']],
                         [li['cle'] for li in reel['envois']])
        for voulu, recu in zip(exemple['envois'], reel['envois']):
            self.assertEqual(voulu, recu)


class InterrupteursTests(EnvoisClientsBase):
    """TP-48 — couper ou remettre un envoi, par la vraie route."""

    def regler(self, cle, actif, api=None):
        return (api or self.api).patch(
            URL, {'cle': cle, 'actif': actif}, format='json')

    def coupes(self, societe):
        return CompanyProfile.get(company=societe).envois_client_coupes

    def test_couper_puis_remettre_un_seul_envoi(self):
        with BRANCHE:
            rep = self.regler('livraison', False)
            self.assertEqual(rep.status_code, 200, rep.content)
            self.assertEqual(self.regler('releve_mensuel', False).status_code, 200)
            lignes = self.lignes()
            self.assertEqual(
                (lignes['livraison']['etat'], lignes['livraison']['actif']),
                ('coupe', False))
            self.assertIn('votre réglage', lignes['livraison']['raison'])
            self.assertEqual(lignes['rappel_rendez_vous']['etat'], 'en_marche')
            self.regler('livraison', True)
            self.assertEqual(self.lignes()['livraison']['etat'], 'en_marche')
        self.assertEqual(self.coupes(self.societe), ['releve_mensuel'])
        self.assertEqual(self.coupes(self.autre), [])

    def test_ce_qui_ne_se_coupe_pas_est_refuse_en_francais(self):
        for cle in ('code_signature_devis', 'inconnu'):
            rep = self.regler(cle, False)
            self.assertEqual(rep.status_code, 400)
            self.assertIn('ne se coupe pas ici', str(rep.json()))
        self.assertEqual(self.coupes(self.societe), [])

    def test_sans_le_droit_de_modifier_la_page_se_lit_seulement(self):
        role = Role.objects.create(
            company=self.societe, nom='Lecteur',
            permissions=[p for p in DIRECTEUR_PERMISSIONS
                         if p != 'parametres_modifier'])
        lecteur = User.objects.create_user(
            'envois_lect', password='x', role=role, company=self.societe,
            role_legacy='responsable')
        api = self.client_pour(lecteur)
        self.assertEqual(self.regler('livraison', False, api).status_code, 403)
        self.assertEqual(self.coupes(self.societe), [])

    def test_le_changement_est_au_journal_une_seule_fois(self):
        from apps.parametres.models_audit import SettingsAuditLog
        from apps.parametres.selectors import derniere_modification_par_onglet
        self.regler('livraison', False)
        self.regler('livraison', False)
        trace = SettingsAuditLog.objects.get(
            company=self.societe, field='envois_client_coupes')
        self.assertEqual(
            (trace.old_value, trace.new_value), ('En marche', 'Coupé'))
        self.assertIn('Livraison en route', trace.field_label)
        self.assertIn('envois', derniere_modification_par_onglet(self.societe))

    def test_le_formulaire_general_ne_coupe_rien(self):
        rep = self.api.patch('/api/django/parametres/update/',
                             {'envois_client_coupes': ['livraison']},
                             format='json')
        self.assertEqual(rep.status_code, 200)
        self.assertEqual(self.coupes(self.societe), [])
