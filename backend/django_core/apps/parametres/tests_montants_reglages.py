"""Réglages d'argent de la société : qui les lit, qui les écrit.

Règle : ``core.texte_libre.voit_montants_vente`` (``ventes_voir`` ET
``prix_vente_voir``) ; la commission et la récompense de parrainage, à
l'administrateur seul (ACHT1920), le prix cible aussi (D-CHL5-67 : le Commercial
garde la remise maximale et le seuil d'accord). Sans ce droit les clés d'argent sont ABSENTES de
``GET /parametres/``, de l'export de configuration et des réponses d'écriture ;
envoyées quand même, elles ne sont pas écrites et la réponse le dit."""
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.automation.models import ActionType, AutomationRule, TriggerType
from apps.parametres.models_company import CompanyProfile
from apps.parametres.montants_reglages import (
    CHAMPS_ADMINISTRATEUR, CHAMPS_ARGENT, CHAMPS_COMMISSION, CLES_ARGENT_REGLE,
    VALEUR_RESERVEE, ecarter, montants_visibles, retirer,
)
from apps.parametres.serializers_company import CompanyProfileSerializer
from apps.parametres.serializers_tariff import TariffSettingsSerializer
from apps.parametres.views_config import PROFILE_CONFIG_FIELDS
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_PERMISSIONS, COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS,
    DIRECTEUR_PERMISSIONS, TECHNICIEN_PERMISSIONS, TECHNICIEN_RESP_PERMISSIONS,
)
from authentication.models import Company
from core import texte_libre

User = get_user_model()
BASE = '/api/django/parametres/'

#: Champs qui ne disent aucun montant réservé, avec la raison par groupe.
NON_ARGENT = {
    'technique, sans valeur métier':
        'id company updated_at logo_key signature_key plan nb_sieges_max '
        'essai_expire_le',
    "identité et coordonnées, imprimées sur les documents remis au client":
        'nom adresse email telephone siret tva_intra ice identifiant_fiscal '
        'rc patente cnss rib banque capital_social forme_juridique site_web '
        'lien_avis_google instructions_paiement conditions_generales '
        'couleur_principale nif_cif adresse_provincia '
        'adresse_comunidad_autonoma adresse_rue adresse_code_postal '
        'adresse_ville adresse_pays numero_declaration_cndp',
    'échéancier en %, imprimé sur le devis : aucun montant':
        'payment_terms quote_validity_days',
    'taux de TVA : la loi':
        'tva_standard tva_panneaux',
    'tarif public et repères énergie sourcés':
        'onee_tarif_kwh reperes_energie_agricole',
    'réglages techniques, recette et réglementaire':
        'productible_kwh_kwc rendement_global agricole_pump_hours '
        'agricole_part_debit_forage_pct agricole_marge_cable_descente_m '
        'agricole_salissure_supp_pct seuil_regime_declaration_kwc '
        'seuil_regime_anre_kwc recette_pompage_ecart_max_pct '
        'recette_ecart_pmax_pct recette_echantillon_iv_pct '
        'recette_pr_seuil_interne recette_isolement_min_mohm '
        'facteur_co2_reseau_g_kwh facteur_co2_reseau_source '
        'facteur_co2_reseau_date garantie_production_autorisee '
        'garantie_production_validation overage_seuil_pct',
    'délais, horaires, compteurs':
        'delai_visite_technique delai_installation heure_depart_depot '
        'delai_intervention_suivi_heures delai_reception_definitive_mois '
        'lead_sla_hours lead_sla_deassign_hours message_heure_debut '
        'appel_heure_debut appel_heure_fin vendredi_pause_debut '
        'vendredi_pause_fin ramadan_debut ramadan_fin ramadan_appel_debut '
        'ramadan_appel_fin premier_contact_objectif_min '
        'premier_contact_alerte_min premier_contact_escalade_min '
        'rappel_pre_echeance_jours envois_client_coupes credit_hold_retard_jours '
        'jours_alerte_peremption rto_annonce_heures audit_retention_days '
        'dormant_days round_robin_plafond_leads_ouverts seuil_mql '
        'pression_marketing_max_par_contact pression_marketing_periode_jours '
        'sunset_fenetre_jours seuil_approbation_envoi_masse',
    'interrupteurs et choix de parcours, sans montant':
        'responsable_defaut_leads responsable_leads_pro '
        'round_robin_leads_actif salles_vente_actif apporteurs_actif '
        'default_installer doc_prefixes doc_numbering '
        'securite_obligatoire_avant_demarrage referral_enabled '
        'dgi_export_actif dgi_transmission_actif dgi_transmission_provider '
        'reserver_stock_bc ocr_serie_provider transcription_provider '
        'photo_qa_provider devis_auto_depuis_tunnel revue_factures_active '
        'factures_immuables credit_hold_actif '
        'exiger_acompte_avant_planification mode_garde_habilitation '
        'methode_reservation_stock double_optin_actif stock_lots_series_actif '
        'stock_colisage_actif stock_scan_actif comptabilite_auto_ecritures '
        'signature_client_obligatoire',
    'devise, langue, fuseau':
        'devise_defaut devise_tenant fuseau_horaire timezone_affichage '
        'langue_repli langue_interface_verrouillee',
    'sécurité des comptes':
        'password_min_length password_require_complexity lockout_max_attempts '
        'lockout_duration_minutes password_expiry_days session_absolute_hours '
        'session_idle_minutes max_concurrent_sessions step_up_actions '
        'allow_device_trust login_banner_text',
}

#: Clés servies par le sérialiseur sans être des champs du modèle : libellés,
#: booléens, échéancier en %, barème ONEE et seuils réglementaires publics.
DERIVES_NON_ARGENT = {
    'drapeaux_parcours', 'logo_url', 'signature_url',
    'responsable_defaut_leads_nom', 'default_installer_nom',
    'benchmarking_opt_in', 'seuils_sources', 'payment_terms_effectifs',
    'bareme_effectif',
}


#: ACHT1920 (fondateur, 26/12/2026) — les quatre réglages de prix que le
#: Commercial GARDE : remise maximale, seuil d'accord, bande de prix au kWc,
#: taux horaire SAV. Écrits ici en toutes lettres : la liste ne suit pas le code.
QUATRE_DU_COMMERCIAL = {
    'remise_max_pct', 'discount_approval_threshold', 'bande_prix_kwc_ci', 'taux_horaire_sav'}
COMMISSION = {'commission_mode', 'commission_valeur', 'referral_reward'}


def _requete(codes):
    return SimpleNamespace(user=SimpleNamespace(
        is_authenticated=True, is_superuser=False, role_id=1, pk=1,
        is_admin_role='roles_gerer' in codes,
        role=SimpleNamespace(permissions=list(codes))))


class ClassementSansBaseTests(SimpleTestCase):
    def test_tout_champ_du_profil_est_classe(self):
        """Un champ ajouté au modèle doit être rangé dans ``CHAMPS_ARGENT`` ou
        dans ``NON_ARGENT`` : un réglage d'argent oublié serait servi à tous."""
        non_argent = [c for noms in NON_ARGENT.values() for c in noms.split()]
        self.assertEqual(len(non_argent), len(set(non_argent)), 'doublon')
        self.assertEqual(CHAMPS_ARGENT & set(non_argent), set())
        modele = {f.name for f in CompanyProfile._meta.concrete_fields}
        classes = CHAMPS_ARGENT | set(non_argent)
        self.assertEqual(modele - classes, set(), 'champs à classer')
        self.assertEqual(classes - modele, set(), 'champs disparus du modèle')

    def test_toute_cle_servie_est_classee(self):
        modele = {f.name for f in CompanyProfile._meta.concrete_fields}
        servies = set(CompanyProfileSerializer().fields)
        self.assertEqual(servies - modele, DERIVES_NON_ARGENT)
        self.assertEqual(set(PROFILE_CONFIG_FIELDS) - modele, set())

    def test_une_vue_sans_requete_reste_masquee(self):
        """Le lecteur vient alors de la requête du fil en cours."""
        fil = 'core.audit_registry.current_request'
        with mock.patch(fil, return_value=_requete(TECHNICIEN_PERMISSIONS)):
            self.assertFalse(montants_visibles())
            self.assertEqual(retirer({'remise_max_pct': 5, 'nom': 'X'}),
                             {'nom': 'X'})
        with mock.patch(fil, return_value=SimpleNamespace(user=None)):
            self.assertFalse(montants_visibles())
        with mock.patch(fil, return_value=_requete(DIRECTEUR_PERMISSIONS)):
            self.assertTrue(montants_visibles())
        with mock.patch(fil, return_value=None):
            self.assertTrue(montants_visibles())

    def test_les_deux_codes_sont_exiges(self):
        for codes, attendu in ((['ventes_voir'], False),
                               (['prix_vente_voir'], False),
                               (['ventes_voir', 'prix_vente_voir'], True)):
            self.assertIs(montants_visibles(_requete(codes)), attendu, codes)

    def test_commission_a_l_administrateur_seul(self):
        """ACHT1920 — qui voit les prix sans être administrateur lit la remise
        maximale, jamais la commission, et ne l'écrit pas. ROUGE sans la
        correction : le Commercial la recevait."""
        profil = {'remise_max_pct': 5, 'commission_mode': 'pct_devis',
                  'commission_valeur': 3, 'referral_reward': 500}
        self.assertEqual(set(profil) & CHAMPS_COMMISSION, CHAMPS_COMMISSION)
        for codes in (COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS):
            requete = _requete(codes)
            self.assertEqual(retirer(dict(profil), requete), {'remise_max_pct': 5})
            self.assertEqual(ecarter(profil, requete), {'remise_max_pct': 5})
            self.assertEqual({i['champ'] for i in texte_libre.ignores(requete)}, CHAMPS_COMMISSION)
        directeur = _requete(DIRECTEUR_PERMISSIONS)
        self.assertEqual(retirer(dict(profil), directeur), profil)
        self.assertEqual(ecarter(profil, directeur), profil)
        # Une vue qui oublie sa requête : celle du fil en cours fait foi.
        with mock.patch('core.audit_registry.current_request',
                        return_value=_requete(COMMERCIAL_PERMISSIONS)):
            self.assertEqual(retirer(dict(profil)), {'remise_max_pct': 5})

    def test_acht1920_quatre_reglages_au_commercial_aucun_au_technicien(self):
        """Décision du 26/12/2026 — le Commercial garde les quatre, jamais la
        commission ; le Technicien n'en reçoit aucun ; la Tarification n'en
        porte aucun, pour personne."""
        suivis = QUATRE_DU_COMMERCIAL | COMMISSION
        for codes, attendu in (
                (COMMERCIAL_PERMISSIONS, QUATRE_DU_COMMERCIAL),
                (COMMERCIAL_RESP_PERMISSIONS, QUATRE_DU_COMMERCIAL),
                (TECHNICIEN_PERMISSIONS, set()), (TECHNICIEN_RESP_PERMISSIONS, set()),
                (DIRECTEUR_PERMISSIONS, suivis)):
            with self.subTest(codes=len(codes), attendu=len(attendu)):
                self.assertEqual(
                    set(retirer(dict.fromkeys(suivis, 1), _requete(codes))), attendu)
        self.assertEqual(set(TariffSettingsSerializer().fields) & CHAMPS_ARGENT, set())

    def test_prix_cible_a_l_administrateur_seul(self):
        """D-CHL5-67 — les commerciaux gardent la remise maximale et le seuil
        d'accord, sans le prix cible."""
        profil = {'prix_cible_kwc_defaut': 9876, 'remise_max_pct': 5,
                  'discount_approval_threshold': 6}
        garde = {'remise_max_pct': 5, 'discount_approval_threshold': 6}
        for codes in (COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS):
            requete = _requete(codes)
            self.assertEqual(retirer(dict(profil), requete), garde)
            self.assertEqual(ecarter(profil, requete), garde)
        self.assertEqual(retirer(dict(profil), _requete(DIRECTEUR_PERMISSIONS)), profil)

    def test_reglages_voisins_sans_montant_pour_les_techniciens(self):
        """D-CHL5-69 — le seuil d'une règle et l'escompte d'une condition de
        paiement ne sont plus SERVIS sans le droit des montants."""
        from apps.automation.serializers import AutomationRuleSerializer
        from apps.parametres.models_payment_terms import ConditionPaiement
        from apps.parametres.serializers_referentiels import ConditionPaiementSerializer
        cas = (
            (AutomationRuleSerializer, 'approval_threshold', 'requires_approval',
             AutomationRule(nom='R', approval_threshold=8)),
            (ConditionPaiementSerializer, 'escompte_pct', 'libelle',
             ConditionPaiement(libelle='30 jours', escompte_pct=2)))
        for serialiseur, cle, gardee, objet in cas:
            for codes, vue in ((TECHNICIEN_PERMISSIONS, False), (TECHNICIEN_RESP_PERMISSIONS, False),
                               (COMMERCIAL_PERMISSIONS, True), (DIRECTEUR_PERMISSIONS, True)):
                with self.subTest(cle=cle, vue=vue):
                    data = serialiseur(objet, context={'request': _requete(codes)}).data
                    self.assertEqual(cle in data, vue)
                    self.assertIn(gardee, data)

    def test_ecriture_ecartee_et_dite(self):
        requete = _requete(['parametres_modifier', 'users_voir'])
        envoi = {'nom': 'X', 'remise_max_pct': None, 'commission_mode': 'off'}
        self.assertEqual(ecarter(envoi, requete), {'nom': 'X'})
        self.assertEqual(len(envoi), 3, "le corps d'origine reste intact")
        self.assertEqual(texte_libre.ignores(requete), [
            {'champ': 'commission_mode', 'motif': texte_libre.MOTIF_RESERVE},
            {'champ': 'remise_max_pct', 'motif': texte_libre.MOTIF_RESERVE}])

    def test_journal_commission_et_prix_cible_au_directeur_seul(self):
        """Le changement se lit par tous, ses valeurs par le Directeur seul,
        dans les trois lectures du journal ; la ligne n'est pas modifiée."""
        from django.contrib.contenttypes.models import ContentType

        from apps.audit.models import AuditLog
        from apps.audit.serializers import AuditLogSerializer
        from apps.parametres.models import SettingsAuditLog
        from apps.parametres.serializers_audit import SettingsAuditLogSerializer
        from apps.reporting.insights import _resume_reglage
        profil = ContentType(app_label='parametres', model='companyprofile')
        lecteurs = ((_requete(DIRECTEUR_PERMISSIONS), True), (_requete(ADMIN_PERMISSIONS), False),
                    (None, False))
        for champ in sorted(CHAMPS_ADMINISTRATEUR) + ['nom']:
            reglage = SettingsAuditLog(
                section='entreprise', field=champ, field_label='Réglage',
                old_value='7311', new_value='7322')
            entree = AuditLog(changes=[{'field': champ, 'old': '7311', 'new': '7322'}])
            entree._state.fields_cache['content_type'] = profil
            for requete, directeur in lecteurs:
                lisible = directeur or champ == 'nom'
                with self.subTest(champ=champ, directeur=directeur, requete=bool(requete)):
                    contexte = {'request': requete}
                    ligne = SettingsAuditLogSerializer(reglage, context=contexte).data
                    self.assertEqual(ligne['field'], champ)
                    self.assertEqual(
                        (ligne['old_value'], ligne['new_value']),
                        ('7311', '7322') if lisible else (VALEUR_RESERVEE,) * 2)
                    for texte in (
                            _resume_reglage(reglage, getattr(requete, 'user', None)),
                            AuditLogSerializer(context=contexte).get_detail(entree)):
                        self.assertEqual('7311' in texte and '7322' in texte, lisible, texte)
                        self.assertEqual(VALEUR_RESERVEE in texte, not lisible, texte)
            self.assertEqual((reglage.old_value, reglage.new_value), ('7311', '7322'))


#: profil -> (droits, voit les montants, statut de l'export de configuration)
PROFILS = {
    'Directeur': (DIRECTEUR_PERMISSIONS, True, 200),
    'Commercial responsable': (COMMERCIAL_RESP_PERMISSIONS, True, 200),
    'Commercial': (COMMERCIAL_PERMISSIONS, True, 403),
    'Technicien responsable': (TECHNICIEN_RESP_PERMISSIONS, False, 200),
    'Technicien': (TECHNICIEN_PERMISSIONS, False, 403),
}
#: ACHT1920, D-CHL5-67 — commission et prix cible : l'administrateur
#: (``roles_gerer``) seul.
ADMINISTRATEURS = {'Directeur'}


def _lisibles(nom, voit):
    if not voit:
        return set()
    return CHAMPS_ARGENT if nom in ADMINISTRATEURS else CHAMPS_ARGENT - CHAMPS_ADMINISTRATEUR


#: Rôle personnalisé : écrit les réglages, ne voit pas les montants.
SECRETAIRE = ['parametres_voir', 'parametres_modifier', 'users_voir']

VALEURS = {
    'prix_cible_kwc_defaut': Decimal('9876.00'),
    'remise_max_pct': Decimal('7.00'),
    'discount_approval_threshold': Decimal('6.00'),
    'commission_mode': 'pct_devis',
    'commission_valeur': Decimal('3.00'),
    'referral_reward': Decimal('500.00'),
    'tolerance_ecart_reglement': Decimal('4.00'),
}


class ReglagesArgentParLaRouteTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='Réglages argent', slug='reglages-argent')
        self.apis = {nom: self._api(i, nom, codes) for i, (nom, (codes, _, _))
                     in enumerate(PROFILS.items())}
        self.apis['Secrétaire'] = self._api(99, 'Secrétaire', SECRETAIRE, False)
        self.profil = CompanyProfile.get(company=self.company)
        for champ, valeur in VALEURS.items():
            setattr(self.profil, champ, valeur)
        self.profil.save()
        self.regle = AutomationRule.objects.create(
            company=self.company, nom='Remise à valider',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE,
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'À valider'},
            requires_approval=True, approval_threshold=Decimal('8.00'))

    def _api(self, i, nom, codes, systeme=True):
        role = Role.objects.create(company=self.company, nom=nom,
                                   permissions=list(codes), est_systeme=systeme)
        user = User.objects.create_user(
            username=f'reglages_argent_{i}', password='x', role=role,
            company=self.company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _verifier_intact(self):
        self.profil.refresh_from_db()
        for champ, valeur in VALEURS.items():
            self.assertEqual(getattr(self.profil, champ), valeur, champ)

    def test_lecture_du_profil(self):
        for nom, (_, voit, _) in PROFILS.items():
            with self.subTest(profil=nom):
                r = self.apis[nom].get(BASE)
                self.assertEqual(r.status_code, 200, r.content)
                self.assertEqual(CHAMPS_ARGENT & set(r.data), _lisibles(nom, voit))
                # Les écrans de tous les rôles gardent leurs réglages.
                for cle in ('nom', 'fuseau_horaire', 'devise_tenant',
                            'stock_scan_actif', 'payment_terms_effectifs',
                            'referral_enabled', 'tva_standard'):
                    self.assertIn(cle, r.data)
                self.assertEqual('9876.00' in r.content.decode(), nom in ADMINISTRATEURS)

    def test_acht1920_par_role_profil_tarifs_et_export(self):
        """Profil, tarifs, export de configuration : le Commercial reçoit les
        quatre réglages de prix et jamais la commission ; le Technicien, rien."""
        suivis = QUATRE_DU_COMMERCIAL | COMMISSION
        attendus = {'Directeur': suivis, 'Commercial responsable': QUATRE_DU_COMMERCIAL,
                    'Commercial': QUATRE_DU_COMMERCIAL,
                    'Technicien responsable': set(), 'Technicien': set()}
        for nom, attendu in attendus.items():
            with self.subTest(profil=nom):
                api = self.apis[nom]
                r = api.get(BASE)
                self.assertEqual(r.status_code, 200, r.content)
                self.assertEqual(suivis & set(r.data), attendu)
                r = api.get(f'{BASE}tarification/')
                self.assertEqual(r.status_code, 200, r.content)
                self.assertEqual(CHAMPS_ARGENT & set(r.data), set())
                r = api.get(f'{BASE}config-export/')
                self.assertEqual(r.status_code, PROFILS[nom][2], r.content)
                if r.status_code == 200:
                    self.assertEqual(suivis & set(r.data['profile']),
                                     attendu & set(PROFILE_CONFIG_FIELDS))

    def test_journal_par_les_routes(self):
        from django.contrib.contenttypes.models import ContentType

        from apps.audit.models import AuditLog
        from apps.parametres.models import SettingsAuditLog
        self.apis['Administrateur'] = self._api(
            98, 'Administrateur', [*ADMIN_PERMISSIONS, 'journal_activite_voir'])
        SettingsAuditLog.objects.create(
            company=self.company, section='entreprise', field='commission_valeur',
            field_label='Commission', old_value='7311', new_value='7322')
        AuditLog.objects.create(
            company=self.company, action=AuditLog.Action.UPDATE,
            content_type=ContentType.objects.get_for_model(CompanyProfile),
            object_id=str(self.profil.pk),
            changes=[{'field': 'commission_valeur', 'old': '7311', 'new': '7322'}])
        objet = f'/api/django/audit/objets/parametres.companyprofile/{self.profil.pk}/'
        for url in (f'{BASE}audit/', '/api/django/reporting/insights/audit-log/?type=parametres',
                    '/api/django/audit/entries/', f'{objet}history/', f'{objet}as-of/'):
            for nom in ('Directeur', 'Administrateur'):
                with self.subTest(url=url, profil=nom):
                    r = self.apis[nom].get(url)
                    self.assertEqual(r.status_code, 200, r.content)
                    texte = r.content.decode()
                    self.assertEqual('7322' in texte, nom == 'Directeur')
                    self.assertEqual(VALEUR_RESERVEE in texte, nom != 'Directeur')

    def test_export_de_configuration(self):
        for nom, (_, voit, statut) in PROFILS.items():
            with self.subTest(profil=nom):
                r = self.apis[nom].get(f'{BASE}config-export/')
                self.assertEqual(r.status_code, statut, r.content)
                if statut != 200:
                    continue
                self.assertEqual(
                    CHAMPS_ARGENT & set(r.data['profile']),
                    _lisibles(nom, voit) & set(PROFILE_CONFIG_FIELDS))
                self.assertIn('quote_validity_days', r.data['profile'])
                regle, = r.data['automation_rules']
                self.assertEqual(CLES_ARGENT_REGLE & set(regle),
                                 CLES_ARGENT_REGLE if voit else set())
                self.assertTrue(regle['requires_approval'])
                self.assertEqual(regle['action_config'], {'body': 'À valider'})

    def test_reglages_voisins_par_la_route(self):
        """D-CHL5-69 — variantes, seuil d'une règle, escompte : la clé est
        absente (« réservé ») pour qui ne voit pas les montants."""
        from apps.parametres.models_payment_terms import ConditionPaiement
        ConditionPaiement.objects.create(
            company=self.company, libelle='30 jours', escompte_pct=Decimal('2.00'))
        for nom, (_, voit, _) in PROFILS.items():
            for route, cle in (
                    ('/api/django/ventes/devis/variante-config/', 'variante_pct'),
                    (f'/api/django/automation/rules/{self.regle.pk}/', 'approval_threshold'),
                    (f'{BASE}conditions-paiement/', 'escompte_pct')):
                with self.subTest(profil=nom, cle=cle):
                    r = self.apis[nom].get(route)
                    if r.status_code == 403:
                        continue  # la route entière est fermée à ce profil
                    self.assertEqual(r.status_code, 200, r.content)
                    self.assertEqual(f'"{cle}"' in r.content.decode(), voit)

    def test_ecriture_sans_le_droit_des_montants(self):
        api = self.apis['Secrétaire']
        vide = {champ: None for champ in CHAMPS_ARGENT}
        for methode in ('patch', 'put'):
            with self.subTest(methode=methode):
                r = getattr(api, methode)(
                    f'{BASE}update/',
                    {**vide, 'nom': 'Société', 'telephone': f'06-{methode}'},
                    format='json')
                self.assertEqual(r.status_code, 200, r.content)
                self.assertEqual(CHAMPS_ARGENT & set(r.data), set())
                self.assertEqual(
                    r.data['champs_ignores'],
                    [{'champ': c, 'motif': texte_libre.MOTIF_RESERVE}
                     for c in sorted(CHAMPS_ARGENT)])
                self._verifier_intact()
                self.assertEqual(self.profil.telephone, f'06-{methode}')

    def test_ecriture_ordinaire_ne_touche_pas_les_montants(self):
        r = self.apis['Secrétaire'].patch(
            f'{BASE}update/', {'telephone': '0600'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertNotIn('champs_ignores', r.data)
        self._verifier_intact()

    def test_le_directeur_ecrit_les_montants(self):
        r = self.apis['Directeur'].patch(
            f'{BASE}update/', {'remise_max_pct': '12.00'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertNotIn('champs_ignores', r.data)
        self.assertEqual(Decimal(str(r.data['remise_max_pct'])), Decimal('12'))
        self.profil.refresh_from_db()
        self.assertEqual(self.profil.remise_max_pct, Decimal('12.00'))

    def test_les_techniciens_n_ecrivent_pas(self):
        for nom in ('Technicien responsable', 'Technicien'):
            r = self.apis[nom].patch(
                f'{BASE}update/', {'remise_max_pct': '1'}, format='json')
            self.assertEqual(r.status_code, 403, nom)
        self._verifier_intact()

    def test_suppression_du_logo_sans_montant(self):
        r = self.apis['Secrétaire'].delete(f'{BASE}delete-logo/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(CHAMPS_ARGENT & set(r.data), set())

    def test_import_en_ecrasement_d_un_export_sans_montants(self):
        """L'export d'un Technicien responsable, réimporté en écrasement par
        le Directeur, n'efface ni un réglage ni le seuil d'une règle."""
        bundle = self.apis['Technicien responsable'].get(
            f'{BASE}config-export/').json()
        r = self.apis['Directeur'].post(
            f'{BASE}config-import/?mode=overwrite', bundle, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['automation_rules']['updated'], 1)
        self._verifier_intact()
        self.regle.refresh_from_db()
        self.assertEqual(self.regle.approval_threshold, Decimal('8.00'))
        self.assertTrue(self.regle.requires_approval)
