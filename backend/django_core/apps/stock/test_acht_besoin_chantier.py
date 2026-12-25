"""ACHT9 (C-ACHT-007/008) — le besoin matériel d'un chantier lit la
NOMENCLATURE GELÉE (option retenue × N villas) via
`installations.selectors.quantites_nomenclature_chantier`, retranche du manque
la quantité déjà EN COMMANDE (BCF brouillon/envoyé non reçu du chantier) et
`draft_bcf_for_shortfall` est idempotent.

Rejoue CACH-1 (BCF pour une option non retenue ; ×3 → 10/10/1 au lieu de
30/30/3) et CACH-2 (deux BCF, manque 1 avec BCF envoyé).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.stock.test_acht_besoin_chantier"
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase

from authentication.models import Company

from apps.installations.models import Installation
from apps.stock.models import BonCommandeFournisseur, Fournisseur, Produit
from apps.stock.services import (
    compute_besoin_materiel, draft_bcf_for_shortfall,
)
from apps.crm.models import Client
from apps.ventes.models import Devis, LigneDevis

User = get_user_model()


class BesoinChantierTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ACHT9', slug='acht9-co')
        self.user = User.objects.create_user(
            username='resp-acht9', password='x', company=self.company,
            role_legacy='responsable')
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Four ACHT9')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau', sku='PAN-ACHT9',
            prix_vente=Decimal('100'), prix_achat=Decimal('60'),
            quantite_stock=0, fournisseur=self.fournisseur)
        self.batterie = Produit.objects.create(
            company=self.company, nom='Batterie', sku='BAT-ACHT9',
            prix_vente=Decimal('900'), prix_achat=Decimal('600'),
            quantite_stock=0, fournisseur=self.fournisseur)
        client = Client.objects.create(
            company=self.company, nom='Site', prenom='ACHT9',
            email='acht9@example.invalid')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-ACHT9', client=client,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            mode_installation='residentiel')
        # Le devis porte aussi une batterie (option NON retenue) ; la
        # nomenclature gelée du chantier, elle, n'a que le panneau.
        for produit, qte in ((self.panneau, 10), (self.batterie, 1)):
            LigneDevis.objects.create(
                devis=self.devis, produit=produit, designation=produit.nom,
                quantite=Decimal(qte), prix_unitaire=Decimal('100'))
        self.chantier = Installation.objects.create(
            company=self.company, reference='CH-ACHT9', devis=self.devis,
            bom=[{'produit_id': self.panneau.id, 'designation': 'Panneau',
                  'quantite': 10.0}])

    def _par_produit(self):
        return {b['produit_id']: b
                for b in compute_besoin_materiel(self.chantier)}

    def test_stock_servi_aux_reservations_par_anciennete(self):
        """AAPV15 — stock 10, A (réservée la première) puis B réservent 10 :
        A disponible 10 / manque 0, B disponible 0 / manque 10 ; stock 0 :
        jamais un disponible négatif."""
        from apps.installations.models import StockReservation
        Produit.objects.filter(pk=self.panneau.pk).update(quantite_stock=10)
        b = Installation.objects.create(
            company=self.company, reference='CH-ACHT9-B',
            bom=[{'produit_id': self.panneau.id, 'designation': 'Panneau', 'quantite': 10.0}])
        for inst in (self.chantier, b):
            StockReservation.objects.update_or_create(
                installation=inst, produit=self.panneau,
                defaults={'company': self.company, 'quantite': 10, 'active': True})

        def ligne(inst):
            return {x['produit_id']: x for x in compute_besoin_materiel(inst)}[self.panneau.id]
        self.assertEqual((ligne(self.chantier)['disponible'], ligne(self.chantier)['manque_brut']), (10, 0))
        self.assertEqual((ligne(b)['disponible'], ligne(b)['manque_brut']), (0, 10))
        Produit.objects.filter(pk=self.panneau.pk).update(quantite_stock=0)
        self.assertEqual((ligne(b)['disponible'], ligne(b)['manque_brut']), (0, 10))

    def test_option_non_retenue_ignoree(self):
        besoins = self._par_produit()
        self.assertIn(self.panneau.id, besoins)
        self.assertNotIn(self.batterie.id, besoins)
        self.assertEqual(besoins[self.panneau.id]['requis'], 10)

    def test_prestation_jamais_dans_le_besoin_ni_la_commande(self):
        """ROUGE sans la correction : trois prestations à stock nul (rôle
        déclaré dans une catégorie matérielle, nom seul, nature gelée) étaient
        dans le besoin, « en manque », et partaient dans le bon de commande."""
        from apps.stock.models import Categorie
        accessoires = Categorie.objects.create(
            company=self.company, nom='Accessoires', type_equipement='accessoire')
        lignes = list(self.chantier.bom)
        for i, (nom, nature, champs) in enumerate((
                ('Forfait A', None, {'categorie': accessoires, 'role_devis': 'installation'}),
                ('Transport', None, {}), ('Forfait C', 'service', {}))):
            produit = Produit.objects.create(
                company=self.company, nom=nom, sku=f'PRS-ACHT9-{i}',
                prix_vente=Decimal('500'), quantite_stock=0,
                fournisseur=self.fournisseur, **champs)
            lignes.append({'produit_id': produit.id, 'designation': nom,
                           'quantite': 1.0, 'nature': nature})
        self.chantier.bom = lignes
        self.chantier.save(update_fields=['bom'])
        self.assertEqual(list(self._par_produit()), [self.panneau.id])
        bon, nb = draft_bcf_for_shortfall(
            self.chantier, self.fournisseur, self.user, self.company)
        self.assertEqual(nb, 1)
        self.assertEqual([li.produit_id for li in bon.lignes.all()], [self.panneau.id])

    def test_installation_rangee_en_accessoires_hors_du_besoin(self):
        """La composition du jeu de démonstration (``seed_demo``) :
        « Installation » et « Transport » rangés dans « Accessoires », sans rôle
        déclaré. ROUGE sans la correction : la catégorie répondait
        « accessoires » avant que le nom soit lu, et les deux étaient dans le
        besoin. Le kit de fixation de la même catégorie, le câble dont le nom
        dit « installation » et l'article au rôle matériel DÉCLARÉ (même gelé
        « service ») restent du matériel."""
        from apps.stock.models import Categorie
        accessoires, cables = (Categorie.objects.create(
            company=self.company, nom=nom, type_equipement=famille)
            for nom, famille in (('Accessoires', 'accessoire'), ('Câbles', 'cable')))
        lignes, ids = list(self.chantier.bom), {}
        for i, (nom, nature, champs) in enumerate((
                ('Installation', 'materiel', {'categorie': accessoires}),
                ('Transport', 'materiel', {'categorie': accessoires}),
                ('Kit fixation toiture', 'materiel', {'categorie': accessoires}),
                ('Fil d’installation 6 mm²', 'materiel', {'categorie': cables}),
                ('Coffret d’installation', 'service',
                 {'categorie': accessoires, 'role_devis': 'accessoires'}))):
            ids[nom] = Produit.objects.create(
                company=self.company, nom=nom, sku=f'DEMO-ACHT9-{i}',
                prix_vente=Decimal('500'), quantite_stock=0, **champs).id
            lignes.append({'produit_id': ids[nom], 'designation': nom,
                           'quantite': 1.0, 'nature': nature})
        self.chantier.bom = lignes
        self.chantier.save(update_fields=['bom'])
        self.assertEqual(set(self._par_produit()), {
            self.panneau.id, ids['Kit fixation toiture'],
            ids['Fil d’installation 6 mm²'], ids['Coffret d’installation']})

    def test_multivilla_x3(self):
        # Nomenclature gelée d'un devis ×3 villas : quantités déjà × 3.
        Installation.objects.filter(pk=self.chantier.pk).update(
            bom=[{'produit_id': self.panneau.id, 'designation': 'Panneau',
                  'quantite': 30.0}])
        self.chantier.refresh_from_db()
        self.assertEqual(self._par_produit()[self.panneau.id]['requis'], 30)

    def test_double_commande_refusee(self):
        bon, nb = draft_bcf_for_shortfall(
            self.chantier, self.fournisseur, self.user, self.company)
        self.assertEqual(nb, 1)
        self.assertEqual(bon.chantier_origine_id, self.chantier.id)
        with self.assertRaises(ValueError) as ctx:
            draft_bcf_for_shortfall(
                self.chantier, self.fournisseur, self.user, self.company)
        self.assertIn('Un BCF ouvert couvre déjà ces manques', str(ctx.exception))
        self.assertIn(bon.reference, str(ctx.exception))
        self.assertEqual(BonCommandeFournisseur.objects.filter(
            company=self.company, chantier_origine=self.chantier).count(), 1)

    def test_bcf_envoye_retranche(self):
        bon, _nb = draft_bcf_for_shortfall(
            self.chantier, self.fournisseur, self.user, self.company)
        bon.statut = BonCommandeFournisseur.Statut.ENVOYE
        bon.save(update_fields=['statut'])
        besoin = self._par_produit()[self.panneau.id]
        self.assertEqual(besoin['manque_brut'], 10)
        self.assertEqual(besoin['en_commande'], 10)
        self.assertEqual(besoin['manque'], 0)
