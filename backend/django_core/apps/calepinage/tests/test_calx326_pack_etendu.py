"""CALX326 — le rapport d'étude, le plan de câblage et le rapport d'ombrage
ENTRENT dans le dossier technique.

Le Constat était vérifié : ``SPEC_PIECES`` figeait quatre pièces
(``services/pack_technique.py:50-55``) et le dossier réglementaire trois
(``services/reglementaire.py:348-352``) — le rapport d'étude (CALX297), le
plan de câblage (CALX310) et le rapport d'ombrage (CALX317), une fois
construits, restaient hors de TOUT dossier.

Deux niveaux d'essais, comme CAL181 (``test_cal181_pack.py``) et CALX309
(``test_calx309_pack_plans.py``) :

1. PUR, verrouille le CÂBLAGE — ``_rendus`` (fonction privée) doit déclarer
   un rendu pour CHACUN des SEPT codes de ``SPEC_PIECES``, en particulier les
   trois neufs.
2. PUR mais RÉEL sur le contrôle de pages — ``rendre_pieces`` avec un
   ``rendus`` EXPLICITE (mêmes fabriques PyMuPDF que CAL181) : un calepinage
   « simulé » (les trois rendus neufs sont disponibles) voit ses SEPT pièces
   entrer, la somme de pages étant celle que ``compter_pages`` annonce ; un
   calepinage « non simulé » (aucun des trois rendus neufs, exactement comme
   un refus de ``RapportRefuse``/``PlanCablageRefuse``/
   ``RapportOmbrageRefuse`` amont) produit EXACTEMENT le dossier d'avant la
   tâche, les trois pièces neuves sortant en SIGNALEMENT — jamais sautées en
   silence.

Run :
    python manage.py test apps.calepinage.tests.test_calx326_pack_etendu -v2
"""
from unittest import skipUnless

from django.test import SimpleTestCase, TestCase

from apps.calepinage.services import pack_technique
from apps.calepinage.services.pack_technique import SPEC_PIECES, _rendre_pieces
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

try:
    import fitz  # PyMuPDF
    _FITZ = True
except ImportError:  # pragma: no cover - dépend de l'environnement
    fitz = None
    _FITZ = False


def pdf_de(pages):
    """Un VRAI PDF de ``pages`` pages — même fabrique que CAL181/CALX309."""
    document = fitz.open()
    for _ in range(pages):
        document.new_page()
    octets = document.tobytes()
    document.close()
    return octets


class FauxCalepinage:
    pk = 41
    titre = 'Toiture atelier'
    layout_hash = 'a' * 64
    company = 'societe-essai'

    def __str__(self):
        return self.titre


PIECES_NEUVES = ('rapport_etude', 'plan_cablage', 'rapport_ombrage')
PIECES_D_AVANT = ('planche', 'note_calcul', 'plan_toiture', 'plan_masse')


class SpecPiecesEtenduesTest(SimpleTestCase):
    """``SPEC_PIECES`` déclare les trois pièces neuves, FACULTATIVES, sans
    perdre les quatre d'avant la tâche."""

    def test_les_trois_pieces_neuves_sont_declarees_facultatives(self):
        obligatoire_par_code = {code: obligatoire
                                for code, _l, obligatoire in SPEC_PIECES}
        for code in PIECES_NEUVES:
            self.assertIn(code, obligatoire_par_code)
            self.assertFalse(obligatoire_par_code[code],
                             '« %s » doit être facultative' % code)

    def test_les_quatre_pieces_d_avant_la_tache_restent_declarees(self):
        codes = {code for code, _l, _o in SPEC_PIECES}
        for code in PIECES_D_AVANT:
            self.assertIn(code, codes)

    def test_huit_pieces_au_total_aucune_perdue_aucune_dupliquee(self):
        # ACAL237 — + le plan de pose terrain (facultatif).
        codes = [code for code, _l, _o in SPEC_PIECES]
        self.assertEqual(len(codes), 8)
        self.assertEqual(len(set(codes)), 8)


class RendusDeclareLesSeptPiecesTest(SimpleTestCase):
    """Comme CALX309 (``RendusDeclareLesQuatrePiecesTest``) : ``_rendus``
    doit déclarer un rendu pour CHAQUE code de ``SPEC_PIECES`` — un écart y
    ramènerait la MÊME fuite silencieuse que le Constat de CALX309/CALX326
    documentait (une pièce déclarée sans rendu branché)."""

    def test_les_sept_codes_de_spec_pieces_ont_tous_un_rendu(self):
        rendus = pack_technique._rendus(FauxCalepinage(), 'societe-essai')
        codes_declares = {code for code, _l, _o in SPEC_PIECES}
        self.assertEqual(set(rendus), codes_declares)

    def test_les_trois_pieces_neuves_sont_branchees(self):
        rendus = pack_technique._rendus(FauxCalepinage(), 'societe-essai')
        for code in PIECES_NEUVES:
            self.assertIn(code, rendus)


class RapportRemisReutiliseTest(SimpleTestCase):
    """ACAL1322 — le rapport d'étude REMIS dont l'empreinte est à jour entre dans le
    pack tel quel : aucun second rendu (≈ 110 s) ; sinon, le rendu d'avant."""

    RANGE = b'%PDF-1.7 rapport remis'

    def _rapport(self, *, piece, sections=None, octets=RANGE):
        from unittest import mock

        from apps.calepinage.services.documents import versions_document

        rendu = mock.Mock(return_value=b'%PDF-1.7 rendu neuf')
        with mock.patch.object(versions_document, '_sections_du_document', return_value=sections), \
                mock.patch.object(versions_document, 'empreinte_courante', return_value='e' * 16), \
                mock.patch.object(versions_document, '_deja_remise', return_value=piece) as remise, \
                mock.patch('apps.records.storage.fetch_attachment', return_value=(octets, None)), \
                mock.patch('apps.calepinage.services.rapport.rendre_rapport', rendu):
            sortie = pack_technique._rendus(FauxCalepinage(), 'societe-essai')['rapport_etude']()
        return sortie, rendu, remise

    def test_rapport_remis_a_jour_reutilise_sans_second_rendu(self):
        from types import SimpleNamespace

        sortie, rendu, remise = self._rapport(piece=SimpleNamespace(file_key='k'))
        self.assertEqual(sortie, self.RANGE)
        rendu.assert_not_called()
        remise.assert_called_once()
        self.assertEqual(remise.call_args.args[1:], ('rapport_etude', 'fr', 'e' * 16))

    def test_sans_rapport_a_jour_le_rendu_d_avant(self):
        from types import SimpleNamespace

        for piece, sections, octets in ((None, None, self.RANGE),
                                        (SimpleNamespace(file_key='k'), ['site'], self.RANGE),
                                        (SimpleNamespace(file_key='k'), None, None)):
            sortie, rendu, _remise = self._rapport(piece=piece, sections=sections, octets=octets)
            self.assertEqual(sortie, b'%PDF-1.7 rendu neuf')
            rendu.assert_called_once()


@skipUnless(_FITZ, 'PyMuPDF absent de cet environnement')
class DossierEtenduSimuleOuPasTest(SimpleTestCase):
    """``rendre_pieces`` avec un ``rendus`` EXPLICITE — MÊME mécanique que
    CAL181 (contrôle de pages par ``compter_pages``), aucune base."""

    def setUp(self):
        self.calepinage = FauxCalepinage()
        # Les quatre pièces D'AVANT la tâche — toujours disponibles.
        self.rendus_avant = {
            'planche': lambda: pdf_de(1),
            'note_calcul': lambda: pdf_de(2),
            'plan_toiture': lambda: pdf_de(1),
            'plan_masse': lambda: pdf_de(1),
            # ACAL237 — le plan de pose terrain, rendu à sa place.
            'plan_pose': lambda: pdf_de(1),
        }

    def test_champ_au_sol_seul_le_plan_de_toiture_n_entre_pas(self):
        self.calepinage.roof_layout = {'zones': [], 'poseSurfaces': [
            {'id': 'champ-1', 'kind': 'sol', 'moduleWc': 550, 'engine': {'modules': 176}}]}
        pieces, signalements = _rendre_pieces(self.calepinage, company='societe-essai', rendus=self.rendus_avant)
        self.assertEqual([code for code, _l, _o, _p in pieces], ['planche', 'note_calcul', 'plan_masse', 'plan_pose'])
        self.assertNotIn('toiture', ' '.join(signalements))

    def test_calepinage_simule_les_trois_pieces_neuves_entrent(self):
        rendus = dict(self.rendus_avant,
                      rapport_etude=lambda: pdf_de(3),
                      plan_cablage=lambda: pdf_de(1),
                      rapport_ombrage=lambda: pdf_de(2))
        pieces, signalements = _rendre_pieces(self.calepinage,
                                              company='societe-essai',
                                              rendus=rendus)
        self.assertEqual(
            [code for code, _l, _o, _p in pieces],
            ['planche', 'note_calcul', 'plan_toiture', 'plan_masse',
             'plan_pose', 'rapport_etude', 'plan_cablage', 'rapport_ombrage'])
        # `pages` (posé par `rendre_pieces` via `compter_pages`, ARC11) doit
        # correspondre au VRAI comptage des octets rendus.
        for _code, _libelle, octets, pages in pieces:
            self.assertEqual(pack_technique.compter_pages(octets), pages)
        self.assertEqual(sum(pages for _c, _l, _o, pages in pieces), 12)
        self.assertEqual(signalements, [])

    def test_calepinage_non_simule_produit_le_dossier_d_avant_la_tache(self):
        # Aucun rendu pour les trois pièces neuves : la MÊME issue qu'un
        # calepinage sans résultat de moteur / sans chaîne publiée / sans
        # matrice d'ombrage — un refus amont AVALÉ en signalement, puisque
        # les trois sont FACULTATIVES.
        pieces, signalements = _rendre_pieces(self.calepinage,
                                              company='societe-essai',
                                              rendus=self.rendus_avant)
        self.assertEqual([code for code, _l, _o, _p in pieces],
                         list(PIECES_D_AVANT) + ['plan_pose'])
        self.assertEqual(sum(pages for _c, _l, _o, pages in pieces), 6)
        libelles_neufs = [libelle for code, libelle, _o in SPEC_PIECES
                          if code in PIECES_NEUVES]
        self.assertEqual(len(signalements), 3)
        for libelle in libelles_neufs:
            self.assertTrue(
                any(libelle in signalement for signalement in signalements),
                'pièce neuve « %s » sautée en silence' % libelle)


class RapportRemisEnBaseTest(TestCase):
    """ACAL1322 — la correspondance RÉELLE d'empreinte : un rapport d'étude remis
    pour le calepinage tel qu'il est (vraies lignes de pièce, vraie empreinte des
    entrées) entre dans le pack sans second rendu ; le toit modifié, le pack le
    rend de nouveau. Seul le magasin d'octets est remplacé par un dictionnaire."""

    def test_acal1322_rapport_remis_a_l_empreinte_du_jour_puis_toit_modifie(self):
        import copy
        from unittest import mock

        from apps.calepinage.services.documents.versions_document import (
            empreinte_courante, enregistrer_version_document,
        )
        from apps.calepinage.services.layout import enregistrer_layout

        from .acal_livrables_helpers import patch_materiel
        from .test_acal_remise_document import _societe

        societe, user, calepinage = _societe('acal1322')
        magasin = {}

        def ranger(fichier, **_options):
            cle = 'cle-%d' % (len(magasin) + 1)
            magasin[cle] = fichier.read()
            return {'file_key': cle, 'filename': fichier.name,
                    'size': len(magasin[cle]), 'mime': 'application/pdf'}, None

        remis = b'%PDF-1.7 rapport remis'
        rendu = mock.Mock(return_value=b'%PDF-1.7 rendu neuf')
        with patch_materiel(), \
                mock.patch('apps.records.storage.store_attachment', ranger), \
                mock.patch('apps.records.storage.fetch_attachment',
                           lambda cle: (magasin.get(cle), None)), \
                mock.patch('apps.calepinage.services.rapport.rendre_rapport', rendu):
            version = enregistrer_version_document(
                calepinage, code='rapport_etude', octets=remis, langue='fr', user=user,
                empreinte=empreinte_courante(calepinage, 'rapport_etude', 'fr'))
            self.assertFalse(version['deja_remise'])
            piece = pack_technique._rendus(calepinage, societe)['rapport_etude']
            self.assertEqual(piece(), remis)
            rendu.assert_not_called()

            layout = copy.deepcopy(calepinage.roof_layout)
            layout['zones'][0]['geometry']['count'] -= 1
            enregistrer_layout(calepinage, layout, user=user)
            calepinage.refresh_from_db()
            apres = pack_technique._rendus(calepinage, societe)['rapport_etude']
            self.assertEqual(apres(), b'%PDF-1.7 rendu neuf')
            rendu.assert_called_once()
