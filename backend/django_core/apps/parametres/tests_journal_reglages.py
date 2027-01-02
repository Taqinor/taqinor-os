"""TP-07 — chaque écriture de réglage laisse une trace au journal.

Les routes sont celles des VRAIS ``urls.py`` (Paramètres + niveaux de relance).
Chacune est jouée pour de bon (catalogue ``gestes_reglages_tests``) et doit
ajouter au journal une ligne au nom de l'utilisateur, avec un avant différent
de l'après. Une route ajoutée demain sans geste, ou sans trace, est NOMMÉE
dans l'échec. Les exceptions sont ci-dessous, chacune avec sa raison."""
import datetime
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import transaction
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.facturation import urls as facturation_urls
from apps.parametres import serializers_email, views_documents, views_profile
from apps.parametres import views_tariff
from apps.parametres.fetes_mobiles import enregistrer_fetes_mobiles
from apps.parametres.journal_lisible import (
    FAMILLES, SECTIONS, _FAMILLE_ONGLET,
)
from apps.parametres.models_audit import SettingsAuditLog
from apps.parametres.models_email import EmailTemplate
from apps.parametres.models_translations import TranslationOverride
from apps.parametres.selectors import derniere_modification_par_onglet
from apps.parametres.serializers_company import CompanyProfileSerializer
from apps.parametres.serializers_documents import DocumentTemplatesSerializer
from apps.parametres.serializers_tariff import TariffSettingsSerializer
from apps.parametres.tests_apar5_parametres_modifier_ecritures import (
    _routes_ecriture,
)
from apps.parametres.gestes_reglages_tests import (
    jouer, sans_stockage_de_fichiers,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication.models import Company

User = get_user_model()

BASE = '/api/django/parametres/'
BASE_FACTURATION = '/api/django/facturation/'

#: Écritures SANS trace, chacune avec sa raison (jamais une exception muette).
SANS_TRACE = {
    ('post', 'tarification/roi/'): "calcul à l'écran, aucun réglage écrit",
    ('post', 'email-templates/apercu/'): "aperçu à l'écran, aucun réglage écrit",
    ('post', 'email-templates/essai/'): "essai envoyé à soi-même, aucun réglage écrit",
}

#: Vues à liste de champs tracés : sérialiseur → champs qu'elles tracent.
CHAMPS_TRACES = (
    (CompanyProfileSerializer, views_profile._PROFILE_AUDIT_FIELDS),
    (DocumentTemplatesSerializer, views_documents._DOC_AUDIT_FIELDS),
    (TariffSettingsSerializer, views_tariff._TARIFF_AUDIT_FIELDS),
)


def _ecritures():
    """[(base, méthode, route)] des réglages, lues dans les vrais urls."""
    return [(BASE, m, r) for m, r in _routes_ecriture()] + [
        (BASE_FACTURATION, m, r)
        for m, r in _routes_ecriture(facturation_urls.urlpatterns)
        if r.startswith('niveaux-relance/')]


class JournalDesReglagesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='TP07 Co', slug='tp07-co')
        role = Role.objects.create(
            company=self.company, nom='Directeur', est_systeme=True,
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = User.objects.create_user(
            username='tp07', password='x', role=role, company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _traces(self):
        return SettingsAuditLog.objects.filter(
            company=self.company, user=self.user).order_by('id')

    def _lire(self, **params):
        r = self.api.get(f'{BASE}audit/', params)
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['results']

    def _ecrire(self, section, field, label, old, new, company=None):
        SettingsAuditLog.log_change(
            company=company or self.company, user=self.user, section=section,
            field=field, field_label=label, old=old, new=new)

    def test_chaque_section_ecrite_a_un_nom_francais(self):
        sans_nom = set()
        for base, methode, route in _ecritures():
            if (methode, route) in SANS_TRACE:
                continue
            with transaction.atomic(), sans_stockage_de_fichiers():
                jouer(self.api, base, self.company, methode, route)
                sans_nom |= {
                    ligne['section'] for ligne in self._lire()
                    if ligne.get('section_label') in (None, ligne['section'])}
                transaction.set_rollback(True)
        # Sections écrites par d'autres apps (hors du catalogue de gestes).
        for section in ('roles', 'utilisateurs', 'automatisations', 'champs',
                        'plateforme', 'calepinage', 'relances', 'credit_hold',
                        'audit', 'sav'):
            self._ecrire(section, 'x', 'Essai', 'a', 'b')
        sans_nom |= {
            ligne['section'] for ligne in self._lire()
            if ligne.get('section_label') in (None, ligne['section'])}
        self.assertEqual(sans_nom, set(), 'sections sans nom français')

    def test_mot_de_passe_et_secret_ne_montrent_aucune_valeur(self):
        self._ecrire('utilisateurs', 'user:hamza:mot_de_passe',
                     'Mot de passe réinitialisé', None, 'réinitialisé')
        self._ecrire('parametres', 'parametres:1', 'Réglage modifié',
                     'api_key=ancienne-cle', 'api_key=nouvelle-cle')
        secret, passe = self._lire()
        self.assertEqual(passe['reglage'],
                         'Mot de passe de hamza réinitialisé')
        self.assertEqual((passe['avant'], passe['apres']), ('', ''))
        self.assertIn("n'est jamais affiché", passe['note'])
        self.assertNotIn('cle', ' '.join(
            str(secret[k]) for k in
            ('avant', 'apres', 'old_value', 'new_value')))

    def test_ecarts_seulement_ce_qui_differe_et_en_mots(self):
        def plan(*etapes):
            return {'residentiel': [
                {'jalon': j, 'pct': p, 'libelle': ''} for j, p in etapes]}
        acompte, materiel, solde = ('acompte', 30), ('materiel', 60), ('solde', 10)
        pose = 'mise_en_service'
        cas = [
            ('profil', 'payment_terms', plan(acompte, materiel, solde),
             plan(materiel, acompte, solde),
             [('Résidentiel, Ordre', 'Acompte ; Matériel ; Solde',
               'Matériel ; Acompte ; Solde')]),
            # Deux étapes du même nom ne se cachent pas l'une l'autre.
            ('profil', 'payment_terms', plan(acompte, (pose, 20), (pose, 50)),
             plan(acompte, (pose, 40), (pose, 30)),
             [('Résidentiel, Mise en service', '20 %', '40 %'),
              ('Résidentiel, Mise en service (2)', '50 %', '30 %')]),
            ('profil', 'payment_terms', plan(acompte, materiel),
             plan(acompte, materiel, solde),
             [('Résidentiel, Solde', 'vide', '10 %')]),
            ('profil', 'doc_numbering', {'devis': {'padding': 4, 'reset': 'monthly'}},
             {'devis': {'padding': 4, 'reset': 'yearly'}},
             [('Devis, Remise à zéro', 'chaque mois', 'chaque année')]),
            ('documents', 'cgv_bullets', ['a', '1\u202f000 DH'], ['a', '2\u202f000 DH'],
             [('2', '1\u202f000 DH', '2\u202f000 DH')]),
            ('sav', 'sav:reglages',
             "sla_breach_enabled=False; sla_par_priorite={'urgente': {'response_days': 1}}",
             "sla_breach_enabled=True; sla_par_priorite={'urgente': {'response_days': 2}}",
             [('Alerte de délai dépassé', 'Arrêté', 'En marche'),
              ('Délais par priorité, Urgente, Réponse (jours)', '1', '2')]),
            ('documents', 'garantie_detail', 'a' * 200, 'a' * 199 + 'b',
             [('', 'a' * 200, 'a' * 199 + 'b')]),
            ('profil', 'nom', 'A', 'B', []),
            ('parametres', 'parametres:1', 'api_key=un', 'api_key=deux', []),
        ]
        for section, champ, avant, apres, attendu in cas:
            with self.subTest(champ=champ, attendu=attendu):
                self._ecrire(section, champ, 'Réglage', avant, apres)
                ecarts = self._lire()[0]['ecarts']
                self.assertEqual(
                    [(e['nom'], e['avant'], e['apres']) for e in ecarts], attendu)

    def test_avant_et_apres_en_mots_de_l_equipe(self):
        self._ecrire('referentiels', 'referentiels:4',
                     'Condition de paiement modifié',
                     'libelle=30 jours; actif=True',
                     'libelle=45 jours; actif=False')
        ligne, = self._lire()
        self.assertEqual(ligne['reglage'],
                         'Condition de paiement : modification')
        self.assertEqual(ligne['avant'], 'Libellé : 30 jours, Actif : oui')
        self.assertEqual(ligne['apres'], 'Libellé : 45 jours, Actif : non')

    def test_la_ligne_nomme_la_personne_le_role_et_le_droit(self):
        self._ecrire('utilisateurs', 'user:omar:role',
                     "Rôle de l'utilisateur", 'Technicien', 'Commercial')
        self._ecrire('roles', 'role:Chef: toiture', 'Rôle modifié', None,
                     '{"ajoutees": ["reporting_export", "crm_voir"]}')
        role, personne = self._lire()
        self.assertEqual(personne['reglage'], "Rôle de l'utilisateur : omar")
        self.assertEqual(role['reglage'], 'Rôle modifié : Chef: toiture')
        self.assertEqual(
            role['apres'],
            'Droits ajoutés : « Rapports : exporter », « CRM : voir »')

    def test_un_import_se_lit_sans_cle_technique(self):
        # Les deux premières : lignes écrites avant ce changement.
        for champ, libelle in (
                ('a', 'Statut « chantier/signe » — libelle'),
                ('b', 'Modèle de message « facture » — corps FR'),
                ('c', 'Statut de chantier « Signé » — libelle')):
            self._ecrire('config_import', champ, libelle, 'x', 'y')
        recent, message, ancien = (x['reglage'] for x in self._lire())
        self.assertEqual(ancien, recent)
        self.assertEqual(recent, 'Statut de chantier « Signé » : libellé')
        self.assertRegex(message, r'^Modèle de message « Facture.* » : texte français$')

    def test_un_statut_renomme_seul_au_journal(self):
        url = f'{BASE}statuts/'
        lus = self.api.get(f'{url}effective/', {'domaine': 'sav'}).data['results']
        envoi = [{k: x[k] for k in ('cle', 'libelle', 'ordre', 'actif')} for x in lus]
        envoi[1]['libelle'] = 'Mon nom'
        r = self.api.put(f'{url}bulk/', {'domaine': 'sav', 'statuts': envoi},
                         format='json')
        self.assertEqual(r.status_code, 200, r.data)
        ligne, = self._lire()
        self.assertEqual(ligne['reglage'], f"Statut de SAV « {lus[1]['libelle']} »")
        self.assertTrue(ligne['avant'].startswith(lus[1]['libelle']))
        self.assertTrue(ligne['apres'].startswith('Mon nom'))

    def test_aucune_valeur_ne_montre_de_code(self):
        self._ecrire('profil', 'payment_terms', 'x', None, {
            'residentiel': [{'jalon': 'acompte', 'libelle': 'Acompte', 'pct': 40},
                            {'jalon': 'solde', 'libelle': 'Solde', 'pct': 60}]})
        self._ecrire('profil', 'doc_prefixes', 'x', None,
                     {'devis': 'ATL', 'bon_commande': 'BC'})
        self._ecrire('documents', 'cgv_bullets', 'x', "{date} {nom}",
                     ['Acompte : {acompte}%', "L'offre"])
        self._ecrire('notifications', 'notifications:1', 'Règle de routage créé', '',
                     'event_type=lead_assigned; target_role=normal; '
                     'target_user=None; enabled=True')
        self._ecrire('notifications', 'notifications:2', 'Jours ouvrés modifié',
                     'working_days=31', 'working_days=63')
        jours, regle, puces, prefixes, jalons = self._lire()
        self.assertEqual(jalons['apres'], 'Résidentiel : Acompte 40 % ; Solde 60 %')
        self.assertEqual(prefixes['apres'], 'Devis : ATL, Bon de commande : BC')
        self.assertEqual(puces['avant'], '{date} {nom}')
        self.assertEqual(puces['apres'], "Acompte : {acompte}% ; L'offre")
        self.assertEqual(
            regle['apres'],
            'Événement : Nouveau lead assigné, Rôle prévenu : Utilisateur '
            'normal, Personne prévenue : vide, En service : oui')
        self.assertEqual(jours['avant'],
                         'Jours ouvrés : lun., mar., mer., jeu., ven.')
        self.assertTrue(jours['apres'].endswith('ven., sam.'))

    def test_bareme_et_decimales_se_lisent(self):
        self._ecrire('profil', 'variante_pct', 'Variantes', '11.00', '17.50')
        self._ecrire('tarification', 'residential_tiers', 'Barème', '',
                     "[{'max_kwh': 100, 'prix_kwh_ttc': '0.916272'},"
                     " {'max_kwh': None, 'prix_kwh_ttc': '1.5960'}]")
        deux = "[{'max_kwh': %s, 'prix_kwh_ttc': '1'}, {'max_kwh': 9, 'prix_kwh_ttc': '2'}]"
        self._ecrire('tarification', 'residential_tiers', 'Barème',
                     deux % 100, deux % 111)
        change, bareme, variante = self._lire()
        self.assertEqual((change['avant'], change['apres']),
                         ("jusqu'à 100 kWh 1 MAD/kWh", "jusqu'à 111 kWh 1 MAD/kWh"))
        self.assertEqual(bareme['apres'], "jusqu'à 100 kWh 0,916272 MAD/kWh ; "
                                          'au-delà 1,596 MAD/kWh')
        self.assertEqual((variante['avant'], variante['apres'],
                          variante['onglet'], variante['famille']),
                         ('11', '17,5', 'devis', 'devis'))

    def test_logo_et_signature_dans_l_historique_de_societe(self):
        for champ, nom in (('logo_key', 'Logo'), ('signature_key', 'Signature')):
            self._ecrire('profil', champ, nom, '', '(image téléversée)')
        self.assertEqual(
            {(x['reglage'], x['apres']) for x in self._lire(onglet='societe')},
            {('Logo', 'Nouvelle image'), ('Signature', 'Nouvelle image')})

    def test_chaque_reglage_a_un_nom_francais(self):
        from .views_profile import _PROFILE_AUDIT_FIELDS
        bruts = [c for c, nom in _PROFILE_AUDIT_FIELDS.items()
                 if '_' in c and nom.lower() == c.replace('_', ' ')
                 and c not in ('tva_intra', 'tva_standard', 'tva_panneaux',
                               'forme_juridique', 'capital_social', 'site_web',
                               'identifiant_fiscal', 'couleur_principale',
                               'rendement_global', 'fuseau_horaire')]
        self.assertEqual(bruts, [])

    def test_un_refus_dit_le_nom_et_l_onglet_du_reglage(self):
        for corps, attendu in (
                ({'tva_standard': '150'}, 'TVA standard (onglet Devis & Factures) : '),
                ({'payment_terms': {'residentiel': [
                    {'jalon': 'acompte', 'pct': 110}]}}, 'Résidentiel, ligne 1 : '),
                ({'rappel_pre_echeance_jours': -3},
                 "Rappel avant l'échéance d'une facture (jours) "
                 '(onglet Ce que vos clients reçoivent) : ')):
            r = self.api.patch(f'{BASE}update/', corps, format='json')
            self.assertIn(r.status_code, (400, 409), r.data)
            self.assertIn(attendu, str(r.data['detail']))
            champ, = corps
            self.assertIn(champ, r.data)
            self.assertNotIn(champ, str(r.data['detail']))

    def test_un_fichier_qui_n_est_pas_une_configuration_est_refuse(self):
        for corps in ({'bonjour': 1}, {'version': 1}):
            r = self.api.post(f'{BASE}config-import/?dry_run=1', corps,
                              format='json')
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn("n'est pas une configuration", r.data['detail'])

    def test_texte_long_la_difference_se_voit(self):
        debut = 'Bonjour ' * 40
        self._ecrire('messages', 'facture', 'Message facture (FR)',
                     debut + 'fin A', debut + 'fin B')
        ligne, = self._lire()
        self.assertTrue(ligne['avant'].endswith('fin A'), ligne['avant'])
        self.assertTrue(ligne['apres'].endswith('fin B'), ligne['apres'])
        self.assertLessEqual(len(ligne['apres']), 152)

    def test_filtres_famille_personne_periode_par_societe(self):
        ailleurs = Company.objects.create(nom='Autre', slug='tp45-autre')
        self._ecrire('roles', 'role:x', 'Rôle', 'a', 'b')
        self._ecrire('tarification', 'x', 'Tarif', 'a', 'b')
        self._ecrire('roles', 'role:y', 'Rôle ailleurs', 'a', 'b',
                     company=ailleurs)
        self.assertEqual(
            [x['field'] for x in self._lire(famille='equipe')], ['role:x'])
        self.assertEqual(len(self._lire(user=self.user.pk)), 2)
        self.assertEqual(self._lire(date_fin='2000-01-01'), [])
        r = self.api.get(f'{BASE}audit/', {'famille': 'inconnue'})
        self.assertEqual(r.status_code, 400, r.data)
        options = self.api.get(f'{BASE}audit/sections/').data
        self.assertEqual(options['personnes'],
                         [{'value': self.user.pk, 'label': 'tp07'}])
        self.assertIn({'value': 'equipe', 'label': 'Équipe et droits'},
                      options['familles'])

    def test_une_ligne_du_profil_suit_la_famille_de_son_ecran(self):
        for champ in ('nom', 'tva_standard', 'lead_sla_hours',
                      'envois_client_coupes', 'champ_sans_ecran'):
            self._ecrire('profil', champ, champ, 'a', 'b')
        self._ecrire('section_future', 'x', 'X', 'a', 'b')
        attendu = {
            'societe': ['champ_sans_ecran', 'nom'], 'devis': ['tva_standard'],
            'clients': ['lead_sla_hours'],
            'messages': ['envois_client_coupes'], 'connexions': ['x'],
            'chantiers': [], 'equipe': []}
        for famille, champs in attendu.items():
            lignes = self._lire(famille=famille)
            self.assertEqual(sorted(x['field'] for x in lignes), champs)
            self.assertEqual({x['famille'] for x in lignes},
                             {famille} if champs else set())

    def test_familles_et_ecrans_sont_ceux_du_menu(self):
        """Contrat partagé ; ``AccueilReglages.test.jsx`` y compare le menu."""
        contrat = json.loads(
            (Path(__file__).parent / 'contract_samples' / 'tables'
             / 'familles_ecrans.json')
            .read_text(encoding='utf-8'))
        self.assertEqual(contrat['familles'], FAMILLES)
        menu = contrat['ecrans']
        for code, (_nom, famille, onglet) in SECTIONS.items():
            if onglet:
                self.assertEqual(menu[onglet], famille, code)
        for onglet, famille in _FAMILLE_ONGLET.items():
            self.assertEqual(menu[onglet], famille, onglet)

    def test_derniere_modification_de_chaque_ecran(self):
        ailleurs = Company.objects.create(nom='Autre', slug='tp46-autre')
        self.user.first_name = 'Reda'
        self.user.save()
        self._ecrire('profil', 'nom', 'Nom', 'a', 'b')
        self._ecrire('profil', 'quote_validity_days', 'Validité', '15', '30')
        self._ecrire('statuts', 'chantier.x', 'Statut', 'a', 'b',
                     company=ailleurs)
        with self.assertNumQueries(1):
            lu = derniere_modification_par_onglet(self.company)
        self.assertEqual(sorted(lu), ['devis', 'societe'])
        r = self.api.get(f'{BASE}audit/dernieres/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['onglets']['devis']['qui'], 'Reda')
        contrat = json.loads((
            Path(__file__).parent / 'contract_samples'
            / 'journal_dernieres.json').read_text(encoding='utf-8'))
        exemple = contrat['exemple']['onglets']['societe']
        self.assertEqual(set(r.data), set(contrat['exemple']))
        self.assertEqual(set(r.data['onglets']['societe']), set(exemple))
        # « Voir l'historique » : le journal filtré sur ce seul écran.
        self.assertEqual(
            [x['field'] for x in self._lire(onglet='devis')],
            ['quote_validity_days'])

    def test_derniere_modification_sans_le_droit_de_lire_le_journal(self):
        self.user.role.permissions = [
            p for p in DIRECTEUR_PERMISSIONS if p != 'journal_activite_voir']
        self.user.role.save()
        r = self.api.get(f'{BASE}audit/dernieres/')
        self.assertEqual(r.status_code, 403, r.data)

    def test_les_niveaux_de_relance_sont_parcourus(self):
        routes = {r for b, _m, r in _ecritures() if b == BASE_FACTURATION}
        self.assertEqual(routes, {
            'niveaux-relance/', 'niveaux-relance/seed-defaults/',
            'niveaux-relance/999999/'})

    def test_chaque_ecriture_laisse_une_trace(self):
        fautes = []
        for base, methode, route in _ecritures():
            if (methode, route) in SANS_TRACE:
                continue
            nom = f'{methode.upper()} {route}'
            with transaction.atomic(), sans_stockage_de_fichiers():
                r = jouer(self.api, base, self.company, methode, route)
                if r is None:
                    fautes.append(f'{nom} : aucun geste au catalogue '
                                  '(gestes_reglages_tests.py)')
                elif not 200 <= r.status_code < 300:
                    fautes.append(f'{nom} → {r.status_code} '
                                  f'{getattr(r, "data", "")}')
                elif not any(t.old_value != t.new_value
                             for t in self._traces()):
                    fautes.append(f'{nom} : aucune trace au journal')
                transaction.set_rollback(True)
        self.assertEqual(fautes, [], 'réglages sans trace')

    def test_aucune_exception_perimee(self):
        reelles = {(m, r) for _b, m, r in _ecritures()}
        self.assertEqual(set(SANS_TRACE) - reelles, set())

    def test_tout_champ_modifiable_est_trace(self):
        oublis = [
            f'{ser.__name__}.{nom}'
            for ser, traces in CHAMPS_TRACES
            for nom, champ in ser().fields.items()
            if not champ.read_only and nom not in traces]
        self.assertEqual(oublis, [], 'champs modifiables sans trace')

    def test_enregistrement_groupe_des_emails_chaque_texte_est_trace(self):
        for champ in serializers_email.CHAMPS_TEXTE:
            with self.subTest(champ=champ):
                texte = f'Essai {champ}'
                SettingsAuditLog.objects.all().delete()
                r = self.api.put(f'{BASE}email-templates/bulk/', {
                    'templates': [{'cle': 'envoi_devis', champ: texte}]},
                    format='json')
                self.assertEqual(r.status_code, 200, r.data)
                trace, = self._traces()
                self.assertIn(texte, trace.new_value)
                self.assertNotIn(texte, trace.old_value)

    def test_traduction_deplacee_sur_une_autre_cle(self):
        obj = TranslationOverride.objects.create(
            company=self.company, locale='en', key='essai.a', value='Trial')
        r = self.api.patch(f'{BASE}traductions/{obj.pk}/',
                           {'key': 'essai.b'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(
            [(t.field, t.old_value, t.new_value) for t in self._traces()],
            [('en.essai.a', 'Trial', ''), ('en.essai.b', '', 'Trial')])

    def test_jours_feries_poses_par_l_assistant(self):
        r = self.api.post(f'{BASE}onboarding-localisation/',
                          {'pays': 'MA'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['feries_seedes'])
        trace, = self._traces()
        self.assertEqual(trace.section, 'localisation')
        self.assertEqual(trace.old_value, '0')
        self.assertGreater(int(trace.new_value), 0)
        # Relancer ne pose rien de plus : rien au journal.
        self.api.post(f'{BASE}onboarding-localisation/',
                      {'pays': 'MA'}, format='json')
        self.assertEqual(self._traces().count(), 1)

    def test_deuxieme_jour_de_fete_pose_tout_seul_est_trace(self):
        # Chaque date posée, la fête comme son lendemain, a sa ligne.
        enregistrer_fetes_mobiles(self.company, 2027, {
            'aid_el_fitr': '2027-03-10', 'aid_el_adha': '2027-05-17',
            '1er_moharram': '2027-06-06', 'aid_el_mawlid': '2027-08-15',
        }, user=self.user, aujourd_hui=datetime.date(2026, 1, 2))
        self.assertEqual(
            sorted(t.new_value for t in self._traces()),
            ['2027-03-10', '2027-03-11', '2027-05-17', '2027-05-18',
             '2027-06-06', '2027-08-15'])

    def test_import_cree_un_modele_toutes_ses_langues_sont_tracees(self):
        r = self.api.post(f'{BASE}config-import/', {
            'message_templates': [{
                'cle': 'facture', 'corps_fr': 'Un', 'corps_darija': 'Deux',
                'corps_en': 'Trois', 'corps_ar': 'Quatre'}],
            'email_templates': [{
                'cle': 'envoi_devis', 'sujet': 'Cinq', 'corps': 'Six',
                'corps_en': 'Sept'}]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(EmailTemplate.objects.filter(
            company=self.company, corps_en='Sept').exists())
        self.assertEqual(
            {t.new_value for t in self._traces()},
            {'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept'})
