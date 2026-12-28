"""
Tests for QJ15 — Quote variants / multi-option comparison.

Covers:
  - POST /ventes/devis/{id}/dupliquer-variante/ creates 3 brouillon sibling
    devis with scaled line quantities (default scales: 0.8 / 1.0 / 1.25).
  - Custom scales body param creates the requested number of variants (≤ 3).
  - All variants share version_parent = source (or source's root), is_active=True.
  - RULE #4: dupliquer_variante never changes Devis.statut.
  - Company scoping: another company's devis → 404.
  - GET /ventes/devis/{id}/variantes/ lists siblings with the same version_parent.
  - proposal_data (public endpoint) includes a 'variants' key.
  - _variant_summaries returns [] when the devis is isolated (no siblings).

Run:
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_qj15_variants -v 2
"""
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.public.payload_variantes import _variant_summaries

User = get_user_model()


# ─── Helpers ───────────────────────────────────────────────────────────────────

def make_company(slug='qj15-co'):
    from authentication.models import Company
    return Company.objects.get_or_create(slug=slug, defaults={'nom': 'QJ15 Co'})[0]


def make_user(company, username=None):
    uname = username or f'u_{company.slug}'
    try:
        return User.objects.get(username=uname)
    except User.DoesNotExist:
        return User.objects.create_user(
            username=uname, password='x',
            role_legacy='responsable', company=company)


def make_client(company):
    return Client.objects.create(
        company=company, nom='Benali', prenom='Tariq',
        email='tariq@qj15.ma', telephone='+212611000010')


def make_produit(company, nom, sku, prix_vente):
    return Produit.objects.create(
        company=company, nom=nom, sku=sku,
        prix_vente=Decimal(str(prix_vente)),
        prix_achat=Decimal('1'),
        quantite_stock=50)


def make_devis(company, user, client, ref='DEV-QJ15-001', statut='brouillon'):
    return Devis.objects.create(
        company=company, reference=ref, client=client,
        statut=statut, created_by=user)


def add_ligne(devis, produit, qty='6', pu='2000'):
    return LigneDevis.objects.create(
        devis=devis, produit=produit, designation=produit.nom,
        quantite=Decimal(str(qty)), prix_unitaire=Decimal(str(pu)),
        remise=Decimal('0'))


def make_api(user):
    cli = APIClient()
    cli.force_authenticate(user=user)
    return cli


def url_variante(devis_id):
    return f'/api/django/ventes/devis/{devis_id}/dupliquer-variante/'


def url_variantes(devis_id):
    return f'/api/django/ventes/devis/{devis_id}/variantes/'


# ─── Tests ─────────────────────────────────────────────────────────────────────

class TestDupliquerVariante(TestCase):
    """POST dupliquer-variante/ — creates size variants."""

    def setUp(self):
        self.company = make_company('qj15-main')
        self.user = make_user(self.company)
        self.api = make_api(self.user)
        self.client_obj = make_client(self.company)
        self.produit = make_produit(self.company, 'Panneau 550W', 'P550-QJ15', '2000')

    def test_creates_three_variants_by_default(self):
        """Default call creates 3 brouillon variants (scales 0.8/1.0/1.25)."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V1')
        add_ligne(d, self.produit, qty='10')

        resp = self.api.post(url_variante(d.id), {}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(len(resp.data), 3)

    def test_corps_hors_schema_refuse_400(self):
        """CI M1 tour 3 (api-fuzz) — ``variante_pct: {}`` était lu comme
        « pas d'override » et créait 3 variantes (201) : corps hors schéma
        accepté. Désormais 400, aucun devis créé."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-FZ')
        add_ligne(d, self.produit, qty='10')
        avant = Devis.objects.count()
        for corps in ({'scales': [], 'variante_pct': {}},
                      {'variante_pct': '10'}, {'variante_pct': True},
                      {'scales': ['0.8']}, {'scales': [1e308]}):
            with self.subTest(corps=corps):
                resp = self.api.post(url_variante(d.id), corps, format='json')
                self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(Devis.objects.count(), avant)

    def test_lot90_une_ligne_sans_quantite_se_recopie_telle_quelle(self):
        """Lot 90 (api-fuzz, 500 déjà sur main) — un titre, une note ou une quantité vide ne se mettent pas à
        l'échelle : la duplication tombait en erreur serveur. Corps du fuzz ; les autres lignes suivent la taille."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-SQ')
        Devis.objects.filter(pk=d.pk).update(mode_installation='commercial')  # ajusté ligne par ligne
        add_ligne(d, self.produit, qty='10')
        for type_ligne, designation in (
                ('section', 'Toiture'), ('note', 'Accès par la cour'), ('produit', 'À compter')):
            LigneDevis.objects.create(
                devis=d, designation=designation, type_ligne=type_ligne, quantite=None, prix_unitaire=None)
        resp = self.api.post(url_variante(d.id) + '?search=', {'scales': [], 'variante_pct': 0}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(
            [{ligne['designation']: ligne['quantite'] for ligne in v['lignes']} for v in resp.data],
            [{'Panneau 550W': panneaux, 'Toiture': None, 'Accès par la cour': None, 'À compter': None}
             for panneaux in ('8.00', '10.00', '13.00')])

    def test_all_variants_are_brouillon(self):
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V2')
        add_ligne(d, self.produit, qty='8')

        resp = self.api.post(url_variante(d.id), {}, format='json')
        self.assertEqual(resp.status_code, 201)
        for v in resp.data:
            self.assertEqual(v['statut'], 'brouillon')

    def test_quantities_are_scaled(self):
        """Variant with scale 0.8 has qty = original × 0.8 (rounded)."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V3')
        add_ligne(d, self.produit, qty='10')

        resp = self.api.post(url_variante(d.id), {'scales': [0.8]}, format='json')
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(len(resp.data), 1)

        variant_id = resp.data[0]['id']
        ligne = LigneDevis.objects.filter(devis_id=variant_id).first()
        self.assertIsNotNone(ligne)
        # 10 × 0.8 = 8.00
        self.assertEqual(ligne.quantite, Decimal('8.00'))

    def test_variants_share_version_parent_with_source(self):
        """All variants have version_parent pointing to the source devis."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V4')
        add_ligne(d, self.produit, qty='6')

        resp = self.api.post(url_variante(d.id), {}, format='json')
        self.assertEqual(resp.status_code, 201)

        for v_data in resp.data:
            variant = Devis.objects.get(pk=v_data['id'])
            self.assertIsNotNone(variant.version_parent,
                                 'variant must have version_parent set')
            # Root is either source itself or source.version_parent.
            root = d.version_parent or d
            self.assertEqual(variant.version_parent_id, root.pk)

    def test_variants_are_all_active(self):
        """is_active=True on all variants (they're alternatives, not replacements)."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V5')
        add_ligne(d, self.produit, qty='8')

        resp = self.api.post(url_variante(d.id), {}, format='json')
        self.assertEqual(resp.status_code, 201)
        for v_data in resp.data:
            v = Devis.objects.get(pk=v_data['id'])
            self.assertTrue(v.is_active)

    def test_rule4_source_statut_unchanged(self):
        """RULE #4: dupliquer_variante never changes the source Devis.statut."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V6')
        add_ligne(d, self.produit, qty='6')
        original_statut = d.statut

        self.api.post(url_variante(d.id), {}, format='json')

        d.refresh_from_db()
        self.assertEqual(d.statut, original_statut)

    def test_custom_scales_respected(self):
        """Passing custom scales=[0.5, 2.0] creates 2 variants only."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V7')
        add_ligne(d, self.produit, qty='4')

        resp = self.api.post(url_variante(d.id), {'scales': [0.5, 2.0]}, format='json')
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(len(resp.data), 2)

    def test_scales_capped_at_three(self):
        """More than 3 scales are silently truncated to the first 3."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V8')
        add_ligne(d, self.produit, qty='4')

        resp = self.api.post(url_variante(d.id),
                             {'scales': [0.5, 1.0, 1.5, 2.0, 3.0]}, format='json')
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(len(resp.data), 3)

    def test_variants_scoped_to_company(self):
        """All created variants belong to the source devis's company."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-V9')
        add_ligne(d, self.produit, qty='6')

        resp = self.api.post(url_variante(d.id), {}, format='json')
        self.assertEqual(resp.status_code, 201)
        for v_data in resp.data:
            v = Devis.objects.get(pk=v_data['id'])
            self.assertEqual(v.company, self.company)


class TestGetVariantes(TestCase):
    """GET variantes/ — lists siblings with the same version_parent."""

    def setUp(self):
        self.company = make_company('qj15-get')
        self.user = make_user(self.company)
        self.api = make_api(self.user)
        self.client_obj = make_client(self.company)
        self.produit = make_produit(self.company, 'Panneau 400W', 'P400-QJ15', '1800')

    def test_variantes_returns_siblings(self):
        """GET /variantes/ on a variant returns all active siblings."""
        source = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-G1')
        add_ligne(source, self.produit, qty='6')

        # Create variants
        resp = self.api.post(url_variante(source.id), {}, format='json')
        self.assertEqual(resp.status_code, 201)
        first_variant_id = resp.data[0]['id']

        # GET variantes/ on one of the variants
        resp2 = self.api.get(url_variantes(first_variant_id))
        self.assertEqual(resp2.status_code, 200, resp2.data)
        ids = [v['id'] for v in resp2.data]
        # Should include the source devis and the other 2 variants
        self.assertIn(source.id, ids)

    def test_isolated_devis_returns_empty(self):
        """A devis with no siblings returns [] from the variantes endpoint."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-G2')
        resp = self.api.get(url_variantes(d.id))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data, [])

    def test_cross_company_variantes_404(self):
        """User from company A cannot list variantes of a devis from company B."""
        company_b = make_company('qj15-b')
        user_b = make_user(company_b, 'u_qj15b')
        client_b = make_client(company_b)
        devis_b = make_devis(company_b, user_b, client_b, 'DEV-QJ15-B1')

        resp = self.api.get(url_variantes(devis_b.id))
        self.assertEqual(resp.status_code, 404)


class TestGroupeDeProposition(TestCase):
    """VNT104 — ``racine_groupe`` (objet) et ``groupe_proposition``
    (queryset) : LE calcul de la racine du groupe ``version_parent``."""

    def setUp(self):
        company = make_company('vnt104-co')
        user = make_user(company)
        client = make_client(company)
        self.racine = make_devis(company, user, client, 'DEV-VNT104-10')
        self.soeur = Devis.objects.create(
            company=company, reference='DEV-VNT104-20', client=client,
            created_by=user, version_parent=self.racine)
        self.isole = make_devis(company, user, client, 'DEV-VNT104-30')

    def test_racine_et_groupe_depuis_la_racine_et_la_soeur(self):
        from apps.ventes.selectors import groupe_proposition, racine_groupe
        attendu = {self.racine.pk, self.soeur.pk}
        for devis in (self.racine, self.soeur):
            with self.subTest(devis=devis.reference):
                self.assertEqual(racine_groupe(devis), self.racine)
                self.assertEqual(
                    set(groupe_proposition(devis).values_list('pk', flat=True)),
                    attendu)

    def test_devis_isole_est_sa_propre_racine(self):
        from apps.ventes.selectors import groupe_proposition, racine_groupe
        self.assertEqual(racine_groupe(self.isole), self.isole)
        self.assertEqual(
            list(groupe_proposition(self.isole).values_list('pk', flat=True)),
            [self.isole.pk])


class TestVariantSummaries(TestCase):
    """_variant_summaries helper — used by proposal_data for QJ15 side-by-side."""

    def setUp(self):
        self.company = make_company('qj15-vs')
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.produit = make_produit(self.company, 'Panneau 600W', 'P600-QJ15', '2200')

    def test_isolated_devis_returns_empty(self):
        """An isolated devis (no version_parent, no siblings) → []."""
        d = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-S1')
        self.assertEqual(_variant_summaries(d), [])

    def test_returns_summaries_for_siblings(self):
        """Returns non-empty list when active siblings share version_parent."""
        source = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-S2')
        add_ligne(source, self.produit, qty='8')

        # Create a sibling manually
        sibling = Devis.objects.create(
            company=self.company, reference='DEV-QJ15-S2b',
            client=self.client_obj, statut='envoye',  # QJR537 : jamais un brouillon
            version_parent=source, version=2, is_active=True,
            created_by=self.user)
        add_ligne(sibling, self.produit, qty='10')

        # source should see sibling in summaries
        summaries = _variant_summaries(source)
        self.assertEqual(len(summaries), 1)
        self.assertEqual(summaries[0]['id'], sibling.id)

    def test_summary_contains_expected_fields(self):
        """Each summary has id, reference, version, note, total_ttc."""
        source = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-S3')
        add_ligne(source, self.produit, qty='6')

        sibling = Devis.objects.create(
            company=self.company, reference='DEV-QJ15-S3b',
            client=self.client_obj, statut='envoye',  # QJR537 : jamais un brouillon
            version_parent=source, version=2, is_active=True,
            created_by=self.user)
        add_ligne(sibling, self.produit, qty='8')

        summaries = _variant_summaries(source)
        s = summaries[0]
        for key in ('id', 'reference', 'version', 'note', 'total_ttc'):
            self.assertIn(key, s, f"Missing key: {key}")

    def test_no_buy_price_in_summary(self):
        """total_ttc must be > 0 and never expose prix_achat."""
        source = make_devis(self.company, self.user, self.client_obj, 'DEV-QJ15-S4')
        add_ligne(source, self.produit, qty='6', pu='2200')
        sibling = Devis.objects.create(
            company=self.company, reference='DEV-QJ15-S4b',
            client=self.client_obj, statut='envoye',  # QJR537 : jamais un brouillon
            version_parent=source, version=2, is_active=True,
            created_by=self.user)
        add_ligne(sibling, self.produit, qty='8', pu='2200')

        summaries = _variant_summaries(source)
        self.assertEqual(len(summaries), 1)
        # total_ttc = 8 × 2200 × 1.20 = 21120.0 → ARRONDI-100 : palier de
        # 100 MAD inférieur, 21100.0.
        self.assertAlmostEqual(summaries[0]['total_ttc'], 21100.0, places=0)
        # prix_achat must not appear
        self.assertNotIn('prix_achat', summaries[0])


class VarianteEntiereTest(TestCase):
    """Une variante de taille se recompose : jamais « 9,6 panneaux » ni
    « 0,8 onduleur »."""

    def setUp(self):
        self.company = make_company('qj15-entier')
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.api = APIClient()
        self.api.force_authenticate(user=self.user)
        self.produits = {
            cle: make_produit(self.company, nom, f'QJ15E-{cle}', prix)
            for cle, nom, prix in (
                ('panneau', 'Panneau Jinko 550W Mono', '1100'),
                ('ond5', 'Onduleur réseau Huawei 5kW Monophasé', '9000'),
                ('ond6', 'Onduleur réseau Huawei 6kW Monophasé', '10000'),
                ('ond8', 'Onduleur réseau Huawei 8kW Monophasé', '12000'),
                ('struct', 'Structures acier galvanisé', '300'),
                ('socle', 'Socles béton', '50'))}

    def _devis(self, quantites, **champs):
        devis = make_devis(self.company, self.user, self.client_obj,
                           f'DEV-QJ15E-{Devis.objects.count()}')
        for champ, valeur in champs.items():
            setattr(devis, champ, valeur)
        devis.save()
        for ordre, (cle, quantite, variante) in enumerate(quantites):
            produit = self.produits[cle]
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom,
                quantite=Decimal(quantite), prix_unitaire=produit.prix_vente,
                remise=Decimal('0'), ordre=ordre, variante=variante)
        return devis

    def _variante(self, devis, echelle):
        reponse = self.api.post(
            f'/api/django/ventes/devis/{devis.id}/dupliquer-variante/',
            {'scales': [echelle]}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        copie = Devis.objects.get(pk=reponse.data[0]['id'])
        return copie, [(li.produit.nom, li.quantite, li.variante)
                       for li in copie.lignes.order_by('ordre', 'id')]

    KIT = [('panneau', '12', ''), ('ond6', '1', ''), ('struct', '12', ''),
           ('socle', '24', '')]

    def test_moins_vingt_pour_cent_de_douze_panneaux(self):
        source = self._devis(self.KIT, roof_layout={'result': {'panels': 12}})
        copie, lignes = self._variante(source, 0.8)
        # 12 × 0,8 = 9,6 → 10 panneaux (5,5 kWc) : l'onduleur du calcul est le
        # plus petit modèle d'au moins 80 % de la puissance (4,4 kW → 5 kW).
        self.assertEqual(lignes, [
            ('Panneau Jinko 550W Mono', Decimal('10'), ''),
            ('Onduleur réseau Huawei 5kW Monophasé', Decimal('1'), ''),
            ('Structures acier galvanisé', Decimal('10'), ''),
            ('Socles béton', Decimal('20'), '')])
        self.assertIsNone(copie.roof_layout)
        self.assertIsNone(copie.layout_hash)
        notes = ' '.join(copie.activites.values_list('body', flat=True))
        self.assertIn('pas liée au calepinage', notes)

    def test_un_onduleur_au_prix_negocie_est_garde_et_dit(self):
        source = self._devis(self.KIT)
        source.lignes.filter(produit=self.produits['ond6']).update(
            prix_unitaire=Decimal('8000'))
        copie, lignes = self._variante(source, 0.8)
        self.assertIn(
            ('Onduleur réseau Huawei 6kW Monophasé', Decimal('1'), ''), lignes)
        notes = ' '.join(copie.activites.values_list('body', flat=True))
        self.assertIn('a été gardé', notes)

    def test_deux_options_de_tailles_differentes_gardent_chacune_la_sienne(self):
        source = self._devis([
            ('panneau', '10', 'sans'), ('panneau', '14', 'avec'),
            ('struct', '10', 'sans'), ('struct', '14', 'avec')])
        _copie, lignes = self._variante(source, 1.2)
        self.assertEqual([(q, v) for _n, q, v in lignes], [
            (Decimal('12'), 'sans'), (Decimal('17'), 'avec'),
            (Decimal('12'), 'sans'), (Decimal('17'), 'avec')])

    def test_d_acal_392_toutes_les_structures_et_le_kit_suivent_les_panneaux(self):
        """Lot 91, D-ACAL-392 (fondateur, 27/12) — le kit et CHAQUE ligne de structure suivent les panneaux, en
        plus grand comme en plus petit ; un article posé une fois et le devis d'origine ne bougent pas."""
        for cle, nom, prix in (('kit', 'Kit de fixation toiture inclinée', '720'), ('rail', 'Rail alu', '90'),
                               ('alu', 'Structures aluminium', '400'),
                               ('coffret', 'Coffret de protection AC/DC', '900')):
            self.produits[cle] = make_produit(self.company, nom, f'QJ15E-{cle}', prix)
        composition = [('panneau', '48', ''), ('kit', '40', ''), ('struct', '8', ''), ('alu', '6', ''),
                       ('rail', '96', ''), ('socle', '16', ''), ('coffret', '1', '')]
        source = self._devis(composition)
        source.lignes.filter(produit=self.produits['rail']).update(role_devis='structure_alu')  # le rôle rangé
        source.lignes.filter(produit=self.produits['socle']).update(role_devis='socle')
        for echelle, attendu in ((1.5, [72, 60, 12, 9, 144, 24, 1]), (0.5, [24, 20, 4, 3, 48, 8, 1])):
            with self.subTest(echelle=echelle):
                _copie, lignes = self._variante(source, echelle)
                self.assertEqual([q for _n, q, _v in lignes], attendu)
        self.assertEqual([str(li.quantite) for li in source.lignes.order_by('ordre')],
                         ['%s.00' % q for _cle, q, _v in composition])

    def test_d_acal_392_deux_options_et_une_option_non_vendue(self):
        """Chaque option porte ses kits à SES panneaux ; un kit proposé en option non vendue garde sa quantité."""
        self.produits['kit'] = make_produit(self.company, 'Kit de fixation toiture inclinée', 'QJ15E-kit', '720')
        source = self._devis([('panneau', '5', 'sans'), ('panneau', '14', 'avec'),
                              ('kit', '5', 'sans'), ('kit', '14', 'avec'), ('kit', '3', '')])
        source.lignes.filter(quantite=3).update(optionnelle=True)
        _copie, lignes = self._variante(source, 1.5)
        self.assertEqual([(q, v) for _n, q, v in lignes],
                         [(8, 'sans'), (21, 'avec'), (8, 'sans'), (21, 'avec'), (3, '')])

    def test_lot92_une_ligne_commune_suit_l_option_dont_elle_sert_les_panneaux(self):
        """Critique du lot 91 — 12 et 14 panneaux, 14 kits communs, × 0,8 : 10 et 11 panneaux vendaient 12 kits (le
        rapport de la petite option). Un kit au compte de la petite option la suit toujours."""
        self.produits['kit'] = make_produit(self.company, 'Kit de fixation toiture inclinée', 'QJ15E-kit', '720')
        for kits, attendu in ((14, 11), (12, 10)):
            with self.subTest(kits=kits):
                source = self._devis([('panneau', '12', 'sans'), ('panneau', '14', 'avec'), ('kit', str(kits), ''),
                                      ('socle', str(2 * kits), '')])
                _copie, lignes = self._variante(source, 0.8)
                self.assertEqual([q for _n, q, _v in lignes], [10, 11, attendu, 2 * attendu])

    def test_hors_residentiel_aucune_fraction_d_article(self):
        source = self._devis(self.KIT, mode_installation='commercial')
        _copie, lignes = self._variante(source, 0.8)
        self.assertEqual([q for _n, q, _v in lignes],
                         [Decimal('10'), Decimal('1'), Decimal('10'),
                          Decimal('19')])
