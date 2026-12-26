"""CALX317 — le rapport d'ombrage autonome.

Ce qui est prouvé ici, en essais PURS (``unittest``, sans base) — le résultat
de simulation est INJECTÉ (``construire_rapport_ombrage(..., resultat=...)``)
pour ne jamais dépendre du pipeline complet ``resultat_calepinage`` :

* sans conception (``roof_layout`` vide/absent) : refus nommant
  ``roof_layout`` ;
* sans matrice 12×24 (absente ou incomplète) : refus nommant
  ``shading12x24``, avec le MÊME motif que ``export_csv._export_ombrage``
  (``:270-273``) — jamais un second texte ;
* 2 pans → 2 blocs (kWc, modules, azimut, inclinaison, accès solaire,
  TOF/TSRF, méthode) ;
* TOF/TSRF absents sur un pan ⇒ ``bloc['tof']``/``bloc['tsrf']`` restent
  ``None`` — AUCUNE valeur n'est imprimée à leur place (le rendu HTML publie
  « — » et le motif d'omission, jamais un chiffre inventé) ;
* deux pans dont l'accès solaire vient de méthodes différentes (l'un MESURÉ
  via ``solarAccess.values``, l'autre CALCULÉ via ``resultat['ombrage']``)
  ⇒ refus nommant ``methode_acces`` ;
* l'en-tête du rendu HTML NOMME la méthode de chaque bloc ;
* AUCUN montant (D5) — une clé de coût dans ``resultat`` fait refuser (même
  pare-feu que le rapport d'étude, ``verifier_etancheite``), et le motif
  reste ``RapportOmbrageRefuse`` (celui que la vue attrape), jamais
  l'exception interne du pare-feu.

Ce qui exige l'ORM/DB (le viewset HTTP, ``rendre_rapport_ombrage`` via
``core.pdf.render_pdf``) est écrit mais NON EXÉCUTÉ localement — CI validera.

Run (essais purs) :
    cd backend/django_core
    python -m pytest apps/calepinage/tests/test_calx317_rapport_ombrage.py -q
"""
from __future__ import annotations

import unittest
from unittest import mock

from apps.calepinage.services import rapport_ombrage
from apps.calepinage.services.rapport import RapportRefuse
from apps.calepinage.models import Calepinage
from .test_api_liste import BaseApiCalepinage, url_detail
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

MATRICE_12X24 = [[0.6] * 24 for _ in range(12)]


class FauxCalepinage:
    def __init__(self, *, roof_layout=None, pk=1, company=None,
                 titre='Toit d’essai'):
        self.pk = pk
        self.roof_layout = roof_layout
        self.company = company
        self.titre = titre
        self.client_id = None
        self.lead_id = None
        self.devis = None


def _resultat(pans, *, ombrage_par_pan=(), production_par_pan=(),
              electrique=None):
    return {
        'hash_entree': 'a' * 64,
        'version_moteur': 'calepinage-1.0.0',
        'calcule_le': '',
        'pose': {'pans': list(pans)},
        'ombrage': {'par_pan': list(ombrage_par_pan)},
        'production': {'par_pan': list(production_par_pan)},
        'electrique': electrique or {},
    }


PANS_DEUX = [
    {'pan': 'PAN-A', 'modules': 8, 'kwc': 5.76, 'azimut_deg': 180.0,
     'inclinaison_deg': 15.0},
    {'pan': 'PAN-B', 'modules': 6, 'kwc': 4.32, 'azimut_deg': 90.0,
     'inclinaison_deg': 20.0},
]


class ConstruireSansConceptionTest(unittest.TestCase):
    def test_refuse_sans_roof_layout(self):
        for vide in (None, {}):
            calepinage = FauxCalepinage(roof_layout=vide)
            with self.assertRaises(rapport_ombrage.RapportOmbrageRefuse) \
                    as capture:
                rapport_ombrage._construire_rapport_ombrage(calepinage)
            self.assertEqual(capture.exception.champ, 'roof_layout')


class ConstruireSansMatriceTest(unittest.TestCase):
    def test_refuse_sans_matrice_12x24_meme_motif_que_export_csv(self):
        for matrice_invalide in (None, [], [[0.1] * 24] * 11,
                                 [[0.1] * 23] * 12):
            calepinage = FauxCalepinage(
                roof_layout={'shading12x24': matrice_invalide, 'zones': []})
            with self.assertRaises(rapport_ombrage.RapportOmbrageRefuse) \
                    as capture:
                rapport_ombrage._construire_rapport_ombrage(calepinage)
            self.assertEqual(capture.exception.champ, 'shading12x24')
            self.assertEqual(str(capture.exception),
                             rapport_ombrage.MOTIF_SANS_MATRICE)


class DeuxPansDeuxBlocsTest(unittest.TestCase):
    def test_deux_pans_donnent_deux_blocs(self):
        roof_layout = {
            'shading12x24': MATRICE_12X24,
            'zones': [
                {'id': 'PAN-A', 'label': 'PAN-A',
                 'geometry': {'solarAccess': {
                     'values': [90.0, 95.0, 100.0]}}},
                {'id': 'PAN-B', 'label': 'PAN-B',
                 'geometry': {'solarAccess': {
                     'values': [80.0, 70.0]}}},
            ],
        }
        calepinage = FauxCalepinage(roof_layout=roof_layout)
        resultat = _resultat(
            PANS_DEUX,
            ombrage_par_pan=[
                {'pan': 'PAN-A', 'acces_solaire_moyen_pct': 95.0,
                 'motif_omission': ''},
                {'pan': 'PAN-B', 'acces_solaire_moyen_pct': 75.0,
                 'motif_omission': ''},
            ],
            production_par_pan=[
                {'pan': 'PAN-A', 'tof': 0.97, 'tsrf': 0.94},
                {'pan': 'PAN-B', 'tof': 0.9, 'tsrf': 0.85},
            ])
        rapport = rapport_ombrage._construire_rapport_ombrage(
            calepinage, resultat=resultat, etat={})

        self.assertEqual(len(rapport['blocs']), 2)
        pans_vus = {b['pan'] for b in rapport['blocs']}
        self.assertEqual(pans_vus, {'PAN-A', 'PAN-B'})
        bloc_a = next(b for b in rapport['blocs'] if b['pan'] == 'PAN-A')
        self.assertEqual(bloc_a['kwc'], 5.76)
        self.assertEqual(bloc_a['modules'], 8)
        self.assertEqual(bloc_a['azimut_deg'], 180.0)
        self.assertEqual(bloc_a['inclinaison_deg'], 15.0)
        self.assertEqual(bloc_a['tof'], 0.97)
        self.assertEqual(bloc_a['tsrf'], 0.94)
        # Les DEUX pans sont MESURÉS ici (solarAccess.values présent pour
        # les deux) : une seule méthode, aucun refus.
        self.assertEqual(bloc_a['methode_acces'], 'mesure')
        self.assertEqual(rapport['methode_acces'], 'mesure')

    def test_tof_tsrf_absents_ne_publient_aucune_valeur(self):
        roof_layout = {
            'shading12x24': MATRICE_12X24,
            'zones': [{'id': 'PAN-A', 'label': 'PAN-A',
                      'geometry': {'solarAccess': {'values': [90.0]}}}],
        }
        calepinage = FauxCalepinage(roof_layout=roof_layout)
        ligne_ombrage = {
            'pan': 'PAN-A', 'acces_solaire_moyen_pct': 90.0,
            'motif_omission': 'PVGIS injoignable pour ce pan.'}
        resultat = _resultat(
            [PANS_DEUX[0]],
            ombrage_par_pan=[ligne_ombrage],
            production_par_pan=[{'pan': 'PAN-A', 'tof': None,
                                 'tsrf': None}])
        rapport = rapport_ombrage._construire_rapport_ombrage(
            calepinage, resultat=resultat, etat={})
        bloc = rapport['blocs'][0]
        self.assertIsNone(bloc['tof'])
        self.assertIsNone(bloc['tsrf'])
        self.assertEqual(bloc['motif_omission_tof'],
                         'PVGIS injoignable pour ce pan.')

        html = rapport_ombrage._table_blocs(rapport['blocs'], 'fr')
        self.assertIn('PVGIS injoignable pour ce pan.', html)
        self.assertNotIn('>None<', html)


class MethodesIncompatiblesTest(unittest.TestCase):
    def test_refuse_deux_methodes_qui_ne_se_comparent_pas(self):
        # PAN-A : MESURÉ (solarAccess.values présent). PAN-B : rien dans le
        # document -> repli sur le CALCUL (resultat['ombrage']).
        roof_layout = {
            'shading12x24': MATRICE_12X24,
            'zones': [{'id': 'PAN-A', 'label': 'PAN-A',
                      'geometry': {'solarAccess': {'values': [90.0]}}}],
        }
        calepinage = FauxCalepinage(roof_layout=roof_layout)
        resultat = _resultat(
            PANS_DEUX,
            ombrage_par_pan=[
                {'pan': 'PAN-A', 'acces_solaire_moyen_pct': 90.0,
                 'motif_omission': ''},
                {'pan': 'PAN-B', 'acces_solaire_moyen_pct': 60.0,
                 'motif_omission': ''},
            ])
        with self.assertRaises(rapport_ombrage.RapportOmbrageRefuse) \
                as capture:
            rapport_ombrage._construire_rapport_ombrage(
                calepinage, resultat=resultat, etat={})
        self.assertEqual(capture.exception.champ, 'methode_acces')
        message = str(capture.exception)
        self.assertIn('méthodes', message.lower())


class EnTeteNommeLaMethodeTest(unittest.TestCase):
    def test_html_nomme_la_methode_de_chaque_bloc(self):
        roof_layout = {
            'shading12x24': MATRICE_12X24,
            'zones': [{'id': 'PAN-A', 'label': 'PAN-A',
                      'geometry': {'solarAccess': {'values': [90.0]}}}],
        }
        calepinage = FauxCalepinage(roof_layout=roof_layout)
        ligne_ombrage = {'pan': 'PAN-A', 'acces_solaire_moyen_pct': 90.0,
                         'motif_omission': ''}
        resultat = _resultat(
            [PANS_DEUX[0]],
            ombrage_par_pan=[ligne_ombrage],
            production_par_pan=[{'pan': 'PAN-A', 'tof': 0.9, 'tsrf': 0.8}])
        rapport = rapport_ombrage._construire_rapport_ombrage(
            calepinage, resultat=resultat, etat={})
        html = rapport_ombrage._table_blocs(rapport['blocs'], 'fr')
        self.assertIn(
            rapport_ombrage.LIBELLE_METHODE_ACCES['mesure'], html)


class AucunMontantTest(unittest.TestCase):
    def test_refuse_une_cle_de_cout_en_rapportOmbrageRefuse(self):
        roof_layout = {'shading12x24': MATRICE_12X24, 'zones': []}
        calepinage = FauxCalepinage(roof_layout=roof_layout)
        resultat = _resultat(PANS_DEUX)
        resultat['prix_achat'] = 100  # clé de coût INTERDITE (D5)
        with self.assertRaises(rapport_ombrage.RapportOmbrageRefuse):
            rapport_ombrage._construire_rapport_ombrage(
                calepinage, resultat=resultat, etat={})
        # Le pare-feu lève d'abord RapportRefuse : confirmons qu'il est
        # bien RÉELLEMENT levé ici (pas un texte inventé), puis TRADUIT.
        with self.assertRaises(RapportRefuse):
            from apps.calepinage.services.rapport import verifier_etancheite

            verifier_etancheite(resultat)


class AccesEnPourcentTest(unittest.TestCase):
    """ACAL1660 — l'accès mesuré (fraction [0 ; 1]) s'imprime en %, une
    décimale au plus : « 89 % », « 80 % », « 79,7 % » (jamais « 0,9 » ni
    seize décimales). Mutant : fraction brute ⇒ échec."""

    def test_acces_imprime_en_pourcent_arrondi(self):
        roof_layout = {
            'shading12x24': MATRICE_12X24,
            'zones': [{'id': 'PAN-A', 'label': 'PAN-A',
                       'geometry': {'solarAccess': {'values': [0.8, 0.98]}}}],
        }
        chaine = {'chaine': 1, 'pan': 'PAN-A', 'module': 'PAN-A#1',
                  'acces_solaire': 0.7968412048994717, 'raison': 'module le plus ombré'}
        resultat = _resultat(
            [PANS_DEUX[0]],
            ombrage_par_pan=[{'pan': 'PAN-A', 'acces_solaire_moyen_pct': 89.0,
                              'motif_omission': ''}],
            production_par_pan=[{'pan': 'PAN-A', 'tof': 0.9, 'tsrf': 0.8}],
            electrique={'chaine_la_plus_faible': chaine})
        rapport = rapport_ombrage._construire_rapport_ombrage(
            FauxCalepinage(roof_layout=roof_layout), resultat=resultat, etat={})
        bloc = rapport['blocs'][0]
        self.assertEqual((bloc['acces_solaire_moyen_pct'], bloc['acces_solaire_min_pct']),
                         (89, 80))
        html = rapport_ombrage._table_blocs(rapport['blocs'], 'fr')
        self.assertIn('Accès solaire moyen (%)</th><td>89</td>', html)
        self.assertIn('Accès solaire minimum (%)</th><td>80</td>', html)
        self.assertIn('accès solaire 79,7 %', html)
        self.assertNotIn('0,7968', html)

    def test_moyennes_mensuelles_imprimees_en_pourcent_francais(self):
        """La matrice sert des fractions : « 0,969 » sous un titre en % devient
        « 96,9 » ; mois sans valeur « — »."""
        matrice = [[0.969] * 24 for _ in range(11)] + [[None] * 24]
        moyennes = rapport_ombrage._moyennes_mensuelles(matrice)
        html = rapport_ombrage._table_moyennes_mensuelles(moyennes)
        self.assertIn('<th>Accès solaire moyen (%)</th>', html)
        self.assertIn('<tr><td>1</td><td>96,9</td></tr>', html)
        self.assertIn('<tr><td>12</td><td>—</td></tr>', html)
        self.assertNotIn('0,969', html)


class ChaineLaPlusFaibleTest(unittest.TestCase):
    def test_chaine_la_plus_faible_apparait_sur_son_pan(self):
        roof_layout = {
            'shading12x24': MATRICE_12X24,
            'zones': [{'id': 'PAN-A', 'label': 'PAN-A',
                      'geometry': {'solarAccess': {'values': [62.0, 98.0]}}}],
        }
        calepinage = FauxCalepinage(roof_layout=roof_layout)
        chaine = {'chaine': 2, 'pan': 'PAN-A', 'module': 'PAN-A#1',
                  'acces_solaire': 0.62, 'raison': 'module le plus ombré'}
        ligne_ombrage = {'pan': 'PAN-A', 'acces_solaire_moyen_pct': 80.0,
                         'motif_omission': ''}
        resultat = _resultat(
            [PANS_DEUX[0]],
            ombrage_par_pan=[ligne_ombrage],
            production_par_pan=[{'pan': 'PAN-A', 'tof': 0.9, 'tsrf': 0.8}],
            electrique={'chaine_la_plus_faible': chaine})
        rapport = rapport_ombrage._construire_rapport_ombrage(
            calepinage, resultat=resultat, etat={})
        self.assertEqual(rapport['blocs'][0]['chaine_la_plus_faible'],
                         chaine)


class AvertissementSansCourseDuSoleilTest(unittest.TestCase):
    def test_avertit_sans_inventer_le_diagramme_calx118(self):
        roof_layout = {'shading12x24': MATRICE_12X24, 'zones': []}
        calepinage = FauxCalepinage(roof_layout=roof_layout)
        resultat = _resultat(PANS_DEUX)
        rapport = rapport_ombrage._construire_rapport_ombrage(
            calepinage, resultat=resultat, etat={})
        self.assertIn(rapport_ombrage.AVERTISSEMENT_SANS_COURSE_SOLEIL,
                      rapport['avertissements'])


class MasquesEmployesTest(unittest.TestCase):
    """P102-13 — le rapport d'ombrage dit ce que la SIMULATION a employé."""

    def html(self, resultat):
        calepinage = FauxCalepinage(roof_layout={
            'shading12x24': MATRICE_12X24, 'zones': [],
            'horizonProfile': {'points': [{'azimuthDeg': 90, 'heightDeg': 4}]}})
        with mock.patch.object(rapport_ombrage, 'html_carte_de_chaleur',
                               return_value=''):
            return rapport_ombrage._html_du_rapport_ombrage(
                calepinage, resultat=resultat, etat={}, styles={},
                identite={'titre_document': 'Ombrage'}, site={})

    def test_matrice_ecartee_et_horizon_non_employe_sont_dits(self):
        resultat = dict(_resultat(PANS_DEUX), meteo={'horizon': {'origine': 'aucun'}}, cascade={
            'etapes': [{'etape': 'ombrage_proche', 'kwh_apres': None,
                        'motif_omission': 'Matrice écartée.'}]})
        page = self.html(resultat)
        self.assertIn('non employée par la simulation', page)
        self.assertIn('La simulation n’a employé aucun masque d’horizon.', page)

    def test_masques_appliques_restent_dits_employes(self):
        resultat = dict(_resultat(PANS_DEUX), cascade={'etapes': [
            {'etape': 'ombrage_proche', 'kwh_apres': 900.0},
            {'etape': 'horizon', 'kwh_apres': 890.0}]})
        self.assertNotIn('par la simulation', self.html(resultat))


# ── ORM/DB/HTTP — exécutés par le job backend-tests (WeasyPrint présent) ───

LAYOUT_OMBRAGE = {
    'version': 2,
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'shading12x24': MATRICE_12X24,
    'zones': [
        {'id': 'a', 'label': 'PAN-A',
         'geometry': {'count': 8, 'azimuthDeg': 180.0, 'tiltDeg': 15.0}},
        {'id': 'b', 'label': 'PAN-B',
         'geometry': {'count': 6, 'azimuthDeg': 90.0, 'tiltDeg': 20.0}},
    ],
}


class LegendeAccesSolaireTest(unittest.TestCase):
    """ACAL727 — rampe fixe 0-100 % sous la carte fraîche, rien sans carte."""

    @staticmethod
    def _contrat():
        import json
        import pathlib

        chemin = (pathlib.Path(rapport_ombrage.__file__).resolve().parents[1]
                  / 'contract_samples' / 'legende_acces_solaire.json')
        return json.loads(chemin.read_text(encoding='utf-8'))

    def _rendu(self, *, piece, fraiche, uri='data:image/png;base64,AAAA'):
        from unittest import mock

        base = 'apps.calepinage.services.images_document.'
        with mock.patch(base + 'image_recente', return_value=piece):
            with mock.patch(base + 'image_est_fraiche', return_value=fraiche):
                with mock.patch(base + 'derniere_image_encodee',
                                return_value=uri):
                    return rapport_ombrage.html_carte_de_chaleur(
                        FauxCalepinage())

    def test_stops_du_serveur_egaux_au_contrat(self):
        stops = [{'acces': acces, 'rgb255': list(rgb)}
                 for acces, rgb in rapport_ombrage.STOPS_LEGENDE]
        self.assertEqual(stops, self._contrat()['exemple']['stops_atelier'])

    def test_le_contrat_ne_dit_plus_que_le_rapport_imprime_une_rampe(self):
        """ACAL2161 : le rapport n'imprime plus de rampe ; le « pourquoi » du
        contrat le dit, et dit que STOPS_LEGENDE n'est pas lue en production."""
        pourquoi = self._contrat()['pourquoi']
        self.assertNotIn('celle que le rapport imprime', pourquoi)
        self.assertIn("n'imprime plus aucune rampe", pourquoi)
        self.assertIn("n'est lue en production", pourquoi)

    def test_une_seule_echelle_celle_imprimee_dans_l_image(self):
        """ACAL2161 : l'image déposée porte déjà sa rampe, peinte par l'outil
        avec la palette qui a teint ses modules (rouge → vert vu sur 744) ; le
        serveur ne connaît pas cette palette. Une seconde rampe dessinée sous
        l'image faisait deux échelles sur la page : il n'en dessine plus, la
        phrase renvoie à celle de l'image."""
        html = self._rendu(piece=self._piece(2026, 12, 21), fraiche=True)
        self.assertEqual(html.count('<img'), 1)
        for rampe in ('ombrage-legende', 'linear-gradient', 'rgb('):
            self.assertNotIn(rampe, html)
        self.assertIn(rapport_ombrage.LEGENDE_ECHELLE_IMAGE, html)

    def test_une_carte_haute_est_bornee_en_hauteur(self):
        """ACAL2161 : une capture 1832 × 5249 débordait de la page et perdait
        son échelle (en pied d'image) : bornée en hauteur ET en largeur."""
        html = self._rendu(piece=self._piece(2026, 12, 23), fraiche=True)
        self.assertIn('style="max-width:100%;max-height:210mm"', html)

    def test_l_echelle_d_une_carte_haute_est_imprimee_pleine_largeur(self):
        """ACAL2161 : sur une capture 1832 × 5249 bornée en hauteur, le bandeau
        rétrécissait avec la carte (texte de 3 pt). Il est détaché et imprimé
        sur toute la largeur : mêmes pixels, une seule échelle."""
        import base64
        import io

        from PIL import Image

        image = Image.new('RGB', (1832, 5249), color=(9, 9, 9))
        image.paste((200, 0, 0), (0, 5249 - 155, 1832, 5249))
        tampon = io.BytesIO()
        image.save(tampon, format='PNG')
        html = self._rendu(
            piece=self._piece(2026, 12, 23), fraiche=True,
            uri='data:image/png;base64,'
            + base64.b64encode(tampon.getvalue()).decode('ascii'))
        carte, bandeau = (
            Image.open(io.BytesIO(base64.b64decode(bloc.split('"', 1)[0])))
            for bloc in html.split('data:image/png;base64,')[1:])
        self.assertEqual(carte.size, (1832, 5249 - 155))
        self.assertEqual(bandeau.size, (1832, 155))
        self.assertEqual(bandeau.getpixel((0, 0)), (200, 0, 0))
        self.assertEqual(carte.getpixel((0, carte.height - 1)), (9, 9, 9))
        self.assertIn('class="ombrage-echelle" style="display:block;width:100%"',
                      html)
        self.assertEqual(html.count(rapport_ombrage.LEGENDE_ECHELLE_IMAGE), 1)

    @staticmethod
    def _piece(*jour):
        import datetime
        import types

        return types.SimpleNamespace(created_at=datetime.datetime(
            *jour, tzinfo=datetime.timezone.utc) if jour else None)

    def test_image_jointe_avant_son_echelle_est_a_rejoindre(self):
        """ACAL2161 : une image jointe avant ``IMAGE_AVEC_ECHELLE_DEPUIS`` (ou
        sans date) n'a aucune échelle : ni image, ni phrase qui en promettrait
        une, mais le motif daté qui demande de la rejoindre."""
        for piece, date in ((self._piece(2026, 12, 4), '04/12/2026'),
                            (self._piece(2026, 12, 5, 12), '05/12/2026'),
                            (self._piece(), 'date non enregistrée')):
            html = self._rendu(piece=piece, fraiche=True)
            self.assertNotIn('<img', html)
            self.assertNotIn(rapport_ombrage.LEGENDE_ECHELLE_IMAGE, html)
            self.assertIn(rapport_ombrage.MOTIF_CARTE_SANS_ECHELLE.format(
                date=date), html)
        # La borne à la minute : 23:23 UTC à rejoindre, 23:24 UTC imprimée.
        self.assertNotIn('<img', self._rendu(
            piece=self._piece(2026, 12, 5, 23, 23), fraiche=True))
        self.assertIn('<img', self._rendu(
            piece=self._piece(2026, 12, 5, 23, 24), fraiche=True))

    def test_motif_sans_echelle_dit_ou_rejoindre_comme_carte_absente(self):
        """Le motif nomme l'écran où agir (atelier, panneau Documents), comme ``MOTIF_CARTE_ABSENTE``."""
        motif = rapport_ombrage.MOTIF_CARTE_SANS_ECHELLE
        for mot in ('atelier', 'panneau Documents'):
            self.assertIn(mot, rapport_ombrage.MOTIF_CARTE_ABSENTE)
            self.assertIn(mot, motif)

    def test_aucune_legende_sans_carte_ou_carte_perimee(self):
        for piece, fraiche in ((None, False), (object(), False)):
            html = self._rendu(piece=piece, fraiche=fraiche)
            self.assertNotIn('ombrage-legende', html)
            self.assertNotIn(rapport_ombrage.LEGENDE_ECHELLE_IMAGE, html)


class RapportOmbrageApiTest(BaseApiCalepinage):
    """``GET rapport-ombrage.pdf/`` : route, société, permission."""

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa',
            roof_layout=LAYOUT_OMBRAGE)
        self.sans_matrice = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Sans matrice',
            roof_layout={'zones': LAYOUT_OMBRAGE['zones']})
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=7, titre='Chez la voisine',
            roof_layout=LAYOUT_OMBRAGE)

    def _url(self, calepinage):
        return f'{url_detail(calepinage.pk)}rapport-ombrage.pdf/'

    def test_pdf_deux_pans_deux_blocs(self):
        reponse = self.api.get(self._url(self.calepinage))
        self.assertEqual(reponse.status_code, 200, getattr(
            reponse, 'data', None))
        self.assertTrue(reponse.content.startswith(b'%PDF'))

    def test_matrice_absente_400_nomme_shading12x24(self):
        reponse = self.api.get(self._url(self.sans_matrice))
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('shading12x24', reponse.data)

    def test_hors_societe_404(self):
        self.assertEqual(self.api.get(self._url(self.etranger)).status_code,
                         404)

    def test_sans_droit_de_lecture_403(self):
        self.assertEqual(
            self.api_sans.get(self._url(self.calepinage)).status_code, 403)

    def test_carte_deposee_pour_cette_conception_embarquee(self):
        """ACAL224 — chaîne RÉELLE : dépôt HTTP (MinIO), puis le HTML du
        rapport l'embarque, datée ; le PDF se rend toujours."""
        import base64
        import io

        from PIL import Image

        tampon = io.BytesIO()
        Image.new('RGB', (20, 20), color=(9, 9, 9)).save(tampon, format='PNG')
        depot = self.api.post(
            f'{url_detail(self.calepinage.pk)}image-document/',
            {'genre': 'ombrage', 'fichier': 'data:image/png;base64,'
             + base64.b64encode(tampon.getvalue()).decode('ascii')},
            format='json')
        self.assertEqual(depot.status_code, 201, depot.data)
        html = rapport_ombrage._html_du_rapport_ombrage(self.calepinage)
        self.assertIn('data:image/png;base64,', html)
        self.assertIn('déposée le', html)
        reponse = self.api.get(self._url(self.calepinage))
        self.assertEqual(reponse.status_code, 200)


class ChampAuSolSansToitTest(unittest.TestCase):
    """Un champ au sol seul n'est pas un « toit » dans le rapport d'ombrage."""

    def test_le_genre_sans_toit(self):
        from apps.calepinage.services.feuille_surface_terrain import (
            genre_sans_toit,
        )

        champ = {'poseSurfaces': [{'id': 's1', 'kind': 'sol'}]}
        ombriere = {'poseSurfaces': [{'id': 's1', 'kind': 'ombriere'}]}
        pan = {'zones': [{'id': 'z', 'vertices': [[0, 0], [1, 0], [1, 1]]}]}
        self.assertEqual(genre_sans_toit(champ), 'sol')
        self.assertEqual(genre_sans_toit(ombriere), 'ombriere')
        self.assertIsNone(genre_sans_toit(dict(champ, **pan)))
        self.assertIsNone(genre_sans_toit({}))

    def test_la_chaine_la_plus_faible_dit_le_champ(self):
        from apps.calepinage.services.rapport_ombrage import _table_blocs

        bloc = {'libelle': 'A', 'acces_solaire': None, 'tof': None, 'tsrf': None,
                'motif_omission_tof': '', 'methode_acces': '',
                'chaine_la_plus_faible': {'chaine': 1, 'raison': 'x'}}
        cles = {'pan': 'A', 'modules': 4, 'kwc': 2.2, 'azimut_deg': 180,
                'inclinaison_deg': 20, 'acces_solaire_moyen_pct': None,
                'acces_solaire_min_pct': None}
        html = _table_blocs([dict(cles, **bloc)], 'fr', 'du champ au sol')
        self.assertIn('la plus faible du champ au sol', html)
        self.assertNotIn('du toit', html)
