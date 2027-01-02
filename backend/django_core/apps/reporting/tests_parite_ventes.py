"""Parité Reporting / Ventes (K10) — jeu de données commun et lignes ÉGALES.

Inventaire : ``docs/audits/l5-reporting/inventaire/I4-parite-ventes.md``.
Lignes divergentes mesurées : ``parite-executee.md``, même dossier d'audit.

Date gelée au 15/01/2027. Les goldens (K11) et les lignes devis sont dans
``tests_parite_ventes_devis.py``, sur le même jeu (``JeuParite``).
"""
import io
from decimal import Decimal

from django.test import TestCase
from django.urls import resolve
from freezegun import freeze_time
from openpyxl import load_workbook
from rest_framework.test import APIClient

from apps.crm import stages
from apps.crm.models import Client, Lead
from apps.installations.models import Installation
from apps.roles.models import Role
from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
from apps.ventes.models import (
    Avoir, Devis, Facture, LigneAvoir, LigneDevis, LigneFacture, Paiement)
from testkit.factories import CompanyFactory, ProduitFactory, UserFactory

AUJOURDHUI = '2027-01-15 12:00:00'
REPORTING = '/api/django/reporting'
VENTES = '/api/django/ventes'
D = Decimal


class JeuParite:
    """Un seul jeu, petit et réaliste, créé une fois par classe de test.

    ``direction`` lit toute la société ; ``alice`` est un Commercial borné à
    ses propres chiffres ; ``bilal`` est un responsable qui voit tout. La
    société ``autre`` porte des montants qui ne doivent apparaître nulle part.
    """

    @classmethod
    def setUpTestData(cls):
        cls.co = CompanyFactory(nom='Parité A', slug='parite-a')
        cls.direction = UserFactory(
            company=cls.co, username='parite_direction', role_legacy='admin')
        role = Role.objects.create(
            company=cls.co, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        cls.alice = UserFactory(
            company=cls.co, username='parite_alice', role=role)
        cls.bilal = UserFactory(
            company=cls.co, username='parite_bilal', role_legacy='responsable')
        cls.produit = ProduitFactory(
            company=cls.co, nom='Panneau 550', sku='PAR-PV',
            prix_vente=D('1000'), prix_achat=D('600'), quantite_stock=10)
        cls.atlas = Client.objects.create(company=cls.co, nom='Atlas')
        cls.benani = Client.objects.create(company=cls.co, nom='Benani')
        cls.cherif = Client.objects.create(company=cls.co, nom='Cherif')
        cls._devis()
        cls._factures()
        cls._autre_societe()

    @classmethod
    def _lead(cls, nom, owner, stage, cree_le, client, company=None):
        with freeze_time(cree_le):
            return Lead.objects.create(
                company=company or cls.co, nom=nom, owner=owner, stage=stage,
                client=client)

    @classmethod
    def _devis_un(cls, ref, lead, auteur, qte, statut, cree_le, **champs):
        with freeze_time(cree_le):
            devis = Devis.objects.create(
                company=lead.company, reference=ref, client=lead.client,
                lead=lead, statut=statut, created_by=auteur, **champs)
        LigneDevis.objects.create(
            devis=devis, produit=cls.produit, designation='Panneau 550',
            quantite=D(qte), prix_unitaire=D('1000'))
        return devis

    @classmethod
    def _devis(cls):
        cls.lead_gagne = cls._lead(
            'Lead gagné', cls.alice, stages.SIGNED, '2026-11-20', cls.atlas)
        cls.lead_expire = cls._lead(
            'Lead devis expiré', cls.bilal, stages.QUOTE_SENT, '2026-12-02',
            cls.benani)
        cls.lead_janvier = cls._lead(
            'Lead signé janvier', cls.bilal, stages.SIGNED, '2027-01-03',
            cls.cherif)
        # V1 signée (10 000 HT) puis V2 en brouillon (12 000 HT).
        cls.v1 = cls._devis_un(
            'DEV-PAR-V1', cls.lead_gagne, cls.alice, '10',
            Devis.Statut.ACCEPTE, '2026-12-01',
            date_envoi='2026-12-01T10:00:00+01:00',
            date_acceptation='2026-12-10')
        cls.v2 = cls._devis_un(
            'DEV-PAR-V2', cls.lead_gagne, cls.alice, '12',
            Devis.Statut.BROUILLON, '2027-01-04', version=2,
            version_parent=cls.v1)
        Devis.objects.filter(pk=cls.v1.pk).update(
            is_active=False, superseded_by=cls.v2)
        # Envoyé, validité dépassée depuis dix jours (statut resté « envoyé »).
        cls.expire = cls._devis_un(
            'DEV-PAR-EXP', cls.lead_expire, cls.bilal, '5',
            Devis.Statut.ENVOYE, '2026-12-05',
            date_envoi='2026-12-05T10:00:00+01:00',
            date_validite='2027-01-05')
        cls.signe_janvier = cls._devis_un(
            'DEV-PAR-JAN', cls.lead_janvier, cls.bilal, '3',
            Devis.Statut.ACCEPTE, '2027-01-05',
            date_envoi='2027-01-06T10:00:00+01:00',
            date_acceptation='2027-01-11')
        Installation.objects.create(
            company=cls.co, reference='CHT-PAR-1', client=cls.atlas,
            devis=cls.v1, puissance_installee_kwc=D('5.50'),
            created_by=cls.alice)

    @classmethod
    def _facture(cls, ref, client, auteur, ht, statut, emise_le,
                 echeance=None, **champs):
        facture = Facture.objects.create(
            company=client.company, reference=ref, client=client,
            created_by=auteur, statut=statut, date_emission=emise_le,
            date_echeance=echeance, **champs)
        LigneFacture.objects.create(
            facture=facture, produit=cls.produit, designation='Prestation',
            quantite=D('1'), prix_unitaire=D(ht))
        return facture

    @classmethod
    def _paie(cls, facture, montant, le, auteur, **champs):
        return Paiement.objects.create(
            company=facture.company, facture=facture, client=facture.client,
            montant=D(montant), date_paiement=le, created_by=auteur,
            mode=Paiement.Mode.VIREMENT, **champs)

    @classmethod
    def _factures(cls):
        f, paie = cls._facture, cls._paie
        S = Facture.Statut
        cls.f_decembre = f(
            'FAC-PAR-DEC', cls.atlas, cls.alice, '2000', S.EMISE,
            '2026-12-05', '2026-12-20')
        paie(cls.f_decembre, '2400', '2027-01-06', cls.alice)
        cls.f_acompte = f(
            'FAC-PAR-ACO', cls.atlas, cls.alice, '3000', S.EMISE,
            '2027-01-05', '2027-02-04', devis=cls.v1,
            type_facture=Facture.TypeFacture.ACOMPTE)
        paie(cls.f_acompte, '1000', '2027-01-07', cls.alice)
        cls.f_avoir = f(
            'FAC-PAR-AV', cls.benani, cls.bilal, '4000', S.EMISE,
            '2027-01-02', '2027-01-10')
        with freeze_time('2027-01-08'):
            avoir = Avoir.objects.create(
                company=cls.co, reference='AVO-PAR-1', facture=cls.f_avoir,
                client=cls.benani)
        LigneAvoir.objects.create(
            avoir=avoir, designation='Avoir partiel', quantite=D('1'),
            prix_unitaire=D('500'))
        cls.f_rejet = f(
            'FAC-PAR-REJ', cls.benani, cls.bilal, '1500', S.EN_RETARD,
            '2026-10-01', '2026-10-31')
        paie(cls.f_rejet, '1800', '2027-01-09', cls.bilal,
             statut=Paiement.Statut.REJETE)
        cls.f_contestee = f(
            'FAC-PAR-CON', cls.cherif, cls.alice, '800', S.EMISE,
            '2026-11-01', '2026-12-01', contestee_le='2027-01-02')
        cls.f_retenue = f(
            'FAC-PAR-RG', cls.cherif, cls.bilal, '10000', S.EMISE,
            '2026-11-15', '2026-12-15', retenue_garantie_mad=D('1200'))
        paie(cls.f_retenue, '10800', '2026-12-20', cls.bilal)
        f('FAC-PAR-BRO', cls.atlas, cls.alice, '700', S.BROUILLON,
          '2027-01-10', '2026-12-31')
        f('FAC-PAR-ANN', cls.atlas, cls.alice, '900', S.ANNULEE,
          '2026-12-01', '2026-12-15')
        cls.f_sans_echeance = f(
            'FAC-PAR-SE', cls.atlas, cls.alice, '600', S.EMISE, '2026-11-20')
        # Les statuts du jeu sont ceux écrits ci-dessus, quoi que les
        # paiements aient recalculé.
        for ref, statut in (
                ('DEC', S.PAYEE), ('ACO', S.EMISE), ('AV', S.EMISE),
                ('REJ', S.EN_RETARD), ('CON', S.EMISE), ('RG', S.EMISE),
                ('SE', S.EMISE)):
            Facture.objects.filter(
                company=cls.co, reference=f'FAC-PAR-{ref}').update(
                    statut=statut)
        Facture.objects.filter(pk=cls.f_sans_echeance.pk).update(
            date_echeance=None)

    @classmethod
    def _autre_societe(cls):
        cls.autre = CompanyFactory(nom='Parité B', slug='parite-b')
        vendeur = UserFactory(
            company=cls.autre, username='parite_autre', role_legacy='admin')
        client = Client.objects.create(company=cls.autre, nom='Zénith')
        lead = cls._lead(
            'Lead B', vendeur, stages.SIGNED, '2026-12-01', client,
            company=cls.autre)
        cls._devis_un(
            'DEV-PAR-B', lead, vendeur, '77', Devis.Statut.ACCEPTE,
            '2027-01-02', date_envoi='2027-01-02T10:00:00+01:00',
            date_acceptation='2027-01-03')
        due = cls._facture(
            'FAC-PAR-B', client, vendeur, '99999', Facture.Statut.EMISE,
            '2026-12-01', '2026-12-02')
        cls._paie(due, '1111', '2027-01-05', vendeur)

    def lire(self, url, user=None, **params):
        api = APIClient()
        api.force_authenticate(user or self.direction)
        reponse = api.get(url, params)
        self.assertEqual(reponse.status_code, 200,
                         getattr(reponse, 'data', reponse.content))
        return reponse


@freeze_time(AUJOURDHUI)
class PariteArgentEgaleTests(JeuParite, TestCase):
    """I4, lignes ÉGALES sur l'argent : 9, 11, 14, 15."""

    def test_i4_09_encaisse_q2c_egal_encaisse_du_mois(self):
        """Même mois, sans avance : égal pour la Direction et pour Alice."""
        for user, attendu in ((self.direction, D('3400')),
                              (self.alice, D('3400'))):
            q2c = self.lire(f'{VENTES}/dashboard/', user,
                            start='2027-01-01', end='2027-01-31').data
            kpis = self.lire(f'{VENTES}/factures/kpis/', user).data
            self.assertEqual(D(q2c['factures']['montant_encaisse']), attendu)
            self.assertEqual(D(kpis['encaisse_mois']), attendu)

    def test_i4_11_prevision_encaissement_egale_total_du(self):
        for user in (self.direction, self.alice):
            prevision = self.lire(f'{VENTES}/insights/cash-flow/', user).data
            kpis = self.lire(f'{VENTES}/factures/kpis/', user).data
            self.assertEqual(D(prevision['total_en_cours']),
                             D(kpis['total_du']))
            self.assertGreater(D(kpis['total_du']), 0)

    def test_i4_14_ecran_balance_agee_lit_la_route_ventes(self):
        anciennes = resolve(f'{VENTES}/balance-agee/').func
        facturation = resolve('/api/django/facturation/balance-agee/').func
        self.assertIs(anciennes, facturation)
        self.assertEqual(
            self.lire(f'{VENTES}/balance-agee/').data,
            self.lire('/api/django/facturation/balance-agee/').data)

    def test_i4_15_export_balance_egal_a_la_route_ventes(self):
        tranches = ('b0_30', 'b31_60', 'b61_90', 'b90_plus', 'total')
        # Alice n'a pas « Exporter » (reporting_export) : Direction seule.
        ecran = {
            ligne['client_nom']: [D(str(ligne[t])) for t in tranches]
            for ligne in self.lire(f'{VENTES}/balance-agee/').data}
        reponse = self.lire(f'{REPORTING}/balance-agee/export/')
        feuille = load_workbook(io.BytesIO(reponse.content)).active
        export = {
            ligne[0]: [D(str(v)) for v in ligne[1:6]]
            for ligne in feuille.iter_rows(min_row=2, values_only=True)
            if ligne[0] in ecran}
        self.assertTrue(ecran)
        self.assertEqual(export, ecran)
