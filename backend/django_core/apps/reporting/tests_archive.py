"""Tests de l'archive documentaire (N32) — reporting/archive.py.

Vérifie l'agrégation des documents d'un client et d'un chantier, l'isolation
multi-tenant (404 inter-société), et la présence des URLs de téléchargement.
"""
from datetime import date
from decimal import Decimal

from django.test import SimpleTestCase, TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from apps.installations.models import Installation

User = get_user_model()


def _company(slug='arch-co', nom='Arch Co'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def _user(company, username):
    return User.objects.create_user(
        username=username, password='pw',
        role_legacy='responsable', company=company,
    )


class PapiersDuChantierSansBaseTest(SimpleTestCase):
    def test_seuls_les_papiers_que_la_route_rendrait(self):
        from apps.reporting.archive import _chantier_post_sale_docs, _date_lue
        statuts = Installation.Statut
        for statut, annule, nombre in ((statuts.SIGNE, False, 0), (statuts.EN_COURS, False, 0),
                                       (statuts.INSTALLE, False, 4), (statuts.CLOTURE, False, 4),
                                       (statuts.INSTALLE, True, 0)):
            chantier = Installation(pk=1, reference='CH-1', statut=statut, annule=annule)
            self.assertEqual(len(_chantier_post_sale_docs(chantier)), nombre, (statut, annule))
        self.assertEqual(
            [_date_lue(d) for d in ('2026-12-24T09:15:00+00:00', '2026-12-24', None)],
            [date(2026, 12, 24), date(2026, 12, 24), None])

    def test_les_gardes_de_l_apercu_sont_celles_de_la_route(self):
        """D4 — si la route change de garde, ce test rougit."""
        from django.urls import resolve
        from apps.reporting.archive import GARDES_OUVERTURE
        for type_, chemin in (('devis', 'devis/1/proposal/'),
                              ('facture', 'factures/1/telecharger-pdf/'),
                              ('avoir', 'avoirs/1/telecharger-pdf/')):
            route = resolve(f'/api/django/ventes/{chemin}').func
            vue = route.cls(**route.initkwargs)
            vue.action = route.actions['get']
            self.assertEqual([type(g).__name__ for g in vue.get_permissions()],
                             [g.__name__ for g in GARDES_OUVERTURE[type_]], type_)

    def test_un_technicien_n_a_pas_d_apercu_sur_les_papiers_de_vente(self):
        from types import SimpleNamespace
        from apps.reporting.archive import _chantier_post_sale_docs, _ouvrables
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        technicien = User(username='t', role=Role(pk=1, nom='Technicien', permissions=list(TECHNICIEN_PERMISSIONS)))
        for type_ in ('devis', 'facture', 'avoir'):
            self.assertEqual(_ouvrables(SimpleNamespace(user=technicien, method='GET'), type_, None), frozenset())
        pose = Installation(pk=1, reference='CH-1', statut=Installation.Statut.INSTALLE)
        self.assertTrue(all(d['peut_ouvrir'] for d in _chantier_post_sale_docs(pose)))


class ArchiveDocumentsTest(TestCase):
    def setUp(self):
        self.company = _company()
        self.user = _user(self.company, 'arch_user')
        self.client_obj = Client.objects.create(
            nom='Bennani', prenom='Karim', telephone='0600000000',
            company=self.company)
        self.devis = Devis.objects.create(
            reference='DEV-ARCH-0001', client=self.client_obj,
            statut='accepte', taux_tva=Decimal('20.00'),
            remise_globale=Decimal('0'), created_by=self.user,
            company=self.company)
        self.produit = Produit.objects.create(
            nom='Panneau 550W', sku='PV-ARCH',
            prix_vente=Decimal('1500.00'), prix_achat=Decimal('900.00'),
            quantite_stock=50, company=self.company)
        LigneDevis.objects.create(
            devis=self.devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('1500.00'),
            remise=Decimal('0'))
        self.chantier = Installation.objects.create(
            company=self.company, reference='CH-ARCH-0001',
            client=self.client_obj, devis=self.devis,
            statut=Installation.Statut.INSTALLE)

        self.other_company = _company(slug='arch-other', nom='Other')
        self.other_user = _user(self.other_company, 'arch_other')

        self.api = APIClient()
        token = str(AccessToken.for_user(self.user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_archive_client_aggregates_docs(self):
        r = self.api.get(
            f'/api/django/reporting/archive/client/{self.client_obj.id}/')
        self.assertEqual(r.status_code, 200)
        types = {d['type'] for d in r.data['documents']}
        self.assertIn('devis', types)
        self.assertIn('pv_reception', types)
        # Une URL de téléchargement existe pour le devis (proposal).
        devis_doc = next(d for d in r.data['documents'] if d['type'] == 'devis')
        self.assertIn('/proposal/', devis_doc['download_url'])

    def test_archive_chantier_aggregates_docs(self):
        r = self.api.get(
            f'/api/django/reporting/archive/chantier/{self.chantier.id}/')
        self.assertEqual(r.status_code, 200)
        types = {d['type'] for d in r.data['documents']}
        self.assertIn('devis', types)
        self.assertIn('attestation', types)

    def test_aucun_papier_de_pose_avant_la_pose_ni_apres_annulation(self):
        """ROUGE sans la correction : un chantier « Signé » listait PV, bon de
        livraison, dossier et attestation, que leur route refuse (409)."""
        for etat in ({'statut': Installation.Statut.SIGNE},
                     {'statut': Installation.Statut.INSTALLE, 'annule': True}):
            Installation.objects.filter(pk=self.chantier.pk).update(**etat)
            for url in (f'chantier/{self.chantier.id}', f'client/{self.client_obj.id}'):
                r = self.api.get(f'/api/django/reporting/archive/{url}/')
                self.assertEqual(r.status_code, 200)
                self.assertEqual({d['type'] for d in r.data['documents']}, {'devis'})
            pdf = self.api.get(f'/api/django/documents/chantiers/{self.chantier.id}/pv-reception/')
            self.assertEqual(pdf.status_code, 409)

    def _technicien(self, company, username):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        role, _ = Role.objects.get_or_create(
            company=company, nom='Technicien', defaults={'permissions': list(TECHNICIEN_PERMISSIONS)})
        user = User.objects.create_user(username=username, password='pw', company=company, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return user, api

    def test_archive_suit_la_portee_de_la_fiche_du_chantier(self):
        """D3 — par son équipe ou une intervention, le technicien ouvre la fiche
        ET l'archive ; sans rien, ou si elle est annulée, ni l'une ni l'autre."""
        from apps.installations.models import Equipe, Intervention
        poseur, api = self._technicien(self.company, 'arch_poseur')
        membre, api_membre = self._technicien(self.company, 'arch_membre')
        _, api_autre = self._technicien(self.company, 'arch_autre')
        _, api_etranger = self._technicien(self.other_company, 'arch_etranger')
        equipe = Equipe.objects.create(company=self.company, nom='Équipe archive')
        equipe.membres.add(membre)
        iv = Intervention.objects.create(
            company=self.company, installation=self.chantier, type_intervention='pose',
            technicien=poseur, equipe_ref=equipe)

        def codes(client):
            return [client.get(f'/api/django/{u}/{self.chantier.id}/').status_code
                    for u in ('installations/chantiers', 'reporting/archive/chantier')]
        self.assertEqual([codes(c) for c in (api, api_membre, api_autre, api_etranger)],
                         [[200, 200], [200, 200], [404, 404], [404, 404]])
        docs = api.get(f'/api/django/reporting/archive/chantier/{self.chantier.id}/').data['documents']
        for d in docs:
            self.assertEqual(d['peut_ouvrir'], api.get(d['download_url']).status_code != 403, d['type'])
        self.assertFalse(next(d for d in docs if d['type'] == 'devis')['peut_ouvrir'])
        Intervention.objects.filter(pk=iv.pk).update(annulee=True)
        self.assertEqual(codes(api), [404, 404])

    def test_apercu_offert_au_responsable(self):
        r = self.api.get(f'/api/django/reporting/archive/chantier/{self.chantier.id}/')
        self.assertTrue(all(d['peut_ouvrir'] for d in r.data['documents']))

    def test_archive_client_foreign_404(self):
        token = str(AccessToken.for_user(self.other_user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        r = self.api.get(
            f'/api/django/reporting/archive/client/{self.client_obj.id}/')
        self.assertEqual(r.status_code, 404)

    def test_archive_chantier_foreign_404(self):
        token = str(AccessToken.for_user(self.other_user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        r = self.api.get(
            f'/api/django/reporting/archive/chantier/{self.chantier.id}/')
        self.assertEqual(r.status_code, 404)

    # ── L862 — filtrage par type + tri par date ──────────────────────
    def test_archive_filter_by_type(self):
        url = f'/api/django/reporting/archive/client/{self.client_obj.id}/'
        r = self.api.get(url, {'type': 'devis'})
        self.assertEqual(r.status_code, 200)
        types = {d['type'] for d in r.data['documents']}
        self.assertEqual(types, {'devis'})
        # Le compte reflète le filtre.
        self.assertEqual(r.data['count'], len(r.data['documents']))

    def test_archive_sort_asc(self):
        url = f'/api/django/reporting/archive/client/{self.client_obj.id}/'
        dates = [d['date'] for d in self.api.get(
            url, {'sort': 'asc'}).data['documents'] if d['date']]
        self.assertEqual(dates, sorted(dates))

    # ── L863 — bon de commande : pas de PDF explicite ────────────────
    def test_bon_commande_has_pdf_false(self):
        from apps.ventes.models import BonCommande
        BonCommande.objects.create(
            reference='BC-ARCH-0001', client=self.client_obj,
            devis=self.devis, company=self.company)
        url = f'/api/django/reporting/archive/client/{self.client_obj.id}/'
        r = self.api.get(url, {'type': 'bon_commande'})
        self.assertTrue(r.data['documents'])
        bc = r.data['documents'][0]
        self.assertFalse(bc['has_pdf'])
        self.assertIsNone(bc['download_url'])

    def test_devis_has_pdf_true(self):
        url = f'/api/django/reporting/archive/client/{self.client_obj.id}/'
        r = self.api.get(url, {'type': 'devis'})
        self.assertTrue(r.data['documents'][0]['has_pdf'])

    # ── L864 — export .xlsx de la liste ──────────────────────────────
    def test_archive_export_xlsx(self):
        url = f'/api/django/reporting/archive/client/{self.client_obj.id}/'
        r = self.api.get(url, {'export': 'xlsx'})
        self.assertEqual(r.status_code, 200)
        self.assertIn('spreadsheetml', r['Content-Type'])
        self.assertIn('.xlsx', r['Content-Disposition'])
        self.assertTrue(r.content.startswith(b'PK'))

    def test_archive_export_xlsx_respects_type_filter(self):
        from openpyxl import load_workbook
        import io
        url = f'/api/django/reporting/archive/client/{self.client_obj.id}/'
        r = self.api.get(url, {'export': 'xlsx', 'type': 'devis'})
        ws = load_workbook(io.BytesIO(r.content)).active
        # Filtre annoncé, en-tête, puis lignes devis uniquement.
        self.assertEqual(ws['A1'].value, 'Type : Devis')
        self.assertEqual(
            [c.value for c in ws[2]], ['Type', 'Référence', 'Date'])
        for i in range(3, ws.max_row + 1):
            self.assertTrue(ws.cell(row=i, column=3).is_date)
        body_types = {ws.cell(row=i, column=1).value
                      for i in range(3, ws.max_row + 1)}
        self.assertTrue(body_types <= {'Devis'})
