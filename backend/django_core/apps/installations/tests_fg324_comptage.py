"""
FG324 — Sessions de comptage tournant (cycle count ABC).

Couvre :
  * création d'une session : référence (`CYC-`) + société + `created_by` serveur ;
  * un emplacement d'une autre société rejeté ;
  * `ajouter-ligne` snapshote la quantité théorique serveur depuis le stock ;
  * un produit d'une autre société rejeté à l'ajout ;
  * écart dérivé (comptée − théorique) ;
  * cycle démarrer/terminer ;
  * scope société + barrière de rôle.

Run :
    python manage.py test apps.installations.tests_fg324_comptage -v2
"""
import itertools
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import SessionComptage, ComptageLigne

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations'


def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'fg324-co-{n}', defaults={'nom': nom or f'FG324 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, role='responsable', username=None):
    return User.objects.create_user(
        username=username or f'fg324-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_emplacement(company, nom='Dépôt'):
    from apps.stock.models import EmplacementStock
    return EmplacementStock.objects.create(company=company, nom=nom)


def make_produit(company, nom='Panneau 550W', stock=42):
    from apps.stock.models import Produit
    return Produit.objects.create(
        company=company, nom=nom, prix_vente=1500, prix_achat=0,
        quantite_stock=stock)


class TestSessionComptage(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company, role='admin')  # ADRG43 — terminer : admin
        self.api = auth(self.user)
        self.emp = make_emplacement(self.company)
        self.produit = make_produit(self.company, stock=42)

    def test_create_sets_reference_company_server_side(self):
        resp = self.api.post(f'{BASE}/sessions-comptage/', {
            'intitule': 'Comptage A janvier', 'emplacement': self.emp.id,
            'classe_abc': 'A', 'company': 999, 'reference': 'HACK',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        s = SessionComptage.objects.get(id=resp.data['id'])
        self.assertEqual(s.company_id, self.company.id)
        self.assertEqual(s.created_by_id, self.user.id)
        self.assertTrue(s.reference.startswith('CYC-'))
        self.assertEqual(s.statut, SessionComptage.Statut.PLANIFIE)

    def test_emplacement_other_company_rejected(self):
        other = make_company()
        emp_other = make_emplacement(other)
        resp = self.api.post(f'{BASE}/sessions-comptage/', {
            'emplacement': emp_other.id,
        }, format='json')
        self.assertEqual(resp.status_code, 404, resp.content)

    def test_ajouter_ligne_snapshots_theoretical(self):
        session = SessionComptage.objects.create(
            company=self.company, reference='CYC-X')
        resp = self.api.post(
            f'{BASE}/sessions-comptage/{session.id}/ajouter-ligne/',
            {'produit': self.produit.id}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        ligne = ComptageLigne.objects.get(id=resp.data['id'])
        self.assertEqual(ligne.quantite_theorique, 42)

    def test_ajouter_ligne_other_company_produit_rejected(self):
        other = make_company()
        p_other = make_produit(other)
        session = SessionComptage.objects.create(
            company=self.company, reference='CYC-Y')
        resp = self.api.post(
            f'{BASE}/sessions-comptage/{session.id}/ajouter-ligne/',
            {'produit': p_other.id}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)

    def test_ecart_derived(self):
        session = SessionComptage.objects.create(
            company=self.company, reference='CYC-Z')
        ligne = ComptageLigne.objects.create(
            session=session, produit=self.produit, quantite_theorique=42)
        resp = self.api.patch(
            f'{BASE}/comptage-lignes/{ligne.id}/',
            {'quantite_comptee': 40, 'compte': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data['ecart'], -2)

    def test_cycle_demarrer_terminer(self):
        session = SessionComptage.objects.create(
            company=self.company, reference='CYC-W')
        r1 = self.api.post(
            f'{BASE}/sessions-comptage/{session.id}/demarrer/', {},
            format='json')
        self.assertEqual(r1.status_code, 200, r1.content)
        session.refresh_from_db()
        self.assertEqual(session.statut, SessionComptage.Statut.EN_COURS)
        r2 = self.api.post(
            f'{BASE}/sessions-comptage/{session.id}/terminer/', {},
            format='json')
        self.assertEqual(r2.status_code, 200, r2.content)
        session.refresh_from_db()
        self.assertEqual(session.statut, SessionComptage.Statut.TERMINE)

    def test_session_terminee_ne_redemarre_pas(self):
        """AAPV50 — une session terminée ne redémarre pas (409) ; terminer à
        nouveau ne poste aucun second ajustement."""
        from apps.stock.models import MouvementStock
        session = SessionComptage.objects.create(
            company=self.company, reference='CYC-AAPV50')
        ComptageLigne.objects.create(
            session=session, produit=self.produit, quantite_theorique=42,
            quantite_comptee=40, compte=True)
        url = f'{BASE}/sessions-comptage/{session.id}'
        self.assertEqual(self.api.post(f'{url}/demarrer/', {}, format='json').status_code, 200)
        self.assertEqual(self.api.post(f'{url}/terminer/', {}, format='json').status_code, 200)
        r = self.api.post(f'{url}/demarrer/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()['detail'], 'Seule une session planifiée peut démarrer.')
        self.assertEqual(self.api.post(f'{url}/terminer/', {}, format='json').status_code, 200)
        session.refresh_from_db()
        self.assertEqual(session.statut, SessionComptage.Statut.TERMINE)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 40)
        self.assertEqual(MouvementStock.objects.filter(
            produit=self.produit,
            type_mouvement=MouvementStock.TypeMouvement.AJUSTEMENT).count(), 1)


def cles(valeur):
    """Les clés d'une forme, récursivement (première ligne d'une liste)."""
    if isinstance(valeur, dict):
        return {k: cles(v) for k, v in valeur.items()}
    if isinstance(valeur, list) and valeur and isinstance(valeur[0], dict):
        return [cles(valeur[0])]
    return None


class TestComptageADeux(TestCase):
    """ASTK281 — auteur, attendu caché, raison, correction sans fermer."""

    def setUp(self):
        self.company = make_company()
        self.admin = make_user(self.company, role='admin')
        self.api = auth(self.admin)
        self.session = SessionComptage.objects.create(
            company=self.company, reference=f'CYC-2-{next(_seq)}',
            statut=SessionComptage.Statut.EN_COURS)
        self.lignes = [self._ligne(f'Article {n}') for n in (1, 2, 3)]

    def _ligne(self, nom):
        r = self.api.post(
            f'{BASE}/sessions-comptage/{self.session.id}/ajouter-ligne/',
            {'produit': make_produit(self.company, nom=nom, stock=10).id}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        return r.data['id']

    def _compter(self, ligne, api=None, **corps):
        return (api or self.api).patch(f'{BASE}/comptage-lignes/{ligne}/', corps, format='json')

    def _appliquer(self, *ids, api=None):
        return (api or self.api).post(
            f'{BASE}/sessions-comptage/{self.session.id}/appliquer/',
            {'lignes': list(ids)}, format='json')

    def _ajustements(self):
        from apps.stock.models import MouvementStock
        return MouvementStock.objects.filter(
            company=self.company, type_mouvement=MouvementStock.TypeMouvement.AJUSTEMENT)

    def test_attendu_cache_avant_la_saisie(self):
        url = f'{BASE}/sessions-comptage/{self.session.id}/'
        ligne = self.api.get(url).json()['lignes'][0]
        self.assertEqual((ligne['quantite_theorique'], ligne['ecart']), (None, None))
        self.assertEqual(self._compter(self.lignes[0], quantite_comptee=8).status_code, 200)
        feuille = self.api.get(url).json()
        ligne = next(x for x in feuille['lignes'] if x['id'] == self.lignes[0])
        self.assertEqual((ligne['quantite_theorique'], ligne['ecart']), (10, -2))
        self.assertTrue(ligne['compte_par'] and ligne['compte_le'])
        self.assertEqual((feuille['comptes'], feuille['total'], feuille['ecarts']), (1, 3, 1))
        with open(Path(__file__).parent / 'contract_samples' / 'comptage_par_lieu.json',
                  encoding='utf-8') as f:
            forme = json.load(f)['exemple']
        self.assertEqual(cles(feuille), cles(forme))

    def test_lignes_portent_reference_casier_et_nom_court(self):
        from apps.installations.models import BinAffectation, BinLocation
        from apps.stock.models import Produit, ProfilArticle
        depot = make_emplacement(self.company, 'Dépôt principal')
        depot.is_principal = True
        depot.save()
        produit = Produit.objects.get(
            pk=ComptageLigne.objects.get(pk=self.lignes[0]).produit_id)
        Produit.objects.filter(pk=produit.pk).update(sku='A-1', unite_stock='m')
        ProfilArticle.objects.create(company=self.company, produit=produit, nom_court='Art. 1')
        casier = BinLocation.objects.create(
            company=self.company, emplacement=depot, code='B-03', allee='B', casier='03')
        BinAffectation.objects.create(company=self.company, bin=casier, produit=produit, quantite=2)
        url = f'{BASE}/sessions-comptage/{self.session.id}/'
        un, deux = self.api.get(url).json()['lignes'][:2]
        self.assertEqual(
            (un['sku'], un['unite'], un['nom_court'], un['rangement']), ('A-1', 'm', 'Art. 1', 'allée B, 03'))
        self.assertEqual((deux['nom_court'], deux['rangement']), ('Article 2', None))
        # Sur la feuille d'une camionnette, le casier du dépôt ne dit rien.
        SessionComptage.objects.filter(pk=self.session.pk).update(
            emplacement=make_emplacement(self.company, 'Camionnette X'))
        self.assertIsNone(self.api.get(url).json()['lignes'][0]['rangement'])

    def test_appliquer_deux_ecarts_sans_fermer(self):
        a, b, c = self.lignes
        self._compter(a, quantite_comptee=8, raison='casse')
        self._compter(b, quantite_comptee=12)
        self._compter(c, quantite_comptee=9, raison='perte')
        r = self._appliquer(a, b)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('Article 2', r.json()['lignes'])
        self.assertEqual(self._ajustements().count(), 0)
        self.assertEqual(self._compter(b, raison='casse').status_code, 400)  # surplus
        self.assertEqual(self._compter(b, raison='retour_oublie').status_code, 200)
        r = self._appliquer(a, b)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['statut'], 'en_cours')
        self.assertEqual(self._ajustements().count(), 2)
        self.assertEqual(self._appliquer(a, b).status_code, 200)  # second clic
        self.assertEqual(self._ajustements().count(), 2)
        self.assertEqual(self._compter(a, quantite_comptee=7).status_code, 409)
        self.assertEqual(self.api.delete(f'{BASE}/comptage-lignes/{a}/').status_code, 409)
        r = self.api.post(f'{BASE}/sessions-comptage/{self.session.id}/terminer/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._ajustements().count(), 3)  # seul l'écart restant
        self.session.refresh_from_db()
        self.assertIsNotNone(self.session.termine_le)
        self.assertEqual(self._compter(c, quantite_comptee=10).status_code, 409)

    def test_un_comptage_n_en_ecrase_pas_un_autre(self):
        autre = auth(make_user(self.company))
        self._compter(self.lignes[0], quantite_comptee=8)
        r = self._compter(self.lignes[0], api=autre, quantite_comptee=9, compte_le_lu=None)
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual((r.json()['quantite_en_base'], r.json()['quantite_saisie']), (8, 9))
        lu = self.api.get(f'{BASE}/comptage-lignes/{self.lignes[0]}/').json()['compte_le']
        r = self._compter(self.lignes[0], api=autre, quantite_comptee=9, compte_le_lu=lu)
        self.assertEqual(r.status_code, 200, r.content)

    def test_technicien_ne_compte_que_sa_camionnette(self):
        from apps.installations.models import Equipe
        from apps.roles import permissions_registre as reg
        from apps.roles.models import Role
        from apps.stock.models import ProfilLieu
        role = Role.objects.create(
            company=self.company, nom='Technicien comptage',
            permissions=list(reg.TECHNICIEN_PERMISSIONS))
        tech = User.objects.create_user(
            username=f'fg324-{next(_seq)}', password='x', company=self.company,
            role=role)
        equipe = Equipe.objects.create(company=self.company, nom='Hamza')
        equipe.membres.add(tech)
        sienne = make_emplacement(self.company, 'Camionnette Hamza')
        ProfilLieu.objects.create(
            company=self.company, emplacement=sienne, est_camionnette=True, equipe=equipe)
        api = auth(tech)
        url = f'{BASE}/sessions-comptage/'
        refus = api.post(url, {'emplacement': make_emplacement(self.company).id}, format='json')
        self.assertEqual(refus.status_code, 403, refus.content)
        self.assertEqual(api.post(url, {}, format='json').status_code, 403)
        self.assertEqual(self._compter(self.lignes[0], api=api, quantite_comptee=8).status_code, 403)
        r = api.post(url, {'emplacement': sienne.id}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        produit = make_produit(self.company, nom='Câble', stock=5)
        ligne = api.post(f'{url}{r.data["id"]}/ajouter-ligne/', {'produit': produit.id}, format='json')
        self.assertEqual(ligne.status_code, 201, ligne.content)
        self.assertEqual(self._compter(ligne.data['id'], api=api, quantite_comptee=0).status_code, 200)
        self.assertEqual(self._appliquer(ligne.data['id'], api=api).status_code, 403)


class TestFiltresIllisibles(TestCase):
    def test_filtre_emplacement_chiffre_unicode_400(self):
        # api-fuzz full : « \u00b9 » passait isdigit() puis int() -> 500.
        api = auth(make_user(make_company()))
        r = api.get(f'{BASE}/sessions-comptage/', {'emplacement': '\u00b9'})
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('emplacement', r.json())


class TestScopingAndRoles(TestCase):
    def setUp(self):
        self.company = make_company()
        self.other = make_company()

    def test_commercial_cannot_write(self):
        api = auth(make_user(self.company, role='commercial'))
        resp = api.post(f'{BASE}/sessions-comptage/', {
            'intitule': 'X',
        }, format='json')
        self.assertEqual(resp.status_code, 403, resp.content)

    def test_other_company_cannot_see(self):
        SessionComptage.objects.create(
            company=self.company, reference='CYC-S')
        api = auth(make_user(self.other))
        resp = api.get(f'{BASE}/sessions-comptage/')
        results = resp.data.get('results', resp.data)
        self.assertEqual(len(results), 0)

    def test_terminer_reserve_admin_roles_livres(self):
        # ADRG43 (D-ADRG-11) — clôturer poste des ajustements de stock : admin seul.
        from apps.roles.models import Role
        from apps.roles import permissions_registre as reg
        from apps.stock.models import MouvementStock
        produit = make_produit(self.company, stock=42)

        def session_en_cours():
            s = SessionComptage.objects.create(
                company=self.company, reference=f'CYC-ADRG43-{next(_seq)}',
                statut=SessionComptage.Statut.EN_COURS)
            ComptageLigne.objects.create(
                session=s, produit=produit, quantite_theorique=42, quantite_comptee=40, compte=True)
            return s

        def role(nom, perms):
            r = Role.objects.create(company=self.company, nom=f'{nom} ADRG43', permissions=list(perms))
            return User.objects.create_user(
                username=f'fg324-{next(_seq)}', password='x', company=self.company, role=r)
        ajustements = MouvementStock.objects.filter(
            produit=produit, type_mouvement=MouvementStock.TypeMouvement.AJUSTEMENT)
        for nom, perms in (('Technicien', reg.TECHNICIEN_PERMISSIONS),
                           ('Technicien responsable', reg.TECHNICIEN_RESP_PERMISSIONS),
                           ('Responsable', reg.RESPONSABLE_PERMISSIONS)):
            s = session_en_cours()
            r = auth(role(nom, perms)).post(f'{BASE}/sessions-comptage/{s.id}/terminer/', {}, format='json')
            self.assertEqual(r.status_code, 403, (nom, r.content))
            s.refresh_from_db()
            self.assertEqual(s.statut, SessionComptage.Statut.EN_COURS)
        produit.refresh_from_db()
        self.assertEqual((produit.quantite_stock, ajustements.count()), (42, 0))
        s = session_en_cours()
        r = auth(make_user(self.company, role='admin')).post(
            f'{BASE}/sessions-comptage/{s.id}/terminer/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(ajustements.get().quantite_apres - ajustements.get().quantite_avant, -2)


class TestRejeuSansReseau(TestCase):
    """Un geste rejoué sous la même ``Idempotency-Key`` ne compte qu'une fois."""

    def setUp(self):
        self.company = make_company()
        self.api = auth(make_user(self.company, role='admin'))
        self.produit = make_produit(self.company, stock=10)

    def _envoi(self, verbe, url, corps=None, cle='cle-1'):
        return getattr(self.api, verbe)(
            f'{BASE}/{url}', corps or {}, format='json', HTTP_IDEMPOTENCY_KEY=cle)

    def _deux_fois(self, verbe, url, corps=None, statut=200):
        un = self._envoi(verbe, url, corps)
        deux = self._envoi(verbe, url, corps)
        self.assertEqual((un.status_code, deux.status_code), (statut, statut), deux.content)
        self.assertEqual(un.json(), deux.json())
        return un.json()

    def _session(self, statut=SessionComptage.Statut.EN_COURS):
        return SessionComptage.objects.create(
            company=self.company, reference=f'CYC-R-{next(_seq)}', statut=statut)

    def _ligne(self, session, comptee=None):
        return ComptageLigne.objects.create(
            session=session, produit=self.produit, quantite_theorique=10,
            quantite_comptee=comptee, compte=comptee is not None)

    def _ajustements(self):
        from apps.stock.models import MouvementStock
        return MouvementStock.objects.filter(
            company=self.company, type_mouvement=MouvementStock.TypeMouvement.AJUSTEMENT)

    def test_creer_une_feuille(self):
        self._deux_fois('post', 'sessions-comptage/', {'intitule': 'Dépôt'}, statut=201)
        self.assertEqual(SessionComptage.objects.filter(company=self.company).count(), 1)
        autre = self._envoi('post', 'sessions-comptage/', {'intitule': 'Autre'})
        self.assertEqual(autre.status_code, 409, autre.content)

    def test_ajouter_ligne_et_refus_non_memorise(self):
        session = self._session()
        url = f'sessions-comptage/{session.id}/ajouter-ligne/'
        refus = self._envoi('post', url, {'produit': 999999})
        self.assertEqual(refus.status_code, 400, refus.content)
        # Le refus a rendu la clé : le même geste, corrigé, passe.
        self._deux_fois('post', url, {'produit': self.produit.id}, statut=201)
        self.assertEqual(session.lignes.count(), 1)
        # La même clé sur une AUTRE feuille est un autre geste.
        autre = self._session()
        r = self._envoi('post', f'sessions-comptage/{autre.id}/ajouter-ligne/',
                        {'produit': self.produit.id})
        self.assertEqual((r.status_code, autre.lignes.count()), (201, 1), r.content)

    def test_saisie_d_une_ligne(self):
        from apps.stock.models import Produit
        session = self._session()
        ligne, voisine = self._ligne(session), self._ligne(self._session())
        url = f'comptage-lignes/{ligne.id}/'
        un = self._envoi('patch', url, {'quantite_comptee': 8})
        # Le stock bouge entre les deux envois : le rejeu ne le relit pas.
        Produit.objects.filter(pk=self.produit.pk).update(quantite_stock=3)
        deux = self._envoi('patch', url, {'quantite_comptee': 8})
        self.assertEqual((un.status_code, deux.status_code), (200, 200), deux.content)
        self.assertEqual(un.json(), deux.json())
        ligne.refresh_from_db()
        self.assertEqual((ligne.quantite_comptee, ligne.quantite_theorique), (8, 10))
        r = self._envoi('patch', url, {'quantite_comptee': 7})
        self.assertEqual(r.status_code, 409, r.content)
        r = self._envoi('patch', f'comptage-lignes/{voisine.id}/', {'quantite_comptee': 8})
        self.assertEqual((r.status_code, r.json()['id']), (200, voisine.id), r.content)

    def test_demarrer(self):
        session = self._session(SessionComptage.Statut.PLANIFIE)
        self._deux_fois('post', f'sessions-comptage/{session.id}/demarrer/')
        session.refresh_from_db()
        self.assertEqual(session.statut, SessionComptage.Statut.EN_COURS)

    def test_appliquer_et_terminer(self):
        session = self._session()
        ligne = self._ligne(session, comptee=10)
        ligne.quantite_comptee = 8
        ligne.raison = 'casse'
        ligne.save()
        url = f'sessions-comptage/{session.id}'
        self._deux_fois('post', f'{url}/appliquer/', {'lignes': [ligne.id]})
        self.assertEqual(self._ajustements().count(), 1)
        self._deux_fois('post', f'{url}/terminer/')
        self.assertEqual(self._ajustements().count(), 1)
