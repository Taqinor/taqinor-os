"""Ventes L5 — ``GET ventes/a-faire/`` : portée société, exclusion de la file du
CRM, montants, traces « préparée » / « envoyée », forme du contrat partagé."""
import json
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.ventes.models import Devis, DevisActivity, DevisSignature, Facture, LigneDevis, Paiement, ShareLink
from apps.ventes.selectors_a_faire import LIGNES_MAX
from authentication.models import Company
from core.test_utils import AssertQueryBudgetMixin

URL = '/api/django/ventes/a-faire/'
CONTRAT = Path(__file__).resolve().parent.parent / 'contract_samples' / 'ventes_a_faire.json'
GROUPES = ('factures_en_retard', 'devis_a_facturer', 'devis_sans_suite')


class AFaireTests(AssertQueryBudgetMixin, TestCase):

    def setUp(self):
        self.today = timezone.localdate()
        self.company, self.user, self.client_obj = self._societe('A')
        self.api = self._api(self.user)
        self.n = 0

    def _societe(self, nom):
        company = Company.objects.create(nom=f'A faire {nom}')
        user = get_user_model().objects.create_user(
            username=f'afaire_{nom}', password='x', role_legacy='responsable', company=company)
        return company, user, Client.objects.create(
            company=company, nom='Tazi', prenom='Karim', telephone='+212600000017')

    def _api(self, user):
        api = APIClient()
        api.force_authenticate(user=user)
        return api

    def _lire(self, api=None):
        reponse = (api or self.api).get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def _ids(self, groupe, **k):
        return [ligne['id'] for ligne in self._lire(**k)[groupe]['lignes']]

    def _devis(self, statut=Devis.Statut.ENVOYE, prix='1000', **k):
        self.n += 1
        k.setdefault('date_envoi', timezone.now() - timedelta(days=5))
        k.setdefault('company', self.company)
        k.setdefault('client', self.client_obj)
        k.setdefault('created_by', self.user)
        devis = Devis.objects.create(
            reference=f'DEV-AF-{k["company"].pk}-{self.n}', statut=statut, taux_tva=Decimal('20'), **k)
        LigneDevis.objects.create(
            devis=devis, designation='Pose', quantite=1, prix_unitaire=Decimal(prix), taux_tva=Decimal('20'))
        return devis

    def _accepte(self, **k):
        k.setdefault('date_acceptation', self.today)
        return self._devis(statut=Devis.Statut.ACCEPTE, **k)

    def _facture(self, jours=17, ttc='1200', **k):
        self.n += 1
        k.setdefault('company', self.company)
        k.setdefault('client', self.client_obj)
        k.setdefault('created_by', self.user)
        k.setdefault('statut', Facture.Statut.EMISE)
        return Facture.objects.create(
            reference=f'FAC-AF-{k["company"].pk}-{self.n}', date_echeance=self.today - timedelta(days=jours),
            montant_ht=Decimal(ttc) / Decimal('1.2'), montant_tva=Decimal(ttc) / 6,
            montant_ttc=Decimal(ttc), **k)

    def _lead(self, touche=None):
        lead = django_apps.get_model('crm', 'Lead').objects.create(company=self.company, nom='Alaoui')
        etape = django_apps.get_model('crm', 'RelanceEtape')
        etape.objects.filter(lead=lead).delete()
        if touche:
            etape.objects.create(
                company=self.company, lead=lead, due_date=self.today + timedelta(days=2),
                canal='appel', statut=touche)
        return lead

    # ── Devis sans suite prévue ──────────────────────────────────────────────

    def test_un_devis_suivi_par_le_crm_est_absent_sans_suite_il_apparait_une_fois(self):
        suivi = self._devis(lead=self._lead('a_faire'))
        oublie = self._devis(lead=self._lead('fait'))
        sans_lead = self._devis()
        ids = self._ids('devis_sans_suite')
        self.assertNotIn(suivi.pk, ids)
        self.assertEqual(sorted(ids), sorted([oublie.pk, sans_lead.pk]))

    def test_brouillon_refuse_et_version_remplacee_sont_absents(self):
        self._devis(statut=Devis.Statut.BROUILLON)
        self._devis(statut=Devis.Statut.REFUSE)
        self._devis(is_active=False)
        self.assertEqual(self._lire()['total'], 0)

    def _note(self, devis, mot, jours=0):
        note = DevisActivity.objects.create(
            company=self.company, devis=devis, kind=DevisActivity.Kind.NOTE,
            body=f'Relance du devis {devis.reference} {mot} par WhatsApp.')
        DevisActivity.objects.filter(pk=note.pk).update(created_at=timezone.now() - timedelta(days=jours))

    def test_relance_preparee_reste_envoyee_quitte_puis_revient(self):
        devis = self._devis()
        self._note(devis, 'préparée')
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual(ligne['message_prepare_le'], self.today.isoformat())
        self.assertIsNone(ligne['derniere_relance'])
        self._note(devis, 'envoyée')
        self.assertEqual(self._ids('devis_sans_suite'), [])
        DevisActivity.objects.filter(devis=devis).update(created_at=timezone.now() - timedelta(days=4))
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual(ligne['derniere_relance'], (self.today - timedelta(days=4)).isoformat())
        self.assertIsNone(ligne['message_prepare_le'])

    def test_consultation_et_lead_oppose(self):
        lead = self._lead()
        lead.ne_plus_contacter = True
        lead.save(update_fields=['ne_plus_contacter'])
        devis = self._devis(lead=lead)
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual((ligne['nombre_vues'], ligne['derniere_vue']), (0, None))
        self.assertFalse(ligne['relancable'])
        ShareLink.objects.create(
            company=self.company, devis=devis, view_count=5, last_viewed_at=timezone.now())
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual((ligne['nombre_vues'], ligne['derniere_vue']), (5, self.today.isoformat()))

    # ── Devis acceptés à facturer ────────────────────────────────────────────

    def test_accepte_sans_facture_signe_ou_saisi_par_l_equipe(self):
        signe, saisi = self._accepte(), self._accepte()
        DevisSignature.objects.create(
            company=self.company, devis=signe, signataire_nom='Karim Tazi',
            consentement_explicite=True, ip_address='196.1.1.1',
            signed_at=timezone.now())
        facture = self._accepte()
        self._facture(jours=-10, devis=facture)
        groupe = self._lire()['devis_a_facturer']
        self.assertEqual({x['id']: x['signee_par_client'] for x in groupe['lignes']},
                         {signe.pk: True, saisi.pk: False})
        self.assertEqual((groupe['count'], groupe['total']), (2, '2400.00'))
        self.assertEqual(groupe['lignes'][0]['date_acceptation'], self.today.isoformat())

    # ── Factures en retard ───────────────────────────────────────────────────

    def test_factures_en_retard_montants_et_deja_paye(self):
        ancienne, recente = self._facture(jours=17), self._facture(jours=1, ttc='600')
        self._facture(jours=0)
        self._facture(statut=Facture.Statut.PAYEE)
        self._facture(statut=Facture.Statut.BROUILLON)
        self._facture(contestee_le=timezone.now())
        Paiement.objects.create(
            company=self.company, facture=ancienne, montant=Decimal('400'),
            date_paiement=date(2026, 12, 1), mode='virement')
        groupe = self._lire()['factures_en_retard']
        self.assertEqual([x['id'] for x in groupe['lignes']], [ancienne.pk, recente.pk])
        premiere = groupe['lignes'][0]
        self.assertEqual(premiere['jours_retard'], 17)
        self.assertEqual(Decimal(premiere['montant_du']), Decimal('800'))
        self.assertEqual(Decimal(premiere['montant_paye']), Decimal('400'))
        self.assertEqual(groupe['total'], '1400.00')

    def test_rappel_prepare_puis_confirme_par_les_gestes_existants(self):
        facture = self._facture()
        base = f'/api/django/ventes/factures/{facture.pk}'
        reponse = self.api.post(f'{base}/whatsapp/', {'modele': 'relance'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        ligne = self._lire()['factures_en_retard']['lignes'][0]
        self.assertEqual((ligne['message_prepare_le'], ligne['derniere_relance']),
                         (self.today.isoformat(), None))
        reponse = self.api.post(f'{base}/relancer/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        ligne = self._lire()['factures_en_retard']['lignes'][0]
        self.assertEqual((ligne['message_prepare_le'], ligne['derniere_relance']),
                         (None, self.today.isoformat()))

    # ── Cadre ────────────────────────────────────────────────────────────────

    def test_chaque_societe_ne_voit_que_ses_lignes(self):
        autre, user_b, client_b = self._societe('B')
        chez_b = {'company': autre, 'client': client_b, 'created_by': user_b}
        self._devis(**chez_b)
        self._accepte(**chez_b)
        self._facture(**chez_b)
        self.assertEqual(self._lire()['total'], 0)
        self.assertEqual(self._lire(self._api(user_b))['total'], 3)

    def test_anonyme_et_role_sans_ventes_refuses(self):
        self.assertEqual(APIClient().get(URL).status_code, 401)
        role = django_apps.get_model('roles', 'Role').objects.create(
            company=self.company, nom='Terrain', permissions=['stock_voir'])
        user = get_user_model().objects.create_user(
            username='afaire_sans', password='x', company=self.company, role=role)
        self.assertEqual(self._api(user).get(URL).status_code, 403)

    def test_le_compte_depasse_les_lignes_servies_sans_requete_par_ligne(self):
        for _ in range(3):
            self._devis(lead=self._lead())
            self._accepte()
            self._facture()
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as ctx:
            self._lire()
        for _ in range(LIGNES_MAX):
            self._devis(lead=self._lead())
            self._accepte()
            self._facture()
        with self.assertMaxQueries(len(ctx.captured_queries)):
            corps = self._lire()
        for groupe in GROUPES:
            self.assertEqual(corps[groupe]['count'], LIGNES_MAX + 3)
            self.assertEqual(len(corps[groupe]['lignes']), LIGNES_MAX)
        self.assertEqual(corps['total'], 3 * (LIGNES_MAX + 3))

    def test_forme_du_contrat_partage(self):
        exemple = json.loads(CONTRAT.read_text(encoding='utf-8'))['exemple']
        self._devis()
        self._accepte()
        self._facture()
        corps = self._lire()
        self.assertEqual(sorted(corps), sorted(exemple))
        for groupe in GROUPES:
            self.assertEqual(sorted(corps[groupe]), sorted(exemple[groupe]))
            self.assertEqual(corps[groupe]['lien'], exemple[groupe]['lien'])
            for ligne in corps[groupe]['lignes'] + exemple[groupe]['lignes']:
                self.assertEqual(sorted(ligne), sorted(exemple[groupe]['lignes'][0]))
