"""Chaque réglage du suivi change un comportement réel, ou il est déclaré mort.

EFFETS nomme le test qui le prouve ; MORTS dit pourquoi rien ne le lit."""
import datetime
from decimal import Decimal
from importlib import import_module
from unittest.mock import patch
from urllib.parse import unquote

from django.apps import apps as registre
from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.parametres.models import CompanyProfile, MessageTemplate
from apps.parametres.models_email import EmailTemplate
from apps.parametres.models_relance import CadenceRelanceEtape
from authentication.models import Company
from testkit.factories import ClientFactory, DevisFactory, LigneDevisFactory
from testkit.time import frozen

CASA = datetime.timezone(datetime.timedelta(hours=1))
GEL = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=CASA)  # mercredi
AVEC_CLE = override_settings(
    ANYMAIL={'SENDGRID_API_KEY': 'sg-test-key'},
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')

ICI = 'apps.parametres.tests_effets_suivi.'
CRM = 'apps.crm.'
FEN = CRM + 'tests_mry8_fenetres_appel.'
PAL = CRM + 'tests_cad31_escalade_toutes_sources.LesDeuxPaliersTests.'
NOTIF = 'apps.notifications.'
_NT = ICI + 'NotificationsTests.'
_KP = ICI + 'AlerteKpiTests.'
_DE = ICI + 'DeclencheursTests.'
_AU = 'apps.automation.tests.'

EFFETS = {
    'CompanyProfile.' + champ: test for champ, test in (
        ('responsable_defaut_leads',
         ICI + 'ProfilTests.test_responsable_par_defaut'),
        ('responsable_leads_pro', CRM + 'tests_ciq416_routage_pro.RoutagePro.'
         'test_commercial_avec_reglage_va_au_responsable_pro'),
        ('round_robin_leads_actif', CRM + 'tests_xsal11_round_robin.'
         'RoundRobinOnBalancedTests.'
         'test_deux_leads_successifs_vont_a_deux_commerciaux_differents'),
        ('round_robin_plafond_leads_ouverts', CRM + 'tests_xsal11_round_robin.'
         'RoundRobinOnBalancedTests.test_tous_satures_sans_fallback_none'),
        ('salles_vente_actif', CRM + 'tests_acrm_salles_vente_parquees.'
         'SallesVenteParqueesTests.test_allume_inchange'),
        ('apporteurs_actif', CRM + 'tests_acrm_apporteurs_parques.'
         'ApporteursParquesTests.test_allume_inchange'),
        ('lead_sla_hours', CRM + 'tests_fg_features.'
         'TestL5F278SlaBreachResume.test_seuil_desactive'),
        ('message_heure_debut', FEN + 'FenetreDuJourTests.'
         'test_les_heures_du_profil_priment_sur_les_defauts'),
        ('appel_heure_debut', FEN + 'FenetreDuJourTests.'
         'test_les_heures_du_profil_priment_sur_les_defauts'),
        ('appel_heure_fin', FEN + 'FenetreDuJourTests.'
         'test_fenetre_au_fuseau_de_la_societe'),
        ('vendredi_pause_debut',
         ICI + 'ProfilTests.test_debut_de_la_pause_du_vendredi'),
        ('vendredi_pause_fin', FEN + 'PlanCompletParJourTests.'
         'test_le_deuxieme_appel_saute_le_creux_de_l_apres_midi'),
        ('ramadan_debut', FEN + 'RamadanPacingTests.'
         'test_vrai_pendant_la_periode_saisie'),
        ('ramadan_fin', FEN + 'RamadanPacingTests.'
         'test_vrai_pendant_la_periode_saisie'),
        ('ramadan_appel_debut', CRM + 'tests_cad38_ramadan_09_15.'
         'FenetreRendueTests.'
         'test_une_societe_qui_a_edite_sa_fenetre_la_garde'),
        ('ramadan_appel_fin', CRM + 'tests_cad38_ramadan_09_15.'
         'FenetreRendueTests.'
         'test_une_societe_qui_a_edite_sa_fenetre_la_garde'),
        ('premier_contact_objectif_min',
         PAL + 'test_lobjectif_a_zero_desactive_toujours_la_surveillance'),
        ('premier_contact_alerte_min',
         PAL + 'test_un_palier_dalerte_plus_haut_retarde_lescalade'),
        ('premier_contact_escalade_min',
         PAL + 'test_le_superieur_nest_prevenu_quau_SECOND_palier'),
        ('seuil_mql', CRM + 'tests_xmkt21_mql.MqlThresholdCrossingTests.'
         'test_crossing_threshold_assigns_and_notifies_once'),
        ('lead_sla_deassign_hours', CRM + 'tests_ylead14_sla_recycling.'
         'RecyclerLeadsCommandTests.test_deassign_after_second_threshold'),
        ('referral_enabled', CRM + 'tests_crx38_lien_parrainage.'
         'LesCasOuRienNePart.test_reglage_parrainage_eteint_aucun_lien'),
        ('referral_reward', CRM + 'tests_parrainage.TestParrainage.'
         'test_create_prefills_reward_from_settings'),
        ('commission_mode', 'apps.reporting.tests_insights.TestCommissions.'
         'test_pct_devis_per_commercial'),
        ('commission_valeur', 'apps.reporting.tests_insights.TestCommissions.'
         'test_pct_devis_per_commercial'),
        ('rappel_pre_echeance_jours', 'apps.parametres.'
         'tests_rappel_avant_echeance.RappelAvantEcheanceTests.'
         'test_zero_coupe_le_rappel_et_cinq_le_remet'),
        ('envois_client_coupes', 'apps.ventes.tests.'
         'test_qjr134_acceptation_atomique.LaConfirmationVaAuxDeuxParties.'
         'test_confirmation_coupee_par_la_societe'),
        ('lien_avis_google', CRM + 'tests_cad71_avis_google.'
         'MessagePourEtapeAvisGoogleTests.'
         'test_avec_lien_google_cest_ce_lien_qui_est_rendu'),
        ('fuseau_horaire', 'apps.parametres.tests_apar53_fuseau_unique.'
         'FuseauUniqueTests.'
         'test_reglage_localisation_change_l_affichage'),
    )
}
EFFETS.update({
    'CadenceRelanceEtape.' + champ: ICI + 'CadenceTests.' + test
    for test, champs in (
        ('test_les_dates_suivent_le_gabarit',
         ('delai_jours', 'delai_minutes', 'heure_cible')),
        ('test_le_week_end_suit_les_deux_cases', ('samedi_ok', 'dimanche_ok')),
        ('test_l_etape_posee_recopie_le_gabarit',
         ('canal', 'libelle', 'template_cle')),
        ('test_ordre_et_actif_choisissent_le_premier_barreau',
         ('ordre', 'actif')),
    ) for champ in champs
})
EFFETS.update({
    'FollowupLevel.ordre':
        ICI + 'NiveauImpayeTests.test_ordre_choisit_le_niveau_suivant',
    'FollowupLevel.delai_jours':
        ICI + 'NiveauImpayeTests.test_delai_date_la_premiere_relance',
    'FollowupLevel.nom':
        ICI + 'NiveauImpayeTests.test_nom_et_message_partent_dans_l_email',
    'FollowupLevel.message':
        ICI + 'NiveauImpayeTests.test_nom_et_message_partent_dans_l_email',
    'FollowupLevel.canal': 'apps.ventes.tests.test_xfac8_canal_relance.'
        'XFAC8CanalRelanceTests.test_whatsapp_canal_does_not_send_email',
    **{f'FollowupLevel.{champ}': 'apps.ventes.tests.test_xfac6_penalites_relance.'
       'XFAC6PenalitesRelanceTests.test_calcul_penalite_exact_at_j30'
       for champ in ('taux_interet_annuel', 'frais_fixes')},
})
# Messages : le chemin dédié quand il existe, sinon la touche de cadence.
EFFETS.update({
    f'MessageTemplate.{cle}':
        ICI + 'MessagesTests.test_chaque_cle_assignable_a_une_touche'
    for cle in MessageTemplate.Cle.values
})
EFFETS.update({
    f'MessageTemplate.{cle}':
        ICI + 'MessagesTests.test_factures_devis_et_associe'
    for cle in ('facture', 'relance', 'relance_devis', 'resume_associe',
                'devis_unique', 'devis_multi_entete', 'devis_multi_ligne')
})
EFFETS.update({
    f'MessageTemplate.{cle}': ICI + 'EnvoisClientTests.' + test
    for cle, test in (
        ('ticket_recu', 'test_tickets'), ('ticket_planifie', 'test_tickets'),
        ('ticket_resolu', 'test_tickets'),
        ('livraison_en_transit', 'test_livraisons'),
        ('livraison_livree', 'test_livraisons'),
        ('rappel_rdv', 'test_rappel_de_rendez_vous'))
})
EFFETS.update({
    'MessageTemplate.corps_fr':
        ICI + 'MessagesTests.test_chaque_cle_assignable_a_une_touche',
    'MessageTemplate.corps_darija':
        ICI + 'MessagesTests.test_la_darija_saisie_remplace_le_francais',
})
EFFETS.update({
    f'{modele}.{champ}':
        ICI + 'EnvoisClientTests.test_les_versions_arabe_et_anglaise'
    for modele, champs in (
        ('MessageTemplate', ('corps_ar', 'corps_en')),
        ('EmailTemplate', ('sujet_ar', 'corps_ar', 'sujet_en', 'corps_en')))
    for champ in champs
})
EFFETS.update({
    f'EmailTemplate.{cle}': ICI + 'EnvoisClientTests.' + test
    for cle, test in (
        ('devis', 'test_documents_relance_et_avant_echeance'),
        ('facture', 'test_documents_relance_et_avant_echeance'),
        ('relance', 'test_documents_relance_et_avant_echeance'),
        ('pre_echeance', 'test_documents_relance_et_avant_echeance'),
        ('envoi_devis', 'test_envoi_du_devis_depuis_la_fiche'),
        ('ticket_recu', 'test_tickets'), ('ticket_planifie', 'test_tickets'),
        ('ticket_resolu', 'test_tickets'),
        ('livraison_en_transit', 'test_livraisons'),
        ('livraison_livree', 'test_livraisons'),
        ('rappel_rdv', 'test_rappel_de_rendez_vous'))
})
EFFETS.update({
    'EmailTemplate.sujet': ICI + 'EnvoisClientTests.test_tickets',
    'EmailTemplate.corps': ICI + 'EnvoisClientTests.test_tickets',
})

_SANS_LECTEUR = "Saisi et enregistré, aucun code de production ne le lit."
MORTS = {
    'CompanyProfile.' + champ: _SANS_LECTEUR
    for champ in ('numero_declaration_cndp', 'double_optin_actif',
                  'pression_marketing_max_par_contact',
                  'pression_marketing_periode_jours', 'sunset_fenetre_jours',
                  'seuil_approbation_envoi_masse', 'timezone_affichage')
}
MORTS['EmailTemplate.notification'] = (
    "Modèle listé dans Paramètres › E-mails, aucun envoi ne prend cette clé.")

EFFETS.update({
    'AutomationRule.enabled': _AU + 'RuleMatchingTests.test_disabled_rule_never_runs',
    **{f'AutomationRule.{c}': _DE + 'test_declencheur_action_et_ordre'
       for c in ('trigger_type', 'action_type', 'ordre')},
    'AutomationRule.trigger_config': _DE + 'test_conditions_du_declencheur',
    'AutomationRule.action_config': _AU + 'SetFieldActionTests.test_set_field_updates_record',
    'AutomationRule.requires_approval':
        _AU + 'ApprovalGatingTests.test_action_requiring_approval_defers_and_creates_pending',
    'AutomationRule.approval_threshold':
        _AU + 'ApprovalGatingTests.test_threshold_below_runs_immediately',
    **{f'AutomationRule.trigger_config.{c}': _DE + 'test_conditions_du_declencheur'
       for c in ('stage', 'statut', 'model', 'field', 'value', 'conditions',
                 'object_code')},
    **{f'AutomationRule.trigger_config.{c}': _DE + 'test_echeance_de_champ'
       for c in ('champ', 'offset_jours')},
    **{f'NotificationPreference.{c}': _NT + 'test_preference_par_canal_et_par_evenement'
       for c in ('event_type', 'in_app', 'email', 'push')},
    **{f'NotificationRoutingRule.{c}': _NT + 'test_regle_de_routage'
       for c in ('event_type', 'target_role', 'target_user',
                 'target_company_role', 'enabled')},
    'WorkingHoursConfig.working_days': _NT + 'test_jours_ouvres_de_la_societe',
    'ApprovalReminderConfig.relance_days':
        NOTIF + 'tests_yevnt9_approval_reminders.'
        'AutomationApprovalReminderTests.test_configurable_thresholds',
    'ApprovalReminderConfig.escalade_days':
        _NT + 'test_seuil_d_escalade_des_approbations',
    **{f'KpiAlerte.{c}': _KP + 'test_indicateur_operateur_et_seuil'
       for c in ('kpi', 'operateur', 'seuil')},
    **{f'KpiAlerte.{c}': _KP + 'test_destinataires'
       for c in ('destinataire_role', 'destinataires_utilisateurs')},
    'KpiAlerte.metric_definition': _KP + 'test_metrique_choisie',
    'KpiAlerte.source': _KP + 'test_metrique_choisie',
    'KpiAlerte.mode_detection':
        'apps.reporting.tests_ntdata41_variation_anomalie.'
        'VariationAnomalieTests.test_chute_de_mrr_superieure_a_20_pct_declenche',
    'KpiAlerte.actif':
        'apps.reporting.tests_kpi_alertes.'
        'TestKpiAlerteEvaluationDedup.test_inactive_alerte_not_evaluated_by_batch',
})
MORTS['WorkingHoursConfig.hours_per_day'] = (
    "Mémorisé : aucun calcul de date ne le lit.")
MORTS['NotificationPreference.whatsapp'] = (
    "Aucun message ne part : _dispatch_whatsapp rend toujours False.")
MORTS['KpiAlerte.nom'] = (
    "Libellé de l'écran seulement : la notification nomme l'indicateur.")


def _mod(nom):
    return import_module(nom)


def _modele(app, nom):
    return registre.get_model(app, nom)


def _societe(slug):
    company = Company.objects.create(nom=f'{slug} Solaire', slug=slug)
    CompanyProfile.objects.get_or_create(company=company)
    return company


def _user(company, nom):
    return get_user_model().objects.create_user(
        username=nom, password='x', company=company,
        role_legacy='responsable')


def _lead(company, **champs):
    champs.setdefault('nom', 'Alami')
    champs.setdefault('telephone', '+212600000011')
    return _modele('crm', 'Lead').objects.create(company=company, **champs)


class _Gele(TestCase):
    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = _societe('eff-suivi')
        self.user = _user(self.company, 'eff-suivi-resp')


class ProfilTests(_Gele):
    def test_responsable_par_defaut(self):
        attribution = _mod('apps.crm.leads_attribution')
        second = _user(self.company, 'eff-second')
        profil = CompanyProfile.objects.get(company=self.company)
        for choisi in (self.user, second):
            profil.responsable_defaut_leads = choisi
            profil.save()
            self.assertEqual(
                attribution.default_responsable_for(self.company), choisi)

    def test_portee_un_lead_garde_son_responsable(self):
        profil = CompanyProfile.objects.get(company=self.company)
        profil.responsable_defaut_leads = self.user
        profil.save()
        api = APIClient()
        api.force_authenticate(self.user)
        corps = {'nom': 'Alami', 'telephone': '+212600000012'}
        pose = api.post('/api/django/crm/leads/', corps, format='json')
        self.assertEqual(pose.status_code, 201, pose.data)
        lead = _modele('crm', 'Lead').objects.get(pk=pose.data['id'])
        self.assertEqual(lead.owner, self.user)
        profil.responsable_defaut_leads = _user(self.company, 'eff-suivant')
        profil.round_robin_leads_actif = True
        profil.save()
        lead.refresh_from_db()
        self.assertEqual(lead.owner, self.user)

    def test_debut_de_la_pause_du_vendredi(self):
        horaires = _mod('apps.crm.horaires')
        vendredi = datetime.datetime(2026, 9, 25, 12, 0, tzinfo=CASA)
        profil = CompanyProfile.objects.get(company=self.company)
        rendus = []
        for debut in (datetime.time(11, 0), datetime.time(13, 0)):
            profil.vendredi_pause_debut = debut
            profil.vendredi_pause_fin = datetime.time(15, 0)
            profil.save()
            company = Company.objects.get(pk=self.company.pk)
            rendus.append(horaires.prochain_creneau_appel(vendredi, company))
        self.assertGreater(rendus[0], rendus[1])


class CadenceTests(_Gele):
    def _barreaux(self, *reglages):
        CadenceRelanceEtape.objects.filter(
            company=self.company, cadence='contact').delete()
        for rang, champs in enumerate(reglages, 1):
            base = {'ordre': rang, 'delai_jours': 1, 'canal': 'appel',
                    'libelle': f'Barreau {rang}', 'template_cle': ''}
            CadenceRelanceEtape.objects.create(
                company=self.company, cadence='contact', **{**base, **champs})

    def _echeance(self, **champs):
        self._barreaux(champs)
        calcul = _mod('apps.crm.cadence_echeances')
        (_, quand), = calcul.calculer_echeances_cadence(
            _lead(self.company, owner=self.user), 'contact', GEL)
        return quand.astimezone(CASA)

    def _plan(self, *reglages):
        self._barreaux(*reglages)
        moteur = _mod('apps.crm.cadence_initialisation')
        return moteur.initialiser_plan_relance(
            _lead(self.company, owner=self.user), self.user, depart=GEL)[0]

    def test_les_dates_suivent_le_gabarit(self):
        cas = {
            'delai_jours': (2, 5),
            'delai_minutes': (0, 90),
            'heure_cible': (datetime.time(11, 0), datetime.time(17, 0)),
        }
        for champ, (a, b) in cas.items():
            with self.subTest(champ=champ):
                fixe = {'delai_jours': 0} if champ == 'delai_minutes' else {}
                self.assertNotEqual(self._echeance(**fixe, **{champ: a}),
                                    self._echeance(**fixe, **{champ: b}))

    def test_le_week_end_suit_les_deux_cases(self):
        for champ, delai in (('samedi_ok', 3), ('dimanche_ok', 4)):
            with self.subTest(champ=champ):
                ferme = self._echeance(delai_jours=delai, **{champ: False})
                ouvert = self._echeance(delai_jours=delai, **{champ: True})
                self.assertEqual(
                    ouvert.date(), datetime.date(2026, 9, 23 + delai))
                self.assertEqual(ferme.date(), datetime.date(2026, 9, 28))

    def test_l_etape_posee_recopie_le_gabarit(self):
        for champ, a, b in (
                ('canal', 'appel', 'whatsapp'),
                ('libelle', 'Premier', 'Autre'),
                ('template_cle', 'appel_ouverture', 'breakup')):
            with self.subTest(champ=champ):
                for valeur in (a, b):
                    self.assertEqual(
                        getattr(self._plan({champ: valeur}), champ), valeur)

    def test_ordre_et_actif_choisissent_le_premier_barreau(self):
        with self.subTest(champ='ordre'):
            self.assertEqual(
                self._plan({'ordre': 1}, {'ordre': 2}).libelle, 'Barreau 1')
            self.assertEqual(
                self._plan({'ordre': 3}, {'ordre': 2}).libelle, 'Barreau 2')
        with self.subTest(champ='actif'):
            self.assertEqual(
                self._plan({'actif': False}, {}).libelle, 'Barreau 2')


class NiveauImpayeTests(_Gele):
    def setUp(self):
        super().setUp()
        self.client_crm = ClientFactory(company=self.company)
        self.facture = _modele('facturation', 'Facture').objects.create(
            company=self.company, client=self.client_crm,
            reference='FAC-EFF-1', statut='en_retard',
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'))

    def _niveau(self, **champs):
        champs.setdefault('ordre', 1)
        champs.setdefault('nom', 'Rappel')
        champs.setdefault('delai_jours', 2)
        return _modele('facturation', 'FollowupLevel').objects.create(
            company=self.company, **champs)

    def test_ordre_choisit_le_niveau_suivant(self):
        recouvrement = _mod('apps.ventes.domain.recouvrement')
        a = self._niveau(ordre=1, nom='A')
        self._niveau(ordre=2, nom='B')
        self.assertEqual(
            recouvrement.prochain_niveau(self.facture)[0].nom, 'A')
        a.ordre = 3
        a.save()
        self.assertEqual(
            recouvrement.prochain_niveau(self.facture)[0].nom, 'B')

    def test_delai_date_la_premiere_relance(self):
        recouvrement = _mod('apps.ventes.domain.recouvrement')
        niveau = self._niveau()
        dates = []
        for delai in (2, 20):
            niveau.delai_jours = delai
            niveau.save()
            self.facture.prochaine_relance = None
            recouvrement.amorcer_cadence(
                self.facture, echeance=datetime.date(2026, 9, 23))
            dates.append(self.facture.prochaine_relance)
        self.assertLess(dates[0], dates[1])

    def test_nom_et_message_partent_dans_l_email(self):
        envoi = _mod('apps.ventes.scheduled')
        niveau = self._niveau()
        for nom, message in (('Courtois', 'Merci de régler.'),
                             ('Ferme', 'Dernier avis.')):
            niveau.nom, niveau.message = nom, message
            with AVEC_CLE:
                mail.outbox = []
                envoi._dispatch_relance_canal(self.facture, niveau, '')
            self.assertIn(nom, _modele('ventes', 'EmailLog').objects.latest(
                'id').sujet)
            self.assertIn(message, _modele('ventes', 'EmailLog').objects.latest(
                'id').corps)


class MessagesTests(_Gele):
    """Chaque texte saisi par la société est celui qui sort."""

    def setUp(self):
        super().setUp()
        self.lead = _lead(self.company, owner=self.user, prenom='Sara')
        self.client_crm = ClientFactory(company=self.company)
        CompanyProfile.objects.filter(company=self.company).update(
            lien_avis_google='https://exemple.test/avis')

    def _texte(self, cle, langue='fr', **champs):
        champs = champs or {'corps_fr': f'Texte société {cle}.'}
        MessageTemplate.objects.update_or_create(
            company=self.company, cle=cle, defaults=champs)

    def _touche(self, cle, langue='fr'):
        etape = _modele('crm', 'RelanceEtape')(
            company=self.company, lead=self.lead, cadence='contact',
            canal='whatsapp', template_cle=cle, ordre=1,
            due_date=GEL.date(), due_at=GEL)
        rendu = _mod('apps.crm.cadence_messages').message_pour_etape(
            etape, langue=langue)
        return rendu['message']

    def test_chaque_cle_assignable_a_une_touche(self):
        dediees = {'facture', 'relance', 'relance_devis', 'resume_associe',
                   'rappel_rdv'}
        for cle in MessageTemplate.Cle.values:
            if cle in dediees or cle.startswith(
                    ('devis_', 'ticket_', 'livraison_')):
                continue
            with self.subTest(cle=cle):
                self._texte(cle)
                self.assertIn(f'Texte société {cle}.', self._touche(cle))

    def test_la_darija_saisie_remplace_le_francais(self):
        self._texte('j4_preuve', corps_fr='Version française.',
                    corps_darija='Nass darija.')
        self.assertIn('Nass darija.', self._touche('j4_preuve', 'darija'))
        self.assertIn('Version française.', self._touche('j4_preuve'))

    def test_factures_devis_et_associe(self):
        for cle in ('facture', 'relance', 'relance_devis', 'devis_unique',
                    'devis_multi_entete', 'devis_multi_ligne',
                    'resume_associe'):
            self._texte(cle)
        whatsapp = _mod('apps.ventes.utils.whatsapp')
        facture = _modele('facturation', 'Facture').objects.create(
            company=self.company, client=self.client_crm,
            reference='FAC-EFF-2', statut='emise', montant_ttc=Decimal('1200'))
        devis = [DevisFactory(company=self.company, client=self.client_crm,
                              lead=self.lead) for _ in range(2)]
        seul, _ = whatsapp.build_devis_whatsapp(None, self.lead, devis[:1])
        deux, _ = whatsapp.build_devis_whatsapp(None, self.lead, devis)
        cadence = _mod('apps.crm.cadence_messages')
        rendus = {
            'facture': whatsapp.build_facture_whatsapp_draft(
                facture, modele='facture')[0],
            'relance': whatsapp.build_facture_whatsapp_draft(facture)[0],
            'relance_devis': _mod(
                'apps.ventes.views.devis_envoi')._message_relance(
                    devis[0], 'fr', 'https://exemple.test'),
            'devis_unique': seul,
            'devis_multi_entete': deux,
            'devis_multi_ligne': deux,
            'resume_associe': str(cadence.message_resume_associe(
                self.lead, devis[0], 'fr', user=self.user)),
        }
        for cle, texte in rendus.items():
            with self.subTest(cle=cle):
                self.assertIn(f'Texte société {cle}.', texte)


class EnvoisClientTests(_Gele):
    """SAV, chantiers et documents : le texte saisi part chez le client."""

    def setUp(self):
        super().setUp()
        for cle in EmailTemplate.Cle.values:
            EmailTemplate.objects.create(
                company=self.company, cle=cle, sujet=f'Sujet société {cle}',
                corps=f'Corps société {cle}.')
        for cle in ('ticket_recu', 'ticket_planifie', 'ticket_resolu',
                    'livraison_en_transit', 'livraison_livree', 'rappel_rdv'):
            MessageTemplate.objects.create(
                company=self.company, cle=cle,
                corps_fr=f'Texte société {cle}.')
        self.client_crm = ClientFactory(
            company=self.company, telephone='+212600000022')
        self.chantier = _modele('installations', 'Installation').objects.create(
            company=self.company, client=self.client_crm, reference='CHT-EFF')

    def test_tickets(self):
        sav = _mod('apps.sav.notifications_client')
        ticket = _modele('sav', 'Ticket').objects.create(
            company=self.company, client=self.client_crm, reference='TKT-EFF')
        for cle in ('ticket_recu', 'ticket_planifie', 'ticket_resolu'):
            with self.subTest(cle=cle):
                wa, email = sav.build_ticket_transition_message(ticket, cle)
                self.assertEqual(wa, f'Texte société {cle}.')
                self.assertEqual(email['sujet'], f'Sujet société {cle}')
                self.assertEqual(email['corps'], f'Corps société {cle}.')

    def test_les_versions_arabe_et_anglaise(self):
        sav = _mod('apps.sav.notifications_client')
        MessageTemplate.objects.filter(
            company=self.company, cle='ticket_recu').update(
                corps_ar='Message arabe.', corps_en='English message.')
        EmailTemplate.objects.filter(
            company=self.company, cle='ticket_recu').update(
                sujet_ar='Sujet arabe', corps_ar='Courriel arabe.',
                sujet_en='English subject', corps_en='English email.')
        ticket = _modele('sav', 'Ticket').objects.create(
            company=self.company, client=self.client_crm, reference='TKT-AR')
        for langue, attendu in (
                ('ar', ('Message arabe.', 'Sujet arabe', 'Courriel arabe.')),
                ('en', ('English message.', 'English subject',
                        'English email.'))):
            with self.subTest(langue=langue):
                CompanyProfile.objects.filter(company=self.company).update(
                    langue_repli=langue)
                ticket.company = Company.objects.get(pk=self.company.pk)
                wa, email = sav.build_ticket_transition_message(
                    ticket, 'ticket_recu')
                self.assertEqual(
                    (wa, email['sujet'], email['corps']), attendu)

    def test_livraisons(self):
        avis = _mod('apps.installations.livraison_client_notify')
        livraison = _modele('installations', 'Livraison').objects.create(
            company=self.company, installation=self.chantier,
            reference='LIV-EFF')
        for statut, cle in avis.STATUT_TO_CLE.items():
            with self.subTest(cle=cle), AVEC_CLE:
                mail.outbox = []
                rendu = avis.notify_livraison_transition(livraison, statut)
                self.assertIn(f'Texte société {cle}.',
                              unquote(rendu['wa_draft_url']))
                self.assertEqual(
                    mail.outbox[0].subject, f'Sujet société {cle}')
                self.assertIn(f'Corps société {cle}.', mail.outbox[0].body)

    def test_rappel_de_rendez_vous(self):
        taches = _mod('apps.installations.tasks')
        passage = _modele('installations', 'Intervention').objects.create(
            company=self.company, installation=self.chantier,
            type_intervention='pose', technicien=self.user,
            date_prevue=GEL.date() + datetime.timedelta(days=1))
        with AVEC_CLE:
            mail.outbox = []
            self.assertEqual(taches._envoyer_email_client(passage), 1)
        self.assertEqual(mail.outbox[0].subject, 'Sujet société rappel_rdv')
        self.assertIn('Texte société rappel_rdv.', mail.outbox[0].body)

    def test_documents_relance_et_avant_echeance(self):
        envoi = _mod('apps.ventes.email_service')
        devis = LigneDevisFactory(
            devis=DevisFactory(company=self.company,
                               client=self.client_crm)).devis
        facture = _modele('facturation', 'Facture').objects.create(
            company=self.company, client=self.client_crm,
            reference='FAC-EFF-3', statut='emise', montant_ttc=Decimal('1200'))
        envois = {
            'devis': lambda: envoi.send_document_email(
                devis, attach_pdf=False),
            'facture': lambda: envoi.send_document_email(
                facture, attach_pdf=False),
            'relance': lambda: envoi.send_relance_email(facture),
            'pre_echeance': lambda: envoi.send_pre_echeance_email(facture),
        }
        for cle, envoyer in envois.items():
            with self.subTest(cle=cle), AVEC_CLE:
                trace = envoyer()
                self.assertEqual(trace.sujet, f'Sujet société {cle}')
                self.assertIn(f'Corps société {cle}.', trace.corps)

    def test_envoi_du_devis_depuis_la_fiche(self):
        devis = LigneDevisFactory(
            devis=DevisFactory(company=self.company,
                               client=self.client_crm)).devis
        api = APIClient()
        api.force_authenticate(self.user)
        with AVEC_CLE, patch(
                'apps.ventes.quote_engine.generate_premium_devis_pdf'), patch(
                'apps.ventes.utils.pdf.download_pdf', return_value=b'%PDF'):
            mail.outbox = []
            api.post(f'/api/django/ventes/devis/{devis.pk}/envoyer-email/',
                     {}, format='json')
        self.assertEqual(mail.outbox[0].subject, 'Sujet société envoi_devis')
        self.assertIn('Corps société envoi_devis.', mail.outbox[0].body)


@override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=False)
class NotificationsTests(_Gele):
    def test_preference_par_canal_et_par_evenement(self):
        services = _mod(NOTIF + 'services')
        pref = _modele('notifications', 'NotificationPreference')
        ouvert, autre = 'sav_ticket_opened', 'chantier_due'
        cas = (('in_app', ouvert), ('email', ouvert), ('push', ouvert))
        for rang, (canal, evenement) in enumerate(cas):
            for voulu in (False, True):
                user = _user(self.company, f'eff-pref-{rang}-{int(voulu)}')
                pref.objects.create(
                    company=self.company, user=user, event_type=evenement,
                    **{'in_app': True, 'email': False, 'push': False,
                       canal: voulu})
                with patch.object(services, '_dispatch_email') as email, \
                        patch.object(services, '_dispatch_webpush') as push, \
                        self.captureOnCommitCallbacks(execute=True):
                    ligne = services.notify(user, evenement, 'Ticket')
                rendu = {'in_app': ligne is not None, 'email': email.called,
                         'push': push.called}
                with self.subTest(canal=canal, voulu=voulu):
                    self.assertEqual(rendu[canal], voulu)
        for rang, (evenement, attendu) in enumerate(
                ((ouvert, None), (autre, True))):
            user = _user(self.company, f'eff-type-{rang}')
            pref.objects.create(company=self.company, user=user,
                                event_type=evenement, in_app=False)
            ligne = services.notify(user, ouvert, 'Ticket')
            self.assertEqual(ligne is not None, bool(attendu))

    def test_regle_de_routage(self):
        services = _mod(NOTIF + 'services')
        patron = get_user_model().objects.create_user(
            username='eff-patron', password='x', company=self.company,
            role_legacy='admin')
        vendeur = get_user_model().objects.create_user(
            username='eff-vendeur', password='x', company=self.company,
            role_legacy='normal')
        evenement = 'approval_requested'

        def destinataires():
            return set(services.resolve_recipients(self.company, evenement))

        defaut = destinataires()
        self.assertNotIn(vendeur, defaut)
        regle = _modele('notifications', 'NotificationRoutingRule').objects.create(
            company=self.company, event_type=evenement, target_user=vendeur)
        self.assertEqual(destinataires(), {vendeur})
        regle.enabled = False
        regle.save()
        self.assertEqual(destinataires(), defaut)
        regle.enabled, regle.event_type = True, 'chantier_due'
        regle.save()
        self.assertEqual(destinataires(), defaut)
        regle.event_type, regle.target_user = evenement, None
        for palier, attendu in (('admin', patron), ('normal', vendeur)):
            regle.target_role = palier
            regle.save()
            self.assertEqual(destinataires(), {attendu})
        metier = _modele('roles', 'Role').objects.create(
            company=self.company, nom='Magasinier', permissions=[])
        vendeur.role = metier
        vendeur.save()
        regle.target_role, regle.target_company_role = None, metier
        regle.save()
        self.assertEqual(destinataires(), {vendeur})

    def test_jours_ouvres_de_la_societe(self):
        calendrier = _mod(NOTIF + 'calendar_utils')
        reglage = _modele('notifications', 'WorkingHoursConfig')
        vendredi = datetime.date(2026, 9, 25)
        for masque, jour in ((31, 28), (63, 26)):
            reglage.objects.update_or_create(
                company=self.company, defaults={'working_days': masque})
            self.assertEqual(
                calendrier.ajouter_jours_ouvres(vendredi, 1, self.company),
                datetime.date(2026, 9, jour))

    def test_seuil_d_escalade_des_approbations(self):
        services = _mod(NOTIF + 'services')
        get_user_model().objects.create_user(
            username='eff-admin', password='x', company=self.company,
            role_legacy='admin')
        reglage = _modele('notifications', 'ApprovalReminderConfig')
        regle = _modele('automation', 'AutomationRule').objects.create(
            company=self.company, nom='eff', trigger_type='devis_accepted',
            action_type='send_email', requires_approval=True)
        etat = _mod(NOTIF + 'selectors').escalade_state_pour
        for seuil, palier in ((20, 'relance'), (3, 'escalade')):
            reglage.objects.update_or_create(
                company=self.company,
                defaults={'relance_days': 1, 'escalade_days': seuil})
            demande = _modele('automation', 'AutomationApproval').objects.create(
                company=self.company, rule=regle)
            services.sweep_approval_reminders(
                self.company,
                today=GEL.date() + datetime.timedelta(days=14))
            self.assertEqual(etat(demande)[0], palier)


@override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=False)
class AlerteKpiTests(_Gele):
    def setUp(self):
        super().setUp()
        _modele('stock', 'Produit').objects.create(
            company=self.company, nom='Panneau', sku='EFF-1',
            prix_vente=Decimal('1000'), quantite_stock=10)

    def _evaluer(self, **champs):
        alerte = _modele('reporting', 'KpiAlerte').objects.create(
            company=self.company, **{'kpi': 'valeur_stock_totale',
                                     'operateur': 'sup',
                                     'seuil': Decimal('5000'), **champs})
        evaluateur = _mod('apps.reporting.kpi_alertes')
        return alerte, evaluateur.evaluate_kpi_alerte(alerte)

    def test_indicateur_operateur_et_seuil(self):
        for champs, franchi in (
                ({}, True), ({'kpi': 'encours_echu_total'}, False),
                ({'operateur': 'inf'}, False),
                ({'seuil': Decimal('20000')}, False)):
            with self.subTest(**champs):
                self.assertEqual(self._evaluer(**champs)[1][1], franchi)

    def test_destinataires(self):
        lignes = _modele('notifications', 'Notification').objects
        choisi = _user(self.company, 'eff-choisi')
        patron = get_user_model().objects.create_user(
            username='eff-kpi-patron', password='x', company=self.company,
            role_legacy='admin')
        alerte, _ = self._evaluer(destinataire_role='admin')
        self.assertEqual(
            list(lignes.values_list('recipient', flat=True)), [patron.pk])
        lignes.all().delete()
        alerte.destinataire_role, alerte.deja_notifie = '', False
        alerte.save()
        alerte.destinataires_utilisateurs.add(choisi)
        _mod('apps.reporting.kpi_alertes').evaluate_kpi_alerte(alerte)
        self.assertEqual(
            list(lignes.values_list('recipient', flat=True)), [choisi.pk])

    def test_metrique_choisie(self):
        client = ClientFactory(company=self.company)
        _modele('sav', 'ContratMaintenance').objects.create(
            company=self.company, client=client, periodicite='annuel',
            date_debut=datetime.date(2026, 1, 1), prix=Decimal('12000'))
        definitions = _modele('semantic', 'MetricDefinition').objects
        for cle, formule, attendu in (
                ('mois', 'annuel / 12', 1000), ('an', 'annuel', 12000)):
            definition = definitions.create(
                company=self.company, cle=cle, libelle=cle,
                dataset='sav_contrats', unite='mad', filtres={'actif': True},
                mesure={'formula': formule, 'aggregates': [
                    {'alias': 'annuel', 'fn': 'sum',
                     'field': 'valeur_annuelle'}]})
            _, (valeur, _, _) = self._evaluer(
                source='metrique', kpi='', metric_definition=definition)
            self.assertEqual(valeur, Decimal(attendu))


class DeclencheursTests(_Gele):
    def _regle(self, declencheur, config):
        return _modele('automation', 'AutomationRule').objects.create(
            company=self.company, nom='eff', trigger_type=declencheur,
            trigger_config=config, action_type='create_activity',
            action_config={'body': 'suivi'})

    def _parti(self, regle):
        return _modele('automation', 'AutomationRun').objects.filter(
            rule=regle).exists()

    def test_declencheur_action_et_ordre(self):
        """Le déclencheur choisit quand, l'ordre qui passe d'abord, l'action
        ce qui est fait (le dernier passage gagne sur l'étape écrite)."""
        moteur = _mod('apps.automation.engine')
        fiche = _lead(self.company, owner=self.user, stage='NEW', priorite='normale')
        regles = [self._regle('lead_stage_change', {}) for _ in range(2)]
        muette = self._regle('devis_accepted', {})
        for (regle, valeur) in zip(regles, ('haute', 'basse')):
            regle.action_type = 'set_field'
            regle.action_config = {'field': 'priorite', 'value': valeur}
            regle.save()
        for ordres, attendu in (((1, 2), 'basse'), ((2, 1), 'haute')):
            for regle, ordre in zip(regles, ordres):
                regle.ordre = ordre
                regle.save()
            moteur.evaluate('lead_stage_change', fiche, self.company, context={})
            fiche.refresh_from_db()
            self.assertEqual(fiche.priorite, attendu)
        self.assertFalse(self._parti(muette))
        for regle in regles:  # une autre action : le champ ne bouge plus
            regle.action_type, regle.action_config = 'create_activity', {'body': 'x'}
            regle.save()
        type(fiche).objects.filter(pk=fiche.pk).update(priorite='normale')
        fiche.refresh_from_db()
        moteur.evaluate('lead_stage_change', fiche, self.company, context={})
        fiche.refresh_from_db()
        self.assertEqual(fiche.priorite, 'normale')

    def test_conditions_du_declencheur(self):
        moteur = _mod('apps.automation.engine')
        fiche = _lead(self.company, owner=self.user, stage='NEW')
        fiche.statut = 'pose'
        contexte = {'new_stage': 'NEW', 'field': 'statut', 'new_value': 'clos',
                    'object_code': 'visite'}
        cas = (
            ('lead_stage_change', 'stage', 'NEW', 'SIGNED'),
            ('chantier_status', 'statut', 'pose', 'annule'),
            ('record_state_change', 'model', 'crm.lead', 'sav.ticket'),
            ('record_state_change', 'field', 'statut', 'priorite'),
            ('record_state_change', 'value', 'clos', 'ouvert'),
            ('record_state_change', 'conditions',
             {'field': 'new_value', 'operator': 'eq', 'value': 'clos'},
             {'field': 'new_value', 'operator': 'eq', 'value': 'ouvert'}),
            ('custom_record_saved', 'object_code', 'visite', 'autre'),
        )
        for declencheur, cle, bon, mauvais in cas:
            for valeur, attendu in ((bon, True), (mauvais, False)):
                regle = self._regle(declencheur, {cle: valeur})
                moteur.evaluate(declencheur, fiche, self.company,
                                context=dict(contexte))
                with self.subTest(declencheur=declencheur, cle=cle,
                                  attendu=attendu):
                    self.assertEqual(self._parti(regle), attendu)
                regle.enabled = False
                regle.save()

    def test_echeance_de_champ(self):
        balayage = _mod('apps.automation.beat_tasks')
        jour = GEL.date()
        _lead(self.company, owner=self.user,
              relance_date=jour + datetime.timedelta(days=3))
        bon = {'model': 'crm.lead', 'champ': 'relance_date',
               'offset_jours': -3}
        for change, attendu in (
                ({}, True), ({'offset_jours': -5}, False),
                ({'champ': 'date_validite'}, False),
                ({'model': 'ventes.devis'}, False)):
            regle = self._regle('date_echeance_champ', {**bon, **change})
            balayage._trigger_date_echeance_champ(self.company)
            with self.subTest(**change):
                self.assertEqual(self._parti(regle), attendu)
