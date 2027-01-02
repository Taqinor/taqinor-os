"""ADEV9 (C-ADEV-003) — une installation révisée compte UNE fois.

Un devis V1 ENVOYÉ révisé en V2 ENVOYÉE garde sa V1 (``is_active=False``,
statut ``envoye`` inchangé). Tous les lecteurs agrégés possédés par
ventes-devis passent par ``selectors.devis_en_jeu`` : tableau de bord
(``envoyes``, ``valeur_pipeline``), KPI kWc conçus, sélecteurs ventes
(relances). Un devis jamais révisé compte comme avant.

Test-du-test : retirer le filtre de ``devis_en_jeu`` ⇒ les trois tests échouent.

Run :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_adev9_devis_en_jeu -v 2
"""
from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm import stages
from apps.crm.models import Lead
from apps.parametres.models import CompanyProfile
from apps.ventes.models import Devis
from apps.ventes.selectors import devis_signes_en_vigueur
from apps.ventes.tests.test_l_niv_niveau import (
    make_client, make_company, make_devis, make_user,
)

URL = '/api/django/ventes/dashboard/'
VENTES = '/api/django/ventes/devis'
REPORTING = '/api/django/reporting'


class DevisEnJeuTests(TestCase):

    def setUp(self):
        self.company = make_company('adev9')
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        layout = {'result': {'kwc': 5.5}}
        self.v1 = make_devis(self.company, self.user, self.client_obj,
                             'DEV-ADEV9-0001', roof_layout=layout)
        self.v2 = make_devis(self.company, self.user, self.client_obj,
                             'DEV-ADEV9-0001-V2', roof_layout=layout)
        maintenant = timezone.now()
        Devis.objects.filter(pk=self.v1.pk).update(
            is_active=False, superseded_by=self.v2, date_envoi=maintenant)
        Devis.objects.filter(pk=self.v2.pk).update(
            version=2, version_parent=self.v1, date_envoi=maintenant)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _dashboard(self):
        r = self.api.get(URL)
        self.assertEqual(r.status_code, 200, r.content)
        return r.data['devis']

    def test_dashboard_compte_une_fois(self):
        devis = self._dashboard()
        self.assertEqual(devis['envoyes'], 1)
        self.assertEqual(devis['total'], 1)
        ttc_v2 = Decimal(str(Devis.objects.get(pk=self.v2.pk).total_ttc))
        self.assertEqual(Decimal(devis['valeur_pipeline']),
                         ttc_v2.quantize(Decimal('0.01')))
        # Lecture pure : deux lectures identiques.
        self.assertEqual(self._dashboard(), devis)

    def test_devis_sans_revision_compte_comme_avant(self):
        make_devis(self.company, self.user, self.client_obj, 'DEV-ADEV9-0002')
        self.assertEqual(self._dashboard()['envoyes'], 2)

    def test_kwc_concus_sans_v1(self):
        from apps.ventes.reports import kpi_ventes
        tuiles = {t['id']: t['valeur'] for t in kpi_ventes(self.company)}
        self.assertEqual(tuiles['ventes_kwc_concus'], 5.5)

    def test_selectors_ventes_sans_v1(self):
        from apps.ventes.selectors import (
            devis_en_jeu, devis_envoyes_en_attente, devis_envoyes_periode)
        self.assertEqual(
            [d.pk for d in devis_envoyes_periode(self.company)], [self.v2.pk])
        self.assertEqual(
            [d.pk for d in devis_envoyes_en_attente(self.company)],
            [self.v2.pk])
        self.assertEqual(
            list(devis_en_jeu(Devis.objects.filter(company=self.company))
                 .values_list('pk', flat=True)), [self.v2.pk])

    def test_v1_acceptee_revisee_compte_une_fois(self):
        """ADEV116 — « Réviser » une vente acceptée la laisse comptée une fois."""
        from apps.ventes.domain.revision import reviser_devis
        from apps.ventes.models import Facture
        from apps.ventes.reports import kpi_ventes

        def kwc_signes():
            return {t['id']: t['valeur'] for t in kpi_ventes(self.company)}[
                'ventes_kwc_signes']

        v1 = make_devis(self.company, self.user, self.client_obj,
                        'DEV-ADEV116-01', roof_layout={'result': {'kwc': 6.5}})
        v1.lignes.exclude(designation__startswith='Onduleur').delete()
        v1.lignes.update(quantite=Decimal('2'), prix_unitaire=Decimal('5000'))
        Devis.objects.filter(pk=v1.pk).update(
            statut='accepte', date_envoi=timezone.now())
        Facture.objects.create(
            company=self.company, reference='FAC-ADEV116-01', devis=v1,
            client=self.client_obj, statut='emise')
        v1.refresh_from_db()
        avant = self._dashboard()

        v2 = reviser_devis(v1, user=self.user)

        devis = self._dashboard()
        self.assertEqual(devis['acceptes'], 1)
        self.assertEqual(kwc_signes(), 6.5)
        self.assertEqual(devis['envoyes'], avant['envoyes'])
        self.assertEqual(devis['valeur_pipeline'], avant['valeur_pipeline'])
        self.assertEqual(devis['total'], avant['total'])
        self.assertEqual(self.api.get(URL).data['conversion'][
            'devis_accepte_vers_facture_pct'], 100.0)

        Devis.objects.filter(pk=v2.pk).update(
            statut='accepte', roof_layout={'result': {'kwc': 7.0}})
        self.assertEqual(self._dashboard()['acceptes'], 1)
        self.assertEqual(kwc_signes(), 7.0)

# ── ADEV46 (C-ADEV-007, D-ADEV-1 = a) — une vente révisée compte UNE fois ──
# Parcours réel : accepter V1 (API) → « Réviser » → refuser / expirer /
# accepter V2 ; commissions, vélocité et tableau de bord du reporting.
# Test-du-test : retirer V1 de ``devis_signes_en_vigueur`` ⇒ rouge.


class SignesEnVigueurParcoursTests(TestCase):

    def setUp(self):
        self.company = make_company('adev46')
        self.user = make_user(self.company, role='admin')
        profil = CompanyProfile.get(self.company)
        profil.commission_mode = 'pct_devis'
        profil.commission_valeur = Decimal('5')
        profil.save(update_fields=['commission_mode', 'commission_valeur'])
        client = make_client(self.company)
        lead = Lead.objects.create(
            company=self.company, nom='Lead ADEV46', stage=stages.SIGNED,
            owner=self.user)
        # D3 — la vélocité part du premier contact noté (pas de la création).
        Lead.objects.filter(pk=lead.pk).update(
            first_contacted_at=timezone.now())
        self.v1 = make_devis(self.company, self.user, client, 'DEV-ADEV46-01')
        Devis.objects.filter(pk=self.v1.pk).update(lead=lead)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self._post(f'{VENTES}/{self.v1.pk}/accepter/', {'nom': 'Client Démo'})

    def _post(self, url, corps=None):
        r = self.api.post(url, corps or {}, format='json')
        self.assertIn(r.status_code, (200, 201), getattr(r, 'data', r))
        return r

    def _get(self, url):
        r = self.api.get(f'{REPORTING}/{url}')
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def _reviser(self):
        """V2 brouillon, deux fois plus de panneaux (autre montant que V1)."""
        r = self._post(f'{VENTES}/{self.v1.pk}/reviser/')
        v2 = Devis.objects.get(pk=r.data['id'])
        panneaux = v2.lignes.get(designation__startswith='Panneau')
        panneaux.quantite = Decimal('20')
        panneaux.save(update_fields=['quantite'])
        return v2

    def _assert_compte_une_fois(self, attendu):
        attendu = Devis.objects.get(pk=attendu.pk)
        self.assertEqual(
            list(devis_signes_en_vigueur(self.company)
                 .values_list('pk', flat=True)), [attendu.pk])
        rows = self._get('insights/commissions/')['rows']
        self.assertEqual([row['count'] for row in rows], [1])
        self.assertEqual(Decimal(rows[0]['base']),
                         Decimal(str(attendu.total_ht)))
        self.assertEqual(
            self._get('dashboard/')['conversion']['nb_acceptes'], 1)
        commercial = self._get('commercial/dashboard/')
        self.assertEqual(commercial['sales_velocity']['sample_count'], 1)
        self.assertEqual(
            commercial['leaderboard'][0]['nb_devis_signes'], 1)

    def test_v1_compte_pendant_la_revision_puis_v2_acceptee(self):
        self._assert_compte_une_fois(self.v1)
        v2 = self._reviser()
        self._assert_compte_une_fois(self.v1)
        self._post(f'{VENTES}/{v2.pk}/accepter/', {'nom': 'Client Démo'})
        self._assert_compte_une_fois(v2)

    def test_v2_refusee_v1_compte_une_fois(self):
        v2 = self._reviser()
        self._post(f'{VENTES}/{v2.pk}/refuser/')
        v2.refresh_from_db()
        self.assertEqual(v2.statut, Devis.Statut.REFUSE)
        self._assert_compte_une_fois(self.v1)

    def test_v2_expiree_v1_compte_une_fois(self):
        from apps.ventes.domain.recouvrement import expire_stale_devis
        v2 = self._reviser()
        hier = date.today() - timedelta(days=2)
        Devis.objects.filter(pk=v2.pk).update(
            statut=Devis.Statut.ENVOYE, date_validite=hier)
        self._assert_compte_une_fois(self.v1)
        expire_stale_devis()
        v2.refresh_from_db()
        self.assertEqual(v2.statut, Devis.Statut.EXPIRE)
        self._assert_compte_une_fois(self.v1)
