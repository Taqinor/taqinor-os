"""CALX155 — une requête météo par PLAN, jamais par module.

`services/production.py` demande aujourd'hui une série PAR PAN et met à
l'échelle côté client ; la simulation module par module (CALX182) en
demanderait une par MODULE. La mémoire installée par l'ordonnanceur est keyée
exactement comme le cache de `services/pvgis_serie.py` — c'est ce que ce
fichier garde, en COMPTANT les appels réels.

Aucun réseau : le fournisseur est un compteur.

Run :
    python manage.py test apps.calepinage.tests.test_calx155_appels_pvgis
"""
from __future__ import annotations

import unittest

from apps.calepinage.services.chaine_pertes import (
    CLE_FOURNISSEUR_METEO, CLE_METEO_PARTAGEE, ChaineInvalide,
    appliquer_chaine)
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

SERIE = {'pas_minutes': 60, 'points': [{'p_w': 1000.0}]}
SITE = {'lat': 33.5731, 'lon': -7.5898}


class Compteur:
    """Le fournisseur injecté par CALX5 — ici, un simple compteur d'appels."""

    def __init__(self):
        self.appels = []

    def __call__(self, plan):
        self.appels.append(plan.get('cle'))
        return {'pas_minutes': 60, 'points': [{'p_w': 1.0}],
                'pan': plan.get('cle')}


def contexte_de(plans, fournisseur):
    return {'site': dict(SITE), 'plans': list(plans),
            CLE_FOURNISSEUR_METEO: fournisseur}


class UneRequeteParPlanTest(unittest.TestCase):
    """Deux pans de mêmes angles = un seul appel."""

    def test_trois_pans_dont_deux_identiques_font_deux_appels(self):
        plans = [
            {'cle': 'A', 'inclinaison_deg': 20.0, 'azimut_pvgis_deg': 0.0},
            {'cle': 'B', 'inclinaison_deg': 20.0, 'azimut_pvgis_deg': 0.0},
            {'cle': 'C', 'inclinaison_deg': 35.0, 'azimut_pvgis_deg': -90.0},
        ]
        fournisseur = Compteur()
        contexte = contexte_de(plans, fournisseur)
        appliquer_chaine(SERIE, contexte)

        acces = contexte[CLE_METEO_PARTAGEE]
        for plan in plans:
            acces(plan)
        self.assertEqual(len(fournisseur.appels), 2,
                         'les pans A et B partagent inclinaison et azimut : '
                         'ils partagent la requête.')
        self.assertEqual(contexte['meteo']['appels_pvgis'], 2)

    def test_cinq_cents_modules_d_un_seul_plan_font_un_appel(self):
        plans = [{'cle': 'A', 'inclinaison_deg': 20.0,
                  'azimut_pvgis_deg': 0.0}]
        fournisseur = Compteur()
        contexte = contexte_de(plans, fournisseur)
        appliquer_chaine(SERIE, contexte)

        acces = contexte[CLE_METEO_PARTAGEE]
        for _ in range(500):
            acces('A')
        self.assertEqual(len(fournisseur.appels), 1,
                         'la météo se demande par PLAN : cinq cents modules '
                         'du même pan ne font pas cinq cents requêtes.')
        self.assertEqual(contexte['meteo']['appels_pvgis'], 1)

    def test_la_serie_rendue_est_bien_celle_du_pan(self):
        plans = [{'cle': 'A', 'inclinaison_deg': 20.0,
                  'azimut_pvgis_deg': 0.0}]
        contexte = contexte_de(plans, Compteur())
        appliquer_chaine(SERIE, contexte)
        self.assertEqual(contexte[CLE_METEO_PARTAGEE]('A')['pan'], 'A')


class CleDeCachePartageeTest(unittest.TestCase):
    """La clé est celle du cache existant : arrondie, pas exacte."""

    def test_deux_pans_au_dixieme_de_degre_pres_partagent_l_appel(self):
        plans = [
            {'cle': 'A', 'inclinaison_deg': 20.01, 'azimut_pvgis_deg': 0.02},
            {'cle': 'B', 'inclinaison_deg': 20.04, 'azimut_pvgis_deg': 0.01},
        ]
        fournisseur = Compteur()
        contexte = contexte_de(plans, fournisseur)
        appliquer_chaine(SERIE, contexte)
        for plan in plans:
            contexte[CLE_METEO_PARTAGEE](plan)
        self.assertEqual(len(fournisseur.appels), 1)

    def test_un_dixieme_de_degre_d_ecart_fait_bien_deux_appels(self):
        plans = [
            {'cle': 'A', 'inclinaison_deg': 20.0, 'azimut_pvgis_deg': 0.0},
            {'cle': 'B', 'inclinaison_deg': 20.4, 'azimut_pvgis_deg': 0.0},
        ]
        fournisseur = Compteur()
        contexte = contexte_de(plans, fournisseur)
        appliquer_chaine(SERIE, contexte)
        for plan in plans:
            contexte[CLE_METEO_PARTAGEE](plan)
        self.assertEqual(len(fournisseur.appels), 2)


class RefusTest(unittest.TestCase):
    """Un pan sans angle ne se partage pas en silence : il est NOMMÉ."""

    def test_un_pan_sans_inclinaison_est_refuse_en_nommant_le_champ(self):
        plans = [{'cle': 'A', 'azimut_pvgis_deg': 0.0}]
        contexte = contexte_de(plans, Compteur())
        appliquer_chaine(SERIE, contexte)
        with self.assertRaises(ChaineInvalide) as capture:
            contexte[CLE_METEO_PARTAGEE]('A')
        self.assertIn('inclinaison_deg', str(capture.exception))

    def test_un_site_sans_coordonnees_est_refuse_en_les_nommant(self):
        contexte = {'site': {}, 'plans': [], CLE_FOURNISSEUR_METEO: Compteur()}
        appliquer_chaine(SERIE, contexte)
        with self.assertRaises(ChaineInvalide) as capture:
            contexte[CLE_METEO_PARTAGEE](
                {'cle': 'A', 'inclinaison_deg': 20.0,
                 'azimut_pvgis_deg': 0.0})
        self.assertIn('site.lat', str(capture.exception))

    def test_un_pan_inconnu_du_document_est_refuse(self):
        contexte = contexte_de([], Compteur())
        appliquer_chaine(SERIE, contexte)
        with self.assertRaises(ChaineInvalide) as capture:
            contexte[CLE_METEO_PARTAGEE]('fantome')
        self.assertIn('fantome', str(capture.exception))


class SansFournisseurTest(unittest.TestCase):
    """Sans fournisseur, la chaîne tourne — elle n'invente pas de météo."""

    def test_aucun_acces_n_est_installe(self):
        contexte = {'site': dict(SITE)}
        _, cascade = appliquer_chaine(SERIE, contexte)
        self.assertNotIn(CLE_METEO_PARTAGEE, contexte)
        self.assertTrue(cascade['etapes'])

    def test_un_acces_deja_pose_n_est_pas_remplace(self):
        temoin = []

        def deja_la(pan):
            temoin.append(pan)
            return SERIE

        contexte = {'site': dict(SITE), CLE_METEO_PARTAGEE: deja_la,
                    CLE_FOURNISSEUR_METEO: Compteur()}
        appliquer_chaine(SERIE, contexte)
        contexte[CLE_METEO_PARTAGEE]('A')
        self.assertEqual(temoin, ['A'])


# ── ACAL468 — le balayage d'orientation : UN appel par couple distinct ──────
class _Limiteur0:
    def attendre_son_tour(self):
        pass


def _layout_champ_au_sol(**surface):
    base = {'id': 'sol-1', 'kind': 'sol', 'label': 'Champ', 'moduleWc': 500,
            'tiltDeg': 15, 'rowAzimuthDeg': 90, 'engine': {'modules': 10}}
    base.update(surface)
    return {'zones': [], 'poseSurfaces': [base]}


def _client_enregistre(cache=None):
    """Un ClientPvgis dont le transport COMPTE les appels réels."""
    from apps.calepinage.services.pvgis_serie import ClientPvgis, _Cache

    reseau = []

    def transport(url, timeout_s):
        reseau.append(url)
        return 200, '{"ok": 1}'

    client = ClientPvgis(transport=transport, limiteur=_Limiteur0(),
                         cache=cache if cache is not None else _Cache())
    return client, reseau


def _simuler_enregistre(cal, *, variante, client):
    """Une « simulation » qui ne fait que l'appel PVGIS du plan du point
    (angle = tiltDeg, aspect = azimut de face PVGIS) et rend un rendement
    maximal à 20° / Sud. La face est lue comme la simulation la lit
    (ACAL921 : ``rowAzimuthDeg`` EST la face, 180 = sud)."""
    surface = variante.roof_layout['poseSurfaces'][0]
    angle = surface['tiltDeg']
    face = surface['rowAzimuthDeg'] % 360.0
    client._appeler('seriescalc', {'lat': 33.57, 'lon': -7.59,
                                   'angle': angle, 'aspect': face - 180.0})
    rendement = 1500.0 - abs(angle - 20.0) * 10 - abs(face - 180.0)
    return {'blocs': {'production': {'total': {
        'p50_kwh': rendement * 5, 'specific_yield_kwh_kwc': rendement,
        'complete': True, 'socle_manquant': []}}}}


CORPS_3X3 = {'pan': 1, 'axes': [
    {'nom': 'inclinaison_deg', 'min': 10, 'max': 30, 'pas': 10},
    {'nom': 'azimut_deg', 'min': 150, 'max': 210, 'pas': 30}]}


#: ACAL812 — les clés que le seul ``critere`` ajoute au résultat.
CLES_CRITERE_RESULTAT = {'optimum_mois', 'ecart_mois_kwh'}


def _simuler_avec_mois(cal, *, variante, client):
    """``_simuler_enregistre`` + une production MENSUELLE connue : l'énergie
    de chaque mois vaut ``100 × mois`` kWh, plus un bonus de 10 kWh au mois 7
    quand l'inclinaison est 30° (c'est elle qui gagne en juillet)."""
    sortie = _simuler_enregistre(cal, variante=variante, client=client)
    angle = variante.roof_layout['poseSurfaces'][0]['tiltDeg']
    sortie['blocs']['production']['total']['kwc'] = 5.0
    sortie['blocs']['production']['mensuel'] = [
        {'mois': mois, 'p50_kwh': 100.0 * mois
         + (10.0 if mois == 7 and angle == 30 else 0.0)}
        for mois in range(1, 13)]
    return sortie


def _contrat_balayage(cle):
    import json
    import pathlib

    chemin = (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
              / 'calepinage_balayage.json')
    return json.loads(chemin.read_text(encoding='utf-8'))[cle]


class BalayageAppelsPvgisTest(unittest.TestCase):
    def _cal(self, layout=None):
        import types

        return types.SimpleNamespace(
            roof_layout=layout or _layout_champ_au_sol(), pk=1)

    def test_neuf_points_font_neuf_appels_et_le_rejeu_zero(self):
        from apps.calepinage.services.balayage import balayer

        client, reseau = _client_enregistre()
        # Lot 54 — pose DANS la grille (20° / 180°) : aucune case de référence ajoutée.
        dans_la_grille = _layout_champ_au_sol(tiltDeg=20, rowAzimuthDeg=180)
        premier = balayer(self._cal(dans_la_grille), CORPS_3X3, client=client,
                          simuler=_simuler_enregistre)
        self.assertEqual(len(premier['grille']), 9)
        self.assertEqual(len(reseau), 9)
        self.assertEqual(premier['appels_pvgis'], 9)
        client2, _ = _client_enregistre(cache=client.cache)
        client2.transport = client.transport
        rejeu = balayer(self._cal(dans_la_grille), CORPS_3X3, client=client2,
                        simuler=_simuler_enregistre)
        self.assertEqual(len(reseau), 9, 'le rejeu ne doit rien appeler')
        self.assertEqual(rejeu['appels_pvgis'], 0)
        self.assertEqual(rejeu['grille'], premier['grille'])

    def test_optimum_grille_et_forme_du_contrat(self):
        import json
        from unittest import mock

        from apps.calepinage.services.balayage import balayer

        # Bascule 15 : l'optimum est la FACE sud aux deux niveaux (ACAL921, le
        # point écrit dans la lecture que la simulation fera).
        for niveau in (14, 15):
            with self.subTest(niveau=niveau), mock.patch(
                    'apps.ventes.domain.regles_calcul.REGLES_COURANTES', niveau):
                client, _ = _client_enregistre()
                cal = self._cal()
                avant = json.dumps(cal.roof_layout, sort_keys=True)
                sortie = balayer(cal, CORPS_3X3, client=client,
                                 simuler=_simuler_enregistre)
                self.assertEqual(sortie['optimum']['inclinaison_deg'], 20.0)
                self.assertEqual(sortie['optimum']['azimut_deg'], 180.0)
        self.assertEqual(json.dumps(cal.roof_layout, sort_keys=True), avant,
                         'le document du calepinage ne doit pas bouger')
        # Sans ``critere`` : les clés du critère (ACAL812) ne sortent pas.
        self.assertEqual(sorted(sortie), sorted(
            set(_contrat_balayage('exemple_resultat')) - CLES_CRITERE_RESULTAT))
        # Lot 54 — la pose actuelle (15° / 90°, hors grille) en tête, seule à porter ``reference``.
        self.assertEqual([ligne.get('reference') for ligne in sortie['grille']], [True] + [None] * 9)
        for ligne in sortie['grille']:
            self.assertEqual(
                sorted(set(ligne) - {'reference'}),
                sorted(['inclinaison_deg', 'azimut_deg', 'p50_kwh',
                        'rendement_specifique_kwh_kwc']))

    def test_lot52_la_pose_actuelle_d_abord_puis_ses_voisines_meme_grille_complete(self):
        """Lot 52 (point 2) — un partiel contient TOUJOURS la case de la pose actuelle (la plus
        proche de 31° / 205° : 30° / 210°), calculée en premier, puis ses voisines sur la grille ;
        complet, le résultat reste celui d'avant (mêmes cases, même ordre, mêmes valeurs)."""
        from apps.calepinage.services.balayage import ARRET_TEMPS, balayer

        vues = []

        def simuler(cal, *, variante, client):
            surface = variante.roof_layout['poseSurfaces'][0]
            vues.append((surface['tiltDeg'], surface['rowAzimuthDeg']))
            return _simuler_enregistre(cal, variante=variante, client=client)

        cal = self._cal(_layout_champ_au_sol(tiltDeg=31, rowAzimuthDeg=205))
        complet = balayer(cal, CORPS_3X3, client=_client_enregistre()[0], simuler=simuler)
        # Lot 54 — la pose (31° / 205°, hors grille) ajoutée et calculée la première, puis ses voisines.
        self.assertEqual(vues[:5], [(31.0, 205.0), (30.0, 210.0), (20.0, 210.0), (30.0, 180.0), (20.0, 180.0)])
        self.assertEqual([(ligne['inclinaison_deg'], ligne['azimut_deg']) for ligne in complet['grille']],
                         [(31.0, 205.0)] + [(i, a) for i in (10.0, 20.0, 30.0) for a in (150.0, 180.0, 210.0)])
        self.assertEqual(complet['optimum'], balayer(self._cal(), CORPS_3X3, client=_client_enregistre()[0],
                                                     simuler=_simuler_enregistre)['optimum'])
        partiel = balayer(cal, CORPS_3X3, client=_client_enregistre()[0], simuler=_simuler_enregistre,
                          arret=iter([None, ARRET_TEMPS]).__next__)
        self.assertEqual([(ligne['inclinaison_deg'], ligne['azimut_deg']) for ligne in partiel['grille']],
                         [(31.0, 205.0)])
        self.assertTrue(partiel['manque']['motif'].startswith('1 case sur 10 calculée'))
        self.assertNotIn('optimum', partiel['manque']['motif'].lower())

    def test_acal812_critere_mois_lit_l_index_du_mois_sans_appel_de_plus(self):
        from apps.calepinage.services.balayage import balayer

        client, reseau = _client_enregistre()
        sortie = balayer(self._cal(_layout_champ_au_sol(tiltDeg=20, rowAzimuthDeg=180)), dict(CORPS_3X3, critere={
            'nom': 'mois', 'mois': 7}), client=client,
            simuler=_simuler_avec_mois)
        self.assertEqual(len(sortie['grille']), 9)
        self.assertEqual(len(reseau), 9, 'aucun appel PVGIS de plus')
        self.assertEqual(sortie['appels_pvgis'], 9)
        for ligne in sortie['grille']:
            bonus = 10.0 if ligne['inclinaison_deg'] == 30 else 0.0
            # Juillet = index 6 de production.mensuel (700 kWh), jamais
            # l'index 7 (août, 800 kWh).
            self.assertEqual(ligne['p50_mois_kwh'], 700.0 + bonus)
            self.assertEqual(ligne['rendement_mois_kwh_kwc'],
                             (700.0 + bonus) / 5.0)
        # L'optimum de l'année reste celui du rendement ANNUEL (20°, Sud) ;
        # celui de juillet est à 30° (rendement du mois maximal).
        self.assertEqual(sortie['optimum']['inclinaison_deg'], 20.0)
        self.assertEqual(sortie['optimum_mois']['inclinaison_deg'], 30.0)
        # 710 (juillet à 30°) − 700 (juillet à l'optimum de l'année).
        self.assertEqual(sortie['ecart_mois_kwh'], 10.0)
        self.assertEqual(
            sorted(sortie),
            sorted(_contrat_balayage('exemple_resultat')))
        self.assertEqual(
            sorted(sortie['grille'][0]), sorted(
                ['inclinaison_deg', 'azimut_deg', 'p50_kwh',
                 'rendement_specifique_kwh_kwc', 'p50_mois_kwh',
                 'rendement_mois_kwh_kwc']))

    def test_acal812_sans_critere_aucune_cle_de_plus(self):
        from apps.calepinage.services.balayage import balayer

        client, _ = _client_enregistre()
        sortie = balayer(self._cal(), CORPS_3X3, client=client,
                         simuler=_simuler_avec_mois)
        self.assertEqual(CLES_CRITERE_RESULTAT & set(sortie), set())
        self.assertNotIn('p50_mois_kwh', sortie['grille'][0])

    def test_acal812_critere_mal_forme_nomme_critere_mois(self):
        from apps.calepinage.services.balayage import (
            BalayageInvalide, valider_demande)

        layout = _layout_champ_au_sol()
        for mois in (0, 13, 7.5, '7', True, None):
            with self.subTest(mois=mois):
                with self.assertRaises(BalayageInvalide) as capture:
                    valider_demande(layout, dict(CORPS_3X3, critere={
                        'nom': 'mois', 'mois': mois}))
                self.assertEqual(capture.exception.champ, 'critere.mois')
                self.assertTrue(capture.exception.forme)  # 400
        with self.assertRaises(BalayageInvalide) as capture:
            valider_demande(layout, dict(CORPS_3X3, critere={'nom': 'an'}))
        self.assertEqual(capture.exception.champ, 'critere')
        valider_demande(layout, dict(CORPS_3X3, critere={'nom': 'mois',
                                                         'mois': 12}))

    def test_acal812_le_corps_du_contrat_porte_le_critere(self):
        from apps.calepinage.services.balayage import valider_demande

        corps = _contrat_balayage('exemple_corps')
        self.assertEqual(corps['critere'], {'nom': 'mois', 'mois': 7})
        valider_demande(_layout_champ_au_sol(), corps)

    def test_un_client_neuf_par_point_est_detecte(self):
        """Mutant : sans le client partagé, le cache ne sert plus."""
        from apps.calepinage.services.balayage import balayer

        client, reseau = _client_enregistre()
        balayer(self._cal(), CORPS_3X3, client=client,
                simuler=_simuler_enregistre)

        def un_client_par_point(cal, *, variante, client):
            neuf, _ = _client_enregistre()
            neuf.transport = client.transport
            return _simuler_enregistre(cal, variante=variante, client=neuf)

        avant = len(reseau)
        balayer(self._cal(), CORPS_3X3, client=client,
                simuler=un_client_par_point)
        self.assertGreater(len(reseau), avant)

    def test_refus_nommes(self):
        from apps.calepinage.services.balayage import (
            BalayageInvalide, valider_demande)

        layout = _layout_champ_au_sol()
        axe = {'nom': 'inclinaison_deg', 'min': 10, 'max': 30, 'pas': 10}
        cas = [
            ({'pan': 1, 'axes': [dict(axe, pas=0)]}, 'axes[0].pas'),
            ({'pan': 1, 'axes': [dict(axe, pas=0.01, max=90)]},
             'axes[0].pas'),
            ({'pan': 9, 'axes': [axe]}, 'pan'),
            ({'pan': 1, 'axes': []}, 'axes'),
            ({'pan': 1, 'axes': [dict(axe, nom='ratio_dc_ac', min=0)]},
             'axes[0].min'),
            ({'pan': 1, 'axes': [
                {'nom': 'inclinaison_deg', 'min': 0, 'max': 90, 'pas': 1},
                {'nom': 'azimut_deg', 'min': 0, 'max': 360, 'pas': 5}]},
             'axes'),
        ]
        for corps, champ in cas:
            with self.assertRaises(BalayageInvalide) as capture:
                valider_demande(layout, corps)
            self.assertEqual(capture.exception.champ, champ, corps)
        valider_demande(layout, {'pan': 1, 'axes': [axe]})

    def test_pan_a_pente_imposee_par_le_toit_est_refuse(self):
        from apps.calepinage.services.balayage import (
            BalayageInvalide, valider_demande)

        toit = {'zones': [{'id': 'z1', 'label': 'Pan A',
                           'roofType': 'pitched', 'pitchDeg': 22,
                           'facingAzimuthDeg': 180,
                           'geometry': {'count': 8}}]}
        axes = [{'nom': 'inclinaison_deg', 'min': 10, 'max': 30, 'pas': 10}]
        with self.assertRaises(BalayageInvalide) as capture:
            valider_demande(toit, {'pan': 'z1', 'axes': axes})
        self.assertEqual(capture.exception.champ, 'pan')
        plat = {'zones': [dict(toit['zones'][0], roofType='flat')]}
        valider_demande(plat, {'pan': 'z1', 'axes': axes})

    def test_accuse_de_la_vue_a_les_cles_du_contrat(self):
        import types

        from apps.calepinage.views.balayage import accuse_de_balayage

        job = types.SimpleNamespace(pk=1, kind='calepinage',
                                    statut='en_attente', progress_pct=0,
                                    message_erreur='')
        self.assertEqual(accuse_de_balayage(job),
                         _contrat_balayage('exemple'))


class ClientHorizontal:
    """ACAL465 — un client double : compte les lectures d'irradiance."""

    def __init__(self, *, depuis_cache=False, erreur=None):
        self.demandes = []
        self.depuis_cache = depuis_cache
        self.erreur = erreur

    def serie_irradiance(self, **parametres):
        self.demandes.append(parametres)
        if self.erreur is not None:
            raise self.erreur
        return {'points': [{'annee': 2020, 'mois': 6, 'jour': 15,
                            'heure': 12, 'gi_w_m2': 900.0,
                            'gd_i_w_m2': 150.0}],
                'serie_horaire': {'pas_minutes': 60},
                'depuis_cache': self.depuis_cache}


class SerieHorizontaleBifacialeTest(unittest.TestCase):
    """ACAL465 — UN appel de plus par site, seulement si la fiche est
    bifaciale, et compté dans ``appels_pvgis``."""

    def _poser(self, fiche, client, *, fichier=None):
        from apps.calepinage.services.simulation import _poser_horizontale

        contexte = {'fiche_module': fiche, 'meteo': {'heure': {'base': 'utc'}},
                    'site': dict(SITE)}
        compteur = {'appels': 0}
        _poser_horizontale(
            contexte, client=client, decision={'fenetre_annees': (2020, 2020)},
            fichier=fichier, compteur=compteur,
            plan={'lat': 33.5, 'lon': -7.6})
        return contexte, compteur

    def test_fiche_bifaciale_un_appel_horizontal_compte(self):
        client = ClientHorizontal()
        contexte, compteur = self._poser({'bifacialite_pct': 70.0}, client)

        self.assertEqual(compteur['appels'], 1)
        demande = client.demandes[0]
        self.assertEqual(demande['inclinaison_deg'], 0.0)
        self.assertTrue(demande['composantes'])
        self.assertTrue(demande['masque_dans_la_geometrie'])
        self.assertEqual(
            len(contexte['serie_horizontale_legale']['points']), 1)

    def test_acal1959_le_module_pose_bifacial_declenche_l_appel(self):
        # Défaut monofacial, module POSÉ bifacial : l'étape bifaciale lit le posé, la série horizontale aussi.
        from apps.calepinage.services.simulation import _poser_horizontale

        client = ClientHorizontal()
        contexte = {'fiche_module': {'puissance_wc': 500.0},
                    'fiche_module_pose': {'bifacialite_pct': 70.0},
                    'meteo': {'heure': {'base': 'utc'}}, 'site': dict(SITE)}
        compteur = {'appels': 0}
        _poser_horizontale(
            contexte, client=client, decision={'fenetre_annees': (2020, 2020)},
            fichier=None, compteur=compteur, plan={'lat': 33.5, 'lon': -7.6})
        self.assertEqual(compteur['appels'], 1)
        # Posé == défaut (aucune fiche posée) : lecture inchangée.
        contexte.pop('fiche_module_pose')
        compteur['appels'] = 0
        _poser_horizontale(
            contexte, client=ClientHorizontal(), decision={'fenetre_annees': (2020, 2020)},
            fichier=None, compteur=compteur, plan={'lat': 33.5, 'lon': -7.6})
        self.assertEqual(compteur['appels'], 0)

    def test_fiche_monofaciale_ou_fichier_depose_aucun_appel(self):
        for fiche, fichier in (({'puissance_wc': 500.0}, None),
                               ({'bifacialite_pct': 70.0}, {'points': []})):
            with self.subTest(fiche=fiche):
                client = ClientHorizontal()
                contexte, compteur = self._poser(fiche, client,
                                                 fichier=fichier)
                self.assertEqual(client.demandes, [])
                self.assertEqual(compteur['appels'], 0)
                self.assertNotIn('serie_horizontale_legale', contexte)

    def test_reponse_du_cache_non_comptee_et_refus_replie(self):
        _, compteur = self._poser({'bifacialite_pct': 70.0},
                                  ClientHorizontal(depuis_cache=True))
        self.assertEqual(compteur['appels'], 0)

        from apps.calepinage.services.pvgis_serie import PvgisIndisponible

        contexte, compteur = self._poser(
            {'bifacialite_pct': 70.0},
            ClientHorizontal(erreur=PvgisIndisponible('hors ligne')))
        self.assertEqual(compteur['appels'], 0)
        self.assertNotIn('serie_horizontale_legale', contexte)


def _serie_deux_ans(gi_par_mois):
    """Une série « enregistrée » de DEUX années : un point de 1 h par mois."""
    return {'points': [{'annee': annee, 'mois': mois, 'jour': 15, 'heure': 12,
                        'gi_w_m2': gi_par_mois[mois - 1]}
                       for annee in (2019, 2020) for mois in range(1, 13)],
            'serie_horaire': {'pas_minutes': 60}}


class ClientDeuxSeries:
    """Rejoue la série à 0° (horizontale) ou celle du plan selon l'angle."""

    def __init__(self, horizontale, erreur=None):
        self.horizontale, self.erreur, self.demandes = horizontale, erreur, []

    def serie_irradiance(self, **parametres):
        self.demandes.append(parametres)
        if self.erreur is not None:
            raise self.erreur
        return dict(self.horizontale, depuis_cache=False)


class GainInclinaisonTest(unittest.TestCase):
    """ACAL706 — gain = rapport de DEUX irradiations servies, à l'année
    moyenne ; une requête impossible nomme son motif."""

    GHI = [600.0 + 50 * m for m in range(12)]
    PLAN = [700.0 + 50 * m for m in range(12)]

    def _irradiation_mensuelle(self):
        # Le plan à l'ANNÉE MOYENNE (deux années / 2), en kWh/m² (1 h).
        return [{'mois': m + 1, 'irradiation_plan_kwh_m2': self.PLAN[m] / 1000}
                for m in range(12)]

    def test_gain_egal_au_rapport_des_deux_irradiations(self):
        from apps.calepinage.services import gain_inclinaison as gi

        client = ClientDeuxSeries(_serie_deux_ans(self.GHI))
        compteur = {'appels': 0}
        bloc = gi.demander(client, {'lat': 33.5, 'lon': -7.6},
                           {'fenetre_annees': (2019, 2020)}, None, compteur,
                           {'irradiation_mensuelle':
                            self._irradiation_mensuelle()})
        # Référence calculée ICI : Σ sur deux ans ÷ 2 ans.
        ghi_annuel = sum(self.GHI) * 2 / 1000 / 2
        plan_annuel = sum(self.PLAN) / 1000
        self.assertAlmostEqual(bloc['ghi_annuel_kwh_m2'], ghi_annuel, places=3)
        self.assertAlmostEqual(bloc['plan_annuel_kwh_m2'], plan_annuel,
                               places=3)
        self.assertAlmostEqual(bloc['gain_pct'],
                               (plan_annuel / ghi_annuel - 1) * 100, places=2)
        self.assertGreater(bloc['gain_pct'], 0)
        self.assertEqual(len(bloc['ghi_mensuel']), 12)
        self.assertEqual(compteur['appels'], 1)
        self.assertEqual(client.demandes[0]['inclinaison_deg'], 0.0)
        self.assertEqual(client.demandes[0]['annee_debut'], 2019)

    def test_lire_le_plan_comme_horizontal_donnerait_un_gain_nul(self):
        from apps.calepinage.services import gain_inclinaison as gi

        bloc = gi.depuis_serie(_serie_deux_ans(self.PLAN),
                               self._irradiation_mensuelle())
        self.assertAlmostEqual(bloc['gain_pct'], 0.0, places=2)

    def test_mois_du_plan_inconnu_et_refus_nommes(self):
        from apps.calepinage.services import gain_inclinaison as gi
        from apps.calepinage.services.pvgis_serie import (
            EntreeInvalide, PvgisIndisponible)

        irr = self._irradiation_mensuelle()
        irr[3]['irradiation_plan_kwh_m2'] = None
        bloc = gi.depuis_serie(_serie_deux_ans(self.GHI), irr)
        self.assertIsNone(bloc['plan_annuel_kwh_m2'])
        self.assertIsNone(bloc['gain_pct'])
        self.assertTrue(bloc['motif_omission'])
        compteur = {'appels': 0}
        refuse = gi.demander(
            ClientDeuxSeries({}, erreur=PvgisIndisponible('hors ligne')),
            {'lat': 33.5, 'lon': -7.6}, {'fenetre_annees': (2019, 2020)},
            None, compteur, {})
        self.assertIsNone(refuse['gain_pct'])
        self.assertEqual(compteur['appels'], 0)
        # Lot 18 — seul le gain manque : le motif le dit, jamais celui d'une
        # simulation arrêtée (« aucune production n'est publiée »).
        for erreur in (PvgisIndisponible(
                "PVGIS est injoignable (URLError) : aucune production n'est "
                'publiée.'), EntreeInvalide(
                "La coordonnée « lat » est illisible : aucune production ne "
                'peut être demandée.')):
            motif = gi.demander(
                ClientDeuxSeries({}, erreur=erreur), {'lat': 33.5, 'lon': -7.6},
                {'fenetre_annees': (2019, 2020)}, None, {}, {})['motif_omission']
            self.assertIn("gain d'inclinaison n'a pas pu être calculé", motif)
            self.assertIn("La production publiée n'est pas touchée", motif)
            self.assertNotIn('aucune production', motif)
        fichier = gi.demander(ClientDeuxSeries({}), {}, {}, {'points': []},
                              compteur, {})
        self.assertTrue(fichier['motif_omission'])


class BalayageObjectifRouteTest(unittest.TestCase):
    """ACAL835 C1 — ``POST balayage/ {objectif}`` : 202 + ``job_id`` ; une cible
    hors ]0 ; 100] est refusée AVANT la file (400, champ nommé)."""

    def _poster(self, corps, *, serie):
        from types import SimpleNamespace
        from unittest import mock

        from rest_framework.parsers import JSONParser
        from rest_framework.request import Request
        from rest_framework.test import APIRequestFactory

        from apps.calepinage import selectors, tasks
        from apps.calepinage.views import balayage as vue
        from apps.calepinage.views.calepinages import CalepinageViewSet

        calepinage = SimpleNamespace(
            pk=7, company=object(), resultat={'serie_horaire': serie})
        requete = Request(APIRequestFactory().post(
            '/x/', corps, format='json'), parsers=[JSONParser()])
        requete.user = object()
        job = SimpleNamespace(pk=42, kind='calepinage', statut='pending',
                              progress_pct=0, message_erreur='')
        with mock.patch.object(CalepinageViewSet, 'get_object',
                               return_value=calepinage), \
                mock.patch.object(selectors, 'resultat_servi', return_value={
                    'simule': True, 'simulation_perimee': False}), \
                mock.patch.object(selectors, 'mesures_du_calepinage',
                                  return_value={'modules': 10}), \
                mock.patch.object(tasks, 'soumettre_sur_calepinage',
                                  return_value=job) as soumettre:
            reponse = vue.balayage(CalepinageViewSet(), requete, pk=7)
        return reponse, soumettre

    @staticmethod
    def _serie():
        return {'pas_minutes': 60, 'tronquee': False, 'points': [
            {'p_ac_kw': 2.0, 'charge_kwh': 1.0} for _ in range(24)]}

    def test_acal835_un_objectif_part_en_file_202_avec_job_id(self):
        reponse, soumettre = self._poster(
            {'objectif': {'critere': 'couverture', 'cible_pct': 70}},
            serie=self._serie())
        self.assertEqual(reponse.status_code, 202)
        self.assertEqual(reponse.data['job_id'], 42)
        self.assertEqual(reponse.data['nature'], 'balayage')
        soumettre.assert_called_once()
        self.assertEqual(soumettre.call_args.kwargs['corps'],
                         {'objectif': {'critere': 'couverture',
                                       'cible_pct': 70}})

    def test_acal835_une_cible_hors_bornes_est_refusee_avant_la_file(self):
        for cible in (0, 101, -5):
            with self.subTest(cible=cible):
                reponse, soumettre = self._poster(
                    {'objectif': {'critere': 'couverture', 'cible_pct': cible}},
                    serie=self._serie())
                self.assertEqual(reponse.status_code, 400)
                self.assertIn('objectif.cible_pct', reponse.data)
                soumettre.assert_not_called()


# ── R42-19 — la grille PAR DÉFAUT (4 inclinaisons × 3 orientations, juillet) ──
CORPS_DEFAUT = {'pan': 1, 'critere': {'nom': 'mois', 'mois': 7}, 'axes': [
    {'nom': 'inclinaison_deg', 'min': 10, 'max': 40, 'pas': 10},
    {'nom': 'azimut_deg', 'min': 150, 'max': 210, 'pas': 30}]}


def _annee_pleine(annees):
    """Une série horaire SYNTHÉTIQUE d'années entières (la fenêtre du jeu
    d'essai) : la simulation la lit comme une série PVGIS rejouée."""
    import math

    jours = (31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
    points = []
    for annee in annees:
        for mois, nombre in enumerate(jours, 1):
            for jour in range(1, nombre + 1):
                for heure in range(24):
                    hauteur = max(0.0, 60 - abs(heure - 13) * 8 + 10 * math.sin((mois * 31 + jour) / 58))
                    gi = max(0.0, 900.0 - abs(heure - 13) * 120.0) if hauteur > 0 else 0.0
                    points.append({'annee': annee, 'mois': mois, 'jour': jour, 'heure': heure,
                                   'gi_w_m2': gi, 'gb_i_w_m2': gi * .8, 'gd_i_w_m2': gi * .18,
                                   'gr_i_w_m2': gi * .02, 't2m_c': 20.0, 'ws10m': 2.5,
                                   'h_sun_deg': hauteur})
    return points


class _ClientQuiCompte:
    """Un client PVGIS (et NASA POWER) double qui COMPTE ce qui partirait sur
    le réseau, par nature : la série d'un plan, PVcalc, le plan optimal, NASA."""

    def __init__(self, reponse):
        from apps.calepinage.services import meteo_comparee

        self._omis = meteo_comparee._bloc_nasa_omis
        self.reponse, self.cache, self.reseau, self.urls_appelees = reponse, set(), [], []
        self.client_nasa_power = self

    def serie_irradiance(self, **parametres):
        cle = tuple(sorted((k, repr(v)) for k, v in parametres.items()))
        depuis_cache = cle in self.cache
        if not depuis_cache:
            self.cache.add(cle)
            self.reseau.append('seriescalc')
        # L'irradiance du plan dépend de ses angles : chaque point de la
        # grille a donc SES chiffres (la comparaison avant / après porte).
        facteur = (1.0 - parametres['inclinaison_deg'] / 200.0
                   - (parametres['aspect_deg'] + 90.0) / 1000.0)
        points = [dict(point, **{cle: point[cle] * facteur for cle in
                                 ('gi_w_m2', 'gb_i_w_m2', 'gd_i_w_m2', 'gr_i_w_m2')})
                  for point in self.reponse['points']]
        return dict(self.reponse, points=points, depuis_cache=depuis_cache,
                    serie_horaire=dict(self.reponse['serie_horaire'], points=points))

    def borne(self, _timeout_s):
        return self

    def _params_communs(self, **parametres):
        return dict(parametres)

    def _appeler(self, service, parametres, **_options):
        from apps.calepinage.services.pvgis_serie import PvgisIndisponible

        self.reseau.append('plan_optimal' if parametres.get('optimalangles') else 'pvcalc')
        raise PvgisIndisponible('double')

    def comparaison_horizontale(self, **_parametres):
        self.reseau.append('nasa_power')
        return self._omis(None, 'double')


class GrilleParDefautCoutParPointTest(unittest.TestCase):
    """R42-19 — la grille par défaut ne rendait jamais de résultat (108 à
    128 s, la limite douce de la tâche est 120 s). Ce test MESURE le coût d'un
    point par compte : simulations, contextes construits, appels réseau. Le
    calcul d'un point est court ; ce sont les comparaisons FACULTATIVES
    (l'autre base, PVcalc, NASA POWER) refaites à chaque point qui pèsent —
    aucune ne nourrit un chiffre de la grille."""

    @classmethod
    def setUpClass(cls):
        import collections
        import copy
        import time
        from unittest import mock

        from apps.calepinage.services import balayage, simulation
        from apps.calepinage.tests import test_calx5_simulation as c5

        cls.mesures = {}
        vrai_contexte = simulation.construire_contexte
        vraie_simulation = simulation.simuler_calepinage
        for nom in ('simulation_complete', 'balayage'):
            reponse = c5._reponse_meteo()
            reponse['points'] = _annee_pleine((2020, 2021))
            reponse['serie_horaire'] = dict(reponse['serie_horaire'], points=reponse['points'])
            client, compte = _ClientQuiCompte(reponse), collections.Counter()

            def contexte(*args, compte=compte, **kwargs):
                compte['contextes'] += 1
                kwargs.update(materiel=c5.MATERIEL, reglages=c5.REGLAGES)
                return vrai_contexte(*args, **kwargs)

            def simuler(*args, compte=compte, **kwargs):
                compte['simulations'] += 1
                return vraie_simulation(*args, **kwargs)

            # « simulation_complete » : chaque point simulé comme une
            # simulation unique (le chemin d'avant R42-19).
            avant = None if nom == 'balayage' else (
                lambda cal, **kw: simulation.simuler_calepinage(cal, forcer=True, enregistrer=False, **kw))
            debut = time.monotonic()
            with mock.patch.object(simulation, 'construire_contexte', contexte), \
                    mock.patch.object(simulation, 'simuler_calepinage', simuler):
                sortie = balayage.balayer(c5._Calepinage(copy.deepcopy(c5.LAYOUT)), CORPS_DEFAUT,
                                          client=client, simuler=avant)
            cls.mesures[nom] = {'sortie': sortie, 'compte': dict(compte),
                                'reseau': collections.Counter(client.reseau),
                                'duree_s': round(time.monotonic() - debut, 2)}

    def test_r4219_un_point_coute_une_simulation_et_un_seul_appel_meteo(self):
        mesure = self.mesures['balayage']
        points = len(mesure['sortie']['grille'])
        self.assertEqual(points, 13)  # Lot 54 — 12 cases + la pose actuelle (15°, hors grille)
        self.assertEqual(mesure['compte'], {'simulations': 13, 'contextes': 13})
        # Une série par couple (inclinaison, orientation) ; rejeu 18 : plus la
        # série à 0° du gain d'inclinaison (aucun chiffre de la grille).
        self.assertEqual(mesure['reseau']['seriescalc'], points, mesure)
        for facultatif in ('pvcalc', 'nasa_power'):
            self.assertEqual(mesure['reseau'][facultatif], 0,
                             f'{facultatif} refait à chaque point du balayage : {mesure}')

    def test_r4219_une_simulation_unique_garde_ses_comparaisons(self):
        mesure = self.mesures['simulation_complete']
        points = len(mesure['sortie']['grille'])
        # Mesure d'avant R42-19, par point : la série du plan, la série de
        # l'AUTRE base, PVcalc, NASA POWER (+ la série à 0° une fois).
        self.assertEqual(mesure['reseau']['seriescalc'], 2 * points + 1, mesure)
        self.assertEqual(mesure['reseau']['pvcalc'], points, mesure)
        self.assertEqual(mesure['reseau']['nasa_power'], points, mesure)

    def test_r4219_les_chiffres_de_chaque_point_ne_changent_pas(self):
        avant = self.mesures['simulation_complete']['sortie']
        apres = self.mesures['balayage']['sortie']
        self.assertTrue(all(ligne['p50_kwh'] for ligne in apres['grille']), apres['grille'])
        self.assertTrue(all(ligne['p50_mois_kwh'] for ligne in apres['grille']), apres['grille'])
        self.assertEqual(len({ligne['p50_kwh'] for ligne in apres['grille']}), 13,
                         'chaque point doit avoir SES chiffres')
        self.assertEqual(apres['grille'], avant['grille'])
        for cle in ('optimum', 'optimum_mois', 'complete', 'socle_manquant', 'etat'):
            self.assertEqual(apres.get(cle), avant.get(cle), cle)


# ── Rejeu 18 — la grille par défaut de l'ÉCRAN (PanneauOptimiser.jsx::AXES) ──
CORPS_ECRAN = {'pan': 1, 'critere': {'nom': 'mois', 'mois': 7}, 'axes': [
    {'nom': 'inclinaison_deg', 'min': 15, 'max': 35, 'pas': 20},
    {'nom': 'azimut_deg', 'min': 150, 'max': 210, 'pas': 30}]}


class GrilleEcranAuPlusUnAppelParOrientationTest(unittest.TestCase):
    """Rejeu 18 — la grille par défaut (6 cases) échouait à 125 s : un VRAI ``ClientPvgis`` (cache
    neuf, transport qui compte) faisait 8 appels PVGIS en série (6 orientations + la série à 0° du
    gain d'inclinaison + PVcalc « optimalangles »), dont aucun des 2 derniers ne nourrit un chiffre
    de la grille. Au plus K appels, K = nombre d'orientations distinctes."""

    def test_rejeu18_au_plus_un_appel_pvgis_par_orientation_distincte(self):
        import copy
        import pathlib
        import urllib.parse
        from unittest import mock

        from apps.calepinage.services import balayage, pvgis_serie, simulation
        from apps.calepinage.tests import test_calx5_simulation as c5

        fixtures = pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'
        corps = {'seriescalc': 'seriescalc_casablanca_annee_2020_sud_20.json', 'tmy': 'tmy_casablanca.json',
                 'printhorizon': 'printhorizon_casablanca.json', 'PVcalc': 'pvcalc_optimalangles_casablanca.json'}
        reseau, ailleurs = [], []

        def transport(url, timeout_s, journal=reseau):
            service = url.split('?')[0].rsplit('/', 1)[-1]
            journal.append((service, dict(urllib.parse.parse_qsl(url.split('?', 1)[1]))))
            return 200, (fixtures / corps[service]).read_text()

        reglages = copy.deepcopy(c5.REGLAGES)
        reglages['simulation']['fenetre_annees']['valeur'] = [2020, 2020]
        vrai_contexte = simulation.construire_contexte
        # Les températures (année type) passent par LEUR client : réseau coupé, compté à part.
        patch = mock.patch.object(pvgis_serie, '_transport_urllib',
                                  lambda url, timeout_s: transport(url, timeout_s, ailleurs))
        patch.start()
        self.addCleanup(patch.stop)
        patch = mock.patch.object(simulation, 'construire_contexte', lambda *a, **k: vrai_contexte(
            *a, **dict(k, materiel=c5.MATERIEL, reglages=reglages)))
        patch.start()
        self.addCleanup(patch.stop)
        client = pvgis_serie.ClientPvgis(transport=transport, limiteur=_Limiteur0(), cache=pvgis_serie._Cache())

        sortie = balayage.balayer(c5._Calepinage(copy.deepcopy(c5.LAYOUT)), CORPS_ECRAN, client=client)

        self.assertEqual(len(sortie['grille']), 6)
        self.assertTrue(all(ligne['rendement_specifique_kwh_kwc'] for ligne in sortie['grille']), sortie)
        pvgis = [(service, q.get('angle'), q.get('aspect')) for service, q in reseau if service != 'tmy']
        orientations = {(ligne['inclinaison_deg'], ligne['azimut_deg']) for ligne in sortie['grille']}
        self.assertLessEqual(len(pvgis), len(orientations), pvgis)
        self.assertEqual(len(set(pvgis)), len(pvgis), f'un plan demandé deux fois : {pvgis}')
        self.assertEqual(sortie['appels_pvgis'], len(orientations))
        self.assertEqual({service for service, _q in ailleurs} - {'tmy'}, set(), ailleurs)


# ── Lot 67 (cache) — le 2e passage d'une grille ne redemande pas PVGIS ─────
def _texte_dix_ans(graine=67):
    """Une réponse ``seriescalc`` (components=1) de 10 ans au pas horaire, bruitée comme une vraie
    (une série RÉPÉTÉE se comprimerait mieux que PVGIS et masquerait la borne en octets)."""
    import datetime
    import json
    import pathlib
    import random

    fixture = json.loads((pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'
                          / 'seriescalc_casablanca_sud_composantes.json').read_text())
    alea, heures, jour = random.Random(graine), [], datetime.date(2011, 1, 1)
    while jour.year <= 2020:
        for heure in range(24):
            soleil = max(0.0, 70.0 - abs(heure - 12.5) * 11.0)
            heures.append({'time': '%s:%02d09' % (jour.strftime('%Y%m%d'), heure),
                           'Gb(i)': round(alea.uniform(0, 9) * soleil, 2) if soleil else 0.0,
                           'Gd(i)': round(alea.uniform(0, 2) * soleil, 2) if soleil else 0.0,
                           'Gr(i)': round(alea.uniform(0, .05) * soleil, 2) if soleil else 0.0,
                           'H_sun': round(soleil + alea.uniform(0, 1), 2) if soleil else 0.0,
                           'T2m': round(alea.uniform(5, 35), 2), 'WS10m': round(alea.uniform(0, 9), 2),
                           'Int': 0.0})
        jour += datetime.timedelta(days=1)
    fixture['inputs']['meteo_data'].update(year_min=2011, year_max=2020)
    fixture['outputs']['hourly'] = heures
    return json.dumps(fixture)


class Lot67CacheDesSeriesTest(unittest.TestCase):
    """Lot 67 (cache) — mesuré aux lots 63/66 : le cache du client ne gardait que 5 séries
    (``CACHE_LIGNES_MAX`` = 5 × 10 ans, ≈ 44 Mo d'objets Python par série) ; une grille Optimiser de
    7 cases (6 + la pose actuelle) les redemandait TOUTES au 2e passage (6 appels refaits, 62 s puis
    101 s). Le cache garde la réponse compressée, borné en OCTETS : 7 séries de 10 ans y tiennent,
    pour moins de mémoire qu'une seule série décodée, et les chiffres sont les mêmes au bit."""

    @classmethod
    def setUpClass(cls):
        cls.texte = _texte_dix_ans()

    def _client(self, cache, journal):
        from apps.calepinage.services import pvgis_serie

        def transport(url, timeout_s):
            journal.append(url)
            return 200, self.texte

        return pvgis_serie.ClientPvgis(transport=transport, limiteur=_Limiteur0(), cache=cache)

    def _passage(self, client, obtenue_le='2026-12-20T10:00:00Z'):
        import json

        sorties = []
        for inclinaison, aspect in ((25, 0), (15, -30), (15, 0), (15, 30), (35, -30), (35, 0), (35, 30)):
            serie = client.serie_irradiance(lat=33.5731, lon=-7.5898, inclinaison_deg=inclinaison,
                                            aspect_deg=aspect, annee_debut=2011, annee_fin=2020,
                                            composantes=True, obtenue_le=obtenue_le)
            sorties.append((serie.pop('depuis_cache'), serie['meteo'].pop('depuis_cache'),
                            json.dumps(serie, sort_keys=True)))
        return sorties

    def test_lot67_le_second_passage_d_une_grille_de_sept_ne_redemande_rien_memes_chiffres_au_bit(self):
        from apps.calepinage.services import pvgis_serie

        cache, journal = pvgis_serie._Cache(), []  # les bornes de PRODUCTION
        premier = self._passage(self._client(cache, journal))
        self.assertEqual(len(journal), 7)
        # Un client neuf sur le cache du processus, une heure plus tard : la date republiée reste celle
        # de la RÉPONSE (CALX143, ``marquer``), donc la sortie entière est identique au bit.
        second = self._passage(self._client(cache, journal), obtenue_le='2026-12-20T11:00:00Z')
        self.assertEqual(len(journal) - 7, 0, 'séries redemandées au 2e passage : %d' % (len(journal) - 7))
        self.assertEqual([p[:2] for p in premier], [(False, False)] * 7)
        self.assertEqual([s[:2] for s in second], [(True, True)] * 7)
        self.assertEqual([p[2] for p in premier], [s[2] for s in second])  # repr des flottants : au bit

    def test_lot67_le_cache_est_borne_en_octets_sous_une_seule_serie_decodee(self):
        import json
        import sys

        from apps.calepinage.services import pvgis_serie

        cache = pvgis_serie._Cache()
        for aspect in range(7):
            cache.poser(pvgis_serie.cle_de_cache('seriescalc', {'aspect': aspect}), json.loads(self.texte))
        gardes = cache.octets_gardes()
        # Une seule série décodée pèse plus que ses 87 672 dictionnaires (≈ 40 Mo mesurés) :
        # les 7 séries gardées pèsent moins que leur texte d'UNE (« octets_gardes » = len(octets)).
        lignes = json.loads(self.texte)['outputs']['hourly']
        une_decodee = sys.getsizeof(lignes) + sum(sys.getsizeof(ligne) for ligne in lignes)
        self.assertLess(gardes, une_decodee, (gardes, une_decodee))
        self.assertLessEqual(gardes, cache.octets_max)
        self.assertIs(pvgis_serie.ClientPvgis().cache, pvgis_serie._CACHE_PARTAGE)
        self.assertEqual(pvgis_serie._CACHE_PARTAGE.octets_max, pvgis_serie.CACHE_OCTETS_MAX)
        self.assertLessEqual(pvgis_serie.CACHE_OCTETS_MAX, 64 * 2 ** 20)  # < 5 séries décodées d'avant
        petit = pvgis_serie._Cache(octets_max=gardes // 7 * 2 + 1)  # deux séries, pas trois
        for aspect in range(7):
            petit.poser(str(aspect), json.loads(self.texte))
            self.assertLessEqual(petit.octets_gardes(), petit.octets_max)
        self.assertEqual([petit.lire(str(a)) is not None for a in range(7)], [False] * 5 + [True] * 2)

    def test_lot67_une_lecture_rend_une_copie_et_garde_la_date_de_la_reponse(self):
        from apps.calepinage.services import pvgis_serie

        cache = pvgis_serie._Cache()
        cache.poser('k', {'outputs': {'hourly': [{'G(i)': 0.1 + 0.2, 'T2m': -0.0}]}})
        lue = cache.lire('k')
        lue['outputs']['hourly'][0]['G(i)'] = 0.0  # un lecteur qui écrit n'abîme pas le cache
        relue = cache.lire('k')
        self.assertEqual(repr(relue['outputs']['hourly'][0]['G(i)']), repr(0.1 + 0.2))
        self.assertEqual(repr(relue['outputs']['hourly'][0]['T2m']), '-0.0')
        self.assertEqual(cache.marquer('k', '_obtenue_le', 'A'), 'A')
        self.assertEqual(cache.marquer('k', '_obtenue_le', 'B'), 'A')  # la 1re date reste
        self.assertEqual(cache.lire('k')['_obtenue_le'], 'A')
        self.assertEqual(cache.marquer('absente', '_obtenue_le', 'C'), 'C')
        self.assertTrue(cache.contient('k'))
        self.assertFalse(cache.contient('absente'))

    def test_lot67_le_balayage_rejoue_sur_le_meme_cache_zero_appel_meme_grille_au_bit(self):
        import copy
        import json

        from apps.calepinage.services import balayage, pvgis_serie
        from apps.calepinage.tests import test_calx5_simulation as c5

        BalayageSansSerieHoraireTest.setUp(self)  # matériel et réglages de l'essai, fenêtre 2020
        cache, sorties, journal = pvgis_serie._Cache(), [], []
        for _passage in range(2):
            client = pvgis_serie.ClientPvgis(
                transport=lambda url, timeout_s: journal.append(url) or self.transport(url, timeout_s),
                limiteur=_Limiteur0(), cache=cache)
            sorties.append(balayage.balayer(c5._Calepinage(copy.deepcopy(c5.LAYOUT)), CORPS_ECRAN, client=client))
            journal.append('passage')
        premier, second = sorties
        self.assertEqual((premier['appels_pvgis'], second['appels_pvgis']), (6, 0))
        self.assertEqual(journal[journal.index('passage') + 1:], ['passage'], 'appels au 2e passage')
        self.assertEqual(json.dumps(dict(premier, appels_pvgis=None), sort_keys=True),
                         json.dumps(dict(second, appels_pvgis=None), sort_keys=True))


if __name__ == '__main__':
    unittest.main()


class BalayageArreteAuTempsPermisTest(unittest.TestCase):
    """ACAL2115 (rejeu 20) — 6 cases au sol, juillet : 120,4 s puis « suivi interrompu », AUCUN
    résultat. La tâche hérite la limite douce GLOBALE (``CELERY_TASK_SOFT_TIME_LIMIT`` = 120 s) et
    une case coûte un appel PVGIS en série : ~19 s observés (rejeu 20 : 120 s pour 6 appels
    et ~6 s de calcul), 30 s au pire (``pvgis_serie.TIMEOUT_S``). Ici une case = 20 s d'horloge
    simulée. Ce qui est fait est publié avec ce qui manque ; abandonné, plus un appel."""

    def _lancer(self, *, suivi=None, leve_a=None, layout=None, vues=None, reprise=None, file=None,
                empreinte='a' * 64, limite=120):
        import types
        from unittest import mock

        from celery.exceptions import SoftTimeLimitExceeded
        from django.test import override_settings

        from apps.calepinage import models as modeles_calepinage
        from apps.calepinage import tasks
        from core import models as modeles_core

        for rustine in getattr(self, 'rustines', ()):  # Lot 63 — un 2e tour : les doubles du 1er retirés
            rustine.stop()
        self.rustines, self.suites = [], []  # les poursuites mises en file (``apply_async``), sans broker
        horloge, publie = [1000.0], {}
        client, reseau = _client_enregistre()

        def case(cal, *, variante, client, **_extra):
            if leve_a is not None and len(reseau) + 1 == leve_a:
                client._appeler('seriescalc', {'angle': 0, 'aspect': len(reseau)})
                raise SoftTimeLimitExceeded()
            if vues is not None:  # Lot 54 — l'ordre de CALCUL réel, case par case
                surface = variante.roof_layout['poseSurfaces'][0]
                vues.append((surface['tiltDeg'], surface['rowAzimuthDeg']))
            sortie = _simuler_avec_mois(cal, variante=variante, client=client)
            horloge[0] += 20.0
            return sortie

        job = mock.Mock(pk=11, company_id=3)
        # Lot 54 — par défaut la pose est DANS la grille de l'écran (15° / 150°) : aucune case ajoutée.
        cal = types.SimpleNamespace(pk=7, company_id=3, layout_hash=empreinte,
                                    roof_layout=layout or _layout_champ_au_sol(rowAzimuthDeg=150))
        for cible, attrs in (
                ((modeles_core.BackgroundJob, 'objects'), {}),
                ((modeles_calepinage.Calepinage, 'objects'), {}),
                ((tasks, '_livraison_de_trop'), {'return_value': ''}),
                ((tasks.balayer_calepinage, 'apply_async'), {
                    'side_effect': file or (lambda **envoi: self.suites.append(envoi))}),
                ((tasks, '_horloge'), {'side_effect': lambda: horloge[0]}),
                ((tasks, 'LIMITE_DOUCE_SIMULATION_S'), {'new': limite}),  # la limite que porte la tâche
                ((tasks, '_dernier_suivi'), {'return_value': suivi}),
                (('apps.calepinage.services.balayage._simuler_point',), {'side_effect': case}),
                (('apps.calepinage.services.pvgis_serie.ClientPvgis',), {'return_value': client}),
                (('core.cache.set',), {'side_effect': lambda s, c, charge, **_: publie.update(charge)})):
            rustine = (mock.patch.object(*cible, **attrs) if len(cible) == 2
                       else mock.patch(cible[0], **attrs))
            double = rustine.start()
            self.addCleanup(rustine.stop)
            self.rustines.append(rustine)
            if cible[0] is modeles_core.BackgroundJob:
                double.filter.return_value.first.return_value = job
            elif cible[0] is modeles_calepinage.Calepinage:
                double.filter.return_value.first.return_value = cal
                self.calepinages = double  # R27-8 — le dernier balayage y est rangé (``update``)
        with override_settings(CELERY_TASK_SOFT_TIME_LIMIT=900):  # le réglage global n'est plus lu
            issue = tasks.balayer_calepinage(job_id=11, company_id=3, calepinage_id=7,
                                             corps=CORPS_ECRAN, reprise=reprise)
        return issue, publie, job, reseau

    def test_acal2115_depassement_publie_les_cases_faites_et_dit_ce_qui_manque(self):
        # Lot 63 — poursuites ÉPUISÉES (dernier tour permis) : les cases faites, la phrase, le job terminé.
        from apps.calepinage import tasks

        issue, publie, job, reseau = self._lancer(reprise={'tour': tasks.REPRISES_BALAYAGE_MAX})
        self.assertEqual(self.suites, [])
        self.assertEqual(issue['statut'], 'done')
        resultat = publie['resultat']
        self.assertEqual((resultat['etat'], len(resultat['grille']), len(reseau)), ('partiel', 5, 5))
        self.assertEqual(resultat['manque']['cases'], [{'inclinaison_deg': 35.0, 'azimut_deg': 210.0}])
        self.assertTrue(resultat['manque']['motif'].startswith(
            '5 cases sur 6 calculées : le temps permis est atteint avant inclinaison 35°, azimut 210°.'))
        self.assertIn('réduisez la grille', resultat['manque']['motif'])
        self.assertEqual(publie['elements'][0]['motif'], resultat['manque']['motif'])
        self.assertIsNotNone(resultat['optimum'])
        job.marquer_termine.assert_called_once()
        job.marquer_echec.assert_not_called()
        self.calepinages.filter.return_value.update.assert_called_once()  # R27-8 — partiel final : rangé aussi

    def test_acal2115_client_parti_plus_aucun_appel(self):
        # Le suivi a interrogé à t = 1000 puis s'est tu : à t = 1060 (> 45 s), la grille s'arrête.
        issue, publie, _job, reseau = self._lancer(suivi=1000.0)
        self.assertEqual(len(reseau), 3)
        manque = publie['resultat']['manque']
        self.assertEqual((manque['raison'], len(manque['cases'])), ('suivi', 3))
        self.assertIn("l'écran ne suivait plus le balayage", manque['motif'])
        self.assertEqual(issue['statut'], 'done')

    def test_acal2115_limite_douce_en_pleine_case_rend_les_cases_faites(self):
        issue, publie, _job, reseau = self._lancer(leve_a=3)
        self.assertEqual(len(reseau), 3, 'aucun appel après la limite douce')
        self.assertEqual(len(publie['resultat']['grille']), 2)
        self.assertEqual(publie['resultat']['manque']['raison'], 'temps')
        self.assertEqual(issue['statut'], 'suite')  # Lot 63 — la case coupée est refaite au tour suivant
        self.assertEqual(len(self.suites[0]['kwargs']['reprise']['grille']), 2)

    def test_lot63_temps_atteint_le_balayage_se_poursuit_seul_jusqu_au_bout(self):
        """ACAL2115 (lot 63) — 7 cases (pose à 25° ajoutée), juillet, 20 s par case : le 1er tour
        s'arrête à 5 cases et REPART seul (même job, cases faites transmises, ``apply_async``) ;
        le 2e tour ne calcule que les 2 manquantes. Grille finale = balayage sans arrêt, au bit."""
        import json
        import types

        from apps.calepinage.services.balayage import balayer

        pose = dict(layout=_layout_champ_au_sol(tiltDeg=25, rowAzimuthDeg=180))
        issue, publie, job, reseau = self._lancer(**pose)
        self.assertEqual((issue['statut'], len(reseau)), ('suite', 5))
        job.marquer_termine.assert_not_called()
        job.marquer_echec.assert_not_called()
        partiel = publie['resultat']
        self.assertEqual((partiel['etat'], len(partiel['grille'])), ('partiel', 5))
        self.assertEqual(partiel['manque']['motif'], '5 cases sur 7 calculées : le balayage se poursuit pour '
                         'les 2 autres, elles s’affichent ici à mesure.')
        self.assertEqual(len(self.suites), 1)
        envoi = self.suites[0]
        self.assertGreater(envoi['countdown'], 0)
        self.assertEqual({cle: envoi['kwargs'][cle] for cle in ('job_id', 'company_id', 'calepinage_id', 'corps')},
                         {'job_id': 11, 'company_id': 3, 'calepinage_id': 7, 'corps': CORPS_ECRAN})
        reprise = json.loads(json.dumps(envoi['kwargs']['reprise']))  # le broker sérialise en JSON
        self.assertEqual(reprise['tour'], 1)

        issue, publie, job, reseau = self._lancer(reprise=reprise, **pose)
        self.assertEqual((issue['statut'], len(reseau), self.suites), ('done', 2, []))
        job.marquer_termine.assert_called_once()
        final = publie['resultat']
        self.assertEqual((final['etat'], final['manque'], len(final['grille'])), ('done', None, 7))
        client, _reseau = _client_enregistre()
        d_un_trait = balayer(types.SimpleNamespace(pk=7, roof_layout=pose['layout']), CORPS_ECRAN,
                             client=client, simuler=_simuler_avec_mois)
        for publiee, attendue in zip(final['grille'], d_un_trait['grille'], strict=True):
            self.assertEqual({k: v.hex() if isinstance(v, float) else v for k, v in publiee.items()},
                             {k: v.hex() if isinstance(v, float) else v for k, v in attendue.items()})
        for cle in ('optimum', 'optimum_mois', 'ecart_mois_kwh', 'appels_pvgis', 'complete', 'socle_manquant'):
            self.assertEqual(final[cle], d_un_trait[cle], cle)

    def test_lot63_r27_8_le_balayage_fini_est_range_avec_son_critere_et_l_empreinte_du_1er_tour(self):
        """R27-8 — rien n'est rangé tant que le balayage se poursuit ; fini, il l'est UNE fois au
        calepinage de la société du job, avec son critère, ses axes, sa date et l'empreinte de la
        pose LUE AU 1er TOUR (la pose change entre deux tours ⇒ l'écran le dira périmé). Mutant :
        l'empreinte du dernier tour ⇒ rouge."""
        import json

        pose = dict(layout=_layout_champ_au_sol(tiltDeg=25, rowAzimuthDeg=180))
        self._lancer(**pose)
        self.calepinages.filter.return_value.update.assert_not_called()
        reprise = json.loads(json.dumps(self.suites[0]['kwargs']['reprise']))
        _issue, publie, _job, _reseau = self._lancer(reprise=reprise, empreinte='b' * 64, **pose)
        self.calepinages.filter.assert_called_with(pk=7, company_id=3)
        rangement = self.calepinages.filter.return_value.update
        rangement.assert_called_once()
        rangee = rangement.call_args.kwargs['dernier_balayage']
        self.assertEqual(sorted(rangee), ['axes', 'critere', 'empreinte', 'le', 'pan', 'resultat'])
        self.assertEqual((rangee['pan'], rangee['critere'], rangee['axes'], rangee['empreinte']),
                         (1, CORPS_ECRAN['critere'], CORPS_ECRAN['axes'], 'a' * 64))
        self.assertEqual(rangee['resultat'], publie['resultat'])
        self.assertEqual(json.loads(json.dumps(rangee)), rangee)

    def test_lot63_la_limite_appliquee_au_balayage_est_celle_qu_il_compte_et_que_dit_l_ecran(self):
        """Lot 63 (R27-7 vu par le balayage) — ``calepinage.balayer`` n'avait aucune limite propre : il
        héritait des 120 s globales. Il porte la limite douce de la simulation ; ``arret()`` compte
        sur CETTE constante (un réglage global à 900 s n'y change rien) ; l'écran reçoit le même
        tour (``tour_de_balayage``). Mutants : décorateur nu, ou échéance lue du réglage ⇒ rouge."""
        from apps.calepinage import tasks

        self.assertEqual((tasks.balayer_calepinage.soft_time_limit, tasks.balayer_calepinage.time_limit),
                         (tasks.LIMITE_DOUCE_SIMULATION_S, tasks.LIMITE_DURE_SIMULATION_S))
        # 20 s par case : 120 - 15 ⇒ 5 cases ; 180 - 15 ⇒ les 6 (+ la pose) dans le tour.
        for limite, faites in ((120, 5), (180, 6)):
            with self.subTest(limite=limite):
                _, publie, _, _ = self._lancer(reprise={'tour': tasks.REPRISES_BALAYAGE_MAX}, limite=limite)
                self.assertEqual(len(publie['resultat']['grille']), faites)
        tour = tasks.tour_de_balayage()
        self.assertEqual(tour, {'limite_s': tasks.LIMITE_DOUCE_SIMULATION_S,
                                'cases': (tasks.LIMITE_DOUCE_SIMULATION_S - tasks.MARGE_BALAYAGE_S)
                                // tasks.SECONDES_PAR_CASE_PREVUES})

    def test_lot63_un_tour_qui_n_avance_pas_ne_repart_pas(self):
        # 5 cases transmises, la limite douce tombe dès la 1re case nouvelle : rien de gagné, fin dite.
        premier = self._lancer(layout=_layout_champ_au_sol(tiltDeg=25, rowAzimuthDeg=180))
        reprise = self.suites[0]['kwargs']['reprise']
        issue, publie, job, _reseau = self._lancer(
            reprise=reprise, leve_a=1, layout=_layout_champ_au_sol(tiltDeg=25, rowAzimuthDeg=180))
        self.assertEqual((issue['statut'], self.suites), ('done', []))
        self.assertEqual(publie['resultat']['grille'], premier[1]['resultat']['grille'])
        self.assertIn('réduisez la grille', publie['resultat']['manque']['motif'])
        job.marquer_termine.assert_called_once()

    def test_lot63_file_injoignable_les_cases_faites_publiees_comme_avant(self):
        def panne(**_envoi):
            raise ConnectionError('broker')

        issue, publie, job, _reseau = self._lancer(file=panne)
        self.assertEqual(issue['statut'], 'done')
        self.assertIn('réduisez la grille', publie['resultat']['manque']['motif'])
        self.assertEqual(publie['elements'][0]['statut'], 'done')
        job.marquer_termine.assert_called_once()

    def test_lot54_pan_a_25_la_pose_actuelle_est_calculee_en_premier_ajoutee_en_tete(self):
        """Rejeu 23 — pan enregistré à 25° / 180°, grille de l'écran (15 / 35 × 150 / 180 / 210) :
        la 1re case calculée était 15° (égalité 15 / 35 tranchée vers le bas). La pose actuelle,
        absente de la grille, est AJOUTÉE en tête et calculée la première, par la TÂCHE."""
        vues = []
        _issue, publie, _job, _reseau = self._lancer(
            layout=_layout_champ_au_sol(tiltDeg=25, rowAzimuthDeg=180), vues=vues)
        self.assertEqual(vues[0], (25.0, 180.0), vues)
        resultat = publie['resultat']
        self.assertEqual(resultat['grille'][0], dict(
            {'inclinaison_deg': 25.0, 'azimut_deg': 180.0, 'reference': True},
            **{cle: resultat['grille'][0][cle] for cle in (
                'p50_kwh', 'rendement_specifique_kwh_kwc', 'p50_mois_kwh', 'rendement_mois_kwh_kwc')}))
        self.assertEqual(len(resultat['grille']) + len(resultat['manque']['cases']), 7)
        self.assertEqual([ligne for ligne in resultat['grille'][1:] if 'reference' in ligne], [])
        self.assertTrue(resultat['manque']['motif'].startswith('5 cases sur 7 calculées'))
        # Contrat lu par l'écran (``exemple_resultat_pose_actuelle``) : mêmes clés, la référence en tête.
        contrat = _contrat_balayage('exemple_resultat_pose_actuelle')['grille']
        self.assertTrue(contrat[0]['reference'])
        self.assertLessEqual(set(contrat[0]), set(resultat['grille'][0]))
        self.assertEqual([ligne for ligne in contrat[1:] if 'reference' in ligne], [])

    def test_lot54_pose_dans_la_grille_calculee_en_premier_sans_case_de_plus(self):
        vues = []
        _issue, publie, _job, _reseau = self._lancer(
            layout=_layout_champ_au_sol(tiltDeg=35, rowAzimuthDeg=210), vues=vues)
        self.assertEqual(vues[0], (35.0, 210.0), vues)
        resultat = publie['resultat']
        self.assertEqual(len(resultat['grille']) + len(resultat['manque']['cases']), 6)
        self.assertEqual([(ligne['inclinaison_deg'], ligne['azimut_deg']) for ligne in resultat['grille']
                          if ligne.get('reference')], [(35.0, 210.0)])


class BalayageLecturesCommunesUneFoisTest(unittest.TestCase):
    """Lot 54 (ACAL2115, rejeu 23) — ce qui ne dépend PAS de l'angle d'une case (le matériel du
    catalogue, les réglages société, la météo déposée) est lu UNE fois par balayage, jamais une fois
    par case. Compté par ``wraps`` : aucune mesure de temps."""

    def test_lot54_catalogue_reglages_meteo_lus_une_fois_pour_six_cases(self):
        import copy
        import pathlib
        from unittest import mock

        from apps.calepinage.services import balayage, electrique, pvgis_serie, simulation
        from apps.calepinage.tests import test_calx5_simulation as c5

        fixtures = pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'
        corps = {'seriescalc': 'seriescalc_casablanca_annee_2020_sud_20.json', 'tmy': 'tmy_casablanca.json',
                 'printhorizon': 'printhorizon_casablanca.json', 'PVcalc': 'pvcalc_optimalangles_casablanca.json'}

        def transport(url, timeout_s):
            return 200, (fixtures / corps[url.split('?')[0].rsplit('/', 1)[-1]]).read_text()

        reglages = copy.deepcopy(c5.REGLAGES)
        reglages['simulation']['fenetre_annees']['valeur'] = [2020, 2020]
        comptes = {}
        for cible, nom, attrs in (
                (pvgis_serie, '_transport_urllib', {'side_effect': transport}),
                (electrique, 'resoudre_materiel', {'side_effect': lambda *a, **k: copy.deepcopy(c5.MATERIEL)}),
                (electrique, 'parametres_societe', {'side_effect': lambda *a, **k: copy.deepcopy(reglages)}),
                (simulation, '_serie_meteo_deposee', {'wraps': simulation._serie_meteo_deposee})):
            rustine = mock.patch.object(cible, nom, **attrs)
            comptes[nom] = rustine.start()
            self.addCleanup(rustine.stop)
        client = pvgis_serie.ClientPvgis(transport=transport, limiteur=_Limiteur0(), cache=pvgis_serie._Cache())

        sortie = balayage.balayer(c5._Calepinage(copy.deepcopy(c5.LAYOUT)), CORPS_ECRAN, client=client)

        self.assertEqual(len(sortie['grille']), 6, sortie)
        self.assertTrue(all(ligne['p50_kwh'] for ligne in sortie['grille']), sortie['grille'])
        for nom in ('resoudre_materiel', 'parametres_societe', '_serie_meteo_deposee'):
            self.assertEqual(comptes[nom].call_count, 1, '%s relu à chaque case : %d lectures pour 6 cases'
                             % (nom, comptes[nom].call_count))


class BalayagePoseActuelleChiffresInchangesTest(unittest.TestCase):
    """Lot 54 (rejeu 23) — la case de la pose actuelle ajoutée en tête ne change AUCUN chiffre des
    cases de la grille : vraie simulation (PVGIS par les fixtures), mêmes cases à 15° et à 25°."""

    def _balayer(self, inclinaison):
        import copy
        import pathlib
        from unittest import mock

        from apps.calepinage.services import balayage, electrique, pvgis_serie
        from apps.calepinage.tests import test_calx5_simulation as c5

        fixtures = pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'
        corps = {'seriescalc': 'seriescalc_casablanca_annee_2020_sud_20.json', 'tmy': 'tmy_casablanca.json',
                 'printhorizon': 'printhorizon_casablanca.json', 'PVcalc': 'pvcalc_optimalangles_casablanca.json'}

        def transport(url, timeout_s):
            return 200, (fixtures / corps[url.split('?')[0].rsplit('/', 1)[-1]]).read_text()

        reglages = copy.deepcopy(c5.REGLAGES)
        reglages['simulation']['fenetre_annees']['valeur'] = [2020, 2020]
        for cible, nom, attrs in (
                (pvgis_serie, '_transport_urllib', {'side_effect': transport}),
                (electrique, 'resoudre_materiel', {'side_effect': lambda *a, **k: copy.deepcopy(c5.MATERIEL)}),
                (electrique, 'parametres_societe', {'side_effect': lambda *a, **k: copy.deepcopy(reglages)})):
            rustine = mock.patch.object(cible, nom, **attrs)
            rustine.start()
            self.addCleanup(rustine.stop)
        layout = copy.deepcopy(c5.LAYOUT)
        layout['zones'][0]['geometry']['tiltDeg'] = inclinaison
        client = pvgis_serie.ClientPvgis(transport=transport, limiteur=_Limiteur0(), cache=pvgis_serie._Cache())
        return balayage.balayer(c5._Calepinage(layout), CORPS_ECRAN, client=client)

    def test_lot54_les_cases_communes_gardent_leurs_chiffres(self):
        dans_la_grille, hors_grille = self._balayer(15.0), self._balayer(25.0)
        self.assertEqual(hors_grille['grille'][0]['inclinaison_deg'], 25.0)
        self.assertTrue(hors_grille['grille'][0]['reference'])
        communes = [dict(ligne) for ligne in dans_la_grille['grille']]
        for ligne in communes:
            ligne.pop('reference', None)
        self.assertEqual(len(communes), 6)
        self.assertTrue(all(ligne['p50_kwh'] for ligne in communes), communes)
        self.assertEqual(hors_grille['grille'][1:], communes)


class _ExecuteurImmediat:
    """Un pool qui exécute la demande À LA SOUMISSION : l'ordre du journal dit QUAND elle part."""

    def submit(self, fonction, *args, **kwargs):
        import concurrent.futures

        future = concurrent.futures.Future()
        try:
            future.set_result(fonction(*args, **kwargs))
        except Exception as erreur:  # noqa: BLE001 — rendue telle quelle au consommateur
            future.set_exception(erreur)
        return future


class AppelsPvgisAnticipesTest(unittest.TestCase):
    """R27-7 — le premier calcul passait 5 à 6 attentes PVGIS l'une APRÈS l'autre (série du pan,
    plan optimal, série horizontale, autre base…) : 68 panneaux dépassaient la limite. Les demandes
    connues avant la chaîne partent ENSEMBLE, pool borné ; chiffres et compte d'appels inchangés."""

    def _simuler(self, *, anticiper=True, pool=None):
        import copy
        import datetime
        import pathlib
        import urllib.parse
        from unittest import mock

        from apps.calepinage.services import pvgis_serie, simulation
        from core import cache as cache_systeme
        from apps.calepinage.tests import test_calx5_simulation as c5

        fixtures = pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'
        corps = {'seriescalc': 'seriescalc_casablanca_annee_2020_sud_20.json', 'tmy': 'tmy_casablanca.json',
                 'printhorizon': 'printhorizon_casablanca.json', 'PVcalc': 'pvcalc_optimalangles_casablanca.json'}
        journal = []

        def transport(url, timeout_s):
            service = url.split('?')[0].rsplit('/', 1)[-1]
            journal.append((service, dict(urllib.parse.parse_qsl(url.split('?', 1)[1]))))
            return 200, (fixtures / corps[service]).read_text()

        def chaine(*args, **kwargs):
            journal.append(('chaine', {}))
            return vraie_chaine(*args, **kwargs)

        reglages = copy.deepcopy(c5.REGLAGES)
        reglages['simulation']['fenetre_annees']['valeur'] = [2020, 2020]
        vrai_contexte, vraie_chaine = simulation.construire_contexte, simulation.appliquer_chaine
        rustines = [
            # Les températures (année type) passent par LEUR client ; NASA POWER n'est pas appelé.
            mock.patch.object(pvgis_serie, '_transport_urllib', lambda url, timeout_s: transport(url, timeout_s)),
            mock.patch.object(pvgis_serie, '_maintenant_iso', lambda: '2026-01-01T00:00:00Z'),
            # Chaque calcul part à froid : l'année type des températures n'est pas servie au 2e
            # par le cache (partagé ou du processus) que le 1er a rempli, ni par un test précédent.
            mock.patch.object(pvgis_serie, '_CACHE_PARTAGE', pvgis_serie._Cache()),
            mock.patch.object(cache_systeme, 'get', lambda company_id, name, default=None: default),
            mock.patch.object(cache_systeme, 'set', lambda *a, **k: None),
            mock.patch.object(simulation, 'appliquer_chaine', chaine),
            mock.patch.object(simulation, 'construire_contexte', lambda *a, **k: vrai_contexte(
                *a, **dict(k, materiel=c5.MATERIEL, reglages=reglages)))]
        if pool is not None:
            rustines.append(mock.patch.object(pvgis_serie, '_fils_d_anticipation', lambda: pool))
        if not anticiper:
            rustines.append(mock.patch.object(pvgis_serie.ClientPvgis, 'anticiper', lambda *a, **k: None))
        for rustine in rustines:
            rustine.start()
            self.addCleanup(rustine.stop)
        client = pvgis_serie.ClientPvgis(transport=transport, limiteur=_Limiteur0(), cache=pvgis_serie._Cache())
        # Horloge figée : deux calculs à cheval sur une seconde ne diffèrent plus par ``calcule_le``.
        sortie = simulation.simuler_calepinage(c5._Calepinage(copy.deepcopy(c5.LAYOUT)), forcer=True,
                                               enregistrer=False, client=client,
                                               maintenant=datetime.datetime(2026, 1, 1, tzinfo=datetime.timezone.utc))
        for rustine in reversed(rustines):
            rustine.stop()
        return sortie, journal, client

    def test_r27_7_les_demandes_connues_partent_avant_la_chaine(self):
        _sortie, journal, client = self._simuler(pool=_ExecuteurImmediat())
        avant = journal[:[service for service, _q in journal].index('chaine')]
        series = [(q.get('angle'), q.get('raddatabase')) for service, q in avant if service == 'seriescalc']
        self.assertTrue(any(float(angle) > 0 for angle, _base in series), f'série du pan : {journal}')
        self.assertTrue(any(float(angle) == 0 for angle, _base in series), f'horizontale après la chaîne : {journal}')
        self.assertIn('PVGIS-ERA5', [base for _angle, base in series], f'autre base après la chaîne : {journal}')
        self.assertIn('PVcalc', [service for service, _q in avant], f'plan optimal après la chaîne : {journal}')
        self.assertEqual(client._anticipees, {}, 'une demande partie d avance jamais consommée')

    def test_r27_7_memes_chiffres_memes_appels_avec_ou_sans_anticipation(self):
        import collections
        import json
        import re

        avec, journal_avec, client = self._simuler()
        sans, journal_sans, _client = self._simuler(anticiper=False)

        def demandes(journal):
            return collections.Counter(json.dumps(entree, sort_keys=True) for entree in journal)

        self.assertEqual(demandes(journal_avec), demandes(journal_sans))
        publie = [re.sub(r'"duree_s": [0-9.]+', '', json.dumps(sortie, sort_keys=True)) for sortie in (avec, sans)]
        self.assertEqual(publie[0], publie[1], 'chiffres publiés différents (hors durée du calcul)')
        self.assertTrue(avec['blocs']['meteo']['appels_pvgis'], avec['blocs']['meteo'])
        self.assertEqual(client._anticipees, {})


class _ExecuteurALaDemande:
    """Un pool dont la demande ne part qu'au PREMIER ``result()`` : une demande jamais consommée
    ne part jamais, et son annulation se lit (``cancelled()``)."""

    def __init__(self):
        self.futures = []

    def submit(self, fonction, *args, **kwargs):
        import concurrent.futures

        class _Paresseuse(concurrent.futures.Future):
            def result(self, timeout=None):
                if not self.done():
                    try:
                        self.set_result(fonction(*args, **kwargs))
                    except Exception as erreur:  # noqa: BLE001 — rendue telle quelle au consommateur
                        self.set_exception(erreur)
                return super().result(timeout)

        future = _Paresseuse()
        self.futures.append(future)
        return future


class BalayageSeriesSuivantesAnticipeesTest(unittest.TestCase):
    """Lot 64 (rejeu 29) — 65 s par case : la série PVGIS d'une case (≈ 19 s en production)
    s'ajoutait à son calcul. Les séries des cases SUIVANTES partent pendant le calcul de la case en
    cours (pool R27-7, cadence du client) ; mêmes appels, mêmes chiffres, rien de perdu à l'arrêt."""

    def _balayer(self, *, pool, anticipees=None, arret=None):
        import copy
        import pathlib
        import urllib.parse
        from unittest import mock

        from apps.calepinage.services import balayage, pvgis_serie, simulation, temperatures_tmy
        from apps.calepinage.tests import test_calx5_simulation as c5

        fixtures = pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'
        corps = {'seriescalc': 'seriescalc_casablanca_annee_2020_sud_20.json', 'tmy': 'tmy_casablanca.json',
                 'printhorizon': 'printhorizon_casablanca.json', 'PVcalc': 'pvcalc_optimalangles_casablanca.json'}
        journal = []

        def transport(url, timeout_s):
            service = url.split('?')[0].rsplit('/', 1)[-1]
            journal.append((service, dict(urllib.parse.parse_qsl(url.split('?', 1)[1]))))
            return 200, (fixtures / corps[service]).read_text()

        def chaine(*args, **kwargs):
            journal.append(('chaine', {}))
            return vraie_chaine(*args, **kwargs)

        reglages = copy.deepcopy(c5.REGLAGES)
        reglages['simulation']['fenetre_annees']['valeur'] = [2020, 2020]
        vrai_contexte, vraie_chaine = simulation.construire_contexte, simulation.appliquer_chaine
        rustines = [
            mock.patch.object(pvgis_serie, '_transport_urllib', lambda url, timeout_s: transport(url, timeout_s)),
            # Les températures de l'année type vivent dans deux caches partagés (système, processus) : vides au
            # premier balayage, pleins au second.
            mock.patch.object(temperatures_tmy, '_cle_partagee', return_value=None),
            mock.patch.object(pvgis_serie, '_CACHE_PARTAGE', pvgis_serie._Cache()),
            mock.patch.object(pvgis_serie, '_maintenant_iso', lambda: '2026-01-01T00:00:00Z'),
            mock.patch.object(pvgis_serie, '_fils_d_anticipation', lambda: pool),
            mock.patch.object(simulation, 'appliquer_chaine', chaine),
            mock.patch.object(simulation, 'construire_contexte', lambda *a, **k: vrai_contexte(
                *a, **dict(k, materiel=c5.MATERIEL, reglages=reglages)))]
        if anticipees is not None:
            rustines.append(mock.patch.object(balayage, 'CASES_ANTICIPEES', anticipees))
        for rustine in rustines:
            rustine.start()
            self.addCleanup(rustine.stop)
        client = pvgis_serie.ClientPvgis(transport=transport, limiteur=_Limiteur0(), cache=pvgis_serie._Cache())
        sortie = balayage.balayer(c5._Calepinage(copy.deepcopy(c5.LAYOUT)), CORPS_ECRAN, client=client, arret=arret)
        for rustine in reversed(rustines):
            rustine.stop()
        return sortie, journal, client

    @staticmethod
    def _series(journal):
        return [(float(q['angle']), float(q['aspect'])) for service, q in journal if service == 'seriescalc']

    def test_lot64_les_series_des_cases_suivantes_partent_avant_la_chaine_de_la_premiere(self):
        from apps.calepinage.services import balayage

        _sortie, journal, client = self._balayer(pool=_ExecuteurImmediat())
        series = self._series(journal)
        avant = self._series(journal[:[service for service, _q in journal].index('chaine')])
        k = balayage.CASES_ANTICIPEES
        self.assertEqual(avant, series[:1 + k], 'les séries des %d cases suivantes attendaient : %s' % (k, journal))
        self.assertEqual(client._anticipees, {}, 'une série devinée à tort, jamais consommée')

    def test_lot64_memes_appels_memes_chiffres_avec_ou_sans_les_cases_suivantes(self):
        import collections
        import json

        avec, journal_avec, _client = self._balayer(pool=_ExecuteurImmediat())
        sans, journal_sans, _client = self._balayer(pool=_ExecuteurImmediat(), anticipees=0)

        def demandes(journal):
            return collections.Counter(json.dumps(e, sort_keys=True) for e in journal if e[0] != 'chaine')

        self.assertEqual(len(avec['grille']), 6)
        self.assertEqual(demandes(journal_avec), demandes(journal_sans))
        self.assertEqual(json.dumps(avec, sort_keys=True), json.dumps(sans, sort_keys=True))
        self.assertEqual(avec['appels_pvgis'], sans['appels_pvgis'])

    def test_lot64_arret_les_series_pas_encore_parties_sont_annulees(self):
        from apps.calepinage.services import balayage

        pool, lectures = _ExecuteurALaDemande(), []

        def arret():
            lectures.append(1)
            return None if len(lectures) == 1 else 'temps'

        sortie, journal, client = self._balayer(pool=pool, arret=arret)
        self.assertEqual(len(sortie['grille']), 1)
        self.assertEqual(len(self._series(journal)), 1, journal)
        self.assertEqual(sortie['appels_pvgis'], 1)
        self.assertTrue(all(future.done() for future in pool.futures), 'une série partirait après l arrêt')
        self.assertEqual(sum(future.cancelled() for future in pool.futures), balayage.CASES_ANTICIPEES)
        self.assertEqual(client._anticipees, {})


class BalayageSansSerieHoraireTest(unittest.TestCase):
    """Lot 64 (rejeu 29) — une case de balayage ne bâtit pas le bloc ``serie_horaire`` (l'export CSV
    au pas horaire, agrégé au jour) : aucune case ne le lit, il était bâti DEUX fois par case (par la
    chaîne puis après batterie). Compté par ``wraps`` ; les chiffres de la grille sont les mêmes au bit
    que quand il est bâti ; une simulation complète le publie toujours."""

    def setUp(self):
        import copy
        import pathlib
        from unittest import mock

        from apps.calepinage.services import chaine_pertes, electrique
        from apps.calepinage.tests import test_calx5_simulation as c5

        fixtures = pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'
        corps = {'seriescalc': 'seriescalc_casablanca_annee_2020_sud_20.json', 'tmy': 'tmy_casablanca.json',
                 'printhorizon': 'printhorizon_casablanca.json', 'PVcalc': 'pvcalc_optimalangles_casablanca.json'}
        self.transport = lambda url, timeout_s: (
            200, (fixtures / corps[url.split('?')[0].rsplit('/', 1)[-1]]).read_text())
        reglages = copy.deepcopy(c5.REGLAGES)
        reglages['simulation']['fenetre_annees']['valeur'] = [2020, 2020]
        self.comptes = {}
        for cible, nom, attrs in (
                (electrique, 'resoudre_materiel', {'side_effect': lambda *a, **k: copy.deepcopy(c5.MATERIEL)}),
                (electrique, 'parametres_societe', {'side_effect': lambda *a, **k: copy.deepcopy(reglages)}),
                (chaine_pertes, '_bloc_serie_horaire', {'wraps': chaine_pertes._bloc_serie_horaire})):
            rustine = mock.patch.object(cible, nom, **attrs)
            self.comptes[nom] = rustine.start()
            self.addCleanup(rustine.stop)

    def _client(self):
        from apps.calepinage.services import pvgis_serie

        return pvgis_serie.ClientPvgis(transport=self.transport, limiteur=_Limiteur0(), cache=pvgis_serie._Cache())

    def _bati(self):
        return self.comptes['_bloc_serie_horaire'].call_count  # le bloc public y passe aussi

    def _balayer(self):
        import copy

        from apps.calepinage.services import balayage
        from apps.calepinage.tests import test_calx5_simulation as c5

        return balayage.balayer(c5._Calepinage(copy.deepcopy(c5.LAYOUT)), CORPS_ECRAN, client=self._client())

    def test_lot64_aucune_case_ne_batit_la_serie_horaire(self):
        sortie = self._balayer()
        self.assertEqual(len(sortie['grille']), 6, sortie)
        self.assertEqual(self._bati(), 0, 'série horaire bâtie %d fois pour 6 cases' % self._bati())

    def test_lot64_memes_chiffres_au_bit_que_quand_elle_est_batie(self):
        import json
        from unittest import mock

        from apps.calepinage.services import etapes, simulation

        sans = self._balayer()
        self.comptes['_bloc_serie_horaire'].reset_mock()
        vrai = simulation.appliquer_chaine

        def chaine_qui_la_batit(serie, contexte, *args, **kwargs):
            contexte.pop(etapes.SANS_SERIE_HORAIRE, None)
            return vrai(serie, contexte, *args, **kwargs)

        with mock.patch.object(simulation, 'appliquer_chaine', side_effect=chaine_qui_la_batit):
            avec = self._balayer()
        self.assertEqual(self._bati(), 12, 'la référence doit bâtir la série deux fois par case')
        self.assertEqual(json.dumps(sans, sort_keys=True), json.dumps(avec, sort_keys=True))

    def test_lot64_la_simulation_complete_publie_toujours_la_serie_horaire(self):
        import copy

        from apps.calepinage.services import simulation
        from apps.calepinage.tests import test_calx5_simulation as c5

        blocs = simulation.simuler_calepinage(c5._Calepinage(copy.deepcopy(c5.LAYOUT)), forcer=True,
                                              enregistrer=False, client=self._client())['blocs']
        self.assertTrue((blocs.get('serie_horaire') or {}).get('points'), sorted(blocs))
