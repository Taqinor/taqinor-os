"""Preuves que les réglages de la société changent un comportement.

EFFETS désigne le test qui le prouve, MORTS les réglages sans effet.
"""
import base64
from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from apps.adminops.models import AdminOpsSettings, EvenementUsage, SandboxEnvironment
from apps.adminops.sandbox_service import creer_sandbox
from apps.adminops.tasks import purger_evenements_usage, purger_sandbox_expires
from apps.crm.models import Client
from apps.customfields.models import CustomFieldDef
from apps.customfields.serializers import validate_custom_data
from apps.notifications.models import MessageAccueil
from apps.parametres.models import CompanyProfile
from apps.stock.models import Produit
from apps.ventes.models import Devis, Facture, LigneDevis, LigneFacture
from apps.ventes.public_views import _emetteur_public
from apps.ventes.quote_engine.builder import build_quote_data
from apps.ventes.quote_engine.residential.theme import company_identity
from apps.ventes.utils.pdf import generate_facture_pdf
from authentication.models import Company, CustomUser
from authentication.password_policy import password_expired, register_failed_login
from core import data_explorer, scheduled_export, usage_limits
from core.integrations import get_provider_class
from core.maintenance_windows import MaintenanceWindow
from core.models import ReliabilitySettings, ScheduledExport
from core.sla import SlaCreditPolicy, generer_snapshot_societe

_ICI = 'apps.parametres.tests_effets_societe.'
_FACTURE = _ICI + 'IdentiteTests.test_identite_imprimee_sur_la_facture'
_EXPORT = _ICI + 'ExportPlanifieTests.test_contenu_et_destination'
_CHAMP = _ICI + 'ChampPersonnaliseTests.test_actif_obligatoire_module'
_MSG = _ICI + 'MessageAccueilTests.test_destinataire_date_et_corps'
_VITEST_BANNIERE = (
    'frontend/src/ui/MaintenanceBanner.test.jsx::'
    "affiche la description et l'impact saisis, sans impact si « aucun »")
_UX = 'apps.uxviews.tests.'
_NTOBS21 = 'core.tests.test_ntobs21_reliability_settings.'

_IMPRIMES = (
    'nom', 'adresse', 'email', 'telephone', 'siret', 'tva_intra', 'ice',
    'identifiant_fiscal', 'rc', 'patente', 'cnss', 'rib', 'banque',
    'capital_social', 'forme_juridique', 'instructions_paiement',
    'conditions_generales', 'couleur_principale', 'logo_key', 'signature_key',
)

EFFETS = {f'CompanyProfile.{champ}': _FACTURE for champ in _IMPRIMES}
EFFETS.update({
    'CompanyProfile.site_web': _ICI + 'IdentiteTests.test_site_web_sur_le_devis',
    'CompanyProfile.password_min_length':
        'authentication.tests_fg22_password_policy.FG22PolicyHelperTest.test_min_length_enforced',
    'CompanyProfile.password_require_complexity':
        'authentication.tests_fg22_password_policy.FG22PolicyHelperTest.test_complexity_enforced',
    'CompanyProfile.lockout_max_attempts':
        'authentication.tests_fg22_password_policy.FG22LockoutTest.test_lockout_after_n_failures',
    'CompanyProfile.lockout_duration_minutes':
        _ICI + 'SecuriteTests.test_duree_du_verrou',
    'CompanyProfile.password_expiry_days':
        _ICI + 'SecuriteTests.test_expiration_du_mot_de_passe',
    'CompanyProfile.session_absolute_hours':
        'authentication.tests_ntsec10_session_policy.SessionPolicyTests.'
        'test_absolute_expiry_blocks_and_revokes',
    'CompanyProfile.session_idle_minutes':
        'authentication.tests_ntsec10_session_policy.SessionPolicyTests.'
        'test_idle_expiry_blocks_and_revokes',
    'CompanyProfile.max_concurrent_sessions':
        'authentication.tests_ntsec10_session_policy.SessionPolicyTests.'
        'test_concurrent_limit_evicts_oldest',
    'CompanyProfile.allow_device_trust':
        'apps.identity.tests.test_trusted_device.TrustedDeviceLoginSkipTests.'
        'test_trusted_device_skips_mfa',
    'CompanyProfile.login_banner_text':
        'apps.identity.tests.test_login_banner.LoginBannerTests.'
        'test_get_returns_configured_banner',
    'CompanyProfile.audit_retention_days':
        'apps.parametres.tests_fg26_retention.FG26RetentionTest.'
        'test_purge_removes_only_beyond_window',
    'CompanyProfile.dormant_days':
        'authentication.tests_ntsec25_dormant.DormantAccountsTests.'
        'test_command_deactivates_and_revokes',
    'CompanyProfile.devise_tenant':
        'frontend/src/pages/Dashboard.kpi.test.jsx::société XOF -> totaux en XOF',
    'CompanyProfile.langue_repli':
        'apps.parametres.tests_nti18n34_langue_repli.'
        'ResolveLangueSortieAvecLangueRepliTests.'
        'test_company_langue_repli_en_used_when_no_client',
    'CompanyProfile.rto_annonce_heures':
        'core.tests.test_ntobs5_mes_sauvegardes.ResumeSauvegardesTest.'
        'test_reads_rto_from_company_profile',
    'CompanyProfile.plan':
        'apps.parametres.tests_ntadm7_feature_flags.HasFeatureTests.'
        'test_plan_starter_restreint_aux_modules_inclus',
    'CompanyProfile.nb_sieges_max':
        'apps.adminops.tests.test_ntadm8_sieges.LicenceStatutEndpointTests.'
        'test_quota_atteint',
    'CompanyProfile.essai_expire_le':
        'authentication.tests.test_ntdmo20_trial_banner.TrialBannerNTDMO20Test.'
        'test_past_date_flags_expired',
    'ModuleToggle.actif':
        'core.tests.test_disabled_module_enforcement.'
        'MiddlewareEnforcementTests.test_disabled_module_returns_404',
    'BrandedTemplate.corps':
        'core.tests.test_email_signature.ResolveEmailSignatureTests.'
        'test_branded_template_overrides_fallback',
    'BrandedTemplate.actif':
        'core.tests.test_email_signature.ResolveEmailSignatureTests.'
        'test_inactive_template_ignored',
    'ScheduledExport.actif':
        'core.tests.test_ntdata26_exports_planifies.ExportsDusTests.'
        'test_extrait_inactif_jamais_du',
    'ScheduledExport.cron':
        'core.tests.test_ntdata26_exports_planifies.CronDuTests.'
        'test_jour_de_semaine_respecte',
    'ScheduledExport.mode':
        'core.tests.test_ntdata30_export_incremental.ExportIncrementalTests.'
        'test_second_passage_extrait_seulement_le_delta',
    'ScheduledExport.champ_curseur':
        'core.tests.test_ntdata30_export_incremental.ExportIncrementalTests.'
        'test_second_passage_extrait_seulement_le_delta',
    'ScheduledExport.titre': _EXPORT,
    'ScheduledExport.dataset': _EXPORT,
    'ScheduledExport.spec': _EXPORT,
    'ScheduledExport.format': _EXPORT,
    'ScheduledExport.destination': _EXPORT,
    'SlaCreditPolicy.paliers': _ICI + 'FiabiliteTests.test_paliers_de_la_societe',
    'AdminOpsSettings.sandbox_autorise':
        'apps.adminops.tests.test_adminops.SandboxTests.test_sandbox_non_autorise',
    'AdminOpsSettings.sandbox_duree_defaut_jours':
        _ICI + 'AdminOpsTests.test_duree_du_bac_a_sable',
    'AdminOpsSettings.sandbox_grace_purge_jours':
        _ICI + 'AdminOpsTests.test_delai_de_grace_avant_purge',
    'AdminOpsSettings.retention_evenements_usage_jours':
        _ICI + 'AdminOpsTests.test_retention_des_evenements',
    'CustomFieldDef.actif': _CHAMP,
    'CustomFieldDef.obligatoire': _CHAMP,
    'CustomFieldDef.module': _CHAMP,
    **{f'CustomFieldDef.{champ}': 'apps.customfields.tests.' + preuve
       for champ, preuve in (
        ('type', 'test_definitions.TestCustomDataValidation.test_choice_validation'),
        ('options', 'test_definitions.TestCustomDataValidation.test_choice_validation'),
        ('visible_liste', 'test_ntext2_vue_liste.TestVueListeSchema.'
                          'test_hidden_field_excluded_from_columns'),
        ('ordre', 'test_ntext3_vue_formulaire.TestVueFormulaireSchema.'
                  'test_fields_ordered_with_metadata'),
        ('relation_module', 'test_ntext3_vue_formulaire.TestVueFormulaireSchema.'
                            'test_relation_field_exposes_module_cible'),
        ('conditions', 'test_ntext3_vue_formulaire.'
                       'TestRequisSiServerReEnforcedOnCustomRecord.'
                       'test_unsatisfied_requis_si_blocks_creation'),
        ('ia_prompt', 'test_xplt17_champ_ia.TestGenerateIAValueWithProvider.'
                      'test_generates_with_configured_provider'),
        ('verrouille', 'test_ntext38_verrou.VerrouChampTests.'
                       'test_supprimer_un_champ_verrouille_renvoie_403_francais'),
        ('formule', 'test_ntext1_champ_formule.EvaluerChampFormuleTests.'
                    'test_total_ht_calcule_sans_ecrire_en_base'),
        ('rollup_config', 'test_ntext28_champ_rollup.EvaluerChampRollupTests.'
                          'test_agregat_count'))},
    'UxParametres.permettre_vues_partagees_equipe':
        _UX + 'UxParametresApiTests.test_partage_desactive_refuse_une_nouvelle_vue_equipe',
    'UxParametres.roles_autorises_definir_defaut':
        _UX + 'UxParametresApiTests.test_roles_autorises_restreint_qui_pose_le_defaut',
    'UxParametres.max_vues_par_utilisateur':
        _UX + 'NTUX28LimitesAntiAbusTests.test_51e_vue_personnelle_est_refusee',
    'UxParametres.max_favoris_par_utilisateur':
        _UX + 'NTUX28LimitesAntiAbusTests.test_favori_de_trop_est_refuse',
    'ReliabilitySettings.notifier_maintenance_email':
        _NTOBS21 + 'ReliabilitySettingsMaintenanceTests.test_desactiver_coupe_seulement_cette_societe',
    'ReliabilitySettings.notifier_incident_region':
        _NTOBS21 + 'ReliabilitySettingsMaintenanceTests.test_region_suivie_ecarte_une_autre_region',
    'ReliabilitySettings.notifier_quota_email':
        _ICI + 'FiabiliteTests.test_alerte_de_quota_coupee',
    'ReliabilitySettings.afficher_badge_sla_dashboard':
        'frontend/src/features/reporting/SlaBadgeCard.test.jsx::'
        'NTOBS21 — masque si la societe a coupe le badge',
    'MaintenanceWindow.debute_le':
        'core.tests.test_ntobs9_maintenance_window.FenetresActivesEndpointTest.'
        'test_window_beyond_72h_is_not_active',
    'MaintenanceWindow.termine_le':
        _ICI + 'FiabiliteTests.test_fenetre_terminee_disparait',
    'MaintenanceWindow.region':
        _NTOBS21 + 'ReliabilitySettingsMaintenanceTests.test_region_suivie_ecarte_une_autre_region',
    'MaintenanceWindow.impact': _VITEST_BANNIERE,
    'MaintenanceWindow.description': _VITEST_BANNIERE,
    'MessageAccueil.destinataire': _MSG,
    'MessageAccueil.visible_a_partir_de': _MSG,
    'MessageAccueil.corps': _MSG,
})

_ADRESSE_MORTE = (
    'Seul lecteur : parametres.selectors.adresse_affichage, que personne '
    "n'appelle ; aucun écran.")
_DROIT_CHAMP = (
    "FieldPermissionMixin n'est posé sur aucun sérialiseur de production ; "
    'aucun écran.')
MORTS = {
    'CompanyProfile.nif_cif':
        "Jamais relu hors saisie/export ; tax_id_validators ne valide que la valeur reçue ; aucun écran.",
    'CompanyProfile.adresse_provincia':
        'Aucun lecteur de production ; aucun écran.',
    'CompanyProfile.adresse_comunidad_autonoma':
        'Aucun lecteur de production ; aucun écran.',
    'CompanyProfile.adresse_rue': _ADRESSE_MORTE,
    'CompanyProfile.adresse_code_postal': _ADRESSE_MORTE,
    'CompanyProfile.adresse_ville': _ADRESSE_MORTE,
    'CompanyProfile.adresse_pays': _ADRESSE_MORTE,
    'CompanyProfile.step_up_actions':
        "apps.identity.stepup.require_recent_mfa n'est posée sur aucune route ; aucun écran.",
    'CompanyProfile.langue_interface_verrouillee':
        'Les deux sélecteurs qui la lisent (parametres.selectors) ne sont appelés par personne.',
    'Company.benchmarking_opt_in':
        "Aucune agrégation n'existe, la console plateforme l'affiche seulement ; "
        'visible dans Paramètres > Confidentialité.',
    'ModuleToggle.rtl_pret':
        "core.rtl.module_rtl_pret et modules_rtl_prets ne sont appelés par personne.",
    'BrandedTemplate.sujet':
        "Lu seulement par l'aperçu du modèle, aucun envoi ne l'utilise.",
    'FieldPermissionRule.role_id': _DROIT_CHAMP,
    'FieldPermissionRule.field_name': _DROIT_CHAMP,
    'FieldPermissionRule.acces': _DROIT_CHAMP,
    'SlaCreditPolicy.valide':
        'Seulement le libellé du barème (__str__) : un barème non validé calcule les mêmes crédits.',
    'AdminOpsSettings.seuil_alerte_sieges_pct':
        'Aucun lecteur ; visible et modifiable dans les réglages adminops (AdminSettingsPage).',
    'UxParametres.duree_hover_peek_ms':
        "Aucun composant ne le lit ; visible dans /parametres/ux.",
    'UxParametres.duree_undo_toast_s':
        "Aucun composant ne le lit ; visible dans /parametres/ux.",
    'RegistreTraitement.actif':
        "Recopié dans l'export CSV du registre seulement ; visible dans Paramètres > Confidentialité.",
    'RegistreTraitement.donnees_sensibles':
        "Seul lecteur : core.selectors.traitements_haut_risque, que personne n'appelle.",
}


def _societe(slug):
    return Company.objects.create(nom=f'Effets {slug}', slug=f'effets-{slug}')


def _profil(company, **valeurs):
    profil = CompanyProfile.get(company=company)
    for champ, valeur in valeurs.items():
        setattr(profil, champ, valeur)
    profil.save()
    return profil


def _compte(company, nom, **extra):
    return CustomUser.objects.create_user(
        username=nom, password='x', company=company, **extra)


class IdentiteTests(TestCase):
    def setUp(self):
        self.company = _societe('identite')
        client = Client.objects.create(
            company=self.company, nom='Acheteur', prenom='A', telephone='0600000000')
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='EFF-1', prix_vente=100, tva=20)
        self.facture = Facture.objects.create(
            company=self.company, reference='FAC-EFF-1', client=client,
            statut=Facture.Statut.BROUILLON, taux_tva=20)
        LigneFacture.objects.create(
            facture=self.facture, produit=produit, designation='Panneau',
            quantite=1, prix_unitaire=100, taux_tva=20)
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-EFF-1', client=client,
            statut=Devis.Statut.BROUILLON)
        LigneDevis.objects.create(
            devis=self.devis, produit=produit, designation='Panneau',
            quantite=1, prix_unitaire=100)
        onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau 5 kW', sku='EFF-2',
            prix_vente=1000, tva=20)
        LigneDevis.objects.create(
            devis=self.devis, produit=onduleur, designation='Onduleur réseau 5 kW',
            quantite=1, prix_unitaire=1000)

    def _html_facture(self):
        pdf = 'apps.ventes.utils.pdf.'
        with mock.patch(pdf + '_html_to_pdf', return_value=b'%PDF') as rendu, \
                mock.patch(pdf + '_upload_pdf'), \
                mock.patch(pdf + '_download',
                           side_effect=lambda seau, cle: cle.encode()):
            generate_facture_pdf(self.facture.pk)
        return rendu.call_args.args[0]

    def test_identite_imprimee_sur_la_facture(self):
        for marque, couleur in (('AAA', '#123abc'), ('BBB', '#abc123')):
            valeurs = {champ: f'{champ[:12]}-{marque}' for champ in _IMPRIMES}
            valeurs.update(
                email=f'contact-{marque}@exemple.ma', couleur_principale=couleur)
            _profil(self.company, **valeurs)
            html = self._html_facture()
            for champ, valeur in valeurs.items():
                if champ.endswith('_key'):
                    valeur = base64.b64encode(valeur.encode()).decode()
                with self.subTest(champ=champ, marque=marque):
                    self.assertIn(valeur, html)
            emetteur = _emetteur_public(self.devis)
            for champ in ('nom', 'forme_juridique', 'capital_social', 'rc', 'ice'):
                with self.subTest(page_publique=champ, marque=marque):
                    self.assertEqual(emetteur[champ], valeurs[champ])

    def test_site_web_sur_le_devis(self):
        for site in ('alpha-solaire.example', 'beta-solaire.example'):
            _profil(self.company, site_web=f'https://{site}')
            data = build_quote_data(Devis.objects.get(pk=self.devis.pk))
            self.assertIn(site, data['site_url'])
            self.assertIn(site, company_identity(data)['site'])


class SecuriteTests(TestCase):
    def setUp(self):
        self.company = _societe('securite')

    def test_duree_du_verrou(self):
        for rang, minutes in enumerate((60, 240)):
            _profil(self.company, lockout_max_attempts=1,
                    lockout_duration_minutes=minutes)
            compte = _compte(self.company, f'verrou{rang}')
            register_failed_login(compte, f'10.0.0.{rang}')
            compte.refresh_from_db()
            reste = (compte.locked_until - timezone.now()).total_seconds() / 60
            self.assertAlmostEqual(reste, minutes, delta=1)

    def test_expiration_du_mot_de_passe(self):
        compte = _compte(self.company, 'expiration')
        compte.password_changed_at = timezone.now() - timedelta(days=40)
        for jours, attendu in ((30, True), (90, False), (0, False)):
            _profil(self.company, password_expiry_days=jours)
            self.assertIs(password_expired(compte), attendu, jours)


class ExportPlanifieTests(TestCase):
    def setUp(self):
        self.company = _societe('export')
        _societe('export-bis')
        for cle, slug in (('effets_a', 'export'), ('effets_b', 'export-bis')):
            data_explorer.register_dataset(
                cle, cle, ['id', 'nom'],
                lambda company, user=None, slug=slug: Company.objects.filter(
                    slug=f'effets-{slug}'))

    def test_contenu_et_destination(self):
        exp = ScheduledExport.objects.create(
            company=self.company, titre='Premier', dataset='effets_a',
            spec={'select': ['nom']}, format='csv', destination='sftp')
        nom, data, _type = scheduled_export.rendre_extrait(exp)
        self.assertEqual(nom, 'Premier.csv')
        self.assertIn(b'Effets export', data)
        self.assertNotIn(b'id', data)
        exp.titre, exp.dataset, exp.spec = 'Second', 'effets_b', {'select': ['id']}
        exp.format = 'parquet'
        with mock.patch.object(scheduled_export, '_to_parquet', return_value=b'PAR1'):
            self.assertEqual(scheduled_export.rendre_extrait(exp)[:2],
                             ('Second.parquet', b'PAR1'))
        exp.format = 'csv'
        self.assertIn(b'export-bis', scheduled_export.rendre_extrait(
            ScheduledExport(company=self.company, dataset=exp.dataset,
                            spec={'select': ['nom']}))[1])
        data = scheduled_export.rendre_extrait(exp)[1]
        self.assertTrue(data.startswith(b'id'))
        self.assertNotIn(b'Effets', data)
        for destination in ('sftp', 's3'):
            exp.destination = destination
            classe = get_provider_class(
                scheduled_export.TYPE_EXPORT_DEST, destination)
            with mock.patch.object(
                    classe, 'deliver',
                    return_value={'statut': 'ok', 'detail': destination}):
                scheduled_export.executer(exp)
            self.assertEqual(exp.dernier_detail['detail'], destination)


class FiabiliteTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = _societe('fiabilite')

    def test_alerte_de_quota_coupee(self):
        autre = _societe('fiabilite-autre')
        for societe in (self.company, autre):
            _compte(societe, f'quota-{societe.slug}', role_legacy='admin')
        ReliabilitySettings.objects.create(
            company=self.company, notifier_quota_email=False)
        resume = {'ressources': [
            {'nom': 'Stockage', 'utilise': 85, 'limite': 100, 'unite': 'octets'}]}
        with mock.patch.object(usage_limits, 'usage_summary', return_value=resume), \
                mock.patch('core.notify_registry.notify') as envoi:
            usage_limits.notifier_seuils_usage()
        societes = {appel.kwargs['company'].pk for appel in envoi.call_args_list}
        self.assertNotIn(self.company.pk, societes)
        self.assertIn(autre.pk, societes)

    def test_paliers_de_la_societe(self):
        periode = timezone.now().date().replace(day=1)
        SlaCreditPolicy.objects.create(
            company=self.company,
            paliers=[{'seuil_uptime_pct': 99.99, 'credit_pct_facture': 50}])
        autre = _societe('fiabilite-defaut')
        with mock.patch('core.sla.uptime_pct_periode', return_value=99.5):
            propre = generer_snapshot_societe(self.company, periode)
            defaut = generer_snapshot_societe(autre, periode)
        self.assertEqual(propre.credit_du_pct, 50)
        self.assertIsNone(defaut.credit_du_pct)

    def test_fenetre_terminee_disparait(self):
        maintenant = timezone.now()
        for fin, texte in ((-1, 'finie'), (1, 'ouverte')):
            MaintenanceWindow.objects.create(
                company=self.company, description=texte,
                debute_le=maintenant - timedelta(hours=2),
                termine_le=maintenant + timedelta(hours=fin))
        api = APIClient()
        api.force_authenticate(_compte(self.company, 'fenetre'))
        reponse = api.get('/api/django/core/maintenance-windows/actives/')
        self.assertEqual([f['description'] for f in reponse.data], ['ouverte'])


class AdminOpsTests(TestCase):
    def setUp(self):
        self.company = _societe('adminops')
        self.admin = _compte(self.company, 'adminops')

    def _reglage(self, company=None, **valeurs):
        AdminOpsSettings.objects.update_or_create(
            company=company or self.company, defaults=valeurs)

    def test_duree_du_bac_a_sable(self):
        for jours in (7, 30):
            self._reglage(sandbox_duree_defaut_jours=jours)
            env = creer_sandbox(self.company, self.admin)
            reste = env.date_expiration - timezone.now()
            self.assertAlmostEqual(reste.total_seconds() / 86400, jours, delta=0.1)
            env.delete()

    def test_delai_de_grace_avant_purge(self):
        envs = {}
        for grace in (30, 1):
            societe = _societe(f'grace-{grace}')
            self._reglage(societe, sandbox_grace_purge_jours=grace)
            envs[grace] = SandboxEnvironment.objects.create(
                company=societe, sandbox_company=_societe(f'bac-{grace}'),
                statut=SandboxEnvironment.Statut.EXPIRE,
                date_expiration=timezone.now() - timedelta(days=5))
        purger_sandbox_expires()
        for env in envs.values():
            env.refresh_from_db()
        self.assertIsNotNone(envs[30].sandbox_company_id)
        self.assertIsNone(envs[1].sandbox_company_id)

    def test_retention_des_evenements(self):
        evenement = EvenementUsage.objects.create(
            company=self.company, module='crm', utilisateur=self.admin)
        EvenementUsage.objects.filter(pk=evenement.pk).update(
            horodatage=timezone.now() - timedelta(days=100))
        restants = EvenementUsage.objects.filter(pk=evenement.pk)
        self._reglage(retention_evenements_usage_jours=365)
        purger_evenements_usage()
        self.assertTrue(restants.exists())
        self._reglage(retention_evenements_usage_jours=30)
        purger_evenements_usage()
        self.assertFalse(restants.exists())


class ChampPersonnaliseTests(TestCase):
    def test_actif_obligatoire_module(self):
        company = _societe('champ')
        champ = CustomFieldDef.objects.create(
            company=company, module='lead', code='toit', libelle='Toit',
            type='text', obligatoire=True, actif=True)

        def refuse(module):
            try:
                validate_custom_data(module, company, {})
            except ValidationError:
                return True
            return False

        self.assertTrue(refuse('lead'))
        self.assertFalse(refuse('client'))
        champ.obligatoire = False
        champ.save()
        self.assertFalse(refuse('lead'))
        champ.obligatoire, champ.actif = True, False
        champ.save()
        self.assertFalse(refuse('lead'))


class MessageAccueilTests(TestCase):
    def test_destinataire_date_et_corps(self):
        company = _societe('accueil')
        auteur, lui, autre = (
            _compte(company, f'accueil-{nom}') for nom in ('a', 'b', 'c'))
        message = MessageAccueil.objects.create(
            company=company, auteur=auteur, destinataire=lui,
            corps='Bienvenue', visible_a_partir_de=timezone.now() + timedelta(days=1))

        def lus(compte):
            api = APIClient()
            api.force_authenticate(compte)
            reponse = api.get('/api/django/notifications/messages-accueil/a-lire/')
            return [m['corps'] for m in reponse.data['messages']]

        self.assertEqual(lus(lui), [])
        message.visible_a_partir_de = timezone.now() - timedelta(minutes=1)
        message.save()
        self.assertEqual(lus(lui), ['Bienvenue'])
        self.assertEqual(lus(autre), [])
