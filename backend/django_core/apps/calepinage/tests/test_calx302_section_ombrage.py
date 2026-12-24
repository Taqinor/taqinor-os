"""CALX302 — la section « Ombrage » et la porte ``POST image-document/``.

Ce qui est prouvé ici, en essais PURS (``unittest``, sans base) :

* ``images_document._decoder_fichier`` lit une data-URL base64, du base64
  nu, refuse un contenu vide/illisible — TOUJOURS en NOMMANT ``fichier`` ;
* ``images_document.deposer_image_document`` refuse un genre hors de
  l'énumération FERMÉE (``GENRES_IMAGE``) en le NOMMANT, AVANT tout accès
  disque/réseau (un calepinage factice avec un ``pk`` suffit : le refus de
  genre est le tout premier contrôle après celui du calepinage) ;
* ``images_document._valider_dimensions`` décode RÉELLEMENT une image
  (Pillow) — accepte un PNG minuscule valide, refuse un contenu illisible
  et une image hors bornes, toujours en nommant ``fichier`` ;
* ``services.rapport.ombrage.html_de_section`` — la table TOF/TSRF/accès
  solaire (CALX58), la matrice 12×24 et l'image, chacune omise EN LE DISANT
  quand sa donnée manque (les deux lectures hors ``resultat`` — roof_layout
  et l'image déposée — sont MONKEYPATCHÉES : aucune base, aucun MinIO) ;
* AUCUN montant (D5) : ni « prix », ni « cout », ni « marge » dans le rendu.

Ce qui exige l'ORM/DB (Attachment, MinIO, le viewset HTTP) est écrit mais
NON EXÉCUTÉ localement (``CalepinageDbTest`` — CI validera).

Run (essais purs) :
    cd backend/django_core
    python -m pytest apps/calepinage/tests/test_calx302_section_ombrage.py -q
"""
from __future__ import annotations

import base64
import io
import unittest
from unittest import mock

from apps.calepinage.services import images_document
from apps.calepinage.services.rapport import ombrage as section_ombrage
from apps.calepinage.models import Calepinage
from .test_api_liste import BaseApiCalepinage, url_detail

# ── Un PNG 20×20 RÉEL, produit avec Pillow (dépendance déjà pinnée) ────────
try:
    from PIL import Image
    _PILLOW_DISPONIBLE = True
except ImportError:  # pragma: no cover — Pillow est une dépendance pinnée
    _PILLOW_DISPONIBLE = False


def _png_valide(largeur=20, hauteur=20):
    tampon = io.BytesIO()
    Image.new('RGB', (largeur, hauteur), color=(10, 20, 30)).save(
        tampon, format='PNG')
    return tampon.getvalue()


class DecoderFichierTest(unittest.TestCase):
    def test_refuse_fichier_absent(self):
        for vide in (None, '', '   '):
            with self.assertRaises(images_document.ImageDocumentRefuse) \
                    as capture:
                images_document._decoder_fichier(vide)
            self.assertEqual(capture.exception.champ, 'fichier')

    def test_lit_une_data_url_base64(self):
        octets = b'contenu-image-simule'
        data_url = 'data:image/png;base64,%s' % base64.b64encode(
            octets).decode('ascii')
        lus, _nom = images_document._decoder_fichier(data_url)
        self.assertEqual(lus, octets)

    def test_lit_du_base64_nu(self):
        octets = b'autre-contenu'
        brut = base64.b64encode(octets).decode('ascii')
        lus, _nom = images_document._decoder_fichier(brut)
        self.assertEqual(lus, octets)

    def test_refuse_un_base64_invalide(self):
        with self.assertRaises(images_document.ImageDocumentRefuse) \
                as capture:
            images_document._decoder_fichier('***pas du base64***')
        self.assertEqual(capture.exception.champ, 'fichier')

    def test_refuse_une_data_url_sans_charge(self):
        with self.assertRaises(images_document.ImageDocumentRefuse) \
                as capture:
            images_document._decoder_fichier('data:image/png;base64,')
        self.assertEqual(capture.exception.champ, 'fichier')


class FauxCalepinage:
    """Un calepinage minimal — juste assez pour que le contrôle de genre
    (AVANT tout accès disque/réseau) puisse être testé sans base."""

    def __init__(self, pk=7, company=None):
        self.pk = pk
        self.company = company


class DeposerImageGenreTest(unittest.TestCase):
    def test_refuse_calepinage_non_enregistre(self):
        for factice in (None, FauxCalepinage(pk=None)):
            with self.assertRaises(images_document.ImageDocumentRefuse) \
                    as capture:
                images_document.deposer_image_document(
                    factice, genre='ombrage', fichier='data:x')
            self.assertEqual(capture.exception.champ, 'calepinage')

    def test_refuse_un_genre_hors_enumeration(self):
        with self.assertRaises(images_document.ImageDocumentRefuse) \
                as capture:
            images_document.deposer_image_document(
                FauxCalepinage(), genre='exploded_view', fichier='data:x')
        self.assertEqual(capture.exception.champ, 'genre')
        self.assertIn('exploded_view', str(capture.exception))
        for genre in images_document.GENRES_IMAGE:
            self.assertIn(genre, str(capture.exception))

    def test_un_seul_genre_admis_ombrage(self):
        # ACAL224 — sankey et plan3d n'avaient aucun lecteur : le diagramme
        # de pertes est rendu par le serveur ; seule la carte de chaleur se
        # dépose encore.
        self.assertEqual(images_document.GENRES_IMAGE, ('ombrage',))


@unittest.skipUnless(_PILLOW_DISPONIBLE, 'Pillow indisponible')
class ValiderDimensionsTest(unittest.TestCase):
    def test_accepte_un_png_valide(self):
        images_document._valider_dimensions(_png_valide())  # ne lève pas

    def test_refuse_un_contenu_illisible(self):
        with self.assertRaises(images_document.ImageDocumentRefuse) \
                as capture:
            images_document._valider_dimensions(b'ceci-n-est-pas-une-image')
        self.assertEqual(capture.exception.champ, 'fichier')
        self.assertIn('illisible', str(capture.exception).lower())

    def test_refuse_une_image_trop_petite(self):
        with self.assertRaises(images_document.ImageDocumentRefuse) \
                as capture:
            images_document._valider_dimensions(_png_valide(2, 2))
        self.assertEqual(capture.exception.champ, 'fichier')
        self.assertIn('petite', str(capture.exception).lower())

    def test_refuse_une_image_trop_grande(self):
        taille = images_document._TAILLE_MAX_COTE_PX + 10
        with self.assertRaises(images_document.ImageDocumentRefuse) \
                as capture:
            images_document._valider_dimensions(_png_valide(taille, 100))
        self.assertEqual(capture.exception.champ, 'fichier')
        self.assertIn('grande', str(capture.exception).lower())


# ── La section « Ombrage » — contexte FABRIQUÉ, roof_layout/image PATCHÉS ──

def _resultat(*, ombrage_par_pan=(), production_par_pan=()):
    return {
        'calepinage': 9,
        'ombrage': {'par_pan': list(ombrage_par_pan)},
        'production': {'par_pan': list(production_par_pan)},
    }


class HtmlDeSectionOmbrageTest(unittest.TestCase):
    def test_table_orientation_avec_tof_tsrf_et_motif_omission(self):
        contexte = {'resultat': _resultat(
            ombrage_par_pan=[
                {'pan': 'PAN-A', 'acces_solaire_moyen_pct': 96.5,
                 'motif_omission': ''},
                {'pan': 'PAN-B', 'acces_solaire_moyen_pct': 40.0,
                 'motif_omission': "Site PVGIS injoignable pour PAN-B."},
            ],
            production_par_pan=[
                {'pan': 'PAN-A', 'tof': 0.97, 'tsrf': 0.94},
                {'pan': 'PAN-B', 'tof': None, 'tsrf': None},
            ])}
        with mock.patch.object(section_ombrage, '_calepinage_et_roof_layout',
                               return_value=None):
            html = section_ombrage.html_de_section(contexte)

        self.assertIn('PAN-A', html)
        self.assertIn('PAN-B', html)
        self.assertIn('0,97', html)  # TOF de PAN-A, virgule française
        self.assertIn('Site PVGIS injoignable pour PAN-B.', html)
        self.assertNotIn('None', html)

    def test_sans_ombrage_par_pan_publie_une_mention(self):
        contexte = {'resultat': _resultat()}
        with mock.patch.object(section_ombrage, '_calepinage_et_roof_layout',
                               return_value=None):
            html = section_ombrage.html_de_section(contexte)
        self.assertIn('Aucun accès solaire par module mesuré', html)

    def test_champ_au_sol_la_section_ne_parle_pas_de_toit(self):
        class Champ:
            roof_layout = {'zones': [], 'poseSurfaces': [
                {'id': 'champ-1', 'kind': 'sol', 'moduleWc': 550, 'engine': {'modules': 176}}]}

        with mock.patch.object(section_ombrage, '_calepinage_et_roof_layout', return_value=Champ()), \
                mock.patch('apps.calepinage.services.rapport_ombrage.html_carte_de_chaleur', return_value=''):
            html = section_ombrage.html_de_section({'resultat': _resultat()})
        self.assertIn('publiés pour le champ au sol.', html)
        self.assertIn('aucune ombre n’a été tracée sur le champ au sol', html)
        self.assertNotIn('ce toit', html)

    def test_matrice_valide_imprimee_en_chiffres(self):
        matrice = [[0.5] * 24 for _ in range(12)]

        class FauxCalepinageAvecLayout:
            roof_layout = {'shading12x24': matrice}

        contexte = {'resultat': _resultat(
            ombrage_par_pan=[{'pan': 'PAN-A', 'acces_solaire_moyen_pct': 90.0,
                             'motif_omission': ''}])}
        with mock.patch.object(
                section_ombrage, '_calepinage_et_roof_layout',
                return_value=FauxCalepinageAvecLayout()):
            html = section_ombrage.html_de_section(contexte)
        self.assertIn('Matrice d’ombrage horaire', html)
        self.assertIn('0,5', html)
        self.assertNotIn('non disponible', html.lower())

    def test_matrice_absente_publie_une_mention(self):
        contexte = {'resultat': _resultat(
            ombrage_par_pan=[{'pan': 'PAN-A', 'acces_solaire_moyen_pct': 90.0,
                             'motif_omission': ''}])}
        with mock.patch.object(section_ombrage, '_calepinage_et_roof_layout',
                               return_value=None):
            html = section_ombrage.html_de_section(contexte)
        self.assertIn('non disponible', html.lower())

    def test_image_absente_publie_une_mention(self):
        contexte = {'resultat': _resultat(
            ombrage_par_pan=[{'pan': 'PAN-A', 'acces_solaire_moyen_pct': 90.0,
                             'motif_omission': ''}])}
        with mock.patch.object(section_ombrage, '_calepinage_et_roof_layout',
                               return_value=None):
            html = section_ombrage.html_de_section(contexte)
        self.assertIn('Aucune carte de chaleur déposée', html)

    def test_aucun_montant_dans_la_section(self):
        matrice = [[0.5] * 24 for _ in range(12)]

        class FauxCalepinageAvecLayout:
            roof_layout = {'shading12x24': matrice}

        contexte = {'resultat': _resultat(
            ombrage_par_pan=[{'pan': 'PAN-A', 'acces_solaire_moyen_pct': 90.0,
                             'motif_omission': ''}],
            production_par_pan=[{'pan': 'PAN-A', 'tof': 0.9, 'tsrf': 0.8}])}
        with mock.patch.object(
                section_ombrage, '_calepinage_et_roof_layout',
                return_value=FauxCalepinageAvecLayout()):
            html = section_ombrage.html_de_section(contexte)
        bas = html.lower()
        for mot in ('prix', 'cout', 'coût', 'marge'):
            self.assertNotIn(mot, bas)

    # ACAL462 — les deux bornes d'ombrage électrique des chaînes.
    def _contexte_bornes(self, etape, *, pans=1):
        resultat = _resultat(ombrage_par_pan=[
            {'pan': 'PAN-%d' % rang, 'acces_solaire_moyen_pct': 90.0,
             'motif_omission': ''} for rang in range(pans)])
        resultat['cascade'] = {'etapes': [dict(etape, etape='mismatch_ombrage')]}
        return {'resultat': resultat}

    def _html(self, contexte):
        with mock.patch.object(section_ombrage, '_calepinage_et_roof_layout',
                               return_value=None):
            return section_ombrage.html_de_section(contexte)

    def _etape_reelle(self):
        """L'étape CALX168 sur trois modules à 1,0 / 1,0 / 0,5, seuil 0,6."""
        from apps.calepinage.tests.test_calx168_mismatch_ombrage import (
            SEUIL, SERIE, contexte_de)
        from apps.calepinage.services.etapes import mismatch_ombrage

        contexte = contexte_de([1.0, 1.0, 0.5], seuil=dict(SEUIL, valeur=0.6))
        return mismatch_ombrage.appliquer(SERIE, contexte)[1]

    def test_bornes_imprimees_pour_un_pan(self):
        html = self._html(self._contexte_bornes(self._etape_reelle()))
        self.assertIn('Ombrage électrique des chaînes', html)
        self.assertIn('33,333', html)   # borne basse, retenue
        self.assertIn('50,0', html)     # borne haute (servie 50.0)
        self.assertIn('20,0', html)     # écart des deux excédents
        self.assertIn('module', html)
        self.assertIn('0,6', html)      # seuil de dérivation
        self.assertIn('Réglage société d', html)  # sa source

    def test_etape_omise_dit_non_calcule_sans_chiffre(self):
        etape = {'motif_omission': 'Aucun seuil saisi.', 'entree': None}
        html = self._html(self._contexte_bornes(etape))
        self.assertIn('non calculé : Aucun seuil saisi.', html)
        self.assertNotIn('33,333', html)

    def test_plusieurs_pans_ne_publient_aucun_chiffre(self):
        html = self._html(self._contexte_bornes(self._etape_reelle(), pans=2))
        self.assertIn('bornes par pan non publiées', html)
        self.assertNotIn('33,333', html)

    def test_la_borne_retenue_est_la_basse_pas_la_haute(self):
        html = self._html(self._contexte_bornes(self._etape_reelle()))
        self.assertLess(html.index('33,333'), html.index('50,0'))

    # ACAL461/ACAL467 — ce que la chaîne lit du document, pan par pan.
    def _html_layout(self, roof_layout):
        class FauxCalepinageAvecLayout:
            pass
        FauxCalepinageAvecLayout.roof_layout = roof_layout
        contexte = {'resultat': _resultat(ombrage_par_pan=[
            {'pan': 'PAN-A', 'acces_solaire_moyen_pct': 90.0,
             'motif_omission': ''}])}
        with mock.patch.object(
                section_ombrage, '_calepinage_et_roof_layout',
                return_value=FauxCalepinageAvecLayout()):
            from apps.calepinage.services import rapport_ombrage
            with mock.patch.object(rapport_ombrage, 'html_carte_de_chaleur',
                                   return_value=''):
                return section_ombrage.html_de_section(contexte)

    def test_facteur_de_ciel_et_table_lus_par_pan(self):
        table = {'azimutsDeg': [90, 180, 270], 'hauteursDeg': [10, 40],
                 'facteurs': [[1, 0, 1], [1, 1, 1]]}
        html = self._html_layout({'zones': [
            {'id': 'z1', 'label': 'Sud', 'geometry': {
                'skyViewFactor': {'facteur': 0.87,
                                  'methode': {'horizon': False}},
                'shadeTable': table}},
            {'id': 'z2', 'label': 'Est', 'geometry': {
                'shadeTable': {'azimutsDeg': [90], 'hauteursDeg': [10],
                               'facteurs': [[2]]}}},
            {'id': 'z3', 'label': 'Ouest', 'geometry': {}},
        ]})
        self.assertIn('Ombrage du diffus et du direct par pan', html)
        self.assertIn('0,87', html)  # le facteur tel que le document le porte
        self.assertIn('lue : 2 hauteurs × 3 azimuts', html)
        self.assertIn('illisible — la matrice 12 × 24 sert', html)  # facteur 2
        self.assertIn('non relevé', html)
        self.assertNotIn('Ouest', html)  # pan sans aucun des deux blocs

    def test_horizon_inclus_dit_non_applique(self):
        html = self._html_layout({'zones': [{'id': 'z1', 'geometry': {
            'skyViewFactor': {'facteur': 0.9, 'methode': {'horizon': True}}}}]})
        self.assertIn('0,9 — inclut l’horizon, non appliqué', html)
        self.assertIn('absente — la matrice 12 × 24 sert', html)

    def test_aucun_bloc_aucun_paragraphe(self):
        html = self._html_layout({'zones': [{'id': 'z1', 'geometry': {}}]})
        self.assertNotIn('Ombrage du diffus et du direct par pan', html)


# ── ORM/DB/MinIO/HTTP — exécutés par le job backend-tests (MinIO présent) ──


def _data_uri_png():
    return 'data:image/png;base64,' + base64.b64encode(
        _png_valide()).decode('ascii')


class CalepinageApiTest(BaseApiCalepinage):
    """``POST image-document/`` : dépôt réel en ``records.Attachment``."""

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa',
            roof_layout={'zones': []})
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=7, titre='Chez la voisine')

    def _url(self, calepinage):
        return f'{url_detail(calepinage.pk)}image-document/'

    def test_depot_reussi_apparait_dans_l_inventaire(self):
        reponse = self.api.post(
            self._url(self.calepinage),
            {'genre': 'ombrage', 'fichier': _data_uri_png()}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(reponse.data['genre'], 'ombrage')
        self.assertTrue(reponse.data['ok'])
        inventaire = self.api.get(
            f'{url_detail(self.calepinage.pk)}documents/')
        self.assertEqual(inventaire.status_code, 200)
        self.assertEqual(inventaire.data['images'][0]['genre'], 'ombrage')

    def test_depot_autre_societe_404(self):
        reponse = self.api.post(
            self._url(self.etranger),
            {'genre': 'ombrage', 'fichier': _data_uri_png()}, format='json')
        self.assertEqual(reponse.status_code, 404)

    def test_genre_inconnu_400(self):
        reponse = self.api.post(
            self._url(self.calepinage),
            {'genre': 'inconnu', 'fichier': _data_uri_png()}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('genre', reponse.data)

    def test_image_deposee_publiee_en_img_sur_la_chaine_reelle(self):
        """ACAL224 — déposée pour la conception COURANTE : la section du
        rapport d'étude l'embarque (dépôt HTTP réel, MinIO réel)."""
        reponse = self.api.post(
            self._url(self.calepinage),
            {'genre': 'ombrage', 'fichier': _data_uri_png()}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertFalse(reponse.data['perimee'])
        html = section_ombrage.html_de_section(
            {'resultat': {'calepinage': self.calepinage.pk},
             'company_id': self.calepinage.company_id})
        self.assertIn('<img class="ombrage-image"', html)
        self.assertIn('data:image/png;base64,', html)

    def test_format_refuse_409_champ_fichier(self):
        # ERR-ENF11-FUZZ-CALEPINAGE — la chaîne data-URL est conforme au schéma
        # JSON ; c'est le CONTENU (pas une image) que seul le serveur juge : 409.
        illisible = 'data:image/png;base64,' + base64.b64encode(
            b'ceci n est pas une image').decode('ascii')
        reponse = self.api.post(
            self._url(self.calepinage),
            {'genre': 'ombrage', 'fichier': illisible}, format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('fichier', reponse.data)

    def test_corps_non_objet_ou_genre_non_texte_400_jamais_500(self):
        """api-fuzz-full 24/10 : un scalaire JSON en corps (``2.2e-313``) ou
        un ``genre`` qui n'est pas un texte levait ``AttributeError`` (500)."""
        for corps in (2.2250738585e-313, [], 'texte',
                      {'genre': 5, 'fichier': _data_uri_png()},
                      {'genre': ['ombrage'], 'fichier': _data_uri_png()}):
            with self.subTest(corps=corps):
                reponse = self.api.post(
                    self._url(self.calepinage), corps, format='json')
                self.assertEqual(reponse.status_code, 400, reponse.content)

    def test_fichier_json_vide_reste_400(self):
        reponse = self.api.post(
            self._url(self.calepinage),
            {'genre': 'ombrage', 'fichier': ''}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('fichier', reponse.data)
