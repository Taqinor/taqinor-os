"""ASTK59 — la quantité RÉELLEMENT entrée par une réception
(`quantite_appliquee`) est persistée à la confirmation et relue par la
facturation et l'annulation ; la création est plafonnée au reste dû net des
réceptions brouillon ; une confirmation qui n'applique rien est refusée.

Constat C-ASTK-012 (sonde BCF-1) : deux réceptions brouillon de 10 sur une
ligne de 10 — la 2e se confirmait en n'appliquant rien (plafond à 0) mais
passait CONFIRMÉE, puis se facturait 1 000 HT une seconde fois ; l'annulation
relisait la quantité SAISIE et retirait du stock ce qui n'était jamais entré.

Run :
    python manage.py test apps.stock.test_astk_quantite_appliquee -v 2
"""
import itertools
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.roles.models import Role
from apps.stock.models import (
    BonCommandeFournisseur, FactureFournisseur, Fournisseur,
    MouvementStock, PointAVerifier, Produit, ReceptionFournisseur,
)
from apps.stock.services import (
    annuler_reception_confirmee, confirm_reception_fournisseur,
    average_cost_with_source, facturer_reception,
)
from apps.stock.trop_recu import trancher
from authentication.models import Company

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/stock/receptions-fournisseur'


class QuantiteAppliqueeTests(TestCase):
    def setUp(self):
        n = next(_seq)
        self.company = Company.objects.create(
            slug=f'astk59-co-{n}', nom=f'ASTK59 Co {n}')
        role = Role.objects.create(
            company=self.company, nom=f'r-astk59-{n}',
            permissions=['stock_modifier', 'stock_voir',
                         # ASTK17-20 (D-ASTK-3) : l'acheteur porte les codes achats.
                         'achats_commander', 'achats_receptionner',
                         'achats_payer', 'catalogue_prix_modifier'])
        self.user = User.objects.create_user(
            username=f'astk59-{n}', password='x', company=self.company,
            role=role, role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Fournisseur ASTK59')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau ASTK59', sku=f'ASTK59-{n}',
            prix_vente=Decimal('200'), prix_achat=Decimal('100'),
            quantite_stock=0)

    def _bcf(self, quantite=10, pu='100'):
        bc = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-ASTK59-{next(_seq)}',
            fournisseur=self.fournisseur,
            statut=BonCommandeFournisseur.Statut.ENVOYE)
        ligne = bc.lignes.create(
            produit=self.produit, quantite=quantite,
            prix_achat_unitaire=Decimal(pu))
        return bc, ligne

    def _creer_api(self, bc, ligne, qte):
        return self.api.post(
            f'{BASE}/', {'bon_commande': bc.id, 'lignes': [
                {'ligne_commande': ligne.id, 'quantite': qte}]},
            format='json')

    def _creer_orm(self, bc, ligne, qte):
        rec = ReceptionFournisseur.objects.create(
            company=self.company, reference=f'REC-ASTK59-{next(_seq)}',
            bon_commande=bc, statut=ReceptionFournisseur.Statut.BROUILLON,
            created_by=self.user)
        rec.lignes.create(ligne_commande=ligne, produit=self.produit,
                          quantite=qte)
        return rec

    def test_deuxieme_brouillon_refuse_a_la_creation(self):
        bc, ligne = self._bcf()
        r1 = self._creer_api(bc, ligne, 10)
        self.assertEqual(r1.status_code, 201, r1.content)
        r2 = self._creer_api(bc, ligne, 10)
        self.assertEqual(r2.status_code, 409, r2.content)
        self.assertIn('dépasse le reste dû', str(r2.data))
        self.assertEqual(ReceptionFournisseur.objects.filter(
            bon_commande=bc).count(), 1)

    def test_pas_de_double_facture(self):
        bc, ligne = self._bcf()
        r1 = self._creer_orm(bc, ligne, 10)
        r2 = self._creer_orm(bc, ligne, 10)  # brouillon déjà existant
        confirm_reception_fournisseur(r1, self.user)
        with self.assertRaisesMessage(ValueError, 'Rien à recevoir'):
            confirm_reception_fournisseur(
                ReceptionFournisseur.objects.get(pk=r2.pk), self.user)

        r2.refresh_from_db()
        self.assertEqual(r2.statut, ReceptionFournisseur.Statut.BROUILLON)
        f1 = facturer_reception(self.company, self.user, r1)
        self.assertEqual(f1.montant_ht, Decimal('1000.00'))
        with self.assertRaises(ValueError):
            facturer_reception(self.company, self.user, r2)
        self.assertEqual(FactureFournisseur.objects.filter(
            bon_commande=bc).count(), 1)
        self.produit.refresh_from_db()
        ligne.refresh_from_db()
        bc.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)
        self.assertEqual(ligne.quantite_recue, 10)
        self.assertEqual(bc.statut, BonCommandeFournisseur.Statut.RECU)
        self.assertEqual(MouvementStock.objects.filter(
            produit=self.produit,
            type_mouvement=MouvementStock.TypeMouvement.ENTREE).count(), 1)

    def test_sur_livraison_plafonnee_et_persistee(self):
        bc, ligne = self._bcf(quantite=10, pu='60')
        resp = self._creer_api(bc, ligne, 12)
        self.assertEqual(resp.status_code, 201, resp.content)
        rec = ReceptionFournisseur.objects.get(pk=resp.data['id'])
        confirm_reception_fournisseur(rec, self.user)
        lr = rec.lignes.get()
        self.assertEqual(lr.quantite, 12)
        self.assertEqual(lr.quantite_appliquee, 10)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)
        rec.refresh_from_db()
        facture = facturer_reception(self.company, self.user, rec)
        self.assertEqual(facture.montant_ht, Decimal('600.00'))

    def test_total_recu_sert_la_quantite_appliquee(self):
        """AAPV40 — sur-livraison 12 sur un reste 10 : `total_recu` servi 10."""
        bc, ligne = self._bcf(quantite=10)
        rec = self._creer_orm(bc, ligne, 12)
        confirm_reception_fournisseur(rec, self.user)
        resp = self.api.get(f'/api/django/stock/receptions-fournisseur/{rec.id}/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data['total_recu'], 10)

    def test_series_en_trop_jamais_tronquees(self):
        """AAPV68 — 3 séries pour 2 unités à la création : 400 ; 12 séries
        pour 10 attendues à la confirmation : 10 entrent avec leurs numéros,
        2 attendent « à vérifier » (D25) ; rien n'est tronqué en silence."""
        bc, ligne = self._bcf(quantite=10)
        resp = self.api.post(f'{BASE}/', {'bon_commande': bc.id, 'lignes': [
            {'ligne_commande': ligne.id, 'quantite': 2, 'numeros_serie': ['S1', 'S2', 'S3']}]},
            format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('retirez-en 1', str(resp.data))
        rec = self._creer_orm(bc, ligne, 12)
        rec.lignes.update(numeros_serie=[f'S{i}' for i in range(12)])
        confirm_reception_fournisseur(rec, self.user)
        lr = rec.lignes.get()
        self.assertEqual((lr.quantite_appliquee, lr.numeros_serie), (10, [f'S{i}' for i in range(10)]))
        self.assertEqual(rec.detail.saisie['series_en_trop'], {str(lr.pk): ['S10', 'S11']})
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)

    def test_annulation_relit_quantite_appliquee(self):
        Produit.objects.filter(pk=self.produit.pk).update(quantite_stock=5)
        bc, ligne = self._bcf(quantite=10)
        rec = self._creer_orm(bc, ligne, 12)
        confirm_reception_fournisseur(rec, self.user)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 15)
        annuler_reception_confirmee(
            ReceptionFournisseur.objects.get(pk=rec.pk), self.user)
        self.produit.refresh_from_db()
        # Avant ASTK59 : 3 (12 saisis retirés alors que 10 seulement entrés).
        self.assertEqual(self.produit.quantite_stock, 5)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite_recue, 0)

    # ── ASTK284 — le trop-reçu ────────────────────────────────────────────
    def _confirmer_80_pour_72(self):
        bc, ligne = self._bcf(quantite=72)
        rec_id = self._creer_api(bc, ligne, 80).data['id']
        resp = self.api.post(f'{BASE}/{rec_id}/confirmer/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        return bc, ReceptionFournisseur.objects.get(pk=rec_id), resp

    def _stock(self):
        self.produit.refresh_from_db()
        return self.produit.quantite_stock

    def test_80_pour_72_huit_en_trop_dits(self):
        _bc, rec, resp = self._confirmer_80_pour_72()
        self.assertEqual(self._stock(), 72)
        self.assertEqual(resp.data['lignes'][0]['quantite_appliquee'], 72)
        point = PointAVerifier.objects.get(company=self.company)
        self.assertEqual(
            (point.type, point.quantite, point.reception_id, point.regle_le), ('trop_recu', 8, rec.pk, None))
        attendu = [{'produit_id': self.produit.pk, 'nom': self.produit.nom, 'attendu': 72,
                    'compte': 80, 'entre': 72, 'en_trop': 8, 'point_id': point.pk,
                    'nom_court': self.produit.nom}]
        self.assertEqual(resp.data['trop_recu'], attendu)
        self.assertEqual(self.api.get(f'{BASE}/{rec.pk}/').data['trop_recu'], attendu)
        forme = json.loads((Path(__file__).parent / 'contract_samples' / 'envoi_fournisseur.json')
                           .read_text(encoding='utf-8'))['reception_confirmer']['cle_neuve']['trop_recu'][0]
        self.assertEqual(set(resp.data['trop_recu'][0]), set(forme))

    def test_recevoir_rejeu_note_et_series_en_trop(self):
        bc, ligne = self._bcf(quantite=2)
        url = f'/api/django/stock/bons-commande-fournisseur/{bc.pk}/recevoir/'
        corps = {'receptions': [{'ligne': ligne.pk, 'quantite': 3,
                                 'numeros_serie': ['S1', 'S2', 'S3']}], 'note': 'Carton ouvert'}
        r1 = self.api.post(url, corps, format='json', HTTP_IDEMPOTENCY_KEY='tel-1')
        r2 = self.api.post(url, corps, format='json', HTTP_IDEMPOTENCY_KEY='tel-1')
        self.assertEqual((r1.status_code, r2.status_code), (200, 200), r1.data)
        rec = ReceptionFournisseur.objects.get(company=self.company)
        self.assertEqual(r2.json(), r1.json())
        self.assertEqual(r1.data['reception'], {'id': rec.pk, 'reference': rec.reference})
        self.assertEqual(r1.data['trop_recu'][0]['en_trop'], 1)
        ligne_rec = rec.lignes.get()
        self.assertEqual((ligne_rec.quantite, ligne_rec.quantite_appliquee), (3, 2))
        self.assertEqual(ligne_rec.numeros_serie, ['S1', 'S2'])
        self.assertIn('Carton ouvert', rec.note)
        self.assertIn('non enregistrés : S3', rec.note)
        forme = json.loads((Path(__file__).parent / 'contract_samples' / 'envoi_fournisseur.json')
                           .read_text(encoding='utf-8'))['recevoir']['cles_neuves']
        self.assertEqual(set(forme['reception']), set(r1.data['reception']))
        self.assertEqual(set(forme['trop_recu'][0]), set(r1.data['trop_recu'][0]))
        self.assertEqual(self._stock(), 2)

    def test_recevoir_plus_de_series_que_compte_400(self):
        bc, ligne = self._bcf(quantite=2)
        r = self.api.post(f'/api/django/stock/bons-commande-fournisseur/{bc.pk}/recevoir/', {
            'receptions': [{'ligne': ligne.pk, 'quantite': 1, 'numeros_serie': ['S1', 'S2']}],
        }, format='json')
        self.assertEqual(r.status_code, 400, r.data)

    def test_rien_en_trop_liste_vide(self):
        bc, ligne = self._bcf(quantite=10)
        rec = self._creer_orm(bc, ligne, 10)
        resp = self.api.post(f'{BASE}/{rec.pk}/confirmer/', {}, format='json')
        self.assertEqual(resp.data['trop_recu'], [])
        self.assertFalse(PointAVerifier.objects.filter(company=self.company).exists())

    def test_garder_entre_le_surplus_sans_toucher_le_cout(self):
        _bc, rec, _resp = self._confirmer_80_pour_72()
        self.produit.refresh_from_db()
        cout = average_cost_with_source(self.produit)
        point = trancher(PointAVerifier.objects.get(company=self.company), 'garder', self.user)
        self.assertEqual(self._stock(), 80)
        self.assertEqual((point.decision, point.regle_par_id), ('garder', self.user.pk))
        self.assertEqual(
            (point.mouvement.quantite, point.mouvement.reference, point.mouvement.cout_unitaire),
            (8, rec.reference, None))
        self.assertEqual(point.mouvement.contexte.soldes[0]['quantite'], 80)
        self.assertEqual(average_cost_with_source(self.produit), cout)
        self.assertEqual(cout, (Decimal('100.00'), 'achats'))
        with self.assertRaisesMessage(Exception, 'déjà réglé'):
            trancher(point, 'garder', self.user)
        self.assertEqual(self._stock(), 80)

    def test_rendre_rien_n_entre(self):
        self._confirmer_80_pour_72()
        point = trancher(PointAVerifier.objects.get(company=self.company), 'rendre', self.user)
        self.assertEqual((point.decision, point.mouvement_id), ('rendre', None))
        self.assertIsNotNone(point.regle_le)
        self.assertEqual(self._stock(), 72)

    def test_annulation_ferme_le_point_ouvert(self):
        _bc, rec, _resp = self._confirmer_80_pour_72()
        resp = self.api.post(f'{BASE}/{rec.pk}/annuler/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data['trop_recu'], [])
        point = PointAVerifier.objects.get(company=self.company)
        self.assertEqual((point.note_reglement, point.decision), ('réception annulée', ''))
        self.assertIsNotNone(point.regle_le)
        self.assertEqual(self._stock(), 0)

    def test_annulation_refusee_apres_surplus_garde(self):
        _bc, rec, _resp = self._confirmer_80_pour_72()
        trancher(PointAVerifier.objects.get(company=self.company), 'garder', self.user)
        resp = self.api.post(f'{BASE}/{rec.pk}/annuler/', {}, format='json')
        self.assertEqual(resp.status_code, 409, resp.content)
        rec.refresh_from_db()
        self.assertEqual(rec.statut, ReceptionFournisseur.Statut.CONFIRME)
        self.assertEqual(self._stock(), 80)

    def test_recevoir_par_la_commande_dit_le_trop_recu(self):
        bc, ligne = self._bcf(quantite=72)
        resp = self.api.post(
            f'/api/django/stock/bons-commande-fournisseur/{bc.pk}/recevoir/',
            {'receptions': [{'ligne': ligne.pk, 'quantite': 80}]}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(self._stock(), 72)
        point = PointAVerifier.objects.get(company=self.company)
        self.assertEqual(
            [(t['compte'], t['entre'], t['en_trop'], t['point_id']) for t in resp.data['trop_recu']],
            [(80, 72, 8, point.pk)])
