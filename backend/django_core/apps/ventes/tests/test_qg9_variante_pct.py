"""QG9 — Pourcentage configurable des variantes de devis (défaut 20 %).

Couvre :
  * défaut : sans config, ``dupliquer-variante`` produit les échelles 0.8 / 1.0
    / 1.2 (± 20 %) ;
  * valeur changée : la config société pilote les échelles ;
  * override par requête (``variante_pct`` ou ``scales``) ;
  * endpoint ``variante-config`` : GET ouvert, PUT réservé au droit
    ``parametres_modifier`` (ADRG11, 403 sinon) ;
  * scoping société de la config.
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.parametres.models import CompanyProfile
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis

User = get_user_model()


def _company(slug):
    return Company.objects.create(nom=slug, slug=slug)


def _user(company, username, role=None, legacy='responsable'):
    return User.objects.create_user(
        username=username, password='x', company=company, role=role,
        role_legacy=legacy)


def _role_livre(company, nom):
    return Role.objects.create(
        company=company, nom=nom, permissions=list(dict(CANONICAL_SYSTEM_ROLES)[nom]))


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class VariantePctScalingTests(TestCase):
    def setUp(self):
        self.company = _company('qg9-co')
        self.user = _user(self.company, 'qg9-user')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client QG9')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='PV-1',
            prix_vente=Decimal('1000'))
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-QG9-0001',
            client=self.client_obj, statut=Devis.Statut.BROUILLON)
        LigneDevis.objects.create(
            devis=self.devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('100'), prix_unitaire=Decimal('1000'),
            taux_tva=Decimal('20'))
        self.api = _api(self.user)

    def _dupliquer(self, body=None):
        return self.api.post(
            f'/api/django/ventes/devis/{self.devis.id}/dupliquer-variante/',
            body or {}, format='json')

    def _variant_quantities(self):
        variants = Devis.objects.filter(
            company=self.company, version_parent=self.devis).order_by('version')
        out = []
        for v in variants:
            ln = v.lignes.first()
            out.append(float(ln.quantite) if ln else None)
        return out

    def test_default_pct_is_20(self):
        resp = self._dupliquer()
        self.assertEqual(resp.status_code, 201)
        # 100 × [0.8, 1.0, 1.2] = [80, 100, 120]
        self.assertEqual(sorted(self._variant_quantities()), [80.0, 100.0, 120.0])

    def test_sans_profil_lit_le_defaut_sans_creer_le_profil(self):
        """Profil société — dupliquer en variantes LIT le profil : sans
        profil, échelles par défaut et aucune ligne créée par la lecture."""
        from unittest import mock
        CompanyProfile.objects.filter(company=self.company).delete()
        with mock.patch.object(CompanyProfile, 'get',
                               wraps=CompanyProfile.get) as get, \
                mock.patch.object(CompanyProfile, 'lire',
                                  wraps=CompanyProfile.lire) as lu:
            resp = self._dupliquer()
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(sorted(self._variant_quantities()), [80.0, 100.0, 120.0])
        lu.assert_any_call(company=self.company)
        self.assertNotIn(mock.call(company=self.company), get.call_args_list)

    def test_configured_pct_drives_scales(self):
        profile = CompanyProfile.get(company=self.company)
        profile.variante_pct = Decimal('30')
        profile.save(update_fields=['variante_pct'])
        self._dupliquer()
        # 100 × [0.7, 1.0, 1.3] = [70, 100, 130]
        self.assertEqual(sorted(self._variant_quantities()), [70.0, 100.0, 130.0])

    def test_request_override_variante_pct(self):
        self._dupliquer(body={'variante_pct': 10})
        # 100 × [0.9, 1.0, 1.1] = [90, 100, 110]
        self.assertEqual(sorted(self._variant_quantities()), [90.0, 100.0, 110.0])

    def test_request_override_explicit_scales(self):
        self._dupliquer(body={'scales': [0.5, 1.0, 1.5]})
        self.assertEqual(sorted(self._variant_quantities()), [50.0, 100.0, 150.0])


class VarianteConfigEndpointTests(TestCase):
    def setUp(self):
        self.company = _company('qg9-cfg')
        # ATST21 — les rôles LIVRÉS du registre, jamais un jeu de codes fabriqué.
        self.directeur = _user(self.company, 'qg9-dir', role=_role_livre(self.company, 'Directeur'))
        self.commercial = _user(self.company, 'qg9-comm',
                                role=_role_livre(self.company, 'Commercial responsable'))
        self.commercial_livre = _user(self.company, 'qg9-commercial',
                                      role=_role_livre(self.company, 'Commercial'), legacy='normal')
        self.viewer = _user(self.company, 'qg9-viewer', role=_role_livre(self.company, 'Viewer'),
                            legacy='normal')

    def _get(self, user):
        return _api(user).get('/api/django/ventes/devis/variante-config/')

    def _put(self, user, pct):
        return _api(user).put(
            '/api/django/ventes/devis/variante-config/',
            {'variante_pct': pct}, format='json')

    def test_get_default_open_to_all(self):
        resp = self._get(self.viewer)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(Decimal(resp.data['variante_pct']), Decimal('20'))

    def test_get_sans_profil_ne_cree_pas_le_profil(self):
        """Profil société — la LECTURE (GET) passe par ``lire`` : aucune ligne
        créée ; l'écriture (PUT) enregistre, elle, le profil."""
        CompanyProfile.objects.filter(company=self.company).delete()
        resp = self._get(self.viewer)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(Decimal(resp.data['variante_pct']), Decimal('20'))
        self.assertFalse(
            CompanyProfile.objects.filter(company=self.company).exists())
        self.assertEqual(self._put(self.directeur, 25).status_code, 200)
        self.assertTrue(
            CompanyProfile.objects.filter(company=self.company).exists())

    def test_directeur_can_change(self):
        resp = self._put(self.directeur, 25)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            CompanyProfile.get(company=self.company).variante_pct,
            Decimal('25'))

    def test_commercial_responsable_refuse_sans_parametres_modifier(self):
        # ADRG11 (D-ADRG-5) — le Commercial responsable livré ne porte pas
        # ``parametres_modifier`` : 403, rien d'écrit.
        resp = self._put(self.commercial, 15)
        self.assertEqual(resp.status_code, 403)
        self.assertEqual(
            CompanyProfile.get(company=self.company).variante_pct, Decimal('20'))

    def test_commercial_et_viewer_livres_refuses(self):
        for user in (self.commercial_livre, self.viewer):
            with self.subTest(role=user.role.nom):
                self.assertEqual(self._put(user, 30).status_code, 403)
                self.assertEqual(
                    CompanyProfile.get(company=self.company).variante_pct,
                    Decimal('20'))  # inchangé

    def test_invalid_pct_rejected(self):
        resp = self._put(self.directeur, 150)
        self.assertEqual(resp.status_code, 400)

    def test_pct_non_fini_ou_illisible_400(self):
        # ENF11 — « NaN » passait Decimal() puis levait InvalidOperation à la
        # comparaison (500) : tout non-nombre / non-fini répond 400.
        for brut in ('NaN', 'Infinity', 'abc', None, 0, 100):
            resp = self._put(self.directeur, brut)
            self.assertEqual(resp.status_code, 400, (brut, resp.data))

    def test_corps_non_objet_ou_trop_precis_400(self):
        # ENF11 (api-fuzz) — corps null / liste / texte : ``request.data.get``
        # levait AttributeError (500) ; 3 décimales : 400 aussi (schéma : 2).
        url = '/api/django/ventes/devis/variante-config/'
        for corps in (None, [], [1], 'abc', 25):
            resp = _api(self.directeur).put(url, corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))
            # Sans corps : le champ manque ; corps non objet : NegociationCorpsObjet.
            self.assertIn('variante_pct' if corps is None else 'objet JSON',
                          resp.data['detail'])
        self.assertEqual(self._put(self.directeur, '12.345').status_code, 400)
        self.assertEqual(
            CompanyProfile.get(company=self.company).variante_pct,
            Decimal('20'))  # rien écrit

    def test_company_scoped(self):
        other = _company('qg9-autre')
        other_dir = _user(other, 'qg9-other-dir', role=_role_livre(other, 'Directeur'))
        self._put(self.directeur, 33)
        # La config de l'autre société reste au défaut.
        self.assertEqual(
            Decimal(self._get(other_dir).data['variante_pct']), Decimal('20'))
