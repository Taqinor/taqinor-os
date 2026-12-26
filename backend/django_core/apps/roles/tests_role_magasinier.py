"""Le rôle « Magasinier » (fondateur, 26/12/2026) : il voit tout le stock,
reçoit, charge, sort, rend et compte, sans jamais voir un prix.

* la matrice du rôle, et le code ``stock_magasin`` chez les autres ;
* l'aller-retour de la migration 0018 ;
* AUCUN PRIX : le Magasinier ouvre toutes les lectures du stock, des achats, des
  chantiers et de l'outillage, sur des données dont chaque prix est une valeur
  unique ; aucune ne sort, ni en unitaire, ni en total, ni en valeur de stock ;
* il n'écrit rien sur un chantier.
"""
import importlib
import io
import re
import zipfile
from decimal import Decimal

import fitz
from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.urls import URLPattern, get_resolver
from rest_framework.test import APIClient

from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ALL_PERMISSIONS, CANONICAL_SYSTEM_ROLES, CODES_NON_OCTROYABLES,
    MAGASINIER_PERMISSIONS, PERMISSION_MODULE,
)
from authentication.models import Company

User = get_user_model()
CODE = 'stock_magasin'
INTERDITS = {
    'prix_vente_voir', 'prix_achat_voir', 'marge_voir', 'stock_export',
    'client_pii_voir', 'achats_commander', 'achats_payer',
    'catalogue_prix_modifier', 'encaisser', 'users_gerer', 'roles_gerer',
    'installation_gerer', 'installation_export', 'ged_voir', 'crm_voir',
    'ventes_voir',
}


#: Le magasin compte tout lieu : ouvrir une feuille et y saisir. Appliquer,
#: terminer et supprimer n'y sont pas.
COMPTAGE = {
    ('SessionComptageViewSet', 'create', 'POST'),
    ('SessionComptageViewSet', 'demarrer', 'POST'),
    ('SessionComptageViewSet', 'ajouter_ligne', 'POST'),
    ('ComptageLigneViewSet', 'update', 'PUT'),
    ('ComptageLigneViewSet', 'partial_update', 'PATCH'),
}


class MatriceTests(SimpleTestCase):
    def test_la_matrice_du_magasinier(self):
        self.assertEqual(set(MAGASINIER_PERMISSIONS), {
            'stock_voir', 'stock_mouvement', 'stock_magasin',
            'achats_receptionner', 'installation_voir', 'kb_voir'})
        self.assertFalse(set(MAGASINIER_PERMISSIONS) & INTERDITS)
        self.assertIn('Magasinier', CODES_NON_OCTROYABLES['encaisser'])
        self.assertIn('Magasinier', CODES_NON_OCTROYABLES['passe_outre_directeur'])

    def test_le_code_du_magasin_chez_les_autres_roles(self):
        self.assertEqual(ALL_PERMISSIONS.count(CODE), 1)
        self.assertEqual(PERMISSION_MODULE[CODE], 'stock')
        for nom, codes in CANONICAL_SYSTEM_ROLES:
            with self.subTest(role=nom):
                self.assertEqual(
                    CODE in codes, 'stock_mouvement' in codes and nom != 'Technicien')
        self.assertIn('stock_mouvement', dict(CANONICAL_SYSTEM_ROLES)['Technicien'])

    def test_il_n_ecrit_que_le_comptage_ni_chantier_ni_outil(self):
        from apps.installations.tests_acht79_balai_permissions import (
            PASSIF_ECRITURES, _actions_ecriture, _autorise, _utilisateur,
        )
        from apps.installations.urls import router as chantiers
        from apps.outillage.urls import router as outils
        magasinier = _utilisateur('Magasinier', MAGASINIER_PERMISSIONS)
        ouvertes = {
            (viewset.__name__, action, methode)
            for routeur in (chantiers, outils)
            for _prefixe, viewset, _base in routeur.registry
            for action, methode in _actions_ecriture(viewset)
            if _autorise(viewset, action, methode, magasinier)}
        self.assertEqual(ouvertes - set(PASSIF_ECRITURES), COMPTAGE)


class MigrationTests(TestCase):
    def setUp(self):
        self.migration = importlib.import_module(
            'apps.roles.migrations.0018_role_magasinier')
        self.company = Company.objects.create(nom='Magasin', slug='magasin-0018')

    def _role(self, nom, codes, systeme=True):
        return Role.objects.create(
            company=self.company, nom=nom, est_systeme=systeme, permissions=codes)

    def _etat(self):
        return dict(Role.objects.filter(
            company=self.company).values_list('nom', 'permissions'))

    def test_le_retour_de_la_migration_rend_les_roles_d_avant(self):
        self._role('Technicien', ['stock_voir', 'stock_mouvement'])
        self._role('Responsable', ['stock_mouvement', 'stock_voir'])
        self._role('Dépôt de Fès', ['stock_mouvement'], systeme=False)
        self._role('Viewer', ['stock_voir'])
        avant = self._etat()
        self.migration.ajouter(django_apps, None)
        self.migration.ajouter(django_apps, None)
        self.assertEqual(self._etat(), {
            **avant, 'Responsable': ['stock_mouvement', 'stock_voir', CODE],
            'Dépôt de Fès': ['stock_mouvement', CODE]})
        self._role('Magasinier', list(MAGASINIER_PERMISSIONS))
        self.migration.retirer(django_apps, None)
        self.assertEqual(self._etat(), avant)

    def test_un_magasinier_en_poste_garde_son_role_au_retour(self):
        role = self._role('Magasinier', list(MAGASINIER_PERMISSIONS))
        User.objects.create_user('omar-0018', password='x', company=self.company, role=role)
        self.migration.retirer(django_apps, None)
        role.refresh_from_db()
        self.assertEqual(
            role.permissions, [c for c in MAGASINIER_PERMISSIONS if c != CODE])

    def test_la_mise_en_service_seme_le_role_et_le_relit_a_l_identique(self):
        for _ in range(2):
            call_command('init_roles', stdout=io.StringIO())
            self.assertEqual(
                self._etat()['Magasinier'], list(MAGASINIER_PERMISSIONS))


#: Un prix = une valeur qu'aucune autre donnée ne porte. Quantités : 10 en
#: stock, 7 commandés, 3 reçus, 5 au devis.
VENTE, ACHAT, COMMANDE, DEVIS, NEGOCIE = (
    Decimal(v) for v in ('8317.41', '6173.29', '5927.83', '7919.67', '5381.59'))
QUANTITES = (1, 3, 5, 7, 10)
MODULES = ('stock', 'achats', 'installations', 'outillage')


def _traces():
    """Chaque prix, en unitaire et multiplié par chaque quantité, hors taxe et
    toutes taxes, à deux décimales : écrit avec un point, une virgule ou collé."""
    traces = set()
    for prix in (VENTE, ACHAT, COMMANDE, DEVIS, NEGOCIE):
        for quantite in QUANTITES:
            for taux in ('1', '1.2'):
                total = (prix * quantite * Decimal(taux)).quantize(Decimal('0.01'))
                traces.add(str(total).rstrip('0'))
    return traces


def _texte(reponse):
    """Le texte lisible d'une réponse (classeur et document compris)."""
    contenu = (b''.join(reponse.streaming_content) if reponse.streaming
               else reponse.content)
    if contenu[:2] == b'PK':
        with zipfile.ZipFile(io.BytesIO(contenu)) as classeur:
            contenu = b' '.join(classeur.read(n) for n in classeur.namelist())
    elif contenu[:4] == b'%PDF':
        with fitz.open(stream=contenu, filetype='pdf') as document:
            contenu = '\n'.join(page.get_text() for page in document).encode()
    texte = contenu.decode('utf-8', 'replace')
    return re.sub(r'(?<=\d)[\s\u00a0\u202f](?=\d{3})', '', texte).replace(',', '.')


def _routes(motifs, prefixe=''):
    """(chemin, vue) de chaque route des modules visés, sans doublon de format."""
    for motif in motifs:
        chemin = prefixe + str(motif.pattern)
        if isinstance(motif, URLPattern):
            if 'format' not in chemin:
                yield chemin, motif.callback
        else:
            yield from _routes(motif.url_patterns, chemin)


def _adresse(chemin, pks):
    """L'adresse appelable d'un motif, identifiants remplacés."""
    chemin = re.sub(r'\\Z|[\^$]', '', chemin)
    chemin = re.sub(r'\(\?P<\w+>(?:[^()]|\([^()]*\))*\)|<[^>]+>', '{}', chemin)
    return '/' + chemin.replace('{}', str(pks))


class AucunPrixTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from apps.stock.models import Categorie, Fournisseur, Produit
        cls.company = Company.objects.create(nom='Sans prix', slug='sans-prix')
        role = Role.objects.create(
            company=cls.company, nom='Magasinier', est_systeme=True,
            permissions=list(MAGASINIER_PERMISSIONS))
        cls.omar = User.objects.create_user(
            'omar-sans-prix', password='x', company=cls.company, role=role)
        directeur = Role.objects.create(
            company=cls.company, nom='Directeur', est_systeme=True,
            permissions=dict(CANONICAL_SYSTEM_ROLES)['Directeur'])
        cls.reda = User.objects.create_user(
            'directeur-sans-prix', password='x', company=cls.company, role=directeur)
        cls.fournisseur = Fournisseur.objects.create(
            company=cls.company, nom='Atlas Solaire')
        cls.produit = Produit.objects.create(
            company=cls.company, nom='Panneau 550', sku='PAN-550',
            categorie=Categorie.objects.create(company=cls.company, nom='Panneaux'),
            fournisseur=cls.fournisseur, quantite_stock=10, seuil_alerte=20,
            prix_vente=VENTE, prix_achat=ACHAT)
        cls._achats()
        cls._chantier()

    @classmethod
    def _achats(cls):
        from apps.stock.models import (
            BonCommandeFournisseur, EmplacementStock, KitProduit, MouvementStock,
            PrixFournisseur, ReceptionFournisseur, TransfertStock,
        )
        societe = {'company': cls.company}
        PrixFournisseur.objects.create(
            **societe, produit=cls.produit, fournisseur=cls.fournisseur,
            prix_achat=NEGOCIE)
        cls.commande = BonCommandeFournisseur.objects.create(
            **societe, reference='BCF-SP-1', fournisseur=cls.fournisseur,
            statut='envoye', created_by=cls.reda)
        ligne = cls.commande.lignes.create(
            produit=cls.produit, quantite=7, prix_achat_unitaire=COMMANDE)
        cls.reception = ReceptionFournisseur.objects.create(
            **societe, reference='REC-SP-1', bon_commande=cls.commande)
        cls.reception.lignes.create(
            ligne_commande=ligne, produit=cls.produit, quantite=3)
        MouvementStock.objects.create(
            **societe, produit=cls.produit, type_mouvement='entree', quantite=10,
            quantite_avant=0, quantite_apres=10, cout_unitaire=ACHAT,
            created_by=cls.reda)
        depot = EmplacementStock.objects.create(
            **societe, nom='Dépôt', is_principal=True)
        TransfertStock.objects.create(
            **societe, produit=cls.produit, source=depot, quantite=1,
            destination=EmplacementStock.objects.create(**societe, nom='Camionnette'))
        KitProduit.objects.create(**societe, nom='Kit 3 kW', sku='KIT-3').composants.create(
            produit=cls.produit, quantite=5)

    @classmethod
    def _chantier(cls):
        from apps.crm.models import Client
        from apps.installations.models import Installation, StockReservation
        from apps.ventes.models import Devis
        client = Client.objects.create(company=cls.company, nom='Idrissi')
        devis = Devis.objects.create(
            company=cls.company, reference='DEV-SP-1', client=client,
            created_by=cls.reda, statut='accepte')
        devis.lignes.create(
            produit=cls.produit, designation='Panneau 550', quantite=5,
            prix_unitaire=DEVIS)
        cls.chantier = Installation.objects.create(
            company=cls.company, reference='CH-SP-1', client=client, devis=devis,
            technicien_responsable=cls.reda, created_by=cls.reda)
        StockReservation.objects.create(
            company=cls.company, installation=cls.chantier, produit=cls.produit,
            quantite=5)

    def _lire(self, compte):
        """{adresse: (statut, traces de prix trouvées)} sur toutes les lectures."""
        api = APIClient(raise_request_exception=False)
        api.force_authenticate(compte)
        traces, lues = _traces(), {}
        prefixes = tuple(f'api/django/{m}/' for m in MODULES)
        for chemin, vue in _routes(get_resolver().url_patterns):
            if not chemin.startswith(prefixes):
                continue
            if 'get' not in getattr(vue, 'actions', {'get': None}):
                continue
            modele = getattr(getattr(getattr(vue, 'cls', None), 'queryset', None), 'model', None)
            premier = modele and modele._default_manager.order_by('pk').first()
            adresse = _adresse(chemin, premier.pk if premier else self.produit.pk)
            reponse = api.get(adresse)
            texte = _texte(reponse) if reponse.status_code == 200 else ''
            lues[adresse] = (
                reponse.status_code, sorted(t for t in traces if t in texte))
        return lues

    def test_aucun_prix_dans_aucune_lecture_du_magasinier(self):
        lues = self._lire(self.omar)
        ouvertes = {a for a, (statut, _t) in lues.items() if statut == 200}
        for adresse in (
                '/api/django/stock/produits/',
                f'/api/django/stock/produits/{self.produit.pk}/',
                '/api/django/stock/mouvements/',
                '/api/django/stock/kits/',
                f'/api/django/stock/bons-commande-fournisseur/{self.commande.pk}/',
                f'/api/django/stock/receptions-fournisseur/{self.reception.pk}/',
                f'/api/django/installations/chantiers/{self.chantier.pk}/'):
            self.assertIn(adresse, ouvertes)
        self.assertEqual({a: t for a, (_s, t) in lues.items() if t}, {})

    def test_la_preuve_voit_bien_les_prix_du_directeur(self):
        """Témoin : les mêmes lectures, par le Directeur, montrent des prix."""
        vues = set().union(*(t for _s, t in self._lire(self.reda).values()))
        for prix in (VENTE, ACHAT, COMMANDE, NEGOCIE):
            self.assertIn(str(prix), vues)

    def test_le_magasinier_recoit_une_commande(self):
        api = APIClient()
        api.force_authenticate(self.omar)
        reponse = api.post(
            f'/api/django/stock/receptions-fournisseur/{self.reception.pk}/confirmer/',
            {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertFalse([t for t in _traces() if t in _texte(reponse)])
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 13)
