"""ACHT1 (C-ACHT-001, D-ACHT-1) — « une vente = une sortie » : le « déjà
sorti » d'un chantier (vente soldée + consommation terrain F11 validée) est lu
à UNE source (`quantite_deja_sortie_chantier`) par tout écrivain de
réservation ; une V2, une réactivation ou `reserver-stock` ne re-réservent que
l'écart.

Rejoue CCRE-1 (F11 10/1 puis V2 prix seul / annuler-réactiver /
reserver-stock puis « Installé » : 20/2 sortis au lieu de 10/1) et CCRE-6
(solde vente total de 10 puis V2 à 14 : 0 sorti à « Installé » au lieu de 4).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht_deja_sorti"
"""
import itertools
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.db.models import F, Sum
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm.models import Client, Lead
from apps.installations import field_capture
from apps.installations.carte_chantier import _deja_sorties_en_lot
from apps.installations.models import (
    Installation, InstallationActivity, Intervention, StockReservation,
)
from apps.installations import services
from apps.installations.selectors import quantites_deja_sorties_chantier
from apps.installations.services import (
    _apply_stock_statut_effects, solder_reservations_vente,
)
from apps.stock.bilan_chantier import bilans, reste_charge
from apps.stock.lieux import soldes_par_lieu
from apps.stock.models import (
    EmplacementStock, GesteStock, LigneGeste, MouvementStock, Produit, StockEmplacement,
)
from apps.stock.quantites import quantites
from apps.stock.services import record_stock_movement
from apps.ventes.domain.revision import reviser_devis
from apps.ventes.models import Devis, LigneDevis
from core.events import devis_accepted

User = get_user_model()


class DejaSortiTests(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-acht1', defaults={'nom': 'Co ACHT1'})
        self.user = User.objects.create_user(
            username='resp-acht1', password='x', company=self.company,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau ACHT1', sku='PAN-ACHT1',
            prix_vente=Decimal('100'), quantite_stock=100)
        self.onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur ACHT1', sku='OND-ACHT1',
            prix_vente=Decimal('1000'), quantite_stock=10)
        client = Client.objects.create(
            company=self.company, nom='Site', prenom='Client',
            email='acht1@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Site', prenom='Client',
            stage='SIGNED', type_installation='residentiel')
        self.v1 = Devis.objects.create(
            company=self.company, reference='DEV-ACHT1-1', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            mode_installation='residentiel')
        LigneDevis.objects.create(
            devis=self.v1, produit=self.panneau, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('100'))
        LigneDevis.objects.create(
            devis=self.v1, produit=self.onduleur, designation='Onduleur',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'))
        devis_accepted.send(sender=None, devis=self.v1, user=self.user,
                            ancien_statut='envoye')
        self.inst = Installation.objects.get(devis=self.v1)
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.EN_COURS)
        self.inst.refresh_from_db()

    # ── helpers ──────────────────────────────────────────────────────────
    def _url(self, action):
        return f'/api/django/installations/chantiers/{self.inst.id}/{action}/'

    def _f11_tout_pose(self):
        """F11 : la pose de 10 panneaux + 1 onduleur est validée."""
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user)
        cons = field_capture.ensure_consommation(interv)
        cons.lignes.update(quantite_utilisee=F('quantite_prevue'))
        r = self.api.post(
            f'/api/django/installations/interventions/{interv.id}/'
            'valider-consommation/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return cons

    def _v2(self, quantite_panneaux=10, prix=Decimal('100')):
        v2 = reviser_devis(self.v1, user=self.user)
        LigneDevis.objects.filter(devis=v2, produit=self.panneau).update(
            quantite=Decimal(str(quantite_panneaux)), prix_unitaire=prix)
        Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.ACCEPTE)
        v2 = Devis.objects.get(pk=v2.pk)
        devis_accepted.send(sender=None, devis=v2, user=self.user,
                            ancien_statut='envoye')
        self.inst.refresh_from_db()
        return v2

    def _installe(self):
        self.inst.refresh_from_db()
        ancien = Installation.canonical_statut(self.inst.statut)
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.INSTALLE)
        self.inst.refresh_from_db()
        _apply_stock_statut_effects(
            self.inst, ancien, Installation.Statut.INSTALLE, self.user)

    def _sortie(self, produit):
        return (MouvementStock.objects
                .filter(produit=produit, reference=self.inst.reference,
                        type_mouvement=MouvementStock.TypeMouvement.SORTIE)
                .aggregate(t=Sum('quantite'))['t']) or 0

    def _assert_sorties(self, panneaux, onduleurs):
        self.assertEqual(self._sortie(self.panneau), panneaux)
        self.assertEqual(self._sortie(self.onduleur), onduleurs)

    def _assert_second_installe_muet(self):
        avant = (self._sortie(self.panneau), self._sortie(self.onduleur))
        self._installe()
        self.assertEqual(
            (self._sortie(self.panneau), self._sortie(self.onduleur)), avant)

    # ── tests ────────────────────────────────────────────────────────────
    def test_sans_geste(self):
        """Témoin : F11 puis « Installé » = 10 / 1."""
        self._f11_tout_pose()
        self._installe()
        self._assert_sorties(10, 1)

    def test_f11_solde_la_reservation(self):
        self._f11_tout_pose()
        resa = StockReservation.objects.get(
            installation=self.inst, produit=self.panneau)
        self.assertTrue(resa.consomme)
        self.assertEqual(resa.quantite, 0)
        self.assertTrue(InstallationActivity.objects.filter(
            installation=self.inst,
            body__contains='soldée par la consommation terrain').exists())

    def test_v2_prix_seul_apres_f11(self):
        self._f11_tout_pose()
        self._v2(prix=Decimal('90'))
        self._installe()
        self._assert_sorties(10, 1)
        self._assert_second_installe_muet()

    def test_annuler_reactiver_apres_f11(self):
        self._f11_tout_pose()
        r = self.api.post(self._url('annuler'), {'motif': 'test'},
                          format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = self.api.post(self._url('reactiver'), {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self._installe()
        self._assert_sorties(10, 1)

    def test_pose_comptee_sur_les_series_puis_installe(self):
        """ACHT1984 — deux passages, 6 puis 4 panneaux relevés : 10 sortis, et
        « Installé » n'en sort pas un de plus."""
        for n, onduleurs in ((6, 1), (4, 0)):
            interv = Intervention.objects.create(
                company=self.company, installation=self.inst,
                type_intervention='pose', created_by=self.user)
            for produit, combien in ((self.panneau, n), (self.onduleur, onduleurs)):
                for i in range(combien):
                    interv.serials.create(company=self.company, produit=produit,
                                          numero_serie=f'{interv.id}-{produit.id}-{i}')
            r = self.api.post(
                f'/api/django/installations/interventions/{interv.id}/'
                'valider-consommation/', {}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        self._assert_sorties(10, 1)
        self._installe()
        self._assert_sorties(10, 1)

    def test_reserver_stock_apres_f11(self):
        self._f11_tout_pose()
        r = self.api.post(self._url('reserver-stock'), {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self._installe()
        self._assert_sorties(10, 1)

    def test_solde_vente_total_puis_v2(self):
        solder_reservations_vente(
            self.inst, {self.panneau.id: 10}, 'FAC-ACHT1-1', user=self.user)
        self._v2(quantite_panneaux=14)
        resa = StockReservation.objects.get(
            installation=self.inst, produit=self.panneau)
        self.assertFalse(resa.consomme)
        self.assertTrue(resa.active)
        self.assertEqual(resa.quantite, 4)
        self.assertTrue(InstallationActivity.objects.filter(
            installation=self.inst, body__contains='rouverte').exists())
        self._installe()
        # 10 sortis par la vente (hors chantier) + 4 à « Installé ».
        self.assertEqual(self._sortie(self.panneau), 4)
        self._assert_second_installe_muet()


class SortiDuMagasinTests(DejaSortiTests):
    """L5 Stock — ce que le magasin a déjà sorti pour le chantier ne ressort ni
    à « Installé », ni par la validation de la pose, avec ou sans devis ; et la
    pose vide la camionnette chargée pour lui. (Hérite aussi des cas ci-dessus,
    rejoués avec un dépôt et une camionnette.)"""

    def setUp(self):
        super().setUp()
        self.depot = EmplacementStock.objects.create(
            company=self.company, nom='Dépôt principal', is_principal=True)
        self.numeros = itertools.count(1)
        self.karim = EmplacementStock.objects.create(company=self.company, nom='Camionnette Karim')

    def _sans_devis(self, quantite=10):
        """Un chantier créé à la main, qui attend des panneaux."""
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-MAIN-1', client=self.inst.client,
            statut=Installation.Statut.EN_COURS)
        StockReservation.objects.create(
            company=self.company, installation=self.inst, produit=self.panneau, quantite=quantite)

    def _sortie_magasin(self, quantite, attendu=201):
        r = self.api.post('/api/django/stock/mouvements/', {
            'produit': self.panneau.pk, 'type_mouvement': 'sortie', 'quantite': quantite,
            'reference': self.inst.reference}, format='json')
        self.assertEqual(r.status_code, attendu, r.data)
        return r.data.get('id')

    def _annule(self, mouvement):
        r = self.api.post(f'/api/django/stock/mouvements/{mouvement}/annuler/', {}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def _pose(self, quantite, camionnette=None):
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            created_by=self.user, camionnette=camionnette)
        cons = field_capture.ensure_consommation(interv)
        cons.lignes.exclude(produit=self.panneau).delete()
        ligne = cons.lignes.filter(produit=self.panneau).first() or cons.lignes.create(
            produit=self.panneau, designation='Panneau')
        type(ligne).objects.filter(pk=ligne.pk).update(
            quantite_utilisee=quantite, justification='relevé')
        prevu = sum(li['quantite'] for li in field_capture.sorties_prevues(cons))
        avant = self._sortie(self.panneau)
        field_capture.validate_consommation(cons, self.user)
        self.assertEqual(self._sortie(self.panneau) - avant, prevu)

    def _charge(self, quantite, lieu=None):
        lieu = lieu or self.karim
        se, _ = StockEmplacement.objects.get_or_create(
            company=self.company, produit=self.panneau, emplacement=lieu)
        StockEmplacement.objects.filter(pk=se.pk).update(quantite=F('quantite') + quantite)
        geste = GesteStock.objects.create(
            company=self.company, type=GesteStock.Type.CHARGEMENT, source=self.depot, destination=lieu,
            reference=f'CHG-{next(self.numeros)}', installation=self.inst)
        LigneGeste.objects.create(geste=geste, produit=self.panneau, quantite=quantite)

    def _lieu(self, lieu):
        return StockEmplacement.objects.get(produit=self.panneau, emplacement=lieu).quantite

    def _stock(self):
        self.panneau.refresh_from_db()
        return self.panneau.quantite_stock

    def _resa(self):
        return StockReservation.objects.get(installation=self.inst, produit=self.panneau)

    # ── le magasin a déjà sorti ──────────────────────────────────────────
    def test_sortie_manuelle_puis_installe_une_seule_sortie(self):
        for cree in (lambda: None, self._sans_devis):
            cree()
            with self.subTest(devis=self.inst.devis_id):
                avant = self._stock()
                self._sortie_magasin(10)
                self.assertTrue(self._resa().consomme)
                self.assertTrue(InstallationActivity.objects.filter(
                    installation=self.inst, body__contains='soldée par une sortie du magasin').exists())
                self._installe()
                self.assertEqual(self._stock(), avant - 10)
                self.assertEqual(MouvementStock.objects.filter(
                    produit=self.panneau, reference=self.inst.reference).count(), 1)

    def test_sortie_manuelle_puis_pose_une_seule_sortie(self):
        for cree in (lambda: None, self._sans_devis):
            cree()
            with self.subTest(devis=self.inst.devis_id):
                self._sortie_magasin(10)
                self._pose(10)
                self._installe()
                self.assertEqual(self._sortie(self.panneau), 10)

    def test_sortie_partielle_le_reste_sort_une_fois(self):
        for cree in (lambda: None, self._sans_devis):
            cree()
            with self.subTest(devis=self.inst.devis_id):
                self._sortie_magasin(4)
                self.assertEqual(self._resa().quantite, 6)
                self._pose(10)
                self.assertEqual(self._sortie(self.panneau), 10)
                self._installe()
                self.assertEqual(self._sortie(self.panneau), 10)

    def test_pose_puis_sortie_en_plus_puis_reservation(self):
        """4 posés, 6 sortis au magasin : rien à réserver de plus sur 10."""
        self._sans_devis()
        self._pose(4)
        self._sortie_magasin(6)
        self.assertEqual(services.quantite_deja_sortie_chantier(self.inst, self.panneau.pk), 10)
        services._poser_reservation_ecart(self.inst, self.panneau.pk, 10)
        self._installe()
        self.assertEqual(self._sortie(self.panneau), 10)

    def test_seconde_sortie_plus_grande_rien_de_negatif(self):
        for cree in (lambda: None, self._sans_devis):
            cree()
            with self.subTest(devis=self.inst.devis_id):
                self._sortie_magasin(8)
                self._sortie_magasin(8)
                self.assertEqual(self._resa().quantite, 0)
                self._pose(10)
                self._installe()
                self.assertEqual(self._sortie(self.panneau), 16)

    def test_retour_apres_sortie_manuelle_retournable(self):
        for cree in (lambda: None, self._sans_devis):
            cree()
            with self.subTest(devis=self.inst.devis_id):
                self._sortie_magasin(10)
                self.assertEqual(services.quantite_retournable(self.inst, self.panneau.pk), 10)

    def _promis(self):
        self.panneau.refresh_from_db()
        return quantites(self.panneau).promis

    def test_installe_puis_pose_validee_une_seule_sortie(self):
        """Chantier créé à la main : passé « Installé », puis la pose est validée."""
        for pose, sorti in ((10, 10), (4, 10), (12, 12)):
            with self.subTest(pose=pose), transaction.atomic():
                self._sans_devis()
                self._charge(10)
                avant = self._stock()
                self._installe()
                self.assertEqual((self._lieu(self.karim), self._stock(), self._promis()), (0, avant - 10, 10))
                self._pose(pose)
                self.assertEqual((self._lieu(self.karim), self._stock()), (0, avant - sorti))
                self.assertEqual(self._sortie(self.panneau), sorti)
                self.assertEqual(services.quantite_retournable(self.inst, self.panneau.pk), sorti)
                transaction.set_rollback(True)

    def test_pose_validee_puis_installe_puis_seconde_pose(self):
        """La pose vient d'abord : 6 posés, « Installé » ne sort rien de plus ;
        une seconde pose de 4 sort ses 4."""
        self._sans_devis()
        self._pose(6)
        self._installe()
        self.assertEqual((self._sortie(self.panneau), self._stock()), (6, 94))
        self._pose(4)
        self.assertEqual((self._sortie(self.panneau), self._stock()), (10, 90))

    def test_sortie_annulee_puis_pose_validee_sort_du_stock(self):
        """100, 90, 100, 90 ; le témoin sans annulation finit aussi à 90."""
        for cree in (lambda: None, self._sans_devis):
            for annulee, avant_la_pose in ((True, 100), (False, 90)):
                with self.subTest(annulee=annulee, cree=cree), transaction.atomic():
                    cree()
                    sortie = self._sortie_magasin(10)
                    self.assertEqual(self._stock(), 90)
                    if annulee:
                        self._annule(sortie)
                    deja = 0 if annulee else 10
                    self.assertEqual(self._stock(), avant_la_pose)
                    self.assertEqual(services.quantite_deja_sortie_chantier(self.inst, self.panneau.pk), deja)
                    self.assertEqual(_deja_sorties_en_lot(
                        [self.inst], {self.inst.pk: {self.panneau.pk: 10}})[self.inst.pk][self.panneau.pk], deja)
                    self.assertEqual(services.quantite_retournable(self.inst, self.panneau.pk), deja)
                    self._pose(10)
                    self.assertEqual(self._stock(), 90)
                    self._installe()
                    self.assertEqual(self._stock(), 90)
                    transaction.set_rollback(True)

    def test_sortie_annulee_puis_installe_sort_du_stock_une_fois(self):
        """Avec ou sans devis, entière ou non : la promesse rouverte ressort à
        « Installé », et un recalcul ne promet rien de plus."""
        for cree in (lambda: None, self._sans_devis):
            for quantite in (10, 4):
                with self.subTest(quantite=quantite, cree=cree), transaction.atomic():
                    cree()
                    sortie = self._sortie_magasin(quantite)
                    self.assertEqual((self._stock(), self._resa().quantite), (100 - quantite, 10 - quantite))
                    self._annule(sortie)
                    resa = self._resa()
                    self.assertEqual((self._stock(), resa.quantite, resa.consomme), (100, 10, False))
                    services._poser_reservation_ecart(self.inst, self.panneau.pk, 10)
                    self.assertEqual(self._resa().quantite, 10)
                    self._installe()
                    self.assertEqual((self._stock(), self._resa().consomme), (90, True))
                    self._pose(10)
                    self.assertEqual(self._stock(), 90)
                    transaction.set_rollback(True)

    def test_vente_soldee_sans_devis_puis_pose_rien_ne_ressort(self):
        """Créé à la main, un bon de commande fournisseur a livré sur place et
        soldé la promesse : la pose validée ne ressort pas le matériel, seul ce
        qui est posé en plus sort, et tous les écrans comptent les mêmes unités."""
        self._sans_devis()
        record_stock_movement(
            company=self.company, produit=self.panneau, type_mouvement='sortie', quantite=10, quantite_avant=100,
            quantite_apres=90, reference='BCF-1', note='Livraison directe chantier', created_by=self.user)
        solder_reservations_vente(self.inst, {self.panneau.pk: 10}, 'BCF-1', user=self.user)
        for pose, stock, deja in ((10, 90, 10), (4, 86, 14)):
            self._pose(pose)
            self.assertEqual((self._stock(), services.quantite_deja_sortie_chantier(self.inst, self.panneau.pk),
                              services.quantite_retournable(self.inst, self.panneau.pk)), (stock, deja, deja))
            self.assertEqual(_deja_sorties_en_lot(
                [self.inst], {self.inst.pk: {self.panneau.pk: 10}})[self.inst.pk][self.panneau.pk], deja)
        self._installe()
        self.assertEqual(self._stock(), 86)

    def _vendu_puis_charge(self):
        """La facture a sorti les 10 du stock, puis on les charge."""
        record_stock_movement(
            company=self.company, produit=self.panneau, type_mouvement='sortie', quantite=10, quantite_avant=100,
            quantite_apres=90, reference=self.v1.reference, note='Facture', created_by=self.user)
        solder_reservations_vente(self.inst, {self.panneau.pk: 10}, self.v1.reference, user=self.user)
        self._charge(10)

    def _soldes(self):
        """(au dépôt, dans la camionnette, au total, promis)"""
        promis, lieux = self._promis(), soldes_par_lieu(self.panneau)
        return lieux[self.depot.pk], lieux[self.karim.pk], self.panneau.quantite_stock, promis

    def _bilan(self):
        ligne, = bilans(self.company, [self.inst])[self.inst.pk]
        return ligne['pose'], ligne['a_rendre']

    def test_vendu_puis_charge_la_pose_vide_la_camionnette_sans_baisser_le_total(self):
        self._vendu_puis_charge()
        self.assertEqual(self._soldes(), (80, 10, 90, 0))
        self._pose(6)
        self.assertEqual(self._soldes(), (86, 4, 90, 0))
        self.assertEqual(self._bilan(), (6, 4))
        self.assertEqual(reste_charge(self.company, self.inst), {(self.panneau.pk, self.karim.pk): 4})
        self._installe()
        self.assertEqual(self._soldes(), (86, 4, 90, 0))
        self._pose(4)
        self.assertEqual(self._soldes(), (90, 0, 90, 0))
        self.assertEqual((self._bilan(), reste_charge(self.company, self.inst)), ((10, 0), {}))
        self.assertEqual(self._sortie(self.panneau), 0)
        self.assertEqual(services.quantite_deja_sortie_chantier(self.inst, self.panneau.pk), 10)

    def test_vendu_puis_charge_installe_vide_la_camionnette_une_fois(self):
        self._vendu_puis_charge()
        for _passage in range(2):
            self._installe()
            self.assertEqual((self._soldes(), self._bilan()), ((90, 0, 90, 0), (10, 0)))
        self._pose(10)
        self.assertEqual((self._soldes(), self._bilan()), ((90, 0, 90, 0), (10, 0)))

    def test_vendu_puis_charge_la_camionnette_a_moitie_vide(self):
        """Elle ne contient plus que 3 des 10 : elle ne passe pas sous zéro."""
        self._vendu_puis_charge()
        StockEmplacement.objects.filter(produit=self.panneau, emplacement=self.karim).update(quantite=3)
        self._pose(10)
        self.assertEqual(self._soldes(), (90, 0, 90, 0))

    def test_l_ecran_en_lot_compte_comme_la_fiche(self):
        """Magasin, pose et « Installé » : la carte, le matériel et la fiche
        disent le même déjà-sorti, sans une requête de plus par chantier."""
        chantiers = [self.inst]
        for gestes in ((self._sortie_magasin,), (self._pose,), (self._sortie_magasin, self._pose), ()):
            Installation.objects.filter(reference='CHT-MAIN-1').update(reference=f'CHT-LU-{len(chantiers)}')
            self._sans_devis()
            for geste in gestes:
                geste(6)
            self._installe()
            chantiers.append(self.inst)
        chantiers = list(Installation.objects.filter(pk__in=[c.pk for c in chantiers]).order_by('pk'))
        voulus = {c.pk: {self.panneau.pk: 10} for c in chantiers}
        lot = _deja_sorties_en_lot(chantiers, voulus)
        self.assertEqual([lot[c.pk][self.panneau.pk] for c in chantiers], [0, 10, 6, 6, 10])
        for chantier in chantiers:
            self.assertEqual(lot[chantier.pk], quantites_deja_sorties_chantier(chantier, [self.panneau.pk]))
        with CaptureQueriesContext(connection) as un:
            _deja_sorties_en_lot(chantiers[1:2], voulus)
        with CaptureQueriesContext(connection) as quatre:
            _deja_sorties_en_lot(chantiers[1:], voulus)
        self.assertEqual(len(un), len(quatre))

    def test_reference_d_une_autre_societe_ne_solde_rien(self):
        autre = Company.objects.create(slug='co-voisine', nom='Voisine')
        Installation.objects.filter(pk=self.inst.pk).update(reference='CHT-A')
        ailleurs = Installation.objects.create(
            company=autre, reference='CHT-B', client=Client.objects.create(company=autre, nom='X'))
        self.inst.reference = 'CHT-B'
        self._sortie_magasin(1)
        self.assertFalse(ailleurs.mouvements_stock_contexte.exists())
        self.assertEqual(self._resa().quantite, 10)

    # ── la pose vide la camionnette ──────────────────────────────────────
    def test_installe_vide_la_camionnette_chargee(self):
        self._charge(10)
        self._installe()
        self.assertEqual((self._lieu(self.karim), self._stock()), (0, 90))
        contexte = MouvementStock.objects.get(
            produit=self.panneau, reference=self.inst.reference).contexte
        self.assertEqual((contexte.installation, contexte.emplacement), (self.inst, self.karim))
        self.assertEqual({s['emplacement_id']: s['quantite'] for s in contexte.soldes},
                         {self.depot.pk: 90, self.karim.pk: 0})

    def test_installe_un_mouvement_par_lieu(self):
        self._charge(4)
        self._installe()
        self.assertEqual((self._lieu(self.karim), self._stock()), (0, 90))
        mouvements = MouvementStock.objects.filter(
            produit=self.panneau, reference=self.inst.reference).order_by('id')
        self.assertEqual(
            [(m.quantite, m.quantite_avant, m.quantite_apres, m.contexte.emplacement) for m in mouvements],
            [(4, 100, 96, self.karim), (6, 96, 90, self.depot)])

    def test_pose_vide_la_camionnette_chargee_puis_celle_de_l_equipe(self):
        """Chargé dans Karim, l'équipe roule avec Hamza."""
        hamza = EmplacementStock.objects.create(company=self.company, nom='Camionnette Hamza')
        StockEmplacement.objects.create(
            company=self.company, produit=self.panneau, emplacement=hamza, quantite=20)
        self._charge(4)
        self._pose(10, camionnette=hamza)
        self.assertEqual((self._lieu(self.karim), self._lieu(hamza)), (0, 14))
        self.assertEqual((self._sortie(self.panneau), self._stock()), (10, 90))

    def test_camionnette_a_moitie_videe_ne_descend_pas_sous_zero(self):
        """Le chargement dit 10, la camionnette n'en contient plus que 3."""
        self._charge(10)
        StockEmplacement.objects.filter(emplacement=self.karim).update(quantite=3)
        self._installe()
        self.assertEqual((self._lieu(self.karim), self._stock()), (0, 90))

    def test_pose_au_dela_du_charge_ne_mange_pas_le_chargement_suivant(self):
        self._charge(4)
        self._pose(6, camionnette=self.karim)
        self._charge(5)
        self.assertEqual(reste_charge(self.company, self.inst), {(self.panneau.pk, self.karim.pk): 5})

    def test_sans_chargement_un_seul_mouvement_du_depot(self):
        StockEmplacement.objects.create(
            company=self.company, produit=self.panneau, emplacement=self.karim, quantite=20)
        self._installe()
        self.assertEqual((self._lieu(self.karim), self._stock()), (20, 90))
        self.assertEqual(MouvementStock.objects.filter(
            produit=self.panneau, reference=self.inst.reference).count(), 1)
