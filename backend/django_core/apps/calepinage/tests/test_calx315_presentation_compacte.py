"""CALX315 — la présentation compacte : synthèse INTERNE à deux pages, sans
aucun montant.

Ce qui est prouvé ici :

* les totaux (modules, kWc, pans) sont LUS par ``mesures_du_document``
  (ACAL259) : AUCUNE simulation requise, kWc à la fiche du module ;
* la mention « ne vaut pas offre de prix » est présente, en toutes lettres ;
* le texte imprimé ne contient AUCUN mot de la famille montant (MAD, €, prix,
  coût, marge, remise…) ;
* un calepinage non simulé produit la page 1 ET une page 2 qui NOMME ce qui
  manque, sans jamais refuser le document ;
* une clé de coût dans le résultat est refusée à l'entrée (pare-feu repris de
  ``note_calcul``) ;
* ``@tag('pdf')`` : le PDF rendu compte EXACTEMENT deux pages, simulé comme
  non simulé ;
* en base (CI) : ``GET …/presentation-compacte.pdf/`` borné société et
  permission.

Run (pur, sans base) :
    cd backend/django_core
    python -m pytest apps/calepinage/tests/test_calx315_presentation_compacte.py
"""
import importlib
import copy
import json
import pathlib
import unittest
from decimal import Decimal
from html import escape
from types import SimpleNamespace
from unittest import mock

from django.test import tag

from apps.calepinage.services.documents import mise_en_page
from apps.calepinage.services.documents.presentation_compacte import (
    CODE_DOCUMENT,
    MENTION_PAS_UN_DEVIS,
    MOTIF_SANS_RESULTAT,
    _construire_presentation,
    _html_de_presentation,
    html_de_presentation_compacte,
    rendre_presentation_compacte,
    _totaux_de_pose,
)
from apps.calepinage.services.rapport import RapportRefuse, energie_kwh_fr

from .test_api_liste import BaseApiCalepinage, url_detail
from .test_cal171_planche import LAYOUT

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]
ECHANTILLON = json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_resultat.json')
    .read_text(encoding='utf-8'))

#: Un calepinage NON ENREGISTRÉ, sans société — même patron que ``NU`` dans
#: ``test_calx297_rapport_etude.py``.
NU = SimpleNamespace(company=None, pk=None, titre='Villa Anfa',
                     roof_layout=LAYOUT, resultat=None, layout_hash='',
                     version_moteur='')
STYLES = {'nom_affiche': 'Soleil Atlas', 'logo_url': '',
          'couleur_primaire': '', 'couleur_secondaire': ''}

#: Les mots de la famille montant, en JETONS ENTIERS — même vocabulaire que
#: les autres pièces du lot 6.
MOTS_DE_MONTANT = ('MAD', 'DH', 'prix', 'coût', 'cout', 'montant', 'remise',
                   'marge', 'TTC', 'HT', '€')


def resultat():
    return copy.deepcopy(ECHANTILLON['exemple'])


def presentation(**options):
    options.setdefault('resultat', resultat())
    options.setdefault('roof_layout', LAYOUT)
    options.setdefault('svg_planche', '')
    options.setdefault('styles', STYLES)
    return _construire_presentation(NU, **options)


def _layout_avec_fiche():
    # ``LAYOUT`` (partagé avec ``test_cal171_planche``) ne déclare pas la
    # fiche de son module — ce module y ajoute ``modules[]`` (pmaxWc 710) et
    # le renvoi du pan, plus un ``geometry.kwc`` d'OUTIL (720 W) qui ne doit
    # JAMAIS être lu (ACAL259).
    donnees = copy.deepcopy(LAYOUT)
    donnees['modules'] = [{'id': 'm710', 'pmaxWc': 710}]
    donnees['zones'][0]['geometry']['moduleId'] = 'm710'
    donnees['zones'][0]['geometry']['kwc'] = 1.44
    return donnees


class TotauxDePoseTest(unittest.TestCase):
    def test_lus_du_document_seul_aucune_simulation_requise(self):
        # ACAL259 — kWc = modules × pmax de la FICHE du module du pan, jamais
        # ``geometry.kwc`` (le wattage de l'outil).
        totaux = _totaux_de_pose(_layout_avec_fiche())
        self.assertEqual(totaux['total_modules'], 2)
        self.assertEqual(totaux['total_kwc'], 1.42)
        self.assertGreaterEqual(totaux['nombre_pans'], 1)

    def test_sans_fiche_le_total_kwc_n_est_pas_invente(self):
        # ACAL259 — ``LAYOUT`` ne porte que le wattage de l'OUTIL
        # (``panelWatt``) : sans fiche du module, aucun kWc n'est publié —
        # jamais modules × panelWatt.
        totaux = _totaux_de_pose(LAYOUT)
        self.assertGreater(totaux['total_modules'], 0)
        self.assertIsNone(totaux['total_kwc'])
        # Le bloc ``pose`` du résultat servi (fiche du stock) fait foi quand
        # il décrit CE document (même compte).
        pose = {'total_modules': totaux['total_modules'], 'kwc': 1.42,
                'pans': [{'pan': 'Pan Sud', 'modules': 2, 'kwc': 1.42}]}
        totaux = _totaux_de_pose(LAYOUT, {'pose': pose})
        self.assertEqual(totaux['total_kwc'], 1.42)
        # Une pose qui décrit un AUTRE document (autre compte) n'est jamais
        # reprise.
        autre = dict(pose, total_modules=3)
        self.assertIsNone(_totaux_de_pose(LAYOUT, {'pose': autre})[
            'total_kwc'])

    def test_sans_conception_les_totaux_sont_a_zero(self):
        totaux = _totaux_de_pose(None)
        self.assertEqual(totaux['total_modules'], 0)
        self.assertIsNone(totaux['total_kwc'])
        self.assertEqual(totaux['nombre_pans'], 0)


class ConstruirePresentationTest(unittest.TestCase):
    def test_le_code_document_est_publie(self):
        self.assertEqual(presentation()['code'], CODE_DOCUMENT)

    def test_une_cle_de_cout_est_refusee_a_l_entree(self):
        donnees = resultat()
        donnees['pose']['prix_achat_total'] = 12345
        with self.assertRaises(RapportRefuse) as capture:
            presentation(resultat=donnees)
        self.assertIn('prix_achat', capture.exception.champ)

    def test_un_resultat_absent_ou_vide_ne_refuse_jamais(self):
        for vide in (None, {}):
            with self.subTest(resultat=vide):
                document = presentation(resultat=vide)
                self.assertFalse(document['resultat'])


class MiseEnPagePage1Test(unittest.TestCase):
    def test_les_totaux_et_le_tableau_des_pans_sont_imprimes(self):
        html = _html_de_presentation(presentation())
        self.assertIn('data-section="pose"', html)
        self.assertIn('presentation-pans', html)

    def test_le_plan_embarque_apparait_quand_fourni(self):
        html = _html_de_presentation(
            presentation(svg_planche='<svg><rect/></svg>'))
        self.assertIn('<svg><rect/></svg>', html)


class MiseEnPagePage2Test(unittest.TestCase):
    def test_avec_resultat_la_production_mensuelle_et_le_pr_sont_imprimes(
            self):
        html = _html_de_presentation(presentation())
        self.assertIn('data-section="production"', html)
        self.assertIn('presentation-mensuelle', html)
        self.assertIn('Ratio de performance', html)
        self.assertIn("Taux d'autoconsommation", html)

    def test_lot50_production_comptee_sur_les_panneaux_raccordes(self):
        """Lot 50 (rejeu 19) — ACAL1602 / ACAL1912 : la page 1 imprime les
        panneaux POSÉS ; un P50 compté sans les panneaux raccordés à aucun
        onduleur le dit en page 2, la phrase de la synthèse ; rien sinon."""
        donnees = resultat()
        donnees['production']['hors_chaine'] = {'modules': 4, 'p50_kwh': None}
        donnees['production']['total']['kwc'] = 5.76
        for servi, attendu in ((donnees, True), (resultat(), False)):
            with self.subTest(attendu=attendu):
                html = _html_de_presentation(presentation(resultat=servi))
                self.assertEqual(
                    'Production comptée sur 8 des 12 panneaux posés '
                    '(5,76 kWc sur 8,64 kWc).' in html, attendu)

    def test_devis_lie_production_du_devis_sans_p50(self):
        """ACON42 (D-ACAL-6) — un calepinage lié à un devis n'imprime pas
        SON P50 : la page 2 renvoie à la production du devis."""
        html = _html_de_presentation(dict(
            presentation(),
            production_devis={'reference': 'DEV-ACON42', 'kwh': 9100}))
        # Le tableau (l'élément), pas le sélecteur de la feuille CSS commune.
        self.assertNotIn('<table class="presentation-mensuelle"', html)
        self.assertNotIn('P50', html)
        self.assertIn('Production : celle du devis DEV-ACON42 (%s kWh/an)' % energie_kwh_fr(9100),
                      html)

    def test_acal2023_devis_lie_dit_aussi_les_raccordes_sur_les_poses(self):
        """ACAL2023 (replay 20) — devis lié et pose comptant 8 raccordés sur 12 posés : la page 2
        dit la production du devis ET « 8 des 12 panneaux posés » ; rien de plus quand tout est raccordé."""
        donnees = resultat()
        donnees['production']['hors_chaine'] = {'modules': 4, 'p50_kwh': None}
        donnees['production']['total']['kwc'] = 5.76
        devis = {'reference': 'DEV-ACAL2023', 'kwh': 9100}
        for servi, attendu in ((donnees, True), (resultat(), False)):
            with self.subTest(attendu=attendu):
                html = _html_de_presentation(dict(presentation(resultat=servi), production_devis=devis))
                self.assertIn('celle du devis DEV-ACAL2023 (%s kWh/an)' % energie_kwh_fr(9100), html)
                self.assertEqual('Production comptée sur 8 des 12 panneaux posés '
                                 '(5,76 kWc sur 8,64 kWc).' in html, attendu)

    def _page2_devis_rejeu21(self, statut, a_jour):
        """D-ACAL-275 (rejeu 21) — le bloc du devis lié rangé par ``_production_du_devis_lie`` (devis de
        ``statut``, 12 modules, 17 533 kWh/an imprimés ; ``devis_a_jour`` doublé à ``a_jour``), rendu sur
        une pose comptant 8 raccordés sur 12 posés. Rend ``(html, bloc, double_de_devis_a_jour)``."""
        from apps.calepinage.services.documents.presentation_compacte import _production_du_devis_lie
        servi = resultat()
        servi['production']['hors_chaine'] = {'modules': 4, 'p50_kwh': None}
        servi['production']['total']['kwc'] = 5.76
        devis = SimpleNamespace(pk=2291, reference='DEV-R21', statut=statut, option_acceptee='')
        with mock.patch('apps.calepinage.services.devis._devis_lie_actif', return_value=devis), \
                mock.patch('apps.calepinage.services.devis_retenu.conception_du_devis_lie',
                           return_value={'option': 'sans', 'module': {'quantite': 12}}), \
                mock.patch('apps.ventes.quote_engine.builder.build_quote_data',
                           return_value={'mode_installation': 'residentiel', 'prod_kwh': 17533}), \
                mock.patch('apps.ventes.selectors_calepinage.devis_a_jour', return_value=a_jour) as double:
            bloc = _production_du_devis_lie(SimpleNamespace(devis_id=2291))
        return _html_de_presentation(dict(presentation(resultat=servi), production_devis=bloc)), bloc, double

    def test_d_acal_275_brouillon_plus_a_jour_dit_a_resynchroniser_jamais_deux_productions(self):
        """D-ACAL-275 (rejeu 21) — un BROUILLON rangé tous raccordés (17 533 kWh/an) que la pose ne porte
        plus (8 des 12 raccordés, ``devis_a_jour`` faux) : la page dit en clair « à resynchroniser » et
        n'imprime pas, sous ce chiffre, la phrase de la pose (une autre production). ACON42 interdit
        l'autre branche (imprimer le P50 de la pose d'un calepinage lié). À jour : inchangé (ACAL2023)."""
        phrase = 'Production comptée sur 8 des 12 panneaux posés (5,76 kWc sur 8,64 kWc).'
        perime, _bloc, _double = self._page2_devis_rejeu21('brouillon', False)
        self.assertIn('celle du devis DEV-R21 (17\u202f533 kWh/an, 12 module(s))', perime)
        self.assertIn('Ce devis brouillon ne porte plus la pose enregistrée : à resynchroniser', perime)
        self.assertNotIn(phrase, perime)
        a_jour, _bloc, _double = self._page2_devis_rejeu21('brouillon', True)
        self.assertIn(phrase, a_jour)
        self.assertNotIn('à resynchroniser', a_jour)

    def test_d_acal_275_devis_envoye_ou_signe_garde_sa_page_a_l_octet(self):
        """D-ACAL-275 — un devis ENVOYÉ ou ACCEPTÉ (signé) n'est jamais relu par la règle des brouillons :
        sa page 2 est celle d'avant à l'octet (bloc de la forme d'avant), même si la pose a bougé."""
        for statut in ('envoye', 'accepte'):
            with self.subTest(statut=statut):
                html, bloc, double = self._page2_devis_rejeu21(statut, False)
                double.assert_not_called()
                avant = {cle: bloc[cle] for cle in ('reference', 'kwh', 'kwh_par_option', 'modules')}
                servi = resultat()
                servi['production']['hors_chaine'] = {'modules': 4, 'p50_kwh': None}
                servi['production']['total']['kwc'] = 5.76
                self.assertEqual(html, _html_de_presentation(dict(presentation(resultat=servi),
                                                                  production_devis=avant)))
                self.assertIn('Production comptée sur 8 des 12 panneaux posés', html)

    #: Un devis « les deux » aux champs PV divergents : le PDF imprime « sans · avec », deux kWh.
    DEVIS_DIVERGENT = {'mode_installation': 'residentiel', 'prod_kwh': 6000, 'deux_options': True,
                       'panneaux_divergents': True, 'prod_kwh_sans': 5000, 'prod_kwh_avec': 6000}

    @staticmethod
    def _conception_du_contrat(option):
        """La conception retenue À LA FORME DU CONTRAT (``calepinage_conception_retenue.json``, lu tel quel,
        jamais modifié) : clé ``option``, ``module.quantite`` de l'option ; ``None`` = aucune option lisible."""
        contrat = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'contract_samples'
                              / 'calepinage_conception_retenue.json').read_text(encoding='utf-8'))
        if option is None:
            return {cle: v for cle, v in contrat['exemple'].items() if cle not in ('option', 'module')}
        return copy.deepcopy(contrat['exemple' if option == 'sans' else 'exemple_option_avec'])

    def _bloc_devis_lie(self, quote, option_retenue, option_acceptee=''):
        """Le bloc ``production_devis`` que ``_construire_presentation`` range, sur le chemin de
        production (``_production_du_devis_lie`` → sélecteur ventes), rendu du devis doublé."""
        from apps.calepinage.services.documents.presentation_compacte import _production_du_devis_lie
        conception = self._conception_du_contrat(option_retenue)
        with mock.patch('apps.calepinage.services.devis._devis_lie_actif',
                        return_value=SimpleNamespace(pk=7, reference='DEV-LOT25',
                                                     option_acceptee=option_acceptee)), \
                mock.patch('apps.calepinage.services.devis_retenu.conception_du_devis_lie',
                           return_value=conception), \
                mock.patch('apps.ventes.quote_engine.builder.build_quote_data', return_value=quote):
            return _production_du_devis_lie(SimpleNamespace(devis_id=7))

    def test_options_divergentes_kwh_de_l_option_retenue(self):
        """Lot 25 (R2-14) — options aux productions divergentes : la présentation imprime le kWh de
        l'option RETENUE (celle dont les modules sont imprimés), jamais un blanc, jamais l'autre."""
        # Modules du contrat : 35 pour l'option « sans », 48 pour « avec » — la taille suit l'option.
        for option, attendu, modules in (('sans', '5000', 35), ('avec', '6000', 48)):
            with self.subTest(option=option):
                bloc = self._bloc_devis_lie(self.DEVIS_DIVERGENT, option)
                self.assertEqual(bloc['kwh'], Decimal(attendu))
                html = _html_de_presentation(dict(presentation(), production_devis=bloc))
                self.assertIn('celle du devis DEV-LOT25 (%s kWh/an, %d module(s))'
                              % (energie_kwh_fr(Decimal(attendu)), modules), html)

    def test_devis_accepte_l_option_acceptee_decide_pas_la_recommandee(self):
        """Devis ACCEPTÉ sur « sans batterie » alors que « avec » est recommandée : le client voit le kWh de
        ce qu'il a acheté (option_acceptee, lue par le sélecteur ventes), et pas la taille de l'autre option."""
        bloc = self._bloc_devis_lie(self.DEVIS_DIVERGENT, 'avec', option_acceptee='sans_batterie')
        self.assertEqual(bloc['kwh'], Decimal('5000'))
        self.assertIsNone(bloc['modules'])  # les 48 modules sont ceux de l'option recommandée
        html = _html_de_presentation(dict(presentation(), production_devis=bloc))
        self.assertIn('celle du devis DEV-LOT25 (%s kWh/an)' % energie_kwh_fr(5000), html)
        self.assertNotIn('48 module', html)

    def test_devis_accepte_sur_l_option_recommandee_garde_sa_taille(self):
        bloc = self._bloc_devis_lie(self.DEVIS_DIVERGENT, 'avec', option_acceptee='avec_batterie')
        self.assertEqual(bloc['kwh'], Decimal('6000'))
        self.assertEqual(bloc['modules'], 48)

    def test_option_acceptee_illisible_retombe_sur_la_recommandee(self):
        bloc = self._bloc_devis_lie(self.DEVIS_DIVERGENT, 'sans', option_acceptee='n_importe_quoi')
        self.assertEqual(bloc['kwh'], Decimal('5000'))
        self.assertEqual(bloc['modules'], 35)

    def test_options_divergentes_sans_option_retenue_les_deux_etiquetees(self):
        bloc = self._bloc_devis_lie(self.DEVIS_DIVERGENT, None)
        self.assertIsNone(bloc['kwh'])
        self.assertIsNone(bloc['modules'])  # pas d'option retenue : aucune taille d'UNE option collée aux deux
        html = _html_de_presentation(dict(presentation(), production_devis=bloc))
        self.assertIn('sans batterie : %s kWh/an · avec batterie : %s kWh/an'
                      % (energie_kwh_fr(5000), energie_kwh_fr(6000)), html)

    def test_options_divergentes_sans_kwh_publie_rien_jamais_un_chiffre_invente(self):
        # Une option dont le PDF n'imprime aucune production (valeur nulle) : rien, pas un 0.
        quote = dict(self.DEVIS_DIVERGENT, prod_kwh_sans=0, prod_kwh_avec=0, prod_kwh=0)
        bloc = self._bloc_devis_lie(quote, 'avec')
        self.assertIsNone(bloc['kwh'])
        html = _html_de_presentation(dict(presentation(), production_devis=bloc))
        self.assertNotIn('kWh/an', html)

    def test_production_unique_inchangee_avec_option_retenue(self):
        bloc = self._bloc_devis_lie({'mode_installation': 'residentiel', 'prod_kwh': 9100}, 'avec')
        self.assertEqual(bloc['kwh'], Decimal('9100'))

    def test_t4_x5_015_la_production_du_devis_dit_sa_taille_face_a_la_pose(self):
        """T4-X5-015 — page 1 « 7 module(s) — 4,97 kWc », page 2 la production d'un devis
        à 6 panneaux : la page 2 dit les DEUX tailles, jamais l'une à côté de l'autre muette."""
        document = presentation()
        document['totaux'] = dict(document.get('totaux') or {}, total_modules=7, total_kwc=4.97)
        html = _html_de_presentation(dict(
            document, production_devis={'reference': 'DEV-X5', 'kwh': 6829, 'modules': 6}))
        self.assertIn('celle du devis DEV-X5 (%s kWh/an, 6 module(s))' % energie_kwh_fr(6829), html)
        self.assertIn('la pose de cette synthèse compte 7 module(s) — 4,97 kWc', html)
        meme_taille = _html_de_presentation(dict(
            document, production_devis={'reference': 'DEV-X5', 'kwh': 6829, 'modules': 7}))
        self.assertNotIn('la pose de cette synthèse compte', meme_taille)

    def test_acal2024_aucun_taux_de_la_conception_sur_le_document(self):
        # La même garde que le rapport (``taux_du_rapport``) : les taux lus sur la conception se
        # voient à l'écran de l'atelier, jamais sur un document du dossier.
        servi = resultat()
        servi['autoconsommation'] = {
            'motif_absence': 'Aucune consommation connue pour ce calepinage.',
            'taux_source': 'conception', 'definition': 'Taux de la conception du lead.',
            'taux_autoconsommation': 0.7748, 'taux_couverture': 0.6397}
        html = _html_de_presentation(presentation(resultat=servi))
        self.assertNotIn("Taux d'autoconsommation", html)
        self.assertNotIn('0,7748', html)
        # L'écran garde le résultat servi tel quel.
        self.assertEqual(servi['autoconsommation']['taux_autoconsommation'], 0.7748)

    def test_acal2024_simulation_avec_consommation_imprime_son_taux(self):
        servi = resultat()
        servi['autoconsommation'] = {'motif_absence': '', 'taux_source': 'pose',
                                     'taux_autoconsommation': 0.5512, 'taux_couverture': 0.4}
        html = _html_de_presentation(presentation(resultat=servi))
        self.assertIn("Taux d'autoconsommation : 0,5512", html)

    def test_sans_resultat_la_page_2_nomme_ce_qui_manque_sans_refuser(self):
        html = _html_de_presentation(presentation(resultat=None))
        self.assertIn('data-section="production"', html)
        self.assertIn(escape(MOTIF_SANS_RESULTAT), html)

    def test_exactement_une_coupure_de_page_entre_page_1_et_page_2(self):
        html = _html_de_presentation(presentation())
        self.assertEqual(html.count('page-break-after:always'), 1)
        # Aucune page de garde : cette pièce n'a QUE deux pages.
        self.assertEqual(html.count('class="page-de-garde"'), 0)


def _sans_la_mention(html):
    """``html`` privé de la mention de pied — SEULE occurrence légitime du
    mot « prix » (« ne vaut PAS offre de prix » DIT explicitement l'absence
    de prix ; le reste de la pièce n'en porte aucun)."""
    return html.replace(escape(MENTION_PAS_UN_DEVIS), '')


class MentionEtMontantTest(unittest.TestCase):
    def test_la_mention_ne_vaut_pas_offre_de_prix_est_presente(self):
        html = _html_de_presentation(presentation())
        self.assertIn(escape(MENTION_PAS_UN_DEVIS), html)
        self.assertIn('ne vaut pas offre de prix', html)

    def test_aucun_mot_de_montant_hors_la_mention(self):
        html = _sans_la_mention(_html_de_presentation(presentation()))
        for mot in MOTS_DE_MONTANT:
            self.assertNotIn(mot, html, mot)

    def test_aucun_mot_de_montant_sans_resultat_non_plus(self):
        html = _sans_la_mention(
            _html_de_presentation(presentation(resultat=None)))
        for mot in MOTS_DE_MONTANT:
            self.assertNotIn(mot, html, mot)


class MiseEnPageRegistreeTest(unittest.TestCase):
    def test_l_apercu_et_le_pdf_partagent_une_seule_fonction(self):
        self.assertIs(mise_en_page('presentation_compacte'),
                      html_de_presentation_compacte)


class RenduPartageTest(unittest.TestCase):
    def test_le_pdf_passe_par_la_plomberie_partagee(self):
        options = dict(resultat=resultat(), roof_layout=LAYOUT,
                       svg_planche='', styles=STYLES)
        with mock.patch('core.pdf.render_pdf',
                        return_value=b'%PDF-simule') as rendu:
            octets = rendre_presentation_compacte(NU, **options)
        self.assertEqual(octets, b'%PDF-simule')
        self.assertEqual(
            rendu.call_args.kwargs['html'],
            html_de_presentation_compacte(NU, **options))


@tag('pdf')
class RenduReelTest(unittest.TestCase):
    """WeasyPrint + PyMuPDF réels — étiqueté ``pdf`` (hors du palier CI —
    routeur M4)."""

    def setUp(self):
        try:
            importlib.import_module('fitz')
            importlib.import_module('weasyprint')
        except Exception:  # bibliothèques natives absentes
            self.skipTest('WeasyPrint ou PyMuPDF indisponible sur ce poste')

    def test_un_calepinage_simule_rend_exactement_deux_pages(self):
        from apps.calepinage.services.pack_technique import compter_pages

        octets = rendre_presentation_compacte(
            NU, resultat=resultat(), roof_layout=LAYOUT, svg_planche='',
            styles=STYLES)
        self.assertEqual(compter_pages(octets), 2)

    def test_un_calepinage_non_simule_rend_aussi_exactement_deux_pages(self):
        from apps.calepinage.services.pack_technique import compter_pages

        octets = rendre_presentation_compacte(
            NU, resultat=None, roof_layout=LAYOUT, svg_planche='',
            styles=STYLES)
        self.assertEqual(compter_pages(octets), 2)

    def test_le_texte_extrait_ne_porte_aucun_mot_de_montant(self):
        import fitz

        octets = rendre_presentation_compacte(
            NU, resultat=resultat(), roof_layout=LAYOUT, svg_planche='',
            styles=STYLES)
        document = fitz.open(stream=octets, filetype='pdf')
        try:
            texte = '\n'.join(page.get_text() for page in document)
        finally:
            document.close()
        self.assertIn('offre de prix', texte)
        # Seule occurrence légitime de « prix » : la mention elle-même
        # (répétée en pied sur chaque page) — retirée avant le balayage.
        texte_sans_mention = texte.replace(MENTION_PAS_UN_DEVIS, '')
        for mot in MOTS_DE_MONTANT:
            self.assertNotIn(mot, texte_sans_mention, mot)


PDF = b'%PDF-1.7 presentation simulee'


class EndpointPresentationEnBaseTest(BaseApiCalepinage):
    """``GET …/presentation-compacte.pdf/`` — câblage, société, permission
    (CI)."""

    def setUp(self):
        super().setUp()
        from apps.calepinage.models import Calepinage

        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa',
            roof_layout=LAYOUT, layout_hash='a' * 64, resultat=resultat())
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=7, titre='Chez la voisine',
            roof_layout=LAYOUT)

    def _url(self, calepinage):
        return f'{url_detail(calepinage.pk)}presentation-compacte.pdf/'

    def test_le_pdf_se_telecharge_borne_societe(self):
        with mock.patch('core.pdf.render_pdf', return_value=PDF) as rendu:
            reponse = self.api.get(self._url(self.calepinage))
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.content, PDF)
        self.assertEqual(rendu.call_args.kwargs['company'], self.company)

    def test_une_autre_societe_est_introuvable(self):
        reponse = self.api.get(self._url(self.etranger))
        self.assertEqual(reponse.status_code, 404)

    def test_sans_permission_de_lecture_c_est_403(self):
        reponse = self.api_sans.get(self._url(self.calepinage))
        self.assertEqual(reponse.status_code, 403)
