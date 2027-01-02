"""APRF14 (C-APRF-004 + C-APRF-026) — ``reporting/pipeline/``,
``reporting/commercial/dashboard/`` et ``reporting/pipeline/velocity/`` à
requêtes CONSTANTES.

Sonde V_VB (avant) : +20 leads à 1 devis → ``pipeline/`` 42 → 181,
``commercial/dashboard/`` 50 → 110, ``velocity/`` 40 → 60 ; +200 devis actifs
→ ``pipeline/`` 41 → 441. Ici : le nombre de requêtes de chaque endpoint est
IDENTIQUE à deux tailles (base, puis +20 leads à 1 devis + changements
d'étape, puis +200 devis actifs), et les valeurs servies sont celles calculées
indépendamment (montants par étape = somme des ``total_ttc`` relus un à un,
durées moyennes par étape connues).

Test-du-test : remettre la requête ``LeadActivity`` par lead dans
``durees_par_etape`` ⇒ +1 requête par lead, ``test_requetes_constantes``
échoue ; retirer ``leads_avec_devis_totaux`` ⇒ idem.

Run :
    docker compose exec django_core python manage.py test \
        apps.reporting.tests_aprf14_pipeline_requetes -v 2
"""
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm import stages
from apps.crm.models import Client, Lead, LeadActivity
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from authentication.models import Company

User = get_user_model()

BASE = '/api/django/reporting'
ENDPOINTS = ('pipeline/', 'commercial/dashboard/', 'pipeline/velocity/')


class PipelineRequetesConstantesTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(nom='APRF14 Co', slug='aprf14-co')
        self.admin = User.objects.create_user(
            username='aprf14_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(user=self.admin)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client APRF14')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau 710W', sku='APRF14-PV',
            prix_vente=Decimal('1450'), quantite_stock=0)
        self.n = 0
        # Base : quelques leads, devis et changements d'étape.
        self._ajouter_leads(3)

    def _devis(self, lead=None):
        self.n += 1
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-APRF14-{self.n:04d}',
            client=self.client_obj, lead=lead, statut=Devis.Statut.ENVOYE,
            taux_tva=Decimal('20'))
        LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation=self.produit.nom,
            quantite=Decimal(str(1 + self.n % 9)),
            prix_unitaire=Decimal('1450'), remise=Decimal('0'))
        return devis

    def _ajouter_leads(self, nombre):
        maintenant = timezone.now()
        for _ in range(nombre):
            self.n += 1
            lead = Lead.objects.create(
                company=self.company, nom=f'Lead {self.n}',
                stage=stages.QUOTE_SENT)
            Lead.objects.filter(pk=lead.pk).update(
                date_creation=maintenant - timedelta(days=10))
            self._devis(lead)
            # NEW pendant 4 j, CONTACTED pendant 2 j, puis QUOTE_SENT.
            for jours, cle in ((6, stages.CONTACTED), (4, stages.QUOTE_SENT)):
                activite = LeadActivity.objects.create(
                    company=self.company, lead=lead,
                    kind=LeadActivity.Kind.MODIFICATION, field='stage',
                    new_value=stages.STAGE_LABELS[cle])
                LeadActivity.objects.filter(pk=activite.pk).update(
                    created_at=maintenant - timedelta(days=jours))

    def _compter(self, endpoint):
        # Échauffement : premier appel (profil société créé à la volée, etc.).
        self.assertEqual(self.api.get(f'{BASE}/{endpoint}').status_code, 200)
        with CaptureQueriesContext(connection) as ctx:
            reponse = self.api.get(f'{BASE}/{endpoint}')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return len(ctx.captured_queries)

    def _comptes(self):
        return {e: self._compter(e) for e in ENDPOINTS}

    def test_requetes_constantes(self):
        self._devis()  # un devis sans lead dès la base : 1 → 201 ensuite
        base = self._comptes()
        self._ajouter_leads(20)
        self.assertEqual(self._comptes(), base, '+20 leads à 1 devis')
        for _ in range(200):
            self._devis()
        self.assertEqual(self._comptes(), base, '+200 devis actifs')

    def _devis_signes(self, nombre):
        """ERR-PERF-SAV-REPORTING-N1 — devis ACCEPTÉS (classement + vélocité)
        de commerciaux distincts (propriétaire du lead) et de créateurs
        distincts : le cas de la société 1 (486 devis, 863 requêtes)."""
        for _ in range(nombre):
            self.n += 1
            vendeur = User.objects.create_user(
                username=f'aprf14_vendeur_{self.n}', password='x',
                role_legacy='commercial', company=self.company)
            lead = Lead.objects.create(
                company=self.company, nom=f'Lead signé {self.n}',
                stage=stages.SIGNED, owner=vendeur)
            devis = self._devis(lead)
            Devis.objects.filter(pk=devis.pk).update(
                statut=Devis.Statut.ACCEPTE, created_by=vendeur,
                date_acceptation=timezone.localdate())

    def test_dashboard_constant_avec_devis_signes(self):
        """ERR-PERF-SAV-REPORTING-N1 — même nombre de requêtes du tableau de
        bord commercial à 5 et à 50 devis signés, et CA HT par commercial égal
        à ``option_totaux`` relu devis par devis."""
        from apps.ventes.utils.options import option_totaux

        self._devis_signes(5)
        base = self._compter('commercial/dashboard/')
        base_pipeline = self._compter('pipeline/')
        self._devis_signes(45)
        self.assertEqual(self._compter('pipeline/'), base_pipeline,
                         'pipeline/ : 5 → 50 leads signés')
        self.assertEqual(self._compter('commercial/dashboard/'), base,
                         '5 → 50 devis signés')
        attendu = {
            d.lead.owner.username: str(Decimal(str(option_totaux(d)['ht'])))
            for d in Devis.objects.filter(
                company=self.company, statut=Devis.Statut.ACCEPTE)
            .select_related('lead__owner')}
        classement = self.api.get(
            f'{BASE}/commercial/dashboard/').data['leaderboard']
        self.assertEqual(len(classement), 50)
        self.assertEqual(
            {r['commercial']: r['ca_ht'] for r in classement}, attendu)

    def test_pipeline_ne_relit_ni_ne_recalcule_un_devis(self):
        """R3 — le total d'un devis sert la valeur de son lead ET le bloc « par
        statut » : lu et calculé une seule fois."""
        self._devis()
        vrai, calculs = Devis.total_ttc.fget, []

        def compter(devis):
            calculs.append(devis.pk)
            return vrai(devis)
        self._compter('pipeline/')
        with mock.patch.object(Devis, 'total_ttc', property(compter)):
            statuts = self.api.get(f'{BASE}/pipeline/').data['devis_par_statut']
        self.assertEqual(len(calculs), len(set(calculs)))
        self.assertEqual([s['count'] for s in statuts], [4])
        self.assertEqual(
            sum(Decimal(s['valeur']) for s in statuts),
            sum(Decimal(str(d.total_ttc)) for d in Devis.objects.filter(
                company=self.company)))

    def test_valeurs_inchangees(self):
        self._ajouter_leads(5)
        attendu = sum(
            (Decimal(str(Devis.objects.get(pk=d.pk).total_ttc))
             for d in Devis.objects.filter(company=self.company,
                                           lead__isnull=False)),
            Decimal('0'))
        reponse = self.api.get(f'{BASE}/pipeline/')
        etape = next(e for e in reponse.data['par_etape']
                     if e['stage'] == stages.QUOTE_SENT)
        self.assertEqual(etape['count'], 8)
        self.assertEqual(Decimal(etape['valeur']), attendu)

        dashboard = self.api.get(f'{BASE}/commercial/dashboard/').data
        funnel = next(e for e in dashboard['funnel']
                      if e['stage'] == stages.QUOTE_SENT)
        self.assertEqual(Decimal(funnel['valeur']), attendu)

        for donnees, cle in ((dashboard['time_in_stage'], 'time_in_stage'),
                             (self.api.get(f'{BASE}/pipeline/velocity/')
                              .data['velocity'], 'velocity')):
            with self.subTest(source=cle):
                par_cle = {e['stage']: e for e in donnees}
                self.assertEqual(par_cle[stages.NEW]['avg_days'], 4.0)
                self.assertEqual(par_cle[stages.NEW]['sample_count'], 8)
                self.assertEqual(par_cle[stages.CONTACTED]['avg_days'], 2.0)
                self.assertEqual(par_cle[stages.CONTACTED]['sample_count'], 8)

    def test_lead_signe_vaut_son_devis_signe_en_vigueur(self):
        """F6/D2 — signé 100 000, révision brouillon 120 000 : le lead vaut
        100 000 (pipeline, « Gagnés » et entonnoir commercial)."""
        lead = Lead.objects.create(
            company=self.company, nom='Lead F6', stage=stages.SIGNED)
        v1, v2 = (self._devis(lead), self._devis(lead))
        for devis, montant in ((v1, '100000'), (v2, '120000')):
            devis.lignes.update(
                quantite=1, prix_unitaire=Decimal(montant))
        Devis.objects.filter(pk=v1.pk).update(
            statut=Devis.Statut.ACCEPTE, is_active=False, superseded_by=v2,
            date_acceptation=timezone.localdate())
        Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.BROUILLON)
        attendu = Decimal(str(Devis.objects.get(pk=v1.pk).total_ttc))
        self.assertEqual(attendu, Decimal('120000'))  # 100 000 HT + TVA

        donnees = self.api.get(f'{BASE}/pipeline/').data
        etape = next(e for e in donnees['par_etape']
                     if e['stage'] == stages.SIGNED)
        self.assertEqual(Decimal(etape['valeur']), attendu)
        self.assertEqual(Decimal(donnees['gagnes']['valeur']), attendu)
        funnel = next(
            e for e in self.api.get(f'{BASE}/commercial/dashboard/')
            .data['funnel'] if e['stage'] == stages.SIGNED)
        self.assertEqual(Decimal(funnel['valeur']), attendu)

    def test_lead_non_signe_vaut_son_dernier_devis_en_jeu(self):
        lead = Lead.objects.create(
            company=self.company, nom='Lead en jeu', stage=stages.FOLLOW_UP)
        en_jeu, remplace = (self._devis(lead), self._devis(lead))
        Devis.objects.filter(pk=remplace.pk).update(is_active=False)
        etape = next(
            e for e in self.api.get(f'{BASE}/pipeline/').data['par_etape']
            if e['stage'] == stages.FOLLOW_UP)
        self.assertEqual(
            Decimal(etape['valeur']),
            Decimal(str(Devis.objects.get(pk=en_jeu.pk).total_ttc)))

    def test_probabilites_etape_refusees_au_compte_portail(self):
        """APFS100 (C-APFS-001 L2) — la table des probabilités d'étape est
        interne : un compte portail client reçoit 403, l'interne 200."""
        portail = User.objects.create_user(
            username='apfs100_portail', password='x', company=self.company,
            portee=User.PORTEE_PORTAIL_CLIENT,
            portail_client_id=self.client_obj.pk)
        api = APIClient()
        api.force_authenticate(user=portail)
        reponse = api.get(f'{BASE}/probabilites-etape/')
        self.assertEqual(reponse.status_code, 403)
        self.assertEqual(str(reponse.data['detail']),
                         'Accès réservé aux comptes internes.')
        self.assertEqual(
            self.api.get(f'{BASE}/probabilites-etape/').status_code, 200)
