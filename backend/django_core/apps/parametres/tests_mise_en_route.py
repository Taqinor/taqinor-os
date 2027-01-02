"""Première mise en route : une règle décidée par le fondateur (02/01/2027), un test."""
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.parametres.models import SettingsAuditLog
from apps.parametres.models_company import CompanyProfile
from apps.parametres.retention import purge_company_audit
from apps.parametres.selectors import manques_du_devis
from authentication.models import Company

URL = '/api/django/parametres/mise-en-route/'
ECHANTILLON = Path(__file__).parent / 'contract_samples' / 'mise_en_route.json'
REMPLI = {
    'nom': 'Société Essai', 'adresse': '1 rue Essai', 'telephone': '0600000000',
    'email': 'contact@example.com', 'ice': '000000000000000',
    'identifiant_fiscal': '00000000', 'rc': '1', 'patente': '1',
    'forme_juridique': 'SARL', 'capital_social': '100 000,00 MAD',
    'logo_key': 'logos/essai.png', 'rib': '000000000000000000000000',
    'banque': 'Banque Essai',
}


class MiseEnRouteTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Neuve', slug='neuve')
        self.directeur = self._compte('admin')

    def _compte(self, role, company=None):
        company = company or self.company
        return get_user_model().objects.create_user(
            username=f'{role}-{company.slug}', password='x', company=company,
            role_legacy=role)

    def _api(self, compte=None):
        api = APIClient()
        api.force_authenticate(compte or self.directeur)
        return api

    def _regler(self, **valeurs):
        profil = CompanyProfile.get(company=self.company)
        for champ, valeur in valeurs.items():
            setattr(profil, champ, valeur)
        profil.save()

    def _statuts(self):
        reponse = self._api().get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.corps = reponse.data
        return {e['cle']: e['statut'] for e in reponse.data['etapes']}

    def _confirmer(self, cle):
        return self._api().post(URL, {'etape': cle}, format='json')

    def test_societe_neuve_huit_etapes_dans_l_ordre(self):
        statuts = self._statuts()
        self.assertEqual(list(statuts), [
            'identite', 'mentions', 'logo', 'tva', 'rib', 'numerotation',
            'textes', 'envoi_emails'])
        self.assertEqual([e['numero'] for e in self.corps['etapes']],
                         list(range(1, 9)))
        self.assertFalse(self.corps['terminee'])
        self.assertEqual(
            {c for c, s in statuts.items() if s == 'a_faire'},
            {'identite', 'mentions', 'logo', 'tva', 'rib', 'numerotation'})
        exemple = json.loads(ECHANTILLON.read_text(encoding='utf-8'))
        self.assertEqual(
            json.loads(json.dumps(self.corps)), exemple['exemple'])

    def test_finie_quand_les_six_premieres_sont_remplies_ou_confirmees(self):
        self._regler(**REMPLI)
        self._statuts()
        self.assertFalse(self.corps['terminee'])
        self.assertFalse(self._confirmer('tva').data['terminee'])
        self.assertTrue(self._confirmer('numerotation').data['terminee'])

    def test_un_taux_ou_un_prefixe_choisi_vaut_reponse(self):
        self._regler(tva_standard=14, doc_prefixes={'devis': 'OFF'})
        statuts = self._statuts()
        self.assertEqual(statuts['tva'], 'remplie')
        self.assertEqual(statuts['numerotation'], 'remplie')

    def test_logo_rib_telephone_et_email_se_passent(self):
        self._regler(**{**REMPLI, 'logo_key': '', 'rib': '', 'telephone': '',
                        'email': '', 'tva_standard': 14,
                        'doc_prefixes': {'devis': 'OFF'}})
        for cle in ('logo', 'rib', 'identite'):
            self.assertEqual(self._statuts()[cle], 'a_faire')
            self._confirmer(cle)
            self.assertEqual(self._statuts()[cle], 'confirmee')
        self.assertTrue(self.corps['terminee'])

    def test_une_mention_exigee_passee_reste_a_completer(self):
        """Ni ICE, IF, RC, patente, forme, capital, nom ou adresse ne se
        passent en silence, et la liste n'est pas finie sans eux."""
        for cle, champ in (
                ('mentions', 'ice'), ('mentions', 'identifiant_fiscal'),
                ('mentions', 'rc'), ('mentions', 'patente'),
                ('mentions', 'forme_juridique'), ('mentions', 'capital_social'),
                ('identite', 'adresse'), ('identite', 'nom')):
            with self.subTest(champ=champ):
                self._regler(**{**REMPLI, champ: ''})
                for etape in ('tva', 'numerotation', cle):
                    self._confirmer(etape)
                self.assertEqual(self._statuts()[cle], 'a_completer')
                self.assertFalse(self.corps['terminee'])
                self._regler(**REMPLI)
                self.assertEqual(self._statuts()[cle], 'remplie')
                self.assertTrue(self.corps['terminee'])

    def test_une_mention_effacee_plus_tard_revient(self):
        self._regler(**{**REMPLI, 'telephone': ''})
        self._confirmer('identite')
        self.assertEqual(self._statuts()['identite'], 'confirmee')
        self._regler(adresse='')
        self.assertEqual(self._statuts()['identite'], 'a_completer')

    def test_un_tiret_ou_un_signe_invisible_ne_remplit_rien(self):
        for valeur in ('-', '—', '.', 'N/A', 'n.a.', 'à compléter', '\u200b',
                       '\ufeff', '\u00ad', '\u00a0'):
            with self.subTest(valeur=valeur):
                self._regler(**{**REMPLI, 'rc': valeur})
                self.assertEqual(self._statuts()['mentions'], 'a_faire')
        self._regler(**{**REMPLI, 'adresse': 'شارع محمد الخامس'})
        self.assertEqual(self._statuts()['identite'], 'remplie')

    def test_le_capital_n_est_demande_qu_aux_formes_qui_en_ont(self):
        for forme, attendu in (
                ('SARL AU', 'a_faire'), ('S.A.R.L.', 'a_faire'), ('SA', 'a_faire'),
                ('Société à responsabilité limitée', 'a_faire'),
                ('S.à r.l.', 'a_faire'), ('S A R L', 'a_faire'),
                ("SARLd'AU", 'a_faire'), ('SNC', 'a_faire'),
                ('Société en commandite simple', 'a_faire'),
                ('coopérative', 'a_faire'),
                ('Entreprise individuelle à responsabilité illimitée', 'remplie'),
                ('auto entrepreneur', 'remplie'), ('GIE', 'remplie'),
                ('Auto-entrepreneur', 'remplie'),
                ('Personne physique', 'remplie')):
            with self.subTest(forme=forme):
                self._regler(**{**REMPLI, 'capital_social': '',
                                'forme_juridique': forme})
                self.assertEqual(self._statuts()['mentions'], attendu)

    def test_confirmer_deux_fois_n_ecrit_qu_une_ligne_au_journal(self):
        self._confirmer('tva')
        self._confirmer('tva')
        ligne = SettingsAuditLog.objects.get(
            company=self.company, section='mise_en_route')
        self.assertEqual((ligne.user, ligne.field), (self.directeur, 'tva'))

    def test_la_purge_du_journal_garde_la_confirmation(self):
        self._regler(audit_retention_days=365)
        self._confirmer('tva')
        SettingsAuditLog.objects.filter(company=self.company).update(
            timestamp=timezone.now() - timezone.timedelta(days=800))
        purge_company_audit(self.company)
        self.assertEqual(self._statuts()['tva'], 'confirmee')

    def test_directeur_seul(self):
        for role in ('responsable', 'normal'):
            api = self._api(self._compte(role))
            self.assertEqual(api.get(URL).status_code, 403)
            self.assertEqual(
                api.post(URL, {'etape': 'tva'}, format='json').status_code, 403)
        self.assertEqual(self._statuts()['tva'], 'a_faire')

    def test_la_confirmation_d_une_autre_societe_ne_compte_pas(self):
        autre = Company.objects.create(nom='Autre', slug='autre')
        self._api(self._compte('admin', autre)).post(
            URL, {'etape': 'tva'}, format='json')
        self.assertEqual(self._statuts()['tva'], 'a_faire')

    def test_une_etape_qui_informe_ou_inconnue_ne_se_confirme_pas(self):
        for cle in ('textes', 'zzz', None, ['tva'], {}):
            with self.subTest(cle=cle):
                self.assertEqual(self._confirmer(cle).status_code, 409)

    def test_ce_qui_manque_au_devis_est_dit_sans_bloquer(self):
        self.assertEqual([m['cle'] for m in manques_du_devis(self.company)],
                         ['ice', 'telephone', 'logo'])
        self._regler(**REMPLI)
        self.assertEqual(manques_du_devis(self.company), [])
