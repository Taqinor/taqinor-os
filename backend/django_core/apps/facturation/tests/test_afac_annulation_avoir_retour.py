"""AFAC28 (C-AFAC-025) — annuler un avoir de retour RE-STOCKÉ contre-passe son
entrée de stock (une SORTIE miroir, référence = l'avoir) dans la même
transaction, ou refuse en 400 si les unités sont déjà ressorties — jamais
deux entrées pour une unité physique.

Rejoue FCOR-2 (annuler → stock reste 11 ; second retour → 12 ; deux
mouvements `entree`). Endpoints réels, aucun mock.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.facturation.tests.test_afac_annulation_avoir_retour"
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()
_CTR = [0]


def _nxt():
    _CTR[0] += 1
    return _CTR[0]


class _FabriquesAfac28(TestCase):
    """Société, facture d'un produit stocké et fabriques — sans test : partagé
    par l'annulation (AFAC28) et la suppression par le Directeur."""

    def setUp(self):
        from apps.crm.models import Client
        from apps.stock.models import Produit
        from apps.ventes.models import Facture, LigneFacture
        from authentication.models import Company
        self.company = Company.objects.create(
            nom='AFAC28 Co', slug=f'afac28-co-{_nxt()}')
        self.admin = User.objects.create_user(
            username=f'afac28_admin_{_nxt()}', password='x',
            role_legacy='admin', company=self.company)
        client = Client.objects.create(
            company=self.company, nom='Stock', prenom='AFAC28',
            email=f'afac28-{_nxt()}@example.invalid')
        self.produit = Produit.objects.create(
            company=self.company, nom='Batterie', sku=f'AFAC28-{_nxt()}',
            prix_vente=Decimal('1000'), quantite_stock=10)
        self.facture = Facture.objects.create(
            company=self.company, reference=f'FAC-AFAC28-{_nxt()}',
            client=client, statut='emise', taux_tva=Decimal('20.00'))
        LigneFacture.objects.create(
            facture=self.facture, produit=self.produit,
            designation='Batterie', quantite=Decimal('1'),
            prix_unitaire=Decimal('1000'), remise=Decimal('0'),
            taux_tva=Decimal('20.00'))
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')

    def _retour(self, restocker=True):
        r = self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/retour-client/',
            {'motif': 'défaut', 'restocker': restocker,
             'lignes': [{'produit': self.produit.id, 'quantite': 1}]},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def _annuler(self, avoir_id):
        return self.api.post(f'/api/django/ventes/avoirs/{avoir_id}/annuler/',
                             {}, format='json')

    def _stock(self):
        self.produit.refresh_from_db()
        return self.produit.quantite_stock

    def _mouvements(self, reference, type_mouvement):
        from apps.stock.models import MouvementStock
        return MouvementStock.objects.filter(
            produit=self.produit, reference=reference,
            type_mouvement=type_mouvement)


class AnnulationAvoirRetourTests(_FabriquesAfac28):

    def test_annuler_retour_restocke_sort_le_stock(self):
        avoir = self._retour()
        self.assertEqual(self._stock(), 11)
        r = self._annuler(avoir['id'])
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'annulee')
        self.assertEqual(self._stock(), 10)
        self.assertEqual(
            self._mouvements(avoir['reference'], 'sortie').count(), 1)

    def test_annuler_deux_fois_un_seul_mouvement(self):
        avoir = self._retour()
        self.assertEqual(self._annuler(avoir['id']).status_code, 200)
        self.assertEqual(self._annuler(avoir['id']).status_code, 200)
        self.assertEqual(self._stock(), 10)
        self.assertEqual(
            self._mouvements(avoir['reference'], 'sortie').count(), 1)

    def test_nouveau_retour_apres_annulation_une_entree(self):
        avoir = self._retour()
        self.assertEqual(self._annuler(avoir['id']).status_code, 200)
        self._retour()
        self.assertEqual(self._stock(), 11)

    def test_refus_si_unites_ressorties(self):
        from apps.stock.services import (
            mouvement_type_sortie, record_stock_movement,
        )
        from apps.ventes.models import Avoir
        avoir = self._retour()
        # Une vente fait retomber le stock à 10 avant l'annulation.
        record_stock_movement(
            company=self.company, produit=self.produit,
            type_mouvement=mouvement_type_sortie(), quantite=1,
            quantite_avant=11, quantite_apres=10, reference='VENTE-AFAC28',
            note='vente', created_by=self.admin)
        self.assertEqual(self._stock(), 10)
        r = self._annuler(avoir['id'])
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('déjà ressorties du stock', r.data['detail'])
        self.assertEqual(Avoir.objects.get(pk=avoir['id']).statut, 'emise')
        self.assertEqual(self._stock(), 10)
        self.assertFalse(
            self._mouvements(avoir['reference'], 'sortie').exists())


# ── Passe-outre du directeur, vague 2 (règle fondateur du 03/12/2026) ──────
# Un avoir ne se supprime pas (il s'annule) : la route DELETE n'existe que pour
# le Directeur — ici le compte hérité « admin », palier propriétaire. Un avoir
# dont le retour a été REMIS EN STOCK reste pour tous : le journal de stock
# porte ses mouvements sous son numéro (il s'annule) ; les suppressions
# ci-dessous portent donc sur un retour NON remis en stock.

ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


class SuppressionAvoirDirecteurTests(_FabriquesAfac28):
    def setUp(self):
        super().setUp()
        resp = User.objects.create_user(
            username=f'afac28_resp_{_nxt()}', password='x',
            role_legacy='responsable', company=self.company)
        self.api_resp = APIClient()
        self.api_resp.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(resp)}')

    def _url(self, avoir_id):
        return f'/api/django/ventes/avoirs/{avoir_id}/'

    def _journal(self, objet_id):
        from django.apps import apps as django_apps
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        return AuditLog.objects.filter(
            object_id=str(objet_id),
            detail__startswith='Passe-outre du directeur')

    def _payer(self, facture, montant):
        from datetime import date
        from apps.ventes.domain.encaissements import recalculer_statut_paiement
        from apps.ventes.models import Paiement
        Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal(montant),
            date_paiement=date.today(), mode='virement')
        recalculer_statut_paiement(facture)

    def _trop_percu(self, reference):
        from apps.ventes.models import Paiement
        return Paiement.objects.filter(
            company=self.company, reference=reference,
            note__startswith=f'Trop-perçu après avoir {reference}')

    def test_sans_entete_409_marque_pour_le_directeur_405_pour_les_autres(self):
        from apps.facturation.suppression import REFUS_AVOIR_SEUL
        from apps.ventes.models import Avoir
        avoir = self._retour(restocker=False)
        for entetes in ({}, ENTETE):
            r = self.api_resp.delete(self._url(avoir['id']), **entetes)
            self.assertEqual(r.status_code, 405,
                             getattr(r, 'data', r.content))
        r = self.api.delete(self._url(avoir['id']))
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'], REFUS_AVOIR_SEUL)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        effet = r.data['passe_outre_effet']
        self.assertIn(avoir['reference'], effet)
        self.assertIn(self.facture.reference, effet)
        self.assertNotIn('stock', effet)
        self.assertEqual(Avoir.objects.get(pk=avoir['id']).statut, 'emise')
        self.assertEqual(self._stock(), 10)
        self.assertFalse(self._journal(avoir['id']).exists())

    def test_entete_directeur_defait_et_supprime(self):
        from apps.ventes.models import Avoir, Facture, LigneAvoir
        avoir = self._retour(restocker=False)
        # L'avoir couvre toute la facture : elle est « Payée » par lui.
        self.assertEqual(Facture.objects.get(pk=self.facture.pk).statut,
                         'payee')
        r = self.api.delete(self._url(avoir['id']), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r.content))
        self.assertFalse(Avoir.objects.filter(pk=avoir['id']).exists())
        self.assertFalse(LigneAvoir.objects.filter(
            avoir_id=avoir['id']).exists())
        self.assertEqual(self._stock(), 10)
        self.assertFalse(
            self._mouvements(avoir['reference'], 'sortie').exists())
        facture = Facture.objects.get(pk=self.facture.pk)
        self.assertEqual(facture.statut, 'emise')
        self.assertEqual(facture.montant_du, Decimal('1200.00'))
        ligne = self._journal(avoir['id']).get()
        self.assertEqual(ligne.action, 'delete')
        champs = {c['field']: c for c in ligne.changes}
        self.assertEqual(champs['reference']['old'], avoir['reference'])
        self.assertEqual(champs['facture']['old'], self.facture.reference)

    def test_entete_directeur_supprime_le_trop_percu_inutilise(self):
        from apps.ventes.models import Avoir, Facture
        self._payer(self.facture, '1200')
        avoir = self._retour(restocker=False)
        self.assertEqual(self._trop_percu(avoir['reference']).count(), 2)
        r = self.api.delete(self._url(avoir['id']))
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('1 avance de trop-perçu née de lui est supprimée',
                      r.data['passe_outre_effet'])
        r = self.api.delete(self._url(avoir['id']), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r.content))
        self.assertFalse(Avoir.objects.filter(pk=avoir['id']).exists())
        self.assertFalse(self._trop_percu(avoir['reference']).exists())
        facture = Facture.objects.get(pk=self.facture.pk)
        self.assertEqual(facture.statut, 'payee')
        self.assertEqual(facture.montant_du, Decimal('0'))

    def test_avance_de_trop_percu_utilisee_bloque_meme_le_directeur(self):
        from apps.ventes.models import (
            AffectationPaiement, Avoir, Facture, LigneFacture,
        )
        self._payer(self.facture, '1200')
        avoir = self._retour(restocker=False)
        avance = self._trop_percu(avoir['reference']).get(facture__isnull=True)
        autre = Facture.objects.create(
            company=self.company, reference=f'FAC-AFAC28-{_nxt()}',
            client=self.facture.client, statut='emise',
            taux_tva=Decimal('20.00'))
        LigneFacture.objects.create(
            facture=autre, produit=self.produit, designation='Batterie',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'), taux_tva=Decimal('20.00'))
        AffectationPaiement.objects.create(
            company=self.company, paiement=avance, facture=autre,
            montant=Decimal('1200'))
        for entetes in ({}, ENTETE):
            r = self.api.delete(self._url(avoir['id']), **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertTrue(r.data['detail'].startswith(
                'Un avoir ne se supprime pas'))
            self.assertIn('a été utilisée', r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Avoir.objects.filter(pk=avoir['id']).exists())
        self.assertFalse(self._journal(avoir['id']).exists())

    def test_retour_remis_en_stock_bloque_meme_le_directeur(self):
        """Le journal de stock porte l'entrée du retour sous le numéro de
        l'avoir : il reste comme pièce (il s'annule), émis comme annulé."""
        from apps.ventes.models import Avoir
        avoir = self._retour()
        self.assertEqual(self._stock(), 11)
        for annule in (False, True):
            if annule:
                self.assertEqual(self._annuler(avoir['id']).status_code, 200)
            for entetes in ({}, ENTETE):
                r = self.api.delete(self._url(avoir['id']), **entetes)
                self.assertEqual(r.status_code, 409, r.data)
                self.assertTrue(r.data['detail'].startswith(
                    'Un avoir ne se supprime pas'))
                self.assertIn('journal de stock', r.data['detail'])
                self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Avoir.objects.filter(pk=avoir['id']).exists())
        self.assertEqual(self._stock(), 10)  # ressorti par l'annulation seule
        self.assertFalse(self._journal(avoir['id']).exists())
