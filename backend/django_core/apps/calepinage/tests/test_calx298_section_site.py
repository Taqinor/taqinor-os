"""CALX298 — la section « Site et source météo » du rapport.

Ce qui est prouvé ici, sur le résultat du CONTRAT
(``contract_samples/calepinage_resultat.json``, CALX70) :

* une base d'irradiance ``{'source': None}`` imprime « source non
  renseignée » et AUCUN nom de fournisseur (ni « PVGIS », ni tout autre) ;
* l'absence de profil d'horizon (``meteo.horizon`` absent, ou
  ``origine: 'aucun'``) imprime le MOTIF de repli — jamais un horizon plat
  (aucune mention « 0° ») ;
* un profil d'horizon PUBLIÉ imprime son origine et sa hauteur maximale ;
* la fenêtre d'années imprimée est EXACTEMENT celle du résultat
  (``production.base.fenetre_annees``), jamais recalculée depuis
  ``meteo.annees`` — un jeu d'années incohérent avec la fenêtre le prouve ;
* l'altitude publiée par le résultat (``meteo.point.altitude_m``) est
  imprimée avec la source « PVGIS » ; absente, « source non renseignée »,
  jamais un mètre inventé ;
* le fuseau publié (``meteo.heure.fuseau_site``) est imprimé avec sa source
  (celle que ``services/site.py::fuseau_du_site`` republie, jamais une
  source inventée dans ce module) ;
* ville, adresse, coordonnées et source du repère viennent de
  ``contexte['site']`` (CAL15), jamais du résultat du moteur ;
* dans le rapport assemblé, la section passe par ce rédacteur et sa feuille
  est posée dans le ``<head>``.

Run :
    cd backend/django_core
    python -m pytest apps/calepinage/tests/test_calx298_section_site.py -q
"""
import copy
import json
import pathlib
import re
import unittest
from html import escape
from types import SimpleNamespace

from apps.calepinage.services.rapport import (
    construire_rapport, html_de_rapport,
)
from apps.calepinage.services.rapport.site import (
    MENTION_HORIZON_ABSENT, html_de_section,
)

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]


def _charger(nom):
    return json.loads((RACINE_APP / 'contract_samples' / nom)
                      .read_text(encoding='utf-8'))


RESULTAT = _charger('calepinage_resultat.json')['exemple']
MOTIF = ("Aucune base d'irradiance publiée pour ce calepinage : lancez la "
         "simulation (étape Résultats) pour que la source météo soit "
         "connue.")


def contexte(resultat, site=None, langue='fr'):
    return {'resultat': resultat, 'site': site or {}, 'langue': langue,
            'section': {'code': 'site_meteo', 'motif_si_absent': MOTIF}}


def resultat_de_base():
    return copy.deepcopy(RESULTAT)


class SourceDIrradianceTest(unittest.TestCase):
    def test_une_source_absente_dit_non_renseignee_sans_nom_de_fournisseur(
            self):
        resultat = resultat_de_base()
        resultat['production']['base']['source'] = None
        html = html_de_section(contexte(resultat))
        ligne = re.search(r"<tr><th>Base d&#x27;irradiance</th>.*?</tr>",
                          html).group(0)
        self.assertIn('source non renseignée', ligne)
        self.assertNotIn('PVGIS', ligne)
        self.assertNotIn('pvgis', ligne)

    def test_la_perte_declaree_passee_au_calcul_prend_le_format_commun_des_pourcentages(self):
        """Lot 69 D5 : « 7,3 % », jamais trois décimales ; la valeur servie ne change pas."""
        resultat = resultat_de_base()
        resultat['production']['base']['loss_passee_pct'] = 10.304
        html = html_de_section(contexte(resultat))
        self.assertIn('10,3 %', html)
        self.assertNotIn('10,304', html)

    def test_une_source_connue_est_traduite(self):
        html = html_de_section(contexte(resultat_de_base()))
        self.assertIn('PVGIS', html)

    def test_fichier_depose_nomme_le_fournisseur_jamais_pvgis(self):
        """ACAL376 — rejoue la sonde VER2-72 : base puis section."""
        from apps.calepinage.services.chaine_pertes import _base_production
        resultat = resultat_de_base()
        resultat['meteo'].update({
            'service': 'fichier', 'fournisseur': 'Meteonorm',
            'fichier': {'nom': 'site.csv'}})
        resultat['production'].pop('base', None)
        base = _base_production(resultat['production'], resultat)
        self.assertEqual(base['source'], 'fichier')
        resultat['production']['base'] = base
        html = html_de_section(contexte(resultat))
        ligne = re.search(r"<tr><th>Base d&#x27;irradiance</th>.*?</tr>",
                          html).group(0)
        self.assertIn('fichier météo déposé — Meteonorm (site.csv)', ligne)
        self.assertNotIn('PVGIS', ligne)

    def test_service_pvgis_reste_pvgis(self):
        from apps.calepinage.services.chaine_pertes import _base_production
        resultat = resultat_de_base()
        resultat['meteo']['service'] = 'pvgis'
        self.assertEqual(_base_production({}, resultat)['source'], 'pvgis')
        resultat['meteo']['service'] = None
        self.assertIsNone(_base_production({}, resultat)['source'])


class HorizonTest(unittest.TestCase):
    def test_absence_de_profil_imprime_le_motif_pas_un_horizon_plat(self):
        resultat = resultat_de_base()
        resultat['meteo']['horizon'] = {
            'origine': 'aucun', 'hauteur_max_deg': None, 'base_horizon': None}
        html = html_de_section(contexte(resultat))
        self.assertIn(escape(MENTION_HORIZON_ABSENT), html)
        self.assertNotIn('0°', html)
        self.assertNotIn("Profil d&#x27;horizon", html)

    def test_meteo_sans_cle_horizon_imprime_aussi_le_motif(self):
        resultat = resultat_de_base()
        del resultat['meteo']['horizon']
        html = html_de_section(contexte(resultat))
        self.assertIn(escape(MENTION_HORIZON_ABSENT), html)

    def test_un_profil_publie_imprime_son_origine_et_sa_hauteur(self):
        html = html_de_section(contexte(resultat_de_base()))
        self.assertIn("Profil d&#x27;horizon", html)
        self.assertIn('modèle de terrain de PVGIS', html)
        self.assertIn('hauteur maximale 8,5°', html)
        self.assertNotIn(escape(MENTION_HORIZON_ABSENT), html)


class FenetreDAnneesTest(unittest.TestCase):
    def test_la_fenetre_imprimee_est_celle_du_resultat_non_recalculee(self):
        resultat = resultat_de_base()
        resultat['production']['base']['fenetre_annees'] = '2020-2021'
        # Un jeu d'années DÉLIBÉRÉMENT incohérent : si le rédacteur le
        # recalculait, la fenêtre imprimée changerait.
        resultat['meteo']['annees'] = [1999]
        html = html_de_section(contexte(resultat))
        self.assertIn('2020-2021', html)
        self.assertNotIn('1999', html)


class AltitudeEtFuseauTest(unittest.TestCase):
    def test_altitude_publiee_porte_la_source_pvgis(self):
        html = html_de_section(contexte(resultat_de_base()))
        ligne = re.search(r'<tr><th>Altitude</th>.*?</tr>', html).group(0)
        self.assertIn('50', ligne)
        self.assertIn('PVGIS', ligne)

    def test_altitude_absente_dit_source_non_renseignee_jamais_un_metre(
            self):
        resultat = resultat_de_base()
        resultat['meteo']['point']['altitude_m'] = None
        html = html_de_section(contexte(resultat))
        ligne = re.search(r'<tr><th>Altitude</th>.*?</tr>', html).group(0)
        self.assertIn('—', ligne)
        self.assertIn('source non renseignée', ligne)

    def test_fuseau_publie_porte_sa_source(self):
        html = html_de_section(contexte(resultat_de_base()))
        ligne = re.search(r'<tr><th>Fuseau horaire</th>.*?</tr>',
                          html).group(0)
        self.assertIn('Africa/Casablanca', ligne)
        self.assertIn('base IANA', ligne)

    def test_fuseau_absent_dit_source_non_renseignee(self):
        resultat = resultat_de_base()
        resultat['meteo']['heure']['fuseau_site'] = None
        html = html_de_section(contexte(resultat))
        ligne = re.search(r'<tr><th>Fuseau horaire</th>.*?</tr>',
                          html).group(0)
        self.assertIn('source non renseignée', ligne)


class SiteGeographiqueTest(unittest.TestCase):
    def test_ville_adresse_et_repere_viennent_du_contexte_site(self):
        site = {'ville': 'Bouskoura', 'adresse': 'Zone industrielle',
                'pin': {'lat': 33.5, 'lng': -7.6},
                'source': 'lead_roof_point'}
        html = html_de_section(contexte(resultat_de_base(), site=site))
        self.assertIn('Bouskoura', html)
        self.assertIn('Zone industrielle', html)
        self.assertIn('33,5', html)
        self.assertIn('épingle posée par le client', html)

    def test_t4_u1_003_ville_de_reference_imprime_son_point_et_la_dit(self):
        """Sans épingle, la simulation a tourné sur la ville de référence :
        la ligne Coordonnées imprime le point DEMANDÉ (``meteo.point``) et la
        source du repère dit « ville de référence » — jamais « — »."""
        resultat = resultat_de_base()
        resultat['meteo']['point'] = {'lat': 33.573, 'lon': -7.59,
                                      'altitude_m': 57.0}
        resultat['meteo']['site'] = {
            'source': 'ville_reference', 'ville_reference': 'Casablanca',
            'libelle': 'Casablanca (ville de référence)',
            'lat': 33.573, 'lon': -7.59}
        html = html_de_section(contexte(resultat, site={'ville': 'casa'}))
        coord = re.search(r'<tr><th>Coordonnées</th><td>(.*?)</td></tr>',
                          html).group(1)
        self.assertIn('33,573', coord)
        self.assertIn('-7,59', coord)
        repere = re.search(r'<tr><th>Source du repère</th><td>(.*?)</td>',
                           html).group(1)
        self.assertEqual(repere, escape('Casablanca (ville de référence)'))

    def test_aucune_provenance_connue_ne_sort_sans_libelle(self):
        # Lot 69 D2 — garde de classe : toute provenance du repère que le code sait produire a
        # un libellé français, et l'imprimé ne laisse jamais passer la clé brute.
        from apps.calepinage import selectors
        from apps.calepinage.services.repere import _SOURCE_CONTRAT
        from apps.calepinage.services.rapport.site import LIBELLE_SOURCE_REPERE

        connues = {selectors.SOURCE_ROOF_POINT, selectors.SOURCE_GPS_LEAD}
        connues |= set(_SOURCE_CONTRAT) | set(_SOURCE_CONTRAT.values())
        for cle in sorted(connues):
            libelle = LIBELLE_SOURCE_REPERE.get(cle)
            self.assertTrue(libelle, 'provenance sans libellé : %s' % cle)
            self.assertNotIn('_', libelle)
            html = html_de_section(contexte(resultat_de_base(), site={'source': cle}))
            self.assertNotIn(cle if '_' in cle else '«%s»' % cle, html)
            self.assertIn(escape(libelle), html)

    def test_site_vide_imprime_des_tirets_jamais_une_valeur_inventee(self):
        html = html_de_section(contexte(resultat_de_base(), site={}))
        self.assertIn('<tr><th>Ville</th><td>—</td></tr>', html)
        self.assertIn('<tr><th>Adresse</th><td>—</td></tr>', html)
        self.assertIn('source non renseignée', html)


class ModelesEmployesTest(unittest.TestCase):
    """ACAL760 — les modèles NOMMÉS tels que servis, jamais supposés."""

    def resultat(self):
        res = resultat_de_base()
        res['cascade']['etapes'] += [
            {'etape': 'iam', 'kwh_avant': 1.0, 'kwh_apres': 0.99,
             'entree': {'modele': 'fresnel'}, 'reference': 'PVsyst IAM',
             'motif_omission': ''},
            {'etape': 'thermique', 'kwh_avant': 1.0, 'kwh_apres': 0.9,
             'entree': {'modele': 'faiman'}, 'reference': 'Faiman 2008',
             'motif_omission': ''}]
        res['meteo']['transposition'] = {
            'modele': 'haydavies', 'reference': 'Hay et Davies (1980)',
            'albedo': {'valeur': 0.2, 'source': 'réglage société'}}
        return res

    def ligne(self, html, titre):
        return re.search(
            r'<tr><th>%s</th>.*?</tr>' % re.escape(escape(titre)),
            html).group(0)

    def test_trois_modeles_aux_noms_servis(self):
        html = html_de_section(contexte(self.resultat()))
        iam = self.ligne(html, "Modèle d'incidence (IAM)")
        self.assertIn('Fresnel', iam)
        self.assertIn('PVsyst IAM', iam)
        self.assertIn('Faiman', self.ligne(html, 'Température des cellules'))
        trans = self.ligne(html, 'Transposition vers le plan des modules')
        self.assertIn('Hay et Davies', trans)
        self.assertIn('réglage société', trans)

    def test_acal760_la_reference_de_la_temperature_et_de_la_transposition_est_imprimee(self):
        """ACAL760 — chaque modèle est imprimé avec sa référence, pas seulement son nom."""
        html = html_de_section(contexte(self.resultat()))
        self.assertIn('Faiman 2008', self.ligne(html, 'Température des cellules'))
        self.assertIn('(1980)', self.ligne(html, 'Transposition vers le plan des modules'))

    def test_sans_transposition_servie_la_ligne_est_non_nommee(self):
        # ACAL1636 — un fichier déjà sur le plan : la source a transposé sans
        # nommer son modèle (PVGIS, lui, se nomme : cas suivant).
        res = self.resultat()
        res['meteo'].pop('transposition')
        res['meteo']['service'] = 'fichier'
        html = html_de_section(contexte(res))
        trans = self.ligne(html, 'Transposition vers le plan des modules')
        self.assertIn('Non nommée', trans)
        self.assertNotIn('haydavies', trans.lower())

    def test_acal1636_pvgis_nomme_la_transposition(self):
        res = self.resultat()
        res['meteo'].pop('transposition')
        res['meteo']['service'] = 'seriescalc'
        trans = self.ligne(html_de_section(contexte(res)),
                           'Transposition vers le plan des modules')
        self.assertIn('Calculée par PVGIS', trans)
        self.assertNotIn('Non nommée', trans)
        # Un fichier horizontal transposé garde son modèle nommé.
        res = self.resultat()
        res['meteo']['service'] = 'fichier'
        self.assertIn('Hay et Davies', self.ligne(
            html_de_section(contexte(res)), 'Transposition vers le plan des modules'))

    def test_etape_omise_dit_non_appliquee_avec_son_motif(self):
        res = self.resultat()
        res['cascade']['etapes'][-2].update(
            kwh_apres=None, entree=None, motif_omission='fiche muette')
        html = html_de_section(contexte(res))
        iam = self.ligne(html, "Modèle d'incidence (IAM)")
        self.assertIn('non appliquée', iam)
        self.assertIn('fiche muette', iam)

    def test_etape_absente_est_non_nommee(self):
        html = html_de_section(contexte(resultat_de_base()))
        self.assertIn('non nommé', self.ligne(
            html, 'Température des cellules'))


class PerteDeclareeTest(unittest.TestCase):
    def test_perte_et_commentaire_sont_imprimes(self):
        html = html_de_section(contexte(resultat_de_base()))
        self.assertIn('20,1', html)
        self.assertIn('CAL238', html)


class DansLeRapportTest(unittest.TestCase):
    def test_la_section_passe_par_ce_redacteur_et_sa_feuille_est_en_tete(
            self):
        rapport = construire_rapport(
            SimpleNamespace(company=None, client_id=None, lead_id=None,
                            titre='Villa', resultat=None, pk=None),
            resultat=resultat_de_base(),
            site={}, identite={}, styles={})
        html = html_de_rapport(rapport)
        section = re.search(r'<section class="section-rapport" '
                            r'data-section="site_meteo">.*?</section>',
                            html, re.S).group(0)
        self.assertIn('site-meteo', section)
        self.assertIn('.site-meteo .detail', html.split('</head>')[0])
        self.assertNotIn('<style>', html.split('</head>')[1])


if __name__ == '__main__':  # pragma: no cover
    unittest.main()
