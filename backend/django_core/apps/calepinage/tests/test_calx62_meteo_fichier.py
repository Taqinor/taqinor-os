"""CALX62 — la série météo DÉPOSÉE par la société : lue, ou refusée en nommant.

CE QUI EST PROUVÉ ICI
---------------------
1. **La forme rendue est celle de PVGIS** — ``lire_serie_meteo`` rend le même
   document que ``ClientPvgis.serie_irradiance`` (CALX150) : mêmes clés, mêmes
   colonnes de point, même bloc ``serie_horaire`` (CALX142). La chaîne de
   pertes ne voit donc aucune différence entre les deux sources.
2. **La PROPRIÉTÉ qui compte** : un fichier de 8 760 lignes en irradiance de
   PLAN produit la MÊME cascade qu'une réponse PVGIS portant les mêmes
   valeurs — points identiques, série persistée identique, cascade identique.
   C'est ce qui autorise à substituer une source à l'autre.
3. **Les refus NOMMENT** : la colonne horizontale quand seule la GHI est là,
   la ligne quand un horodatage n'a pas de fuseau, la ligne quand le
   calendrier est troué, en doublon ou désordonné.
4. **σ ne se fabrique pas** : un fichier d'UNE année ne donne aucun σ mesuré
   (``services/p50p90.py::variabilite_interannuelle`` rend ``absente``), quel
   que soit le mode choisi par la société.
5. **La route existe** et elle est gardée : ``meteo-fichier``, POST seul,
   ``PeutGererCalepinage``, multipart.

LES FICHIERS D'ESSAI SONT SYNTHÉTIQUES, ET ASSUMÉS (D-CALX 7) : irradiances et
températures sont une courbe en cloche d'essai, elles ne décrivent aucune
station ni aucune installation réelle. La réponse PVGIS de la propriété est
fabriquée à partir des MÊMES valeurs, pour que la comparaison porte sur la
mécanique et non sur un jeu de chiffres.

Aucune base de données, aucun réseau : ``SimpleTestCase`` partout, transport
PVGIS injecté.

Run :
    python manage.py test apps.calepinage.tests.test_calx62_meteo_fichier -v2
"""
from __future__ import annotations

import importlib
import datetime
import json
import math
import pathlib

import os
import tempfile

from django.test import SimpleTestCase
from pvlib.iotools import read_epw

from apps.calepinage.services.meteo_fichier import (
    COLONNE_HORODATAGE,
    COLONNE_IRRADIANCE_PLAN,
    LIGNES_MAX,
    MOTIF_COMPOSANTES_ABSENTES_FICHIER,
    MeteoFichierRefuse,
    lire_serie_meteo,
)
from apps.calepinage.services.meteo_horizontale import lire_serie_horizontale
from apps.calepinage.services.p50p90 import variabilite_interannuelle
from apps.calepinage.services.pvgis_serie import (
    COLONNES_COMPOSANTES, ClientPvgis, _Cache,
)

ECHANTILLONS = (pathlib.Path(__file__).resolve().parents[1]
                / 'contract_samples')
CONTRAT = json.loads((ECHANTILLONS / 'calepinage_meteo_fichier.json')
                     .read_text(encoding='utf-8'))

#: Horodatage FIGÉ : un test ne dépend jamais de l'horloge murale.
OBTENUE_LE = '2026-09-21T09:00:00+00:00'

EN_TETE = ('horodatage;gi_w_m2;gb_i_w_m2;gd_i_w_m2;gr_i_w_m2;t2m_c;ws10m')


def _valeurs_essai(heure):
    """Une courbe en cloche d'ESSAI — aucune mesure, aucune station."""
    arche = max(0.0, math.sin(math.pi * (heure - 6) / 12.0))
    globale = round(900.0 * arche, 2)
    return {
        'gi_w_m2': globale,
        'gb_i_w_m2': round(globale * 0.75, 2),
        'gd_i_w_m2': round(globale * 0.2, 2),
        'gr_i_w_m2': round(globale * 0.05, 2),
        't2m_c': round(12.0 + 10.0 * arche, 2),
        'ws10m': 2.5,
    }


def _instants(nombre, *, depart=None, decalage_minutes=0, pas_minutes=60):
    """``nombre`` instants consécutifs, fuseau EXPLICITE."""
    fuseau = datetime.timezone(datetime.timedelta(minutes=decalage_minutes))
    debut = depart or datetime.datetime(2021, 1, 1, 0, 0, tzinfo=fuseau)
    return [debut + datetime.timedelta(minutes=pas_minutes * rang)
            for rang in range(nombre)]


def _csv(moments):
    """Le CSV d'essai : en-tête nommé, décimale « . », séparateur « ; »."""
    lignes = [EN_TETE]
    for moment in moments:
        valeurs = _valeurs_essai(moment.hour)
        lignes.append(';'.join([
            moment.isoformat(),
            str(valeurs['gi_w_m2']), str(valeurs['gb_i_w_m2']),
            str(valeurs['gd_i_w_m2']), str(valeurs['gr_i_w_m2']),
            str(valeurs['t2m_c']), str(valeurs['ws10m']),
        ]))
    return '\r\n'.join(lignes) + '\r\n'


def _lire(texte, **extra):
    parametres = {'fournisseur': 'Station d essai', 'nom_fichier': 'essai.csv',
                  'obtenue_le': OBTENUE_LE}
    parametres.update(extra)
    return lire_serie_meteo(texte.encode('utf-8'), **parametres)


class FormeRendueTest(SimpleTestCase):
    """Ce que la chaîne reçoit : la forme de ``serie_irradiance``."""

    def setUp(self):
        self.serie = _lire(_csv(_instants(24, decalage_minutes=60)))

    def test_les_cles_du_document_sont_celles_du_client_pvgis(self):
        for cle in ('service', 'points', 'composantes_disponibles',
                    'motif_composantes', 'serie_horaire', 'meteo', 'annees',
                    'url', 'depuis_cache'):
            self.assertIn(cle, self.serie, cle)
        self.assertEqual(self.serie['service'], 'fichier')
        self.assertIsNone(self.serie['url'])
        self.assertFalse(self.serie['depuis_cache'])

    def test_chaque_point_porte_les_colonnes_du_contrat(self):
        point = self.serie['points'][12]
        for colonne in ('annee', 'mois', 'jour', 'heure', 'gi_w_m2', 't2m_c',
                        'ws10m', 'h_sun_deg') + COLONNES_COMPOSANTES:
            self.assertIn(colonne, point, colonne)
        # Un fichier ne porte pas la hauteur du soleil : elle reste NULLE
        # plutôt que d'être calculée ici.
        self.assertIsNone(point['h_sun_deg'])
        self.assertEqual(point['gi_w_m2'], _valeurs_essai(12)['gi_w_m2'])

    def test_le_bloc_serie_horaire_est_celui_de_calx142(self):
        bloc = self.serie['serie_horaire']
        for cle in ('pas_minutes', 'tronquee', 'colonnes', 'points'):
            self.assertIn(cle, bloc, cle)
        self.assertEqual(bloc['pas_minutes'], 60)
        self.assertFalse(bloc['tronquee'])
        self.assertEqual(bloc['colonnes'],
                         CONTRAT['exemple']['serie']['colonnes'])

    def test_la_provenance_est_publiee_et_saisie(self):
        meteo = self.serie['meteo']
        self.assertEqual(meteo['service'], 'fichier')
        self.assertEqual(meteo['fournisseur'], 'Station d essai')
        self.assertEqual(meteo['fichier']['nom'], 'essai.csv')
        self.assertEqual(meteo['fichier']['lignes'], 24)
        self.assertEqual(len(meteo['fichier']['empreinte_sha256']), 64)
        self.assertEqual(meteo['obtenue_le'], OBTENUE_LE)
        # Les décalages sont ceux RÉELLEMENT lus dans le fichier.
        self.assertEqual(meteo['heure']['decalage_minutes'], [60])
        # Heure locale : la base reste NULLE — choisir entre heure standard et
        # heure légale à la place de la société serait une supposition.
        self.assertIsNone(meteo['heure']['base'])

    def test_aucune_cle_pvgis_nest_remplie_dune_valeur_plausible(self):
        meteo = self.serie['meteo']
        for cle in ('base_rayonnement', 'base_demandee', 'base_meteo', 'mode',
                    'url'):
            self.assertIsNone(meteo[cle], cle)
        for cle in ('lat', 'lon', 'altitude_m'):
            self.assertIsNone(meteo['point'][cle], cle)
        self.assertEqual(meteo['horizon']['origine'], 'aucun')

    def test_un_fichier_en_utc_declare_sa_base(self):
        serie = _lire(_csv(_instants(24, decalage_minutes=0)))
        self.assertEqual(serie['meteo']['heure']['decalage_minutes'], [0])
        self.assertEqual(serie['meteo']['heure']['base'], 'utc')


#: ACAL376 — des heures de JOUR : le repère réfléchi exige une globale > 0.
MIDI_ACAL376 = datetime.datetime(2021, 6, 1, 10, 0,
                                 tzinfo=datetime.timezone.utc)


class ComposantesTest(SimpleTestCase):
    """Sans les trois composantes, le motif UNIQUE du module est publié."""

    def test_sans_composantes_le_motif_est_celui_de_calx152(self):
        lignes = ['horodatage;gi_w_m2;t2m_c']
        for moment in _instants(3):
            lignes.append('{0};{1};{2}'.format(
                moment.isoformat(), _valeurs_essai(moment.hour)['gi_w_m2'],
                _valeurs_essai(moment.hour)['t2m_c']))
        serie = _lire('\r\n'.join(lignes))

        self.assertFalse(serie['composantes_disponibles'])
        # ACAL376 — le motif nomme la source RÉELLE : le fichier déposé, pas
        # « une réponse PVGIS » (aucun appel PVGIS n'a eu lieu).
        self.assertEqual(serie['motif_composantes'],
                         MOTIF_COMPOSANTES_ABSENTES_FICHIER)
        self.assertIn('fichier météo déposé', serie['motif_composantes'])
        self.assertNotIn('PVGIS', serie['motif_composantes'])
        for colonne in COLONNES_COMPOSANTES:
            self.assertIsNone(serie['points'][0][colonne])

    def test_avec_les_trois_composantes_elles_sont_disponibles(self):
        serie = _lire(_csv(_instants(3)))
        self.assertTrue(serie['composantes_disponibles'])
        self.assertIsNone(serie['motif_composantes'])

    # ACAL376 (reprise) — le CHEMIN DE PRODUCTION : la série qui entre dans
    # la chaîne naît de ``simulation._serie_de_chaine`` (via le fournisseur),
    # pas de la réponse brute. La source doit y survivre jusqu'aux étapes.
    @staticmethod
    def _servie_par_le_fournisseur(fichier=None, client=None):
        from apps.calepinage.services.simulation import _fournisseur_meteo

        fournisseur, _provenance = _fournisseur_meteo(
            client=client, decision={'fenetre_annees': (2021, 2021),
                                     'mode': None},
            document=None, fichier=fichier)
        return fournisseur(dict(PAN, kwc=2.0))

    def _motifs_et_repere(self, servie):
        from apps.calepinage.services.etapes import (
            acces_module, bifacial, horizon, iam, inter_rangees,
            ombrage_diffus, ombrage_proche)

        motifs = [iam.appliquer(servie, {})[1]['motif_omission']]
        for module in (acces_module, horizon, inter_rangees, ombrage_diffus,
                       ombrage_proche):
            motifs.append(module.motif_composantes_de(servie))
        return motifs, bifacial._repere_reflechi(servie)

    def test_acal376_fichier_sans_composantes_aucun_pvgis_par_la_chaine(self):
        lignes = ['horodatage;gi_w_m2;t2m_c']
        for moment in _instants(3, depart=MIDI_ACAL376):
            lignes.append('{0};{1};{2}'.format(
                moment.isoformat(), _valeurs_essai(moment.hour)['gi_w_m2'],
                _valeurs_essai(moment.hour)['t2m_c']))
        servie = self._servie_par_le_fournisseur(
            fichier=_lire('\r\n'.join(lignes)))

        motifs, (repere, motif_repere) = self._motifs_et_repere(servie)
        for motif in motifs:
            self.assertEqual(motif, MOTIF_COMPOSANTES_ABSENTES_FICHIER)
            self.assertNotIn('PVGIS', motif)
        self.assertIsNone(repere)
        self.assertIn('fichier météo déposé', motif_repere)
        self.assertNotIn('PVGIS', motif_repere)

    def test_acal376_fichier_avec_composantes_le_repere_dit_le_fichier(self):
        from apps.calepinage.services.etapes import bifacial

        servie = self._servie_par_le_fournisseur(
            fichier=_lire(_csv(_instants(3, depart=MIDI_ACAL376))))
        repere, _motif = bifacial._repere_reflechi(servie)
        self.assertEqual(repere['lecture'], bifacial.LECTURE_REPERE_FICHIER)
        self.assertNotIn('PVGIS', repere['lecture'])

    def test_acal376_une_etude_pvgis_garde_ses_textes_et_ses_nombres(self):
        from apps.calepinage.services.etapes import bifacial
        from apps.calepinage.services.pvgis_serie import (
            MOTIF_COMPOSANTES_ABSENTES)
        from apps.calepinage.services.simulation import COLONNE_ENTREE_CHAINE

        moments = _instants(3, depart=MIDI_ACAL376)
        charge = _reponse_pvgis(moments)
        client = ClientPvgis(_Transport(charge), cache=_Cache(),
                             dormir=lambda _s: None)
        servie = self._servie_par_le_fournisseur(client=client)
        # Les nombres : p_w = kWc × G(i), point par point, comme avant.
        self.assertEqual(servie['colonne_energie'], COLONNE_ENTREE_CHAINE)
        self.assertEqual(servie['pas_minutes'], 60)
        self.assertEqual(
            [point[COLONNE_ENTREE_CHAINE] for point in servie['points']],
            [2.0 * _valeurs_essai(moment.hour)['gi_w_m2']
             for moment in moments])
        repere, _motif = bifacial._repere_reflechi(servie)
        self.assertEqual(repere['lecture'], bifacial.LECTURE_REPERE_PVGIS)

        # Sans composantes : le motif PVGIS, mot pour mot, comme avant.
        for ligne in charge['outputs']['hourly']:
            for colonne in ('Gb(i)', 'Gd(i)', 'Gr(i)'):
                ligne.pop(colonne)
        client = ClientPvgis(_Transport(charge), cache=_Cache(),
                             dormir=lambda _s: None)
        servie = self._servie_par_le_fournisseur(client=client)
        motifs, (repere, motif_repere) = self._motifs_et_repere(servie)
        self.assertEqual(motifs, [MOTIF_COMPOSANTES_ABSENTES] * 6)
        self.assertIsNone(repere)
        self.assertEqual(motif_repere, bifacial.MOTIF_REFLECHIE_ABSENTE)


class RefusQuiNommentTest(SimpleTestCase):
    """Chaque refus pointe SA colonne — et sa ligne quand elle est connue."""

    def test_un_fichier_au_global_seul_est_accepte_et_marque_a_decomposer(self):
        # ACAL456 : le refus du global seul a disparu du dépôt ; c'est la
        # simulation qui exige le modèle de décomposition saisi.
        lignes = ['horodatage;ghi_w_m2;t2m_c',
                  '2021-01-15T13:00:00+01:00;780.0;19.8']
        serie = _lire('\r\n'.join(lignes))

        self.assertEqual(serie['plan_des_donnees'], 'horizontal')
        self.assertTrue(serie['a_decomposer'])
        self.assertEqual(serie['meteo']['composantes_origine'], 'deduites')
        self.assertIsNone(serie['points'][0]['dni_w_m2'])
        self.assertEqual(serie['points'][0]['ghi_w_m2'], 780.0)

    def test_sans_aucune_irradiance_de_plan_le_refus_nomme_la_colonne_attendue(self):
        lignes = ['horodatage;t2m_c', '2021-01-15T13:00:00+01:00;19.8']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))

        self.assertEqual(leve.exception.champ, COLONNE_IRRADIANCE_PLAN)

    def test_un_horodatage_sans_fuseau_est_refuse_en_nommant_la_ligne(self):
        lignes = ['horodatage;gi_w_m2', '2021-01-15T13:00:00;780.0']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))

        self.assertEqual(leve.exception.champ, COLONNE_HORODATAGE)
        self.assertEqual(leve.exception.ligne, 2)
        self.assertIn('fuseau', leve.exception.motif)

    def test_un_horodatage_illisible_est_refuse_en_nommant_la_ligne(self):
        lignes = ['horodatage;gi_w_m2', '15/01/2021 13h;780.0']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))

        self.assertEqual(leve.exception.champ, COLONNE_HORODATAGE)
        self.assertEqual(leve.exception.ligne, 2)

    def test_un_doublon_dheure_est_refuse_en_nommant_la_ligne(self):
        lignes = ['horodatage;gi_w_m2',
                  '2021-01-15T13:00:00+01:00;780.0',
                  '2021-01-15T13:00:00+01:00;790.0']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))

        self.assertEqual(leve.exception.ligne, 3)
        self.assertIn('répète', leve.exception.motif)

    def test_un_trou_dans_le_calendrier_est_refuse(self):
        lignes = ['horodatage;gi_w_m2',
                  '2021-01-15T13:00:00+01:00;780.0',
                  '2021-01-15T15:00:00+01:00;700.0']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))

        self.assertEqual(leve.exception.champ, COLONNE_HORODATAGE)
        self.assertIn('120 minutes', leve.exception.motif)

    def test_un_fichier_desordonne_est_refuse(self):
        lignes = ['horodatage;gi_w_m2',
                  '2021-01-15T14:00:00+01:00;700.0',
                  '2021-01-15T13:00:00+01:00;780.0']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))

        self.assertIn('croissant', leve.exception.motif)

    def test_une_irradiance_manquante_est_refusee_en_nommant_la_ligne(self):
        lignes = ['horodatage;gi_w_m2',
                  '2021-01-15T13:00:00+01:00;',
                  '2021-01-15T14:00:00+01:00;700.0']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))

        self.assertEqual(leve.exception.champ, COLONNE_IRRADIANCE_PLAN)
        self.assertEqual(leve.exception.ligne, 2)

    def test_un_fichier_vide_est_refuse(self):
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('')
        self.assertEqual(leve.exception.champ, 'fichier')

    def test_un_entete_seul_est_refuse(self):
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire(EN_TETE)
        self.assertEqual(leve.exception.champ, 'fichier')

    def test_la_borne_de_lignes_vient_du_calendrier(self):
        # Dix années bissextiles au pas horaire — la borne n'est pas un
        # chiffre choisi ici, elle est dérivée.
        self.assertEqual(LIGNES_MAX, 366 * 24 * 10)


class FormatsAdmisTest(SimpleTestCase):
    """Les deux séparateurs, et la décimale française."""

    def test_le_point_virgule_accepte_la_decimale_francaise(self):
        lignes = ['horodatage;gi_w_m2;t2m_c',
                  '2021-01-15T13:00:00+01:00;780,5;19,8']
        serie = _lire('\r\n'.join(lignes))
        self.assertEqual(serie['points'][0]['gi_w_m2'], 780.5)
        self.assertEqual(serie['points'][0]['t2m_c'], 19.8)

    def test_la_virgule_separatrice_est_admise(self):
        lignes = ['horodatage,gi_w_m2,t2m_c',
                  '2021-01-15T13:00:00+01:00,780.5,19.8']
        serie = _lire('\r\n'.join(lignes))
        self.assertEqual(serie['points'][0]['gi_w_m2'], 780.5)

    def test_un_cartouche_de_provenance_avant_lentete_est_traverse(self):
        lignes = ['Provenance;Station d essai',
                  '',
                  'horodatage;gi_w_m2',
                  '2021-01-15T13:00:00+01:00;780.0']
        serie = _lire('\r\n'.join(lignes))
        self.assertEqual(len(serie['points']), 1)


class _Transport:
    """Transport INJECTÉ : rejoue une charge fabriquée, jamais le réseau."""

    def __init__(self, charge):
        self.charge = charge
        self.appels = []

    def __call__(self, url, timeout_s):
        self.appels.append(url)
        return 200, json.dumps(self.charge)


def _reponse_pvgis(moments):
    """La réponse ``seriescalc`` qui porte EXACTEMENT les mêmes valeurs.

    ``H_sun`` est volontairement ABSENT : un fichier ne porte pas la hauteur
    du soleil, et la comparaison doit se faire sur ce que les DEUX sources
    peuvent publier.
    """
    horaire = []
    for moment in moments:
        valeurs = _valeurs_essai(moment.hour)
        horaire.append({
            'time': '{0:04d}{1:02d}{2:02d}:{3:02d}10'.format(
                moment.year, moment.month, moment.day, moment.hour),
            'G(i)': valeurs['gi_w_m2'],
            'Gb(i)': valeurs['gb_i_w_m2'],
            'Gd(i)': valeurs['gd_i_w_m2'],
            'Gr(i)': valeurs['gr_i_w_m2'],
            'T2m': valeurs['t2m_c'],
            'WS10m': valeurs['ws10m'],
        })
    return {
        'inputs': {
            'location': {'latitude': 33.5, 'longitude': -7.6,
                         'elevation': 50.0},
            'meteo_data': {'radiation_db': 'PVGIS-SARAH3',
                           'meteo_db': 'ERA5', 'year_min': 2021,
                           'year_max': 2021, 'use_horizon': True,
                           'horizon_db': 'DEM-calculated'},
        },
        'outputs': {'hourly': horaire},
    }


class ProprieteMemeCascadeTest(SimpleTestCase):
    """8 760 lignes en POA = la MÊME cascade qu'une réponse PVGIS jumelle."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.moments = _instants(8760, decalage_minutes=0)
        cls.fichier = _lire(_csv(cls.moments))
        client = ClientPvgis(
            _Transport(_reponse_pvgis(cls.moments)),
            cache=_Cache(), dormir=lambda _s: None)
        cls.pvgis = client.serie_irradiance(
            lat=33.5, lon=-7.6, inclinaison_deg=15.0, aspect_deg=0.0,
            annee_debut=2021, annee_fin=2021, composantes=True,
            obtenue_le=OBTENUE_LE)

    def test_les_deux_sources_portent_le_meme_nombre_de_points(self):
        self.assertEqual(len(self.fichier['points']), 8760)
        self.assertEqual(len(self.pvgis['points']),
                         len(self.fichier['points']))

    def test_point_par_point_les_deux_series_sont_identiques(self):
        for rang, (du_fichier, de_pvgis) in enumerate(
                zip(self.fichier['points'], self.pvgis['points'])):
            self.assertEqual(sorted(du_fichier), sorted(de_pvgis), rang)
            for colonne in sorted(de_pvgis):
                self.assertEqual(du_fichier[colonne], de_pvgis[colonne],
                                 'point {0}, colonne {1}'.format(rang,
                                                                 colonne))

    def test_la_serie_persistee_est_la_meme_des_deux_cotes(self):
        gauche = self.fichier['serie_horaire']
        droite = self.pvgis['serie_horaire']
        self.assertEqual(gauche['colonnes'], droite['colonnes'])
        self.assertEqual(gauche['pas_minutes'], droite['pas_minutes'])
        self.assertEqual(gauche['tronquee'], droite['tronquee'])
        self.assertEqual(len(gauche['points']), len(droite['points']))

    def test_la_cascade_calculee_sur_lune_vaut_celle_de_lautre(self):
        from apps.calepinage.services.chaine_pertes import appliquer_chaine

        _serie_g, cascade_g = appliquer_chaine(self.fichier['serie_horaire'])
        _serie_d, cascade_d = appliquer_chaine(self.pvgis['serie_horaire'])
        self.assertEqual(cascade_g['total_pct'], cascade_d['total_pct'])
        self.assertEqual(cascade_g['ordre'], cascade_d['ordre'])
        self.assertEqual(
            [(etape['etape'], etape['kwh_avant'], etape['kwh_apres'])
             for etape in cascade_g['etapes']],
            [(etape['etape'], etape['kwh_avant'], etape['kwh_apres'])
             for etape in cascade_d['etapes']])


class SigmaNonMesurableTest(SimpleTestCase):
    """Une seule année de fichier ⇒ AUCUN σ mesuré, quel que soit le mode."""

    def test_un_fichier_dune_annee_ne_donne_aucun_sigma_mesure(self):
        serie = _lire(_csv(_instants(48)))
        self.assertEqual(serie['annees'], [2021])

        # Le total annuel d'ESSAI : une seule année, donc une seule valeur.
        sigma, origine, annees = variabilite_interannuelle({2021: 12345.0})
        self.assertIsNone(
            sigma, "Un écart-type sur une seule année n'existe pas : le mode "
                   'pluriannuel doit refuser σ plutôt que d\'en fabriquer un.')
        self.assertEqual(origine, 'absente')
        self.assertEqual(annees, 1)

    def test_deux_annees_dans_le_fichier_sont_bien_enumerees(self):
        depart = datetime.datetime(2021, 12, 31, 22, 0,
                                   tzinfo=datetime.timezone.utc)
        serie = _lire(_csv(_instants(6, depart=depart)))
        self.assertEqual(serie['annees'], [2021, 2022])


class RouteEnregistreeTest(SimpleTestCase):
    """La porte existe, et elle est gardée."""

    def test_laction_meteo_fichier_est_routee_en_post_multipart(self):
        importlib.import_module('apps.calepinage.urls')
        from apps.calepinage.views.calepinages import CalepinageViewSet

        actions = {methode.__name__: methode
                   for methode in CalepinageViewSet.get_extra_actions()}
        self.assertIn('meteo_fichier', actions)
        action = actions['meteo_fichier']
        self.assertEqual(action.url_path, 'meteo-fichier')
        # ACAL146 — GET sert le fichier retenu : lecture pour GET, gestion
        # pour POST (une seule garde choisie par la méthode). ACAL148 —
        # DELETE retire le fichier retenu (même garde : gestion).
        self.assertEqual(set(action.mapping), {'get', 'post', 'delete'})
        self.assertEqual(
            [garde.__name__ for garde in action.kwargs['permission_classes']],
            ['PeutLireOuEcrireCalepinage'])
        self.assertEqual(
            [parseur.__name__
             for parseur in action.kwargs['parser_classes']],
            ['MultiPartParser'])


class ContratCommitteTest(SimpleTestCase):
    """L'échantillon committé décrit bien ce que le service rend."""

    def test_lendpoint_est_celui_de_la_porte(self):
        self.assertTrue(CONTRAT['endpoint'].startswith('POST '))
        self.assertTrue(
            CONTRAT['endpoint'].rstrip('/').endswith('meteo-fichier'))

    def test_le_bloc_meteo_de_lexemple_porte_les_memes_cles_que_le_service(self):
        attendu = _lire(_csv(_instants(3, decalage_minutes=60)))['meteo']
        self.assertEqual(sorted(CONTRAT['exemple']['meteo']), sorted(attendu))
        self.assertEqual(sorted(CONTRAT['exemple']['meteo']['fichier']),
                         sorted(attendu['fichier']))
        self.assertEqual(sorted(CONTRAT['exemple']['meteo']['heure']),
                         sorted(attendu['heure']))

    def test_le_resume_de_serie_de_lexemple_porte_les_memes_cles(self):
        exemple = CONTRAT['exemple']['serie']
        for cle in ('points', 'annees', 'pas_minutes', 'tronquee', 'colonnes',
                    'composantes_disponibles', 'motif_composantes'):
            self.assertIn(cle, exemple, cle)
        # Le nombre de points, jamais les points eux-mêmes.
        self.assertIsInstance(exemple['points'], int)

    def test_le_refus_committe_dune_composante_seule_est_celui_du_service(self):
        lignes = ['horodatage,ghi_w_m2,dhi_w_m2',
                  '2021-01-15T13:00:00+01:00,780.0,100.0']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))
        self.assertEqual(CONTRAT['exemple_refus_composante_seule']['dni_w_m2'][0],
                         leve.exception.motif)
        self.assertNotIn('exemple_refus_horizontal', CONTRAT)

    def test_lexemple_committe_du_global_seul_est_celui_du_service(self):
        lignes = ['horodatage;ghi_w_m2', '2021-01-15T13:00:00+01:00;780.0']
        serie = _lire('\r\n'.join(lignes))
        exemple = CONTRAT['exemple_global_seul_accepte']
        self.assertEqual(exemple['meteo']['composantes_origine'],
                         serie['meteo']['composantes_origine'])
        self.assertEqual(exemple['message'], CONTRAT['exemple']['message'])

    def test_le_refus_sans_fuseau_committe_est_celui_que_le_service_leve(self):
        lignes = ['horodatage;gi_w_m2', '2021-01-15T13:00:00;780.0']
        with self.assertRaises(MeteoFichierRefuse) as leve:
            _lire('\r\n'.join(lignes))
        self.assertEqual(CONTRAT['exemple_refus_sans_fuseau']['horodatage'][0],
                         leve.exception.motif)
        self.assertEqual(CONTRAT['exemple_refus_sans_fuseau']['ligne'],
                         leve.exception.ligne)

    def test_le_refus_sans_fournisseur_committe_est_celui_de_la_vue(self):
        from apps.calepinage.views.meteo_fichier import SANS_FOURNISSEUR

        self.assertEqual(
            CONTRAT['exemple_refus_sans_fournisseur']['fournisseur'][0],
            SANS_FOURNISSEUR)

    def test_le_message_committe_est_celui_de_la_vue(self):
        from apps.calepinage.views.meteo_fichier import MESSAGE_DEPOSE

        self.assertEqual(CONTRAT['exemple']['message'], MESSAGE_DEPOSE)


# --- ACAL454 : le fichier météo HORIZONTAL (EPW / CSV) -----------------------
TMY_CASABLANCA = (pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'
                  / 'tmy_casablanca.json')


def _lignes_reelles():
    """Les 288 heures RÉELLES de ``tmy_casablanca.json`` (G(h), Gb(n), Gd(h))."""
    donnees = json.loads(TMY_CASABLANCA.read_text(encoding='utf-8'))
    return donnees['outputs']['tmy_hourly']


def _epw(lignes, *, fuseau='0.0', manquant=None, decaler_ghi=False):
    """Un EPW minimal (8 lignes d'en-tête, 35 colonnes) à partir de valeurs réelles.

    ``lignes`` : ``[(annee, mois, jour, heure_epw, réel)]``. ``manquant`` =
    ``(index, colonne EPW)`` écrit le code 9999 ; ``decaler_ghi`` fabrique le
    mutant « GHI décalée d'un rang ».
    """
    entete = [
        'LOCATION,Casablanca,,MAR,PVGIS,000000,33.5,-7.6,%s,139.0' % fuseau,
        'DESIGN CONDITIONS,0', 'TYPICAL/EXTREME PERIODS,0',
        'GROUND TEMPERATURES,0', 'HOLIDAYS/DAYLIGHT SAVINGS,No,0,0,0',
        'COMMENTS 1,essai', 'COMMENTS 2,essai',
        'DATA PERIODS,1,1,Data,Sunday,1/1,12/31']
    corps = []
    for index, (annee, mois, jour, heure, reel) in enumerate(lignes):
        cases = ['0'] * 35
        cases[0:5] = [str(annee), str(mois), str(jour), str(heure), '60']
        cases[6] = str(reel['T2m'])
        cases[13] = str(lignes[index - 1][4]['G(h)'] if decaler_ghi
                        else reel['G(h)'])
        cases[14] = str(reel['Gb(n)'])
        cases[15] = str(reel['Gd(h)'])
        cases[21] = str(reel['WS10m'])
        if manquant and manquant[0] == index:
            cases[manquant[1]] = '9999'
        corps.append(','.join(cases))
    return '\n'.join(entete + corps) + '\n'


def _csv_horizontal(lignes):
    sortie = ['horodatage,ghi_w_m2,dni_w_m2,dhi_w_m2,t2m_c,ws10m']
    for annee, mois, jour, heure, reel in lignes:
        sortie.append('%04d-%02d-%02dT%02d:00:00+00:00,%s,%s,%s,%s,%s' % (
            annee, mois, jour, heure - 1, reel['G(h)'], reel['Gb(n)'],
            reel['Gd(h)'], reel['T2m'], reel['WS10m']))
    return '\n'.join(sortie) + '\n'


def _quarante_huit_heures():
    """48 h consécutives (15 et 16 janvier 2020) : dates posées, valeurs réelles."""
    reelles = _lignes_reelles()[:48]
    return [(2020, 1, 15 + rang // 24, rang % 24 + 1, reel)
            for rang, reel in enumerate(reelles)]


def _tmy_complet():
    lignes = []
    for reel in _lignes_reelles():
        temps = reel['time(UTC)']
        lignes.append((int(temps[:4]), int(temps[4:6]), int(temps[6:8]),
                       int(temps[9:11]) + 1, reel))
    return lignes


def _pvlib(texte):
    """La référence : ``pvlib.iotools.read_epw`` sur le même texte."""
    descripteur, chemin = tempfile.mkstemp(suffix='.epw')
    try:
        with os.fdopen(descripteur, 'w', encoding='utf-8') as sortie:
            sortie.write(texte)
        donnees, _meta = read_epw(chemin)
    finally:
        os.remove(chemin)
    return donnees


class SerieHorizontaleTest(SimpleTestCase):

    def _verifier_contre_pvlib(self, serie, texte):
        reference = _pvlib(texte)
        self.assertEqual(len(serie['points']), len(reference))
        for point, (instant, ligne) in zip(serie['points'], reference.iterrows()):
            self.assertEqual(
                (point['annee'], point['mois'], point['jour'], point['heure']),
                (instant.year, instant.month, instant.day, instant.hour))
            self.assertAlmostEqual(point['ghi_w_m2'], ligne['ghi'])
            self.assertAlmostEqual(point['dni_w_m2'], ligne['dni'])
            self.assertAlmostEqual(point['dhi_w_m2'], ligne['dhi'])
            self.assertAlmostEqual(point['t2m_c'], ligne['temp_air'])
            self.assertAlmostEqual(point['ws10m'], ligne['wind_speed'])

    def test_epw_et_csv_equivalents_rendent_les_instants_et_valeurs_de_pvlib(self):
        lignes = _quarante_huit_heures()
        texte = _epw(lignes)
        epw = lire_serie_horizontale(texte, format='epw', fournisseur='PVGIS',
                                     obtenue_le=OBTENUE_LE)
        csv = lire_serie_horizontale(_csv_horizontal(lignes), format='csv',
                                     fournisseur='PVGIS', obtenue_le=OBTENUE_LE)
        self._verifier_contre_pvlib(epw, texte)
        self.assertEqual(epw['points'], csv['points'])
        self.assertEqual(epw['plan_des_donnees'], 'horizontal')
        self.assertEqual(epw['meteo']['service'], 'fichier')
        self.assertEqual(epw['meteo']['fournisseur'], 'PVGIS')
        self.assertEqual(len(epw['meteo']['fichier']['empreinte_sha256']), 64)
        self.assertGreater(max(p['ghi_w_m2'] for p in epw['points']), 0)

    def test_un_ghi_decale_d_un_rang_sort_de_pvlib(self):
        lignes = _quarante_huit_heures()
        serie = lire_serie_horizontale(_epw(lignes), format='epw')
        decalee = _pvlib(_epw(lignes, decaler_ghi=True))
        self.assertNotEqual([p['ghi_w_m2'] for p in serie['points']],
                            list(decalee['ghi']))

    def test_une_annee_type_est_publiee_tmy_sans_annees(self):
        texte = _epw(_tmy_complet())
        serie = lire_serie_horizontale(texte, format='epw')
        self.assertEqual(serie['mode'], 'tmy')
        self.assertEqual(serie['annees'], [])
        self.assertEqual(serie['meteo']['mode'], 'tmy')
        self._verifier_contre_pvlib(serie, texte)

    def test_une_valeur_manquante_refuse_en_nommant_ligne_et_colonne(self):
        texte = _epw(_quarante_huit_heures(), manquant=(20, 13))
        with self.assertRaises(MeteoFichierRefuse) as refus:
            lire_serie_horizontale(texte, format='epw')
        self.assertEqual(refus.exception.champ, 'ghi_w_m2')
        self.assertEqual(refus.exception.ligne, 8 + 20 + 1)

    def test_un_csv_sans_colonne_dni_est_refuse_en_la_nommant(self):
        texte = '\n'.join(['horodatage,ghi_w_m2,dhi_w_m2',
                           '2020-01-15T00:00:00+00:00,0,0']) + '\n'
        with self.assertRaises(MeteoFichierRefuse) as refus:
            lire_serie_horizontale(texte, format='csv')
        self.assertEqual(refus.exception.champ, 'dni_w_m2')
        # D-ACAL-228 : dire d'abord CE QUE c'est, puis le nom exact de la colonne à mettre dans le fichier.
        self.assertTrue(refus.exception.motif.startswith(
            'Le rayonnement direct normal (colonne « dni_w_m2 ») manque dans ce fichier horizontal'),
            refus.exception.motif)

    def test_chaque_colonne_de_rayonnement_se_dit_en_mots_avant_son_nom(self):
        from apps.calepinage.services.meteo_fichier import _colonne_en_mots

        self.assertEqual(_colonne_en_mots('dni_w_m2'), 'le rayonnement direct normal (colonne « dni_w_m2 »)')
        self.assertEqual(_colonne_en_mots('dhi_w_m2'), 'le rayonnement diffus horizontal (colonne « dhi_w_m2 »)')
        self.assertEqual(_colonne_en_mots('ghi_w_m2'), 'le rayonnement global horizontal (colonne « ghi_w_m2 »)')
        self.assertEqual(_colonne_en_mots('horodatage'), 'la colonne « horodatage »')

    def test_un_epw_sans_fuseau_est_refuse_en_nommant_la_ligne_1(self):
        texte = _epw(_quarante_huit_heures()).replace(
            'MAR,PVGIS,000000,33.5,-7.6,0.0,139.0', 'MAR,PVGIS,000000,33.5,-7.6', 1)
        with self.assertRaises(MeteoFichierRefuse) as refus:
            lire_serie_horizontale(texte, format='epw')
        self.assertEqual(refus.exception.ligne, 1)


# --- ACAL455 : la série HORIZONTALE transposée vers le plan de chaque pan -----
METEO_CONTRAT = json.loads((ECHANTILLONS / 'calepinage_meteo.json')
                           .read_text(encoding='utf-8'))

#: Le pan de la tâche : inclinaison 20°, azimut de FACE 200° (PVGIS : +20°).
PAN = {'inclinaison_deg': 20.0, 'azimut_pvgis_deg': 20.0,
       'lat': 33.5, 'lon': -7.6}
ALBEDO_ESSAI = 0.2


def _reglages(modele='isotropic', albedo=ALBEDO_ESSAI, decomposition=None):
    valeurs = {}
    if decomposition is not None:
        valeurs['modele_decomposition'] = {'valeur': decomposition,
                                           'source': 'societe'}
    if modele is not None:
        valeurs['modele_transposition'] = {'valeur': modele, 'source': 'societe'}
    if albedo is not None:
        valeurs['albedo_mensuel'] = {'valeur': albedo, 'source': 'mesure'}
    return {'reglages_simulation': valeurs}


def _serie_horizontale_deposee():
    """Le CSV horizontal de 48 h RÉELLES, lu par la porte du dépôt."""
    return lire_serie_meteo(_csv_horizontal(_quarante_huit_heures()).encode(
        'utf-8'), fournisseur='PVGIS', obtenue_le=OBTENUE_LE)


def _pvlib_direct(points, modele, *, dz=0.0, da=0.0):
    """``get_total_irradiance`` appelé DIRECTEMENT, soleil de pvlib, mi-heure UTC."""
    import numpy as np
    import pandas as pd
    from pvlib import atmosphere, irradiance, solarposition

    instants = pd.DatetimeIndex([datetime.datetime(
        p['annee'], p['mois'], p['jour'], p['heure']) + datetime.timedelta(
        minutes=30) for p in points], tz='UTC')
    soleil = solarposition.get_solarposition(instants, PAN['lat'], PAN['lon'])
    zenith = soleil['zenith'].to_numpy() + dz
    rendu = irradiance.get_total_irradiance(
        PAN['inclinaison_deg'], 200.0, zenith,
        soleil['azimuth'].to_numpy() + da,
        np.array([p['dni_w_m2'] for p in points]),
        np.array([p['ghi_w_m2'] for p in points]),
        np.array([p['dhi_w_m2'] for p in points]),
        dni_extra=irradiance.get_extra_radiation(instants).to_numpy(),
        airmass=atmosphere.get_relative_airmass(zenith),
        albedo=np.full(len(points), ALBEDO_ESSAI), model=modele)
    return {cle: np.asarray(valeur, dtype=float) for cle, valeur in rendu.items()}


class TranspositionTest(SimpleTestCase):
    """ACAL455 — chaque pan reçoit SA série, transposée par pvlib, modèle nommé."""

    def setUp(self):
        from apps.calepinage.services.transposition import (
            transposer_serie_horizontale)
        self.transposer = transposer_serie_horizontale
        self.serie = _serie_horizontale_deposee()

    def test_le_depot_route_un_csv_horizontal_complet_vers_acal454(self):
        self.assertEqual(self.serie['plan_des_donnees'], 'horizontal')
        self.assertEqual(len(self.serie['points']), 48)
        self.assertIn('serie_horaire', self.serie)

    def test_isotrope_valeurs_derivees_a_la_main(self):
        """Liu et Jordan : diffus = dhi·(1+cos β)/2, réfléchi = ghi·ρ·(1−cos β)/2.

        β = 20° ⇒ (1+cos β)/2 = 0,969846…, (1−cos β)/2 = 0,030153… ; ρ = 0,2.
        Ni le soleil ni le modèle de pvlib n'entrent dans ces deux colonnes.
        """
        rendu = self.transposer(self.serie, PAN, _reglages('isotropic'))
        cos_b = math.cos(math.radians(20.0))
        for brut, point in zip(self.serie['points'], rendu['points']):
            self.assertAlmostEqual(point['gd_i_w_m2'],
                                   brut['dhi_w_m2'] * (1 + cos_b) / 2, delta=1e-9)
            self.assertAlmostEqual(point['gr_i_w_m2'],
                                   brut['ghi_w_m2'] * ALBEDO_ESSAI * (1 - cos_b) / 2,
                                   delta=1e-9)
            self.assertAlmostEqual(
                point['gi_w_m2'], point['gb_i_w_m2'] + point['gd_i_w_m2']
                + point['gr_i_w_m2'], delta=1e-9)
        self.assertTrue(rendu['composantes_disponibles'])
        self.assertGreater(max(p['gi_w_m2'] for p in rendu['points']), 0)

    def test_perez_contre_pvlib_a_la_tolerance_derivee(self):
        """La tolérance n'est pas posée : c'est l'écart de poa_global que pvlib
        lui-même produit quand SA position du soleil bouge de 0,02° (au-dessus
        des 0,017° mesurés entre les deux calculs, mémo calx198 §4)."""
        rendu = self.transposer(self.serie, PAN, _reglages('perez'))
        points = self.serie['points']
        reference = _pvlib_direct(points, 'perez')
        tolerance = 0.0
        for dz, da in ((0.02, 0.0), (-0.02, 0.0), (0.0, 0.02), (0.0, -0.02)):
            perturbe = _pvlib_direct(points, 'perez', dz=dz, da=da)
            tolerance = max(tolerance, float(max(
                abs(perturbe['poa_global'] - reference['poa_global']))))
        self.assertGreater(tolerance, 0.0)
        colonnes = (('gi_w_m2', 'poa_global'), ('gb_i_w_m2', 'poa_direct'),
                    ('gd_i_w_m2', 'poa_sky_diffuse'),
                    ('gr_i_w_m2', 'poa_ground_diffuse'))
        for rang, point in enumerate(rendu['points']):
            for nous, eux in colonnes:
                self.assertAlmostEqual(point[nous], reference[eux][rang],
                                       delta=tolerance, msg=(rang, nous))

    def test_le_bloc_transposition_nomme_modele_reference_et_albedo(self):
        rendu = self.transposer(self.serie, PAN, _reglages('perez'))
        bloc = rendu['meteo']['transposition']
        self.assertEqual(bloc['modele'], 'perez')
        self.assertIn('Perez', bloc['reference'])
        self.assertIn('allsitescomposite1990', bloc['reference'])
        self.assertEqual(bloc['albedo'], {'valeur': [ALBEDO_ESSAI] * 12,
                                          'source': 'mesure'})
        attendu = METEO_CONTRAT['exemple_horizontal']['meteo']['transposition']
        self.assertEqual(sorted(attendu), sorted(bloc))
        # Revue lot 6 — la TRACE d'un résultat calculé avec l'instant partagé :
        # un fichier horizontal porte instant_soleil au milieu de l'heure (30 min),
        # convention nommée, sans hypothèse ; les étapes lisent le même instant.
        self.assertEqual(bloc['instant_soleil'], {
            'minutes_apres_l_heure': 30,
            'source': "convention : milieu de l'heure de la série horaire",
            'hypothese': ''})
        from apps.calepinage.services import etapes
        point = dict(rendu['points'][0])
        instant = etapes.instant_utc(point, rendu['meteo'])
        self.assertEqual(instant.minute if instant else None, 30)
        self.assertEqual(sorted(attendu['albedo']), sorted(bloc['albedo']))
        self.assertIn(attendu['modele'], ('isotropic', 'haydavies', 'perez'))

    def test_un_reglage_absent_refuse_en_nommant_le_reglage_par_son_libelle_d_ecran(self):
        # Le chemin technique reste le ``champ`` du refus (l'écran y pose la phrase) ; la PHRASE nomme le
        # réglage par le libellé de la ``<legend>`` de l'écran des réglages — jamais par sa clé.
        from apps.calepinage.services.pvgis_serie import EntreeInvalide

        for reglages, cle, libelle in (
                (_reglages(modele=None), 'parametres.simulation.modele_transposition',
                 "Modèle de transposition d'un fichier météo horizontal vers le plan"),
                (_reglages(albedo=None), 'parametres.simulation.albedo_mensuel',
                 'Albédo du sol, mois par mois'),
                (_reglages(albedo=[0.2] * 5), 'parametres.simulation.albedo_mensuel',
                 'Albédo du sol, mois par mois')):
            with self.assertRaises(EntreeInvalide) as refus:
                self.transposer(self.serie, PAN, reglages)
            self.assertEqual(refus.exception.champ, cle)
            phrase = str(refus.exception)
            self.assertIn('« %s »' % libelle, phrase)
            self.assertNotIn('parametres.simulation', phrase)
            self.assertNotIn('simulation.albedo_mensuel', phrase)
            self.assertNotIn('modele_transposition', phrase)
        with self.assertRaises(EntreeInvalide) as refus:
            self.transposer(self.serie, dict(PAN, lat=None), _reglages())
        self.assertEqual(refus.exception.champ, 'site.pin')

    def test_deux_decalages_refusent_en_nommant_le_decalage_du_fichier_sans_sa_cle(self):
        from apps.calepinage.services.pvgis_serie import EntreeInvalide

        serie = dict(self.serie)
        serie['meteo'] = json.loads(json.dumps(self.serie['meteo']))
        serie['meteo']['heure']['decalage_minutes'] = [0, 60]
        with self.assertRaises(EntreeInvalide) as refus:
            self.transposer(serie, PAN, _reglages())
        self.assertEqual(refus.exception.champ, 'meteo.heure.decalage_minutes')
        phrase = str(refus.exception)
        self.assertIn('décalage horaire du fichier météo', phrase)
        self.assertNotIn('decalage_minutes', phrase)
        self.assertNotIn('meteo.heure', phrase)

    def test_le_fournisseur_sert_une_serie_par_pan(self):
        from apps.calepinage.services.simulation import _fournisseur_meteo

        fournisseur, provenance = _fournisseur_meteo(
            client=None, decision={'fenetre_annees': None}, document=None,
            fichier=self.serie, contexte=_reglages('haydavies'))
        sud = fournisseur(dict(PAN, kwc=1.0))
        est = fournisseur(dict(PAN, azimut_pvgis_deg=-90.0, kwc=1.0))
        self.assertNotEqual([p['gi_w_m2'] for p in sud['points']],
                            [p['gi_w_m2'] for p in est['points']])
        self.assertEqual(
            provenance['provenance']['transposition']['modele'], 'haydavies')

    def test_un_fichier_de_plan_reste_servi_tel_quel(self):
        from apps.calepinage.services.simulation import _fournisseur_meteo

        plan = _lire(_csv(_instants(3, decalage_minutes=60)))
        fournisseur, provenance = _fournisseur_meteo(
            client=None, decision={'fenetre_annees': None}, document=None,
            fichier=plan, contexte=_reglages(modele=None, albedo=None))
        servie = fournisseur(dict(PAN, kwc=1.0))
        self.assertEqual([p['gi_w_m2'] for p in servie['points']],
                         [p['gi_w_m2'] for p in plan['points']])
        self.assertNotIn('transposition', provenance['provenance'])


# --- ACAL456 : direct et diffus DÉDUITS d'un global horizontal seul -----------
def _csv_global_seul(lignes):
    sortie = ['horodatage,ghi_w_m2,t2m_c,ws10m']
    for annee, mois, jour, heure, reel in lignes:
        sortie.append('%04d-%02d-%02dT%02d:00:00+00:00,%s,%s,%s' % (
            annee, mois, jour, heure - 1, reel['G(h)'], reel['T2m'], reel['WS10m']))
    return '\n'.join(sortie) + '\n'


def _zenith_instants_pvlib(points, dz=0.0):
    import pandas as pd
    from pvlib import solarposition

    instants = pd.DatetimeIndex([datetime.datetime(
        p['annee'], p['mois'], p['jour'], p['heure']) + datetime.timedelta(
        minutes=30) for p in points], tz='UTC')
    soleil = solarposition.get_solarposition(instants, PAN['lat'], PAN['lon'])
    return instants, soleil['zenith'].to_numpy() + dz


def _dni_dhi_pvlib(points, modele, dz=0.0):
    """La référence : ``pvlib.irradiance.erbs`` / ``disc`` appelé dans le test."""
    import numpy as np
    from pvlib import irradiance

    instants, zenith = _zenith_instants_pvlib(points, dz)
    ghi = np.array([p['ghi_w_m2'] for p in points], dtype=float)
    if modele == 'erbs':
        rendu = irradiance.erbs(ghi, zenith, instants)
        dni, dhi = rendu['dni'].to_numpy(), rendu['dhi'].to_numpy()
    else:
        dni = irradiance.disc(ghi, zenith, instants)['dni'].to_numpy()
        dhi = ghi - dni * np.cos(np.radians(zenith))
    nuit = zenith >= 90.0
    return np.where(nuit, 0.0, dni), np.where(nuit, 0.0, dhi)


class DecompositionTest(SimpleTestCase):
    """ACAL456 — le global seul, décomposé par un modèle pvlib NOMMÉ."""

    def setUp(self):
        from apps.calepinage.services.transposition import (
            transposer_serie_horizontale)
        self.transposer = transposer_serie_horizontale
        self.lignes = _quarante_huit_heures()
        self.serie = lire_serie_meteo(
            _csv_global_seul(self.lignes).encode('utf-8'),
            fournisseur='PVGIS', obtenue_le=OBTENUE_LE)
        self.complete = _serie_horizontale_deposee()

    def test_le_depot_accepte_le_global_seul(self):
        self.assertTrue(self.serie['a_decomposer'])
        self.assertEqual(len(self.serie['points']), 48)
        self.assertEqual([p['ghi_w_m2'] for p in self.serie['points']],
                         [p['ghi_w_m2'] for p in self.complete['points']])
        self.assertEqual(self.serie['meteo']['composantes_origine'], 'deduites')
        self.assertEqual(self.complete['meteo']['composantes_origine'], 'mesurees')
        self.assertFalse(self.complete['a_decomposer'])

    def test_dni_dhi_sortent_du_meme_modele_pvlib_que_dans_le_test(self):
        from apps.calepinage.services.decomposition import deduire_direct_diffus

        points = self.serie['points']
        instants, zenith = _zenith_instants_pvlib(points)
        naifs = [i.to_pydatetime().replace(tzinfo=None) for i in instants]
        for modele in ('erbs', 'disc'):
            ref_dni, ref_dhi = _dni_dhi_pvlib(points, modele)
            dni, dhi = deduire_direct_diffus(
                [p['ghi_w_m2'] for p in points], zenith, naifs, modele)
            for rang in range(len(points)):
                self.assertAlmostEqual(dni[rang], ref_dni[rang], delta=1e-9)
                self.assertAlmostEqual(dhi[rang], ref_dhi[rang], delta=1e-9)
            self.assertGreater(max(dni), 0.0)

    def test_coherence_physique_dni_cos_plus_dhi_egale_ghi(self):
        import numpy as np

        from apps.calepinage.services.decomposition import deduire_direct_diffus

        points = self.serie['points']
        instants, zenith = _zenith_instants_pvlib(points)
        naifs = [i.to_pydatetime().replace(tzinfo=None) for i in instants]
        ghi = np.array([p['ghi_w_m2'] for p in points])
        for modele in ('erbs', 'disc'):
            dni, dhi = deduire_direct_diffus(ghi, zenith, naifs, modele)
            jour = zenith < 87.0  # borne max_zenith de pvlib
            bilan = np.array(dni) * np.cos(np.radians(zenith)) + np.array(dhi)
            self.assertLess(float(max(abs(bilan[jour] - ghi[jour]))), 1e-6, modele)

    def test_la_nuit_dni_et_dhi_sont_nuls_sans_valeur_inventee(self):
        from apps.calepinage.services.decomposition import deduire_direct_diffus

        instants = [datetime.datetime(2020, 1, 15, 1, 30)] * 2
        for modele in ('erbs', 'disc'):
            self.assertEqual(
                deduire_direct_diffus([0.0, 3.0], [120.0, 95.0], instants, modele),
                ([0.0, 0.0], [0.0, 0.0]))

    def test_la_serie_transposee_vient_de_la_decomposition_puis_de_la_transposition(self):
        points = self.serie['points']

        def chaine(dz=0.0, da=0.0):
            dni, dhi = _dni_dhi_pvlib(points, 'erbs', dz)
            copies = [dict(p, dni_w_m2=float(a), dhi_w_m2=float(b))
                      for p, a, b in zip(points, dni, dhi)]
            return _pvlib_direct(copies, 'isotropic', dz=dz, da=da)

        reference = chaine()
        tolerance = max(float(max(abs(chaine(dz, da)['poa_global']
                                      - reference['poa_global'])))
                        for dz, da in ((0.02, 0.0), (-0.02, 0.0), (0.0, 0.02)))
        self.assertGreater(tolerance, 0.0)
        rendu = self.transposer(self.serie, PAN, _reglages(
            'isotropic', decomposition='erbs'))
        for rang, point in enumerate(rendu['points']):
            self.assertAlmostEqual(point['gi_w_m2'], reference['poa_global'][rang],
                                   delta=tolerance, msg=rang)
        # La décomposition n'est pas une copie du fichier complet.
        mesure = self.transposer(self.complete, PAN, _reglages('isotropic'))
        self.assertNotEqual([p['gi_w_m2'] for p in rendu['points']],
                            [p['gi_w_m2'] for p in mesure['points']])

    def test_le_bloc_meteo_marque_les_composantes_deduites(self):
        rendu = self.transposer(self.serie, PAN, _reglages(
            'perez', decomposition='disc'))
        meteo = rendu['meteo']
        self.assertEqual(meteo['composantes_origine'], 'deduites')
        self.assertEqual(meteo['decomposition']['modele'], 'disc')
        self.assertIn('Maxwell', meteo['decomposition']['reference'])
        self.assertEqual(meteo['decomposition']['hypothese'],
                         'composantes déduites du global, non mesurées')
        attendu = METEO_CONTRAT['exemple_horizontal_deduit']['meteo']
        self.assertEqual(sorted(attendu['decomposition']),
                         sorted(meteo['decomposition']))
        self.assertEqual(attendu['composantes_origine'],
                         meteo['composantes_origine'])
        self.assertIn(attendu['decomposition']['modele'], ('erbs', 'disc'))

    def test_un_fichier_aux_composantes_mesurees_ne_publie_pas_de_decomposition(self):
        rendu = self.transposer(self.complete, PAN, _reglages('isotropic'))
        self.assertEqual(rendu['meteo']['composantes_origine'], 'mesurees')
        self.assertNotIn('decomposition', rendu['meteo'])
        self.assertEqual(
            METEO_CONTRAT['exemple_horizontal']['meteo']['composantes_origine'],
            'mesurees')

    def test_le_reglage_absent_refuse_en_nommant_la_cle_sans_choisir_a_sa_place(self):
        from apps.calepinage.services.pvgis_serie import EntreeInvalide

        with self.assertRaises(EntreeInvalide) as refus:
            self.transposer(self.serie, PAN, _reglages('isotropic'))
        self.assertEqual(refus.exception.champ,
                         'parametres.simulation.modele_decomposition')
        phrase = str(refus.exception)
        self.assertNotIn('modele_decomposition', phrase)
        self.assertNotIn('parametres.simulation', phrase)
        self.assertIn('« Modèle de décomposition', phrase)
        with self.assertRaises(EntreeInvalide):
            self.transposer(self.serie, PAN, _reglages(
                'isotropic', decomposition='perez'))


# --- ACAL763 : le rapport de qualité du fichier déposé -----------------------
LAT_CASA, LON_CASA = 33.5731, -7.5898  # point d'essai (Casablanca), épinglé par le test


def _jours_a_soleil_decale(jours, *, retard_minutes, mois=1):
    """``jours`` jours complets en UTC : le global suit le soleil calculé, RETARDÉ de
    ``retard_minutes`` PAR CONSTRUCTION (l'écart attendu est imposé, jamais lu en sortie)."""
    from core.calepinage.soleil import position_solaire

    lignes = [EN_TETE]
    for jour in range(1, jours + 1):
        for heure in range(24):
            instant = (datetime.datetime(2021, mois, jour, heure)
                       - datetime.timedelta(minutes=retard_minutes))
            pos = position_solaire(LAT_CASA, LON_CASA, annee=instant.year, mois=instant.month,
                                   jour=instant.day, heure_utc=instant.hour + instant.minute / 60.0)
            globale = round(900.0 * max(0.0, math.sin(math.radians(pos.elevation_deg))), 2)
            lignes.append(';'.join([
                '2021-{0:02d}-{1:02d}T{2:02d}:00:00Z'.format(mois, jour, heure),
                str(globale), '0', '0', '0', '12', '2.5']))
    return '\r\n'.join(lignes) + '\r\n'


class QualiteTest(SimpleTestCase):
    """ACAL763 — quatre lignes de nombres, aucun verdict."""

    def rapport(self, texte, *, avec_pin=True, **extra):
        from apps.calepinage.services.qualite_meteo import rapport_de_qualite

        serie = _lire(texte)
        return rapport_de_qualite(
            serie['points'], latitude=LAT_CASA if avec_pin else None,
            longitude=LON_CASA if avec_pin else None, decalage_minutes=0, **extra)

    def test_un_fichier_decale_dune_heure_rend_un_ecart_denviron_60_minutes(self):
        qualite = self.rapport(_jours_a_soleil_decale(8, retard_minutes=60))
        self.assertAlmostEqual(qualite['decalage']['ecart_median_min'], 60.0, delta=10.0)
        self.assertEqual(qualite['decalage']['jours_mesures'], 8)
        self.assertEqual(qualite['decalage']['decalage_declare_min'], 0)
        # Un fichier calé sur le soleil rend un écart proche de zéro.
        calé = self.rapport(_jours_a_soleil_decale(8, retard_minutes=0))
        self.assertAlmostEqual(calé['decalage']['ecart_median_min'], 0.0, delta=10.0)

    def test_lheure_locale_nest_pas_lue_comme_utc(self):
        from apps.calepinage.services.qualite_meteo import rapport_de_qualite

        serie = _lire(_jours_a_soleil_decale(4, retard_minutes=0))
        # Le même fichier, déclaré à +60 min : le soleil attendu est 60 min plus tard dans les
        # heures écrites, la mesure tombe donc 60 min AVANT lui. Lu comme UTC, l'écart serait 0.
        decale = rapport_de_qualite(serie['points'], latitude=LAT_CASA, longitude=LON_CASA,
                                    decalage_minutes=60)
        self.assertAlmostEqual(decale['decalage']['ecart_median_min'], -60.0, delta=10.0)

    def test_annee_incomplete_nomme_ses_mois_absents(self):
        qualite = self.rapport(_jours_a_soleil_decale(2, retard_minutes=0, mois=3))
        self.assertEqual(qualite['couverture']['heures_lues'], 48)
        self.assertEqual(qualite['couverture']['annees'], [2021])
        self.assertEqual(qualite['couverture']['mois_absents']['2021'],
                         [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12])

    def test_annee_complete_a_heure_de_bord_ne_cree_pas_une_annee_de_plus(self):
        # Une année 2021 COMPLÈTE dont la dernière heure s'écrit au 1er janvier 2022
        # (heure de fin d'intervalle) : même règle que HeureDeBordTest, aucun mois manquant.
        fuseau = datetime.timezone(datetime.timedelta(minutes=60))
        depart = datetime.datetime(2021, 1, 1, 1, 0, tzinfo=fuseau)
        qualite = self.rapport(_csv(_instants(8760, depart=depart, decalage_minutes=60)),
                               avec_pin=False)
        self.assertEqual(qualite['couverture']['heures_lues'], 8760)
        self.assertEqual(qualite['couverture']['annees'], [2021])
        self.assertEqual(qualite['couverture']['mois_absents'], {'2021': []})
        # ACAL764 — la couverture et la provenance disent la MÊME période : « 2021 ».
        self.assertEqual(qualite['couverture']['periode'], '2021')
        serie = _lire(_csv(_instants(8760, depart=depart, decalage_minutes=60)))
        self.assertEqual(serie['meteo']['fenetre_annees'], '2021')

    def test_periode_annees_une_annee_ou_plusieurs(self):
        from apps.calepinage.services.periode_annees import periode_annees

        self.assertEqual(periode_annees([2021]), '2021')
        self.assertEqual(periode_annees([2021, 2021]), '2021')
        self.assertEqual(periode_annees([2022, 2021]), '2021-2022')
        self.assertIsNone(periode_annees([]))

    def test_valeurs_negatives_comptees_par_colonne(self):
        texte = _jours_a_soleil_decale(1, retard_minutes=0).replace(';0;0;0;12;', ';-3.5;0;0;12;', 2)
        qualite = self.rapport(texte)
        self.assertEqual(qualite['negatifs']['gb_i_w_m2'], {'nombre': 2, 'plus_petite': -3.5})
        self.assertEqual(qualite['negatifs']['gi_w_m2']['nombre'], 0)

    def test_valeur_au_dessus_de_lextraterrestre(self):
        texte = _jours_a_soleil_decale(1, retard_minutes=0)
        lignes = texte.split('\r\n')
        lignes[13] = '2021-01-01T12:00:00Z;1500.0;0;0;0;12;2.5'
        qualite = self.rapport('\r\n'.join(lignes))
        extra = qualite['extraterrestre']
        self.assertEqual(extra['heures_au_dessus'], 1)
        self.assertEqual(extra['plus_forte_w_m2'], 1500.0)
        self.assertLess(extra['reference_w_m2'], 1500.0)  # ~1410 W/m2 en janvier
        self.assertEqual(self.rapport(_jours_a_soleil_decale(1, retard_minutes=0))
                         ['extraterrestre']['heures_au_dessus'], 0)

    def test_sans_epingle_decalage_et_extraterrestre_valent_null_avec_motif(self):
        from apps.calepinage.services.qualite_meteo import MOTIF_SANS_EPINGLE

        qualite = self.rapport(_jours_a_soleil_decale(1, retard_minutes=0), avec_pin=False)
        self.assertIsNone(qualite['decalage'])
        self.assertIsNone(qualite['extraterrestre'])
        self.assertEqual(qualite['motifs'], {'decalage': MOTIF_SANS_EPINGLE,
                                             'extraterrestre': MOTIF_SANS_EPINGLE})
        self.assertEqual(qualite['couverture']['heures_lues'], 24)  # le reste est calculé

    def test_lexemple_committe_porte_les_memes_cles_que_le_service(self):
        qualite = self.rapport(_jours_a_soleil_decale(1, retard_minutes=0))
        for cle in ('exemple', 'exemple_remplace'):
            exemple = CONTRAT[cle]['qualite']
            self.assertEqual(sorted(exemple), sorted(qualite))
            self.assertEqual(sorted(exemple['decalage']), sorted(qualite['decalage']))
            self.assertEqual(sorted(exemple['extraterrestre']), sorted(qualite['extraterrestre']))
            self.assertEqual(sorted(exemple['couverture']), sorted(qualite['couverture']))
