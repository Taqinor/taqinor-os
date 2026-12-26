"""
FG310 — Demande d'achat (réquisition) → approbation.

Couvre :
  * création via l'API avec référence (`DA-`) + société + ``created_by`` posés
    CÔTÉ SERVEUR (jamais count()+1) ;
  * l'injection de ``company``/``reference``/``statut`` est ignorée ;
  * chantier/programme/fournisseur_suggere d'une autre société rejetés ;
  * le cycle de vie soumettre → approuver / refuser → marquer_commandee et leurs
    gardes d'état ;
  * une ligne (produit catalogue OU désignation libre) + montant_estime ;
  * une ligne pointant un produit d'une autre société est rejetée ;
  * le scope société et la barrière de rôle (écriture/approbation
    responsable/admin).

Run :
    python manage.py test apps.installations.tests_fg310_demande_achat -v2
"""
import itertools

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import DemandeAchat, Installation

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations'


def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'fg310-co-{n}', defaults={'nom': nom or f'FG310 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, role='responsable', username=None):
    return User.objects.create_user(
        username=username or f'fg310-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_produit(company, nom='Panneau 550W'):
    from apps.stock.models import Produit
    return Produit.objects.create(
        company=company, nom=nom, prix_vente=1500, prix_achat=1000)


def make_fournisseur(company, nom='SolarImport'):
    from apps.stock.models import Fournisseur
    return Fournisseur.objects.create(company=company, nom=nom)


class TestDemandeCreation(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)

    def test_create_server_side_ref(self):
        r = self.api.post(f'{BASE}/demandes-achat/', {
            'objet': '12 panneaux pour chantier Khouribga',
            'priorite': 'haute',
        })
        self.assertEqual(r.status_code, 201, r.data)
        da = DemandeAchat.objects.get(id=r.data['id'])
        self.assertEqual(da.company_id, self.company.id)
        self.assertEqual(da.created_by_id, self.user.id)
        self.assertTrue(da.reference.startswith('DA-'), da.reference)
        self.assertEqual(da.statut, DemandeAchat.Statut.BROUILLON)

    def test_injected_fields_ignored(self):
        autre = make_company()
        r = self.api.post(f'{BASE}/demandes-achat/', {
            'company': autre.id, 'reference': 'DA-HACK', 'statut': 'approuvee',
            'objet': 'Test',
        })
        self.assertEqual(r.status_code, 201, r.data)
        da = DemandeAchat.objects.get(id=r.data['id'])
        self.assertEqual(da.company_id, self.company.id)
        self.assertNotEqual(da.reference, 'DA-HACK')
        self.assertEqual(da.statut, DemandeAchat.Statut.BROUILLON)

    def test_foreign_fournisseur_rejected(self):
        autre = make_company()
        f_o = make_fournisseur(autre)
        r = self.api.post(f'{BASE}/demandes-achat/', {
            'objet': 'Test', 'fournisseur_suggere': f_o.id,
        })
        self.assertEqual(r.status_code, 404, r.data)

    def test_blank_objet_rejected(self):
        r = self.api.post(f'{BASE}/demandes-achat/', {'objet': '   '})
        self.assertEqual(r.status_code, 400, r.data)


class TestLifecycle(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.da = DemandeAchat.objects.create(
            company=self.company, reference='DA-T-1', objet='Test',
            created_by=self.user)

    def test_full_approval_flow(self):
        r = self.api.post(f'{BASE}/demandes-achat/{self.da.id}/soumettre/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'soumise')

        r = self.api.post(f'{BASE}/demandes-achat/{self.da.id}/approuver/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'approuvee')
        self.assertEqual(r.data['approuvee_par'], self.user.id)
        self.assertIsNotNone(r.data['date_decision'])

        r = self.api.post(
            f'{BASE}/demandes-achat/{self.da.id}/marquer_commandee/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'commandee')

    def test_soumettre_hors_brouillon_409(self):
        """ENF11 (fuzz 01/11) : statut incompatible = refus d'état, 409."""
        DemandeAchat.objects.filter(pk=self.da.id).update(statut='approuvee')
        r = self.api.post(f'{BASE}/demandes-achat/{self.da.id}/soumettre/')
        self.assertEqual(r.status_code, 409, r.data)

    def test_cannot_approve_unsubmitted(self):
        r = self.api.post(f'{BASE}/demandes-achat/{self.da.id}/approuver/')
        self.assertEqual(r.status_code, 409, r.data)

    def test_refuser_with_motif(self):
        self.api.post(f'{BASE}/demandes-achat/{self.da.id}/soumettre/')
        r = self.api.post(f'{BASE}/demandes-achat/{self.da.id}/refuser/',
                          {'motif_refus': 'Budget dépassé'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'refusee')
        self.assertEqual(r.data['motif_refus'], 'Budget dépassé')

    def test_cannot_order_unapproved(self):
        r = self.api.post(
            f'{BASE}/demandes-achat/{self.da.id}/marquer_commandee/')
        self.assertEqual(r.status_code, 409, r.data)


class TestLignes(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.da = DemandeAchat.objects.create(
            company=self.company, reference='DA-T-2', objet='Test',
            created_by=self.user)
        self.produit = make_produit(self.company)

    def test_create_ligne_and_montant(self):
        r = self.api.post(f'{BASE}/demandes-achat-lignes/', {
            'demande': self.da.id, 'produit': self.produit.id,
            'quantite': '12', 'prix_estime': '1000',
        })
        self.assertEqual(r.status_code, 201, r.data)
        # montant estimé de la demande = 12 × 1000 = 12000.
        det = self.api.get(f'{BASE}/demandes-achat/{self.da.id}/')
        self.assertEqual(float(det.data['montant_estime']), 12000.0)

    def test_ligne_designation_libre(self):
        r = self.api.post(f'{BASE}/demandes-achat-lignes/', {
            'demande': self.da.id, 'designation': 'Boulonnerie inox',
            'quantite': '50', 'prix_estime': '5',
        })
        self.assertEqual(r.status_code, 201, r.data)

    def test_ligne_without_produit_or_designation_rejected(self):
        r = self.api.post(f'{BASE}/demandes-achat-lignes/', {
            'demande': self.da.id, 'quantite': '1', 'prix_estime': '1',
        })
        self.assertEqual(r.status_code, 409, r.data)

    def test_foreign_produit_rejected(self):
        autre = make_company()
        p_o = make_produit(autre)
        r = self.api.post(f'{BASE}/demandes-achat-lignes/', {
            'demande': self.da.id, 'produit': p_o.id,
            'quantite': '1', 'prix_estime': '1',
        })
        self.assertEqual(r.status_code, 404, r.data)


class TestScopeAndRole(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)

    def test_write_requires_role(self):
        normal = make_user(self.company, role='normal')
        api = auth(normal)
        r = api.post(f'{BASE}/demandes-achat/', {'objet': 'Test'})
        self.assertEqual(r.status_code, 403, r.data)

    def test_scope_isolation(self):
        other = make_company()
        DemandeAchat.objects.create(
            company=other, reference='DA-O-1', objet='Autre')
        DemandeAchat.objects.create(
            company=self.company, reference='DA-M-1', objet='Mien')
        r = self.api.get(f'{BASE}/demandes-achat/')
        results = r.data['results'] if 'results' in r.data else r.data
        self.assertEqual(len(results), 1)

    def test_drapeaux_de_la_liste_faux_ssi_la_route_repond_403(self):
        """Chaque écriture offerte par l'écran, profil par profil, est jouée sur
        la vraie route : faux ⇔ 403. ROUGE sans les drapeaux (clé absente)."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        droits = dict(CANONICAL_SYSTEM_ROLES)

        def compte(nom):
            role, _ = Role.objects.get_or_create(
                company=self.company, nom=nom, defaults={'permissions': list(droits[nom])})
            return User.objects.create_user(
                username=f'fg310-{next(_seq)}', password='x', company=self.company, role=role)

        # État qu'aucune action n'accepte (409) : la garde répond seule.
        da = DemandeAchat.objects.create(
            company=self.company, reference='DA-M-2', objet='Mien', statut='commandee')
        url = f'{BASE}/demandes-achat/'
        for nom, creer in (('Directeur', True), ('Technicien responsable', True),
                           ('Viewer', False), ('Utilisateur', False)):
            user = compte(nom)
            # Hors achats et magasin, on ne lit que ses demandes.
            DemandeAchat.objects.filter(pk=da.pk).update(created_by=user)
            api = auth(user)
            r = api.get(url)
            self.assertEqual(r.status_code, 200, r.data)
            self.assertIs(r.data['peut_creer'], creer, nom)
            self.assertEqual(api.post(url, {}).status_code == 403, not creer, nom)
            ligne = next(x for x in r.data['results'] if x['id'] == da.pk)
            self.assertEqual(ligne['ecritures']['soumettre'], creer, nom)
            for cle, ouverte in ligne['ecritures'].items():
                code = api.post(f"{url}{da.pk}/{cle.replace('_', '-')}/").status_code
                self.assertEqual(code, 409 if ouverte else 403, (nom, cle))


class TestTechnicienDemandeAuBureau(TestCase):
    """« Demander au bureau » : le rôle Technicien passe déjà par la route des
    demandes d'achat (« Il me manque du matériel »). Aucun second chemin."""

    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        self.company = make_company()
        role = Role.objects.create(
            company=self.company, nom='Technicien',
            permissions=list(TECHNICIEN_PERMISSIONS))
        self.tech = User.objects.create_user(
            username=f'fg310-tech-{next(_seq)}', password='x',
            company=self.company, role=role)
        self.assertFalse(self.tech.can_view_buy_prices)
        self.chantier = Installation.objects.create(
            company=self.company, reference='CH-DEMANDE')

    def test_cree_envoie_et_relit_sans_prix_ni_decision(self):
        api = auth(self.tech)
        r = api.post(f'{BASE}/demandes-achat/', {
            'objet': 'Il manque du câble', 'chantier': self.chantier.id,
        }, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        url = f'{BASE}/demandes-achat/{r.data["id"]}/'
        r2 = api.post(f'{BASE}/demandes-achat-lignes/', {
            'demande': r.data['id'], 'designation': 'Câble 6 mm²', 'quantite': 3,
        }, format='json')
        self.assertEqual(r2.status_code, 201, r2.content)
        self.assertEqual(api.post(f'{url}soumettre/').status_code, 200)
        DemandeAchat.objects.get(pk=r.data['id']).lignes.update(prix_estime=820)
        lu = api.get(url)
        self.assertEqual((lu.status_code, lu.data['statut']), (200, 'soumise'))
        for cle in ('montant_estime', 'prix_estime', 'total_estime', 'prix_achat'):
            self.assertNotIn(cle, lu.content.decode())
        for geste in ('approuver', 'refuser', 'approuver-etape',
                      'rejeter-etape', 'generer-bcf'):
            self.assertEqual(api.post(f'{url}{geste}/').status_code, 403, geste)
