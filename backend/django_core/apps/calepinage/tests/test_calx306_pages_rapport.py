"""CALX306 — sommaire, pagination et compte de pages du rapport d'étude.

Ce qui est prouvé SANS rendu réel (structure pure — ``html_du_sommaire``) :

* une section OMISE (retirée par la société, CALX307 — absente de
  ``rapport['sections']``) n'apparaît jamais au sommaire, même si ``pages``
  publie encore un compte pour son code (donnée orpheline) ;
* une section dont ``pages`` ne publie AUCUN compte (rendu manquant) est
  également absente — jamais un numéro de page inventé ;
* AUCUN numéro de page imprimé ne dépasse le total publié
  (``sum(pages.values())``) — une propriété arithmétique, vérifiée sur
  plusieurs répartitions de pages ;
* la première section retenue démarre à la page qui suit la garde ET le
  sommaire lui-même (``pages['garde'] + pages['sommaire'] + 1``) ;
* la garde n'a pas sa propre ligne dans le sommaire ;
* sans section retenue, le sommaire est vide (aucune table).

Ce qui exige un rendu RÉEL (WeasyPrint + PyMuPDF), étiqueté ``pdf`` (hors du
palier CI — routeur M4) :

* le total de pages du PDF rendu (``html_de_rapport_pagine``) est EXACTEMENT
  la somme publiée par ``pages_attendues`` ;
* le sommaire (page 2, juste après la garde) référence une page présente
  dans le document rendu.

Run (structure, pur, sans WeasyPrint) :
    cd backend/django_core
    python -m pytest apps/calepinage/tests/test_calx306_pages_rapport.py -q

Run (avec rendu réel, image prod dotée de WeasyPrint) :
    python manage.py test apps.calepinage.tests.test_calx306_pages_rapport -v2
"""
import contextlib
import importlib
import copy
import json
import pathlib
import re
import unittest
from types import SimpleNamespace

from unittest import mock

from django.test import tag

from apps.calepinage.services.rapport.mise_en_page import (
    _html_du_sommaire, _pages_attendues,
)

from apps.calepinage.services.rapport import mise_en_page as mise_en_page_module

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]


def _charger(nom):
    return json.loads((RACINE_APP / 'contract_samples' / nom)
                      .read_text(encoding='utf-8'))


def _rapport(sections, langue='fr'):
    return {'sections': sections, 'langue': langue}


SECTIONS = [
    {'code': 'garde', 'titre': 'Page de garde'},
    {'code': 'site_meteo', 'titre': 'Site et source météo'},
    {'code': 'systeme', 'titre': 'Système'},
    {'code': 'production', 'titre': 'Production'},
]


class CompteSansEcritureDePdfTest(unittest.TestCase):
    """``_pages_attendues`` met en page, n'écrit jamais de PDF, et ne compte
    qu'UNE fois un bloc identique (rendu simulé : aucun WeasyPrint requis)."""

    def _compter(self, sections, html_par_code):
        rapport = {'sections': sections, 'langue': 'fr'}
        appels = []

        def compter(html):
            appels.append(html)
            return 2

        rap = 'apps.calepinage.services.rapport.'
        mise_en_page_module._vider_memoire_des_pages()
        self.addCleanup(mise_en_page_module._vider_memoire_des_pages)
        with contextlib.ExitStack() as pile:
            pile.enter_context(mock.patch(
                'core.pdf.compter_pages_html', side_effect=compter))
            ecriture = pile.enter_context(mock.patch('core.pdf.render_pdf'))
            pile.enter_context(mock.patch(
                rap + '_html_section',
                side_effect=lambda r, s: html_par_code[s['code']]))
            pile.enter_context(mock.patch(
                rap + 'feuille_de_section', return_value=''))
            pile.enter_context(mock.patch.object(
                mise_en_page_module, '_html_autonome',
                side_effect=lambda r, corps, **k: corps))
            pile.enter_context(mock.patch.object(
                mise_en_page_module, '_corps_garde', return_value='GARDE'))
            pages = _pages_attendues(rapport)
        return pages, appels, ecriture

    def test_aucune_ecriture_de_pdf(self):
        pages, appels, ecriture = self._compter(
            SECTIONS, {'site_meteo': 'A', 'systeme': 'B', 'production': 'C'})
        ecriture.assert_not_called()
        self.assertEqual(set(pages), {'garde', 'sommaire', 'site_meteo',
                                      'systeme', 'production'})
        # garde + sommaire + 3 sections distinctes = 5 mises en page.
        self.assertEqual(len(appels), 5)

    def test_un_bloc_identique_n_est_compte_qu_une_fois(self):
        pages, appels, _ = self._compter(
            SECTIONS, {'site_meteo': 'A', 'systeme': 'A', 'production': 'C'})
        self.assertEqual(pages['site_meteo'], pages['systeme'])
        self.assertEqual(appels.count('A'), 1)
        self.assertEqual(len(appels), 4)


class SectionOmiseTest(unittest.TestCase):
    def test_une_section_retiree_n_apparait_pas_meme_avec_un_compte_orphelin(
            self):
        # 'systeme' est RETIRÉE de rapport['sections'] (CALX307), mais
        # ``pages`` publie quand même un compte orphelin pour son code.
        sections = [s for s in SECTIONS if s['code'] != 'systeme']
        pages = {'garde': 1, 'sommaire': 1, 'site_meteo': 2,
                 'systeme': 3, 'production': 2}
        html = _html_du_sommaire(_rapport(sections), pages)
        self.assertNotIn('Système', html)
        self.assertIn('Site et source météo', html)
        self.assertIn('Production', html)


class SectionSansCompteTest(unittest.TestCase):
    def test_une_section_sans_rendu_n_a_pas_de_numero_invente(self):
        # 'systeme' et 'production' n'ont PAS de compte publié : leur rendu
        # a manqué — elles ne paraissent pas avec un numéro deviné.
        pages = {'garde': 1, 'sommaire': 1, 'site_meteo': 2}
        html = _html_du_sommaire(_rapport(SECTIONS), pages)
        self.assertIn('Site et source météo', html)
        self.assertNotIn('Système', html)
        self.assertNotIn('Production', html)


class ArithmetiqueDesNumerosTest(unittest.TestCase):
    def test_aucun_numero_ne_depasse_le_total_publie(self):
        for pages in (
                {'garde': 1, 'sommaire': 1, 'site_meteo': 2, 'systeme': 1,
                 'production': 4},
                {'garde': 2, 'sommaire': 3, 'site_meteo': 1, 'systeme': 5,
                 'production': 1},
                {'garde': 1, 'sommaire': 1, 'site_meteo': 1},
        ):
            with self.subTest(pages=pages):
                html = _html_du_sommaire(_rapport(SECTIONS), pages)
                total = sum(pages.values())
                brutes = re.findall(r'<td>(\d+)</td>', html)
                numeros = [int(n) for n in brutes]
                self.assertTrue(numeros, 'aucun numéro imprimé')
                self.assertTrue(all(n <= total for n in numeros),
                                (numeros, total))

    def test_la_premiere_section_retenue_demarre_apres_garde_et_sommaire(
            self):
        pages = {'garde': 1, 'sommaire': 1, 'site_meteo': 2, 'systeme': 1,
                 'production': 4}
        html = _html_du_sommaire(_rapport(SECTIONS), pages)
        premiere = int(re.search(r'<td>(\d+)</td>', html).group(1))
        self.assertEqual(premiere, pages['garde'] + pages['sommaire'] + 1)

    def test_un_sommaire_de_deux_pages_decale_aussi_la_premiere_section(
            self):
        pages = {'garde': 1, 'sommaire': 2, 'site_meteo': 2, 'systeme': 1,
                 'production': 4}
        html = _html_du_sommaire(_rapport(SECTIONS), pages)
        premiere = int(re.search(r'<td>(\d+)</td>', html).group(1))
        self.assertEqual(premiere, 4)  # 1 (garde) + 2 (sommaire) + 1

    def test_les_numeros_cumulent_le_compte_des_sections_precedentes(self):
        pages = {'garde': 1, 'sommaire': 1, 'site_meteo': 2, 'systeme': 1,
                 'production': 4}
        html = _html_du_sommaire(_rapport(SECTIONS), pages)
        numeros = [int(n) for n in re.findall(r'<td>(\d+)</td>', html)]
        # site_meteo (3), systeme (3+2=5), production (5+1=6).
        self.assertEqual(numeros, [3, 5, 6])


class GardeEtVideTest(unittest.TestCase):
    def test_la_garde_n_a_pas_sa_propre_ligne(self):
        pages = {'garde': 1, 'sommaire': 1, 'site_meteo': 2}
        html = _html_du_sommaire(_rapport(SECTIONS), pages)
        self.assertNotIn('Page de garde', html)

    def test_sans_aucune_section_retenue_le_sommaire_est_vide(self):
        html = _html_du_sommaire(_rapport([SECTIONS[0]]), {'garde': 1})
        self.assertEqual(html, '')


def _pdf_de(pages, marque):
    import fitz

    document = fitz.open()
    for numero in range(pages):
        document.new_page().insert_text((72, 72), '%s %d' % (marque, numero))
    try:
        return document.tobytes()
    finally:
        document.close()


def _textes(octets):
    import fitz

    document = fitz.open(stream=octets, filetype='pdf')
    try:
        return [page.get_text() for page in document]
    finally:
        document.close()


class TotalApresJonctionTest(unittest.TestCase):
    """R3-18 — « page X / N » compte le document REMIS, schéma joint compris.
    Le rendu est injecté (``render_pdf`` simulé) : aucun WeasyPrint requis."""

    # PyMuPDF est une dépendance ÉPINGLÉE (requirements.txt) : aucun saut
    # d'environnement ici (garde ENF23) — le test lit le PDF avec ``fitz``.

    def test_le_compteur_du_gabarit_est_remplace_par_le_vrai_total(self):
        from apps.calepinage.services.rapport import _html_avec_total_de_pages

        html = ('<style>@page{@bottom-right{content:"p " counter(page) '
                '" / " counter(pages);}}</style>')
        self.assertNotIn('counter(pages)', _html_avec_total_de_pages(html, 21))
        self.assertIn('" / " "21"', _html_avec_total_de_pages(html, 21))

    def test_une_jonction_rerend_le_corps_avec_le_total_du_document(self):
        from unittest import mock

        from apps.calepinage.services.rapport import _total_apres_jonction

        corps, schema = _pdf_de(2, 'corps'), _pdf_de(1, 'schema')
        from apps.calepinage.services.rapport.systeme import (
            fusionner_octets_pdf,
        )
        joints = fusionner_octets_pdf([corps, schema])
        vus = []

        def faux_rendu(*, html, company=None):
            vus.append(html)
            return _pdf_de(2, 'neuf')

        with mock.patch('core.pdf.render_pdf', faux_rendu):
            octets = _total_apres_jonction(
                '<x>counter(pages)</x>', corps, joints, company=None)
        self.assertEqual(vus, ['<x>"3"</x>'])
        textes = _textes(octets)
        self.assertEqual(len(textes), 3)
        self.assertIn('neuf 0', textes[0])
        self.assertIn('neuf 1', textes[1])
        self.assertIn('schema 0', textes[2])

    def test_sans_jonction_le_document_reste_inchange(self):
        from unittest import mock

        from apps.calepinage.services.rapport import _total_apres_jonction

        corps = _pdf_de(2, 'corps')
        with mock.patch('core.pdf.render_pdf',
                        side_effect=AssertionError('re-rendu inutile')):
            self.assertIs(_total_apres_jonction('<x/>', corps, corps,
                                                company=None), corps)


class MisesEnPageDuRapportTest(unittest.TestCase):
    """ACAL1307 — le rapport joint (corps + schéma) ne met son corps en page
    qu'UNE fois, et chaque bloc au plus une fois. Rendus simulés (aucun
    WeasyPrint) : un nombre de rendus qui remonte se voit ici."""

    def setUp(self):
        # ``services.electrique`` d'abord : ``devis_retenu`` importé seul
        # (``est_pompage``) tourne en rond avec lui quand ce module est lancé
        # isolément (cycle antérieur à ce test).
        importlib.import_module('apps.calepinage.services.electrique')
        mise_en_page_module._vider_memoire_des_pages()
        self.addCleanup(mise_en_page_module._vider_memoire_des_pages)
        self.rendus, self.comptes = [], []
        self.pages_du_corps = None  # None : le corps a les pages prévues

    def _options(self):
        resultat = _charger('calepinage_resultat.json')['exemple']
        return dict(resultat=copy.deepcopy(resultat), site={}, identite={},
                    styles={}, photos=[])

    def _faux_rendu(self, *, html, company=None):
        self.rendus.append(html)
        total = re.search(r'" / " "(\d+)"', html)
        pages = self.pages_du_corps or (int(total.group(1)) - 1 if total
                                        else 2)
        return _pdf_de(pages, 'corps')

    def _faux_compte(self, html):
        self.comptes.append(html)
        return 1

    def _rendre(self):
        from apps.calepinage.services.rapport import rendre_rapport

        nu = SimpleNamespace(company=None, client_id=None, lead_id=None,
                             titre='Villa Anfa', resultat=None, pk=None)
        rap = 'apps.calepinage.services.rapport.'
        with contextlib.ExitStack() as pile:
            pile.enter_context(mock.patch('core.pdf.render_pdf',
                                          self._faux_rendu))
            pile.enter_context(mock.patch('core.pdf.compter_pages_html',
                                          self._faux_compte))
            pile.enter_context(mock.patch(
                rap + '_schema_du_calepinage', return_value={'svg': '<svg/>'}))
            pile.enter_context(mock.patch(
                rap + 'electrique.bloc_schema_unifilaire',
                lambda calepinage, company=None, schema=None:
                    (_pdf_de(1, 'schema'), None)))
            return _textes(rendre_rapport(nu, **self._options()))

    def _sections(self):
        from apps.calepinage.services.rapport import construire_rapport

        nu = SimpleNamespace(company=None, client_id=None, lead_id=None,
                             titre='Villa Anfa', resultat=None, pk=None)
        return construire_rapport(nu, **self._options())['sections']

    def test_le_corps_joint_n_est_mis_en_page_qu_une_fois(self):
        textes = self._rendre()
        # Un seul rendu du corps (avant : un rendu natif, puis un second rendu
        # complet pour corriger « page X / N » après la jonction du schéma).
        self.assertEqual(len(self.rendus), 1)
        self.assertNotIn('counter(pages)', self.rendus[0])
        total = int(re.search(r'" / " "(\d+)"', self.rendus[0]).group(1))
        self.assertEqual(len(textes), total)  # le total compte le schéma
        self.assertIn('schema 0', textes[-1])
        # Chaque bloc (garde, sommaire, sections) au plus une fois.
        self.assertLessEqual(len(self.comptes), len(self._sections()) + 1)

    def test_un_second_rendu_ne_recompte_aucun_bloc(self):
        premier = self._rendre()
        comptes = len(self.comptes)
        self.assertEqual(self._rendre(), premier)
        self.assertEqual(len(self.comptes), comptes)  # mémoire par empreinte
        self.assertEqual(len(self.rendus), 2)

    def test_un_corps_plus_long_que_prevu_reprend_le_total_reel(self):
        self.pages_du_corps = 5  # ≠ la somme publiée par le sommaire
        textes = self._rendre()
        # rendu prévu (écarté), rendu natif, rendu au vrai total : 5 + schéma.
        self.assertEqual(len(self.rendus), 3)
        self.assertIn('counter(pages)', self.rendus[1])
        self.assertIn('" / " "6"', self.rendus[2])
        self.assertEqual(len(textes), 6)


@tag('pdf')
class RenduReelPaginationTest(unittest.TestCase):
    """WeasyPrint + PyMuPDF réels — étiqueté ``pdf`` (hors du palier CI)."""

    def setUp(self):
        try:
            importlib.import_module('fitz')
            importlib.import_module('weasyprint')
        except Exception:  # bibliothèques natives absentes
            self.skipTest('WeasyPrint ou PyMuPDF indisponible sur ce poste')

    def _rapport_construit(self):
        from apps.calepinage.services.rapport import construire_rapport

        resultat = _charger('calepinage_resultat.json')['exemple']
        nu = SimpleNamespace(company=None, client_id=None, lead_id=None,
                             titre='Villa Anfa', resultat=None, pk=None)
        return construire_rapport(
            nu, resultat=copy.deepcopy(resultat), site={}, identite={},
            styles={})

    def test_le_total_de_pages_egale_la_somme_publiee(self):
        from apps.calepinage.services.pack_technique import compter_pages
        from apps.calepinage.services.rapport.mise_en_page import (
            html_de_rapport_pagine, _pages_attendues,
        )
        from core.pdf import render_pdf

        rapport = self._rapport_construit()
        pages = _pages_attendues(rapport)
        octets = render_pdf(html=html_de_rapport_pagine(rapport))
        self.assertEqual(compter_pages(octets), sum(pages.values()))


class PagesDixOnzeTest(unittest.TestCase):
    """ACAL1635 — « où va l'énergie » : chaque poste porte le motif de SA
    grandeur, aucune ligne de texte ne dépasse son bloc, le schéma et la table
    de la cascade tiennent dans la largeur de la page."""

    MOTIF_HORIZON = 'Aucun profil d horizon joint au document.'
    MOTIF_OMBRAGE = 'Aucune matrice d ombrage proche publiée pour ce pan ' * 3

    def _svg(self):
        from apps.calepinage.services.diagramme_energie import svg_d_energie

        poste = {'poste': 'ombres_proches', 'libelle': 'Ombres proches',
                 'statut': 'non_compte', 'perte_kwh': None, 'etapes': [
                     {'etape': 'horizon', 'motif_omission': self.MOTIF_HORIZON},
                     {'etape': 'ombrage_proche',
                      'motif_omission': self.MOTIF_OMBRAGE.strip()}]}
        return svg_d_energie({'cascade': {'postes_lisibles': {
            'depart_kwh': 6380.0, 'arrivee_kwh': 5000.0, 'postes': [poste]}}})

    def test_ombres_proches_porte_le_motif_de_l_ombrage_proche(self):
        texte = re.sub(r'<[^>]+>', '\n', self._svg())
        self.assertIn('Aucune matrice d ombrage proche', texte)
        self.assertNotIn(self.MOTIF_HORIZON, texte)

    def test_aucune_ligne_ne_depasse_son_bloc(self):
        from apps.calepinage.services.diagramme_energie import CARACTERES_LIGNE

        lignes = re.findall(r'<text [^>]*>([^<]*)</text>', self._svg())
        self.assertGreater(len(lignes), 4)  # le long motif est réparti
        for ligne in lignes:
            self.assertLessEqual(len(ligne), CARACTERES_LIGNE + len(' kWh'), ligne)
        self.assertIn('6 380 kWh', self._svg())

    def test_schema_et_table_tiennent_dans_la_page(self):
        from apps.calepinage.services.rapport.pertes import CSS_SECTION

        self.assertIn('.diagramme-energie svg{display:block;width:100%', CSS_SECTION)
        self.assertIn('overflow-wrap:anywhere', CSS_SECTION)


class PertesNonRenseigneesEnMotsTest(unittest.TestCase):
    """ACAL1928 — pages 3 et 12 et écran : aucun code de poste (« ohmique_dc »)
    ni chemin pointé (« electrique_societe.seuil_bas_dc_ac ») n'est imprimé ;
    la donnée stockée, relue par ``a_renseigner``, ne change pas. Mutant :
    formater les codes bruts ⇒ échec."""

    POSTES = 'salissure, lid, ohmique_dc, ohmique_ac, qualite_module, indisponibilite'

    def _motif(self):
        from apps.calepinage.services.chaine_pertes import MOTIF_SOCLE_MANQUANT

        return MOTIF_SOCLE_MANQUANT.format(postes=self.POSTES)

    def _sans_code(self, texte):
        self.assertIn('LID (première exposition)', texte)
        self.assertIn('pertes ohmiques DC', texte)
        for code in ('ohmique_dc', 'qualite_module', 'indisponibilite,', ' lid,'):
            self.assertNotIn(code, texte)

    def test_page_de_synthese_et_production(self):
        from apps.calepinage.services.rapport.production import texte_non_publie
        from apps.calepinage.services.rapport.synthese import _valeur

        self._sans_code(_valeur(None, self._motif()))
        total = {'p75_kwh_motif': self._motif(), 'p50_kwh': 1000.0,
                 'portee': 'borne_haute', 'mention': 'borne haute'}
        with mock.patch('apps.calepinage.services.rapport.production._resultat_incomplet',
                        return_value=True):
            self._sans_code(texte_non_publie(total, 'p75_kwh'))

    def test_ecran_production_sans_chemin_pointe_stocke_intact(self):
        from apps.calepinage.services.rapport.champs_lisibles import avec_motifs_lisibles

        stocke = {'production': {'total': {
            'p75_kwh_motif': self._motif(),
            'performance_ratio_motif': ('Réglages à saisir : electrique_societe.'
                                        'seuil_bas_dc_ac')}}}
        avant = copy.deepcopy(stocke)
        total = avec_motifs_lisibles(stocke)['production']['total']
        self._sans_code(total['p75_kwh_motif'])
        self.assertNotIn('electrique_societe.', total['performance_ratio_motif'])
        self.assertEqual(stocke, avant)

    def test_ecran_socle_manquant_en_libelles_stocke_intact(self):
        """ACAL1928 — la liste ``socle_manquant`` SERVIE à l'écran (onglet
        Pertes, Production incomplète) nomme les postes en mots, autant que
        de codes (N de la mention = sa longueur) ; le stocké garde les codes."""
        from apps.calepinage.services.rapport.champs_lisibles import avec_motifs_lisibles

        stocke = {'production': {'total': {
            'complete': False,
            'socle_manquant': ['salissure', 'mismatch_fabricant', 'lid']}}}
        avant = copy.deepcopy(stocke)
        servis = avec_motifs_lisibles(stocke)['production']['total']['socle_manquant']
        self.assertEqual(servis, ['Salissure', 'Dispersion de fabrication (mismatch)',
                                  'LID (première exposition)'])
        for poste in servis:
            self.assertNotIn('_', poste)
        self.assertEqual(stocke, avant)

    def test_ecran_incertitude_motif_refus_en_mots_stocke_intact(self):
        """Tour 3 (P3C1-F1) — le refus du bloc « Incertitude (σ) » servi à l'écran dit les pertes en mots, comme
        le PDF ; le stocké garde les codes."""
        from apps.calepinage.services.rapport.champs_lisibles import avec_motifs_lisibles

        stocke = {'incertitude': {'sigma_total': None, 'motif_refus': self._motif()}}
        avant = copy.deepcopy(stocke)
        self._sans_code(avec_motifs_lisibles(stocke)['incertitude']['motif_refus'])
        self.assertEqual(stocke, avant)


class ProvenanceDesPostesTest(unittest.TestCase):
    """ACAL1656 — pp. 7-9 et 19 : chaque poste dit sa provenance réelle, aucun
    chemin de code ni nom de tâche."""

    def _html(self, pertes, etapes_en_plus=()):
        from apps.calepinage.services.rapport.pertes import html_de_section

        etapes = [
            # Seule la PROVENANCE est lue ici : aucune part de perte chiffrée
            # (garde CAL238) ; la colonne « part » imprime alors « — ».
            {'etape': 'lid', 'libelle': 'LID', 'kwh_avant': 100.0, 'kwh_apres': 98.0,
             'motif_omission': '', 'source': 'saisie'},
            {'etape': 'iam', 'libelle': 'IAM', 'kwh_avant': 98.0, 'kwh_apres': 97.0,
             'motif_omission': '', 'source': 'texte',
             'reference': 'core.calepinage.soleil (CALX146)'}, *etapes_en_plus]
        return html_de_section({'resultat': {'cascade': {'etapes': etapes, 'total_pct': 3.0},
                                             'pertes': pertes},
                                'langue': 'fr', 'section': {'motif_si_absent': 'x'}})

    def ligne(self, html, etape):
        return re.search(r'<tr[^>]*data-etape="%s">.*?</tr>' % etape, html).group(0)

    def test_poste_du_calepinage_dit_saisie_du_calepinage(self):
        html = self._html([{'poste': 'lid', 'pct': 2.0, 'source': 'saisie'}])
        self.assertIn('saisie du calepinage', self.ligne(html, 'lid'))
        self.assertNotIn('saisie société', self.ligne(html, 'lid'))
        # Sans poste saisi en face : le glossaire de la note (inchangé).
        self.assertIn('saisie société', self.ligne(self._html([]), 'lid'))

    def test_source_texte_et_reference_sans_code(self):
        iam = self.ligne(self._html([]), 'iam')
        self.assertIn('page publiée', iam)
        self.assertIn('position du soleil', iam)
        self.assertNotIn('CALX146', iam)
        self.assertNotIn('core.calepinage', iam)

    def test_acal1656_dispersion_porte_sa_source_lisible(self):
        """ACAL1656 : la ligne Dispersion dit « matériel du calepinage », jamais le code brut de la source."""
        html = self._html([], etapes_en_plus=[
            {'etape': 'mismatch_fabricant', 'libelle': 'Dispersion', 'kwh_avant': 97.0,
             'kwh_apres': 96.0, 'motif_omission': '', 'source': 'materiel'}])
        ligne = self.ligne(html, 'mismatch_fabricant')
        self.assertIn('matériel du calepinage', ligne)
        self.assertNotIn('>materiel<', ligne)

    def test_donnee_manquante_en_intitule(self):
        from apps.calepinage.services.rapport import _motif_html

        html = _motif_html({'motif_si_absent': 'Absent.',
                            'manque': ['electrique.chainage', 'production.total.p50_kwh']}, 'fr')
        self.assertIn('câblage des chaînes', html)
        self.assertIn('production annuelle P50 (kWh)', html)
        self.assertNotIn('electrique.chainage', html)


if __name__ == '__main__':  # pragma: no cover
    unittest.main()
