"""ASTK257 (C-ASTK-VER4-040) — ``sorties_de_la_vente`` : Σ des SORTIES sous
la référence du devis, de ses BC et de son chantier, chaque mouvement une
fois. Nouveau fichier car : ``selectors.py`` n'a aucun module de test canonique.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_selectors_sorties_vente"
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase

from authentication.models import Company

from apps.crm.models import Client, Lead
from apps.installations.services import create_installation_from_devis
from apps.stock.models import MouvementStock, Produit
from apps.stock.services import mouvement_type_sortie
from apps.ventes.models import BonCommande, Devis, LigneDevis
from apps.ventes.selectors import sorties_de_la_vente

User = get_user_model()
_CTR = [0]


def _nxt():
    _CTR[0] += 1
    return _CTR[0]


class SortiesDeLaVenteTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='Co ASTK257', slug=f'co-astk257-{_nxt()}')
        self.user = User.objects.create_user(
            username=f'resp-astk257-{_nxt()}', password='x',
            company=self.company, role_legacy='responsable')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau ASTK257',
            sku=f'SKU-ASTK257-{_nxt()}', prix_vente=Decimal('100'),
            quantite_stock=30, tva=Decimal('20.00'))
        self.client_obj = Client.objects.create(
            company=self.company, nom='Site', prenom='Client',
            email=f'astk257-{_nxt()}@example.invalid')

    def _devis(self, chantier=True):
        lead = Lead.objects.create(
            company=self.company, nom='Site', prenom='Client',
            stage='SIGNED', type_installation='residentiel')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-ASTK257-{_nxt()}',
            client=self.client_obj, lead=lead, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20'), mode_installation='residentiel')
        LigneDevis.objects.create(
            devis=devis, produit=self.panneau, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('100'),
            taux_tva=Decimal('20.00'))
        inst = None
        if chantier:
            inst, _ = create_installation_from_devis(
                devis, self.user, self.company)
        return devis, inst

    def _sortie(self, reference, qte):
        MouvementStock.objects.create(
            company=self.company, produit=self.panneau,
            type_mouvement=mouvement_type_sortie(), quantite=qte,
            quantite_avant=0, quantite_apres=0, reference=reference)

    def test_somme_devis_bc_chantier_une_fois(self):
        devis, inst = self._devis()
        self._sortie(devis.reference, 10)  # facture émise
        self._sortie(inst.reference, 3)  # F11
        self.assertEqual(
            sorties_de_la_vente(devis.id, self.company),
            {self.panneau.id: Decimal('13')})

    def test_sans_chantier_devis_et_bc(self):
        devis, _ = self._devis(chantier=False)
        bc = BonCommande.objects.create(
            company=self.company, reference=f'BC-ASTK257-{_nxt()}',
            devis=devis, client=self.client_obj,
            statut=BonCommande.Statut.CONFIRME)
        self._sortie(devis.reference, 4)
        self._sortie(bc.reference, 2)
        self._sortie('AUTRE-REF', 7)  # hors vente
        self.assertEqual(
            sorties_de_la_vente(devis.id, self.company),
            {self.panneau.id: Decimal('6')})

    def test_nette_les_entrees_de_l_annulation(self):
        """ASTK262 — l'ENTRÉE rendue par l'annulation d'une facture (sous
        ``devis.reference``) est nettée ; un net nul disparaît."""
        from apps.stock.services import mouvement_type_entree
        devis, _ = self._devis(chantier=False)
        self._sortie(devis.reference, 10)
        MouvementStock.objects.create(
            company=self.company, produit=self.panneau,
            type_mouvement=mouvement_type_entree(), quantite=10,
            quantite_avant=0, quantite_apres=0, reference=devis.reference)
        self.assertEqual(sorties_de_la_vente(devis.id, self.company), {})

    def test_compte_la_sortie_de_la_version_remplacee(self):
        """ASTK264 — V1 facturée (SORTIE 10 sous ``V1.reference``) puis sa V2
        (``reviser_devis``) acceptée : la V2 compte ``{panneau: 10}`` ; V1
        jamais facturée : ``{}``."""
        from apps.ventes.domain.revision import reviser_devis
        for facturee, attendu in ((True, {self.panneau.id: Decimal('10')}), (False, {})):
            with self.subTest(facturee=facturee):
                v1, _ = self._devis(chantier=False)
                if facturee:
                    self._sortie(v1.reference, 10)
                v2 = reviser_devis(v1, user=self.user)
                Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.ACCEPTE)
                self.assertNotEqual(v2.reference, v1.reference)
                self.assertEqual(sorties_de_la_vente(v2.id, self.company), attendu)

    def test_devis_inconnu_ou_autre_societe(self):
        devis, _ = self._devis(chantier=False)
        self._sortie(devis.reference, 4)
        autre = Company.objects.create(
            nom='Autre ASTK257', slug=f'autre-astk257-{_nxt()}')
        self.assertEqual(sorties_de_la_vente(devis.id, autre), {})
        self.assertEqual(sorties_de_la_vente(999999999, self.company), {})

    def test_en_lot_meme_chiffre_que_par_devis(self):
        """ACHT1424 — ``sorties_des_ventes`` rend, devis par devis, le chiffre
        de ``sorties_de_la_vente`` (chantier, BC, version remplacée, entrée
        nettée, devis d'une autre société absent)."""
        from apps.stock.services import mouvement_type_entree
        from apps.ventes.domain.revision import reviser_devis
        from apps.ventes.selectors_sorties_vente import sorties_des_ventes
        avec, inst = self._devis()
        self._sortie(avec.reference, 10)
        self._sortie(inst.reference, 3)
        sans, _ = self._devis(chantier=False)
        bc = BonCommande.objects.create(
            company=self.company, reference=f'BC-ASTK257-{_nxt()}',
            devis=sans, client=self.client_obj,
            statut=BonCommande.Statut.CONFIRME)
        self._sortie(bc.reference, 2)
        nette, _ = self._devis(chantier=False)
        self._sortie(nette.reference, 5)
        MouvementStock.objects.create(
            company=self.company, produit=self.panneau,
            type_mouvement=mouvement_type_entree(), quantite=5,
            quantite_avant=0, quantite_apres=0, reference=nette.reference)
        v1, _ = self._devis(chantier=False)
        self._sortie(v1.reference, 7)
        v2 = reviser_devis(v1, user=self.user)
        ids = [avec.id, sans.id, nette.id, v1.id, v2.id]
        lot = sorties_des_ventes(ids, self.company)
        for devis_id in ids:
            self.assertEqual(lot.get(devis_id, {}),
                             sorties_de_la_vente(devis_id, self.company))
        self.assertEqual(lot[v2.id], {self.panneau.id: Decimal('7')})
        autre = Company.objects.create(
            nom='Autre ASTK257 lot', slug=f'autre-astk257-{_nxt()}')
        self.assertEqual(sorties_des_ventes(ids, autre), {})
