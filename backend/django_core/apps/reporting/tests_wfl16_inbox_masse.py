"""WFL16-INBOX — l'approbation groupée de l'inbox (``decider-en-masse/``)
route désormais les items ``source='workflow'`` via
``core.workflow.approuver_en_masse`` (NTWFL16) au lieu de les décider un par
un : la boucle historique n'appliquait AUCUNE garde de cohorte (même type
d'objet + même palier), alors que ``approuver_en_masse`` la refuse
explicitement (``ValueError``) sur une sélection hétérogène.
"""
import datetime

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core import workflow as core_workflow
from core.models import (
    WorkflowDefinition, WorkflowStepDefinition, WorkflowStepInstance,
)

User = get_user_model()
URL_MASSE = '/api/django/reporting/approbations-en-attente/decider-en-masse/'
NOW = timezone.make_aware(datetime.datetime(2026, 1, 1, 8, 0, 0))


def _definition(company, code, nb_etapes=2):
    wf = WorkflowDefinition.objects.create(company=company, code=code, nom=code)
    for i in range(1, nb_etapes + 1):
        WorkflowStepDefinition.objects.create(
            definition=wf, ordre=i, nom=f'Palier {i}')
    return wf


class Wfl16InboxMasseTests(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='wfl16-inbox-co', defaults={'nom': 'WFL16 Inbox Co'})[0]
        # APAR46 — décider exige le palier approbateur (Responsable/Admin).
        self.user = User.objects.create_user(
            username='wfl16_inbox_u', password='x', company=self.company,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        # Cibles générique du MÊME type (Company, fondation) — même patron
        # que core/tests/test_ntwfl16_approbation_groupee.py.
        self.cibles = [
            Company.objects.get_or_create(
                slug=f'wfl16-inbox-cible-{i}',
                defaults={'nom': f'Cible {i}'})[0]
            for i in range(3)
        ]

    def _steps_meme_cohorte(self, n=3):
        wf = _definition(self.company, 'wfl16-inbox-meme')
        instances = [
            core_workflow.demarrer_workflow(
                wf, cible, self.company, now=NOW)
            for cible in self.cibles[:n]
        ]
        return [core_workflow.etape_courante_de(i) for i in instances]

    def test_approbation_groupee_de_meme_cohorte_decide_tout(self):
        steps = self._steps_meme_cohorte(3)
        resp = self.api.post(URL_MASSE, {
            'items': [{'source': 'workflow', 'id': s.id} for s in steps],
            'decision': 'approuver', 'motif': 'Lot validé',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        resultats = resp.data['resultats']
        self.assertEqual(len(resultats), 3)
        self.assertTrue(all(r['ok'] for r in resultats))
        approuvees = WorkflowStepInstance.objects.filter(
            pk__in=[s.pk for s in steps],
            statut=WorkflowStepInstance.STATUT_APPROUVE,
            commentaire='Lot validé')
        self.assertEqual(approuvees.count(), 3)

    def test_cohorte_melangee_est_refusee_avec_un_motif(self):
        # Deux définitions DIFFÉRENTES (donc deux paliers/instances non
        # interchangeables) sélectionnées dans le MÊME lot : la garde de
        # cohorte de `approuver_en_masse` doit refuser tout le sous-lot.
        wf_a = _definition(self.company, 'wfl16-inbox-a')
        wf_b = _definition(self.company, 'wfl16-inbox-b', nb_etapes=3)
        step_a = core_workflow.etape_courante_de(
            core_workflow.demarrer_workflow(
                wf_a, self.cibles[0], self.company, now=NOW))
        step_b = core_workflow.etape_courante_de(
            core_workflow.demarrer_workflow(
                wf_b, self.cibles[1], self.company, now=NOW))
        # `cohorte_approbation` clé sur (content_type, ordre) : les deux
        # cibles sont bien deux `Company` (même content_type) au palier 1,
        # donc identiques SAUF si les définitions divergent sur autre chose
        # qu'ordre — pour garantir des cohortes distinctes, on force un
        # palier différent en avançant l'une des deux instances.
        core_workflow.decide_step(step_a, approve=True, now=NOW)
        step_a = core_workflow.etape_courante_de(step_a.instance)

        resp = self.api.post(URL_MASSE, {
            'items': [
                {'source': 'workflow', 'id': step_a.id},
                {'source': 'workflow', 'id': step_b.id},
            ],
            'decision': 'approuver', 'motif': '',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        resultats = resp.data['resultats']
        self.assertEqual(len(resultats), 2)
        self.assertTrue(all(not r['ok'] for r in resultats))
        for r in resultats:
            self.assertTrue(r['detail'])  # motif explicite, jamais vide
        # Aucune des deux étapes n'a bougé (tout-ou-rien du sous-lot).
        step_a.refresh_from_db()
        step_b.refresh_from_db()
        self.assertEqual(step_a.statut, WorkflowStepInstance.STATUT_EN_ATTENTE)
        self.assertEqual(step_b.statut, WorkflowStepInstance.STATUT_EN_ATTENTE)

    def test_refuser_ne_passe_pas_par_approuver_en_masse(self):
        # Décision 'refuser' : chemin historique préservé (approuver_en_masse
        # ne couvre pas le refus).
        steps = self._steps_meme_cohorte(2)
        resp = self.api.post(URL_MASSE, {
            'items': [{'source': 'workflow', 'id': s.id} for s in steps],
            'decision': 'refuser', 'motif': 'Motif de refus',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(all(r['ok'] for r in resp.data['resultats']))
        for step in steps:
            step.refresh_from_db()
            self.assertEqual(step.statut, WorkflowStepInstance.STATUT_REJETE)

    def test_item_introuvable_est_signale(self):
        resp = self.api.post(URL_MASSE, {
            'items': [{'source': 'workflow', 'id': 999999}],
            'decision': 'approuver', 'motif': '',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['resultats'], [{
            'source': 'workflow', 'id': 999999, 'ok': False,
            'detail': 'Introuvable.',
        }])

    def test_la_boite_dit_ce_qui_ne_passe_pas_en_lot(self):
        """La propre demande du Directeur porte son motif ; celle d'un autre
        n'en porte pas — la case « Tout cocher » s'y fie."""
        from apps.roles.models import Role
        directeur = User.objects.create_user(
            username='wfl16_dir', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Directeur', est_systeme=True,
                permissions=['roles_gerer', 'passe_outre_directeur']))
        wf = _definition(self.company, 'wfl16-inbox-lot')
        for cible, demandeur in zip(self.cibles, (directeur, self.user)):
            core_workflow.demarrer_workflow(
                wf, cible, self.company, user=demandeur, now=NOW)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(directeur)}')
        items = api.get(URL_MASSE.replace('decider-en-masse/', '')).data['items']
        self.assertEqual(
            {i['ma_demande']: i['motif_hors_lot'] for i in items},
            {True: 'À décider seule, avec un motif.', False: None})


class EtapeAuRoleRequisTests(TestCase):
    """L5 G1 — une étape qui demande un rôle n'est vue et décidée que par un
    compte qui le porte (ou le Directeur) : la boîte, la route directe et la
    route du lot répondent pareil."""

    def setUp(self):
        from apps.roles.models import Role
        self.company = Company.objects.create(slug='g1-co', nom='G1 Co')
        self.comptes = {
            nom: User.objects.create_user(
                username=f'g1 {nom}', password='x', company=self.company,
                role=Role.objects.create(
                    company=self.company, nom=nom, permissions=droits))
            for nom, droits in (
                ('Directeur', ['roles_gerer', 'passe_outre_directeur']),
                ('Administrateur', ['roles_gerer']),
                ('Commercial responsable', ['users_voir']),
                ('Technicien responsable', ['users_voir']),
                ('Commercial', ['crm_voir']),
                ('Technicien', ['installations_voir']),
                ('Magasinier', ['stock_voir']))}

    def _etape(self, role, demandeur=None):
        wf = WorkflowDefinition.objects.create(
            company=self.company, code=f'g1-{role}', nom=role)
        WorkflowStepDefinition.objects.create(
            definition=wf, ordre=1, nom='Accord', role_requis=role,
            type_approbation=WorkflowStepDefinition.APPROBATION_ROLE)
        return core_workflow.etape_courante_de(
            core_workflow.demarrer_workflow(
                wf, self.company, self.company, user=demandeur, now=NOW))

    def _accepte_par(self, compte, step):
        """Les quatre réponses, chaque décision annulée après lecture."""
        from django.db import transaction
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(compte)}')
        boite = URL_MASSE.replace('decider-en-masse/', '')
        reponses = {'boite': any(
            i.get('peut_decider', True) for i in api.get(boite).data['items']
            if i['id'] == step.pk)}
        for cle, url, corps in (
                ('directe', f'{boite}decider/',
                 {'source': 'workflow', 'id': step.pk,
                  'decision': 'approuver'}),
                ('lot', URL_MASSE,
                 {'items': [{'source': 'workflow', 'id': step.pk}],
                  'decision': 'approuver'}),
                ('lot du moteur',
                 '/api/django/core/workflows/approuver-en-masse/',
                 {'step_ids': [step.pk]})):
            with transaction.atomic():
                api.post(url, corps, format='json')
                step.refresh_from_db()
                reponses[cle] = (
                    step.statut == WorkflowStepInstance.STATUT_APPROUVE)
                transaction.set_rollback(True)
            step.refresh_from_db()
        return reponses

    def test_seul_le_role_requis_ou_le_directeur_decide(self):
        responsables = {'Commercial responsable', 'Technicien responsable'}
        for role, attendus in (
                ('Administrateur', {'Administrateur'}),
                ('admin', {'Administrateur'}),
                ('Responsable', {'Administrateur', *responsables}),
                ('Responsable commercial', {'Commercial responsable'}),
                ('Directeur', set()),
                ('Commercial', {'Commercial'}),
                ('Technicien', {'Technicien'}),
                ('Magasinier', {'Magasinier'}),
                ('Chef de chantier', set()),
                ('', {'Administrateur', *responsables})):
            step = self._etape(role)
            for nom, compte in self.comptes.items():
                with self.subTest(role=role, compte=nom):
                    oui = nom == 'Directeur' or nom in attendus
                    self.assertEqual(
                        self._accepte_par(compte, step),
                        dict.fromkeys(
                            ('boite', 'directe', 'lot', 'lot du moteur'),
                            oui))

    def test_le_refus_du_lot_nomme_le_role_de_chaque_etape(self):
        """R4-2 — jamais « palier Responsable ou Admin » pour une étape
        réservée à un autre rôle."""
        roles = ('Magasinier', 'Commercial')
        steps = [self._etape(role) for role in roles]
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION='Bearer ' + str(
            AccessToken.for_user(self.comptes['Technicien'])))
        resultats = api.post(URL_MASSE, {
            'items': [{'source': 'workflow', 'id': s.pk} for s in steps],
            'decision': 'approuver'}, format='json').data['resultats']
        self.assertEqual(
            {r['id']: r['detail'] for r in resultats},
            {s.pk: f'Cette étape se décide par un compte au rôle « {role} ».'
             for s, role in zip(steps, roles)})

    def test_le_suppleant_decide_avec_le_role_de_l_absent(self):
        from apps.automation.models import ApprovalDelegation
        now = timezone.now()
        suppleant = self.comptes['Commercial responsable']
        step = self._etape('Administrateur')
        ApprovalDelegation.objects.create(
            company=self.company, suppleant=suppleant,
            delegant=self.comptes['Administrateur'],
            date_debut=now - datetime.timedelta(days=1),
            date_fin=now + datetime.timedelta(days=1))
        reponses = self._accepte_par(suppleant, step)
        self.assertEqual(
            (reponses['boite'], reponses['directe'], reponses['lot']),
            (True, True, True))

    def test_un_commercial_absent_se_fait_remplacer_pour_son_etape(self):
        from apps.automation.models import ApprovalDelegation
        now = timezone.now()
        suppleant = self.comptes['Technicien']
        step = self._etape('Commercial')
        ApprovalDelegation.objects.create(
            company=self.company, suppleant=suppleant,
            delegant=self.comptes['Commercial'],
            date_debut=now - datetime.timedelta(days=1),
            date_fin=now + datetime.timedelta(days=1))
        reponses = self._accepte_par(suppleant, step)
        self.assertEqual(
            (reponses['boite'], reponses['directe'], reponses['lot']),
            (True, True, True))

    def test_le_demandeur_ne_decide_jamais_sa_propre_etape(self):
        compte = self.comptes['Commercial']
        self.assertEqual(
            self._accepte_par(compte, self._etape('Commercial', compte)),
            dict.fromkeys(
                ('boite', 'directe', 'lot', 'lot du moteur'), False))

    def test_un_role_nomme_directeur_sans_son_droit_ne_decide_pas(self):
        from apps.roles.models import Role
        faux = User.objects.create_user(
            username='g1 faux', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='directeur',
                permissions=['crm_voir']))
        self.assertEqual(
            self._accepte_par(faux, self._etape('Directeur')),
            dict.fromkeys(
                ('boite', 'directe', 'lot', 'lot du moteur'), False))
