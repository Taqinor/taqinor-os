"""L5 accueil : qui voit et décide quoi dans la boîte, rôle par rôle."""
import datetime
from collections import Counter
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.automation.models import (
    ApprovalDelegation, ApprovalRequest, ApprovalRequestType,
    AutomationApproval)
from apps.ged.models import Cabinet, Document, Folder
from apps.installations.models_demande_achat import DemandeAchat, DemandeAchatLigne
from apps.reporting.tests_approbations import ApprobationsBase
from authentication.models import Company
from core.models import (
    WorkflowDefinition, WorkflowStepDefinition, WorkflowStepInstance)
from core import workflow as core_workflow

User = get_user_model()


class RolesBase(ApprobationsBase):
    """Un compte par rôle, et une demande de chaque source."""

    def setUp(self):
        super().setUp()
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        self.tiers = User.objects.create_user(
            username='l5_tiers', password='x', company=self.company)
        self.comptes = {
            nom: User.objects.create_user(
                username=f'l5_{i}', password='x', company=self.company,
                role=Role.objects.create(
                    company=self.company, nom=nom, est_systeme=True,
                    permissions=list(codes)))
            for i, (nom, codes) in enumerate(CANONICAL_SYSTEM_ROLES)}
        for palier in ('normal', 'responsable', 'admin'):
            self.comptes[f'sans rôle fin, {palier}'] = User.objects.create_user(
                username=f'l5_legacy_{palier}', password='x',
                company=self.company, role_legacy=palier)
        self.comptes['superutilisateur'] = User.objects.create_superuser(
            username='l5_super', password='x', company=self.company)
        cab = Cabinet.objects.create(company=self.company, nom='L5')
        self.dossier = Folder.objects.create(
            company=self.company, cabinet=cab, nom='L5')
        self.circuit = WorkflowDefinition.objects.create(
            company=self.company, code='l5', nom='L5')
        WorkflowStepDefinition.objects.create(
            definition=self.circuit, ordre=1, nom='Accord')

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def _demandes(self, demandeur, approbateur):
        """Une demande de ``demandeur`` par source ; un second document a un
        approbateur désigné, une seconde demande libre est réservée aux
        administrateurs."""
        from apps.ged.models import APPROBATION_EN_ATTENTE, DemandeApprobation
        for palier in ApprovalRequestType.ApproverTier.values:
            ApprovalRequest.objects.create(
                company=self.company, demandeur=demandeur,
                request_type=ApprovalRequestType.objects.get_or_create(
                    company=self.company, nom=f'L5 {palier}',
                    defaults={'palier_approbateur': palier})[0])
        AutomationApproval.objects.create(
            company=self.company, requested_by=demandeur,
            status=AutomationApproval.Status.PENDING)
        for nom, designe in (('libre', None), ('désigné', approbateur)):
            DemandeApprobation.objects.create(
                company=self.company, demandeur=demandeur,
                approbateur=designe, statut=APPROBATION_EN_ATTENTE,
                document=Document.objects.create(
                    company=self.company, folder=self.dossier, nom=nom))
        DemandeAchat.objects.create(
            company=self.company, objet='L5', created_by=demandeur,
            reference=f'L5-{DemandeAchat.objects.count()}',
            statut=DemandeAchat.Statut.SOUMISE)
        core_workflow.demarrer_workflow(
            self.circuit, demandeur or self.company, self.company,
            user=demandeur)

    def _decider_seule(self, compte, source, pk, decision='approuver',
                       entete=True, **corps):
        """``decider/`` ; l'en-tête part avec un ``motif_passe_outre``."""
        entetes = ({'X-Taqinor-Passe-Outre': 'directeur'}
                   if entete and 'motif_passe_outre' in corps else {})
        return self._api(compte).post(self._url() + 'decider/', {
            'source': source, 'id': pk, 'decision': decision,
            'motif': 'Essai', **corps}, format='json', headers=entetes)

    def _deleguer(self, delegant, suppleant, debut=-1, fin=1, societe=None):
        maintenant = timezone.now()
        return ApprovalDelegation.objects.create(
            company=societe or self.company, delegant=delegant,
            suppleant=suppleant,
            date_debut=maintenant + datetime.timedelta(days=debut),
            date_fin=maintenant + datetime.timedelta(days=fin))

    def _confiees(self, compte):
        """Ce que la file confie à ``compte`` au nom d'un absent."""
        return [it for it in self._api(compte).get(self._url()).data['items']
                if it['au_nom_de']]


class TestDroitEgalDecision(RolesBase):
    """L5 (H4, A2) — ce que la file dit décidable est exactement ce que
    ``decider/`` accepte, rôle par rôle et source par source."""

    def _decidees_pour_de_vrai(self, compte, decision='approuver'):
        """Les demandes que ``decider/`` accepte de ``compte``, chacune
        rejouée puis annulée."""
        from apps.reporting import approbations
        acceptees = set()
        for source in approbations.SOURCES:
            for it in approbations._lignes_en_attente(source, self.company):
                with transaction.atomic():
                    resp = self._decider_seule(
                        compte, source, it['id'], decision)
                    if resp.status_code == 409:
                        # H7 — sa propre demande : l'accord écrit du Directeur.
                        self.assertEqual(it['demandeur'], compte.username)
                        resp = self._decider_seule(
                            compte, source, it['id'], decision,
                            motif_passe_outre='Urgence')
                    transaction.set_rollback(True)
                if resp.status_code == 200:
                    acceptees.add((source, it['id']))
        return acceptees

    def test_chaque_role_chaque_source(self):
        from apps.stock.models import AchatsParametres
        self._demandes(self.tiers, self.comptes['Commercial'])
        self._demandes(None, None)
        for strict in (False, True):
            AchatsParametres.objects.update_or_create(
                company=self.company, defaults={'sod_stricte': strict})
            for nom, compte in self.comptes.items():
                with self.subTest(role=nom, separation_stricte=strict), \
                        transaction.atomic():
                    self._demandes(compte, self.tiers)
                    self._file_egale_decision(compte)
                    transaction.set_rollback(True)

    def _file_egale_decision(self, compte):
        resp = self._api(compte).get(self._url())
        self.assertEqual(resp.status_code, 200, resp.data)
        lignes = resp.data['items']
        dites = {(it['source'], it['id']) for it in lignes
                 if it['peut_decider']}
        self.assertEqual(dites, self._decidees_pour_de_vrai(compte))
        for it in lignes:
            self.assertEqual(
                it['motif_blocage'] is None, it['peut_decider'], it)
            self.assertEqual(
                it['ma_demande'], it['demandeur'] == compte.username, it)
        if not resp.data['voit_tout']:
            self.assertEqual(len(dites), len(lignes))
        compteur = self._api(compte).get(
            '/api/django/notifications/attention-summary/')
        self.assertEqual(compteur.data, {'approbations': len(dites)})

    def test_refuser_suit_la_meme_regle(self):
        self._demandes(self.comptes['Responsable'], self.tiers)
        self._demandes(self.tiers, None)
        for nom in ('Directeur', 'Responsable', 'Commercial'):
            with self.subTest(role=nom):
                compte = self.comptes[nom]
                resp = self._api(compte).get(self._url())
                self.assertEqual(
                    {(it['source'], it['id']) for it in resp.data['items']
                     if it['peut_decider']},
                    self._decidees_pour_de_vrai(compte, 'refuser'))

    def test_directeur_voit_tout_et_lui_seul(self):
        self._demandes(self.tiers, self.comptes['Commercial'])
        from apps.reporting import approbations
        attendu = {
            (source, it['id'])
            for source in approbations.SOURCES
            for it in approbations._lignes_en_attente(source, self.company)}
        voient_tout = set()
        for nom, compte in self.comptes.items():
            resp = self._api(compte).get(self._url())
            self.assertEqual(resp.data['vue'], 'a_decider')
            if resp.data['voit_tout']:
                voient_tout.add(nom)
                self.assertEqual({(it['source'], it['id'])
                                  for it in resp.data['items']}, attendu)
        self.assertEqual(voient_tout, {
            'Directeur', 'sans rôle fin, admin', 'superutilisateur'})

    def test_lire_la_file_n_ecrit_rien_au_journal(self):
        from apps.audit.models import AuditLog
        self._demandes(self.comptes['Responsable'], None)
        self._demandes(self.comptes['Administrateur'], None)
        avant = AuditLog.objects.count()
        for nom in ('Responsable', 'Administrateur', 'Commercial'):
            self._api(self.comptes[nom]).get(self._url())
        self.assertEqual(AuditLog.objects.count(), avant)

    def test_compteur_en_nombre_constant_de_requetes(self):
        from apps.reporting.approbations_droits import compter_a_decider

        def mesurer():
            compte = User.objects.get(pk=self.comptes['Responsable'].pk)
            with CaptureQueriesContext(connection) as requetes:
                nombre = compter_a_decider(compte)
            return nombre, len(requetes)
        self._demandes(self.tiers, None)
        nombre, requetes = mesurer()
        for _ in range(4):
            self._demandes(self.tiers, None)
        self.assertEqual(mesurer(), (nombre * 5, requetes))

    def test_vue_inconnue_refusee(self):
        resp = self.resp_api.get(self._url() + '?vue=autre')
        self.assertEqual(resp.status_code, 400)

    def test_suppleant_de_chaque_role(self):
        suppleant = self.comptes['Commercial']
        for demandeur in (self.tiers, suppleant, None):
            self._demandes(demandeur, self.tiers)
        for nom, delegant in self.comptes.items():
            if delegant == suppleant:
                continue
            with self.subTest(delegant=nom), transaction.atomic():
                self._demandes(delegant, self.tiers)
                self._deleguer(delegant, suppleant)
                self._file_egale_decision(suppleant)
                confiees = self._confiees(suppleant)
                # Deux demandes étrangères (tiers, système) par source.
                attendu = {'automation': 2, 'workflow': 2, 'demande_libre': (
                    4 if delegant.is_admin_role else 2)}
                if delegant.menu_tier not in ('admin', 'responsable'):
                    attendu = {}
                self.assertEqual(
                    Counter(it['source'] for it in confiees), attendu)
                for it in confiees:
                    self.assertEqual(it['au_nom_de'], {
                        'id': delegant.pk, 'nom': delegant.username})
                    self.assertFalse(it['ma_demande'])
                    self.assertNotEqual(it['demandeur'], delegant.username)
                transaction.set_rollback(True)

    def test_suppleant_seulement_pendant_la_periode_et_dans_la_societe(self):
        suppleant = self.comptes['Commercial']
        absent = self.comptes['Responsable']
        self._demandes(self.tiers, self.tiers)
        ailleurs = User.objects.create_user(
            username='l5_ailleurs', password='x', company=self.other_company,
            role_legacy='admin')
        for nom, delegation in {
                'terminée': {'debut': -9, 'fin': -1},
                'à venir': {'debut': 1, 'fin': 9},
                'ligne d’une autre société': {'societe': self.other_company},
                'délégant d’une autre société': {'delegant': ailleurs},
                }.items():
            with self.subTest(nom), transaction.atomic():
                self._deleguer(**{
                    'delegant': absent, 'suppleant': suppleant, **delegation})
                self.assertEqual(self._confiees(suppleant), [])
                self._file_egale_decision(suppleant)
                transaction.set_rollback(True)
        self._deleguer(absent, suppleant)
        self.assertTrue(self._confiees(suppleant))
        absent.is_active = False
        absent.save()
        self.assertEqual(self._confiees(suppleant), [])
        self._file_egale_decision(suppleant)

    def test_delegation_ne_se_transmet_pas(self):
        self._demandes(self.tiers, self.tiers)
        relais, dernier = self.comptes['Commercial'], self.comptes['Technicien']
        self._deleguer(self.comptes['Responsable'], relais)
        self._deleguer(relais, dernier)
        self.assertTrue(self._confiees(relais))
        self.assertEqual(self._confiees(dernier), [])

    def test_decision_notee_au_nom_de(self):
        from apps.audit.models import AuditLog
        suppleant = self.comptes['Commercial']
        absent = self.comptes['Directeur']
        self._demandes(self.tiers, self.tiers)
        self._deleguer(absent, suppleant)
        for it in self._confiees(suppleant):
            resp = self._api(suppleant).post(self._url() + 'decider/', {
                'source': it['source'], 'id': it['id'],
                'decision': 'approuver'}, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        for req in ApprovalRequest.objects.all():
            self.assertEqual((req.status, req.decided_by,
                              req.decided_on_behalf_of),
                             ('approved', suppleant, absent))
        etape = WorkflowStepInstance.objects.get()
        mention = f'{suppleant} au nom de {absent}'
        self.assertIn(mention, etape.commentaire)
        approval = AutomationApproval.objects.get()
        self.assertEqual(approval.decided_by, suppleant)
        ligne = AuditLog.objects.get(
            detail__contains=mention, object_id=str(approval.pk))
        self.assertEqual((ligne.user, ligne.company),
                         (suppleant, self.company))

    def test_une_seule_voix_par_personne(self):
        suppleant = self.comptes['Commercial']
        absent = self.comptes['Responsable']
        self._deleguer(absent, suppleant)
        self._demandes(self.tiers, self.tiers)
        ApprovalRequestType.objects.update(min_approbations=2)
        req = ApprovalRequest.objects.get(
            request_type__palier_approbateur='responsable')

        def decider(compte):
            return self._api(compte).post(self._url() + 'decider/', {
                'source': 'demande_libre', 'id': req.pk,
                'decision': 'approuver'}, format='json').status_code
        self.assertEqual(decider(suppleant), 200)
        self.assertNotEqual(decider(suppleant), 200)
        # La voix de l'absent a servi : ni lui ni un autre suppléant.
        self.assertEqual(decider(absent), 400)
        self._deleguer(absent, self.comptes['Technicien'])
        self.assertNotEqual(decider(self.comptes['Technicien']), 200)
        req.refresh_from_db()
        self.assertEqual(req.status, 'pending')
        self.assertEqual(decider(self.comptes['Directeur']), 200)

    def test_suppleant_en_lot(self):
        suppleant = self.comptes['Commercial']
        absent = self.comptes['Responsable']
        self._deleguer(absent, suppleant)
        for demandeur in (self.tiers, self.tiers, suppleant, absent):
            self._demandes(demandeur, self.tiers)
        confiees = {(it['source'], it['id'])
                    for it in self._confiees(suppleant)}
        from apps.reporting import approbations
        items = [{'source': source, 'id': it['id']}
                 for source in ('automation', 'demande_libre', 'workflow')
                 for it in approbations._lignes_en_attente(source, self.company)]
        resp = self._api(suppleant).post(
            self._url() + 'decider-en-masse/',
            {'items': items, 'decision': 'approuver'}, format='json')
        self.assertEqual(
            {(r['source'], r['id']) for r in resp.data['resultats']
             if r['ok']}, confiees)
        self.assertEqual(len(resp.data['resultats']), len(items))
        self.assertEqual(WorkflowStepInstance.objects.filter(
            commentaire__contains=f'au nom de {absent}').count(), 2)

    def test_lot_du_suppleant_garde_ses_bornes(self):
        """Comme pour un responsable : jamais deux natures dans un même geste,
        jamais une étape à formulaire décidée sans la lire."""
        from core.models import FormulaireDefinition
        suppleant = self.comptes['Commercial']
        self._deleguer(self.comptes['Responsable'], suppleant)
        for cible in (self.company, self.dossier):
            core_workflow.demarrer_workflow(
                self.circuit, cible, self.company, user=self.tiers)

        def lot():
            return self._api(suppleant).post(
                self._url() + 'decider-en-masse/', {
                    'items': [{'source': 'workflow', 'id': s.pk} for s in
                              WorkflowStepInstance.objects.order_by('pk')],
                    'decision': 'approuver'}, format='json').data['resultats']
        self.assertEqual([r['ok'] for r in lot()], [False, False])
        WorkflowStepInstance.objects.order_by('pk').last().delete()
        formulaire = FormulaireDefinition.objects.create(
            company=self.company, nom='L5', schema=[])
        WorkflowStepDefinition.objects.update(formulaire=formulaire)
        (refus,) = lot()
        self.assertFalse(refus['ok'])
        self.assertIn('seule', refus['detail'])

    SOURCES_PASSE_OUTRE = ('automation', 'demande_libre', 'workflow')

    def _siennes(self, compte, sources=SOURCES_PASSE_OUTRE):
        """Les demandes de ``compte`` en attente, lues dans sa file."""
        return [it for it in self._api(compte).get(self._url()).data['items']
                if it['ma_demande'] and it['source'] in sources]

    def _passe_outre_au_journal(self):
        from apps.audit.models import AuditLog
        return AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur')

    def test_directeur_sur_sa_propre_demande(self):
        """H7 — 409 sans accord, puis l'en-tête ET un motif, et le journal."""
        directeur = self.comptes['Directeur']
        for decision in ('approuver', 'refuser'):
            self._demandes(directeur, self.tiers)
            siennes = self._siennes(directeur)
            self.assertEqual(len(siennes), 4)
            for it in siennes:
                with self.subTest(source=it['source'], decision=decision):
                    self.assertTrue(it['peut_decider'])
                    cible = (directeur, it['source'], it['id'], decision)
                    avant = self._passe_outre_au_journal().count()
                    resp = self._decider_seule(*cible)
                    self.assertEqual(resp.status_code, 409, resp.data)
                    self.assertEqual(resp.data['passe_outre'], 'directeur')
                    self.assertIn('votre', resp.data['detail'].lower())
                    # Un motif sans l'en-tête n'est pas un accord.
                    self.assertEqual(self._decider_seule(
                        *cible, entete=False,
                        motif_passe_outre='Urgence').status_code, 409)
                    # Ni l'en-tête sans motif.
                    for vide in ('', '   ', None, 3):
                        resp = self._decider_seule(
                            *cible, motif_passe_outre=vide)
                        self.assertEqual(resp.status_code, 400, resp.data)
                    self.assertIn(it['id'], [
                        x['id'] for x in self._siennes(
                            directeur, (it['source'],))])
                    self.assertEqual(
                        self._passe_outre_au_journal().count(), avant)
                    resp = self._decider_seule(
                        *cible, motif_passe_outre='Chantier à l’arrêt')
                    self.assertEqual(resp.status_code, 200, resp.data)
                    ligne = self._passe_outre_au_journal().latest('pk')
                    self.assertEqual(
                        self._passe_outre_au_journal().count(), avant + 1)
                    self.assertIn('Chantier à l’arrêt', ligne.detail)
                    self.assertEqual(
                        (ligne.user, ligne.company, ligne.object_id),
                        (directeur, self.company, str(it['id'])))

    def test_directeur_par_les_routes_directes(self):
        """H7, H11 — Paramètres appelle les routes des automatisations : même
        garde que la boîte, même ligne au journal, motif gardé."""
        directeur = self.comptes['Directeur']
        api = self._api(directeur)
        routes = {'automation': 'approvals',
                  'demande_libre': 'approval-requests'}
        for geste in ('approve', 'reject'):
            self._demandes(directeur, self.tiers)
            for it in self._siennes(directeur, tuple(routes)):
                with self.subTest(source=it['source'], geste=geste):
                    url = (f"/api/django/automation/{routes[it['source']]}/"
                           f"{it['id']}/{geste}/")
                    entetes = {'X-Taqinor-Passe-Outre': 'directeur'}
                    avant = self._passe_outre_au_journal().count()
                    resp = api.post(url, {}, format='json')
                    self.assertEqual(resp.status_code, 409, resp.data)
                    self.assertEqual(resp.data['passe_outre'], 'directeur')
                    resp = api.post(url, {}, format='json', headers=entetes)
                    self.assertEqual(resp.status_code, 400, resp.data)
                    self.assertEqual(
                        self._passe_outre_au_journal().count(), avant)
                    resp = api.post(
                        url, {'motif_passe_outre': 'Urgence'}, format='json',
                        headers=entetes)
                    self.assertEqual(resp.status_code, 200, resp.data)
                    self.assertEqual(
                        self._passe_outre_au_journal().count(), avant + 1)
                    modele = (AutomationApproval
                              if it['source'] == 'automation'
                              else ApprovalRequest)
                    self.assertEqual(modele.objects.get(
                        pk=it['id']).decision_note, 'Urgence')

    def test_le_motif_de_la_route_directe_est_garde(self):
        """H11 — et l'administrateur y décide comme avant, sans accord."""
        admin = self.comptes['Administrateur']
        for demandeur in (self.tiers, admin):
            attente = AutomationApproval.objects.create(
                company=self.company, requested_by=demandeur,
                status=AutomationApproval.Status.PENDING)
            resp = self._api(admin).post(
                f'/api/django/automation/approvals/{attente.pk}/reject/',
                {'motif': 'Trop cher'}, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
            attente.refresh_from_db()
            self.assertEqual(attente.decision_note, 'Trop cher')

    def test_nombre_du_directeur_et_passe_outre_servis(self):
        """Le nombre de l'onglet est celui de la pastille, pas la longueur de
        la liste ; « Mes demandes » et la fiche disent aussi le passe-outre."""
        from apps.reporting.approbations_droits import compter_a_decider
        directeur = self.comptes['Directeur']
        self._demandes(directeur, self.tiers)
        api = self._api(directeur)
        data = api.get(self._url()).data
        self.assertEqual(data['a_decider'], compter_a_decider(directeur))
        self.assertLess(data['a_decider'], data['total'])
        (sienne,) = self._siennes(directeur, ('automation',))
        self.assertTrue(sienne['passe_outre'])
        suivies = api.get(self._url(), {'vue': 'mes_demandes'}).data
        self.assertIsNone(suivies['a_decider'])
        self.assertTrue(next(
            it for it in suivies['items'] if it['source'] == 'automation')[
                'passe_outre'])

    def test_noms_et_detail_d_une_demande(self):
        """Un nom, pas un identifiant ; deux demandes du même type se
        distinguent par ce que leur auteur a écrit."""
        self.tiers.first_name, self.tiers.last_name = 'Salma', 'Chraibi'
        self.tiers.save()
        ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Note de frais',
                champs_requis=['montant', 'motif'],
                palier_approbateur='responsable'),
            payload={'montant': '1 250,50', 'tiers': 'Hôtel Atlas',
                     'reference': 'F-12', 'motif': 'Salon de Rabat',
                     'hors_formulaire': 'x'})
        (it,) = [it for it in self._api(self.comptes['Responsable']).get(
            self._url()).data['items'] if it['source'] == 'demande_libre']
        self.assertEqual(it['demandeur'], 'Salma Chraibi')
        self.assertEqual(str(it['montant']), '1250.50')
        self.assertEqual(it['detail'], 'Hôtel Atlas · Référence : F-12 · Motif : Salon de Rabat')

    def test_formulaire_incomplet_se_dit_sans_cacher_l_etape(self):
        from core.models import FormulaireDefinition
        WorkflowStepDefinition.objects.update(
            formulaire=FormulaireDefinition.objects.create(
                company=self.company, nom='L5', schema=[
                    {'nom': 'km', 'type': 'nombre', 'requis': True}]))
        core_workflow.demarrer_workflow(
            self.circuit, self.company, self.company, user=self.tiers)
        responsable = self.comptes['Responsable']
        (it,) = self._api(responsable).get(self._url()).data['items']
        self.assertTrue(it['peut_decider'])
        self.assertIn('formulaire', it['detail'])
        self.assertEqual(self._decider_seule(
            responsable, 'workflow', it['id']).status_code, 400)
        self.assertEqual(self._decider_seule(
            responsable, 'workflow', it['id'], 'refuser').status_code, 200)

    def test_document_meme_droit_que_la_route_de_la_ged(self):
        """Rôle par rôle : un document sans approbateur désigné se décide dans
        la boîte exactement quand la route de la GED l'accepte."""
        from apps.ged.models import APPROBATION_EN_ATTENTE, DemandeApprobation
        demande = DemandeApprobation.objects.create(
            company=self.company, demandeur=self.tiers,
            statut=APPROBATION_EN_ATTENTE,
            document=Document.objects.create(
                company=self.company, folder=self.dossier, nom='Libre'))
        permis = set()
        for nom, compte in self.comptes.items():
            with self.subTest(role=nom), transaction.atomic():
                lignes = self._api(compte).get(self._url()).data['items']
                boite = self._decider_seule(compte, 'ged', demande.pk).status_code
                transaction.set_rollback(True)
            with transaction.atomic():
                ged = self._api(compte).post(
                    f'/api/django/ged/demandes-approbation/{demande.pk}/approuver/',
                    {}, format='json').status_code
                transaction.set_rollback(True)
            with self.subTest(role=nom):
                self.assertEqual(boite == 200, ged == 200, (boite, ged))
                self.assertEqual(
                    any(it['peut_decider'] for it in lignes), ged == 200)
            if ged == 200:
                permis.add(nom)
        self.assertIn('Directeur', permis)
        # Le rôle Technicien écrit dans les documents (``ged_gerer``).
        self.assertIn('Technicien', permis)
        for lecteur in ('Utilisateur', 'sans rôle fin, normal'):
            self.assertIn(lecteur, self.comptes)
            self.assertNotIn(lecteur, permis)

    def test_document_d_un_dossier_ferme(self):
        from unittest.mock import patch

        from apps.ged.models import Document as Doc
        self._demandes(self.tiers, None)
        with patch('apps.ged.selectors.documents_visible_to_user',
                   return_value=Doc.objects.none()):
            compte = self.comptes['sans rôle fin, responsable']
            lignes = self._api(compte).get(self._url()).data['items']
            self.assertNotIn('ged', {it['source'] for it in lignes})
            from apps.ged.models import DemandeApprobation
            self.assertEqual(self._decider_seule(
                compte, 'ged', DemandeApprobation.objects.first().pk
            ).status_code, 403)

    def test_ma_file_ne_montre_pas_les_demandes_libres_de_tous(self):
        ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Note de frais'))
        for nom in ('Technicien', 'sans rôle fin, normal'):
            resp = self._api(self.comptes[nom]).get(
                '/api/django/records/activities/ma-file/')
            self.assertEqual(resp.status_code, 200, resp.data)
            self.assertNotIn('Note de frais', str(resp.data))

    def test_montant_ambigu_reste_un_texte(self):
        from apps.reporting.approbations import _montant_demande
        for ecrit, lu in (
                ('1 250,50', '1250.50'), ('1250.5', '1250.5'), (1250, '1250'),
                ('1 250 DH', '1250'), ('1250 mad', '1250'),
                ('1\u202f250\u00a0Dhs', '1250'),
                ('1.250', None), ('1,250', None), ('1.250,50', None),
                ('12 50', None), ('-5', None), ('NaN', None), ('1e3', None),
                ('environ 300', None), ('', None), (None, None)):
            with self.subTest(ecrit=ecrit):
                montant = _montant_demande({'montant': ecrit})
                self.assertEqual(montant, None if lu is None else Decimal(lu))
        ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Note de frais'),
            payload={'montant': '1.250'})
        (it,) = self._api(self.comptes['Directeur']).get(
            self._url()).data['items']
        self.assertIsNone(it['montant'])
        self.assertIn('1.250', it['detail'])

    def test_piece_jointe_ouverte_par_qui_voit_la_demande(self):
        from unittest.mock import patch

        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Attachment
        type_ = ApprovalRequestType.objects.create(
            company=self.company, nom='Note de frais',
            palier_approbateur='responsable')
        demande, autre = (ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers, request_type=type_)
            for _ in range(2))
        piece = Attachment.objects.create(
            company=self.company, object_id=demande.pk, file_key='l5/x',
            content_type=ContentType.objects.get_for_model(ApprovalRequest),
            filename='recu.png', mime='image/png', size=3,
            uploaded_by=self.tiers)
        url = self._url() + 'demande_libre/{}/pieces/{}/'
        ailleurs = User.objects.create_user(
            username='l5_ailleurs', password='x', role_legacy='admin',
            company=Company.objects.create(nom='Ailleurs', slug='l5-ailleurs'))
        with patch('apps.records.storage.fetch_attachment',
                   return_value=(b'abc', None)):
            for compte in (self.comptes['sans rôle fin, responsable'],
                           self.comptes['Directeur'], self.tiers):
                fiche = self._api(compte).get(
                    self._url() + f'demande_libre/{demande.pk}/').data
                self.assertEqual(
                    [p['url'] for p in fiche['pieces']],
                    [url.format(demande.pk, piece.pk)])
                resp = self._api(compte).get(fiche['pieces'][0]['url'])
                self.assertEqual(resp.content, b'abc')
            for compte in (self.comptes['Technicien'], ailleurs):
                self.assertEqual(self._api(compte).get(
                    url.format(demande.pk, piece.pk)).status_code, 404)
            self.assertEqual(self._api(self.comptes['Directeur']).get(
                url.format(autre.pk, piece.pk)).status_code, 404)

    def test_fichier_et_champs_ensemble(self):
        """L5 (H6) — l'écran envoie les champs en texte JSON à côté du
        fichier ; un fichier refusé ne laisse aucune demande derrière lui."""
        from unittest.mock import patch

        from django.core.files.uploadedfile import SimpleUploadedFile
        req_type = ApprovalRequestType.objects.create(
            company=self.company, nom='Note de frais', enabled=True,
            champs_requis=['montant'], piece_jointe_obligatoire=True)

        def envoyer(payload, rendu):
            with patch('apps.records.storage.store_attachment',
                       return_value=rendu):
                return self._api(self.tiers).post(
                    '/api/django/automation/approval-requests/', {
                        'request_type': req_type.pk, 'payload': payload,
                        'file': SimpleUploadedFile('r.pdf', b'%PDF-1.4')},
                    format='multipart')

        refuse = envoyer('{"montant": "250"}', (None, 'Fichier refusé.'))
        self.assertEqual(refuse.status_code, 400, refuse.data)
        self.assertEqual(ApprovalRequest.objects.count(), 0)
        for illisible in ('[1]', 'x'):
            self.assertEqual(envoyer(illisible, ({}, None)).status_code, 400)
        envoye = envoyer('{"montant": "250"}', ({
            'file_key': 'l5/r', 'filename': 'r.pdf', 'size': 8,
            'mime': 'application/pdf'}, None))
        self.assertEqual(envoye.status_code, 201, envoye.data)
        self.assertEqual(
            ApprovalRequest.objects.get().payload, {'montant': '250'})

    def test_passe_outre_du_seul_directeur(self):
        """L'en-tête n'ouvre rien aux autres ; l'Administrateur garde sa
        décision directe, sans la ligne du Directeur."""
        for nom, compte in self.comptes.items():
            with self.subTest(role=nom), transaction.atomic():
                self._demandes(compte, self.tiers)
                from apps.reporting import approbations
                attendu = {'Administrateur': {200}}.get(nom, {403})
                if nom in ('Directeur', 'sans rôle fin, admin',
                           'superutilisateur'):
                    attendu = {409}
                codes = {
                    self._decider_seule(
                        compte, source, it['id'], entete=attendu != {409},
                        motif_passe_outre='Moi').status_code
                    for source in self.SOURCES_PASSE_OUTRE
                    for it in approbations._lignes_en_attente(
                        source, self.company)}
                self.assertEqual(codes, attendu)
                self.assertFalse(self._passe_outre_au_journal().exists())
                transaction.set_rollback(True)

    def test_directeur_sur_son_propre_achat(self):
        """Un motif écrit et sa ligne au journal, comme les autres sources ;
        la demande d'achat d'un autre se décide sans rien de plus."""
        directeur = self.comptes['Directeur']
        self._demandes(directeur, self.tiers)
        (sienne,) = self._siennes(directeur, ('installations',))
        self.assertTrue(sienne['passe_outre'])
        seule = self._decider_seule(directeur, 'installations', sienne['id'])
        self.assertEqual(seule.status_code, 409, seule.data)
        lot = self._api(directeur).post(self._url() + 'decider-en-masse/', {
            'items': [{'source': 'installations', 'id': sienne['id']}],
            'decision': 'approuver'}, format='json')
        self.assertFalse(lot.data['resultats'][0]['ok'])
        self.assertFalse(self._passe_outre_au_journal().exists())
        self.assertEqual(self._decider_seule(
            directeur, 'installations', sienne['id'],
            motif_passe_outre='Urgence').status_code, 200)
        self.assertEqual(self._passe_outre_au_journal().count(), 1)

    def test_directeur_sur_la_demande_d_un_autre_sans_passe_outre(self):
        directeur = self.comptes['Directeur']
        self._demandes(self.tiers, self.tiers)
        for source in self.SOURCES_PASSE_OUTRE:
            for it in self._api(directeur).get(
                    self._url() + f'?source={source}').data['items']:
                if it['source'] == source:
                    self.assertEqual(self._decider_seule(
                        directeur, source, it['id'],
                        motif_passe_outre='Inutile').status_code, 200)
        self.assertFalse(self._passe_outre_au_journal().exists())

    def test_directeur_en_lot_sa_demande_a_part(self):
        directeur = self.comptes['Directeur']
        for decision in ('approuver', 'refuser'):
            with self.subTest(decision):
                self._demandes(directeur, self.tiers)
                self._demandes(self.tiers, self.tiers)
                siennes = {(it['source'], it['id'])
                           for it in self._siennes(directeur)}
                items = [
                    {'source': it['source'], 'id': it['id']}
                    for it in self._api(directeur).get(
                        self._url()).data['items']
                    if it['source'] in self.SOURCES_PASSE_OUTRE]
                resp = self._api(directeur).post(
                    self._url() + 'decider-en-masse/', {
                        'items': items, 'decision': decision,
                        'motif': 'Essai', 'motif_passe_outre': 'Urgence'},
                    format='json',
                    headers={'X-Taqinor-Passe-Outre': 'directeur'})
                refusees = {(r['source'], r['id']): r['detail']
                            for r in resp.data['resultats'] if not r['ok']}
                self.assertEqual(set(refusees), siennes)
                self.assertEqual(set(refusees.values()), {
                    'À décider seule, avec un motif.'})
                self.assertEqual(len(resp.data['resultats']), len(items))
        self.assertFalse(self._passe_outre_au_journal().exists())

    def test_push_ne_passe_jamais_outre(self):
        from apps.notifications.approval_tokens import make_approval_token
        directeur = self.comptes['Directeur']
        self._demandes(directeur, self.tiers)
        for it in self._siennes(directeur):
            with self.subTest(source=it['source']):
                jeton = make_approval_token(
                    user_id=directeur.pk, source=it['source'],
                    obj_id=it['id'], decision='approuver')
                resp = self._api(directeur).post(
                    self._url() + 'decider-push/',
                    {'token': jeton, 'motif_passe_outre': 'Urgence'},
                    format='json',
                    headers={'X-Taqinor-Passe-Outre': 'directeur'})
                self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(len(self._siennes(directeur)), 4)
        self.assertFalse(self._passe_outre_au_journal().exists())

    def test_suppleant_du_directeur_ne_passe_pas_outre(self):
        """Le passe-outre est à la personne : il ne se délègue pas."""
        directeur = self.comptes['Directeur']
        suppleant = self.comptes['Responsable']
        self._deleguer(directeur, suppleant)
        self._demandes(suppleant, self.tiers)
        self.assertEqual(self._siennes(suppleant), [])
        for it in self._siennes(directeur) or self._api(directeur).get(
                self._url()).data['items']:
            if it['source'] in self.SOURCES_PASSE_OUTRE:
                self.assertEqual(self._decider_seule(
                    suppleant, it['source'], it['id'],
                    motif_passe_outre='Urgence').status_code, 403)

    def test_suppleant_en_nombre_constant_de_requetes(self):
        from apps.reporting.approbations_droits import compter_a_decider
        self._deleguer(self.comptes['Responsable'], self.comptes['Commercial'])

        def mesurer():
            compte = User.objects.get(pk=self.comptes['Commercial'].pk)
            with CaptureQueriesContext(connection) as requetes:
                nombre = compter_a_decider(compte)
            return nombre, len(requetes)
        self._demandes(self.tiers, self.tiers)
        nombre, requetes = mesurer()
        for _ in range(4):
            self._demandes(self.tiers, self.tiers)
        self.assertEqual(mesurer(), (nombre * 5, requetes))


class VuesBase(RolesBase):
    def _vue(self, compte, vue='mes_demandes', **filtres):
        resp = self._api(compte).get(self._url(), {'vue': vue, **filtres})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['vue'], vue)
        self.assertEqual(resp.data['total'], len(resp.data['items']))
        return resp.data['items']


class TestMesDemandes(VuesBase):
    """L5 (H4) — « Mes demandes » : ce que le compte a demandé, dans tous ses
    états, avec les noms de ceux qui doivent décider."""

    def test_les_siennes_de_toutes_les_sources(self):
        moi = self.comptes['Commercial']
        self._demandes(moi, self.tiers)
        self._demandes(self.tiers, moi)
        lignes = self._vue(moi)
        self.assertEqual(Counter(it['source'] for it in lignes), {
            'automation': 1, 'demande_libre': 2, 'ged': 2,
            'installations': 1, 'workflow': 1})
        for it in lignes:
            self.assertTrue(it['ma_demande'], it)
            self.assertEqual(it['etat'], 'en_attente')
            self.assertFalse(it['peut_decider'], it)
            self.assertFalse(it['complement_possible'], it)
            self.assertEqual(
                [it['decide_par'], it['decide_le'], it['motif']], [None] * 3)
        self.assertEqual(self._vue(self.comptes['Technicien']), [])
        # La file « À décider » ne change pas de contenu.
        self.assertEqual(
            {it['demandeur'] for it in self._vue(moi, 'a_decider')},
            {self.tiers.username})

    def test_attend_nomme_ceux_qui_doivent_decider(self):
        directeur = self.comptes['Directeur']
        directeur.first_name, directeur.last_name = 'Dina', 'Alami'
        directeur.save()
        self._demandes(self.tiers, self.comptes['Commercial'])
        attendus = {}
        for source in ('automation', 'demande_libre', 'installations',
                       'workflow'):
            for it in self._vue(self.tiers, source=source):
                attendus[it['libelle']] = it['attend']
                # Ceux qui sont nommés sont ceux que la file sert.
                confiees = {
                    c.get_full_name() or c.username
                    for c in self.comptes.values()
                    if any(a['peut_decider'] and a['id'] == it['id']
                           for a in self._vue(c, 'a_decider', source=source))}
                self.assertEqual(
                    set(it['attend']) - {self.resp_user.username},
                    confiees, it)
        self.assertIn('Dina Alami', attendus['L5 admin'])
        self.assertNotIn(
            self.comptes['Responsable'].username, attendus['L5 admin'])
        par_document = {it['libelle']: it['attend']
                        for it in self._vue(self.tiers, source='ged')}
        self.assertEqual(par_document, {
            'Document libre': [],
            'Document désigné': [self.comptes['Commercial'].username]})

    def test_etats_du_contrat(self):
        from apps.automation.services import decide_request, request_more_info
        from apps.ged.models import DemandeApprobation
        directeur = self.comptes['Directeur']
        for _ in range(2):
            self._demandes(self.tiers, None)
        accordee, renvoyee, *_ = ApprovalRequest.objects.order_by('id')
        decide_request(accordee, decider=directeur, approve=True, note='Vu')
        request_more_info(renvoyee, user=directeur, motif='Quel chantier ?')
        refusee = AutomationApproval.objects.order_by('id').first()
        for source, objet, decision in (
                ('automation', refusee, 'refuser'),
                ('ged', DemandeApprobation.objects.order_by('id').first(),
                 'approuver')):
            self.assertEqual(self._decider_seule(
                directeur, source, objet.pk, decision).status_code, 200)
        decidees = {
            it['etat']: it for it in self._vue(self.tiers)
            if it['etat'] != 'en_attente' and it['source'] != 'ged'}
        self.assertEqual(
            {etat: (it['source'], it['id'], it['motif'])
             for etat, it in decidees.items()},
            {'approuvee': ('demande_libre', accordee.pk, 'Vu'),
             'complement': ('demande_libre', renvoyee.pk, 'Quel chantier ?'),
             'refusee': ('automation', refusee.pk, 'Essai')})
        documents = Counter(
            it['etat'] for it in self._vue(self.tiers, source='ged'))
        self.assertEqual(documents, {'approuvee': 1, 'en_attente': 3})
        for it in decidees.values():
            self.assertEqual(it['decide_par'], directeur.username)
            self.assertIsNotNone(it['decide_le'])
            self.assertEqual((it['attend'], it['en_retard']), ([], False))

    def test_montant_d_achat_masque_et_circuit_par_etapes(self):
        from apps.installations.models import EtapeApprobationAchat
        directeur = self.comptes['Directeur']
        sans_prix = self.comptes['Technicien']
        for compte in (sans_prix, directeur):
            self._demandes(compte, None)
            DemandeAchatLigne.objects.create(
                demande=DemandeAchat.objects.order_by('-id').first(),
                designation='Câble', quantite=2, prix_estime=50)
        self.assertEqual(
            self._vue(sans_prix, source='installations')[0]['montant'], None)
        ligne = self._vue(directeur, source='installations')[0]
        self.assertEqual(float(ligne['montant']), 100)
        EtapeApprobationAchat.objects.create(
            company=self.company, demande_id=ligne['id'], niveau=1)
        ligne = self._vue(directeur, source='installations')[0]
        self.assertEqual((ligne['peut_decider'], ligne['attend']), (False, []))
        self.assertIn('par étapes', ligne['motif_blocage'])

    def test_jamais_celles_d_une_autre_societe(self):
        ApprovalRequest.objects.create(
            company=self.other_company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.other_company, nom='Ailleurs'))
        AutomationApproval.objects.create(
            company=self.other_company, requested_by=self.tiers)
        self.assertEqual(self._vue(self.tiers), [])

    def test_nombre_constant_de_requetes(self):
        def mesurer():
            with CaptureQueriesContext(connection) as ctx:
                self._vue(self.tiers, source='demande_libre')
            return len(ctx)
        self._demandes(self.tiers, None)
        mesurer()
        avant = mesurer()
        self._demandes(self.tiers, None)
        self.assertEqual(mesurer(), avant)


class TestDecidees(VuesBase):
    """L5 (H4) — « Décidées » : 60 jours de décisions, les siennes et celles
    prises en son nom ; toutes pour le Directeur."""

    SOURCES = ('automation', 'demande_libre', 'ged')

    def _decider_tout(self, compte, decision='approuver'):
        """``compte`` décide une demande neuve de chaque source suivie."""
        self._demandes(self.tiers, None)
        faites = set()
        for it in self._vue(compte, 'a_decider'):
            if it['source'] in self.SOURCES and it['peut_decider']:
                self.assertEqual(self._decider_seule(
                    compte, it['source'], it['id'], decision).status_code, 200)
                faites.add((it['source'], it['id']))
        return faites

    def _decidees(self, compte):
        return {(it['source'], it['id']): it
                for it in self._vue(compte, 'decidees')}

    def test_les_siennes_et_tout_pour_le_directeur(self):
        directeur = self.comptes['Directeur']
        refusees = self._decider_tout(directeur, 'refuser')
        siennes = self._decider_tout(self.resp_user)
        self.assertEqual({source for source, _ in siennes}, set(self.SOURCES))
        lignes = self._decidees(self.resp_user)
        self.assertEqual(set(lignes), siennes)
        for it in lignes.values():
            self.assertEqual(
                (it['etat'], it['decide_par'], it['motif'], it['au_nom_de'],
                 it['peut_decider'], it['en_retard'], it['attend']),
                ('approuvee', self.resp_user.username, 'Essai', None,
                 False, False, []), it)
        toutes = self._decidees(directeur)
        self.assertEqual(set(toutes), refusees | siennes)
        self.assertEqual({toutes[cle]['etat'] for cle in refusees},
                         {'refusee'})
        # La plus récente d'abord.
        dates = [it['decide_le'] for it in toutes.values()]
        self.assertEqual(dates, sorted(dates, reverse=True))
        for nom in ('Commercial', 'Technicien'):
            self.assertEqual(self._decidees(self.comptes[nom]), {})

    def test_soixante_jours(self):
        from apps.automation.models import ApprovalDecision
        from apps.ged.models import DemandeApprobation
        self._decider_tout(self.resp_user)

        def dater(jours):
            le = timezone.now() - datetime.timedelta(days=jours)
            for modele, champ in (
                    (ApprovalRequest, 'decided_at'),
                    (ApprovalDecision, 'date_creation'),
                    (AutomationApproval, 'decided_at'),
                    (DemandeApprobation, 'decision_le')):
                modele.objects.exclude(**{champ: None}).update(**{champ: le})
            return {source for source, _ in self._decidees(self.resp_user)}
        self.assertEqual(dater(59), set(self.SOURCES))
        self.assertEqual(dater(61), set())
        self.assertEqual(self._decidees(self.comptes['Directeur']), {})

    def test_decidees_en_son_nom(self):
        absent, suppleant = self.resp_user, self.comptes['Commercial']
        self._deleguer(absent, suppleant)
        self._demandes(self.tiers, self.comptes['Technicien'])
        confiees = set()
        for it in self._confiees(suppleant):
            if it['source'] == 'workflow':
                continue
            self.assertEqual(self._decider_seule(
                suppleant, it['source'], it['id']).status_code, 200)
            confiees.add((it['source'], it['id']))
        self.assertEqual({s for s, _ in confiees},
                         {'automation', 'demande_libre'})
        for compte in (absent, suppleant, self.comptes['Directeur']):
            lignes = self._decidees(compte)
            self.assertEqual(set(lignes), confiees)
            for it in lignes.values():
                self.assertEqual(it['decide_par'], suppleant.username)
                self.assertEqual(it['au_nom_de'], {
                    'id': absent.pk, 'nom': absent.username}, it)

    def test_une_voix_sur_deux_reste_en_attente(self):
        from apps.automation.services import decide_request
        demande = ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Deux voix', min_approbations=2,
                palier_approbateur='responsable'))
        decide_request(demande, decider=self.resp_user, approve=True,
                       note='Pour moi oui')
        it = self._decidees(self.resp_user)[('demande_libre', demande.pk)]
        self.assertEqual(
            (it['etat'], it['decide_par'], it['motif'], it['peut_decider']),
            ('en_attente', self.resp_user.username, 'Pour moi oui', False))
        self.assertNotIn(self.resp_user.username, it['attend'])
        self.assertIn(self.comptes['Directeur'].username, it['attend'])

    def test_jamais_celles_d_une_autre_societe(self):
        AutomationApproval.objects.create(
            company=self.other_company, status='approved',
            decided_by=self.resp_user, decided_at=timezone.now())
        for compte in (self.resp_user, self.comptes['Directeur']):
            self.assertEqual(self._decidees(compte), {})


class TestDemandesLibres(ApprobationsBase):
    """L5 (H6, A1) — les demandes libres (note de frais, achat, congé) dans la
    même file que le reste."""

    def setUp(self):
        super().setUp()
        self.demandeur = User.objects.create_user(
            username='l5_dl', password='x', company=self.company)
        self.type = ApprovalRequestType.objects.create(
            company=self.company, nom='Note de frais',
            palier_approbateur=ApprovalRequestType.ApproverTier.RESPONSABLE)

    def _demande(self, **champs):
        return ApprovalRequest.objects.create(**{
            'company': self.company, 'request_type': self.type,
            'demandeur': self.demandeur, **champs})

    def _file(self, api=None):
        resp = (api or self.resp_api).get(self._url() + '?source=demande_libre')
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data['items']

    def _decider(self, req, decision='approuver', motif='', api=None):
        return (api or self.resp_api).post(self._url() + 'decider/', {
            'source': 'demande_libre', 'id': req.pk, 'decision': decision,
            'motif': motif}, format='json')

    def _second_responsable(self):
        compte = User.objects.create_user(
            username='l5_resp2', password='x', company=self.company,
            role_legacy='responsable')
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def test_ligne_de_la_file(self):
        req = self._demande(payload={'montant': '450.50'})
        sans_montant = self._demande(payload={'montant': 'à voir'})
        ligne, autre = self._file()
        self.assertEqual(ligne['id'], req.pk)
        self.assertEqual(ligne['libelle'], 'Note de frais')
        self.assertEqual(ligne['demandeur'], 'l5_dl')
        self.assertEqual(float(ligne['montant']), 450.5)
        self.assertTrue(ligne['complement_possible'])
        self.assertFalse(ligne['irreversible'])
        self.assertEqual((autre['id'], autre['montant']),
                         (sans_montant.pk, None))

    def test_approuver_puis_refuser(self):
        accordee, refusee = self._demande(), self._demande()
        self.assertEqual(self._decider(accordee).status_code, 200)
        self.assertEqual(
            self._decider(refusee, 'refuser', 'Hors budget').status_code, 200)
        accordee.refresh_from_db()
        refusee.refresh_from_db()
        self.assertEqual(accordee.status, 'approved')
        self.assertEqual(accordee.decided_by, self.resp_user)
        self.assertEqual((refusee.status, refusee.decision_note),
                         ('rejected', 'Hors budget'))
        self.assertEqual(self._file(), [])

    def test_deja_decidee_par_moi_attend_le_rang_suivant(self):
        self.type.min_approbations = 2
        self.type.sequence_approbateurs = (
            ApprovalRequestType.SequenceApprobateurs.SEQUENTIEL)
        self.type.save()
        req = self._demande()
        second = self._second_responsable()
        self.assertEqual(self._decider(req).status_code, 200)
        req.refresh_from_db()
        self.assertEqual(req.status, 'pending')
        self.assertEqual(self._file(), [])
        rejouee = self._decider(req)
        self.assertEqual(rejouee.status_code, 400)
        self.assertEqual(rejouee.data['detail'],
                         'Vous avez déjà décidé pour cette demande.')
        self.assertEqual([it['id'] for it in self._file(second)], [req.pk])
        self.assertEqual(self._decider(req, api=second).status_code, 200)
        req.refresh_from_db()
        self.assertEqual(req.status, 'approved')

    def test_demande_au_complement_quitte_la_file(self):
        from apps.automation.services import request_more_info
        req = self._demande()
        request_more_info(req, user=self.resp_user, motif='Joindre le reçu')
        self.assertEqual(self._file(), [])
        self.assertEqual(self._decider(req).status_code, 404)

    def test_en_lot(self):
        self.type.pk = None
        self.type.nom = 'Achat réservé'
        self.type.palier_approbateur = ApprovalRequestType.ApproverTier.ADMIN
        self.type.save()
        reservee = self._demande()
        self.type = ApprovalRequestType.objects.get(nom='Note de frais')
        bonne, mienne = self._demande(), self._demande(demandeur=self.resp_user)
        resp = self.resp_api.post(self._url() + 'decider-en-masse/', {
            'items': [{'source': 'demande_libre', 'id': r.pk}
                      for r in (reservee, mienne, bonne)],
            'decision': 'approuver'}, format='json')
        self.assertEqual(
            {r['id']: r['ok'] for r in resp.data['resultats']},
            {reservee.pk: False, mienne.pk: False, bonne.pk: True})

    def test_sa_propre_demande_et_palier_du_type_403(self):
        mienne = self._demande(demandeur=self.resp_user)
        self.assertEqual(self._decider(mienne).status_code, 403)
        simple = User.objects.create_user(
            username='l5_simple', password='x', company=self.company)
        api = APIClient()
        api.force_authenticate(simple)
        self.assertEqual(self._decider(self._demande(), api=api).status_code, 403)

    def test_autre_societe_invisible(self):
        autre = self._demande(
            company=self.other_company, demandeur=None,
            request_type=ApprovalRequestType.objects.create(
                company=self.other_company, nom='Ailleurs'))
        self.assertEqual(self._file(), [])
        self.assertEqual(self._decider(autre).status_code, 404)

    def test_motif_trop_long_dit_pourquoi(self):
        resp = self._decider(self._demande(), 'refuser', 'x' * 256)
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.data['detail'],
                         'Le motif dépasse 255 caractères.')
