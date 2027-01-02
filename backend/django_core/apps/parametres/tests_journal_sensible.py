"""Chaque réglage sensible, l'un après l'autre : qui l'a changé, quand, avant et
après — lu par un Directeur au journal, que le changement vienne de l'écran ou
d'un fichier de configuration. Puis : ce que le fichier emporte et rend."""
import datetime
import json
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import models
from django.test import TestCase
from rest_framework.test import APIClient

from apps.parametres.envois_clients import TITRES_COUPABLES
from apps.parametres.models import CompanyProfile, MessageTemplate
from apps.parametres.models_email import EmailTemplate
from apps.parametres.models_taxes import TauxTVA
from apps.parametres.views_config import (
    PROFIL_NON_EXPORTE, PROFILE_CONFIG_FIELDS,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication.models import Company
from testkit.time import frozen

User = get_user_model()
BASE = '/api/django/'
PROFIL = 'parametres/update/'
RIB = '011780000011223344556677'
TEXTE = 'Bonjour {nom}, voici {lien}'

#: nom du test → (réglage du profil, ancienne valeur, nouvelle valeur).
PROFIL_SENSIBLE = {
    'rib': ('rib', '', RIB), 'banque': ('banque', 'Banque A', 'Banque B'),
    'instructions_de_paiement': (
        'instructions_paiement', 'Par virement', 'Par chèque'),
    'raison_sociale': ('nom', 'Atlas', 'Atlas Solaire'),
    'adresse': ('adresse', 'Rue 1', 'Rue 2'),
    'ice': ('ice', '', '001234567000089'), 'rc': ('rc', '10', '11'),
    'identifiant_fiscal': ('identifiant_fiscal', '20', '21'),
    'patente': ('patente', '30', '31'), 'cnss': ('cnss', '40', '41'),
    'conditions_generales': ('conditions_generales', 'Avant', 'Après'),
    'remise_maximale': ('remise_max_pct', '5', '8'),
    'commission': ('commission_valeur', '1', '2'),
    'tva': ('tva_standard', '20', '19'),
    'validite_des_devis': ('quote_validity_days', 30, 45),
    'rappel_avant_echeance': ('rappel_pre_echeance_jours', 3, 0),
    'session': ('session_idle_minutes', 30, 60),
    'duree_du_journal': ('audit_retention_days', 400, 730),
}


GESTE = datetime.datetime(2027, 1, 2, 9, 30, tzinfo=datetime.timezone.utc)


class _Journal(TestCase):
    def setUp(self):
        gel = frozen(GESTE)
        gel.start()
        self.addCleanup(gel.stop)
        self.co = Company.objects.create(nom='Sensible', slug='sensible')
        self.role = Role.objects.create(
            company=self.co, nom='Directeur', est_systeme=True,
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.auteur = self._personne('auteur', first_name='Amal')
        self.lecteur = self._personne('lecteur')
        self.api = APIClient()
        self.api.force_authenticate(self.auteur)
        patch = mock.patch('apps.notifications.services.notify_security_change')
        self.alerte = patch.start()
        self.addCleanup(patch.stop)

    def _personne(self, nom, **champs):
        return User.objects.create_user(
            username=nom, password='x', company=self.co, role=self.role,
            role_legacy='admin', **champs)

    def _journal(self, n=1):
        """Les ``n`` dernières lignes, lues par l'AUTRE Directeur."""
        api = APIClient()
        api.force_authenticate(self.lecteur)
        r = api.get(f'{BASE}parametres/audit/', {'limit': n})
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['results']

    def _lu(self, reponse, reglage, avant, apres, alerte=False, lignes=1):
        """Le geste a réussi, et le journal dit qui, quand, quoi, avant, après."""
        self.assertIn(reponse.status_code, (200, 201, 204), getattr(reponse, 'data', ''))
        for ligne in self._journal(lignes):
            if reglage in ligne['reglage']:
                break
        else:
            self.fail(f'{reglage!r} absent de {self._journal(lignes)}')
        self.assertEqual(ligne['qui'], 'Amal')
        quand = datetime.datetime.fromisoformat(str(ligne['timestamp']))
        self.assertEqual(quand, GESTE)
        self.assertIn(str(avant), ligne['avant'])
        self.assertIn(str(apres), ligne['apres'])
        self.assertNotEqual(ligne['avant'], ligne['apres'])
        self.assertEqual(self.alerte.called, alerte)

    def _jouer(self, methode, url, corps=None):
        with self.captureOnCommitCallbacks(execute=True):
            return getattr(self.api, methode)(BASE + url, corps, format='json')

    def _importer(self, **fichier):
        return self._jouer(
            'post', 'parametres/config-import/?mode=overwrite', fichier)

    def _poser(self, **champs):
        profil = CompanyProfile.get(company=self.co)
        CompanyProfile.objects.filter(pk=profil.pk).update(**champs)


class JournalParReglageTests(_Journal):
    """Un test par réglage, changé à son écran."""

    def _profil(self, champ, avant, apres):
        from .views_profile import _PROFILE_AUDIT_FIELDS
        self._poser(**{champ: avant})
        vide = avant in ('', None)
        self._lu(self._jouer('patch', PROFIL, {champ: apres}),
                 _PROFILE_AUDIT_FIELDS[champ], 'vide' if vide else avant, apres,
                 alerte=champ in ('rib', 'banque'))

    def _envoi(self, cle):
        for actif, avant, apres in ((False, 'En marche', 'Coupé'),
                                    (True, 'Coupé', 'En marche')):
            self._lu(self._jouer('patch', 'parametres/envois-clients/',
                                 {'cle': cle, 'actif': actif}),
                     TITRES_COUPABLES[cle], avant, apres)

    def test_role_d_une_personne(self):
        autre = Role.objects.create(company=self.co, nom='Poseur', permissions=[])
        karim = User.objects.create_user(
            username='karim', password='x', company=self.co, role=autre)
        self._lu(self._jouer('patch', f'users/{karim.pk}/', {'role': self.role.pk}),
                 'karim', 'Poseur', 'Directeur', alerte=True)

    def test_droits_d_un_role(self):
        role = Role.objects.create(company=self.co, nom='Poseur', permissions=[])
        self._lu(self._jouer('patch', f'roles/{role.pk}/', {'permissions': ['crm_voir']}),
                 'Poseur', '', 'CRM : voir', alerte=True)

    def test_message_whatsapp(self):
        MessageTemplate.objects.create(company=self.co, cle='facture', corps_fr='Ancien')
        self._lu(self._jouer('put', 'parametres/messages/',
                             {'cle': 'facture', 'corps_fr': TEXTE}),
                 'Message « Facture', 'Ancien', TEXTE)

    def test_modele_d_email(self):
        modele = EmailTemplate.objects.create(
            company=self.co, cle='envoi_devis', sujet='Ancien', corps='Bonjour')
        self._lu(self._jouer('patch', f'parametres/email-templates/{modele.pk}/',
                             {'sujet': 'Nouveau'}),
                 f'« {modele.get_cle_display()} »', 'Ancien', 'Nouveau')

    def test_texte_des_documents(self):
        self._lu(self._jouer('patch', 'parametres/document-templates/update/',
                             {'bpa_mention': 'Lu et accepté'}),
                 '', '', 'Lu et accepté')

    def test_taux_de_tva_nomme(self):
        taux = TauxTVA.objects.create(
            company=self.co, code='T', libelle='Taux essai', taux='7.00')
        self._lu(self._jouer('patch', f'parametres/taux-tva/{taux.pk}/', {'taux': '9.00'}),
                 'Taux de TVA « Taux essai » : modification', '7', '9')

    def test_niveau_de_relance(self):
        from apps.facturation.models import FollowupLevel
        niveau = FollowupLevel.objects.create(
            company=self.co, ordre=1, nom='Rappel', delai_jours=7)
        for champ, avant, apres in (('message', '', 'Merci de régler'),
                                    ('frais_fixes', '0', '50.00'),
                                    ('canal', '', 'whatsapp')):
            with self.subTest(champ=champ):
                r = self._jouer('patch', f'facturation/niveaux-relance/{niveau.pk}/',
                                {champ: apres})
                self.assertEqual(r.status_code, 200, r.data)
                ligne, = self._journal()
                self.assertIn('Rappel', ligne['reglage'])
                self.assertEqual(ligne['qui'], 'Amal')
                self.assertNotEqual(ligne['avant'], ligne['apres'])

    def test_regle_d_automatisation(self):
        from apps.automation.models import AutomationRule
        regle = AutomationRule.objects.create(
            company=self.co, nom='Relance', enabled=False,
            trigger_type='devis_accepted', trigger_config={},
            action_type='send_email', action_config={})
        url = f'automation/rules/{regle.pk}/'
        self._lu(self._jouer('patch', url, {'enabled': True}), 'Règle modifiée',
                 'Relance (désactivée)', 'Relance (activée)')
        # Réécrire ce que la règle envoie, et à qui, se lit aussi.
        for texte, avant in (('Bonjour', ''), ('Bonsoir', 'Bonjour')):
            self._lu(self._jouer('patch', url, {'action_config': {
                'subject': 'Suivi', 'body': texte}}),
                "Règle « Relance » : réglage de l'action", avant, f'Texte : {texte}')
        self._lu(self._jouer('patch', url, {'requires_approval': True}),
                 'Règle « Relance » : accord demandé', 'non', 'oui')

    def test_regle_de_notification(self):
        from apps.notifications.models import NotificationRoutingRule
        regle = NotificationRoutingRule.objects.create(
            company=self.co, event_type='lead_assigned', target_role='admin')
        self._lu(self._jouer('patch', f'notifications/routing-rules/{regle.pk}/',
                             {'enabled': False}),
                 'Règle de routage', 'oui', 'non')

    def test_jour_ferie(self):
        r = self._jouer('post', 'notifications/holidays/',
                        {'nom': 'Fête locale', 'date': '2027-05-02'})
        self._lu(r, 'Jour férié « Fête locale » : ajout', 'vide', '2027-05-02')
        url = f"notifications/holidays/{r.data['id']}/"
        self._lu(self._jouer('patch', url, {'date': '2027-05-03'}),
                 'Jour férié « Fête locale »', '2027-05-02', '2027-05-03')
        self._lu(self._jouer('delete', url), 'suppression', 'Fête locale', 'vide')

    def test_gabarit_whatsapp(self):
        url = 'notifications/whatsapp-templates/'
        r = self._jouer('post', url, {'name': 'devis_v1', 'body_fr': 'Bonjour'})
        self._lu(r, 'Gabarit WhatsApp « devis_v1 » : ajout', 'vide', 'Bonjour')
        url += f"{r.data['id']}/"
        self._lu(self._jouer('patch', url, {'body_fr': 'Bonsoir'}),
                 '« devis_v1 »', 'Bonjour', 'Bonsoir')
        self._lu(self._jouer('post', f'{url}submit/'), '« devis_v1 »',
                 'Brouillon', 'Soumis')
        self._lu(self._jouer('post', f'{url}decision/',
                             {'statut_approbation': 'approuve'}),
                 '« devis_v1 »', 'Soumis', 'Approuvé')


def _test_profil(cas):
    return lambda self: self._profil(*cas)


def _test_envoi(cle):
    return lambda self: self._envoi(cle)


for _nom, _cas in PROFIL_SENSIBLE.items():
    setattr(JournalParReglageTests, f'test_{_nom}', _test_profil(_cas))
for _cle in TITRES_COUPABLES:
    setattr(JournalParReglageTests, f'test_envoi_{_cle}', _test_envoi(_cle))


class JournalDUnImportTests(_Journal):
    """Les mêmes réglages, changés par un fichier de configuration."""

    def test_droits_d_un_role(self):
        Role.objects.create(company=self.co, nom='Poseur', permissions=[])
        self._lu(self._importer(roles=[{'nom': 'Poseur', 'permissions': ['crm_voir']}]),
                 'Poseur', '', 'crm_voir', alerte=True)

    def test_message_whatsapp(self):
        MessageTemplate.objects.create(company=self.co, cle='facture', corps_fr='Ancien')
        self._lu(self._importer(message_templates=[{'cle': 'facture', 'corps_fr': TEXTE}]),
                 'texte français', 'Ancien', TEXTE)

    def test_modele_d_email(self):
        EmailTemplate.objects.create(
            company=self.co, cle='envoi_devis', sujet='Ancien', corps='Bonjour')
        self._lu(self._importer(email_templates=[{'cle': 'envoi_devis', 'sujet': 'Nouveau'}]),
                 'objet', 'Ancien', 'Nouveau')

    def test_regle_d_automatisation(self):
        self._lu(self._importer(automation_rules=[{
            'nom': 'Relance', 'trigger_type': 'devis_accepted',
            'action_type': 'send_email',
            'action_config': {'body': 'Bonjour'}}]), 'Relance', '', 'send_email')

    def test_texte_des_documents(self):
        self._lu(self._importer(document_templates={'bpa_mention': 'Lu et accepté'}),
                 'Modèle de document', '', 'Lu et accepté')

    def test_remise_maximale(self):
        self._poser(remise_max_pct='5.00')
        self._lu(self._importer(profile={'remise_max_pct': '8.00'}),
                 'emise', '5', '8')

    def test_messages_au_client_coupes_et_remis(self):
        self._poser(envois_client_coupes=['livraison'])
        r = self._importer(profile={'envois_client_coupes': ['releve_mensuel']})
        self._lu(r, TITRES_COUPABLES['livraison'], 'Coupé', 'En marche', lignes=2)
        self._lu(r, TITRES_COUPABLES['releve_mensuel'], 'En marche', 'Coupé', lignes=2)
        self.assertEqual(
            CompanyProfile.get(company=self.co).envois_client_coupes, ['releve_mensuel'])
        # Un fichier d'avant ce réglage n'y touche pas ; une clé inconnue est dite.
        self.assertEqual(self._importer(profile={'devise_defaut': 'MAD'}).status_code, 200)
        refus = self._importer(profile={'envois_client_coupes': ['code_signature_devis']})
        self.assertEqual(refus.status_code, 400, refus.data)
        self.assertEqual(
            CompanyProfile.get(company=self.co).envois_client_coupes, ['releve_mensuel'])

    def test_un_rib_dans_le_fichier_est_ignore_et_dit(self):
        fichier = {'profile': {'rib': RIB, 'devise_defaut': 'MAD'}}
        apercu = self._jouer(
            'post', 'parametres/config-import/?mode=overwrite&dry_run=1', fichier)
        self.assertIn('compte en banque', str(
            [d for d in apercu.data['details'] if d['action'] == 'ignore']))
        self.assertEqual(self._importer(**fichier).status_code, 200)
        self.assertFalse(CompanyProfile.get(company=self.co).rib)
        self.assertFalse(self.alerte.called)


class ExportDuProfilTests(_Journal):
    def test_chaque_champ_est_exporte_ou_dit_pourquoi_non(self):
        champs = {f.name for f in CompanyProfile._meta.concrete_fields} - {
            'id', 'company', 'updated_at'}
        exportes, exclus = set(PROFILE_CONFIG_FIELDS), set(PROFIL_NON_EXPORTE)
        self.assertEqual(champs - exportes - exclus, set(), 'champs oubliés')
        self.assertEqual(exportes & exclus, set())
        self.assertEqual((exportes | exclus) - champs, set(), 'champs disparus')

    def _autre_valeur(self, champ):
        """Une valeur valide, différente du défaut."""
        directes = {
            'payment_terms': {'residentiel': [
                {'jalon': 'acompte', 'libelle': 'Acompte', 'pct': 40},
                {'jalon': 'solde', 'libelle': 'Solde', 'pct': 60}]},
            'doc_prefixes': {'devis': 'ATL'},
            'reperes_energie_agricole': None, 'doc_numbering': None,
            'forfaits_ci': None, 'bande_prix_kwc_ci': None,
            'step_up_actions': None, 'couleur_principale': '#123456',
            'devise_defaut': 'EUR', 'facteur_co2_reseau_g_kwh': Decimal('600'), 'audit_retention_days': 730,
        }
        f = CompanyProfile._meta.get_field(champ)
        defaut = f.get_default()
        if champ in directes:
            return defaut if directes[champ] is None else directes[champ]
        if f.choices:
            return next(c for c, _ in f.flatchoices if c != defaut)
        if isinstance(f, models.BooleanField):
            return not defaut
        if isinstance(f, models.TimeField):
            return datetime.time(10, 15)
        if isinstance(f, models.DateField):
            return datetime.date(2026, 2, 8)
        if isinstance(f, models.DecimalField):
            return Decimal(str(defaut or 0)) + 1
        if isinstance(f, models.IntegerField):
            return (defaut or 0) + 1
        return 'Essai'

    def test_un_aller_retour_rend_chaque_reglage(self):
        valeurs = {c: self._autre_valeur(c) for c in PROFILE_CONFIG_FIELDS}
        self._poser(**valeurs, envois_client_coupes=['livraison'])
        fichier = json.loads(json.dumps(
            self.api.get(f'{BASE}parametres/config-export/').json()))
        CompanyProfile.objects.filter(company=self.co).delete()
        r = self._importer(**fichier)
        self.assertEqual(r.status_code, 200, r.data)
        rendu = CompanyProfile.get(company=self.co)
        self.assertEqual(rendu.envois_client_coupes, ['livraison'])
        for champ, valeur in valeurs.items():
            with self.subTest(champ=champ):
                self.assertEqual(getattr(rendu, champ), valeur)
