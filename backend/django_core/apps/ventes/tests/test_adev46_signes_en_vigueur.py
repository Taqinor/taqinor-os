"""ADEV46 (C-ADEV-007, D-ADEV-1 = a) — une vente révisée compte UNE fois.

Parcours réel : accepter V1 (API) → « Réviser » (API) → refuser V2 / expirer
V2 / accepter V2. Les lecteurs du pilotage (commissions, vélocité, tableau de
bord) passent par ``reporting.pipeline._devis_signes``, qui délègue à
``ventes.selectors.devis_signes_en_vigueur``.

Test-du-test : retirer V1 du sélecteur (``is_active=True`` seul) ⇒ rouge.
"""
from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase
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

VENTES = '/api/django/ventes/devis'
REPORTING = '/api/django/reporting'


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
