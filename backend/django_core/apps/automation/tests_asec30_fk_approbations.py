"""ASEC30 — automatisations : FK inscriptibles bornées à la société, champs
posés par le serveur figés.

Constat C-ASEC-005 site (e) + C-ASEC-009 volet approbations : déclencheur
webhook, demande d'approbation et délégation acceptaient l'id d'une ligne
d'une AUTRE société ; une demande DÉCIDÉE restait modifiable ; le délégant
d'une délégation changeait au PATCH ; ``active_delegation_for`` ne filtrait
pas par société.
"""
from datetime import timedelta
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.automation import services
from apps.automation.models import (
    ActionType, ApprovalDelegation, ApprovalRequest, ApprovalRequestType,
    AutomationApproval, AutomationRule, IncomingWebhookTrigger, TriggerType,
)
from apps.notifications.models import Notification
from authentication.models import Company
from core import workflow
from core.models import WorkflowDefinition, WorkflowStepDefinition

User = get_user_model()
BASE = '/api/django/automation'


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _regle(company, nom):
    return AutomationRule.objects.create(
        company=company, nom=nom,
        trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
        action_type=ActionType.CREATE_ACTIVITY, action_config={'body': 'x'})


class AutomationFkTests(TestCase):
    def setUp(self):
        self.a = Company.objects.create(nom='ASEC30 A', slug='asec30-a')
        self.b = Company.objects.create(nom='ASEC30 B', slug='asec30-b')
        self.admin_a = User.objects.create_user(
            username='asec30_admin_a', password='x', role_legacy='admin',
            company=self.a)
        self.collegue_a = User.objects.create_user(
            username='asec30_collegue_a', password='x',
            role_legacy='normal', company=self.a)
        self.user_b = User.objects.create_user(
            username='asec30_user_b', password='x', role_legacy='admin',
            company=self.b)
        self.regle_a = _regle(self.a, 'Règle A')
        self.regle_a2 = _regle(self.a, 'Règle A2')
        self.regle_b = _regle(self.b, 'Règle B')
        self.trigger = IncomingWebhookTrigger.objects.create(
            company=self.a, rule=self.regle_a)
        self.type_a = ApprovalRequestType.objects.create(
            company=self.a, nom='Achat A')
        self.type_b = ApprovalRequestType.objects.create(
            company=self.b, nom='Achat B')
        self.demande = ApprovalRequest.objects.create(
            company=self.a, request_type=self.type_a,
            demandeur=self.collegue_a, payload={'montant': 100},
            status=ApprovalRequest.Status.APPROVED)
        maintenant = timezone.now()
        self.debut = maintenant - timedelta(days=1)
        self.fin = maintenant + timedelta(days=1)
        self.delegation = ApprovalDelegation.objects.create(
            company=self.a, delegant=self.admin_a, suppleant=self.collegue_a,
            date_debut=self.debut, date_fin=self.fin)
        self.api = _api(self.admin_a)

    def test_webhook_rule_etrangere_400(self):
        r = self.api.patch(f'{BASE}/incoming-webhooks/{self.trigger.pk}/',
                           {'rule': self.regle_b.pk}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('rule', r.data)
        r2 = self.api.patch(f'{BASE}/incoming-webhooks/{self.trigger.pk}/',
                            {'rule': 999999}, format='json')
        self.assertEqual(r2.status_code, 400, r2.data)
        self.trigger.refresh_from_db()
        self.assertEqual(self.trigger.rule_id, self.regle_a.pk)

    def test_request_type_etranger_400(self):
        self.demande.status = ApprovalRequest.Status.PENDING
        self.demande.save(update_fields=['status'])
        r = self.api.patch(f'{BASE}/approval-requests/{self.demande.pk}/',
                           {'request_type': self.type_b.pk}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('request_type', r.data)
        self.demande.refresh_from_db()
        self.assertEqual(self.demande.request_type_id, self.type_a.pk)

    def test_enf11_patch_rend_les_champs_nom_declares_requis(self):
        """Fuzz nocturne : sur PATCH (serializer partiel) ``default=None``
        faisait sauter ``decided_on_behalf_of_nom`` alors que le schema le
        declare requis -> la cle est toujours servie (null si vide)."""
        self.demande.status = ApprovalRequest.Status.PENDING
        self.demande.save(update_fields=['status'])
        r = _api(self.collegue_a).patch(
            f'{BASE}/approval-requests/{self.demande.pk}/',
            {'payload': {'montant': 150}}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        for cle in ('request_type_nom', 'demandeur_nom', 'decided_by_nom',
                    'decided_on_behalf_of_nom'):
            self.assertIn(cle, r.data)
        self.assertIsNone(r.data['decided_on_behalf_of_nom'])
        self.assertEqual(r.data['demandeur_nom'], self.collegue_a.username)

    def test_demande_decidee_figee(self):
        type_a2 = ApprovalRequestType.objects.create(
            company=self.a, nom='Autre A')
        r = self.api.patch(f'{BASE}/approval-requests/{self.demande.pk}/',
                           {'payload': {'montant': 999999},
                            'request_type': type_a2.pk}, format='json')
        self.assertEqual(r.status_code, 409, r.data)  # ASEC69 : refus d'état
        self.demande.refresh_from_db()
        self.assertEqual(self.demande.payload, {'montant': 100})
        self.assertEqual(self.demande.request_type_id, self.type_a.pk)
        self.assertEqual(self.demande.status,
                         ApprovalRequest.Status.APPROVED)

    def test_delete_demande_decidee_409(self):
        """APFS44 — le demandeur ne supprime ni une demande décidée ni une
        demande à décision partielle (409, demande ET décisions intactes) ;
        en attente sans décision : 204. Mutant : retirer
        ``perform_destroy`` ⇒ 204, décisions 0."""
        from apps.automation.models import ApprovalDecision
        self.type_a.min_approbations = 2
        self.type_a.save(update_fields=['min_approbations'])
        api = _api(self.collegue_a)

        def demande(statut):
            return ApprovalRequest.objects.create(
                company=self.a, request_type=self.type_a,
                demandeur=self.collegue_a, payload={'montant': 1},
                status=statut)

        partielle = demande(ApprovalRequest.Status.PENDING)
        ApprovalDecision.objects.create(
            request=partielle, decided_by=self.admin_a,
            decision=ApprovalDecision.Decision.APPROVE)
        rejetee = demande(ApprovalRequest.Status.REJECTED)
        for req in (self.demande, partielle, rejetee):
            with self.subTest(statut=req.status):
                r = api.delete(f'{BASE}/approval-requests/{req.pk}/')
                self.assertEqual(r.status_code, 409, r.data)
                self.assertEqual(
                    r.data['detail'],
                    'Demande déjà décidée : suppression impossible.')
                self.assertTrue(
                    ApprovalRequest.objects.filter(pk=req.pk).exists())
        self.assertEqual(partielle.decisions.count(), 1)

        libre = demande(ApprovalRequest.Status.PENDING)
        r = api.delete(f'{BASE}/approval-requests/{libre.pk}/')
        self.assertEqual(r.status_code, 204)
        self.assertFalse(ApprovalRequest.objects.filter(pk=libre.pk).exists())

    def test_patch_en_attente_revalide_les_champs_requis(self):
        """APFS113 — PATCH d'une demande EN ATTENTE : les champs requis de
        son type sont rejoués (400, payload intact) ; complet : 200.
        Mutant : retirer l'appel ``validate_payload`` ⇒ 200, payload vidé."""
        type_taux = ApprovalRequestType.objects.create(
            company=self.a, nom='Taux A', champs_requis=['taux'])
        demande = ApprovalRequest.objects.create(
            company=self.a, request_type=type_taux,
            demandeur=self.collegue_a, payload={'taux': 10})
        api = _api(self.collegue_a)
        url = f'{BASE}/approval-requests/{demande.pk}/'

        r = api.patch(url, {'payload': {}}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertEqual(r.data['payload'],
                         ['Le champ « taux » est requis.'])
        demande.refresh_from_db()
        self.assertEqual(demande.payload, {'taux': 10})

        r = api.patch(url, {'payload': {'taux': 12}}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        demande.refresh_from_db()
        self.assertEqual(demande.payload, {'taux': 12})

    def test_patch_apres_premiere_decision_409(self):
        """ASEC69 (C-ASEC-VER4-020) — double approbation : dès la première
        décision, le demandeur ne change plus le montant (409) ; la décision
        reste, statut en attente. Avant toute décision : PATCH 200. Mutant :
        retirer ``decisions.exists()`` ⇒ échec."""
        from apps.automation.models import ApprovalDecision
        self.type_a.min_approbations = 2
        self.type_a.save(update_fields=['min_approbations'])
        self.demande.status = ApprovalRequest.Status.PENDING
        self.demande.save(update_fields=['status'])
        api = _api(self.collegue_a)
        url = f'{BASE}/approval-requests/{self.demande.pk}/'
        r = api.patch(url, {'payload': {'montant': 100}}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        ApprovalDecision.objects.create(
            request=self.demande, decided_by=self.admin_a,
            decision=ApprovalDecision.Decision.APPROVE)
        r = api.patch(url, {'payload': {'montant': 100000}}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.demande.refresh_from_db()
        self.assertEqual(self.demande.payload, {'montant': 100})
        self.assertEqual(self.demande.decisions.count(), 1)
        self.assertEqual(self.demande.status, ApprovalRequest.Status.PENDING)

    def test_delegation_suppleant_etranger_404(self):
        avant = ApprovalDelegation.objects.count()
        for champ in ('suppleant', 'delegant'):
            corps = {'delegant': self.admin_a.pk,
                     'suppleant': self.collegue_a.pk,
                     'date_debut': self.debut.isoformat(),
                     'date_fin': self.fin.isoformat()}
            corps[champ] = self.user_b.pk
            r = self.api.post(f'{BASE}/approval-delegations/', corps,
                              format='json')
            self.assertEqual(r.status_code, 404, r.data)  # ENF11 : IdInconnu404Mixin
            self.assertIn(champ, r.data)
        self.assertEqual(ApprovalDelegation.objects.count(), avant)
        r_ok = self.api.post(f'{BASE}/approval-delegations/', {
            'delegant': self.admin_a.pk, 'suppleant': self.collegue_a.pk,
            'date_debut': self.debut.isoformat(),
            'date_fin': self.fin.isoformat()}, format='json')
        self.assertEqual(r_ok.status_code, 201, r_ok.data)

    def test_delegant_fige_au_patch(self):
        r = self.api.patch(
            f'{BASE}/approval-delegations/{self.delegation.pk}/',
            {'delegant': self.collegue_a.pk}, format='json')
        self.assertIn(r.status_code, (200, 400), r.data)
        self.delegation.refresh_from_db()
        self.assertEqual(self.delegation.delegant_id, self.admin_a.pk)

    def test_active_delegation_filtre_societe(self):
        # Ligne incohérente d'une autre société portant le délégant de A.
        self.delegation.delete()
        ApprovalDelegation.objects.create(
            company=self.b, delegant=self.admin_a, suppleant=self.user_b,
            date_debut=self.debut, date_fin=self.fin)
        self.assertIsNone(services.active_delegation_for(self.admin_a))
        self.assertNotIn(
            self.admin_a.pk,
            services.visible_demandeur_ids_for(self.user_b) - {self.user_b.pk})
        propre = ApprovalDelegation.objects.create(
            company=self.a, delegant=self.admin_a, suppleant=self.collegue_a,
            date_debut=self.debut, date_fin=self.fin)
        self.assertEqual(services.active_delegation_for(self.admin_a), propre)

    def test_enf17_fk_lecture_seule_jamais_ecrites(self):
        """ENF17 — règle / comptes d'une autre société postés sur les
        sérialiseurs en lecture seule : jamais écrits (bornés si redevenus
        inscriptibles)."""
        from apps.automation.serializers import (
            AutomationApprovalSerializer, AutomationRuleVersionSerializer,
            AutomationRunSerializer,
        )
        ctx = {'request': SimpleNamespace(user=self.admin_a)}
        cas = (
            (AutomationRuleVersionSerializer, 'rule', self.regle_b.pk),
            (AutomationRunSerializer, 'rule', self.regle_b.pk),
            (AutomationApprovalSerializer, 'rule', self.regle_b.pk),
            (AutomationApprovalSerializer, 'requested_by', self.user_b.pk),
            (AutomationApprovalSerializer, 'decided_by', self.user_b.pk),
        )
        for cls, champ, valeur in cas:
            with self.subTest(serializer=cls.__name__, champ=champ):
                ser = cls(data={champ: valeur}, partial=True, context=ctx)
                self.assertTrue(ser.is_valid(), ser.errors)
                self.assertNotIn(champ, ser.validated_data)
                self.assertIn(champ, cls.same_company_fields)

    def test_un_responsable_ne_se_nomme_pas_suppleant(self):
        """L5 (H5) — une suppléance donne le pouvoir de l'absent : un
        responsable ne prend pas celui de l'administrateur, ni en créant la
        ligne, ni en changeant une ligne existante."""
        resp, autre = (User.objects.create_user(
            username=f'asec30_resp_{n}', password='x',
            role_legacy='responsable', company=self.a) for n in ('1', '2'))
        api, url = _api(resp), f'{BASE}/approval-delegations/'

        def creer(delegant, suppleant):
            return api.post(url, {
                'delegant': delegant.pk, 'suppleant': suppleant.pk,
                'date_debut': self.debut.isoformat(),
                'date_fin': self.fin.isoformat()}, format='json')

        for delegant, suppleant in (
                (self.admin_a, resp), (self.admin_a, autre), (autre, resp),
                # un complice, nommé à la place d'un autre responsable
                (autre, self.collegue_a)):
            r = creer(delegant, suppleant)
            self.assertEqual(r.status_code, 403, r.data)
        # Pour lui-même : permis.
        r = creer(resp, self.collegue_a)
        self.assertEqual(r.status_code, 201, r.data)
        # Sa propre ligne ne se retourne pas vers un autre absent.
        self.assertEqual(api.patch(
            f"{url}{r.data['id']}/", {'delegant': autre.pk},
            format='json').status_code, 403)
        # La suppléance de l'administrateur ne se détourne ni ne se prolonge.
        sienne = f'{url}{self.delegation.pk}/'
        for corps in ({'suppleant': resp.pk}, {'date_fin': (
                self.fin + timedelta(days=90)).isoformat()}):
            self.assertEqual(
                api.patch(sienne, corps, format='json').status_code, 403)
        self.assertEqual(api.delete(sienne).status_code, 403)

    def test_la_suppleance_dit_des_noms(self):
        self.collegue_a.first_name = 'Youssef'
        self.collegue_a.save()
        ligne = ApprovalDelegation.objects.create(
            company=self.a, delegant=self.admin_a, suppleant=self.collegue_a,
            date_debut=self.debut, date_fin=self.fin)
        data = _api(self.admin_a).get(
            f'{BASE}/approval-delegations/{ligne.pk}/').data
        self.assertEqual((data['delegant_nom'], data['suppleant_nom']),
                         ('asec30_admin_a', 'Youssef'))

    def test_seul_le_delegant_ou_un_admin_modifie_la_delegation(self):
        """L5 accueil S3 — le suppléant lit la délégation reçue sans la
        changer ; le délégant et un admin de la société la modifient."""
        now = timezone.now()
        suppleant = User.objects.create_user(
            username='asec30_suppleant_a', password='x',
            role_legacy='normal', company=self.a)
        deleg = ApprovalDelegation.objects.create(
            company=self.a, delegant=self.collegue_a, suppleant=suppleant,
            date_debut=now, date_fin=now + timedelta(days=1))
        url = f'{BASE}/approval-delegations/{deleg.pk}/'
        corps = {'date_fin': (now + timedelta(days=30)).isoformat()}
        api = _api(suppleant)
        self.assertEqual(api.get(url).status_code, 200)
        self.assertEqual(
            api.patch(url, corps, format='json').status_code, 403)
        self.assertEqual(api.delete(url).status_code, 403)
        autre = _api(self.user_b)
        self.assertEqual(
            autre.patch(url, corps, format='json').status_code, 404)
        self.assertEqual(autre.delete(url).status_code, 404)
        responsable = User.objects.create_user(
            username='asec30_resp_a', password='x',
            role_legacy='responsable', company=self.a)
        self.assertEqual(_api(responsable).patch(
            url, corps, format='json').status_code, 403)
        for autorise in (self.collegue_a, self.admin_a):
            resp = _api(autorise).patch(url, corps, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(_api(self.collegue_a).delete(url).status_code, 204)


class AvisDuSuppleantTests(TestCase):
    """L5 (H5) — le suppléant est prévenu quand on le nomme, puis reçoit les
    avis « approbation demandée » de la personne qu'il remplace."""

    def setUp(self):
        self.co = Company.objects.create(nom='Avis H5', slug='avis-h5')
        self.dg = self._compte('avis_dg', 'admin', 'Nadia', 'Alaoui')
        self.resp = self._compte('avis_resp', 'responsable', 'Omar', 'Tazi')
        self.sup = self._compte('avis_sup', 'normal')
        self.emp = self._compte('avis_emp', 'normal')
        self.type = ApprovalRequestType.objects.create(
            company=self.co, nom='Avance', champs_requis=[])

    def _compte(self, login, palier, prenom='', nom=''):
        return User.objects.create_user(
            username=login, password='x', role_legacy=palier, company=self.co,
            first_name=prenom, last_name=nom)

    def _remplace(self, delegant, suppleant=None, decalage=0):
        ici = timezone.now() + timedelta(days=decalage)
        return ApprovalDelegation.objects.create(
            company=self.co, delegant=delegant,
            suppleant=suppleant or self.sup,
            date_debut=ici - timedelta(days=1),
            date_fin=ici + timedelta(days=1))

    def _avis(self, compte):
        return list(Notification.objects.filter(
            recipient=compte, event_type='approval_requested').order_by('id'))

    def _demande_libre(self, demandeur=None):
        return services.submit_request(
            request_type=self.type, demandeur=demandeur or self.emp,
            company=self.co, payload={})

    def _automation(self, demandeur=None):
        return AutomationApproval.objects.create(
            company=self.co, rule=_regle(self.co, 'Règle'),
            description='Remise de 12 %', requested_by=demandeur or self.emp)

    def _etape(self, demandeur=None):
        wf = WorkflowDefinition.objects.create(
            company=self.co, nom='Avis',
            code=f'avis-h5-{WorkflowDefinition.objects.count()}')
        WorkflowStepDefinition.objects.create(
            definition=wf, ordre=1, nom='Visa')
        return workflow.demarrer_workflow(
            wf, self.co, self.co, user=demandeur or self.emp)

    def _nommer(self, compte, **corps):
        return _api(compte).post(
            f'{BASE}/approval-delegations/',
            {'suppleant': self.sup.pk, 'date_debut': '2099-08-03T08:00:00Z',
             'date_fin': '2099-08-10T18:00:00Z', **corps}, format='json')

    def test_prevenu_quand_on_le_nomme(self):
        rep = self._nommer(self.dg)
        self.assertEqual(rep.status_code, 201, rep.data)
        (avis,) = self._avis(self.sup)
        self.assertIn('Nadia Alaoui', avis.body)
        self.assertIn('du 03/08/2099 au 10/08/2099', avis.body)
        self.assertEqual(avis.link, '/approbations')
        self.assertEqual(self._avis(self.dg), [])

    def test_prevenu_du_changement_de_periode_ou_de_personne(self):
        pk = self._nommer(self.dg).data['id']
        url = f'{BASE}/approval-delegations/{pk}/'
        api = _api(self.dg)
        memes = {'date_fin': '2099-08-10T18:00:00Z'}
        self.assertEqual(api.patch(url, memes, format='json').status_code, 200)
        self.assertEqual(len(self._avis(self.sup)), 1)
        api.patch(url, {'date_fin': '2099-08-12T18:00:00Z'}, format='json')
        self.assertIn('au 12/08/2099', self._avis(self.sup)[-1].body)
        api.patch(url, {'suppleant': self.emp.pk}, format='json')
        self.assertEqual(len(self._avis(self.emp)), 1)
        self.assertEqual(len(self._avis(self.sup)), 2)

    def test_recoit_les_avis_de_la_personne_remplacee(self):
        self._remplace(self.dg)
        for demander in (self._demande_libre, self._automation, self._etape):
            with self.subTest(source=demander.__name__):
                Notification.objects.all().delete()
                demander()
                (avis,) = self._avis(self.sup)
                self.assertIn('au nom de Nadia Alaoui', avis.body)
                self.assertTrue(avis.link.startswith('/approbations'))
                (sien,) = self._avis(self.dg)
                self.assertNotIn('au nom de', sien.body)

    def test_jamais_en_double(self):
        self._remplace(self.dg, self.resp)
        self._remplace(self.dg)
        self._remplace(self.resp)
        for demander in (self._demande_libre, self._automation, self._etape):
            with self.subTest(source=demander.__name__):
                Notification.objects.all().delete()
                demander()
                (avis,) = self._avis(self.resp)
                self.assertNotIn('au nom de', avis.body)
                self.assertEqual(len(self._avis(self.sup)), 1)

    def test_rien_hors_periode_ni_pour_ce_qu_il_ne_peut_pas_decider(self):
        self._remplace(self.dg, decalage=10)
        self._demande_libre()
        self.assertEqual(self._avis(self.sup), [])
        ApprovalDelegation.objects.all().delete()
        self._remplace(self.resp)
        for demander in (self._demande_libre, self._automation, self._etape):
            with self.subTest(source=demander.__name__):
                # La sienne, et celle de la personne qu'il remplace.
                demander(demandeur=self.sup)
                demander(demandeur=self.resp)
                self.assertEqual(self._avis(self.sup), [])
        # Un type réservé aux administrateurs dépasse le responsable absent.
        self.type.palier_approbateur = 'admin'
        self.type.save()
        self._demande_libre()
        self.assertEqual(self._avis(self.sup), [])

    def test_un_avis_en_panne_ne_bloque_rien(self):
        with mock.patch('apps.automation.selectors.suppleances_en_cours',
                        side_effect=RuntimeError('panne')):
            self._demande_libre()
            self._automation()
        self.assertEqual(len(self._avis(self.dg)), 2)
        with mock.patch('apps.notifications.services.notify',
                        side_effect=RuntimeError('panne')):
            self.assertEqual(self._nommer(self.dg).status_code, 201)
