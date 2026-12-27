"""PV47 — le bordereau électrique reporté en LIGNES de devis, sur clic.

Trois garanties :

* les lignes n'apparaissent QUE sur l'appel explicite (jamais un effet de bord
  d'un recalcul d'étude — sinon le prix du devis bougerait tout seul) ;
* aucun prix n'est inventé : un produit catalogue sans prix part à 0 avec
  « à chiffrer » dans son intitulé, et une ligne sans produit correspondant
  devient une NOTE (sans prix) + une entrée dans ``manques`` ;
* garde de statut PV15 : brouillon/envoyé seulement, 409 au-delà, et le statut
  n'est jamais ÉCRIT (règle #4).

Run :
    DB_NAME=erp_ventes python manage.py test \
        apps.ventes.tests.test_pv47_boq_lignes -v 2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.stock.models import Categorie, FicheTechnique, Produit
from apps.ventes.domain import bordereau as domaine_bordereau
from apps.ventes.domain.bordereau import ajouter_lignes_boq_electrique
from apps.ventes.domain.lignes import creer_ligne
from apps.ventes.models import Devis, LigneDevis
from authentication.models import Company

User = get_user_model()

#: Bordereau tel que ``core.electrique`` le rend (désignations RÉELLES).
BOM = [
    {'designation': 'Câble solaire H1Z2Z2-K 1000 V DC (2 conducteurs par '
                    'chaîne, + et −) 6,0 mm²',
     'quantite': 80.0, 'spec': 'chute de tension 0,62 %'},
    {'designation': 'Câble AC U-1000 R2V cuivre (P + N + T, monophasé) '
                    '10,0 mm²',
     'quantite': 45.0, 'spec': 'chute de tension 0,41 %'},
    {'designation': 'PDC1 — Parafoudre DC Type 2 (coffret de chaînes)',
     'quantite': 1, 'spec': 'In 20 kA ; UTE C 15-712-1 §7'},
    {'designation': 'QAC1 — Disjoncteur AC bipolaire courbe C',
     'quantite': 1, 'spec': '32 A / 230 V ; NF C 15-100 §433.1'},
    {'designation': 'Rail de fixation aluminium', 'quantite': 40, 'spec': ''},
    {'designation': 'Pince de fixation (milieu + extrémité)', 'quantite': 44,
     'spec': ''},
]


class AppariementPurTest(SimpleTestCase):
    """L'appariement est du calcul pur — testable sans base."""

    class _P:
        def __init__(self, nom, pk=1, prix=0):
            self.nom = nom
            self.pk = pk
            self.prix_vente = Decimal(str(prix))

    CATALOGUE = [
        _P('Câble solaire H1Z2Z2-K 4 mm² (au mètre)', 1),
        _P('Câble solaire H1Z2Z2-K 6 mm² (au mètre)', 2),
        _P('Câble solaire H1Z2Z2-K 10 mm² (au mètre)', 3),
        _P('Parafoudre DC type 2 1000 V', 4),
        _P('Parafoudre AC type 2', 5),
        _P('Disjoncteur AC courbe C 32 A monophasé', 6),
        _P('Disjoncteur AC courbe C 32 A tétrapolaire', 7),
        _P('Fusible gPV 1000 VDC 15 A', 8),
    ]

    def _apparier(self, designation, spec=''):
        return domaine_bordereau._boq_apparier(designation, spec, self.CATALOGUE)

    def test_cable_apparie_par_section(self):
        produit = self._apparier(BOM[0]['designation'], BOM[0]['spec'])
        self.assertIsNotNone(produit)
        self.assertEqual(produit.pk, 2)          # 6 mm², pas 4 ni 10

    def test_cable_ac_sans_equivalent_catalogue(self):
        # Le catalogue PVG3 ne référence que du câble SOLAIRE : pas d'apparie-
        # ment forcé sur une section identique d'une autre famille de câble.
        self.assertIsNone(
            self._apparier(BOM[1]['designation'], BOM[1]['spec']))

    def test_parafoudre_dc_ne_devient_jamais_ac(self):
        produit = self._apparier(BOM[2]['designation'], BOM[2]['spec'])
        self.assertEqual(produit.pk, 4)

    def test_disjoncteur_apparie_calibre_et_polarite(self):
        produit = self._apparier(BOM[3]['designation'], BOM[3]['spec'])
        self.assertEqual(produit.pk, 6)          # 32 A monophasé

    def test_calibre_absent_du_catalogue_nest_pas_approxime(self):
        # 16 A calculé, catalogue 32 A seulement → AUCUN appariement (proposer
        # un autre calibre serait une erreur d'étude déguisée en commodité).
        self.assertIsNone(self._apparier(
            'QAC1 — Disjoncteur AC bipolaire courbe C',
            '16 A / 230 V ; NF C 15-100 §433.1'))

    def test_ligne_non_electrique_ignoree(self):
        for designation in ('Rail de fixation aluminium',
                            'Pince de fixation (milieu + extrémité)',
                            'Crochet / patte de fixation toiture'):
            self.assertIsNone(domaine_bordereau._boq_famille(designation), designation)

    def test_porte_fusible_nest_pas_un_fusible(self):
        self.assertEqual(domaine_bordereau._boq_famille('Porte-fusible 1000 VDC'),
                         'porte_fusible')
        self.assertEqual(domaine_bordereau._boq_famille('Fusible gPV 1000 VDC 15 A'),
                         'fusible')


class AjouterBoqEndpointTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom="Acme", slug="pv47-acme")
        self.user = User.objects.create_user(
            username="pv47_resp", password="x",
            role_legacy="responsable", company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.crm_client = Client.objects.create(
            company=self.company, nom="Client PV47", email="pv47@example.com")
        self.cat_cables = Categorie.objects.create(
            company=self.company, nom='Câbles')
        self.cat_prot = Categorie.objects.create(
            company=self.company, nom='Protection & accessoires')
        # SKU PVG3 : référencés, PRIX VIDES tant que le fondateur ne les a pas
        # renseignés.
        self.cable6 = Produit.objects.create(
            company=self.company, categorie=self.cat_cables,
            nom='Câble solaire H1Z2Z2-K 6 mm² (au mètre)',
            sku='CAB-H1Z2Z2-6-M', prix_vente=Decimal('0'),
            prix_achat=Decimal('0'), quantite_stock=5000)
        self.parafoudre_dc = Produit.objects.create(
            company=self.company, categorie=self.cat_prot,
            nom='Parafoudre DC type 2 1000 V', sku='PARA-DC-T2-1000',
            prix_vente=Decimal('0'), prix_achat=Decimal('0'),
            quantite_stock=100)
        self.disjoncteur = Produit.objects.create(
            company=self.company, categorie=self.cat_prot,
            nom='Disjoncteur AC courbe C 32 A monophasé',
            sku='DISJ-AC-C-32-1P', prix_vente=Decimal('450'),
            prix_achat=Decimal('300'), quantite_stock=100)

    def _make_devis(self, statut=Devis.Statut.BROUILLON, bom=None):
        devis = Devis.objects.create(
            company=self.company, reference="DV-PV47-%s" % statut,
            client=self.crm_client, statut=statut,
            electrical_design={'bom': BOM if bom is None else bom})
        panneau = Produit.objects.create(
            company=self.company, nom='Panneau PV 550W mono',
            sku='PV47-PAN-%s' % statut, prix_vente=Decimal('1000'),
            prix_achat=Decimal('600'), quantite_stock=100)
        LigneDevis.objects.create(
            devis=devis, produit=panneau, designation='Panneau PV 550W mono',
            quantite=20, prix_unitaire=Decimal('1000'))
        return devis

    def _url(self, devis):
        return ("/api/django/ventes/devis/%s/ajouter-boq-electrique/"
                % devis.id)

    def test_lignes_creees_seulement_sur_le_clic(self):
        devis = self._make_devis()
        self.assertEqual(devis.lignes.count(), 1)      # rien d'automatique
        resp = self.api.post(self._url(devis), {}, format="json")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['creees'], 4)       # 2 câbles + 2 organes
        self.assertEqual(devis.lignes.count(), 5)

    def test_produit_sans_prix_part_a_zero_et_le_dit(self):
        devis = self._make_devis()
        self.api.post(self._url(devis), {}, format="json")
        ligne = devis.lignes.get(produit=self.cable6)
        self.assertEqual(ligne.prix_unitaire, Decimal('0'))
        self.assertIn('à chiffrer', ligne.designation)
        self.assertEqual(ligne.type_ligne, LigneDevis.TypeLigne.PRODUIT)

    def test_produit_avec_prix_garde_son_prix_sans_mention(self):
        devis = self._make_devis()
        self.api.post(self._url(devis), {}, format="json")
        ligne = devis.lignes.get(produit=self.disjoncteur)
        self.assertEqual(ligne.prix_unitaire, Decimal('450'))
        self.assertNotIn('à chiffrer', ligne.designation)

    def test_sans_correspondance_une_note_et_un_manque(self):
        devis = self._make_devis()
        resp = self.api.post(self._url(devis), {}, format="json")
        manques = [m['designation'] for m in resp.data['manques']]
        self.assertTrue(any('Câble AC' in m for m in manques))
        note = devis.lignes.get(type_ligne=LigneDevis.TypeLigne.NOTE)
        self.assertIsNone(note.produit)
        self.assertIsNone(note.prix_unitaire)
        self.assertIn('à chiffrer', note.designation)

    def test_lignes_non_electriques_ignorees(self):
        devis = self._make_devis()
        self.api.post(self._url(devis), {}, format="json")
        designations = list(
            devis.lignes.values_list('designation', flat=True))
        self.assertFalse(any('Rail' in d for d in designations))
        self.assertFalse(any('Pince' in d for d in designations))

    def test_second_clic_ne_duplique_pas(self):
        devis = self._make_devis()
        self.api.post(self._url(devis), {}, format="json")
        avant = devis.lignes.count()
        resp = self.api.post(self._url(devis), {}, format="json")
        self.assertEqual(resp.data['creees'], 0)
        self.assertTrue(resp.data['deja_presentes'])
        self.assertEqual(devis.lignes.count(), avant)

    def test_garde_de_statut_409(self):
        for statut in (Devis.Statut.ACCEPTE, Devis.Statut.REFUSE,
                       Devis.Statut.EXPIRE):
            with self.subTest(statut=statut):
                devis = self._make_devis(statut=statut)
                resp = self.api.post(self._url(devis), {}, format="json")
                self.assertEqual(resp.status_code, 409)
                self.assertEqual(devis.lignes.count(), 1)
                devis.refresh_from_db()
                self.assertEqual(devis.statut, statut)  # jamais ÉCRIT

    def test_envoye_reste_modifiable(self):
        devis = self._make_devis(statut=Devis.Statut.ENVOYE)
        resp = self.api.post(self._url(devis), {}, format="json")
        self.assertEqual(resp.status_code, 200)
        self.assertGreater(resp.data['creees'], 0)

    def test_sans_conception_electrique_400(self):
        devis = Devis.objects.create(
            company=self.company, reference="DV-PV47-VIDE",
            client=self.crm_client)
        resp = self.api.post(self._url(devis), {}, format="json")
        # CI #997 fuzz (d9f9ee2bf) : l'appel est valide, c'est l'ÉTAT du devis
        # (pas de conception électrique) qui s'oppose — 409 publié.
        self.assertEqual(resp.status_code, 409)
        self.assertIn('conception électrique', resp.data['detail'])
        self.assertEqual(devis.lignes.count(), 0)

    def test_scope_societe_404(self):
        autre = Company.objects.create(nom="Autre", slug="pv47-autre")
        devis = Devis.objects.create(
            company=autre, reference="DV-PV47-AUTRE",
            client=self.crm_client, electrical_design={'bom': BOM})
        resp = self.api.post(self._url(devis), {}, format="json")
        self.assertEqual(resp.status_code, 404)
        self.assertEqual(devis.lignes.count(), 0)

    def _devis_compose(self, statut=Devis.Statut.BROUILLON, **main):
        """T4-X6-019 — un devis automatique résidentiel : câble DC et tableau de protection
        déjà au devis (rôles ``cable_dc`` / ``tableau`` figés à la création)."""
        bom = [BOM[0], {'designation': 'ARM1 — Coffret de protection AC/DC (tableau)',
                        'quantite': 1, 'spec': 'IP65'}]
        devis = self._make_devis(statut=statut, bom=bom)
        # Équivalents CHIFFRÉS : une ligne ne se remplace que par un prix au moins égal.
        Produit.objects.filter(pk=self.cable6.pk).update(prix_vente=Decimal('13'))
        Produit.objects.create(company=self.company, categorie=self.cat_prot,
                               nom='Coffret de protection AC/DC', sku='ARM1-COF',
                               prix_vente=Decimal('2500'), prix_achat=Decimal('1'))
        cable = LigneDevis.objects.create(
            devis=devis, designation='Câble solaire Nexans 6mm² (au mètre)', quantite=60,
            prix_unitaire=Decimal('13'), role_devis='cable_dc', ligne_composee=True)
        tableau = LigneDevis.objects.create(
            devis=devis, designation='Tableau De Protection AC/DC', quantite=1,
            prix_unitaire=Decimal('2500'), role_devis='tableau', ligne_composee=True, **main)
        return devis, cable, tableau

    def test_t4x6019_meme_role_remplace_jamais_compte_deux_fois(self):
        devis, cable, tableau = self._devis_compose()
        resp = self.api.post(self._url(devis), {}, format="json")
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(LigneDevis.objects.filter(pk__in=[cable.pk, tableau.pk]).exists())
        for role in ('cable_dc', 'tableau'):
            self.assertEqual(devis.lignes.filter(role_devis=role).count(), 1, role)
        self.assertEqual(sorted(r['ancienne'] for r in resp.data['remplacees']),
                         ['Câble solaire Nexans 6mm² (au mètre)', 'Tableau De Protection AC/DC'])
        self.assertEqual(resp.data['avertissements'], [])

    def test_t4x6019_ligne_tapee_a_la_main_gardee_et_dite(self):
        devis, cable, tableau = self._devis_compose(quantite_manuelle=True)
        resp = self.api.post(self._url(devis), {}, format="json")
        self.assertTrue(LigneDevis.objects.filter(pk=tableau.pk).exists())  # gardée
        self.assertFalse(LigneDevis.objects.filter(pk=cable.pk).exists())
        self.assertEqual(len(resp.data['avertissements']), 1)
        self.assertIn('déjà au devis : Tableau De Protection AC/DC', resp.data['avertissements'][0])
        self.assertIn('retirez l’ancienne ligne ou gardez-la', resp.data['avertissements'][0])

    def test_t4x6019_devis_envoye_aucune_ligne_retiree_doublon_dit(self):
        devis, cable, tableau = self._devis_compose(statut=Devis.Statut.ENVOYE)
        resp = self.api.post(self._url(devis), {}, format="json")
        self.assertEqual(resp.status_code, 200)  # comme aujourd'hui : l'ajout reste permis
        self.assertEqual(LigneDevis.objects.filter(pk__in=[cable.pk, tableau.pk]).count(), 2)
        self.assertEqual(resp.data['remplacees'], [])
        self.assertEqual(len(resp.data['avertissements']), 2)

    def _devis_ci_cable(self):
        """Les deux câbles d'un devis C&I de 200 kWc, au mètre et chiffrés ; le bordereau
        porte les deux siens (``BOM[:2]``)."""
        devis = self._make_devis(bom=BOM[:2])
        return devis, *(LigneDevis.objects.create(
            devis=devis, designation=nom, quantite=metres, prix_unitaire=Decimal(prix),
            ligne_composee=True) for nom, metres, prix in (
                ('Câble solaire 6 mm² (au mètre)', 960, '11'),
                ('Câble AC cuivre 5×16 mm² (au mètre)', 40, '180')))

    def _total(self, devis):
        return Devis.objects.get(pk=devis.pk).total_ht

    def test_cable_chiffre_jamais_remplace_par_une_ligne_sans_prix(self):
        """200 kWc : le bordereau retirait les deux câbles chiffrés contre une seule ligne
        « à chiffrer » (761 166,67 → 743 000 MAD). Ils restent, et c'est dit."""
        devis, dc, ac = self._devis_ci_cable()
        avant = self._total(devis)
        for clic in (1, 2):
            resp = self.api.post(self._url(devis), {}, format="json")
            self.assertEqual(resp.status_code, 200, clic)
            self.assertEqual(self._total(devis), avant)
            self.assertEqual(LigneDevis.objects.filter(pk__in=[dc.pk, ac.pk]).count(), 2)
            self.assertEqual(resp.data['remplacees'], [])
            self.assertFalse(devis.lignes.filter(designation__contains='à chiffrer').exists())
            dit_dc, dit_ac = resp.data['avertissements']
            self.assertIn('« Câble solaire 6 mm² (au mètre) » reste au devis', dit_dc)
            self.assertIn('« Câble AC cuivre 5×16 mm² (au mètre) » reste au devis', dit_ac)
            self.assertIn('n’a pas de prix au catalogue', dit_dc)
        # Le câble AC sans produit au catalogue reste dans la liste à référencer.
        self.assertTrue(any('Câble AC' in m['designation'] for m in resp.data['manques']))

    def test_cable_dc_chiffre_ne_retire_que_le_cable_dc_et_jamais_pour_moins_cher(self):
        for prix, remplace in (('200', True), ('13', False)):   # 80 m au bordereau, 10 560 en place
            with self.subTest(prix=prix):
                Produit.objects.filter(pk=self.cable6.pk).update(prix_vente=Decimal(prix))
                Devis.objects.filter(company=self.company).delete()
                Produit.objects.filter(sku__startswith='PV47-PAN-').delete()
                devis, dc, ac = self._devis_ci_cable()
                avant = self._total(devis)
                resp = self.api.post(self._url(devis), {}, format="json")
                self.assertGreaterEqual(self._total(devis), avant)
                self.assertTrue(LigneDevis.objects.filter(pk=ac.pk).exists())
                self.assertEqual(LigneDevis.objects.filter(pk=dc.pk).exists(), not remplace)
                self.assertEqual(devis.lignes.filter(produit=self.cable6).exists(), remplace)
                self.assertEqual(len(resp.data['remplacees']), int(remplace))
                if not remplace:
                    self.assertIn('moins chère', resp.data['avertissements'][0])

    # ── Le bordereau ne vend jamais deux fois un organe que le devis facture déjà ────────────
    def _organe(self, nom, prix, role_ci='', **fiche):
        produit = Produit.objects.create(
            company=self.company, categorie=self.cat_prot, nom=nom, prix_vente=Decimal(prix),
            prix_achat=Decimal('1'), role_ci=role_ci)
        if fiche:
            FicheTechnique.objects.create(
                company=self.company, produit=produit, type_fiche='protection', **fiche)
        return produit

    def _catalogue_ci(self):
        self.p = {
            'q80': self._organe('Disjoncteur AC 80 A tétrapolaire (C&I)', 678, 'protection_ac',
                                prot_type='disjoncteur', prot_cote='ac'),
            'q32': self._organe('Disjoncteur AC 32 A tétrapolaire (C&I)', 622, 'protection_ac',
                                prot_type='disjoncteur', prot_cote='ac'),
            'dc': self._organe('Protection DC C&I', 755, 'protection_dc', prot_cote='dc'),
            'paradc': self._organe('Parafoudre DC C&I', 734, 'protection_dc',
                                   prot_type='parafoudre', prot_cote='dc'),
            'paraac': self._organe('Parafoudre AC C&I', 727, 'protection_ac',
                                   prot_type='parafoudre', prot_cote='ac'),
            'cofac': self._organe('Coffret AC C&I', 524, 'coffret_ac'),
            'cofdc': self._organe('Coffret DC C&I', 531, 'coffret_dc'),
            'ddr': self._organe('Interrupteur différentiel type A 300 mA 80 A', 900)}

    def _bom_ci(self, n, n32=0):
        lignes = [('PDC1 — Parafoudre DC Type 2 (coffret de chaînes)', n + n32, '1000 V DC, In 20 kA'),
                  ("QDC1 — Interrupteur-sectionneur DC en amont de l'onduleur", n + n32, '1000 V DC, 90 A'),
                  ('F1 — Fusible gPV de chaîne, sur les deux pôles (+ et −)', 8 * (n + n32), '20 A / 1000 V DC'),
                  ('QAC1 — Disjoncteur AC tétrapolaire courbe C', n, '80 A / 400 V')]
        if n32:
            lignes.append(('QAC2 — Disjoncteur AC tétrapolaire courbe C', n32, '32 A / 400 V'))
        lignes += [('PAC1 — Parafoudre AC Type 2 triphasé', 1, 'In 20 kA, Up ≤ 1,5 kV'),
                   ('DDR1 — Interrupteur différentiel type A', n, '300 mA, 80 A'),
                   ('ARM1 — Coffret de protection AC/DC (tableau)', n + n32, 'IP65, 2 organe(s) DC'),
                   ('T2 — Liaison équipotentielle des masses (structure, cadres modules, coffrets)', 1,
                    '6 mm² Cu minimum'),
                   ('Coffret de protection AC', 1, 'IP65, 80 A')]
        return [{'designation': d, 'quantite': q, 'spec': s} for d, q, s in lignes]

    def _devis_ci(self, n, n32=0, sans=(), bom=None):
        """Un devis C&I : les organes que la composition facture, ``sans`` ceux qu'on retire."""
        devis = Devis.objects.create(
            company=self.company, reference='DV-ORG-%d-%d-%d' % (n, n32, Devis.objects.count()),
            client=self.crm_client, statut=Devis.Statut.BROUILLON,
            electrical_design={'bom': self._bom_ci(n, n32) if bom is None else bom})
        for cle, nom, quantite in (
                ('cofdc', 'Coffret DC', n + n32),
                ('q80', 'Disjoncteur AC 80 A 4P — sortie Onduleur réseau 50kW Triphasé', n),
                ('q32', 'Disjoncteur AC 32 A 4P — sortie Onduleur réseau 20kW Triphasé', n32),
                ('dc', 'Protection DC par chaîne', 4 * (n + n32)),
                ('paradc', 'Parafoudre DC par chaîne', 4 * (n + n32)),
                ('paraac', 'Parafoudre AC 4P', 1), ('cofac', 'Coffret AC', 1)):
            if quantite and cle not in sans:
                creer_ligne(devis, produit=self.p[cle], designation=nom, quantite=quantite,
                            prix_unitaire=self.p[cle].prix_vente, type_ligne='produit',
                            taux_tva=None, remise=Decimal('0'), ordre=0)
        return devis

    def _somme_ht(self, devis):
        """La somme des lignes, au centime : le total du devis, lui, est arrondi à la centaine TTC."""
        return sum((li.total_ht for li in devis.lignes.all()), Decimal('0'))

    def _vendus(self, devis, *cles):
        return sum(int(li.quantite) for li in devis.lignes.filter(
            produit__in=[self.p[c] for c in cles], type_ligne='produit'))

    def test_organe_deja_facture_jamais_ajoute_sur_trente_tailles(self):
        """12 × 25 kW : le bordereau revendait 12 disjoncteurs AC et 12 coffrets déjà facturés."""
        self._catalogue_ci()
        for rang in range(30):
            n, n32 = rang + 1, (0, 1, 2)[rang % 3]
            with self.subTest(n=n, n32=n32):
                devis = self._devis_ci(n, n32)
                avant = self._somme_ht(devis)
                for _clic in (1, 2):
                    resultat = ajouter_lignes_boq_electrique(devis)
                    self.assertEqual(self._vendus(devis, 'q80', 'q32'), n + n32)
                    self.assertEqual(self._vendus(devis, 'cofac'), 1)
                    self.assertEqual(self._vendus(devis, 'cofdc'), n + n32)
                    self.assertEqual(self._vendus(devis, 'dc', 'paradc'), 8 * (n + n32))
                    self.assertEqual(self._vendus(devis, 'paraac'), 1)
                    # Seul l'organe absent du devis, le différentiel, s'ajoute.
                    self.assertEqual(self._somme_ht(devis), avant + n * Decimal('900'))
                    self.assertTrue(any('déjà compris dans « Disjoncteur AC 80 A 4P' in phrase
                                        for phrase in resultat['avertissements']) or _clic == 2)

    def test_seule_la_quantite_absente_est_ajoutee(self):
        self._catalogue_ci()
        devis = self._devis_ci(5, 1, sans=('q32', 'cofac', 'cofdc'))
        avant = self._somme_ht(devis)
        ajouter_lignes_boq_electrique(devis)
        self.assertEqual(self._vendus(devis, 'q80'), 5)
        self.assertEqual(self._vendus(devis, 'q32'), 1)
        # Aucun coffret au devis : l'enveloppe commune du schéma, une seule fois.
        coffrets = self._vendus(devis, 'cofac', 'cofdc')
        self.assertEqual(coffrets, 6)
        ajoutes = sum((li.total_ht for li in devis.lignes.filter(ordre__gt=0)), Decimal('0'))
        self.assertEqual(self._somme_ht(devis), avant + ajoutes)

    def test_etude_rangee_avec_un_seul_disjoncteur_de_tete(self):
        """L'étude d'avant les départs par onduleur : un disjoncteur 400 A, déjà en double."""
        self._catalogue_ci()
        self.p['q400'] = self._organe('Disjoncteur AC 400 A tétrapolaire', 4000)
        devis = self._devis_ci(5, bom=[{'designation': 'QAC1 — Disjoncteur AC tétrapolaire courbe C',
                                        'quantite': 1, 'spec': '400 A / 400 V'}])
        avant = self._somme_ht(devis)
        ajouter_lignes_boq_electrique(devis)
        self.assertEqual(self._somme_ht(devis), avant)

    def test_quantite_nulle_ou_inconnue_ligne_omise_et_champ_nomme(self):
        """Ni ligne à 0 m, ni « 1 » fabriqué : la ligne est omise, le champ à remplir est nommé,
        et la ligne de même rôle déjà au devis N'EST PAS retirée."""
        devis = self._make_devis()
        for brut in (0, 0.0, None, '', 'abc', -4, 'NaN', 'Infinity'):
            with self.subTest(brut=brut):
                LigneDevis.objects.filter(devis=devis).delete()
                Devis.objects.filter(pk=devis.pk).update(electrical_design={'bom': [
                    *({**item, 'quantite': brut} for item in BOM[:3]), BOM[3]]})
                cable = LigneDevis.objects.create(
                    devis=devis, designation='Câble solaire Nexans 6mm² (au mètre)', quantite=60,
                    prix_unitaire=Decimal('13'), role_devis='cable_dc', ligne_composee=True)
                resp = self.api.post(self._url(devis), {}, format="json")
                self.assertEqual(resp.status_code, 200)
                self.assertEqual([li['produit'] for li in resp.data['lignes']],
                                 [self.disjoncteur.pk])
                self.assertEqual(resp.data['manques'], [])
                self.assertEqual(resp.data['remplacees'], [])
                self.assertTrue(LigneDevis.objects.filter(pk=cable.pk).exists())
                dc, ac, organe = resp.data['avertissements']
                self.assertIn('Liaison DC (m)', dc)
                self.assertIn('Liaison AC (m)', ac)
                self.assertIn('Parafoudre DC', organe)
                self.assertNotIn('Liaison', organe)

    def test_bordereau_deja_reporte_aucune_trace_de_passe_outre(self):
        """C-APOD-008 — sur un accepté, le premier clic du Directeur ajoute les
        lignes (une trace) ; le second n'ajoute rien, donc ne trace rien."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, make_directeur, traces_passe_outre)
        devis = self._make_devis(statut=Devis.Statut.ACCEPTE)
        r = self.api.post(self._url(devis), {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        api = APIClient()
        api.force_authenticate(make_directeur(self.company, 'pv47_dir'))
        for creees in (4, 0):
            r = api.post(self._url(devis), {}, format='json',
                         **ENTETE_PASSE_OUTRE)
            self.assertEqual(r.status_code, 200, r.data)
            self.assertEqual(r.data['creees'], creees)
            self.assertEqual(traces_passe_outre(devis.pk), (1, 1))

    def test_aucun_prix_achat_dans_la_reponse(self):
        devis = self._make_devis()
        resp = self.api.post(self._url(devis), {}, format="json")
        blob = repr(resp.data).lower()
        self.assertNotIn('prix_achat', blob)
        self.assertNotIn('marge', blob)
