"""Le lien WhatsApp d'un acte et les avertissements d'un geste : ce que le
serveur DIT à l'écran avant que l'agent n'agisse (durée du lien, opposition du
client) et après (ce que le geste a raté, à part du résumé permanent).

Module à part : ``test_contrats_api.py`` et ``test_contrats_dossier.py`` sont
au plafond des 2 000 lignes.
"""
import base64
import hashlib
import io
import json
import zlib
from contextlib import nullcontext
from datetime import datetime, time, timedelta
from types import SimpleNamespace
from unittest import mock

from django.core import signing
from django.core.cache.backends.locmem import LocMemCache
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient, APIRequestFactory
from rest_framework.throttling import SimpleRateThrottle

from apps.documents import public_views as V
from apps.documents.contrats import liens as L
from apps.documents.contrats import selectors
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import ACTE, api, figer
from apps.documents.tests.test_contrats_dossier import (
    SIG, Ecran, Vente, ajouter, article, articles_ecran, charger_echantillon,
)
from apps.ventes.public.noyau import PublicLinkRateThrottle

DEPOT_RATE = ("Le PDF n'a pas pu être rangé dans les documents du chantier : "
              "l'acte reste émis.")


class JetonLieALaVersionTests(SimpleTestCase):
    """ACTR33 — sans base : le jeton nomme la version émise, et le lien ne
    sert l'acte que tant qu'il porte cette version."""

    def _acte(self, version=1):
        return mock.Mock(pk=7, version=version, type=T.CONTRAT, statut=T.EMIS,
                         chantier=mock.Mock(annule=False, client=None))

    def _du_lien(self, acte, version):
        """Ce que le sélecteur sert quand la base rend ``acte``."""
        from apps.documents.models import ActeContractuel
        with mock.patch.object(ActeContractuel, 'objects') as objets:
            objets.select_related().filter().first.return_value = acte
            return selectors.acte_du_lien_public(acte.pk, version)

    def test_le_jeton_nomme_la_version_emise(self):
        for version in (1, 2):
            for langue in T.LANGUES:
                with self.subTest(version=version, langue=langue):
                    self.assertEqual(L.lire_jeton(L.jeton_public(
                        self._acte(version), langue)), (7, langue, version))

    def test_un_jeton_sans_version_lisible_est_refuse(self):
        for corps in ({'a': 7, 'l': 'fr'}, {'a': 7, 'l': 'fr', 'v': None},
                      {'a': 7, 'l': 'fr', 'v': 'x'}, [7, 'fr', 1]):
            with self.subTest(corps=corps):
                self.assertIsNone(L.lire_jeton(signing.dumps(
                    corps, salt=L._SEL).replace(':', '.')))

    def test_l_acte_ne_se_sert_que_dans_la_version_du_lien(self):
        for statut in (T.EMIS, T.SIGNE):
            with self.subTest(statut=statut):
                acte = self._acte(version=2)
                acte.statut = statut
                self.assertIsNone(self._du_lien(acte, 1))
                self.assertIs(self._du_lien(acte, 2), acte)


class LienDeLaVersionEmiseTests(TestCase):
    """ACTR33 — par les routes : l'ancien lien ne revit jamais."""

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)
        self.acte = figer(self.v.acte(T.CONTRAT), T.EMIS)

    def _statuts(self, jeton):
        """Ce que répondent ``etat/``, le PDF et ``signer/`` (corps vide)."""
        base = L.CHEMIN_PUBLIC.format(jeton=jeton)
        client = APIClient()
        return (client.get(base + 'etat/').status_code,
                client.get(base).status_code,
                client.post(base + 'signer/', {}, format='json').status_code)

    def _geste(self, geste):
        r = self.api.post(ACTE.format(self.acte.pk) + geste)
        self.assertEqual(r.status_code, 200, r.data)
        self.acte.refresh_from_db()

    def test_lien_mort_apres_reemission_et_regeneration(self):
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 acte temoin'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            v1 = L.jeton_public(self.acte)
            # Le corps vide de ``signer/`` : 400 sur un lien vivant.
            self.assertEqual(self._statuts(v1), (200, 200, 400))
            self._geste('rouvrir/')
            self._geste('emettre/')
            self.assertEqual((self.acte.statut, self.acte.version),
                             (T.EMIS, 2))
            self.assertEqual(self._statuts(v1), (404, 404, 404))
            v2 = L.jeton_public(self.acte)
            self.assertEqual(self._statuts(v2), (200, 200, 400))
            self._geste('regenerer/')
            self.assertEqual(self.acte.version, 3)
            self.assertEqual(self._statuts(v2), (404, 404, 404))
            v3 = L.jeton_public(self.acte)
            etat = APIClient().get(
                L.CHEMIN_PUBLIC.format(jeton=v3) + 'etat/')
            self.assertEqual((etat.status_code, etat.data['version']),
                             (200, 3))
            # Signé : le lien de SA version le sert toujours.
            S.marquer_signe_papier(self.acte, signataire_nom='Y. EXEMPLE')
            self.assertEqual(self._statuts(v3), (200, 200, 400))
            self.assertEqual(self._statuts(v2), (404, 404, 404))


def _signer_sans_base(acte_lu, acte_en_base, geste, **corps):
    """Le geste de signature sans base : le verrou rend ``acte_en_base``,
    l'enregistrement et le dépôt des PDF sont remplacés. Rend
    ``(refus ou None, signature posée ?)``."""
    gestes = {'signer/': lambda: S.signer_sur_place(
                  acte_lu, signature_client=SIG, signataire_nom='Y. EXEMPLE',
                  **corps),
              'marquer-signe/': lambda: S.marquer_signe_papier(
                  acte_lu, signataire_nom='Y. EXEMPLE', **corps)}
    with mock.patch.object(S, 'transaction'), \
            mock.patch.object(S, '_verrouiller', return_value=acte_en_base), \
            mock.patch.object(S, 'deposer_pdfs', return_value=[]) as depot, \
            mock.patch.object(S, '_poser_signature') as pose:
        try:
            gestes[geste]()
        except S.ErreurActe as refus:
            depot.assert_not_called()
            return refus, pose.called
    return None, pose.called


class VersionMontreeTests(SimpleTestCase):
    """ACTR34 — sans base : la version est comparée à l'acte VERROUILLÉ."""

    GESTES = ('signer/', 'marquer-signe/')

    @staticmethod
    def _acte(version, statut=T.EMIS):
        return mock.Mock(version=version, type=T.CONTRAT, statut=statut,
                         emis_le=None, chantier=mock.Mock(annule=False, client=None))

    def test_version_perimee_jugee_apres_le_verrou(self):
        for geste in self.GESTES:
            with self.subTest(geste=geste):
                # La vue avait lu la version 1 ; un collègue vient de
                # régénérer : le verrou rend la version 2.
                refus, pose = _signer_sans_base(
                    self._acte(1), self._acte(2), geste, version=1)
                self.assertEqual(
                    (refus.code, refus.statut_http, pose),
                    (T.CODE_DOCUMENT_MODIFIE, 409, False))
                self.assertEqual(refus.detail, charger_echantillon(
                    'acte_public.json')['exemple_409_document_modifie'][
                        'detail'])

    def test_version_en_vigueur_signee(self):
        for geste in self.GESTES:
            with self.subTest(geste=geste):
                self.assertEqual(_signer_sans_base(
                    self._acte(1), self._acte(2), geste, version=2),
                    (None, True))

    def test_deja_signe_se_dit_avant_la_version(self):
        for geste in self.GESTES:
            with self.subTest(geste=geste):
                refus, pose = _signer_sans_base(
                    self._acte(1), self._acte(2, T.SIGNE), geste, version=1)
                self.assertEqual((refus.code, pose),
                                 (T.CODE_DEJA_SIGNE, False))

    def test_version_obligatoire_dans_les_deux_corps(self):
        from apps.documents import serializers_contrats as Z
        for classe, corps in (
                (Z.CorpsSignerSerializer, {'signature_client': SIG,
                                           'signataire_nom': 'Y'}),
                (Z.CorpsMarquerSigneSerializer, {'signataire_nom': 'Y'})):
            with self.subTest(corps=classe.__name__):
                for version in ({}, {'version': None}, {'version': 'x'},
                                {'version': 0}):
                    lu = classe(data={**corps, **version})
                    self.assertFalse(lu.is_valid(), version)
                    self.assertEqual(set(lu.errors), {'version'})
                self.assertTrue(
                    classe(data={**corps, 'version': 1}).is_valid())


class VersionPerimeeParLesRoutesTests(TestCase):
    def test_sur_place_et_papier_refusent_une_version_perimee(self):
        v = Vente(self)
        corps = {'signer/': {'signature_client': SIG,
                             'signataire_nom': 'Youssef EXEMPLE'},
                 'marquer-signe/': {'signataire_nom': 'Youssef EXEMPLE'}}
        client = api(v.user)
        for geste, type_acte in (('signer/', T.CONTRAT),
                                 ('marquer-signe/', T.RECEPTION)):
            with self.subTest(geste=geste), \
                    mock.patch.object(S, '_deposer_langue', return_value=[]):
                acte = figer(v.acte(type_acte), T.EMIS, version=2)
                url = ACTE.format(acte.pk) + geste
                with mock.patch('apps.documents.contrats.rendu.pdf_de'
                                ) as rendu:
                    for envoi, attendu in (
                            ({'version': 1}, (409, T.CODE_DOCUMENT_MODIFIE)),
                            ({}, (400, T.CODE_CONTENU_INVALIDE))):
                        r = client.post(url, {**corps[geste], **envoi},
                                        format='json')
                        self.assertEqual((r.status_code, r.data['code']),
                                         attendu, r.data)
                    rendu.assert_not_called()
                acte.refresh_from_db()
                self.assertEqual((acte.statut, acte.version, acte.signe_le),
                                 (T.EMIS, 2, None))
                with mock.patch('apps.documents.contrats.rendu.pdf_de',
                                return_value=b'%PDF-1.4 acte temoin'):
                    r = client.post(url, {**corps[geste], 'version': 2},
                                    format='json')
                self.assertEqual((r.status_code, r.data['statut']),
                                 (200, T.SIGNE), r.data)


def _jeton_du(quand, acte):
    """Le jeton du lien public d'``acte``, préparé à l'instant ``quand``."""
    with mock.patch('django.core.signing.time.time',
                    return_value=quand.timestamp()):
        return L.jeton_public(acte)


class DateDuLienTests(SimpleTestCase):
    """ACTR37 — sans base : la date du lien se lit dans le jeton signé et
    entre dans la preuve de la signature."""

    def test_la_date_du_lien_est_celle_du_jeton(self):
        quand = timezone.now().replace(microsecond=0) - timedelta(days=4)
        jeton = _jeton_du(quand, mock.Mock(pk=7, version=1, type=T.CONTRAT))
        self.assertEqual(L.lire_jeton(jeton), (7, 'fr', 1))
        lu = datetime.fromisoformat(L.lien_prepare_le(jeton))
        self.assertIsNotNone(lu.tzinfo)
        self.assertEqual(lu, quand)

    def test_la_signature_a_distance_garde_la_date_du_lien(self):
        with mock.patch.object(S, 'transaction'), \
                mock.patch.object(S, '_verrouiller'), \
                mock.patch.object(S, '_garde_distance'), \
                mock.patch.object(S, '_passer_sans_montant'), \
                mock.patch.object(S, 'deposer_pdfs', return_value=[]), \
                mock.patch.object(S, '_poser_signature') as pose:
            S.signer_a_distance(
                mock.Mock(), signature_client=SIG, signataire_nom='Y',
                empreinte_lue='e' * 64,
                lien_prepare_le='2026-12-01T09:00:00+00:00')
        self.assertEqual(pose.call_args.kwargs['lecture'], {
            'langue_lue': 'fr', 'empreinte_lue': 'e' * 64,
            'consentement': True,
            'lien_prepare_le': '2026-12-01T09:00:00+00:00'})


class PdfPublicEnPanneTests(SimpleTestCase):
    """ACTR39 — sans base : un rendu qui casse ne sort jamais en 500."""

    DETAIL = ("Le document n'a pas pu être préparé : réessayez dans un "
              "instant.")

    def _lire(self, acte):
        """Le GET du PDF public quand le lien mène à ``acte`` et que le rendu
        lève une erreur qui en dit trop."""
        from apps.documents import public_views as P
        with mock.patch.object(P.ActePublicPdfView, 'throttle_classes', []), \
                mock.patch.object(P, '_acte_du_jeton', return_value=(
                    acte, 'fr' if acte else None)), \
                mock.patch.object(S, 'pdf_de_l_acte', side_effect=RuntimeError(
                    'chemin interne /srv/secret')):
            return P.ActePublicPdfView.as_view()(
                APIRequestFactory().get('/'), token='jeton').render()

    def test_pdf_public_rendu_en_panne_503(self):
        import types

        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator
        from jsonschema import Draft4Validator

        from apps.documents.tests.test_contrats_api_suite import _schema_json
        with self.assertLogs('apps.documents.public_views', 'ERROR') as notes:
            r = self._lire(mock.Mock(pk=7, reference='CTR-1'))
        self.assertIn('RuntimeError', notes.output[0])
        self.assertIn('acte 7', notes.output[0])
        self.assertEqual((r.status_code, r.data),
                         (503, {'detail': self.DETAIL}))
        self.assertNotIn('secret', r.content.decode())
        self.assertEqual(
            (r['X-Robots-Tag'], r['Cache-Control'],
             r['X-Content-Type-Options']),
            ('noindex, nofollow, noarchive', 'private, no-store', 'nosniff'))
        urls = types.ModuleType('urlconf_pdf_public_acte')
        urls.urlpatterns = [path('api/django/public/documents/',
                                 include('apps.documents.public_urls'))]
        schema = SchemaGenerator(urlconf=urls).get_schema(
            request=None, public=True)
        declare = schema['paths'][L.CHEMIN_PUBLIC.format(jeton='{token}')][
            'get']['responses']
        self.assertIn('application/pdf', declare['200']['content'])
        self.assertEqual(list(Draft4Validator(_schema_json(
            declare['503']['content']['application/json']['schema'],
            schema['components']['schemas'])).iter_errors(
                json.loads(r.content))), [])

    def test_un_lien_mort_reste_404(self):
        r = self._lire(None)
        self.assertEqual((r.status_code, r.data), (404, charger_echantillon(
            'acte_public.json')['exemple_404']))


def _png(taille, fond, trait=None, mode='RGBA', epaisseur=1, **options):
    """Un vrai PNG en data-URL : un fond et, si ``trait``, une diagonale."""
    from PIL import Image, ImageDraw
    image = Image.new(mode, taille, fond)
    if trait is not None:
        ImageDraw.Draw(image).line(
            (5, 5, taille[0] - 5, taille[1] - 5), fill=trait, width=epaisseur)
    sortie = io.BytesIO()
    image.save(sortie, 'PNG', **options)
    return ('data:image/png;base64,'
            + base64.b64encode(sortie.getvalue()).decode())


def _entete(largeur, hauteur):
    """Le bloc d'en-tête PNG (IHDR, somme de contrôle comprise)."""
    corps = (b'IHDR' + largeur.to_bytes(4, 'big') + hauteur.to_bytes(4, 'big')
             + b'\x08\x06\x00\x00\x00')
    return (13).to_bytes(4, 'big') + corps + zlib.crc32(corps).to_bytes(
        4, 'big')


#: Cadre de signature de la page publique, rien dessiné dessus.
TRACES_VIDES = {
    'transparent': lambda: _png((600, 180), (0, 0, 0, 0)),
    'transparent, couleur cachée': lambda: _png((600, 180), (200, 10, 10, 0)),
    'blanc opaque': lambda: _png((600, 180), (255, 255, 255, 255)),
    'blanc translucide': lambda: _png((600, 180), (255, 255, 255, 90)),
    'blanc sans transparence': lambda: _png((600, 180), 'white', mode='RGB'),
    'palette déclarée transparente': lambda: _png(
        (600, 180), 0, mode='P', transparency=0),
}


class TraceVisibleTests(SimpleTestCase):
    """ACTR40 — sans base : seul un tracé VIDE (ou illisible) est refusé."""

    def _refus(self, signature):
        with self.assertRaises(S.ErreurActe) as leve:
            S._valider_trace(signature)
        self.assertEqual((leve.exception.code, leve.exception.statut_http),
                         (T.CODE_CONTENU_INVALIDE, 400))
        return leve.exception.detail

    def test_un_trace_vide_est_refuse(self):
        for nom, image in TRACES_VIDES.items():
            with self.subTest(trace=nom):
                self.assertEqual(self._refus(image()),
                                 'Signature : le tracé est vide.')

    def test_un_vrai_trace_passe(self):
        traces = {
            'témoin 1 × 1 translucide': SIG,
            'fin, noir, fond transparent': _png(
                (600, 180), (0, 0, 0, 0), (0, 0, 0, 255)),
            'fin, gris clair, fond blanc': _png(
                (600, 180), 'white', (225, 225, 225), mode='RGB'),
            'gris presque effacé, fond transparent': _png(
                (600, 180), (0, 0, 0, 0), (120, 120, 120, 12)),
            'une seule couleur (bleu)': _png(
                (600, 180), 'white', (0, 0, 255), mode='RGB'),
            'niveaux de gris': _png((600, 180), 255, 90, mode='L'),
            'grand cadre': _png((5800, 540), (0, 0, 0, 0), (10, 20, 60, 255)),
        }
        for nom, image in traces.items():
            with self.subTest(trace=nom):
                S._valider_trace(image)

    def test_une_image_illisible_est_refusee(self):
        entier = base64.b64decode(_png(
            (600, 180), 'white', 'black', mode='RGB').split(',')[1])
        for nom, octets in (('signature PNG seule', entier[:8]),
                            ('en-tête seul', entier[:33]),
                            ('tronquée', entier[:len(entier) // 2]),
                            ('sans en-tête', entier[:8] + entier[33:])):
            # Vrai dès que le moteur de PDF est chargé (réglage du processus).
            for complete in (False, True):
                with self.subTest(image=nom, complete=complete), mock.patch(
                        'PIL.ImageFile.LOAD_TRUNCATED_IMAGES', complete):
                    self.assertEqual(
                        self._refus('data:image/png;base64,'
                                    + base64.b64encode(octets).decode()),
                        'Signature : image illisible.')

    def test_une_image_geante_n_est_jamais_decodee(self):
        """Refusée sur ses dimensions annoncées, avant tout décodage ; un
        second en-tête, géant, ne passe pas derrière un premier modeste."""
        from PIL import ImageFile
        magie = b'\x89PNG\r\n\x1a\n'
        bon = base64.b64decode(SIG.split(',')[1])[33:]
        with mock.patch.object(ImageFile.ImageFile, 'load') as decodage:
            for octets, detail in (
                    (magie + _entete(60000, 60000) + bon,
                     'Signature : image trop grande.'),
                    (magie + _entete(9000, 10) + bon,
                     'Signature : image trop grande.'),
                    (magie + _entete(600, 180) + _entete(9000, 9000) + bon,
                     'Signature : image illisible.')):
                self.assertEqual(
                    self._refus('data:image/png;base64,'
                                + base64.b64encode(octets).decode()), detail)
        decodage.assert_not_called()


class LienWhatsappDitToutTests(TestCase):
    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)
        self.acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        self.url = ACTE.format(self.acte.pk) + 'whatsapp/'

    def _preparer(self):
        r = self.api.post(self.url, {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_whatsapp_sert_la_duree_du_lien(self):
        """ACTR46 — la durée servie est celle du jeton, jamais un nombre écrit
        en dur dans la vue."""
        donnees = self._preparer()
        self.assertEqual(set(donnees), set(charger_echantillon(
            'acte_contractuel.json')['exemple_whatsapp']))
        self.assertEqual(donnees['duree_jours'], L.DUREE_JOURS)
        with mock.patch.object(L, 'DUREE_JOURS', 7):
            self.assertEqual(self._preparer()['duree_jours'], 7)

    def _signer_depuis_le_lien(self, image):
        return APIClient().post(
            L.CHEMIN_PUBLIC.format(jeton=L.jeton_public(self.acte))
            + 'signer/', {
                'signataire_nom': 'Youssef EXEMPLE',
                'signature_client': image, 'consentement': True,
                'empreinte': S.empreinte(self.acte.contenu)}, format='json')

    def test_trace_transparent_ou_blanc_refuse(self):
        """ACTR40 — sur place comme depuis le lien, un tracé vide répond 400
        et l'acte reste émis ; le tracé témoin signe."""
        for nom, image in TRACES_VIDES.items():
            image = image()
            for r in (self._signer_depuis_le_lien(image),
                      self.api.post(ACTE.format(self.acte.pk) + 'signer/', {
                          'signataire_nom': 'Youssef EXEMPLE', 'version': 1,
                          'signature_client': image}, format='json')):
                with self.subTest(trace=nom):
                    self.assertEqual(
                        (r.status_code, r.data['code'], r.data['detail']),
                        (400, T.CODE_CONTENU_INVALIDE,
                         'Signature : le tracé est vide.'))
        self.acte.refresh_from_db()
        self.assertEqual((self.acte.statut, self.acte.signature_client),
                         (T.EMIS, ''))
        with mock.patch.object(S, 'deposer_pdfs', return_value=[]):
            self.assertEqual(
                self._signer_depuis_le_lien(SIG).status_code, 200)

    def test_signer_a_distance_historique_en_panne_garde_la_signature(self):
        """La ligne d'historique ne se pose pas (panne) : la signature, déjà
        enregistrée, est rendue au client — jamais une erreur pour un document
        bien signé. Un tracé aux dimensions d'un vrai cadre passe."""
        with mock.patch.object(S, 'deposer_pdfs', return_value=[]), \
                mock.patch('apps.installations.activity.log_note',
                           side_effect=RuntimeError('panne')), \
                self.assertLogs('apps.documents.public_views', 'WARNING'):
            r = self._signer_depuis_le_lien(_png(
                (3000, 540), (0, 0, 0, 0), (0, 0, 0, 255), epaisseur=3))
        self.assertEqual((r.status_code, r.data['statut']), (200, T.SIGNE))
        self.acte.refresh_from_db()
        self.assertEqual(self.acte.statut, T.SIGNE)
        self.assertFalse(self.v.chantier.activites.filter(
            body__contains='signé à distance').exists())

    def test_signature_distance_rattachee_au_lien(self):
        """ACTR37 — la ligne du lien nomme le numéro et la version ; l'acte
        signé quatre jours après garde la date du lien dans sa preuve."""
        donnees = self._preparer()
        ligne = self.v.chantier.activites.get(
            body__contains='Lien WhatsApp préparé').body
        self.assertIn(donnees['phone'], ligne)
        self.assertIn('version 1', ligne)
        jeton = donnees['url'].rsplit('/', 1)[-1]
        self.assertNotIn(donnees['phone'], str(signing.loads(
            jeton.replace('.', ':'), salt=L._SEL)))
        quand = timezone.now().replace(microsecond=0) - timedelta(days=4)
        with mock.patch.object(S, 'deposer_pdfs', return_value=[]):
            r = APIClient().post(
                L.CHEMIN_PUBLIC.format(jeton=_jeton_du(quand, self.acte))
                + 'signer/', {
                    'signataire_nom': 'Youssef EXEMPLE',
                    'signature_client': SIG, 'consentement': True,
                    'empreinte': S.empreinte(self.acte.contenu)},
                format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.acte.refresh_from_db()
        self.assertEqual(datetime.fromisoformat(
            self.acte.preuve['lien_prepare_le']), quand)

    def test_whatsapp_dit_l_opposition_sans_refuser(self):
        """ACTR47 (D-ACTR-12) — un client « ne plus contacter » : le lien est
        préparé quand même (200, message et lien rendus), l'opposition est
        dite à l'écran ; sans opposition, ``false``."""
        from apps.crm.models import Lead

        self.assertIs(self._preparer()['client_oppose'], False)
        lead = Lead.objects.create(
            company=self.v.company, nom='EXEMPLE', prenom='Youssef',
            telephone='+212611223344', ne_plus_contacter=True)
        type(self.v.devis).objects.filter(pk=self.v.devis.pk).update(lead=lead)
        donnees = self._preparer()
        self.assertIs(donnees['client_oppose'], True)
        self.assertTrue(donnees['message'])
        self.assertTrue(donnees['wa_url'].startswith('https://wa.me/'))
        self.assertIn(donnees['url'], donnees['message'])

    def test_opposition_d_une_autre_societe_ne_compte_pas(self):
        """Multi-société : l'opposition posée chez un autre ne déborde pas."""
        from apps.crm.models import Lead

        autre = Vente(self)
        Lead.objects.create(
            company=autre.company, nom='EXEMPLE', prenom='Youssef',
            telephone='+212611223344', ne_plus_contacter=True)
        self.assertIs(self._preparer()['client_oppose'], False)


class VenteSerialisableTests(SimpleTestCase):
    """Le test tient la ``Vente``, qui le tient. En parallèle, Django sérialise
    un sous-test échoué attribut par attribut et tournait en rond
    (RecursionError) : tout le lot tombait, l'échec illisible."""

    def test_un_sous_test_echoue_reste_lisible_en_parallele(self):
        import pickle
        self.v = Vente.__new__(Vente)
        self.v.test, self.v.repere = self, 'vente'
        self.assertEqual(self.v.__getstate__(), {'test': None, 'repere': 'vente'})
        # Le parcours même de Django : RecursionError tant que le cycle existe.
        self.assertIn(b'vente', pickle.dumps(self))


class NumeroDuClientDuChantierTests(TestCase):
    """ACTR36 — le chantier passé du client A au client B : l'acte, au nom de
    B, ne part jamais au numéro du devis de A."""

    def setUp(self):
        from apps.crm.models import Client, Lead

        self.v = Vente(self)
        self.acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        lead = Lead.objects.create(
            company=self.v.company, nom='EXEMPLE', prenom='Youssef',
            whatsapp='+212661000001')
        type(self.v.devis).objects.filter(pk=self.v.devis.pk).update(lead=lead)
        self.client_b = Client.objects.create(
            company=self.v.company, nom='SECOND', prenom='Client',
            telephone='+212662000002')

    def _passer_a(self, client):
        type(self.v.chantier).objects.filter(pk=self.v.chantier.pk).update(
            client=client)

    def _preparer(self):
        return api(self.v.user).post(
            ACTE.format(self.acte.pk) + 'whatsapp/', {}, format='json')

    def _reemettre(self):
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 x'):
            r = api(self.v.user).post(ACTE.format(self.acte.pk) + 'regenerer/')
        self.assertEqual(r.status_code, 200, r.content)

    def _assert_envoi_au(self, numero):
        r = self._preparer()
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['phone'], f'+{numero}')
        self.assertTrue(r.data['wa_url'].startswith(
            f'https://wa.me/{numero}?'), r.data['wa_url'])

    def test_whatsapp_numero_du_client_du_chantier(self):
        # Même client que le devis : le numéro du lead d'abord, inchangé.
        self._assert_envoi_au('212661000001')
        # D-CHL5-66 : l'acte reste au nom de A, rien ne part à B...
        self._passer_a(self.client_b)
        r = self._preparer()
        self.assertEqual((r.status_code, r.data['code']), (409, T.CODE_ETAT))
        self.assertIn("ancien client : à réémettre", r.data['detail'])
        # ... jusqu'à la réémission au nom de B : l'envoi va à SON numéro.
        self._reemettre()
        self._assert_envoi_au('212662000002')

    def test_nouveau_client_sans_numero_refuse_sans_repli_sur_l_ancien(self):
        type(self.client_b).objects.filter(pk=self.client_b.pk).update(
            telephone='')
        self._passer_a(self.client_b)
        self._reemettre()  # D-CHL5-66 : avant, le refus dit « à réémettre »
        r = self._preparer()
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_SANS_TELEPHONE))


class DateDeSignaturePapierTests(TestCase):
    """ACTR35 — un papier ne se signe pas avant le jour LOCAL d'émission de
    la version signée (la date devient le départ des garanties)."""

    def setUp(self):
        self.v = Vente(self)
        # Émis dix jours plus tôt, peu après minuit, heure locale : le jour
        # UTC peut être la veille, il ne doit pas servir de borne.
        self.jour = timezone.localdate() - timedelta(days=10)
        self.acte = figer(self.v.acte(T.RECEPTION), T.EMIS)
        self._emis_le(timezone.make_aware(
            datetime.combine(self.jour, time(0, 30))))

    def _emis_le(self, quand):
        type(self.acte).objects.filter(pk=self.acte.pk).update(emis_le=quand)

    def _marquer(self, jour):
        with mock.patch.object(S, 'deposer_pdfs', return_value=[]):
            return api(self.v.user).post(
                ACTE.format(self.acte.pk) + 'marquer-signe/',
                {'signataire_nom': 'Youssef EXEMPLE', 'version': 1,
                 'signe_le': jour.isoformat()}, format='json')

    def test_date_papier_avant_emission_refusee(self):
        from apps.documents.contrats.rendu.composants import date_longue
        r = self._marquer(self.jour - timedelta(days=1))
        self.assertEqual((r.status_code, r.data['code']),
                         (400, T.CODE_CONTENU_INVALIDE))
        self.assertEqual(
            r.data['detail'],
            "La date de signature ne peut pas précéder l'émission du "
            f'document ({date_longue(self.jour)}).')
        self.acte.refresh_from_db()
        self.assertEqual((self.acte.statut, self.acte.signe_le),
                         (T.EMIS, None))

    def test_date_papier_du_jour_d_emission_acceptee(self):
        r = self._marquer(self.jour)
        self.assertEqual(r.status_code, 200, r.data)
        self.acte.refresh_from_db()
        self.assertEqual(self.acte.statut, T.SIGNE)
        self.assertEqual(timezone.localdate(self.acte.signe_le), self.jour)

    def test_date_papier_sans_date_d_emission_aucune_borne(self):
        self._emis_le(None)
        r = self._marquer(self.jour - timedelta(days=30))
        self.assertEqual(r.status_code, 200, r.data)


class PreuveDesigneLePdfSigneTests(TestCase):
    """ACTR38 (D-ACTR-9) — la preuve nomme la version GED de chaque PDF
    signé ; un PDF refait plus tard ne se fait jamais passer pour lui."""

    RENDU = 'apps.documents.contrats.rendu.'

    def setUp(self):
        self.v = Vente(self)

    def _rendu(self, octets):
        """Un rendu remplacé, distinct par langue."""
        return mock.patch(self.RENDU + 'pdf_de',
                          side_effect=lambda contenu: self._pdf(
                              octets, contenu.get('langue', 'fr')))

    @staticmethod
    def _pdf(octets, langue):
        return b'%PDF-1.4 ' + octets + b' ' + langue.encode()

    def _attendu(self, acte, octets, version):
        return {langue: {
            'document_id': S.document_ged(acte, langue).pk,
            'version': version,
            'sha256': hashlib.sha256(self._pdf(octets, langue)).hexdigest(),
        } for langue in T.LANGUES}

    def _signer_sur_place(self, acte):
        return S.signer_sur_place(
            acte, signature_client=SIG, signataire_nom='Youssef EXEMPLE',
            user=self.v.user)

    def _refaire(self, acte):
        """Le niveau du rendu change : tous les PDF rangés sont refaits."""
        from apps.documents.contrats.rendu import NIVEAU_RENDU
        with mock.patch(self.RENDU + 'NIVEAU_RENDU', NIVEAU_RENDU + 1), \
                self._rendu(b'refait'):
            self.assertEqual(S.rafraichir_pdfs_ranges([acte]), (2, 0))

    def test_preuve_designe_le_pdf_signe_apres_re_rendu(self):
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        with self._rendu(b'emis'):
            self.assertEqual(S.deposer_pdfs(acte, self.v.user), [])
        acte.refresh_from_db()
        self.assertNotIn('pdf_signe', acte.preuve or {})
        with self._rendu(b'signe'):
            signe, avertissements = self._signer_sur_place(acte)
        self.assertEqual(avertissements, [])
        attendu = self._attendu(signe, b'signe', 2)
        self.assertEqual(signe.preuve['pdf_signe'], attendu)
        acte.refresh_from_db()
        self.assertEqual(acte.preuve, signe.preuve)
        self._refaire(acte)
        document = S.document_ged(acte)
        self.assertEqual(document.versions.count(), 3)
        acte.refresh_from_db()
        self.assertEqual(acte.preuve, signe.preuve)

    def test_signatures_papier_et_a_distance_nomment_aussi_le_pdf(self):
        papier = figer(self.v.acte(T.CONTRAT), T.EMIS)
        distance = figer(self.v.acte(T.RECEPTION), T.EMIS)
        with self._rendu(b'signe'):
            S.marquer_signe_papier(papier, signataire_nom='Youssef EXEMPLE',
                                   user=self.v.user)
            S.signer_a_distance(
                distance, signature_client=SIG,
                signataire_nom='Youssef EXEMPLE',
                empreinte_lue=S.empreinte(S.contenu_du_lien(distance, 'fr')))
        for acte in (papier, distance):
            with self.subTest(acte=acte.type):
                acte.refresh_from_db()
                self.assertEqual(acte.preuve['pdf_signe'],
                                 self._attendu(acte, b'signe', 1))

    def test_depot_rate_la_langue_manque_la_signature_reste(self):
        from apps.ged import services as ged
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        source_fr, deposer = S.source_ged(acte, 'fr'), ged.deposit_document

        def _panne_en_francais(**kw):
            if kw['source_type'] == source_fr:
                raise RuntimeError('GED en panne')
            return deposer(**kw)

        with self._rendu(b'signe'), mock.patch.object(
                ged, 'deposit_document', side_effect=_panne_en_francais):
            _signe, avertissements = self._signer_sur_place(acte)
        self.assertEqual(len(avertissements), 1)
        acte.refresh_from_db()
        self.assertEqual(acte.statut, T.SIGNE)
        self.assertEqual(set(acte.preuve['pdf_signe']), {'ar'})

    def test_acte_signe_avant_ne_recoit_pas_la_cle_au_re_rendu(self):
        acte = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        self._refaire(acte)
        acte.refresh_from_db()
        self.assertNotIn('pdf_signe', acte.preuve)


class AvertissementsDuGesteTests(TestCase):
    """ACTR71 — ``avertissements_geste`` : les seuls avertissements du geste
    fait ; ``avertissements`` garde le résumé permanent."""

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)

    def test_emettre_dit_le_depot_rate_a_part_du_resume(self):
        acte = self.v.acte(T.CONTRAT)
        with mock.patch(
                'apps.documents.contrats.services.deposer_pdfs',
                return_value=[DEPOT_RATE]):
            r = self.api.post(ACTE.format(acte.pk) + 'emettre/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], T.EMIS)
        self.assertEqual(r.data['avertissements_geste'], [DEPOT_RATE])
        self.assertIn(DEPOT_RATE, r.data['avertissements'])
        # À la lecture, plus rien : le geste est passé.
        r = self.api.get(ACTE.format(acte.pk))
        self.assertEqual(r.data['avertissements_geste'], [])

    def test_emettre_sans_rate_rend_une_liste_vide(self):
        acte = self.v.acte(T.CONTRAT)
        with mock.patch(
                'apps.documents.contrats.services.deposer_pdfs',
                return_value=[]):
            r = self.api.post(ACTE.format(acte.pk) + 'emettre/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['avertissements_geste'], [])

    def test_stockage_injoignable_l_emission_n_y_retourne_pas(self):
        """Après une première connexion refusée, la même requête ne retente
        plus (l'écran coupait avant la réponse) ; la suivante réessaie."""
        from botocore.exceptions import ConnectTimeoutError

        from apps.parametres.models import CompanyProfile

        profil, _ = CompanyProfile.objects.get_or_create(company=self.v.company)
        profil.logo_key = 'attachments/logo.png'
        profil.signature_key = 'attachments/signature.png'
        profil.save(update_fields=['logo_key', 'signature_key'])
        essais = []

        def refus(session, requete):
            essais.append(requete.method)
            raise ConnectTimeoutError(endpoint_url=requete.url)

        with mock.patch('botocore.httpsession.URLLib3Session.send', refus):
            autre = Vente(self)
            for rang, (vente, client) in enumerate(
                    ((self.v, self.api), (autre, api(autre.user))), 1):
                acte = vente.acte(T.CONTRAT)
                r = client.post(ACTE.format(acte.pk) + 'emettre/')
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(r.data['statut'], T.EMIS)
                self.assertEqual(len(r.data['avertissements_geste']), 2)
                # Un seul appel au stockage par requête, avec ses trois essais.
                self.assertEqual(len(essais), 3 * rang, essais)
        self.assertEqual(
            client.get(ACTE.format(acte.pk)).data['statut'], T.EMIS)

    def test_enregistrer_un_brouillon_ne_redit_pas_le_resume(self):
        """Le résumé d'un brouillon de livraison « reste à régler » porte un
        avertissement permanent : un PATCH ne le fait pas passer pour un raté
        du geste."""
        acte = self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER)
        r = self.api.patch(
            ACTE.format(acte.pk),
            {'surcharges': {'livraison': {'date': '2026-12-02'}}},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['avertissements'])
        self.assertEqual(r.data['avertissements_geste'], [])

    def test_technicien_sans_les_prix_recoit_le_rate_du_geste(self):
        """D-CHL5-18 — le technicien responsable émet la réception (version
        sans montant) sans voir les prix de vente : si le PDF n'est pas
        rangé, il le lit comme tout le monde (jamais un succès muet), et la
        réponse ne porte aucun montant. Le résumé, lui, ne reçoit rien de
        plus pour ce profil (D-ACAL-165)."""
        import json

        from django.contrib.auth import get_user_model

        from apps.documents.contrats import services as S
        from apps.documents.tests.test_contrats_rendu import montants_lus
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        role = Role.objects.create(
            company=self.v.company, nom='Technicien',
            permissions=list(TECHNICIEN_PERMISSIONS))
        technicien = get_user_model().objects.create_user(
            username=f'ctr-geste-tech-{self.v.company.pk}', password='x',
            company=self.v.company, role=role)
        type(self.v.chantier).objects.filter(pk=self.v.chantier.pk).update(
            technicien_responsable=technicien, statut='installe')
        reception = self.v.acte(T.RECEPTION)
        with mock.patch.object(S, '_deposer_langue',
                               return_value=[DEPOT_RATE]):
            r = api(technicien).post(ACTE.format(reception.pk) + 'emettre/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], T.EMIS)
        self.assertTrue(r.data['sans_montant'])
        self.assertTrue(r.data['avertissements_geste'])
        self.assertEqual(set(r.data['avertissements_geste']), {DEPOT_RATE})
        self.assertNotIn(DEPOT_RATE, r.data['avertissements'])
        self.assertEqual(montants_lus(
            json.dumps(r.data, ensure_ascii=False), 'fr',
            r.data['contenu']), [])


class RienDInterneAuClientTests(TestCase):
    """Les notes d'accès du chantier (contact sur site, téléphone, consignes,
    horaires) servent l'équipe : aucune n'entre dans un acte, ni dans le
    détail servi à l'écran, ni sur la page publique que le client ouvre."""

    INTERNES = {
        'contact_site_nom': 'Gardien ZZ-INTERNE-NOM',
        'contact_site_telephone': '+212600990099',
        'acces_instructions': 'Code du portail ZZ-INTERNE-4471',
        'horaires_acces': 'ZZ-INTERNE après 18 h seulement',
    }

    def setUp(self):
        self.v = Vente(self)
        type(self.v.chantier).objects.filter(pk=self.v.chantier.pk).update(
            **self.INTERNES)
        self.api = api(self.v.user)

    def _sans_interne(self, texte, ou):
        for champ, valeur in self.INTERNES.items():
            self.assertNotIn(valeur, texte, f'{champ} lu dans {ou}')

    def test_aucune_note_d_acces_dans_un_acte_ni_sur_sa_page_publique(self):
        import json

        for type_acte in T.TYPES:
            for acte in self.v.actes().filter(type=type_acte):
                with self.subTest(type=type_acte, variante=acte.variante):
                    r = self.api.get(ACTE.format(acte.pk))
                    self.assertEqual(r.status_code, 200, r.data)
                    self._sans_interne(
                        json.dumps(r.data, default=str, ensure_ascii=False),
                        'le détail')
                    fige = figer(acte, T.EMIS)
                    for langue, contenu in (('fr', fige.contenu),
                                            ('ar', fige.contenu_ar)):
                        self._sans_interne(
                            json.dumps(contenu, default=str,
                                       ensure_ascii=False),
                            f'le contenu figé ({langue})')
                        etat = APIClient().get(L.CHEMIN_PUBLIC.format(
                            jeton=L.jeton_public(fige, langue)) + 'etat/')
                        self.assertEqual(etat.status_code, 200, etat.data)
                        self._sans_interne(
                            json.dumps(etat.data, default=str,
                                       ensure_ascii=False),
                            f'la page publique ({langue})')


class OppositionPorteeParLeChantierTests(TestCase):
    def test_opposition_du_lead_du_chantier_seul_est_dite(self):
        """Le lead n'est lié qu'au chantier (ni au devis, ni au client, et
        sous un autre numéro) : l'opposition est dite quand même."""
        from apps.crm.models import Lead

        v = Vente(self)
        acte = figer(v.acte(T.CONTRAT), T.EMIS)
        lead = Lead.objects.create(
            company=v.company, nom='AUTRE', prenom='Nom',
            telephone='+212600000001', ne_plus_contacter=True)
        type(v.chantier).objects.filter(pk=v.chantier.pk).update(lead=lead)
        r = api(v.user).post(ACTE.format(acte.pk) + 'whatsapp/', {},
                             format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIs(r.data['client_oppose'], True)


class UneSeuleVersionAuPortailTests(TestCase):
    """Le portail du client ne garde que la version en vigueur d'un acte :
    jamais la version à montants à côté de la version sans montant, jamais
    rien d'un acte annulé — même si un retrait passé a raté."""

    def setUp(self):
        self.v = Vente(self)

    def _partages(self, acte):
        """Nombre de partages au client, par version et par langue."""
        from apps.ged import services as ged
        from apps.ged.models import AclGed
        compte = {}
        for sans in (False, True):
            for langue in T.LANGUES:
                document = ged.find_document_by_source(
                    acte.company, source_id=acte.pk,
                    source_type=S.source_ged(acte, langue, sans_montant=sans))
                compte[sans, langue] = AclGed.objects.filter(
                    document=document, client_id=self.v.client.pk,
                ).count() if document else 0
        return compte

    def _repartager_tout(self, acte):
        """Simule un retrait raté : les deux versions partagées à la fois."""
        from apps.ged import services as ged
        for sans in (False, True):
            for langue in T.LANGUES:
                ged.partager_document_avec_client_portail(
                    ged.find_document_by_source(
                        acte.company, source_id=acte.pk,
                        source_type=S.source_ged(
                            acte, langue, sans_montant=sans)),
                    self.v.client.pk)

    def test_version_remplacee_seule_la_derniere_reste(self):
        acte, _ = S.emettre(self.v.acte(T.RECEPTION), self.v.user)
        self.assertEqual(self._partages(acte), {
            (False, 'fr'): 1, (False, 'ar'): 1,
            (True, 'fr'): 0, (True, 'ar'): 0})
        acte, _ = S.regenerer(acte, self.v.user, sans_montant=True)
        self.assertEqual(self._partages(acte), {
            (False, 'fr'): 0, (False, 'ar'): 0,
            (True, 'fr'): 1, (True, 'ar'): 1})
        self._repartager_tout(acte)
        acte, _ = S.regenerer(acte, self.v.user)
        self.assertEqual(self._partages(acte), {
            (False, 'fr'): 1, (False, 'ar'): 1,
            (True, 'fr'): 0, (True, 'ar'): 0})

    def test_acte_annule_aucune_version_ne_reste(self):
        acte, _ = S.emettre(self.v.acte(T.RECEPTION), self.v.user)
        acte, _ = S.regenerer(acte, self.v.user, sans_montant=True)
        self._repartager_tout(acte)
        self.v.desaccepter()
        acte.refresh_from_db()
        self.assertEqual(acte.statut, T.ANNULE)
        self.assertEqual(set(self._partages(acte).values()), {0})


class PortailApresCorbeilleTests(TestCase):
    """Par la route « Mes documents » du portail : un acte dont le PDF est
    passé par la corbeille puis a été redéposé ne laisse rien au client une
    fois annulé ; un acte jamais passé par la corbeille se comporte comme
    avant."""

    PORTAIL = '/api/django/portail/mes-documents/'

    def setUp(self):
        from apps.portail.services import provisionner_compte_portail_client
        self.v = Vente(self)
        compte, _ = provisionner_compte_portail_client(
            self.v.company, self.v.client.pk)
        compte.must_change_password = False
        compte.save(update_fields=['must_change_password'])
        self.portail = APIClient()
        self.portail.force_authenticate(user=compte)
        self.acte, _ = S.emettre(self.v.acte(T.CONTRAT), self.v.user)

    def _vus(self):
        """Les documents de l'acte que le client voit au portail."""
        r = self.portail.get(self.PORTAIL)
        self.assertEqual(r.status_code, 200, r.content)
        return [ligne['id'] for ligne in r.json()['results']
                if self.acte.reference in ligne['nom']]

    def test_corbeille_puis_nouveau_depot_puis_annulation_rien_ne_reste(self):
        from apps.ged import services as ged

        anciens = self._vus()
        self.assertEqual(len(anciens), len(T.LANGUES))
        for langue in T.LANGUES:
            ged.mettre_en_corbeille(
                S.document_ged(self.acte, langue), self.v.user)
        self.assertEqual(self._vus(), [])
        self.assertEqual(S.deposer_pdfs(self.acte, self.v.user), [])
        nouveaux = self._vus()
        self.assertEqual(len(nouveaux), len(T.LANGUES))
        self.assertFalse(set(nouveaux) & set(anciens))
        self.v.desaccepter()
        self.acte.refresh_from_db()
        self.assertEqual(self.acte.statut, T.ANNULE)
        self.assertEqual(self._vus(), [])
        # L'ancien document, restauré, ne revient pas partagé non plus.
        from apps.ged.models import Document
        for document in Document.objects.filter(pk__in=anciens):
            ged.restaurer_de_corbeille(document, self.v.user)
        self.assertEqual(self._vus(), [])

    def test_deux_langues_regenere_puis_rouvert_rien_ne_reste(self):
        """Émis en deux langues, un PDF passé par la corbeille, régénéré puis
        ROUVERT : le portail ne sert plus rien de l'acte ; un document d'une
        AUTRE société sous la même source garde son partage."""
        from apps.ged import services as ged
        from apps.ged.models import AclGed
        autre = Vente(self)
        self.assertNotEqual(autre.company.pk, self.v.company.pk)
        voisin, _ = S.emettre(autre.acte(T.CONTRAT), autre.user)
        document = S.document_ged(voisin)
        document.custom_data = {**document.custom_data,
                                ged.SOURCE_ID_KEY: self.acte.pk}
        document.save(update_fields=['custom_data'])
        ged.mettre_en_corbeille(S.document_ged(self.acte, 'fr'), self.v.user)
        equipe = api(self.v.user)
        r = equipe.post(ACTE.format(self.acte.pk) + 'regenerer/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(self._vus()), len(T.LANGUES))
        r = equipe.post(ACTE.format(self.acte.pk) + 'rouvrir/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._vus(), [])
        self.assertTrue(AclGed.objects.filter(
            document=document, client_id=autre.client.pk).exists())

    def test_sans_corbeille_annulation_puis_retablissement_inchanges(self):
        vus = self._vus()
        self.assertEqual(len(vus), len(T.LANGUES))
        self.v.desaccepter()
        self.assertEqual(self._vus(), [])
        self.v.accepter()
        self.assertEqual(sorted(self._vus()), sorted(vus))


class NomDuSignataireTests(SimpleTestCase):
    """ACTR41 — un autre nom que celui du client : l'historique avertit, la
    signature n'est jamais bloquée."""

    def _notes(self, tape, client, type_client='particulier'):
        acte = mock.Mock(
            type=T.CONTRAT, reference='CTR-1', version=1, signataire_nom=tape,
            contenu={'client': {'type': type_client, 'nom_complet': client}})
        with mock.patch.object(V, 'transaction', mock.MagicMock()), \
                mock.patch('apps.installations.activity.log_note') as note:
            V._tracer_au_chantier(acte)
        return [a.args[2] for a in note.call_args_list]

    def test_nom_different_averti_une_seule_fois(self):
        for tape, client in (('Mickey Mouse', 'Ahmed Alaoui'),
                             ('Michel Dupont', 'Hassan El Fassi'),
                             ('محمد بناني', 'أحمد العلوي')):
            with self.subTest(tape=tape):
                notes = self._notes(tape, client)
                self.assertEqual(len(notes), 2)
                self.assertIn('signé à distance', notes[0])
                self.assertEqual(
                    notes[1], f"Signé sous le nom {tape} : le client de "
                              f"l'acte est {client}, vérifiez")

    def test_meme_nom_autrement_ecrit_sans_avertissement(self):
        for tape, client in (('ahmed ALAOUI', 'Ahmed Alaoui'),
                             ('A. Alaoui', 'Ahmed Alaoui'),
                             ('ALAOUI Meryem', 'Méryem Alaoui'),
                             ('Benali-Idrissi', 'Sara Idrissi'),
                             # Hamza, voyelles, allongement, ta marbouta.
                             ('احمد', 'أَحْمَد العلوي'),
                             ('فاطمه', 'فـاطمة بناني')):
            with self.subTest(tape=tape):
                self.assertEqual(len(self._notes(tape, client)), 1)

    def test_societe_ou_client_sans_nom_jamais_averti(self):
        self.assertEqual(
            len(self._notes('Mickey Mouse', 'SOLAIRE SARL', 'entreprise')), 1)
        self.assertEqual(len(self._notes('Mickey Mouse', '')), 1)


class NomDuSignataireParLeLienTests(TestCase):
    """ACTR41 — par la route publique."""

    def test_nom_different_du_client_averti_sans_bloquer(self):
        v = Vente(self)
        for type_acte, nom, averti in ((T.CONTRAT, 'Mickey Mouse', 1),
                                       (T.RECEPTION, 'y. exemple', 1)):
            acte = figer(v.acte(type_acte), T.EMIS)
            base = L.CHEMIN_PUBLIC.format(jeton=L.jeton_public(acte))
            lu = APIClient().get(base + 'etat/').data['empreinte']
            with mock.patch('apps.documents.contrats.rendu.pdf_de',
                            return_value=b'%PDF-1.4 acte temoin'), \
                    mock.patch.object(S, '_deposer_langue', return_value=[]):
                r = APIClient().post(base + 'signer/', {
                    'signataire_nom': nom, 'signature_client': SIG,
                    'consentement': True, 'empreinte': lu}, format='json')
            self.assertEqual((r.status_code, r.data['statut']),
                             (200, T.SIGNE), r.data)
            # Le second acte, signé du nom du client, n'ajoute rien.
            self.assertEqual(v.chantier.activites.filter(
                body__contains='Signé sous le nom').count(), averti)
        self.assertEqual(
            v.chantier.activites.get(body__contains='Signé sous').body,
            "Signé sous le nom Mickey Mouse : le client de l'acte est "
            'Youssef EXEMPLE, vérifiez')


class LieuDeSignatureTests(SimpleTestCase):
    """ACTR42 — le lieu tapé à la signature est rangé avec elle : le contenu
    lu par le client reste celui de l'empreinte."""

    def _signe(self, lieu, geste=None):
        contenus = [{'langue': langue, 'lieu': 'Bouskoura', 'articles': [],
                     'signatures': {'client': None, 'societe': None}}
                    for langue in T.LANGUES]
        acte = mock.Mock(type=T.CONTRAT, statut=T.EMIS, signe_le=None,
                         preuve={}, contenu=contenus[0], contenu_ar=contenus[1])
        geste = geste or S._poser_signature
        geste(acte, nom='Y. EXEMPLE', image=SIG, mode='sur_place',
              signe_le=timezone.now(), user=None, ip='', agent='', lieu=lieu)
        return acte

    def _verifier(self, acte, lieu):
        for contenu, cle in ((acte.contenu, 'empreinte_sha256'),
                             (acte.contenu_ar, 'empreinte_sha256_ar')):
            client = contenu['signatures']['client']
            self.assertEqual(client.get('lieu'), lieu)
            self.assertEqual('lieu' in client, lieu is not None)
            # Ce que le client a lu, retrouvé en ôtant sa seule signature.
            lu = {**contenu, 'signatures': {**contenu['signatures'],
                                            'client': None}}
            self.assertEqual(lu['lieu'], 'Bouskoura')
            self.assertEqual(S.empreinte(lu), acte.preuve[cle])

    def test_lieu_de_signature_hors_contenu_lu(self):
        self._verifier(self._signe('Casablanca'), 'Casablanca')
        self._verifier(self._signe(''), None)

    def test_le_pdf_imprime_le_lieu_de_la_signature(self):
        from apps.documents.contrats.rendu import html_de
        contenu = charger_echantillon(
            'acte_contractuel.json')['exemple']['contenu']
        contenu['lieu'] = 'Bouskoura'
        contenu['signatures']['client'] = {
            'image': SIG, 'nom': 'Y. EXEMPLE', 'signe_le': '2026-12-04',
            'preuve': ' · signé sur place'}
        # Signé avant ce changement : le lieu du contenu, comme toujours.
        self.assertIn('Fait à Bouskoura, le', html_de(contenu))
        contenu['signatures']['client']['lieu'] = 'Casablanca'
        html = html_de(contenu)
        self.assertIn('Fait à Casablanca, le', html)
        self.assertNotIn('Fait à Bouskoura', html)


class LieuDeSignatureParLaRouteTests(TestCase):
    def test_lieu_tape_sur_place_hors_du_contenu_lu(self):
        v = Vente(self)
        acte = figer(v.acte(T.CONTRAT), T.EMIS)
        lu = acte.contenu['lieu']
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 acte temoin'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            r = api(v.user).post(ACTE.format(acte.pk) + 'signer/', {
                'signature_client': SIG, 'signataire_nom': 'Youssef EXEMPLE',
                'lieu': 'Casablanca', 'version': 1}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        acte.refresh_from_db()
        for contenu, cle in ((acte.contenu, 'empreinte_sha256'),
                             (acte.contenu_ar, 'empreinte_sha256_ar')):
            self.assertEqual(contenu['lieu'], lu)
            self.assertEqual(
                contenu['signatures']['client'].pop('lieu'), 'Casablanca')
            contenu['signatures']['client'] = None
            self.assertEqual(S.empreinte(contenu), acte.preuve[cle])


class DebitParJetonTests(SimpleTestCase):
    """ACTR43 — le débit d'un lien se compte aussi par jeton seul."""

    def setUp(self):
        cache = LocMemCache('debit-acte-public', {})
        cache.clear()
        self.addCleanup(cache.clear)
        for patch in (mock.patch.object(SimpleRateThrottle, 'cache', cache),
                      # Lien mort : la vue répond 404 sans lire la base.
                      mock.patch.object(V, '_acte_du_jeton',
                                        return_value=(None, None))):
            patch.start()
            self.addCleanup(patch.stop)

    def _etat(self, jeton, adresse):
        return V.ActePublicEtatView.as_view()(APIRequestFactory().get(
            '/', REMOTE_ADDR=adresse), token=jeton).status_code

    def test_debit_par_jeton_quelle_que_soit_l_adresse(self):
        with mock.patch.object(V.JetonActePublicThrottle, 'rate', '2/minute'):
            self.assertEqual(self._etat('jeton-a', '198.51.100.1'), 404)
            self.assertEqual(self._etat('jeton-a', '198.51.100.1'), 404)
            self.assertEqual(self._etat('jeton-a', '203.0.113.7'), 429)
            # Le lien d'un autre client n'en souffre pas.
            self.assertEqual(self._etat('jeton-b', '203.0.113.7'), 404)

    def test_le_seau_par_adresse_et_jeton_reste(self):
        self.assertIn(PublicLinkRateThrottle,
                      V.ActePublicSignerView.throttle_classes)
        self.assertEqual(V.JetonActePublicThrottle().get_rate(), '60/minute')
        cle = V.JetonActePublicThrottle().get_cache_key(
            None, mock.Mock(kwargs={'token': 'jeton-secret'}))
        self.assertNotIn('jeton-secret', cle)


NON_RANGE = ("Le PDF {} n'est pas rangé dans les documents du chantier : "
             "téléchargez l'acte pour le ranger de nouveau.")


class PdfNonRangeTests(SimpleTestCase):
    """ACTR62 — un PDF absent de la GED reste dit au rechargement."""

    def _acte(self, **champs):
        return mock.Mock(**{
            'pk': 7, 'type': T.CONTRAT, 'statut': T.EMIS, 'version': 2,
            'signe_le': None, 'sans_montant': False,
            'contenu': {'langue': 'fr'}, 'contenu_ar': {'langue': 'ar'},
            **champs})

    def _document(self, acte, contenu, **marque):
        return mock.Mock(custom_data={
            'empreinte_sha256': S.empreinte(contenu), 'niveau_rendu': 1,
            'acte_version': acte.version, 'acte_statut': acte.statut,
            **marque})

    def test_une_phrase_par_langue_non_rangee(self):
        acte = self._acte()
        fr = self._document(acte, acte.contenu)
        ar = self._document(acte, acte.contenu_ar)
        for documents, attendues in (
                # Rendu d'un niveau dépassé (1) : rangé quand même.
                ({(7, 'fr'): fr, (7, 'ar'): ar}, []),
                ({(7, 'ar'): ar}, ['français']),
                ({(7, 'fr'): fr}, ['arabe']),
                ({}, ['français', 'arabe']),
                # La GED n'a pas répondu : rien d'affirmé.
                (None, [])):
            with self.subTest(attendues=attendues):
                self.assertEqual(selectors.pdfs_non_ranges(acte, documents),
                                 [NON_RANGE.format(x) for x in attendues])

    def test_ancienne_marque_ou_acte_sans_arabe(self):
        acte = self._acte(contenu_ar=None)
        for marque in ({'acte_version': 1}, {'acte_statut': T.SIGNE},
                       {'empreinte_sha256': 'b' * 64}):
            with self.subTest(marque=marque):
                document = self._document(acte, acte.contenu, **marque)
                self.assertEqual(
                    selectors.pdfs_non_ranges(acte, {(7, 'fr'): document}),
                    [NON_RANGE.format('français')])
        self.assertEqual(selectors.pdfs_non_ranges(
            self._acte(statut=T.BROUILLON), {}), [])

    def test_une_seule_lecture_de_la_ged_pour_tout_le_dossier(self):
        actes = [self._acte(pk=pk, statut=statut) for pk, statut in (
            (1, T.SIGNE), (2, T.EMIS), (3, T.BROUILLON))]
        source = S.source_ged(actes[0], 'ar')
        ancien, recent, autre = (
            mock.Mock(custom_data={'source_type': type_, 'source_id': pk})
            for type_, pk in ((source, 1), (source, 1), ('autre', 2)))
        with mock.patch('apps.ged.selectors.documents_for_company') as lire:
            lignes = lire.return_value.filter.return_value.only.return_value
            lignes.order_by.return_value = [ancien, recent, autre]
            self.assertEqual(S.documents_ged_des_actes(actes),
                             {(1, 'ar'): ancien})
            lire.assert_called_once_with(actes[0].company)
            self.assertEqual(S.documents_ged_des_actes(actes[2:]), {})
            lire.assert_called_once()
            lire.side_effect = RuntimeError('GED en panne')
            with self.assertLogs(S.logger, 'WARNING'):
                self.assertIsNone(S.documents_ged_des_actes(actes))


class PdfNonRangeParLaRouteTests(TestCase):
    def test_depot_ged_rate_reste_dit_au_rechargement(self):
        from apps.documents.tests.test_contrats_api import DOSSIER
        v = Vente(self)
        client, vrai = api(v.user), S._deposer_langue
        acte = v.acte(T.CONTRAT)

        def lu():
            """Les phrases du dossier ; le détail dit les mêmes."""
            r = client.get(DOSSIER.format(v.chantier.pk))
            resume = next(a for a in r.data['actes'] if a['id'] == acte.pk)
            detail = client.get(ACTE.format(acte.pk)).data
            for servi in (resume, detail):
                self.assertEqual(servi['avertissements'],
                                 resume['avertissements'])
            return resume['avertissements']

        for langue, dite in (('fr', 'français'), ('ar', 'arabe')):
            def rater(acte_, langue_, *reste, _ratee=langue, **options):
                return ([DEPOT_RATE] if langue_ == _ratee
                        else vrai(acte_, langue_, *reste, **options))
            with self.subTest(langue=langue), mock.patch(
                    'apps.documents.contrats.rendu.pdf_de',
                    side_effect=lambda contenu: b'%PDF-1.4 '
                    + S.empreinte(contenu).encode()):
                with mock.patch.object(S, '_deposer_langue',
                                       side_effect=rater):
                    r = client.post(ACTE.format(acte.pk) + 'emettre/')
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(lu(), [NON_RANGE.format(dite)])
                r = client.get(ACTE.format(acte.pk) + 'pdf/',
                               {'langue': langue})
                self.assertEqual(r.status_code, 200)
                self.assertEqual(lu(), [])
                r = client.post(ACTE.format(acte.pk) + 'rouvrir/')
                self.assertEqual(r.status_code, 200, r.data)


class DateDEmissionTests(TestCase):
    def test_emettre_fige_la_date_d_emission(self):
        """ACTR65 : le jour de l'émission, pas la date tapée du document."""
        from datetime import datetime
        from unittest import mock
        from zoneinfo import ZoneInfo
        v = Vente(self)
        acte = v.acte(T.CONTRAT)
        acte.surcharges = {'date_document': '2030-01-01'}
        acte.save(update_fields=['surcharges'])
        for jour in (24, 25):
            instant = datetime(2026, 11, jour, 12, tzinfo=ZoneInfo('Africa/Casablanca'))
            with mock.patch('django.utils.timezone.now', return_value=instant):
                acte, _ = S.emettre(acte, v.user)
            acte.refresh_from_db()
            for contenu in (acte.contenu, acte.contenu_ar):
                self.assertEqual(contenu['emis_le'], f'2026-11-{jour}')
            acte = S.rouvrir(acte, v.user)


# ── Le modèle de la société et les deux versions de la livraison ────────────

RIEN_A_PAYER = "Rien n'est à payer à la livraison."
PROPRES = ('Non repris, car ils sont propres à cette version de la livraison : '
           'titre, article « Paiement ».')


class ModeleLivraisonPurTests(SimpleTestCase):
    """Un modèle pour deux versions : ni titre, ni « Paiement »."""

    def _modele(self, corps, corps_ar=None, type_acte=T.LIVRAISON,
                variante=T.RESTE_A_REGLER):
        """``(modèle enregistré, message)`` depuis un brouillon ainsi corrigé."""
        e = Ecran(type_acte, variante)
        e.acte.company = None
        for langue, demande in (('fr', corps), ('ar', corps_ar)):
            if demande:
                e.enregistrer(demande(e.lire(langue)), langue)
        with mock.patch.object(S.K, 'Lecture', lambda _c: e.lecture()), \
                mock.patch('apps.documents.models.ModeleActe') as Modele:
            message = S.enregistrer_modele(e.acte)
        return (mock.Mock(**Modele.objects.update_or_create
                          .call_args.kwargs['defaults']), message)

    @staticmethod
    def _corps(c):
        return {'titre': 'Reçu du matériel',
                'paiement': {'modalites': 'Par chèque.'},
                'articles': articles_ecran(c, {
                    'paiement': ajouter(' Ajout paiement.'),
                    'garde': ajouter(' Ajout garde.')})}

    def _verifier(self, modele, langue='fr'):
        """L'autre version garde son titre et son « Paiement »."""
        lu = Ecran(T.LIVRAISON, T.TRANCHE_REGLEE,
                   modeles={T.LIVRAISON: modele}).lire(langue)
        nu = Ecran(T.LIVRAISON, T.TRANCHE_REGLEE).lire(langue)
        self.assertEqual(lu['titre'], nu['titre'])
        self.assertEqual(lu['paiement'], nu['paiement'])
        self.assertEqual(article(lu, 'paiement'), article(nu, 'paiement'))
        self.assertEqual([a['cle'] for a in lu['articles']],
                         [a['cle'] for a in nu['articles']])
        return lu

    def test_enregistre_sans_les_textes_d_une_version(self):
        modele, message = self._modele(self._corps, self._corps)
        for stocke in (modele.surcharges, modele.surcharges_ar):
            self.assertNotIn('titre', stocke)
            self.assertNotIn('paiement', stocke)
            self.assertIn({'cle': 'paiement'}, stocke['articles'])
        self.assertTrue(message.endswith(
            'Non repris, car ils sont propres à cette version de la livraison '
            ': titre, paiement, article « Paiement ».'), message)
        lu = self._verifier(modele)
        self.assertIn(RIEN_A_PAYER, article(lu, 'paiement'))
        self.assertIn('Ajout garde.', article(lu, 'garde'))
        self._verifier(modele, 'ar')

    def test_modele_deja_stocke_ignore_a_la_lecture(self):
        surcharges = {
            'titre': 'Reçu du matériel', 'paiement': {'modalites': 'Chèque.'},
            'articles': [{'cle': 'paiement', 'titre': 'Paiement',
                          'paragraphes': ['Le Client reconnaît devoir.'],
                          'base': True}]}
        ancien = mock.Mock(surcharges=surcharges, surcharges_ar=dict(surcharges))
        avant = json.dumps(surcharges)
        for langue in T.LANGUES:
            with self.subTest(langue):
                self._verifier(ancien, langue)
        self.assertEqual(json.dumps(ancien.surcharges), avant)

    def test_sans_texte_propre_aucun_mot_de_plus(self):
        modele, message = self._modele(lambda c: {'articles': articles_ecran(
            c, {'garde': ajouter(' Ajout garde.')})})
        self.assertTrue(message.endswith('partiront de ces textes.'), message)
        self._verifier(modele)

    def test_les_actes_a_une_version_gardent_tout(self):
        modele, message = self._modele(
            lambda c: {'titre': 'Contrat de pose'}, type_acte=T.CONTRAT,
            variante='')
        self.assertEqual(modele.surcharges['titre'], 'Contrat de pose')
        self.assertNotIn('propres', message)


class ModeleLivraisonTests(TestCase):

    def test_modele_de_livraison_sans_texte_propre_a_une_version(self):
        from django.contrib.auth import get_user_model

        from apps.documents.models import ModeleActe
        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        v = Vente(self)
        role = Role.objects.create(
            company=v.company, nom='Directeur', est_systeme=True,
            permissions=list(DIRECTEUR_PERMISSIONS))
        client = api(get_user_model().objects.create_user(
            username=f'ctr-modele-{v.company.pk}', password='x',
            company=v.company, role=role))
        source = v.acte(T.LIVRAISON, T.RESTE_A_REGLER)
        autre = v.acte(T.LIVRAISON, T.TRANCHE_REGLEE)

        def contenu(acte):
            r = client.get(ACTE.format(acte.pk))
            self.assertEqual(r.status_code, 200, r.data)
            return r.data['contenu']

        titre, paiement = contenu(autre)['titre'], article(
            contenu(autre), 'paiement')
        self.assertIn(RIEN_A_PAYER, paiement)
        corps = {'titre': 'Reçu du matériel', 'articles': articles_ecran(
            contenu(source), {'paiement': ajouter(' Ajout paiement.')})}
        r = client.patch(ACTE.format(source.pk), {'surcharges': corps},
                         format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = client.post(ACTE.format(source.pk) + 'modele/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn(PROPRES, r.data['detail'])
        modele = ModeleActe.objects.get(company=v.company, type=T.LIVRAISON)
        self.assertNotIn('titre', modele.surcharges)
        self.assertIn({'cle': 'paiement'}, modele.surcharges['articles'])
        # Un modèle enregistré avant cette règle : ignoré à la lecture.
        source.refresh_from_db()
        for surcharges in (modele.surcharges, source.surcharges):
            ModeleActe.objects.filter(pk=modele.pk).update(
                surcharges=surcharges)
            lu = contenu(autre)
            self.assertEqual((lu['titre'], article(lu, 'paiement')),
                             (titre, paiement))


class _ActeDuFil:
    """Un contrat émis, écrit en mémoire."""

    def __init__(self, statut=T.EMIS):
        self.pk, self.type, self.reference = 7, T.CONTRAT, 'CTR-1'
        self.company_id = self.chantier_id = 1
        self.chantier = SimpleNamespace(
            annule=False, client_id=None, garantie_installation_mois=12)
        self.version, self.statut, self.sans_montant = 1, statut, False
        self.emis_par = SimpleNamespace(
            pk=3, username='adam', get_full_name=lambda: 'Adam EXEMPLE')
        self.emis_le = timezone.make_aware(datetime(2026, 12, 4, 12))
        self.signe_le, self.signataire_nom = self.emis_le, 'Y. EXEMPLE'
        self.contenu, self.contenu_ar, self.preuve = {}, {}, {}
        self.mode_signature = 'papier'

    def save(self, update_fields=()):
        if not isinstance(self.version, int):  # F('version') + 1
            self.version = self.avant + 1
        self.avant = self.version

    def refresh_from_db(self, fields=None):
        pass


class HistoriqueDesGestesPurTests(SimpleTestCase):
    """ACTR44 — sans base : une ligne au chantier par geste, jamais deux."""

    AGENT = SimpleNamespace(pk=5, username='sara',
                            get_full_name=lambda: 'Sara EXEMPLE')

    def _lignes(self, geste, acte=None, panne=None):
        """``[(auteur, texte)]`` que ``geste(acte)`` pose au chantier."""
        acte = acte or _ActeDuFil()
        acte.avant = acte.version
        lignes = []

        def log_note(_chantier, user, body, cite=''):
            if panne:
                raise panne
            lignes.append((user, body))
        modele = mock.MagicMock()
        (modele.objects.select_for_update.return_value.select_related
         .return_value.get.return_value) = acte
        with mock.patch('django.db.transaction.atomic', nullcontext), \
                mock.patch('apps.documents.models.ActeContractuel', modele), \
                mock.patch.object(S, '_verrouiller', lambda a: a), \
                mock.patch.object(S, '_tracer'), \
                mock.patch.object(S, 'motif_refus_emission',
                                  lambda *_a: None), \
                mock.patch.object(S.K, 'construire_contenu',
                                  lambda *_a: {}), \
                mock.patch.object(S, 'deposer_pdfs', return_value=[]), \
                mock.patch.object(S, 'document_ged', return_value=None), \
                mock.patch.object(S, 'retirer_du_portail'), \
                mock.patch.object(S.E, 'vente_a_change', lambda *_a: True), \
                mock.patch('apps.installations.activity.log_note', log_note):
            geste(acte)
        return lignes

    def _une(self, geste, acte=None):
        lignes = self._lignes(geste, acte)
        self.assertEqual(len(lignes), 1, lignes)
        return lignes[0]

    def test_chaque_geste_pose_une_ligne_avec_son_auteur(self):
        nom, u = f'CTR-1 ({T.TITRES[T.CONTRAT]}, version ', self.AGENT
        cas = {
            'émis': (T.BROUILLON, lambda a: S.emettre(a, u), '1) émis.'),
            'rouvert': (T.EMIS, lambda a: S.rouvrir(a, u),
                        '1) rouvert, émis par Adam EXEMPLE le 4 décembre '
                        '2026.'),
            'signé rouvert': (T.SIGNE,
                              lambda a: S.rouvrir(a, u, passe_outre=True),
                              '1) rouvert, signé par Y. EXEMPLE le 4 décembre '
                              '2026.'),
            'régénéré': (T.EMIS, lambda a: S.regenerer(a, u),
                         '2) régénéré.'),
            'sur place': (T.EMIS, lambda a: S.signer_sur_place(
                a, signature_client=SIG, signataire_nom='Y. EXEMPLE', user=u),
                '1) signé sur place par Y. EXEMPLE.'),
            'papier': (T.EMIS, lambda a: S.marquer_signe_papier(
                a, signataire_nom='Y. EXEMPLE', user=u),
                '1) signé sur papier par Y. EXEMPLE.'),
        }
        for cle, (statut, geste, fin) in cas.items():
            with self.subTest(cle):
                self.assertEqual(self._une(geste, _ActeDuFil(statut)),
                                 (u, nom + fin))

    def _modifier(self, acte, surcharges, contrat=None):
        with mock.patch.object(S.G, 'valider_surcharges',
                               lambda _t, corps, _l: corps), \
                mock.patch.object(S.K, 'personnaliser', lambda *_a: {}), \
                mock.patch.object(S.K, 'garanties_du_contrat_changees',
                                  lambda *_a: True), \
                mock.patch.object(S.PO, 'est_directeur', lambda _u: True), \
                mock.patch.object(S, '_contrat_du_chantier',
                                  lambda _a: contrat), \
                mock.patch.object(S, '_porter_garanties_au_contrat'):
            S.modifier(acte, surcharges, self.AGENT, passe_outre=True)

    def test_modification_par_passe_outre(self):
        """Un acte émis est modifié et réémis, un acte signé rouvert ; la
        correction d'un brouillon ne dit rien."""
        nom = f'CTR-1 ({T.TITRES[T.CONTRAT]}, version '
        signe = ('1) rouvert, signé par Y. EXEMPLE le 4 décembre 2026.')
        for statut, fin in ((T.EMIS, '2) modifié et réémis.'),
                            (T.SIGNE, signe)):
            with self.subTest(statut):
                self.assertEqual(
                    self._une(lambda a: self._modifier(a, {}),
                              _ActeDuFil(statut)), (self.AGENT, nom + fin))
        self.assertEqual(self._lignes(lambda a: self._modifier(a, {}),
                                      _ActeDuFil(T.BROUILLON)), [])
        # Les durées du certificat, portées au contrat émis ou signé.
        for statut, fin in (
                (T.EMIS, '2) réémis avec les durées de garantie du '
                         'certificat.'), (T.SIGNE, signe)):
            contrat, certificat = _ActeDuFil(statut), _ActeDuFil(T.BROUILLON)
            contrat.avant, certificat.type = contrat.version, T.CLOTURE
            with self.subTest('garantie', statut=statut):
                self.assertEqual(self._une(
                    lambda a, c=contrat: self._modifier(
                        a, {'garanties': []}, c), certificat),
                    (self.AGENT, nom + fin))

    def test_reouverture_automatique_sans_auteur(self):
        auteur, texte = self._une(
            lambda a: S._rouvrir_si_perime(a, None, self.AGENT))
        self.assertIsNone(auteur)
        self.assertEqual(texte, (
            'CTR-1 (version 1) rouvert automatiquement : la vente a changé, '
            'émis par Adam EXEMPLE le 4 décembre 2026.'))

    def test_quitus_non_solde_dit_son_motif(self):
        acte = _ActeDuFil()
        acte.type = T.CLOTURE
        with mock.patch.object(S, '_remettre_en_brouillon') as remis, \
                mock.patch.object(S, '_modele_acte') as modele, \
                mock.patch.object(S.K, 'Lecture'), \
                mock.patch('django.db.transaction.atomic', nullcontext), \
                mock.patch.object(S, '_verrouiller', lambda a: a), \
                mock.patch.object(S, 'motif_refus_emission', lambda *_a: (
                    T.CODE_SOLDE_NON_REGLE, 'dû')):
            modele().objects.filter().first.return_value = acte
            S.rouvrir_quitus_non_solde(mock.Mock(annule=False))
        remis.assert_called_once_with(
            acte, motif="la vente n'est plus soldée")

    def test_une_panne_de_l_historique_ne_defait_rien(self):
        for geste, statut in ((lambda a: S.rouvrir(a, self.AGENT),
                               T.BROUILLON),
                              (lambda a: S.regenerer(a, self.AGENT), T.EMIS),
                              (lambda a: S._rouvrir_si_perime(a, None),
                               T.BROUILLON)):
            acte = _ActeDuFil()
            with self.subTest(statut), self.assertLogs(
                    'apps.documents.contrats.historique_chantier', 'WARNING'):
                self._lignes(geste, acte, panne=RuntimeError('panne'))
            self.assertEqual(acte.statut, statut)


class HistoriqueDesGestesTests(TestCase):
    """ACTR44 — par les routes : ce que l'historique du chantier garde."""

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)
        self.acte = self.v.acte(T.CONTRAT)
        self.depart = set(self.v.chantier.activites.values_list(
            'pk', flat=True))

    def _geste(self, geste, corps=None):
        with mock.patch.object(S, 'deposer_pdfs', return_value=[]):
            r = self.api.post(ACTE.format(self.acte.pk) + geste, corps or {},
                              format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))

    def _nouvelles(self):
        return list(self.v.chantier.activites.exclude(
            pk__in=self.depart).order_by('pk'))

    def test_chaque_geste_trace_au_chantier(self):
        signature = {'signature_client': SIG,
                     'signataire_nom': 'Youssef EXEMPLE', 'version': 3}
        for geste, corps in (('emettre/', None), ('rouvrir/', None),
                             ('emettre/', None), ('regenerer/', None),
                             ('signer/', signature)):
            self._geste(geste, corps)
        lignes = self._nouvelles()
        self.assertEqual(len(lignes), 5, [x.body for x in lignes])
        for ligne, attendu in zip(lignes, (
                'version 1) émis.',
                f'version 1) rouvert, émis par {self.v.user.username} le ',
                'version 2) émis.', 'version 3) régénéré.',
                'version 3) signé sur place par Youssef EXEMPLE.')):
            self.assertEqual(ligne.user_id, self.v.user.pk)
            self.assertIn(self.acte.reference, ligne.body)
            self.assertIn(attendu, ligne.body)

    def test_signe_sur_papier_trace_et_panne_sans_effet(self):
        self._geste('emettre/')
        with mock.patch('apps.installations.activity.log_note',
                        side_effect=RuntimeError('panne')):
            self._geste('regenerer/')
        self._geste('marquer-signe/', {
            'signataire_nom': 'Youssef EXEMPLE', 'version': 2})
        self.assertEqual(
            [x.body.split(') ', 1)[1] for x in self._nouvelles()],
            ['émis.', 'signé sur papier par Youssef EXEMPLE.'])
