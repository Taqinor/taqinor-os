"""Copilote vague 2 (BRF) — point du matin élargi et dossier d'un lead.

Couvre ``crm.digest_matin`` (blocs de la vague 2 derrière le copilote et le
droit de chaque module) et ``crm.lead.resume`` (bloc ``dossier``).

Run :
    python manage.py test apps.crm.test_assistant_vague2 -v 2
"""
import datetime
import json
import pathlib
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.assistant_brief import LIMITE_CARACTERES, borner_taille
from authentication.models import Company
from apps.roles.models import Role
from core.test_utils import AssertQueryBudgetMixin

User = get_user_model()

DIGEST = '/api/django/crm/assistant/digest-matin/'
BLOCS_VAGUE2 = {'visites_equipe', 'calepinages', 'chantiers', 'impayes',
                'tickets'}
_SAMPLES = pathlib.Path(__file__).resolve().parent / 'contract_samples'


def _echantillon(fichier):
    return json.loads((_SAMPLES / fichier).read_text(encoding='utf-8'))


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class BornerTailleTest(SimpleTestCase):
    """BRF1 — la réponse tient en 5 000 caractères : on retire des lignes,
    jamais un compteur."""

    def _reponse(self, nb):
        ligne = {'texte': 'x' * 200}
        return {
            'relances': {'total': nb, 'lignes': [dict(ligne) for _ in range(nb)]},
            'tickets': {'ouverts': nb, 'en_retard_sla': 1,
                        'lignes': [dict(ligne) for _ in range(nb)]},
            'calepinages': {'total': 3, 'lignes': [dict(ligne)] * 3,
                            'sans_calepinage': {'total': 4, 'lignes': [dict(ligne)] * 4}},
        }

    def test_borne_les_lignes_et_garde_les_compteurs(self):
        reponse = borner_taille(self._reponse(30))
        self.assertLessEqual(len(json.dumps(reponse, ensure_ascii=False)),
                             LIMITE_CARACTERES)
        self.assertEqual(reponse['relances']['total'], 30)
        self.assertEqual(reponse['tickets']['ouverts'], 30)
        self.assertEqual(reponse['calepinages']['sans_calepinage']['total'], 4)

    def test_reponse_deja_courte_inchangee(self):
        reponse = {'visites': {'total': 0, 'en_retard': 0, 'lignes': []}}
        self.assertEqual(borner_taille(json.loads(json.dumps(reponse))), reponse)


class DigestVague2Test(TestCase):
    """BRF1 — blocs de la vague 2 : copilote ET droit du module."""

    def setUp(self):
        self.company = Company.objects.create(nom='BRF Co', slug='brf-co')
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=['crm_voir', 'visites_voir'])
        self.commercial = User.objects.create_user(
            username='brf_com', password='x', role=role, company=self.company)
        self.admin = User.objects.create_user(
            username='brf_admin', password='x', company=self.company,
            is_superuser=True)

    @override_settings(ASSISTANT_COPILOTE='aucun')
    def test_copilote_eteint_aucun_bloc_et_aucun_selecteur_appele(self):
        with mock.patch('apps.crm.assistant_brief.blocs_du_matin',
                        side_effect=AssertionError('copilote éteint')):
            reponse = _api(self.admin).get(DIGEST)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertFalse(BLOCS_VAGUE2 & set(reponse.data))
        exemple = _echantillon('assistant_digest_matin.json')['exemple']
        self.assertEqual(set(reponse.data), set(exemple) - BLOCS_VAGUE2)

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_copilote_allume_sans_le_droit_aucun_bloc(self):
        reponse = _api(self.commercial).get(DIGEST)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertFalse(BLOCS_VAGUE2 & set(reponse.data))

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_copilote_allume_les_cinq_blocs_aux_formes_de_l_echantillon(self):
        reponse = _api(self.admin).get(DIGEST)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        modele = _echantillon('assistant_digest_matin.json')[
            'vague2']['exemple_copilote']
        for cle in BLOCS_VAGUE2:
            self.assertIn(cle, reponse.data)
            self.assertEqual(set(reponse.data[cle]), set(modele[cle]), cle)

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_reponse_dans_la_limite_de_taille(self):
        reponse = _api(self.admin).get(DIGEST)
        self.assertLessEqual(
            len(json.dumps(reponse.data, ensure_ascii=False, default=str)),
            LIMITE_CARACTERES)


class SansCalepinageTest(TestCase):
    """BRF2 — « visite validée sans calepinage » : visite chez visites,
    calepinage chez calepinage, lead dans la portée de l'appelant."""

    def setUp(self):
        from apps.crm.models import Lead
        self.company = Company.objects.create(nom='BRF2 Co', slug='brf2-co')
        self.admin = User.objects.create_user(
            username='brf2_admin', password='x', company=self.company,
            is_superuser=True)
        self.lead = Lead.objects.create(
            company=self.company, nom='Alami', owner=self.admin)

    def _visite_validee(self, lead):
        from django.utils import timezone
        from apps.visites.models import VisiteTerrain
        return VisiteTerrain.objects.create(
            company=self.company, lead=lead, commercial=self.admin,
            statut=VisiteTerrain.Statut.VALIDEE,
            validee_le=timezone.now())

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_lead_sans_calepinage_est_liste(self):
        visite = self._visite_validee(self.lead)
        bloc = _api(self.admin).get(DIGEST).data['calepinages']
        sans = bloc['sans_calepinage']
        self.assertEqual(sans['total'], 1)
        self.assertEqual(sans['lignes'][0]['visite_id'], visite.pk)
        self.assertEqual(sans['lignes'][0]['lead_id'], self.lead.pk)
        modele = _echantillon('assistant_digest_matin.json')['vague2'][
            'exemple_copilote']['calepinages']['sans_calepinage']
        self.assertEqual(set(sans['lignes'][0]), set(modele['lignes'][0]))

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_lead_avec_calepinage_est_ecarte(self):
        from apps.calepinage.models import Calepinage
        self._visite_validee(self.lead)
        Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Toiture')
        bloc = _api(self.admin).get(DIGEST).data['calepinages']
        self.assertEqual(bloc['sans_calepinage']['total'], 0)


class DossierDuLeadTest(TestCase):
    """BRF3 — ``dossier`` du résumé : copilote allumé et droit du module."""

    def setUp(self):
        from apps.crm.models import Lead
        self.company = Company.objects.create(nom='BRF3 Co', slug='brf3-co')
        role = Role.objects.create(
            company=self.company, nom='Commercial', permissions=['crm_voir'])
        self.commercial = User.objects.create_user(
            username='brf3_com', password='x', role=role, company=self.company)
        self.admin = User.objects.create_user(
            username='brf3_admin', password='x', company=self.company,
            is_superuser=True)
        self.lead = Lead.objects.create(
            company=self.company, nom='Lahlou', owner=self.admin)
        self.url = f'/api/django/crm/leads/{self.lead.pk}/resume/'

    @override_settings(ASSISTANT_COPILOTE='aucun')
    def test_copilote_eteint_pas_de_dossier(self):
        with mock.patch('apps.crm.assistant_brief.bloc_dossier',
                        side_effect=AssertionError('copilote éteint')):
            reponse = _api(self.admin).get(self.url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertNotIn('dossier', reponse.data)
        exemple = _echantillon('assistant_lead_resume.json')['exemple']
        self.assertEqual(set(reponse.data), set(exemple) - {'dossier'})

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_dossier_toutes_les_cles_pour_qui_lit_tous_les_modules(self):
        reponse = _api(self.admin).get(self.url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        modele = _echantillon('assistant_lead_resume.json')['vague2'][
            'exemple_dossier_debut']
        self.assertEqual(set(reponse.data['dossier']), set(modele))
        self.assertEqual(reponse.data['dossier']['tickets'],
                         {'ouverts': 0, 'lien': None})

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_dossier_sans_le_droit_du_module_la_cle_est_absente(self):
        dossier = _api(self.commercial).get(self.url).data['dossier']
        self.assertNotIn('visite', dossier)
        self.assertNotIn('calepinage', dossier)
        self.assertNotIn('tickets', dossier)
        self.assertNotIn('factures', dossier)

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_dossier_visite_et_devis_accepte(self):
        from apps.crm.models import Client
        from apps.ventes.models import Devis
        from apps.visites.models import VisiteTerrain
        client = Client.objects.create(company=self.company, nom='BRF3')
        devis = Devis.objects.create(
            company=self.company, lead=self.lead, client=client,
            statut='accepte', reference='DEV-BRF3')
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, commercial=self.admin)
        dossier = _api(self.admin).get(self.url).data['dossier']
        self.assertEqual(dossier['visite']['id'], visite.pk)
        self.assertEqual(dossier['devis']['id'], devis.pk)
        self.assertEqual(dossier['factures']['devis_id'], devis.pk)
        modele = _echantillon('assistant_lead_resume.json')['vague2'][
            'exemple_dossier']['dossier']
        self.assertEqual(set(dossier['factures']), set(modele['factures']))
        self.assertEqual(set(dossier['devis']), set(modele['devis']))

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_l5f284_dossier_ignore_le_devis_refuse_recent(self):
        from apps.crm.models import Client
        from apps.ventes.models import Devis
        client = Client.objects.create(company=self.company, nom='BRF3')
        envoye = Devis.objects.create(
            company=self.company, lead=self.lead, client=client,
            statut='envoye', reference='DEV-BRF3-E')
        Devis.objects.create(
            company=self.company, lead=self.lead, client=client,
            statut='refuse', reference='DEV-BRF3-R')
        dossier = _api(self.admin).get(self.url).data['dossier']
        self.assertEqual(dossier['devis']['id'], envoye.pk)


class RequetesBorneesTest(AssertQueryBudgetMixin, TestCase):
    """BRF6 — le point du matin et le résumé ne grandissent pas avec les
    données : le même nombre de requêtes avec 1 puis 6 visites / devis."""

    def setUp(self):
        from apps.crm.models import Lead
        self.company = Company.objects.create(nom='BRF6 Co', slug='brf6-co')
        self.admin = User.objects.create_user(
            username='brf6_admin', password='x', company=self.company,
            is_superuser=True)
        self.lead = Lead.objects.create(
            company=self.company, nom='Idrissi', owner=self.admin)
        self.api = _api(self.admin)

    def _requetes(self, url):
        self.api.get(url)  # chauffe les caches (réglages, permissions)
        with self.assertMaxQueries(10 ** 6) as ctx:
            reponse = self.api.get(url)
        self.assertEqual(reponse.status_code, 200)
        return len(ctx.captured_queries)

    def _ajouter(self, nb):
        from django.utils import timezone
        from apps.crm.models import Client, Lead
        from apps.ventes.models import Devis
        from apps.visites.models import VisiteTerrain
        client = Client.objects.create(company=self.company, nom='BRF6')
        deja = Devis.objects.filter(company=self.company).count()
        for i in range(deja, deja + nb):
            lead = Lead.objects.create(
                company=self.company, nom=f'Lead {i}', owner=self.admin)
            VisiteTerrain.objects.create(
                company=self.company, lead=lead, commercial=self.admin,
                statut=VisiteTerrain.Statut.VALIDEE, validee_le=timezone.now())
            Devis.objects.create(
                company=self.company, lead=self.lead, client=client,
                statut='envoye', reference=f'DEV-BRF6-{i}',
                date_envoi=timezone.now() - datetime.timedelta(days=10))

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_digest_en_nombre_de_requetes_constant(self):
        self._ajouter(1)
        avant = self._requetes(DIGEST)
        self._ajouter(5)
        self.assertEqual(self._requetes(DIGEST), avant)

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_resume_en_nombre_de_requetes_constant(self):
        url = f'/api/django/crm/leads/{self.lead.pk}/resume/'
        self._ajouter(1)
        avant = self._requetes(url)
        self._ajouter(5)
        self.assertEqual(self._requetes(url), avant)


class ControleSuiviAssistantTest(TestCase):
    """BRF4 — ``crm.controle_suivi.lire`` enveloppe la route existante."""

    def setUp(self):
        from apps.crm.agent_actions import register_crm_actions
        register_crm_actions()

    def test_action_declaree_lecture_du_lot_copilote(self):
        from apps.agent.registry import LOT_COPILOTE, RISK_INTERNAL, all_actions
        action = {a.key: a for a in all_actions()}['crm.controle_suivi.lire']
        self.assertEqual(action.lot, LOT_COPILOTE)
        self.assertEqual(action.risk, RISK_INTERNAL)
        self.assertEqual(action.method, 'GET')
        self.assertLessEqual(len(action.description), 600)
        for section in ('Sert à :', 'Ne pas utiliser pour :', 'Exemple :',
                        'Résultat :'):
            self.assertIn(section, action.description)
        self.assertIn('aucun score', action.description)
        self.assertIn('aucun classement', action.description)

    def test_la_route_repond_a_un_role_quelconque(self):
        from apps.crm.agent_actions import CONTROLE_SUIVI
        company = Company.objects.create(nom='BRF4 Co', slug='brf4-co')
        role = Role.objects.create(
            company=company, nom='Terrain', permissions=['visites_voir'])
        user = User.objects.create_user(
            username='brf4_ter', password='x', role=role, company=company)
        reponse = _api(user).get(CONTROLE_SUIVI.endpoint)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        modele = _echantillon('controle_suivi.json')['exemple']
        self.assertEqual(set(reponse.data), set(modele))


COLLEGUES = '/api/django/crm/assistant/collegues/'
DELEGATION = ('crm.collegues.lister', 'crm.dossiers.deleguer_apercu',
              'crm.dossiers.deleguer')


class CollegueParSonNomTest(TestCase):
    """19/11/2026 — une personne se désigne par son NOM : ``crm.collegues.lister``
    rend la liste du sélecteur de responsable, filtrée sans accent ni casse ;
    la délégation des dossiers est servie par la route EXISTANTE."""

    def setUp(self):
        from apps.crm.agent_actions import register_crm_actions
        register_crm_actions()
        from apps.parametres.models import CompanyProfile
        self.company = Company.objects.create(nom='COL Co', slug='col-co')
        CompanyProfile.objects.get_or_create(company=self.company)
        autre = Company.objects.create(nom='COL Autre', slug='col-autre')
        gestion = Role.objects.create(
            company=self.company, nom='Gestionnaire',
            permissions=['crm_voir', 'crm_modifier', 'crm_reassign'])
        commercial = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=['crm_voir', 'crm_modifier'])
        self.moi = User.objects.create_user(
            username='col_moi', password='x', role=gestion,
            company=self.company, first_name='Karim', last_name='Bennani')
        self.cible = User.objects.create_user(
            username='col_cible', password='x', role=commercial,
            company=self.company, first_name='Méryem', last_name='Alaoui',
            poste='Commerciale')
        self.commercial = User.objects.create_user(
            username='col_com', password='x', role=commercial,
            company=self.company, first_name='Nadia', last_name='Tazi')
        self.inactif = User.objects.create_user(
            username='col_parti', password='x', company=self.company,
            first_name='Meryem', last_name='Partie', is_active=False)
        self.etranger = User.objects.create_user(
            username='col_etranger', password='x', company=autre,
            first_name='Meryem', last_name='Ailleurs')

    def _ids(self, reponse, cle='collegues'):
        return {ligne['id'] for ligne in reponse.data[cle]}

    @override_settings(ASSISTANT_COPILOTE='tous')
    def test_liste_de_la_societe_comptes_actifs_forme_du_contrat(self):
        reponse = _api(self.moi).get(COLLEGUES)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(self._ids(reponse),
                         {self.moi.pk, self.cible.pk, self.commercial.pk})
        exemple = _echantillon('assistant_collegues.json')['exemple']
        self.assertEqual(set(reponse.data), set(exemple))
        ligne = next(x for x in reponse.data['collegues'] if x['id'] == self.cible.pk)
        self.assertEqual(set(ligne), set(exemple['collegues'][0]))
        self.assertEqual((ligne['nom'], ligne['poste'], ligne['role'], ligne['actif']),
                         ('Méryem Alaoui', 'Commerciale', 'Commercial', True))
        self.assertNotIn('email', ligne)

    def test_meme_liste_que_le_selecteur_de_responsable(self):
        ecran = _api(self.moi).get('/api/django/crm/assignable-users/')
        assistant = _api(self.moi).get(COLLEGUES, {'limite': 50})
        self.assertEqual({u['id'] for u in ecran.data}, self._ids(assistant))

    def test_nom_sans_accent_ni_casse_et_noms_proches(self):
        for q in ('MERYEM', 'méryem alaoui', 'alaoui'):
            with self.subTest(q=q):
                reponse = _api(self.moi).get(COLLEGUES, {'q': q})
                self.assertEqual(self._ids(reponse), {self.cible.pk})
                self.assertEqual((reponse.data['total'], reponse.data['proches']), (1, []))
        aucun = _api(self.moi).get(COLLEGUES, {'q': 'meriem'})
        self.assertEqual((aucun.data['total'], aucun.data['collegues']), (0, []))
        self.assertIn(self.cible.pk, self._ids(aucun, 'proches'))
        self.assertNotIn(self.etranger.pk, self._ids(aucun, 'proches'))
        self.assertNotIn(self.inactif.pk, self._ids(aucun, 'proches'))

    def test_catalogue_selon_le_role_et_l_interrupteur(self):
        from apps.agent.registry import NOYAU, for_user
        self.assertIn('crm.collegues.lister', NOYAU)
        with self.settings(ASSISTANT_COPILOTE='tous'):
            gestion = {a.key for a in for_user(self.moi)}
            commercial = {a.key for a in for_user(self.commercial)}
        self.assertLessEqual(set(DELEGATION), gestion)
        self.assertEqual(set(DELEGATION) & commercial, {'crm.collegues.lister'})
        with self.settings(ASSISTANT_COPILOTE='aucun'):
            self.assertFalse(set(DELEGATION) & {a.key for a in for_user(self.moi)})

    def test_declarations_et_carte_qui_nomme_la_personne(self):
        from apps.crm.agent_actions import (
            COLLEGUES_LISTER, DELEGUER_APERCU, DELEGUER_DOSSIERS, REAFFECTER_LEAD)
        self.assertEqual(
            [(a.method, a.risk, a.required_permission)
             for a in (COLLEGUES_LISTER, DELEGUER_APERCU, DELEGUER_DOSSIERS)],
            [('GET', 'internal', 'crm_voir'), ('GET', 'internal', 'crm_reassign'),
             ('POST', 'outward', 'crm_reassign')])
        self.assertNotIn('prevenir_clients', DELEGUER_DOSSIERS.inputs['properties'])
        self.assertEqual(next(iter(DELEGUER_DOSSIERS.objets.items())), ('vers', 'utilisateur'))
        self.assertEqual(REAFFECTER_LEAD.objets['owner'], 'utilisateur')
        for action in (COLLEGUES_LISTER, DELEGUER_APERCU, DELEGUER_DOSSIERS, REAFFECTER_LEAD):
            self.assertLessEqual(len(action.description), 600)
            self.assertNotIn('identifiant donné', action.description)
        libelles = _api(self.moi).get('/api/django/agent/libelles/',
                                      {'utilisateur': self.cible.pk})
        self.assertEqual(libelles.status_code, 200, libelles.data)
        self.assertEqual(libelles.data, {'utilisateur': 'Méryem Alaoui'})

    def test_deleguer_par_la_route_de_l_action(self):
        from apps.crm import stages
        from apps.crm.agent_actions import DELEGUER_APERCU, DELEGUER_DOSSIERS
        from apps.crm.models import Lead
        lead = Lead.objects.create(company=self.company, nom='Alami', owner=self.moi,
                                   stage=stages.CONTACTED)
        apercu = _api(self.moi).get(DELEGUER_APERCU.endpoint, {'vers': self.cible.pk})
        self.assertEqual(apercu.status_code, 200, apercu.data)
        modele = _echantillon('lead_deleguer.json')
        self.assertEqual(set(apercu.data), set(modele['exemple_apercu']))
        self.assertEqual(apercu.data['dossiers'], 1)
        refus = _api(self.commercial).post(DELEGUER_DOSSIERS.endpoint,
                                           {'vers': self.cible.pk}, format='json')
        self.assertEqual(refus.status_code, 403, refus.data)
        reponse = _api(self.moi).post(DELEGUER_DOSSIERS.endpoint,
                                      {'vers': self.cible.pk}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(set(reponse.data), set(modele['exemple']))
        lead.refresh_from_db()
        self.assertEqual(lead.owner_id, self.cible.pk)
