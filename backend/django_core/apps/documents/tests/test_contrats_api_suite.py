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
from apps.documents.contrats import faits_chantier as F
from apps.documents.contrats import liens as L
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import ACTE, DOSSIER, api, figer
from apps.documents.tests.test_contrats_dossier import CINQ_ACTES, SIG, Ecran, Vente, acte_pur, vente_pure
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


def vente_a_montants_factures(prix, factures, paye):
    """La vente 30 / 60 / 10 de ``prix`` : ``factures`` = les montants émis
    pour les premières tranches, ``paye`` = le total encaissé, au plus ancien."""
    paiements, reste = [], Decimal(paye)
    for jour, montant in zip(('2026-12-01', '2026-12-16', '2026-12-20'), factures):
        part = min(reste, Decimal(montant))
        reste -= part
        paiements += [(jour, str(part))] if part else []
    vente = vente_pure(prix=prix, paiements=paiements)
    EP.poser_montants_factures(vente['tranches'], {
        'factures_parts': [(SimpleNamespace(pk=i, cle_tranche=f't{i + 1}'), 1)
                           for i in range(len(factures))],
        'tranches': [{
            'cle': t['cle'],
            'statut': 'emise' if i < len(factures) else 'a_faire',
            'facture_id': i if i < len(factures) else None,
            'montant_ttc': Decimal(factures[i]) if i < len(factures) else t['montant'],
        } for i, t in enumerate(vente['tranches'])]})
    return vente


class TrancheFactureeAUnAutreMontantTests(SimpleTestCase):
    """D-ACTR-6, précisée par le fondateur le 25/12/2026 : la ligne imprime le
    montant FACTURÉ et son état suit le payé contre ce montant ; l'écart avec
    le convenu passe au solde final. Somme des lignes = le contrat, somme des
    restes = le reste total."""

    #: (prix, factures, payé) → montants imprimés, restes, réclamé à la livraison.
    CAS = {
        'livraison facturée 32 400 pour 48 600, payée': (
            ('81000', ('24300', '32400'), '56700'),
            ['24300.00', '32400.00', '24300.00'], ['0.00', '0.00', '24300.00'], '0.00'),
        'acompte de 20 000 pour 33 120, payé': (
            ('110400', ('20000',), '20000'),
            ['20000.00', '66240.00', '24160.00'], ['0.00', '66240.00', '24160.00'], '66240.00'),
        'écart de 96 DH': (
            ('110400', ('33024',), '33024'),
            ['33024.00', '66240.00', '11136.00'], ['0.00', '66240.00', '11136.00'], '66240.00'),
        'facture payée en partie': (
            ('81000', ('24300', '32400'), '44300'),
            ['24300.00', '32400.00', '24300.00'], ['0.00', '12400.00', '24300.00'], '12400.00'),
        'rien de facturé': (
            ('81000', (), '0'),
            ['24300.00', '48600.00', '8100.00'], ['24300.00', '48600.00', '8100.00'], '72900.00'),
        'solde facturé 5 000 pour 8 100, payé': (
            ('81000', ('24300', '48600', '5000'), '77900'),
            ['24300.00', '48600.00', '8100.00'], ['0.00', '0.00', '3100.00'], '0.00'),
        'facturé au-dessus : le solde baisse, puis la tranche à facturer': (
            ('81000', ('34300',), '34300'),
            ['34300.00', '46700.00', '0.00'], ['0.00', '46700.00', '0.00'], '46700.00'),
    }

    def test_la_ligne_dit_le_facture_et_les_sommes_restent_vraies(self):
        for cas, (vente, montants, restes, du) in self.CAS.items():
            vente = vente_a_montants_factures(*vente)
            for type_acte in (T.LIVRAISON, T.RECEPTION):
                for langue in T.LANGUES:
                    with self.subTest(cas, acte=type_acte, langue=langue):
                        variante = T.RESTE_A_REGLER if type_acte == T.LIVRAISON else ''
                        c = Ecran(type_acte, variante, vente=vente).lire(langue)
                        lignes, p = c['echeancier'], c['paiement']
                        self.assertEqual([t['montant_ttc'] for t in lignes], montants)
                        self.assertEqual([t['reste_ttc'] for t in lignes], restes)
                        self.assertEqual([t['statut'] == 'regle' for t in lignes],
                                         [r == '0.00' for r in restes])
                        self.assertEqual(sum(map(Decimal, montants)), vente['prix_ttc'])
                        self.assertEqual(sum(map(Decimal, restes)), Decimal(p['reste_a_regler']))
                        if type_acte == T.LIVRAISON:
                            self.assertEqual(p['exigible_maintenant'], du)

    def test_tous_les_actes_impriment_le_facture(self):
        """Contrat compris : même échéancier dans les cinq actes."""
        from apps.documents.contrats.rendu import composants as C
        vente = vente_a_montants_factures('81000', ('24300', '32400'), '81000')
        for type_acte, variante in ((T.CONTRAT, ''), (T.LIVRAISON, T.TRANCHE_REGLEE),
                                    (T.RECEPTION, ''), (T.CLOTURE, '')):
            with self.subTest(type_acte):
                c = Ecran(type_acte, variante, vente=vente).lire('fr')
                self.assertEqual([t['montant_ttc'] for t in c['echeancier']],
                                 ['24300.00', '32400.00', '24300.00'])
                self.assertEqual([t['pourcentage'] for t in c['echeancier']], ['30', '40', '30'])
        frise = C.frise(c['echeancier'], avec_etats=True).replace('\u202f', ' ').replace('\xa0', ' ')
        self.assertIn('32 400,00 DH', frise)
        self.assertNotIn('48 600', frise)

    def test_version_tranche_reglee_des_que_le_facture_est_paye(self):
        acte = acte_pur(T.LIVRAISON, T.TRANCHE_REGLEE)
        self.assertIsNone(K.paiement_suppose(
            acte, vente_a_montants_factures('81000', ('24300', '32400'), '56700')))
        self.assertEqual(
            K.paiement_suppose(acte, vente_a_montants_factures(
                '81000', ('24300', '32400'), '44300'))['cible'], Decimal('56700.00'))

    def test_l_ecart_ne_va_jamais_a_l_organisme_financeur(self):
        vente = vente_pure(prix='81000')
        vente['tranches'][2]['payeur'] = 'tiers'
        EP.poser_montants_factures(vente['tranches'], {
            'factures_parts': [(SimpleNamespace(pk=1, cle_tranche='t1'), 1)],
            'tranches': [{'cle': 't1', 'statut': 'emise', 'facture_id': 1,
                          'montant_ttc': Decimal('20000')}]})
        self.assertEqual([t['montant'] for t in vente['tranches']],
                         [Decimal('20000'), Decimal('52900.00'), Decimal('8100.00')])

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


class MontantTapeAvertiTests(SimpleTestCase):
    """D-CHL5-57 — un montant tapé à la main se dit AVANT l'émission, qui
    reste possible ; un acte déjà émis n'en parle pas."""
    DEBUT = 'Un montant est tapé à la main dans : '

    def _dits(self, e):
        return [a for a in K.avertissements(e.acte, None, e.lecture())
                if a.startswith(self.DEBUT)]

    def test_montant_tape_averti_et_emission_ouverte(self):
        for type_acte, corps, nom in (
                (T.CONTRAT, {'conditions_particulieres':
                             'Dépose offerte, valeur 900 DH.'},
                 'conditions particulières'),
                (T.LIVRAISON, {'reserves': ['Portail rayé, retenue de 900 DH']},
                 'réserves'),
                (T.RECEPTION, {'constats': [
                    {'texte': 'Acompte de 4 500 DH reçu', 'cochee': True}]},
                 'constats')):
            with self.subTest(acte=type_acte):
                e = Ecran(type_acte)
                e.enregistrer(corps)
                dits = self._dits(e)
                self.assertEqual(len(dits), 1, dits)
                self.assertIn(self.DEBUT + nom + '.', dits[0])
                self.assertIsNone(S.motif_refus_emission(
                    e.acte, e.lecture(), jumelle=False))
                e.acte.statut, e.acte.contenu = T.EMIS, {}
                self.assertEqual(self._dits(e), [])

    def test_arabe_nomme(self):
        e = Ecran(T.CONTRAT)
        e.enregistrer({'conditions_particulieres': 'Valeur 900 DH.'}, 'ar')
        self.assertIn('conditions particulières (traduction arabe)',
                      self._dits(e)[0])

    def test_silence_quand_l_emission_refuse_deja(self):
        """Une seule phrase par montant : celle du refus."""
        e = Ecran(T.RECEPTION)
        e.enregistrer({'reserves': ['Portail rayé, retenue de 900 DH',
                                    'Goulotte, retenue de 500 DH '
                                    '(signalée le 02/12/2026)']})
        self.assertEqual(len(e.figes()), 1)
        self.assertEqual(self._dits(e), [])

    def test_textes_par_defaut_jamais_accuses(self):
        """L'écran renvoie des sections entières : les textes par défaut, une
        quantité, une date ou une puissance ne sont pas des montants."""
        for type_acte, variante in CINQ_ACTES:
            for langue in T.LANGUES:
                with self.subTest(acte=type_acte, variante=variante,
                                  langue=langue):
                    e = Ecran(type_acte, variante)
                    c = e.lire(langue)
                    champ = 'surcharges_ar' if langue == 'ar' else 'surcharges'
                    setattr(e.acte, champ, {
                        s: c[s] for s in T.SECTIONS_MODIFIABLES[type_acte]
                        if s in c and s not in ('articles', 'quitus', 'paiement')})
                    getattr(e.acte, champ)['conditions_particulieres'] = (
                        '12 panneaux de 550 Wc posés le 12/03/2026')
                    self.assertEqual(
                        F.avertissement_montant_tape(e.acte), [])
