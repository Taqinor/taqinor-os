"""API du dossier contractuel, suite : chaque réponse servie valide le schéma
OpenAPI déclaré (routes de l'équipe et lien public).

Module à part de ``test_contrats_api.py`` (fichier mur, plafond des 2 000
lignes), dont il reprend les aides.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.documents.tests.test_contrats_api_suite"
"""
import json
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, tag
from rest_framework.test import APIClient

from apps.documents.contrats import liens as L
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import ACTE, DOSSIER, api, figer
from apps.documents.tests.test_contrats_dossier import SIG, Vente
from apps.installations.models import Installation
from apps.roles.models import Role

User = get_user_model()


def _schema_json(noeud, composants):
    """Schéma OpenAPI 3.0 → JSON Schema validable : ``$ref`` résolu sur place,
    ``nullable`` devient « ou null »."""
    if isinstance(noeud, list):
        return [_schema_json(n, composants) for n in noeud]
    if not isinstance(noeud, dict):
        return noeud
    if '$ref' in noeud:
        return _schema_json(composants[noeud['$ref'].rsplit('/', 1)[1]],
                            composants)
    sortie = {k: _schema_json(v, composants) for k, v in noeud.items()
              if not (k == 'nullable' and isinstance(v, bool))}
    if noeud.get('nullable') is True:
        return {'anyOf': [{'type': 'null'}, sortie]}
    return sortie


@tag('pdf')
class ReponsesConformesAuSchemaTests(TestCase):
    """Le schéma OpenAPI des dix routes dit vrai : chaque réponse servie
    valide le schéma DÉCLARÉ pour son statut, et aucun statut servi n'est
    absent du schéma. C'est le contrôle « Response violates schema » du fuzz
    de l'API, joué ici sur de VRAIS actes — le fuzz, qui n'a aucun id d'acte,
    ne voit que les 404 (file de fusion du 24/11/2026 : neuf 404 déclarés
    ``{detail, code}`` et servis sans ``code``)."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        import types

        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator
        urls = types.ModuleType('urlconf_dossier_contractuel')
        urls.urlpatterns = [
            path('api/django/documents/', include('apps.documents.urls'))]
        cls.schema = SchemaGenerator(urlconf=urls).get_schema(
            request=None, public=True)

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)

    def _conforme(self, attendu, verbe, pk, suite='', client=None, **kw):
        """Joue la requête, exige le statut, valide le corps sur le schéma
        déclaré pour ce statut. ``suite=None`` : la route du dossier."""
        from jsonschema import Draft4Validator
        gabarit = (DOSSIER.format('{id}') if suite is None
                   else ACTE.format('{id}') + suite)
        r = getattr(client or self.api, verbe)(
            gabarit.replace('{id}', str(pk)), **kw)
        self.assertEqual(r.status_code, attendu, getattr(r, 'data', r))
        ou = f'{verbe} {gabarit} {attendu}'
        declare = self.schema['paths'][gabarit][verbe]['responses']
        self.assertIn(str(attendu), declare, f'{ou} : statut non déclaré')
        contenu = declare[str(attendu)]['content']
        if 'application/json' not in contenu:
            self.assertIn(r['Content-Type'], contenu, ou)
            return r
        schema = _schema_json(contenu['application/json']['schema'],
                              self.schema['components']['schemas'])
        self.assertEqual(
            [f'{"/".join(map(str, e.absolute_path))} : {e.message[:200]}'
             for e in Draft4Validator(schema).iter_errors(
                 json.loads(r.content))], [], ou)
        return r

    def test_lectures(self):
        self._conforme(200, 'get', self.v.chantier.pk, None)
        self._conforme(404, 'get', 0, None)
        self._conforme(401, 'get', self.v.chantier.pk, None,
                       client=APIClient())
        for acte in self.v.actes():
            for langue in T.LANGUES:
                with self.subTest(acte=acte.type, variante=acte.variante,
                                  langue=langue):
                    self._conforme(200, 'get', acte.pk,
                                   data={'langue': langue})
        acte = self.v.acte(T.CONTRAT)
        self._conforme(200, 'get', acte.pk, 'pdf/')
        for suite in ('', 'pdf/'):
            with self.subTest(suite=suite):
                self._conforme(400, 'get', acte.pk, suite,
                               data={'langue': 'xx'})
                self._conforme(404, 'get', 0, suite)
                self._conforme(401, 'get', acte.pk, suite, client=APIClient())
        self._conforme(404, 'patch', 0, data={'surcharges': {}},
                       format='json')
        for geste in ('emettre/', 'rouvrir/', 'regenerer/', 'signer/',
                      'marquer-signe/', 'modele/', 'whatsapp/'):
            with self.subTest(geste=geste):
                self._conforme(404, 'post', 0, geste)

    def test_ecritures_et_refus(self):
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        acte = self.v.acte(T.CONTRAT)
        json_ = {'format': 'json'}
        self._conforme(200, 'patch', acte.pk,
                       data={'surcharges': {'titre': 'Contrat'}}, **json_)
        self._conforme(400, 'patch', acte.pk,
                       data={'surcharges': {'articles': 'x'}}, **json_)
        self._conforme(400, 'patch', acte.pk, data={'surcharges': 'x'},
                       **json_)
        self._conforme(403, 'post', acte.pk, 'modele/')
        role = Role.objects.create(company=self.v.company, nom='Directeur',
                                   est_systeme=True,
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        directeur = User.objects.create_user(
            username=f'ctr-dir-s-{self.v.company.pk}', password='x',
            company=self.v.company, role=role)
        self._conforme(200, 'post', acte.pk, 'modele/', client=api(directeur))
        self._conforme(409, 'post', acte.pk, 'whatsapp/')
        self._conforme(200, 'post', acte.pk, 'emettre/')
        self._conforme(200, 'post', acte.pk, 'whatsapp/')
        self._conforme(400, 'post', acte.pk, 'whatsapp/',
                       data={'langue': 'xx'}, **json_)
        self._conforme(409, 'patch', acte.pk,
                       data={'surcharges': {'titre': 'X'}}, **json_)
        self._conforme(200, 'post', acte.pk, 'rouvrir/')
        self._conforme(409, 'post', acte.pk, 'rouvrir/')
        self._conforme(409, 'post', acte.pk, 'regenerer/')
        self._conforme(200, 'post', acte.pk, 'emettre/')
        self._conforme(200, 'post', acte.pk, 'regenerer/')
        self._conforme(400, 'post', acte.pk, 'signer/',
                       data={'signature_client': SIG}, **json_)
        self._conforme(200, 'post', acte.pk, 'signer/',
                       data={'signature_client': SIG, 'version': 3,
                             'signataire_nom': 'Youssef EXEMPLE'}, **json_)
        self._conforme(409, 'post', acte.pk, 'marquer-signe/',
                       data={'signataire_nom': 'Youssef EXEMPLE',
                             'version': 3}, **json_)
        self._conforme(200, 'get', acte.pk)
        self._conforme(200, 'get', self.v.chantier.pk, None)
        livraison = self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER)
        self._conforme(200, 'post', livraison.pk, 'emettre/')
        self._conforme(400, 'post', livraison.pk, 'marquer-signe/',
                       data={'signataire_nom': 'Youssef EXEMPLE',
                             'signe_le': '2099-01-01', 'version': 1},
                       **json_)
        self._conforme(200, 'post', livraison.pk, 'marquer-signe/',
                       data={'signataire_nom': 'Youssef EXEMPLE',
                             'version': 1}, **json_)
        self._conforme(409, 'post', self.v.acte(T.CLOTURE).pk, 'emettre/')
        Installation.objects.filter(pk=self.v.chantier.pk).update(annule=True)
        self._conforme(409, 'get', self.v.chantier.pk, None)
        self._conforme(409, 'get', acte.pk)
        self._conforme(409, 'post', acte.pk, 'emettre/')


class LienPublicConformeAuSchemaTests(TestCase):
    """Les trois routes du lien public disent vrai au schéma OpenAPI : chaque
    réponse servie valide le schéma DÉCLARÉ pour son statut, et aucun statut
    servi n'en est absent. C'est le contrôle du fuzz de l'API, que seule la
    file de fusion joue et qui n'a aucun jeton valide (il ne voit que les
    404). Sans rendu réel : palier de chaque fusion."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        import types

        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator
        urls = types.ModuleType('urlconf_lien_public_acte')
        urls.urlpatterns = [path('api/django/public/documents/',
                                 include('apps.documents.public_urls'))]
        cls.schema = SchemaGenerator(urlconf=urls).get_schema(
            request=None, public=True)

    def setUp(self):
        self.v = Vente(self)

    def _conforme(self, attendu, verbe, jeton, suite='', **kw):
        from jsonschema import Draft4Validator
        gabarit = L.CHEMIN_PUBLIC.format(jeton='{token}') + suite
        r = getattr(APIClient(), verbe)(
            gabarit.replace('{token}', jeton), **kw)
        self.assertEqual(r.status_code, attendu, getattr(r, 'data', r))
        ou = f'{verbe} {gabarit} {attendu}'
        declare = self.schema['paths'][gabarit][verbe]['responses']
        self.assertIn(str(attendu), declare, f'{ou} : statut non déclaré')
        contenu = declare[str(attendu)]['content']
        if 'application/json' not in contenu:
            self.assertIn(r['Content-Type'], contenu, ou)
            return r
        schema = _schema_json(contenu['application/json']['schema'],
                              self.schema['components']['schemas'])
        self.assertEqual(
            [f'{"/".join(map(str, e.absolute_path))} : {e.message[:200]}'
             for e in Draft4Validator(schema).iter_errors(
                 json.loads(r.content))], [], ou)
        return r

    def test_les_trois_routes_du_lien(self):
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        quitus = figer(self.v.acte(T.CLOTURE), T.EMIS)
        jeton, jeton_ar = L.jeton_public(acte), L.jeton_public(acte, 'ar')
        jeton_quitus = L.jeton_public(quitus)
        json_ = {'format': 'json'}
        for suite in ('', 'etat/'):
            with self.subTest(suite=suite):
                self._conforme(404, 'get', 'jeton-invente', suite)
        self._conforme(404, 'post', 'jeton-invente', 'signer/', **json_)
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 acte temoin'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            self._conforme(200, 'get', jeton)
            with mock.patch('apps.documents.contrats.rendu.pdf_de',
                            side_effect=RuntimeError('rendu en panne')):
                self._conforme(503, 'get', jeton)
            lu = self._conforme(200, 'get', jeton, 'etat/').data
            self._conforme(200, 'get', jeton_ar, 'etat/')
            corps = {'signataire_nom': 'Youssef EXEMPLE',
                     'signature_client': SIG, 'consentement': True,
                     'empreinte': lu['empreinte']}
            for mauvais in ({}, {**corps, 'consentement': False},
                            {**corps, 'signature_client': 'x'}, [corps]):
                self._conforme(400, 'post', jeton, 'signer/', data=mauvais,
                               **json_)
            self._conforme(409, 'post', jeton, 'signer/',
                           data={**corps, 'empreinte': 'f' * 64}, **json_)
            self._conforme(409, 'post', jeton_quitus, 'signer/',
                           data={**corps, 'empreinte': S.empreinte(
                               quitus.contenu)}, **json_)
            self._conforme(200, 'post', jeton, 'signer/', data=corps, **json_)
            self._conforme(409, 'post', jeton, 'signer/', data=corps, **json_)
            self._conforme(200, 'get', jeton, 'etat/')
            self._conforme(200, 'get', jeton)
