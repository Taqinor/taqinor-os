"""API du dossier contractuel, suite : chaque réponse servie valide le schéma
OpenAPI déclaré (routes de l'équipe et lien public).

Module à part de ``test_contrats_api.py`` (fichier mur, plafond des 2 000
lignes), dont il reprend les aides.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.documents.tests.test_contrats_api_suite"
"""
import json
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, tag
from rest_framework.test import APIClient

from apps.documents.contrats import contenu as K
from apps.documents.contrats import etapes_paiement as EP
from apps.documents.contrats import liens as L
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import ACTE, DOSSIER, api, figer
from apps.documents.tests.test_contrats_dossier import SIG, Ecran, Vente, acte_pur, vente_pure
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


def vente_a_facture_partielle(prix, factures, paye):
    """La vente 30 / 60 / 10 de ``prix`` : ``factures`` = les montants émis
    pour les premières tranches, ``paye`` = le total encaissé, au plus ancien."""
    paiements, reste = [], Decimal(paye)
    for jour, montant in zip(('2026-12-01', '2026-12-16'), factures):
        part = min(reste, Decimal(montant))
        reste -= part
        paiements += [(jour, str(part))] if part else []
    vente = vente_pure(prix=prix, paiements=paiements)
    EP.poser_cibles_facturees(vente['tranches'], {
        'factures_parts': [(SimpleNamespace(pk=i, cle_tranche=f't{i + 1}'), 1)
                           for i in range(len(factures))],
        'tranches': [{
            'cle': t['cle'], 'unite': 'pct',
            'statut': 'emise' if i < len(factures) else 'a_faire',
            'facture_id': i if i < len(factures) else None,
            'montant_ttc': Decimal(factures[i]) if i < len(factures) else t['montant'],
        } for i, t in enumerate(vente['tranches'])]})
    return vente


class TrancheRegleeTests(SimpleTestCase):
    """Garde du lot 4, B1 : une tranche n'est dite réglée que si le payé
    couvre le montant imprimé, à un arrondi près (D-ACTR-6)."""

    #: Chantiers 75 et 76 : la livraison (60 %) facturée 40 % et payée.
    CAS = {
        75: (vente_a_facture_partielle('81000', ('24300', '32400'), '56700'),
             ['24300.00', '48600.00', '8100.00'],
             ['0.00', '16200.00', '8100.00'], '24300.00'),
        76: (vente_a_facture_partielle('70000', ('21000', '28000'), '49000'),
             ['21000.00', '42000.00', '7000.00'],
             ['0.00', '14000.00', '7000.00'], '21000.00'),
    }

    def test_pv_des_deux_chantiers_ne_disent_pas_regle_ce_qui_ne_l_est_pas(self):
        for pk, (vente, montants, restes, total) in self.CAS.items():
            for type_acte, variante, etats, du in (
                    (T.LIVRAISON, T.RESTE_A_REGLER, ['regle', 'exigible', 'a_venir'], restes[1]),
                    (T.RECEPTION, '', ['regle', 'exigible', 'exigible'], total)):
                for langue in T.LANGUES:
                    with self.subTest(pk, acte=type_acte, langue=langue):
                        c = Ecran(type_acte, variante, vente=vente).lire(langue)
                        lignes, p = c['echeancier'], c['paiement']
                        self.assertEqual([t['montant_ttc'] for t in lignes], montants)
                        self.assertEqual([t['statut'] for t in lignes], etats)
                        self.assertEqual([t['reste_ttc'] for t in lignes], restes)
                        self.assertEqual(sum(Decimal(t['reste_ttc']) for t in lignes),
                                         Decimal(p['reste_a_regler']))
                        self.assertEqual((p['reste_a_regler'], p['exigible_maintenant']),
                                         (total, du))

    def test_version_tranche_reglee_refusee_tant_que_le_convenu_manque(self):
        self.assertEqual(
            K.paiement_suppose(acte_pur(T.LIVRAISON, T.TRANCHE_REGLEE), self.CAS[75][0]),
            {'cible': Decimal('72900.00'), 'paye': Decimal('56700')})

    def test_borne_de_l_arrondi(self):
        """100 DH : encore un arrondi ; un centime de plus : une facture partielle."""
        for facture, statut, reste in (('24200', 'regle', '0.00'),
                                       ('24199.99', 'exigible', '100.01')):
            vente = vente_a_facture_partielle('81000', (facture,), facture)
            ligne = Ecran(T.LIVRAISON, T.RESTE_A_REGLER, vente=vente).lire('fr')['echeancier'][0]
            self.assertEqual((ligne['statut'], ligne['reste_ttc']), (statut, reste))

    def test_les_arrondis_ne_se_cumulent_pas_au_dela_de_la_borne(self):
        vente = vente_a_facture_partielle('81000', ('24240', '48540'), '72780')
        lignes = Ecran(T.RECEPTION, '', vente=vente).lire('fr')['echeancier']
        self.assertEqual([t['reste_ttc'] for t in lignes], ['0.00', '120.00', '8100.00'])

    def test_aucune_dette_reconnue_quand_rien_n_est_du(self):
        """m3 : « s'élèvent à 0,00 DH (). Le Client reconnaît […] devoir »."""
        for paye, fin in (('90000', "Le reste du prix, soit 10 000,00 DH, sera exigible"),
                          ('100000', 'Le Client ne doit plus rien à')):
            for variante in (T.RESTE_A_REGLER, T.TRANCHE_REGLEE):
                for langue in T.LANGUES:
                    with self.subTest(paye, variante=variante, langue=langue):
                        c = Ecran(T.LIVRAISON, variante, vente=vente_pure(
                            paiements=[('2026-12-02', paye)])).lire(langue)
                        texte = '\n'.join(p for a in c['articles'] if a['cle'] == 'paiement'
                                          for p in a['paragraphes'])
                        self.assertNotRegex(texte, r'(?<![\d\s])0,00|\(\)|devoir|دين عليه')
                        if langue == 'fr':
                            self.assertIn(fin, texte.replace('\u202f', ' ').replace('\xa0', ' '))
